# Nevis Clients Dashboard

A stacked bar chart and an expandable monthly table (Company → Branch → Adviser → Channel) showing how the client book develops over twelve months, served by a small Node.js REST API.

## Getting started

Requires Node.js 22.16.0 (`.nvmrc`; `^22.13.0` is supported) and npm 10.

```bash
nvm use
npm ci
npm run dev      # http://localhost:5173, API on port 3000
```

Production (one Node server for the client and the API):

```bash
npm run build
npm start        # http://localhost:3000 (set PORT to change it)
```

`GET /api/clients` (and `HEAD`) returns `data/clients.json` byte for byte. Other methods return `405`, and unknown `/api/*` paths return a JSON `404`.

## Testing

```bash
npm test                          # Vitest: unit, API, component
npx playwright install chromium   # once, before E2E
npm run test:e2e                  # Playwright on a fresh production build
npm run verify                    # lint, Vitest, typecheck + build, Playwright
```

CI runs `npm run verify` on every push and pull request. Tests cover the API payload, chart mapping (including an end-to-end pass over every node and month), expansion and selection, the request lifecycle, axe scans and the 375px layout.

## Architecture

```
data/clients.json ─► Express API ─► fetch + runtime validation ─► domain tree
                                                                    │
            Dashboard: request, expansion and selection state ◄─────┘
                 │                              │
   buildChartModel ─► ClientsChart     visibleRows ─► HierarchyTable
```

- **Validation at the boundary:** the payload is checked at runtime and mapped to a typed tree.
- **Pure domain functions:** visible rows, the chart model, discrepancies, axis, colours and the selection fallback are computed outside React, so the rules are testable and the components presentational.
- **One owner for state:** `Dashboard` holds the request, expansion and selection state; expansion and selection are independent.
- **Native `<table>`, not a treegrid:** dependable screen-reader table navigation without a custom keyboard model.
- **Plain SVG, not a charting library:** per-month discrepancy markers, a sticky axis and text alternatives stay simple.
- **Styling:** CSS Modules with design tokens from the Figma file.

## Assumptions

Working assumptions, pending the open questions below:

- **Data:** values are the supplied monthly figures for Feb 2024 to Jan 2025, shown as given.
- **Chart scope follows selection, not expansion.**
  - Company starts selected and expanded.
  - The chart stacks the selected node's immediate children; a leaf shows its own values as one series.
  - Clicking a row name selects it. The chevron, or a click elsewhere on an expandable row, toggles expansion.
- **Hidden selection:** collapsing a row that hides the selection selects that row. Reopening restores nested expansion, not the old selection.
- **Leaf rows and avatars:** rows without children have no chevron; advisers show initials, as no avatars were supplied.
- **Legend, tooltip and colours:** the legend is informational. A tooltip per month (on hover, or with the arrow keys when the chart has focus) lists its values. Channels use the three Figma colours, larger scopes add muted ones, and each node keeps its colour across scopes.

## Data integrity and discrepancies

The JSON is the source of truth and is never modified. Breakdown totals are calculated only for display.

In seven places a parent's reported total differs from the sum of its children:

| Node | Month | Reported | Sum of children |
|---|---|---:|---:|
| Company | May 2024 | 301 | 279 |
| Branch 1 | Aug 2024 | 214 | 216 |
| Anna Blackwood | May 2024 | 31 | 30 |
| Anna Blackwood | Jun 2024 | 32 | 33 |
| Anna Blackwood | Jul 2024 | 34 | 35 |
| Anna Blackwood | Aug 2024 | 38 | 36 |
| Anna Blackwood | Sep 2024 | 27 | 28 |

- **The table** shows reported values.
- **The bars** show the children's actual values.
- **Where they differ,** a dashed marker and a label show the reported total. The month's tooltip adds the sum of the breakdown and the signed difference (reported minus breakdown, e.g. +22 for Company in May).
- **Missing breakdowns** (Branch 2, Branch 3, most advisers) are never filled in or shown as zero.

## Accessibility and responsive behaviour

- **Row headers** carry the level and parent, e.g. "Anna Blackwood level 3 adviser, in Branch 1".
- **Controls:** native disclosure (`aria-expanded`) and chart-scope (`aria-pressed`) buttons with visible focus and 24 × 24 px minimum targets. Collapsed rows leave the tab order and accessibility tree at once.
- **Announcements and chart alternative:** live regions announce loading, errors and scope changes. The chart has a text summary and a hidden table of every value, including the differences, so the visual tooltip adds no information of its own.
- **Motion:** expanding and collapsing animate as one block (300 ms), and reduced motion is respected.
- **Narrow screens:** down to 375px the page never scrolls sideways; the chart and table scroll in their own containers, keeping the value axis and name column in view.

Automated axe, keyboard and focus checks pass; manual screen-reader testing is still to be done.

## Open questions

- Should the chart break down by acquisition channel, or by the selected node's children?
- Should the chart scope follow selection or expansion?
- How should differing reported totals be presented?
- Is the JSON authoritative where the design's figures differ?
- Should rows without child data show a chevron, as in the design?
- Should nested expansion be remembered?
- Are avatar images and an extended palette available?
- Is contained horizontal scrolling acceptable on small screens?

## Limitations

- **Data:** a read-only, fixed dataset.
- **Series in the bars** are distinguished by colour and stack order only; the summary and tables give every value.
- **Desktop-first:** narrow viewports scroll rather than reflow.
- **Negative values:** the current chart does not draw them; it shows a message, and the values stay in the tables.
- **Double-click on a row:** the first click toggles the row.

## Next steps

1. Settle the open questions with product and design.
2. Fix the data inconsistencies and missing breakdowns at the source.
3. Test with VoiceOver and NVDA, and with assistive-technology users.
4. Extend the data contract as requirements evolve (more channels, longer periods, live data).
5. Add production resilience and observability (retries, caching, logging, monitoring).

## Fonts and licensing

Inter and Inter Display are self-hosted from [`@fontsource-variable/inter`](https://fontsource.org/fonts/inter) under the SIL Open Font License 1.1 (Copyright 2016 The Inter Project Authors); the build includes the licence in `dist/client/assets/`.
