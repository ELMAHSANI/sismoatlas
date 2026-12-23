/**
 * Haut de la page « Actualités », mis en page comme la une d'un site d'information : bandeau « En ce moment »,
 * événement à la une, fil d'info horodaté et trois flux côte à côte (séismes au Maroc, grands séismes dans le
 * monde, alertes GDACS). Module partagé entre le rendu serveur et le navigateur.
 */
import { DEFAULT_MIN_MAG, esc, formatMag, localTime, quakePlace, type Lang, type Quake, type T } from './quake';
import { countryCode, countryName, type WorldQuake } from './world';
import { newsIcon, severityText, titleText, type NewsEvent, type NewsType } from './news';
import { locatorSvg } from './locator';
import { satFigureHtml, satViews } from './satellite';

export type FeedKind = 'morocco' | 'world' | 'gdacs';
type Level = 'green' | 'yellow' | 'orange' | 'red';

export interface FeedItem {
  id: string;
  kind: FeedKind;
  type: NewsType;
  time: string; // instant de l'événement, ou dernière mise à jour pour un événement qui dure
  title: string;
  detail: string;
  alert?: Level;
  link?: string;
  source: string;
  local?: boolean; // concerne le Maroc et ses alentours
  lat?: number;
  lon?: number;
  /** Données d'origine, pour la page d'article */
  src: { gdacs?: NewsEvent; live?: Quake; world?: WorldQuake };
}

/** Seuil des séismes au Maroc dans la une (comme le filtre par défaut de l'accueil). */
const MOROCCO_MIN_MAG = DEFAULT_MIN_MAG;

const RANK: Record<string, number> = { red: 4, orange: 3, yellow: 2, green: 1 };
const DAY = 86_400_000;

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

/** Événements mis en avant : niveau d'alerte d'abord, puis le Maroc, puis le plus récent (7 derniers jours). */
export function rankedItems(items: FeedItem[], now = Date.now()): FeedItem[] {
  const recent = items.filter((i) => now - new Date(i.time).getTime() <= 7 * DAY);
  // Une sécheresse dure des mois : elle passe après les événements soudains de même niveau
  const score = (i: FeedItem) => (RANK[i.alert ?? ''] ?? 0) + (i.local ? 1.5 : 0) - (i.type === 'DR' ? 1.5 : 0);
  return [...(recent.length ? recent : items)].sort((a, b) => score(b) - score(a) || b.time.localeCompare(a.time));
}

const LOCALES: Record<Lang, string> = { fr: 'fr-MA', ar: 'ar-MA-u-nu-latn', en: 'en-GB' };

/** Heure courte : « 14:05 » aujourd'hui, sinon « 21 déc. » (navigateur : heure du Maroc ; serveur : UTC). */
function shortTime(iso: string, lang: Lang, client: boolean, now: number): string {
  const tz = client ? 'Africa/Casablanca' : 'UTC';
  const d = new Date(iso);
  const sameDay = (x: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, dateStyle: 'short' }).format(x);
  const text =
    sameDay(d) === sameDay(new Date(now))
      ? new Intl.DateTimeFormat(LOCALES[lang], { hour: '2-digit', minute: '2-digit', timeZone: tz }).format(d)
      : new Intl.DateTimeFormat(LOCALES[lang], { day: 'numeric', month: 'short', timeZone: tz }).format(d);
  return client ? text : `${text} UTC`;
}

const lvl = (i: FeedItem) => i.alert ?? 'none';
const tag = (i: FeedItem, t: T) => `<span class="nf-tag nf-tag--${i.kind}">${esc(t(`news.kind.${i.kind}`))}</span>`;
const open = (i: FeedItem, inner: string, cls = '') =>
  i.link ? `<a class="${cls}" href="${esc(i.link)}" target="_blank" rel="noopener">${inner}</a>` : `<span class="${cls}">${inner}</span>`;

function tickerHtml(items: FeedItem[], lang: Lang, t: T, client: boolean, now: number): string {
  const list = items.slice(0, 10);
  if (!list.length) return '';
  const row = list
    .map((i) => `<li><time datetime="${esc(i.time)}">${esc(shortTime(i.time, lang, client, now))}</time> ${esc(i.title)}${i.detail ? ` · ${esc(i.detail)}` : ''}</li>`)
    .join('');
  // Contenu doublé pour un défilement continu ; la copie est masquée aux lecteurs d'écran
  return `<div class="nf-ticker" role="region" aria-label="${esc(t('news.front.ticker'))}">
    <span class="nf-ticker-label">${esc(t('news.front.ticker'))}</span>
    <div class="nf-ticker-track"><ul class="nf-ticker-row">${row}</ul><ul class="nf-ticker-row" aria-hidden="true">${row}</ul></div>
  </div>`;
}

/** Couleur du repère (niveau d'alerte) pour les images SVG. */
export const ALERT_COLOR: Record<string, string> = { red: '#c92a2a', orange: '#f76707', yellow: '#f2c200', green: '#2f9e44', none: '#1c7ed6' };

/** Image de l'événement : carte de localisation faite par le site (aucune photo reprise d'ailleurs). */
export function eventImage(i: FeedItem, t: T): string {
  if (i.lat == null || i.lon == null) return `<div class="nf-noimg" aria-hidden="true">${newsIcon(i.type, 72)}</div>`;
  return locatorSvg(i.lat, i.lon, ALERT_COLOR[i.alert ?? 'none'], !!i.local, t('news.art.mapLabel', { title: i.title }));
}

/**
 * Image de la une : vraie image satellite NASA pour une catastrophe visible d'en haut (cyclone, feu, inondation,
 * volcan, sécheresse), la carte de localisation du site en secours ; la carte seule pour un séisme.
 */
export function leadImage(i: FeedItem, t: T): string {
  const map = eventImage(i, t);
  const v = satViews(i.src.gdacs)[0];
  if (!v) return map;
  return satFigureHtml(v, { alt: t('news.art.mapLabel', { title: i.title }), color: ALERT_COLOR[i.alert ?? 'none'], lat: i.lat, lon: i.lon, fallback: map });
}

export const articleHref = (base: string, i: FeedItem) => `${base}#${encodeURIComponent(i.id)}`;

function slideHtml(i: FeedItem, n: number, total: number, lang: Lang, t: T, client: boolean, base: string): string {
  const when =
    i.type !== 'EQ'
      ? new Intl.DateTimeFormat(LOCALES[lang], { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(i.time))
      : client
        ? localTime(i.time, lang)
        : `${localTime(i.time, lang, true, 'UTC')} UTC`;
  const href = articleHref(base, i);
  return `<article class="nf-lead nf-slide" role="group" aria-roledescription="${esc(t('news.front.slideRole'))}" aria-label="${esc(
    t('news.front.slide', { n: n + 1, total }),
  )}" style="--p:var(--pager-${lvl(i)})">
    <a class="nf-lead-img" href="${esc(href)}" tabindex="-1" aria-hidden="true">${leadImage(i, t)}<span class="nf-lead-badge">${newsIcon(i.type, 22)}</span></a>
    <div class="nf-lead-body">
      <p class="nf-kicker">${esc(t('news.front.lead'))} ${tag(i, t)}</p>
      <h2 class="nf-lead-title"><a href="${esc(href)}">${esc(i.title)}${i.detail ? ` <span>${esc(i.detail)}</span>` : ''}</a></h2>
      <p class="nf-lead-meta"><time datetime="${esc(i.time)}">${esc(when)}</time> · ${esc(i.source)}${i.alert ? ` · ${esc(t(`news.alert.${i.alert}`))}` : ''}</p>
      <p class="nf-lead-more"><a href="${esc(href)}">${esc(t('news.art.read'))}</a></p>
    </div>
  </article>`;
}

/** « À la une » : les 10 événements les plus marquants, un à la fois, avec flèches et points. */
/**
 * Carrousel « À la une » sans JavaScript : un bouton radio caché par diapositive ; les flèches et les points sont
 * des étiquettes (label) qui cochent le bouton voulu, et le CSS n'affiche que la diapositive cochée. Il marche donc
 * même là où les scripts ne tournent pas. Le JavaScript (initCarousel) n'ajoute que le glissement du doigt.
 * Les flèches du clavier passent d'une diapositive à l'autre nativement (groupe de boutons radio).
 */
function carouselHtml(list: FeedItem[], lang: Lang, t: T, client: boolean, base: string): string {
  const total = list.length;
  const arrow = (d: string) =>
    `<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
  const id = (n: number) => `nf-c${n}`;
  const radios = list
    .map((_, n) => `<input type="radio" class="nf-radio" name="nf-car" id="${id(n)}" aria-label="${esc(t('news.front.goto', { n: n + 1, total }))}"${n === 0 ? ' checked' : ''}>`)
    .join('');
  // Pour chaque diapositive : ses propres flèches (précédente / suivante), visibles avec elle
  const navs = list
    .map(
      (_, n) => `<div class="nf-nav">${
        n > 0 ? `<label class="nf-arrow nf-prev" for="${id(n - 1)}" title="${esc(t('news.front.prev'))}">${arrow('M15 18l-6-6 6-6')}</label>` : ''
      }${n < total - 1 ? `<label class="nf-arrow nf-next" for="${id(n + 1)}" title="${esc(t('news.front.next'))}">${arrow('M9 18l6-6-6-6')}</label>` : ''}</div>`,
    )
    .join('');
  const dots = list.map((_, n) => `<label for="${id(n)}" title="${esc(t('news.front.goto', { n: n + 1, total }))}"></label>`).join('');
  // Une règle par position : diapositive, flèches et point actif de la radio cochée
  const css = list
    .map(
      (_, n) =>
        `#${id(n)}:checked~.nf-slides>.nf-slide:nth-child(${n + 1}){display:grid}#${id(n)}:checked~.nf-navs>.nf-nav:nth-child(${n + 1}){display:contents}` +
        `#${id(n)}:checked~.nf-dots>label:nth-child(${n + 1})::before{width:1.4rem;background:var(--pager-red)}#${id(n)}:focus-visible~.nf-dots>label:nth-child(${n + 1}){outline:3px solid var(--color-primary);outline-offset:2px}`,
    )
    .join('');
  return `<section class="nf-carousel" data-carousel aria-roledescription="${esc(t('news.front.carouselRole'))}" aria-label="${esc(t('news.front.lead'))}">
    <style>${css}</style>
    ${total > 1 ? radios : ''}
    <div class="nf-slides" data-slides>${list.map((i, n) => slideHtml(i, n, total, lang, t, client, base)).join('')}</div>
    ${total > 1 ? `<div class="nf-navs">${navs}</div><div class="nf-dots" aria-hidden="true">${dots}</div>` : ''}
  </section>`;
}

function cardHtml(i: FeedItem, lang: Lang, t: T, client: boolean, now: number): string {
  return `<li class="nf-card" style="--p:var(--pager-${lvl(i)})">
    <span class="nf-card-icon" aria-hidden="true">${newsIcon(i.type, 22)}</span>
    <div>${tag(i, t)}
      <p class="nf-card-title">${open(i, esc(i.title))}</p>
      <p class="nf-card-meta">${esc(i.detail)}${i.detail ? ' · ' : ''}<time datetime="${esc(i.time)}">${esc(shortTime(i.time, lang, client, now))}</time></p>
    </div>
  </li>`;
}

function wireHtml(items: FeedItem[], lang: Lang, t: T, client: boolean, now: number): string {
  const rows = items
    .slice(0, 12)
    .map(
      (i) => `<li style="--p:var(--pager-${lvl(i)})"><time datetime="${esc(i.time)}">${esc(shortTime(i.time, lang, client, now))}</time>
      <div>${open(i, `${esc(i.title)}${i.detail ? ` · ${esc(i.detail)}` : ''}`)} <span class="nf-src">${esc(i.source)}</span></div></li>`,
    )
    .join('');
  return `<aside class="nf-wire" aria-labelledby="nf-wire-title">
    <h2 id="nf-wire-title">${esc(t('news.front.wire'))}</h2>
    ${rows ? `<ol>${rows}</ol>` : `<p class="muted">${esc(t('news.pending'))}</p>`}
  </aside>`;
}

function columnHtml(kind: FeedKind, items: FeedItem[], lang: Lang, t: T, client: boolean, now: number, more: string): string {
  const list = items.filter((i) => i.kind === kind).slice(0, 5);
  const body = list.length
    ? `<ol>${list
        .map(
          (i, n) => `<li class="${n === 0 ? 'nf-col-first' : ''}" style="--p:var(--pager-${lvl(i)})">${open(i, esc(i.title))}
          <p>${esc(i.detail)}${i.detail ? ' · ' : ''}<time datetime="${esc(i.time)}">${esc(shortTime(i.time, lang, client, now))}</time></p></li>`,
        )
        .join('')}</ol>`
    : `<p class="muted">${esc(t('news.col.empty'))}</p>`;
  return `<section class="nf-col nf-col--${kind}" aria-labelledby="nf-col-${kind}">
    <h2 id="nf-col-${kind}">${esc(t(`news.col.${kind}`))}</h2>
    ${body}
    <p class="nf-col-more"><a href="${esc(more)}">${esc(t('news.col.more'))}</a></p>
  </section>`;
}

/** Toute la partie haute. `more` : liens « tout voir » de chaque flux. */
export function frontHtml(items: FeedItem[], lang: Lang, t: T, client: boolean, more: Record<FeedKind | 'article', string>, now = Date.now()): string {
  const top = rankedItems(items, now);
  const slides = top.slice(0, 10);
  const cards = top.slice(1, 5);
  return `${tickerHtml(items, lang, t, client, now)}
  <div class="nf-grid">
    <div class="nf-main">
      ${slides.length ? carouselHtml(slides, lang, t, client, more.article) : `<p class="placeholder">${esc(t('news.pending'))}</p>`}
      ${cards.length ? `<ul class="nf-cards">${cards.map((i) => cardHtml(i, lang, t, client, now)).join('')}</ul>` : ''}
    </div>
    ${wireHtml(items, lang, t, client, now)}
  </div>
  <div class="nf-cols">
    ${(['morocco', 'world', 'gdacs'] as const).map((k) => columnHtml(k, items, lang, t, client, now, more[k])).join('')}
  </div>`;
}

/**
 * Carrousel « À la une » côté navigateur : le CSS fait déjà tout (voir carouselHtml) ; on ajoute seulement le
 * glissement du doigt ou de la souris (vers la gauche = suivant, inversé en arabe).
 */
export function initCarousel(root: ParentNode): void {
  const el = root.querySelector<HTMLElement>('[data-carousel]');
  const track = el?.querySelector<HTMLElement>('[data-slides]');
  if (!el || !track || el.dataset.ready) return;
  el.dataset.ready = '1';
  const radios = [...el.querySelectorAll<HTMLInputElement>('input.nf-radio')];
  if (radios.length < 2) return;
  const rtl = getComputedStyle(el).direction === 'rtl';
  const go = (n: number) => {
    const r = radios[Math.max(0, Math.min(radios.length - 1, n))];
    r.checked = true;
    r.dispatchEvent(new Event('change', { bubbles: true }));
  };
  const current = () => Math.max(0, radios.findIndex((r) => r.checked));
  let x0: number | null = null;
  track.addEventListener('pointerdown', (e) => (x0 = e.clientX));
  track.addEventListener('pointerup', (e) => {
    if (x0 == null) return;
    const dx = e.clientX - x0;
    x0 = null;
    if (Math.abs(dx) < 40) return;
    go(current() + ((dx < 0) !== rtl ? 1 : -1));
  });
}
