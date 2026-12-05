import { Inflate } from 'fflate';

import { CHUNK, type ByteSink } from './zip';

/** Random access to the zip bytes (a file on disk, or memory in tests). */
export interface RandomSource {
  size: number;
  readAt(offset: number, length: number): Promise<Uint8Array>;
}

export type ZipEntry = {
  name: string;
  method: number;
  crc: number;
  compressedSize: number;
  size: number;
  headerOffset: number;
};

export class ZipError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ZipError';
  }
}

const MAX_ENTRIES = 50_000;
const EOCD_MIN = 22;
const MAX_COMMENT = 0xffff;

const u16 = (b: Uint8Array, o: number) => b[o] | (b[o + 1] << 8);
const u32 = (b: Uint8Array, o: number) =>
  (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32Update(crc: number, chunk: Uint8Array): number {
  let c = ~crc >>> 0;
  for (let i = 0; i < chunk.length; i++) c = CRC_TABLE[(c ^ chunk[i]) & 0xff] ^ (c >>> 8);
  return ~c >>> 0;
}

async function readExact(src: RandomSource, offset: number, length: number): Promise<Uint8Array> {
  if (offset < 0 || offset + length > src.size) throw new ZipError('Zip is cut short');
  const out = new Uint8Array(length);
  let got = 0;
  while (got < length) {
    const part = await src.readAt(offset + got, length - got);
    if (part.length === 0) throw new ZipError('Zip is cut short');
    out.set(part, got);
    got += part.length;
  }
  return out;
}

/** Lists the entries from the central directory at the end of the zip. */
export async function listZip(src: RandomSource): Promise<ZipEntry[]> {
  if (src.size < EOCD_MIN) throw new ZipError('Not a zip');
  const tailLength = Math.min(src.size, EOCD_MIN + MAX_COMMENT);
  const tail = await readExact(src, src.size - tailLength, tailLength);
  let eocd = -1;
  for (let i = tail.length - EOCD_MIN; i >= 0; i--) {
    if (u32(tail, i) === 0x06054b50 && i + EOCD_MIN + u16(tail, i + 20) === tail.length) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new ZipError('Not a zip, or cut short');
  const count = u16(tail, eocd + 10);
  const dirSize = u32(tail, eocd + 12);
  const dirOffset = u32(tail, eocd + 16);
  if (count === 0xffff || dirSize === 0xffffffff || dirOffset === 0xffffffff)
    throw new ZipError('Zip64 is not supported');
  if (count > MAX_ENTRIES) throw new ZipError('Too many entries');
  if (dirOffset + dirSize > src.size - tailLength + eocd) throw new ZipError('Bad directory');
  const dir = await readExact(src, dirOffset, dirSize);

  const entries: ZipEntry[] = [];
  let pos = 0;
  for (let i = 0; i < count; i++) {
    if (pos + 46 > dir.length || u32(dir, pos) !== 0x02014b50) throw new ZipError('Bad directory');
    const flags = u16(dir, pos + 8);
    const nameLength = u16(dir, pos + 28);
    const skip = nameLength + u16(dir, pos + 30) + u16(dir, pos + 32);
    if (pos + 46 + skip > dir.length) throw new ZipError('Bad directory');
    if (flags & 1) throw new ZipError('Encrypted entries are not supported');
    const compressedSize = u32(dir, pos + 20);
    const size = u32(dir, pos + 24);
    const headerOffset = u32(dir, pos + 42);
    if (compressedSize === 0xffffffff || size === 0xffffffff || headerOffset === 0xffffffff)
      throw new ZipError('Zip64 is not supported');
    entries.push({
      name: new TextDecoder().decode(dir.subarray(pos + 46, pos + 46 + nameLength)),
      method: u16(dir, pos + 10),
      crc: u32(dir, pos + 16),
      compressedSize,
      size,
      headerOffset,
    });
    pos += 46 + skip;
  }
  return entries;
}

/**
 * Streams one entry's bytes to `sink`, in chunks, then checks its size and CRC against the
 * central directory. Throws if anything differs, so a corrupted photo is never accepted.
 */
export async function extractEntry(
  src: RandomSource,
  entry: ZipEntry,
  sink: ByteSink,
): Promise<void> {
  if (entry.method !== 0 && entry.method !== 8) throw new ZipError('Unsupported compression');
  const header = await readExact(src, entry.headerOffset, 30);
  if (u32(header, 0) !== 0x04034b50) throw new ZipError('Bad entry header');
  const start = entry.headerOffset + 30 + u16(header, 26) + u16(header, 28);
  if (start + entry.compressedSize > src.size) throw new ZipError('Zip is cut short');

  let written = 0;
  let crc = 0;
  let pending: Promise<void> = Promise.resolve();
  let failure: Error | null = null;
  const emit = (data: Uint8Array) => {
    if (data.length === 0) return;
    written += data.length;
    if (written > entry.size) {
      failure = new ZipError('Entry larger than announced');
      return;
    }
    crc = crc32Update(crc, data);
    pending = pending.then(() => sink.write(data));
  };
  const inflate =
    entry.method === 8
      ? new Inflate((data, final) => {
          emit(data);
          if (final) emit(new Uint8Array(0));
        })
      : null;

  let read = 0;
  while (read < entry.compressedSize) {
    const chunk = await readExact(src, start + read, Math.min(CHUNK, entry.compressedSize - read));
    read += chunk.length;
    if (inflate) inflate.push(chunk, read === entry.compressedSize);
    else emit(chunk);
    await pending;
    if (failure) throw failure;
  }
  await pending;
  if (failure) throw failure;
  if (written !== entry.size) throw new ZipError('Entry size mismatch');
  if (crc !== entry.crc) throw new ZipError('Entry is corrupted');
  await sink.close?.();
}
