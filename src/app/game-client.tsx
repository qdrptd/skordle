"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import Link from "next/link";

import type { BoardData, BoardListEntry, BoardWord } from "@/lib/board-types";
import {
  CELL,
  GAP,
  cellCenter,
  flattenBoard,
  gridPx,
  isAdjacent,
  scoreWord,
} from "@/lib/game";
import { combineJamo } from "@/lib/hangul";

type FloatingScore = {
  id: number;
  points: number;
};

type FloatingNotice = {
  id: number;
  kind: "duplicate" | "short";
  text: string;
};

type RecentAttempt = {
  kind: "success" | "failure" | "duplicate" | "short";
  score?: number;
  word: string;
};

type SavedProgress = {
  foundWords: BoardWord[];
  recentAttempt: RecentAttempt | null;
  score: number;
};

const STORAGE_PREFIX = "skordle-progress:";

export default function GameClient({
  board,
  boardData,
  boardName,
  boards,
  currentBoardSlug,
}: {
  board: (string | null)[][];
  boardData: BoardData;
  boardName: string;
  boards: BoardListEntry[];
  currentBoardSlug: string;
}) {
  const rows = board.length;
  const cols = Math.max(...board.map((row) => row.length));
  const flatBoard = flattenBoard(board);
  const gridWidth = gridPx(cols);
  const gridHeight = gridPx(rows);
  const [answerWords] = useState<BoardWord[]>(boardData.words);
  const [foundWords, setFoundWords] = useState<BoardWord[]>([]);
  const [message, setMessage] = useState(
    `${boardData.words.length}개의 사전 등재 단어를 찾을 수 있습니다.`,
  );
  const [floatingScores, setFloatingScores] = useState<FloatingScore[]>([]);
  const [floatingNotices, setFloatingNotices] = useState<FloatingNotice[]>([]);
  const [recentAttempt, setRecentAttempt] = useState<RecentAttempt | null>(null);
  const [path, setPath] = useState<number[]>([]);
  const [score, setScore] = useState(0);
  const [storageReady, setStorageReady] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const dragging = useRef(false);
  const floatingScoreId = useRef(0);
  const floatingNoticeId = useRef(0);
  const messageTimer = useRef<number | null>(null);
  const pathRef = useRef<number[]>([]);
  const answersRef = useRef(new Map(boardData.words.map((entry) => [entry.word, entry])));
  const foundRef = useRef(new Set<string>());
  const maxScore = answerWords.reduce((sum, entry) => sum + scoreWord(entry.word), 0);
  const storageKey = `${STORAGE_PREFIX}${JSON.stringify({
    boardName,
    board,
    generatedAt: boardData.generatedAt,
  })}`;

  const formed = path.length >= 1
    ? combineJamo(path.map((index) => flatBoard[index]).filter((char): char is string => char !== null))
    : "";
  const foundWordSet = new Set(foundWords.map((entry) => entry.word));
  const groupedProgress = Array.from(
    answerWords.reduce((groups, entry) => {
      const cells = scoreWord(entry.word);
      const group = groups.get(cells) ?? { cells, found: [], remaining: [] as BoardWord[] };

      if (foundWordSet.has(entry.word)) {
        group.found.push(entry);
      } else {
        group.remaining.push(entry);
      }

      groups.set(cells, group);
      return groups;
    }, new Map<number, { cells: number; found: BoardWord[]; remaining: BoardWord[] }>()).values(),
  ).sort((left, right) => left.cells - right.cells);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(storageKey);

      if (!raw) {
        setStorageReady(true);
        return;
      }

      const saved = JSON.parse(raw) as SavedProgress;
      const restoredWords = Array.isArray(saved.foundWords)
        ? saved.foundWords.filter((entry) => answersRef.current.has(entry.word))
        : [];
      const restoredScore = typeof saved.score === "number"
        ? saved.score
        : restoredWords.reduce((sum, entry) => sum + entry.score, 0);

      foundRef.current = new Set(restoredWords.map((entry) => entry.word));
      setFoundWords(restoredWords);
      setScore(restoredScore);
      setRecentAttempt(saved.recentAttempt ?? null);
      setMessage(
        restoredWords.length > 0
          ? `${restoredWords.length} / ${answerWords.length} 단어 발견`
          : `${boardData.words.length}개의 사전 등재 단어를 찾을 수 있습니다.`,
      );
    } catch {
      window.localStorage.removeItem(storageKey);
    } finally {
      setStorageReady(true);
    }
  }, [answerWords.length, boardData.words.length, storageKey]);

  useEffect(() => {
    if (!storageReady) return;

    const payload: SavedProgress = {
      foundWords,
      recentAttempt,
      score,
    };

    window.localStorage.setItem(storageKey, JSON.stringify(payload));
  }, [foundWords, recentAttempt, score, storageKey, storageReady]);

  useEffect(() => {
    return () => {
      if (messageTimer.current) {
        window.clearTimeout(messageTimer.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!drawerOpen) return undefined;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setDrawerOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [drawerOpen]);

  function flashMessage(nextMessage: string) {
    setMessage(nextMessage);

    if (messageTimer.current) {
      window.clearTimeout(messageTimer.current);
    }

    messageTimer.current = window.setTimeout(() => {
      setMessage(`${foundRef.current.size} / ${answerWords.length} 단어 발견`);
    }, 1800);
  }

  function showFloatingScore(points: number) {
    const id = floatingScoreId.current + 1;
    floatingScoreId.current = id;
    setFloatingScores((current) => [...current, { id, points }]);

    window.setTimeout(() => {
      setFloatingScores((current) => current.filter((entry) => entry.id !== id));
    }, 900);
  }

  function showFloatingDuplicateNotice() {
    const id = floatingNoticeId.current + 1;
    floatingNoticeId.current = id;
    setFloatingNotices((current) => [
      ...current,
      { id, kind: "duplicate", text: "이미 찾은 단어입니다" },
    ]);

    window.setTimeout(() => {
      setFloatingNotices((current) => current.filter((entry) => entry.id !== id));
    }, 1200);
  }

  function showFloatingShortNotice() {
    const id = floatingNoticeId.current + 1;
    floatingNoticeId.current = id;
    setFloatingNotices((current) => [
      ...current,
      { id, kind: "short", text: "단어가 너무 짧습니다" },
    ]);

    window.setTimeout(() => {
      setFloatingNotices((current) => current.filter((entry) => entry.id !== id));
    }, 1200);
  }

  function submitWord(word: string, points: number) {
    const answer = answersRef.current.get(word);

    if (!answer) {
      setRecentAttempt({ kind: "failure", word });
      flashMessage(`"${word}"은(는) 이번 판에서 만들 수 있는 사전 단어가 아닙니다.`);
      return;
    }

    if (foundRef.current.has(word)) {
      setRecentAttempt({ kind: "duplicate", word });
      showFloatingDuplicateNotice();
      flashMessage(`"${word}"은(는) 이미 찾았습니다.`);
      return;
    }

    foundRef.current.add(word);
    const foundEntry = { ...answer, score: points };
    setFoundWords((current) => [foundEntry, ...current]);
    setRecentAttempt({ kind: "success", score: points, word });
    setScore((current) => current + points);
    showFloatingScore(points);
    flashMessage(`"${word}" 성공 +${points}점`);
  }

  const handlePointerMove = useEffectEvent((event: PointerEvent) => {
    if (!dragging.current) return;

    const element = document.elementFromPoint(event.clientX, event.clientY);
    const cell = element?.closest<HTMLElement>("[data-cell]");
    if (!cell) return;

    const index = Number(cell.dataset.cell);
    const currentPath = pathRef.current;

    if (currentPath.includes(index)) {
      if (currentPath.indexOf(index) === currentPath.length - 2) {
        const nextPath = currentPath.slice(0, -1);
        pathRef.current = nextPath;
        setPath(nextPath);
      }
      return;
    }

    if (isAdjacent(currentPath[currentPath.length - 1], index, cols)) {
      const nextPath = [...currentPath, index];
      pathRef.current = nextPath;
      setPath(nextPath);
    }
  });

  const handlePointerUp = useEffectEvent(() => {
    if (!dragging.current) return;

    const currentPath = pathRef.current;
    if (currentPath.length >= 4) {
      submitWord(combineJamo(
        currentPath.map((index) => flatBoard[index]).filter((char): char is string => char !== null),
      ), currentPath.length);
    } else if (currentPath.length >= 2) {
      setRecentAttempt({ kind: "short", word: "" });
      showFloatingShortNotice();
      flashMessage("단어가 너무 짧습니다.");
    }

    dragging.current = false;
    pathRef.current = [];
    setPath([]);
  });

  useEffect(() => {
    const move = (event: PointerEvent) => handlePointerMove(event);
    const up = () => handlePointerUp();

    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
  }, []);

  function startPath(index: number) {
    dragging.current = true;
    pathRef.current = [index];
    setPath([index]);
  }

  const remainingCount = Math.max(answerWords.length - foundWords.length, 0);

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top,#fff7d6_0%,#f6efe2_38%,#d5e4da_100%)] px-5 py-8 text-stone-900">
      <div
        className={`fixed inset-0 z-40 bg-stone-950/35 transition ${drawerOpen ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"}`}
        aria-hidden={!drawerOpen}
        onClick={() => setDrawerOpen(false)}
      />
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[min(22rem,calc(100vw-2rem))] flex-col border-r border-white/60 bg-[#f7f0e2]/95 px-5 py-5 shadow-[0_24px_80px_rgba(28,25,23,0.28)] backdrop-blur transition-transform duration-300 ${drawerOpen ? "translate-x-0" : "-translate-x-full"}`}
        aria-hidden={!drawerOpen}
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-emerald-700/70">
              Puzzle List
            </p>
            <h2 className="mt-2 text-2xl font-black tracking-[-0.04em] text-stone-900">
              퍼즐 선택
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            className="rounded-full border border-stone-300 bg-white px-3 py-2 text-sm font-bold text-stone-700"
            aria-label="퍼즐 목록 닫기"
          >
            닫기
          </button>
        </div>

        <div className="mt-5 flex-1 overflow-y-auto">
          <div className="grid gap-2">
            {boards.map((entry) => {
              const active = entry.slug === currentBoardSlug;

              return (
                <Link
                  key={entry.slug}
                  href={`/?board=${encodeURIComponent(entry.slug)}`}
                  onClick={() => setDrawerOpen(false)}
                  className={`rounded-[20px] border px-4 py-3 text-left transition ${
                    active
                      ? "border-emerald-500 bg-emerald-100 text-emerald-900"
                      : "border-white/80 bg-white/80 text-stone-700 hover:border-stone-300 hover:bg-white"
                  }`}
                >
                  <p className="text-base font-black tracking-[-0.03em]">{entry.title}</p>
                  <p className="mt-1 text-sm opacity-70">
                    {active ? "현재 플레이 중" : "이 퍼즐 열기"}
                  </p>
                </Link>
              );
            })}
          </div>
        </div>
      </aside>

      <div className="mx-auto flex max-w-6xl flex-col gap-6 lg:flex-row">
        <section className="rounded-[32px] border border-white/70 bg-white/72 p-6 shadow-[0_24px_80px_rgba(48,55,45,0.14)] backdrop-blur md:p-8">
          <div className="mb-6 flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className="mt-1 inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-white/80 bg-white/90 text-stone-700 shadow-[0_12px_30px_rgba(15,23,42,0.08)] transition hover:-translate-y-0.5 hover:border-stone-300"
                aria-label="퍼즐 목록 열기"
              >
                <span className="flex flex-col gap-1.5">
                  <span className="block h-0.5 w-5 rounded-full bg-current" />
                  <span className="block h-0.5 w-5 rounded-full bg-current" />
                  <span className="block h-0.5 w-5 rounded-full bg-current" />
                </span>
              </button>
              <div>
                <p className="text-sm font-semibold uppercase tracking-[0.24em] text-emerald-700/70">
                  Korean Board Hunt
                </p>
                <h1 className="mt-2 text-4xl font-black tracking-[-0.04em] text-stone-900">
                  Skordle
                </h1>
                <p className="mt-3 inline-flex rounded-full bg-amber-100 px-3 py-1 text-sm font-bold text-amber-800">
                  {boardName}
                </p>
                <p className="mt-3 max-w-md text-sm leading-6 text-stone-600">
                  가로, 세로, 대각선으로 이어진 자모를 드래그해 사전에 등재된 단어를 찾으세요.
                </p>
              </div>
            </div>
          </div>

          <div className="mb-5 grid grid-cols-3 gap-3">
            <StatCard label="점수" value={`${score}`} accent="text-amber-600" />
            <StatCard
              label="발견"
              value={`${foundWords.length} / ${answerWords.length || "-"}`}
              accent="text-emerald-700"
            />
            <StatCard
              label="남은 단어"
              value={`${remainingCount}`}
              accent="text-sky-700"
            />
          </div>

          <div className="relative mb-5 flex min-h-[84px] items-center justify-center rounded-[24px] border border-stone-200 bg-white px-5 py-4 text-center text-xl font-bold tracking-[-0.03em] text-stone-900">
            <div className="pointer-events-none absolute inset-x-0 top-1/2 z-10 flex -translate-y-1/2 justify-center">
              {floatingScores.map((entry) => (
                <div
                  key={entry.id}
                  className="animate-[score-pop_900ms_ease-out_forwards] rounded-full bg-emerald-500 px-4 py-2 text-sm font-black text-white shadow-[0_16px_30px_rgba(16,185,129,0.35)]"
                >
                  + {entry.points}점
                </div>
              ))}
              {floatingNotices.map((entry) => (
                <div
                  key={entry.id}
                  className="animate-[score-pop_1200ms_ease-out_forwards] rounded-full bg-stone-900 px-4 py-2 text-sm font-black text-white shadow-[0_16px_30px_rgba(28,25,23,0.28)]"
                >
                  {entry.text}
                </div>
              ))}
            </div>
            {formed ? (
              formed
            ) : recentAttempt ? (
              <div className="flex justify-center">
                {recentAttempt.kind === "success" && (
                  <span className="rounded-full bg-emerald-100 px-4 py-2 text-base font-bold text-emerald-800">
                    {recentAttempt.word}
                  </span>
                )}
                {recentAttempt.kind === "duplicate" && (
                  <span className="rounded-full bg-stone-200 px-4 py-2 text-base font-bold text-stone-800">
                    {recentAttempt.word}
                  </span>
                )}
                {recentAttempt.kind === "failure" && (
                  <span className="rounded-full bg-rose-100 px-4 py-2 text-base font-bold text-rose-800">
                    {recentAttempt.word} <span className="text-rose-500">x</span>
                  </span>
                )}
              </div>
            ) : (
              <span className="text-stone-500">
                경로를 그리면 조합된 단어가 여기에 표시됩니다.
              </span>
            )}
          </div>

          <div className="relative mx-auto" style={{ height: gridHeight, width: gridWidth }}>
            <div
              className="grid"
              style={{ gap: GAP, gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
            >
              {flatBoard.map((char, index) => (
                char ? (
                  <button
                    key={`${char}-${index}`}
                    type="button"
                    data-cell={index}
                    onPointerDown={(event) => {
                      event.preventDefault();
                      startPath(index);
                    }}
                    className={`flex items-center justify-center rounded-[22px] border text-3xl font-black shadow-[0_12px_30px_rgba(15,23,42,0.08)] transition ${
                      path.includes(index)
                        ? "border-emerald-500 bg-emerald-100 text-emerald-800"
                        : "border-white/80 bg-white text-stone-900 hover:-translate-y-0.5 hover:border-stone-300"
                    }`}
                    style={{ height: CELL, touchAction: "none", width: CELL }}
                  >
                    {char}
                  </button>
                ) : (
                  <div
                    key={`empty-${index}`}
                    aria-hidden="true"
                    className="rounded-[22px] border border-dashed border-stone-200/80 bg-transparent"
                    style={{ height: CELL, width: CELL }}
                  />
                )
              ))}
            </div>

            <svg
              className="pointer-events-none absolute inset-0"
              viewBox={`0 0 ${gridWidth} ${gridHeight}`}
              height={gridHeight}
              width={gridWidth}
            >
              {path.slice(1).map((index, lineIndex) => {
                const from = cellCenter(path[lineIndex], cols);
                const to = cellCenter(index, cols);

                return (
                  <line
                    key={`${path[lineIndex]}-${index}`}
                    x1={from.x}
                    x2={to.x}
                    y1={from.y}
                    y2={to.y}
                    stroke="rgba(16, 185, 129, 0.45)"
                    strokeLinecap="round"
                    strokeWidth={10}
                  />
                );
              })}
            </svg>
          </div>

          <div className="mt-5 rounded-[24px] border border-stone-200 bg-stone-50 px-5 py-4 text-sm text-stone-700">
            <p className="font-semibold text-stone-900">상태</p>
            <p className="mt-2 leading-6">{message}</p>
            <p className="mt-3 text-xs text-stone-500">
              4개 이상의 자모를 연결해야 하며, 같은 칸은 한 번만 사용할 수 있습니다.
            </p>
            <p className="mt-2 text-xs text-stone-500">
              정답 데이터 생성 시각: {boardData.generatedAt}
            </p>
          </div>
        </section>

        <section className="flex min-w-0 flex-1 flex-col gap-4">
          <Panel
            title="찾은 단어"
            subtitle={foundWords.length ? "발견 순서대로 누적됩니다." : "첫 단어를 찾으면 여기에 기록됩니다."}
          >
            {foundWords.length ? (
              <div className="flex flex-wrap gap-2">
                {foundWords.map((entry) => (
                  <span
                    key={entry.word}
                    className="rounded-full bg-emerald-100 px-4 py-2 text-sm font-bold text-emerald-800"
                  >
                    {entry.word} <span className="text-emerald-600">+{entry.score}</span>
                  </span>
                ))}
              </div>
            ) : (
              <EmptyState text="아직 찾은 단어가 없습니다." />
            )}
          </Panel>

          <Panel
            title="길이별 진행"
            subtitle={`최대 ${maxScore}점을 만들 수 있습니다.`}
          >
            <div className="grid gap-3">
              {groupedProgress.map((group) => (
                <div
                  key={group.cells}
                  className="rounded-[20px] border border-stone-200 bg-white/85 px-4 py-4"
                >
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-base font-black tracking-[-0.03em] text-stone-900">
                      {group.cells}칸 단어
                    </p>
                    <p className="text-sm font-semibold text-stone-500">
                      {group.remaining.length}개 남음
                    </p>
                  </div>
                  {group.found.length > 0 ? (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {group.found.map((entry) => (
                        <span
                          key={`found-${group.cells}-${entry.word}`}
                          className="rounded-full bg-emerald-100 px-3 py-1.5 text-sm font-bold text-emerald-800"
                        >
                          {entry.word}
                        </span>
                      ))}
                    </div>
                  ) : null}
                  {group.found.length === 0 && group.remaining.length > 0 ? (
                    <p className="mt-3 text-sm text-stone-400">아직 찾은 단어가 없습니다.</p>
                  ) : null}
                </div>
              ))}
            </div>
          </Panel>
        </section>
      </div>
    </main>
  );
}

function StatCard({
  accent,
  label,
  value,
}: {
  accent: string;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-[22px] border border-white/80 bg-white/80 px-4 py-4">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-stone-500">{label}</p>
      <p className={`mt-2 text-2xl font-black tracking-[-0.04em] ${accent}`}>{value}</p>
    </div>
  );
}

function Panel({
  children,
  subtitle,
  title,
}: {
  children: React.ReactNode;
  subtitle: string;
  title: string;
}) {
  return (
    <div className="rounded-[28px] border border-white/70 bg-white/72 p-6 shadow-[0_24px_80px_rgba(48,55,45,0.14)] backdrop-blur">
      <h2 className="text-2xl font-black tracking-[-0.04em] text-stone-900">{title}</h2>
      <p className="mt-2 text-sm leading-6 text-stone-600">{subtitle}</p>
      <div className="mt-5">{children}</div>
    </div>
  );
}

function EmptyState({ text }: { text: string }) {
  return (
    <div className="rounded-[20px] border border-dashed border-stone-300 bg-stone-50 px-4 py-6 text-sm leading-6 text-stone-500">
      {text}
    </div>
  );
}
