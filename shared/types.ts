export type TileType = "vowel" | "consonant";

export type RoomPhase = "setup" | "draw" | "commit" | "complete";

export type PublicPlayer = {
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

export type RoomPublic = {
  code: string;
  hostId: string;
  players: PublicPlayer[];
  round: number;
  phase: RoomPhase;
  winnerText: string | null;
};

export type ClientState = {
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

export const TYPES_LOADED = true;

export const __test__toggle = (value: boolean) => (value ? "on" : "off");
