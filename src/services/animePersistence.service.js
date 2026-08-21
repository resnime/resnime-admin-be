import { getTursoClient, redactTursoError } from "../config/turso.js";

export class AnimePersistenceError extends Error {
  constructor(message, options = {}) {
    super(message);
    this.code = options.code || "DATABASE_WRITE_FAILED";
    this.cause = options.cause;
  }
}

export async function upsertAnime(anime) {
  const client = getTursoClient();

  try {
    await client.execute("PRAGMA foreign_keys = ON");
    const existing = await client.execute({
      sql: "SELECT 1 FROM anime_info WHERE id = ? LIMIT 1",
      args: [anime.id],
    });
    const nestedIds = await generateNestedIds(client, countNestedIds(anime));
    const statements = buildAnimeWriteStatements({ anime, nestedIds });

    await client.batch(statements, "write");

    return {
      anime_id: anime.id,
      operation: existing.rows.length ? "updated" : "created",
      counts: {
        episodes: anime.episodes.length,
        episode_links: anime.episodes.reduce(
          (total, episode) => total + episode.links.length,
          0,
        ),
        characters: anime.characters.length,
        voice_actors: anime.characters.reduce(
          (total, character) => total + character.voice_actors.length,
          0,
        ),
      },
    };
  } catch (error) {
    if (error?.code === "TURSO_NOT_CONFIGURED") throw error;
    console.error("Anime persistence failed", redactTursoError(error));
    throw new AnimePersistenceError("Failed to save anime data", { cause: error });
  }
}

export async function fetchAllAnime(client = getTursoClient()) {
  try {
    const result = await client.execute({
      sql: `SELECT id, title_en, photo FROM anime_info ORDER BY title_en ASC`,
      args: [],
    });
    return result.rows.map(row => ({
      id: String(row.id),
      title_en: String(row.title_en || ""),
      photo: String(row.photo || "")
    }));
  } catch (error) {
    if (error?.code === "TURSO_NOT_CONFIGURED") throw error;
    console.error("Anime fetch all failed", redactTursoError(error));
    throw new AnimePersistenceError("Failed to fetch all anime data", { cause: error });
  }
}

export async function fetchAnimeByMalId(malId, client = getTursoClient()) {
  try {
    const animeResult = await client.execute({
      sql: `
        SELECT id, title_en, title_native, title_romaji, rating, aired, status, season, type,
          studio, description, genres, banner_bg_img, photo, anilist_id
        FROM anime_info
        WHERE id = ?
        LIMIT 1
      `,
      args: [malId],
    });
    const animeRow = animeResult.rows[0];
    if (!animeRow) return null;

    const [episodesResult, episodeLinksResult, charactersResult, voiceActorsResult] =
      await Promise.all([
        client.execute({
          sql: `
            SELECT id, episode_number, aired_at, thumbnail_url
            FROM episodes
            WHERE anime_id = ?
            ORDER BY episode_number ASC
          `,
          args: [malId],
        }),
        client.execute({
          sql: `
            SELECT episodes.id AS episode_id, episode_links.embed_url
            FROM episode_links
            JOIN episodes ON episodes.id = episode_links.episode_id
            WHERE episodes.anime_id = ?
            ORDER BY episodes.episode_number ASC
          `,
          args: [malId],
        }),
        client.execute({
          sql: `
            SELECT anime_characters.id AS anime_character_id, characters.name, characters.photo,
              anime_characters.role
            FROM anime_characters
            JOIN characters ON characters.id = anime_characters.character_id
            WHERE anime_characters.anime_id = ?
          `,
          args: [malId],
        }),
        client.execute({
          sql: `
            SELECT character_voice_actors.anime_character_id, voice_actors.name,
              voice_actors.photo, voice_actors.country
            FROM character_voice_actors
            JOIN anime_characters ON anime_characters.id = character_voice_actors.anime_character_id
            JOIN voice_actors ON voice_actors.id = character_voice_actors.voice_actor_id
            WHERE anime_characters.anime_id = ?
          `,
          args: [malId],
        }),
      ]);

    const linksByEpisodeId = groupRowsBy(
      episodeLinksResult.rows,
      "episode_id",
      (row) => ({ embed_url: String(row.embed_url || "") }),
    );
    const voiceActorsByAnimeCharacterId = groupRowsBy(
      voiceActorsResult.rows,
      "anime_character_id",
      (row) => ({
        name: String(row.name || ""),
        photo: String(row.photo || ""),
        country: String(row.country || ""),
      }),
    );

    return {
      id: String(animeRow.id),
      title_en: String(animeRow.title_en || ""),
      title_native: String(animeRow.title_native || ""),
      title_romaji: String(animeRow.title_romaji || ""),
      anilist_id: animeRow.anilist_id ? Number(animeRow.anilist_id) : null,
      photo: String(animeRow.photo || ""),
      rating: Number(animeRow.rating) || 0,
      status: String(animeRow.status || ""),
      aired: String(animeRow.aired || ""),
      season: String(animeRow.season || ""),
      type: String(animeRow.type || ""),
      studio: String(animeRow.studio || ""),
      description: String(animeRow.description || ""),
      banner_bg_img: String(animeRow.banner_bg_img || ""),
      genres: parseGenres(animeRow.genres),
      episode_total: episodesResult.rows.length || null,
      episodes: episodesResult.rows.map((episode) => ({
        episode_number: Number(episode.episode_number),
        aired_at: episode.aired_at ? String(episode.aired_at) : null,
        thumbnail_url: episode.thumbnail_url ? String(episode.thumbnail_url) : null,
        links: linksByEpisodeId.get(String(episode.id)) || [],
      })),
      characters: charactersResult.rows.map((character) => ({
        name: String(character.name || ""),
        photo: String(character.photo || ""),
        role: String(character.role || ""),
        voice_actors:
          voiceActorsByAnimeCharacterId.get(String(character.anime_character_id)) || [],
      })),
    };
  } catch (error) {
    if (error?.code === "TURSO_NOT_CONFIGURED") throw error;
    console.error("Anime fetch failed", redactTursoError(error));
    throw new AnimePersistenceError("Failed to fetch anime data", { cause: error });
  }
}

export function countNestedIds(anime) {
  const episodeCount = anime.episodes.length;
  const linkCount = anime.episodes.reduce(
    (total, episode) => total + episode.links.length,
    0,
  );
  const characterCount = anime.characters.length;
  const voiceActorCount = anime.characters.reduce(
    (total, character) => total + character.voice_actors.length,
    0,
  );

  return episodeCount + linkCount + characterCount + characterCount + voiceActorCount + voiceActorCount;
}

function groupRowsBy(rows, key, mapRow) {
  const byKey = new Map();
  rows.forEach((row) => {
    const id = String(row[key]);
    const group = byKey.get(id) || [];
    group.push(mapRow(row));
    byKey.set(id, group);
  });
  return byKey;
}

function parseGenres(value) {
  try {
    const parsed = JSON.parse(String(value || "[]"));
    return Array.isArray(parsed)
      ? parsed.filter((genre) => typeof genre === "string")
      : [];
  } catch {
    return [];
  }
}

export async function generateNestedIds(client, count) {
  if (count === 0) return [];

  const result = await client.execute({
    sql: `
      WITH RECURSIVE sequence(number) AS (
        SELECT 1
        WHERE ? > 0

        UNION ALL

        SELECT number + 1
        FROM sequence
        WHERE number < ?
      )
      SELECT gen_random_uuid() AS id
      FROM sequence
    `,
    args: [count, count],
  });
  const ids = result.rows.map((row) => String(row.id));

  if (ids.length !== count) {
    throw new AnimePersistenceError("Turso UUID generation returned an unexpected count");
  }

  return ids;
}

export function buildAnimeWriteStatements({ anime, nestedIds }) {
  if (nestedIds.length !== countNestedIds(anime)) {
    throw new AnimePersistenceError("Nested ID count does not match anime payload");
  }

  const allocator = createAllocator(nestedIds);
  const episodeIds = anime.episodes.map(() => allocator.next());
  const episodeLinkIds = anime.episodes.map((episode) =>
    episode.links.map(() => allocator.next()),
  );
  const characterIds = anime.characters.map(() => allocator.next());
  const animeCharacterIds = anime.characters.map(() => allocator.next());
  const voiceActorIds = anime.characters.map((character) =>
    character.voice_actors.map(() => allocator.next()),
  );
  const characterVoiceActorIds = anime.characters.map((character) =>
    character.voice_actors.map(() => allocator.next()),
  );

  const statements = [
    { sql: "PRAGMA foreign_keys = ON", args: [] },
    {
      sql: `
        INSERT INTO anime_info (
          id, title_en, title_native, title_romaji, rating, aired, status, season, type,
          studio, description, genres, banner_bg_img, photo, anilist_id
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          title_en = excluded.title_en,
          title_native = excluded.title_native,
          title_romaji = excluded.title_romaji,
          rating = excluded.rating,
          aired = excluded.aired,
          status = excluded.status,
          season = excluded.season,
          type = excluded.type,
          studio = excluded.studio,
          description = excluded.description,
          genres = excluded.genres,
          banner_bg_img = excluded.banner_bg_img,
          photo = excluded.photo,
          anilist_id = excluded.anilist_id
      `,
      args: [
        anime.id,
        anime.title_en,
        anime.title_native,
        anime.title_romaji,
        anime.rating,
        anime.aired,
        anime.status,
        anime.season,
        anime.type,
        anime.studio,
        anime.description,
        JSON.stringify(anime.genres),
        anime.banner_bg_img,
        anime.photo,
        anime.anilist_id || null,
      ],
    },
    {
      sql: "DELETE FROM episode_links WHERE episode_id IN (SELECT id FROM episodes WHERE anime_id = ?)",
      args: [anime.id],
    },
    { sql: "DELETE FROM episodes WHERE anime_id = ?", args: [anime.id] },
    {
      sql: "DELETE FROM character_voice_actors WHERE anime_character_id IN (SELECT id FROM anime_characters WHERE anime_id = ?)",
      args: [anime.id],
    },
    { sql: "DELETE FROM anime_characters WHERE anime_id = ?", args: [anime.id] },
    {
      sql: "DELETE FROM characters WHERE NOT EXISTS (SELECT 1 FROM anime_characters WHERE anime_characters.character_id = characters.id)",
      args: [],
    },
    {
      sql: "DELETE FROM voice_actors WHERE NOT EXISTS (SELECT 1 FROM character_voice_actors WHERE character_voice_actors.voice_actor_id = voice_actors.id)",
      args: [],
    },
  ];

  anime.episodes.forEach((episode, episodeIndex) => {
    statements.push({
      sql: "INSERT INTO episodes (id, anime_id, episode_number, aired_at, thumbnail_url) VALUES (?, ?, ?, ?, ?)",
      args: [
        episodeIds[episodeIndex],
        anime.id,
        episode.episode_number,
        episode.aired_at,
        episode.thumbnail_url,
      ],
    });

    episode.links.forEach((link, linkIndex) => {
      statements.push({
        sql: "INSERT INTO episode_links (id, episode_id, embed_url) VALUES (?, ?, ?)",
        args: [
          episodeLinkIds[episodeIndex][linkIndex],
          episodeIds[episodeIndex],
          link.embed_url,
        ],
      });
    });
  });

  anime.characters.forEach((character, characterIndex) => {
    statements.push({
      sql: "INSERT INTO characters (id, name, photo) VALUES (?, ?, ?)",
      args: [characterIds[characterIndex], character.name, character.photo],
    });
    statements.push({
      sql: "INSERT INTO anime_characters (id, anime_id, character_id, role) VALUES (?, ?, ?, ?)",
      args: [
        animeCharacterIds[characterIndex],
        anime.id,
        characterIds[characterIndex],
        character.role,
      ],
    });

    character.voice_actors.forEach((actor, actorIndex) => {
      statements.push({
        sql: "INSERT INTO voice_actors (id, name, photo, country) VALUES (?, ?, ?, ?)",
        args: [
          voiceActorIds[characterIndex][actorIndex],
          actor.name,
          actor.photo,
          actor.country,
        ],
      });
      statements.push({
        sql: "INSERT INTO character_voice_actors (id, anime_character_id, voice_actor_id) VALUES (?, ?, ?)",
        args: [
          characterVoiceActorIds[characterIndex][actorIndex],
          animeCharacterIds[characterIndex],
          voiceActorIds[characterIndex][actorIndex],
        ],
      });
    });
  });

  return statements;
}

function createAllocator(ids) {
  let index = 0;
  return {
    next() {
      const id = ids[index];
      index += 1;
      return id;
    },
  };
}
