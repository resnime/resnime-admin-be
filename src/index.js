import { loadEnv } from "./config/env.js";
import express from "express";
import cors from "cors";
import { animeRouter, tursoRouter } from "./routes/anime.route.js";
import { scrapeAnimeRouter } from "./routes/scrapeAnime.route.js";

loadEnv();

const app = express();
const port = process.env.PORT || 4000;
const clientOrigin = process.env.CLIENT_ORIGIN || "http://localhost:5173";

app.use(cors({ origin: [clientOrigin, "http://localhost:5174"] }));
app.use(express.json({ limit: "25mb" }));

app.get("/api/health", (_req, res) => {
  res.json({ success: true, message: "Resnime Admin API is running" });
});

app.use("/api/scrape", scrapeAnimeRouter);
app.use("/api/turso", tursoRouter);
app.use("/api/anime", animeRouter);

app.use((err, _req, res, _next) => {
  if (err?.type === "entity.too.large") {
    return res.status(413).json({
      success: false,
      error: {
        code: "PAYLOAD_TOO_LARGE",
        message: "Request body is too large.",
      },
    });
  }

  res.status(500).json({
    success: false,
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: err.message || "Unexpected server error.",
    },
  });
});

app.listen(port, () => {
  console.log(`Resnime Admin API listening on http://localhost:${port}`);
});
