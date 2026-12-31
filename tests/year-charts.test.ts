import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { climbChart, EVEREST, hasYearChart, monthsChart, numbersChart, readTrips, readYear, sum, tracksChart, yearChart } from '../src/lib/year-charts';
import { count, exists, read } from './helpers/dist';

const POST = 'mio-2026-fuori-numeri-anno-bici-escursioni';
const PAGE = `dist/2026/12/${POST}/index.html`;
const year = readYear('2026');
const it = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 0, useGrouping: 'always' });

describe('year charts', () => {
  test('the numbers written in the post are the ones the charts draw', () => {
    const md = readFileSync(`src/content/posts/${POST}.md`, 'utf8');
    const km = it.format(sum(year.months, 'km')), climb = it.format(sum(year.months, 'climb'));
    const outings = sum(year.months, 'rides') + sum(year.months, 'hikes');
    expect(md).toContain(`${km} chilometri, ${outings} uscite`);
    expect(md).toContain(`${km} km, ${climb} metri di dislivello`);
    const missing = 8 * EVEREST - sum(year.months, 'climb');
    expect(missing).toBeGreaterThan(0);
    expect(missing).toBeLessThan(300);
    const html = numbersChart(year);
    for (const value of [km, climb, String(outings)]) expect(html).toContain(`<b>${value}</b>`);
  });

  test('a year has at least as many outings a month as the site publishes', () => {
    const trips = readTrips('2026');
    year.months.forEach((m, i) => expect(m.rides + m.hikes).toBeGreaterThanOrEqual(trips.filter((t) => t.month === i).length));
  });

  test('climb: one guide per Everest; months: a column and a table row each', () => {
    expect(count(climbChart(year), 'class="guide"')).toBe(8);
    const months = monthsChart(year);
    expect(count(months, 'class="hit"')).toBe(12);
    expect(count(months, '<th scope="row">')).toBe(12);
    expect(months).toContain('il massimo è agosto, con 12');
  });

  test('tracks: every published trip once, named and linked', () => {
    const trips = readTrips('2026');
    const html = tracksChart(trips);
    for (const t of trips.filter((t) => t.track !== false)) expect(count(html, `href="/outdoors/${t.id}/"`)).toBe(1);
    expect(html).not.toMatch(/NaN|undefined/);
  });

  test('markers: anything else is left alone, a bad one stops the build', () => {
    expect(yearChart('<div class="x"></div>')).toBeUndefined();
    expect(() => yearChart('<div data-year-chart="pie" data-year="2026"></div>')).toThrow('unknown year chart');
    expect(() => yearChart('<div data-year-chart="numbers" data-year="1999"></div>')).toThrow('1999');
    expect(() => yearChart('<div data-year-chart="profiles" data-year="2026" data-trips="nowhere"></div>')).toThrow('nowhere');
    expect(hasYearChart('plain text')).toBe(false);
  });

  test('the built post has its charts, and links only to pages that exist', () => {
    const html = read(PAGE);
    expect(html).not.toContain('data-year-chart');
    expect(count(html, '<figure class="year-chart')).toBe(4);
    const trips = [...new Set([...html.matchAll(/href="(\/outdoors\/[^"]+\/)"/g)].map((m) => m[1]))];
    for (const path of trips) expect(exists(`dist${path}index.html`), path).toBe(true);
  });
});
