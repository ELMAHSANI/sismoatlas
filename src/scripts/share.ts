/**
 * Boutons de partage (navigateur) : « Copier le lien » et « Partager… » (menu de partage du téléphone).
 * Les liens vers les réseaux marchent sans ce script. Un seul écouteur pour toute la page,
 * y compris les blocs ajoutés plus tard (articles de la page Actualités, remplis dans le navigateur).
 */
let ready = false;

/** Montre les boutons que le navigateur sait faire marcher, dans `root` (la page par défaut). */
export function initShare(root: ParentNode = document): void {
  root.querySelectorAll<HTMLElement>('[data-share] .share-js').forEach((li) => {
    const native = li.querySelector('[data-share-native]');
    if (native) li.hidden = typeof navigator.share !== 'function';
    else li.hidden = !navigator.clipboard?.writeText;
  });
  if (ready) return;
  ready = true;
  document.addEventListener('click', async (ev) => {
    const btn = (ev.target as Element | null)?.closest<HTMLButtonElement>('[data-share-copy], [data-share-native]');
    const box = btn?.closest<HTMLElement>('[data-share]');
    if (!btn || !box) return;
    const url = box.dataset.url ?? location.href;
    const title = box.dataset.title ?? document.title;
    if (btn.hasAttribute('data-share-native')) {
      try {
        await navigator.share({ title, url });
      } catch {
        /* partage annulé par le visiteur */
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      const label = btn.querySelector('span');
      const status = box.querySelector<HTMLElement>('.share-status');
      const done = btn.dataset.done ?? '';
      if (label) {
        const before = label.textContent;
        label.textContent = done;
        btn.classList.add('is-done');
        setTimeout(() => {
          label.textContent = before;
          btn.classList.remove('is-done');
        }, 2000);
      }
      if (status) status.textContent = done;
    } catch {
      /* presse-papiers refusé : les autres boutons restent utilisables */
    }
  });
}
