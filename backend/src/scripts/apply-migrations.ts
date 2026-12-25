import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { Pool } from "pg";
import { config } from "dotenv";

config({ path: path.join(import.meta.dirname, "../../.env") });
config();

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error("DATABASE_URL tidak ditemukan. Jalankan dari backend/ dengan .env terisi.");
  process.exit(1);
}

const migrationsDir = path.join(import.meta.dirname, "../../migrations");
const args = process.argv.slice(2);
const listOnly = args.includes("--list");
const dryRun = args.includes("--dry-run");
const onlyArg = args.find((a) => a.startsWith("--only="))?.split("=")[1];

const pool = new Pool({ connectionString, ssl: { rejectUnauthorized: false } });

async function main() {
  await pool.query(`
    create table if not exists public._migrations (
      filename text primary key,
      applied_at timestamptz not null default now()
    )
  `);

  const all = (await readdir(migrationsDir))
    .filter((f) => f.endsWith(".sql"))
    .sort();

  if (all.length === 0) {
    console.log("Tidak ada file migrasi.");
    return;
  }

  const applied = new Set(
    (await pool.query<{ filename: string }>(`select filename from public._migrations`)).rows.map(
      (r) => r.filename,
    ),
  );

  const pending = all.filter((f) => !applied.has(f) && (!onlyArg || f.startsWith(onlyArg)));

  console.log(`Total migrasi: ${all.length} | sudah: ${applied.size} | pending: ${pending.length}`);
  for (const file of all) {
    const state = applied.has(file) ? "sudah" : pending.includes(file) ? "PENDING" : "dilewati";
    console.log(`  [${state}] ${file}`);
  }

  if (listOnly || pending.length === 0) return;

  for (const file of pending) {
    const sql = await readFile(path.join(migrationsDir, file), "utf8");
    if (dryRun) {
      console.log(`\n--- DRY RUN ${file} (${sql.length} karakter) ---`);
      continue;
    }

    const client = await pool.connect();
    try {
      console.log(`\n>> ${file}`);
      await client.query("begin");
      await client.query(sql);
      await client.query(`insert into public._migrations (filename) values ($1)`, [file]);
      await client.query("commit");
      console.log(`   ok`);
    } catch (error) {
      await client.query("rollback");
      console.error(`   GAGAL: ${error instanceof Error ? error.message : error}`);
      throw error;
    } finally {
      client.release();
    }
  }

  console.log("\nSelesai.");
}

main()
  .catch(() => {
    process.exitCode = 1;
  })
  .finally(() => pool.end());
