# Backup dan pemulihan Blog Dashboard

Target RTO **≤ 2 jam** sejak insiden dinyatakan sampai blog dapat melayani pembaca. Pada jadwal harian, target kehilangan data adalah perubahan sejak snapshot sehat terakhir, normalnya sampai 24 jam.

## Persiapan sebelum insiden

- Simpan checkout versi yang berjalan, salinan terenkripsi `.env`, password Restic, dan kredensial backend secara terpisah dari server. Pertahankan `ENCRYPTION_KEY` agar rahasia TOTP tetap dapat dibuka, serta `AUTH_SECRET` untuk hash dan tautan yang menggunakannya.
- Arahkan `BACKUP_DIR` ke mount disk kedua atau NAS. Sediakan ruang untuk repositori lokal, dump sementara dan hasil ekstraksi. Direktori harus sudah ada dan dapat ditulis UID/GID `1000:1000`. Pastikan mount benar-benar aktif sebelum menyalakan Compose. Contoh membuat direktori di mount yang sudah aktif adalah `sudo install -d -m 0700 -o 1000 -g 1000 /mnt/riko-backups`.
- Untuk offsite gunakan `s3:s3.amazonaws.com/BUCKET/PREFIX` atau `s3:https://ACCOUNT_ID.r2.cloudflarestorage.com/BUCKET/PREFIX`, dengan variabel `AWS_*` di `.env`. Untuk Backblaze B2 native gunakan `b2:BUCKET:PREFIX` dan `B2_ACCOUNT_ID` serta `B2_ACCOUNT_KEY`. Gunakan key khusus bucket/prefix yang bisa membaca, menulis, dan menghapus objek untuk retensi. Jaga `BACKUP_HOST` tetap sama setelah pindah server agar pencarian snapshot dan retensi memakai grup yang sama.
- Jalankan inisialisasi satu kali pada repositori baru. Perintah `init offsite` menyalin parameter chunker dari repositori lokal.

  ```sh
  docker compose --profile production build backup
  docker compose --profile production run --rm --no-deps backup init offsite
  ```

Rujukan [repositori Restic](https://restic.readthedocs.io/en/stable/030_preparing_a_new_repo.html) dan [copy snapshot lintas repositori](https://restic.readthedocs.io/en/stable/045_working_with_repos.html).

## Operasi rutin

Backup berjalan pukul 02.00 WIB, atau saat container kembali aktif setelah jam 02.00 pada hari yang sama. Snapshot berisi dump PostgreSQL format custom dan seluruh `/uploads`. Restic mengerjakan deduplikasi dan enkripsi. Worker backup menyalin snapshot lokal yang sama ke offsite dan menerapkan retensi 7 titik harian, 4 mingguan, dan 6 bulanan pada masing-masing repositori. Minggu setelah pukul 02.00 server menjalankan `restic check`.

```sh
docker compose --profile production exec backup /usr/local/bin/blog-backup run
docker compose --profile production exec backup /usr/local/bin/blog-backup check
docker compose --profile production exec backup /usr/local/bin/blog-backup snapshots local
docker compose --profile production exec backup /usr/local/bin/blog-backup snapshots offsite
```

Pantau **Backup terakhir** dan **Pemeriksaan backup terakhir** di dashboard Super Admin. Kegagalan juga dicatat di log container dan dikirim sebagai JSON minimal ke `BACKUP_ALERT_URL` bila tersedia. Dump sementara tersimpan dengan izin ketat di disk lokal dan dibersihkan saat perintah keluar. Lindungi disk tersebut dengan enkripsi filesystem karena dump dan staging restore berbentuk plaintext.

Backup reguler mengambil dump konsisten dari PostgreSQL dan membaca media sesudahnya. Penghapusan atau perubahan file saat backup bisa membuat pasangan DB dan media tidak cocok. Gunakan uji restore periodik untuk memeriksa referensi media. Untuk mengambil titik pemulihan sebelum pemeliharaan besar, hentikan app dan worker sementara, jalankan backup manual, lalu nyalakan kembali.

## Uji restore bulanan

Jalankan dari host yang punya Compose, akses ke backend cadangan, OpenSSL dan `flock`. Hanya project Compose `restore-test` yang dihidupkan. Database tes menggunakan password acak dan jaringan tersendiri tanpa port host. Script memverifikasi snapshot Restic, memulihkan dump dalam satu transaksi, mengecek tabel dan riwayat migrasi, serta mencocokkan media siap pakai dengan file hasil ekstraksi. Database dan volume tes dihapus setelahnya. Hasil dan durasi tercatat di `.restore-test.log` atau `RESTORE_TEST_LOG`.

```sh
./scripts/restore-test.sh offsite
./scripts/restore-test.sh local
```

Jadwalkan sekali sebulan pada host dengan systemd timer atau cron. Untuk cron yang mendukung zona per entri, contoh berikut berjalan pukul 03.00 WIB tanggal 1. Gunakan akun deployment yang memiliki akses Docker.

```cron
CRON_TZ=Asia/Jakarta
0 3 1 * * cd /srv/riko-blog && ./scripts/restore-test.sh offsite
```

## Pemulihan penuh pada server baru

### 0–20 menit · Siapkan origin

1. Nyatakan insiden dan catat waktu mulai. Hentikan connector dan writer lama bila server masih dapat dijangkau agar hanya origin pemulihan yang menerima write.
2. Siapkan Docker, Compose, ruang disk, checkout release yang cocok dan salinan `.env` pada server baru. Buat mount `BACKUP_DIR` untuk staging. Simpan file env dengan izin `0600`.
3. Periksa resource Compose dan riwayat snapshot. Pilih repositori yang dapat diakses dan catat ID snapshot dari repositori itu. Teruskan ID yang sama selama pemulihan.

   ```sh
   docker compose --profile production config --quiet
   docker compose --profile production build app backup
   docker compose --profile production up -d --wait db
   docker compose --profile production run --rm --no-deps backup snapshots offsite
   ```

### 20–90 menit · Pulihkan pasangan database dan media

1. Kerjakan hanya pada database dan volume unggahan baru. Biarkan app, worker, Tunnel, dan backup otomatis berhenti. Pada server baru, DB init sudah membuat role `blog` dan database `blog` kosong. Siapkan ruang di disk staging dan volume unggahan. Ekstrak dan verifikasi satu snapshot sebelum mengisi keduanya. Gunakan `local` bila media repositori lokal tersedia.

   ```sh
   SNAPSHOT_ID=GANTI_DENGAN_ID_SNAPSHOT
   BACKUP_MOUNT=/mnt/riko-backups
   STAGED=$(docker compose --profile production run --rm -T --no-deps backup restore offsite "$SNAPSHOT_ID" stage)
   case "$STAGED" in /backup/recovery/restore.*) ;; *) exit 1 ;; esac
   RESTORED="$BACKUP_MOUNT/${STAGED#/backup/}"
   test -s "$RESTORED/backup/stage/database.dump" && test -d "$RESTORED/uploads"
   ```

2. Impor dump sebagai role `blog` melalui koneksi lokal PostgreSQL. Jika perintah gagal, selesaikan penyebabnya pada stack pemulihan sebelum mencoba lagi.

   ```sh
   docker compose exec -T db pg_restore -U postgres -d blog --role=blog \
     --no-owner --no-privileges --exit-on-error --single-transaction < "$RESTORED/backup/stage/database.dump"
   ```

3. Salin media ke volume kosong dan pulihkan kepemilikan untuk UID aplikasi. Jalankan rangkaian di shell yang mendukung `pipefail`.

   ```bash
   set -o pipefail
   tar -C "$RESTORED/uploads" -cf - . | \
     docker compose run --rm -T --no-deps --user 0 --entrypoint sh app -ec \
       'test -z "$(ls -A /uploads)"; tar -xf - -C /uploads && chown -R 1000:1000 /uploads'
   ```

### 90–120 menit · Validasi dan arahkan trafik

1. Nyalakan app dan worker. App memeriksa migrasi sebelum menerima trafik. Uji kesehatan origin dan cek halaman baca, gambar, login serta 2FA akun yang sudah ada. Cek bahwa tanggal dan jumlah artikel sesuai titik pemulihan.
2. Nyalakan connector setelah origin sehat. Bila Tunnel yang sama dipakai pada server baru, pastikan connector lama sudah berhenti. Periksa HTTPS, Access, dan artikel serta media dari sesi anonim. Jalankan purge untuk hostname blog jika edge masih menyajikan data sebelum pemulihan.
3. Nyalakan backup otomatis setelah aplikasi stabil. Jika pemulihan di server baru memakai offsite yang sudah ada, jalankan `backup init` untuk repositori **lokal** baru, tanpa argumen `offsite`. Jika salinan offsite harus mengikuti chunker lokal lama demi deduplikasi terbaik, pulihkan direktori repositori lokal bila tersedia.
4. Catat waktu layanan dapat diakses kembali, ID snapshot, dan bagian yang memakan waktu paling lama. Hapus hanya direktori staging pemulihan yang baru dibuat setelah verifikasi selesai. Simpan catatan insiden serta log uji di lokasi terpisah.

```sh
docker compose up -d --wait worker app
docker compose exec app node -e "fetch('http://127.0.0.1:3000/api/health').then(async r => { console.log(await r.json()); if (!r.ok) process.exitCode = 1 })"
docker compose --profile production up -d --wait cloudflared backup
```

Untuk memperkirakan RTO sebelum insiden, ukur unduhan offsite, verifikasi, dan pemulihan dengan ukuran data produksi. Catat apakah waktu total masih sesuai anggaran dua jam.
