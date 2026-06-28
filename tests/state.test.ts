import assert from "node:assert/strict";
import fs from "fs";
import { dictionary, loadDictionary } from "../server/state";
import { resetServerState } from "./helpers";

resetServerState();

// Loads the Scrabble word list from data/scrabble.txt.
loadDictionary();
assert.ok(dictionary.size > 1000, "loadDictionary populates the dictionary");
assert.ok(dictionary.has("HELLO"), "loadDictionary loads real words");

// A missing/unreadable file is handled gracefully and keeps the loaded set intact.
const sizeBefore = dictionary.size;
const originalRead = fs.readFileSync;
fs.readFileSync = (() => {
  throw new Error("fail");
}) as unknown as typeof fs.readFileSync;

loadDictionary();
assert.equal(dictionary.size, sizeBefore, "loadDictionary catches errors");

fs.readFileSync = originalRead;
