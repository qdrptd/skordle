import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { listBoards, loadBoardFromTextFile } from "../src/lib/board-file.js";

const ROOT = process.cwd();
const ENV_PATH = path.join(ROOT, ".env.local");
const OUTPUT_PATH = path.join(ROOT, "src/lib/board-data.ts");
const API_BASE_URL = "https://stdict.korean.go.kr/api/search.do";
const MIN_PATH_LENGTH = 3;
const LOG_INTERVAL = 250;
const VALIDATION_CONCURRENCY = 20;
const CHO = ["ㄱ", "ㄲ", "ㄴ", "ㄷ", "ㄸ", "ㄹ", "ㅁ", "ㅂ", "ㅃ", "ㅅ", "ㅆ", "ㅇ", "ㅈ", "ㅉ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ"];
const JUNG = ["ㅏ", "ㅐ", "ㅑ", "ㅒ", "ㅓ", "ㅔ", "ㅕ", "ㅖ", "ㅗ", "ㅘ", "ㅙ", "ㅚ", "ㅛ", "ㅜ", "ㅝ", "ㅞ", "ㅟ", "ㅠ", "ㅡ", "ㅢ", "ㅣ"];
const JONG = ["", "ㄱ", "ㄲ", "ㄳ", "ㄴ", "ㄵ", "ㄶ", "ㄷ", "ㄹ", "ㄺ", "ㄻ", "ㄼ", "ㄽ", "ㄾ", "ㄿ", "ㅀ", "ㅁ", "ㅂ", "ㅄ", "ㅅ", "ㅆ", "ㅇ", "ㅈ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ"];

const exactCache = new Map();

function isCho(char) {
  return CHO.includes(char);
}

function isJung(char) {
  return JUNG.includes(char);
}

function combineJamo(jamo) {
  let result = "";
  let index = 0;

  while (index < jamo.length) {
    if (isCho(jamo[index]) && index + 1 < jamo.length && isJung(jamo[index + 1])) {
      const choIndex = CHO.indexOf(jamo[index]);
      const jungIndex = JUNG.indexOf(jamo[index + 1]);

      if (index + 2 < jamo.length && isCho(jamo[index + 2])) {
        const jongIndex = JONG.indexOf(jamo[index + 2]);
        if (jongIndex > 0 && (index + 3 >= jamo.length || !isJung(jamo[index + 3]))) {
          result += String.fromCharCode(0xac00 + (choIndex * 21 + jungIndex) * 28 + jongIndex);
          index += 3;
          continue;
        }
      }

      result += String.fromCharCode(0xac00 + (choIndex * 21 + jungIndex) * 28);
      index += 2;
      continue;
    }

    result += jamo[index];
    index += 1;
  }

  return result;
}

function hasValidWordPathStructure(jamo) {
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

function isPureHangulWord(word) {
  return /^[가-힣]+$/.test(word);
}

function scoreWord(word) {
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

async function loadApiKey() {
  const env = await readFile(ENV_PATH, "utf8");
  const line = env
    .split("\n")
    .map((item) => item.trim())
    .find((item) => item.startsWith("STDICT_API_KEY="));

  if (!line) {
    throw new Error("STDICT_API_KEY is missing in .env.local");
  }

  return line.slice("STDICT_API_KEY=".length);
}

function decodeXml(text) {
  return text
    .replace(/^<!\[CDATA\[/, "")
    .replace(/\]\]>$/, "")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&")
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'");
}

function normalizeDictionaryWord(word) {
  return decodeXml(word).replaceAll("-", "").replaceAll("^", "").trim();
}

function parseWords(xml) {
  return Array.from(xml.matchAll(/<word>([\s\S]*?)<\/word>/g), ([, word]) =>
    normalizeDictionaryWord(word),
  );
}

async function fetchDictionaryXml(apiKey, params) {
  const searchParams = new URLSearchParams({
    advanced: "y",
    key: apiKey,
    num: "10",
    part: "word",
    req_type: "xml",
    sort: "dict",
    target: "1",
    type1: "word",
    ...params,
  });

  const response = await fetch(`${API_BASE_URL}?${searchParams.toString()}`, {
    signal: AbortSignal.timeout(8000),
  });

  if (!response.ok) {
    throw new Error(`Dictionary API request failed: ${response.status}`);
  }

  return response.text();
}

function isDictionaryWord(apiKey, word) {
  const cached = exactCache.get(word);
  if (cached) return cached;

  const promise = fetchDictionaryXml(apiKey, {
    method: "exact",
    q: word,
  }).then((xml) => parseWords(xml).some((entry) => entry === word));

  exactCache.set(word, promise);
  return promise;
}

function generateCandidates(board, rows, cols) {
  const startedAt = Date.now();
  const flatBoard = board.flat();
  const visited = new Array(flatBoard.length).fill(false);
  const pathStack = [];
  const candidates = new Set();
  let visitedNodes = 0;
  const maxPathLength = flatBoard.filter((cell) => cell !== null).length;

  console.log("[board-gen] candidate generation started");

  function dfs() {
    visitedNodes += 1;

    const sequence = pathStack.map((index) => flatBoard[index]).filter((char) => char !== null);
    if (!hasValidWordPathStructure(sequence)) return;

    if (visitedNodes % 10000 === 0) {
      console.log(
        `[board-gen] explored ${visitedNodes.toLocaleString()} path states, ${candidates.size.toLocaleString()} candidates`,
      );
    }

    if (pathStack.length >= MIN_PATH_LENGTH) {
      const formed = combineJamo(sequence);
      if (isPureHangulWord(formed) && Array.from(formed).length >= 2) {
        candidates.add(formed);
      }
    }

    if (pathStack.length >= maxPathLength) return;

    const current = pathStack[pathStack.length - 1];
    const row = Math.floor(current / cols);
    const col = current % cols;

    for (let dr = -1; dr <= 1; dr += 1) {
      for (let dc = -1; dc <= 1; dc += 1) {
        if (dr === 0 && dc === 0) continue;

        const nextRow = row + dr;
        const nextCol = col + dc;

        if (
          nextRow < 0 ||
          nextCol < 0 ||
          nextCol >= cols ||
          nextRow >= rows
        ) {
          continue;
        }

        const nextIndex = nextRow * cols + nextCol;
        if (flatBoard[nextIndex] === null) continue;
        if (visited[nextIndex]) continue;

        visited[nextIndex] = true;
        pathStack.push(nextIndex);
        dfs();
        pathStack.pop();
        visited[nextIndex] = false;
      }
    }
  }

  for (let index = 0; index < flatBoard.length; index += 1) {
    if (flatBoard[index] === null) continue;
    visited[index] = true;
    pathStack.push(index);
    dfs();
    pathStack.pop();
    visited[index] = false;
  }

  const words = Array.from(candidates).sort((left, right) => {
    const lengthDiff = Array.from(left).length - Array.from(right).length;
    return lengthDiff === 0 ? left.localeCompare(right, "ko") : lengthDiff;
  });

  console.log(
    `[board-gen] candidate generation finished in ${Date.now() - startedAt}ms with ${words.length.toLocaleString()} candidates`,
  );

  return words;
}

async function validateCandidates(apiKey, candidates) {
  const startedAt = Date.now();
  const found = [];
  let nextIndex = 0;
  let processed = 0;

  console.log(
    `[board-gen] dictionary validation started for ${candidates.length.toLocaleString()} candidates`,
  );

  async function worker(workerIndex) {
    while (nextIndex < candidates.length) {
      const currentIndex = nextIndex;
      nextIndex += 1;

      const word = candidates[currentIndex];
      const ok = await isDictionaryWord(apiKey, word);

      processed += 1;
      if (ok) {
        found.push({ score: scoreWord(word), word });
      }

      if (processed % LOG_INTERVAL === 0 || processed === candidates.length) {
        console.log(
          `[board-gen] worker ${workerIndex} validated ${processed.toLocaleString()}/${candidates.length.toLocaleString()} candidates, found ${found.length.toLocaleString()} words`,
        );
      }
    }
  }

  await Promise.all(
    Array.from({ length: VALIDATION_CONCURRENCY }, (_, index) => worker(index + 1)),
  );

  console.log(
    `[board-gen] dictionary validation finished in ${Date.now() - startedAt}ms with ${found.length.toLocaleString()} words`,
  );

  return found.sort((left, right) => left.word.localeCompare(right.word, "ko"));
}

async function main() {
  const startedAt = Date.now();
  const apiKey = await loadApiKey();
  const boards = await listBoards();
  const generatedAt = new Date().toISOString();
  const boardDataMap = {};

  for (const entry of boards) {
    console.log(`[board-gen] generating ${entry.slug}`);
    const board = await loadBoardFromTextFile(entry.slug);
    const rows = board.length;
    const cols = Math.max(...board.map((row) => row.length));
    const candidates = generateCandidates(board, rows, cols);
    const words = await validateCandidates(apiKey, candidates);
    const maxScore = words.reduce((sum, item) => sum + item.score, 0);

    boardDataMap[entry.slug] = {
      board,
      generatedAt,
      maxScore,
      words,
    };
  }

  const output = `import type { BoardDataMap } from "@/lib/board-types";\n\nexport const BOARD_DATA_MAP: BoardDataMap = ${JSON.stringify(
    boardDataMap,
    null,
    2,
  )
    .replace(/"([^"]+)": \{/g, (_, key) => `${JSON.stringify(key)}: {`)
    .replace(/"board": \[/g, "board: [")
    .replace(/"generatedAt":/g, "generatedAt:")
    .replace(/"maxScore":/g, "maxScore:")
    .replace(/"words": \[/g, "words: [")
    .replace(/"score":/g, "score:")
    .replace(/"word":/g, "word:")} as const satisfies BoardDataMap;\n`;

  await writeFile(OUTPUT_PATH, output, "utf8");
  console.log(
    `[board-gen] wrote ${boards.length.toLocaleString()} board datasets to ${path.relative(ROOT, OUTPUT_PATH)} in ${Date.now() - startedAt}ms`,
  );
}

main().catch((error) => {
  console.error("[board-gen] failed:", error);
  process.exitCode = 1;
});
