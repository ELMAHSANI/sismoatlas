/**
 * Réglages globaux du site.
 */
export const SITE = {
  name: 'SismoAtlas',
  /**
   * Afficher TOUS les contenus marqués `draft: true` (avec un badge « Brouillon »).
   * `false` en ligne : un brouillon inachevé (« [À COMPLÉTER] ») ne doit pas être montré au public.
   * Mettre `true` seulement en local, pour relire les pages provisoires.
   */
  showDrafts: false,
  /**
   * Collections dont les brouillons restent affichés (badge « Brouillon », indexables et dans le sitemap) :
   * le guide de sécurité et les pages légales, presque terminés et indispensables au site.
   * Les fiches, articles « Comprendre » et « Vrai ou faux » restent masqués tant qu'ils sont en brouillon.
   */
  draftsShownIn: ['guide', 'pages'] as readonly string[],
  /**
   * Jetons de validation des moteurs de recherche (publics par nature : ils figurent dans la page).
   * Une variable Cloudflare PUBLIC_GOOGLE_SITE_VERIFICATION / PUBLIC_BING_SITE_VERIFICATION les remplace si elle existe.
   * Ne pas supprimer : Google et Bing revérifient régulièrement leur présence.
   */
  googleSiteVerification: 'LB6Y5hWuNaAEvaVx3kjIYxrPxf_V6hIUMVtC-z9iEoE',
  bingSiteVerification: '800A7E984458552BEE0815A1F86B7E6A',
  /**
   * Clé IndexNow (publique par nature) : prouve aux moteurs (Bing, Yandex, Seznam, Naver…) que les annonces
   * de pages viennent bien du site. Le fichier public/<clé>.txt doit contenir exactement cette valeur.
   * Utilisée par scripts/indexnow.mjs (workflow .github/workflows/indexnow.yml).
   */
  indexNowKey: '72ff3ba9dbf9d6135db43bafb99154b2',
  /** Adresse de contact publique du site. */
  contactEmail: 'sismoatlas@gmail.com',
  /** Canal Telegram public : chaque nouveau séisme y est publié automatiquement (Worker sismoatlas-telegram). */
  telegramChannel: 'https://t.me/sismoatlas',
  /** Licence des contenus éditoriaux. */
  contentLicense: 'CC BY 4.0',
  contentLicenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
} as const;
