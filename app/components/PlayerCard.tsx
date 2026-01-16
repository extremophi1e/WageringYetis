import type { PublicPlayer, RoomPhase } from "@/shared/types";
import { renderWordTiles, TileRack } from "@/app/ui/tiles";

type PlayerCardProps = {
  player: PublicPlayer;
  phase: RoomPhase;
  youId?: string | null;
  youCommitted?: boolean;
  lastKnownWords: Record<string, string[]>;
};

const PlayerCard = ({
  player,
  phase,
  youId,
  youCommitted,
  lastKnownWords,
}: PlayerCardProps) => {
  const isCommitted =
    player.committedThisRound || (player.id === youId && youCommitted);
  const wordList =
    player.lastCommitWords.length > 0
      ? player.lastCommitWords
      : lastKnownWords[player.id] ?? [];

  return (
    <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
      <div className="flex items-center justify-between text-sm">
        <span className="font-semibold text-[#f7e3b4]">{player.name}</span>
        {player.eliminatedRound ? (
          <span className="text-xs uppercase tracking-[0.2em] text-[#f2a04a]">
            Eliminated
          </span>
        ) : isCommitted ? (
          <span className="text-xs uppercase tracking-[0.2em] text-[#a7f2a0]">
            Committed
          </span>
        ) : (
          <span className="text-xs uppercase tracking-[0.2em] text-[#f7e3b4]/70">
            Waiting
          </span>
        )}
      </div>
      <div className="mt-2 text-xs text-[#f7e3b4]">
        {wordList.length === 0 ? (
          "No words yet"
        ) : (
          <div className="grid gap-2">
            {wordList.map((word, index) => (
              <div key={`${word}-${index}`}>{renderWordTiles(word)}</div>
            ))}
          </div>
        )}
      </div>
      {phase === "draw" && !player.committedThisRound && player.drawnTile && (
        <div
          className={`mt-3 grid gap-3 text-[10px] uppercase tracking-[0.2em] text-[#f7e3b4]/70 ${
            player.redrawTile ? "sm:grid-cols-3" : "sm:grid-cols-2"
          }`}
        >
          <div>
            <div>Drawn</div>
            <div className="mt-2 text-[#f7e3b4]">
              <TileRack letters={[player.drawnTile]} size="sm" />
            </div>
          </div>
          {player.redrawTile && (
            <div>
              <div>Redraw</div>
              <div className="mt-2 text-[#f7e3b4]">
                <TileRack letters={[player.redrawTile]} size="sm" />
              </div>
            </div>
          )}
          <div>
            <div>Passed</div>
            <div className="mt-2 text-[#f7e3b4]">
              {player.collectedTile ? (
                <TileRack letters={[player.collectedTile]} size="sm" />
              ) : (
                "None"
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PlayerCard;
