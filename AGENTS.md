# Resnime Admin Importer Backend

- Project ini adalah scraper backend Resnime Admin Importer.
- Stack: Node.js, Express, JSDOM, JavaScript ESM.
- Jangan menggunakan TypeScript.
- Jangan menggunakan browser automation.
- Jangan menggunakan Jikan atau MyAnimeList API resmi.
- Selector MyAnimeList harus terpusat di `src/config/malSelectors.js`.
- Jangan menambahkan database, Turso, Cloudflare Worker, authentication, batch import, atau streaming scraper pada MVP 1.
- Backend hanya scrape dan normalize data.
- Backend tidak generate episodes.
- Backend tidak scrape embed URL.
- Missing data tidak boleh ditebak.
- Kontrak response API tidak boleh diubah tanpa persetujuan.
