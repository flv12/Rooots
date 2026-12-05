import { Zip, ZipPassThrough } from 'fflate';

export interface ByteSink {
  write(chunk: Uint8Array): Promise<void>;
  /** Called once when the entry's last byte has been written. */
  close?(): Promise<void> | void;
}

export interface ByteSource {
  /** Up to `max` bytes; an empty array means the end. */
  read(max: number): Promise<Uint8Array>;
}

export const CHUNK = 256 * 1024;

/** Writes entries (stored, not compressed: photos are already compressed) in the given order. */
export async function writeZip(
  sink: ByteSink,
  entries: AsyncIterable<{ name: string; source: ByteSource | Uint8Array }>,
): Promise<void> {
  const out: Uint8Array[] = [];
  let failure: Error | null = null;
  const zip = new Zip((err, chunk) => {
    if (err) failure = err;
    else out.push(chunk);
  });
  const flush = async () => {
    if (failure) throw failure;
    while (out.length) await sink.write(out.shift() as Uint8Array);
  };
  for await (const { name, source } of entries) {
    const file = new ZipPassThrough(name);
    zip.add(file);
    if (source instanceof Uint8Array) {
      file.push(source, true);
    } else {
      for (;;) {
        const chunk = await source.read(CHUNK);
        if (chunk.length === 0) {
          file.push(new Uint8Array(0), true);
          break;
        }
        file.push(chunk, false);
        await flush();
      }
    }
    await flush();
  }
  zip.end();
  await flush();
  await sink.close?.();
}
