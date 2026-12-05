import { buildEntries } from '@/backup/entries';
import { buildBackup, parseBackup } from '@/backup/format';
import { defaultSettings, type AppData } from '@/db/repository';

const base: AppData = {
  plants: [
    {
      id: 'p1',
      catalogId: 'x',
      name: 'A',
      species: null,
      location: null,
      photoPath: 'photos/p1-1.jpg',
      waterEveryDays: null,
      waterObserved: false,
      notes: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      adoptedAt: '2026-01-01T00:00:00.000Z',
      archived: false,
      archivedAt: null,
    },
  ],
  logs: [],
  photos: [
    {
      id: 'a',
      plantId: 'p1',
      path: 'photos/p1-1.jpg',
      takenAt: '2026-01-01T00:00:00.000Z',
      isPrimary: true,
    },
    {
      id: 'b',
      plantId: 'p1',
      path: 'photos/p1-2.jpg',
      takenAt: '2026-01-02T00:00:00.000Z',
      isPrimary: false,
    },
  ],
  notes: [],
  settings: defaultSettings,
};
const meta = { exportedAt: '2026-12-05T10:00:00.000Z', appVersion: '1.0.0', schemaVersion: 6 };

const source = (bytes: number[]) => {
  let done = false;
  return {
    async read() {
      if (done) return new Uint8Array(0);
      done = true;
      return new Uint8Array(bytes);
    },
  };
};

async function collect(it: AsyncIterable<{ name: string; source: unknown }>) {
  const out: { name: string; source: unknown }[] = [];
  for await (const e of it) out.push(e);
  return out;
}

describe('buildEntries', () => {
  it('puts data.json first, then one entry per photo found', async () => {
    const missing: string[] = [];
    const entries = await collect(
      buildEntries(
        buildBackup(base, meta),
        (p) => (p === 'photos/p1-1.jpg' ? source([1]) : null),
        missing,
      ),
    );
    expect(entries.map((e) => e.name)).toEqual(['data.json', 'photos/p1-1.jpg']);
    expect(missing).toEqual(['photos/p1-2.jpg']);
    const json = entries[0].source as Uint8Array;
    expect(parseBackup(JSON.parse(new TextDecoder().decode(json))).data.photos).toHaveLength(2);
  });

  it('exports only data.json when there is no photo', async () => {
    const empty: AppData = { ...base, plants: [], photos: [] };
    const missing: string[] = [];
    const entries = await collect(buildEntries(buildBackup(empty, meta), () => null, missing));
    expect(entries.map((e) => e.name)).toEqual(['data.json']);
    expect(missing).toEqual([]);
  });

  it('lists every missing photo, even when all are missing', async () => {
    const missing: string[] = [];
    await collect(buildEntries(buildBackup(base, meta), () => null, missing));
    expect(missing.sort()).toEqual(['photos/p1-1.jpg', 'photos/p1-2.jpg']);
  });
});
