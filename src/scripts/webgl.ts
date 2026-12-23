/** Le navigateur sait-il afficher une carte MapLibre (WebGL) ? Sinon, inutile de proposer « Afficher la carte ». */
export function hasWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

/**
 * Carte impossible à afficher (pas de WebGL) : on garde l'aperçu fixe et on remplace le bouton
 * par une phrase, au lieu d'un bouton qui ne mène à rien.
 */
export function showMapFallback(btn: HTMLButtonElement | null, text: string): void {
  if (!btn) return;
  const p = document.createElement('p');
  p.className = 'map-fallback';
  p.textContent = text;
  btn.replaceWith(p);
}
