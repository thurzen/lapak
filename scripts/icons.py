"""Ambil ikon asli tiap aplikasi dari repo-nya dan simpan sebagai WebP 128px. Butuh `gh` dan Pillow."""
import io, json, re, subprocess, sys
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "icons"


def gh(path, raw=False):
    cmd = ["gh", "api", path]
    if raw:
        cmd += ["-H", "Accept: application/vnd.github.raw"]
    r = subprocess.run(cmd, capture_output=True)
    if r.returncode:
        raise RuntimeError(r.stderr.decode(errors="replace")[:120])
    return r.stdout


def rank(p, size):
    l = p.lower()
    if not l.endswith((".png", ".webp", ".ico")) or size < 900:
        return 0
    if re.search(r"(test|debug|beta|nightly|monochrome|foreground|background|notification|tray|docs/|website|banner)", l):
        return 0
    if re.search(r"fastlane/metadata/android/en-us/images/icon\.png$", l):
        return 100
    if re.search(r"mipmap-xxxhdpi.*/ic_launcher\.(png|webp)$", l):
        return 90
    if re.search(r"mipmap-xxxhdpi.*/ic_launcher_round\.(png|webp)$", l):
        return 80
    n = l.rsplit("/", 1)[-1]
    if re.match(r"(app[-_]?icon|icon|logo)([-_]?(128|256|512|1024)(x\d+)?)?\.png$", n):
        return 60 - l.count("/")
    if re.search(r"(256|512|128)(x\d+)?\.png$", n) and re.search(r"(icon|logo|app)", l):
        return 45 - l.count("/")
    if n.endswith(".ico"):
        return 30 - l.count("/")
    return 0


only = set(sys.argv[1:])
for a in json.loads((ROOT / "scripts/apps.json").read_text("utf8")):
    slug = re.sub(r"[^a-z0-9]+", "-", a["name"].lower()).strip("-")
    if only and slug not in only:
        continue
    if not only and (OUT / f"{slug}.webp").exists():
        continue
    try:
        if a.get("icon"):
            pick = a["icon"]
        else:
            tree = json.loads(gh(f"repos/{a['repo']}/git/trees/HEAD?recursive=1"))["tree"]
            c = sorted(((rank(t["path"], t.get("size", 0)), t["path"]) for t in tree), reverse=True)
            if not c or not c[0][0]:
                print("TANPA IKON", slug)
                continue
            pick = c[0][1]
        im = Image.open(io.BytesIO(gh(f"repos/{a['repo']}/contents/{pick}", True))).convert("RGBA")
        im.thumbnail((128, 128), Image.LANCZOS)
        im.save(OUT / f"{slug}.webp", quality=88)
        print(slug, pick, im.size)
    except Exception as e:
        print("GAGAL", slug, e)
