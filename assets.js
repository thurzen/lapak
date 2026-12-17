// Memilih berkas instalasi yang cocok untuk tiap sistem dari daftar aset rilis GitHub.
// Dipakai oleh halaman (pencarian langsung) dan oleh scripts/update.mjs.
export const PLATFORMS = ['android', 'windows', 'mac', 'linux'];

const EXT = {
  android: /^(?!.*(linux|alpine)).*\.apk$/i,
  windows: /\.(exe|msi|msix|msixbundle)$/i,
  mac: /\.(dmg|pkg)$/i,
  linux: /\.(appimage|deb|rpm|flatpak)$/i,
};
const ZIP = { windows: /(?<!dar)win[^/]*\.(zip|7z)$/i, mac: /(mac|osx|darwin)[^/]*\.zip$/i, linux: /linux[^/]*\.(tar\.(gz|xz)|zip)$/i };
const JUNK = /(debug|symbols?|pdb|dsym|source|\.sig$|\.asc$|sha\d+|androidtest|server|[-_.]cli[-_.]|_cli|[-_.]wear|^wear|redist|-plugin-|sailfish|automotive|[-_.]src[-_.]|unsigned|blockmap)/i;

function score(p, name) {
  const n = name.toLowerCase();
  let s = 0;
  const arm = /(arm64|aarch64|[-_.]arm[-_.]|apple|silicon)/.test(n);
  const x86 = /(x86_64|x64|amd64|x86-64|win64|64bit|64-bit)/.test(n);
  const old = /(armeabi|armv7|arm32|armhf|i386|i686|ia32|win32|32bit|32-bit|x86(?![_-]64))/.test(n);
  if (p === 'android') {
    if (/universal/.test(n)) s += 5;
    else if (arm) s += 4;
    else if (x86 || old) s -= 8;
    else s += 3;
    if (/(fdroid|foss|libre)/.test(n)) s += 0.5;
  } else if (p === 'mac') {
    if (/universal/.test(n)) s += 5;
    else if (arm) s += 4;
    else if (x86) s += 2;
    else s += 3;
    if (/\.dmg$/.test(n)) s += 1;
  } else {
    if (arm) s -= 8;
    if (old) s -= 6;
    if (x86) s += 3;
    if (p === 'windows') {
      if (/(setup|install)/.test(n)) s += 2;
      if (/\.exe$/.test(n)) s += 1;
      if (/portable/.test(n)) s -= 1;
    } else if (/\.appimage$/.test(n)) s += 3;
    else if (/\.deb$/.test(n)) s += 2;
  }
  if (/(nightly|beta|alpha|canary|experimental)/.test(n)) s -= 2;
  return s;
}

export function pickAssets(assets, opt = {}) {
  const allow = opt.allow && new RegExp(opt.allow, 'ig');
  const match = opt.match && new RegExp(opt.match, 'i'); // hanya berkas yang namanya cocok
  const prefer = opt.prefer && new RegExp(opt.prefer, 'i');
  const out = {};
  for (const p of opt.only || PLATFORMS) {
    const clean = assets.filter((a) => (!match || match.test(a.name)) && !JUNK.test(allow ? a.name.replace(allow, '') : a.name));
    let list = clean.filter((a) => EXT[p].test(a.name));
    if (!list.length && ZIP[p]) list = clean.filter((a) => ZIP[p].test(a.name));
    if (!list.length) continue;
    out[p] = list
      .map((a) => ({ name: a.name, url: a.browser_download_url, size: a.size, s: score(p, a.name) + (prefer && prefer.test(a.name) ? 10 : 0) }))
      .sort((a, b) => b.s - a.s || a.name.length - b.name.length)
      .slice(0, 6)
      .map(({ s, ...a }) => a);
  }
  return out;
}

// Rilis stabil terbaru yang benar-benar punya berkas, dihitung terpisah untuk tiap sistem.
export function readReleases(releases, opt) {
  const files = {};
  const ok = releases.filter((r) => !r.draft && !r.prerelease);
  for (const r of ok) {
    const got = pickAssets(r.assets || [], opt);
    for (const p of PLATFORMS) {
      if (!files[p] && got[p]) files[p] = { version: r.tag_name, date: (r.published_at || '').slice(0, 10), list: got[p] };
    }
  }
  return files;
}
