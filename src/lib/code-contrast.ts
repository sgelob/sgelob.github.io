// Code blocks are highlighted by Shiki with Astro's default theme, whose comment colour is too faint on its own
// background (3.04:1). The accessibility scan of the deploy wants 4.5:1, so this transformer lightens any token colour
// below that, just enough to pass: comments stay dimmer than the code around them.
import type { ShikiTransformer } from 'shiki';

const MIN = 4.5;

const rgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1, 7), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const toHex = ([r, g, b]: number[]): string => `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
const luminance = (hex: string): number => {
  const [r, g, b] = rgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** The WCAG contrast ratio of two `#rrggbb` colours, from 1 to 21. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** `fg` unchanged when it reaches 4.5:1 on `bg`; otherwise mixed towards white (or black, on a light background) until it does. */
export function readableOn(fg: string, bg: string): string {
  if (contrast(fg, bg) >= MIN) return fg;
  const target = luminance(bg) < 0.5 ? [255, 255, 255] : [0, 0, 0];
  const from = rgb(fg);
  for (let step = 1; step <= 100; step++) {
    const mixed = toHex(from.map((v, i) => v + ((target[i] - v) * step) / 100));
    if (contrast(mixed, bg) >= MIN) return mixed;
  }
  return toHex(target);
}

/** Lightens the token colours of a highlighted block that are too faint on the block's background. */
export const readableTokens: ShikiTransformer = {
  name: 'olegs-be:readable-tokens',
  pre(pre) {
    const style = pre.properties.style;
    const bg = typeof style === 'string' ? /background-color:(#[0-9a-f]{6})/i.exec(style)?.[1]?.toLowerCase() : undefined;
    if (!bg) return;
    const walk = (node: { type: string; properties?: Record<string, unknown>; children?: unknown[] }): void => {
      const s = node.properties?.style;
      if (node.type === 'element' && node.properties && typeof s === 'string' && node !== pre) {
        node.properties.style = s.replace(/(^|;)color:(#[0-9a-f]{6})/i, (_, sep: string, c: string) => `${sep}color:${readableOn(c.toLowerCase(), bg)}`);
      }
      for (const child of node.children ?? []) walk(child as typeof node);
    };
    walk(pre as Parameters<typeof walk>[0]);
  },
};
