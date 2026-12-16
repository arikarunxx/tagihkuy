# TagihKuy

![Alur TagihKuy dalam 7 langkah](docs/gambar/tagihkuy-alur.png)

**Coba langsung:** [tagihkuy.pages.dev](https://tagihkuy.pages.dev). Panduan lengkap ada di menu **Panduan** di dalam aplikasi.

## Cara pakai

Buka [tagihkuy.pages.dev](https://tagihkuy.pages.dev), atau klik dua kali `index.html` di laptop (internet hanya dibutuhkan untuk mengambil kurs BI). Aplikasi sudah berisi data contoh fiktif, jadi semua langkah di bawah bisa langsung dicoba. Semua gambar di bawah memakai data contoh fiktif.

### 1. Pengaturan

Isi nama, NPWP, rekening IDR, dan untuk klien USD juga SWIFT, Wise, dan PayPal, lalu tekan **Simpan pengaturan**. Logo PNG atau JPG (maksimal 300 KB) boleh diunggah; tanpa logo, invoice menampilkan nama Anda. Semua data ini tampil di invoice.

![Pengaturan: kotak Identitas dan Rekening IDR](docs/gambar/panduan-akun.png)

### 2. Klien

Isi nama klien, mata uang (IDR atau USD), rate per jam, mode pajak default (Gross up, Dipotong, atau Tanpa pajak), dan tenggat bayar dalam hari. Klien di luar negeri biasanya memakai Tanpa pajak. Setelah klien punya jam, biaya, atau invoice, mata uangnya tidak bisa diubah.

![Daftar klien](docs/gambar/panduan-klien.png)

### 3. Catat jam

Isi "Sedang mengerjakan apa?", pilih klien, tekan **Start**, lalu **Stop**. Untuk input manual, klik ikon daftar di ujung kanan, isi jam mulai dan jam selesai (format 24 jam), lalu tekan **Tambah**. Waktu dicatat per detik, dan timer tetap berjalan walaupun halaman ditutup.

![Baris pencatat jam dan daftar entri](docs/gambar/panduan-jam.png)

### 4. Biaya klien

Catat biaya dalam mata uang klien. **Biaya tools** ikut dasar PPh 21, sedangkan **reimbursement** ditagih sesuai struk tanpa markup, tidak kena PPh 21, dan bukan pendapatan. Biaya yang belum ditagih otomatis tercentang saat membuat invoice untuk klien itu.

![Penjelasan Reimbursement dan Biaya tools](docs/gambar/panduan-biaya.png)

### 5. Laporan

Pilih periode dan klien, lalu tekan **Terapkan filter**. Di tab **Rinci**, centang entri (atau biarkan kosong untuk semua), lalu tekan **Buat invoice**. **Cetak** dan **Ekspor** membuat timesheet dalam PDF atau Excel.

![Laporan, tab Ringkasan](docs/gambar/panduan-laporan.png)

### 6. Invoice

Tekan **+ Buat invoice baru**, pilih klien dan tanggal; jam dan biaya yang belum ditagih otomatis tercentang. Nomor dibuat otomatis (`INV-TK-YYMM-NNN`), PPh 21 2,5% dihitung sesuai mode pajak, dan kurs BI diambil otomatis untuk klien USD. Tekan **Cetak / Simpan PDF** untuk menyimpan PDF. Invoice yang salah dan belum dibayar bisa dibatalkan (tanda VOID).

![Invoice INV-TK-2611-001, mode gross up](docs/gambar/panduan-invoice.png)

### 7. Pembayaran (termasuk Cocokkan BCA)

Pilih invoice, lalu isi tanggal, jumlah yang diterima dalam rupiah, PPh 21 sesuai bukti potong, dan status bukti potong. Untuk klien USD, selisih kurs (laba atau rugi) dihitung otomatis. Uang masuk juga bisa dicocokkan lewat **Cocokkan BCA**: unggah CSV mutasi KlikBCA (atau tekan *Pakai contoh CSV fiktif*), lalu tekan **Konfirmasi** pada saran invoice.

![Pembayaran tercatat dengan selisih kurs](docs/gambar/panduan-bayar.png)

Untuk mengembalikan data contoh, buka **Pengaturan** lalu tekan **Reset ke data contoh**.

## Tentang aplikasi

Aplikasi web sederhana untuk freelancer (contoh: freelance accountant) yang perlu **mencatat jam kerja, mencatat biaya, dan membuat invoice berbahasa Inggris dengan PPh 21 dan kurs Bank Indonesia**. Aplikasi ini menggantikan pekerjaan manual di Excel, karena Clockify Basic tidak punya fitur invoice.

- Berjalan di browser dan bisa dibuka **tanpa login**.
- Data **tersimpan di browser** yang sedang dipakai (localStorage). Tidak ada server atau database online.
- Sudah berisi **data contoh fiktif**, jadi penguji bisa langsung mencoba.
- Semua perhitungan uang memakai **bilangan bulat**: rupiah untuk IDR, sen untuk USD.

## Fitur

1. **Klien**: nama, rate per jam, mata uang (IDR/USD), mode pajak default (gross up, dipotong, tanpa pajak), dan tenggat pembayaran per klien.
2. **Catat jam**: timer start/stop yang tetap benar walaupun halaman di-refresh atau ditutup, plus input manual. Setiap catatan punya deskripsi pekerjaan. Waktu dicatat sampai detik, seperti Clockify.
3. **Biaya klien**: biaya yang ditagihkan ke klien, otomatis masuk ke invoice bersama jam kerja.
   - *Reimbursement* (bensin, makan meeting): ditagih sesuai struk, tanpa markup, tanpa PPh 21, tidak masuk pendapatan.
   - *Biaya tools* (contoh: langganan Claude): masuk pendapatan dan ikut dihitung PPh 21.
4. **Invoice** (Bahasa Inggris): PPh 21 2,5% dengan mode gross up, withheld, atau no tax. Dilampiri timesheet (tanggal, pekerjaan, jam, tanpa nominal) dan bagian Payment details. Bisa dicetak atau disimpan sebagai PDF.
5. **Kurs otomatis dari Bank Indonesia** lewat [Frankfurter API v2](https://api.frankfurter.dev/v2/rate/USD/IDR?providers=BI), provider BI. Kalau tanggal invoice jatuh di hari libur atau akhir pekan, dipakai kurs hari kerja terakhir dan tanggal kursnya ditampilkan. Kurs bisa diubah manual. Kurs, tanggal kurs, dan sumbernya disimpan di setiap invoice.
6. **Pembayaran**: tanggal, jumlah diterima (Rp), PPh 21 yang dipotong klien, status bukti potong, dan selisih kurs (laba/rugi) untuk klien USD.
7. **Cocokkan CSV BCA**: upload mutasi KlikBCA (CSV). Baris PEND dan uang keluar diabaikan, lalu aplikasi menyarankan invoice berdasarkan jumlah yang harus ditransfer. Pengguna yang mengonfirmasi.
8. **Laporan**: tab Ringkasan (jam dan jumlah per klien), Rinci (daftar entri dengan centang), Mingguan (jam per hari per klien), dan Biaya (daftar biaya). Periode bisa dipilih (Hari ini sampai Tahun lalu, atau rentang sendiri di kalender) dan digeser dengan panah. Ada filter klien. Dari sini bisa **Buat invoice**, **Cetak** timesheet, dan **Ekspor** ke PDF atau Excel. Jumlah ditampilkan terpisah per mata uang.

Tampilan memakai tema Oranye + Plum dengan huruf Nunito (atau huruf sistem kalau tidak ada internet). Menu samping bisa dilipat, dan di HP menu pindah ke atas. Semua tulisan aplikasi berbahasa Indonesia; invoice tetap berbahasa Inggris.

Ditambah **Pengaturan › Akun**: nama, alamat, NPWP, rekening IDR, SWIFT, Wise, PayPal, dan logo. Semua data ini tampil di invoice. Menu **Panduan** berisi cara pakai lengkap dalam 11 bagian buka-tutup.

## Aturan perhitungan

| | Rumus |
|---|---|
| Fee jasa | total detik × rate per jam ÷ 3.600, dibulatkan **sekali** di akhir |
| Dasar PPh 21 | fee jasa + biaya tools (reimbursement **tidak** termasuk) |
| Withheld | PPh 21 = 2,5% × dasar, dibulatkan (setengah ke atas) |
| Gross up | bruto terkecil yang memenuhi **bruto − PPh 21(bruto) = dasar** secara persis |
| Total invoice | bruto + reimbursement |
| Ditransfer klien | total invoice − PPh 21 |
| Selisih kurs (USD) | (rupiah diterima + PPh 21 menurut bukti potong) − (total invoice USD × kurs invoice) |
| Nomor invoice | `INV-TK-YYMM-NNN`, nomor urut kembali ke 001 setiap bulan |

## Test

Buka **`tests.html`** (atau klik *Lihat test perhitungan* di bagian bawah aplikasi). Halaman ini menjalankan 181 test otomatis, termasuk total di Laporan, pembatalan invoice (VOID), isi file Excel, dan semua contoh angka wajib:

| Mode | Bruto | PPh 21 | Total invoice | Ditransfer |
|---|---|---|---|---|
| Gross up | 10.442.615 | 261.065 | 10.827.615 | 10.566.550 |
| Withheld | 10.181.550 | 254.539 | 10.566.550 | 10.312.011 |
| No tax | 10.181.550 | 0 | 10.566.550 | 10.566.550 |

(fee jasa 25 jam × Rp400.000, biaya tools 181.550, reimbursement 385.000)

Selisih kurs: USD 1.000 × 18.155 = Rp18.155.000, diterima Rp18.040.000, jadi **rugi Rp115.000**.

## Struktur file

```
index.html              aplikasi
tests.html              halaman test
favicon.svg             ikon tab browser (TK)
css/style.css           tampilan
js/calc.js              semua perhitungan uang (bilangan bulat)
js/bca.js               pembaca CSV BCA dan saran pencocokan
js/store.js             penyimpanan di browser dan logika invoice/pembayaran
js/seed.js              data contoh fiktif
js/report.js            periode dan total untuk Laporan
js/xlsx.js              pembuat file Excel (.xlsx) tanpa internet
js/app.js               tampilan dan interaksi
js/contoh-csv.js        salinan contoh CSV (agar bisa dipakai tanpa server)
contoh/mutasi-bca-contoh.csv   contoh mutasi BCA fiktif (termasuk baris PEND)
img/panduan/            potongan layar (data fiktif) untuk menu Panduan
docs/gambar/            gambar alur dan screenshot untuk README (data fiktif)
```

## Sengaja belum dibuat

Laporan pendapatan bulanan, export Xero, peringatan batas Rp120 juta (tarif PPh 21 di versi ini selalu 2,5%), login, database online, kurs pajak KMK, payment gateway, dan timer otomatis berdasarkan aplikasi yang sedang dibuka (fitur ini butuh aplikasi desktop).

## Layak dikembangkan

- Login dan database online, supaya aplikasi bisa dipakai bersama tim.
- Kurs pajak KMK (Keputusan Menteri Keuangan).
- Payment gateway.
- Laporan pendapatan dan export ke Xero.
- Pencocokan mutasi bank selain BCA.
- Timer otomatis saat file klien dibuka (butuh aplikasi desktop).
- Panel pilih bahasa (Indonesia / Inggris) untuk tampilan aplikasi.
- Mode retainer: tarif tetap per periode dan kuota jam.
- Kirim invoice dan timesheet ke email klien.

## Catatan

- Semua nama, rekening, NPWP, dan transaksi di data contoh adalah **fiktif**.
- Data hanya ada di browser yang dipakai. Membuka aplikasi di browser atau laptop lain berarti datanya kosong (berisi data contoh lagi).
- PPh 21 untuk klien USD di Indonesia dihitung dalam USD di invoice. Angka rupiah di bukti potong (kurs KMK) bisa sedikit berbeda, jadi di menu Pembayaran isilah angka rupiah sesuai bukti potong.
