-- 010: tambahkan kolom expo_push_token pada public.profiles
-- untuk menyimpan ExponentPushToken milik user (Android/iOS).

alter table public.profiles
  add column if not exists expo_push_token text;

grant update (expo_push_token) on public.profiles to authenticated;
