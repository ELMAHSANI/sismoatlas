/**
 * Liste unique des événements de la page « Actualités » (séismes au Maroc, grands séismes, alertes GDACS).
 * Module sans dépendance au navigateur : utilisé par la page, les articles et la fonction Cloudflare qui écrit
 * l'aperçu des partages (functions/[lang]/news/event/index.ts).
 */
import { DEFAULT_MIN_MAG, formatMag, quakePlace, type Lang, type Quake, type T } from './quake';
import { countryCode, countryName, type WorldQuake } from './world';
import { severityText, titleText, type NewsEvent, type NewsType } from './news';

export type FeedKind = 'morocco' | 'world' | 'gdacs' | 'editorial';
type Level = 'green' | 'yellow' | 'orange' | 'red';

export interface FeedItem {
  id: string;
  kind: FeedKind;
  type: NewsType | 'ED'; // ED : article de la rédaction mis à la une
  time: string; // instant de l'événement, ou dernière mise à jour pour un événement qui dure
  title: string;
  detail: string;
  alert?: Level;
  link?: string;
  source: string;
  local?: boolean; // concerne le Maroc et ses alentours
  /** Article de la rédaction : adresse de sa page et fin de sa mise en avant (ISO). */
  href?: string;
  until?: string;
  lat?: number;
  lon?: number;
  /** Données d'origine, pour la page d'article */
  src: { gdacs?: NewsEvent; live?: Quake; world?: WorldQuake };
}

/** Seuil des séismes au Maroc dans la une (comme le filtre par défaut de l'accueil). */
const MOROCCO_MIN_MAG = DEFAULT_MIN_MAG;


function km(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const r = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * r) / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(((lon2 - lon1) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(a));
}

/** Réunit les trois flux en une seule liste, du plus récent au plus ancien. */
export function buildFeed(news: NewsEvent[], live: Quake[], world: WorldQuake[], lang: Lang, t: T): FeedItem[] {
  const items: FeedItem[] = [];
  for (const q of live) {
    if (q.mag == null || q.mag < MOROCCO_MIN_MAG) continue; // les micro-séismes restent dans la section « en direct »
    items.push({
      id: `m-${q.id}`,
      kind: 'morocco',
      type: 'EQ',
      time: q.time,
      title: `${t('news.type.EQ')} M ${formatMag(q.mag, lang)}`,
      detail: quakePlace(q, lang, t),
      link: q.url,
      source: q.source === 'USGS' ? 'USGS' : 'EMSC',
      local: true,
      lat: q.lat,
      lon: q.lon,
      src: { live: q },
    });
  }
  for (const q of world) {
    const code = countryCode(q.place);
    items.push({
      id: `w-${q.id}`,
      kind: 'world',
      type: 'EQ',
      time: q.time,
      title: `${t('news.type.EQ')} M ${formatMag(q.mag, lang)}`,
      detail: code ? countryName(code, lang) : t('news.offshore'),
      alert: q.alert ?? undefined,
      link: q.url,
      source: 'USGS',
      lat: q.lat,
      lon: q.lon,
      src: { world: q },
    });
  }
  for (const e of news) {
    // Un séisme déjà présent dans le flux USGS (même heure à 30 min près, à moins de 150 km) n'est pas répété
    if (
      e.type === 'EQ' &&
      e.lat != null &&
      e.lon != null &&
      world.some((q) => Math.abs(new Date(q.time).getTime() - new Date(e.start).getTime()) < 1_800_000 && km(q.lat, q.lon, e.lat!, e.lon!) < 150)
    )
      continue;
    const [main, place] = titleText(e, lang, t).split(' · ');
    items.push({
      id: `g-${e.id}`,
      kind: 'gdacs',
      type: e.type,
      time: e.type === 'EQ' ? e.start : (e.end ?? e.start), // fin connue de l'épisode, pas l'heure de mise à jour
      title: main,
      detail: [place, severityText(e, lang, t)].filter(Boolean).join(' · '),
      alert: e.alert,
      link: e.report,
      source: 'GDACS',
      local: !!e.morocco,
      lat: e.lat,
      lon: e.lon,
      src: { gdacs: e },
    });
  }
  return items.sort((a, b) => b.time.localeCompare(a.time));
}
