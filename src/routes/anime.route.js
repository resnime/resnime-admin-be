import { Router } from "express";
import { TursoNotConfiguredError, getTursoClient, redactTursoError } from "../config/turso.js";
import { upsertAnime } from "../services/animePersistence.service.js";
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
