# Nevis Clients Dashboard

A dashboard over the supplied client data: a stacked bar chart over time and a hierarchical monthly table (Company → Branch → Adviser → Acquisition channel), served by a Node.js REST API.

> **Status: Phase 3 (hierarchy table).** The API serves the supplied payload; the client fetches, validates and maps it with loading, error and retry states, and shows it in an accessible, expandable monthly table. The chart, final styling, assumptions and open questions are added in later phases.

## Requirements

- Node.js **22.16.0** (see `.nvmrc`) and npm 10. `engines` allows `^22.13.0`: within the Node 22 line, jsdom 29 (used for component tests) and `eslint-visitor-keys` 5 (a typescript-eslint dependency) require 22.13 or newer. ESLint 9 itself needs only Node 21.1+, and Vite 8 and Vitest 5 need 22.12+.

## Commands

| Command | What it does |
|---|---|
| `npm ci` | Install exact dependency versions from `package-lock.json` |
| `npm run dev` | Vite dev server on http://localhost:5173 plus the API on http://localhost:3000 (Vite proxies `/api`) |
| `npm run typecheck` | Strict TypeScript checks for the app, the server, tests and config files |
| `npm run lint` | ESLint (type-aware, React hooks, jsx-a11y) |
| `npm test` | Unit, API and component tests (Vitest; `*.test.ts` run in Node, `*.test.tsx` in jsdom) |
| `npm run build` | Typecheck, then build the client (`dist/client`) and the server (`dist/server`) |
| `npm start` | Production server on http://localhost:3000 (API + built client). `PORT` is optional |
| `npx playwright install chromium` | One-time browser download for E2E tests |
| `npm run test:e2e` | Builds and starts the production server on port 4317, then runs Playwright |
| `npm run verify` | Lint, unit/API tests and production E2E |

## Ports

- **Development:** use port 3000 for the API. The Vite proxy in `vite.config.ts` targets `http://localhost:3000`, so don't set `PORT` for `npm run dev`; the proxy would no longer reach the API. Vite itself uses port 5173 and fails rather than switching ports if it is taken.
- **Production:** `npm start` listens on `PORT`, or 3000 if `PORT` is unset. No other environment variables are needed.
- **E2E:** Playwright starts the production server with `PORT=4317`, so it never reuses a running dev server.

## API

`GET /api/clients` returns the supplied payload (`data/clients.json`) byte-for-byte as `application/json`. Other methods → `405`; unknown `/api/*` paths → JSON `404`.
