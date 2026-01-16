"use client";

import { motion } from "framer-motion";
import { Howl } from "howler";
import { useEffect, useRef, useState } from "react";
import type { TileType } from "@/shared/types";
import { getAutoAddChoice, resolvePassTile } from "@/shared/game";
import ConfirmModal from "@/app/components/ConfirmModal";
import Lobby from "@/app/components/Lobby";
import DrawPanel from "@/app/components/DrawPanel";
import CommitPanel from "@/app/components/CommitPanel";
import TableStatus from "@/app/components/TableStatus";
import Rules from "@/app/components/Rules";
import useGameSocket from "@/app/hooks/useGameSocket";
import { TileRack, orderTilesByWords, takeTilesForWord } from "@/app/ui/tiles";

type SoundName =
  | "start"
  | "draw"
  | "collect"
  | "commit"
  | "error"
  | "eliminate"
  | "toggle";

const SOUND_FILES: Record<SoundName, string> = {
  start: "/sfx/start.wav",
  draw: "/sfx/draw.wav",
  collect: "/sfx/collect.wav",
  commit: "/sfx/commit.wav",
  error: "/sfx/error.wav",
  eliminate: "/sfx/eliminate.wav",
  toggle: "/sfx/collect.wav",
};

export default function Home() {
  const [nameInput, setNameInput] = useState("");
  const [roomCodeInput, setRoomCodeInput] = useState("");
  const [words, setWords] = useState<string[]>(["", ""]);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [confirmAction, setConfirmAction] = useState<
    "giveup" | "leave" | null
  >(null);
  const soundsRef = useRef<Record<SoundName, Howl> | null>(null);

  const {
    clientState,
    connected,
    commitError,
    lastKnownWords,
    createdRoomCode,
    setCommitError,
    createRoom,
    joinRoom,
    quickplay,
    startGame,
    drawTile,
    redrawTile,
    commitWords,
    giveUp,
    leaveRoom,
  } = useGameSocket();

  const room = clientState?.room ?? null;
  const you = clientState?.you ?? null;
  const hostId = room?.hostId ?? room?.players[0]?.id ?? null;
  const isHost = Boolean(you && hostId && hostId === you.id);
  const hasMinPlayers = Boolean(room && room.players.length >= 2);
  const phase = room?.phase ?? "setup";
  const winnerText = room?.winnerText ?? null;
  const isWinner =
    Boolean(winnerText && you?.name) &&
    winnerText?.startsWith(`${you?.name} wins`);
  const confettiPieces = Array.from({ length: 24 }, (_, index) => ({
    id: index,
    left: `${(index * 37) % 100}%`,
    delay: `${(index % 6) * 0.2}s`,
    duration: `${3 + (index % 6) * 0.35}s`,
    color: ["#f2a04a", "#f7e3b4", "#c44536", "#2a3f5f", "#f0c36f"][
      index % 5
    ],
  }));
  const isActive = Boolean(you && !you.eliminatedRound);
  const hasDrawn = Boolean(you?.drawnTile);
  const canDraw = Boolean(isActive && phase === "draw" && !hasDrawn);
  const canRedraw = Boolean(
    isActive &&
      phase === "draw" &&
      hasDrawn &&
      !you?.committedThisRound &&
      !you?.redrawUsed,
  );
  const canCommit = Boolean(
    isActive && phase === "draw" && hasDrawn && !you?.committedThisRound,
  );

  const autoAddChoice = you
    ? getAutoAddChoice(
        words,
        you.keptTiles,
        you.drawnTile,
        you.redrawTile,
        you.collectedTile,
      )
    : "none";
  const autoPassTile = you
    ? resolvePassTile(
        autoAddChoice,
        you.drawnTile,
        you.redrawTile,
        you.collectedTile,
      )
    : null;

  const playSound = (name: SoundName) => {
    if (!soundEnabled) {
      return;
    }
    const sound = soundsRef.current?.[name];
    sound?.play();
  };

  const confirmConfig =
    confirmAction === "giveup"
      ? {
          title: "Give up?",
          message:
            "You will be eliminated from this game and can only watch the rest of the round.",
          confirmLabel: "Give up",
        }
      : confirmAction === "leave"
        ? {
            title: "Leave game?",
            message:
              "You will leave the room and return to the lobby. Another player will host if needed.",
            confirmLabel: "Leave game",
          }
        : null;

  useEffect(() => {
    soundsRef.current = {
      start: new Howl({ src: [SOUND_FILES.start], volume: 0.5 }),
      draw: new Howl({ src: [SOUND_FILES.draw], volume: 0.5 }),
      collect: new Howl({ src: [SOUND_FILES.collect], volume: 0.45 }),
      commit: new Howl({ src: [SOUND_FILES.commit], volume: 0.6 }),
      error: new Howl({ src: [SOUND_FILES.error], volume: 0.6 }),
      eliminate: new Howl({ src: [SOUND_FILES.eliminate], volume: 0.6 }),
      toggle: new Howl({ src: [SOUND_FILES.toggle], volume: 0.4 }),
    };
    return () => {
      if (!soundsRef.current) {
        return;
      }
      Object.values(soundsRef.current).forEach((sound) => sound.unload());
      soundsRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (commitError) {
      playSound("error");
    }
  }, [commitError]);

  useEffect(() => {
    if (createdRoomCode) {
      setRoomCodeInput(createdRoomCode);
    }
  }, [createdRoomCode]);

  useEffect(() => {
    if (!you) {
      return;
    }
    if (you.lastCommitWords.length === 0) {
      return;
    }
    const [first = "", second = ""] = you.lastCommitWords;
    setWords([first, second]);
  }, [you]);

  useEffect(() => {
    if (you && nameInput.trim().length === 0) {
      setNameInput(you.name);
    }
  }, [you, nameInput]);

  useEffect(() => {
    if (room?.phase === "setup") {
      setWords(["", ""]);
      setCommitError(null);
    }
  }, [room?.phase, setCommitError]);

  const handleCreateRoom = () => {
    const normalized = roomCodeInput.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (normalized.length > 0 && normalized.length < 4) {
      setCommitError("Room code must be at least 4 characters.");
      return;
    }
    createRoom(nameInput, normalized.length > 0 ? normalized : undefined);
  };

  const handleJoinRoom = () => {
    const normalized = roomCodeInput.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (normalized.length < 4) {
      setCommitError("Room code must be at least 4 characters.");
      return;
    }
    joinRoom(normalized, nameInput);
  };

  const handleQuickplay = () => {
    quickplay(nameInput);
  };

  const handleStartGame = () => {
    startGame();
    playSound("start");
  };

  const handleDrawWithType = (type: TileType) => {
    drawTile(type);
    playSound("draw");
  };

  const handleRedraw = () => {
    redrawTile();
    playSound("draw");
  };

  const handleCommit = () => {
    if (!canCommit) {
      return;
    }
    commitWords(words);
  };

  const handleGiveUp = () => {
    setConfirmAction("giveup");
  };

  const handleConfirmGiveUp = () => {
    giveUp();
    playSound("eliminate");
    setConfirmAction(null);
  };

  const handleLeaveGame = () => {
    setConfirmAction("leave");
  };

  const handleConfirmLeave = () => {
    leaveRoom();
    setRoomCodeInput("");
    setConfirmAction(null);
  };

  const handleConfirmAction = () => {
    if (confirmAction === "giveup") {
      handleConfirmGiveUp();
      return;
    }
    if (confirmAction === "leave") {
      handleConfirmLeave();
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-[radial-gradient(circle_at_top,_#f6d79a_0%,_#f7f1e6_45%,_#e7e1d6_100%)]">
      <div className="pointer-events-none absolute -top-32 left-1/2 h-80 w-80 -translate-x-1/2 rounded-full bg-[#f4a261]/40 blur-[120px]" />
      <div className="pointer-events-none absolute right-0 top-1/3 h-72 w-72 rounded-full bg-[#2a3f5f]/20 blur-[120px]" />
      <div className="pointer-events-none absolute bottom-0 left-0 h-72 w-72 rounded-full bg-[#c44536]/25 blur-[120px]" />
      {winnerText && isWinner && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="pointer-events-none fixed inset-0 z-50 overflow-hidden"
        >
          {confettiPieces.map((piece) => (
            <span
              key={piece.id}
              className="confetti-piece"
              style={{
                left: piece.left,
                backgroundColor: piece.color,
                animationDelay: piece.delay,
                animationDuration: piece.duration,
              }}
            />
          ))}
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="rounded-3xl border border-[#f2a04a]/60 bg-[#1b1d2b]/90 px-10 py-6 text-center text-lg font-semibold uppercase tracking-[0.2em] text-[#f7e3b4] shadow-[0_12px_40px_rgba(0,0,0,0.35)]">
              <span className="emoji">🎉</span> You win!{" "}
              <span className="emoji">🎉</span>
            </div>
          </div>
        </motion.div>
      )}
      <ConfirmModal
        isOpen={Boolean(confirmConfig)}
        title={confirmConfig?.title ?? ""}
        message={confirmConfig?.message ?? ""}
        confirmLabel={confirmConfig?.confirmLabel ?? "Confirm"}
        onCancel={() => setConfirmAction(null)}
        onConfirm={handleConfirmAction}
      />
      <main className="relative mx-auto flex w-full max-w-6xl flex-col gap-16 px-6 py-16 sm:px-10 lg:px-16">
        <header className="flex flex-col gap-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <h1 className="font-display text-4xl leading-tight text-[#1b1d2b] sm:text-5xl lg:text-6xl">
                Wagering Yetis
              </h1>
              <p className="mt-4 text-lg leading-8 text-[#3b2e1e]">
                Wagering Yetis is a multiplayer word puzzle where every round
                forces you to add exactly one new tile to your growing stash.
                Commit one or two words, pass the extra tile, and stay alive for
                as long as your vocabulary holds.
              </p>
            </div>
          </div>
        </header>

        <motion.section
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: "easeOut" }}
        >
          <div className="mt-8 grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
            <div className="rounded-3xl border border-[#5a3d20]/40 bg-[linear-gradient(180deg,_#f7e9c6,_#f0d7a5)] p-6 shadow-[inset_0_2px_8px_rgba(0,0,0,0.15)]">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="mt-2 flex flex-wrap items-center gap-3 text-xl font-semibold text-[#2b1c0f]">
                    <span>
                      {room && phase !== "setup"
                        ? `Round ${room.round}`
                        : "Multiplayer Lobby"}
                    </span>
                    {!connected && (
                      <span className="rounded-full border border-[#5a3d20]/40 bg-[#f7e3b4] px-3 py-1 text-[10px] uppercase tracking-[0.2em] text-[#3b2a12] shadow-[0_2px_0_#b08a55]">
                        Offline
                      </span>
                    )}
                  </div>
                </div>
                {room && (
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="rounded-full border border-[#5a3d20]/40 bg-[#f7e3b4] px-4 py-2 text-[10px] uppercase tracking-[0.2em] text-[#3b2a12] shadow-[0_2px_0_#b08a55]">
                      Room {room.code}
                    </div>
                    {phase !== "setup" && phase !== "complete" && isActive && (
                      <motion.button
                        type="button"
                        onClick={handleGiveUp}
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.97 }}
                        className="rounded-full border border-[#5a3d20]/30 bg-white px-4 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#3b2a12]"
                      >
                        Give Up
                      </motion.button>
                    )}
                    <motion.button
                      type="button"
                      onClick={handleLeaveGame}
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.97 }}
                      className="rounded-full border border-[#7b3b1a]/40 bg-white px-4 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#7b3b1a]"
                    >
                      Leave game
                    </motion.button>
                  </div>
                )}
              </div>
              {room && phase === "setup" && (
                <motion.button
                  type="button"
                  onClick={handleStartGame}
                  disabled={!isHost || !hasMinPlayers}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.97 }}
                  className="mt-4 w-full rounded-full bg-[#2b1c0f] px-6 py-3 text-sm font-semibold uppercase tracking-[0.2em] text-[#f7e3b4] shadow-[0_2px_0_#5a3d20] disabled:bg-black/20"
                >
                  Start game
                </motion.button>
              )}
              {room && phase === "setup" && (
                <div className="mt-3 text-xs uppercase tracking-[0.2em] text-[#7b3b1a]">
                  {isHost
                    ? hasMinPlayers
                      ? "You are the host. Start when ready."
                      : "Waiting for at least 2 players."
                    : "Waiting for host to start."}
                </div>
              )}

              {!room && (
                <Lobby
                  nameInput={nameInput}
                  roomCodeInput={roomCodeInput}
                  onNameChange={setNameInput}
                  onRoomCodeChange={setRoomCodeInput}
                  onCreateRoom={handleCreateRoom}
                  onQuickplay={handleQuickplay}
                  onJoinRoom={handleJoinRoom}
                  commitError={commitError}
                />
              )}

              {room && you && phase !== "setup" && (
                <div className="mt-6 grid gap-4">
                  <div className="grid gap-4">
                    <div className="rounded-2xl border border-[#5a3d20]/30 bg-[#fdf5e6] p-4">
                      <div className="text-xs uppercase tracking-[0.2em] text-[#3b2a12]">
                        Available tiles
                      </div>
                      <div className="mt-3 grid gap-3">
                        <div>
                          <div className="text-[10px] uppercase tracking-[0.2em] text-[#7b3b1a]">
                            Kept
                          </div>
                          <div className="mt-2">
                            {you.keptTiles.length === 0 ? (
                              <span className="text-[#3b2a12]">None</span>
                            ) : you.lastCommitWords.length > 0 ? (
                              (() => {
                                const orderedTiles = orderTilesByWords(
                                  you.keptTiles,
                                  you.lastCommitWords,
                                );
                                const firstWord = you.lastCommitWords[0] ?? "";
                                const secondWord = you.lastCommitWords[1] ?? "";
                                const firstResult = takeTilesForWord(
                                  orderedTiles,
                                  firstWord,
                                );
                                const secondResult = secondWord
                                  ? takeTilesForWord(
                                      firstResult.remaining,
                                      secondWord,
                                    )
                                  : { picked: [], remaining: firstResult.remaining };
                                return (
                                  <div className="grid gap-2">
                                    <div>
                                      <div className="mt-1">
                                        <TileRack letters={firstResult.picked} size="md" />
                                      </div>
                                    </div>
                                    {secondWord && (
                                      <div>
                                        <div className="mt-1">
                                          <TileRack
                                            letters={secondResult.picked}
                                            size="md"
                                          />
                                        </div>
                                      </div>
                                    )}
                                    {secondResult.remaining.length > 0 && (
                                      <div>
                                        <div className="text-[10px] uppercase tracking-[0.2em] text-[#7b3b1a]">
                                          Other
                                        </div>
                                        <div className="mt-1">
                                          <TileRack
                                            letters={secondResult.remaining}
                                            size="md"
                                          />
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                );
                              })()
                            ) : (
                              <TileRack letters={you.keptTiles} size="md" />
                            )}
                          </div>
                        </div>
                        {you.drawnTile && (
                          <div
                            className={`grid gap-3 ${
                              you.redrawTile ? "sm:grid-cols-3" : "sm:grid-cols-2"
                            }`}
                          >
                            <div>
                              <div className="text-[10px] uppercase tracking-[0.2em] text-[#7b3b1a]">
                                Drawn
                              </div>
                              <div className="mt-2 text-[#3b2a12]">
                                {you.drawnTile ? (
                                  <TileRack letters={[you.drawnTile]} size="md" />
                                ) : (
                                  "N/A"
                                )}
                              </div>
                            </div>
                            {you.redrawTile && (
                              <div>
                                <div className="text-[10px] uppercase tracking-[0.2em] text-[#7b3b1a]">
                                  Redraw
                                </div>
                                <div className="mt-2 text-[#3b2a12]">
                                  <TileRack letters={[you.redrawTile]} size="md" />
                                </div>
                              </div>
                            )}
                            <div>
                              <div className="text-[10px] uppercase tracking-[0.2em] text-[#7b3b1a]">
                                Passed
                              </div>
                              <div className="mt-2">
                                {you.collectedTile ? (
                                  <TileRack letters={[you.collectedTile]} size="md" />
                                ) : (
                                  "None"
                                )}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                    {you.committedThisRound ? (
                      <div className="rounded-2xl border border-[#5a3d20]/30 bg-[#fff4db] p-4 text-sm text-[#3b2a12]">
                        {phase === "complete" && winnerText && !isWinner
                          ? `Game over. ${winnerText}`
                          : "Waiting for other players to commit their words..."}
                      </div>
                    ) : (
                      <div className="grid gap-4">
                        <DrawPanel
                          canDraw={canDraw}
                          canRedraw={canRedraw}
                          onDraw={handleDrawWithType}
                          onRedraw={handleRedraw}
                        />
                      </div>
                    )}
                  </div>

                  {isActive && !you.committedThisRound && you.drawnTile && (
                    <CommitPanel
                      words={words}
                      onChangeWords={setWords}
                      onCommit={handleCommit}
                      canCommit={canCommit}
                      commitError={commitError}
                      autoPassTile={autoPassTile}
                    />
                  )}
                </div>
              )}
            </div>

            <TableStatus
              room={room}
              youId={you?.id}
              youCommitted={you?.committedThisRound}
              lastKnownWords={lastKnownWords}
            />
          </div>
        </motion.section>

        <Rules />
      </main>
      <style jsx global>{`
        @keyframes confetti-fall {
          0% {
            transform: translateY(-10vh) rotate(0deg);
            opacity: 0;
          }
          10% {
            opacity: 1;
          }
          100% {
            transform: translateY(110vh) rotate(360deg);
            opacity: 0;
          }
        }

        .confetti-piece {
          position: absolute;
          top: -10vh;
          width: 10px;
          height: 14px;
          border-radius: 3px;
          opacity: 0;
          animation-name: confetti-fall;
          animation-timing-function: ease-in;
          animation-iteration-count: infinite;
        }

        .emoji {
          font-family: "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji",
            sans-serif;
        }
      `}</style>
    </div>
  );
}
