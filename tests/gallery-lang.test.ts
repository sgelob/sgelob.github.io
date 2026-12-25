import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import GalleryCard from '../src/components/GalleryCard.astro';
import GalleryHero from '../src/components/GalleryHero.astro';
import { count, read } from './helpers/dist';
import { render } from './helpers/render';

const gallery = (lang: 'en' | 'it') => ({
  id: 'sample',
  data: {
    title: 'Sample',
    date: new Date('2026-12-25T12:00:00'),
    genre: 'music-events',
    country: 'russia',
    cover: '2026/12/sample-01.jpg',
    darkHeader: false,
    lang,
    oldSlugs: [],
    photos: [{ src: '2026/12/sample-01.jpg', width: 2000, height: 1500, alt: 'Alt' }],
  },
});

describe('a gallery speaks its own language', () => {
  test('hero: the month and the photo count follow it', async () => {
    const it = await render(GalleryHero, { props: { gallery: gallery('it') } });
    expect(it).toContain('dicembre 2026');
    expect(it).toContain('1 foto<');
    const en = await render(GalleryHero, { props: { gallery: gallery('en') } });
    expect(en).toContain('December 2026');
    expect(en).toContain('1 photos<');
  });

  test('card: an Italian title is marked on the English pages that list it', async () => {
    expect(await render(GalleryCard, { props: { gallery: gallery('it') } })).toMatch(/<span class="title" lang="it"[^>]*>Sample</);
    expect(await render(GalleryCard, { props: { gallery: gallery('en') } })).not.toContain('lang=');
  });
});

describe('built gallery pages', () => {
  const dir = new URL('../src/content/galleries/', import.meta.url);
  const italian = readdirSync(dir).filter((f) => f.endsWith('.md') && /^lang: it$/m.test(readFileSync(new URL(f, dir), 'utf8'))).map((f) => f.slice(0, -3));

  test('without a language the page is English, with nothing marked as another one', () => {
    const html = read('dist/gallery/venezia-italy/index.html');
    expect(html).toContain('<html lang="en"');
    expect(html).not.toContain('lang="it"');
  });

  test('an Italian gallery is an Italian page whose English blocks are marked', () => {
    for (const slug of italian) {
      const html = read(`dist/gallery/${slug}/index.html`);
      expect(html).toContain('<html lang="it"');
      expect(html).toContain('content="it_IT"');
      expect(html).toMatch(/<nav class="pager wrap mono"[^>]* lang="en"/);
      expect(html).toMatch(/<section class="related"[^>]* lang="en"/);
      expect(count(html, 'alt="Photo ')).toBe(0); // the English fallback: every photo needs its own text
    }
  });
});
