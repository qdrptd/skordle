export type BoardWord = {
  score: number;
  word: string;
};

export type BoardData = {
  board: (string | null)[][];
  generatedAt: string;
  maxScore: number;
  words: BoardWord[];
};

export type BoardListEntry = {
  slug: string;
  title: string;
};

export type BoardDataMap = Record<string, BoardData>;
