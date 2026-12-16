# TagihKuy — catatan untuk Claude

Aplikasi web statis (HTML + JavaScript biasa, tanpa build, tanpa Node.js) untuk freelance accountant: catat jam, biaya, invoice berbahasa Inggris dengan PPh 21 dan kurs BI. Data disimpan di localStorage browser, tanpa login, berisi data contoh fiktif.

## Tentang pengguna
- Pengguna adalah freelance accountant dengan 5 klien. Bukan developer. Ini tugas bootcamp.
- Selalu jelaskan dalam **Bahasa Indonesia yang sederhana**.
- Ajukan pertanyaan **satu per satu** dan tunggu jawaban. Jangan menebak.
- **Jangan menambah fitur tanpa bertanya.**
- Kalau ada perhitungan atau aturan yang tampak salah, **beri tahu pengguna**.

## Aturan deploy (WAJIB)
- Nama: judul aplikasi **TagihKuy**, repo GitHub **`tagihkuy`**, proyek Cloudflare Pages **`tagihkuy`** (`tagihkuy.pages.dev`). Kalau nama sudah dipakai orang lain, **tanya pengguna dulu** sebelum memakai nama lain.
- **Jangan push ke GitHub dan jangan deploy** sampai ketiga syarat ini terpenuhi:
  1. semua contoh angka lolos di `tests.html`,
  2. pengguna sudah mencoba aplikasi di laptopnya,
  3. pengguna **menulis kata "deploy"**.
- Sebelum menjalankan perintah yang butuh login atau izin (memasang Git/GitHub CLI, `gh auth login`, Cloudflare), **jelaskan dulu apa yang akan terjadi**.
- **Update 13 Des 2026 (setelah deploy tema)**: atas permintaan pengguna `gh` **logout lagi** (token dicabut, Credential Manager kosong). Git dan GitHub CLI tetap terpasang. Push berikutnya: `gh auth login` lagi (jelaskan dan minta izin dulu).
- Update 13 Des 2026 (deploy tema): `gh` sempat login lagi sebagai `arikarunxx`; tema Oranye + Plum sudah di-deploy (commit `f819641`, live di tagihkuy.pages.dev, 181/181). Catatan ini sendiri belum ter-push.
- Update 13 Des 2026 (sebelumnya): `gh` sempat logout lagi atas permintaan pengguna; Git dan GitHub CLI tetap terpasang.
- Update 12 Des 2026 (malam): Git dan GitHub CLI **dipasang lagi**, `gh` login lagi sebagai `arikarunxx`. Masukan penguji Mirah sudah di-deploy (commit `c6edab8`, live di tagihkuy.pages.dev, 181/181). Push lewat Git di folder ini memakai `gh auth git-credential` (diatur lokal); Git kadang menampilkan "Cannot prompt…" tetapi push tetap berhasil — cek dengan `gh api repos/arikarunxx/tagihkuy/commits/main`.
- Update 12 Des 2026 (sore, sudah tidak berlaku): `gh` sempat logout dan Git serta GitHub CLI sempat dicopot atas permintaan pengguna.
- Per 12 Des 2026 (sebelumnya): Git dan GitHub CLI terpasang (winget), `gh` login sebagai `arikarunxx`. Repo publik **github.com/arikarunxx/tagihkuy** sudah dibuat dan di-push (branch `main`, 17 file). `core.autocrlf=false` hanya untuk folder ini. Push berikutnya tetap minta izin pengguna dulu. **Sudah live di https://tagihkuy.pages.dev** (12 Des 2026, Cloudflare Pages lewat alur "legacy Pages workflow", tanpa build, tanpa Zero Trust). Setiap push ke `main` otomatis di-deploy ulang oleh Cloudflare. (Catatan lama per 11 Des 2026: Git, GitHub CLI, Node.js, dan Python belum terpasang.) Pengguna sudah punya akun GitHub dan Cloudflare. Rencana: repo GitHub disambungkan ke Cloudflare Pages lewat dashboard Cloudflare (tanpa build command, output directory = root).
- **Email commit (permintaan pengguna, 12 Des 2026)**: jangan pernah pakai email asli pengguna di commit. Pakai email noreply GitHub `ID+username@users.noreply.github.com` (ID dan username diambil dari akun GitHub pengguna setelah login, mis. `gh api user`). Diatur **hanya untuk folder TagihKuy** (`git config user.email` / `user.name` tanpa `--global`), bukan untuk seluruh laptop. Cek dengan `git log --format=%ae` sebelum push.
- File asli pengguna `BCA Mutasi Feb2026 dummy.csv` **tidak boleh masuk repo** (sudah ada di `.gitignore`). Pakai `contoh/mutasi-bca-contoh.csv` (fiktif).

## Keputusan hasil wawancara
| Topik | Keputusan |
|---|---|
| Klien USD | Bisa di luar negeri (biasanya mode no tax) atau di Indonesia (boleh gross up/withheld). PPh 21 klien USD dihitung dan ditulis **dalam USD**. |
| Pembulatan | IDR ke rupiah, USD ke **sen**. Semua uang disimpan sebagai **bilangan bulat** (rupiah / sen). Kurs disimpan ×1000 (bilangan bulat). |
| Gross up | Bruto terkecil yang memenuhi `bruto − PPh21(bruto) = fee jasa + biaya tools` **persis**. |
| PPh 21 | Selalu 2,5% (peringatan batas Rp120 juta sengaja belum dibuat). Dasar = fee jasa + biaya tools. Reimbursement tidak kena PPh 21. Pembulatan setengah ke atas. |
| PPh 21 vs bukti potong | Angka rupiah di bukti potong (kurs KMK) bisa beda dari invoice. Selisih itu dihitung pengguna di luar aplikasi. |
| Biaya | Dicatat dalam **mata uang klien**, tanpa konversi (klien USD → input USD). |
| Jam kerja | Seperti Clockify: dicatat per detik, fee = total detik × rate ÷ 3600, **dibulatkan sekali** per invoice. Timesheet tampil jam:menit dan jam desimal. |
| Nomor invoice | `INV-TK-YYMM-NNN` (contoh `INV-TK-2612-001`), nomor urut kembali ke 001 setiap bulan. |
| Tenggat bayar | Per klien (dalam hari). Due date = tanggal invoice + tenggat. |
| Pengaturan › Akun | Nama, jabatan, alamat, email, telepon, NPWP, rekening IDR, SWIFT + alamat bank, Wise, PayPal, **logo** (PNG/JPG ≤ 300 KB, permintaan pengguna). Hanya tersimpan di browser. |
| Pembayaran USD | Jumlah diterima **selalu dalam rupiah**. Selisih kurs = (rupiah diterima + PPh 21 menurut bukti potong dalam rupiah) − (total invoice USD × kurs invoice). Positif = laba, negatif = rugi. |
| Kurs | `https://api.frankfurter.dev/v2/rate/USD/IDR?providers=BI&date=YYYY-MM-DD` (otomatis memakai hari kerja terakhir). Tanggal di masa depan → API 404, jadi dipakai kurs terbaru. Bisa diubah manual (sumber jadi "Manual"). Kurs, tanggal kurs, dan sumber disimpan di invoice. |
| CSV BCA | Format KlikBCA. Tahun diambil dari baris "Periode". Abaikan baris PEND dan DB. Jumlah dibaca dalam sen. Invoice IDR dicocokkan tepat; invoice USD disarankan sebagai "perkiraan" jika selisih ≤ 3% dari (ditransfer × kurs invoice). Pengguna yang mengonfirmasi. |
| Bahasa | Aplikasi dalam Bahasa Indonesia, invoice dalam Bahasa Inggris. |

### Tema "Oranye + Plum" (permintaan pengguna, 13 Des 2026; MENGGANTIKAN warna, font, dan sudut di bagian "Gaya tampilan" di bawah)
- Hanya warna dan font yang diubah; logika, teks, dan fitur tidak. **Semua warna ada di variabel CSS `:root` di `css/style.css`** (ganti tema = ubah di situ saja).
- Menu samping latar `#FFFFFF`, garis kanan `#EDE5DE`; teks menu `#4A403A`, ikon `#6E6259`; menu aktif latar `#F3E6EF`, teks + ikon `#6A2E5C`. Kotak logo TK `#FF8A3D` huruf `#2A1A10` (juga favicon).
- Latar halaman `#FAF7F4`; kartu/kotak putih, garis `#EDE5DE`, **sudut 14px** (`--radius-box`); **tombol dan kolom isian sudut 10px** (`--radius`). Teks utama `#2A2522`, teks kedua `#6E6259`.
- Tombol utama (START, Simpan, Buat invoice, …) `#FF8A3D` dengan huruf **`#2A1A10` tebal** (bukan putih). Tautan `#6A2E5C` bergaris bawah. "Belum ditagih" `#FFEFE3`/`#9C3D07`; Lunas & uang masuk latar `#E4F0E8`, huruf **`#2F6B45`** (dulu `#3E7B55`, diganti supaya kontras cukup). Merah STOP/hapus/salah input tetap `#C62828`/`#FDECEA`. Titik warna klien tetap. **Jangan tambah warna lain.**
- Font **Nunito** (Google Fonts, **400/500/600/700/800**); offline → font sistem. Teks yang dulu tebal 500 tetap 500. Angka jam dan rupiah tebal min. 600 + tabular (aturan di akhir `style.css`).
- Kontras (dicek 13 Des 2026): teks kedua di `#FAF7F4` 5,5:1; tombol 7,1:1; Belum ditagih 6,1:1; Lunas 5,4:1; hijau di putih 6,3:1.
- **Huruf (13 Des 2026)**: menu samping (juga tab di HP) dan tombol START/STOP/TAMBAH **tidak lagi kapital semua** — tampil "Catat jam", "Start", "Stop", "Tambah" lewat CSS (teks di kode tetap "START" dll.). Label kapital di dokumen invoice (DESCRIPTION, BILL TO, …) tetap. Menu aktif di laptop = **pil sudut 10px, jarak 8px dari tepi kiri/kanan** (ikon tetap sejajar); di HP tetap tab dengan garis bawah plum.
- tests.html ikut tema (font + warna). INV-TK-2611-001 tetap muat 1 halaman A4 dengan Nunito (dicek headless).

### Gaya tampilan (permintaan pengguna, 11 Des 2026; warna/font/sudut sudah diganti tema di atas, aturan lain tetap berlaku)
Tenang dan padat seperti Clockify, bukan huruf besar yang mencolok.
- **Ukuran huruf**: teks isi, isi tabel, isi form 14px tebal normal. Menu panel kiri 13px huruf kapital. Label kolom dan label form 12px abu. Judul halaman 18px; **tidak ada judul lebih besar dari 18px** (termasuk judul INVOICE di dokumen). Angka penting (timer, total jam, total jumlah) 18–20px tebal 500, bukan tebal sekali. Tombol 13–14px.
- **Warna**: panel menu kiri navy `#1F2A44`, teks menu abu muda `#C9D0E0`, menu aktif latar `#2E3B5C` teks putih. Tombol utama (START, TAMBAH, Buat invoice, Terapkan filter, Simpan, dll.) mustard `#F2B33D` dengan teks navy `#1F2A44`; tombol STOP tetap merah. Latar halaman `#F4F5F8`, kotak isi putih dengan garis tipis `#DFE3EA`, **tanpa bayangan**, sudut 2–4px (dipakai 3px). Teks utama `#333333`, teks keterangan `#666666`.
- **Favicon**: `favicon.svg`, kotak navy `#1F2A44` dengan huruf TK mustard `#F2B33D`.
- **Font**: Roboto dari Google Fonts; cadangan Segoe UI kalau tidak ada internet.
- **Jarak** antar elemen dan padding dibuat kecil supaya satu layar muat banyak data.
- **Bahasa**: semua tulisan aplikasi Bahasa Indonesia secara konsisten (menu Laporan, kolom Entri/Jumlah/Waktu/Durasi, tombol Buat invoice/Cetak/Ekspor, periode Hari ini/Kemarin/Minggu ini/…). **Invoice tetap Bahasa Inggris** (begitu juga timesheet cetak dan file Excel, karena dokumen untuk klien). Istilah yang memang dipakai pengguna tetap: START/STOP/TAMBAH, Gross up, Reimbursement, Biaya tools, rate.
- **Tanggal** format Indonesia: `11 Des 2026` (atau `11/12/2026`).
- Mode gelap dihapus karena warna sudah ditentukan pengguna.
- **Kotak konfirmasi**: jangan pernah pakai `confirm()` / `alert()` / `prompt()` bawaan browser ("This page says"). Pakai kotak sendiri (`ask()` / `confirmBox()` di `js/app.js`) berbahasa Indonesia dengan tombol **"Ya"** dan **"Tidak"** atau **"Batal"**. Untuk hapus dan reset, kursor awal di "Batal" (tekan Enter tidak langsung menghapus); tombol Esc = Batal/Tidak. Isi pertanyaan menyebut apa yang akan dihapus (nama, nomor invoice, jumlah).

### Tata letak (permintaan pengguna, 11 Des 2026)
- Tata letak meniru **gaya** Clockify: menu di sisi kiri (Catat jam, Laporan, Klien, Biaya, Invoice, Pembayaran, Cocokkan BCA, Pengaturan), Catat jam = halaman utama.
- Baris pencatat di atas: "Sedang mengerjakan apa?", klien, timer, START/STOP. Ada tombol mode manual (jam mulai, jam selesai, tanggal, TAMBAH).
- Entri dikelompokkan per minggu (mulai Senin) dan per hari, dengan total. Setiap baris: deskripsi, klien dengan titik warna, jam mulai–selesai, durasi, tombol ▷ lanjutkan timer.
- **Masukan penguji Mirah (12 Des 2026)**: menu "Biaya" diganti **"Biaya klien"** (menu, judul, menu HP; route tetap `#biaya`, tab Laporan tetap "Biaya"), dengan kalimat pembuka "Catat biaya yang ditagihkan ke klien. Biaya ini otomatis masuk ke invoice…". Menu samping bisa disembunyikan lewat tombol kotak «/» di tepi kanan (tengah tinggi layar): tertutup = ikon saja (56px), nama muncul kecil saat ikon disorot, pilihan disimpan di localStorage `tagihkuy.sideCollapsed`. Di HP (≤820px) tombol itu tidak tampil; menu atas digeser ke samping, tepinya memudar kalau masih ada menu lain, dan menu yang aktif otomatis digeser agar terlihat.
- **Jangan** pakai logo, nama, atau warna merek Clockify. **Jangan** salin data dari screenshot pengguna.
- Durasi manual = jam selesai − jam mulai. Durasi (detik) tetap jadi dasar perhitungan.
- **Input manual (permintaan pengguna, 11 Des 2026)** — pemeriksaan di `TKStore.checkManualTimes`:
  1. Jam selesai lebih awal dari jam mulai (contoh 11:19–08:19) **tidak langsung disimpan**. Muncul pertanyaan "Jam selesai lebih awal dari jam mulai. Apakah pekerjaan ini melewati tengah malam?" **Ya** → disimpan lewat tengah malam (+24 jam, tampil dengan tanda "+1"). **Tidak** → tidak disimpan, kolom jam diberi tanda merah.
  2. Durasi satu entri **lebih dari 12 jam** → minta konfirmasi dulu ("Ya, simpan" / "Tidak"). Tepat 12 jam tidak ditanya.
  3. Jam selalu **format 24 jam** (08:19, 23:30), kotak teks biasa (bukan kolom jam bawaan browser yang bisa AM/PM). Ketikan "819", "8:19", "8.19" dirapikan jadi 08:19. Kolom cukup lebar (64px).
  4. Semua kolom tanggal di aplikasi (Catat jam, Biaya, Invoice, Kurs, Pembayaran) tampil **dd/mm/yyyy** (09/12/2026), kotak teks + ikon kalender. Tanggal salah (mis. 31/02 atau format Amerika 12/31/2026) diberi tanda merah. Disimpan tetap sebagai `YYYY-MM-DD`.

### Laporan (permintaan pengguna, 11 Des 2026; dulu bernama Reports)
- Menu **Laporan** (`#laporan`) di panel kiri (setelah Catat jam), tab **Ringkasan, Rinci, Mingguan, Biaya** (dulu Summary, Detailed, Weekly, Expense). **Tidak ada** Shared, Attendance, Assignments, dan **tidak ada tombol Rounding**.
- Periode: Hari ini, Kemarin, Minggu ini, Minggu lalu, Dua minggu terakhir, Bulan ini, Bulan lalu, Tahun ini, Tahun lalu, plus kalender dua bulan untuk rentang sendiri, dan panah ‹ › untuk mundur/maju satu periode. Minggu mulai Senin. Dua minggu terakhir = minggu lalu + minggu ini. Default Bulan ini.
- Filter klien (boleh lebih dari satu) baru berlaku setelah tombol **"Terapkan filter"**. Periode langsung berlaku.
- Bar total di atas tabel: Total jam, Jumlah (**dipisah per mata uang**, IDR dan USD tidak dijumlahkan), Buat invoice, Cetak, Ekspor (PDF lewat jendela cetak "Save as PDF"; Excel `.xlsx` dibuat di browser tanpa internet oleh `js/xlsx.js`).
- Kolom Waktu menampilkan jam mulai–selesai. Data yang tersimpan sebelum ada jam mulai/selesai dilengkapi otomatis saat dibuka (`TKStore.fillMissingTimes`): hanya entri data contoh yang id, tanggal, dan durasinya masih sama; durasi tidak diubah. Entri lain tanpa jam tetap "—".
- Jumlah per baris = detik × rate ÷ 3600 dibulatkan sendiri. Total per klien = total detik × rate, **dibulatkan sekali** per klien per rate (sama seperti fee invoice), jadi bisa beda Rp1 dari jumlah baris. Rate entri yang sudah ditagih = rate di invoice; yang belum = rate klien saat ini.
- **Buat invoice**: memakai entri yang dicentang (tab Rinci), atau semua hasil filter kalau tidak ada yang dicentang. Entri yang sudah ditagih diberi tanda ✓ nomor invoice, tidak bisa dicentang, dan tidak ikut. Satu invoice = satu klien: kalau entri berasal dari lebih dari satu klien, pengguna memilih kliennya. Lalu form invoice yang sudah ada terbuka dengan klien dan entri terisi (mode pajak = default klien, tanggal = hari ini atau tanggal entri terakhir kalau lebih baru). Biaya yang belum ditagih tetap tercentang otomatis seperti biasa. Tombol "Buat invoice baru" di menu Invoice tetap ada.
- Cetak/Ekspor hanya **timesheet** (Bahasa Inggris: tanggal, pekerjaan, jam, amount), terpisah dari invoice. Perhitungan invoice dan PPh 21 **tidak diubah**.
- **File Excel** (`TKReport.excelRows` + `TKXlsx.build`, permintaan pengguna 11 Des 2026): tanggal = tanggal Excel sungguhan format `dd/mm/yyyy`; jam mulai/selesai = nilai waktu `hh:mm`; durasi = nilai waktu `[h]:mm:ss` (bisa dijumlahkan dengan SUM, lebih dari 24 jam tetap benar); Amount pakai pemisah ribuan (IDR `#,##0`, USD `#,##0.00`, USD dalam dolar bukan sen); baris judul dan baris Total tebal; baris judul dikunci (freeze); kolom Invoice berisi nomor invoice untuk entri yang sudah ditagih (kosong kalau belum, termasuk entri dari invoice yang dibatalkan).

### Form dan pesan salah input (permintaan pengguna, 11 Des 2026)
- Pesan salah input **Bahasa Indonesia**, muncul **tepat di bawah kolom yang salah**, kolom diberi garis merah (`fieldError()` / `validateForm()` di `js/app.js`). Pesan hilang saat kolom diketik ulang.
- **Jangan** pakai pesan bawaan browser (contoh "Please include an '@'"): semua form diberi `novalidate`; email, wajib isi, angka, tanggal, dan jam diperiksa sendiri. Isian di dalam kotak konfirmasi (mis. alasan batal) juga begitu.

### Pembatalan invoice / VOID (permintaan pengguna, 11 Des 2026; menggantikan tombol "Hapus" invoice)
- Tombol **"Batalkan"** hanya untuk invoice yang **belum dibayar**; untuk invoice Lunas / sudah ada pembayarannya tombolnya **disembunyikan** di daftar (12 Des 2026). Di daftar invoice, Nomor, Tanggal, Jatuh tempo, dan angka tidak turun baris; alasan batal boleh turun baris. Wajib isi **alasan singkat** di kotak konfirmasi ("Ya, batalkan" / "Tidak").
- Invoice **tetap ada** di daftar dengan status "Dibatalkan", tanggal batal (`voidedAt`), dan alasan (`voidReason`); `status: 'void'`. **Nomornya tidak dipakai ulang** (invoice berikutnya di bulan yang sama dapat nomor sesudahnya).
- Jam kerja dan biayanya **dibuka lagi** (belum ditagih) supaya bisa ditagih ulang.
- Masih bisa dilihat dan dicetak dengan tanda besar **"VOID"** dan catatan (Bahasa Inggris) tanggal batal + alasan. Tidak dihitung di total daftar invoice, tidak muncul di pilihan Pembayaran / Cocokkan BCA, tidak bisa dicatat pembayarannya, dan tidak dihitung di laporan.
- Invoice yang **sudah ada pembayarannya tidak bisa dibatalkan**: muncul pesan bahwa pembayarannya harus dihapus dulu di menu Pembayaran.
- Logika di `TKStore.voidInvoice`, `isVoid`, `unpaidInvoices` (`js/store.js`). Tidak ada lagi fungsi hapus invoice.

### Cetak invoice (permintaan pengguna, 11 Des 2026)
- Tanggal, judul, alamat file, dan nomor halaman dari browser **tidak ikut tercetak**: `@page { margin: 0 }` (browser tidak punya tempat untuk header/footer), jarak tepi diganti padding 14–15 mm di dokumen yang diulang di setiap halaman (`box-decoration-break: clone`). Pengguna tidak perlu mengubah pengaturan print.
- **Tata letak cetak (permintaan pengguna, 12 Des 2026)**: kotak Payment details (termasuk kalimat "Please include invoice number…") **tidak boleh terbelah**; kalau tidak muat, seluruh kotak pindah ke halaman berikutnya. Baris tabel dan baris total tidak terbelah antar halaman. Timesheet selalu mulai di halaman baru. Jarak antar bagian dirapatkan saat cetak (ukuran huruf tetap) supaya invoice seperti INV-TK-2611-001 muat satu halaman A4, juga dengan logo. Di Payment details, label dan isi sejajar satu baris (`.kv`).
- Cara cek hasil cetak sungguhan: Chrome headless `--print-to-pdf` ke halaman invoice (lewat server lokal), lalu baca PDF-nya. Sudah dicek: INV-TK-2611-001, INV-TK-2611-003 (USD dengan SWIFT/Wise/PayPal), keduanya dengan logo, dan invoice dengan banyak baris biaya (kotak pindah utuh ke halaman 2).
- Logo: kalau sudah diunggah, tampil di invoice. Kalau belum ada logo, tampil **nama pengguna saja** (tidak pernah logo TagihKuy).

### Panduan dan README (masukan Teaching Assistant, 16 Des 2026; belum di-deploy)
- Menu **Panduan** (`#panduan`, ikon buku) paling bawah setelah Pengaturan, juga di menu HP dan menu lipat. Tidak muncul otomatis.
- Isi: judul, kalimat pengantar, kotak "Mulai cepat" (Pengaturan → Klien → Catat jam → Biaya klien → Laporan → Invoice → Pembayaran), lalu 11 bagian buka-tutup (0 Sebelum mulai … 10 Tanya jawab). Saat dibuka semua **tertutup**; tombol `<button aria-expanded>` (Enter/Spasi jalan). Bagian terbuka: 3–5 poin, contoh angka dari tests.html, gambar di kanan (HP: di bawah), tombol "Buka [halaman]". Isi teks ada di array `GUIDE` di `js/app.js`; **setiap kalimat harus sesuai kode** — kalau fitur berubah, perbarui Panduan juga.
- Gambar Panduan: `img/panduan/*.png` (data contoh fiktif, dipotret headless 2x). README: `docs/gambar/tagihkuy-alur.png` (dari pengguna) + `docs/gambar/panduan-*.png` (lebar 1000 px). Jangan pakai gambar dari internet atau data asli.
- README: gambar alur di bawah judul, tautan tagihkuy.pages.dev, lalu "Cara pakai" 7 langkah (Pembayaran termasuk Cocokkan BCA), masing-masing 1 screenshot.

### Keputusan Claude yang sudah disampaikan (pengguna boleh mengoreksi)
- Catat jam memakai dua mode (timer / manual) yang dipilih lewat ikon di ujung kanan baris, seperti Clockify.
- Wise, PayPal, dan SWIFT hanya muncul di invoice USD. Invoice IDR hanya menampilkan rekening IDR.
- Ada tombol untuk penguji: "Pakai contoh CSV fiktif", "Unduh contoh CSV", "Reset ke data contoh" (Pengaturan › kotak "Data contoh", dengan konfirmasi Ya/Batal). Data contoh di browser **tidak** ikut berubah otomatis saat data contoh di kode diperbarui; pengguna/penguji menekan tombol reset ini.

## Contoh angka yang wajib lolos test
Fee 25 jam × Rp400.000 = 10.000.000; biaya tools 181.550; reimbursement 385.000.
- Gross up: bruto 10.442.615, PPh 21 261.065, total invoice 10.827.615, ditransfer 10.566.550.
- Withheld: bruto 10.181.550, PPh 21 254.539, total invoice 10.566.550, ditransfer 10.312.011.
- No tax: PPh 21 0, total invoice 10.566.550, ditransfer 10.566.550.
- Selisih kurs: USD 1.000 × 18.155 = Rp18.155.000, diterima Rp18.040.000 → rugi Rp115.000.

Data contoh (fiktif): Yayasan Contoh Cerdas memakai mode **Dipotong (withheld)** karena yayasan di Indonesia memotong PPh 21 (INV-TK-2611-004: bruto 2.400.000, PPh 21 60.000, ditransfer 2.340.000; baris PEND di CSV contoh ikut 2.340.000). Contoh "Tanpa pajak" hanya klien luar negeri (Maple Harbor).

## Sengaja belum dibuat (jangan dibuat tanpa bertanya)
Laporan pendapatan bulanan, export Xero, peringatan batas Rp120 juta, login, database online, kurs pajak KMK, payment gateway, timer otomatis berdasarkan aplikasi yang dibuka (butuh aplikasi desktop).

## Layak dikembangkan (belum dibuat, tanya pengguna dulu)
- Daftar lengkap ada di README › "Layak dikembangkan" (login + database online untuk tim, kurs KMK, payment gateway, laporan pendapatan + export Xero, bank selain BCA, timer otomatis desktop, panel pilih bahasa, mode retainer, kirim invoice ke email klien).

## Catatan teknis
- Logika uang: `js/calc.js`; CSV BCA: `js/bca.js`; penyimpanan & invoice: `js/store.js`; data contoh: `js/seed.js`; periode & total laporan: `js/report.js`; file Excel: `js/xlsx.js`; tampilan: `js/app.js`; test: `tests.html` + `js/tests.js`.
- Script dimuat sebagai script biasa (bukan ES module) agar `index.html` bisa dibuka dengan klik dua kali.
- `js/contoh-csv.js` adalah salinan otomatis `contoh/mutasi-bca-contoh.csv`. Kalau CSV diubah, buat ulang salinannya (test memeriksa keduanya sama saat dibuka lewat server). Saat tests.html dibuka dengan klik dua kali (`file://`), test ke-181 diganti pemeriksaan kelengkapan salinan (total kredit 34.013.895,67 + baris Saldo Akhir), supaya jumlah test **selalu 181** di kedua cara membuka (dulu 180 lewat klik dua kali; pengguna melihatnya 12 Des 2026). Kalau CSV contoh diubah, perbarui angka itu juga.
- Server lokal untuk mencoba: `.claude/serve.ps1` (port 8787, lewat `.claude/launch.json`).
