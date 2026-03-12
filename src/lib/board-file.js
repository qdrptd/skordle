import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

export const BOARDS_DIR_PATH = path.join(process.cwd(), "boards");
export const DEFAULT_BOARD_SLUG = "current-board";

export function getBoardTextPath(slug = DEFAULT_BOARD_SLUG) {
  return path.join(BOARDS_DIR_PATH, `${slug}.txt`);
}

export function parseBoardText(source) {
  const lines = source
    .split("\n")
    .map((line) => line.replace(/\r$/, ""))
    .filter((line) => {
      const trimmed = line.trim();
      return trimmed.length > 0 && !trimmed.startsWith("#");
    });

  if (lines.length === 0) {
    throw new Error("Board file must contain at least one row");
  }

  const width = Math.max(...lines.map((line) => Array.from(line).length));
  const rows = lines.map((line) => {
    const chars = Array.from(line);

    return Array.from({ length: width }, (_, index) => {
      const char = chars[index];

      if (char == null) return null;
      if (/\s/.test(char)) return null;
      return char;
    });
  });

  if (!rows.some((row) => row.some((cell) => cell !== null))) {
    throw new Error("Board file must contain at least one cell");
  }

  return rows;
}

export async function listBoards() {
  const entries = await readdir(BOARDS_DIR_PATH, { withFileTypes: true });

  return entries
    .filter((entry) => entry.isFile() && entry.name.endsWith(".txt"))
    .map((entry) => {
      const title = entry.name.slice(0, -".txt".length);
      return {
        slug: title,
        title,
      };
    })
    .sort((left, right) => {
      if (left.slug === DEFAULT_BOARD_SLUG) return -1;
      if (right.slug === DEFAULT_BOARD_SLUG) return 1;
      return left.title.localeCompare(right.title, "ko");
    });
}

export async function loadBoardFromTextFile(slug = DEFAULT_BOARD_SLUG) {
  const source = await readFile(getBoardTextPath(slug), "utf8");
  return parseBoardText(source);
}
