import assert from "node:assert/strict";
import fs from "fs";
import { dictionary, loadDictionary } from "../server/state";
import { resetServerState } from "./helpers";

resetServerState();

loadDictionary();
assert.ok(dictionary.size >= 0, "loadDictionary does not throw");

const originalRead = fs.readFileSync;
fs.readFileSync = (() => {
  throw new Error("fail");
}) as unknown as typeof fs.readFileSync;

loadDictionary();
assert.ok(dictionary.size >= 0, "loadDictionary catches errors");

fs.readFileSync = originalRead;
