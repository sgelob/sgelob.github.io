import { codeToHtml } from 'shiki';
import { expect, test } from 'vitest';
import config from '../astro.config.mjs';
import { contrast, readableOn } from '../src/lib/code-contrast';

// Code blocks in posts are highlighted by Shiki with Astro's default theme. The theme's comment colour (#6a737d on
// #24292e, 3.04:1) fails the accessibility scan of the deploy, so every colour must reach 4.5:1 on the block.
const shiki = config.markdown?.shikiConfig ?? {};

test('contrast: the WCAG ratio of two colours', () => {
  expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 1);
  expect(contrast('#6a737d', '#24292e')).toBeCloseTo(3.04, 1);
});

test('readableOn: a colour too faint on the background is lightened to 4.5:1, a readable one is left alone', () => {
  const lifted = readableOn('#6a737d', '#24292e');
  expect(contrast(lifted, '#24292e')).toBeGreaterThanOrEqual(4.5);
  expect(contrast(lifted, '#24292e')).toBeLessThan(5.5); // still dimmer than the code, as a comment should be
  expect(readableOn('#e1e4e8', '#24292e')).toBe('#e1e4e8');
});

test('every colour of a highlighted code block reaches 4.5:1 on its background', async () => {
  const samples: [string, string][] = [
    ['php', "<?php // Get attachment image URLs\n$x = wp_get_attachment_image_src( 1, 'full' ); /* block */ ?>"],
    ['js', '// a comment\nconst a = 1; /** doc */'],
    ['css', '/* a comment */\n.a { color: red; }'],
    ['bash', '# a comment\nnpm test'],
  ];
  for (const [lang, code] of samples) {
    const html = await codeToHtml(code, { lang, theme: shiki.theme ?? 'github-dark', transformers: shiki.transformers ?? [] });
    const bg = /background-color:(#[0-9a-f]{6})/i.exec(html)?.[1];
    expect(bg, lang).toBeDefined();
    const colours = [...html.matchAll(/<span style="color:(#[0-9a-f]{6})/gi)].map((m) => m[1].toLowerCase());
    expect(colours.length, lang).toBeGreaterThan(0);
    for (const c of new Set(colours)) expect(contrast(c, bg!), `${lang} ${c} on ${bg}`).toBeGreaterThanOrEqual(4.5);
  }
});
