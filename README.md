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
```

Scraper memakai HTML MyAnimeList dengan JSDOM. Persistence anime berjalan dari
Node.js backend ke Turso menggunakan `@libsql/client`; tidak ada auth, queue,
Cloudflare Worker, migration, atau deployment pada admin importer.

`POST /api/anime/upsert` menerima satu payload anime dan membuat atau mengupdate
`anime_info` berdasarkan MAL ID. Nested episodes, links, characters, dan voice
actors diganti dengan payload terbaru dalam write atomik per anime.

