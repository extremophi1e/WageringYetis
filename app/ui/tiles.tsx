import { AnimatePresence, motion } from "framer-motion";

type TileSize = "sm" | "md";

type TileRackProps = {
  letters: string[];
  size?: TileSize;
};

export const TileRack = ({ letters, size = "md" }: TileRackProps) => (
  <motion.div layout className="flex flex-wrap gap-2">
    <AnimatePresence mode="popLayout">
      {letters.map((tile, index) => (
        <motion.span
          key={`${tile}-${index}`}
          layout
          initial={{ scale: 0.8, opacity: 0, y: -6 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.8, opacity: 0, y: 6 }}
          className={`relative inline-flex items-center justify-center rounded-md border border-[#5a3d20] bg-[linear-gradient(145deg,_#f7e3b4,_#e4c78f)] text-[#3b2a12] shadow-[0_2px_0_#b08a55,_0_6px_14px_rgba(0,0,0,0.15)] ${
            size === "sm" ? "h-8 w-8 text-base" : "h-10 w-10 text-lg"
          }`}
        >
          <span className="font-semibold">{tile}</span>
        </motion.span>
      ))}
    </AnimatePresence>
  </motion.div>
);

export const renderWordTiles = (word: string, size: TileSize = "sm") => (
  <TileRack letters={word.split("")} size={size} />
);

export const orderTilesByWords = (tiles: string[], wordsToMatch: string[]) => {
  if (wordsToMatch.length === 0) {
    return tiles;
  }
  const remaining = [...tiles];
  const ordered: string[] = [];
  for (const word of wordsToMatch) {
    for (const letter of word.split("")) {
      const index = remaining.indexOf(letter);
      if (index !== -1) {
        ordered.push(remaining[index]);
        remaining.splice(index, 1);
      }
    }
  }
  return [...ordered, ...remaining];
};

export const takeTilesForWord = (tiles: string[], word: string) => {
  const remaining = [...tiles];
  const picked: string[] = [];
  for (const letter of word.split("")) {
    const index = remaining.indexOf(letter);
    if (index !== -1) {
      picked.push(remaining[index]);
      remaining.splice(index, 1);
    }
  }
  return { picked, remaining };
};
