// Memperbarui catalog.json dari GitHub. Jalankan: GITHUB_TOKEN=... node scripts/update.mjs
import { readFile, writeFile, access } from 'node:fs/promises';
import { readReleases } from '../assets.js';

const root = new URL('../', import.meta.url);
const headers = { accept: 'application/vnd.github+json', 'user-agent': 'lapak-catalog' };
if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

async function api(path) {
  const r = await fetch(`https://api.github.com/${path}`, { headers });
  if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`);
  return r.json();
}

const apps = JSON.parse(await readFile(new URL('scripts/apps.json', root), 'utf8'));
let old = { apps: [] };
try { old = JSON.parse(await readFile(new URL('catalog.json', root), 'utf8')); } catch {}

const out = [];
let failed = 0;
for (const a of apps) {
  const id = a.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  try {
    const [repo, rel] = await Promise.all([api(`repos/${a.repo}`), api(`repos/${a.repo}/releases?per_page=20`)]);
    const files = readReleases(rel, a);
    if (!Object.keys(files).length) throw new Error('tidak ada berkas instalasi');
    let icon = '';
    try { await access(new URL(`icons/${id}.webp`, root)); icon = `icons/${id}.webp`; } catch {}
    out.push({ id, repo: repo.full_name, name: a.name, cat: a.cat, pick: a.pick, short: a.short, long: a.long, icon, stars: repo.stargazers_count,
      license: repo.license?.spdx_id && repo.license.spdx_id !== 'NOASSERTION' ? repo.license.spdx_id : '', archived: repo.archived, files });
    console.log(id.padEnd(28), Object.entries(files).map(([p, f]) => `${p}:${f.version} ${f.date} ${f.list[0].name}`).join(' | '), repo.archived ? 'ARSIP' : '');
  } catch (e) {
    failed++;
    console.error('GAGAL', a.repo, e.message);
    const prev = old.apps.find((x) => x.id === id);
    if (prev) out.push(prev); // data lama lebih baik daripada aplikasi hilang dari katalog
  }
}
if (failed > apps.length / 2) { console.error('Terlalu banyak gagal, katalog tidak ditulis.'); process.exit(1); }
await writeFile(new URL('catalog.json', root), JSON.stringify({ updated: new Date().toISOString(), apps: out }));
console.log(out.length, 'aplikasi,', failed, 'gagal');
