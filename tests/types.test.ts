import assert from "node:assert/strict";
import { TYPES_LOADED as SHARED_TYPES_LOADED, __test__toggle as sharedToggle } from "../shared/types";
import { TYPES_LOADED as SERVER_TYPES_LOADED, __test__toggle as serverToggle } from "../server/types";

assert.equal(SHARED_TYPES_LOADED, true, "shared types module executes");
assert.equal(SERVER_TYPES_LOADED, true, "server types module executes");
assert.equal(sharedToggle(true), "on", "shared types branch on");
assert.equal(sharedToggle(false), "off", "shared types branch off");
assert.equal(serverToggle(true), "on", "server types branch on");
assert.equal(serverToggle(false), "off", "server types branch off");
