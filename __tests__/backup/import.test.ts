import { BackupFormatError, buildBackup } from '@/backup/format';
import { importBackup, previewBackup, recoverPendingImport } from '@/backup/import';
import type { Fs } from '@/backup/swap';
import { CHUNK, writeZip, type ByteSink } from '@/backup/zip';
import type { RandomSource } from '@/backup/zip-read';
import { migrate } from '@/db/migrations';
import {
  defaultSettings,
  getMeta,
  loadState,
  replaceAll,
  savePlant,
  type AppData,
} from '@/db/repository';
import type { SqlDb } from '@/db/types';
import type { Plant } from '@/domain/types';

import { openTestDb } from '../helpers/node-sqlite';

const plant = (over: Partial<Plant> = {}): Plant => ({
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
  ...over,
});

const appData = (): AppData => ({
  plants: [
    plant(),
    plant({
      id: 'p2',
      name: 'Vieille',
      photoPath: null,
      archived: true,
      archivedAt: '2026-03-01T09:00:00.000Z',
    }),
  ],
  logs: [{ id: 'l1', plantId: 'p1', type: 'water', doneAt: '2026-01-02T09:00:00.000Z', note: 'x' }],
  photos: [
    {
      id: 'ph1',
      plantId: 'p1',
      path: 'photos/p1-1.jpg',
      takenAt: '2026-01-01T09:00:00.000Z',
      isPrimary: true,
    },
  ],
  notes: [{ id: 'n1', plantId: 'p1', body: 'feuille', notedAt: '2026-01-03T09:00:00.000Z' }],
  settings: { remindersEnabled: false, reminderHour: 7, reminderMinute: 30 },
});
const sameBytes = (a: Uint8Array, b: Uint8Array) =>
  a.length === b.length && a.every((v, i) => v === b[i]);

const meta = { exportedAt: '2026-12-05T10:00:00.000Z', appVersion: '1.0.0', schemaVersion: 6 };

const memorySource = (bytes: Uint8Array): RandomSource => ({
  size: bytes.length,
  async readAt(offset, length) {
    return bytes.slice(offset, Math.min(bytes.length, offset + Math.min(length, 4000)));
  },
});
const collectSink = () => {
  const chunks: Uint8Array[] = [];
  return {
    sink: {
      async write(c: Uint8Array) {
        chunks.push(c);
      },
    } as ByteSink,
    bytes: () => Uint8Array.from(chunks.flatMap((c) => Array.from(c))),
  };
};
async function makeZip(entries: { name: string; data: Uint8Array }[]): Promise<Uint8Array> {
  const out = collectSink();
  await writeZip(
    out.sink,
    (async function* () {
      for (const e of entries) yield { name: e.name, source: e.data };
    })(),
  );
  return out.bytes();
}
const json = (backup: unknown) => new TextEncoder().encode(JSON.stringify(backup));

const fakeFs = (initial: string[] = ['photos']) => {
  const dirs = new Set(initial);
  const log: string[] = [];
  const fs: Fs = {
    exists: (p) => dirs.has(p),
    makeDir: (p) => void dirs.add(p),
    rename(from, to) {
      if (!dirs.has(from) || dirs.has(to)) throw new Error(`rename ${from}->${to}`);
      dirs.delete(from);
      dirs.add(to);
      log.push(`${from}->${to}`);
    },
    remove: (p) => void dirs.delete(p),
  };
  return { fs, dirs, log };
};
const deps = (staged: Map<string, Uint8Array>, f = fakeFs()) => ({
  fs: f.fs,
  dirs: { live: 'photos', staged: 'photos.new', backup: 'photos.old' },
  stage: (name: string): ByteSink => {
    const c = collectSink();
    return {
      write: c.sink.write,
      close() {
        staged.set(name, c.bytes());
      },
    };
  },
});

let db: SqlDb;
beforeEach(async () => {
  db = openTestDb();
  await migrate(db);
});

describe('previewBackup', () => {
  it('reads data.json wherever it is, and refuses a zip without it', async () => {
    const zip = await makeZip([
      { name: 'photos/p1-1.jpg', data: new Uint8Array([1, 2, 3]) },
      { name: 'data.json', data: json(buildBackup(appData(), meta)) },
    ]);
    expect((await previewBackup(memorySource(zip))).data.plants).toHaveLength(2);
    const wrong = await makeZip([{ name: 'photos/a.jpg', data: new Uint8Array([1]) }]);
    await expect(previewBackup(memorySource(wrong))).rejects.toBeInstanceOf(BackupFormatError);
    await expect(previewBackup(memorySource(new Uint8Array(500)))).rejects.toBeInstanceOf(
      BackupFormatError,
    );
  });
});

describe('importBackup', () => {
  it('replaces data, settings and photos with the backup content', async () => {
    await savePlant(db, plant({ id: 'old', name: 'Ancienne' }));
    const photo = new Uint8Array(700_000).fill(7);
    const zip = await makeZip([
      { name: 'data.json', data: json(buildBackup(appData(), meta)) },
      { name: 'photos/p1-1.jpg', data: photo },
    ]);
    const staged = new Map<string, Uint8Array>();
    const f = fakeFs(['photos']);
    const result = await importBackup(db, memorySource(zip), deps(staged, f));
    expect(result).toEqual({ plants: 2, photos: 1, missing: 0 });
    expect([...staged.keys()]).toEqual(['p1-1.jpg']);
    expect(staged.get('p1-1.jpg')!.length).toBe(photo.length);
    expect(f.log).toEqual(['photos->photos.old', 'photos.new->photos']);
    expect(f.dirs.has('photos.old')).toBe(false);
    expect(await getMeta(db, 'pendingSwap')).toBe('');
    const state = await loadState(db);
    expect(state.plants.map((p) => p.id).sort()).toEqual(['p1', 'p2']);
    expect(state.plants.find((p) => p.id === 'p2')?.archived).toBe(true);
    expect(state.logs).toHaveLength(1);
    expect(state.notes).toHaveLength(1);
    expect(state.photos).toHaveLength(1);
    expect(state.settings).toEqual({
      remindersEnabled: false,
      reminderHour: 7,
      reminderMinute: 30,
    });
    expect(await getMeta(db, 'seeded')).toBe('1');
    expect(CHUNK).toBeLessThan(photo.length);
  });

  it('ignores unsafe entries and counts missing photos', async () => {
    const zip = await makeZip([
      { name: 'data.json', data: json(buildBackup(appData(), meta)) },
      { name: '../evil.jpg', data: new Uint8Array([1]) },
      { name: 'photos/a/b.jpg', data: new Uint8Array([1]) },
      { name: 'other.txt', data: new Uint8Array([1]) },
    ]);
    const staged = new Map<string, Uint8Array>();
    const result = await importBackup(db, memorySource(zip), deps(staged));
    expect(staged.size).toBe(0);
    expect(result.missing).toBe(1);
  });

  it('refuses a zip without data.json and touches nothing', async () => {
    await savePlant(db, plant({ id: 'old' }));
    const zip = await makeZip([{ name: 'photos/a.jpg', data: new Uint8Array([1]) }]);
    const f = fakeFs(['photos']);
    await expect(importBackup(db, memorySource(zip), deps(new Map(), f))).rejects.toBeInstanceOf(
      BackupFormatError,
    );
    expect((await loadState(db)).plants.map((p) => p.id)).toEqual(['old']);
    expect([...f.dirs]).toEqual(['photos']);
  });

  it('refuses a newer format before touching anything', async () => {
    const zip = await makeZip([
      { name: 'data.json', data: json({ ...buildBackup(appData(), meta), format: 2 }) },
    ]);
    await expect(importBackup(db, memorySource(zip), deps(new Map()))).rejects.toMatchObject({
      code: 'too-new',
    });
  });

  it('keeps the old data and photos when the database write fails', async () => {
    await savePlant(db, plant({ id: 'old' }));
    const bad = appData();
    bad.plants.push(plant({ id: 'bad', catalogId: null, waterEveryDays: null }));
    const zip = await makeZip([{ name: 'data.json', data: json(buildBackup(bad, meta)) }]);
    const f = fakeFs(['photos']);
    await expect(importBackup(db, memorySource(zip), deps(new Map(), f))).rejects.toThrow();
    expect((await loadState(db)).plants.map((p) => p.id)).toEqual(['old']);
    expect([...f.dirs]).toEqual(['photos']);
  });

  it('imports an empty backup', async () => {
    await savePlant(db, plant({ id: 'old' }));
    const empty: AppData = {
      plants: [],
      logs: [],
      photos: [],
      notes: [],
      settings: defaultSettings,
    };
    const zip = await makeZip([{ name: 'data.json', data: json(buildBackup(empty, meta)) }]);
    const result = await importBackup(db, memorySource(zip), deps(new Map(), fakeFs([])));
    expect(result).toEqual({ plants: 0, photos: 0, missing: 0 });
    expect((await loadState(db)).plants).toEqual([]);
  });

  it('rejects a corrupted photo and keeps the old data and photos', async () => {
    await savePlant(db, plant({ id: 'old' }));
    const zip = await makeZip([
      { name: 'data.json', data: json(buildBackup(appData(), meta)) },
      { name: 'photos/p1-1.jpg', data: new Uint8Array(5000).fill(9) },
    ]);
    const bad = zip.slice();
    const at = new TextDecoder('latin1').decode(bad).indexOf('photos/p1-1.jpg') + 100;
    bad[at] ^= 0xff;
    const f = fakeFs(['photos']);
    await expect(importBackup(db, memorySource(bad), deps(new Map(), f))).rejects.toBeInstanceOf(
      BackupFormatError,
    );
    expect((await loadState(db)).plants.map((p) => p.id)).toEqual(['old']);
    expect([...f.dirs]).toEqual(['photos']);
  });

  it('keeps photos that contain zip signatures intact', async () => {
    const sig = [0x50, 0x4b, 0x07, 0x08, 0x50, 0x4b, 0x01, 0x02, 0x50, 0x4b, 0x03, 0x04];
    const photo = new Uint8Array([
      ...new Uint8Array(300_000).fill(3),
      ...sig,
      ...new Uint8Array(300_000).fill(4),
    ]);
    const zip = await makeZip([
      { name: 'data.json', data: json(buildBackup(appData(), meta)) },
      { name: 'photos/p1-1.jpg', data: photo },
    ]);
    const staged = new Map<string, Uint8Array>();
    await importBackup(db, memorySource(zip), deps(staged));
    expect(sameBytes(staged.get('p1-1.jpg')!, photo)).toBe(true);
  });
});

describe('recoverPendingImport', () => {
  const dirs = { live: 'photos', staged: 'photos.new', backup: 'photos.old' };

  it('finishes the folder swap when the app died after the database write', async () => {
    await replaceAll(db, { plants: [], logs: [], meta: { pendingSwap: '1' } });
    const f = fakeFs(['photos', 'photos.new']);
    await recoverPendingImport(db, f.fs, dirs);
    expect([...f.dirs]).toEqual(['photos']);
    expect(f.log).toEqual(['photos->photos.old', 'photos.new->photos']);
    expect(await getMeta(db, 'pendingSwap')).toBe('');
  });

  it('finishes it when the app died midway through the swap', async () => {
    await replaceAll(db, { plants: [], logs: [], meta: { pendingSwap: '1' } });
    const f = fakeFs(['photos.old', 'photos.new']);
    await recoverPendingImport(db, f.fs, dirs);
    expect([...f.dirs]).toEqual(['photos']);
  });

  it('only discards leftovers when the database was never written', async () => {
    const f = fakeFs(['photos', 'photos.new']);
    await recoverPendingImport(db, f.fs, dirs);
    expect([...f.dirs]).toEqual(['photos']);
    const g = fakeFs(['photos.old', 'photos.new']);
    await recoverPendingImport(db, g.fs, dirs);
    expect([...g.dirs]).toEqual(['photos']);
  });

  it('is resumed by the next import', async () => {
    await replaceAll(db, { plants: [], logs: [], meta: { pendingSwap: '1' } });
    const zip = await makeZip([{ name: 'data.json', data: json(buildBackup(appData(), meta)) }]);
    const f = fakeFs(['photos.old', 'photos.new']);
    await importBackup(db, memorySource(zip), deps(new Map(), f));
    expect(f.dirs.has('photos')).toBe(true);
    expect(f.dirs.has('photos.new')).toBe(false);
  });
});
