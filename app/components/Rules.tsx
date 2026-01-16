import { TILE_DISTRIBUTION } from "@/shared/tiles";

const STEPS = [
  {
    title: "Draw",
    detail: "Choose vowel or consonant, then draw a random tile from that pool.",
  },
  {
    title: "Collect",
    detail: "Pick up the facedown tile passed from the player on your right.",
  },
  {
    title: "Commit",
    detail:
      "Form one or two distinct words using all prior tiles plus exactly one new tile.",
  },
  {
    title: "Pass",
    detail: "Pass the unused new tile facedown to the player on your left.",
  },
];

const COMMITMENTS = [
  "Add exactly one new tile each round.",
  "Use all previously kept tiles across one or two words.",
  "Single-tile words are always allowed when committing one word.",
  "Scrabble dictionary rules apply for all multi-tile words.",
  "Once per game, you may redraw to gain a second drawn tile to choose from.",
];

const Rules = () => (
  <>
    <section className="grid gap-8 lg:grid-cols-[1.1fr_0.9fr]">
      <div className="rounded-3xl border border-black/10 bg-white/80 p-8 shadow-md backdrop-blur">
        <h2 className="font-display text-2xl text-[#1b1d2b]">Core loop</h2>
        <div className="mt-6 grid gap-4">
          {STEPS.map((step, index) => (
            <div
              key={step.title}
              className="flex flex-col gap-2 rounded-2xl border border-black/10 bg-white/70 p-5 shadow-sm"
            >
              <div className="flex items-center justify-between text-sm uppercase tracking-[0.2em] text-black/50">
                <span>Step {index + 1}</span>
                <span className="font-semibold text-[#d2682e]">
                  {step.title}
                </span>
              </div>
              <p className="text-base leading-7 text-[#3b2e1e]">
                {step.detail}
              </p>
            </div>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-6 rounded-3xl border border-black/10 bg-[#1b1d2b] p-8 text-[#f7f1e6] shadow-md">
        <h2 className="font-display text-2xl">Commit rules</h2>
        <ul className="grid gap-4 text-sm leading-6 text-[#f7f1e6]/80">
          {COMMITMENTS.map((rule) => (
            <li
              key={rule}
              className="rounded-2xl border border-white/10 bg-white/5 p-4"
            >
              {rule}
            </li>
          ))}
        </ul>
        <div className="rounded-2xl border border-white/10 bg-white/10 p-4 text-sm leading-6">
          Bonus clause: if you commit only one word using all tiles, you may
          leave a single tile unused, even if it is not a valid word.
        </div>
      </div>
    </section>

    <section className="rounded-3xl border border-black/10 bg-white/80 p-8 shadow-md backdrop-blur">
      <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="font-display text-2xl text-[#1b1d2b]">
            Tile bag distribution
          </h2>
          <p className="mt-2 max-w-2xl text-base leading-7 text-[#3b2e1e]">
            Choose vowel or consonant each round, then draw randomly based on
            availability. The full 144-tile bag mirrors this distribution.
          </p>
        </div>
        <div className="rounded-full border border-black/10 bg-white px-5 py-3 text-xs uppercase tracking-[0.2em] text-black/60">
          Vowels: A E I O U
        </div>
      </div>
      <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {TILE_DISTRIBUTION.map((tile) => (
          <div
            key={tile.letter}
            className={`flex items-center justify-between rounded-2xl border px-4 py-3 shadow-sm ${
              tile.type === "vowel"
                ? "border-[#d2682e]/40 bg-[#fff4e6] text-[#a64b1b]"
                : "border-black/10 bg-white text-[#1b1d2b]"
            }`}
          >
            <div className="text-lg font-semibold">{tile.letter}</div>
            <div className="text-right text-xs uppercase tracking-[0.2em] text-black/50">
              Count
              <div className="text-sm font-semibold text-[#1b1d2b]">
                {tile.count}
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  </>
);

export default Rules;
