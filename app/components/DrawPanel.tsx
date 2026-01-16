import { motion } from "framer-motion";
import type { TileType } from "@/shared/types";

type DrawPanelProps = {
  canDraw: boolean;
  canRedraw: boolean;
  onDraw: (type: TileType) => void;
  onRedraw: () => void;
};

const DrawPanel = ({ canDraw, canRedraw, onDraw, onRedraw }: DrawPanelProps) => (
  <div className="rounded-2xl border border-[#5a3d20]/30 bg-[#fff4db] p-4">
    <div className="flex items-center justify-between">
      <div className="text-xs uppercase tracking-[0.2em] text-[#5a3d20]">
        Draw
      </div>
      <motion.button
        type="button"
        onClick={onRedraw}
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.96 }}
        disabled={!canRedraw}
        className="rounded-full border border-[#5a3d20]/40 bg-white px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#3b2a12] disabled:cursor-not-allowed disabled:border-[#5a3d20]/20 disabled:bg-white/60 disabled:text-[#3b2a12]/40"
      >
        Redraw
      </motion.button>
    </div>
    <div className="mt-3 flex flex-col gap-3">
      <div className="grid gap-2 sm:grid-cols-2">
        <motion.button
          type="button"
          onClick={() => onDraw("vowel")}
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.96 }}
          disabled={!canDraw}
          className="rounded-xl bg-[#2b1c0f] px-3 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#f7e3b4] shadow-[0_2px_0_#5a3d20] disabled:bg-black/20"
        >
          Vowel
        </motion.button>
        <motion.button
          type="button"
          onClick={() => onDraw("consonant")}
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.96 }}
          disabled={!canDraw}
          className="rounded-xl bg-[#2b1c0f] px-3 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#f7e3b4] shadow-[0_2px_0_#5a3d20] disabled:bg-black/20"
        >
          Consonant
        </motion.button>
      </div>
    </div>
  </div>
);

export default DrawPanel;
