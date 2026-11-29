# Nevis Clients Dashboard

A dashboard over the supplied client data: a stacked bar chart over time and a hierarchical monthly table (Company → Branch → Adviser → Acquisition channel), served by a Node.js REST API.

> **Status: Phase 6 (integration and verification).** The API serves the supplied payload; the client fetches, validates and maps it with loading, error and retry states, and shows a stacked bar chart and an accessible, expandable monthly table styled to the Figma specification. The final README (open questions, next steps) follows in Phase 7.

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

## Chart behaviour and assumptions

The product questions about the chart are still open with Nevis; these are the working assumptions, agreed with the project owner:

- **Scope.** The chart shows the row selected in the table (Company by default). Its bars stack the selected node's *immediate children*: Company → branches, Branch 1 → advisers, Anna Blackwood → acquisition channels. A node without children (for example James Walker or a channel) is drawn as a single series of its own values.
- **Selection vs expansion.** The chevron only expands or collapses; the row name is a separate button ("Show … in chart", `aria-pressed`) that only selects. If collapsing a row hides the selected node, the selection moves to the nearest visible ancestor (the collapsed row) and stays there when the row is reopened.
- **Row clicks and motion.** As in the prototype, a click anywhere else on an expandable row also expands or collapses it; the difference is that clicking the name selects the chart scope instead, because selection and expansion are separate. Double clicks and clicks that finish a text selection are ignored, so values stay copyable. Expanding opens the child rows as one block: the table grows and the rows below slide down, uncovering the new rows from top to bottom; collapsing reverses it. Collapsing rows are inert and hidden from assistive technology from the first frame. The chevron rotates with the same timing (300 ms ease-out, provisional). With reduced motion, rows appear and disappear at once.
- **Scope announcement.** A polite live region announces scope changes ("Chart updated: Anna Blackwood, 3 acquisition channels."), including the fallback after a collapse; loading and expansions that keep the scope announce nothing.
- **Discrepancies.** Bars always stack the children's supplied values; nothing is corrected or re-summed into the data. When the selected node's own reported total differs from its children's sum, a dashed marker shows the reported total for that month and a note appears under the legend.
- **Axis.** The value axis starts at 0 and is recalculated per scope from both the stacked totals and the reported totals (at most five whole-number intervals: Company 0–400, Branch 1 0–250, Anna 0–40).
- **Colours.** Each node has one colour, by node ID, wherever it appears: its colour is chosen among its siblings, so it is the same in its parent's breakdown and in its own single-series chart (James Walker is peach in Branch 1's chart and on his own; Branch 2 is peach in Company's chart and on its own). Acquisition channels keep the Figma colours by name (Existing clients `#B29DF8`, New organic `#F4BEB4`, New paid `#A75E6E`); other nodes take the palette in source order among their siblings, extended with two muted colours (`#7FAFA6`, `#E2C07E`) and three spares. Colours never repeat within a chart; nodes that never share a chart may share a colour.
- **No tooltip, non-interactive legend.** The values are also available to assistive technology as a visually hidden table inside the chart region, together with a text summary.
- **Data contract.** Values are client counts. The API serves and the client accepts any finite number, but negative values cannot be stacked on a 0-based axis: for such a scope the chart says so instead of drawing bars, and the values stay in the table and the chart's data table. Discrepancies use exact equality (the data are integers).

The chart is drawn with plain SVG and HTML (no chart library). On narrow screens the bars scroll inside the chart while the value axis stays visible.

## Fonts

Inter is self-hosted from [`@fontsource-variable/inter`](https://fontsource.org/fonts/inter); no font service is contacted at runtime. The build bundles a single file, the Latin upright subset with the optical-size axis: the body text uses Inter (optical size 14) and the page title uses Inter Display (optical size 32). Only weight 400 is used.

Inter is licensed under the SIL Open Font License 1.1 (Copyright 2016 The Inter Project Authors). The build copies the licence to `dist/client/assets/Inter-OFL-LICENSE.txt`, next to the font file.
