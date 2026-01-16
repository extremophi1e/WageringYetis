import { AnimatePresence, motion } from "framer-motion";
import { TileRack } from "@/app/ui/tiles";

type CommitPanelProps = {
  words: string[];
  onChangeWords: (nextWords: string[]) => void;
  onCommit: () => void;
  canCommit: boolean;
  commitError: string | null;
  autoPassTile: string | null;
};

const CommitPanel = ({
  words,
  onChangeWords,
  onCommit,
  canCommit,
  commitError,
  autoPassTile,
}: CommitPanelProps) => (
  <div className="grid gap-4">
    <div className="grid gap-4 rounded-2xl">
      <div className="grid gap-3 lg:grid-cols-[1.4fr_0.6fr]">
        <div className="rounded-xl border border-[#5a3d20]/30 bg-[#fdf5e6] p-3">
          <div className="text-xs uppercase tracking-[0.2em] text-[#2b1c0f]">
            Words to commit
          </div>
          <div className="mt-3 grid gap-2">
            <input
              type="text"
              value={words[0]}
              onChange={(event) => onChangeWords([event.target.value, words[1]])}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  if (canCommit) {
                    onCommit();
                  }
                }
              }}
              placeholder="Word 1"
              className="w-full rounded-lg border border-[#5a3d20]/30 bg-white px-3 py-2 text-sm uppercase text-[#2b1c0f] placeholder:text-[#7a5a34]"
            />
            <input
              type="text"
              value={words[1]}
              onChange={(event) => onChangeWords([words[0], event.target.value])}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  if (canCommit) {
                    onCommit();
                  }
                }
              }}
              placeholder="Word 2"
              className="w-full rounded-lg border border-[#5a3d20]/30 bg-white px-3 py-2 text-sm uppercase text-[#2b1c0f] placeholder:text-[#7a5a34]"
            />
          </div>
        </div>
        <div className="rounded-xl border border-[#5a3d20]/30 bg-white px-3 py-2 text-xs uppercase tracking-[0.2em] text-[#7b3b1a] lg:max-w-[220px]">
          Passing tile
          <div className="mt-2 text-sm normal-case text-[#3b2a12]">
            {autoPassTile ? <TileRack letters={[autoPassTile]} size="sm" /> : "N/A"}
          </div>
        </div>
      </div>
      <AnimatePresence mode="popLayout">
        {commitError && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="rounded-xl border border-[#b45a2a]/40 bg-[#ffe7c8] px-4 py-2 text-sm text-[#7b3b1a]"
          >
            {commitError}
          </motion.div>
        )}
      </AnimatePresence>
      <div className="flex flex-wrap gap-3">
        <motion.button
          type="button"
          onClick={onCommit}
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.97 }}
          disabled={!canCommit}
          className="rounded-full bg-[#7b3b1a] px-5 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#fff2d6] shadow-[0_2px_0_#5a3d20] disabled:bg-black/20"
        >
          Commit words
        </motion.button>
      </div>
    </div>
  </div>
);

export default CommitPanel;
