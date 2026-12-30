# Komponen dashboard

Impor langsung dari modul yang diperlukan. Gunakan komponen ini di dalam Workspace. Halaman lama dapat berpindah bertahap. Lab tetap memakai komponen di `src/components/ui`.

- `controls.tsx` menyediakan Action, Field, Check dan SaveBar. Gunakan nilai terkontrol, teruskan aturan validasi yang sudah ada, dan mulai field rahasia dengan nilai kosong. Kirim status tersimpan saja. Form memakai validasi native untuk fokus pertama. SaveBar menangani penutupan tab dan klik tautan internal. Navigasi imperatif dan tombol kembali membutuhkan penanganan halaman.
- `select.tsx` menerima daftar opsi dan nilai terkontrol. Sertakan opsi kosong jika dibutuhkan. Gunakan limit 10 untuk tag. `data-controls.tsx` menyediakan DataPopup dengan opsi sheet untuk filter.
- `list.tsx` menyediakan SearchBox, FilterChips, DataTable dan PageControls. Pemanggil mengelola URL, menghapus page ketika filter berubah, serta menentukan data dan kemampuan API. Contoh penggunaan SearchBox ada di `posts/post-filters.tsx`. Berikan selectAll hanya bila operasi mendukung seluruh hasil.
- `date-picker.tsx` memuat kalender saat diperlukan. DateRange mengembalikan dua instan inklusif WIB atau null untuk semua waktu. ScheduleTime menerima slot opsional dari pemanggil. Gunakan hanya pada alur yang mendukung kontrak tersebut.
- `feedback.tsx` menyediakan PanelDialog, Tooltip, LoadState dan toast. Pasang pemicu dialog yang dapat menerima ref. Berikan undo hanya jika operasi dapat dipulihkan. Untuk konfirmasi penghapusan gunakan `useConfirmDelete`.
- `summary.tsx` menyediakan MetricCard, Tabs dan ActionLink. `dropzone.tsx` menerima batas ukuran dalam byte, daftar tipe atau ekstensi dan fungsi unggah yang melaporkan progres 0–100. Validasi server tetap berlaku.

Token bersama berada di `src/app/globals.css`. CSS admin dan portal berada di `foundation.css`. Gunakan hook bahasa di `language.ts` dan pemformat di `src/lib/dashboard-format.ts`. Ikuti daftar cek manual di `docs/redesign/AUDIT.md` bagian 7.

- Untuk konfirmasi aksi lain, gunakan `useConfirm()` dari `confirm-dialog.tsx`: render `dialog`, lalu `await ask(options)` sebelum mengubah data. Dialog mengutamakan fokus pada aksi aman dan mengembalikan fokus ke pemicu saat ditutup.
