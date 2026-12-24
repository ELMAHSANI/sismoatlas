/**
 * Article d'un événement de « À la une », mis en page comme un magazine : titre, chapeau, chiffres clés,
 * deux images au moins (vraies images satellite NASA pour les catastrophes visibles d'en haut, carte de localisation
 * ou carte des pays touchés, graphique tiré des données),
 * texte court en sections, encadré « À retenir », sources numérotées.
 *
 * Règle : aucun chiffre ni fait inventé. Tout vient des données (GDACS, EMSC, USGS), des pages de méthode
 * des sources (citées en bas d'article) ou d'un calcul du site sur ces données (dit comme tel).
 */
import { cityName, esc, feltUrl, formatMag, localTime, magLevel, quakePlace, utcTime, type Lang, type T } from './quake';
import { countryName } from './world';
import { newsIcon, type NewsEvent } from './news';
import { ALERT_COLOR, articleHref, eventImage, type FeedItem } from './news-front';
import { NASA_POLICY, satFigureHtml, satViews, worldviewUrl } from './satellite';
import { shareHtml, shareUrl } from './share';

const LOCALES: Record<Lang, string> = { fr: 'fr-MA', ar: 'ar-MA-u-nu-latn', en: 'en-GB' };
const num = (n: number, lang: Lang, d = 0) => new Intl.NumberFormat(LOCALES[lang], { maximumFractionDigits: d }).format(n);
const day = (iso: string, lang: Lang) =>
  new Intl.DateTimeFormat(LOCALES[lang], { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(iso));
const DAY = 86_400_000;

/** Pages de méthode des sources, citées quand le texte s'en sert. */
const REF = {
  gdacsDrought: 'https://gdacs.org/Knowledge/models_DR.aspx',
  usgsEnergy: 'https://www.usgs.gov/programs/earthquake-hazards/earthquake-magnitude-energy-release-and-shaking-intensity',
};

function list(codes: string[] | undefined, lang: Lang): string {
  const names = (codes ?? []).map((c) => countryName(c, lang));
  try {
    return new Intl.ListFormat(LOCALES[lang], { type: 'conjunction' }).format(names);
  } catch {
    return names.join(', ');
  }
}

/** Durée lisible : « 4 ans et 3 mois », « 5 mois », « 7 jours ». */
function duration(startIso: string, endIso: string, lang: Lang, t: T): string {
  const days = Math.max(1, Math.round((new Date(endIso).getTime() - new Date(startIso).getTime()) / DAY));
  const unit = (n: number, u: 'year' | 'month' | 'day') => new Intl.NumberFormat(LOCALES[lang], { style: 'unit', unit: u, unitDisplay: 'long' }).format(n);
  if (days >= 365) {
    const y = Math.floor(days / 365.25);
    const m = Math.floor((days - y * 365.25) / 30.44);
    return m ? t('news.mag.and', { a: unit(y, 'year'), b: unit(m, 'month') }) : unit(y, 'year');
  }
  if (days >= 60) return unit(Math.round(days / 30.44), 'month');
  return unit(days, 'day');
}

// ---------------------------------------------------------------- images faites par le site

/** Carte des pays touchés (contours Natural Earth chargés à part ; Maroc affiché en entier). */
export function countriesMapSvg(codes: string[], shapes: Record<string, string>, color: string, label: string): string {
  const hit = codes.filter((c) => shapes[c]);
  if (!hit.length) return '';
  // Cadre : étendue des pays touchés, d'après les coordonnées de leurs contours
  let x0 = 180, x1 = -180, y0 = 90, y1 = -90;
  for (const c of hit)
    for (const m of shapes[c].matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)) {
      const x = +m[1], y = +m[2];
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  let w = x1 - x0, h = y1 - y0;
  const pad = Math.max(w, h) * 0.15 + 2;
  x0 -= pad; y0 -= pad; w += 2 * pad; h += 2 * pad;
  if (w / h < 1.6) { const nw = h * 1.6; x0 -= (nw - w) / 2; w = nw; } else { const nh = w / 1.6; y0 -= (nh - h) / 2; h = nh; }
  const others = Object.entries(shapes)
    .filter(([c]) => !hit.includes(c))
    .map(([, d]) => d)
    .join('');
  return `<svg class="nf-map" viewBox="${x0} ${y0} ${w} ${h}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${esc(label)}">
    <rect x="${x0}" y="${y0}" width="${w}" height="${h}" class="nf-sea"/>
    <path d="${others}" class="nf-landfill"/>
    <path d="${hit.map((c) => shapes[c]).join('')}" fill="${esc(color)}" fill-opacity="0.75" stroke="#fff" stroke-width="1" vector-effect="non-scaling-stroke"/>
  </svg>`;
}

/** Échelle des magnitudes du site (cinq classes de couleur), avec le séisme repéré dessus. */
function magnitudeChart(mag: number, lang: Lang, t: T): string {
  const min = 2, max = 8;
  const pos = Math.max(0, Math.min(100, ((mag - min) / (max - min)) * 100));
  const bands = [
    { from: 2, to: 3, n: 1 },
    { from: 3, to: 4, n: 2 },
    { from: 4, to: 5, n: 3 },
    { from: 5, to: 6, n: 4 },
    { from: 6, to: 8, n: 5 },
  ];
  const lvl = magLevel(mag);
  return `<div class="mc" role="img" aria-label="${esc(t('news.mag.scaleAria', { mag: formatMag(mag, lang) }))}">
    <div class="mc-bar">${bands
      .map((b) => `<span style="flex:${b.to - b.from};background:var(--mag-${b.n})"${b.n === lvl ? ' class="mc-on"' : ''}></span>`)
      .join('')}<i class="mc-pin" style="inset-inline-start:${pos}%"><b>M ${esc(formatMag(mag, lang))}</b></i></div>
    <div class="mc-ticks">${[2, 3, 4, 5, 6, 7, 8].map((v) => `<span>${v}</span>`).join('')}</div>
    <p class="mc-label"><span style="background:var(--mag-${lvl})"></span>${esc(t(`scale.m${lvl}.range`))} : ${esc(t(`scale.m${lvl}.label`))}</p>
  </div>`;
}

/** Comparaison de surfaces (carrés à l'échelle) et durée de l'épisode. */
function areaChart(km2: number, moroccoKm2: number, startIso: string, endIso: string, lang: Lang, t: T): string {
  const ratio = km2 / moroccoKm2;
  const big = 100;
  const small = Math.max(6, Math.sqrt(1 / Math.max(ratio, 1)) * big);
  const totalDays = Math.max(1, (new Date(endIso).getTime() - new Date(startIso).getTime()) / DAY);
  const years = [];
  for (let y = new Date(startIso).getUTCFullYear() + 1; y <= new Date(endIso).getUTCFullYear(); y++) {
    const p = ((Date.UTC(y, 0, 1) - new Date(startIso).getTime()) / DAY / totalDays) * 100;
    if (p > 4 && p < 96) years.push(`<span style="inset-inline-start:${p}%">${y}</span>`);
  }
  return `<div class="ac">
    <div class="ac-squares" role="img" aria-label="${esc(t('news.mag.areaAria', { r: num(ratio, lang, 1) }))}">
      <div class="ac-sq ac-big" style="width:${big}%"><span>${esc(t('news.mag.droughtZone'))}<br><b>${esc(num(km2, lang))} km²</b></span></div>
      <div class="ac-sq ac-ma" style="width:${ratio >= 1 ? small : big}%"><span>${esc(t('news.kind.morocco'))}<br><b>${esc(num(moroccoKm2, lang))} km²</b></span></div>
    </div>
    <div class="ac-time">
      <p class="ac-cap">${esc(t('news.mag.episode'))}</p>
      <div class="ac-line"><span class="ac-fill"></span>${years.join('')}</div>
      <div class="ac-ends"><span>${esc(day(startIso, lang))}</span><span>${esc(day(endIso, lang))}</span></div>
    </div>
  </div>`;
}

/** Durée et ampleur, pour les événements qui durent (cyclone, inondation, feu, éruption). */
function spanChart(e: NewsEvent, lang: Lang, t: T): string {
  const end = e.end ?? e.start;
  return `<div class="ac"><div class="ac-time">
    <p class="ac-cap">${esc(t('news.mag.period', { d: duration(e.start, end, lang, t) }))}</p>
    <div class="ac-line"><span class="ac-fill"></span></div>
    <div class="ac-ends"><span>${esc(day(e.start, lang))}</span><span>${esc(day(end, lang))}</span></div>
  </div></div>`;
}

// ---------------------------------------------------------------- contenu par type

interface Story {
  lede: string;
  stats: { v: string; l: string }[];
  sections: { h: string; p: string[] }[];
  keep: string[];
  figures: { html: string; cap: string; credit: string; wide?: boolean; sat?: boolean }[];
  sources: { label: string; url?: string }[];
  links: string[];
}

export interface ArticleCtx {
  base: string; // page d'article
  back: string; // page Actualités
  guide: string; // guide de sécurité
  moroccoKm2: number; // surface du Maroc (calcul du site)
  shapes?: Record<string, string>; // contours des pays, si chargés
  site?: string; // adresse du site (https://sismoatlas.com/), pour les liens de partage
}

function quakeStory(i: FeedItem, lang: Lang, t: T, client: boolean, ctx: ArticleCtx): Story {
  const q = i.src.live ?? i.src.world;
  const e = i.src.gdacs;
  const mag = q?.mag ?? e?.severity ?? null;
  const depth = q?.depth ?? e?.depth ?? null;
  const when = (iso: string) => (client ? `${localTime(iso, lang)} (${t('quake.moroccoTime')})` : utcTime(iso, lang));
  const time = q?.time ?? e!.start;
  const place = i.src.live ? quakePlace(i.src.live, lang, t) : i.detail.split(' · ')[0];
  const s: Story = { lede: '', stats: [], sections: [], keep: [], figures: [], sources: [], links: [] };
  s.lede = t('news.mag.eq.lede', { mag: formatMag(mag, lang), when: when(time), place });
  s.stats.push({ v: `M ${formatMag(mag, lang)}`, l: t('news.art.f.mag') });
  if (depth != null) s.stats.push({ v: `${num(depth, lang)} km`, l: t('news.art.f.depth') });
  if (i.src.live?.near) s.stats.push({ v: `${num(i.src.live.near.km, lang)} km`, l: t('news.mag.eq.fromCity', { city: cityName(i.src.live.near, lang) }) });
  if (i.alert) s.stats.push({ v: t(`news.alert.${i.alert}`), l: i.src.world ? 'PAGER (USGS)' : 'GDACS' });

  const what = [t('news.mag.eq.what', { source: i.source })];
  if (depth != null) what.push(t('news.mag.eq.depth', { depth: num(depth, lang), cls: t(`quake.depth.${depth < 70 ? 'shallow' : depth < 300 ? 'intermediate' : 'deep'}`) }));
  s.sections.push({ h: t('news.mag.h.what'), p: what });
  const lvl = magLevel(mag);
  s.sections.push({
    h: t('news.mag.h.understand'),
    p: [t('news.mag.eq.energy'), t('news.mag.eq.scale', { range: t(`scale.m${lvl}.range`), label: t(`scale.m${lvl}.label`).toLowerCase() }), t('scale.note')],
  });
  if (i.alert && i.src.world) s.sections.push({ h: t('news.mag.h.impact'), p: [t('news.art.pager', { level: t(`news.alert.${i.alert}`) }), t('world.pager.help')] });
  if (i.alert && e) s.sections.push({ h: t('news.mag.h.impact'), p: [t('news.art.gdacs', { level: t(`news.alert.${i.alert}`) })] });

  s.keep = [t('news.mag.eq.keep1', { mag: formatMag(mag, lang), place }), t('news.mag.eq.keep2'), t('news.mag.eq.keep3')];
  s.figures.push({ html: eventImage(i, t), cap: t('news.mag.eq.cap1', { place }), credit: t('news.mag.creditMap') });
  if (mag != null) s.figures.push({ html: magnitudeChart(mag, lang, t), cap: t('news.mag.eq.cap2'), credit: t('news.mag.creditScale') });
  if (i.link) s.sources.push({ label: t('news.mag.src.event', { source: i.source }), url: i.link });
  s.sources.push({ label: t('news.mag.src.usgsEnergy'), url: REF.usgsEnergy });
  const felt = i.src.live ? feltUrl(i.src.live) : undefined;
  if (felt) s.links.push(`<a href="${esc(felt)}" target="_blank" rel="noopener">${esc(t('news.mag.eq.felt'))}</a>`);
  s.links.push(`<a href="${esc(ctx.guide)}">${esc(t('news.notice.guide'))}</a>`);
  return s;
}

function gdacsStory(i: FeedItem, lang: Lang, t: T, ctx: ArticleCtx): Story {
  const e = i.src.gdacs!;
  const end = e.end ?? e.start;
  const n = e.countries?.length ?? 0;
  const countries = list(e.countries, lang) || t('news.art.sea');
  const dur = duration(e.start, end, lang, t);
  const s: Story = { lede: '', stats: [], sections: [], keep: [], figures: [], sources: [], links: [] };
  const color = ALERT_COLOR[e.alert ?? 'none'];
  const map = ctx.shapes && e.countries?.length ? countriesMapSvg(e.countries, ctx.shapes, color, t('news.art.mapLabel', { title: i.title })) : '';
  const mapFig = { html: map || eventImage(i, t), cap: t(map ? 'news.mag.capCountries' : 'news.mag.capLocator', { countries }), credit: t('news.mag.creditMap') };
  // Vraies images satellite (NASA), avec les contours des pays touchés quand on les a
  const outline = ctx.shapes && e.countries?.length ? e.countries.map((c) => ctx.shapes![c] ?? '').join('') : '';
  const views = satViews(e);
  for (const v of views) {
    const date = day(`${v.date}T12:00:00Z`, lang);
    s.figures.push({
      html: satFigureHtml(v, { alt: t('news.sat.alt', { place: countries, date }), color, outline: e.type === 'DR' ? outline : '', lat: e.lat, lon: e.lon }),
      cap: t(`news.sat.cap.${v.cap}`, { date }) + (e.type === 'DR' && outline ? ` ${t('news.sat.outline')}` : ''),
      credit: t('news.sat.credit'),
      sat: true,
    });
  }
  if (views.length) {
    s.sources.push({ label: t('news.sat.src', { date: day(`${views[0].date}T12:00:00Z`, lang) }), url: worldviewUrl(views[0]) });
    s.sources.push({ label: t('news.sat.policy'), url: NASA_POLICY });
  }
  // Une seule vue satellite (cyclone, volcan) : la carte vient en complément ; aucune : la carte en tête
  if (views.length < 2 && !(e.type === 'DR' && views.length)) s.figures.push(mapFig);

  if (e.type === 'DR') {
    const km2 = e.unit?.toLowerCase() === 'km2' ? e.severity ?? 0 : 0;
    s.lede = t('news.mag.dr.lede', { n, region: e.name ? ` (${e.name})` : '', start: day(e.start, lang), area: num(km2, lang) });
    if (km2) s.stats.push({ v: `${num(km2 / 1e6, lang, 1)} M km²`, l: t('news.mag.dr.statArea') });
    s.stats.push({ v: num(n, lang), l: t('news.mag.statCountries') });
    s.stats.push({ v: dur, l: t('news.mag.statDuration') });
    if (km2) s.stats.push({ v: `× ${num(km2 / ctx.moroccoKm2, lang, 1)}`, l: t('news.mag.dr.statRatio') });
    s.sections.push({ h: t('news.mag.h.what'), p: [t('news.art.dr', { n, countries, start: day(e.start, lang), end: day(end, lang) })] });
    s.sections.push({ h: t('news.mag.h.understand'), p: [t('news.mag.dr.method'), t('news.mag.dr.update')] });
    if (e.alert) s.sections.push({ h: t('news.mag.h.impact'), p: [t(`news.mag.dr.alert.${e.alert}`)] });
    if (km2) s.figures.push({ html: areaChart(km2, ctx.moroccoKm2, e.start, end, lang, t), cap: t('news.mag.dr.cap2'), credit: t('news.mag.creditArea') });
    s.keep = [t('news.mag.dr.keep1', { n, dur }), t('news.mag.dr.keep2'), t('news.mag.dr.keep3')];
    s.sources.push({ label: t('news.mag.src.gdacsDrought'), url: REF.gdacsDrought });
  } else {
    const key = ({ TC: 'tc', FL: 'fl', VO: 'vo', WF: 'wf' } as Record<string, string>)[e.type] ?? 'fl';
    const range = { start: day(e.start, lang), end: day(end, lang) };
    s.lede = t(`news.art.${key}`, { name: e.name ?? '', countries, date: range.start, ...range });
    if (e.unit?.toLowerCase() === 'km/h' && e.severity) s.stats.push({ v: `${num(e.severity, lang)} km/h`, l: t('news.mag.tc.statWind') });
    if (e.unit?.toLowerCase() === 'ha' && e.severity) s.stats.push({ v: `${num(e.severity, lang)} ha`, l: t('news.mag.wf.statArea') });
    if (n) s.stats.push({ v: num(n, lang), l: t('news.mag.statCountries') });
    s.stats.push({ v: duration(e.start, end, lang, t), l: t('news.mag.statDuration') });
    s.sections.push({ h: t('news.mag.h.what'), p: [s.lede] });
    s.lede = s.lede.replace(/\s*\(.*?\)\s*/g, ' ').trim();
    if (e.alert) s.sections.push({ h: t('news.mag.h.impact'), p: [t('news.art.gdacs', { level: t(`news.alert.${e.alert}`) })] });
    s.figures.push({ html: spanChart(e, lang, t), cap: t('news.mag.capSpan'), credit: t('news.mag.creditData') });
    s.keep = [t('news.mag.keepGeneric1', { type: t(`news.type.${e.type}`), countries }), t('news.mag.dr.keep3')];
  }
  if (e.report) s.sources.unshift({ label: t('news.mag.src.event', { source: 'GDACS' }), url: e.report });
  return s;
}

// ---------------------------------------------------------------- rendu

export function articleHtml(
  i: FeedItem,
  lang: Lang,
  t: T,
  client: boolean,
  ctx: ArticleCtx,
  related: FeedItem[],
  note?: { title?: string; html: string; author?: string },
): string {
  const s = i.src.gdacs && i.type !== 'EQ' ? gdacsStory(i, lang, t, ctx) : quakeStory(i, lang, t, client, ctx);
  const words = [s.lede, ...s.sections.flatMap((x) => x.p), ...s.keep].join(' ').split(/\s+/).length + (note ? 120 : 0);
  const minutes = Math.max(1, Math.round(words / 200));
  const dateLine = i.type === 'EQ' ? (client ? localTime(i.time, lang) : utcTime(i.time, lang)) : day(i.time, lang);
  const fig = (f: Story['figures'][number], k: number) =>
    `<figure class="mag-fig${k === 0 ? ' mag-hero' : ''}${f.sat ? ' mag-sat' : ''}" style="--p:var(--pager-${i.alert ?? 'none'})"><div class="mag-img">${f.html}</div>
      <figcaption>${esc(f.cap)} <span class="mag-credit">${esc(f.credit)}</span></figcaption></figure>`;
  const others = related
    .filter((r) => r.id !== i.id)
    .slice(0, 4)
    .map(
      (r) => `<li style="--p:var(--pager-${r.alert ?? 'none'})"><a href="${esc(articleHref(ctx.base, r))}"><span class="mag-oicon">${newsIcon(r.type, 20)}</span>
        <span><b>${esc(r.title)}</b>${r.detail ? `<br><small>${esc(r.detail.split(' · ')[0])}</small>` : ''}</span></a></li>`,
    )
    .join('');
  const title = note?.title || [i.title, i.detail.split(' · ')[0]].filter(Boolean).join(' · ');
  return `<article class="mag" style="--p:var(--pager-${i.alert ?? 'none'})">
    <p class="na-crumb"><a href="${esc(ctx.back)}">${esc(t('nav.news'))}</a> › ${esc(t(`news.type.${i.type}`))}</p>
    <header class="mag-head">
      <p class="mag-kicker"><span class="mag-type">${newsIcon(i.type, 18)} ${esc(t(`news.type.${i.type}`))}</span>${
        i.alert ? `<span class="mag-alert">${esc(t(`news.alert.${i.alert}`))}</span>` : ''
      }${i.local ? `<span class="mag-local">${esc(t('news.kind.morocco'))}</span>` : ''}</p>
      <h1 class="mag-title">${esc(title)}</h1>
      <p class="mag-lede">${esc(s.lede)}</p>
      <p class="mag-byline">SismoAtlas · ${esc(t('news.mag.byData', { source: i.source }))} · <time datetime="${esc(i.time)}">${esc(dateLine)}</time> · ${esc(t('news.mag.read', { n: minutes }))}</p>
    </header>
    ${fig(s.figures[0], 0)}
    <div class="mag-stats">${s.stats.map((x) => `<div><b>${esc(x.v)}</b><span>${esc(x.l)}</span></div>`).join('')}</div>
    <div class="mag-body">
      ${note ? `<section class="na-note"><h2>${esc(t('news.art.note'))}</h2>${note.html}${note.author ? `<p class="muted small">${esc(note.author)}</p>` : ''}</section>` : ''}
      ${s.sections
        .map((sec, k) => `<section><h2>${esc(sec.h)}</h2>${sec.p.map((p) => `<p>${esc(p)}</p>`).join('')}</section>${s.figures[k + 1] ? fig(s.figures[k + 1], k + 1) : ''}${
          k === s.sections.length - 1 ? s.figures.slice(k + 2).map((f, j) => fig(f, k + 2 + j)).join('') : ''
        }`)
        .join('')}
      <aside class="mag-keep"><h2>${esc(t('news.mag.h.keep'))}</h2><ul>${s.keep.map((k) => `<li>${esc(k)}</li>`).join('')}</ul></aside>
      ${s.links.length ? `<p class="mag-links">${s.links.join(' · ')}</p>` : ''}
      <p class="mag-disclaimer">${esc(t('news.art.disclaimer'))}</p>
      <section class="mag-sources"><h2>${esc(t('news.mag.h.sources'))}</h2><ol>${s.sources
        .map((x) => `<li>${x.url ? `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.label)}</a>` : esc(x.label)}</li>`)
        .join('')}</ol></section>
      ${ctx.site ? shareHtml({ url: shareUrl(ctx.base, i.id, ctx.site), title, hashtags: 'SismoAtlas' }, t) : ''}
    </div>
    ${others ? `<section class="mag-others"><h2>${esc(t('news.art.others'))}</h2><ul>${others}</ul></section>` : ''}
  </article>`;
}

export function notFoundHtml(t: T, ctx: { back: string }): string {
  return `<div class="mag"><p class="na-crumb"><a href="${esc(ctx.back)}">${esc(t('nav.news'))}</a></p>
    <h1 class="mag-title">${esc(t('news.art.notFound'))}</h1><p><a href="${esc(ctx.back)}">${esc(t('news.art.backLink'))}</a></p></div>`;
}
