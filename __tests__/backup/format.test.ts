import {
  BackupFormatError,
  backupFileName,
  buildBackup,
  parseBackup,
  referencedPhotoPaths,
  safePhotoEntry,
  summarize,
} from '@/backup/format';
import { defaultSettings, type AppData } from '@/db/repository';

const data = (): AppData => ({
  plants: [
    {
      id: 'p1',
      catalogId: 'monstera-deliciosa',
      name: 'Monique',
      species: null,
      location: 'Salon',
      photoPath: 'photos/p1-1.jpg',
      waterEveryDays: null,
      waterObserved: false,
      notes: null,
      createdAt: '2026-01-01T09:00:00.000Z',
      adoptedAt: '2026-01-01T09:00:00.000Z',
      archived: false,
      archivedAt: null,
    },
    {
      id: 'p2',
      catalogId: null,
      name: 'Vieille',
      species: null,
      location: null,
      photoPath: null,
      waterEveryDays: 7,
      waterObserved: true,
      notes: 'ok',
      createdAt: '2026-02-01T09:00:00.000Z',
      adoptedAt: '2026-02-01T09:00:00.000Z',
      archived: true,
      archivedAt: '2026-03-01T09:00:00.000Z',
    },
  ],
  logs: [
    { id: 'l1', plantId: 'p1', type: 'water', doneAt: '2026-01-02T09:00:00.000Z', note: null },
  ],
  photos: [
    {
      id: 'ph1',
      plantId: 'p1',
      path: 'photos/p1-1.jpg',
      takenAt: '2026-01-01T09:00:00.000Z',
      isPrimary: true,
    },
    {
      id: 'ph2',
      plantId: 'p1',
      path: 'photos/p1-2.jpg',
      takenAt: '2026-01-05T09:00:00.000Z',
      isPrimary: false,
    },
  ],
  notes: [{ id: 'n1', plantId: 'p1', body: 'feuille', notedAt: '2026-01-03T09:00:00.000Z' }],
  settings: { remindersEnabled: false, reminderHour: 7, reminderMinute: 30 },
});

const meta = { exportedAt: '2026-12-05T10:00:00.000Z', appVersion: '1.2.3', schemaVersion: 6 };

describe('backup format', () => {
  it('names the file after the app and the local export date', () => {
    expect(backupFileName(new Date(2026, 11, 5, 23, 59))).toBe('Rooots-2026-12-05.zip');
    expect(backupFileName(new Date(2026, 0, 9))).toBe('Rooots-2026-01-09.zip');
  });

  it('accepts only data.json-sibling photo entries with a safe name', () => {
    expect(safePhotoEntry('photos/a.jpg')).toBe('a.jpg');
    expect(safePhotoEntry('photos/p1-171234.webp')).toBe('p1-171234.webp');
    for (const bad of [
      '../a',
      '/a',
      'photos/../a',
      'photos/a/b',
      'data.json',
      'photos/',
      'photos/..',
      'photos/a b.jpg',
      'photos\\a.jpg',
    ]) {
      expect(safePhotoEntry(bad)).toBeNull();
    }
  });

  it('round-trips through JSON', () => {
    const backup = buildBackup(data(), meta);
    expect(backup.format).toBe(1);
    expect(parseBackup(JSON.parse(JSON.stringify(backup)))).toEqual(backup);
  });

  it('refuses a file from a newer format', () => {
    const raw = { ...buildBackup(data(), meta), format: 2 };
    expect(() => parseBackup(raw)).toThrow(BackupFormatError);
    try {
      parseBackup(raw);
    } catch (e) {
      expect((e as BackupFormatError).code).toBe('too-new');
    }
  });

  it('refuses things that are not a backup', () => {
    for (const bad of ['x', null, {}, { format: 1 }, { format: 1, data: { plants: 'no' } }]) {
      try {
        parseBackup(bad);
        throw new Error('should have thrown');
      } catch (e) {
        expect(e).toBeInstanceOf(BackupFormatError);
        expect((e as BackupFormatError).code).toBe('invalid');
      }
    }
  });

  it('fills in fields that older backups did not have', () => {
    const old = {
      format: 1,
      schemaVersion: 1,
      exportedAt: '2026-10-01T00:00:00.000Z',
      appVersion: '1.0.0',
      data: {
        plants: [
          {
            id: 'p1',
            catalogId: 'x',
            name: 'A',
            species: null,
            location: null,
            photoPath: null,
            waterEveryDays: null,
            notes: null,
            createdAt: '2026-01-01T00:00:00.000Z',
            archived: false,
          },
        ],
        logs: [],
      },
      settings: {},
    };
    const parsed = parseBackup(old);
    expect(parsed.data.plants[0]).toMatchObject({
      adoptedAt: '2026-01-01T00:00:00.000Z',
      archivedAt: null,
      waterObserved: false,
    });
    expect(parsed.data.photos).toEqual([]);
    expect(parsed.data.notes).toEqual([]);
    expect(parsed.settings).toEqual(defaultSettings);
  });

  it('lists each relative photo path once and ignores temporary URIs', () => {
    const d = data();
    d.plants[0].photoPath = 'file:///cache/tmp.jpg';
    d.photos.push({
      id: 'ph3',
      plantId: 'p1',
      path: 'photos/p1-1.jpg',
      takenAt: '2026-01-06T09:00:00.000Z',
      isPrimary: false,
    });
    expect(referencedPhotoPaths(buildBackup(d, meta).data).sort()).toEqual([
      'photos/p1-1.jpg',
      'photos/p1-2.jpg',
    ]);
  });

  it('summarizes plants, archived plants and photos', () => {
    expect(summarize(buildBackup(data(), meta))).toEqual({ plants: 2, archived: 1, photos: 2 });
  });

  it('handles an empty backup', () => {
    const empty: AppData = {
      plants: [],
      logs: [],
      photos: [],
      notes: [],
      settings: defaultSettings,
    };
    const b = parseBackup(buildBackup(empty, meta));
    expect(summarize(b)).toEqual({ plants: 0, archived: 0, photos: 0 });
    expect(referencedPhotoPaths(b.data)).toEqual([]);
  });
});
