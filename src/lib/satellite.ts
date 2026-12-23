/**
 * Vraies images satellite des actualités (NASA Worldview / GIBS, satellite VIIRS).
 *
 * Les images sont téléchargées à chaque mise à jour des données (pipeline/news_sat.py) et servies par le site
 * lui-même : la page n'appelle jamais la NASA. Seules les images réellement téléchargées sont listées dans les
 * données (champ « sat » de chaque événement). Si une image ne se charge pas malgré tout, la figure entière
 * disparaît (aucun texte de remplacement) ; dans « À la une », la carte de localisation du site prend sa place.
 *
 * Licence : données des missions NASA libres (CC0 sauf mention contraire), la NASA est citée comme source.
 */
import { esc } from './quake';
import type { NewsEvent, SatImage } from './news';
import { liveDataUrls } from './data-url';

const WORLDVIEW = 'https://worldview.earthdata.nasa.gov/';
export const NASA_POLICY = 'https://www.earthdata.nasa.gov/learn/use-data/data-use-policy';
const LAYERS: Record<SatImage['kind'], string> = {
  true: 'VIIRS_NOAA20_CorrectedReflectance_TrueColor',
  false: 'VIIRS_NOAA20_CorrectedReflectance_BandsM11-I2-I1',
  fire: 'VIIRS_NOAA20_CorrectedReflectance_TrueColor,VIIRS_NOAA20_Thermal_Anomalies_375m_All',
};

/** Les images satellite disponibles pour un événement (vide pour un séisme ou si aucune n'a été téléchargée). */
export function satViews(e: NewsEvent | undefined): SatImage[] {
  if (!e || e.type === 'EQ' || !Array.isArray(e.sat)) return [];
  return e.sat.filter((v) => v && typeof v.file === 'string' && Array.isArray(v.box) && v.box.length === 4 && LAYERS[v.kind]);
}

/** La même vue dans NASA Worldview (source citée en bas d'article). */
export function worldviewUrl(v: SatImage): string {
  const layer = LAYERS[v.kind].replace(/NOAA20/g, v.sat === 'SNPP' ? 'SNPP' : 'NOAA20');
  return `${WORLDVIEW}?v=${v.box.join(',')}&l=${encodeURIComponent(layer)}&t=${v.date}`;
}

/**
 * Figure satellite : l'image et un calque SVG dans la même projection (contours des pays touchés ou repère).
 * `fallback` : contenu affiché si l'image ne vient pas (carte de la une) ; sans lui, la figure est retirée.
 */
export function satFigureHtml(
  v: SatImage,
  opts: { alt: string; color: string; outline?: string; lat?: number; lon?: number; fallback?: string },
): string {
  const [w, s, e, n] = v.box;
  const vb = `${w} ${-n} ${e - w} ${n - s}`;
  const marker =
    opts.lat != null && opts.lon != null && !opts.outline
      ? `<circle cx="${opts.lon}" cy="${-opts.lat}" r="${(e - w) / 60}" fill="none" stroke="${esc(opts.color)}" stroke-width="3" vector-effect="non-scaling-stroke"/>`
      : '';
  const overlay =
    opts.outline || marker
      ? `<svg class="sat-over" viewBox="${vb}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${
          opts.outline ? `<path d="${esc(opts.outline)}" fill="none" stroke="${esc(opts.color)}" stroke-width="2" vector-effect="non-scaling-stroke"/>` : ''
        }${marker}</svg>`
      : '';
  const [src, ...alts] = liveDataUrls(v.file).map((u) => `${u}?d=${v.date}`);
  return `<div class="sat" style="aspect-ratio:${Math.round((e - w) * 100) / 100}/${Math.round((n - s) * 100) / 100}">
    <img class="sat-img" src="${esc(src)}"${alts.length ? ` data-alt-src="${esc(alts.join(' '))}"` : ''} alt="${esc(opts.alt)}" decoding="async">
    ${overlay}${opts.fallback ? `<div class="sat-off">${opts.fallback}</div>` : ''}
  </div>`;
}

/** Image en échec : adresse suivante, puis carte de secours (une) ou retrait de toute la figure (article). */
function failed(img: HTMLImageElement): void {
  const rest = (img.dataset.altSrc ?? '').split(' ').filter(Boolean);
  if (rest.length) {
    img.dataset.altSrc = rest.slice(1).join(' ');
    img.src = rest[0];
    return;
  }
  const box = img.closest('.sat');
  if (box?.querySelector('.sat-off')) box.classList.add('sat-failed');
  else (img.closest('figure') ?? box)?.remove();
}

/** À appeler après chaque rendu (les images sont dans du HTML inséré). */
export function initSatImages(root: ParentNode): void {
  root.querySelectorAll<HTMLImageElement>('img.sat-img').forEach((img) => {
    if (img.dataset.satInit) return;
    img.dataset.satInit = '1';
    img.addEventListener('error', () => failed(img));
    // Échec survenu avant ce script (page construite à l'avance)
    if (img.complete && img.naturalWidth === 0) failed(img);
  });
}
