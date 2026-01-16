import assert from "node:assert/strict";
import type { Server as IOServer } from "socket.io";
import { resetServerState, withMockRandomSequence } from "./helpers";
import {
  __test__getNextActiveIndex,
  addPlayerToRoom,
  beginRound,
  broadcastRoom,
  buildClientState,
  checkRoundComplete,
  createRoom,
  finalizeIfSingleActive,
  resolveRound,
} from "../server/room";
import { rooms, socketRoom, tokenRoom } from "../server/state";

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

withMockRandomSequence([0, 0.1, 0.2], () => {
  const first = createRoom("host-1", "Host", "");
  const second = createRoom("host-2", "Host");
  assert.notEqual(first.code, second.code, "createRoom avoids duplicate codes");
});

const room = createRoom("host-3", "Host");
assert.equal(room.phase, "setup", "createRoom starts in setup");
assert.equal(room.players.length, 1, "createRoom adds host player");
assert.ok(rooms.has(room.code), "createRoom registers room");

withMockRandomSequence([0.3], () => {
  const dup = createRoom("host-4", "Host", "DUPL");
  const next = createRoom("host-5", "Host", "DUPL");
  assert.equal(dup.code, "DUPL", "createRoom uses requested code");
  assert.notEqual(next.code, "DUPL", "createRoom resolves duplicate code");
});

const { io, emits } = createIoStub();
addPlayerToRoom(io, { id: "player-2", join: () => undefined }, room, "Sam");
assert.equal(room.players.length, 2, "addPlayerToRoom adds another player");
assert.ok(socketRoom.has("player-2"), "addPlayerToRoom updates socketRoom");
addPlayerToRoom(io, { id: "player-2", join: () => undefined }, room, "Sam");
assert.equal(room.players.length, 2, "addPlayerToRoom ignores duplicate socket");
addPlayerToRoom(io, { id: "player-3", join: () => undefined }, room, "Ava", "tok-3");
assert.ok(tokenRoom.has("tok-3"), "addPlayerToRoom stores token");

room.players[0].incomingTile = "A";
room.players[0].drawnTile = "B";
room.players[0].redrawTile = "C";
room.players[0].committedThisRound = true;
beginRound(room);
assert.equal(room.phase, "draw", "beginRound sets draw phase");
assert.equal(room.players[0].drawnTile, null, "beginRound clears drawn");
assert.equal(room.players[0].redrawTile, null, "beginRound clears redraw");
assert.equal(room.players[0].collectedTile, "A", "beginRound collects incoming");

room.players[0].eliminatedRound = room.round;
room.players[0].incomingTile = "Z";
beginRound(room);
assert.equal(room.players[0].collectedTile, "A", "beginRound skips eliminated players");
room.players[0].eliminatedRound = null;

room.players[0].passTile = "Z";
room.players[1].passTile = "Y";
room.players[0].committedThisRound = true;
room.players[1].committedThisRound = true;
resolveRound(room);
assert.equal(room.round, 2, "resolveRound increments round");
assert.equal(room.phase, "draw", "resolveRound begins next round");

room.players[0].eliminatedRound = room.round;
room.players[1].eliminatedRound = room.round;
resolveRound(room);
assert.equal(room.phase, "complete", "resolveRound completes when no active");

room.phase = "draw";
room.players[0].eliminatedRound = null;
room.players[1].eliminatedRound = room.round;
room.players[0].hasLeft = false;
room.players[1].hasLeft = false;
room.players[0].name = "Host";
room.players[2].eliminatedRound = room.round;
resolveRound(room);
assert.equal(room.winnerText, "Host wins the game.", "resolveRound sets winner when one active");

room.players[0].name = "";
room.phase = "draw";
resolveRound(room);
assert.equal(room.winnerText, "Shared win this round.", "resolveRound falls back when winner name is empty");

room.phase = "draw";
room.players[0].eliminatedRound = null;
room.players[1].eliminatedRound = null;
room.players[0].passTile = null;
room.players[1].passTile = null;
resolveRound(room);
assert.equal(room.round, 3, "resolveRound still advances without pass tiles");

room.players[0].committedThisRound = true;
room.players[1].committedThisRound = true;
assert.equal(checkRoundComplete(room), true, "checkRoundComplete true when all committed");
room.players[0].committedThisRound = false;
room.players[1].committedThisRound = true;
assert.equal(checkRoundComplete(room), false, "checkRoundComplete false when not all committed");

room.players[0].eliminatedRound = room.round;
room.players[1].eliminatedRound = room.round;
assert.equal(checkRoundComplete(room), true, "checkRoundComplete true when no active");

room.players[0].eliminatedRound = null;
room.players[1].eliminatedRound = room.round;
assert.equal(checkRoundComplete(room), true, "checkRoundComplete true when one active");

assert.equal(__test__getNextActiveIndex([], 0), -1, "getNextActiveIndex handles empty list");

room.players[0].eliminatedRound = 2;
room.players[1].eliminatedRound = 2;
const finalized = finalizeIfSingleActive(room);
assert.equal(finalized, true, "finalizeIfSingleActive handles no active players");
assert.equal(room.phase, "complete", "finalizeIfSingleActive sets complete");

room.phase = "setup";
assert.equal(finalizeIfSingleActive(room), false, "finalizeIfSingleActive skips setup");
room.phase = "draw";
room.players[0].eliminatedRound = null;
room.players[1].eliminatedRound = null;
assert.equal(finalizeIfSingleActive(room), false, "finalizeIfSingleActive skips multiple active");

room.players[0].eliminatedRound = null;
room.players[1].eliminatedRound = 2;
room.phase = "draw";
finalizeIfSingleActive(room);
assert.equal(room.winnerText?.includes(room.players[0].name), true, "winner text includes last active player");

room.players[0].name = "";
room.phase = "draw";
finalizeIfSingleActive(room);
assert.equal(room.winnerText, "Shared win this round.", "finalizeIfSingleActive falls back when name empty");

const state = buildClientState(room, room.players[0].id);
assert.equal(state.room.code, room.code, "buildClientState uses room code");
assert.equal(state.you.id, room.players[0].id, "buildClientState returns correct player");

let threw = false;
try {
  buildClientState(room, "missing");
} catch {
  threw = true;
}
assert.equal(threw, true, "buildClientState throws when missing player");

socketRoom.set(room.players[0].id, room.code);
broadcastRoom(io, room);
assert.ok(emits.some((emit) => emit.event === "state:update"), "broadcastRoom emits state");
