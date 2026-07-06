import pg from "pg";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = fileURLToPath(new URL(".", import.meta.url));

// Enforce standard DB configurations with overrides via environment variables
const dbConfig: pg.PoolConfig = {
  host: process.env.DB_HOST ?? "localhost",
  port: parseInt(process.env.DB_PORT ?? "5435", 10),
  user: process.env.DB_USER ?? "postgres",
  password: process.env.DB_PASSWORD ?? "postgres_password",
  database: process.env.DB_NAME ?? "osm_gis_test",
  max: 20, // Max connection pool size
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
};

export const pool = new pg.Pool(dbConfig);

/**
 * Execute a query on the database connection pool.
 *
 * @param text SQL query string
 * @param params Query arguments
 * @returns Query result rows
 */
export async function query<T extends pg.QueryResultRow = any>(
  text: string,
  params?: any[]
): Promise<pg.QueryResult<T>> {
  return pool.query<T>(text, params);
}

/**
 * Reads and executes the schema.sql migration commands to initialize
 * tables and indexes.
 */
export async function runSchema(): Promise<void> {
  const schemaPath = join(__dirname, "schema.sql");
  const schemaSQL = readFileSync(schemaPath, "utf-8");

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(schemaSQL);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw new Error(`Failed to apply schema migration: ${(error as Error).message}`);
  } finally {
    client.release();
  }
}
