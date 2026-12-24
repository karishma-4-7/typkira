# Game integration

The main app currently bundles these source projects from `game folder/`:

- `word-hopper (1)` as LexiLeap
- `shabd-path-—-word-labyrinth` as Outpost Protocol
- `velocity-keys-gp` as Velocity Keys GP
- `aegis-orbit-—-3d-planetary-typing-defense` as Aegis Orbit

`gameRegistry.ts` lists the public metadata and uses Vite globs to build a separate lazy chunk for each original `src/App.tsx` and `src/index.css`. `EmbeddedGame.tsx` renders each game inside a Shadow DOM so its Tailwind resets and theme styles do not leak into the Typkira shell. Outpost Protocol's sprites and audio are copied into the host `public/` directory because that game references them by root-relative URL.

Each original game keeps its local save format. The host polls the saved summary and records level/round and best-score milestones in the shared platform store, then syncs those summaries through the account-scoped outbox. Aegis Orbit also keeps its detailed English/Hindi session analysis locally and sends it to the Typkira server when the signed-in account is online; its pending sessions stay on-device until the server accepts them.

To add a future game, keep its source and assets under `game folder/`, add one metadata entry in `gameRegistry.ts`, and ensure it has a Vite-compatible `src/App.tsx` and `src/index.css`. Add a `@source "./";` directive after `@import "tailwindcss";` in the game stylesheet so its utility classes are included. If it uses root-relative assets, place those assets under a unique host `public/` path and update the game URLs accordingly. Add a local progress reader for its storage keys before claiming that the host dashboard tracks it.

`supportsOffline` means the game's same-origin chunks and assets can be cached after a first online load. It does not mean an uncached game is available on the first offline visit. Account analytics remain private to the signed-in user and do not qualify as anti-cheat validated leaderboard data.
