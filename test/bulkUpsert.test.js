import test from "node:test";
import assert from "node:assert/strict";
import { processBulkUpsertItems } from "../src/routes/anime.route.js";

const validAnime = (id) => ({
  id,
  title_en: `Title ${id}`,
  title_native: "",
  title_romaji: "",
  photo: "",
  rating: 1,
  status: "Finished",
  aired: "",
  season: "",
  type: "",
  studio: "",
  description: "",
  banner_bg_img: "",
  genres: [],
  episodes: [],
  characters: [],
});

test("processBulkUpsertItems records item failures and keeps processing sequentially", async () => {
  const calls = [];
  const result = await processBulkUpsertItems(
    [validAnime("1"), { ...validAnime("2"), status: "Bad" }, validAnime("3")],
    async (anime) => {
      calls.push(anime.id);
      return { anime_id: anime.id, operation: anime.id === "1" ? "created" : "updated" };
    },
  );

  assert.deepEqual(calls, ["1", "3"]);
  assert.deepEqual(result.summary, {
    total: 3,
    succeeded: 2,
    failed: 1,
    created: 1,
    updated: 1,
  });
  assert.deepEqual(
    result.results.map((item) => ({ anime_id: item.anime_id, success: item.success, operation: item.operation })),
    [
      { anime_id: "1", success: true, operation: "created" },
      { anime_id: "2", success: false, operation: undefined },
      { anime_id: "3", success: true, operation: "updated" },
    ],
  );
});
