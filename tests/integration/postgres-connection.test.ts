import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { Pool } from "pg";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL is required. Copy .env.example to .env and configure the local PostgreSQL connection.");
}

const pool = new Pool({
  connectionString: databaseUrl,
  max: 1,
  connectionTimeoutMillis: 5_000,
  application_name: "nasq-retail-integration-tests",
});

afterAll(async () => {
  await pool.end();
});

describe("PostgreSQL integration", () => {
  it("connects to the configured local database", async () => {
    const result = await pool.query<{ database_name: string; ok: number }>(
      "SELECT current_database() AS database_name, 1 AS ok",
    );

    expect(result.rows[0]?.database_name).toBe("nasq_retail");
    expect(result.rows[0]?.ok).toBe(1);
  });
});
