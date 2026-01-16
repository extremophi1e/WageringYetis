import fs from "fs";
import path from "path";
import { RoomState } from "./types";

export const rooms = new Map<string, RoomState>();
export const socketRoom = new Map<string, string>();
export const socketToken = new Map<string, string>();
export const tokenRoom = new Map<string, string>();
export const dictionary = new Set<string>();

export const loadDictionary = () => {
  try {
    const dictPath = path.join(process.cwd(), "server", "data", "scrabble.txt");
    const content = fs.readFileSync(dictPath, "utf-8");
    content
      .split(/\r?\n/)
      .map((word) => word.trim().toUpperCase())
      .filter(Boolean)
      .forEach((word) => dictionary.add(word));
  } catch {
    // If missing, skip dictionary validation.
  }
};
