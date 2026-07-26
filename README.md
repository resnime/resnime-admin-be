# Resnime Admin Importer Backend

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

Scraper memakai HTML MyAnimeList dengan JSDOM. Tidak ada database, auth, queue, atau deployment pada MVP 1.
