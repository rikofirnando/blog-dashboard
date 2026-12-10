# Deploy blog ke VM on-premise

Panduan ini memakai satu VM Linux, Docker Compose, dan hostname `blog.learnwithriko.my.id` di Cloudflare. Instalasi awal mengasumsikan database kosong. Untuk memindahkan instalasi yang sudah berisi artikel atau media, gunakan [prosedur pemulihan](RESTORE.md) dan pertahankan secret instalasi lama.

## 1. Kapasitas VM

| Sumber daya | Kondisi VM | Keputusan awal |
|---|---|---|
| CPU | 2 vCPU, penggunaan saat diukur 1,35% | Pertahankan untuk blog pribadi. Uji saat impor Notion, unggah media, dan backup berbarengan. |
| RAM | 4 GiB, terpakai 781 MiB saat diukur | Layak untuk pilot trafik rendah. Build Next.js dan pemrosesan media bisa menaikkan kebutuhan RAM sesaat. |
| Swap | 4 GiB, belum terpakai saat diukur | Pertahankan untuk lonjakan. Pantau aktivitas swap yang berulang karena bisa memperlambat respons. |
| Bootdisk | 29,36 GiB, terpakai 5,11 GiB, tersisa sekitar 24,25 GiB sebelum overhead filesystem | Cukup untuk mencoba dengan sedikit media jika backup berada di disk/NAS terpisah. Periksa ruang setelah build dan backup pertama. |

Angka penggunaan di atas adalah cuplikan kondisi awal. Kapasitas produksi dipengaruhi trafik yang sampai ke origin, pekerjaan worker, ukuran upload, dan kecepatan uplink. Artikel teks yang dilayani dari cache dan akun admin yang mengimpor arsip besar memberi beban yang berbeda.

Jika ingin menampung **50 GB media** sesuai PRD §8, siapkan **100–120 GiB total ruang aktif** sebagai estimasi awal bila OS, Docker, DB, dan media berbagi disk. Anggarkan kapasitas backup dan ruang uji restore secara terpisah. Memperbesar disk VM yang sama merupakan opsi awal. Disk tambahan juga bisa dipakai, tetapi harus benar-benar menampung data Docker atau volume media melalui konfigurasi yang sesuai. Pada Compose saat ini, `pgdata` dan `uploads` adalah volume Docker dan tetap di lokasi penyimpanan Docker meski `BACKUP_DIR` dipindah.

## 2. Persiapan host dan akun

- Siapkan akses SSH dengan kunci dari LAN/VPN, IP VM yang stabil, sinkronisasi waktu, dan pembaruan OS. Batasi akses administratif ke jaringan yang Anda kelola.
- Pasang Git, OpenSSL, curl, Docker Engine, Buildx, dan plugin Docker Compose sesuai distro. Gunakan akun deploy yang memiliki akses ke Docker. Akses daemon Docker memberi hak setara root pada host.
- Siapkan disk kedua atau NAS dengan mount persisten yang dapat ditulis UID/GID 1000, serta bucket offsite dan kredensialnya. Atur agar backup dimulai setelah mount tersedia dan selalu verifikasi mount sebelum deploy.
- Siapkan zona Cloudflare, akses Zero Trust untuk membuat Tunnel dan Access, serta alamat email Super Admin. Untuk fitur komentar dengan Turnstile, siapkan widget untuk hostname blog. Siapkan SMTP bila ingin mengirim email dari aplikasi.
- Izinkan koneksi keluar untuk Git/registry, HTTPS ke layanan eksternal yang dipakai, dan Tunnel pada port 7844 UDP/TCP. Compose yang tersedia memakai jaringan internal dan jaringan keluar. Router rumah dapat memakai CGNAT karena Tunnel membangun koneksi dari VM. Port masuk 80, 443, 3000, dan 5432 tidak perlu diteruskan ke VM untuk stack ini.

Rujukan [Docker Engine untuk Ubuntu](https://docs.docker.com/engine/install/ubuntu/), [Compose untuk Linux](https://docs.docker.com/compose/install/linux/), dan [Cloudflare Tunnel](https://developers.cloudflare.com/tunnel/get-started/).

Jalankan di VM untuk mencatat kondisi awal.

```sh
cat /etc/os-release
uname -m
free -h
swapon --show
lsblk -f
df -h
df -ih
docker version
docker compose version
docker info --format '{{.DockerRootDir}} {{.LoggingDriver}}'
docker system df
```

## 3. Checkout dan konfigurasi

Buat `/srv/riko-blog` dengan pemilik akun deploy, atau pilih direktori permanen lain. Simpan catatan commit yang dirilis. Pertahankan nama proyek Compose pada deploy berikutnya agar tetap memakai volume yang sama.

```sh
git clone <URL_REPO> /srv/riko-blog
cd /srv/riko-blog
git checkout --detach <TAG_ATAU_SHA_YANG_SUDAH_LULUS_CI>
git rev-parse HEAD
install -m 0600 .env.example .env
```

Jalankan `install` tersebut sekali pada instalasi baru. Edit `.env` secara lokal pada VM. Untuk setiap secret yang Anda buat sendiri, jalankan `openssl rand -hex 32` secara terpisah.

| Pengaturan | Isi |
|---|---|
| `APP_URL`, `SEED_ADMIN_EMAIL` | `https://blog.learnwithriko.my.id` dan email yang diizinkan oleh Cloudflare Access. |
| `POSTGRES_PASSWORD`, `DB_PASSWORD` | Dua nilai acak berbeda. Hex aman untuk interpolasi URL koneksi Compose. Compose memasok `DATABASE_URL` ke container. |
| `AUTH_SECRET`, `ENCRYPTION_KEY`, `PUBLIC_REVALIDATE_SECRET` | Tiga nilai acak berbeda. Simpan salinan terenkripsi bersama konfigurasi pemulihan. Pertahankan `ENCRYPTION_KEY` untuk membuka rahasia TOTP ketika restore. |
| `TUNNEL_TOKEN`, `AUTH_TRUST_CLOUDFLARE` | Token konektor Tunnel. Set `true` setelah memastikan app hanya menerima akses eksternal melalui Cloudflare tepercaya. |
| `CF_ZONE_ID`, `CF_API_TOKEN` | ID zona dan token khusus izin purge cache pada zona blog. |
| `BACKUP_DIR`, `BACKUP_HOST`, `RESTIC_PASSWORD` | Path absolut pada disk/NAS yang sudah ter-mount, identitas backup yang stabil, dan password Restic yang tersimpan terpisah. |
| `RESTIC_OFFSITE_REPOSITORY`, `AWS_*` atau `B2_*` | Repositori offsite sesuai backend dan key dengan akses ke lokasi backup. |
| `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`, `SMTP_URL`, `SMTP_FROM` | Isi sesuai fitur yang akan dipakai. `COMMENT_NOTIFY_EMAIL` dan `BACKUP_ALERT_URL` dapat diisi untuk notifikasi. |

Lindungi `.env` dengan mode `0600`. Perubahan password PostgreSQL pada volume yang sudah terinisialisasi juga memerlukan rotasi password role di database.

## 4. Cloudflare dan start pertama

1. Buat Tunnel yang dikelola Cloudflare, isi token ke `.env`, dan atur Published application untuk `blog.learnwithriko.my.id` dengan service **`http://app:3000`**. Jika hostname sedang melayani situs lama, jadwalkan pengalihan DNS setelah stack baru siap.
2. Siapkan Access untuk `/admin`, `/admin/*`, `/api/admin`, dan `/api/admin/*` sebelum membuka akses publik. Ikuti [checklist Cloudflare](CLOUDFLARE.md) untuk HTTPS, WAF, Turnstile, cache publik dan bypass admin/preview/sesi. Rule WAF endpoint internal diterapkan di edge sehingga worker masih bisa memanggil app di jaringan Docker.
3. Verifikasi mount backup dengan `findmnt --target /mnt/backup-disk`, sesuaikan path, dan cocokkan sumber mount dengan device/NAS yang diharapkan. Untuk contoh mount tersebut, siapkan direktori dengan `sudo install -d -m 0700 -o 1000 -g 1000 /mnt/backup-disk/riko-blog`, lalu gunakan path itu sebagai `BACKUP_DIR`.
4. Jalankan perintah berikut dari checkout produksi. Inisialisasi repositori Restic dijalankan sekali untuk tujuan baru. Untuk repositori yang sudah ada, ikuti [prosedur restore](RESTORE.md).

```sh
docker compose --profile production config --quiet
docker compose --profile production build app backup
docker compose --profile production run --rm --no-deps backup init offsite
docker compose up -d --wait --wait-timeout 300 db worker app
docker compose --profile production up -d --wait --wait-timeout 300
docker compose --profile production ps
```

Build bisa menjadi tahap paling berat pada VM 4 GiB. Jika gagal karena OOM, buat image di mesin lain dengan arsitektur target yang sama, lalu transfer image dengan `docker save` dan `docker load` atau registry. Compose mengharapkan `riko-blog:local` untuk app/worker dan `riko-blog-backup:local` untuk backup. Pastikan kedua tag tersedia di VM, lewati langkah build di sana, dan gunakan `--no-build` saat start. Simpan pasangan image dan commit yang sesuai.

Saat start, app menjalankan migrasi dan seed Super Admin. Ambil tautan undangan melalui terminal privat dengan `docker compose logs --tail=100 app`. Tautan berlaku 72 jam. Buka setelah Tunnel dan Access aktif, buat password, lalu selesaikan pendaftaran TOTP. Jika undangan kedaluwarsa sebelum password dibuat, jalankan `docker compose exec app node dist/seed-admin.js` dengan email bootstrap yang sama.

## 5. Verifikasi sebelum menerima pembaca

```sh
curl -fsS https://blog.learnwithriko.my.id/api/health
curl -sSI http://blog.learnwithriko.my.id/
docker compose --profile production ps
docker compose --profile production exec backup /usr/local/bin/blog-backup run
docker compose --profile production exec backup /usr/local/bin/blog-backup snapshots local
docker compose --profile production exec backup /usr/local/bin/blog-backup snapshots offsite
./scripts/restore-test.sh offsite
```

- Cek respons health dari jaringan luar, status DB dan worker, redirect HTTP ke HTTPS, serta status connector di Cloudflare.
- Gunakan browser privat untuk memastikan publik dapat membaca halaman dan admin tetap memerlukan Access. Uji login/TOTP, buat draf, lihat preview, unggah media representatif, lalu terbitkan artikel uji. Periksa hasil job worker dan perubahan judul pada halaman yang sebelumnya sudah tercache dalam waktu kurang dari satu menit.
- Jika digunakan, uji posting terjadwal, komentar/Turnstile, email, dan integrasi portofolio. Pastikan preview dan halaman admin tidak mendapat `CF-Cache-Status: HIT`.
- Periksa backup di kedua tujuan dan simpan hasil restore. Pastikan ruang tersedia untuk salinan data ekstra sebelum menjalankan uji restore pada VM yang sama.

## 6. Operasi, update, dan rollback

- Pantau `/api/health` dari luar jaringan rumah, misalnya dengan Uptime Kuma, serta kirim alert ke kanal di luar VM. Cek usia backup, kapasitas disk, restart container, dan durasi job. Jadwal bawaan backup pukul 02.00 WIB. Jalankan uji restore offsite bulanan. [Panduan backup dan restore](RESTORE.md)
- Aktifkan rotasi log Docker. Driver `local` menyediakan rotasi bawaan. Pada host yang juga menjalankan aplikasi lain, pertimbangkan konfigurasi log per service melalui override Compose. [Dokumentasi logging Docker](https://docs.docker.com/engine/logging/configure/)
- Untuk update, catat SHA dan simpan image versi lama, jalankan backup, dan pastikan snapshot offsite terbaru ada. Checkout SHA rilis baru yang lulus CI, build/load image, lalu jalankan `docker compose --profile production up -d --wait --wait-timeout 300`. Ulangi pemeriksaan health, login, upload dan publish. Jadwalkan jeda pemeliharaan bila ada migrasi.
- Bila rilis gagal, kembalikan checkout dan image lama jika skema tetap kompatibel. Jika migrasi sudah mengubah skema dan versi lama tidak kompatibel, gunakan prosedur restore DB dan media dari titik sebelum deploy. Perhitungkan perubahan data sejak snapshot tersebut. Pertahankan volume produksi dan hindari `docker compose down -v` saat update atau troubleshooting.

## 7. Kapan upgrade

Ukur saat trafik nyata atau simulasi penggunaan pribadi, saat unggah dan impor representatif, serta saat backup pertama. Gunakan `docker stats`, `free -h`, `vmstat 1`, `df -h`, dan `docker system df`.

| Gejala | Tindakan |
|---|---|
| Disk mencapai 75–80% atau proyeksi pertumbuhan membuat build berikutnya mepet | Tambah disk sebelum rilis berikutnya. Periksa ukuran volume, image, build cache, serta log. |
| Build saja yang menyebabkan OOM | Pindahkan build keluar VM dan ukur kembali penggunaan runtime. |
| Runtime mengalami OOM atau swap terus aktif pada beban normal | Naikkan RAM ke 8 GiB sebagai langkah awal, lalu ukur ulang. |
| CPU sering di atas 80% selama beberapa menit dan respons atau antrean memburuk | Cek cache Cloudflare, job yang sedang jalan, dan tunggu I/O. Pertimbangkan 4 vCPU bila CPU memang jenuh berulang. |
| Video terasa lambat walau VM longgar | Ukur uplink dari lokasi VM dan periksa perilaku cache media. Tambahan CPU atau disk tidak menaikkan kapasitas uplink. |

Untuk VM ini, mulai dengan 2 vCPU dan 4 GiB, backup di luar bootdisk, serta konten ringan. Jika media sudah diproyeksikan mendekati puluhan GB, perluas penyimpanan sejak awal.
