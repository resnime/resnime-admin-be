import { Router } from "express";
import {
  TursoNotConfiguredError,
  getTursoClient,
  redactTursoError,
} from "../config/turso.js";
import {
  fetchAnimeByMalId,
  upsertAnime,
} from "../services/animePersistence.service.js";
import { validateAnimePayload } from "../utils/validateAnimePayload.js";

export const animeRouter = Router();
export const tursoRouter = Router();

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

animeRouter.post("/bulk-upsert", async (req, res) => {
  if (!Array.isArray(req.body?.items)) {
    return res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "items must be an array",
      },
    });
  }

  if (!req.body.items.length) {
    return res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "items must not be empty",
      },
    });
  }

  try {
    getTursoClient();
    return res.json({
      success: true,
      ...(await processBulkUpsertItems(req.body.items)),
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

export async function processBulkUpsertItems(items, upsert = upsertAnime) {
  const results = [];
  const summary = {
    total: items.length,
    succeeded: 0,
    failed: 0,
    created: 0,
    updated: 0,
  };

  for (const [index, item] of items.entries()) {
    const validation = validateAnimePayload(item);
    if (!validation.ok) {
      summary.failed += 1;
      results.push({
        index,
        anime_id:
          typeof item?.id === "string" || typeof item?.id === "number"
            ? String(item.id)
            : null,
        success: false,
        error: validation.error,
      });
      continue;
    }

    try {
      const result = await upsert(validation.value);
      summary.succeeded += 1;
      summary[result.operation] += 1;
      results.push({
        anime_id: validation.value.id,
        success: true,
        operation: result.operation,
      });
    } catch {
      summary.failed += 1;
      results.push({
        anime_id: validation.value.id,
        success: false,
        error: {
          code: "DATABASE_WRITE_FAILED",
          message: "Failed to save anime data",
        },
      });
    }
  }

  return { summary, results };
}
