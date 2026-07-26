export const malSelectors = {
  jsonLd: 'script[type="application/ld+json"]',
  ogImage: 'meta[property="og:image"]',
  ogTitle: 'meta[property="og:title"]',
  title: [
    "h1.title-name strong",
    "h1.title-name",
    'span[itemprop="name"]',
    "h1",
  ],
  poster: [
    'img[itemprop="image"]',
    ".leftside img",
    'meta[property="og:image"]',
  ],
  description: [
    'p[itemprop="description"]',
    '[itemprop="description"]',
    '.js-scrollfix-bottom-rel span[itemprop="description"]',
  ],
  score: ['[itemprop="ratingValue"]', ".score-label", ".score"],
  infoRows: [".leftside .spaceit_pad", "#content .spaceit_pad"],
  infoLabel: ".dark_text",
  infoLinks: "a",
  genreLinks: 'a[href*="/anime/genre/"]',
  bannerCandidates: [
    'meta[property="og:image:secure_url"]',
    ".anime-detail-header-stats img",
    ".anime-slide-block img",
    ".video-promotion img",
  ],
  characterRows: [
    "table.js-anime-character-table tr",
    "div.js-scrollfix-bottom-rel table tr",
    "table tr",
  ],
  characterName: [
    'a[href*="/character/"]',
    'a[href*="myanimelist.net/character/"]',
  ],
  characterImage: [
    'a[href*="/character/"] img',
    'a[href*="myanimelist.net/character/"] img',
    "img[data-src]",
    "img",
  ],
  voiceActorLinks: 'a[href*="/people/"], a[href*="myanimelist.net/people/"]',
  voiceActorImages:
    'a[href*="/people/"] img, a[href*="myanimelist.net/people/"] img, img[data-src]',
  voiceActorRows: "tr.js-anime-character-va-lang",
  voiceActorLanguage: ".js-anime-character-language, small",
};
