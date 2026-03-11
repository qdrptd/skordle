import { readFile } from "node:fs/promises";
import path from "node:path";

export const BOARD_TEXT_PATH = path.join(process.cwd(), "boards", "current-board.txt");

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

export async function loadBoardFromTextFile() {
  const source = await readFile(BOARD_TEXT_PATH, "utf8");
  return parseBoardText(source);
}
