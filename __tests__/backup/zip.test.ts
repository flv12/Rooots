import { CHUNK, writeZip, type ByteSink, type ByteSource } from '@/backup/zip';
import { extractEntry, listZip, type RandomSource } from '@/backup/zip-read';

const memorySink = () => {
  const chunks: Uint8Array[] = [];
  const sink: ByteSink = {
    async write(c) {
      chunks.push(c);
    },
  };
  const bytes = () => {
    const out = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
    let o = 0;
    for (const c of chunks) {
      out.set(c, o);
      o += c.length;
    }
    return out;
  };
  return { sink, bytes };
};

const memorySource = (bytes: Uint8Array, step = 5000): ByteSource => {
  let pos = 0;
  return {
    async read(max) {
      const n = Math.min(max, step, bytes.length - pos);
      const out = bytes.slice(pos, pos + n);
      pos += n;
      return out;
    },
  };
};

const pseudoRandom = (length: number): Uint8Array => {
  const out = new Uint8Array(length);
  let x = 12345;
  for (let i = 0; i < length; i++) {
    x = (x * 1103515245 + 12345) & 0x7fffffff;
    out[i] = x >> 16;
  }
  return out;
};

async function* entries(list: { name: string; data: Uint8Array; streamed?: boolean }[]) {
  for (const e of list) {
    yield { name: e.name, source: e.streamed ? memorySource(e.data, CHUNK) : e.data };
  }
}

const sample = () => [
  { name: 'data.json', data: new TextEncoder().encode('{"hello":"world","pad":"0123456789"}') },
  { name: 'photos/a.jpg', data: pseudoRandom(700_000), streamed: true },
  { name: 'photos/b.jpg', data: new Uint8Array(0), streamed: true },
];

async function zipBytes(list = sample()): Promise<Uint8Array> {
  const out = memorySink();
  await writeZip(out.sink, entries(list));
  return out.bytes();
}

const sameBytes = (a: Uint8Array, b: Uint8Array) =>
  a.length === b.length && a.every((v, i) => v === b[i]);

const randomSource = (bytes: Uint8Array): RandomSource => ({
  size: bytes.length,
  async readAt(offset, length) {
    return bytes.slice(offset, Math.min(bytes.length, offset + Math.min(length, 7000)));
  },
});

async function extract(bytes: Uint8Array, name: string): Promise<Uint8Array> {
  const src = randomSource(bytes);
  const entry = (await listZip(src)).find((e) => e.name === name)!;
  const out = memorySink();
  await extractEntry(src, entry, out.sink);
  return out.bytes();
}

describe('zip reading', () => {
  it('lists entries in order and extracts them byte for byte', async () => {
    const list = sample();
    const bytes = await zipBytes(list);
    const names = (await listZip(randomSource(bytes))).map((e) => e.name);
    expect(names).toEqual(['data.json', 'photos/a.jpg', 'photos/b.jpg']);
    for (const e of list)
      expect(Array.from(await extract(bytes, e.name))).toEqual(Array.from(e.data));
  });

  it('keeps a photo that contains zip signatures byte for byte', async () => {
    const sig = [
      0x50, 0x4b, 0x07, 0x08, 0x50, 0x4b, 0x01, 0x02, 0x50, 0x4b, 0x03, 0x04, 0x50, 0x4b, 0x05,
      0x06,
    ];
    const photo = new Uint8Array([...pseudoRandom(300_000), ...sig, ...pseudoRandom(300_000)]);
    const bytes = await zipBytes([
      { name: 'data.json', data: new TextEncoder().encode('{}') },
      { name: 'photos/x.jpg', data: photo, streamed: true },
    ]);
    const got = await extract(bytes, 'photos/x.jpg');
    expect(got.length).toBe(photo.length);
    expect(sameBytes(got, photo)).toBe(true);
  });

  it('rejects an entry whose bytes were altered (CRC)', async () => {
    const bytes = await zipBytes();
    const src = randomSource(bytes);
    const entry = (await listZip(src)).find((e) => e.name === 'photos/a.jpg')!;
    const flipped = bytes.slice();
    flipped[entry.headerOffset + 30 + 'photos/a.jpg'.length + 1000] ^= 0xff;
    await expect(extractEntry(randomSource(flipped), entry, { async write() {} })).rejects.toThrow(
      'corrupted',
    );
  });

  it('closes the sink once the entry is complete', async () => {
    const bytes = await zipBytes();
    const src = randomSource(bytes);
    const entry = (await listZip(src))[1];
    const events: string[] = [];
    await extractEntry(src, entry, {
      async write() {
        events.push('write');
      },
      close() {
        events.push('close');
      },
    });
    expect(events.at(-1)).toBe('close');
    expect(events.filter((e) => e === 'close')).toHaveLength(1);
  });

  it('rejects a truncated zip and bytes that are not a zip', async () => {
    const bytes = await zipBytes();
    await expect(listZip(randomSource(bytes.slice(0, bytes.length - 30)))).rejects.toThrow();
    await expect(listZip(randomSource(pseudoRandom(5000)))).rejects.toThrow();
    await expect(listZip(randomSource(new Uint8Array(3)))).rejects.toThrow();
  });
});
