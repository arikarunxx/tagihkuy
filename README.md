# TagihKuy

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

Tampilan dibuat tenang dan padat: menu navy di kiri, tombol utama mustard, huruf Roboto (atau Segoe UI kalau tidak ada internet). Semua tulisan aplikasi berbahasa Indonesia; invoice tetap berbahasa Inggris.

Ditambah **Pengaturan › Akun**: nama, alamat, NPWP, rekening IDR, SWIFT, Wise, PayPal, dan logo. Semua data ini tampil di invoice.

## Cara pakai

**Online:** buka link Cloudflare Pages aplikasi ini.

**Di laptop (tanpa internet, kecuali untuk mengambil kurs BI):** klik dua kali `index.html`.

Alur singkat:

1. **Klien**: periksa atau tambah klien.
2. **Catat jam** (halaman utama): isi "Sedang mengerjakan apa?", pilih klien, tekan **START**, lalu **STOP**. Untuk input manual, klik ikon daftar di ujung kanan baris, lalu isi jam mulai, jam selesai, dan tanggal, kemudian tekan **TAMBAH**. Entri dikelompokkan per minggu dan per hari. Tombol ▷ melanjutkan timer dengan pekerjaan yang sama.
3. **Biaya klien**: catat reimbursement atau biaya tools dalam mata uang klien.
4. **Laporan** → tab **Rinci**: pilih periode dan klien, centang entri (atau biarkan kosong untuk semua), lalu tekan **Buat invoice**. Atau lewat **Invoice** → **Buat invoice baru**: pilih klien dan tanggal. Jam dan biaya yang belum ditagih otomatis tercentang. Untuk klien USD, kurs BI diambil otomatis. Tekan **Buat invoice**, lalu **Cetak / Simpan PDF**.
5. **Pembayaran**: catat uang yang masuk. Bisa juga lewat **Cocokkan BCA**: upload CSV (atau tekan *Pakai contoh CSV fiktif*), lalu tekan **Konfirmasi**.
6. Untuk mengembalikan data contoh, buka **Pengaturan › Akun** lalu tekan **Reset ke data contoh**.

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
