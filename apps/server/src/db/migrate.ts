import { readdir, readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import pg from "pg";

import { env } from "../env.js";

const currentFile = fileURLToPath(import.meta.url);
const repoRoot = resolve(dirname(currentFile), "../../../..");
const migrationsDir = resolve(repoRoot, "drizzle/migrations");

async function runMigrations(): Promise<void> {
  const client = new pg.Client({ connectionString: env.DATABASE_URL });
  await client.connect();

  try {
    await client.query(`
      create table if not exists schema_migrations (
        version text primary key,
        applied_at timestamptz not null default now()
      )
    `);

    const migrationFiles = (await readdir(migrationsDir))
      .filter((file) => file.endsWith(".sql"))
      .sort();

    for (const file of migrationFiles) {
      const { rowCount } = await client.query(
        "select 1 from schema_migrations where version = $1",
        [file],
      );

      if (rowCount && rowCount > 0) {
        console.log(`Skipping ${file}`);
        continue;
      }

      const sql = await readFile(resolve(migrationsDir, file), "utf8");
      console.log(`Applying ${file}`);

      await client.query("begin");
      try {
        await client.query(sql);
        await client.query("insert into schema_migrations (version) values ($1)", [file]);
        await client.query("commit");
      } catch (error) {
        await client.query("rollback");
        throw error;
      }
    }
  } finally {
    await client.end();
  }
}

runMigrations()
  .then(() => {
    console.log("Migrations complete");
  })
  .catch((error: unknown) => {
    console.error("Migration failed");
    console.error(error);
    process.exitCode = 1;
  });
