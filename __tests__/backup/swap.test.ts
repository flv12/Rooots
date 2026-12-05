import { discardUnfinishedImport, finishSwap, type Fs } from '@/backup/swap';

const fakeFs = (initial: string[], crashAfter?: number) => {
  const dirs = new Set(initial);
  let ops = 0;
  const step = () => {
    if (crashAfter !== undefined && ops++ >= crashAfter) throw new Error('crash');
  };
  const fs: Fs = {
    exists: (p) => dirs.has(p),
    makeDir: (p) => void dirs.add(p),
    rename(from, to) {
      step();
      if (!dirs.has(from)) throw new Error(`no ${from}`);
      if (dirs.has(to)) throw new Error(`${to} exists`);
      dirs.delete(from);
      dirs.add(to);
    },
    remove(p) {
      step();
      dirs.delete(p);
    },
  };
  return { fs, dirs };
};
const names = { live: 'photos', staged: 'photos.new', backup: 'photos.old' };

describe('finishSwap', () => {
  it('replaces the live folder with the staged one', () => {
    const { fs, dirs } = fakeFs(['photos', 'photos.new']);
    finishSwap(fs, names);
    expect([...dirs]).toEqual(['photos']);
  });

  it('works when there was no live folder', () => {
    const { fs, dirs } = fakeFs(['photos.new']);
    finishSwap(fs, names);
    expect([...dirs]).toEqual(['photos']);
  });

  it('is a no-op once finished', () => {
    const { fs, dirs } = fakeFs(['photos']);
    finishSwap(fs, names);
    expect([...dirs]).toEqual(['photos']);
  });

  it('ends in the same state when a crash interrupts it at any step and it is run again', () => {
    for (let crashAt = 0; crashAt < 4; crashAt++) {
      const { dirs } = (() => {
        const first = fakeFs(['photos', 'photos.new'], crashAt);
        try {
          finishSwap(first.fs, names);
        } catch {
          // Simulated crash: the second run starts from whatever is on disk.
        }
        const second = fakeFs([...first.dirs]);
        finishSwap(second.fs, names);
        return second;
      })();
      expect([...dirs]).toEqual(['photos']);
    }
  });
});

describe('discardUnfinishedImport', () => {
  it('drops the staged folder and keeps the live one', () => {
    const { fs, dirs } = fakeFs(['photos', 'photos.new']);
    discardUnfinishedImport(fs, names);
    expect([...dirs]).toEqual(['photos']);
  });

  it('brings photos.old back when the live folder is missing', () => {
    const { fs, dirs } = fakeFs(['photos.old', 'photos.new']);
    discardUnfinishedImport(fs, names);
    expect([...dirs]).toEqual(['photos']);
  });
});
