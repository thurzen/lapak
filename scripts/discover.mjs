// Mencari kandidat aplikasi baru di GitHub, diurutkan dari unduhan terbanyak.
// Jalankan: GITHUB_TOKEN=... node scripts/discover.mjs kandidat.json
import { writeFile } from 'node:fs/promises';
import { readReleases } from '../assets.js';
import { rest, fetchRepos } from './github.mjs';

const TOPICS = `android-app android-application android f-droid fdroid jetpack-compose material-design material-you kotlin-android flutter-app flutter react-native-app
windows windows-app windows-10 windows-11 desktop-app desktop-application desktop electron-app electron tauri tauri-app wpf winui winui3 avalonia winforms uwp qt qt5 qt6 gtk gtk4 pyqt5 pyside6 cross-platform
macos macos-app mac menubar swiftui linux linux-app linux-desktop appimage
game games open-source-game game-engine emulator emulation minecraft-launcher game-launcher puzzle-game roguelike retro-gaming
music-player video-player media-player audio-player podcast radio music youtube youtube-downloader video-editor audio-editor screen-recorder streaming iptv subtitles lyrics tts speech-to-text
image-editor photo-editor gallery image-viewer wallpaper screenshot drawing pixel-art camera ocr 3d-printing cad 3d
file-manager file-sharing file-transfer backup sync torrent-client bittorrent download-manager downloader disk-space cleaner compression
notes note-taking markdown-editor text-editor todo todolist task-manager productivity pomodoro time-tracker calendar office pdf pdf-viewer kanban habit-tracker spreadsheet email-client mind-map
password-manager 2fa authenticator encryption privacy security ad-blocker adblock firewall vpn vpn-client proxy wireguard v2ray clash browser web-browser tor
launcher android-launcher keyboard icon-pack widget customization theme window-manager clipboard clipboard-manager automation remote-desktop terminal terminal-emulator system-monitor hardware-monitoring battery shizuku root adb
ebook-reader epub-reader manga-reader comic-reader rss-reader rss anki language-learning dictionary translation translator education math calculator astronomy music-theory piano
messenger chat matrix-client telegram-client discord-client mastodon mastodon-client reddit-client lemmy twitter-client bilibili
finance budget expense-tracker cryptocurrency-wallet accounting fitness workout health medical nutrition recipes weather weather-app maps navigation gps openstreetmap travel
database-client api-client git-client ide code-editor hex-editor diff mqtt-client ssh-client ftp-client docker-desktop
home-assistant smart-home bluetooth nfc barcode-scanner qrcode alarm-clock clock timer flashlight file-encryption font photo-management
local-ai llm-client chatgpt ai-assistant stable-diffusion ollama`.split(/\s+/);
const WORDS = ['android app', 'desktop app', 'windows utility', 'mac app menu bar', 'open source alternative', 'game remake', 'source port', 'emulator', 'offline android', 'privacy friendly app', 'cross-platform client', 'simple android app'];

const found = new Set();
async function search(q, pages) {
  for (let p = 1; p <= pages; p++) {
    try {
      const d = await rest(`search/repositories?sort=stars&per_page=100&page=${p}&q=${encodeURIComponent(q)}`);
      d.items.forEach((r) => { if (!r.archived && !r.disabled && r.pushed_at > '2024-06') found.add(r.full_name); });
      if (d.items.length < 100) break;
    } catch (e) { console.error(q, e.message); break; }
  }
}
for (const t of new Set(TOPICS)) await search(`topic:${t} stars:>150 pushed:>2024-06-01`, /^(android|windows|macos|linux|desktop|electron|game|flutter|android-app)$/.test(t) ? 6 : 3);
for (const w of WORDS) await search(`${w} in:description stars:>200 pushed:>2024-06-01`, 4);
console.error(found.size, 'repo ditemukan');

const data = await fetchRepos([...found]);
const list = [];
for (const d of data.values()) {
  const files = readReleases(d.releases);
  const p = Object.keys(files);
  if (!p.length) continue;
  // Unduhan dihitung dari berkas pemasangan pada rilis-rilis terakhir.
  const downloads = d.releases.flatMap((r) => r.assets).filter((a) => /\.(apk|exe|msi|msix|msixbundle|dmg|pkg|appimage|deb|rpm|flatpak|zip|7z|tar\.gz|tar\.xz)$/i.test(a.name)).reduce((s, a) => s + a.downloads, 0);
  const date = Object.values(files).map((f) => f.date).sort().pop();
  list.push({ repo: d.repo, desc: d.desc, topics: d.topics, stars: d.stars, fork: d.fork, downloads, date, p });
}
list.sort((a, b) => b.downloads - a.downloads);
await writeFile(process.argv[2], JSON.stringify(list));
console.error(list.length, 'punya berkas siap pasang');
