# KantekMu

Aplikasi pemesanan makanan kantin kampus. Customer memindai QR di meja, memesan
dari beberapa warung sekaligus, lalu membayar lewat QRIS statis milik warung.
Owner mengelola menu, mencetak QR meja, dan memproses pesanan secara realtime.

Proyek mata kuliah **Pemrograman Mobile — Modul 5 (Device Access)**.

---

## 1. Fitur

### Customer

- Daftar/masuk dengan email dan password (Supabase Auth).
- Scan QR meja dengan kamera; nomor meja tersimpan per akun dan bertahan
  setelah aplikasi ditutup.
- Melihat daftar warung, foto warung, dan menu yang tersedia.
- Keranjang lintas warung; satu checkout menghasilkan satu pesanan per warung.
- Checkout atomik lewat RPC `place_order` — harga selalu diambil dari database.
- Melihat gambar QRIS warung dan status pembayaran (`pending` sampai owner
  mengonfirmasi).
- Menandai item yang sudah diterima (per item, bukan per checkout).
- Pull-to-refresh daftar pesanan.

### Owner

- Dashboard pesanan realtime (Supabase Realtime) + bunyi ding untuk pesanan baru.
- Mengubah status item dan mengonfirmasi pembayaran.
- CRUD menu dengan foto (galeri/kamera + kompresi).
- Tab **Profil**: ubah nama warung, unggah foto warung dan gambar QRIS, keluar.
- Halaman **QR Meja**: daftar 10 meja, cetak PDF satu QR per halaman A4, bagikan
  ke WhatsApp; layar tetap menyala dan terang selama QR ditampilkan.

### Aturan bisnis penting

- 1 meja boleh dipindai berkali-kali. Empat orang di satu meja membuat pesanan
  terpisah; tidak ada status "meja terisi".
- Scan meja lain saat keranjang berisi akan meminta konfirmasi dan mengosongkan
  keranjang.
- QR yang dicetak selalu berformat `KANTEKMU:TABLE:<qr_identifier>`. Parser
  menerima QR lama/URL yang memuat kode yang sama, tetapi validasi akhir selalu
  ke database.

---

## 2. Arsitektur

**Supabase adalah satu-satunya backend data dan autentikasi.**

| Kebutuhan | Disediakan oleh |
|---|---|
| Auth | Supabase Auth (email/password) |
| Database | PostgreSQL Supabase + RLS |
| Foto menu/warung/QRIS | Supabase Storage, bucket publik `stall-assets` |
| Pesanan realtime owner | Supabase Realtime (`order_items` INSERT) |
| Checkout atomik | RPC `place_order(p_table_id, p_items)` |

Folder `backend/` **bukan** API aplikasi. Isinya hanya tooling operasional:
dokumentasi OpenAPI, health check database, serta skrip migrasi dan backup yang
memakai `DATABASE_URL`. Endpoint `/api/auth/*` sudah dihapus karena autentikasi
sepenuhnya ditangani Supabase.

```
src/
  app/                     rute expo-router
    (auth)/login.tsx       masuk
    (auth)/register.tsx    daftar
    customer/              dashboard, detail warung, scan QR, keranjang, pesanan
    owner/                 dashboard pesanan, menu, QR meja, profil, setup warung
  components/              komponen UI bersama
  context/AuthContext.tsx  sesi Supabase + profil + role
  features/                lapisan domain (api, provider, helper)
  hooks/                   useProtectedRoute
  shared/                  klien Supabase, tipe, format
  styles/                  StyleSheet halaman auth
backend/
  migrations/              SQL migrasi 001–009
  src/scripts/             apply-migrations, backup-db
  openapi.yaml             spesifikasi endpoint operasional
docs/
  requirements.md          requirement & alur aplikasi
  demo-akhir.html          draft dokumen demo (siap dicetak jadi PDF)
implementation.md          catatan handoff dan log per batch
```

---

## 3. Prasyarat

- Node.js 20+ dan npm (aplikasi root).
- pnpm 10+ (hanya untuk `backend/`).
- Aplikasi **Expo Go** di HP, atau emulator Android/iOS.
- Akun Supabase dengan project aktif.

---

## 4. Environment

Salin contoh lalu isi nilainya. **Jangan commit file `.env`.**

```powershell
Copy-Item .env.example .env
Copy-Item backend/.env.example backend/.env
```

Root `.env` — dibaca aplikasi Expo:

```env
EXPO_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=<publishable-key>
```

`backend/.env` — hanya untuk skrip migrasi/backup dan server tooling:

```env
PORT=3000
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/DATABASE
```

> Anon/publishable key aman dipakai di client karena semua akses data dibatasi
> RLS. Service role key **tidak** dipakai di aplikasi.

---

## 5. Menjalankan aplikasi

Semua perintah aplikasi memakai **npm** dari root repo:

```powershell
npm install
npx expo start
```

- Scan QR di terminal dengan Expo Go (Android) atau kamera (iOS).
- `a` untuk emulator Android, `i` untuk simulator iOS, `w` untuk web.
- Di web, sebagian modul native (kamera, brightness, share PDF) tidak tersedia;
  gunakan HP untuk demo fitur device access.

Typecheck dan lint:

```powershell
npx tsc --noEmit
npx expo lint
```

---

## 6. Tooling backend (pnpm)

```powershell
cd backend
pnpm install
pnpm dev          # http://localhost:3000/docs
```

| Perintah | Fungsi |
|---|---|
| `pnpm dev` | Jalankan server tooling (Swagger, `/`, `/health/db`) |
| `pnpm migrate --list` | Lihat migrasi yang sudah/belum diterapkan |
| `pnpm migrate --dry-run` | Cetak SQL tanpa mengeksekusi |
| `pnpm migrate` | Terapkan semua migrasi yang belum jalan |
| `pnpm migrate --only=008_place_order_rpc.sql` | Terapkan satu migrasi |
| `pnpm backup` | Backup tabel `public.*` ke `backend/backups/<timestamp>/` |
| `pnpm build` | Compile TypeScript ke `backend/dist` |

Migrasi dicatat di tabel `public._migrations` dan dijalankan berurutan:

| File | Isi |
|---|---|
| `001_profiles.sql` | `profiles` (uuid → `auth.users`), trigger profil, RLS |
| `002_orders_user_uuid.sql` | `orders.user_id` menjadi uuid |
| `003_stalls_assets.sql` | Kolom `image_path` dan `qris_image_path` |
| `004_storage.sql` | Bucket `stall-assets` + policy folder per owner |
| `005_policies.sql` | RLS orders, order_items, payments |
| `006_cleanup_seed.sql` | Hapus seed warung/menu, hapus `public.users` |
| `007_realtime.sql` | Publikasi Realtime untuk pesanan |
| `008_place_order_rpc.sql` | RPC checkout atomik |
| `009_secure_migrations.sql` | Kunci tabel `_migrations` |

> Migrasi hanya butuh `DATABASE_URL`. Jalankan dari folder `backend/`.

---

## 7. Akun demo

Akun sudah tersedia di database demo. Password dikelola di Supabase Dashboard
(**Authentication → Users**), bukan disimpan di repo.

| Email | Role | Catatan |
|---|---|---|
| `owner@kantekmu.com` | owner | Pemilik warung "bu diva" |
| `owner@mail.com` | owner | Akun owner tambahan |
| `diva@kantekmu.com` | owner | Akun owner tambahan |
| `usertest1@gmail.com` … `usertest4@gmail.com` | customer | Akun uji |
| `acah@mail.com`, `cah@mail.com` | customer | Akun uji |

Database demo sengaja tidak berisi warung/menu seed selain warung milik
`owner@kantekmu.com`. Owner baru membuat warung sendiri lewat layar
**Setup Warung**. Sepuluh baris `public.tables` dipertahankan sebagai fasilitas
bersama.

---

## 8. Alur demo singkat

1. Masuk sebagai customer → scan QR meja (atau buka halaman QR milik owner dari
   HP lain).
2. Pilih menu dari dua warung → buka keranjang → checkout.
3. Masuk sebagai owner di perangkat kedua → pesanan muncul realtime + ding.
4. Owner ubah status item dan konfirmasi pembayaran.
5. Customer menandai item sudah diterima.

Langkah lengkap 5 menit, peta rubrik, dan daftar pertanyaan asistensi ada di
[`docs/demo-akhir.html`](docs/demo-akhir.html) — buka di browser lalu
**Print → Save as PDF**.

---

## 9. Dokumentasi lain

- [`docs/requirements.md`](docs/requirements.md) — requirement dan alur aplikasi.
- [`implementation.md`](implementation.md) — keputusan teknis, log batch, hasil
  pengujian, dan langkah lanjutan.
- `http://localhost:3000/docs` — Swagger endpoint tooling (setelah `pnpm dev`).

---

## 10. Catatan pengujian

Yang sudah diuji otomatis/terverifikasi lewat database dan build:

- `tsc` root & backend 0 error, `expo lint` bersih.
- `expo export` web dan Android berhasil.
- RPC `place_order` memecah keranjang per warung dan menolak keranjang
  kosong/menu nonaktif.
- RLS: customer hanya melihat pesanannya, owner hanya pesanan warungnya.
- Storage: upload lintas folder owner ditolak, URL publik dapat diakses.
- Generator PDF: 10 halaman, 10 QR berbeda.

Yang perlu dicek manual di HP sebelum demo:

- Izin kamera/galeri, hasil scan QR cetak, dialog share PDF ke WhatsApp.
- Bunyi ding (termasuk mode senyap) dan realtime lintas dua perangkat.
- Pemulihan brightness setelah keluar dari layar QR.
