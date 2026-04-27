import dotenv from "dotenv";
import pg from "pg";

dotenv.config();

const { Pool } = pg;

const useDatabaseUrl = Boolean(process.env.DATABASE_URL);
const sslEnabled = (process.env.DB_SSL || "true").toLowerCase() === "true";
const rejectUnauthorized =
  (process.env.DB_SSL_REJECT_UNAUTHORIZED || "false").toLowerCase() === "true";

const pool = useDatabaseUrl
  ? new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: sslEnabled ? { rejectUnauthorized } : undefined
    })
  : new Pool({
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT || 5432),
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      ssl: sslEnabled ? { rejectUnauthorized } : undefined
    });

async function initDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS images (
      id SERIAL PRIMARY KEY,
      original_name TEXT NOT NULL,
      file_name TEXT NOT NULL,
      file_url TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}

export { pool, initDb };
