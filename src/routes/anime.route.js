import { Router } from "express";
import {
  TursoNotConfiguredError,
  getTursoClient,
  redactTursoError,
} from "../config/turso.js";
import {
  fetchAnimeByMalId,
  fetchAllAnime,
  upsertAnime,
} from "../services/animePersistence.service.js";
import { validateAnimePayload } from "../utils/validateAnimePayload.js";

export const animeRouter = Router();
export const tursoRouter = Router();

animeRouter.get("/", async (req, res) => {
  try {
    const animes = await fetchAllAnime();
    return res.json({ success: true, data: animes });
  } catch (error) {
    if (error instanceof TursoNotConfiguredError) {
      return res.status(503).json({
        success: false,
        error: { code: "TURSO_NOT_CONFIGURED", message: "Turso database is not configured" },
      });
    }
    return res.status(500).json({
      success: false,
      error: { code: "DATABASE_READ_FAILED", message: "Failed to fetch anime data" },
    });
  }
});

tursoRouter.get("/health", async (_req, res) => {
  try {
    const client = getTursoClient();
    const result = await client.execute(
      "SELECT 1 AS connected, gen_random_uuid() AS generated_id",
    );
    const row = result.rows[0];

    return res.json({
      success: true,
      data: {
        connected: Boolean(row?.connected),
        uuid_supported: Boolean(row?.generated_id),
      },
    });
  } catch (error) {
    if (error instanceof TursoNotConfiguredError) {
      return res.status(503).json({
        success: false,
        error: {
          code: "TURSO_NOT_CONFIGURED",
          message: "Turso database is not configured",
        },
      });
    }

    console.error("Turso health check failed", redactTursoError(error));
    return res.status(503).json({
      success: false,
      error: {
        code: "TURSO_CONNECTION_FAILED",
        message: "Unable to connect to Turso",
      },
    });
  }
});

animeRouter.get("/:malId", async (req, res) => {
  const malId = String(req.params.malId || "").trim();
  if (!/^[1-9]\d*$/.test(malId)) {
    return res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "MAL ID must be a positive digit string",
      },
    });
  }

  try {
    const anime = await fetchAnimeByMalId(malId);
    if (!anime) {
      return res.status(404).json({
        success: false,
        error: {
          code: "ANIME_NOT_FOUND",
          message: "Anime data was not found in Turso",
        },
      });
    }

    return res.json({ success: true, data: anime });
  } catch (error) {
    if (error instanceof TursoNotConfiguredError) {
      return res.status(503).json({
        success: false,
        error: {
          code: "TURSO_NOT_CONFIGURED",
          message: "Turso database is not configured",
        },
      });
    }

    return res.status(500).json({
      success: false,
      error: {
        code: "DATABASE_READ_FAILED",
        message: "Failed to fetch anime data",
      },
    });
  }
});

animeRouter.post("/upsert", async (req, res) => {
  const validation = validateAnimePayload(req.body);
  if (!validation.ok) {
    return res.status(400).json({
      success: false,
      error: validation.error,
    });
  }

  try {
    const result = await upsertAnime(validation.value);
    return res.status(result.operation === "created" ? 201 : 200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    if (error instanceof TursoNotConfiguredError) {
      return res.status(503).json({
        success: false,
        error: {
          code: "TURSO_NOT_CONFIGURED",
          message: "Turso database is not configured",
        },
      });
    }

    return res.status(500).json({
      success: false,
      error: {
        code: "DATABASE_WRITE_FAILED",
        message: "Failed to save anime data",
      },
    });
  }
});

