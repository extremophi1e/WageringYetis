import type { RoomPhase, TileType } from "../shared/types";

export type PlayerState = {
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

export type RoomState = {
  code: string;
  hostId: string;
  players: PlayerState[];
  round: number;
  bag: Record<string, number>;
  phase: RoomPhase;
  winnerText: string | null;
};

export type DrawPayload = { type: TileType };

export const TYPES_LOADED = true;

export const __test__toggle = (value: boolean) => (value ? "on" : "off");
