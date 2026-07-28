import test from "node:test";
import assert from "node:assert/strict";
import { validateAnimePayload } from "../src/utils/validateAnimePayload.js";
import {
  buildAnimeWriteStatements,
  generateNestedIds,
} from "../src/services/animePersistence.service.js";

const basePayload = {
  id: "52991",
  title_en: " Frieren: Beyond Journey's End ",
  title_native: " 葬送のフリーレン ",
  title_romaji: " Sousou no Frieren ",
  photo: " https://example.test/poster.jpg ",
  rating: 9.1,
  status: "Finished",
  aired: " Sep 29, 2023 to Mar 22, 2024 ",
  season: " Fall 2023 ",
  type: " TV ",
  studio: " Madhouse ",
  description: " Journey after the ending. ",
  banner_bg_img: " https://example.test/banner.jpg ",
  genres: ["Adventure", " adventure ", "", "Drama"],
  episode_total: 28,
  episodes: [
    {
      id: "ignored-episode-id",
      episode_number: 1,
      thumbnail_url: "",
      links: [
        { id: "ignored-link-id", embed_url: " https://example.test/embed/1 " },
        { embed_url: "https://example.test/embed/1" },
      ],
    },
  ],
  characters: [
    {
      id: "ignored-character-id",
      name: " Frieren ",
      photo: " https://example.test/frieren.jpg ",
      role: " Main ",
      voice_actors: [
        {
          id: "ignored-voice-id",
          name: " Atsumi Tanezaki ",
          photo: " https://example.test/atsumi.jpg ",
          country: " Japan ",
        },
      ],
    },
  ],
};

test("validateAnimePayload trims text, deduplicates genres and embed URLs, and ignores child ids", () => {
  const result = validateAnimePayload(basePayload);

  assert.equal(result.ok, true);
  assert.equal(result.value.title_en, "Frieren: Beyond Journey's End");
  assert.equal(result.value.title_native, "葬送のフリーレン");
  assert.equal(typeof result.value.title_native, "string");
  assert.deepEqual(result.value.genres, ["Adventure", "Drama"]);
  assert.equal(result.value.episodes[0].thumbnail_url, null);
  assert.equal(result.value.episodes[0].aired_at, null);
  assert.deepEqual(result.value.episodes[0].links, [
    { embed_url: "https://example.test/embed/1" },
  ]);
  assert.equal("id" in result.value.episodes[0], false);
  assert.equal("id" in result.value.characters[0], false);
  assert.equal("id" in result.value.characters[0].voice_actors[0], false);
});

test("validateAnimePayload normalizes episode aired_at to ISO strings or null", () => {
  const missing = validateAnimePayload({
    ...basePayload,
    episodes: [{ episode_number: 1, thumbnail_url: null, links: [] }],
  });
  assert.equal(missing.ok, true);
  assert.equal(missing.value.episodes[0].aired_at, null);

  const empty = validateAnimePayload({
    ...basePayload,
    episodes: [{ episode_number: 1, aired_at: "", thumbnail_url: null, links: [] }],
  });
  assert.equal(empty.ok, true);
  assert.equal(empty.value.episodes[0].aired_at, null);

  const valid = validateAnimePayload({
    ...basePayload,
    episodes: [
      {
        episode_number: 1,
        aired_at: "2026-07-26T00:00:00+00:00",
        thumbnail_url: null,
        links: [],
      },
    ],
  });
  assert.equal(valid.ok, true);
  assert.equal(valid.value.episodes[0].aired_at, "2026-07-26T00:00:00Z");
});

test("validateAnimePayload rejects invalid episode aired_at values", () => {
  const result = validateAnimePayload({
    ...basePayload,
    episodes: [
      {
        episode_number: 1,
        aired_at: "26 July 2026",
        thumbnail_url: null,
        links: [],
      },
    ],
  });

  assert.equal(result.ok, false);
  assert.deepEqual(result.error.details, [
    {
      field: "episodes[0].aired_at",
      message: "Aired at must be a valid ISO 8601 date string or null",
    },
  ]);
});

test("validateAnimePayload requires title_native as a string but allows empty values", () => {
  const emptyNative = validateAnimePayload({ ...basePayload, title_native: "" });
  assert.equal(emptyNative.ok, true);
  assert.equal(emptyNative.value.title_native, "");

  const { title_native, ...payloadWithoutNative } = basePayload;
  const missingNative = validateAnimePayload(payloadWithoutNative);
  assert.equal(missingNative.ok, false);
  assert.deepEqual(missingNative.error.details, [
    { field: "title_native", message: "title_native must be a string" },
  ]);
});

test("validateAnimePayload allows an empty voice actor country string", () => {
  const result = validateAnimePayload({
    ...basePayload,
    characters: [
      {
        ...basePayload.characters[0],
        voice_actors: [
          {
            ...basePayload.characters[0].voice_actors[0],
            country: "",
          },
        ],
      },
    ],
  });

  assert.equal(result.ok, true);
  assert.equal(result.value.characters[0].voice_actors[0].country, "");
});

test("validateAnimePayload rejects duplicate episode numbers before database writes", () => {
  const result = validateAnimePayload({
    ...basePayload,
    episodes: [
      { episode_number: 1, thumbnail_url: null, links: [] },
      { episode_number: 1, thumbnail_url: null, links: [] },
    ],
  });

  assert.equal(result.ok, false);
  assert.deepEqual(result.error.details, [
    {
      field: "episodes[1].episode_number",
      message: "Episode number must be unique within the anime",
    },
  ]);
});

test("buildAnimeWriteStatements uses Turso UUIDs for nested rows in deterministic order", () => {
  const validation = validateAnimePayload(basePayload);
  assert.equal(validation.ok, true);

  const statements = buildAnimeWriteStatements({
    anime: validation.value,
    nestedIds: [
      "episode-id",
      "episode-link-id",
      "character-id",
      "anime-character-id",
      "voice-actor-id",
      "character-voice-actor-id",
    ],
  });

  const sql = statements.map((statement) => statement.sql);
  assert.match(sql[0], /PRAGMA foreign_keys = ON/);
  assert.match(sql[1], /INSERT INTO anime_info/);
  assert.match(
    sql[1],
    /id, title_en, title_native, title_romaji, rating/,
  );
  assert.match(sql[1], /title_native = excluded\.title_native/);
  assert.match(sql.at(-2), /INSERT INTO voice_actors/);
  assert.match(sql.at(-1), /INSERT INTO character_voice_actors/);

  assert.equal(
    statements[1].args[2],
    "葬送のフリーレン",
  );
  assert.equal(
    statements[1].args[3],
    "Sousou no Frieren",
  );
  assert.equal(
    statements.find((statement) => /INSERT INTO episodes/.test(statement.sql))
      .args[0],
    "episode-id",
  );
  const episodeInsert = statements.find((statement) => /INSERT INTO episodes/.test(statement.sql));
  assert.match(
    episodeInsert.sql,
    /INSERT INTO episodes \(id, anime_id, episode_number, aired_at, thumbnail_url\) VALUES \(\?, \?, \?, \?, \?\)/,
  );
  assert.deepEqual(episodeInsert.args, [
    "episode-id",
    "52991",
    1,
    null,
    null,
  ]);
  assert.equal(
    statements.find((statement) => /INSERT INTO episode_links/.test(statement.sql))
      .args[0],
    "episode-link-id",
  );
  assert.equal(
    statements.find((statement) => /INSERT INTO characters/.test(statement.sql))
      .args[0],
    "character-id",
  );
  assert.equal(
    statements.find((statement) => /INSERT INTO anime_characters/.test(statement.sql))
      .args[0],
    "anime-character-id",
  );
  assert.equal(
    statements.find((statement) => /INSERT INTO voice_actors/.test(statement.sql))
      .args[0],
    "voice-actor-id",
  );
  assert.equal(
    statements.find((statement) =>
      /INSERT INTO character_voice_actors/.test(statement.sql),
    ).args[0],
    "character-voice-actor-id",
  );
});

test("generateNestedIds asks Turso for UUIDs without Node.js generation", async () => {
  const calls = [];
  const client = {
    async execute(statement) {
      calls.push(typeof statement === "string" ? statement : statement.sql);
      return { rows: [{ id: "generated-id" }] };
    },
  };

  const ids = await generateNestedIds(client, 1);

  assert.deepEqual(ids, ["generated-id"]);
  assert.equal(calls.length, 1);
  assert.match(calls[0], /gen_random_uuid/);
});
