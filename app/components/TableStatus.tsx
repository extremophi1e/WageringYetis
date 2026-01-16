import type { RoomPublic } from "@/shared/types";
import PlayerCard from "./PlayerCard";

type TableStatusProps = {
  room: RoomPublic | null;
  youId?: string | null;
  youCommitted?: boolean;
  lastKnownWords: Record<string, string[]>;
};

const TableStatus = ({
  room,
  youId,
  youCommitted,
  lastKnownWords,
}: TableStatusProps) => {
  const phase = room?.phase ?? "setup";

  return (
    <div className="rounded-3xl border border-[#5a3d20]/40 bg-[linear-gradient(180deg,_#2d1b10,_#1b120a)] p-6 text-[#f7f1e6] shadow-[inset_0_2px_8px_rgba(0,0,0,0.35)]">
      <div className="flex items-center justify-between gap-3">
        <div className="text-xs uppercase tracking-[0.2em] text-[#f7e3b4]">
          Table status
        </div>
        {phase === "setup" && (
          <div className="rounded-full border border-[#f2a04a]/60 bg-[#f2a04a]/20 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#f2a04a]">
            Game not started
          </div>
        )}
      </div>
      <div className="mt-3 grid gap-4 text-sm">
        {!room || room.players.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-white/5 p-4 text-[#f7e3b4]">
            Join a room to see players.
          </div>
        ) : (
          room.players.map((player) => (
            <PlayerCard
              key={player.id}
              player={player}
              phase={room.phase}
              youId={youId}
              youCommitted={youCommitted}
              lastKnownWords={lastKnownWords}
            />
          ))
        )}
      </div>
      {room?.winnerText && (
        <div className="mt-6 rounded-2xl border border-[#f2a04a]/40 bg-white/10 p-4 text-sm text-[#f7e3b4]">
          {room.winnerText}
        </div>
      )}
    </div>
  );
};

export default TableStatus;
