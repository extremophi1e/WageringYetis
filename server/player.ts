import type { Server as IOServer } from "socket.io";
import { RoomState } from "./types";
import { rooms, socketRoom, socketToken, tokenRoom } from "./state";
import { broadcastRoom } from "./room";

export const attachSocketToPlayer = (
  io: IOServer,
  socket: { id: string; join: (room: string) => void },
  room: RoomState,
  token: string,
) => {
  const player = room.players.find((p) => p.token === token);
  if (!player || player.hasLeft) {
    return false;
  }
  player.id = socket.id;
  player.connected = true;
  socketRoom.set(socket.id, room.code);
  socketToken.set(socket.id, token);
  tokenRoom.set(token, room.code);
  socket.join(room.code);
  broadcastRoom(io, room);
  return true;
};

export const reconnectByToken = (
  io: IOServer,
  socket: { id: string; join: (room: string) => void },
  token: string,
) => {
  const code = tokenRoom.get(token);
  if (!code) {
    return;
  }
  const room = rooms.get(code);
  if (!room) {
    tokenRoom.delete(token);
    return;
  }
  attachSocketToPlayer(io, socket, room, token);
};

export const markDisconnected = (room: RoomState, socketId: string) => {
  const player = room.players.find((p) => p.id === socketId);
  if (player) {
    player.connected = false;
  } else {
    room.players = room.players.filter((p) => p.id !== socketId);
  }
  return player ?? null;
};
