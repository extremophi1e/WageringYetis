"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Howl } from "howler";
import { io, Socket } from "socket.io-client";
import { useEffect, useRef, useState } from "react";

type TileType = "vowel" | "consonant";

type PublicPlayer = {
  id: string;
  name: string;
  eliminatedRound: number | null;
  lastCommitWords: string[];
  keptCount: number;
  incomingCount: number;
  committedThisRound: boolean;
  drawnTile: string | null;
  redrawTile: string | null;
  collectedTile: string | null;
  redrawUsed: boolean;
};

type RoomPublic = {
  code: string;
  hostId: string;
  players: PublicPlayer[];
  round: number;
  phase: "setup" | "draw" | "commit" | "complete";
  winnerText: string | null;
};

type ClientState = {
  room: RoomPublic;
  you: {
    id: string;
    name: string;
    keptTiles: string[];
    hasIncoming: boolean;
    lastCommitWords: string[];
    eliminatedRound: number | null;
    drawnTile: string | null;
    redrawTile: string | null;
    collectedTile: string | null;
    committedThisRound: boolean;
    redrawUsed: boolean;
  };
};

type SoundName =
  | "start"
  | "draw"
  | "collect"
  | "commit"
  | "error"
  | "eliminate"
  | "toggle";

const TILE_DISTRIBUTION = [
  { letter: "A", count: 13, type: "vowel" },
  { letter: "B", count: 3, type: "consonant" },
  { letter: "C", count: 3, type: "consonant" },
  { letter: "D", count: 6, type: "consonant" },
  { letter: "E", count: 18, type: "vowel" },
  { letter: "F", count: 3, type: "consonant" },
  { letter: "G", count: 4, type: "consonant" },
  { letter: "H", count: 3, type: "consonant" },
  { letter: "I", count: 12, type: "vowel" },
  { letter: "J", count: 2, type: "consonant" },
  { letter: "K", count: 2, type: "consonant" },
  { letter: "L", count: 5, type: "consonant" },
  { letter: "M", count: 3, type: "consonant" },
  { letter: "N", count: 8, type: "consonant" },
  { letter: "O", count: 11, type: "vowel" },
  { letter: "P", count: 3, type: "consonant" },
  { letter: "Q", count: 2, type: "consonant" },
  { letter: "R", count: 9, type: "consonant" },
  { letter: "S", count: 6, type: "consonant" },
  { letter: "T", count: 9, type: "consonant" },
  { letter: "U", count: 6, type: "vowel" },
  { letter: "V", count: 3, type: "consonant" },
  { letter: "W", count: 3, type: "consonant" },
  { letter: "X", count: 2, type: "consonant" },
  { letter: "Y", count: 3, type: "consonant" },
  { letter: "Z", count: 2, type: "consonant" },
];

const STEPS = [
  {
    title: "Draw",
    detail: "Choose vowel or consonant, then draw a random tile from that pool.",
  },
  {
    title: "Collect",
    detail: "Pick up the facedown tile passed from the player on your right.",
  },
  {
    title: "Commit",
    detail:
      "Form one or two distinct words using all prior tiles plus exactly one new tile.",
  },
  {
    title: "Pass",
    detail: "Pass the unused new tile facedown to the player on your left.",
  },
];

const COMMITMENTS = [
  "Add exactly one new tile each round.",
  "Use all previously kept tiles across one or two words.",
  "Single-tile words are always allowed when committing one word.",
  "Scrabble dictionary rules apply for all multi-tile words.",
  "Once per game, you may redraw to gain a second drawn tile to choose from.",
];

const SOUND_FILES: Record<SoundName, string> = {
  start: "/sfx/start.wav",
  draw: "/sfx/draw.wav",
  collect: "/sfx/collect.wav",
  commit: "/sfx/commit.wav",
  error: "/sfx/error.wav",
  eliminate: "/sfx/eliminate.wav",
  toggle: "/sfx/collect.wav",
};

const countLetters = (letters: string[]) =>
  letters.reduce<Record<string, number>>((acc, letter) => {
    acc[letter] = (acc[letter] ?? 0) + 1;
    return acc;
  }, {});

const normalizeWord = (word: string) =>
  word.toUpperCase().replace(/[^A-Z]/g, "");



export default function Home() {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [clientState, setClientState] = useState<ClientState | null>(null);
  const [connected, setConnected] = useState(false);
  const [nameInput, setNameInput] = useState("");
  const [roomCodeInput, setRoomCodeInput] = useState("");
  const [words, setWords] = useState<string[]>(["", ""]);
  const [commitError, setCommitError] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [lastKnownWords, setLastKnownWords] = useState<
    Record<string, string[]>
  >({});
  const [confirmAction, setConfirmAction] = useState<
    "giveup" | "leave" | null
  >(null);
  const soundsRef = useRef<Record<SoundName, Howl> | null>(null);
  const playerTokenRef = useRef<string | null>(null);
  const socketUrl = process.env.NEXT_PUBLIC_SOCKET_URL;

  const steps = STEPS;
  const commitments = COMMITMENTS;
  const tiles = TILE_DISTRIBUTION;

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

  const renderTiles = (letters: string[], size: "sm" | "md" = "md") => (
    <motion.div layout className="flex flex-wrap gap-2">
      <AnimatePresence mode="popLayout">
        {letters.map((tile, index) => (
          <motion.span
            key={`${tile}-${index}`}
            layout
            initial={{ scale: 0.8, opacity: 0, y: -6 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.8, opacity: 0, y: 6 }}
            className={`relative inline-flex items-center justify-center rounded-md border border-[#5a3d20] bg-[linear-gradient(145deg,_#f7e3b4,_#e4c78f)] text-[#3b2a12] shadow-[0_2px_0_#b08a55,_0_6px_14px_rgba(0,0,0,0.15)] ${
              size === "sm" ? "h-8 w-8 text-base" : "h-10 w-10 text-lg"
            }`}
          >
            <span className="font-semibold">{tile}</span>
          </motion.span>
        ))}
      </AnimatePresence>
    </motion.div>
  );

  const renderWordTiles = (word: string, size: "sm" | "md" = "sm") =>
    renderTiles(word.split(""), size);

  const orderTilesByWords = (tiles: string[], wordsToMatch: string[]) => {
    if (wordsToMatch.length === 0) {
      return tiles;
    }
    const remaining = [...tiles];
    const ordered: string[] = [];
    for (const word of wordsToMatch) {
      for (const letter of word.split("")) {
        const index = remaining.indexOf(letter);
        if (index !== -1) {
          ordered.push(remaining[index]);
          remaining.splice(index, 1);
        }
      }
    }
    return [...ordered, ...remaining];
  };

  const takeTilesForWord = (tiles: string[], word: string) => {
    const remaining = [...tiles];
    const picked: string[] = [];
    for (const letter of word.split("")) {
      const index = remaining.indexOf(letter);
      if (index !== -1) {
        picked.push(remaining[index]);
        remaining.splice(index, 1);
      }
    }
    return { picked, remaining };
  };

const getAutoAddChoice = (
  wordInputs: string[],
  keptTiles: string[],
  drawn: string | null,
  redraw: string | null,
  collected: string | null,
) => {
  const trimmedWords = wordInputs
    .map(normalizeWord)
    .filter((word) => word.length > 0);
  const usedCounts = countLetters(trimmedWords.join("").split(""));
  const keptCounts = countLetters(keptTiles);

  let extraLetter: string | null = null;
  let extraTotal = 0;
  Object.keys(usedCounts).forEach((letter) => {
    const diff = (usedCounts[letter] ?? 0) - (keptCounts[letter] ?? 0);
    if (diff > 0) {
      extraTotal += diff;
      if (diff > 1) {
        extraLetter = null;
        extraTotal = 2;
        return;
      }
      if (extraLetter && extraLetter !== letter) {
        extraLetter = null;
        extraTotal = 2;
        return;
      }
      extraLetter = letter;
    }
  });
  if (extraTotal !== 1 || !extraLetter) {
    return "none";
  }
  const candidates: Array<"drawn" | "redraw" | "collected"> = [];
  if (drawn === extraLetter) {
    candidates.push("drawn");
  }
  if (redraw === extraLetter) {
    candidates.push("redraw");
  }
  if (collected === extraLetter) {
    candidates.push("collected");
  }
  if (candidates.length === 0) {
    return "none";
  }
  if (candidates.includes("drawn")) {
    return "drawn";
  }
  if (candidates.includes("redraw")) {
    return "redraw";
  }
  return "collected";
};

  const autoAddChoice = you
    ? getAutoAddChoice(
        words,
        you.keptTiles,
        you.drawnTile,
        you.redrawTile,
        you.collectedTile,
      )
    : "none";
  const resolvePassTile = (
    choice: "drawn" | "redraw" | "collected" | "none",
    drawn: string | null,
    redraw: string | null,
    collected: string | null,
  ) => {
    if (choice === "collected") {
      return drawn ?? redraw ?? null;
    }
    if (choice === "drawn") {
      return collected ?? redraw ?? null;
    }
    if (choice === "redraw") {
      return collected ?? drawn ?? null;
    }
    return null;
  };
  const autoAddTile =
    autoAddChoice === "drawn"
      ? you?.drawnTile ?? null
      : autoAddChoice === "redraw"
        ? you?.redrawTile ?? null
        : autoAddChoice === "collected"
          ? you?.collectedTile ?? null
          : null;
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

  const getPlayerToken = () => {
    if (playerTokenRef.current) {
      return playerTokenRef.current;
    }
    if (typeof window === "undefined") {
      return null;
    }
    const storageKey = "yetis-player-token";
    let token = window.localStorage.getItem(storageKey);
    if (!token) {
      const fallback = Math.random().toString(36).slice(2);
      token =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `player-${fallback}`;
      window.localStorage.setItem(storageKey, token);
    }
    playerTokenRef.current = token;
    return token;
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
    const nextSocket = socketUrl ? io(socketUrl) : io();
    setSocket(nextSocket);

    nextSocket.on("connect", () => {
      setConnected(true);
      const token = getPlayerToken();
      if (token) {
        nextSocket.emit("player:reconnect", { token });
      }
    });

    nextSocket.on("disconnect", () => {
      setConnected(false);
    });

    nextSocket.on("state:update", (state: ClientState) => {
      setClientState(state);
      setCommitError(null);
      setLastKnownWords((prev) => {
        const next = { ...prev };
        state.room.players.forEach((player) => {
          if (player.lastCommitWords.length > 0) {
            next[player.id] = player.lastCommitWords;
          }
        });
        return next;
      });
    });

    nextSocket.on("room:created", ({ code }: { code: string }) => {
      setRoomCodeInput(code);
    });

    nextSocket.on("room:error", ({ message }: { message: string }) => {
      setCommitError(message);
      playSound("error");
    });

    return () => {
      nextSocket.disconnect();
    };
  }, []);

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
  }, [room?.phase]);

  const handleCreateRoom = () => {
    if (!socket) {
      return;
    }
    const normalized = roomCodeInput.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (normalized.length > 0 && normalized.length < 4) {
      setCommitError("Room code must be at least 4 characters.");
      return;
    }
    const token = getPlayerToken();
    socket.emit("room:create", {
      name: nameInput,
      code: normalized.length > 0 ? normalized : undefined,
      token,
    });
  };

  const handleJoinRoom = () => {
    if (!socket) {
      return;
    }
    const normalized = roomCodeInput.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (normalized.length < 4) {
      setCommitError("Room code must be at least 4 characters.");
      return;
    }
    const token = getPlayerToken();
    socket.emit("room:join", { code: normalized, name: nameInput, token });
  };

  const handleQuickplay = () => {
    if (!socket) {
      return;
    }
    const token = getPlayerToken();
    socket.emit("room:quickplay", { name: nameInput, token });
  };

  const handleRename = () => {
    if (!socket) {
      return;
    }
    socket.emit("room:rename", { name: nameInput });
  };

  const handleStartGame = () => {
    if (!socket) {
      return;
    }
    socket.emit("game:start");
    playSound("start");
  };

  const handleDrawWithType = (type: TileType) => {
    if (!socket) {
      return;
    }
    socket.emit("game:draw", { type });
    playSound("draw");
  };

  const handleRedraw = () => {
    if (!socket) {
      return;
    }
    socket.emit("game:redraw");
    playSound("draw");
  };

  const handleCommit = () => {
    if (!socket) {
      return;
    }
    if (!canCommit) {
      return;
    }
    socket.emit("game:commit", { words });
  };

  const handleGiveUp = () => {
    if (!socket) {
      return;
    }
    setConfirmAction("giveup");
  };

  const handleConfirmGiveUp = () => {
    if (!socket) {
      return;
    }
    socket.emit("game:giveup");
    playSound("eliminate");
    setConfirmAction(null);
  };

  const handleEndGame = () => {
    if (!socket) {
      return;
    }
    setConfirmAction("leave");
  };

  const handleConfirmLeave = () => {
    if (!socket) {
      return;
    }
    socket.emit("room:leave");
    setClientState(null);
    setRoomCodeInput("");
    setCommitError(null);
    setLastKnownWords({});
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
              🎉 You win! 🎉
            </div>
          </div>
        </motion.div>
      )}
      <AnimatePresence>
        {confirmConfig && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-6"
          >
            <motion.div
              initial={{ y: 20, opacity: 0, scale: 0.98 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: 10, opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.2 }}
              className="w-full max-w-md rounded-3xl border border-[#5a3d20]/40 bg-[#fdf5e6] p-6 text-[#2b1c0f] shadow-[0_20px_50px_rgba(0,0,0,0.35)]"
            >
              <div className="text-xs uppercase tracking-[0.2em] text-[#7b3b1a]">
                Confirmation
              </div>
              <div className="mt-3 text-xl font-semibold">
                {confirmConfig.title}
              </div>
              <p className="mt-2 text-sm text-[#3b2a12]">
                {confirmConfig.message}
              </p>
              <div className="mt-6 flex flex-wrap justify-end gap-3">
                <motion.button
                  type="button"
                  onClick={() => setConfirmAction(null)}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.97 }}
                  className="rounded-full border border-[#5a3d20]/40 bg-white px-4 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#3b2a12]"
                >
                  Cancel
                </motion.button>
                <motion.button
                  type="button"
                  onClick={handleConfirmAction}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.97 }}
                  className="rounded-full bg-[#7b3b1a] px-4 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#fff2d6] shadow-[0_2px_0_#5a3d20]"
                >
                  {confirmConfig.confirmLabel}
                </motion.button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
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
          className=""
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
                    {phase !== "setup" && phase !== "complete" && (
                      <motion.button
                        type="button"
                        onClick={handleEndGame}
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.97 }}
                        className="rounded-full border border-[#7b3b1a]/40 bg-white px-4 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#7b3b1a]"
                      >
                        Leave game
                      </motion.button>
                    )}
                    {phase === "complete" && (
                      <motion.button
                        type="button"
                        onClick={handleEndGame}
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.97 }}
                        className="rounded-full border border-[#7b3b1a]/40 bg-white px-4 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#7b3b1a]"
                      >
                        Leave game
                      </motion.button>
                    )}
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
                <div className="mt-6 grid gap-4 rounded-2xl border border-[#5a3d20]/30 bg-[#fdf5e6] p-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <div className="text-[10px] uppercase tracking-[0.2em] text-[#7b3b1a]">
                        Your name
                      </div>
                      <input
                        type="text"
                        value={nameInput}
                        onChange={(event) => setNameInput(event.target.value)}
                        placeholder="Enter your name"
                        className="mt-2 w-full rounded-lg border border-[#5a3d20]/30 bg-white px-3 py-2 text-sm text-[#2b1c0f] placeholder:text-[#7a5a34]"
                      />
                    </div>
                    <div>
                      <div className="text-[10px] uppercase tracking-[0.2em] text-[#7b3b1a]">
                        Room code
                      </div>
                      <input
                        type="text"
                        value={roomCodeInput}
                        onChange={(event) =>
                          setRoomCodeInput(event.target.value.toUpperCase())
                        }
                        placeholder="ABCD"
                        className="mt-2 w-full rounded-lg border border-[#5a3d20]/30 bg-white px-3 py-2 text-sm text-[#2b1c0f] placeholder:text-[#7a5a34]"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <motion.button
                      type="button"
                      onClick={handleQuickplay}
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.97 }}
                      className="rounded-full bg-[#2b1c0f] px-5 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#f7e3b4] shadow-[0_2px_0_#5a3d20]"
                    >
                      Quickplay
                    </motion.button>
                    <motion.button
                      type="button"
                      onClick={handleCreateRoom}
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.97 }}
                      className="rounded-full border border-[#5a3d20]/40 bg-white px-5 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#3b2a12]"
                    >
                      Create room
                    </motion.button>
                    <motion.button
                      type="button"
                      onClick={handleJoinRoom}
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.97 }}
                      className="rounded-full border border-[#5a3d20]/40 bg-white px-5 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#3b2a12]"
                    >
                      Join room
                    </motion.button>
                  </div>
                  {commitError && (
                    <div className="rounded-xl border border-[#b45a2a]/40 bg-[#ffe7c8] px-4 py-2 text-sm text-[#7b3b1a]">
                      {commitError}
                    </div>
                  )}
                </div>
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
                                        {renderTiles(firstResult.picked, "md")}
                                      </div>
                                    </div>
                                    {secondWord && (
                                      <div>
                                        <div className="mt-1">
                                          {renderTiles(
                                            secondResult.picked,
                                            "md",
                                          )}
                                        </div>
                                      </div>
                                    )}
                                    {secondResult.remaining.length > 0 && (
                                      <div>
                                        <div className="text-[10px] uppercase tracking-[0.2em] text-[#7b3b1a]">
                                          Other
                                        </div>
                                        <div className="mt-1">
                                          {renderTiles(
                                            secondResult.remaining,
                                            "md",
                                          )}
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                );
                              })()
                            ) : (
                              renderTiles(you.keptTiles, "md")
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
                                {you.drawnTile
                                  ? renderTiles([you.drawnTile], "md")
                                  : "N/A"}
                              </div>
                            </div>
                            {you.redrawTile && (
                              <div>
                                <div className="text-[10px] uppercase tracking-[0.2em] text-[#7b3b1a]">
                                  Redraw
                                </div>
                                <div className="mt-2 text-[#3b2a12]">
                                  {renderTiles([you.redrawTile], "md")}
                                </div>
                              </div>
                            )}
                            <div>
                              <div className="text-[10px] uppercase tracking-[0.2em] text-[#7b3b1a]">
                                Passed
                              </div>
                              <div className="mt-2">
                                {you.collectedTile
                                  ? renderTiles([you.collectedTile], "md")
                                  : "None"}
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
                      <div className="rounded-2xl border border-[#5a3d20]/30 bg-[#fff4db] p-4">
                        <div className="flex items-center justify-between">
                          <div className="text-xs uppercase tracking-[0.2em] text-[#5a3d20]">
                            Draw
                          </div>
                          <motion.button
                            type="button"
                            onClick={handleRedraw}
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.96 }}
                            disabled={!canRedraw}
                            className="rounded-full border border-[#5a3d20]/40 bg-white px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#3b2a12] disabled:cursor-not-allowed disabled:border-[#5a3d20]/20 disabled:bg-white/60 disabled:text-[#3b2a12]/40"
                          >
                            Redraw
                          </motion.button>
                        </div>
                        <div className="mt-3 flex flex-col gap-3">
                          <div className="grid gap-2 sm:grid-cols-2">
                            <motion.button
                              type="button"
                              onClick={() => handleDrawWithType("vowel")}
                              whileHover={{ scale: 1.02 }}
                              whileTap={{ scale: 0.96 }}
                              disabled={!canDraw}
                              className="rounded-xl bg-[#2b1c0f] px-3 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#f7e3b4] shadow-[0_2px_0_#5a3d20] disabled:bg-black/20"
                            >
                              Vowel
                            </motion.button>
                            <motion.button
                              type="button"
                              onClick={() => handleDrawWithType("consonant")}
                              whileHover={{ scale: 1.02 }}
                              whileTap={{ scale: 0.96 }}
                              disabled={!canDraw}
                              className="rounded-xl bg-[#2b1c0f] px-3 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#f7e3b4] shadow-[0_2px_0_#5a3d20] disabled:bg-black/20"
                            >
                              Consonant
                            </motion.button>
                          </div>
                        </div>
                      </div>
                      </div>
                    )}
                  </div>

                  {isActive && !you.committedThisRound && you.drawnTile && (
                    <div className="grid gap-4">
                      <div className="grid gap-4 rounded-2xl">
                        <div className="grid gap-3 lg:grid-cols-[1.4fr_0.6fr]">
                          <div className="rounded-xl border border-[#5a3d20]/30 bg-[#fdf5e6] p-3">
                            <div className="text-xs uppercase tracking-[0.2em] text-[#2b1c0f]">
                              Words to commit
                            </div>
                            <div className="mt-3 grid gap-2">
                            <input
                              type="text"
                              value={words[0]}
                              onChange={(event) =>
                                setWords([event.target.value, words[1]])
                              }
                              onKeyDown={(event) => {
                                if (event.key === "Enter") {
                                  event.preventDefault();
                                  if (canCommit) {
                                    handleCommit();
                                  }
                                }
                              }}
                              placeholder="Word 1"
                              className="w-full rounded-lg border border-[#5a3d20]/30 bg-white px-3 py-2 text-sm uppercase text-[#2b1c0f] placeholder:text-[#7a5a34]"
                            />
                            <input
                              type="text"
                              value={words[1]}
                              onChange={(event) =>
                                setWords([words[0], event.target.value])
                              }
                              onKeyDown={(event) => {
                                if (event.key === "Enter") {
                                  event.preventDefault();
                                  if (canCommit) {
                                    handleCommit();
                                  }
                                }
                              }}
                              placeholder="Word 2"
                              className="w-full rounded-lg border border-[#5a3d20]/30 bg-white px-3 py-2 text-sm uppercase text-[#2b1c0f] placeholder:text-[#7a5a34]"
                            />
                            </div>
                          </div>
                          <div className="rounded-xl border border-[#5a3d20]/30 bg-white px-3 py-2 text-xs uppercase tracking-[0.2em] text-[#7b3b1a] lg:max-w-[220px]">
                            Passing tile
                            <div className="mt-2 text-sm normal-case text-[#3b2a12]">
                              {autoPassTile ? (
                                renderTiles([autoPassTile], "sm")
                              ) : (
                                "N/A"
                              )}
                            </div>
                          </div>
                        </div>
                        <AnimatePresence mode="popLayout">
                          {commitError && (
                            <motion.div
                              initial={{ opacity: 0, y: 6 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, y: -6 }}
                              className="rounded-xl border border-[#b45a2a]/40 bg-[#ffe7c8] px-4 py-2 text-sm text-[#7b3b1a]"
                            >
                              {commitError}
                            </motion.div>
                          )}
                        </AnimatePresence>
                        <div className="flex flex-wrap gap-3">
                          <motion.button
                            type="button"
                            onClick={handleCommit}
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.97 }}
                            disabled={!canCommit}
                            className="rounded-full bg-[#7b3b1a] px-5 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#fff2d6] shadow-[0_2px_0_#5a3d20] disabled:bg-black/20"
                          >
                            Commit words
                          </motion.button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="rounded-3xl border border-[#5a3d20]/40 bg-[linear-gradient(180deg,_#2d1b10,_#1b120a)] p-6 text-[#f7f1e6] shadow-[inset_0_2px_8px_rgba(0,0,0,0.35)]">
              <div className="flex items-center justify-between gap-3">
                <div className="text-xs uppercase tracking-[0.2em] text-[#f7e3b4]">
                  Table status
                </div>
                {phase === "setup" && (
                  <div className="rounded-full border border-[#f2a04a]/60 bg-[#f2a04a]/20 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#f2a04a]">
                    Game not started
                  </div>
                )}
              </div>
              <div className="mt-3 grid gap-4 text-sm">
                {!room || room.players.length === 0 ? (
                  <div className="rounded-2xl border border-white/10 bg-white/5 p-4 text-[#f7e3b4]">
                    Join a room to see players.
                  </div>
                ) : (
                  room.players.map((player) => (
                    <div
                      key={player.id}
                      className="rounded-2xl border border-white/10 bg-white/5 p-4"
                    >
                      <div className="flex items-center justify-between text-sm">
                        <span className="font-semibold text-[#f7e3b4]">
                          {player.name}
                        </span>
                        {player.eliminatedRound ? (
                          <span className="text-xs uppercase tracking-[0.2em] text-[#f2a04a]">
                            Eliminated
                          </span>
                        ) : player.committedThisRound ||
                          (player.id === you?.id && you?.committedThisRound) ? (
                          <span className="text-xs uppercase tracking-[0.2em] text-[#a7f2a0]">
                            Committed
                          </span>
                        ) : (
                          <span className="text-xs uppercase tracking-[0.2em] text-[#f7e3b4]/70">
                            Waiting
                          </span>
                        )}
                      </div>
                      <div className="mt-2 text-xs text-[#f7e3b4]">
                        {(player.lastCommitWords.length === 0 &&
                          !(lastKnownWords[player.id]?.length)) ? (
                          "No words yet"
                        ) : (
                          <div className="grid gap-2">
                            {(player.lastCommitWords.length > 0
                              ? player.lastCommitWords
                              : lastKnownWords[player.id] ?? []
                            ).map((word, index) => (
                              <div key={`${word}-${index}`}>
                                {renderWordTiles(word)}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                      {phase === "draw" &&
                        !player.committedThisRound &&
                        player.drawnTile && (
                          <div
                            className={`mt-3 grid gap-3 text-[10px] uppercase tracking-[0.2em] text-[#f7e3b4]/70 ${
                              player.redrawTile ? "sm:grid-cols-3" : "sm:grid-cols-2"
                            }`}
                          >
                            <div>
                              <div>Drawn</div>
                              <div className="mt-2 text-[#f7e3b4]">
                                {renderTiles([player.drawnTile], "sm")}
                              </div>
                            </div>
                            {player.redrawTile && (
                              <div>
                                <div>Redraw</div>
                                <div className="mt-2 text-[#f7e3b4]">
                                  {renderTiles([player.redrawTile], "sm")}
                                </div>
                              </div>
                            )}
                            <div>
                              <div>Passed</div>
                              <div className="mt-2 text-[#f7e3b4]">
                                {player.collectedTile
                                  ? renderTiles([player.collectedTile], "sm")
                                  : "None"}
                              </div>
                            </div>
                          </div>
                        )}
                    </div>
                  ))
                )}
              </div>
              {winnerText && (
                <div className="mt-6 rounded-2xl border border-[#f2a04a]/40 bg-white/10 p-4 text-sm text-[#f7e3b4]">
                  {winnerText}
                </div>
              )}
            </div>
          </div>
        </motion.section>

        <section className="grid gap-8 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="rounded-3xl border border-black/10 bg-white/80 p-8 shadow-md backdrop-blur">
            <h2 className="font-display text-2xl text-[#1b1d2b]">
              Core loop
            </h2>
            <div className="mt-6 grid gap-4">
              {steps.map((step, index) => (
                <div
                  key={step.title}
                  className="flex flex-col gap-2 rounded-2xl border border-black/10 bg-white/70 p-5 shadow-sm"
                >
                  <div className="flex items-center justify-between text-sm uppercase tracking-[0.2em] text-black/50">
                    <span>Step {index + 1}</span>
                    <span className="font-semibold text-[#d2682e]">
                      {step.title}
                    </span>
                  </div>
                  <p className="text-base leading-7 text-[#3b2e1e]">
                    {step.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-6 rounded-3xl border border-black/10 bg-[#1b1d2b] p-8 text-[#f7f1e6] shadow-md">
            <h2 className="font-display text-2xl">Commit rules</h2>
            <ul className="grid gap-4 text-sm leading-6 text-[#f7f1e6]/80">
              {commitments.map((rule) => (
                <li
                  key={rule}
                  className="rounded-2xl border border-white/10 bg-white/5 p-4"
                >
                  {rule}
                </li>
              ))}
            </ul>
            <div className="rounded-2xl border border-white/10 bg-white/10 p-4 text-sm leading-6">
              Bonus clause: if you commit only one word using all tiles, you may
              leave a single tile unused, even if it is not a valid word.
            </div>
          </div>
        </section>

        <section className="rounded-3xl border border-black/10 bg-white/80 p-8 shadow-md backdrop-blur">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="font-display text-2xl text-[#1b1d2b]">
                Tile bag distribution
              </h2>
              <p className="mt-2 max-w-2xl text-base leading-7 text-[#3b2e1e]">
                Choose vowel or consonant each round, then draw randomly based
                on availability. The full 144-tile bag mirrors this distribution.
              </p>
            </div>
            <div className="rounded-full border border-black/10 bg-white px-5 py-3 text-xs uppercase tracking-[0.2em] text-black/60">
              Vowels: A E I O U
            </div>
          </div>
          <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {tiles.map((tile) => (
              <div
                key={tile.letter}
                className={`flex items-center justify-between rounded-2xl border px-4 py-3 shadow-sm ${
                  tile.type === "vowel"
                    ? "border-[#d2682e]/40 bg-[#fff4e6] text-[#a64b1b]"
                    : "border-black/10 bg-white text-[#1b1d2b]"
                }`}
              >
                <div className="text-lg font-semibold">{tile.letter}</div>
                <div className="text-right text-xs uppercase tracking-[0.2em] text-black/50">
                  Count
                  <div className="text-sm font-semibold text-[#1b1d2b]">
                    {tile.count}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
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
      `}</style>
    </div>
  );
}
