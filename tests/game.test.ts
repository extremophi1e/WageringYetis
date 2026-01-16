import assert from "node:assert/strict";
import {
  countLetters,
  getAutoAddChoice,
  normalizeWord,
  resolveDiscardedTile,
  resolvePassTile,
} from "../shared/game";

const assertEqual = <T>(actual: T, expected: T, message: string) => {
  assert.equal(actual, expected, message);
};

const run = () => {
  assertEqual(normalizeWord("a-b!c"), "ABC", "normalizeWord strips non-letters");
  assert.deepEqual(
    countLetters(["A", "A", "B"]),
    { A: 2, B: 1 },
    "countLetters counts letters",
  );

  const choiceDrawn = getAutoAddChoice(
    ["ABR"],
    ["A", "B"],
    "R",
    null,
    "C",
  );
  assertEqual(choiceDrawn, "drawn", "prefers drawn tile when it matches");

  const choiceRedraw = getAutoAddChoice(
    ["AB"],
    ["A"],
    "C",
    "B",
    "D",
  );
  assertEqual(choiceRedraw, "redraw", "uses redraw tile when it matches");

  const choiceCollected = getAutoAddChoice(
    ["AD"],
    ["A"],
    "B",
    "C",
    "D",
  );
  assertEqual(choiceCollected, "collected", "uses collected tile when it matches");

  const choiceNone = getAutoAddChoice(
    ["ABC"],
    ["A"],
    "B",
    "C",
    "D",
  );
  assertEqual(choiceNone, "none", "requires exactly one extra tile");

  const choiceMissing = getAutoAddChoice(
    ["AD"],
    ["A"],
    "B",
    "C",
    "E",
  );
  assertEqual(choiceMissing, "none", "returns none when no matching candidates");

  const choiceNoneMulti = getAutoAddChoice(
    ["AB"],
    [],
    "A",
    "B",
    null,
  );
  assertEqual(choiceNoneMulti, "none", "rejects multiple extra letters");

  const choiceTooManySame = getAutoAddChoice(
    ["AAA"],
    ["A"],
    "A",
    null,
    null,
  );
  assertEqual(choiceTooManySame, "none", "rejects multiple extra of same letter");

  const choiceTooManyDifferent = getAutoAddChoice(
    ["AB"],
    [],
    "A",
    null,
    null,
  );
  assertEqual(choiceTooManyDifferent, "none", "rejects extra letters across tiles");

  assertEqual(
    resolvePassTile("drawn", "A", "B", "C"),
    "C",
    "pass collected tile when drawn is used",
  );
  assertEqual(
    resolvePassTile("redraw", "A", "B", "C"),
    "C",
    "pass collected tile when redraw is used",
  );
  assertEqual(
    resolvePassTile("collected", "A", "B", "C"),
    "A",
    "pass drawn tile when collected is used",
  );
  assertEqual(
    resolvePassTile("none", "A", "B", "C"),
    null,
    "resolvePassTile returns null when no choice",
  );

  assertEqual(
    resolveDiscardedTile("drawn", "A", "B", "C"),
    "B",
    "discard redraw tile when drawn is used and collected is passed",
  );
  assertEqual(
    resolveDiscardedTile("redraw", "A", "B", "C"),
    "A",
    "discard drawn tile when redraw is used and collected is passed",
  );
  assertEqual(
    resolveDiscardedTile("collected", "A", "B", "C"),
    "B",
    "discard redraw tile when collected is used and drawn is passed",
  );
  assertEqual(
    resolveDiscardedTile("collected", "A", "A", "C"),
    null,
    "no discard when redraw matches drawn",
  );
  assertEqual(
    resolveDiscardedTile("redraw", "A", "B", "A"),
    null,
    "no discard when drawn matches collected",
  );

  assertEqual(
    resolveDiscardedTile("none", "A", "B", "C"),
    null,
    "no discard when no choice resolved",
  );
};

run();
