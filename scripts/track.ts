// Turns a GPX export into a shareable track: `npm run track -- <export.gpx> <slug> [--approximate-ends | --no-zone]`.
// Writes src/content/outdoors/tracks/<slug>.gpx with only the route (lat, lon, ele): no times, no heart rate, no waypoints,
// no device or author. The repository is public, so a shareable track is never copied there raw.
// With PRIVACY_ZONE set ("lat,lon,radiusKm", read from .env), nothing inside that circle around home is written (see
// `outsideZone`). Without it the script refuses, unless `--no-zone` says the route never comes near home.
// `--approximate-ends` is for a route that starts at home: it needs PRIVACY_ZONE, and the track then begins where the ride
// leaves the zone and ends where it comes back, so every end lies on the zone's edge and none points at the door.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { outsideZone, parseGpx, parsePrivacyZone, parseSegments, trackDocument, type PrivacyZone } from '../src/lib/gpx';

const TRACKS_DIR = fileURLToPath(new URL('../src/content/outdoors/tracks', import.meta.url));

export interface WriteTrackOptions {
  /** Approximate ends: a route that starts at home, published only outside the privacy zone, which is then required. */
  approximateEnds?: boolean;
  /** The circle no track enters; PRIVACY_ZONE when left out (refused when that is not set), and no zone when null. */
  privacyZone?: PrivacyZone | null;
}

/** PRIVACY_ZONE, parsed; null when it is not set. */
export const zoneFromEnv = (): PrivacyZone | null => (process.env.PRIVACY_ZONE ? parsePrivacyZone(process.env.PRIVACY_ZONE) : null);

/** Writes the sanitised export to `<tracksDir>/<slug>.gpx` and returns its path and point count. Refuses to overwrite. */
export function writeTrack(exportPath: string, slug: string, tracksDir: string, { approximateEnds, privacyZone: given }: WriteTrackOptions = {}): { path: string; points: number } {
  if (!/^[\w-]+$/.test(slug)) throw new Error(`slug "${slug}" must be letters, digits, "-" and "_" only (it is the trip's file name)`);
  const path = resolve(tracksDir, `${slug}.gpx`);
  if (existsSync(path)) throw new Error(`${path} already exists: pick another slug, or delete the file first`);
  const privacyZone = given !== undefined ? given : zoneFromEnv();
  if (approximateEnds && !privacyZone) throw new Error('approximate ends need PRIVACY_ZONE ("lat,lon,radiusKm"): without it the track still passes the door');
  const xml = readFileSync(exportPath, 'utf8');
  const segments = parseSegments(xml);
  if (segments.length === 0) throw new Error('no track points');
  if (given === undefined && !privacyZone) throw new Error('PRIVACY_ZONE ("lat,lon,radiusKm") is not set, so the track could pass the door: set it in .env, or pass --no-zone for a route that never comes near home');
  const kept = privacyZone ? segments.flatMap((segment) => outsideZone(segment, privacyZone)) : segments;
  if (kept.length === 0) throw new Error('the whole route lies inside the privacy zone: make the trip discreet instead');
  const clean = trackDocument(kept, slug);
  writeFileSync(path, clean);
  return { path, points: parseGpx(clean).length };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = fileURLToPath(new URL('..', import.meta.url));
  if (existsSync(`${root}.env`)) process.loadEnvFile(`${root}.env`);
  const args = process.argv.slice(2);
  const approx = args.includes('--approximate-ends');
  const noZone = args.includes('--no-zone');
  const [exportPath, slug, ...rest] = args.filter((a) => a !== '--approximate-ends' && a !== '--no-zone');
  if (!exportPath || !slug || rest.length || (approx && noZone)) {
    console.error('Usage: npm run track -- <export.gpx> <slug> [--approximate-ends | --no-zone]');
    process.exit(2);
  }
  try {
    const { path, points } = writeTrack(resolve(exportPath), slug, TRACKS_DIR, { approximateEnds: approx, ...(noZone ? { privacyZone: null } : {}) });
    console.log(`wrote ${path}: ${points} points${approx ? ', starting and ending on the edge of the privacy zone' : ''}; set \`track: ${slug}.gpx\`${approx ? ' and `approximateEnds: true`' : ''} in the trip`);
  } catch (e) {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  }
}
