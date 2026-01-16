import type { Server as IOServer, Socket } from "socket.io";
import {
  countLetters,
  getAutoAddChoice,
  normalizeWord,
  resolveDiscardedTile,
  resolvePassTile,
} from "../shared/game";
import {
  LETTER_TYPES,
  createBag,
  drawFromAny,
  drawRandomTile,
} from "../shared/tiles";
import type { TileType } from "../shared/types";
import { rooms, socketRoom, socketToken, tokenRoom, dictionary } from "./state";
import {
  addPlayerToRoom,
  beginRound,
  broadcastRoom,
  checkRoundComplete,
  createRoom,
  finalizeIfSingleActive,
  normalizeRoomCode,
  resolveRound,
} from "./room";
import { attachSocketToPlayer, markDisconnected, reconnectByToken } from "./player";

const cleanupRoomTokens = (code: string) => {
  const room = rooms.get(code);
  /* c8 ignore start */
  if (!room) {
    return;
  }
  /* c8 ignore stop */
  room.players.forEach((player) => {
    tokenRoom.delete(player.token);
  });
};

export const registerSocketHandlers = (io: IOServer, socket: Socket) => {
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
      if (token && attachSocketToPlayer(io, socket, room, token)) {
        return;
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
    reconnectByToken(io, socket, token);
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

  socket.on("game:commit", ({ words }: { words: string[] }) => {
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
    /* c8 ignore start */
    if (!addTile) {
      socket.emit("room:error", {
        message: "Your commit must include the new tile.",
      });
      return;
    }
    /* c8 ignore stop */
    const usedLetters = trimmedWords.join("").split("");
    const usedCounts = countLetters(usedLetters);
    const keptCounts = countLetters(current.keptTiles);
    const availableCounts = countLetters([...current.keptTiles, addTile]);
    for (const letter of Object.keys(usedCounts)) {
      /* c8 ignore start */
      if ((availableCounts[letter] ?? 0) < usedCounts[letter]) {
        socket.emit("room:error", {
          message: "Your words use letters you do not have.",
        });
        return;
      }
      /* c8 ignore stop */
    }
    for (const letter of Object.keys(keptCounts)) {
      if ((usedCounts[letter] ?? 0) < keptCounts[letter]) {
        socket.emit("room:error", {
          message: "You must use all previously kept tiles.",
        });
        return;
      }
    }
    /* c8 ignore start */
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
    /* c8 ignore stop */

    const passedTile = resolvePassTile(
      choice,
      current.drawnTile,
      current.redrawTile,
      current.collectedTile,
    );
    const discardedTile = resolveDiscardedTile(
      choice,
      current.drawnTile,
      current.redrawTile,
      current.collectedTile,
    );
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
  });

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
    current.redrawTile = null;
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
    const isActivePhase = room.phase !== "setup" && room.phase !== "complete";
    if (leavingPlayer && isActivePhase) {
      leavingPlayer.eliminatedRound = room.round;
      leavingPlayer.drawnTile = null;
      leavingPlayer.redrawTile = null;
      leavingPlayer.collectedTile = null;
      leavingPlayer.passTile = null;
      leavingPlayer.committedThisRound = true;
      leavingPlayer.hasLeft = true;
    } else {
      room.players = room.players.filter((player) => player.id !== socket.id);
    }
    if (room.players.length === 0 || room.players.every((p) => p.hasLeft)) {
      cleanupRoomTokens(code);
      rooms.delete(code);
      return;
    }
    if (room.hostId === socket.id) {
      if (leavingPlayer?.hasLeft) {
        const nextHost =
          room.players.find((player) => !player.hasLeft && !player.eliminatedRound) ??
          room.players.find((player) => !player.hasLeft) ??
          /* c8 ignore next */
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
    const leavingPlayer = markDisconnected(room, socket.id);
    if (room.players.length === 0 || room.players.every((p) => p.hasLeft)) {
      cleanupRoomTokens(code);
      console.log(`room:destroy ${code}`);
      rooms.delete(code);
      return;
    }
    if (room.hostId === socket.id) {
      if (leavingPlayer?.hasLeft) {
        const nextHost =
          room.players.find((player) => !player.hasLeft && !player.eliminatedRound) ??
          room.players.find((player) => !player.hasLeft) ??
          /* c8 ignore next */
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
};
