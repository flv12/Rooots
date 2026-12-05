import Constants from 'expo-constants';
import { File, FileMode, Paths, type FileHandle } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { SCHEMA_VERSION } from '@/db/migrations';
import { getMeta, loadState, setMeta } from '@/db/repository';
import type { SqlDb } from '@/db/types';

import { fileByteSource } from './device';
import { buildEntries } from './entries';
import { backupFileName, buildBackup, referencedPhotoPaths } from './format';
import { writeZip, type ByteSink, type ByteSource } from './zip';

export type ExportResult = { file: File; photos: number; missing: string[] };

export async function getLastBackupAt(db: SqlDb): Promise<string | null> {
  return (await getMeta(db, 'lastBackupAt')) || null;
}

/**
 * Writes the backup zip to the cache folder, photo by photo (never all in memory).
 * Photos the database mentions but the disk no longer has are listed in `missing`.
 */
export async function exportBackup(db: SqlDb, now: Date = new Date()): Promise<ExportResult> {
  const data = await loadState(db);
  const backup = buildBackup(data, {
    exportedAt: now.toISOString(),
    appVersion: Constants.expoConfig?.version ?? '?',
    schemaVersion: SCHEMA_VERSION,
  });
  const file = new File(Paths.cache, backupFileName(now));
  if (!file.exists) file.create();

  const handle: FileHandle = file.open(FileMode.Truncate);
  const sink: ByteSink = { write: (chunk) => handle.writeBytes(chunk) };
  const photoSources: { close(): void }[] = [];
  const openPhoto = (path: string): ByteSource | null => {
    const photo = new File(Paths.document, path);
    if (!photo.exists) return null;
    const source = fileByteSource(photo);
    photoSources.push(source);
    return source;
  };
  const missing: string[] = [];
  try {
    await writeZip(sink, buildEntries(backup, openPhoto, missing));
  } finally {
    for (const s of photoSources) s.close();
    try {
      handle.close();
    } catch {
      // Already closed.
    }
  }
  return { file, photos: referencedPhotoPaths(backup.data).length - missing.length, missing };
}

/** Opens the Android share sheet for the zip, records the date, then removes the temporary file. */
export async function shareBackup(
  db: SqlDb,
  result: Pick<ExportResult, 'file'>,
  dialogTitle: string,
): Promise<void> {
  try {
    await Sharing.shareAsync(result.file.uri, {
      mimeType: 'application/zip',
      UTI: 'public.zip-archive',
      dialogTitle,
    });
    await setMeta(db, 'lastBackupAt', new Date().toISOString());
  } finally {
    try {
      if (result.file.exists) result.file.delete();
    } catch {
      // A leftover cache file is harmless.
    }
  }
}
