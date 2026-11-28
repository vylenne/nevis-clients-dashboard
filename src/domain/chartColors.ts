import type { ClientNode } from './tree';

/**
 * Chart series colours.
 *
 * The first three are the Figma chart colours; acquisition channels always use them by name.
 * Four and five are muted additions in the same family for scopes with up to five series (for
 * example Branch 1's five advisers); six to eight are spare. All are distinct.
 */
export const CHART_PALETTE = [
  '#B29DF8', // lavender (Figma: Existing clients)
  '#F4BEB4', // peach (Figma: New organic)
  '#A75E6E', // burgundy (Figma: New paid)
  '#7FAFA6', // muted teal
  '#E2C07E', // muted ochre
  '#8396C8', // dusty blue
  '#A7B27A', // sage
  '#CC9BBE', // orchid
] as const;

/**
 * Canonical colours of the known acquisition channels, matched by name. A Map, so a name such
 * as "toString" or "__proto__" can never match an inherited object property.
 */
export const CHANNEL_COLORS: ReadonlyMap<string, string> = new Map([
  ['Existing clients', '#B29DF8'],
  ['New organic', '#F4BEB4'],
  ['New paid', '#A75E6E'],
]);

export interface ColorableSeries {
  readonly name: string;
  readonly isChannel: boolean;
}

/**
 * Gives each item of one sibling group a distinct colour, in order. Known channels keep their
 * canonical colour; every other item takes the next unused palette colour in source order.
 * Beyond the palette, hues are spread deterministically.
 */
export function withSeriesColors<T extends ColorableSeries>(series: readonly T[]): readonly (T & { readonly color: string })[] {
  const used = new Set<string>();
  const canonical = series.map((item) => {
    const color = item.isChannel ? CHANNEL_COLORS.get(item.name) : undefined;
    if (color === undefined || used.has(color)) return undefined;
    used.add(color);
    return color;
  });

  const free = CHART_PALETTE.filter((color) => !used.has(color));
  let next = 0;
  return series.map((item, position) => {
    let color = canonical[position];
    if (color === undefined) {
      color = free[next] ?? fallbackColor(next - free.length);
      next += 1;
    }
    return { ...item, color };
  });
}

/**
 * The series colour of every node in the tree, by node ID. A node's colour is decided among its
 * siblings (the root counts as a group of one), so it is the same in its parent's breakdown and
 * in its own single-series chart, and distinct from every other series it can share a chart
 * with. Nodes in unrelated groups may share a colour. Pure and deterministic.
 */
export function seriesColorsById(root: ClientNode): ReadonlyMap<string, string> {
  const colors = new Map<string, string>();
  const colorGroup = (siblings: readonly ClientNode[]): void => {
    const colored = withSeriesColors(
      siblings.map((node) => ({ id: node.id, name: node.name, isChannel: node.kind === 'channel' })),
    );
    for (const item of colored) colors.set(item.id, item.color);
    for (const node of siblings) colorGroup(node.children ?? []);
  };
  colorGroup([root]);
  return colors;
}

/** Golden-angle hue steps: distinct, stable colours if a scope ever exceeds the palette. */
function fallbackColor(index: number): string {
  return `hsl(${String(Math.round((index * 137.508) % 360))} 40% 65%)`;
}
