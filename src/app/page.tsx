import { notFound } from "next/navigation";

import GameClient from "@/app/game-client";
import { BOARD_DATA_MAP } from "@/lib/board-data";
import { DEFAULT_BOARD_SLUG, listBoards, loadBoardFromTextFile } from "@/lib/board-file";

export default async function Home({
  searchParams,
}: {
  searchParams?: Promise<{ board?: string }>;
}) {
  const resolvedSearchParams = searchParams ? await searchParams : undefined;
  const boards = await listBoards();
  const selectedSlug = resolvedSearchParams?.board ?? DEFAULT_BOARD_SLUG;
  const currentBoard = boards.find((entry) => entry.slug === selectedSlug);

  if (!currentBoard) {
    notFound();
  }

  const boardData = BOARD_DATA_MAP[selectedSlug];
  if (!boardData) {
    throw new Error(`Missing generated board data for "${selectedSlug}"`);
  }

  const board = await loadBoardFromTextFile(selectedSlug);

  return (
    <GameClient
      key={selectedSlug}
      board={board}
      boardData={boardData}
      boardName={currentBoard.title}
      boards={boards}
      currentBoardSlug={selectedSlug}
    />
  );
}
