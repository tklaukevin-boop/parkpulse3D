/**
 * Compiles the standalone single-file preview using the app's own exporter.
 *
 * Usage:  npx tsx scripts/build_standalone_preview.ts [--from <baseURL>] [--out <file>]
 *
 * Data comes from the running Express edge server so the bundle carries the same
 * live-hybrid carparks, HKeMeter bays, roads, TD CCTV registry, tunnels and
 * incidents the UI renders. Pass --from to point at another origin.
 */
import fs from 'fs';
import path from 'path';
import { generateStandaloneSingleFileHtml } from '../src/utils/exportStandaloneHtml';

const argv = process.argv.slice(2);
const arg = (flag: string, fallback: string) => {
  const i = argv.indexOf(flag);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};

const BASE = arg('--from', process.env.PPREVIEW_BASE || 'http://localhost:3000');
const OUT = path.resolve(
  arg('--out', path.join(process.cwd(), 'standalone-preview.html'))
);

async function getData<T>(endpoint: string): Promise<T[]> {
  const url = `${BASE}${endpoint}`;
  try {
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = (await res.json()) as { data?: T[] };
    if (!Array.isArray(json.data)) throw new Error('missing data[] array');
    return json.data;
  } catch (err) {
    console.error(`  ! ${endpoint} unavailable (${(err as Error).message}) — using []`);
    return [];
  }
}

async function main() {
  console.log(`Compiling standalone preview from ${BASE} ...`);

  const [carparks, meters, roads, cctvCameras, tunnels, incidents] = await Promise.all([
    getData('/api/carparks'),
    getData('/api/meters'),
    getData('/api/roads'),
    getData('/api/cctv'),
    getData('/api/tunnels'),
    getData('/api/incidents'),
  ]);

  if (carparks.length === 0) {
    throw new Error(
      'Edge server returned zero carparks. Start it first:  npm run dev   (then re-run this script)'
    );
  }

  const html = generateStandaloneSingleFileHtml(
    carparks,
    meters,
    roads,
    cctvCameras,
    tunnels,
    incidents
  );

  fs.writeFileSync(OUT, html, 'utf8');

  const bytes = Buffer.byteLength(html, 'utf8');
  console.log('\nDataset inlined:');
  console.log(`  carparks   ${carparks.length}`);
  console.log(`  meters     ${meters.length}`);
  console.log(`  roads      ${roads.length}`);
  console.log(`  cctv       ${cctvCameras.length}`);
  console.log(`  tunnels    ${tunnels.length}`);
  console.log(`  incidents  ${incidents.length}`);
  console.log(`\nWrote ${OUT} (${(bytes / 1024 / 1024).toFixed(2)} MB, single file)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
