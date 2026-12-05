/** Folder operations the import needs; names are relative to the documents folder. */
export interface Fs {
  exists(name: string): boolean;
  makeDir(name: string): void;
  /** Renames a folder in place (same parent). The target must not exist. */
  rename(from: string, to: string): void;
  remove(name: string): void;
}

export type SwapNames = { live: string; staged: string; backup: string };

/**
 * Puts the staged folder in place of the live one and drops the old one. Every step checks what
 * is on disk, so it can be run again after a crash at any point and ends in the same state.
 * Only call it once the database already points at the staged photos.
 */
export function finishSwap(fs: Fs, names: SwapNames): void {
  if (fs.exists(names.staged)) {
    if (fs.exists(names.live)) {
      if (fs.exists(names.backup)) fs.remove(names.backup);
      fs.rename(names.live, names.backup);
    }
    fs.rename(names.staged, names.live);
  }
  if (fs.exists(names.backup)) fs.remove(names.backup);
}

/** Cleans up what an import that never reached the database may have left behind. */
export function discardUnfinishedImport(fs: Fs, names: SwapNames): void {
  if (fs.exists(names.staged)) fs.remove(names.staged);
  if (fs.exists(names.backup)) {
    if (fs.exists(names.live)) fs.remove(names.backup);
    else fs.rename(names.backup, names.live);
  }
}
