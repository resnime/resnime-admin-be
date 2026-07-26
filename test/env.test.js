import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("loadEnv loads Turso values from local .env without requiring shell exports", async () => {
  const originalUrl = process.env.TURSO_DATABASE_URL;
  const originalToken = process.env.TURSO_AUTH_TOKEN;
  const originalCwd = process.cwd();
  const tempDir = await mkdtemp(join(tmpdir(), "resnime-env-"));

  try {
    delete process.env.TURSO_DATABASE_URL;
    delete process.env.TURSO_AUTH_TOKEN;
    await writeFile(
      join(tempDir, ".env"),
      "TURSO_DATABASE_URL=libsql://example.test\nTURSO_AUTH_TOKEN=test-token\n",
    );
    process.chdir(tempDir);

    const { loadEnv } = await import(`../src/config/env.js?${Date.now()}`);
    loadEnv();

    assert.equal(process.env.TURSO_DATABASE_URL, "libsql://example.test");
    assert.equal(process.env.TURSO_AUTH_TOKEN, "test-token");
  } finally {
    process.chdir(originalCwd);
    restoreEnv("TURSO_DATABASE_URL", originalUrl);
    restoreEnv("TURSO_AUTH_TOKEN", originalToken);
    await rm(tempDir, { recursive: true, force: true });
  }
});

function restoreEnv(name, value) {
  if (value === undefined) {
    delete process.env[name];
    return;
  }

  process.env[name] = value;
}
