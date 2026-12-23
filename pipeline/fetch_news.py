"""
Actualités des catastrophes naturelles → public/data/news/30d.json (lancé avec les données en direct, data-live.yml).

Source unique : GDACS (Global Disaster Alert and Coordination System, Commission européenne JRC et ONU OCHA),
API publique « geteventlist ». Licence : « European Union (CC BY 4.0), reuse is allowed, provided appropriate
credit to GDACS is given » (mention des flux GDACS). Six types d'événements : séismes (EQ), cyclones tropicaux (TC),
inondations (FL), éruptions volcaniques (VO), sécheresses (DR), feux de forêt (WF).

Sélection (30 derniers jours, d'après la date de fin ou de mise à jour de l'événement) :
  - monde : alertes GDACS orange et rouge ;
  - Maroc et alentours : toutes les alertes, vertes comprises, si le Maroc est touché (y compris les provinces du
    Sud, codes MA / EH, CLAUDE.md §4.1) ou si le point de l'événement est dans la boîte de travail (CLAUDE.md §4.4).

Images satellite : voir news_sat.py (NASA GIBS, enregistrées dans public/data/news/sat/ et listées dans « sat »).

GDACS n'est pas un service d'alerte officiel : le site affiche ces données comme information, jamais comme alerte.

Robustesse : si GDACS ne répond pas, le fichier existant est conservé (on ne publie jamais une liste vide par erreur)
et le script se termine avec le code 1.
"""
from __future__ import annotations

import argparse
import re
import sys
import time as _time
from datetime import datetime, timedelta, timezone
from typing import Any

import requests

from common import PUBLIC_DATA, USER_AGENT, in_bbox, iso_utc, rel, write_json_atomic
from news_sat import add_satellite

GDACS_URL = "https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH"
EVENT_TYPES = ["EQ", "TC", "FL", "VO", "DR", "WF"]
WINDOW_DAYS = 30
PAGE_SIZE = 100
MAX_PAGES = 15
MOROCCO_CODES = {"MA", "EH", "MAR", "ESH"}  # le Sahara est affiché comme partie du Maroc
OUT = PUBLIC_DATA / "news" / "30d.json"
ATTRIBUTION = "Données : GDACS (Commission européenne JRC, ONU OCHA), CC BY 4.0. Information indicative, pas une alerte officielle."

session = requests.Session()
session.headers["User-Agent"] = USER_AGENT


class SourceError(RuntimeError):
    pass


def _get(params: dict, retries: int = 3, timeout: int = 60) -> dict:
    last: Exception | None = None
    for attempt in range(retries):
        try:
            r = session.get(GDACS_URL, params=params, timeout=timeout, headers={"Accept": "application/json"})
            if r.status_code == 204:
                return {"features": []}
            r.raise_for_status()
            return r.json()
        except (requests.RequestException, ValueError) as e:
            last = e
            _time.sleep(2 * (attempt + 1))
    raise SourceError(f"{GDACS_URL} : {last}")


def parse_date(value: Any) -> datetime | None:
    """Dates GDACS sans fuseau (« 2026-12-21T00:00:00 ») : UTC."""
    if not value or not isinstance(value, str):
        return None
    try:
        dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def fetch_all(levels: str, start: datetime, end: datetime) -> list[dict]:
    """Tous les événements d'une période, page par page (on s'arrête si une page n'apporte rien de nouveau)."""
    seen: dict[str, dict] = {}
    for page in range(1, MAX_PAGES + 1):
        data = _get({
            "eventlist": ";".join(EVENT_TYPES),
            "alertlevel": levels,
            "fromDate": start.strftime("%Y-%m-%d"),
            "toDate": end.strftime("%Y-%m-%d"),
            "pagesize": PAGE_SIZE,
            "pagenumber": page,
        })
        feats = data.get("features") or []
        new = 0
        for f in feats:
            p = f.get("properties") or {}
            key = f"{p.get('eventtype')}-{p.get('eventid')}"
            if key and key not in seen:
                new += 1
            # on garde l'épisode le plus récent d'un même événement
            if key not in seen or (p.get("episodeid") or 0) > (seen[key]["properties"].get("episodeid") or 0):
                seen[key] = f
        if len(feats) < PAGE_SIZE or new == 0:
            break
    return list(seen.values())


def countries(p: dict) -> list[str]:
    out: list[str] = []
    for c in p.get("affectedcountries") or []:
        code = (c.get("iso2") or "").upper()
        if code == "EH":
            code = "MA"
        if code and code not in out:
            out.append(code)
    return out


def touches_morocco(p: dict, lat: float | None, lon: float | None) -> bool:
    codes = {(c.get("iso2") or "").upper() for c in p.get("affectedcountries") or []}
    codes |= {(c.get("iso3") or "").upper() for c in p.get("affectedcountries") or []}
    codes.add((p.get("iso3") or "").upper())
    if codes & MOROCCO_CODES:
        return True
    return lat is not None and lon is not None and in_bbox(lat, lon)


def event_props(f: dict) -> dict | None:
    p = f.get("properties") or {}
    etype = p.get("eventtype")
    if etype not in EVENT_TYPES:
        return None
    coords = (f.get("geometry") or {}).get("coordinates") or []
    lon, lat = (coords[0], coords[1]) if len(coords) >= 2 and all(isinstance(x, (int, float)) for x in coords[:2]) else (None, None)
    start, end, modified = parse_date(p.get("fromdate")), parse_date(p.get("todate")), parse_date(p.get("datemodified"))
    if not start:
        return None
    alert = (p.get("alertlevel") or "").lower()
    sev = p.get("severitydata") or {}
    severity = sev.get("severity") if isinstance(sev.get("severity"), (int, float)) else None
    unit = (sev.get("severityunit") or "").strip() or None
    depth = None
    if etype == "EQ":
        m = re.search(r"Depth:\s*([\d.]+)\s*km", sev.get("severitytext") or "", re.I)
        depth = float(m.group(1)) if m else None
    report = (p.get("url") or {}).get("report")
    if report and not str(report).startswith("https://www.gdacs.org/"):
        report = None  # on ne relaie que des liens vers GDACS lui-même
    out = {
        "id": f"{etype}-{p.get('eventid')}",
        "type": etype,
        "alert": alert if alert in ("green", "orange", "red") else None,
        # nom du cyclone ou du volcan ; région de la sécheresse (intitulé GDACS, en anglais)
        "name": ((p.get("eventname") or "").strip() or None) if etype in ("TC", "VO", "DR") else None,
        "start": iso_utc(start),
        "end": iso_utc(end) if end else None,
        "modified": iso_utc(modified) if modified else None,
        "current": str(p.get("iscurrent")).lower() == "true",
        "lat": round(lat, 3) if lat is not None else None,
        "lon": round(lon, 3) if lon is not None else None,
        "countries": countries(p),
        "severity": round(severity, 1) if severity is not None else None,
        "unit": unit,
        "depth": depth,
        "morocco": touches_morocco(p, lat, lon),
        "report": report,
    }
    return {k: v for k, v in out.items() if v not in (None, [], "")} | {"morocco": out["morocco"], "current": out["current"]}


def run(satellite: bool = True) -> bool:
    now = datetime.now(timezone.utc)
    start = now - timedelta(days=WINDOW_DAYS)
    try:
        raw = fetch_all("Green;Orange;Red", start, now + timedelta(days=1))
    except SourceError as err:
        print(f"[news] GDACS indisponible : {err} — fichier existant conservé", file=sys.stderr)
        return False
    events = []
    for f in raw:
        e = event_props(f)
        if not e:
            continue
        last = e.get("end") or e.get("modified") or e["start"]
        if last < iso_utc(start):
            continue
        if e.get("alert") in ("orange", "red") or e["morocco"]:
            events.append(e)
    events.sort(key=lambda e: (e.get("end") or e["start"]), reverse=True)
    if satellite:
        try:
            n = add_satellite(events, OUT.parent / "sat", session, now)
            print(f"[news] {n} images satellite NASA → {rel(OUT.parent / 'sat')}")
        except Exception as err:  # les images sont un plus : leur échec ne bloque jamais les actualités
            print(f"[news] images satellite non téléchargées : {err}", file=sys.stderr)
    meta = {
        "generated": iso_utc(now),
        "source": "GDACS",
        "window": f"{WINDOW_DAYS}d",
        "selection": "monde : alertes orange et rouge ; Maroc et alentours : toutes les alertes",
        "count": len(events),
        "attribution": ATTRIBUTION,
    }
    write_json_atomic(OUT, {"metadata": meta, "events": events})
    print(f"[news] {len(events)} événements (sur {len(raw)} reçus de GDACS) → {rel(OUT)}")
    return True


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--no-sat", action="store_true", help="ne pas télécharger les images satellite NASA")
    args = ap.parse_args()
    sys.exit(0 if run(satellite=not args.no_sat) else 1)


if __name__ == "__main__":
    main()
