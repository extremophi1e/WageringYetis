import { dictionary, rooms, socketRoom, socketToken, tokenRoom } from "../server/state";

export const resetServerState = () => {
  rooms.clear();
  socketRoom.clear();
  socketToken.clear();
  tokenRoom.clear();
  dictionary.clear();
};

export const withMockRandom = (value: number, fn: () => void) => {
  const original = Math.random;
  Math.random = () => value;
  try {
    fn();
  } finally {
    Math.random = original;
  }
};

export const withMockRandomSequence = (values: number[], fn: () => void) => {
  const original = Math.random;
  let index = 0;
  Math.random = () => {
    const value = values[Math.min(index, values.length - 1)] ?? 0;
    index += 1;
    return value;
  };
  try {
    fn();
  } finally {
    Math.random = original;
  }
};
