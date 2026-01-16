import assert from "node:assert/strict";
import { createBag, drawFromAny, drawRandomTile, LETTER_TYPES, TILE_DISTRIBUTION } from "../shared/tiles";
import { withMockRandom } from "./helpers";

assert.equal(LETTER_TYPES.A, "vowel", "LETTER_TYPES maps letters to types");
assert.equal(LETTER_TYPES.B, "consonant", "LETTER_TYPES maps consonants");

const bag = createBag();
assert.equal(bag.A, 13, "createBag seeds correct counts");
assert.equal(bag.Z, 2, "createBag seeds Z");

withMockRandom(0, () => {
  const firstVowel = drawRandomTile({ ...bag }, "vowel");
  assert.equal(firstVowel, "A", "drawRandomTile picks first vowel with random 0");
});

withMockRandom(0, () => {
  const firstAny = drawFromAny({ ...bag });
  assert.equal(firstAny, TILE_DISTRIBUTION[0].letter, "drawFromAny picks first tile");
});

const empty = drawFromAny({});
assert.equal(empty, null, "drawFromAny returns null when bag is empty");

const emptyDraw = drawRandomTile({}, "vowel");
assert.equal(emptyDraw, null, "drawRandomTile returns null when bag empty");

withMockRandom(0, () => {
  const oddDraw = drawFromAny({ A: 0.5 });
  assert.equal(oddDraw, null, "drawFromAny returns null when roll never hits");
});

withMockRandom(0, () => {
  const oddDraw = drawRandomTile({ A: 0.5 }, "vowel");
  assert.equal(oddDraw, null, "drawRandomTile returns null when roll never hits");
});
