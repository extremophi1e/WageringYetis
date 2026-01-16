import fs from "fs";
import http from "http";
import path from "path";
import { Server as IOServer } from "socket.io";
import next from "next";

type TileType = "vowel" | "consonant";

type PlayerState = {
  id: string;
  token: string;
  name: string;
  keptTiles: string[];
  incomingTile: string | null;
  drawnTile: string | null;
  redrawTile: string | null;
  collectedTile: string | null;
  committedThisRound: boolean;
  passTile: string | null;
  hasLeft: boolean;
  connected: boolean;
  redrawUsed: boolean;
  eliminatedRound: number | null;
  lastCommitWords: string[];
};

type RoomState = {
  code: string;
  hostId: string;
  players: PlayerState[];
  round: number;
  bag: Record<string, number>;
  phase: "setup" | "draw" | "commit" | "complete";
  winnerText: string | null;
};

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

const TILE_DISTRIBUTION: Array<{ letter: string; count: number; type: TileType }> = [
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

const LETTER_TYPES = TILE_DISTRIBUTION.reduce<Record<string, TileType>>(
  (acc, tile) => {
    acc[tile.letter] = tile.type;
    return acc;
  },
  {},
);

const createBag = () =>
  TILE_DISTRIBUTION.reduce<Record<string, number>>((acc, tile) => {
    acc[tile.letter] = tile.count;
    return acc;
  }, {});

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

const drawRandomTile = (bag: Record<string, number>, type: TileType) => {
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

const normalizeWord = (word: string) =>
  word.toUpperCase().replace(/[^A-Z]/g, "");

const countLetters = (letters: string[]) =>
  letters.reduce<Record<string, number>>((acc, letter) => {
    acc[letter] = (acc[letter] ?? 0) + 1;
    return acc;
  }, {});

const getNextActiveIndex = (players: PlayerState[], startIndex: number) => {
  const total = players.length;
  if (total === 0) {
    return -1;
  }
  for (let offset = 1; offset <= total; offset += 1) {
    const index = (startIndex + offset) % total;
    if (!players[index].eliminatedRound && !players[index].hasLeft) {
      return index;
    }
  }
  return -1;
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

const rooms = new Map<string, RoomState>();
const socketRoom = new Map<string, string>();
const socketToken = new Map<string, string>();
const tokenRoom = new Map<string, string>();
const dictionary = new Set<string>();
const normalizeRoomCode = (code: string) =>
  code.toUpperCase().replace(/[^A-Z0-9]/g, "");

try {
  const dictPath = path.join(process.cwd(), "public", "scrabble.txt");
  const content = fs.readFileSync(dictPath, "utf-8");
  content
    .split(/\r?\n/)
    .map((word) => word.trim().toUpperCase())
    .filter(Boolean)
    .forEach((word) => dictionary.add(word));
} catch {
  // If missing, skip dictionary validation.
}

const createRoomCode = () =>
  Math.random().toString(36).slice(2, 6).toUpperCase();

const createRoom = (
  hostId: string,
  hostName: string,
  desiredCode?: string,
  token?: string,
) => {
  let code = desiredCode ? normalizeRoomCode(desiredCode) : createRoomCode();
  if (!code) {
    code = createRoomCode();
  }
  while (rooms.has(code)) {
    code = createRoomCode();
  }
  const room: RoomState = {
    code,
    hostId,
    players: [
      {
        id: hostId,
        token: token ?? hostId,
        name: hostName,
        keptTiles: [],
        incomingTile: null,
        drawnTile: null,
        redrawTile: null,
        collectedTile: null,
        committedThisRound: false,
        passTile: null,
        hasLeft: false,
        connected: true,
        redrawUsed: false,
        eliminatedRound: null,
        lastCommitWords: [],
      },
    ],
    round: 1,
    bag: createBag(),
    phase: "setup",
    winnerText: null,
  };
  rooms.set(code, room);
  return room;
};

const addPlayerToRoom = (
  io: IOServer,
  socket: { id: string; join: (room: string) => void },
  room: RoomState,
  name: string,
  token?: string,
) => {
  if (room.players.some((player) => player.id === socket.id)) {
    return;
  }
  room.players.push({
    id: socket.id,
    token: token ?? socket.id,
    name: name.trim() || `Player ${room.players.length + 1}`,
    keptTiles: [],
    incomingTile: null,
    drawnTile: null,
    redrawTile: null,
    collectedTile: null,
    committedThisRound: false,
    passTile: null,
    hasLeft: false,
    connected: true,
    redrawUsed: false,
    eliminatedRound: null,
    lastCommitWords: [],
  });
  socketRoom.set(socket.id, room.code);
  if (token) {
    socketToken.set(socket.id, token);
    tokenRoom.set(token, room.code);
  }
  socket.join(room.code);
  broadcastRoom(io, room);
};

const beginRound = (room: RoomState) => {
  room.players.forEach((player) => {
    if (player.eliminatedRound || player.hasLeft) {
      return;
    }
    player.drawnTile = null;
    player.redrawTile = null;
    player.collectedTile = player.incomingTile;
    player.incomingTile = null;
    player.committedThisRound = false;
    player.passTile = null;
  });
  room.phase = "draw";
};

const resolveRound = (room: RoomState) => {
  const activeIndexes = room.players
    .map((player, index) =>
      !player.eliminatedRound && !player.hasLeft ? index : -1,
    )
    .filter((index) => index !== -1);

  if (activeIndexes.length === 0) {
    room.phase = "complete";
    room.winnerText = "Shared win this round.";
    return;
  }

  if (activeIndexes.length === 1) {
    const winner = room.players[activeIndexes[0]]?.name;
    room.phase = "complete";
    room.winnerText = winner ? `${winner} wins the game.` : "Shared win this round.";
    return;
  }

  activeIndexes.forEach((index) => {
    const player = room.players[index];
    if (!player || !player.passTile) {
      return;
    }
    const nextIndex = getNextActiveIndex(room.players, index);
    if (nextIndex !== -1 && nextIndex !== index) {
      room.players[nextIndex].incomingTile = player.passTile;
    }
  });

  room.round += 1;
  beginRound(room);
};

const checkRoundComplete = (room: RoomState) => {
  const activePlayers = room.players.filter(
    (player) => !player.eliminatedRound && !player.hasLeft,
  );
  if (activePlayers.length === 0) {
    return true;
  }
  if (activePlayers.length === 1) {
    return true;
  }
  return activePlayers.every((player) => player.committedThisRound);
};

const finalizeIfSingleActive = (room: RoomState) => {
  if (room.phase === "setup" || room.phase === "complete") {
    return false;
  }
  const activePlayers = room.players.filter(
    (player) => !player.eliminatedRound && !player.hasLeft,
  );
  if (activePlayers.length > 1) {
    return false;
  }
  const winner =
    activePlayers.length === 1 ? activePlayers[0]?.name : "Shared win";
  room.phase = "complete";
  room.winnerText = winner ? `${winner} wins the game.` : "Shared win this round.";
  return true;
};

const buildClientState = (room: RoomState, socketId: string): ClientState => {
  const you = room.players.find((player) => player.id === socketId);
  if (!you) {
    throw new Error("Player not found.");
  }
  return {
    room: {
      code: room.code,
      hostId: room.hostId,
      players: room.players.map((player) => ({
        id: player.id,
        name: player.name,
        eliminatedRound: player.eliminatedRound,
        lastCommitWords: player.lastCommitWords,
        keptCount: player.keptTiles.length,
        incomingCount: player.incomingTile ? 1 : 0,
        committedThisRound: player.committedThisRound,
        drawnTile: player.drawnTile,
        redrawTile: player.redrawTile,
        collectedTile: player.collectedTile,
        redrawUsed: player.redrawUsed,
      })),
      round: room.round,
      phase: room.phase,
      winnerText: room.winnerText,
    },
    you: {
      id: you.id,
      name: you.name,
      keptTiles: you.keptTiles,
      hasIncoming: Boolean(you.incomingTile),
      lastCommitWords: you.lastCommitWords,
      eliminatedRound: you.eliminatedRound,
      drawnTile: you.drawnTile,
      redrawTile: you.redrawTile,
      collectedTile: you.collectedTile,
      committedThisRound: you.committedThisRound,
      redrawUsed: you.redrawUsed,
    },
  };
};

const broadcastRoom = (io: IOServer, room: RoomState) => {
  finalizeIfSingleActive(room);
  room.players.forEach((player) => {
    if (!socketRoom.has(player.id)) {
      return;
    }
    io.to(player.id).emit("state:update", buildClientState(room, player.id));
  });
};

const app = next({ dev: process.env.NODE_ENV !== "production" });
const handle = app.getRequestHandler();

app.prepare().then(() => {
  const server = http.createServer((req, res) => {
    handle(req, res);
  });

  const io = new IOServer(server, {
    cors: { origin: "*", methods: ["GET", "POST"] },
  });

  io.on("connection", (socket) => {
    socket.on(
      "room:create",
      ({ name, code, token }: { name: string; code?: string; token?: string }) => {
        const normalized = code ? normalizeRoomCode(code) : "";
        if (normalized && normalized.length < 4) {
          socket.emit("room:error", {
            message: "Room code must be at least 4 characters.",
          });
          return;
        }
        if (normalized && rooms.has(normalized)) {
          socket.emit("room:error", {
            message: `Room code already exists: ${normalized}.`,
          });
          return;
        }
        const room = createRoom(
          socket.id,
          name.trim() || "Host",
          normalized,
          token ?? socket.id,
        );
      console.log(`room:create ${room.code} by ${socket.id}`);
      socketRoom.set(socket.id, room.code);
      if (token) {
        socketToken.set(socket.id, token);
        tokenRoom.set(token, room.code);
      }
      socket.join(room.code);
      socket.emit("room:created", { code: room.code });
      broadcastRoom(io, room);
      },
    );

    socket.on(
      "room:join",
      ({ code, name, token }: { code: string; name: string; token?: string }) => {
        const normalized = normalizeRoomCode(code);
        if (normalized.length < 4) {
          socket.emit("room:error", {
            message: "Room code must be at least 4 characters.",
          });
          return;
        }
        console.log(
          `room:join attempt ${normalized} by ${socket.id} (rooms=${Array.from(rooms.keys()).join(",")})`,
        );
        const room = rooms.get(normalized);
        if (!room) {
          socket.emit("room:error", {
            message: `Room not found: ${normalized || "missing code"}.`,
          });
          return;
        }
        if (token) {
          const existingPlayer = room.players.find(
            (player) => player.token === token,
          );
          if (existingPlayer && !existingPlayer.hasLeft) {
            existingPlayer.id = socket.id;
            existingPlayer.connected = true;
            socketRoom.set(socket.id, normalized);
            socketToken.set(socket.id, token);
            tokenRoom.set(token, normalized);
            socket.join(normalized);
            broadcastRoom(io, room);
            return;
          }
        }
        if (room.players.some((player) => player.id === socket.id)) {
          return;
        }
        addPlayerToRoom(io, socket, room, name, token);
      },
    );

    socket.on("room:quickplay", ({ name, token }: { name: string; token?: string }) => {
      if (socketRoom.has(socket.id)) {
        socket.emit("room:error", { message: "You are already in a room." });
        return;
      }
      const openRooms = Array.from(rooms.values()).filter(
        (room) => room.phase === "setup",
      );
      if (openRooms.length === 0) {
        const room = createRoom(
          socket.id,
          name.trim() || "Host",
          undefined,
          token ?? socket.id,
        );
        socketRoom.set(socket.id, room.code);
        if (token) {
          socketToken.set(socket.id, token);
          tokenRoom.set(token, room.code);
        }
        socket.join(room.code);
        socket.emit("room:created", { code: room.code });
        broadcastRoom(io, room);
        return;
      }
      const room = openRooms[Math.floor(Math.random() * openRooms.length)];
      addPlayerToRoom(io, socket, room, name, token);
    });

    socket.on("player:reconnect", ({ token }: { token?: string }) => {
      if (!token) {
        return;
      }
      const code = tokenRoom.get(token);
      if (!code) {
        return;
      }
      const room = rooms.get(code);
      if (!room) {
        tokenRoom.delete(token);
        return;
      }
      const player = room.players.find((p) => p.token === token);
      if (!player) {
        tokenRoom.delete(token);
        return;
      }
      player.id = socket.id;
      player.connected = true;
      socketRoom.set(socket.id, code);
      socketToken.set(socket.id, token);
      socket.join(code);
      broadcastRoom(io, room);
    });

    socket.on("room:rename", ({ name }: { name: string }) => {
      const code = socketRoom.get(socket.id);
      if (!code) {
        return;
      }
      const room = rooms.get(code);
      if (!room) {
        return;
      }
      const player = room.players.find((p) => p.id === socket.id);
      if (!player) {
        return;
      }
      player.name = name.trim() || player.name;
      broadcastRoom(io, room);
    });

    socket.on("game:start", () => {
      const code = socketRoom.get(socket.id);
      if (!code) {
        return;
      }
      const room = rooms.get(code);
      if (!room) {
        return;
      }
      if (room.hostId !== socket.id) {
        socket.emit("room:error", { message: "Only the host can start." });
        return;
      }
      const activePlayers = room.players.filter((player) => !player.hasLeft);
      if (activePlayers.length < 2) {
        socket.emit("room:error", {
          message: "At least 2 players are required to start.",
        });
        return;
      }
      let nextBag = createBag();
        room.players = activePlayers.map((player) => {
          return {
            ...player,
            keptTiles: [],
            incomingTile: null,
            drawnTile: null,
            redrawTile: null,
            collectedTile: null,
            committedThisRound: false,
            passTile: null,
            hasLeft: false,
            eliminatedRound: null,
            lastCommitWords: [],
            redrawUsed: false,
          };
        });
      room.players.forEach((player) => {
        if (player.eliminatedRound) {
          return;
        }
        const incoming = drawFromAny(nextBag);
        if (incoming) {
          nextBag[incoming] -= 1;
        }
        player.incomingTile = incoming;
      });
      room.round = 1;
      room.bag = nextBag;
      room.winnerText = null;
      beginRound(room);
      broadcastRoom(io, room);
    });

    socket.on("game:draw", ({ type }: { type: TileType }) => {
      const code = socketRoom.get(socket.id);
      if (!code) {
        return;
      }
      const room = rooms.get(code);
      if (!room) {
        return;
      }
      const current = room.players.find((player) => player.id === socket.id);
      if (!current || current.eliminatedRound || current.hasLeft) {
        return;
      }
      if (room.phase !== "draw") {
        return;
      }
      if (current.committedThisRound) {
        return;
      }
      if (current.drawnTile) {
        socket.emit("room:error", { message: "You already drew a tile." });
        return;
      }
      const nextTile = drawRandomTile(room.bag, type);
      if (!nextTile) {
        socket.emit("room:error", { message: "No tiles left in that pool." });
        return;
      }
      room.bag[nextTile] -= 1;
      current.drawnTile = nextTile;
      broadcastRoom(io, room);
    });

    socket.on("game:redraw", () => {
      const code = socketRoom.get(socket.id);
      if (!code) {
        return;
      }
      const room = rooms.get(code);
      if (!room) {
        return;
      }
      const current = room.players.find((player) => player.id === socket.id);
      if (!current || current.eliminatedRound || current.hasLeft) {
        return;
      }
      if (room.phase !== "draw") {
        return;
      }
      if (current.committedThisRound) {
        return;
      }
      if (!current.drawnTile) {
        socket.emit("room:error", { message: "Draw a tile first." });
        return;
      }
      if (current.redrawTile) {
        socket.emit("room:error", { message: "Redraw already drawn." });
        return;
      }
      if (current.redrawUsed) {
        socket.emit("room:error", { message: "Redraw already used." });
        return;
      }
      const previousType = LETTER_TYPES[current.drawnTile];
      if (!previousType) {
        socket.emit("room:error", { message: "Unable to redraw that tile." });
        return;
      }
      const nextTile = drawRandomTile(room.bag, previousType);
      if (!nextTile) {
        socket.emit("room:error", { message: "No tiles left in that pool." });
        return;
      }
      room.bag[nextTile] -= 1;
      current.redrawTile = nextTile;
      current.redrawUsed = true;
      broadcastRoom(io, room);
    });

    socket.on(
      "game:commit",
      ({ words }: { words: string[] }) => {
        const code = socketRoom.get(socket.id);
        if (!code) {
          return;
        }
        const room = rooms.get(code);
        if (!room) {
          return;
        }
        const current = room.players.find((player) => player.id === socket.id);
        if (!current || current.eliminatedRound || current.hasLeft) {
          return;
        }
        if (room.phase !== "draw") {
          return;
        }
        if (current.committedThisRound) {
          return;
        }
        if (!current.drawnTile) {
          socket.emit("room:error", { message: "Draw a tile first." });
          return;
        }
        const trimmedWords = words
          .map(normalizeWord)
          .filter((word) => word.length > 0);
        if (trimmedWords.length === 0) {
          socket.emit("room:error", { message: "Enter at least one word." });
          return;
        }
        if (dictionary.size > 0) {
          const invalidWords = trimmedWords.filter(
            (word) => word.length > 1 && !dictionary.has(word),
          );
          if (invalidWords.length > 0) {
            socket.emit("room:error", {
              message: `Not in dictionary: ${invalidWords.join(", ")}.`,
            });
            return;
          }
        }
        const choice = getAutoAddChoice(
          trimmedWords,
          current.keptTiles,
          current.drawnTile,
          current.redrawTile,
          current.collectedTile,
        );
        if (choice === "none") {
          socket.emit("room:error", {
            message: "Your commit must include the new tile.",
          });
          return;
        }
        const addTile =
          choice === "drawn"
            ? current.drawnTile
            : choice === "redraw"
              ? current.redrawTile
              : current.collectedTile;
        if (!addTile) {
          socket.emit("room:error", {
            message: "Your commit must include the new tile.",
          });
          return;
        }
        const usedLetters = trimmedWords.join("").split("");
        const usedCounts = countLetters(usedLetters);
        const keptCounts = countLetters(current.keptTiles);
        const availableCounts = countLetters([...current.keptTiles, addTile]);
        for (const letter of Object.keys(usedCounts)) {
          if ((availableCounts[letter] ?? 0) < usedCounts[letter]) {
            socket.emit("room:error", {
              message: "Your words use letters you do not have.",
            });
            return;
          }
        }
        for (const letter of Object.keys(keptCounts)) {
          if ((usedCounts[letter] ?? 0) < keptCounts[letter]) {
            socket.emit("room:error", {
              message: "You must use all previously kept tiles.",
            });
            return;
          }
        }
        if (usedLetters.length !== current.keptTiles.length + 1) {
          socket.emit("room:error", {
            message: "Use all kept tiles plus exactly one new tile.",
          });
          return;
        }
        if ((usedCounts[addTile] ?? 0) === 0) {
          socket.emit("room:error", {
            message: "Your commit must include the new tile.",
          });
          return;
        }

        let passedTile: string | null = null;
        let discardedTile: string | null = null;
        if (choice === "collected") {
          passedTile = current.drawnTile ?? current.redrawTile;
          if (current.redrawTile && passedTile !== current.redrawTile) {
            discardedTile = current.redrawTile;
          }
        } else if (choice === "drawn") {
          passedTile = current.collectedTile ?? current.redrawTile;
          if (current.redrawTile && passedTile !== current.redrawTile) {
            discardedTile = current.redrawTile;
          }
        } else if (choice === "redraw") {
          passedTile = current.collectedTile ?? current.drawnTile;
          if (current.drawnTile && passedTile !== current.drawnTile) {
            discardedTile = current.drawnTile;
          }
        }
        if (discardedTile) {
          room.bag[discardedTile] = (room.bag[discardedTile] ?? 0) + 1;
        }
        current.keptTiles = [...current.keptTiles, addTile];
        current.lastCommitWords = trimmedWords;
        current.passTile = passedTile;
        current.committedThisRound = true;
        current.drawnTile = null;
        current.redrawTile = null;
        current.collectedTile = null;
        if (checkRoundComplete(room)) {
          resolveRound(room);
        }
        broadcastRoom(io, room);
      },
    );

    socket.on("game:giveup", () => {
      const code = socketRoom.get(socket.id);
      if (!code) {
        return;
      }
      const room = rooms.get(code);
      if (!room) {
        return;
      }
      const current = room.players.find((player) => player.id === socket.id);
      if (!current || current.eliminatedRound || current.hasLeft) {
        return;
      }
      current.eliminatedRound = room.round;
      current.drawnTile = null;
      current.collectedTile = null;
      current.passTile = null;
      current.committedThisRound = true;
      if (finalizeIfSingleActive(room)) {
        broadcastRoom(io, room);
        return;
      }
      if (checkRoundComplete(room)) {
        resolveRound(room);
      }
      broadcastRoom(io, room);
    });

    socket.on("game:end", () => {
      const code = socketRoom.get(socket.id);
      if (!code) {
        return;
      }
      const room = rooms.get(code);
      if (!room) {
        return;
      }
      if (room.hostId !== socket.id) {
        socket.emit("room:error", { message: "Only the host can end the game." });
        return;
      }
      room.phase = "setup";
      room.winnerText = null;
      room.round = 1;
      room.bag = createBag();
      room.players = room.players
        .filter((player) => !player.hasLeft)
        .map((player) => ({
          ...player,
          keptTiles: [],
          incomingTile: null,
          drawnTile: null,
          redrawTile: null,
          collectedTile: null,
          committedThisRound: false,
          passTile: null,
          hasLeft: false,
          eliminatedRound: null,
          lastCommitWords: [],
          redrawUsed: false,
        }));
      broadcastRoom(io, room);
    });

    socket.on("room:leave", () => {
      const code = socketRoom.get(socket.id);
      if (!code) {
        return;
      }
      const room = rooms.get(code);
      const token = socketToken.get(socket.id);
      socketRoom.delete(socket.id);
      socketToken.delete(socket.id);
      if (token) {
        tokenRoom.delete(token);
      }
      socket.leave(code);
      if (!room) {
        return;
      }
      const leavingPlayer = room.players.find(
        (player) => player.id === socket.id,
      );
      const isActivePhase =
        room.phase !== "setup" && room.phase !== "complete";
      if (leavingPlayer && isActivePhase) {
        leavingPlayer.eliminatedRound = room.round;
        leavingPlayer.drawnTile = null;
        leavingPlayer.collectedTile = null;
        leavingPlayer.passTile = null;
        leavingPlayer.committedThisRound = true;
        leavingPlayer.hasLeft = true;
      } else {
        room.players = room.players.filter((player) => player.id !== socket.id);
      }
      if (room.players.length === 0 || room.players.every((p) => p.hasLeft)) {
        room.players.forEach((player) => {
          tokenRoom.delete(player.token);
        });
        rooms.delete(code);
        return;
      }
      if (room.hostId === socket.id) {
        if (leavingPlayer?.hasLeft) {
          const nextHost =
            room.players.find((player) => !player.hasLeft && !player.eliminatedRound) ??
            room.players.find((player) => !player.hasLeft) ??
            room.players[0];
          room.hostId = nextHost.id;
        }
      }
      if (!finalizeIfSingleActive(room)) {
        if (
          room.phase !== "setup" &&
          room.phase !== "complete" &&
          checkRoundComplete(room)
        ) {
          resolveRound(room);
        }
      }
      broadcastRoom(io, room);
    });

    socket.on("disconnect", () => {
      const code = socketRoom.get(socket.id);
      if (!code) {
        return;
      }
      const room = rooms.get(code);
      socketRoom.delete(socket.id);
      socketToken.delete(socket.id);
      if (!room) {
        return;
      }
      console.log(`disconnect ${socket.id} from ${code}`);
      const leavingPlayer = room.players.find(
        (player) => player.id === socket.id,
      );
      if (leavingPlayer) {
        leavingPlayer.connected = false;
      } else {
        room.players = room.players.filter((player) => player.id !== socket.id);
      }
      if (room.players.length === 0 || room.players.every((p) => p.hasLeft)) {
        room.players.forEach((player) => {
          tokenRoom.delete(player.token);
        });
        console.log(`room:destroy ${code}`);
        rooms.delete(code);
        return;
      }
      if (room.hostId === socket.id) {
        const nextHost =
          room.players.find((player) => !player.hasLeft && !player.eliminatedRound) ??
          room.players.find((player) => !player.hasLeft) ??
          room.players[0];
        room.hostId = nextHost.id;
      }
      if (!finalizeIfSingleActive(room)) {
        if (
          room.phase !== "setup" &&
          room.phase !== "complete" &&
          checkRoundComplete(room)
        ) {
          resolveRound(room);
        }
      }
      broadcastRoom(io, room);
    });
  });

  const port = Number(process.env.PORT) || 3000;
  server.listen(port, () => {
    console.log(`> Ready on http://localhost:${port}`);
  });
});
