# Nexus Chaos

**3D multiplayer hybrid game** — race, shoot, and play tactical cards with **16–24 players** in real time.

![Nexus Chaos](https://img.shields.io/badge/players-16--24-blue) ![3D](https://img.shields.io/badge/3D-Three.js-green) ![Stack](https://img.shields.io/badge/stack-TypeScript-purple)

## Game Modes Combined

| Mode | How it works |
|------|----------------|
| **Racing** | Oval track with 8 checkpoints, 3 laps to win |
| **Shooting** | Vehicle-mounted weapons, homing rockets, projectiles |
| **Cards** | 10 tactical cards — shields, speed boosts, EMP, oil slicks, and more |

## Quick Start

### Prerequisites
- [Node.js](https://nodejs.org/) 18+
- Cursor, VS Code, or any editor
- CMD / PowerShell / Terminal

### Install & Run

```bash
cd nexus-chaos
npm install
npm run dev
```

This starts:
- **Game server** → `ws://localhost:3847`
- **3D client** → `http://localhost:5173` (opens in browser)

### Open Multiple Players

Open **2+ browser tabs** (or different browsers) to `http://localhost:5173`, enter different names, and click **JOIN ARENA**. The match starts when 2+ players join.

## Controls

| Key | Action |
|-----|--------|
| W / ↑ | Accelerate |
| S / ↓ | Reverse |
| A / ← | Turn left |
| D / → | Turn right |
| Shift | Brake |
| Space / Click | Shoot |
| 1–5 | Play card from hand |
| Enter (chat box) | Send chat message |

## Project Structure

```
nexus-chaos/
├── packages/
│   ├── shared/     # Types, protocol, cards, constants
│   ├── server/     # Authoritative game server (WebSocket, 20Hz tick)
│   └── client/     # Three.js 3D renderer + HUD
├── package.json    # Monorepo root
└── README.md
```

## Architecture

- **Authoritative server** — all physics, combat, and card effects validated server-side
- **20 Hz tick rate** — smooth multiplayer sync for 16+ players
- **WebSocket protocol** — JSON messages for join, input, state, cards, chat
- **Three.js 3D** — vehicles, track, projectiles, traps, third-person camera
- **Card system** — 10 unique cards with cooldowns and energy costs

## Cards

| Card | Effect |
|------|--------|
| Speed Boost | Double max speed for 4s |
| Energy Shield | Block 50 damage for 5s |
| Rocket Barrage | Fire 5 homing rockets |
| Freeze Ray | Slow nearby enemies |
| Field Repair | Restore 40 HP |
| Turbo Draft | Slipstream boost near others |
| EMP Blast | Disable weapons in radius |
| Oil Slick | Drop slippery trap |
| Nitro Burst | Forward dash + damage trail |
| Mirror Shield | Reflect next projectile |

## Push to GitHub

```bash
cd nexus-chaos
git add .
git commit -m "Initial Nexus Chaos multiplayer game"
gh repo create nexus-chaos --public --source=. --push
```

Or create a repo on GitHub, then:

```bash
git remote add origin https://github.com/YOUR_USERNAME/nexus-chaos.git
git push -u origin main
```

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start server + client (development) |
| `npm run build` | Build all packages |
| `npm start` | Run production server |

## Deploying the Website

The client is a static web app and can be hosted on GitHub Pages, Netlify, Vercel, or any static host. The multiplayer server must run separately on a Node host that is reachable on port `3847`.

### Build the client

```bash
npm run build -w @nexus-chaos/client
```

### Build a no-server static preview

The static build runs as a single-player preview and does not need a domain, Node server, or WebSocket server. Open the generated `packages/client/dist/index.html` directly, or upload the `dist` folder to GitHub Pages, Netlify, or another free static host:

```bash
npm run build:static -w @nexus-chaos/client
```

Use the regular client build when you want the full multiplayer experience. Multiplayer still requires the separate WebSocket server described below.

### Publish on GitHub Pages

Every push to `master` deploys the static preview through GitHub Actions. After the workflow completes, the site will be available at:

```text
https://vinaaram1236.github.io/Nexus-Chaos/
```

In the repository's **Settings > Pages**, set the source to **GitHub Actions** if Pages has not been enabled yet.

### Build and run the server

```bash
npm run build -w @nexus-chaos/server
npm start -w @nexus-chaos/server
```

### Use a public server host

Create `packages/client/.env` if you need the client to connect to a non-local server:

```env
VITE_WS_HOST=your-server-domain.com
VITE_WS_PORT=3847
```

The client now uses `wss://` automatically when the page is served over HTTPS.

## Tech Stack

- **TypeScript** — type-safe across client & server
- **Three.js** — 3D rendering
- **WebSockets (ws)** — real-time multiplayer
- **Vite** — fast client dev server
- **npm workspaces** — monorepo

## License

MIT — build, fork, and mod freely.
