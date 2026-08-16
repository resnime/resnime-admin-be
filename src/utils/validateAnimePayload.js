import { normalizeEpisodeAiredAt } from "./episodeDate.js";

const animeStringFields = [
  "title_en",
  "title_native",
  "title_romaji",
  "photo",
  "aired",
  "season",
  "type",
  "studio",
  "description",
  "banner_bg_img",
];

export function validateAnimePayload(payload) {
  const details = [];
  const anime = {};

  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return invalid([{ field: "body", message: "Payload must be an object" }]);
  }

  const id = trimString(payload.id);
  if (!/^\d+$/.test(id) || Number(id) <= 0) {
    details.push({
      field: "id",
      message: "MAL ID must be a positive digit string",
    });
  }
  anime.id = id;

  const anilistIdRaw = payload.anilist_id;
  if (anilistIdRaw !== undefined && anilistIdRaw !== null && anilistIdRaw !== "") {
    const anilistId = String(anilistIdRaw).trim();
    if (!/^\d+$/.test(anilistId) || Number(anilistId) <= 0) {
      details.push({
        field: "anilist_id",
        message: "Anilist ID must be a positive digit string",
      });
      anime.anilist_id = null;
    } else {
      anime.anilist_id = Number(anilistId);
    }
  } else {
    anime.anilist_id = null;
  }

  for (const field of animeStringFields) {
    if (typeof payload[field] !== "string") {
      details.push({ field, message: `${field} must be a string` });
      anime[field] = "";
    } else {
      anime[field] = payload[field].trim();
    }
  }

  const rating = Number(payload.rating);
  if (
    typeof payload.rating !== "number" ||
    !Number.isFinite(rating) ||
    rating < 0
  ) {
    details.push({
      field: "rating",
      message: "Rating must be a finite non-negative number",
    });
  }
  anime.rating = rating;

  anime.status = trimString(payload.status);
  if (!["Ongoing", "Finished"].includes(anime.status)) {
    details.push({
      field: "status",
      message: "Status must be Ongoing or Finished",
    });
  }

  if (!Array.isArray(payload.genres)) {
    details.push({ field: "genres", message: "Genres must be an array" });
    anime.genres = [];
  } else {
    anime.genres = normalizeGenres(payload.genres, details);
  }

  if (!Array.isArray(payload.episodes)) {
    details.push({ field: "episodes", message: "Episodes must be an array" });
    anime.episodes = [];
  } else {
    anime.episodes = normalizeEpisodes(payload.episodes, details);
  }

  if (!Array.isArray(payload.characters)) {
    details.push({
      field: "characters",
      message: "Characters must be an array",
    });
    anime.characters = [];
  } else {
    anime.characters = normalizeCharacters(payload.characters, details);
  }

  if (details.length) return invalid(details);
  return { ok: true, value: anime };
}

function invalid(details) {
  return {
    ok: false,
    error: {
      code: "VALIDATION_ERROR",
      message: "Anime payload is invalid",
      details,
    },
  };
}

function trimString(value) {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeGenres(genres, details) {
  const seen = new Set();
  const normalized = [];

  genres.forEach((genre, index) => {
    if (typeof genre !== "string") {
      details.push({
        field: `genres[${index}]`,
        message: "Genre must be a string",
      });
      return;
    }

    const trimmed = genre.trim();
    const key = trimmed.toLowerCase();
    if (trimmed && !seen.has(key)) {
      seen.add(key);
      normalized.push(trimmed);
    }
  });

  return normalized;
}

function normalizeEpisodes(episodes, details) {
  const seenEpisodes = new Set();

  return episodes.map((episode, index) => {
    const normalized = {
      episode_number: Number(episode?.episode_number),
      aired_at: null,
      thumbnail_url: normalizeNullableString(episode?.thumbnail_url),
      links: [],
    };

    if (
      !Number.isInteger(normalized.episode_number) ||
      normalized.episode_number <= 0
    ) {
      details.push({
        field: `episodes[${index}].episode_number`,
        message: "Episode number must be a positive integer",
      });
    } else if (seenEpisodes.has(normalized.episode_number)) {
      details.push({
        field: `episodes[${index}].episode_number`,
        message: "Episode number must be unique within the anime",
      });
    } else {
      seenEpisodes.add(normalized.episode_number);
    }

    if (
      episode?.thumbnail_url !== null &&
      episode?.thumbnail_url !== undefined &&
      typeof episode.thumbnail_url !== "string"
    ) {
      details.push({
        field: `episodes[${index}].thumbnail_url`,
        message: "Thumbnail URL must be a string or null",
      });
    }

    const airedAtResult = normalizeEpisodeAiredAt(episode?.aired_at);
    if (!airedAtResult.ok) {
      details.push({
        field: `episodes[${index}].aired_at`,
        message: "Aired at must be a valid ISO 8601 date string or null",
      });
    }
    normalized.aired_at = airedAtResult.value;

    if (!Array.isArray(episode?.links)) {
      details.push({
        field: `episodes[${index}].links`,
        message: "Links must be an array",
      });
    } else {
      normalized.links = normalizeEpisodeLinks(episode.links, index, details);
    }

    return normalized;
  });
}

function normalizeNullableString(value) {
  if (value === null || value === undefined) return null;
  const trimmed = String(value).trim();
  return trimmed ? trimmed : null;
}

function normalizeEpisodeLinks(links, episodeIndex, details) {
  const seen = new Set();
  const normalized = [];

  links.forEach((link, index) => {
    const embedUrl = link?.embed_url;
    if (typeof embedUrl !== "string" || !embedUrl.trim()) {
      details.push({
        field: `episodes[${episodeIndex}].links[${index}].embed_url`,
        message: "Embed URL must be a non-empty string",
      });
      return;
    }

    const trimmed = embedUrl.trim();
    if (!seen.has(trimmed)) {
      seen.add(trimmed);
      normalized.push({ embed_url: trimmed });
    }
  });

  return normalized;
}

function normalizeCharacters(characters, details) {
  return characters.map((character, index) => {
    const normalized = {
      name: trimString(character?.name),
      photo: trimString(character?.photo),
      role: trimString(character?.role),
      voice_actors: [],
    };

    if (!normalized.name) {
      details.push({
        field: `characters[${index}].name`,
        message: "Character name is required",
      });
    }
    if (typeof character?.photo !== "string") {
      details.push({
        field: `characters[${index}].photo`,
        message: "Character photo must be a string",
      });
    }
    if (!normalized.role) {
      details.push({
        field: `characters[${index}].role`,
        message: "Character role is required",
      });
    }
    if (!Array.isArray(character?.voice_actors)) {
      details.push({
        field: `characters[${index}].voice_actors`,
        message: "Voice actors must be an array",
      });
    } else {
      normalized.voice_actors = normalizeVoiceActors(
        character.voice_actors,
        index,
        details,
      );
    }

    return normalized;
  });
}

function normalizeVoiceActors(voiceActors, characterIndex, details) {
  return voiceActors.map((actor, index) => {
    const normalized = {
      name: trimString(actor?.name),
      photo: trimString(actor?.photo),
      country: trimString(actor?.country),
    };

    if (!normalized.name) {
      details.push({
        field: `characters[${characterIndex}].voice_actors[${index}].name`,
        message: "Voice actor name is required",
      });
    }
    if (typeof actor?.photo !== "string") {
      details.push({
        field: `characters[${characterIndex}].voice_actors[${index}].photo`,
        message: "Voice actor photo must be a string",
      });
    }
    if (typeof actor?.country !== "string") {
      details.push({
        field: `characters[${characterIndex}].voice_actors[${index}].country`,
        message: "Voice actor country must be a string",
      });
    }

    return normalized;
  });
}
