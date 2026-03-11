import { readFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";

const ROOT = process.cwd();
const ENV_PATH = path.join(ROOT, ".env.local");
const API_BASE_URL = "https://stdict.korean.go.kr/api/search.do";
const DEFAULT_WORDS = ["사과", "학교", "가마", "가막"];
const DEFAULT_CASES = [
  {
    label: "stdict-exact-current",
    params: {
      advanced: "y",
      method: "exact",
      num: "10",
      part: "word",
      req_type: "xml",
      sort: "dict",
      target: "1",
      type1: "word",
    },
  },
  {
    label: "stdict-basic-no-method",
    params: {
      num: "10",
      part: "word",
      req_type: "xml",
      sort: "dict",
    },
  },
  {
    label: "stdict-start-current",
    params: {
      advanced: "y",
      method: "start",
      num: "10",
      part: "word",
      req_type: "xml",
      sort: "dict",
      target: "1",
      type1: "word",
    },
  },
];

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

function extractOne(xml, tag) {
  const match = xml.match(new RegExp(`<${tag}>([\\s\\S]*?)<\\/${tag}>`));
  return match ? decodeXml(match[1]).trim() : null;
}

function extractWords(xml) {
  return Array.from(xml.matchAll(/<word>([\s\S]*?)<\/word>/g), ([, word]) =>
    normalizeDictionaryWord(word),
  );
}

function preview(text, size = 500) {
  return text.replace(/\s+/g, " ").trim().slice(0, size);
}

function maskKey(url) {
  return url.replace(/key=([^&]+)/, (_, key) => `key=${key.slice(0, 6)}...`);
}

async function runCase(apiKey, word, testCase) {
  const params = new URLSearchParams({
    key: apiKey,
    q: word,
    ...testCase.params,
  });
  const url = `${API_BASE_URL}?${params.toString()}`;

  console.log(`\n[debug] case=${testCase.label} word=${word}`);
  console.log(`[debug] url=${maskKey(url)}`);

  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(10000),
    });
    const text = await response.text();
    const words = extractWords(text);
    const error = extractOne(text, "error");
    const total = extractOne(text, "total");
    const description = extractOne(text, "description");
    const title = extractOne(text, "title");

    console.log(`[debug] status=${response.status} ok=${response.ok}`);
    console.log(`[debug] content-type=${response.headers.get("content-type")}`);
    console.log(`[debug] title=${title ?? "-"}`);
    console.log(`[debug] description=${description ?? "-"}`);
    console.log(`[debug] error=${error ?? "-"}`);
    console.log(`[debug] total=${total ?? "-"}`);
    console.log(`[debug] parsed-words=${JSON.stringify(words.slice(0, 10))}`);
    console.log(`[debug] body-preview=${preview(text)}`);
  } catch (error) {
    console.log(
      `[debug] fetch-error=${error instanceof Error ? error.stack ?? error.message : String(error)}`,
    );
  }
}

async function main() {
  const apiKey = await loadApiKey();
  const words = process.argv.slice(2).length > 0 ? process.argv.slice(2) : DEFAULT_WORDS;

  console.log(`[debug] testing ${words.length} words against ${DEFAULT_CASES.length} request shapes`);

  for (const word of words) {
    for (const testCase of DEFAULT_CASES) {
      await runCase(apiKey, word, testCase);
    }
  }
}

main().catch((error) => {
  console.error("[debug] failed:", error);
  process.exitCode = 1;
});
