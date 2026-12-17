// Mengambil data repo dan rilis per 5 repo lewat GraphQL. Kelompok lebih besar membuat GitHub memotong hasilnya.
const token = process.env.GITHUB_TOKEN;
const headers = { accept: 'application/vnd.github+json', 'user-agent': 'lapak-catalog', authorization: `Bearer ${token}` };
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function rest(path) {
  for (let i = 0; ; i++) {
    const r = await fetch(`https://api.github.com/${path}`, { headers });
    if (r.ok) return r.json();
    if (i >= 4 || ![403, 429, 500, 502, 503].includes(r.status)) throw new Error(`${path}: HTTP ${r.status}`);
    const reset = +r.headers.get('x-ratelimit-reset') * 1000 - Date.now();
    await sleep(r.headers.get('x-ratelimit-remaining') === '0' ? Math.min(Math.max(reset, 1000), 70000) : 5000 * (i + 1));
  }
}

const FIELDS = `nameWithOwner description isArchived isFork stargazerCount pushedAt parent{nameWithOwner}
 licenseInfo{spdxId} owner{avatarUrl(size:128)} repositoryTopics(first:12){nodes{topic{name}}}
 releases(first:6,orderBy:{field:CREATED_AT,direction:DESC}){nodes{tagName isPrerelease isDraft publishedAt releaseAssets(first:100){nodes{name size downloadCount downloadUrl}}}}`;

async function gql(repos) {
  const q = repos.map((r, i) => { const [o, n] = r.split('/'); return `r${i}:repository(owner:${JSON.stringify(o)},name:${JSON.stringify(n)}){${FIELDS}}`; }).join('\n');
  let r;
  for (let i = 0; i < 6; i++) {
    r = await fetch('https://api.github.com/graphql', { method: 'POST', headers, body: JSON.stringify({ query: `{${q}}` }), signal: AbortSignal.timeout(60000) }).catch((e) => ({ ok: false, status: e.message, net: true }));
    if (r.net) { await sleep(10000); continue; } // internet putus: tunggu lalu ulangi
    if (r.status !== 403 && r.status !== 429) break;
    await sleep((+r.headers.get('retry-after') || 20 * (i + 1)) * 1000); // dibatasi sementara: tunggu, jangan dibelah
  }
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const d = await r.json();
  if (!d.data) throw new Error(JSON.stringify(d.errors).slice(0, 200));
  // Selain repo yang memang hilang, hasil kosong berarti GitHub memotong jawaban: coba lagi dengan kelompok kecil.
  if (repos.length > 1 && d.errors?.some((e) => e.type !== 'NOT_FOUND')) throw new Error('hasil terpotong');
  return repos.map((_, i) => d.data[`r${i}`]);
}

// Hasil: Map nama repo yang diminta -> data. Repo yang gagal tidak ada di dalam Map.
export async function fetchRepos(repos, size = 5, parallel = 2) {
  const out = new Map();
  const jobs = [];
  for (let i = 0; i < repos.length; i += size) jobs.push(repos.slice(i, i + size));
  let done = 0;
  async function run(b, tries = 0) {
    try {
      (await gql(b)).forEach((d, i) => {
        if (!d) return;
        out.set(b[i], {
          repo: d.nameWithOwner, desc: d.description || '', archived: d.isArchived, fork: d.isFork ? d.parent?.nameWithOwner || '?' : '',
          stars: d.stargazerCount, license: d.licenseInfo?.spdxId && d.licenseInfo.spdxId !== 'NOASSERTION' ? d.licenseInfo.spdxId : '',
          avatar: d.owner.avatarUrl, topics: d.repositoryTopics.nodes.map((t) => t.topic.name),
          releases: d.releases.nodes.map((x) => ({ tag_name: x.tagName, draft: x.isDraft, prerelease: x.isPrerelease, published_at: x.publishedAt,
            assets: x.releaseAssets.nodes.map((a) => ({ name: a.name, size: a.size, downloads: a.downloadCount, browser_download_url: a.downloadUrl })) })),
        });
      });
    } catch (e) {
      // Kelompok yang terlalu berat dibelah dua lalu dicoba lagi.
      if (b.length > 1) { await sleep(1500); const h = b.length >> 1; await run(b.slice(0, h)); await run(b.slice(h)); }
      else if (tries < 2) { await sleep(4000); await run(b, tries + 1); }
      else console.error('GAGAL', b[0], e.message);
    }
  }
  await Promise.all(Array.from({ length: parallel }, async () => { while (jobs.length) { const b = jobs.shift(); await run(b); if ((done += b.length) % 100 < b.length) console.error(done, 'dari', repos.length); } }));
  return out;
}
