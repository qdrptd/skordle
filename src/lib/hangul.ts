const CHO = ["ㄱ","ㄲ","ㄴ","ㄷ","ㄸ","ㄹ","ㅁ","ㅂ","ㅃ","ㅅ","ㅆ","ㅇ","ㅈ","ㅉ","ㅊ","ㅋ","ㅌ","ㅍ","ㅎ"];
const JUNG = ["ㅏ","ㅐ","ㅑ","ㅒ","ㅓ","ㅔ","ㅕ","ㅖ","ㅗ","ㅘ","ㅙ","ㅚ","ㅛ","ㅜ","ㅝ","ㅞ","ㅟ","ㅠ","ㅡ","ㅢ","ㅣ"];
const JONG = ["","ㄱ","ㄲ","ㄳ","ㄴ","ㄵ","ㄶ","ㄷ","ㄹ","ㄺ","ㄻ","ㄼ","ㄽ","ㄾ","ㄿ","ㅀ","ㅁ","ㅂ","ㅄ","ㅅ","ㅆ","ㅇ","ㅈ","ㅊ","ㅋ","ㅌ","ㅍ","ㅎ"];

function isCho(c: string) { return CHO.includes(c); }
function isJung(c: string) { return JUNG.includes(c); }

export function combineJamo(jamo: string[]): string {
  let result = "";
  let i = 0;
  while (i < jamo.length) {
    if (isCho(jamo[i]) && i + 1 < jamo.length && isJung(jamo[i + 1])) {
      const c = CHO.indexOf(jamo[i]);
      const j = JUNG.indexOf(jamo[i + 1]);
      if (i + 2 < jamo.length && isCho(jamo[i + 2])) {
        const k = JONG.indexOf(jamo[i + 2]);
        if (k > 0 && (i + 3 >= jamo.length || !isJung(jamo[i + 3]))) {
          result += String.fromCharCode(0xac00 + (c * 21 + j) * 28 + k);
          i += 3;
          continue;
        }
      }
      result += String.fromCharCode(0xac00 + (c * 21 + j) * 28);
      i += 2;
    } else {
      result += jamo[i];
      i++;
    }
  }
  return result;
}

export function solve(
  grid: string[],
  dictionary: Set<string>,
  prefixes: Set<string>,
): string[] {
  const found = new Set<string>();
  const COLS = 4;
  const ROWS = Math.ceil(grid.length / COLS);
  const visited = new Array(grid.length).fill(false);
  const path: number[] = [];

  function dfs() {
    if (path.length >= 3) {
      const word = combineJamo(path.map((i) => grid[i]));
      if (dictionary.has(word)) found.add(word);
      // prefix pruning: only when word ends with complete syllable
      const last = word.charCodeAt(word.length - 1);
      if (last >= 0xac00 && last <= 0xd7af && !prefixes.has(word)) return;
    }
    if (path.length >= 12) return;

    const cur = path[path.length - 1];
    const r = Math.floor(cur / COLS),
      c = cur % COLS;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nr = r + dr,
          nc = c + dc;
        if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS) continue;
        const ni = nr * COLS + nc;
        if (visited[ni]) continue;
        visited[ni] = true;
        path.push(ni);
        dfs();
        path.pop();
        visited[ni] = false;
      }
    }
  }

  for (let i = 0; i < grid.length; i++) {
    visited[i] = true;
    path.push(i);
    dfs();
    path.pop();
    visited[i] = false;
  }

  return Array.from(found).sort();
}

export function buildPrefixes(dictionary: Set<string>): Set<string> {
  const prefixes = new Set<string>();
  for (const word of dictionary) {
    for (let i = 1; i <= word.length; i++) {
      prefixes.add(word.substring(0, i));
    }
  }
  return prefixes;
}

export function endsWithCompleteHangulSyllable(word: string) {
  if (!word) return false;
  const code = word.charCodeAt(word.length - 1);
  return code >= 0xac00 && code <= 0xd7a3;
}

export function isPureHangulWord(word: string) {
  return /^[가-힣]+$/.test(word);
}

export function hasValidWordPathStructure(jamo: string[]) {
  let index = 0;

  while (index < jamo.length) {
    if (!isCho(jamo[index])) return false;

    if (index + 1 >= jamo.length) return true;
    if (!isJung(jamo[index + 1])) return false;

    if (index + 2 >= jamo.length) return true;
    if (isJung(jamo[index + 2])) return false;

    if (index + 3 < jamo.length && isJung(jamo[index + 3])) {
      index += 2;
      continue;
    }

    index += 3;
  }

  return true;
}
