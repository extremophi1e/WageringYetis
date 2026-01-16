import assert from "node:assert/strict";
import type { Server as IOServer } from "socket.io";
import { resetServerState } from "./helpers";
import { createRoom } from "../server/room";
import { rooms, socketRoom, socketToken, tokenRoom } from "../server/state";
import { attachSocketToPlayer, markDisconnected, reconnectByToken } from "../server/player";

type EmitRecord = { to: string; event: string; payload: unknown };

const createIoStub = () => {
  const emits: EmitRecord[] = [];
  const io = {
    to: (id: string) => ({
      emit: (event: string, payload: unknown) => {
        emits.push({ to: id, event, payload });
      },
    }),
  } as unknown as IOServer;
  return { io, emits };
};

resetServerState();

const room = createRoom("host-1", "Host", undefined, "token-1");
rooms.set(room.code, room);
tokenRoom.set("token-1", room.code);

const { io, emits } = createIoStub();
const attached = attachSocketToPlayer(
  io,
  { id: "socket-2", join: () => undefined },
  room,
  "token-1",
);
assert.equal(attached, true, "attachSocketToPlayer returns true on success");
assert.equal(room.players[0].id, "socket-2", "attachSocketToPlayer updates player id");
assert.ok(socketRoom.has("socket-2"), "attachSocketToPlayer updates socketRoom");
assert.ok(socketToken.has("socket-2"), "attachSocketToPlayer updates socketToken");
assert.ok(emits.length > 0, "attachSocketToPlayer broadcasts");

room.players[0].connected = true;
const disconnected = markDisconnected(room, "socket-2");
assert.equal(disconnected?.connected, false, "markDisconnected marks player disconnected");

reconnectByToken(io, { id: "socket-3", join: () => undefined }, "token-1");
assert.equal(room.players[0].id, "socket-3", "reconnectByToken rebinds socket");

room.players[0].hasLeft = true;
const blocked = attachSocketToPlayer(
  io,
  { id: "socket-4", join: () => undefined },
  room,
  "token-1",
);
assert.equal(blocked, false, "attachSocketToPlayer rejects left player");

reconnectByToken(io, { id: "socket-5", join: () => undefined }, "missing-token");
assert.equal(room.players[0].id, "socket-3", "reconnectByToken ignores missing token");

tokenRoom.set("orphan", "MISSING");
reconnectByToken(io, { id: "socket-6", join: () => undefined }, "orphan");
assert.ok(!tokenRoom.has("orphan"), "reconnectByToken clears stale tokens");

const removed = markDisconnected(room, "missing-socket");
assert.equal(removed, null, "markDisconnected returns null for missing player");
