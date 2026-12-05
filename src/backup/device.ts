import { Directory, File, FileMode, Paths, type FileHandle } from 'expo-file-system';

import { PHOTOS_DIR } from '@/files/photo-paths';

import { importBackup, previewBackup, recoverPendingImport, type ImportResult } from './import';
import type { BackupFile } from './format';
import type { Fs, SwapNames } from './swap';
import type { ByteSink, ByteSource } from './zip';
import type { RandomSource } from './zip-read';

import type { SqlDb } from '@/db/types';

export const photoDirs: SwapNames = {
  live: PHOTOS_DIR,
  staged: `${PHOTOS_DIR}.new`,
  backup: `${PHOTOS_DIR}.old`,
};

const documentDir = (name: string) => new Directory(Paths.document, name);

export const deviceFs: Fs = {
  exists: (name) => documentDir(name).exists,
  makeDir: (name) => documentDir(name).create({ intermediates: true, idempotent: true }),
  rename: (from, to) => documentDir(from).rename(to),
  remove(name) {
    const dir = documentDir(name);
    if (dir.exists) dir.delete();
  },
};

/** Reads a file in chunks; the handle opens on the first read and closes at the end or on `close()`. */
export function fileByteSource(file: File): ByteSource & { close(): void } {
  let handle: FileHandle | null = null;
  const close = () => {
    try {
      handle?.close();
    } catch {
      // Already closed.
    }
    handle = null;
  };
  return {
    async read(max) {
      handle ??= file.open(FileMode.ReadOnly);
      const chunk = await handle.readBytes(max);
      if (chunk.length === 0) close();
      return chunk;
    },
    close,
  };
}

/** Sink writing `photos.new/<name>`. */
export function stageIntoFolder(name: string): ByteSink {
  const file = new File(documentDir(photoDirs.staged), name);
  file.create({ overwrite: true });
  const handle = file.open(FileMode.Truncate);
  return {
    write: (chunk) => handle.writeBytes(chunk),
    close: () => handle.close(),
  };
}

/** Random access to a file on disk; the handle opens on first use. */
export function fileRandomSource(file: File): RandomSource & { close(): void } {
  let handle: FileHandle | null = null;
  return {
    size: file.size,
    async readAt(offset, length) {
      handle ??= file.open(FileMode.ReadOnly);
      handle.offset = offset;
      return handle.readBytes(length);
    },
    close() {
      try {
        handle?.close();
      } catch {
        // Already closed.
      }
      handle = null;
    },
  };
}

export async function previewBackupFile(file: File): Promise<BackupFile> {
  const source = fileRandomSource(file);
  try {
    return await previewBackup(source);
  } finally {
    source.close();
  }
}

export async function importBackupFile(db: SqlDb, file: File): Promise<ImportResult> {
  const source = fileRandomSource(file);
  try {
    return await importBackup(db, source, {
      fs: deviceFs,
      dirs: photoDirs,
      stage: stageIntoFolder,
    });
  } finally {
    source.close();
  }
}

/** Runs once the database is open, so an import cut short by a crash is finished before use. */
export async function recoverBackupState(db: SqlDb): Promise<void> {
  await recoverPendingImport(db, deviceFs, photoDirs);
}
