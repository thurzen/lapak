import { readReleases } from './assets.js';

const $ = (s, r = document) => r.querySelector(s);
const CATS = { media: 'Video & musik', foto: 'Foto & gambar', berkas: 'Berkas', kerja: 'Kerja & catatan', aman: 'Sandi & privasi', alat: 'Alat bantu', belajar: 'Belajar & jelajah', game: 'Game' };
const OS = { android: 'Android', windows: 'Windows', mac: 'Mac', linux: 'Linux' };
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('lapak.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('lapak.' + k, JSON.stringify(v)); } catch {} },
};

// ---------- pembantu ----------
// Semua teks dari GitHub masuk lewat esc() karena ditulis orang lain.
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const safe = (u) => (/^https:\/\/github\.com\//.test(u) ? esc(u) : '#');
const size = (b) => (b >= 1e9 ? (b / 1e9).toFixed(1).replace('.', ',') + ' GB' : b >= 1e6 ? Math.round(b / 1e6) + ' MB' : Math.max(1, Math.round(b / 1e3)) + ' KB');
const ver = (t) => (t.match(/\d+(?:[._]\d+)+\w{0,2}/)?.[0] || t).replace(/_/g, '.').slice(0, 24);
const day = (d) => (d ? new Date(d).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
const icon = (a) => (a.icon ? `<img class="ico" src="${esc(a.icon)}" alt="" width="128" height="128" loading="lazy">` : `<span class="ico ltr" aria-hidden="true">${esc(a.name[0].toUpperCase())}</span>`);
const isApple = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const hashId = () => { try { return decodeURIComponent(location.hash.slice(1)); } catch { return ''; } };

function guessOS() {
  const u = navigator.userAgent;
  if (/Android/.test(u) || isApple) return 'android';
  if (/Mac/.test(u)) return 'mac';
  if (/Linux|X11/.test(u)) return 'linux';
  return 'windows';
}
function hint(name, p) {
  const n = name.toLowerCase();
  if (p === 'mac' && !/universal/.test(n)) {
    if (/arm64|aarch64|apple/.test(n)) return 'Untuk Mac dengan chip Apple (M1 ke atas). Versi Intel, jika tersedia, ada di berkas lain.';
    if (/x64|x86_64|intel/.test(n)) return 'Untuk Mac dengan prosesor Intel.';
  }
  if (p === 'android') {
    if (/arm64/.test(n)) return 'Untuk HP 64-bit, yaitu hampir semua HP beberapa tahun terakhir. Setelah terunduh, buka berkasnya dan izinkan pemasangan.';
    return 'Setelah terunduh, buka berkasnya. Android akan meminta izin memasang aplikasi dari browser.';
  }
  if (/\.(zip|7z|tar\.gz|tar\.xz)$/.test(n)) return 'Berupa arsip. Ekstrak dulu, lalu jalankan aplikasinya dari dalam folder.';
  return '';
}

// ---------- keadaan ----------
const state = { apps: [], os: store.get('os', null) || guessOS(), cat: '', q: '', gh: null };
const remote = new Map();
const here = (a) => a.files?.[state.os];

// ---------- tampilan ----------
const dl = (a, label = 'Unduh') => {
  const x = here(a).list[0];
  return `<a class="btn" href="${safe(x.url)}" data-dl="${esc(a.id)}" aria-label="Unduh ${esc(a.name)}, ${size(x.size)}">${label}</a>`;
};
const row = (a) => `<li class="row">${icon(a)}<div><h3><a href="#${esc(a.id)}">${esc(a.name)}</a></h3><p>${esc(a.short)}</p></div>${dl(a)}</li>`;
const block = (title, list, sub = '') => (list.length ? `<section><h2>${title}</h2>${sub && `<p>${sub}</p>`}<ul class="rows">${list.map(row).join('')}</ul></section>` : '');

function recommend(pool, skip) {
  const got = store.get('unduhan', []);
  const last = state.apps.find((a) => a.id === got[0]);
  const rest = pool.filter((a) => !got.includes(a.id) && a !== skip);
  if (last) {
    const same = rest.filter((a) => a.cat === last.cat).slice(0, 3);
    if (same.length) return block('Cocok buat kamu', same, `Karena kamu mengunduh ${esc(last.name)}.`);
  }
  // Belum ada riwayat: satu aplikasi berbintang terbanyak dari tiap kategori.
  const seen = new Set();
  const top = [...rest].sort((a, b) => b.stars - a.stars).filter((a) => !seen.has(a.cat) && seen.add(a.cat)).slice(0, 6);
  return block('Mulai dari sini', top, 'Bintang GitHub terbanyak di kategorinya masing-masing.');
}

function feature(pool) {
  const picks = pool.filter((a) => a.pick);
  const from = picks.length ? picks : pool;
  return from[Math.floor(Date.now() / 864e5) % from.length];
}

function render() {
  const pool = state.apps.filter(here);
  $('#cats').innerHTML = [['', 'Semua'], ...Object.entries(CATS).filter(([k]) => pool.some((a) => a.cat === k))]
    .map(([k, v]) => `<button type="button" data-cat="${k}" aria-pressed="${!state.q && state.cat === k}">${esc(v)}</button>`).join('');

  let h = '';
  if (state.q) {
    const words = state.q.toLowerCase().split(/\s+/).filter(Boolean);
    const hit = pool.map((a) => {
      const name = a.name.toLowerCase();
      const all = `${name} ${a.short} ${a.long} ${CATS[a.cat]} ${a.repo}`.toLowerCase();
      return { a, s: words.every((w) => all.includes(w)) ? (words.every((w) => name.includes(w)) ? 2 : 1) : 0 };
    }).filter((x) => x.s).sort((x, y) => y.s - x.s).map((x) => x.a);
    h = hit.length ? block(`Hasil untuk “${esc(state.q)}”`, hit) : `<p class="note">Belum ada “${esc(state.q)}” untuk ${OS[state.os]} di daftar pilihan Lapak.</p>`;
    h += `<div class="more" aria-live="polite">${ghBlock()}</div>`;
  } else if (state.cat) {
    h = block(esc(CATS[state.cat]), pool.filter((a) => a.cat === state.cat));
  } else {
    const f = feature(pool);
    h = `<article class="feat">${icon(f)}<div><h2>Pilihan hari ini</h2><h3><a href="#${esc(f.id)}">${esc(f.name)}</a></h3></div><div class="body"><p class="long">${esc(f.long)}</p>${dl(f, `Unduh (${size(here(f).list[0].size)})`)}</div></article>`;
    h += recommend(pool, f);
    for (const [k, v] of Object.entries(CATS)) h += block(esc(v), pool.filter((a) => a.cat === k));
  }
  if (isApple) h = '<p class="note">iPhone dan iPad tidak bisa memasang aplikasi dari GitHub. Kamu tetap bisa melihat daftar untuk perangkat lain.</p>' + h;
  $('#list').innerHTML = h;
}

// ---------- cari di seluruh GitHub ----------
function ghBlock() {
  const g = state.gh;
  const btn = (t) => `<button type="button" class="btn alt" data-gh>${t}</button>`;
  if (!g || g.q !== state.q) return btn(`Cari “${esc(state.q)}” di seluruh GitHub`);
  if (g.state === 'load') return '<p>Mencari di GitHub…</p>';
  if (g.state === 'err') return `<p>${esc(g.msg)}</p>${btn('Coba lagi')}`;
  if (!g.items.length) return '<p>GitHub tidak menemukan aplikasi lain. Coba kata lain, misalnya dalam bahasa Inggris.</p>';
  return `<section><h2>Dari seluruh GitHub</h2><p>Di luar daftar pilihan Lapak. Sebagian mungkin tidak punya berkas siap pasang.</p><ul class="rows">${g.items.map((a) => `<li class="row">${icon(a)}<div><h3><a href="#${esc(a.id)}">${esc(a.name)}</a></h3><p class="clip">${esc(a.short || 'Tanpa keterangan dari pembuatnya.')}</p></div></li>`).join('')}</ul></section>`;
}
async function api(path) {
  let r;
  try { r = await fetch('https://api.github.com/' + path); } catch { throw new Error('Tidak bisa terhubung ke GitHub. Periksa koneksi internetmu.'); }
  if (r.status === 403 || r.status === 429) throw new Error('Batas pencarian GitHub tercapai. Tunggu beberapa menit, lalu coba lagi.');
  if (r.status === 404) throw new Error('Aplikasi ini tidak ditemukan di GitHub.');
  if (!r.ok) throw new Error(`GitHub sedang bermasalah (kode ${r.status}).`);
  return r.json();
}
const fromRepo = (r) => ({ id: 'gh/' + r.full_name, repo: r.full_name, name: r.name, short: r.description || '', long: r.description || 'Pembuatnya tidak menulis keterangan.', icon: r.owner.avatar_url + '&s=128', stars: r.stargazers_count, license: r.license?.spdx_id === 'NOASSERTION' ? '' : r.license?.spdx_id || '', archived: r.archived, outside: true });

async function searchGitHub() {
  const q = state.q;
  state.gh = { q, state: 'load' };
  render();
  let next;
  try {
    const find = async (s) => (await api(`search/repositories?per_page=12&q=${encodeURIComponent(s)}`)).items;
    // Di Android, dahulukan repo bertopik "android" karena pencarian umum banyak berisi pustaka kode.
    let items = state.os === 'android' ? await find(`${q} topic:android`) : [];
    if (items.length < 5) items = [...items, ...(await find(q)).filter((r) => !items.some((x) => x.id === r.id))];
    next = { q, state: 'ok', items: items.slice(0, 12).map(fromRepo).filter((a) => !state.apps.some((b) => b.repo === a.repo)) };
    next.items.forEach((a) => { if (!remote.has(a.repo)) remote.set(a.repo, a); });
  } catch (e) { next = { q, state: 'err', msg: e.message }; }
  if (state.q === q) { state.gh = next; render(); }
}

// ---------- detail ----------
const dlg = $('#detail');
function detail(a, status) {
  const f = here(a);
  let get;
  if (status) get = `<p role="status">${esc(status)}</p>`;
  else if (f) {
    const x = f.list[0];
    const h = hint(x.name, state.os);
    get = `${dl(a, `Unduh untuk ${OS[state.os]} (${size(x.size)})`)}<p>${esc(x.name)}</p>${h && `<p>${h}</p>`}`;
  } else if (Object.keys(a.files || {}).length) get = `<p>Tidak ada versi ${OS[state.os]}. Versi untuk perangkat lain ada di bawah.</p>`;
  else get = '<p>Pembuatnya tidak menyediakan berkas siap pasang di GitHub.</p>';
  const others = Object.entries(a.files || {}).map(([p, v]) => [p, p === state.os ? v.list.slice(1) : v.list]).filter(([, l]) => l.length);
  const info = [['Versi', f && ver(f.version)], ['Dirilis', f && day(f.date)], ['Bintang', a.stars?.toLocaleString('id-ID')], ['Lisensi', a.license]].filter(([, v]) => v);
  const like = a.outside ? [] : state.apps.filter((b) => b.cat === a.cat && b !== a && here(b)).slice(0, 3);
  const link = `https://github.com/${esc(a.repo)}`;
  dlg.innerHTML = `<div class="in"><div class="dh">${icon(a)}<div><h2 id="dt">${esc(a.name)}</h2><p>oleh ${esc(a.repo.split('/')[0])}</p></div><button type="button" class="quiet" data-close>Tutup</button></div>
<p class="long">${esc(a.long)}</p><div class="get">${get}</div>
${a.outside ? '<p class="warn">Aplikasi ini tidak ada di daftar pilihan Lapak. Pastikan kamu percaya pada pembuatnya sebelum memasang.</p>' : ''}
${a.archived ? '<p class="warn">Pembuatnya sudah berhenti mengembangkan aplikasi ini.</p>' : ''}
<dl>${info.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
${others.length ? `<details><summary>Berkas lain</summary>${others.map(([p, l]) => `<h3>${OS[p]}</h3><ul>${l.map((x) => `<li><a href="${safe(x.url)}" data-dl="${esc(a.id)}"><span>${esc(x.name)}</span><span>${size(x.size)}</span></a></li>`).join('')}</ul>`).join('')}</details>` : ''}
<p class="links"><a href="${link}" target="_blank" rel="noopener">Halaman GitHub</a><a href="${link}/releases" target="_blank" rel="noopener">Semua versi</a></p>
${block('Mirip dengan ini', like)}</div>`;
}
let opened = false; // true bila detail dibuka dari dalam Lapak, supaya Tutup = tombol Kembali
async function route() {
  const id = hashId();
  let a = state.apps.find((x) => x.id === id);
  const m = !a && id.match(/^gh\/([\w.-]+\/[\w.-]+)$/);
  if (!a && !m) { if (dlg.open) dlg.close(); opened = false; return; }
  if (m) a = remote.get(m[1]) || { id, repo: m[1], name: m[1].split('/')[1], long: '', outside: true };
  detail(a, m && !a.files ? 'Memeriksa berkas di GitHub…' : '');
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
  if (m && !a.files) {
    let msg = '';
    try {
      if (a.stars == null) a = fromRepo(await api(`repos/${m[1]}`));
      a.files = readReleases(await api(`repos/${m[1]}/releases?per_page=10`));
      remote.set(m[1], a);
    } catch (e) { msg = e.message; }
    if (hashId() === id) detail(a, msg);
  }
}
function closeDetail() {
  if (opened) history.back();
  else { history.replaceState(null, '', location.pathname + location.search); route(); }
}

// ---------- peristiwa ----------
document.addEventListener('click', (e) => {
  const t = e.target.closest('a,button');
  if (e.target === dlg || t?.hasAttribute('data-close')) return closeDetail();
  if (!t) return;
  if (t.dataset.dl && !t.dataset.dl.startsWith('gh/')) store.set('unduhan', [t.dataset.dl, ...store.get('unduhan', []).filter((x) => x !== t.dataset.dl)].slice(0, 50));
  if ('gh' in t.dataset) searchGitHub();
  if ('cat' in t.dataset) {
    state.cat = t.dataset.cat;
    state.q = $('#q').value = '';
    render();
    $(`[data-cat="${state.cat}"]`).focus();
  }
  const href = t.getAttribute('href') || '';
  if (/^#(?!isi$)./.test(href)) {
    if (dlg.open) { e.preventDefault(); history.replaceState(null, '', href); route(); } else opened = true;
  }
});
dlg.addEventListener('cancel', (e) => { e.preventDefault(); closeDetail(); });
addEventListener('hashchange', route);
$('#q').addEventListener('input', (e) => { state.q = e.target.value.trim(); if (state.apps.length) render(); });
$('#form').addEventListener('submit', (e) => { e.preventDefault(); if (state.q && state.apps.length) searchGitHub(); else $('#q').focus(); });

$('#platform').insertAdjacentHTML('beforeend', Object.entries(OS).map(([k, v]) => `<label><input type="radio" name="os" value="${k}"${k === state.os ? ' checked' : ''}>${v}</label>`).join(''));
$('#platform').addEventListener('change', (e) => {
  state.os = e.target.value;
  store.set('os', state.os);
  if (!state.apps.some((a) => a.cat === state.cat && here(a))) state.cat = '';
  if (state.apps.length) render();
});

const root = document.documentElement;
const dark = () => (root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme:dark)').matches);
const label = () => { $('#theme').textContent = dark() ? 'Mode terang' : 'Mode gelap'; };
$('#theme').addEventListener('click', () => {
  root.dataset.theme = dark() ? 'light' : 'dark';
  try { localStorage.setItem('lapak.tema', root.dataset.theme); } catch {}
  label();
});
matchMedia('(prefers-color-scheme:dark)').addEventListener('change', label);
label();

async function load() {
  try {
    const r = await fetch('catalog.json', { cache: 'no-cache' });
    if (!r.ok) throw new Error('katalog');
    const c = await r.json();
    state.apps = c.apps;
    $('#updated').textContent = `${c.apps.length} aplikasi pilihan. Versi diperiksa ${day(c.updated)}.`;
    render();
    route();
  } catch (e) {
    console.error(e);
    $('#list').innerHTML = '<div class="note"><p>Daftar aplikasi gagal dimuat. Periksa koneksi internetmu.</p><button type="button" class="btn" id="retry">Muat ulang</button></div>';
    $('#retry').onclick = load;
  }
}
load();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
