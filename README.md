# Nevis Clients Dashboard

A client analytics dashboard with an interactive stacked bar chart and an expandable hierarchical table for exploring client figures at company, branch, adviser and acquisition channel levels.

Built with React, TypeScript, Vite, Node.js, Express, native SVG and CSS Modules.

**[Live Demo](https://nevis-clients-dashboard.onrender.com/)** · [Figma Design](https://www.figma.com/design/t6itC2qsmr3WLPugwrVdqS/Web-engineer-home-task?node-id=1-2781)

The hosted demo may take longer to load after inactivity.

## How to run

Requires Node.js 22.13+ within the 22.x release line (22.16.0 is pinned in `.nvmrc`).

```bash
npm ci
npm run dev
```

Frontend: `http://localhost:5173`  
API: `http://localhost:3000/api/clients`

### Production

```bash
npm run build
npm start
```

The production server serves both the frontend and the API on port 3000, configurable via `PORT`.

## How to test

```bash
npm test
npx playwright install chromium
npm run test:e2e
npm run verify
```

The verification pipeline includes linting, unit, component and API tests, TypeScript checks, production build and E2E tests.

Tests cover data integrity, chart mapping, hierarchy interactions, loading and error recovery, keyboard navigation, touch interactions and automated accessibility checks.

Playwright tests run against the production build. GitHub Actions runs the full verification pipeline on pushes and pull requests.

## Implementation decisions

- **Domain logic separated from rendering.** Chart calculations, hierarchy traversal and selection rules are pure TypeScript functions. This makes the logic easier to test, maintain and extend without changing UI components.
- **Local React state.** The dashboard manages expansion and selection, with dedicated hooks for shared logic. A global state management library is not necessary for a dashboard of this size.
- **Native SVG.** With a small dataset and a single chart type, SVG provides precise control over the design, discrepancy markers and sticky axis without adding a dependency. The trade-off is maintaining custom interaction and accessibility logic.
- **Semantic HTML table.** Native table elements and disclosure buttons provide built-in accessibility semantics and avoid the need for a custom treegrid.
- **Runtime data validation.** TypeScript cannot guarantee that an API response is valid at runtime. Validating the response before passing it to UI components helps prevent errors caused by malformed data.
- **Horizontal scrolling.** Instead of squeezing twelve monthly columns into a narrow screen, the chart and table scroll independently. Sticky labels help users keep track of the data.

## Assumptions

- **Reporting period.** The twelve values correspond to February 2024–January 2025. Values are displayed as reported, without assuming whether they represent month-end client counts or monthly acquisitions.
- **Initial state and hierarchy behaviour.** Company is selected and expanded by default to provide an immediate overview. Collapsing an ancestor moves selection to the nearest visible ancestor, while nested expansion state is preserved when reopening a branch.
- **Selection and expansion.** Clicking a row name updates the chart, while the chevron or non-interactive row area toggles expansion. These actions are independent.
- **Chart breakdown and missing data.** Each bar stacks the selected node's immediate children. Nodes without children display their own values as a single series, without a disclosure button. Missing breakdowns are not treated as zero. The Y-axis adjusts to the selected scope.
- **Visual design.** Adviser initials replace unavailable avatars. The original Figma palette is extended where needed, with consistent colours for each node across chart scopes.
- **Chart interactions.** Monthly tooltips were added to make exact values and discrepancies easier to explore. The legend remains informational.

### Data inconsistencies

The supplied JSON is treated as the source of truth, even where it differs from Figma.

Seven reported totals differ from the sum of their breakdown:

| Node | Month | Reported | Breakdown | Difference |
|---|---|---:|---:|---:|
| Company | May 2024 | 301 | 279 | +22 |
| Branch 1 | Aug 2024 | 214 | 216 | −2 |
| Anna Blackwood | May 2024 | 31 | 30 | +1 |
| Anna Blackwood | Jun 2024 | 32 | 33 | −1 |
| Anna Blackwood | Jul 2024 | 34 | 35 | −1 |
| Anna Blackwood | Aug 2024 | 38 | 36 | +2 |
| Anna Blackwood | Sep 2024 | 27 | 28 | −1 |

Rather than silently correcting these values, the table preserves reported totals, while the chart shows the supplied breakdown. Dashed markers, labels and tooltips make the discrepancies explicit.

## Open questions

- Do the monthly figures represent month-end client counts or new acquisitions?
- Should the company-wide chart show branches or acquisition channels? Channel data is supplied for only one adviser.
- Are discrepancies between reported totals and breakdowns expected, or should they be resolved upstream?
- How should incomplete breakdowns be communicated to users?
- Would a dedicated mobile layout be preferable to horizontal scrolling?
- Is there a defined colour palette for breakdowns with more than three series, and should tooltips and legend interactions follow a specific design pattern?

## What I would do next

- Validate the drill-down behaviour, discrepancy presentation and mobile experience with product, design and end users.
- Resolve data inconsistencies at the source and agree on an API contract with explicit reporting periods, metric definitions and missing-data semantics.
– As the hierarchy grows, profile table performance and consider row virtualization with TanStack Virtual, along with lazy loading of descendants and server-side aggregation where needed.
- Adopt a charting library such as Recharts or Apache ECharts as the number of charts, data volume and interaction requirements grow, reducing custom rendering and maintenance costs.
- Introduce TanStack Query if server state becomes more complex, to manage caching, request deduplication, retries and background refetching.
- Extend accessibility coverage with manual VoiceOver and NVDA testing, and cross-browser E2E tests with Playwright.
- Improve production reliability with request timeouts, structured logging using Pino and error monitoring through Sentry.