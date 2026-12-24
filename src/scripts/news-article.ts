/**
 * Page d'article (navigateur) : lit l'identifiant après « # », retrouve l'événement dans les données à jour
 * (GitHub Pages, sinon copie du site, sinon données de la construction) et écrit l'article.
 */
import { fromFeature, makeT, type Lang, type T } from '../lib/quake';
import { fromWorldFeature } from '../lib/world';
import { parseNews } from '../lib/news';
import { buildFeed, rankedItems, type FeedItem } from '../lib/news-front';
import { articleHtml, notFoundHtml, type ArticleCtx } from '../lib/news-article';
import { fetchLiveData } from '../lib/data-url';
import { initSatImages } from '../lib/satellite';
import { initShare } from './share';

export function initArticle(): void {
  const root = document.querySelector<HTMLElement>('[data-news-article]');
  const body = root?.querySelector<HTMLElement>('[data-article-body]');
  if (!root || !body) return;
  const lang = root.dataset.lang as Lang;
  const links: ArticleCtx = JSON.parse(root.dataset.links ?? '{}');
  /** Contours des pays (carte des pays touchés), chargés une fois. */
  const COUNTRIES_URL = '/data/sig/world-countries.json';
  const t: T = makeT(JSON.parse(document.getElementById('news-i18n')?.textContent ?? '{}'));
  const snap = JSON.parse(document.getElementById('news-snapshot')?.textContent ?? '{}');
  let feed: FeedItem[] = [];

  const make = (news: any, live: any[], world: any[]) =>
    buildFeed(parseNews(news ?? {}), (live ?? []).map(fromFeature), (world ?? []).map(fromWorldFeature), lang, t);

  function note(id: string) {
    const tpl = document.querySelector<HTMLTemplateElement>(`template[data-note="${CSS.escape(id)}"]`);
    if (!tpl) return undefined;
    const div = document.createElement('div');
    div.append(tpl.content.cloneNode(true));
    return { html: div.innerHTML, title: tpl.dataset.title || undefined, author: tpl.dataset.author || undefined };
  }

  function show(): void {
    // « #id » (liens du site) ou « ?e=id » (adresse partagée : la fonction Cloudflare y écrit l'aperçu de l'événement)
    const id = decodeURIComponent(location.hash.replace(/^#/, '')) || (new URLSearchParams(location.search).get('e') ?? '');
    const item = feed.find((i) => i.id === id);
    if (!item) {
      body!.innerHTML = notFoundHtml(t, links);
      return;
    }
    body!.innerHTML = articleHtml(item, lang, t, true, links, rankedItems(feed), note(id));
    initSatImages(body!);
    initShare(body!);
    if (!links.shapes && item.src.gdacs?.countries?.length) loadShapes();
    document.title = `${body!.querySelector('h1')?.textContent ?? ''} · SismoAtlas`;
  }

  let shapesLoading = false;
  async function loadShapes(): Promise<void> {
    if (shapesLoading) return;
    shapesLoading = true;
    try {
      const res = await fetch(COUNTRIES_URL);
      if (res.ok) {
        links.shapes = (await res.json()).countries;
        show();
      }
    } catch {
      /* carte de localisation à la place */
    }
  }

  async function features(file: string) {
    try {
      const res = await fetchLiveData(file);
      return res.ok ? await res.json() : null;
    } catch {
      return null;
    }
  }

  async function load(): Promise<void> {
    feed = make(snap.news, snap.live, snap.world);
    show(); // d'abord avec les données de la construction, sans attendre le réseau
    const [news, live, world] = await Promise.all([features('news/30d.json'), features('live/7d.geojson'), features('world/30d.geojson')]);
    if (!news?.metadata?.generated && !live && !world) return;
    feed = make(news?.metadata?.generated ? news : snap.news, live?.features ?? snap.live, world?.features ?? snap.world);
    show();
  }

  window.addEventListener('hashchange', () => {
    show();
    window.scrollTo({ top: 0 });
  });
  load();
}
