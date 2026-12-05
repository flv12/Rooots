import { getMeta, replaceAll, setMeta } from '@/db/repository';
import type { SqlDb } from '@/db/types';

import {
  BackupFormatError,
  parseBackup,
  referencedPhotoPaths,
  safePhotoEntry,
  summarize,
  type BackupFile,
} from './format';
import { discardUnfinishedImport, finishSwap, type Fs, type SwapNames } from './swap';
import type { ByteSink } from './zip';
import { extractEntry, listZip, ZipError, type RandomSource, type ZipEntry } from './zip-read';

export type ImportDeps = {
  fs: Fs;
  dirs: SwapNames;
  /** Sink for a photo file name, inside the staging folder. */
  stage: (name: string) => ByteSink;
};

export type ImportResult = { plants: number; photos: number; missing: number };

const MAX_DATA_JSON = 64 * 1024 * 1024;
const PENDING = 'pendingSwap';

function toFormatError(error: unknown): unknown {
  return error instanceof ZipError ? new BackupFormatError('invalid', error.message) : error;
}

async function readBackup(zip: RandomSource): Promise<{ backup: BackupFile; entries: ZipEntry[] }> {
  let entries: ZipEntry[];
  try {
    entries = await listZip(zip);
  } catch (error) {
    throw toFormatError(error);
  }
  const entry = entries.find((e) => e.name === 'data.json');
  if (!entry || entry.size > MAX_DATA_JSON) throw new BackupFormatError('invalid');
  const chunks: Uint8Array[] = [];
  try {
    await extractEntry(zip, entry, {
      async write(chunk) {
        chunks.push(chunk);
      },
    });
  } catch (error) {
    throw toFormatError(error);
  }
  const bytes = new Uint8Array(entry.size);
  let offset = 0;
  for (const c of chunks) {
    bytes.set(c, offset);
    offset += c.length;
  }
  let json: unknown;
  try {
    json = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new BackupFormatError('invalid');
  }
  return { backup: parseBackup(json), entries };
}

/** Reads and validates data.json only. */
export async function previewBackup(zip: RandomSource): Promise<BackupFile> {
  return (await readBackup(zip)).backup;
}

/**
 * Finishes an import the app was interrupted in (the database already holds the imported data
 * but the photo folders may not be swapped yet), or cleans up one that never got that far.
 * Safe to call at any time; run it at app start and before each import.
 */
export async function recoverPendingImport(db: SqlDb, fs: Fs, dirs: SwapNames): Promise<void> {
  if ((await getMeta(db, PENDING)) === '1') {
    finishSwap(fs, dirs);
    await setMeta(db, PENDING, '');
  } else {
    discardUnfinishedImport(fs, dirs);
  }
}

/**
 * Replaces everything with the backup's content. Every photo is extracted and verified into a
 * staging folder first; nothing changes until they are all there. The database is then replaced
 * in one transaction that also records the pending folder swap, which is finished right after
 * (and, if the app dies in between, at the next start).
 */
export async function importBackup(
  db: SqlDb,
  zip: RandomSource,
  { fs, dirs, stage }: ImportDeps,
): Promise<ImportResult> {
  await recoverPendingImport(db, fs, dirs);

  const { backup, entries } = await readBackup(zip);
  const { data, settings } = backup;
  const byName = new Map<string, ZipEntry>();
  for (const e of entries) if (!byName.has(e.name)) byName.set(e.name, e);

  fs.makeDir(dirs.staged);
  const extracted = new Set<string>();
  try {
    for (const path of referencedPhotoPaths(data)) {
      const file = safePhotoEntry(path);
      const entry = file ? byName.get(path) : undefined;
      if (!file || !entry || extracted.has(file)) continue;
      try {
        await extractEntry(zip, entry, stage(file));
      } catch (error) {
        throw toFormatError(error);
      }
      extracted.add(file);
    }
    await replaceAll(db, {
      ...data,
      settings,
      meta: { seeded: '1', lastBackupAt: '', [PENDING]: '1' },
    });
  } catch (error) {
    // Nothing reached the database (the write is one transaction): drop what was staged.
    if (fs.exists(dirs.staged)) fs.remove(dirs.staged);
    throw error;
  }
  finishSwap(fs, dirs);
  await setMeta(db, PENDING, '');

  const missing = referencedPhotoPaths(data).filter((p) => {
    const name = safePhotoEntry(p);
    return !name || !extracted.has(name);
  }).length;
  return { plants: data.plants.length, photos: summarize(backup).photos - missing, missing };
}
