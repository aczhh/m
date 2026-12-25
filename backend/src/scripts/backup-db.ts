import { mkdir, writeFile } from "node:fs/promises";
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

const pool = new Pool({ connectionString, ssl: { rejectUnauthorized: false } });

const ident = (name: string) => `"${name.replace(/"/g, '""')}"`;
const lit = (value: string) => `'${value.replace(/'/g, "''")}'`;

function stamp() {
  return new Date().toISOString().replace(/[:.]/g, "-");
}

async function main() {
  const dir = path.join(import.meta.dirname, "../../backups", stamp());
  await mkdir(dir, { recursive: true });

  const tables = (
    await pool.query<{ table_name: string }>(
      `select table_name from information_schema.tables
       where table_schema = 'public' and table_type = 'BASE TABLE'
       order by table_name`,
    )
  ).rows.map((r) => r.table_name);

  const counts: Record<string, number> = {};
  for (const table of tables) {
    const res = await pool.query(`select * from public.${ident(table)}`);
    counts[table] = res.rowCount ?? 0;
    await writeFile(
      path.join(dir, `${table}.json`),
      JSON.stringify(res.rows, null, 2),
      "utf8",
    );
  }

  const sequences = (
    await pool.query<{
      sequencename: string;
      last_value: string | null;
      start_value: string;
      increment_by: string;
      min_value: string;
      max_value: string;
      cycle: boolean;
    }>(
      `select sequencename, last_value::text, start_value::text, increment_by::text,
              min_value::text, max_value::text, cycle
       from pg_sequences where schemaname = 'public' order by sequencename`,
    )
  ).rows;

  const columns = (
    await pool.query<{
      relname: string;
      attname: string;
      type: string;
      attnotnull: boolean;
      attidentity: string;
      default_expr: string | null;
    }>(
      `select c.relname, a.attname, format_type(a.atttypid, a.atttypmod) as type,
              a.attnotnull, a.attidentity,
              pg_get_expr(d.adbin, d.adrelid) as default_expr
       from pg_attribute a
       join pg_class c on c.oid = a.attrelid
       join pg_namespace n on n.oid = c.relnamespace
       left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
       where n.nspname = 'public' and c.relkind = 'r'
         and a.attnum > 0 and not a.attisdropped
       order by c.relname, a.attnum`,
    )
  ).rows;

  const ownedSequences = (
    await pool.query<{ seq_name: string; table_name: string; column_name: string }>(
      `select s.relname as seq_name, t.relname as table_name, a.attname as column_name
       from pg_class s
       join pg_depend d on d.objid = s.oid and d.classid = 'pg_class'::regclass
                       and d.deptype in ('i', 'a')
       join pg_class t on t.oid = d.refobjid
       join pg_attribute a on a.attrelid = t.oid and a.attnum = d.refobjsubid
       join pg_namespace n on n.oid = s.relnamespace
       where s.relkind = 'S' and n.nspname = 'public'`,
    )
  ).rows;
  const ownedSeqNames = new Set(ownedSequences.map((s) => s.seq_name));


  const constraints = (
    await pool.query<{ tabel: string; conname: string; def: string }>(
      `select conrelid::regclass::text as tabel, conname, pg_get_constraintdef(oid) as def
       from pg_constraint
       where connamespace = 'public'::regnamespace and conrelid <> 0
       order by tabel, conname`,
    )
  ).rows;

  const indexes = (
    await pool.query<{ indexdef: string }>(
      `select indexdef from pg_indexes
       where schemaname = 'public'
         and indexname not in (
           select conname from pg_constraint where connamespace = 'public'::regnamespace
         )
       order by indexname`,
    )
  ).rows;

  const policies = (
    await pool.query<{
      tablename: string;
      policyname: string;
      permissive: string;
      roles: string;
      cmd: string;
      qual: string | null;
      with_check: string | null;
    }>(
      `select tablename, policyname, permissive, roles::text, cmd, qual, with_check
       from pg_policies where schemaname = 'public'
       order by tablename, policyname`,
    )
  ).rows;

  const rls = (
    await pool.query<{ relname: string; enabled: boolean; forced: boolean }>(
      `select c.relname, c.relrowsecurity as enabled, c.relforcerowsecurity as forced
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind = 'r'
       order by c.relname`,
    )
  ).rows;

  const functions = (
    await pool.query<{ def: string }>(
      `select pg_get_functiondef(p.oid) as def
       from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.prokind = 'f'
       order by p.proname`,
    )
  ).rows;

  const triggers = (
    await pool.query<{ def: string }>(
      `select pg_get_triggerdef(t.oid) as def
       from pg_trigger t
       join pg_class c on c.oid = t.tgrelid
       join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and not t.tgisinternal
       order by c.relname, t.tgname`,
    )
  ).rows;

  const buckets = (
    await pool.query(`select id, name, public, file_size_limit, allowed_mime_types from storage.buckets`)
  ).rows;

  const lines: string[] = [
    `-- Backup skema public KantekMu`,
    `-- Dibuat: ${new Date().toISOString()}`,
    `-- Pulihkan HANYA setelah membaca meta.json. Data ada di <tabel>.json.`,
    "",
  ];

  for (const sequence of sequences) {
    if (ownedSeqNames.has(sequence.sequencename)) continue;
    lines.push(`create sequence if not exists public.${ident(sequence.sequencename)};`);
    if (sequence.last_value !== null) {
      lines.push(
        `select setval('public.${sequence.sequencename}', ${sequence.last_value}, true);`,
      );
    }
  }
  lines.push("");

  for (const table of tables) {
    const cols = columns.filter((c) => c.relname === table);
    const body = cols.map((c) => {
      let line = `  ${ident(c.attname)} ${c.type}`;
      if (c.attidentity === "a") line += " generated always as identity";
      else if (c.attidentity === "d") line += " generated by default as identity";
      else if (c.default_expr) line += ` default ${c.default_expr}`;
      if (c.attnotnull) line += " not null";
      return line;
    });
    lines.push(`create table if not exists public.${ident(table)} (`);
    lines.push(body.join(",\n"));
    lines.push(");");
    lines.push("");
  }

  for (const owned of ownedSequences) {
    const sequence = sequences.find((s) => s.sequencename === owned.seq_name);
    if (!sequence || sequence.last_value === null) continue;
    lines.push(
      `select setval(pg_get_serial_sequence('public.${owned.table_name}', '${owned.column_name}'), ${sequence.last_value}, true);`,
    );
  }
  lines.push("");

  for (const constraint of constraints) {
    lines.push(
      `alter table ${constraint.tabel} add constraint ${ident(constraint.conname)} ${constraint.def};`,
    );
  }
  lines.push("");

  for (const index of indexes) lines.push(`${index.indexdef};`);
  lines.push("");

  for (const row of rls) {
    lines.push(`alter table public.${ident(row.relname)} enable row level security;`);
    if (row.forced) lines.push(`alter table public.${ident(row.relname)} force row level security;`);
  }
  lines.push("");

  for (const policy of policies) {
    let line =
      `create policy ${ident(policy.policyname)} on public.${ident(policy.tablename)}` +
      ` as ${policy.permissive} for ${policy.cmd} to ${policy.roles}`;
    if (policy.qual) line += ` using (${policy.qual})`;
    if (policy.with_check) line += ` with check (${policy.with_check})`;
    lines.push(`${line};`);
  }
  lines.push("");

  for (const fn of functions) {
    lines.push(fn.def);
    lines.push("");
  }

  for (const trigger of triggers) {
    lines.push(`${trigger.def};`);
  }

  await writeFile(path.join(dir, "schema.sql"), lines.join("\n"), "utf8");
  await writeFile(
    path.join(dir, "meta.json"),
    JSON.stringify(
      {
        createdAt: new Date().toISOString(),
        counts,
        sequences: sequences.map((s) => s.sequencename),
        policies: policies.length,
        functions: functions.length,
        triggers: triggers.length,
        storageBuckets: buckets,
        note: "Data per tabel ada di <tabel>.json. schema.sql berisi DDL public.",
      },
      null,
      2,
    ),
    "utf8",
  );

  console.log(`Backup selesai: ${dir}`);
  for (const [table, count] of Object.entries(counts)) {
    console.log(`  ${table}: ${count} baris`);
  }
}

main()
  .catch((error) => {
    console.error("Backup gagal:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
