# Deploy Risol Yummy ke Vercel

## Yang berubah

Vercel tidak menjalankan PHP, jadi API-nya ditulis ulang ke Node serverless. **Frontend tidak disentuh sama sekali.**

| File | Fungsi |
|---|---|
| `api/index.js` | API Node — padanan 1:1 dari `api/index.php` (13 aksi, validasi sama) |
| `vercel.json` | Rewrite `/api/index.php` → `/api`, jadi `store.js` tetap jalan tanpa diubah |
| `package.json` | Dependensi `mysql2` + `bcryptjs` |
| `.vercelignore` | Cegah `database.sql` dan file PHP ikut terupload |
| `dev-server.cjs` | Tes API Node lokal: `node dev-server.cjs` → `http://localhost:3000` |
| `database.sql` | Dump database, untuk diimpor ke MySQL eksternal |

`api/index.php` dan `api/config.php` tetap ada untuk XAMPP. Dua-duanya jalan berdampingan.

## Yang kamu butuh

Vercel tidak menyediakan MySQL. Butuh database MySQL dari luar, gratis:

- **TiDB Cloud Serverless** — 5 GB gratis, kompatibel MySQL. Rekomendasi.
- Alternatif: Aiven free MySQL (1 GB), filess.io.

Akun Vercel gratis sudah cukup.

## Langkah 1 — Buat database di TiDB Cloud

1. Daftar di `https://tidbcloud.com` → **Create Cluster** → **Serverless**.
2. Region: `ap-southeast-1` (Singapura, terdekat).
3. Setelah cluster jadi, klik **Connect** → catat:
   - `Host`: `gateway01.ap-southeast-1.prod.aws.tidbcloud.com`
   - `Port`: `4000`
   - `User`: `xxxxxxxxxxxx.root`
   - `Password`: klik **Generate Password**
4. Buat database kosong:

```sql
CREATE DATABASE risol_yummy_web CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

## Langkah 2 — Impor data

Dari folder proyek, pakai `mysql` client (ada di `C:\xampp\mysql\bin`):

```bash
cd C:/xampp/htdocs/risol-yummy-app

/c/xampp/mysql/bin/mysql.exe \
  --host gateway01.ap-southeast-1.prod.aws.tidbcloud.com \
  --port 4000 \
  --user 'xxxxxxxxxxxx.root' \
  --password \
  --ssl-mode=VERIFY_IDENTITY \
  risol_yummy_web < database.sql
```

Cek hasilnya:

```bash
/c/xampp/mysql/bin/mysql.exe -h gateway01... -P 4000 -u 'xxxx.root' -p --ssl-mode=VERIFY_IDENTITY risol_yummy_web \
  -e "SHOW TABLES; SELECT COUNT(*) FROM products;"
```

Harus muncul 5 tabel dan `products = 4`.

> TiDB menerima `FOREIGN KEY` di dump tapi tidak menegakkannya. Aplikasi tidak bergantung pada itu, jadi aman.

## Langkah 3 — Push ke GitHub

```bash
cd C:/xampp/htdocs/risol-yummy-app
git init
git add .
git commit -m "Risol Yummy siap deploy Vercel"
git remote add origin https://github.com/USERNAME/risol-yummy-app.git
git push -u origin main
```

`.gitignore` sudah mengecualikan `node_modules`, `.env`, dan `.vercel`.

## Langkah 4 — Import ke Vercel

1. `https://vercel.com/new` → **Import Git Repository** → pilih repo.
2. Framework Preset: **Other**. Build Command: kosongkan. Output Directory: kosongkan.
3. Buka **Environment Variables**, isi 7 baris ini:

| Key | Value |
|---|---|
| `DB_HOST` | host TiDB |
| `DB_PORT` | `4000` |
| `DB_USER` | user TiDB |
| `DB_PASS` | password TiDB |
| `DB_NAME` | `risol_yummy_web` |
| `DB_SSL` | `true` |
| `AUTH_SECRET` | hasil `openssl rand -hex 32` |

4. **Deploy**.

## Langkah 5 — Verifikasi

```bash
curl -i https://NAMA-PROYEK.vercel.app/api/index.php?action=bootstrap
```

Harus `200` dengan JSON `{"user":null,"db":{...}}`.

Lalu di browser:
1. Buka halaman → form login muncul.
2. Login pakai akun admin yang ada di dump. **Langsung ganti passwordnya.**
3. Menu harus tampil 4 produk, bukan "Menu belum tersedia".
4. Buat pesanan baru, cek muncul di tab Pesanan.
5. Reload halaman — harus tetap login (cookie 14 hari).

## Batasan yang harus kamu tahu

- **Login pakai cookie bertanda tangan (HMAC), bukan sesi file.** Ini wajib, karena serverless tidak punya disk tetap. Logout tidak bisa mematikan token di server — token mati sendiri setelah 14 hari atau saat `AUTH_SECRET` diganti.
- **Cold start.** Request pertama setelah idle bisa 1-3 detik karena fungsi dibangunkan.
- **Batas koneksi.** Pool dibatasi 2 koneksi per instance. Cukup untuk skala tugas, bukan untuk ramai.
- **Tidak ada upload file.** Aplikasi ini memang tidak punya, jadi aman.
- **`database.sql` hanya untuk impor.** Sudah dikecualikan dari deploy, jadi tidak bisa diunduh orang.
- **Ganti password admin** sebelum link dibagikan.

## Kalau `500`

Lihat **Vercel → Deployments → Functions → Logs**. Penyebab paling umum:

| Gejala | Sebab |
|---|---|
| `ER_ACCESS_DENIED_ERROR` | `DB_USER` kurang prefix `.root` |
| `HANDSHAKE_NO_SSL_SUPPORT` | `DB_SSL` belum `true` |
| `ER_BAD_DB_ERROR` | Database `risol_yummy_web` belum dibuat di TiDB |
| `ECONNREFUSED` | `DB_HOST`/`DB_PORT` salah |
| Login selalu gagal padahal password benar | `AUTH_SECRET` berubah tiap deploy — set permanen |

## Tes lokal sebelum push

```bash
cd C:/xampp/htdocs/risol-yummy-app
npm install
node dev-server.cjs
```

Buka `http://localhost:3000`. Ini memakai MySQL XAMPP, bukan TiDB. Berguna untuk memastikan API Node benar sebelum menyentuh Vercel.
