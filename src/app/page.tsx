import { BOARD_DATA } from "@/lib/board-data";
import GameClient from "@/app/game-client";
import { loadBoardFromTextFile } from "@/lib/board-file";

export default async function Home() {
  const board = await loadBoardFromTextFile();

  return <GameClient board={board} boardData={BOARD_DATA} />;
}
