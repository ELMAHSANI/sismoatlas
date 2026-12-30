/**
 * Actualités des catastrophes naturelles : événements GDACS (pipeline/fetch_news.py → public/data/news/30d.json).
 * Module partagé entre le rendu serveur et le navigateur.
 */
import { esc, formatMag, localTime, relativeTime, utcTime, type Lang, type T } from './quake';
import { countryName } from './world';

export const NEWS_TYPES = ['EQ', 'TC', 'FL', 'VO', 'DR', 'WF'] as const;
export type NewsType = (typeof NEWS_TYPES)[number];
export type NewsAlert = 'green' | 'orange' | 'red';

export interface NewsEvent {
  id: string;
  type: NewsType;
  alert?: NewsAlert;
  name?: string; // nom du cyclone ou du volcan (GDACS)
  start: string;
  end?: string;
  modified?: string;
  current?: boolean;
  lat?: number;
  lon?: number;
  countries?: string[]; // codes ISO 3166-1 alpha-2 (EH déjà ramené à MA)
  severity?: number;
  unit?: string;
  depth?: number;
  morocco?: boolean;
  report?: string; // fiche GDACS
  sat?: SatImage[]; // images satellite NASA téléchargées par la mise à jour (pipeline/news_sat.py)
}

export interface SatImage {
  kind: 'true' | 'false' | 'fire';
  cap: string; // clé de légende (news.sat.cap.*)
  date: string; // AAAA-MM-JJ
  box: [number, number, number, number]; // ouest, sud, est, nord
  file: string; // chemin dans les données (news/sat/…)
  sat?: string; // NOAA20 ou SNPP
}

export interface NewsFile {
  metadata?: { generated?: string | null; count?: number };
  events?: NewsEvent[];
}

export function parseNews(data: NewsFile): NewsEvent[] {
  return (data.events ?? [])
    .filter((e) => e && (NEWS_TYPES as readonly string[]).includes(e.type) && typeof e.start === 'string')
    .sort((a, b) => (b.end ?? b.start).localeCompare(a.end ?? a.start));
}

const LOCALES: Record<Lang, string> = { fr: 'fr-MA', ar: 'ar-MA-u-nu-latn', en: 'en-GB' };
const num = (n: number, lang: Lang, digits = 0) =>
  new Intl.NumberFormat(LOCALES[lang], { maximumFractionDigits: digits }).format(n);
const day = (iso: string, lang: Lang) =>
  new Intl.DateTimeFormat(LOCALES[lang], { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(iso));

// ---------------------------------------------------------------- icônes (SVG en ligne, sans dépendance)

const svg = (d: string) =>
  `<svg aria-hidden="true" width="SIZE" height="SIZE" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICONS: Record<NewsType, string> = {
  EQ: svg('<path d="M2 12h4l2-6 3 12 3-9 2 3h6"/>'),
  TC: svg('<path d="M12 12m-2.5 0a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0"/><path d="M14.5 12A6.5 6.5 0 0 0 5 6.5M9.5 12A6.5 6.5 0 0 0 19 17.5"/>'),
  FL: svg('<path d="M2 15c2-2 4-2 6 0s4 2 6 0 4-2 6 0M2 20c2-2 4-2 6 0s4 2 6 0 4-2 6 0M12 3l-3 5a3 3 0 1 0 6 0z"/>'),
  VO: svg('<path d="M3 20h18l-6-9h-6zM9 11l3-3 3 3M12 8V3M9 4l1.5 2M15 4l-1.5 2"/>'),
  DR: svg('<path d="M12 12m-4 0a4 4 0 1 0 8 0a4 4 0 1 0-8 0"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
  WF: svg('<path d="M12 22c4 0 7-2.7 7-6.5 0-3-2-5.5-4-7.5 0 2.5-1.5 4-3 4 0-3-1-6-4-9 0 4-3 6.5-3 10.5C5 18.3 8 22 12 22z"/>'),
};

/** Icône d'un article de la rédaction mis à la une (page de texte). */
const EDITORIAL_ICON = svg('<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>');

export function newsIcon(type: NewsType | 'ED', size = 22): string {
  return (type === 'ED' ? EDITORIAL_ICON : ICONS[type]).replaceAll('SIZE', String(size));
}

// ---------------------------------------------------------------- textes

/** Lieu : pays touchés dans la langue de la page (3 au plus), sinon « en mer ». */
function placeText(e: NewsEvent, lang: Lang, t: T): string {
  const codes = e.countries ?? [];
  if (!codes.length) {
    // GDACS ne donne pas toujours de pays (même sur terre) : on indique la position, sans deviner le pays
    if (e.lat == null || e.lon == null) return '';
    const deg = (v: number) => `${num(Math.abs(v), lang, 1)}°`;
    return t('news.coords', {
      lat: `${deg(e.lat)} ${t(e.lat >= 0 ? 'news.lat.N' : 'news.lat.S')}`,
      lon: `${deg(e.lon)} ${t(e.lon >= 0 ? 'news.lon.E' : 'news.lon.W')}`,
    });
  }
  const names = codes.slice(0, 3).map((c) => countryName(c, lang));
  const rest = codes.length - names.length;
  const sep = lang === 'ar' ? '، ' : ', ';
  return names.join(sep) + (rest > 0 ? ` ${t('news.more', { n: rest })}` : '');
}

export function titleText(e: NewsEvent, lang: Lang, t: T): string {
  const type = t(`news.type.${e.type}`);
  const named = (e.type === 'TC' || e.type === 'VO') && e.name ? `${type} ${e.name}` : type;
  const place = placeText(e, lang, t);
  return place ? `${named} · ${place}` : named;
}

/** Ampleur dans la langue de la page, d'après les chiffres GDACS (jamais le texte anglais). */
export function severityText(e: NewsEvent, lang: Lang, t: T): string {
  const v = e.severity;
  const unit = (e.unit ?? '').toLowerCase();
  const parts: string[] = [];
  if (e.type === 'EQ' && v != null) parts.push(t('news.sev.mag', { v: formatMag(v, lang) }));
  else if (v != null && v > 0 && unit === 'km/h') parts.push(t('news.sev.wind', { v: num(v, lang) }));
  else if (v != null && v > 0 && unit === 'km2') parts.push(t('news.sev.area', { v: num(v, lang) }));
  else if (v != null && v > 0 && unit === 'ha') parts.push(t(e.type === 'WF' ? 'news.sev.burnt' : 'news.sev.areaHa', { v: num(v, lang) }));
  if (e.type === 'EQ' && e.depth != null) parts.push(t('news.sev.depth', { v: num(e.depth, lang) }));
  return parts.join(' · ');
}

/** Dates : instant précis pour un séisme, période pour un événement qui dure. */
function timeHtml(e: NewsEvent, lang: Lang, t: T, client: boolean): string {
  if (e.type === 'EQ') {
    return client
      ? `<span data-rel="${esc(e.start)}">${esc(relativeTime(e.start, lang))}</span> · <time datetime="${esc(e.start)}">${esc(localTime(e.start, lang))} (${esc(t('quake.moroccoTime'))})</time>`
      : `<time datetime="${esc(e.start)}">${esc(utcTime(e.start, lang))}</time>`;
  }
  const start = `<time datetime="${esc(e.start)}">${esc(day(e.start, lang))}</time>`;
  if (e.current || !e.end || day(e.end, lang) === day(e.start, lang)) {
    return e.current ? esc(t('news.since', { d: '\u0000' })).replace('\u0000', start) : start;
  }
  const end = `<time datetime="${esc(e.end)}">${esc(day(e.end, lang))}</time>`;
  return esc(t('news.range', { a: '\u0000', b: '\u0001' })).replace('\u0000', start).replace('\u0001', end);
}

function alertBadge(e: NewsEvent, t: T): string {
  const level = e.alert ?? 'none';
  return `<span class="pager pager--${level}" title="${esc(t('news.alert.help'))}"><span class="pager-dot" aria-hidden="true"></span>${esc(
    t(`news.alert.${level}`),
  )}</span>`;
}

/** `client` = rendu navigateur (temps relatif + heure du Maroc) ; sinon rendu serveur (UTC). */
export function newsItemHtml(e: NewsEvent, lang: Lang, t: T, client: boolean): string {
  const level = e.alert ?? 'none';
  const sev = severityText(e, lang, t);
  const link = e.report
    ? `<div class="q-actions"><a class="btn btn--link" href="${esc(e.report)}" target="_blank" rel="noopener">${esc(t('news.source'))}</a></div>`
    : '';
  return `
  <li class="nw" data-id="${esc(e.id)}" data-type="${esc(e.type)}" style="--p:var(--pager-${level})">
    <span class="nw-icon" title="${esc(t(`news.type.${e.type}`))}">${newsIcon(e.type)}</span>
    <div class="nw-body">
      <p class="nw-title">${esc(titleText(e, lang, t))}</p>
      ${sev ? `<p class="nw-sev">${esc(sev)}</p>` : ''}
      <p class="nw-meta">${timeHtml(e, lang, t, client)}</p>
      <p class="nw-badges">${alertBadge(e, t)}</p>
      ${link}
    </div>
  </li>`;
}

export function splitNews(events: NewsEvent[]): { morocco: NewsEvent[]; world: NewsEvent[] } {
  return {
    morocco: events.filter((e) => e.morocco),
    world: events.filter((e) => !e.morocco && (e.alert === 'orange' || e.alert === 'red')),
  };
}
