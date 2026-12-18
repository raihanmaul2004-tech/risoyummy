# Deploy Risol Yummy ke Dokploy

> Mau lewat Vercel? Baca `DEPLOY-VERCEL.md`, bukan file ini. Vercel tidak menjalankan PHP.

## Yang sudah disiapkan

| File | Fungsi |
|---|---|
| `database.sql` | Dump schema + data `risol_yummy_web` (5 tabel) |
| `api/config.php` | Baca `DB_HOST/DB_PORT/DB_NAME/DB_USER/DB_PASS` dari env, fallback ke XAMPP |
| `Dockerfile` | PHP 8.2 + Apache + `pdo_mysql` |
| `docker-compose.yml` | Service `web` + `db` (MySQL 8) + volume data |
| `.env.example` | Daftar env yang harus diisi di Dokploy |
| `.htaccess` | Blok akses `database.sql` dan file `.md` dari browser |

Frontend tidak diubah sama sekali. `fetch('api/index.php?...')` tetap relatif, jadi jalan di domain apa pun.

## Yang kamu butuh dulu

1. **VPS** Ubuntu 22.04/24.04, RAM minimal 2 GB, akses root. Dokploy butuh ~1 GB untuk panel + Docker.
2. **Domain** (disarankan). A record `risol.domainmu.com` → IP VPS.
3. **Repo GitHub** berisi folder ini.

> Dokploy tidak menyediakan server gratis. Kalau belum punya VPS, ini titik berhentinya.

## Langkah 1 — Pasang Dokploy di VPS

```bash
ssh root@IP_VPS
curl -sSL https://dokploy.com/install.sh | sh
```

Setelah selesai, buka `http://IP_VPS:3000`, buat akun admin pertama.

## Langkah 2 — Push ke GitHub

```bash
cd C:/xampp/htdocs/risol-yummy-app
git init
git add .
git commit -m "Risol Yummy siap deploy"
git remote add origin https://github.com/USERNAME/risol-yummy-app.git
git push -u origin main
```

Pastikan `.env` asli **tidak** ikut ter-commit.

## Langkah 3 — Buat service di Dokploy

1. **Create Project** → beri nama `risol-yummy`.
2. **Create Service** → pilih **Compose**.
3. Provider **GitHub** → hubungkan akun → pilih repo `risol-yummy-app`, branch `main`.
4. **Compose Path**: `docker-compose.yml`.
5. Tab **Environment**, isi:

```env
MYSQL_DATABASE=risol_yummy_web
MYSQL_USER=risol
MYSQL_PASSWORD=<password acak>
MYSQL_ROOT_PASSWORD=<password acak lain>
```

Buat password acak:

```bash
openssl rand -hex 16
```

6. Klik **Deploy**.

## Langkah 4 — Pasang domain

Service `web` → tab **Domains** → **Add Domain**:

- Host: `risol.domainmu.com`
- Container Port: `80`
- HTTPS: aktif (Let's Encrypt)

Dokploy otomatis menyiapkan Traefik + sertifikat. Jangan tambahkan `ports: 8080:80` di compose kalau sudah pakai domain.

## Langkah 5 — Verifikasi

```bash
curl -i https://risol.domainmu.com/api/index.php?action=bootstrap
```

Harus balas `200` dengan JSON `{"user":null,"db":{...}}` dan `products` berisi 4 menu. Kalau `500`, buka **Logs** service `web` — biasanya `DB_HOST` salah atau `db` belum healthy.

Lalu buka di browser, coba login, buat 1 pesanan, dan cek DP sebagai admin.

## Catatan penting

- **`database.sql` hanya dijalankan sekali**, saat volume `db_data` masih kosong. Kalau schema berubah, hapus volume lewat Dokploy (service `db` → Advanced → Delete Volume) lalu redeploy. Data lama hilang.
- **Backup**: Dokploy punya fitur backup terjadwal ke S3. Aktifkan untuk service `db` kalau data sudah dipakai nyata.
- **Session PHP** disimpan di filesystem container. Setiap redeploy = semua user logout. Kalau mengganggu, tambahkan volume untuk `/tmp` dan set `session.save_path`.
- **Ganti password default** sebelum dipakai orang lain. Akun admin yang ada di dump masih pakai password lokal.
- **Jangan taruh folder ini di `htdocs` shared hosting apa adanya** tanpa memastikan `.htaccess` aktif — `database.sql` berisi hash password semua user.
