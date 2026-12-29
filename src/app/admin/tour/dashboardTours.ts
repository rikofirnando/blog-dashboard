export type Placement = "bottom" | "top" | "left" | "right";
type Copy = readonly [id: string, en: string];

export type TourStep = {
  id: string;
  targetSelector: string;
  title: Copy;
  description: Copy;
  placement?: Placement;
};

function step(id: string, title: Copy, description: Copy, placement?: Placement): TourStep {
  return { id, targetSelector: `[data-tour="${id}"]`, title, description, placement };
}

const editorTour = [
  step("editor-title", ["Judul dan publikasi", "Title and publication"], ["Tulis judul, lalu terbitkan atau jadwalkan artikel jika Anda punya izin publikasi.", "Enter a title, then publish or schedule the article if you have permission."]),
  step("editor-actions", ["Aksi dokumen dan pintasan", "Document actions and shortcuts"], ["Simpan draf, buka pratinjau, atau tekan ? di baris ini untuk melihat pintasan editor.", "Save a draft, preview the article, or use ? in this row to see editor shortcuts."]),
  step("editor-format", ["Format dan mode penyuntingan", "Formatting and editing modes"], ["Pakai toolbar untuk memformat di Compose. Beralih ke Markdown atau HTML/Code untuk mengedit sumber.", "Use the toolbar to format in Compose, or switch to Markdown or HTML/Code to edit the source."]),
  step("editor-settings", ["Post Settings", "Post Settings"], ["Atur kategori, tag, tautan permanen, dan pengaturan artikel lain di panel ini.", "Set the category, tags, permalink, and other article options here."], "left"),
];

const interviewTour = [
  step("interviews-actions", ["Kelola pertanyaan Interview", "Manage interview questions"], ["Tambah pertanyaan dan jawaban, atau buka halaman publik untuk melihat hasilnya.", "Add a question and answer, or open the public page to see the result."]),
  step("interviews-filters", ["Cari dan saring", "Search and filter"], ["Cari judul atau slug, lalu saring menurut status, kategori, atau level.", "Search by title or slug, then filter by status, category, or level."]),
  step("interviews-table", ["Daftar pertanyaan", "Question list"], ["Edit, terbitkan, atau jadikan pertanyaan unggulan dari aksi per baris. Reset filter sebelum mengubah urutan.", "Edit, publish, or feature questions from their row actions. Reset filters before reordering."]),
];

export const dashboardTours: Record<string, readonly TourStep[]> = {
  "/admin": [
    step("dashboard-kpi", ["Ringkasan publikasi", "Publication overview"], ["Lihat total tayangan dan jumlah artikel per status. Klik kartu untuk membuka rinciannya.", "See total views and article counts by status. Select a card to open its details."]),
    step("dashboard-activity", ["Aktivitas terbaru", "Recent activity"], ["Buka draf terakhir untuk melanjutkan tulisan, atau lihat slot di Jadwal Publikasi.", "Resume a recent draft or check upcoming publication slots."]),
    step("dashboard-quick-actions", ["Aksi cepat", "Quick actions"], ["Mulai menulis, unggah media, atau buka blog publik dari sini.", "Start writing, upload media, or open the public blog here."]),
    step("dashboard-sidebar", ["Navigasi dashboard", "Dashboard navigation"], ["Pakai sidebar untuk berpindah menu. Di layar kecil, buka lewat ikon menu.", "Use the sidebar to move between sections. On smaller screens, open it with the menu icon."], "right"),
    step("dashboard-search", ["Cari dengan Ctrl+K", "Search with Ctrl+K"], ["Tekan Ctrl+K (⌘K di Mac) untuk mencari artikel dan membuka menu tanpa menelusuri sidebar.", "Press Ctrl+K (⌘K on Mac) to find articles and open sections without browsing the sidebar."]),
  ],
  "/admin/stats": [
    step("stats-filters", ["Periode dan Export CSV", "Period and CSV export"], ["Pilih tahun, bulan, dan status artikel. Klik Export CSV untuk mengunduh hasil sesuai filter.", "Choose the year, month, and article status. Export CSV downloads the filtered results."]),
    step("stats-kpi", ["Kartu KPI", "Key metrics"], ["Bandingkan tayangan, pembaca, dan produktivitas untuk periode yang dipilih.", "Compare views, readers, and publishing activity for the selected period."]),
    step("stats-chart", ["Grafik aktivitas", "Activity chart"], ["Ubah jenis grafik atau metrik. Pilih titik atau periode pada grafik untuk menelusuri artikel terkait.", "Change the chart or metric. Select a point or period to explore related articles."]),
    step("stats-detail", ["Detail artikel", "Article details"], ["Cari judul atau ubah urutan untuk menemukan artikel di balik angka ringkasan.", "Search titles or change the sort order to find the articles behind the totals."]),
  ],
  "/admin/notifications": [
    step("notifications-filters", ["Pencarian dan filter", "Search and filters"], ["Cari isi notifikasi, lalu sesuaikan urutan atau rentang waktu lewat Filter.", "Search notifications, then adjust the order or date range under Filters."]),
    step("notifications-tabs", ["Kategori notifikasi", "Notification categories"], ["Pilih kategori untuk melihat pemberitahuan yang relevan dengan pekerjaan Anda.", "Choose a category to see the updates relevant to your work."]),
    step("notifications-mark-all", ["Tandai semua dibaca", "Mark all as read"], ["Pakai tombol ini untuk membersihkan status belum dibaca sekaligus.", "Use this button to clear unread status in one action."]),
    step("notifications-item", ["Tandai per item", "Mark one item as read"], ["Buka pemberitahuan untuk melihat tujuan, atau pakai ikon centang untuk menandainya tanpa berpindah halaman.", "Open a notification to follow it, or use its check icon to mark it without navigating."]),
  ],
  "/admin/posts": [
    step("posts-tabs", ["Status artikel dan Sampah", "Article status and Trash"], ["Pilih tab untuk melihat artikel per status. Buka Sampah untuk meninjau artikel yang dihapus.", "Use the tabs to browse by status. Open Trash to review deleted articles."]),
    step("posts-toolbar", ["Cari, filter, dan tampilan", "Search, filter, and view"], ["Cari judul, pilih filter atau urutan, dan beralih antara grid dan daftar.", "Search titles, set filters or sort order, and switch between grid and list."]),
    step("posts-bulk", ["Aksi massal", "Bulk actions"], ["Centang artikel untuk menjalankan aksi yang tersedia pada beberapa item sekaligus.", "Select articles to apply available actions to multiple items at once."]),
    step("posts-create", ["Tulis artikel baru", "Write a new article"], ["Buka editor untuk mulai menulis draf baru.", "Open the editor to start a new draft."]),
  ],
  "/admin/posts/new": editorTour,
  "/admin/posts/[id]": editorTour,
  "/admin/media": [
    step("media-tabs", ["Jenis berkas dan Sampah", "File types and Trash"], ["Saring pustaka berdasarkan jenis, atau buka Sampah untuk memulihkan berkas.", "Browse by media type, or open Trash to restore files."]),
    step("media-toolbar", ["Cari dan atur tampilan", "Search and change view"], ["Cari berkas, gunakan Filter atau Urutkan, lalu pilih grid atau daftar.", "Search for files, filter or sort them, then choose grid or list."]),
    step("media-bulk", ["Aksi massal media", "Media bulk actions"], ["Pilih beberapa berkas untuk menghapus atau memulihkan yang dipilih, sesuai tab aktif.", "Select files to delete or restore, depending on the current tab."]),
    step("media-upload", ["Unggah media", "Upload media"], ["Buka dialog, lalu pilih berkas atau seret ke area unggah.", "Open the dialog, then choose files or drag them into the drop zone."]),
  ],
  "/admin/taxonomy": [
    step("taxonomy-tabs", ["Kategori, Tag, dan Seri", "Categories, tags, and series"], ["Pilih cara pengelompokan artikel yang ingin Anda kelola.", "Choose the type of article grouping you want to manage."]),
    step("taxonomy-toolbar", ["Cari atau tambah item", "Find or add an item"], ["Cari berdasarkan nama atau slug. Gunakan Tambah untuk membuat pengelompokan baru.", "Search by name or slug. Use Add to create a new grouping."]),
    step("taxonomy-bulk", ["Aksi koleksi", "Collection actions"], ["Centang item untuk aksi massal; gunakan aksi per baris untuk melihat, mengedit, atau menghapus satu item.", "Select items for bulk actions, or use row actions to view, edit, or delete a single item."]),
  ],
  "/admin/downloads": [
    step("downloads-actions", ["Tambah dan lihat Unduhan", "Add and view downloads"], ["Tambah materi baru, atau buka halaman publik untuk mengecek hasilnya.", "Add new material or open the public page to check the result."]),
    step("downloads-filters", ["Filter unduhan", "Download filters"], ["Cari judul atau slug dan batasi daftar menurut status atau kategori.", "Search by title or slug and narrow the list by status or category."]),
    step("downloads-table", ["Daftar unduhan", "Download list"], ["Edit, terbitkan, atau atur unggulan suatu item lewat aksi di barisnya.", "Edit, publish, or feature an item using its row actions."]),
  ],
  "/admin/interviews": interviewTour,
  "/admin/comments": [
    step("comments-mode", ["Moderasi atau Pengaturan", "Moderation or settings"], ["Gunakan Moderasi untuk meninjau komentar dan Pengaturan untuk mengubah aturan komentar.", "Use Moderation to review comments and Settings to adjust comment rules."]),
    step("comments-kpi", ["Ringkasan komentar", "Comment summary"], ["Lihat jumlah komentar masuk dan status moderasinya sebelum meninjau daftar.", "Check incoming comment totals and moderation status before reviewing the list."]),
    step("comments-tabs", ["Tab status", "Status tabs"], ["Pilih status untuk memusatkan perhatian pada komentar yang perlu ditangani.", "Select a status to focus on the comments that need attention."]),
    step("comments-actions", ["Moderasi dan balas", "Moderate and reply"], ["Aksi per baris mencakup setujui, tolak, tampilkan/sembunyikan, spam, dan hapus. Gunakan Balas untuk merespons langsung di daftar.", "Row actions include approve, reject, show/hide, spam, and delete. Use Reply to respond inline."]),
  ],
  "/admin/feedback": [
    step("feedback-filters", ["Cari dan saring masukan", "Search and filter feedback"], ["Gunakan Cari, Kategori, dan Status untuk menyaring daftar di halaman ini.", "Use Search, Category, and Status to narrow the current page."]),
    step("feedback-list", ["Daftar masukan", "Feedback list"], ["Pilih masukan di daftar untuk membaca pesan lengkapnya. Di ponsel, detail terbuka di panel terpisah.", "Select an entry to read the full message. On mobile, details open in a separate panel."]),
    step("feedback-detail", ["Detail dan tindak lanjut", "Details and follow-up"], ["Balas via Email atau perbarui status masukan dari panel detail.", "Reply by email or update the feedback status from the detail panel."], "left"),
  ],
  "/admin/scheduler": [
    step("scheduler-tabs", ["Ruang kerja Scheduler", "Scheduler views"], ["Beralih antara Aturan, Antrean, Kalender, dan Template untuk melihat jadwal dari sudut berbeda.", "Switch between Rules, Queue, Calendar, and Templates to check scheduling from different views."]),
    step("scheduler-add", ["Tambah rule", "Add a rule"], ["Tentukan frekuensi, waktu, dan target untuk slot publikasi berikutnya.", "Set the frequency, timing, and target for upcoming publication slots."]),
    step("scheduler-list", ["Daftar jadwal", "Schedule list"], ["Tinjau aturan aktif dan slot berikutnya, atau buka Antrean untuk melihat pekerjaan terjadwal.", "Review active rules and upcoming slots, or open Queue to see scheduled jobs."]),
  ],
  "/admin/ads": [
    step("ads-tabs", ["Banner, Pengajuan, dan Slot", "Banners, requests, and slots"], ["Pilih tab untuk mengelola materi iklan, meninjau pengajuan, atau mengatur posisi tayang.", "Choose a tab to manage banners, review requests, or configure placement."]),
    step("ads-bulk", ["Aksi massal dan Tong Sampah", "Bulk actions and Trash"], ["Pilih banner untuk mematikan atau memindahkannya ke Sampah. Buka Tong Sampah untuk memulihkan banner.", "Select banners to disable or move to Trash. Open Trash to restore banners."]),
    step("ads-switch", ["Switch penayangan", "Delivery switch"], ["Gunakan switch untuk mengaktifkan atau menonaktifkan banner. Badge menampilkan status tayang efektif.", "Use the switch to enable or disable a banner. Its badge shows the effective delivery status."]),
  ],
  "/admin/import": [
    step("import-tabs", ["Pilih sumber", "Choose a source"], ["Pilih Notion untuk ekspor Notion, atau Markdown / Obsidian untuk berkas Markdown.", "Choose Notion for a Notion export or Markdown / Obsidian for Markdown files."]),
    step("import-upload", ["Unggah dan periksa berkas", "Upload and check files"], ["Pilih atau seret berkas. Periksa format, ukuran, dan daftar berkas sebelum menjalankan impor.", "Choose or drop files. Check their format, size, and selection before importing."]),
    step("import-history", ["Riwayat impor", "Import history"], ["Buka hasil impor untuk melihat artikel yang berhasil dibuat atau alasan kegagalan.", "Open an import result to see created articles or failure details."]),
  ],
  "/admin/settings": [
    step("settings-identity", ["Identitas situs", "Site identity"], ["Atur judul, deskripsi, dan tautan publik, lalu simpan bagian ini.", "Update the title, description, and public links, then save this section."]),
    step("settings-otp", ["Kanal OTP", "OTP channels"], ["Konfigurasikan dan uji kanal pengiriman yang Anda gunakan.", "Configure and test your delivery channels."]),
    step("settings-delivery", ["Notifikasi admin", "Admin notifications"], ["Atur kanal penerima notifikasi dan simpan pengaturannya di sini.", "Configure notification recipients and save their settings here."]),
  ],
  "/admin/export": [
    step("export-filters", ["Saring artikel", "Filter articles"], ["Cari judul dan pilih status atau kategori untuk mempersempit daftar.", "Search titles and choose a status or category to narrow the list."]),
    step("export-actions", ["Format dan cakupan ekspor", "Export format and scope"], ["Pilih format, lalu jalankan Export Terpilih atau Export Semua.", "Choose a format, then export the selected articles or all articles."]),
    step("export-table", ["Pilih artikel", "Select articles"], ["Centang baris yang ingin disertakan saat memakai Export Terpilih.", "Check the rows to include when using Export Selected."]),
  ],
  "/admin/users": [
    step("users-kpi", ["Ringkasan akun", "Account overview"], ["Tinjau jumlah akun aktif, menunggu persetujuan, dan status keamanan.", "Review active accounts, pending approvals, and security status."]),
    step("users-tabs", ["Tampilan pengguna", "User views"], ["Pilih permintaan pendaftaran, daftar pengguna, atau pengaturan registrasi.", "Choose registration requests, the user list, or registration settings."]),
    step("users-list", ["Kelola akun", "Manage accounts"], ["Gunakan tindakan yang tersedia pada tab aktif untuk meninjau atau mengelola akun.", "Use the available actions in the current tab to review or manage accounts."]),
  ],
  "/admin/audit": [
    step("page-heading", ["Audit log", "Audit log"], ["Halaman ini menampilkan riwayat tindakan administratif dan tidak mengubah data.", "This read-only page shows administrative activity."]),
    step("audit-table", ["Baca entri audit", "Read audit entries"], ["Periksa waktu, aktor, aksi, dan target untuk memahami perubahan yang tercatat.", "Check the time, actor, action, and target to understand recorded changes."]),
    step("audit-pagination", ["Telusuri entri lain", "Browse more entries"], ["Gunakan navigasi di bawah tabel untuk berpindah halaman.", "Use the navigation below the table to move between pages."]),
  ],
  "/admin/profile": [
    step("page-heading", ["Profil saya", "My profile"], ["Tinjau informasi profil dan pengaturan akun Anda.", "Review your profile information and account settings."]),
    step("profile-edit", ["Edit profil", "Edit profile"], ["Gunakan tombol edit untuk memperbarui informasi yang ditampilkan.", "Use Edit to update your displayed information."]),
    step("profile-security", ["Keamanan akun", "Account security"], ["Periksa pengaturan keamanan dan sesi akun Anda.", "Review your account security and sessions."]),
  ],
};

export function getDashboardTour(pathname: string) {
  if (pathname === "/dashboard/notifikasi") return dashboardTours["/admin/notifications"];
  return dashboardTours[pathname] ?? (/^\/admin\/posts\/[^/]+$/.test(pathname) ? editorTour : []);
}
