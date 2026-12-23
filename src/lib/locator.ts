/**
 * Images de localisation des actualités : petite carte SVG (projection équirectangulaire, x = longitude,
 * y = −latitude) centrée sur l'événement, avec un repère à la couleur du niveau d'alerte.
 * Les contours (terres Natural Earth 1:110m, domaine public ; Maroc complet, Natural Earth édition
 * « point de vue du Maroc ») sont écrits une seule fois dans la page (landDefs) et réutilisés par chaque image.
 */
import { esc } from './quake';

/** Contours partagés, à placer une fois dans la page. */
export function landDefs(landD: string, moroccoD: string): string {
  return `<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><defs>
    <path id="nf-land" d="${esc(landD)}"/><path id="nf-ma" vector-effect="non-scaling-stroke" d="${esc(moroccoD)}"/></defs></svg>`;
}

/** Contour du Maroc (GeoJSON) → chemin SVG dans la même projection. */
export function geojsonPath(features: any[], precision = 3): string {
  const f = 10 ** precision;
  const r = (v: number) => Math.round(v * f) / f;
  let d = '';
  const ring = (c: number[][]) => {
    d += c.map(([x, y], i) => `${i ? 'L' : 'M'}${r(x)} ${r(-y)}`).join('') + 'Z';
  };
  for (const ft of features) {
    const g = ft.geometry;
    if (!g) continue;
    const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
    for (const p of polys) for (const c of p) ring(c);
  }
  return d;
}

/**
 * Carte de localisation. `local` : cadrage serré (Maroc et alentours, contour du Maroc détaillé) ;
 * sinon cadrage large. `color` : couleur CSS du repère.
 */
export function locatorSvg(lat: number, lon: number, color: string, local: boolean, label: string): string {
  const w = local ? 10 : 80;
  const h = w * 0.6;
  const cx = Math.max(-180 + w / 2, Math.min(180 - w / 2, lon));
  const cy = Math.max(-85 + h / 2, Math.min(85 - h / 2, lat));
  const x0 = cx - w / 2;
  const y0 = -cy - h / 2;
  const step = local ? 2 : 10;
  let grid = '';
  for (let g = Math.ceil(x0 / step) * step; g <= x0 + w; g += step) grid += `M${g} ${y0}V${y0 + h}`;
  for (let g = Math.ceil(y0 / step) * step; g <= y0 + h; g += step) grid += `M${x0} ${g}H${x0 + w}`;
  const r = w / 45;
  return `<svg class="nf-map" viewBox="${x0} ${y0} ${w} ${h}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${esc(label)}">
    <rect x="${x0}" y="${y0}" width="${w}" height="${h}" class="nf-sea"/>
    <path d="${grid}" class="nf-grid-lines" vector-effect="non-scaling-stroke"/>
    <use href="#nf-land" class="nf-landfill"/>
    ${local ? '<use href="#nf-ma" class="nf-ma"/>' : ''}
    <circle cx="${lon}" cy="${-lat}" r="${r * 2.6}" fill="${esc(color)}" opacity="0.25" class="nf-pulse"/>
    <circle cx="${lon}" cy="${-lat}" r="${r}" fill="${esc(color)}" stroke="#fff" stroke-width="2" vector-effect="non-scaling-stroke"/>
  </svg>`;
}
