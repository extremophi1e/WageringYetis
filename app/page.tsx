"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Howl } from "howler";
import { useEffect, useRef, useState } from "react";

type TileType = "vowel" | "consonant";

type Player = {
  id: number;
  name: string;
  keptTiles: string[];
  incomingTile: string | null;
  eliminatedRound: number | null;
  lastCommitWords: string[];
};

type Phase = "setup" | "draw" | "collect" | "commit" | "complete";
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
];

const VOWELS = new Set(["A", "E", "I", "O", "U"]);
const SOUND_FILES: Record<SoundName, string> = {
  start: "/sfx/start.wav",
  draw: "/sfx/draw.wav",
  collect: "/sfx/collect.wav",
  commit: "/sfx/commit.wav",
  error: "/sfx/error.wav",
  eliminate: "/sfx/eliminate.wav",
  toggle: "/sfx/collect.wav",
};

const createBag = () =>
  TILE_DISTRIBUTION.reduce<Record<string, number>>((acc, tile) => {
    acc[tile.letter] = tile.count;
    return acc;
  }, {});

const countLetters = (letters: string[]) =>
  letters.reduce<Record<string, number>>((acc, letter) => {
    acc[letter] = (acc[letter] ?? 0) + 1;
    return acc;
  }, {});

const normalizeWord = (word: string) =>
  word.toUpperCase().replace(/[^A-Z]/g, "");

const drawRandomTile = (
  bag: Record<string, number>,
  type: TileType,
) => {
  const pool = TILE_DISTRIBUTION.filter((tile) => tile.type === type)
    .map((tile) => ({
      letter: tile.letter,
      count: bag[tile.letter] ?? 0,
    }))
    .filter((tile) => tile.count > 0);

  const total = pool.reduce((sum, tile) => sum + tile.count, 0);
  if (total === 0) {
    return null;
  }

  let roll = Math.floor(Math.random() * total) + 1;
  for (const tile of pool) {
    roll -= tile.count;
    if (roll <= 0) {
      return tile.letter;
    }
  }

  return null;
};

const drawFromAny = (bag: Record<string, number>) => {
  const pool = TILE_DISTRIBUTION.map((tile) => ({
    letter: tile.letter,
    count: bag[tile.letter] ?? 0,
  })).filter((tile) => tile.count > 0);

  const total = pool.reduce((sum, tile) => sum + tile.count, 0);
  if (total === 0) {
    return null;
  }

  let roll = Math.floor(Math.random() * total) + 1;
  for (const tile of pool) {
    roll -= tile.count;
    if (roll <= 0) {
      return tile.letter;
    }
  }

  return null;
};

const getNextActiveIndex = (players: Player[], startIndex: number) => {
  const total = players.length;
  for (let offset = 1; offset <= total; offset += 1) {
    const index = (startIndex + offset) % total;
    if (!players[index].eliminatedRound) {
      return index;
    }
  }
  return -1;
};

export default function Home() {
  const [phase, setPhase] = useState<Phase>("setup");
  const [playerCount, setPlayerCount] = useState(2);
  const [players, setPlayers] = useState<Player[]>([]);
  const [round, setRound] = useState(1);
  const [roundStartIndex, setRoundStartIndex] = useState(0);
  const [currentPlayerIndex, setCurrentPlayerIndex] = useState(0);
  const [bag, setBag] = useState<Record<string, number>>(() => createBag());
  const [drawType, setDrawType] = useState<TileType>("vowel");
  const [drawnTile, setDrawnTile] = useState<string | null>(null);
  const [collectedTile, setCollectedTile] = useState<string | null>(null);
  const [words, setWords] = useState<string[]>(["", ""]);
  const [commitError, setCommitError] = useState<string | null>(null);
  const [winnerText, setWinnerText] = useState<string | null>(null);
  const [incomingRevealed, setIncomingRevealed] = useState(false);
  const [dictionary, setDictionary] = useState<Set<string> | null>(null);
  const [dictionaryLoading, setDictionaryLoading] = useState(false);
  const [dictionaryError, setDictionaryError] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const soundsRef = useRef<Record<SoundName, Howl> | null>(null);
  const [stateLoaded, setStateLoaded] = useState(false);

  const steps = STEPS;
  const commitments = COMMITMENTS;
  const tiles = TILE_DISTRIBUTION;

  const currentPlayer = players[currentPlayerIndex];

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
    collected: string | null,
  ) => {
    const trimmedWords = wordInputs
      .map(normalizeWord)
      .filter((word) => word.length > 0);
    const usedCounts = countLetters(trimmedWords.join("").split(""));
    const keptCounts = countLetters(keptTiles);

    if (drawn && collected && drawn === collected) {
      return (usedCounts[drawn] ?? 0) > (keptCounts[drawn] ?? 0)
        ? "drawn"
        : "none";
    }

    const usesDrawn =
      drawn && (usedCounts[drawn] ?? 0) > (keptCounts[drawn] ?? 0);
    const usesCollected =
      collected && (usedCounts[collected] ?? 0) > (keptCounts[collected] ?? 0);

    if (usesDrawn && usesCollected) {
      return "both";
    }
    if (usesDrawn) {
      return "drawn";
    }
    if (usesCollected) {
      return "collected";
    }
    return "none";
  };

  const autoAddChoice = currentPlayer
    ? getAutoAddChoice(words, currentPlayer.keptTiles, drawnTile, collectedTile)
    : "none";
  const autoAddTile =
    autoAddChoice === "drawn"
      ? drawnTile
      : autoAddChoice === "collected"
        ? collectedTile
        : null;
  const autoPassTile =
    autoAddChoice === "drawn"
      ? collectedTile
      : autoAddChoice === "collected"
        ? drawnTile
        : null;

  const resetTurnState = () => {
    setDrawnTile(null);
    setCollectedTile(null);
    setCommitError(null);
    setIncomingRevealed(false);
  };

  const playSound = (name: SoundName) => {
    if (!soundEnabled) {
      return;
    }
    const sound = soundsRef.current?.[name];
    sound?.play();
  };

  useEffect(() => {
    let active = true;
    setDictionaryLoading(true);
    fetch("/scrabble.txt")
      .then((response) => {
        if (!response.ok) {
          throw new Error("Failed to load dictionary.");
        }
        return response.text();
      })
      .then((text) => {
        if (!active) {
          return;
        }
        const words = text
          .split(/\r?\n/)
          .map((word) => word.trim().toUpperCase())
          .filter(Boolean);
        setDictionary(new Set(words));
        setDictionaryError(null);
      })
      .catch(() => {
        if (!active) {
          return;
        }
        setDictionaryError("Dictionary unavailable.");
        setDictionary(null);
      })
      .finally(() => {
        if (!active) {
          return;
        }
        setDictionaryLoading(false);
      });
    return () => {
      active = false;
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
    const saved = localStorage.getItem("wagering-yetis-state");
    if (!saved) {
      setStateLoaded(true);
      return;
    }
    try {
      const parsed = JSON.parse(saved) as {
        version: number;
        playerCount: number;
        players: Player[];
        round: number;
        roundStartIndex: number;
        currentPlayerIndex: number;
        bag: Record<string, number>;
        drawType: TileType;
        drawnTile: string | null;
        collectedTile: string | null;
        words: string[];
        winnerText: string | null;
        incomingRevealed: boolean;
        phase: Phase;
        soundEnabled: boolean;
      };
      if (parsed.version !== 1) {
        setStateLoaded(true);
        return;
      }
      setPlayerCount(parsed.playerCount);
      setPlayers(parsed.players);
      setRound(parsed.round);
      setRoundStartIndex(parsed.roundStartIndex);
      setCurrentPlayerIndex(parsed.currentPlayerIndex);
      setBag(parsed.bag);
      setDrawType(parsed.drawType);
      setDrawnTile(parsed.drawnTile);
      setCollectedTile(parsed.collectedTile);
      setWords(parsed.words);
      setWinnerText(parsed.winnerText);
      setIncomingRevealed(parsed.incomingRevealed);
      setPhase(parsed.phase);
      setSoundEnabled(parsed.soundEnabled);
    } catch {
      // Ignore corrupted save data.
    } finally {
      setStateLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!stateLoaded) {
      return;
    }
    const payload = {
      version: 1,
      playerCount,
      players,
      round,
      roundStartIndex,
      currentPlayerIndex,
      bag,
      drawType,
      drawnTile,
      collectedTile,
      words,
      winnerText,
      incomingRevealed,
      phase,
      soundEnabled,
    };
    localStorage.setItem("wagering-yetis-state", JSON.stringify(payload));
  }, [
    stateLoaded,
    playerCount,
    players,
    round,
    roundStartIndex,
    currentPlayerIndex,
    bag,
    drawType,
    drawnTile,
    collectedTile,
    words,
    winnerText,
    incomingRevealed,
    phase,
    soundEnabled,
  ]);

  useEffect(() => {
    if (!currentPlayer) {
      return;
    }
    if (currentPlayer.lastCommitWords.length === 0) {
      return;
    }
    const [first = "", second = ""] = currentPlayer.lastCommitWords;
    setWords([first, second]);
  }, [currentPlayer]);

  const startGame = () => {
    let nextBag = createBag();
    const roster = Array.from({ length: playerCount }, (_, index) => {
      const tile = drawFromAny(nextBag);
      if (tile) {
        nextBag = {
          ...nextBag,
          [tile]: (nextBag[tile] ?? 0) - 1,
        };
      }
      const incoming = drawFromAny(nextBag);
      if (incoming) {
        nextBag = {
          ...nextBag,
          [incoming]: (nextBag[incoming] ?? 0) - 1,
        };
      }
      return {
        id: index,
        name: `Player ${index + 1}`,
        keptTiles: tile ? [tile] : [],
        incomingTile: incoming,
        eliminatedRound: null,
        lastCommitWords: [],
      };
    });
    setPlayers(roster);
    setRound(1);
    setRoundStartIndex(0);
    setCurrentPlayerIndex(0);
    setBag(nextBag);
    setPhase("draw");
    setWinnerText(null);
    setWords(["", ""]);
    resetTurnState();
    playSound("start");
  };

  const handleDraw = () => {
    if (drawnTile) {
      return;
    }
    const nextTile = drawRandomTile(bag, drawType);
    if (!nextTile) {
      setCommitError("No tiles left in that pool.");
      playSound("error");
      return;
    }
    setBag((prev) => ({
      ...prev,
      [nextTile]: (prev[nextTile] ?? 0) - 1,
    }));
    setDrawnTile(nextTile);
    setCommitError(null);
    if (currentPlayer) {
      setCollectedTile(currentPlayer.incomingTile);
      setPlayers((prev) =>
        prev.map((player, index) =>
          index === currentPlayerIndex
            ? { ...player, incomingTile: null }
            : player,
        ),
      );
      setIncomingRevealed(true);
      playSound("collect");
    }
    setPhase("commit");
    playSound("draw");
  };

  const handleCommit = () => {
    if (!currentPlayer || !drawnTile) {
      return;
    }
    if (!dictionary) {
      setCommitError(
        dictionaryLoading
          ? "Dictionary is still loading."
          : dictionaryError ?? "Dictionary unavailable.",
      );
      playSound("error");
      return;
    }
    const autoChoice = getAutoAddChoice(
      words,
      currentPlayer.keptTiles,
      drawnTile,
      collectedTile,
    );
    if (autoChoice === "both") {
      setCommitError(
        "You must use either the drawn tile or the passed tile but not both.",
      );
      playSound("error");
      return;
    }
    const addTile =
      autoChoice === "drawn"
        ? drawnTile
        : autoChoice === "collected"
          ? collectedTile
          : null;
    if (!addTile) {
      setCommitError("Your commit must include the new tile.");
      playSound("error");
      return;
    }

    const trimmedWords = words
      .map(normalizeWord)
      .filter((word) => word.length > 0);
    if (trimmedWords.length === 0) {
      setCommitError("Enter at least one word.");
      playSound("error");
      return;
    }
    const invalidWords = trimmedWords.filter(
      (word) => word.length > 1 && !dictionary.has(word),
    );
    if (invalidWords.length > 0) {
      setCommitError(`Not in dictionary: ${invalidWords.join(", ")}.`);
      playSound("error");
      return;
    }

    const usedLetters = trimmedWords.join("").split("");
    const usedCounts = countLetters(usedLetters);
    const keptCounts = countLetters(currentPlayer.keptTiles);
    const availableCounts = countLetters([...currentPlayer.keptTiles, addTile]);
    for (const letter of Object.keys(usedCounts)) {
      if ((availableCounts[letter] ?? 0) < usedCounts[letter]) {
        setCommitError("Your words use letters you do not have.");
        playSound("error");
        return;
      }
    }

    for (const letter of Object.keys(keptCounts)) {
      if ((usedCounts[letter] ?? 0) < keptCounts[letter]) {
        setCommitError("You must use all previously kept tiles.");
        playSound("error");
        return;
      }
    }

    if (usedLetters.length !== currentPlayer.keptTiles.length + 1) {
      setCommitError("Use all kept tiles plus exactly one new tile.");
      playSound("error");
      return;
    }

    if ((usedCounts[addTile] ?? 0) === 0) {
      setCommitError("Your commit must include the new tile.");
      playSound("error");
      return;
    }

    const passedTile = autoChoice === "drawn" ? collectedTile : drawnTile;
    const nextPlayers = players.map((player, index) => {
      if (index === currentPlayerIndex) {
        return {
          ...player,
          keptTiles: [...player.keptTiles, addTile],
          lastCommitWords: trimmedWords,
        };
      }
      return player;
    });

    const nextIndex = getNextActiveIndex(nextPlayers, currentPlayerIndex);
    if (nextIndex !== -1 && passedTile) {
      nextPlayers[nextIndex] = {
        ...nextPlayers[nextIndex],
        incomingTile: passedTile,
      };
    }

    const activeCount = nextPlayers.filter(
      (player) => !player.eliminatedRound,
    ).length;

    if (activeCount <= 1) {
      const winner =
        activeCount === 1
          ? nextPlayers.find((player) => !player.eliminatedRound)?.name
          : "Shared win";
      setPlayers(nextPlayers);
      setWinnerText(
        winner ? `${winner} wins the game.` : "Shared win this round.",
      );
      setPhase("complete");
      return;
    }

    setPlayers(nextPlayers);
    if (nextIndex !== -1) {
      setCurrentPlayerIndex(nextIndex);
    }

    if (nextIndex === roundStartIndex) {
      setRound((prev) => prev + 1);
    }

    resetTurnState();
    setPhase("draw");
    playSound("commit");
  };

  const handleEliminate = () => {
    if (!currentPlayer || !drawnTile) {
      return;
    }
    const nextPlayers = players.map((player, index) =>
      index === currentPlayerIndex
        ? { ...player, eliminatedRound: round, lastCommitWords: [] }
        : player,
    );

    const nextIndex = getNextActiveIndex(nextPlayers, currentPlayerIndex);

    const activeCount = nextPlayers.filter(
      (player) => !player.eliminatedRound,
    ).length;

    if (activeCount <= 1) {
      const winner =
        activeCount === 1
          ? nextPlayers.find((player) => !player.eliminatedRound)?.name
          : "Shared win";
      setPlayers(nextPlayers);
      setWinnerText(
        winner ? `${winner} wins the game.` : "Shared win this round.",
      );
      setPhase("complete");
      return;
    }

    setPlayers(nextPlayers);
    if (nextIndex !== -1) {
      setCurrentPlayerIndex(nextIndex);
    }

    if (nextIndex === roundStartIndex) {
      setRound((prev) => prev + 1);
    }

    resetTurnState();
    setPhase("draw");
    playSound("eliminate");
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-[radial-gradient(circle_at_top,_#f6d79a_0%,_#f7f1e6_45%,_#e7e1d6_100%)]">
      <div className="pointer-events-none absolute -top-32 left-1/2 h-80 w-80 -translate-x-1/2 rounded-full bg-[#f4a261]/40 blur-[120px]" />
      <div className="pointer-events-none absolute right-0 top-1/3 h-72 w-72 rounded-full bg-[#2a3f5f]/20 blur-[120px]" />
      <div className="pointer-events-none absolute bottom-0 left-0 h-72 w-72 rounded-full bg-[#c44536]/25 blur-[120px]" />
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
          className="rounded-3xl border border-[#5a3d20]/40 bg-[linear-gradient(160deg,_#cfa874,_#b08152)] p-8 shadow-[inset_0_2px_10px_rgba(0,0,0,0.25),_0_30px_60px_rgba(45,25,10,0.25)]"
        >
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="font-display text-2xl text-[#fdf5e6]">
                Interactive table
              </h2>
              <p className="mt-2 max-w-2xl text-base leading-7 text-[#f6e6c8]">
                This round tracker handles tiles, passing, and letter usage with
                live Scrabble dictionary validation for multi-letter words.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <div className="rounded-full border border-[#5a3d20]/40 bg-[#f7e3b4] px-5 py-3 text-xs uppercase tracking-[0.2em] text-[#3b2a12] shadow-[0_2px_0_#b08a55]">
                Round {round}
              </div>
            </div>
          </div>

          <div className="mt-8 grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
            <div className="rounded-3xl border border-[#5a3d20]/40 bg-[linear-gradient(180deg,_#f7e9c6,_#f0d7a5)] p-6 shadow-[inset_0_2px_8px_rgba(0,0,0,0.15)]">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-xs uppercase tracking-[0.2em] text-[#3b2a12]">
                    Current player
                  </div>
                  <div className="mt-2 text-xl font-semibold text-[#2b1c0f]">
                    {currentPlayer?.name ?? "Not started"}
                  </div>
                </div>
                {phase === "setup" ? (
                  <div className="ml-auto flex w-full items-center justify-end gap-3 sm:w-auto">
                    <label className="text-xs uppercase tracking-[0.2em] text-[#3b2a12]">
                      Players
                    </label>
                    <input
                      type="number"
                      min={2}
                      max={8}
                      value={playerCount}
                      onChange={(event) =>
                        setPlayerCount(Number(event.target.value))
                      }
                      className="w-20 rounded-xl border border-[#5a3d20]/40 bg-white px-3 py-2 text-sm text-[#2b1c0f]"
                    />
                    <motion.button
                      type="button"
                      onClick={startGame}
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.97 }}
                      className="rounded-full bg-[#2b1c0f] px-5 py-2 text-sm font-semibold text-[#f7e3b4] shadow-[0_2px_0_#5a3d20]"
                    >
                      Start game
                    </motion.button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-3">
                    <motion.button
                      type="button"
                      onClick={startGame}
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.97 }}
                      className="rounded-full border border-[#5a3d20]/40 bg-[#f7e3b4] px-4 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#3b2a12] shadow-[0_2px_0_#b08a55]"
                    >
                      Reset game
                    </motion.button>
                    <motion.button
                      type="button"
                      onClick={() => {
                        localStorage.removeItem("wagering-yetis-state");
                        setPlayers([]);
                        setRound(1);
                        setRoundStartIndex(0);
                        setCurrentPlayerIndex(0);
                        setBag(createBag());
                        setDrawType("vowel");
                        setDrawnTile(null);
                        setCollectedTile(null);
                        setWords(["", ""]);
                        setWinnerText(null);
                        setIncomingRevealed(false);
                        setPhase("setup");
                      }}
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.97 }}
                      className="rounded-full border border-[#7b3b1a]/40 bg-white px-4 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#7b3b1a]"
                    >
                      End game
                    </motion.button>
                  </div>
                )}
              </div>

              {phase !== "setup" && currentPlayer && (
                <div className="mt-6 grid gap-4">
                  <div className="grid gap-4">
                    <div className="rounded-2xl border border-[#5a3d20]/30 bg-[#fdf5e6] p-4">
                      <div className="text-xs uppercase tracking-[0.2em] text-[#3b2a12]">
                        Available tiles
                      </div>
                      <div className="mt-3 grid gap-3">
                        <div>
                          <div className="mt-2">
                            {currentPlayer.keptTiles.length === 0 ? (
                              "None"
                            ) : currentPlayer.lastCommitWords.length > 0 ? (
                              (() => {
                                const orderedTiles = orderTilesByWords(
                                  currentPlayer.keptTiles,
                                  currentPlayer.lastCommitWords,
                                );
                                const firstWord =
                                  currentPlayer.lastCommitWords[0] ?? "";
                                const secondWord =
                                  currentPlayer.lastCommitWords[1] ?? "";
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
                              renderTiles(currentPlayer.keptTiles, "md")
                            )}
                          </div>
                        </div>
                        {drawnTile && (
                          <div className="grid gap-3 sm:grid-cols-2">
                            <div>
                              <div className="text-[10px] uppercase tracking-[0.2em] text-[#7b3b1a]">
                                Drawn
                              </div>
                              <div className="mt-2">
                                {renderTiles([drawnTile], "md")}
                              </div>
                            </div>
                            <div>
                              <div className="text-[10px] uppercase tracking-[0.2em] text-[#7b3b1a]">
                                Passed
                              </div>
                              <div className="mt-2">
                                {collectedTile
                                  ? renderTiles([collectedTile], "md")
                                  : "None"}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
                      <div className="rounded-2xl border border-[#5a3d20]/30 bg-[#fff4db] p-4">
                        <div className="flex items-center justify-between">
                          <div className="text-xs uppercase tracking-[0.2em] text-[#5a3d20]">
                            Draw
                          </div>
                        </div>
                        <div className="mt-3 flex flex-col gap-3">
                          <div className="flex flex-wrap gap-2 text-xs uppercase tracking-[0.2em] text-[#3b2a12]">
                            <motion.button
                              type="button"
                              onClick={() => setDrawType("vowel")}
                              whileHover={{ scale: 1.02 }}
                              whileTap={{ scale: 0.96 }}
                              className={`rounded-full border px-3 py-1 ${
                                drawType === "vowel"
                                  ? "border-[#d2682e] bg-[#fff4e6] text-[#7b3b1a]"
                                  : "border-[#5a3d20]/30 bg-white text-[#3b2a12]"
                              }`}
                              disabled={phase !== "draw"}
                            >
                              Vowel
                            </motion.button>
                            <motion.button
                              type="button"
                              onClick={() => setDrawType("consonant")}
                              whileHover={{ scale: 1.02 }}
                              whileTap={{ scale: 0.96 }}
                              className={`rounded-full border px-3 py-1 ${
                                drawType === "consonant"
                                  ? "border-[#d2682e] bg-[#fff4e6] text-[#7b3b1a]"
                                  : "border-[#5a3d20]/30 bg-white text-[#3b2a12]"
                              }`}
                              disabled={phase !== "draw"}
                            >
                              Consonant
                            </motion.button>
                          </div>
                          <motion.button
                            type="button"
                            onClick={handleDraw}
                            disabled={phase !== "draw"}
                            whileHover={{ scale: phase === "draw" ? 1.02 : 1 }}
                            whileTap={{ scale: phase === "draw" ? 0.97 : 1 }}
                            className="rounded-xl bg-[#2b1c0f] px-3 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#f7e3b4] shadow-[0_2px_0_#5a3d20] disabled:bg-black/20"
                          >
                            Draw tile
                          </motion.button>
                          <div className="text-sm text-[#3b2a12]">
                            {drawnTile &&
                              <div className="mt-2">
                                {drawnTile ? renderTiles([drawnTile], "md") : ""}
                              </div>
                            }
                          </div>
                        </div>
                      </div>
                      <div className="rounded-2xl border border-[#5a3d20]/30 bg-[#fff4db] p-4">
                        <div className="flex items-center justify-between">
                          <div className="text-xs uppercase tracking-[0.2em] text-[#5a3d20]">
                            Passed tile
                          </div>
                        </div>
                        <div className="mt-3 text-sm text-[#3b2a12]">
                          <div className="mt-2">
                            {incomingRevealed ? (
                              collectedTile ? (
                                renderTiles([collectedTile], "md")
                              ) : (
                                "None"
                              )
                            ) : (
                              "N/A"
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {phase === "commit" && (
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
                                  handleCommit();
                                }
                              }}
                              placeholder="Word 1"
                              className="w-full rounded-lg border border-[#5a3d20]/30 bg-white px-3 py-2 text-sm text-[#2b1c0f] placeholder:text-[#7a5a34]"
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
                                  handleCommit();
                                }
                              }}
                              placeholder="Word 2"
                              className="w-full rounded-lg border border-[#5a3d20]/30 bg-white px-3 py-2 text-sm text-[#2b1c0f] placeholder:text-[#7a5a34]"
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
                            className="rounded-full bg-[#7b3b1a] px-5 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#fff2d6] shadow-[0_2px_0_#5a3d20]"
                          >
                            Commit words
                          </motion.button>
                          <motion.button
                            type="button"
                            onClick={handleEliminate}
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.97 }}
                            className="rounded-full border border-[#5a3d20]/30 bg-white px-4 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#3b2a12]"
                          >
                            Give Up
                          </motion.button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="rounded-3xl border border-[#5a3d20]/40 bg-[linear-gradient(180deg,_#2d1b10,_#1b120a)] p-6 text-[#f7f1e6] shadow-[inset_0_2px_8px_rgba(0,0,0,0.35)]">
              <div className="text-xs uppercase tracking-[0.2em] text-[#f7e3b4]">
                Table status
              </div>
              <div className="mt-3 grid gap-4 text-sm">
                {players.length === 0 ? (
                  <div className="rounded-2xl border border-white/10 bg-white/5 p-4 text-[#f7e3b4]">
                    Start a game to see players and incoming tiles.
                  </div>
                ) : (
                  players.map((player, index) => (
                    <div
                      key={player.id}
                      className={`rounded-2xl border border-white/10 bg-white/5 p-4 ${
                        index === currentPlayerIndex
                          ? "ring-2 ring-[#f2a04a]"
                          : ""
                      }`}
                    >
                      <div className="flex items-center justify-between text-sm">
                        <span className="font-semibold text-[#f7e3b4]">
                          {player.name}
                        </span>
                        {player.eliminatedRound ? (
                          <span className="text-xs uppercase tracking-[0.2em] text-[#f2a04a]">
                            Eliminated
                          </span>
                        ) : (
                          <span className="text-xs uppercase tracking-[0.2em] text-[#f7e3b4]/70">
                            Active
                          </span>
                        )}
                      </div>
                      <div className="mt-2 text-xs text-[#f7e3b4]">
                        {player.lastCommitWords.length === 0 ? (
                          "No words yet"
                        ) : (
                          <div className="grid gap-2">
                            {player.lastCommitWords.map((word, index) => (
                              <div key={`${word}-${index}`}>
                                {renderWordTiles(word)}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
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
              The core loop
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
    </div>
  );
}
