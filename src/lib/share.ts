/**
 * Boutons de partage sous les articles : de simples liens vers les pages de partage des réseaux.
 * Aucun script ni widget de ces réseaux n'est chargé, donc rien ne piste les visiteurs du site.
 * Les liens marchent sans JavaScript ; « Copier le lien » et « Partager… » (menu du téléphone)
 * s'ajoutent seulement quand le navigateur sait le faire (voir src/scripts/share.ts).
 *
 * Module partagé : rendu serveur (ShareButtons.astro) et navigateur (articles de la page Actualités).
 */
type T = (key: string, vars?: Record<string, string | number>) => string;

export interface ShareInput {
  /** Adresse complète de la page partagée (https://…). */
  url: string;
  /** Titre de la page, repris dans le texte du message. */
  title: string;
  /** Mots-dièse pour X, sans « # », séparés par des virgules. */
  hashtags?: string;
}

const esc = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');

const enc = encodeURIComponent;

/**
 * Adresse à partager d'un article d'actualité : « ?e=<id> » et non « #<id> », car le « # » n'est pas envoyé au serveur.
 * Avec « ?e= », la fonction Cloudflare (functions/[lang]/news/event/index.js) donne au réseau le titre,
 * la description et l'image de l'événement.
 */
export function shareUrl(base: string, id: string, site: string): string {
  return new URL(`${base}?e=${enc(id)}`, site).href;
}

/** Réseaux proposés, dans l'ordre d'affichage. */
export function shareLinks({ url, title, hashtags }: ShareInput): { id: string; name: string; href: string }[] {
  const text = `${title}`;
  return [
    { id: 'whatsapp', name: 'WhatsApp', href: `https://wa.me/?text=${enc(`${text} ${url}`)}` },
    { id: 'facebook', name: 'Facebook', href: `https://www.facebook.com/sharer/sharer.php?u=${enc(url)}` },
    { id: 'linkedin', name: 'LinkedIn', href: `https://www.linkedin.com/sharing/share-offsite/?url=${enc(url)}` },
    {
      id: 'x',
      name: 'X',
      href: `https://x.com/intent/post?url=${enc(url)}&text=${enc(text)}${hashtags ? `&hashtags=${enc(hashtags)}` : ''}`,
    },
    { id: 'telegram', name: 'Telegram', href: `https://t.me/share/url?url=${enc(url)}&text=${enc(text)}` },
  ];
}

const ICON_SHARE =
  '<svg class="share-ico" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/></svg>';
const ICON_LINK =
  '<svg class="share-ico" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/></svg>';

/** Bloc « Partager cet article » (HTML). */
export function shareHtml(input: ShareInput, t: T): string {
  const links = shareLinks(input)
    .map(
      (l) =>
        `<li><a class="share-btn share-btn--${l.id}" href="${esc(l.href)}" target="_blank" rel="noopener noreferrer nofollow" aria-label="${esc(
          t('share.on', { network: l.name }),
        )}">${esc(l.name)}</a></li>`,
    )
    .join('');
  return `<section class="share" aria-labelledby="share-h" data-share data-url="${esc(input.url)}" data-title="${esc(input.title)}">
    <h2 class="share-h" id="share-h">${ICON_SHARE}<span>${esc(t('share.title'))}</span></h2>
    <ul class="share-list">
      <li class="share-js" hidden><button type="button" class="share-btn share-btn--native" data-share-native>${esc(t('share.native'))}</button></li>
      ${links}
      <li class="share-js" hidden><button type="button" class="share-btn share-btn--copy" data-share-copy data-done="${esc(t('share.copied'))}">${ICON_LINK}<span>${esc(
        t('share.copy'),
      )}</span></button></li>
    </ul>
    <p class="share-status visually-hidden" role="status" aria-live="polite"></p>
  </section>`;
}
