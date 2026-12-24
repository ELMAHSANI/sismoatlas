/**
 * Aperçu d'un article d'actualité partagé (titre, description, image) : utilisé par la fonction Cloudflare
 * functions/[lang]/news/event/index.js, qui l'écrit dans les balises Open Graph de la page avant de la servir.
 * Les réseaux (Facebook, WhatsApp, LinkedIn, X, Telegram) n'exécutent pas le JavaScript de la page : sans cela,
 * ils ne verraient que l'aperçu générique de la page d'article.
 *
 * Module sans dépendance au navigateur ni à Astro. Aucun texte inventé : titre et détail viennent de buildFeed,
 * comme sur la page.
 */
import { buildFeed, type FeedItem } from './news-feed';
import { parseNews } from './news';
import { fromFeature, makeT, type Lang } from './quake';
import { fromWorldFeature } from './world';

export interface NewsOg {
  title: string;
  description: string;
  image?: string;
  imageAlt?: string;
  /** Taille connue (carte d'aperçu : 1200 × 630) ; absente pour une image satellite. */
  imageSize?: [number, number];
}

/** Identifiant accepté : m-, w- ou g- suivi de caractères simples (les ids des sources). */
export const OG_ID = /^[mwg]-[A-Za-z0-9:._-]{1,80}$/;

/** Nom de fichier de l'image d'aperçu (même règle que pipeline/news_og.py). */
export const ogFileName = (id: string) => `${id.replace(/[^A-Za-z0-9_-]/g, '_')}.png`;

const LOCALES: Record<Lang, string> = { fr: 'fr-MA', ar: 'ar-MA-u-nu-latn', en: 'en-GB' };

/**
 * @param getJson lit un fichier des données en direct (chemin relatif, ex. « news/30d.json ») ; null si absent.
 * @param fileUrl adresse publique d'un fichier des données en direct (images), ou null si elles ne sont pas en ligne.
 */
export async function newsOg(
  id: string,
  lang: Lang,
  dict: Record<string, string>,
  getJson: (path: string) => Promise<any>,
  fileUrl: (path: string) => string | null,
): Promise<NewsOg | null> {
  if (!OG_ID.test(id)) return null;
  const t = makeT(dict);
  const kind = id[0];
  const [news, live, world, ogIndex] = await Promise.all([
    kind === 'g' ? getJson('news/30d.json') : null,
    kind === 'm' ? getJson('live/7d.geojson') : null,
    kind === 'w' || kind === 'g' ? getJson('world/30d.geojson') : null,
    getJson('news/og/index.json'),
  ]);
  const feed: FeedItem[] = buildFeed(
    parseNews(news ?? {}),
    (live?.features ?? []).map(fromFeature),
    (world?.features ?? []).map(fromWorldFeature),
    lang,
    t,
  );
  const i = feed.find((x) => x.id === id);
  if (!i) return null;
  const title = [i.title, i.detail.split(' · ')[0]].filter(Boolean).join(' · ');
  const date = new Intl.DateTimeFormat(LOCALES[lang], { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(i.time));
  const detail = i.detail || i.title;
  const description = t('share.og.desc', { detail: detail.charAt(0).toLocaleUpperCase(LOCALES[lang]) + detail.slice(1), date, source: i.source });
  const out: NewsOg = { title, description };
  const sat = i.src.gdacs?.sat?.[0];
  const satUrl = sat?.file ? fileUrl(sat.file) : null;
  const hasCard = Array.isArray(ogIndex?.ids) && ogIndex.ids.includes(ogFileName(id).replace(/\.png$/, ''));
  const cardUrl = hasCard ? fileUrl(`news/og/${ogFileName(id)}`) : null;
  if (satUrl) {
    out.image = satUrl;
    out.imageAlt = t('share.og.sat', { title });
  } else if (cardUrl) {
    out.image = cardUrl;
    out.imageAlt = t('news.art.mapLabel', { title });
    out.imageSize = [1200, 630];
  }
  return out;
}
