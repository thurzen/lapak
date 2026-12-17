// Memperbarui catalog.json dari GitHub. Jalankan: GITHUB_TOKEN=... node scripts/update.mjs
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { readReleases } from '../assets.js';
import { fetchRepos, rest } from './github.mjs';

const root = new URL('../', import.meta.url);
const read = async (f, d) => { try { return JSON.parse(await readFile(new URL(f, root), 'utf8')); } catch { return d; } };
const slug = (s) => s.toLowerCase().replace(/\+\+/g, 'pp').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const INSTALL = /\.(apk|exe|msi|msix|msixbundle|dmg|pkg|appimage|deb|rpm|flatpak|zip|7z|tar\.gz|tar\.xz)$/i;

const all = await read('scripts/apps.json');
// Dengan id sebagai argumen, hanya aplikasi itu yang diperbarui; sisanya tetap.
const only = new Set(process.argv.slice(2));
const apps = only.size ? all.filter((a) => only.has(slug(a.name))) : all;
const old = new Map((await read('catalog.json', { apps: [] })).apps.map((a) => [a.id, a]));
const icons = new Set(await readdir(new URL('icons/', root)));
const data = await fetchRepos(apps.map((a) => a.repo));

const out = only.size ? [...old.values()].filter((a) => !only.has(a.id)) : [];
const gone = [];
for (const a of apps) {
  const id = a.id || slug(a.name) || slug(a.repo);
  const d = data.get(a.repo);
  if (d && a.rest) { // berkas per rilisnya lebih dari 100, tidak muat di GraphQL
    try { d.releases = (await rest(`repos/${a.repo}/releases?per_page=4`)).map((r) => ({ ...r, assets: r.assets.map((x) => ({ ...x, downloads: x.download_count })) })); } catch {}
  }
  let files = d ? readReleases(d.releases, a) : {};
  // Rilis stabilnya bisa tertimbun banyak versi uji coba: cari lebih jauh ke belakang.
  if (d && !Object.keys(files).length) {
    try { files = readReleases(await rest(`repos/${a.repo}/releases?per_page=60`), a); } catch {}
  }
  if (!Object.keys(files).length) {
    gone.push(a.repo);
    if (old.get(id)?.f) out.push(old.get(id)); // data lama lebih baik daripada aplikasi hilang dari katalog
    continue;
  }
  const dl = d.releases.flatMap((r) => r.assets).filter((x) => INSTALL.test(x.name)).reduce((s, x) => s + x.downloads, 0);
  // Bentuk ringkas: alamat unduhan disusun ulang di app.js dari repo, tag, dan nama berkas.
  const f = Object.fromEntries(Object.entries(files).map(([p, v]) => [p, [v.version, v.date, v.list.slice(0, 4).map((x) => [x.name, x.size])]]));
  out.push({ id, repo: d.repo, name: a.name, cat: a.cat, pick: a.pick, short: a.short, long: a.long, icon: icons.has(`${id}.webp`) ? 1 : undefined,
    stars: d.stars, dl, license: d.license || undefined, archived: d.archived || undefined, f });
}
const dup = out.map((a) => a.id).filter((x, i, l) => l.indexOf(x) !== i);
if (dup.length) { console.error('ID kembar:', dup.join(', ')); process.exit(1); }
if (gone.length > apps.length / 2) { console.error('Terlalu banyak gagal, katalog tidak ditulis.'); process.exit(1); }
out.sort((a, b) => b.dl - a.dl);
await writeFile(new URL('catalog.json', root), JSON.stringify({ updated: new Date().toISOString(), apps: out }));
console.log(out.length, 'aplikasi,', gone.length, 'gagal', gone.slice(0, 20).join(' '));
