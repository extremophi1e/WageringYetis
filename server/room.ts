import type { Server as IOServer } from "socket.io";
import type { ClientState } from "../shared/types";
import { createBag } from "../shared/tiles";
import { RoomState, PlayerState } from "./types";
import { rooms, socketRoom, socketToken, tokenRoom } from "./state";

const createRoomCode = () =>
  Math.random().toString(36).slice(2, 6).toUpperCase();

export const normalizeRoomCode = (code: string) =>
  code.toUpperCase().replace(/[^A-Z0-9]/g, "");

export const createRoom = (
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

export const addPlayerToRoom = (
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

export const __test__getNextActiveIndex = getNextActiveIndex;

export const beginRound = (room: RoomState) => {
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

export const resolveRound = (room: RoomState) => {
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
    room.winnerText = winner
      ? `${winner} wins the game.`
      : "Shared win this round.";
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

export const checkRoundComplete = (room: RoomState) => {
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

export const finalizeIfSingleActive = (room: RoomState) => {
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
  room.winnerText = winner
    ? `${winner} wins the game.`
    : "Shared win this round.";
  return true;
};

export const buildClientState = (room: RoomState, socketId: string): ClientState => {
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

export const broadcastRoom = (io: IOServer, room: RoomState) => {
  finalizeIfSingleActive(room);
  room.players.forEach((player) => {
    if (!socketRoom.has(player.id)) {
      return;
    }
    io.to(player.id).emit("state:update", buildClientState(room, player.id));
  });
};
