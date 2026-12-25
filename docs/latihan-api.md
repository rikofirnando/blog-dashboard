# API Workbench

Buka `/latihan/api` atau pilih modul API Testing dari Hub. Gunakan data fiktif. API dan Shop berbagi tabel simulasi `practice_*` dan tidak menggunakan sesi CMS. Tabel simulasi berada dalam instance PostgreSQL yang sama dengan blog, bukan database terpisah.

1. Kirim GET products. Cocokkan jumlah item dengan `meta.limit`, `meta.offset` dan `meta.total`. Preset `limit=51` harus menghasilkan 400 VALIDATION_ERROR.
2. Masuk sekali melalui Akun lab atau POST auth/login. Setiap login demo membuat workspace baru. Di Authorize, gunakan cookie yang aktif atau terapkan token hasil login. Bearer lebih diutamakan daripada cookie. Bandingkan `workspaceId` melalui GET auth/me.
3. Jalankan PATCH products/1 dengan stok valid. Harapkan 403 SEED_PRODUCT_READONLY. Untuk pengujian positif, buat produk lewat POST products dan masukkan ID hasilnya pada preset stok sendiri.
4. Kirim POST cart/items dan buka Keranjang. Pastikan item terpilih, lalu jalankan POST checkout. Cocokkan invoice di Orders. Gunakan ID hasil checkout untuk POST payments/simulate. Reset workspace menghapus data simulasi milik workspace aktif.

## Klien eksternal

Unduh `/api/practice/openapi.json`. Impor file sebagai OpenAPI 3.1 di klien yang kompatibel. Periksa alamat server sebelum mengirim permintaan. Jika server relatif, gunakan origin blog tanpa tambahan path. Isi kredensial latihan pada POST auth/login, lalu pasang `data.access_token` sebagai Bearer. Untuk membandingkan dengan Shop, gunakan akun latihan terdaftar yang sama. Login demo terpisah akan menghasilkan data berbeda.

Konsol menyamarkan token hasil login dan memakai placeholder pada cURL. Riwayat delapan request hilang saat Workbench dilepas. Hanya progres checklist yang disimpan di sessionStorage. Latency mencakup pembacaan respons dari browser. Ambang 500 ms merupakan target latihan.
