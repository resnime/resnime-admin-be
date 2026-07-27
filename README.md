# Resnime Admin Importer Backend

Environment backend:

```env
TURSO_DATABASE_URL=libsql://...
TURSO_AUTH_TOKEN=...
```

Credential Turso hanya berada di backend. Jangan menaruh credential Turso di
frontend atau README.

```bash
cd resnime-admin-be
npm install
npm run dev
```

Backend berjalan di:

```text
http://localhost:4000
```

Health check:

```bash
curl http://localhost:4000/api/health
```

Endpoints:

```text
GET  /api/health
GET  /api/turso/health
POST /api/scrape/anime
POST /api/anime/upsert
POST /api/anime/bulk-upsert
```

Scraper memakai HTML MyAnimeList dengan JSDOM. Persistence anime berjalan dari
Node.js backend ke Turso menggunakan `@libsql/client`; tidak ada auth, queue,
Cloudflare Worker, migration, atau deployment pada admin importer.

`POST /api/anime/upsert` menerima satu payload anime dan membuat atau mengupdate
`anime_info` berdasarkan MAL ID. Nested episodes, links, characters, dan voice
actors diganti dengan payload terbaru dalam write atomik per anime.

`POST /api/anime/bulk-upsert` menerima:

```json
{
  "items": [
    {
      "id": "52991",
      "title_en": "Frieren: Beyond Journey's End",
      "title_native": "葬送のフリーレン",
      "title_romaji": "Sousou no Frieren",
      "photo": "",
      "rating": 9.1,
      "status": "Finished",
      "aired": "",
      "season": "",
      "type": "",
      "studio": "",
      "description": "",
      "banner_bg_img": "",
      "genres": [],
      "episodes": [],
      "characters": []
    }
  ]
}
```

`items` wajib array dan tidak boleh kosong. Backend memproses item secara
berurutan, memakai validator dan persistence yang sama dengan single upsert.
Satu anime gagal tidak menghentikan anime berikutnya.

Response sukses selalu status `200`, termasuk partial failure:

```json
{
  "success": true,
  "summary": {
    "total": 3,
    "succeeded": 2,
    "failed": 1,
    "created": 1,
    "updated": 1
  },
  "results": [
    { "anime_id": "52991", "success": true, "operation": "created" },
    {
      "anime_id": "21",
      "success": false,
      "error": {
        "code": "VALIDATION_ERROR",
        "message": "Anime payload is invalid",
        "details": []
      }
    }
  ]
}
```

Jika Turso tidak dikonfigurasi, bulk endpoint mengembalikan `503` sebelum
memproses item. Response error tidak menampilkan raw SQL, URL Turso, auth token,
atau stack trace.
