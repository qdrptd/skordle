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
