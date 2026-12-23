/**
 * Lecture des données des actualités au moment de la construction (pages Actualités et article).
 * Fichiers : public/data/news/30d.json (GDACS), live/7d.geojson (Maroc), world/30d.geojson (M ≥ 6),
 * et contours pour les images de localisation (sig/world-land.json, sig/morocco.geojson).
 */
import fs from 'node:fs';
import path from 'node:path';
import { geojsonPath, landDefs } from './locator';

const read = (rel: string): any => {
  try {
    return JSON.parse(fs.readFileSync(path.join(process.cwd(), 'public', 'data', rel), 'utf-8'));
  } catch {
    return null;
  }
};

export function readNewsData() {
  const news = read('news/30d.json') ?? { metadata: {}, events: [] };
  return {
    news,
    live: read('live/7d.geojson')?.features ?? [],
    world: read('world/30d.geojson')?.features ?? [],
  };
}

/** Contours partagés des images (une fois par page). */
export function mapDefs(): string {
  const land = read('sig/world-land.json')?.d ?? '';
  const morocco = geojsonPath(read('sig/morocco.geojson')?.features ?? []);
  return landDefs(land, morocco);
}

/** Surface du Maroc (km²), calculée sur la sphère à partir de sig/morocco.geojson (Natural Earth, territoire complet). */
export function moroccoAreaKm2(): number {
  const R = 6371.0088;
  const rad = Math.PI / 180;
  const ringArea = (c: number[][]) => {
    let a = 0;
    for (let i = 0; i < c.length - 1; i++) {
      const [x1, y1] = c[i];
      const [x2, y2] = c[i + 1];
      a += (x2 - x1) * rad * (2 + Math.sin(y1 * rad) + Math.sin(y2 * rad));
    }
    return Math.abs((a * R * R) / 2);
  };
  let total = 0;
  for (const f of read('sig/morocco.geojson')?.features ?? []) {
    const g = f.geometry;
    const polys = g?.type === 'Polygon' ? [g.coordinates] : g?.type === 'MultiPolygon' ? g.coordinates : [];
    for (const p of polys) p.forEach((ring: number[][], k: number) => (total += k === 0 ? ringArea(ring) : -ringArea(ring)));
  }
  return Math.round(total);
}
