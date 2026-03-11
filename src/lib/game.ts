export const CELL = 72;
export const GAP = 10;
export const STEP = CELL + GAP;

export function flattenBoard(board: (string | null)[][]) {
  return board.flat();
}

export function gridPx(size: number) {
  if (size <= 0) return 0;
  return size * CELL + (size - 1) * GAP;
}

export function cellCenter(idx: number, cols: number) {
  return {
    x: (idx % cols) * STEP + CELL / 2,
    y: Math.floor(idx / cols) * STEP + CELL / 2,
  };
}

export function isAdjacent(a: number, b: number, cols: number) {
  const dr = Math.abs(Math.floor(a / cols) - Math.floor(b / cols));
  const dc = Math.abs((a % cols) - (b % cols));
  return dr <= 1 && dc <= 1 && a !== b;
}

export function scoreWord(word: string) {
  let score = 0;

  for (const syllable of word) {
    const code = syllable.charCodeAt(0);

    if (code < 0xac00 || code > 0xd7a3) {
      score += 1;
      continue;
    }

    const jong = (code - 0xac00) % 28;
    score += jong === 0 ? 2 : 3;
  }

  return score;
}
