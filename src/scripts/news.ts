/**
 * Page « Actualités des catastrophes » côté navigateur : données GDACS à jour (GitHub Pages, sinon copie locale),
 * temps relatif, heure du Maroc et filtre par type d'événement.
 */
import { initSatImages } from '../lib/satellite';
import { fromFeature, localTime, makeT, relativeTime, type Lang, type T } from '../lib/quake';
import { fromWorldFeature } from '../lib/world';
import { buildFeed, frontHtml, initCarousel, type FeedItem, type FeedKind } from '../lib/news-front';
import { newsItemHtml, parseNews, splitNews, type NewsEvent } from '../lib/news';
import { fetchLiveData } from '../lib/data-url';

export function initNews(): void {
  const found = document.querySelector<HTMLElement>('[data-news]');
  if (!found) return;
  const root: HTMLElement = found;
  const lang = root.dataset.lang as Lang;
  const t: T = makeT(JSON.parse(document.getElementById('news-i18n')?.textContent ?? '{}'));
  const lists = {
    morocco: root.querySelector<HTMLOListElement>('#news-morocco')!,
    world: root.querySelector<HTMLOListElement>('#news-world')!,
  };
  const counts = {
    morocco: root.querySelector<HTMLElement>('[data-count="morocco"]'),
    world: root.querySelector<HTMLElement>('[data-count="world"]'),
  };
  const updated = root.querySelector<HTMLElement>('[data-news-updated]');
  const frontEl = root.querySelector<HTMLElement>('[data-news-front]');
  const more: Record<Exclude<FeedKind, 'editorial'> | 'article', string> = JSON.parse(frontEl?.dataset.more ?? '{}');
  // Articles de la rédaction mis à la une (rendu serveur) : gardés en tête à chaque mise à jour, jusqu'à leur fin
  const pinned: FeedItem[] = JSON.parse(document.getElementById('news-pinned')?.textContent ?? '[]');
  const chips = [...root.querySelectorAll<HTMLButtonElement>('[data-filter]')];

  const serverEvents: NewsEvent[] = JSON.parse(document.getElementById('news-data')?.textContent ?? '[]');
  let events: NewsEvent[] | null = null; // null : on garde le rendu serveur tant que rien n'est chargé
  let filter = 'all';

  function render(): void {
    if (events) {
      const parts = splitNews(events);
      for (const key of ['morocco', 'world'] as const) {
        const items = parts[key];
        lists[key].innerHTML = items.length
          ? items.map((e) => newsItemHtml(e, lang, t, true)).join('')
          : `<li class="placeholder" data-empty>${t(`news.${key}.empty`)}</li>`;
        if (counts[key]) counts[key]!.textContent = t('news.count', { n: items.length });
      }
    }
    // Filtre par type : on masque les éléments, le message « aucun événement de ce type » apparaît si besoin
    for (const key of ['morocco', 'world'] as const) {
      const items = [...lists[key].querySelectorAll<HTMLLIElement>('li[data-type]')];
      let shown = 0;
      for (const li of items) {
        const ok = filter === 'all' || li.dataset.type === filter;
        li.hidden = !ok;
        if (ok) shown++;
      }
      lists[key].querySelector('[data-none]')?.remove();
      if (items.length && !shown) lists[key].insertAdjacentHTML('beforeend', `<li class="placeholder" data-none>${t('news.filter.none')}</li>`);
    }
  }

  for (const chip of chips) {
    chip.addEventListener('click', () => {
      filter = chip.dataset.filter ?? 'all';
      chips.forEach((c) => c.setAttribute('aria-pressed', String(c === chip)));
      render();
    });
  }

  const features = async (file: string) => {
    try {
      const res = await fetchLiveData(file);
      return res.ok ? ((await res.json()).features ?? []) : null;
    } catch {
      return null;
    }
  };

  async function loadFront(): Promise<void> {
    if (!frontEl) return;
    const [live, world] = await Promise.all([features('live/7d.geojson'), features('world/30d.geojson')]);
    if (!live && !world && !events) return; // rien de neuf : on garde le rendu serveur
    const feed = buildFeed(events ?? serverEvents, (live ?? []).map(fromFeature), (world ?? []).map(fromWorldFeature), lang, t);
    frontEl.innerHTML = frontHtml(feed, lang, t, true, more, Date.now(), pinned);
    initCarousel(frontEl);
    initSatImages(frontEl);
  }

  async function load(): Promise<void> {
    await loadNews();
    await loadFront();
  }

  async function loadNews(): Promise<void> {
    try {
      const res = await fetchLiveData('news/30d.json');
      if (!res.ok) return;
      const data = await res.json();
      if (!data?.metadata?.generated) return; // fichier vide (jamais rempli) : on garde le rendu serveur
      events = parseNews(data);
      if (updated) updated.textContent = t('news.updated', { time: localTime(data.metadata.generated, lang) });
      render();
    } catch {
      /* on garde le rendu serveur */
    }
  }

  // Temps relatif rafraîchi chaque minute
  setInterval(() => {
    root.querySelectorAll<HTMLElement>('[data-rel]').forEach((el) => (el.textContent = relativeTime(el.dataset.rel!, lang)));
  }, 60_000);

  if (frontEl) {
    initCarousel(frontEl);
    initSatImages(frontEl);
  }
  load();
  setInterval(load, 15 * 60_000);
}
