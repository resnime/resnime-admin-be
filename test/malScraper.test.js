import test from "node:test";
import assert from "node:assert/strict";
import { validateMalId } from "../src/routes/scrapeAnime.route.js";
import { parseAnimeDetailHtml, parseCharactersHtml, mapVoiceActorCountry } from "../src/services/malScraper.js";

test("validateMalId accepts positive digit strings and rejects invalid values", () => {
  assert.equal(validateMalId("52991").value, "52991");
  assert.equal(validateMalId(52991).value, "52991");
  assert.equal(validateMalId("0").ok, false);
  assert.equal(validateMalId("52a").ok, false);
  assert.equal(validateMalId("").ok, false);
});

test("parseAnimeDetailHtml prefers MAL info rows without inventing missing data", () => {
  const html = `<!doctype html>
    <html>
      <head>
        <meta property="og:image" content="https://cdn.example.test/poster.jpg">
        <script type="application/ld+json">{"name":"Romaji Title","aggregateRating":{"ratingValue":"8.5"},"description":"LD synopsis"}</script>
      </head>
      <body>
        <h1 class="title-name"><strong>Romaji Title</strong></h1>
        <div class="leftside">
          <div class="spaceit_pad"><span class="dark_text">English:</span> English Title</div>
          <div class="spaceit_pad"><span class="dark_text">Japanese:</span> 日本語タイトル</div>
          <div class="spaceit_pad"><span class="dark_text">Episodes:</span> 12</div>
          <div class="spaceit_pad"><span class="dark_text">Status:</span> Currently Airing</div>
          <div class="spaceit_pad"><span class="dark_text">Aired:</span> Jan 1, 2024 to Mar 20, 2024</div>
          <div class="spaceit_pad"><span class="dark_text">Premiered:</span> Winter 2024</div>
          <div class="spaceit_pad"><span class="dark_text">Type:</span> TV</div>
          <div class="spaceit_pad"><span class="dark_text">Studios:</span> <a>Alpha</a>, <a>Beta</a></div>
          <div class="spaceit_pad"><span class="dark_text">Genres:</span> <a>Action</a>, <a>Fantasy</a></div>
        </div>
        <p itemprop="description">Clean synopsis [Written by MAL Rewrite]</p>
      </body>
    </html>`;

  const { data, warnings } = parseAnimeDetailHtml(html, "52991", "https://myanimelist.net/anime/52991");

  assert.equal(data.id, "52991");
  assert.equal(data.title_romaji, "Romaji Title");
  assert.equal(data.title_en, "English Title");
  assert.equal(data.title_native, "日本語タイトル");
  assert.equal(data.rating, 8.5);
  assert.equal(data.status, "Ongoing");
  assert.equal(data.episode_total, 12);
  assert.deepEqual(data.genres, ["Action", "Fantasy"]);
  assert.equal(data.studio, "Alpha, Beta");
  assert.equal(data.banner_bg_img, "");
  assert.match(warnings.join(" "), /Banner/);
});

test("parseAnimeDetailHtml returns an empty native title when MAL omits it", () => {
  const html = `<!doctype html>
    <html>
      <body>
        <h1 class="title-name"><strong>Romaji Title</strong></h1>
        <div class="leftside">
          <div class="spaceit_pad"><span class="dark_text">English:</span> English Title</div>
          <div class="spaceit_pad"><span class="dark_text">Status:</span> Finished Airing</div>
        </div>
      </body>
    </html>`;

  const { data } = parseAnimeDetailHtml(html, "1", "https://myanimelist.net/anime/1");

  assert.equal(data.title_en, "English Title");
  assert.equal(data.title_romaji, "Romaji Title");
  assert.equal(data.title_native, "");
});

test("voice actor country mapping follows MAL language labels used by character pages", () => {
  assert.equal(mapVoiceActorCountry("Japanese"), "Japan");
  assert.equal(mapVoiceActorCountry("English"), "United States");
  assert.equal(mapVoiceActorCountry("Portuguese (BR)"), "Brazil");
  assert.equal(mapVoiceActorCountry("Spanish"), "Spain");
  assert.equal(mapVoiceActorCountry("French"), "France");
  assert.equal(mapVoiceActorCountry("Alien"), "");
});

test("parseCharactersHtml reads each voice actor country from its own MAL language row", () => {
  const html = `<!doctype html>
    <table class="js-anime-character-table">
      <tr>
        <td><a href="https://myanimelist.net/character/1/Tsukasa"><img data-src="/images/tsukasa.jpg"></a></td>
        <td>
          <a href="https://myanimelist.net/character/1/Tsukasa"><h3>Tsukasa</h3></a>
          <div class="spaceit_pad">Main</div>
        </td>
        <td>
          <table class="js-anime-character-va">
            <tr class="js-anime-character-va-lang">
              <td>
                <div class="spaceit_pad">
                  <a href="https://myanimelist.net/people/1/Takeo_Ootsuka">Ootsuka, Takeo</a>
                </div>
                <div class="spaceit_pad js-anime-character-language">Japanese</div>
              </td>
            </tr>
            <tr class="js-anime-character-va-lang">
              <td>
                <div class="spaceit_pad">
                  <a href="https://myanimelist.net/people/2/Jonathon_Ha">Ha, Jonathon</a>
                </div>
                <div class="spaceit_pad js-anime-character-language">English</div>
              </td>
            </tr>
            <tr class="js-anime-character-va-lang">
              <td>
                <div class="spaceit_pad">
                  <a href="https://myanimelist.net/people/3/Daniel_Figueira">Figueira, Daniel</a>
                </div>
                <div class="spaceit_pad js-anime-character-language">Portuguese (BR)</div>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>`;

  const { characters, warnings } = parseCharactersHtml(
    html,
    "https://myanimelist.net/anime/55318/_/characters",
  );

  assert.deepEqual(
    characters[0].voice_actors.map((actor) => [actor.name, actor.country]),
    [
      ["Ootsuka, Takeo", "Japan"],
      ["Ha, Jonathon", "United States"],
      ["Figueira, Daniel", "Brazil"],
    ],
  );
  assert.deepEqual(warnings, []);
});

test("parseCharactersHtml reads absolute MAL character and people links", () => {
  const html = `<!doctype html>
    <table class="js-anime-character-table">
      <tr>
        <td><a href="https://myanimelist.net/character/1/Frieren"><img data-src="/images/frieren.jpg"></a></td>
        <td>
          <a href="https://myanimelist.net/character/1/Frieren"><h3>Frieren</h3></a>
          <div class="spaceit_pad">Main</div>
        </td>
        <td>
          <a href="https://myanimelist.net/people/2/Tanezaki_Atsumi"><img data-src="/images/va.jpg">Tanezaki, Atsumi</a>
          <small>Japanese</small>
        </td>
      </tr>
    </table>`;

  const { characters } = parseCharactersHtml(html, "https://myanimelist.net/anime/52991/_/characters");

  assert.equal(characters.length, 1);
  assert.equal(characters[0].name, "Frieren");
  assert.equal(characters[0].role, "Main");
  assert.equal(characters[0].voice_actors[0].country, "Japan");
});
