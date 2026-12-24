"""
Images d'aperçu des partages (1200 × 630 px) pour les articles de la page Actualités → public/data/news/og/.

Quand un article d'actualité est partagé (WhatsApp, Facebook, LinkedIn, X, Telegram), la fonction Cloudflare
functions/[lang]/news/event/index.js écrit le titre, la description et l'image de cet événement dans la page.
L'image est la première image satellite NASA de l'événement si elle existe (news_sat.py), sinon la carte de
localisation faite ici : terres Natural Earth (domaine public), Maroc complet, repère à la couleur du niveau
d'alerte, comme les cartes de la page. Aucun texte dans l'image (le titre est donné à côté par le réseau).

Événements traités : ceux de la page Actualités (séismes au Maroc M ≥ 2,5 sur 7 jours, grands séismes du monde
sur 30 jours, événements GDACS). Les identifiants suivent src/lib/news-feed.ts (m-, w-, g-) ; nom de fichier :
caractères hors [A-Za-z0-9_-] remplacés par « _ » (même règle dans la fonction).

Lancé par data-live.yml après les téléchargements. Sans Pillow, ne fait rien (avertissement, pas d'échec).
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

from common import PUBLIC_DATA, write_json_atomic

OUT = PUBLIC_DATA / "news" / "og"
W, H = 1200, 630
SCALE = 2  # dessin à double taille puis réduction : bords lissés
MOROCCO_MIN_MAG = 2.5  # = DEFAULT_MIN_MAG (src/lib/quake.ts)
ALERT = {"red": "#c92a2a", "orange": "#f76707", "yellow": "#f2c200", "green": "#2f9e44", None: "#1c7ed6"}
SEA, LAND, LAND_EDGE, MA_FILL, MA_EDGE, GRID = "#dbe9f6", "#f4efe3", "#b9ae95", "#fbf6ea", "#8c7a52", "#c6d8ea"


def safe_id(i: str) -> str:
    return re.sub(r"[^A-Za-z0-9_-]", "_", i)


def read(rel: str):
    try:
        return json.loads((PUBLIC_DATA / rel).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None


def svg_rings(d: str) -> list[list[tuple[float, float]]]:
    """Chemin SVG « M x y L x y … Z » (x = lon, y = −lat) → anneaux (lon, lat)."""
    rings, cur = [], []
    for cmd, x, y in re.findall(r"([MLZ])\s*(-?[\d.]+)?\s*(-?[\d.]+)?", d):
        if cmd == "M":
            if len(cur) > 2:
                rings.append(cur)
            cur = [(float(x), -float(y))]
        elif cmd == "L":
            cur.append((float(x), -float(y)))
        elif cmd == "Z" and len(cur) > 2:
            rings.append(cur)
            cur = []
    if len(cur) > 2:
        rings.append(cur)
    return rings


def unwrap(ring: list[tuple[float, float]]) -> list[tuple[float, float]]:
    """Longitudes continues : un anneau qui traverse l'antiméridien ne trace pas un trait à travers la carte."""
    out, off = [ring[0]], 0.0
    for (a, _), (b, lat) in zip(ring, ring[1:]):
        if b - a > 180:
            off -= 360
        elif a - b > 180:
            off += 360
        out.append((b + off, lat))
    return out


def geojson_rings(features) -> list[list[tuple[float, float]]]:
    out = []
    for f in features or []:
        g = f.get("geometry") or {}
        polys = [g["coordinates"]] if g.get("type") == "Polygon" else g.get("coordinates", []) if g.get("type") == "MultiPolygon" else []
        for p in polys:
            for ring in p:
                out.append([(float(a), float(b)) for a, b, *_ in ring])
    return out


def events() -> list[dict]:
    """Événements de la page Actualités : id, lat, lon, couleur, cadrage serré (Maroc) ou large."""
    items = []
    for f in (read("live/7d.geojson") or {}).get("features", []):
        p, c = f.get("properties", {}), f.get("geometry", {}).get("coordinates", [])
        if isinstance(p.get("mag"), (int, float)) and p["mag"] >= MOROCCO_MIN_MAG and len(c) >= 2:
            items.append({"id": f"m-{p['id']}", "lon": c[0], "lat": c[1], "color": ALERT[None], "local": True})
    for f in (read("world/30d.geojson") or {}).get("features", []):
        p, c = f.get("properties", {}), f.get("geometry", {}).get("coordinates", [])
        if len(c) >= 2:
            items.append({"id": f"w-{p['id']}", "lon": c[0], "lat": c[1], "color": ALERT.get(p.get("alert"), ALERT[None]), "local": False})
    for e in (read("news/30d.json") or {}).get("events", []):
        if e.get("lat") is None or e.get("lon") is None:
            continue
        items.append({"id": f"g-{e['id']}", "lon": e["lon"], "lat": e["lat"], "color": ALERT.get(e.get("alert"), ALERT[None]), "local": bool(e.get("morocco"))})
    return items


def draw(ev: dict, land, morocco):
    from PIL import Image, ImageDraw

    w_deg = 12 if ev["local"] else 70
    h_deg = w_deg * H / W
    cx = max(-180 + w_deg / 2, min(180 - w_deg / 2, ev["lon"]))
    cy = max(-85 + h_deg / 2, min(85 - h_deg / 2, ev["lat"]))
    x0, y1 = cx - w_deg / 2, cy + h_deg / 2
    k = W * SCALE / w_deg

    def px(lon: float, lat: float) -> tuple[float, float]:
        return ((lon - x0) * k, (y1 - lat) * k)

    img = Image.new("RGB", (W * SCALE, H * SCALE), SEA)
    d = ImageDraw.Draw(img)
    step = 2 if ev["local"] else 10
    g = int(x0 // step) * step
    while g <= x0 + w_deg:
        d.line([px(g, y1), px(g, y1 - h_deg)], fill=GRID, width=SCALE)
        g += step
    g = int((y1 - h_deg) // step) * step
    while g <= y1:
        d.line([px(x0, g), px(x0 + w_deg, g)], fill=GRID, width=SCALE)
        g += step
    for ring in land:
        lons = [p[0] for p in ring]
        for shift in (-360, 0, 360):
            if min(lons) + shift <= x0 + w_deg and max(lons) + shift >= x0:
                d.polygon([px(a + shift, b) for a, b in ring], fill=LAND, outline=LAND_EDGE, width=SCALE)
    for ring in morocco:
        d.polygon([px(*p) for p in ring], fill=MA_FILL, outline=MA_EDGE, width=2 * SCALE)
    mx, my = px(ev["lon"], ev["lat"])
    r = 16 * SCALE
    halo = Image.new("RGBA", img.size, (0, 0, 0, 0))
    ImageDraw.Draw(halo).ellipse([mx - r * 2.8, my - r * 2.8, mx + r * 2.8, my + r * 2.8], fill=ev["color"] + "40")
    img = Image.alpha_composite(img.convert("RGBA"), halo)
    d = ImageDraw.Draw(img)
    d.ellipse([mx - r, my - r, mx + r, my + r], fill=ev["color"], outline="#ffffff", width=4 * SCALE)
    return img.convert("RGB").resize((W, H), Image.LANCZOS)


def main() -> int:
    try:
        import PIL  # noqa: F401
    except ImportError:
        print("::warning::Pillow absent : pas d'images d'aperçu des partages.")
        return 0
    land_doc = read("sig/world-land.json") or {}
    land = [unwrap(r) for r in svg_rings(land_doc.get("d", ""))]
    morocco = geojson_rings((read("sig/morocco.geojson") or {}).get("features"))
    OUT.mkdir(parents=True, exist_ok=True)
    done = []
    for ev in events():
        name = safe_id(ev["id"])
        if name in done:
            continue
        try:
            draw(ev, land, morocco).save(OUT / f"{name}.png", optimize=True)
            done.append(name)
        except Exception as exc:  # une image ratée n'empêche pas les autres
            print(f"[og] {ev['id']} : {exc}", file=sys.stderr)
    for f in OUT.glob("*.png"):
        if f.stem not in done:
            f.unlink()
    write_json_atomic(OUT / "index.json", {"ids": done})
    print(f"[og] {len(done)} images d'aperçu")
    return 0


if __name__ == "__main__":
    sys.exit(main())
