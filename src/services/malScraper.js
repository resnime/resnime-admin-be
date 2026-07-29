import { JSDOM } from "jsdom";
import { malSelectors } from "../config/malSelectors.js";
import {
  absoluteUrl,
  cleanText,
  episodeTotalFrom,
  firstText,
  imageSrc,
  numberFrom,
  stripMalNoise,
  textFrom,
  uniqueStrings,
} from "../utils/text.js";
import { fetchHtml } from "../utils/fetchHtml.js";

const MAL_BASE_URL = process.env.MAL_BASE_URL || "https://myanimelist.net";

export async function scrapeAnimeById(malId) {
  const detailUrl = `${MAL_BASE_URL}/anime/${malId}`;
  const characterUrl = `${MAL_BASE_URL}/anime/${malId}/_/characters`;
  const detailHtml = await fetchHtml(detailUrl);
  const parsed = parseAnimeDetailHtml(detailHtml, malId, detailUrl);

  try {
    const charactersHtml = await fetchHtml(characterUrl);
    const characterResult = parseCharactersHtml(charactersHtml, characterUrl);
    parsed.data.characters = characterResult.characters;
    parsed.warnings.push(...characterResult.warnings);
  } catch (error) {
    parsed.data.characters = [];
    parsed.warnings.push(`Character scraping failed: ${error.message}`);
  }

  parsed.warnings = uniqueStrings(parsed.warnings);
  return parsed;
}

export function parseAnimeDetailHtml(html, malId, pageUrl) {
  const document = new JSDOM(html).window.document;
  const warnings = [];
  const jsonLd = readJsonLd(document);
  const infoRows = readInfoRows(document);
  const poster = readPoster(document, jsonLd, pageUrl);
  const banner = readBanner(document, pageUrl, poster);

  const data = {
    id: String(malId),
    title_en: infoRows.get("English") || "",
    title_native: readNativeTitle(infoRows),
    title_romaji:
      firstText(document, malSelectors.title) ||
      cleanText(jsonLd?.name || readMeta(document, "og:title")),
    photo: poster,
    rating: readRating(document, jsonLd),
    status: mapStatus(infoRows.get("Status")),
    aired: infoRows.get("Aired") || "",
    season: infoRows.get("Premiered") || "",
    type: infoRows.get("Type") || "",
    studio: readLinkedInfo(document, "Studios", infoRows),
    description: readDescription(document, jsonLd),
    banner_bg_img: banner,
    genres: readGenres(document, infoRows),
    episode_total: episodeTotalFrom(infoRows.get("Episodes")),
    episodes: [],
    characters: [],
  };

  if (!data.title_en) warnings.push("English title was not found.");
  if (!data.title_romaji) warnings.push("Romaji title was not found.");
  if (!data.photo) warnings.push("Poster image was not found.");
  if (!data.rating) warnings.push("MAL rating was not found.");
  if (!data.status && infoRows.get("Status"))
    warnings.push(`Unmapped anime status: ${infoRows.get("Status")}.`);
  if (!data.status && !infoRows.get("Status"))
    warnings.push("Anime status was not found.");
  if (data.episode_total === null)
    warnings.push("Episode total was unknown or not found.");
  if (!data.banner_bg_img)
    warnings.push("Banner image was not found; please fill it manually.");

  return { data, warnings: uniqueStrings(warnings) };
}

export function parseCharactersHtml(html, pageUrl) {
  const document = new JSDOM(html).window.document;
  const rows = selectFirstAvailable(document, malSelectors.characterRows);
  const warnings = [];
  const byKey = new Map();
  let ambiguousVoiceLabels = false;

  for (const row of rows) {
    const characterLink = firstTextMatch(row, malSelectors.characterName);
    const name = textFrom(characterLink);
    if (!name) continue;

    const roleText = readCharacterRole(row, name);
    const characterPhoto = absoluteUrl(
      imageSrc(firstMatch(row, malSelectors.characterImage)),
      pageUrl,
    );
    const { voiceActors, hasAmbiguousLabels } = readVoiceActors(
      row,
      name,
      pageUrl,
    );
    ambiguousVoiceLabels ||= hasAmbiguousLabels;

    const key = `${name}|${roleText}`;
    if (!byKey.has(key)) {
      byKey.set(key, {
        name,
        photo: characterPhoto,
        role: roleText,
        voice_actors: dedupeVoiceActors(voiceActors),
      });
    }
  }

  if (ambiguousVoiceLabels)
    warnings.push(
      "Some voice actor language labels were ambiguous and were not mapped to country.",
    );
  return { characters: [...byKey.values()], warnings };
}

export function mapVoiceActorCountry(label = "") {
  const normalized = cleanText(label).toLowerCase();
  if (normalized.includes("japanese")) return "Japan";
  if (normalized === "english") return "United States";
  if (normalized.includes("portuguese") && normalized.includes("br"))
    return "Brazil";
  if (normalized === "portuguese") return "Portugal";
  if (normalized === "spanish") return "Spain";
  if (normalized === "french") return "France";
  if (normalized === "german") return "Germany";
  if (normalized === "italian") return "Italy";
  if (normalized.includes("korean")) return "South Korea";
  if (normalized.includes("mandarin") || normalized.includes("chinese"))
    return "China";
  return "";
}

function readJsonLd(document) {
  for (const node of document.querySelectorAll(malSelectors.jsonLd)) {
    try {
      const parsed = JSON.parse(node.textContent || "{}");
      if (Array.isArray(parsed)) {
        const anime = parsed.find(
          (item) => item?.["@type"] === "TVSeries" || item?.name,
        );
        if (anime) return anime;
      }
      if (parsed && typeof parsed === "object") return parsed;
    } catch {
      // Invalid JSON-LD should not break scraping.
    }
  }
  return null;
}

function readMeta(document, property) {
  return (
    document
      .querySelector(`meta[property="${property}"]`)
      ?.getAttribute("content") || ""
  );
}

function readInfoRows(document) {
  const rows = new Map();
  for (const row of document.querySelectorAll(
    malSelectors.infoRows.join(","),
  )) {
    const label = row.querySelector(malSelectors.infoLabel);
    if (!label) continue;
    const key = cleanText(label.textContent).replace(/:$/, "");
    label.remove();
    rows.set(key, textFrom(row));
  }
  return rows;
}

function readLinkedInfo(document, label, infoRows) {
  for (const row of document.querySelectorAll(
    malSelectors.infoRows.join(","),
  )) {
    const key = cleanText(
      row.querySelector(malSelectors.infoLabel)?.textContent || "",
    ).replace(/:$/, "");
    if (key !== label) continue;
    const linked = uniqueStrings(
      [...row.querySelectorAll(malSelectors.infoLinks)].map(textFrom),
    );
    return linked.length ? linked.join(", ") : infoRows.get(label) || "";
  }
  return infoRows.get(label) || "";
}

function readNativeTitle(infoRows) {
  for (const label of malSelectors.nativeTitleInfoLabels) {
    const title = infoRows.get(label);
    if (title) return title;
  }
  return "";
}

function readGenres(document, infoRows) {
  const linkedGenres = uniqueStrings(
    [...document.querySelectorAll(malSelectors.genreLinks)].map(textFrom),
  );
  if (linkedGenres.length) return linkedGenres;
  const genreText = infoRows.get("Genres") || infoRows.get("Genre") || "";
  return uniqueStrings(genreText.split(","));
}

function readDescription(document, jsonLd) {
  const fromPage = firstText(document, malSelectors.description);
  return stripMalNoise(fromPage || jsonLd?.description || "");
}

function readRating(document, jsonLd) {
  const fromJson = Number(jsonLd?.aggregateRating?.ratingValue);
  if (Number.isFinite(fromJson)) return fromJson;
  return numberFrom(firstText(document, malSelectors.score));
}

function readPoster(document, jsonLd, pageUrl) {
  const jsonImage = Array.isArray(jsonLd?.image)
    ? jsonLd.image[0]
    : jsonLd?.image;
  if (jsonImage) return absoluteUrl(jsonImage, pageUrl);
  for (const selector of malSelectors.poster) {
    const element = document.querySelector(selector);
    const src = selector.startsWith("meta")
      ? element?.getAttribute("content")
      : imageSrc(element);
    const url = absoluteUrl(src, pageUrl);
    if (url) return url;
  }
  return "";
}

function readBanner(document, pageUrl, poster) {
  for (const selector of malSelectors.bannerCandidates) {
    const element = document.querySelector(selector);
    const src = selector.startsWith("meta")
      ? element?.getAttribute("content")
      : imageSrc(element);
    const url = absoluteUrl(src, pageUrl);
    if (url && url !== poster) return url;
  }
  return "";
}

function mapStatus(status = "") {
  const normalized = cleanText(status).toLowerCase();
  if (normalized === "currently airing") return "Ongoing";
  if (normalized === "finished airing") return "Finished";
  return "";
}

function firstMatch(scope, selectors) {
  for (const selector of selectors) {
    const match = scope.querySelector(selector);
    if (match) return match;
  }
  return null;
}

function firstTextMatch(scope, selectors) {
  for (const selector of selectors) {
    const match = [...scope.querySelectorAll(selector)].find((element) =>
      textFrom(element),
    );
    if (match) return match;
  }
  return null;
}

function readCharacterRole(row, name) {
  const textBlocks = [...row.querySelectorAll(".spaceit_pad, small")]
    .map(textFrom)
    .filter((value) => value && value !== name && !/favorites/i.test(value));
  return (
    textBlocks.find((value) => /^(main|supporting)$/i.test(value)) ||
    textBlocks[0] ||
    ""
  );
}

function readVoiceActors(row, characterName, pageUrl) {
  const vaRows = [...row.querySelectorAll(malSelectors.voiceActorRows)];
  const scopes = vaRows.length
    ? vaRows
    : [...row.querySelectorAll(malSelectors.voiceActorLinks)].map(
        (link) => link.closest("td") || link,
      );
  let hasAmbiguousLabels = false;
  const voiceActors = [];

  for (const scope of scopes) {
    const link =
      scope.querySelector?.(malSelectors.voiceActorLinks) ||
      (scope.matches?.(malSelectors.voiceActorLinks) ? scope : null);
    const vaName = textFrom(link);
    if (!vaName || vaName === characterName) continue;
    const label =
      textFrom(scope.querySelector?.(malSelectors.voiceActorLanguage)) ||
      textFrom(scope.querySelector?.("small"));
    const country = mapVoiceActorCountry(label);
    if (label && !country) hasAmbiguousLabels = true;
    voiceActors.push({
      name: vaName,
      photo: absoluteUrl(
        imageSrc(
          firstMatch(
            scope,
            malSelectors.voiceActorImages
              .split(",")
              .map((selector) => selector.trim()),
          ),
        ),
        pageUrl,
      ),
      country,
    });
  }

  return { voiceActors: dedupeVoiceActors(voiceActors), hasAmbiguousLabels };
}

function dedupeVoiceActors(voiceActors) {
  return [
    ...new Map(
      voiceActors.map((actor) => [
        `${actor.name}|${actor.photo}|${actor.country}`,
        actor,
      ]),
    ).values(),
  ];
}

function selectFirstAvailable(document, selectors) {
  for (const selector of selectors) {
    const matches = [...document.querySelectorAll(selector)];
    if (matches.length) return matches;
  }
  return [];
}
