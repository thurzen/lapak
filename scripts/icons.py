"""Ambil ikon asli aplikasi dari repo-nya dan simpan sebagai WebP 96px.

Jalankan: GITHUB_TOKEN=... python scripts/icons.py [id ...]
Tanpa id, hanya aplikasi yang belum punya ikon yang diambil. Butuh Pillow.
"""
import io, json, os, re, sys, time, urllib.error, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from PIL import Image

Image.MAX_IMAGE_PIXELS = 30_000_000
ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "icons"


def get(url, api=True):
    h = {"User-Agent": "lapak-catalog"}
    if api:
        h["Authorization"] = "Bearer " + os.environ["GITHUB_TOKEN"]
    for i in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=h), timeout=40) as r:
                return r.read(8_000_000)
        except urllib.error.HTTPError as e:
            if e.code not in (403, 429, 502, 503) or i == 3:
                raise
            time.sleep(int(e.headers.get("retry-after") or 15 * (i + 1)))


def rank(p, size):
    l = p.lower()
    if not l.endswith((".png", ".webp", ".ico", ".icns")) or not 700 < size < 4_000_000:
        return 0
    if re.search(r"(test|debug|beta|nightly|canary|monochrome|foreground|background|notification|tray|docs?/|website|banner|example|sample|third.?party|vendor|node_modules|plugins?/|disabled|dark|white|symbolic|screenshot)", l):
        return 0
    if re.search(r"metadata/(android/)?en-us/images/icon\.png$", l):
        return 100
    if re.search(r"mipmap-xxxhdpi.*/ic_launcher\.(png|webp)$", l):
        return 90
    if re.search(r"mipmap-xxxhdpi.*/ic_launcher_round\.(png|webp)$", l):
        return 85
    if re.search(r"mipmap-xx?hdpi.*/ic_launcher\.(png|webp)$", l):
        return 80
    n = l.rsplit("/", 1)[-1]
    d = min(l.count("/"), 9)
    if re.search(r"appicon\.appiconset/.*(128|256|512|1024)", l):
        return 70 - d
    if re.match(r"(app[-_]?icon|icon|logo)([-_@]?(128|256|512|1024)(x\d+)?)?(@2x)?\.(png|webp|icns)$", n):
        return 60 - d
    if re.search(r"(256|512|128)(x\d+)?(@2x)?\.png$", n) and re.search(r"(icon|logo|app)", l):
        return 45 - d
    if n.endswith((".ico", ".icns")):
        return 30 - d + (6 if re.search(r"(icon|logo|app|main)", n) else 0)
    if re.search(r"(icon|logo)[^/]*\.png$", n):
        return 15 - d
    return 0


def slug(a):
    return re.sub(r"[^a-z0-9]+", "-", a["name"].lower().replace("++", "pp")).strip("-")


def save(data, f):
    im = Image.open(io.BytesIO(data))
    if im.format == "ICO":
        im.size = max(im.info["sizes"])
    im = im.convert("RGBA")
    if max(im.size) < 40 or not 0.75 < im.width / im.height < 1.34:
        raise ValueError(f"ukuran tidak cocok {im.size}")
    im.thumbnail((96, 96), Image.LANCZOS)
    im.save(f, quality=82)


def work(a):
    s = slug(a)
    f = OUT / f"{s}.webp"
    try:
        if a.get("icon"):
            picks = [a["icon"]]
        else:
            name = re.sub(r"[^a-z0-9]", "", a["name"].lower())
            tree = json.loads(get(f"https://api.github.com/repos/{a['repo']}/git/trees/HEAD?recursive=1"))["tree"]
            c = []
            for t in tree:
                r = rank(t["path"], t.get("size", 0))
                stem = re.sub(r"[^a-z0-9]", "", t["path"].lower().rsplit("/", 1)[-1].rsplit(".", 1)[0])
                if t["path"].lower().endswith((".png", ".ico", ".icns")) and len(name) > 2 and stem in (name, name + "256", name + "512", name + "128") and t.get("size", 0) > 700:
                    r = max(r, 62 - min(t["path"].count("/"), 9))
                if r:
                    c.append((r, t["path"]))
            picks = [p for _, p in sorted(c, reverse=True)[:4]]
        for p in picks:
            try:
                save(get(f"https://raw.githubusercontent.com/{a['repo']}/HEAD/{urllib.parse.quote(p)}", False), f)
                return f"ok {s} {p}"
            except Exception:
                continue
        # Logo organisasi masih mewakili aplikasinya; foto profil perorangan tidak dipakai.
        o = json.loads(get("https://api.github.com/users/" + a["repo"].split("/")[0]))
        if o["type"] == "Organization":
            save(get(o["avatar_url"] + "&s=128", False), f)
            return f"org {s}"
        return f"TANPA {s}"
    except Exception as e:
        return f"GAGAL {s} {e}"


if __name__ == "__main__":
    only = set(sys.argv[1:])
    apps = [a for a in json.loads((ROOT / "scripts/apps.json").read_text("utf8")) if not a.get("noicon") and (slug(a) in only if only else not (OUT / f"{slug(a)}.webp").exists())]
    with ThreadPoolExecutor(8) as ex:
        res = list(ex.map(work, apps))
    for r in res:
        if not r.startswith("ok"):
            print(r)
    print(len(res), "diproses,", sum(r.startswith(("ok", "org")) for r in res), "dapat ikon")
