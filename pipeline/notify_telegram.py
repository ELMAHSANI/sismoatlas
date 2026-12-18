"""
Canal Telegram automatique : annonce les nouveaux séismes (lancé par data-live.yml, toutes les 15 min).

Seuils :
  - Maroc + alentours (CLAUDE.md §4.4, hors Canaries) : M ≥ 4.0  (TELEGRAM_MIN_MAG_LOCAL)
  - monde : M ≥ 6.5                                             (TELEGRAM_MIN_MAG_WORLD)
Seuls les séismes des 6 dernières heures sont annoncés (jamais de rattrapage massif).

Mémoire des séismes déjà annoncés : fichier telegram/posted.json publié sur GitHub Pages avec les données
(aucun commit). Si cette mémoire est illisible (premier lancement, panne), les séismes du moment sont
seulement mémorisés, sans message : on préfère manquer une annonce plutôt qu'en envoyer des dizaines.

Les textes viennent des fichiers de traduction du site (src/i18n/*.json, clés « telegram.* », « place.* »…).

Variables d'environnement :
  TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID   secrets GitHub ; absents = aucun envoi (le script ne fait rien)
  TELEGRAM_STATE_URL                     adresse publique de posted.json (GitHub Pages)
  TELEGRAM_LANGS                         langues du message, par défaut « fr,ar »
Option --dry-run : affiche les messages sans rien envoyer.
"""
from __future__ import annotations

import argparse
import html
import json
import os
import re
import sys
import time
import zoneinfo
from datetime import datetime, timedelta, timezone
from pathlib import Path

import requests

from common import PUBLIC_DATA, ROOT, USER_AGENT, write_json_atomic

# Base de fuseaux du paquet « tzdata » (à jour : Maroc revenu à GMT le 20/09/2026), pas celle du système.
zoneinfo.reset_tzpath(to=())
TZ_MOROCCO = zoneinfo.ZoneInfo("Africa/Casablanca")

SITE_URL = os.environ.get("SITE_URL", "https://sismoatlas.pages.dev").rstrip("/")
MIN_MAG_LOCAL = float(os.environ.get("TELEGRAM_MIN_MAG_LOCAL", "4.0"))
MIN_MAG_WORLD = float(os.environ.get("TELEGRAM_MIN_MAG_WORLD", "6.5"))
MAX_AGE = timedelta(hours=6)
KEEP_DAYS = 31
OUT_DIR = ROOT / "_telegram"  # copié dans le site GitHub Pages par data-live.yml

I18N = {lang: json.loads((ROOT / "src" / "i18n" / f"{lang}.json").read_text(encoding="utf-8")) for lang in ("fr", "ar", "en")}


def t(lang: str, key: str, **params) -> str:
    text = I18N[lang].get(key) or I18N["fr"][key]
    return re.sub(r"\{(\w+)\}", lambda m: str(params.get(m.group(1), m.group(0))), text)


def fmt_mag(mag: float, lang: str) -> str:
    s = f"{mag:.1f}"
    return s if lang == "en" else s.replace(".", ",")


def city_name(c: dict, lang: str) -> str:
    if lang == "ar":
        return c.get("ar") or c.get("fr") or ""
    return c.get(lang) or c.get("fr") or ""


def place_phrase(p: dict, lang: str) -> str:
    """Même règle que placePhrase() dans src/lib/quake.ts."""
    c = p.get("near")
    if not c:
        return p.get("region") or p.get("place") or ""
    city = city_name(c, lang)
    elide = lang == "fr" and re.match(r"[aeiouâàéèêîïôûœAEIOUÂÀÉÈÊÎÏÔÛŒ]", city)
    of_city = t(lang, "place.ofElided" if elide else "place.of", city=city)
    if c["km"] < 5:
        return t(lang, "place.near", ofCity=of_city, city=city)
    return t(lang, "place.far", km=c["km"], dir=t(lang, f"dir.{c['dir']}"), ofCity=of_city, city=city)


def parse_time(iso: str) -> datetime:
    return datetime.fromisoformat(iso.replace("Z", "+00:00"))


def emoji(mag: float) -> str:
    """Échelle de couleurs du site (CLAUDE.md §5.1)."""
    return "🟢" if mag < 3 else "🟡" if mag < 4 else "🟠" if mag < 5 else "🔴" if mag < 6 else "🟣"


def message(p: dict, kind: str, langs: list[str]) -> str:
    mag = p["mag"]
    when = parse_time(p["time"])
    blocks = []
    for lang in langs:
        if kind == "local":
            when_txt = t(lang, "telegram.timeMorocco", time=when.astimezone(TZ_MOROCCO).strftime("%d/%m/%Y %H:%M"))
        else:
            when_txt = t(lang, "telegram.timeUtc", time=when.strftime("%d/%m/%Y %H:%M"))
        lines = [
            f"{emoji(mag)} <b>{html.escape(t(lang, 'telegram.title', mag=fmt_mag(mag, lang)))}</b>",
            "📍 " + html.escape(place_phrase(p, lang)),
            "🕒 " + html.escape(when_txt),
        ]
        if p.get("depth") is not None:
            lines.append("↧ " + html.escape(t(lang, "telegram.depth", km=round(p["depth"]))))
        if kind == "world" and p.get("tsunami"):
            lines.append("🌊 " + html.escape(t(lang, "world.tsunami")))
        link = f"{SITE_URL}/{lang}/?q={requests.utils.quote(p['id'], safe='')}" if kind == "local" else f"{SITE_URL}/{lang}/"
        lines.append(f'🔗 <a href="{link}">{html.escape(t(lang, "telegram.link"))}</a>')
        blocks.append("\n".join(lines))
    blocks.append("<i>" + html.escape(t(langs[0], "footer.disclaimer")) + "</i>")
    return "\n\n".join(blocks)


def candidates(now: datetime) -> list[tuple[dict, str]]:
    out = []
    local = json.loads((PUBLIC_DATA / "live" / "24h.geojson").read_text(encoding="utf-8"))
    for f in local["features"]:
        p = f["properties"]
        if p.get("canaries") or p.get("mag") is None or p["mag"] < MIN_MAG_LOCAL:
            continue
        out.append((p, "local"))
    world = json.loads((PUBLIC_DATA / "world" / "7d.geojson").read_text(encoding="utf-8"))
    for f in world["features"]:
        p = f["properties"]
        if p.get("mag") is None or p["mag"] < MIN_MAG_WORLD:
            continue
        out.append((p, "world"))
    return [(p, k) for p, k in out if now - parse_time(p["time"]) <= MAX_AGE]


def load_state(url: str | None) -> dict | None:
    if not url:
        return None
    try:
        r = requests.get(url, params={"t": int(time.time())}, headers={"User-Agent": USER_AGENT, "Cache-Control": "no-cache"}, timeout=20)
        if r.status_code != 200:
            print(f"Mémoire Telegram absente ({r.status_code}) : initialisation sans envoi.")
            return None
        return r.json().get("posted", {})
    except (requests.RequestException, ValueError) as e:
        print(f"Mémoire Telegram illisible ({e}) : aucun envoi cette fois.")
        return None


def send(token: str, chat_id: str, text: str) -> bool:
    r = requests.post(
        f"https://api.telegram.org/bot{token}/sendMessage",
        json={"chat_id": chat_id, "text": text, "parse_mode": "HTML", "disable_web_page_preview": True},
        timeout=20,
    )
    if not r.ok:
        print(f"::warning::Telegram a refusé le message ({r.status_code}) : {r.text[:200]}")
    return r.ok


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[1])
    ap.add_argument("--dry-run", action="store_true", help="affiche les messages sans les envoyer")
    args = ap.parse_args()

    token = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
    chat_id = os.environ.get("TELEGRAM_CHAT_ID", "").strip()
    if not args.dry_run and not (token and chat_id):
        print("Secrets TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID absents : canal Telegram désactivé.")
        return 0
    langs = [l.strip() for l in os.environ.get("TELEGRAM_LANGS", "fr,ar").split(",") if l.strip() in I18N] or ["fr"]

    now = datetime.now(timezone.utc)
    state = load_state(os.environ.get("TELEGRAM_STATE_URL"))
    first_run = state is None and not args.dry_run
    posted: dict[str, str] = dict(state or {})

    for p, kind in sorted(candidates(now), key=lambda x: x[0]["time"]):
        if p["id"] in posted:
            continue
        if first_run:
            posted[p["id"]] = p["time"]
            continue
        text = message(p, kind, langs)
        if args.dry_run:
            print(text, end="\n\n" + "-" * 40 + "\n\n")
            continue
        if send(token, chat_id, text):
            posted[p["id"]] = p["time"]
            print(f"Annoncé : {p['id']} M{p['mag']}")
            time.sleep(1)

    cutoff = now - timedelta(days=KEEP_DAYS)
    posted = {k: v for k, v in posted.items() if parse_time(v) >= cutoff}
    if not args.dry_run:
        OUT_DIR.mkdir(exist_ok=True)
        write_json_atomic(OUT_DIR / "posted.json", {"updated": now.strftime("%Y-%m-%dT%H:%M:%SZ"), "posted": posted})
    return 0


if __name__ == "__main__":
    sys.exit(main())
