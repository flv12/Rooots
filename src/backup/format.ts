import { z } from 'zod';

import { defaultSettings, type AppData, type Settings } from '@/db/repository';
import { isTemporaryUri, PHOTOS_DIR } from '@/files/photo-paths';

export const BACKUP_FORMAT = 1;

export type BackupData = Pick<AppData, 'plants' | 'logs' | 'photos' | 'notes'>;

export type BackupFile = {
  format: 1;
  /** Schema version of the app that exported (informative). */
  schemaVersion: number;
  exportedAt: string;
  appVersion: string;
  data: BackupData;
  settings: Settings;
};

export class BackupFormatError extends Error {
  constructor(
    readonly code: 'invalid' | 'too-new',
    message?: string,
  ) {
    super(message ?? code);
    this.name = 'BackupFormatError';
  }
}

const nullableString = z.string().nullable().default(null);

// Fields added to the app after its first version are optional here, so older backups still load.
const plantSchema = z
  .object({
    id: z.string(),
    catalogId: nullableString,
    name: z.string(),
    species: nullableString,
    location: nullableString,
    photoPath: nullableString,
    waterEveryDays: z.number().nullable().default(null),
    waterObserved: z.boolean().default(false),
    notes: nullableString,
    createdAt: z.string(),
    adoptedAt: z.string().optional(),
    archived: z.boolean().default(false),
    archivedAt: nullableString,
  })
  .transform((p) => ({ ...p, adoptedAt: p.adoptedAt ?? p.createdAt }));

const logSchema = z.object({
  id: z.string(),
  plantId: z.string(),
  type: z.enum(['water', 'fertilize', 'repot', 'prune', 'other']),
  doneAt: z.string(),
  note: nullableString,
});

const photoSchema = z.object({
  id: z.string(),
  plantId: z.string(),
  path: z.string(),
  takenAt: z.string(),
  isPrimary: z.boolean().default(false),
});

const noteSchema = z.object({
  id: z.string(),
  plantId: z.string(),
  body: z.string(),
  notedAt: z.string(),
});

const settingsSchema = z
  .object({
    remindersEnabled: z.boolean().default(defaultSettings.remindersEnabled),
    reminderHour: z.number().int().min(0).max(23).default(defaultSettings.reminderHour),
    reminderMinute: z.number().int().min(0).max(59).default(defaultSettings.reminderMinute),
  })
  .default(defaultSettings);

const backupSchema = z.object({
  schemaVersion: z.number().default(0),
  exportedAt: z.string().default(''),
  appVersion: z.string().default(''),
  data: z.object({
    plants: z.array(plantSchema),
    logs: z.array(logSchema),
    photos: z.array(photoSchema).default([]),
    notes: z.array(noteSchema).default([]),
  }),
  settings: settingsSchema,
});

export function buildBackup(
  data: AppData,
  meta: { exportedAt: string; appVersion: string; schemaVersion: number },
): BackupFile {
  return {
    format: BACKUP_FORMAT,
    schemaVersion: meta.schemaVersion,
    exportedAt: meta.exportedAt,
    appVersion: meta.appVersion,
    data: { plants: data.plants, logs: data.logs, photos: data.photos, notes: data.notes },
    settings: data.settings,
  };
}

export function parseBackup(json: unknown): BackupFile {
  if (typeof json !== 'object' || json === null) throw new BackupFormatError('invalid');
  const format = (json as { format?: unknown }).format;
  if (typeof format !== 'number') throw new BackupFormatError('invalid');
  if (format > BACKUP_FORMAT) throw new BackupFormatError('too-new');
  if (format !== BACKUP_FORMAT) throw new BackupFormatError('invalid');
  const parsed = backupSchema.safeParse(json);
  if (!parsed.success) throw new BackupFormatError('invalid', parsed.error.message);
  return { format: BACKUP_FORMAT, ...parsed.data };
}

const pad = (n: number) => String(n).padStart(2, '0');

export function backupFileName(date: Date): string {
  return `Rooots-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.zip`;
}

/** Relative photo paths used by the data, each once. Temporary picker URIs are not backed up. */
export function referencedPhotoPaths(data: BackupData): string[] {
  const paths = new Set<string>();
  const add = (p: string | null) => {
    if (p && !isTemporaryUri(p)) paths.add(p);
  };
  for (const plant of data.plants) add(plant.photoPath);
  for (const photo of data.photos) add(photo.path);
  return [...paths];
}

const SAFE_NAME = /^[A-Za-z0-9._-]+$/;

/** File name of a `photos/<name>` zip entry, or null when the entry is anything else (zip-slip safe). */
export function safePhotoEntry(entryName: string): string | null {
  const prefix = `${PHOTOS_DIR}/`;
  if (!entryName.startsWith(prefix)) return null;
  const name = entryName.slice(prefix.length);
  if (!SAFE_NAME.test(name) || name === '.' || name === '..') return null;
  return name;
}

export function summarize(b: BackupFile): { plants: number; archived: number; photos: number } {
  return {
    plants: b.data.plants.length,
    archived: b.data.plants.filter((p) => p.archived).length,
    photos: referencedPhotoPaths(b.data).length,
  };
}
