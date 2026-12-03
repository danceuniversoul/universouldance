#!/usr/bin/env python3
"""Zostaví web Universoul do priečinka _site/.

Texty, fotky a videá sú v obsah/*.json (upravuje ich Mishka cez Pages CMS),
vzhľad je v sablony/*.html. GitHub Actions spustí tento skript po každej zmene
a výsledok zverejní na GitHub Pages.

Lokálne:  python3 zostav.py  →  potom  python3 -m http.server 8767 -d _site
Fotky nad 2000 px a videá z telefónu (aj MOV, HDR) sa samé zmenšia, ak je
k dispozícii ffmpeg. Výsledky sa pamätajú v .cache/, takže druhé zostavenie je rýchle.
"""
import hashlib, html, json, re, shutil, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "_site"
CACHE = ROOT / ".cache"
STATIC = ["fonty", "style.css", "site.js", "favicon.ico", "apple-touch-icon.png", "CNAME"]
VIDEO_EXT = {".mp4", ".mov", ".m4v"}
IMAGE_EXT = {".jpg", ".jpeg", ".png", ".webp"}
FFMPEG = shutil.which("ffmpeg")
warnings = []


# ---------- obsah ----------

def load_content():
    data = {}
    for f in sorted((ROOT / "obsah").glob("*.json")):
        data[f.stem.replace("-", "_")] = json.loads(f.read_text(encoding="utf-8"))
    return data


# ---------- médiá ----------

def file_hash(p, n=8):
    return hashlib.md5(p.read_bytes()).hexdigest()[:n]

def clean(path):
    """'/img/x.jpg' alebo 'img/x.jpg?v=2' → 'img/x.jpg'"""
    return str(path or "").strip().lstrip("/").split("?")[0]

def ffprobe(p):
    try:
        r = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                            "stream=codec_name,width,height,color_transfer,bit_rate:format=bit_rate",
                            "-of", "json", str(p)], capture_output=True, text=True, check=True)
        j = json.loads(r.stdout)
        s = (j.get("streams") or [{}])[0]
        s["format_bit_rate"] = int(j.get("format", {}).get("bit_rate") or 0)
        return s
    except Exception:
        return {}

def run_ffmpeg(args):
    return subprocess.run([FFMPEG, "-hide_banner", "-loglevel", "error", "-y", *args]).returncode == 0

def web_video(src_rel):
    """Vráti cestu k webovej verzii videa v _site (vždy .mp4) a vyrobí ju, ak treba."""
    src = ROOT / src_rel
    out_rel = str(Path(src_rel).with_suffix(".mp4"))
    dst = OUT / out_rel
    if dst.exists():
        return out_rel
    info = ffprobe(src) if FFMPEG else {}
    w, h = int(info.get("width") or 0), int(info.get("height") or 0)
    hdr = info.get("color_transfer") in ("arib-std-b67", "smpte2084")
    rate = int(info.get("bit_rate") or info.get("format_bit_rate") or 0)
    ok = (src.suffix.lower() == ".mp4" and info.get("codec_name") == "h264" and not hdr
          and max(w, h) <= 1280 and rate <= 2_500_000)
    dst.parent.mkdir(parents=True, exist_ok=True)
    if ok or not FFMPEG:
        if not FFMPEG and not ok and src.suffix.lower() != ".mp4":
            warnings.append(f"{src_rel}: bez ffmpeg sa video nedá prekonvertovať")
        if src.resolve() != dst.resolve():
            shutil.copy2(src, dst)
        return out_rel
    cached = CACHE / f"v-{file_hash(src, 16)}.mp4"
    if not cached.exists():
        print(f"  video → web: {src_rel}")
        CACHE.mkdir(exist_ok=True)
        scale = "scale='if(gt(iw,ih),960,-2)':'if(gt(iw,ih),-2,960)':flags=lanczos"
        tone = ("zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=hable:desat=0,"
                "zscale=t=bt709:m=bt709:r=tv,format=yuv420p,")
        common = ["-an", "-c:v", "libx264", "-preset", "medium", "-crf", "27", "-maxrate", "1500k",
                  "-bufsize", "3000k", "-profile:v", "high", "-pix_fmt", "yuv420p", "-movflags", "+faststart"]
        tmp = cached.with_suffix(".tmp.mp4")
        done = hdr and run_ffmpeg(["-i", str(src), "-vf", tone + scale, *common, str(tmp)])
        if not done and not run_ffmpeg(["-i", str(src), "-vf", scale, *common, str(tmp)]):
            warnings.append(f"{src_rel}: video sa nepodarilo prekonvertovať")
            shutil.copy2(src, dst)
            return out_rel
        tmp.rename(cached)
    shutil.copy2(cached, dst)
    return out_rel

def poster(video_rel):
    """Náhľad videa: rovnomenné .jpg vedľa videa, inak sa vyrobí z 1. sekundy."""
    base = Path(clean(video_rel)).with_suffix("")
    for ext in (".jpg", ".jpeg", ".png"):
        if (ROOT / f"{base}{ext}").exists():
            return media_url(f"{base}{ext}")
    out_rel = f"{base}.jpg"
    dst = OUT / out_rel
    mp4 = OUT / f"{base}.mp4"
    if FFMPEG and mp4.exists() and not dst.exists():
        run_ffmpeg(["-ss", "1", "-i", str(mp4), "-frames:v", "1", "-q:v", "5", str(dst)])
    return f"{out_rel}?v={file_hash(dst)}" if dst.exists() else ""

def web_image(src_rel):
    src = ROOT / src_rel
    dst = OUT / src_rel
    if not FFMPEG or src.suffix.lower() not in (".jpg", ".jpeg") or src.stat().st_size < 900_000:
        return
    info = ffprobe(src)
    if max(int(info.get("width") or 0), int(info.get("height") or 0)) <= 2000:
        return
    cached = CACHE / f"i-{file_hash(src, 16)}.jpg"
    if not cached.exists():
        print(f"  fotka → web: {src_rel}")
        CACHE.mkdir(exist_ok=True)
        tmp = cached.with_suffix(".tmp.jpg")
        if not run_ffmpeg(["-i", str(src), "-vf", "scale='if(gt(iw,ih),2000,-2)':'if(gt(iw,ih),-2,2000)':flags=lanczos",
                           "-q:v", "3", str(tmp)]):
            return
        tmp.rename(cached)
    shutil.copy2(cached, dst)

def media_url(path):
    rel = clean(path)
    if not rel:
        return ""
    if re.match(r"^https?:", rel):
        return rel
    src = ROOT / rel
    if not src.exists():
        warnings.append(f"chýba súbor: {rel}")
        return rel
    if src.suffix.lower() in VIDEO_EXT:
        rel = web_video(rel)
    else:
        dst = OUT / rel
        if not dst.exists():
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src, dst)
            if src.suffix.lower() in IMAGE_EXT:
                web_image(rel)
    built = OUT / rel
    return f"{rel}?v={file_hash(built if built.exists() else src)}"

def is_video(path):
    return Path(clean(path)).suffix.lower() in VIDEO_EXT

def instagram(url):
    m = re.search(r"instagram\.com/(?:[\w.]+/)?(p|reel|tv)/([\w-]+)", str(url or ""))
    return f"https://www.instagram.com/{m.group(1)}/{m.group(2)}/" if m else ""

def paragraphs(text):
    parts = [p.strip() for p in re.split(r"\n\s*\n", str(text or "")) if p.strip()]
    return "".join(f"<p>{html.escape(p).replace(chr(10), '<br>')}</p>" for p in parts)

FILTERS = {
    "url": media_url,
    "poster": poster,
    "video": is_video,
    "ig": instagram,
    "p": paragraphs,       # vracia HTML (už escapované)
    "urlq": lambda s: re.sub(r"[^\w.-]", lambda m: "%%%02X" % ord(m.group()), str(s or "")),
}
RAW = {"p"}


# ---------- šablóny: {{ a.b|filter }}, {% for x in a %}…{% endfor %}, {% if a %}…{% else %}…{% endif %} ----------

TOKEN = re.compile(r"({{.*?}}|{%.*?%})", re.S)

def lookup(expr, ctx):
    expr = expr.strip()
    neg = expr.startswith("not ")
    if neg:
        expr = expr[4:].strip()
    name, *flt = [x.strip() for x in expr.split("|")]
    val = ctx
    for part in name.split("."):
        if isinstance(val, dict):
            val = val.get(part)
        elif isinstance(val, list) and part.isdigit():
            val = val[int(part)] if int(part) < len(val) else None
        else:
            val = None
    raw = False
    for f in flt:
        val = FILTERS[f](val)
        raw = raw or f in RAW or f in ("url", "poster")
    return (not val) if neg else val, raw

def parse(tokens, i=0, end=()):
    nodes = []
    while i < len(tokens):
        t = tokens[i]
        if t.startswith("{%"):
            tag = t[2:-2].strip()
            word = tag.split()[0]
            if word in end:
                return nodes, i, tag
            if word == "for":
                m = re.match(r"for (\w+) in (.+)", tag)
                body, i, _ = parse(tokens, i + 1, ("endfor",))
                nodes.append(("for", m.group(1), m.group(2), body))
            elif word == "if":
                yes, i, stop = parse(tokens, i + 1, ("else", "endif"))
                no = []
                if stop == "else":
                    no, i, _ = parse(tokens, i + 1, ("endif",))
                nodes.append(("if", tag[3:], yes, no))
            else:
                raise SyntaxError(f"neznámy tag: {t}")
        elif t.startswith("{{"):
            nodes.append(("var", t[2:-2]))
        else:
            nodes.append(("text", t))
        i += 1
    return nodes, i, None

def render(nodes, ctx):
    out = []
    for n in nodes:
        if n[0] == "text":
            out.append(n[1])
        elif n[0] == "var":
            val, raw = lookup(n[1], ctx)
            s = "" if val is None or val is False else str(val)
            out.append(s if raw else html.escape(s).replace("&#x27;", "'"))
        elif n[0] == "for":
            items, _ = lookup(n[2], ctx)
            for idx, item in enumerate(items or []):
                out.append(render(n[3], {**ctx, n[1]: item, "loop": {"index": idx + 1, "first": idx == 0}}))
        elif n[0] == "if":
            val, _ = lookup(n[1], ctx)
            out.append(render(n[2] if val else n[3], ctx))
    return "".join(out)


# ---------- zostavenie ----------

def main():
    # _site vždy odznova; prekonvertované videá a fotky sú v .cache, takže je to rýchle
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir()
    for name in STATIC:
        src = ROOT / name
        if src.is_dir():
            shutil.copytree(src, OUT / name, ignore=shutil.ignore_patterns(".DS_Store"))
        elif src.exists():
            shutil.copy2(src, OUT / name)
    # z img/ a video/ sa kopíruje len to, čo stránky naozaj používajú (+ obrázky z CSS)
    for ref in ["img/ikona.png"] + re.findall(r"url\(['\"]?([^'\")]+)", (ROOT / "style.css").read_text(encoding="utf-8")):
        if (ROOT / ref).is_file():
            (OUT / ref).parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(ROOT / ref, OUT / ref)
    # verzie CSS a JS podľa obsahu, aby prehliadače nebrali staré
    ctx = load_content()
    ctx["v"] = {"css": file_hash(ROOT / "style.css"), "js": file_hash(ROOT / "site.js")}
    for tpl in sorted((ROOT / "sablony").glob("*.html")):
        nodes, _, _ = parse(TOKEN.split(tpl.read_text(encoding="utf-8")))
        (OUT / tpl.name).write_text(render(nodes, ctx), encoding="utf-8")
    # kontrola odkazov
    for f in OUT.glob("*.html"):
        for ref in re.findall(r'(?:src|href|poster)="([^"]+)"', f.read_text(encoding="utf-8")):
            if re.match(r"^(https?:|mailto:|data:|#|tel:)", ref):
                continue
            r = ref.split("?")[0].split("#")[0].lstrip("/")
            if r and not (OUT / r).exists():
                warnings.append(f"{f.name}: odkaz na neexistujúci súbor {r}")
    size = sum(p.stat().st_size for p in OUT.rglob("*") if p.is_file()) / 1e6
    print(f"Hotovo: {OUT} ({size:.1f} MB)")
    for w in sorted(set(warnings)):
        print("POZOR:", w)
    return 0

if __name__ == "__main__":
    sys.exit(main())
