"""
Images satellite des actualités : téléchargées depuis NASA GIBS (service d'images de NASA Worldview) à chaque mise à
jour des données, et servies par le site lui-même (public/data/news/sat/). Ainsi elles s'affichent toujours ;
une image qui n'a pas pu être téléchargée n'est simplement pas listée, et la page ne montre rien à sa place.

- Satellite VIIRS : NOAA-20, puis Suomi NPP si l'image NOAA-20 manque.
- Licence : données des missions NASA libres (CC0 sauf mention contraire), la NASA est citée comme source
  (https://www.earthdata.nasa.gov/learn/use-data/data-use-policy).
- Vues par type (le séisme n'a pas d'image satellite, rien n'y est visible) :
    DR  couleurs naturelles + fausses couleurs M11-I2-I1 (végétation vert vif, sols nus rosés)
    WF  couleurs naturelles + points chauds VIIRS 375 m, puis fausses couleurs (zones brûlées en rouge)
    FL  couleurs naturelles + fausses couleurs (eau au sol bleu foncé)
    TC  couleurs naturelles
    VO  couleurs naturelles + points chauds
- Une image presque vide (zone sans données ce jour-là, image noire) est écartée d'après son poids.
"""
from __future__ import annotations

import math
from datetime import datetime, timedelta, timezone
from pathlib import Path

import requests

WMS = "https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi"
WIDTH = 1024
MIN_BYTES = 30_000  # en dessous : image noire ou presque vide
LAYERS = {
    "true": "VIIRS_{s}_CorrectedReflectance_TrueColor",
    "false": "VIIRS_{s}_CorrectedReflectance_BandsM11-I2-I1",
    "fire": "VIIRS_{s}_CorrectedReflectance_TrueColor,VIIRS_{s}_Thermal_Anomalies_375m_All",
}
SATS = ["NOAA20", "SNPP"]
VIEWS = {
    "DR": [("true", "drTrue"), ("false", "drFalse")],
    "WF": [("fire", "wfFire"), ("false", "wfFalse")],
    "FL": [("true", "flTrue"), ("false", "flFalse")],
    "TC": [("true", "tcTrue")],
    "VO": [("fire", "voFire")],
}


def _clamp(v: float, a: float, b: float) -> float:
    return max(a, min(b, v))


def span_for(e: dict) -> float:
    """Largeur du cadre en degrés de longitude, selon le type (et la surface touchée)."""
    k = 1 / max(0.3, math.cos(math.radians(e.get("lat") or 0)))
    unit = (e.get("unit") or "").lower()
    sev = e.get("severity") or 0
    t = e["type"]
    if t == "DR":
        side = math.sqrt(sev) / 111 * 1.8 if unit == "km2" and sev else 20
        return _clamp(side * k, 8, 60)
    if t == "TC":
        return 24 * k
    if t == "FL":
        return 5 * k
    if t == "WF":
        side = math.sqrt(sev / 100) / 111 * 6 if unit == "ha" and sev else 1.5
        return _clamp(side * k, 0.8, 8)
    if t == "VO":
        return 1.2 * k
    return 10 * k


def box_around(lat: float, lon: float, lon_span: float) -> list[float]:
    """[ouest, sud, est, nord] ; hauteur = 0,6 × largeur, comme les autres images du site."""
    w = _clamp(lon_span, 0.5, 120)
    h = w * 0.6
    cy = _clamp(lat, -85 + h / 2, 85 - h / 2)
    cx = _clamp(lon, -180 + w / 2, 180 - w / 2)
    return [round(cx - w / 2, 2), round(cy - h / 2, 2), round(cx + w / 2, 2), round(cy + h / 2, 2)]


def image_date(e: dict, now: datetime) -> str:
    """Dernier jour de l'événement, mais pas après « hier moins 6 h » (images du jour encore incomplètes)."""
    latest = now - timedelta(days=1, hours=6)
    last = e.get("end") or e.get("modified") or e["start"]
    try:
        d = datetime.fromisoformat(last.replace("Z", "+00:00"))
    except ValueError:
        d = latest
    return min(d, latest).date().isoformat()


def _get_image(session: requests.Session, kind: str, box: list[float], date: str) -> tuple[bytes, str] | None:
    w, s, e, n = box
    height = round(WIDTH * (n - s) / (e - w))
    for sat in SATS:
        params = {
            "SERVICE": "WMS", "REQUEST": "GetMap", "VERSION": "1.1.1", "SRS": "EPSG:4326",
            "LAYERS": LAYERS[kind].format(s=sat), "STYLES": "", "BBOX": f"{w},{s},{e},{n}",
            "WIDTH": WIDTH, "HEIGHT": height, "FORMAT": "image/jpeg", "TIME": date,
        }
        try:
            r = session.get(WMS, params=params, timeout=45)
        except requests.RequestException:
            continue
        if r.ok and r.headers.get("Content-Type", "").startswith("image/jpeg") and len(r.content) >= MIN_BYTES:
            return r.content, sat
    return None


def add_satellite(events: list[dict], out_dir: Path, session: requests.Session, now: datetime | None = None,
                  budget_s: float = 150) -> int:
    """Télécharge les images des événements (sauf séismes) et ajoute à chacun la liste « sat ». Renvoie le nombre d'images."""
    now = now or datetime.now(timezone.utc)
    out_dir.mkdir(parents=True, exist_ok=True)
    keep: set[str] = set()
    t0 = datetime.now(timezone.utc)
    count = 0
    for e in events:
        views = VIEWS.get(e["type"])
        if not views or e.get("lat") is None or e.get("lon") is None:
            continue
        date = image_date(e, now)
        box = box_around(e["lat"], e["lon"], span_for(e))
        sat_list = []
        for kind, cap in views:
            if (datetime.now(timezone.utc) - t0).total_seconds() > budget_s:
                break
            got = _get_image(session, kind, box, date)
            if not got:
                continue
            data, sat = got
            name = f"{e['id']}-{kind}.jpg"
            (out_dir / name).write_bytes(data)
            keep.add(name)
            sat_list.append({"kind": kind, "cap": cap, "date": date, "box": box, "file": f"news/sat/{name}", "sat": sat})
            count += 1
        if sat_list:
            e["sat"] = sat_list
    for f in out_dir.glob("*.jpg"):
        if f.name not in keep:
            f.unlink()
    return count
