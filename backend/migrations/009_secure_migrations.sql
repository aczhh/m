-- 009: kunci tabel internal runner migrasi dari client.

alter table public._migrations enable row level security;
revoke all on public._migrations from anon, authenticated;
