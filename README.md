# Wagering Yetis 🧊

> A real-time multiplayer word puzzle of daring drafts, word commits, and staying alive one letter at a time.

![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=nextdotjs)
![React](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript&logoColor=white)
![Socket.IO](https://img.shields.io/badge/Socket.IO-4-010101?logo=socketdotio&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-38bdf8?logo=tailwindcss&logoColor=white)
![Coverage](https://img.shields.io/badge/coverage-100%25-brightgreen)

Wagering Yetis is a fast, browser-based party game for **2+ players**. Every round
forces you to add exactly **one new tile** to your growing stash, then spell your
way out of it. Commit one or two words, pass the leftover tile to your neighbour,
and survive as long as your vocabulary holds. Last yeti standing wins.

---

## How to play

The host creates a room (or players matchmake via **Quickplay**), everyone joins
with a name, and the host starts the game once there are at least two players.
Each round then follows a simple loop:

| Step | What happens |
| --- | --- |
| **1. Draw** | Choose **vowel** or **consonant**, then draw a random tile from that pool. |
| **2. Collect** | Pick up the facedown tile passed from the player on your right. |
| **3. Commit** | Form one or two distinct words using **all** of your kept tiles plus **exactly one** new tile. |
| **4. Pass** | The unused new tile is passed facedown to the player on your left. |

### Commit rules

- Add exactly one new tile each round.
- Use **all** previously kept tiles across one or two words.
- Single-tile words are allowed when committing a single word.
- Multi-tile words must be valid Scrabble dictionary words (validated server-side).
- **Once per game**, you may *redraw* to gain a second drawn tile to choose from.
- **Bonus clause:** if you commit a single word using all your tiles, you may
  leave one tile unused — even if it isn't a valid word on its own.

### Winning & elimination

Tiles come from a 144-tile bag with a custom letter distribution (lots of `E`,
`A`, `I`...). If you can't form a legal commit, you can **give up** and watch the
rest of the round play out. When only one active player remains, they win the game.

---

## Features

- 🎮 **Real-time multiplayer** over WebSockets (Socket.IO) with a custom Node server.
- 🏠 **Lobbies** — create a room with a custom code, join by code, or **Quickplay** into an open room.
- 🔌 **Reconnect-safe** — a per-browser token lets players rejoin a game in progress after a refresh or drop.
- 📖 **Server-side dictionary validation** against a Scrabble word list.
- ♻️ **Once-per-game redraw**, give-up / elimination, host controls, and end-game reset.
- ✨ **Polished UI** with Framer Motion animations, sound effects (Howler), and a confetti win screen.
- ✅ **100% test coverage** on game and server logic, enforced in CI.

---

## Tech stack

- **[Next.js 16](https://nextjs.org)** (App Router) + **React 19** + **TypeScript**
- **[Socket.IO](https://socket.io)** for real-time client/server communication
- **Custom Node server** (`server/index.ts`) that serves both Next.js and the Socket.IO instance
- **[Tailwind CSS v4](https://tailwindcss.com)** for styling
- **[Framer Motion](https://www.framer.com/motion/)** for animation, **[Howler](https://howlerjs.com)** for audio
- **[tsx](https://github.com/privatenumber/tsx)** for running TypeScript directly + **[c8](https://github.com/bcoe/c8)** for coverage

---

## Getting started

### Prerequisites

- **Node.js 20+** and npm

### Install & run

```bash
# clone
git clone https://github.com/extremophi1e/WageringYetis.git
cd WageringYetis

# install dependencies
npm install

# start the dev server (Next.js + Socket.IO)
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). To play locally with
multiple "players", open the app in several browser tabs or windows.

### Available scripts

| Script | Description |
| --- | --- |
| `npm run dev` | Start the custom dev server (Next.js + Socket.IO). |
| `npm run build` | Build the Next.js app for production. |
| `npm run start` | Run the production server (`NODE_ENV=production`). |
| `npm run lint` | Lint with ESLint. |
| `npm test` | Run the test suite. |
| `npm run coverage` | Run tests with c8 and enforce 100% coverage on `shared/**` and `server/**`. |

---

## Project structure

```
.
├── app/                # Next.js App Router (client UI)
│   ├── components/      # Lobby, DrawPanel, CommitPanel, TableStatus, Rules, ...
│   ├── hooks/           # useGameSocket — Socket.IO client + reconnect logic
│   ├── ui/              # tile rack rendering helpers
│   └── page.tsx         # main game screen
├── server/             # custom Node + Socket.IO server
│   ├── index.ts        # server entrypoint (Next.js + Socket.IO)
│   ├── handlers.ts     # socket event handlers (create/join/draw/commit/...)
│   ├── room.ts         # room lifecycle & round resolution
│   ├── player.ts       # connect / disconnect / reconnect by token
│   └── state.ts        # in-memory room store + dictionary loader
├── shared/             # code shared between client and server
│   ├── game.ts         # commit/pass tile resolution logic
│   ├── tiles.ts        # tile bag distribution & draw logic
│   └── types.ts        # shared types
├── data/               # Scrabble word list
└── tests/              # test suite (custom runner via tsx)
```

State is kept **in memory** on the server, so rooms reset when the server
restarts — no database required.

---

## Configuration

The app works out of the box, but a few environment variables can be set:

| Variable | Description |
| --- | --- |
| `PORT` | Port for the server to listen on (default `3000`). |
| `NEXT_PUBLIC_SOCKET_URL` | Force the client to connect to a specific Socket.IO host. Defaults to same-origin. |
| `NODE_ENV` | Set to `production` to run the optimized build. |

---

## Testing

Tests run through a lightweight custom runner (`tests/index.ts`) executed with
`tsx`, with coverage gated at 100% lines/statements/functions for the game and
server code.

```bash
npm test          # run the suite
npm run coverage  # run with coverage + threshold enforcement
```

---

## Deployment

Because the app uses a **custom Socket.IO server**, it must run as a Node process
(not a static/serverless export).

1. Build: `npm run build`
2. Start: `npm run start`
3. (Optional) Set `NEXT_PUBLIC_SOCKET_URL` to your public URL if you need the
   client to target a specific host; otherwise it connects to the same origin.

Any host that can run a long-lived Node server works (Railway, Render, Fly.io, a
VPS, etc.). A `.gitlab-ci.yml` for Railway deployments is included and can be
adapted to GitHub Actions if you prefer.

---

## License

Released under the [MIT License](LICENSE). You're free to use, modify, and
distribute this project; please keep the copyright and license notice.
