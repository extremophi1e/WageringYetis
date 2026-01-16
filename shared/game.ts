export type AutoAddChoice = "drawn" | "redraw" | "collected" | "none";

export const normalizeWord = (word: string) =>
  word.toUpperCase().replace(/[^A-Z]/g, "");

export const countLetters = (letters: string[]) =>
  letters.reduce<Record<string, number>>((acc, letter) => {
    acc[letter] = (acc[letter] ?? 0) + 1;
    return acc;
  }, {});

export const getAutoAddChoice = (
  wordInputs: string[],
  keptTiles: string[],
  drawn: string | null,
  redraw: string | null,
  collected: string | null,
): AutoAddChoice => {
  const trimmedWords = wordInputs
    .map(normalizeWord)
    .filter((word) => word.length > 0);
  const usedCounts = countLetters(trimmedWords.join("").split(""));
  const keptCounts = countLetters(keptTiles);

  let extraLetter: string | null = null;
  let extraTotal = 0;
  Object.keys(usedCounts).forEach((letter) => {
    const diff = (usedCounts[letter] ?? 0) - (keptCounts[letter] ?? 0);
    if (diff > 0) {
      extraTotal += diff;
      if (diff > 1) {
        extraLetter = null;
        extraTotal = 2;
        return;
      }
      if (extraLetter && extraLetter !== letter) {
        extraLetter = null;
        extraTotal = 2;
        return;
      }
      extraLetter = letter;
    }
  });
  if (extraTotal !== 1 || !extraLetter) {
    return "none";
  }
  const candidates: Array<Exclude<AutoAddChoice, "none">> = [];
  if (drawn === extraLetter) {
    candidates.push("drawn");
  }
  if (redraw === extraLetter) {
    candidates.push("redraw");
  }
  if (collected === extraLetter) {
    candidates.push("collected");
  }
  if (candidates.length === 0) {
    return "none";
  }
  if (candidates.includes("drawn")) {
    return "drawn";
  }
  if (candidates.includes("redraw")) {
    return "redraw";
  }
  return "collected";
};

export const resolvePassTile = (
  choice: AutoAddChoice,
  drawn: string | null,
  redraw: string | null,
  collected: string | null,
) => {
  if (choice === "collected") {
    return drawn ?? redraw ?? null;
  }
  if (choice === "drawn") {
    return collected ?? redraw ?? null;
  }
  if (choice === "redraw") {
    return collected ?? drawn ?? null;
  }
  return null;
};

export const resolveDiscardedTile = (
  choice: AutoAddChoice,
  drawn: string | null,
  redraw: string | null,
  collected: string | null,
) => {
  if (choice === "collected") {
    if (redraw && redraw !== drawn) {
      return redraw;
    }
    return null;
  }
  if (choice === "drawn") {
    if (redraw && redraw !== collected) {
      return redraw;
    }
    return null;
  }
  if (choice === "redraw") {
    if (drawn && drawn !== collected) {
      return drawn;
    }
    return null;
  }
  return null;
};
