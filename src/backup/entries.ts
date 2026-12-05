import { referencedPhotoPaths, type BackupFile } from './format';
import type { ByteSource } from './zip';

export type ZipEntry = { name: string; source: ByteSource | Uint8Array };

/**
 * The zip's entries: data.json first (so an import can validate before reading any photo), then
 * each referenced photo `openPhoto` can find. Photos it cannot find are pushed to `missing`.
 */
export async function* buildEntries(
  backup: BackupFile,
  openPhoto: (path: string) => ByteSource | null,
  missing: string[],
): AsyncGenerator<ZipEntry> {
  yield { name: 'data.json', source: new TextEncoder().encode(JSON.stringify(backup)) };
  for (const path of referencedPhotoPaths(backup.data)) {
    const source = openPhoto(path);
    if (source) yield { name: path, source };
    else missing.push(path);
  }
}
