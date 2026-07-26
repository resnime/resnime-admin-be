import { Router } from "express";
import { FetchHtmlError } from "../utils/fetchHtml.js";
import { scrapeAnimeById } from "../services/malScraper.js";

export const scrapeAnimeRouter = Router();

export function validateMalId(malId) {
  if (malId === undefined || malId === null) {
    return { ok: false, message: "malId is required." };
  }

  const value = String(malId).trim();
  if (!/^\d+$/.test(value) || Number(value) <= 0) {
    return { ok: false, message: "malId must be a positive number." };
  }

  return { ok: true, value };
}

scrapeAnimeRouter.post("/anime", async (req, res) => {
  const validation = validateMalId(req.body?.malId);
  if (!validation.ok) {
    return res.status(400).json({
      success: false,
      error: { code: "INVALID_MAL_ID", message: validation.message },
    });
  }

  try {
    const result = await scrapeAnimeById(validation.value);
    return res.json({ success: true, ...result });
  } catch (error) {
    const status = error instanceof FetchHtmlError ? error.status : 500;
    const code = error instanceof FetchHtmlError ? error.code : "SCRAPE_FAILED";
    return res.status(status).json({
      success: false,
      error: {
        code,
        message: error.message || "Failed to scrape anime.",
      },
    });
  }
});
