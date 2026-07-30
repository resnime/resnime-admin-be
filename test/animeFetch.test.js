import test from "node:test";
import assert from "node:assert/strict";
import { fetchAnimeByMalId } from "../src/services/animePersistence.service.js";

test("fetchAnimeByMalId reads anime and nested Turso rows by MAL ID", async () => {
  const calls = [];
  const client = {
    async execute(statement) {
      calls.push(statement);
      if (/FROM anime_info/.test(statement.sql)) {
        return {
          rows: [
            {
              id: "52991",
              title_en: "Frieren",
              title_native: "葬送のフリーレン",
              title_romaji: "Sousou no Frieren",
              photo: "poster.jpg",
              rating: 9.1,
              status: "Finished",
              aired: "Sep 2023",
              season: "Fall 2023",
              type: "TV",
              studio: "Madhouse",
              description: "Journey.",
              banner_bg_img: "banner.jpg",
              genres: '["Adventure","Drama"]',
            },
          ],
        };
      }
      if (/FROM episodes/.test(statement.sql)) {
        return {
          rows: [
            {
              id: "episode-1",
              episode_number: 1,
              aired_at: "2023-09-29T00:00:00Z",
              thumbnail_url: null,
            },
          ],
        };
      }
      if (/FROM episode_links/.test(statement.sql)) {
        return { rows: [{ episode_id: "episode-1", embed_url: "https://example.test/embed" }] };
      }
      if (/FROM anime_characters/.test(statement.sql)) {
        return {
          rows: [
            {
              anime_character_id: "anime-character-1",
              name: "Frieren",
              photo: "frieren.jpg",
              role: "Main",
            },
          ],
        };
      }
      if (/FROM character_voice_actors/.test(statement.sql)) {
        return {
          rows: [
            {
              anime_character_id: "anime-character-1",
              name: "Atsumi Tanezaki",
              photo: "atsumi.jpg",
              country: "Japan",
            },
          ],
        };
      }
      return { rows: [] };
    },
  };

  const anime = await fetchAnimeByMalId("52991", client);

  assert.equal(calls[0].args[0], "52991");
  assert.equal(anime.id, "52991");
  assert.deepEqual(anime.genres, ["Adventure", "Drama"]);
  assert.deepEqual(anime.episodes, [
    {
      episode_number: 1,
      aired_at: "2023-09-29T00:00:00Z",
      thumbnail_url: null,
      links: [{ embed_url: "https://example.test/embed" }],
    },
  ]);
  assert.deepEqual(anime.characters, [
    {
      name: "Frieren",
      photo: "frieren.jpg",
      role: "Main",
      voice_actors: [
        {
          name: "Atsumi Tanezaki",
          photo: "atsumi.jpg",
          country: "Japan",
        },
      ],
    },
  ]);
});

test("fetchAnimeByMalId returns null when MAL ID is not stored", async () => {
  const anime = await fetchAnimeByMalId("1", {
    async execute() {
      return { rows: [] };
    },
  });

  assert.equal(anime, null);
});
