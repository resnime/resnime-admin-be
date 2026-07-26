import express from "express";
import cors from "cors";
import { scrapeAnimeRouter } from "./routes/scrapeAnime.route.js";

const app = express();
const port = process.env.PORT || 4000;
const clientOrigin = process.env.CLIENT_ORIGIN || "http://localhost:5173";

app.use(cors({ origin: clientOrigin }));
app.use(express.json({ limit: "1mb" }));

app.get("/api/health", (_req, res) => {
  res.json({ success: true, message: "Resnime Admin API is running" });
});

app.use("/api/scrape", scrapeAnimeRouter);

app.use((err, _req, res, _next) => {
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
