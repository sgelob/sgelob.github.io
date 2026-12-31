// The charts of a year-in-review post: drawn at build time as SVG and HTML, like the maps and profiles of the trips, so
// the page ships no chart library and no script. A post asks for one with an empty element,
//   <div data-year-chart="numbers" data-year="2026"></div>
// which `yearChartsPlugin` replaces. Styles in src/components/YearCharts.astro. Labels are in Italian, as the posts.
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { HastPluginDefinition } from 'satteri';
import type { Root, RootContent } from 'hast';
import { parse } from 'yaml';
import { distanceKm, parseSegments, routeFit, simplifyPoints } from './gpx.ts';
import { placeLabel } from './labels.ts';
import { readTrack } from './tracks.ts';

export interface MonthTotals { rides: number; hikes: number; km: number; climb: number }
export interface YearTotals { hours: number; weeks: number; countries: string[]; months: MonthTotals[] }
export interface YearTrip { id: string; title: string; month: number; order: number; activity: 'hike' | 'ride'; distance: number; climb: number; track: string | false; approximateEnds: boolean }

export const EVEREST = 8849;
const MONTHS = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
const short = (m: number): string => MONTHS[m].slice(0, 3);

const whole = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 0, useGrouping: 'always' });
const oneDecimal = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 1 });
const r1 = (n: number): number => Math.round(n * 10) / 10;
const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

export const sum = (months: readonly MonthTotals[], key: keyof MonthTotals): number => months.reduce((total, m) => total + m[key], 0);

export function readYear(year: string): YearTotals {
  const years = parse(readFileSync(resolve(process.cwd(), 'src/data/outdoors-years.yaml'), 'utf8')) as Record<string, YearTotals>;
  const totals = years[year];
  if (!totals || totals.months.length !== 12) throw new Error(`src/data/outdoors-years.yaml has no twelve months for ${year}`);
  return totals;
}

/** The published trips of a year, first to last. Read with fs: a Markdown plugin has no access to the collections. */
export function readTrips(year: string): YearTrip[] {
  const dir = resolve(process.cwd(), 'src/content/outdoors');
  return readdirSync(dir).filter((f) => f.endsWith('.md')).flatMap((file) => {
    const front = parse(/^---\r?\n([\s\S]*?)\r?\n---/.exec(readFileSync(`${dir}/${file}`, 'utf8'))?.[1] ?? '');
    const date = new Date(front.date).toISOString();
    if (!date.startsWith(`${year}-`)) return [];
    return [{ id: file.replace(/\.md$/, ''), title: front.title, month: Number(date.slice(5, 7)) - 1, order: front.order ?? 0, activity: front.activity, distance: front.distance, climb: front.climb, track: front.track, approximateEnds: front.approximateEnds === true }];
  }).sort((a, b) => a.month - b.month || a.order - b.order || a.id.localeCompare(b.id));
}

const figure = (kind: string, body: string, caption: string): string =>
  `<figure class="year-chart year-${kind}" data-pagefind-ignore>${body}<figcaption>${caption}</figcaption></figure>`;

const KEY = '<p class="year-key mono"><span class="ride">In bici</span> <span class="hike">A piedi</span></p>';

/** The headline numbers, each with a line that says what it means. */
export function numbersChart(year: YearTotals): string {
  const { months } = year;
  const rides = sum(months, 'rides'), hikes = sum(months, 'hikes');
  const tiles: [string, string, string][] = [
    [whole.format(sum(months, 'km')), 'chilometri', 'come quattordici tappe di un grande giro ciclistico'],
    [whole.format(rides + hikes), 'uscite', `${rides} in bici e ${hikes} a piedi`],
    [whole.format(sum(months, 'climb')), 'metri di dislivello', 'quasi otto volte l’Everest'],
    [whole.format(year.hours), 'ore in movimento', 'soste escluse'],
    [whole.format(year.weeks), 'settimane su ' + year.weeks, 'con almeno un’uscita'],
    [whole.format(year.countries.length), 'Paesi', year.countries.join(', ')],
  ];
  return `<dl class="year-chart year-numbers">${tiles.map(([value, label, note]) => `<div><dt class="mono">${label}</dt><dd><b>${value}</b><span>${esc(note)}</span></dd></div>`).join('')}</dl>`;
}

/** The climb added up month after month, against the height of Everest once, twice, three times… */
export function climbChart(year: YearTotals): string {
  const W = 560, H = 270, left = 30, right = W - 4, top = 14, base = H - 24;
  const totals = [0];
  for (const m of year.months) totals.push(totals[totals.length - 1] + m.climb);
  const total = totals[12];
  const ceil = Math.max(total, Math.round(total / EVEREST) * EVEREST);
  const x = (i: number) => r1(left + (i / 12) * (right - left));
  const y = (climb: number) => r1(base - (climb / ceil) * (base - top));
  const line = totals.map((c, i) => `${i ? 'L' : 'M'}${x(i)} ${y(c)}`).join('');
  const guides = Array.from({ length: Math.round(ceil / EVEREST) }, (_, i) => i + 1)
    .map((n) => `<line class="guide" x1="${left}" x2="${right}" y1="${y(n * EVEREST)}" y2="${y(n * EVEREST)}"/><text class="axis" x="${left - 7}" y="${y(n * EVEREST) + 3.5}" text-anchor="end">${n}×</text>`).join('');
  const axis = MONTHS.map((_, m) => `<text class="axis" x="${r1((x(m) + x(m + 1)) / 2)}" y="${base + 17}" text-anchor="middle">${short(m)}</text>`).join('');
  const hits = year.months.map((m, i) => `<rect class="hit" x="${x(i)}" y="${top}" width="${r1(x(i + 1) - x(i))}" height="${base - top}"><title>${MONTHS[i]}: ${whole.format(m.climb)} m, in tutto ${whole.format(totals[i + 1])} m</title></rect>`).join('');
  const svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Dislivello accumulato nell’anno: ${whole.format(total)} metri a dicembre, quasi otto volte l’altezza dell’Everest">${guides}<line class="base" x1="${left}" x2="${right}" y1="${base}" y2="${base}"/>${axis}<path class="area" d="${line}L${right} ${base}L${left} ${base}Z"/><path class="line" d="${line}"/><circle class="dot" cx="${right}" cy="${y(total)}" r="4"/><text class="label" x="${right}" y="${y(total) + 48}" text-anchor="end">${whole.format(total)} m</text>${hits}</svg>`;
  return figure('climb', svg, `Il dislivello accumulato mese dopo mese. Ogni riga orizzontale è un Everest in più: ${whole.format(EVEREST)} metri.`);
}

/** Trips per month, bike below and foot above, with the same numbers in a table. */
export function monthsChart(year: YearTotals): string {
  const W = 560, H = 210, base = H - 24, top = 22, slot = W / 12, bar = 24, gap = 2;
  const most = Math.max(...year.months.map((m) => m.rides + m.hikes));
  const unit = (base - top) / most;
  const column = (m: MonthTotals, i: number): string => {
    const x = r1(i * slot + (slot - bar) / 2);
    const total = m.rides + m.hikes;
    // Square at the bottom, 4 px corners at the end of the column only.
    const block = (kind: string, from: number, n: number, end: boolean): string => {
      if (!n) return '';
      const y0 = r1(base - from * unit - (from ? gap : 0)), y1 = r1(base - (from + n) * unit), r = end ? 4 : 0;
      return `<path class="${kind}" d="M${x} ${y0}V${y1 + r}q0 ${-r} ${r} ${-r}h${bar - 2 * r}q${r} 0 ${r} ${r}V${y0}Z"/>`;
    };
    return `<g>${block('ride', 0, m.rides, !m.hikes)}${block('hike', m.rides, m.hikes, true)}` +
      `<text class="label" x="${r1(x + bar / 2)}" y="${r1(base - total * unit - 7)}" text-anchor="middle">${total}</text>` +
      `<text class="axis" x="${r1(x + bar / 2)}" y="${base + 17}" text-anchor="middle">${short(i)}</text>` +
      `<rect class="hit" x="${r1(i * slot)}" y="0" width="${r1(slot)}" height="${H}"><title>${MONTHS[i]}: ${m.rides} in bici, ${m.hikes} a piedi, ${oneDecimal.format(m.km)} km, ${whole.format(m.climb)} m</title></rect></g>`;
  };
  const busiest = year.months.findIndex((m) => m.rides + m.hikes === most);
  const svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Uscite mese per mese, in bici e a piedi: il massimo è ${MONTHS[busiest]}, con ${most}">${year.months.map(column).join('')}<line class="base" x1="0" x2="${W}" y1="${base}" y2="${base}"/></svg>`;
  const rows = year.months.map((m, i) => `<tr><th scope="row">${MONTHS[i]}</th><td>${m.rides}</td><td>${m.hikes}</td><td>${oneDecimal.format(m.km)}</td><td>${whole.format(m.climb)}</td></tr>`).join('');
  const table = `<details><summary class="mono">Tutti i numeri, mese per mese</summary><table><thead><tr><th scope="col">Mese</th><th scope="col">Bici</th><th scope="col">Piedi</th><th scope="col">Km</th><th scope="col">Metri</th></tr></thead><tbody>${rows}</tbody></table></details>`;
  return figure('months', `${KEY}${svg}`, 'Le uscite di ogni mese.') + table;
}

/** The elevation profiles of a few trips, one under the other on the same scale, each linked to its page. */
export function profilesChart(trips: readonly YearTrip[]): string {
  const W = 560, left = 44, right = W - 4, top = 18, plot = 112, base = top + plot, H = base + 20;
  const drawn = trips.map((trip) => {
    if (trip.track === false) throw new Error(`${trip.id} has no track to draw a profile from`);
    let km = 0;
    // The gap a track with approximate ends has between its two parts is not ridden distance.
    const points = parseSegments(readTrack(trip.track)).flatMap((segment) => segment.map((p, i) => {
      if (i) km += distanceKm(segment[i - 1], p);
      return { km, ele: p.ele };
    })).filter((p): p is { km: number; ele: number } => p.ele !== undefined);
    return { trip, points, km };
  });
  const maxKm = Math.max(...drawn.map((d) => d.km));
  const maxEle = Math.ceil(Math.max(...drawn.flatMap((d) => d.points.map((p) => p.ele))) / 500) * 500;
  const x = (km: number) => left + (km / maxKm) * (right - left);
  const y = (ele: number) => base - (ele / maxEle) * plot;
  const items = drawn.map(({ trip, points }) => {
    const step = Math.ceil(points.length / 320);
    const xy = points.filter((_, i) => i % step === 0 || i === points.length - 1).map((p) => [r1(x(p.km)), r1(y(p.ele))] as [number, number]);
    const line = xy.map(([px, py], i) => `${i ? 'L' : 'M'}${px} ${py}`).join('');
    const high = points.reduce((best, p) => (p.ele > best.ele ? p : best));
    const text = `${whole.format(high.ele)} m`;
    const at: [number, number] = [r1(x(high.km)), r1(y(high.ele))];
    const label = placeLabel(at, text, xy, { left, top: 0, right, bottom: base }, 13);
    const guides = [1000, 2000, 3000].filter((e) => e <= maxEle).map((e) => `<line class="guide" x1="${left}" x2="${right}" y1="${r1(y(e))}" y2="${r1(y(e))}"/><text class="axis" x="${left - 7}" y="${r1(y(e)) + 3.5}" text-anchor="end">${whole.format(e)}</text>`).join('');
    const ticks = [0, 20, 40, 60].filter((k) => k < maxKm).map((k) => `<text class="axis" x="${r1(x(k))}" y="${base + 15}" text-anchor="${k ? 'middle' : 'start'}">${k}${k ? '' : ' km'}</text>`).join('');
    const facts = `${oneDecimal.format(trip.distance)} km · ${whole.format(trip.climb)} m di dislivello`;
    return `<li><p><a href="/outdoors/${trip.id}/" lang="en">${esc(trip.title)}</a> <span class="mono">${facts}</span></p>` +
      `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Altimetria di ${esc(trip.title)}, fino a ${text}">${guides}<line class="base" x1="${left}" x2="${right}" y1="${base}" y2="${base}"/>${ticks}<path class="area" d="${line}L${xy[xy.length - 1][0]} ${base}L${xy[0][0]} ${base}Z"/><path class="line" d="${line}"/><circle class="dot" cx="${at[0]}" cy="${at[1]}" r="4"/><text class="label" x="${r1(label.x)}" y="${r1(label.y)}" text-anchor="${label.anchor}">${text}</text></svg></li>`;
  }).join('');
  const note = trips.some((t) => t.approximateEnds) ? ' Dei giri che partono da casa non mostro la partenza e l’arrivo.' : '';
  return figure('profiles', `<ul>${items}</ul>`, `I tre giri sulla stessa scala, in chilometri e in metri di quota.${note}`);
}

/** Every published trip of the year as the shape of its track, month by month, each a link to its page. */
export function tracksChart(trips: readonly YearTrip[]): string {
  const rows = MONTHS.map((name, m) => {
    const links = trips.filter((t) => t.month === m && t.track !== false).map((trip) => {
      const segments = parseSegments(readTrack(trip.track as string));
      const all = segments.flat();
      const fit = routeFit(simplifyPoints(all), 60, 60, 5);
      const d = segments.map((s) => simplifyPoints(s, Math.max(2, Math.round((70 * s.length) / all.length))).map((p, i) => `${i ? 'L' : 'M'}${fit.project(p).map(r1).join(' ')}`).join('')).join('');
      const name = `${trip.title}, ${oneDecimal.format(trip.distance)} km`;
      return `<li><a class="year-track ${trip.activity}" href="/outdoors/${trip.id}/" title="${esc(name)}" aria-label="${esc(name)}"><svg viewBox="0 0 60 60" aria-hidden="true"><path d="${d}"/></svg></a></li>`;
    }).join('');
    return links && `<li><span class="mono" aria-hidden="true">${short(m)}</span><ul aria-label="${name}">${links}</ul></li>`;
  }).join('');
  const n = trips.filter((t) => t.track !== false).length;
  return figure('tracks', `${KEY}<ol>${rows}</ol>`, `${count(n, 'uscita pubblicata', 'uscite pubblicate')} nella sezione Outdoors: ogni forma è il tracciato visto dall’alto e porta alla sua pagina, con le foto e il file GPX. Le forme non sono in scala tra loro.`);
}

const MARKER = /^\s*<div data-year-chart="(\w+)" data-year="(\d{4})"(?: data-trips="([\w ,-]+)")?><\/div>\s*$/;

/** The chart a marker asks for, or undefined when the HTML is not one. */
export function yearChart(html: string): string | undefined {
  const m = MARKER.exec(html);
  if (!m) return undefined;
  const [, kind, year, ids = ''] = m;
  if (kind === 'numbers') return numbersChart(readYear(year));
  if (kind === 'climb') return climbChart(readYear(year));
  if (kind === 'months') return monthsChart(readYear(year));
  const trips = readTrips(year);
  if (kind === 'tracks') return tracksChart(trips);
  if (kind === 'profiles') {
    return profilesChart(ids.split(',').map((id) => {
      const trip = trips.find((t) => t.id === id.trim());
      if (!trip) throw new Error(`no trip "${id.trim()}" in ${year} for the profiles chart`);
      return trip;
    }));
  }
  throw new Error(`unknown year chart "${kind}"`);
}

/** True when Markdown `body` asks for a chart, so its page needs the chart styles. */
export const hasYearChart = (body: string | undefined): boolean => (body ?? '').includes('data-year-chart="');

/** Sätteri hast plugin: swaps each marker for its chart. */
export const yearChartsPlugin = (): HastPluginDefinition => ({
  name: 'year-charts',
  before(root, ctx) {
    const walk = (nodes: readonly RootContent[]): void => {
      for (const node of nodes) {
        if (node.type === 'raw') {
          const value = yearChart(node.value);
          if (value !== undefined) ctx.replaceNode(node, { type: 'raw', value });
        } else if ('children' in node) walk(node.children);
      }
    };
    walk((root as Root).children);
  },
});
