import type { TileType } from "./types";

export const TILE_DISTRIBUTION: Array<{
  letter: string;
  count: number;
  type: TileType;
}> = [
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

export const LETTER_TYPES = TILE_DISTRIBUTION.reduce<Record<string, TileType>>(
  (acc, tile) => {
    acc[tile.letter] = tile.type;
    return acc;
  },
  {},
);

export const createBag = () =>
  TILE_DISTRIBUTION.reduce<Record<string, number>>((acc, tile) => {
    acc[tile.letter] = tile.count;
    return acc;
  }, {});

export const drawFromAny = (bag: Record<string, number>) => {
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

export const drawRandomTile = (bag: Record<string, number>, type: TileType) => {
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
