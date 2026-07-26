import { createClient } from "@libsql/client";

let client;

export class TursoNotConfiguredError extends Error {
  constructor() {
    super("Turso database is not configured");
    this.code = "TURSO_NOT_CONFIGURED";
  }
}

export function getTursoClient() {
  const url = process.env.TURSO_DATABASE_URL;
  const authToken = process.env.TURSO_AUTH_TOKEN;

  if (!url || !authToken) {
    throw new TursoNotConfiguredError();
  }

  if (!client) {
    client = createClient({ url, authToken });
  }

  return client;
}

export function redactTursoError(error) {
  return {
    name: error?.name,
    code: error?.code,
    message: error?.message,
  };
}
