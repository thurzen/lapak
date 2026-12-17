import { readReleases } from './assets.js';

const $ = (s, r = document) => r.querySelector(s);
const CATS = {
  video: 'Video', musik: 'Musik & suara', foto: 'Foto & desain', berkas: 'Berkas & unduhan', kantor: 'Kantor & dokumen', catatan: 'Catatan & tugas',
  aman: 'Sandi & privasi', internet: 'Browser & jaringan', chat: 'Chat & media sosial', alat: 'Perawatan perangkat', tampilan: 'Tampilan & kontrol',
  baca: 'Baca & berita', belajar: 'Belajar & sains', harian: 'Kesehatan & harian', game: 'Game', emulator: 'Emulator & alat game', ai: 'AI', kode: 'Untuk programmer',
};
const PAGE = 30;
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
const count = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1).replace('.', ',').replace(',0', '') + ' juta' : n >= 1e3 ? Math.round(n / 1e3) + ' ribu' : String(n));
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
    if (/arm64|aarch64|apple|silicon|[-_.]arm[-_.]/.test(n)) return 'Untuk Mac dengan chip Apple (M1 ke atas). Versi Intel, jika tersedia, ada di berkas lain.';
    if (/x64|x86_64|intel/.test(n)) return 'Untuk Mac dengan prosesor Intel.';
  }
  if (p === 'android' && window.LapakHP) return '';
  if (p === 'android') {
    if (/arm64/.test(n)) return 'Untuk HP 64-bit, yaitu hampir semua HP beberapa tahun terakhir. Setelah terunduh, buka berkasnya dan izinkan pemasangan.';
    return 'Setelah terunduh, buka berkasnya. Android akan meminta izin memasang aplikasi dari browser.';
  }
  if (/\.(zip|7z|tar\.gz|tar\.xz)$/.test(n)) return 'Berupa arsip. Ekstrak dulu, lalu jalankan aplikasinya dari dalam folder.';
  return '';
}

// ---------- keadaan ----------
const state = { apps: [], show: PAGE, view: '', os: store.get('os', null) || guessOS(), cat: '', q: '', gh: null };
const remote = new Map();
const here = (a) => a.files?.[state.os];

// ---------- tampilan ----------
// Di aplikasi Android (lihat folder android), hp berisi jembatan ke pemasang dan versi yang benar-benar terpasang.
// Di browser, Lapak hanya tahu versi yang pernah diunduh lewat Lapak di perangkat ini.
const hp = window.LapakHP;
const jobs = new Map(); // id -> persen unduhan, atau 'pasang'
let installed = {};
const refresh = () => { if (hp) installed = JSON.parse(hp.status()); };
refresh();
const had = (a) => {
  if (hp && state.os === 'android') return a.id in installed && here(a) ? { os: 'android', v: installed[a.id] || here(a).version } : null;
  const h = store.get('punya', {})[a.id]; return h && h.os === state.os ? h : null; };
const isNew = (a) => { const h = had(a); return !!h && !!here(a) && h.v !== here(a).version; };
const track = (a, p, v) => `data-dl="${esc(a.id)}" data-os="${p}" data-v="${esc(v)}"`;
const dl = (a, rest = '') => {
  const f = here(a);
  const x = f.list[0];
  if (hp && state.os === 'android') {
    if (jobs.has(a.id)) {
      const p = jobs.get(a.id);
      return p === 'pasang' ? '<button type="button" class="btn" disabled>Memasang…</button>' : `<button type="button" class="btn alt" data-batal="${esc(a.id)}" aria-label="Batalkan unduhan ${esc(a.name)}">Batal ${p}%</button>`;
    }
    if (a.id in installed && !isNew(a)) return `<button type="button" class="btn alt" data-buka="${esc(a.id)}" aria-label="Buka ${esc(a.name)}">Buka</button>`;
  }
  const verb = isNew(a) ? 'Perbarui' : hp && state.os === 'android' ? 'Pasang' : 'Unduh';
  return `<a class="btn" href="${safe(x.url)}" ${track(a, state.os, f.version)} aria-label="${verb} ${esc(a.name)}, ${size(x.size)}">${verb}${rest}</a>`;
};
const row = (a) => `<li class="row">${icon(a)}<div><h3><a href="#${esc(a.id)}">${esc(a.name)}</a></h3><p>${esc(a.short)}</p></div>${dl(a)}</li>`;
const block = (title, list, sub = '', after = '') => (list.length ? `<section><h2>${title}</h2>${sub && `<p>${sub}</p>`}<ul class="rows">${list.map(row).join('')}</ul>${after}</section>` : '');
// Daftar panjang dibuka bertahap supaya halaman tetap ringan.
const paged = (title, list) => block(title, list.slice(0, state.show), `${list.length} aplikasi untuk ${OS[state.os]}, dari unduhan terbanyak.`,
  list.length > state.show ? `<button type="button" class="btn alt" data-more>Tampilkan ${Math.min(PAGE, list.length - state.show)} lagi</button>` : '');

function recommend(pool, skip) {
  const got = Object.keys(store.get('punya', {})).reverse();
  const last = state.apps.find((a) => a.id === got.find((x) => !x.startsWith('gh/')));
  const rest = pool.filter((a) => !got.includes(a.id) && a !== skip);
  if (last) {
    const same = rest.filter((a) => a.cat === last.cat).slice(0, 6);
    if (same.length) return block('Cocok buat kamu', same, `Karena kamu mengunduh ${esc(last.name)}.`);
  }
  // Belum ada riwayat: aplikasi dengan unduhan terbanyak dari kategori yang berbeda-beda.
  const seen = new Set();
  const top = rest.filter((a) => a.cat !== 'kode').filter((a) => !seen.has(a.cat) && seen.add(a.cat)).slice(0, 6);
  return block('Mulai dari sini', top, 'Paling banyak diunduh di kategorinya masing-masing.');
}

function feature(pool) {
  const picks = pool.filter((a) => a.pick);
  const from = picks.length ? picks : pool;
  return from[Math.floor(Date.now() / 864e5) % from.length];
}

function render() {
  const pool = state.apps.filter(here);
  $('#cats').innerHTML = [['', 'Semua'], ...Object.entries(CATS).filter(([k]) => pool.some((a) => a.cat === k))]
    .map(([k, v]) => `<button type="button" data-cat="${k}" aria-pressed="${!state.q && !state.view && state.cat === k}">${esc(v)}</button>`).join('')
    + `<a href="#pembuat"${!state.q && state.view ? ' aria-current="page"' : ''}>Pembuat aplikasi</a>`;
  const nav = $('#cats');
  const cur = nav.querySelector('[aria-pressed=true],[aria-current]');
  nav.scrollLeft = cur ? cur.offsetLeft - nav.offsetLeft - 16 : 0;

  let h = '';
  const who = state.q.match(/^(?:@|(?:https?:\/\/)?github\.com\/)([a-z\d-]{1,39})\/?$/i);
  if (who) {
    h = `<div class="note"><p>Lihat semua aplikasi buatan ${esc(who[1])} yang siap diunduh.</p><a class="btn" href="#u/${esc(who[1])}">Buka halaman ${esc(who[1])}</a></div>`;
  } else if (state.q) {
    const words = state.q.toLowerCase().split(/\s+/).filter(Boolean);
    const hit = pool.map((a) => {
      const name = a.name.toLowerCase();
      const all = `${name} ${a.short} ${a.long} ${CATS[a.cat]} ${a.repo}`.toLowerCase();
      return { a, s: words.every((w) => all.includes(w)) ? (words.every((w) => name.includes(w)) ? 2 : 1) : 0 };
    }).filter((x) => x.s).sort((x, y) => y.s - x.s).map((x) => x.a);
    h = hit.length ? paged(`Hasil untuk “${esc(state.q)}”`, hit) : `<p class="note">Belum ada “${esc(state.q)}” untuk ${OS[state.os]} di daftar pilihan Lapak.</p>`;
    h += `<div class="more" aria-live="polite">${ghBlock()}</div>`;
  } else if (state.view === 'pembuat') {
    h = makers();
  } else if (state.view) {
    h = maker(state.view.slice(2));
  } else if (state.cat) {
    h = paged(esc(CATS[state.cat]), pool.filter((a) => a.cat === state.cat));
  } else {
    const f = feature(pool);
    h = `<article class="feat">${icon(f)}<div><h2>Pilihan hari ini</h2><h3><a href="#${esc(f.id)}">${esc(f.name)}</a></h3></div><div class="body"><p class="long">${esc(f.long)}</p>${dl(f, ` (${size(here(f).list[0].size)})`)}</div></article>`;
    h = block('Ada versi baru', pool.filter(isNew), hp ? 'Versi yang terpasang di HP-mu sudah lama.' : 'Dibandingkan dengan yang terakhir kamu unduh lewat Lapak.') + h;
    h += recommend(pool, f);
    for (const [k, v] of Object.entries(CATS)) {
      const l = pool.filter((a) => a.cat === k);
      h += block(esc(v), l.slice(0, 6), '', l.length > 6 ? `<button type="button" class="btn alt" data-cat="${k}" data-top>Lihat semua ${l.length} aplikasi ${esc(v.toLowerCase().replace(/^ai$/, 'AI'))}</button>` : '');
    }
  }
  if (!hp && !isApple && state.os === 'android' && !state.q && !state.view && !state.cat && state.apps.some((a) => a.id === 'lapak')) h = '<p class="app"><a href="#lapak">Pasang aplikasi Lapak</a> supaya bisa memasang dan memperbarui aplikasi langsung dari HP.</p>' + h;
  if (isApple) h = '<p class="note">iPhone dan iPad tidak bisa memasang aplikasi dari GitHub. Kamu tetap bisa melihat daftar untuk perangkat lain.</p>' + h;
  $('#list').innerHTML = h;
}

// ---------- pembuat ----------
const devs = new Map(); // nama -> { state, todo, apps, checked, msg }
const follows = () => store.get('ikuti', []);
const LOT = 10; // repo yang diperiksa sekali jalan; GitHub membatasi 60 permintaan per jam tanpa akun

function makers() {
  const f = follows();
  return `<section><h2>Cari pembuat aplikasi</h2><p>Masukkan nama pengguna GitHub untuk melihat semua aplikasi buatannya.</p>
<form id="who"><label for="user">Nama pengguna GitHub</label><div class="field"><input id="user" type="text" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="contoh: localsend"><button type="submit">Buka</button></div></form></section>
<section><h2>Yang kamu ikuti</h2>${f.length ? `<ul class="people">${f.map((n) => `<li><a href="#u/${esc(n)}">${esc(n)}</a></li>`).join('')}</ul>` : '<p>Belum ada. Buka halaman seorang pembuat, lalu pilih Ikuti.</p>'}</section>`;
}
function maker(name) {
  const d = devs.get(name.toLowerCase());
  const on = follows().some((n) => n.toLowerCase() === name.toLowerCase());
  const head = `<div class="maker"><img class="ico" src="https://github.com/${esc(name)}.png?size=128" alt="" width="128" height="128"><div><h2>${esc(d?.name || name)}</h2><p><a href="https://github.com/${esc(name)}" target="_blank" rel="noopener">Profil GitHub</a></p></div><button type="button" class="btn alt" data-follow="${esc(d?.name || name)}" aria-pressed="${on}">${on ? 'Berhenti ikuti' : 'Ikuti'}</button></div>`;
  if (!d || (d.state === 'load' && !d.apps.length)) return head + '<p class="note" role="status">Memeriksa aplikasi buatannya di GitHub…</p>';
  const fit = d.apps.filter(here);
  const other = d.apps.filter((a) => !here(a));
  let h = head + block('Aplikasi buatannya', fit, `${fit.length} aplikasi untuk ${OS[state.os]}.`);
  if (other.length) h += `<section><h2>Untuk perangkat lain</h2><ul class="rows">${other.map((a) => `<li class="row">${icon(a)}<div><h3><a href="#${esc(a.id)}">${esc(a.name)}</a></h3><p class="clip">${esc(a.short)}</p><p>${Object.keys(a.files).map((p) => OS[p]).join(', ')}</p></div></li>`).join('')}</ul></section>`;
  if (d.msg) h += `<div class="note"><p>${esc(d.msg)}</p><button type="button" class="btn" data-scan>Coba lagi</button></div>`;
  else if (d.state === 'load') h += '<p class="note" role="status">Memeriksa repo berikutnya…</p>';
  else if (d.todo.length) h += `<div class="note"><p>${d.todo.length} repo lain belum diperiksa.</p><button type="button" class="btn alt" data-scan>Periksa ${Math.min(LOT, d.todo.length)} lagi</button></div>`;
  else if (!d.apps.length) h += '<p class="note">Belum ada aplikasi siap pasang dari pembuat ini.</p>';
  return h;
}
async function scan(name) {
  const key = name.toLowerCase();
  let d = devs.get(key);
  if (d?.state === 'load') return;
  if (!d) devs.set(key, (d = { name, apps: [], todo: null }));
  d.state = 'load'; d.msg = '';
  const draw = () => { if (state.view.toLowerCase() === 'u/' + key) render(); };
  draw();
  try {
    if (!d.todo) {
      const repos = await api(`users/${encodeURIComponent(name)}/repos?per_page=100&sort=pushed`);
      if (repos[0]) d.name = repos[0].owner.login;
      // Yang sudah ada di katalog tidak perlu diperiksa lagi ke GitHub.
      d.apps = state.apps.filter((a) => a.repo.split('/')[0].toLowerCase() === key);
      const known = new Set(d.apps.map((a) => a.repo.toLowerCase()));
      d.todo = repos.filter((x) => !x.fork && !known.has(x.full_name.toLowerCase())).sort((a, b) => b.stargazers_count - a.stargazers_count);
      draw();
    }
    const lot = d.todo.slice(0, LOT);
    const got = await Promise.allSettled(lot.map(async (x) => {
      const a = remote.get(x.full_name)?.files ? remote.get(x.full_name) : fromRepo(x);
      a.files ||= readReleases(await api(`repos/${x.full_name}/releases?per_page=10`));
      remote.set(x.full_name, a);
      return a;
    }));
    const bad = new Set(lot.filter((_, i) => got[i].status === 'rejected'));
    d.todo = d.todo.filter((x) => !lot.includes(x) || bad.has(x));
    d.apps.push(...got.filter((g) => g.value && Object.keys(g.value.files).length).map((g) => g.value));
    d.msg = got.find((g) => g.reason)?.reason.message || '';
  } catch (e) { d.msg = e.message; }
  d.state = 'ok';
  draw();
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
  if (r.status === 404) throw new Error('Tidak ditemukan di GitHub. Periksa lagi namanya.');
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
let shown = null;
function detail(a, status) {
  shown = status ? null : a;
  const f = here(a);
  let get;
  if (status) get = `<p role="status">${esc(status)}</p>`;
  else if (f) {
    const x = f.list[0];
    const h = hint(x.name, state.os);
    const h0 = had(a);
    get = `${isNew(a) ? `<p>${hp ? 'Terpasang' : 'Terakhir kamu unduh'} versi ${esc(ver(h0.v))}. Sekarang ada versi ${esc(ver(f.version))}.</p>` : ''}${dl(a, ` untuk ${OS[state.os]} (${size(x.size)})`)}<p>${esc(x.name)}</p>${h && `<p>${h}</p>`}`;
  } else if (Object.keys(a.files || {}).length) get = `<p>Tidak ada versi ${OS[state.os]}. Versi untuk perangkat lain ada di bawah.</p>`;
  else get = '<p>Pembuatnya tidak menyediakan berkas siap pasang di GitHub.</p>';
  const others = Object.entries(a.files || {}).map(([p, v]) => [p, p === state.os ? v.list.slice(1) : v.list]).filter(([, l]) => l.length);
  const info = [['Versi', f && ver(f.version)], ['Dirilis', f && day(f.date)], ['Diunduh', a.dl && `${count(a.dl)} kali (6 rilis terakhir)`], ['Bintang', a.stars?.toLocaleString('id-ID')], ['Lisensi', a.license]].filter(([, v]) => v);
  const like = a.outside ? [] : state.apps.filter((b) => b.cat === a.cat && b !== a && here(b)).slice(0, 3);
  const link = `https://github.com/${esc(a.repo)}`;
  dlg.innerHTML = `<div class="in"><div class="dh">${icon(a)}<div><h2 id="dt">${esc(a.name)}</h2><p>oleh <a href="#u/${esc(a.repo.split('/')[0])}">${esc(a.repo.split('/')[0])}</a></p></div><button type="button" class="quiet" data-close>Tutup</button></div>
<p class="long">${esc(a.long || a.short)}</p><div class="get">${get}</div>
${a.outside ? '<p class="warn">Aplikasi ini tidak ada di daftar pilihan Lapak. Pastikan kamu percaya pada pembuatnya sebelum memasang.</p>' : ''}
${a.archived ? '<p class="warn">Pembuatnya sudah berhenti mengembangkan aplikasi ini.</p>' : ''}
<dl>${info.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
${others.length ? `<details><summary>Berkas lain</summary>${others.map(([p, l]) => `<h3>${OS[p]}</h3><ul>${l.map((x) => `<li><a href="${safe(x.url)}" ${track(a, p, a.files[p].version)}><span>${esc(x.name)}</span><span>${size(x.size)}</span></a></li>`).join('')}</ul>`).join('')}</details>` : ''}
<p class="links"><a href="${link}" target="_blank" rel="noopener">Halaman GitHub</a><a href="${link}/releases" target="_blank" rel="noopener">Semua versi</a></p>
${block('Mirip dengan ini', like)}</div>`;
}
let opened = false; // true bila detail dibuka dari dalam Lapak, supaya Tutup = tombol Kembali
async function route() {
  const id = hashId();
  const view = /^(pembuat|u\/[a-z\d-]{1,39})$/i.test(id) ? id : '';
  if (view || !id) {
    if (view !== state.view) {
      state.view = view;
      if (view) { state.q = $('#q').value = ''; state.cat = ''; }
      render();
      if (view) $('#cats').scrollIntoView();
    }
    if (view.startsWith('u/') && !devs.has(view.slice(2).toLowerCase())) scan(view.slice(2));
  }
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

// ---------- kabar dari aplikasi Android ----------
window.lapakKabar = (id, what, info) => {
  const b = document.querySelectorAll(`[data-batal="${CSS.escape(id)}"]`);
  if (what === 'unduh' && b.length) { jobs.set(id, info); b.forEach((x) => { x.textContent = `Batal ${info}%`; }); return; }
  if (what === 'unduh') jobs.set(id, info); else if (what === 'pasang') jobs.set(id, what); else if (id) jobs.delete(id);
  const before = JSON.stringify(installed);
  refresh();
  if (what === 'segar' && before === JSON.stringify(installed)) return;
  if (!state.apps.length) return;
  render();
  if (dlg.open && shown) { const y = dlg.scrollTop; detail(shown); dlg.scrollTop = y; }
};

// ---------- peristiwa ----------
document.addEventListener('click', (e) => {
  const t = e.target.closest('a,button');
  if (e.target === dlg || t?.hasAttribute('data-close')) return closeDetail();
  if (!t) return;
  if (t.dataset.dl) {
    const { dl: id, os, v } = t.dataset;
    const all = store.get('punya', {});
    delete all[id]; // ditulis ulang di akhir supaya yang terakhir diunduh selalu paling belakang
    store.set('punya', { ...all, [id]: { os, v } });
    if (hp) {
      e.preventDefault();
      const name = decodeURIComponent(t.href.split('/').pop());
      if (os === 'android' && /\.apk$/i.test(name)) hp.pasang(id, t.href, name, v); else hp.simpan(t.href, name);
    }
  }
  if (t.dataset.batal) hp.batal(t.dataset.batal);
  if (t.dataset.buka) hp.buka(t.dataset.buka);
  if ('gh' in t.dataset) searchGitHub();
  if ('scan' in t.dataset) scan(state.view.slice(2));
  if ('follow' in t.dataset) {
    const n = t.dataset.follow;
    const rest = follows().filter((x) => x.toLowerCase() !== n.toLowerCase());
    store.set('ikuti', rest.length < follows().length ? rest : [...rest, n]);
    render();
    $('[data-follow]').focus();
  }
  if ('more' in t.dataset) {
    const n = state.show;
    state.show += PAGE;
    render();
    document.querySelectorAll('#list section:first-child .row h3 a')[n]?.focus({ preventScroll: true });
  }
  if ('cat' in t.dataset) {
    state.cat = t.dataset.cat;
    state.show = PAGE;
    if (state.view) { state.view = ''; history.pushState(null, '', location.pathname + location.search); }
    state.q = $('#q').value = '';
    render();
    $(`#cats [data-cat="${state.cat}"]`).focus({ preventScroll: true });
    if ('top' in t.dataset) $('#cats').scrollIntoView();
  }
  const href = t.getAttribute('href') || '';
  if (/^#(?!isi$)./.test(href)) {
    if (dlg.open) { e.preventDefault(); history.replaceState(null, '', href); route(); } else opened = !/^#(pembuat|u\/)/.test(href);
  }
});
// Ikon yang belum tersimpan saat luring: sembunyikan daripada tampil rusak.
document.addEventListener('error', (e) => { if (e.target.matches?.('img.ico')) e.target.style.visibility = 'hidden'; }, true);
dlg.addEventListener('cancel', (e) => { e.preventDefault(); closeDetail(); });
addEventListener('hashchange', route);
$('#q').addEventListener('input', (e) => { state.q = e.target.value.trim(); state.show = PAGE; if (state.apps.length) render(); });
document.addEventListener('submit', (e) => {
  if (e.target.id !== 'who') return;
  e.preventDefault();
  const n = $('#user').value.trim().replace(/^@|^(https?:\/\/)?github\.com\//gi, '').split('/')[0];
  if (/^[a-z\d-]{1,39}$/i.test(n)) location.hash = 'u/' + n; else $('#user').focus();
});
$('#form').addEventListener('submit', (e) => { e.preventDefault(); const go = $('#list .note a.btn[href^="#u/"]');
  if (go) go.click(); else if (state.q && state.apps.length) searchGitHub(); else $('#q').focus(); });

$('#platform').insertAdjacentHTML('beforeend', Object.entries(OS).map(([k, v]) => `<label><input type="radio" name="os" value="${k}"${k === state.os ? ' checked' : ''}>${v}</label>`).join(''));
$('#platform').addEventListener('change', (e) => {
  state.os = e.target.value;
  state.show = PAGE;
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

// Kebalikan dari bentuk ringkas yang ditulis scripts/update.mjs
function unpack({ f, ...a }) {
  const files = {};
  for (const [p, [version, date, list]] of Object.entries(f)) {
    files[p] = { version, date, list: list.map(([name, size]) => ({ name, size, url: `https://github.com/${a.repo}/releases/download/${encodeURIComponent(version)}/${encodeURIComponent(name)}` })) };
  }
  return { ...a, icon: a.icon ? `icons/${a.id}.webp` : '', files };
}
// Aplikasi Android menampilkan katalog simpanan dulu, lalu menggantinya bila ada yang lebih baru.
async function fresh(old) {
  try {
    const c = await (await fetch('catalog.json?baru')).json();
    if (!(c.updated > old)) return;
    state.apps = c.apps.map(unpack);
    $('#updated').textContent = `${c.apps.length} aplikasi pilihan. Versi diperiksa ${day(c.updated)}.`;
    render();
  } catch {
    // luring: katalog simpanan tetap dipakai
  }
}
async function load() {
  try {
    const r = await fetch('catalog.json', { cache: 'no-cache' });
    if (!r.ok) throw new Error('katalog');
    const c = await r.json();
    state.apps = c.apps.map(unpack);
    $('#updated').textContent = `${c.apps.length} aplikasi pilihan. Versi diperiksa ${day(c.updated)}.`;
    render();
    route();
    if (hp) fresh(c.updated);
  } catch (e) {
    console.error(e);
    $('#list').innerHTML = '<div class="note"><p>Daftar aplikasi gagal dimuat. Periksa koneksi internetmu.</p><button type="button" class="btn" id="retry">Muat ulang</button></div>';
    $('#retry').onclick = load;
  }
}
load();
if (!hp && 'serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
