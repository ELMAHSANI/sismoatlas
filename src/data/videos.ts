import type { Lang } from '../i18n/config';

/**
 * Vidéos courtes (reels) de SismoAtlas, aussi publiées sur Instagram (@sismoatlas).
 * Les fichiers sont hébergés sur le site (public/videos/) : aucun lecteur ni script d'Instagram n'est chargé,
 * donc pas de traceur tiers (voir la page Confidentialité). La vidéo ne se télécharge qu'au clic (preload="none").
 * Pour ajouter une vidéo : MP4 720×1280 H.264 « faststart » (< 5 Mo) + affiche JPG 540×960, puis une entrée ici,
 * la plus récente en premier.
 */
export const INSTAGRAM_URL = 'https://www.instagram.com/sismoatlas/';

export interface Video {
  id: string;
  /** Fichier vidéo et affiche, dans public/ */
  src: string;
  poster: string;
  /** Lien du reel sur Instagram */
  instagram: string;
  /** Date de publication (AAAA-MM-JJ) */
  date: string;
  /** Durée en secondes */
  duration: number;
  /** Langue du texte à l'écran */
  screenLang: Lang;
  title: Record<Lang, string>;
  description: Record<Lang, string>;
  /** Sources citées dans la vidéo */
  sources: string;
}

export const VIDEOS: Video[] = [
  {
    id: 'avalanches-cachemire-2026',
    src: '/videos/avalanches-cachemire-2026.mp4',
    poster: '/videos/avalanches-cachemire-2026.jpg',
    instagram: 'https://www.instagram.com/sismoatlas/reel/DhlwbhnsuAT/',
    date: '2026-12-30',
    duration: 30,
    screenLang: 'ar',
    title: {
      fr: 'Avalanches meurtrières au Cachemire indien',
      ar: 'انهيارات ثلجية قاتلة في كشمير الهندية',
      en: 'Deadly avalanches in Indian Kashmir',
    },
    description: {
      fr: 'Quatre jours de neige, du 25 au 29 décembre 2026 : ce qui s’est passé dans la vallée de Gurez et à Machil.',
      ar: 'أربعة أيام من الثلوج بين 25 و29 دجنبر 2026: ما الذي حدث في وادي غوريز وفي ماتشيل.',
      en: 'Four days of snow, 25 to 29 December 2026: what happened in the Gurez valley and at Machil.',
    },
    sources: 'Nation Press, Free Press Kashmir',
  },
  {
    id: 'magnitude-ou-intensite',
    src: '/videos/magnitude-ou-intensite.mp4',
    poster: '/videos/magnitude-ou-intensite.jpg',
    instagram: 'https://www.instagram.com/sismoatlas/reel/DhgZEo1MrTN/',
    date: '2026-12-28',
    duration: 49,
    screenLang: 'ar',
    title: {
      fr: 'Magnitude ou intensité : laquelle fait les dégâts ?',
      ar: 'قوة الزلزال أم شدته: أيهما يحدد الأضرار؟',
      en: 'Magnitude or intensity: which one causes the damage?',
    },
    description: {
      fr: 'De forts séismes peu meurtriers (Tokachi-oki 2003, Iquique 2014) face à des séismes plus faibles et dévastateurs (Agadir 1960, Bam 2003).',
      ar: 'زلازل قوية بخسائر قليلة (توكاتشي-أوكي 2003، إكيكي 2014) مقابل زلازل أضعف ومدمرة (أكادير 1960، بم 2003).',
      en: 'Strong earthquakes with few deaths (Tokachi-oki 2003, Iquique 2014) versus weaker, devastating ones (Agadir 1960, Bam 2003).',
    },
    sources: 'USGS, Wikipedia',
  },
  {
    id: 'seismes-au-maroc',
    src: '/videos/seismes-au-maroc.mp4',
    poster: '/videos/seismes-au-maroc.jpg',
    instagram: 'https://www.instagram.com/sismoatlas/reel/Dhf-frEMVYz/',
    date: '2026-12-28',
    duration: 56,
    screenLang: 'ar',
    title: {
      fr: 'Pourquoi le Maroc tremble, et les 3 gestes à connaître',
      ar: 'لماذا يهتز المغرب؟ والحركات الثلاث التي يجب معرفتها',
      en: 'Why Morocco shakes, and the 3 moves to know',
    },
    description: {
      fr: 'Du séisme d’Al Haouz (8 septembre 2023, 23 h 11) aux plaques Afrique–Eurasie, puis les gestes qui protègent : se baisser, s’abriter, s’agripper.',
      ar: 'من زلزال الحوز (8 شتنبر 2023، الساعة 23:11) إلى الصفيحتين الإفريقية والأوراسية، ثم الحركات التي تحمي: انزل، احمِ رأسك، تمسّك.',
      en: 'From the Al Haouz earthquake (8 September 2023, 23:11) to the Africa–Eurasia plates, then the moves that protect you: drop, cover, hold on.',
    },
    sources: 'USGS, ISC-GEM, Comptes Rendus Géoscience, ShakeOut',
  },
];

export function getVideo(id: string): Video {
  const v = VIDEOS.find((x) => x.id === id);
  if (!v) throw new Error(`Vidéo inconnue : ${id} (src/data/videos.ts)`);
  return v;
}
