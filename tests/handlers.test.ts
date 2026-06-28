import assert from "node:assert/strict";
import type { Server as IOServer } from "socket.io";
import { registerSocketHandlers } from "../server/handlers";
import { rooms, socketRoom, socketToken, tokenRoom, dictionary } from "../server/state";
import { resetServerState, withMockRandom } from "./helpers";

type HandlerMap = Record<string, (payload?: any) => void>;
type EmitEntry = { event: string; payload: any };
type IoEmit = { to: string; event: string; payload: any };

const createSocketStub = (id: string) => {
  const handlers: HandlerMap = {};
  const emitted: EmitEntry[] = [];
  return {
    id,
    handlers,
    emitted,
    on: (event: string, handler: (payload?: any) => void) => {
      handlers[event] = handler;
    },
    emit: (event: string, payload: any) => {
      emitted.push({ event, payload });
    },
    join: () => undefined,
    leave: () => undefined,
  };
};

const createIoStub = () => {
  const events: IoEmit[] = [];
  const io = {
    to: (id: string) => ({
      emit: (event: string, payload: any) => {
        events.push({ to: id, event, payload });
      },
    }),
  } as unknown as IOServer;
  return { io, events };
};

const setup = (id: string) => {
  const { io, events } = createIoStub();
  const socket = createSocketStub(id);
  registerSocketHandlers(io, socket as any);
  return { io, events, socket };
};

resetServerState();

// room:create validation
{
  const { socket } = setup("sock-create");
  socket.handlers["room:create"]({ name: "Host", code: "AB" });
  assert.equal(
    socket.emitted.at(-1)?.event,
    "room:error",
    "room:create rejects short code",
  );

  socket.handlers["room:create"]({ name: "Host", code: "ROOM" });
  socket.handlers["room:create"]({ name: "Other", code: "ROOM" });
  assert.equal(
    socket.emitted.at(-1)?.event,
    "room:error",
    "room:create rejects duplicate code",
  );
}

resetServerState();

// room:join validation and attach by token
{
  const host = setup("host-1");
  host.socket.handlers["room:create"]({ name: "Host", code: "ROOM", token: "tok-1" });
  const joiner = setup("joiner-1");
  joiner.socket.handlers["room:join"]({ name: "Sam", code: "RO" });
  assert.equal(
    joiner.socket.emitted.at(-1)?.event,
    "room:error",
    "room:join rejects short code",
  );

  joiner.socket.handlers["room:join"]({ name: "Sam", code: "NOPE" });
  assert.equal(
    joiner.socket.emitted.at(-1)?.event,
    "room:error",
    "room:join rejects missing room",
  );

  host.socket.handlers["room:join"]({ name: "Host", code: "ROOM" });
  assert.equal(
    rooms.get("ROOM")?.players.length,
    1,
    "room:join ignores duplicate socket",
  );

  const reconnect = setup("reconnect-1");
  reconnect.socket.handlers["room:join"]({ name: "Host", code: "ROOM", token: "tok-1" });
  assert.equal(
    rooms.get("ROOM")?.players[0].id,
    "reconnect-1",
    "room:join attaches existing token",
  );
}

resetServerState();

// room:quickplay branches
{
  const quick = setup("quick-1");
  quick.socket.handlers["room:create"]({ name: "Host", code: "ROOM" });
  quick.socket.handlers["room:quickplay"]({ name: "Host" });
  assert.equal(
    quick.socket.emitted.at(-1)?.event,
    "room:error",
    "room:quickplay rejects when already in room",
  );

  resetServerState();
  const quick2 = setup("quick-2");
  quick2.socket.handlers["room:quickplay"]({ name: "Host", token: "tok-2" });
  assert.ok(tokenRoom.has("tok-2"), "room:quickplay stores token when creating");

  resetServerState();
  const host = setup("quick-3-host");
  host.socket.handlers["room:create"]({ name: "Host", code: "ROOM" });
  const quick3 = setup("quick-3");
  quick3.socket.handlers["room:quickplay"]({ name: "Player" });
  assert.equal(rooms.get("ROOM")?.players.length, 2, "room:quickplay joins open room");
}

resetServerState();

// player:reconnect and room:rename branches
{
  const host = setup("host-2");
  host.socket.handlers["room:create"]({ name: "Host", code: "ROOM", token: "tok-2" });
  const reconnect = setup("reconnect-2");
  reconnect.socket.handlers["player:reconnect"]({});
  reconnect.socket.handlers["player:reconnect"]({ token: "tok-2" });
  assert.ok(socketRoom.has("reconnect-2"), "player:reconnect attaches");

  const rename = setup("rename-1");
  rename.socket.handlers["room:rename"]({ name: "No room" });
  socketRoom.set("rename-1", "ROOM");
  rename.socket.handlers["room:rename"]({ name: "No room" });
  const room = rooms.get("ROOM");
  if (room) {
    room.players[0].id = "rename-1";
  }
  rename.socket.handlers["room:rename"]({ name: "New name" });
  assert.equal(room?.players[0].name, "New name", "room:rename updates name");

  socketRoom.set("rename-1", "MISSING");
  rename.socket.handlers["room:rename"]({ name: "Missing room" });
}

resetServerState();

// game:start branches
{
  const host = setup("host-3");
  host.socket.handlers["game:start"]();
  host.socket.handlers["room:create"]({ name: "Host", code: "ROOM" });
  host.socket.handlers["game:start"]();
  const room = rooms.get("ROOM");
  assert.equal(room?.phase, "setup", "game:start requires 2 players");
  const joiner = setup("joiner-3");
  joiner.socket.handlers["room:join"]({ name: "Sam", code: "ROOM" });
  joiner.socket.handlers["game:start"]();
  if (room) {
    room.players[0].eliminatedRound = room.round;
  }
  host.socket.handlers["game:start"]();
  assert.equal(room?.phase, "draw", "game:start transitions to draw");

  resetServerState();
  const hostMissing = setup("host-3b");
  socketRoom.set(hostMissing.socket.id, "MISSING");
  hostMissing.socket.handlers["game:start"]();
}

resetServerState();

// game:draw branches
{
  const host = setup("host-4");
  host.socket.handlers["game:draw"]({ type: "vowel" });
  host.socket.handlers["room:create"]({ name: "Host", code: "ROOM" });
  const room = rooms.get("ROOM");
  if (room) {
    room.phase = "setup";
  }
  host.socket.handlers["game:draw"]({ type: "vowel" });
  if (room) {
    room.phase = "draw";
  }
  const player = room?.players[0];
  if (player) {
    player.committedThisRound = true;
  }
  host.socket.handlers["game:draw"]({ type: "vowel" });
  if (player) {
    player.committedThisRound = false;
    player.drawnTile = "A";
  }
  host.socket.handlers["game:draw"]({ type: "vowel" });
  if (player) {
    player.drawnTile = null;
  }
  if (room) {
    room.bag = {};
  }
  host.socket.handlers["game:draw"]({ type: "vowel" });
  if (room) {
    room.bag = { A: 1 };
  }
  withMockRandom(0, () => host.socket.handlers["game:draw"]({ type: "vowel" }));
  assert.ok(player?.drawnTile, "game:draw succeeds when valid");

  resetServerState();
  const host2 = setup("host-4b");
  socketRoom.set(host2.socket.id, "MISSING");
  host2.socket.handlers["game:draw"]({ type: "vowel" });

  resetServerState();
  const host3 = setup("host-4c");
  host3.socket.handlers["room:create"]({ name: "Host", code: "ROOM" });
  const room2 = rooms.get("ROOM");
  const player2 = room2?.players[0];
  if (room2 && player2) {
    room2.phase = "draw";
    player2.eliminatedRound = room2.round;
  }
  host3.socket.handlers["game:draw"]({ type: "vowel" });

  resetServerState();
  const host4 = setup("host-4d");
  host4.socket.handlers["room:create"]({ name: "Host", code: "ROOM" });
  const room3 = rooms.get("ROOM");
  const player3 = room3?.players[0];
  if (room3 && player3) {
    room3.phase = "draw";
    player3.hasLeft = true;
  }
  host4.socket.handlers["game:draw"]({ type: "vowel" });
}

resetServerState();

// game:redraw branches
{
  const host = setup("host-5");
  host.socket.handlers["game:redraw"]();
  host.socket.handlers["room:create"]({ name: "Host", code: "ROOM" });
  const room = rooms.get("ROOM");
  if (room) {
    room.phase = "commit";
  }
  host.socket.handlers["game:redraw"]();
  if (room) {
    room.phase = "draw";
  }
  const player = room?.players[0];
  if (player) {
    player.committedThisRound = true;
  }
  host.socket.handlers["game:redraw"]();
  if (player) {
    player.committedThisRound = false;
  }
  host.socket.handlers["game:redraw"]();
  if (player) {
    player.drawnTile = "A";
    player.redrawTile = "B";
  }
  host.socket.handlers["game:redraw"]();
  if (player) {
    player.redrawTile = null;
    player.redrawUsed = true;
  }
  host.socket.handlers["game:redraw"]();
  if (player) {
    player.redrawUsed = false;
    player.drawnTile = "!";
  }
  host.socket.handlers["game:redraw"]();
  if (player) {
    player.drawnTile = "A";
  }
  if (room) {
    room.bag = {};
  }
  host.socket.handlers["game:redraw"]();
  if (room) {
    room.bag = { A: 1 };
  }
  withMockRandom(0, () => host.socket.handlers["game:redraw"]());
  assert.ok(player?.redrawTile, "game:redraw succeeds when valid");

  resetServerState();
  const host2 = setup("host-5b");
  socketRoom.set(host2.socket.id, "MISSING");
  host2.socket.handlers["game:redraw"]();

  resetServerState();
  const host3 = setup("host-5c");
  host3.socket.handlers["room:create"]({ name: "Host", code: "ROOM" });
  const room2 = rooms.get("ROOM");
  const player2 = room2?.players[0];
  if (room2 && player2) {
    room2.phase = "draw";
    player2.eliminatedRound = room2.round;
  }
  host3.socket.handlers["game:redraw"]();

  resetServerState();
  const host4 = setup("host-5d");
  host4.socket.handlers["room:create"]({ name: "Host", code: "ROOM" });
  const room3 = rooms.get("ROOM");
  const player3 = room3?.players[0];
  if (room3 && player3) {
    room3.phase = "draw";
    player3.hasLeft = true;
  }
  host4.socket.handlers["game:redraw"]();
}

resetServerState();

// game:commit branches
{
  const host = setup("host-6");
  host.socket.handlers["game:commit"]({ words: ["A"] });
  host.socket.handlers["room:create"]({ name: "Host", code: "ROOM" });
  const room = rooms.get("ROOM");
  const player = room?.players[0];
  if (room) {
    room.phase = "commit";
  }
  host.socket.handlers["game:commit"]({ words: ["A"] });
  if (room) {
    room.phase = "draw";
  }
  host.socket.handlers["game:commit"]({ words: [""] });
  if (player) {
    player.drawnTile = "A";
  }
  dictionary.add("ZZ");
  host.socket.handlers["game:commit"]({ words: ["ZZ"] });
  dictionary.clear();
  if (player) {
    player.keptTiles = [];
  }
  host.socket.handlers["game:commit"]({ words: [""] });
  host.socket.handlers["game:commit"]({ words: ["AA"] });
  if (player) {
    player.keptTiles = ["B"];
    player.drawnTile = "A";
  }
  host.socket.handlers["game:commit"]({ words: ["AA"] });
  if (player) {
    player.keptTiles = ["A"];
    player.drawnTile = "B";
  }
  host.socket.handlers["game:commit"]({ words: ["B"] });
  if (player) {
    player.keptTiles = ["A"];
    player.drawnTile = "B";
  }
  host.socket.handlers["game:commit"]({ words: ["AB"] });
  assert.equal(player?.committedThisRound, true, "game:commit succeeds on valid words");

  resetServerState();
  const host2 = setup("host-6b");
  host2.socket.handlers["room:create"]({ name: "Host", code: "ROOM" });
  const room2 = rooms.get("ROOM");
  const player2 = room2?.players[0];
  if (room2 && player2) {
    room2.phase = "draw";
    player2.keptTiles = [];
    player2.drawnTile = "A";
    player2.redrawTile = "B";
    player2.collectedTile = "C";
    room2.bag = { B: 0 };
  }
  host2.socket.handlers["game:commit"]({ words: ["A"] });
  assert.equal(room2?.bag.B, 1, "game:commit returns discarded tile to bag");

  resetServerState();
  const host3 = setup("host-6c");
  host3.socket.handlers["room:create"]({ name: "Host", code: "ROOM" });
  const room3 = rooms.get("ROOM");
  const player3 = room3?.players[0];
  if (room3 && player3) {
    room3.phase = "draw";
    player3.keptTiles = [];
    player3.drawnTile = "A";
  }
  host3.socket.handlers["game:commit"]({ words: ["B"] });

  resetServerState();
  const host4 = setup("host-6d");
  socketRoom.set(host4.socket.id, "MISSING");
  host4.socket.handlers["game:commit"]({ words: ["A"] });

  resetServerState();
  const host5 = setup("host-6e");
  host5.socket.handlers["room:create"]({ name: "Host", code: "ROOM" });
  socketRoom.set(host5.socket.id, "ROOM");
  const room5 = rooms.get("ROOM");
  if (room5) {
    room5.players = [];
  }
  host5.socket.handlers["game:commit"]({ words: ["A"] });

  resetServerState();
  const host6 = setup("host-6f");
  host6.socket.handlers["room:create"]({ name: "Host", code: "ROOM" });
  const room6 = rooms.get("ROOM");
  const player6 = room6?.players[0];
  if (room6 && player6) {
    room6.phase = "draw";
    player6.committedThisRound = true;
  }
  host6.socket.handlers["game:commit"]({ words: ["A"] });

  resetServerState();
  const host7 = setup("host-6g");
  host7.socket.handlers["room:create"]({ name: "Host", code: "ROOM" });
  const room7 = rooms.get("ROOM");
  const player7 = room7?.players[0];
  if (room7 && player7) {
    room7.phase = "draw";
    player7.drawnTile = "A";
  }
  dictionary.add("OK");
  host7.socket.handlers["game:commit"]({ words: ["ZZ"] });
  assert.equal(
    host7.socket.emitted.at(-1)?.event,
    "room:error",
    "game:commit rejects multi-letter words not in the dictionary",
  );
  assert.equal(
    player7?.committedThisRound,
    false,
    "game:commit does not commit rejected words",
  );
  dictionary.clear();

  resetServerState();
  const host8 = setup("host-6h");
  host8.socket.handlers["room:create"]({ name: "Host", code: "ROOM" });
  const room8 = rooms.get("ROOM");
  const player8 = room8?.players[0];
  if (room8 && player8) {
    room8.phase = "draw";
    player8.keptTiles = ["A"];
    player8.drawnTile = "B";
    player8.redrawTile = "C";
    player8.collectedTile = "D";
  }
  host8.socket.handlers["game:commit"]({ words: ["AC"] });
  assert.equal(player8?.committedThisRound, true, "game:commit accepts redraw choice");

  resetServerState();
  const host9 = setup("host-6i");
  host9.socket.handlers["room:create"]({ name: "Host", code: "ROOM" });
  const room9 = rooms.get("ROOM");
  const player9 = room9?.players[0];
  if (room9 && player9) {
    room9.phase = "draw";
    player9.keptTiles = ["A"];
    player9.drawnTile = "B";
    player9.collectedTile = "C";
  }
  host9.socket.handlers["game:commit"]({ words: ["AC"] });
  assert.equal(player9?.committedThisRound, true, "game:commit accepts collected choice");
}

resetServerState();

// game:giveup and game:end branches
{
  const host = setup("host-7");
  host.socket.handlers["game:giveup"]();
  host.socket.handlers["game:end"]();
  socketRoom.set(host.socket.id, "MISSING");
  host.socket.handlers["game:end"]();
  host.socket.handlers["game:giveup"]();
  host.socket.handlers["room:create"]({ name: "Host", code: "ROOM" });
  const room = rooms.get("ROOM");
  const player = room?.players[0];
  if (player) {
    player.drawnTile = "A";
  }
  host.socket.handlers["game:giveup"]();
  assert.ok(player?.eliminatedRound !== null, "game:giveup eliminates");

  if (player) {
    player.eliminatedRound = room?.round ?? 1;
  }
  host.socket.handlers["game:giveup"]();

  const joiner = setup("joiner-7");
  joiner.socket.handlers["room:join"]({ name: "Sam", code: "ROOM" });
  joiner.socket.handlers["game:end"]();
  host.socket.handlers["game:end"]();
  assert.equal(room?.phase, "setup", "game:end resets room");

  resetServerState();
  const host2 = setup("host-7b");
  host2.socket.handlers["room:create"]({ name: "Host", code: "ROOM" });
  const joiner2 = setup("joiner-7b");
  joiner2.socket.handlers["room:join"]({ name: "Sam", code: "ROOM" });
  const room2 = rooms.get("ROOM");
  if (room2) {
    room2.phase = "draw";
  }
  joiner2.socket.handlers["game:giveup"]();
  assert.equal(room2?.phase, "complete", "game:giveup can finalize game");
}

resetServerState();

// room:leave branches
{
  const host = setup("host-8");
  host.socket.handlers["room:leave"]();
  host.socket.handlers["room:create"]({ name: "Host", code: "ROOM", token: "tok-8" });
  const room = rooms.get("ROOM");
  if (room) {
    room.phase = "draw";
  }
  host.socket.handlers["room:leave"]();
  assert.ok(room?.players[0].hasLeft, "room:leave marks hasLeft when active");

  resetServerState();
  const host2 = setup("host-9");
  host2.socket.handlers["room:create"]({ name: "Host", code: "ROOM" });
  const room2 = rooms.get("ROOM");
  if (room2) {
    room2.phase = "setup";
  }
  host2.socket.handlers["room:leave"]();
  assert.equal(room2?.players.length, 0, "room:leave removes player in setup");
  assert.ok(!rooms.has("ROOM"), "room:leave deletes room when empty");

  resetServerState();
  const hostNoRoom = setup("host-9x");
  socketRoom.set(hostNoRoom.socket.id, "MISSING");
  hostNoRoom.socket.handlers["room:leave"]();

  resetServerState();
  const host3 = setup("host-9b");
  host3.socket.handlers["room:create"]({ name: "Host", code: "ROOM" });
  const joiner = setup("joiner-9b");
  joiner.socket.handlers["room:join"]({ name: "Sam", code: "ROOM" });
  const room3 = rooms.get("ROOM");
  if (room3) {
    room3.phase = "draw";
    room3.hostId = host3.socket.id;
    room3.players[0].hasLeft = true;
  }
  host3.socket.handlers["room:leave"]();
  assert.equal(room3?.hostId, joiner.socket.id, "room:leave transfers host");

  resetServerState();
  const host4 = setup("host-9c");
  host4.socket.handlers["room:create"]({ name: "Host", code: "ROOM" });
  const joiner1 = setup("joiner-9c-1");
  const joiner2 = setup("joiner-9c-2");
  joiner1.socket.handlers["room:join"]({ name: "Sam", code: "ROOM" });
  joiner2.socket.handlers["room:join"]({ name: "Lee", code: "ROOM" });
  const room4 = rooms.get("ROOM");
  if (room4) {
    room4.phase = "draw";
    room4.players.forEach((player) => {
      player.committedThisRound = true;
      player.passTile = "A";
    });
  }
  host4.socket.handlers["room:leave"]();
  assert.equal(room4?.round, 2, "room:leave resolves round when all committed");

  resetServerState();
  const host5 = setup("host-9d");
  host5.socket.handlers["room:create"]({ name: "Host", code: "ROOM" });
  const joiner3 = setup("joiner-9d");
  joiner3.socket.handlers["room:join"]({ name: "Sam", code: "ROOM" });
  const room5 = rooms.get("ROOM");
  if (room5) {
    room5.phase = "draw";
    room5.hostId = host5.socket.id;
    room5.players[1].eliminatedRound = room5.round;
  }
  host5.socket.handlers["room:leave"]();
  assert.equal(room5?.hostId, joiner3.socket.id, "room:leave host fallback selection");

  resetServerState();
  const host6 = setup("host-9e");
  host6.socket.handlers["room:create"]({ name: "Host", code: "ROOM" });
  const joiner4 = setup("joiner-9e");
  joiner4.socket.handlers["room:join"]({ name: "Sam", code: "ROOM" });
  const room6 = rooms.get("ROOM");
  if (room6) {
    room6.phase = "draw";
    room6.hostId = host6.socket.id;
    room6.players[1].hasLeft = true;
    room6.players[1].eliminatedRound = room6.round;
  }
  host6.socket.handlers["room:leave"]();
  assert.equal(room6?.hostId, room6?.players[0].id, "room:leave host fallback to first player");
}

resetServerState();

// disconnect branches
{
  const host = setup("host-10");
  host.socket.handlers["disconnect"]();
  host.socket.handlers["room:create"]({ name: "Host", code: "ROOM" });
  const room = rooms.get("ROOM");
  host.socket.handlers["disconnect"]();
  assert.equal(room?.players[0].connected, false, "disconnect marks player disconnected");

  resetServerState();
  const host2 = setup("host-11");
  socketRoom.set(host2.socket.id, "MISSING");
  host2.socket.handlers["disconnect"]();

  resetServerState();
  const host3 = setup("host-12");
  host3.socket.handlers["room:create"]({ name: "Host", code: "ROOM" });
  const joiner = setup("joiner-12");
  joiner.socket.handlers["room:join"]({ name: "Sam", code: "ROOM" });
  const room2 = rooms.get("ROOM");
  if (room2) {
    room2.hostId = host3.socket.id;
    room2.phase = "draw";
    room2.players[0].hasLeft = true;
    room2.players[1].committedThisRound = true;
    room2.players[0].committedThisRound = true;
    room2.players[1].passTile = "A";
  }
  host3.socket.handlers["disconnect"]();
  assert.equal(room2?.hostId, joiner.socket.id, "disconnect transfers host");

  resetServerState();
  const host4 = setup("host-13");
  host4.socket.handlers["room:create"]({ name: "Host", code: "ROOM" });
  const room3 = rooms.get("ROOM");
  if (room3) {
    room3.players[0].hasLeft = true;
  }
  host4.socket.handlers["disconnect"]();
  assert.ok(!rooms.has("ROOM"), "disconnect removes room when all left");

  resetServerState();
  const host5 = setup("host-14");
  host5.socket.handlers["room:create"]({ name: "Host", code: "ROOM" });
  const joiner1 = setup("joiner-14-1");
  const joiner2 = setup("joiner-14-2");
  joiner1.socket.handlers["room:join"]({ name: "Sam", code: "ROOM" });
  joiner2.socket.handlers["room:join"]({ name: "Lee", code: "ROOM" });
  const room4 = rooms.get("ROOM");
  if (room4) {
    room4.phase = "draw";
    room4.players.forEach((player) => {
      player.committedThisRound = true;
      player.passTile = "B";
    });
  }
  host5.socket.handlers["disconnect"]();
  assert.equal(room4?.round, 2, "disconnect resolves round when all committed");

  resetServerState();
  const host6 = setup("host-15");
  host6.socket.handlers["room:create"]({ name: "Host", code: "ROOM" });
  const joinerA = setup("joiner-15");
  joinerA.socket.handlers["room:join"]({ name: "Sam", code: "ROOM" });
  const room5 = rooms.get("ROOM");
  if (room5) {
    room5.hostId = host6.socket.id;
    room5.players[1].eliminatedRound = room5.round;
    room5.players[0].hasLeft = true;
  }
  host6.socket.handlers["disconnect"]();
  assert.equal(room5?.hostId, joinerA.socket.id, "disconnect host fallback selection");

  resetServerState();
  const host7 = setup("host-16");
  host7.socket.handlers["room:create"]({ name: "Host", code: "ROOM" });
  const joinerB = setup("joiner-16");
  joinerB.socket.handlers["room:join"]({ name: "Sam", code: "ROOM" });
  const room6 = rooms.get("ROOM");
  if (room6) {
    room6.hostId = host7.socket.id;
    room6.players[1].hasLeft = true;
    room6.players[1].eliminatedRound = room6.round;
  }
  host7.socket.handlers["disconnect"]();
  assert.equal(room6?.hostId, room6?.players[0].id, "disconnect host fallback to first player");
}
