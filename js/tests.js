/* TagihKuy - test otomatis. Buka tests.html di browser. */
(function () {
  'use strict';
  var C = window.TKCalc, B = window.TKBca, S = window.TKStore;
  var results = [];
  var group = '';

  function section(name) { group = name; }
  function eq(name, actual, expected) {
    results.push({ group: group, name: name, ok: actual === expected, actual: actual, expected: expected });
  }
  function ok(name, cond, detail) {
    results.push({ group: group, name: name, ok: !!cond, actual: detail === undefined ? cond : detail, expected: true });
  }
  function throws(name, fn) {
    var threw = false;
    try { fn(); } catch (e) { threw = true; }
    ok(name, threw, threw ? 'error (benar)' : 'tidak error');
  }

  // ===== 1. CONTOH ANGKA WAJIB DARI RENCANA =====
  section('Contoh angka wajib (dari rencana)');
  var fee = C.serviceFee(25 * 3600, 400000);
  eq('Fee jasa 25 jam x Rp400.000', fee, 10000000);

  var g = C.computeInvoice({ fee: fee, tools: 181550, reimb: 385000, mode: 'gross_up' });
  eq('Gross up: bruto', g.gross, 10442615);
  eq('Gross up: PPh 21', g.pph, 261065);
  eq('Gross up: total invoice', g.total, 10827615);
  eq('Gross up: ditransfer', g.transfer, 10566550);
  eq('Gross up: bruto - PPh 21 = fee jasa + biaya tools', g.gross - g.pph, 10000000 + 181550);

  var w = C.computeInvoice({ fee: fee, tools: 181550, reimb: 385000, mode: 'withheld' });
  eq('Withheld: bruto', w.gross, 10181550);
  eq('Withheld: PPh 21', w.pph, 254539);
  eq('Withheld: total invoice', w.total, 10566550);
  eq('Withheld: ditransfer', w.transfer, 10312011);

  var n = C.computeInvoice({ fee: fee, tools: 181550, reimb: 385000, mode: 'none' });
  eq('No tax: PPh 21', n.pph, 0);
  eq('No tax: total invoice', n.total, 10566550);
  eq('No tax: ditransfer', n.transfer, 10566550);

  var fx = C.fxDifference(100000, C.parseRate('18.155'), 18040000, 0);
  eq('Selisih kurs: USD 1.000 x 18.155 tercatat', fx.booked, 18155000);
  eq('Selisih kurs: rugi (negatif)', fx.diff, -115000);

  // ===== 2. Aturan pajak & pembulatan =====
  section('Aturan PPh 21 dan pembulatan');
  eq('Reimbursement tidak kena PPh 21 (withheld, reimb 0 vs 385.000 PPh sama)',
    C.computeInvoice({ fee: fee, tools: 181550, reimb: 0, mode: 'withheld' }).pph, w.pph);
  eq('Biaya tools ikut dasar PPh 21', w.base, 10181550);
  eq('Pembulatan setengah ke atas: 254.538,75 -> 254.539', C.pph21(10181550), 254539);
  eq('Pembulatan ke bawah: 261.065,375 -> 261.065', C.pph21(10442615), 261065);
  eq('Fee 1 jam 7 menit x Rp400.000 = Rp446.667', C.serviceFee(3600 + 7 * 60, 400000), 446667);
  eq('Fee 1 menit x Rp400.000 = Rp6.667 (dibulatkan sekali)', C.serviceFee(60, 400000), 6667);

  // Invarian gross up untuk banyak angka (IDR dan sen USD).
  var bad = 0, firstBad = null;
  var seedNum = 12345;
  function rnd() { seedNum = (seedNum * 1103515245 + 12345) % 2147483648; return seedNum; }
  for (var i = 0; i < 20000; i++) {
    var base = (i < 5000) ? i + 1 : rnd() % 2000000000;
    var gg = C.grossUp(base);
    if (gg - C.pph21(gg) !== base) { bad++; if (!firstBad) firstBad = base; }
  }
  eq('Gross up selalu tepat: bruto - PPh 21 = dasar (20.000 angka acak)', bad, 0);
  var u = C.computeInvoice({ fee: C.serviceFee(3 * 3600 + 20 * 60, 3000), tools: 1250, reimb: 800, mode: 'gross_up' });
  eq('USD (sen): fee 3 jam 20 menit x USD 30 = USD 100,00', u.fee, 10000);
  eq('USD (sen): gross up tepat sampai sen', u.gross - u.pph, 11250);
  ok('Semua hasil berupa bilangan bulat', [g, w, n, u].every(function (r) {
    return ['fee', 'tools', 'reimb', 'base', 'gross', 'pph', 'total', 'transfer'].every(function (k) { return Number.isSafeInteger(r[k]); });
  }));
  throws('Menolak angka desimal', function () { C.computeInvoice({ fee: 100.5, tools: 0, reimb: 0, mode: 'none' }); });

  // ===== 3. Kurs =====
  section('Kurs');
  eq('Kurs "18.155" -> 18155,000', C.parseRate('18.155'), 18155000);
  eq('Kurs API 18375.005 -> 18375,005', C.parseRate(18375.005), 18375005);
  eq('Kurs "18.375,005" (format Indonesia)', C.parseRate('18.375,005'), 18375005);
  eq('USD 1.234,56 x 18.375,005 = Rp22.685.046 (dibulatkan)', C.usdCentsToIdr(123456, 18375005), 22685046);
  eq('Selisih kurs dengan PPh 21 bukti potong: laba', C.fxDifference(100000, 18000000, 17600000, 450000).diff, 50000);

  // ===== 4. Nomor invoice =====
  section('Nomor invoice');
  eq('Invoice pertama Desember 2026', C.nextInvoiceNumber([], '2026-12-11'), 'INV-TK-2612-001');
  eq('Nomor urut berlanjut di bulan yang sama', C.nextInvoiceNumber(['INV-TK-2612-001', 'INV-TK-2612-002', 'INV-TK-2611-009'], '2026-12-20'), 'INV-TK-2612-003');
  eq('Nomor urut kembali ke 001 di bulan baru', C.nextInvoiceNumber(['INV-TK-2612-005'], '2027-01-03'), 'INV-TK-2701-001');

  // ===== 5. Input & tampilan =====
  section('Input dan format');
  eq('Input "10.000.000" IDR', C.parseMoney('10.000.000', 'IDR'), 10000000);
  eq('Input "1.000,50" USD -> 100050 sen', C.parseMoney('1.000,50', 'USD'), 100050);
  eq('Input "1000.5" USD -> 100050 sen', C.parseMoney('1000.5', 'USD'), 100050);
  eq('Input "25" USD -> 2500 sen', C.parseMoney('25', 'USD'), 2500);
  eq('Format invoice IDR', C.formatMoney(10827615, 'IDR', 'en'), 'IDR 10,827,615');
  eq('Format aplikasi IDR', C.formatMoney(-115000, 'IDR', 'id'), '-Rp115.000');
  eq('Format USD', C.formatMoney(100050, 'USD', 'en'), 'USD 1,000.50');
  eq('Durasi 1 jam 7 menit (jam:menit)', C.formatHM(4020), '1:07');
  eq('Durasi 1 jam 7 menit (desimal)', C.formatDecimalHours(4020, 'en'), '1.12');

  // ===== 6. Timer =====
  section('Timer tetap benar setelah refresh');
  var t0 = Date.UTC(2026, 11, 11, 1, 0, 0);
  eq('Timer dihitung dari waktu mulai yang tersimpan', S.timerElapsedSeconds({ startedAt: t0 }, t0 + (2 * 3600 + 5) * 1000), 7205);
  var stored = JSON.parse(JSON.stringify({ timer: { startedAt: t0 } })); // simulasi simpan -> refresh -> muat
  eq('Setelah disimpan & dimuat ulang hasilnya sama', S.timerElapsedSeconds(stored.timer, t0 + 7205000), 7205);

  section('Jam mulai & selesai, kelompok minggu');
  eq('09:00 – 15:00 = 6 jam', S.durationFromTimes('09:00', '15:00'), 6 * 3600);
  eq('22:30 – 01:15 (lewat tengah malam) = 2 jam 45 menit', S.durationFromTimes('22:30', '01:15'), 2 * 3600 + 45 * 60);
  eq('Jam mulai = jam selesai -> 0', S.durationFromTimes('10:00', '10:00'), 0);
  ok('Jam tidak valid ditolak', isNaN(S.durationFromTimes('25:00', '10:00')));
  eq('Minggu dimulai hari Senin (Minggu 6 Des -> Senin 30 Nov)', S.weekStartISO('2026-12-06'), '2026-11-30');
  eq('Senin 7 Des -> minggu 7 Des', S.weekStartISO('2026-12-07'), '2026-12-07');
  eq('Melewati tahun (Jumat 1 Jan 2027 -> Senin 28 Des 2026)', S.weekStartISO('2027-01-01'), '2026-12-28');

  section('Input manual: jam selesai lebih awal dari jam mulai');
  var k = S.checkManualTimes('11:19', '08:19');
  eq('11:19 – 08:19 tidak langsung disimpan: aplikasi bertanya dulu', k.status, 'ask_midnight');
  eq('Kalau dijawab "lewat tengah malam": durasi 21 jam', k.seconds, 21 * 3600);
  ok('11:19 – 08:19 (21 jam) juga minta konfirmasi lebih dari 12 jam', k.long === true);
  k = S.checkManualTimes('22:30', '01:15');
  ok('22:30 – 01:15: ditanya lewat tengah malam, durasi 2:45, tanpa konfirmasi 12 jam', k.status === 'ask_midnight' && k.seconds === 2 * 3600 + 45 * 60 && !k.long);
  k = S.checkManualTimes('08:19', '11:19');
  ok('08:19 – 11:19 (normal): langsung boleh disimpan, 3 jam', k.status === 'ok' && k.seconds === 3 * 3600 && !k.crossesMidnight && !k.long);
  k = S.checkManualTimes('08:00', '21:00');
  ok('08:00 – 21:00 (13 jam): minta konfirmasi lebih dari 12 jam', k.status === 'ok' && k.long);
  ok('08:00 – 20:00 (tepat 12 jam): tidak perlu konfirmasi', S.checkManualTimes('08:00', '20:00').long === false);
  eq('Jam mulai = jam selesai ditolak', S.checkManualTimes('10:00', '10:00').status, 'zero');
  eq('Jam bukan format 24 jam (11:19 PM) ditolak', S.checkManualTimes('11:19 PM', '12:00').status, 'invalid');
  eq('Jam 24:00 ditolak', S.checkManualTimes('09:00', '24:00').status, 'invalid');

  section('Format jam 24 jam dan tanggal Indonesia');
  eq('Ketik "8:19" -> 08:19', S.normalizeTime('8:19'), '08:19');
  eq('Ketik "819" -> 08:19', S.normalizeTime('819'), '08:19');
  eq('Ketik "23.30" -> 23:30', S.normalizeTime('23.30'), '23:30');
  ok('"8:60" dan "11:19 AM" ditolak', S.normalizeTime('8:60') === null && S.normalizeTime('11:19 AM') === null);
  eq('Tanggal tampil 09/12/2026', S.isoToDMY('2026-12-09'), '09/12/2026');
  eq('Ketik "9/12/2026" -> 9 Desember 2026', S.dmyToISO('9/12/2026'), '2026-12-09');
  ok('Tanggal 31/02/2026 ditolak', S.dmyToISO('31/02/2026') === null);
  ok('Format bulan/hari Amerika 12/31/2026 ditolak', S.dmyToISO('12/31/2026') === null);

  // ===== 7. Data contoh =====
  section('Data contoh fiktif');
  var st = window.TKSeed.seedState();
  var inv1 = st.invoices.filter(function (i) { return i.number === 'INV-TK-2611-001'; })[0];
  ok('Invoice contoh INV-TK-2611-001 ada', !!inv1);
  eq('INV-TK-2611-001 total invoice', inv1.calc.total, 10827615);
  eq('INV-TK-2611-001 ditransfer', inv1.calc.transfer, 10566550);
  eq('INV-TK-2611-001 total jam', inv1.totalSeconds, 25 * 3600);
  var maple = st.invoices.filter(function (i) { return i.number === 'INV-TK-2611-003'; })[0];
  eq('Invoice USD contoh = USD 1.000,00', maple.calc.total, 100000);
  var mPay = S.paymentFor(st, maple.id);
  eq('Pembayaran USD contoh: rugi selisih kurs', mPay.fxDiffIdr, -115000);
  eq('Kurs disimpan di invoice', maple.fx.rateMilli, 18155000);
  ok('Setiap entri contoh: durasi = jam selesai − jam mulai', st.entries.every(function (e) {
    return S.durationFromTimes(e.startTime, e.endTime) === e.seconds;
  }));
  var yayInv = st.invoices.filter(function (i) { return i.number === 'INV-TK-2611-004'; })[0];
  eq('Yayasan Contoh Cerdas: mode pajak klien = Dipotong (withheld)', S.findClient(st, 'c-yayasan').taxMode, 'withheld');
  eq('INV-TK-2611-004 mode withheld', yayInv.mode, 'withheld');
  eq('INV-TK-2611-004 bruto 8 jam × Rp300.000', yayInv.calc.gross, 2400000);
  eq('INV-TK-2611-004 PPh 21 2,5%', yayInv.calc.pph, 60000);
  eq('INV-TK-2611-004 total invoice', yayInv.calc.total, 2400000);
  eq('INV-TK-2611-004 ditransfer', yayInv.calc.transfer, 2340000);
  ok('Contoh "Tanpa pajak" hanya klien luar negeri (Maple Harbor)', st.clients.filter(function (c) { return c.taxMode === 'none'; }).map(function (c) { return c.id; }).join() === 'c-maple');

  // ===== Pembatalan invoice (VOID) =====
  section('Pembatalan invoice (VOID)');
  var vs = window.TKSeed.seedState();
  var vInv = vs.invoices.filter(function (i) { return i.number === 'INV-TK-2611-002'; })[0];
  var vEntryIds = vInv.entries.map(function (e) { return e.id; }), vExpIds = vInv.expenses.map(function (x) { return x.id; });
  var invCountBefore = vs.invoices.length;
  throws('Alasan kosong ditolak', function () { S.voidInvoice(vs, vInv.id, '   ', '2026-12-11'); });
  ok('Setelah ditolak, invoice belum batal', !S.isVoid(vInv));
  S.voidInvoice(vs, vInv.id, 'Salah tarif', '2026-12-11');
  ok('Status menjadi dibatalkan (void)', S.isVoid(vInv));
  eq('Tanggal batal disimpan', vInv.voidedAt, '2026-12-11');
  eq('Alasan disimpan', vInv.voidReason, 'Salah tarif');
  eq('Invoice tetap ada di daftar', vs.invoices.length, invCountBefore);
  ok('Jam kerjanya terbuka lagi (belum ditagih)', vs.entries.filter(function (e) { return vEntryIds.indexOf(e.id) >= 0; }).every(function (e) { return !e.invoiceId; }));
  ok('Biayanya terbuka lagi (belum ditagih)', vExpIds.length > 0 && vs.expenses.filter(function (x) { return vExpIds.indexOf(x.id) >= 0; }).every(function (x) { return !x.invoiceId; }));
  eq('Isi invoice batal tidak berubah (untuk dilihat/dicetak)', vInv.calc.total, 4350000);
  throws('Tidak bisa dibatalkan dua kali', function () { S.voidInvoice(vs, vInv.id, 'lagi', '2026-12-11'); });
  ok('Invoice batal tidak muncul di daftar "belum dibayar"', S.unpaidInvoices(vs).every(function (i) { return i.id !== vInv.id; }));
  throws('Invoice batal tidak bisa dicatat pembayarannya', function () { S.buildPayment(vs, { invoiceId: vInv.id, date: '2026-12-11', receivedIdr: 4245000 }); });
  var reInv = S.buildInvoice(vs, { clientId: 'c-kopi', date: '2026-11-30', mode: 'withheld', entryIds: vEntryIds, expenseIds: vExpIds });
  eq('Nomor tidak dipakai ulang: invoice baru bulan yang sama = 005', reInv.number, 'INV-TK-2611-005');
  S.commitInvoice(vs, reInv);
  eq('Jam & biaya bisa ditagih ulang dengan angka yang sama', reInv.calc.total, 4350000);
  var rEntries = vs.entries.filter(function (e) { return e.date >= '2026-11-01' && e.date <= '2026-11-30'; });
  eq('Laporan November: jumlah tetap sekali (invoice batal tidak dihitung dobel)', window.TKReport.summarize(vs, rEntries).totals.amount.IDR, 16600000);
  var paidInv = vs.invoices.filter(function (i) { return i.number === 'INV-TK-2611-003'; })[0];
  var paidErr = '';
  try { S.voidInvoice(vs, paidInv.id, 'coba', '2026-12-11'); } catch (e) { paidErr = e.message; }
  ok('Invoice yang sudah ada pembayarannya tidak bisa dibatalkan', /hapus pembayarannya dulu/i.test(paidErr), paidErr);
  ok('Invoice yang sudah dibayar tetap tidak batal', !S.isVoid(paidInv));

  // ===== 7b. Laporan =====
  section('Laporan: periode');
  var R = window.TKReport, T = '2026-12-11'; // Jumat
  function rg(p) { var r = R.presetRange(p, T); return r.from + '..' + r.to; }
  eq('Hari ini', rg('today'), '2026-12-11..2026-12-11');
  eq('Kemarin', rg('yesterday'), '2026-12-10..2026-12-10');
  eq('Minggu ini (Senin–Minggu)', rg('this_week'), '2026-12-07..2026-12-13');
  eq('Minggu lalu', rg('last_week'), '2026-11-30..2026-12-06');
  eq('Dua minggu terakhir (minggu lalu + minggu ini)', rg('past_two_weeks'), '2026-11-30..2026-12-13');
  eq('Bulan ini', rg('this_month'), '2026-12-01..2026-12-31');
  eq('Bulan lalu', rg('last_month'), '2026-11-01..2026-11-30');
  eq('Tahun ini', rg('this_year'), '2026-01-01..2026-12-31');
  eq('Tahun lalu', rg('last_year'), '2025-01-01..2025-12-31');
  ok('Semua nama periode berbahasa Indonesia', R.PRESETS.map(function (p) { return R.PRESET_LABEL[p]; }).join('|') ===
    'Hari ini|Kemarin|Minggu ini|Minggu lalu|Dua minggu terakhir|Bulan ini|Bulan lalu|Tahun ini|Tahun lalu');
  var sh = R.shiftRange({ from: '2027-01-01', to: '2027-01-31' }, 'month', -1);
  eq('Panah mundur dari Januari 2027 -> Desember 2026', sh.from + '..' + sh.to, '2026-12-01..2026-12-31');
  sh = R.shiftRange({ from: '2026-03-01', to: '2026-03-31' }, 'month', -1);
  eq('Panah mundur dari Maret -> Februari (28 hari)', sh.from + '..' + sh.to, '2026-02-01..2026-02-28');
  sh = R.shiftRange(R.presetRange('this_week', T), 'week', 1);
  eq('Panah maju satu minggu', sh.from + '..' + sh.to, '2026-12-14..2026-12-20');
  sh = R.shiftRange({ from: '2026-12-01', to: '2026-12-10' }, 'custom', 1);
  eq('Periode pilihan sendiri (10 hari) maju 10 hari', sh.from + '..' + sh.to, '2026-12-11..2026-12-20');
  eq('Rentang yang sama dengan preset dikenali', R.matchPreset({ from: '2026-11-01', to: '2026-11-30' }, T), 'last_month');

  section('Laporan: total');
  var rs = window.TKSeed.seedState();
  var nov = { from: '2026-11-01', to: '2026-11-30', clientIds: [] };
  var sNov = R.summarize(rs, R.filterEntries(rs, nov));
  eq('November: total jam 85:00:00', sNov.totals.seconds, 85 * 3600);
  eq('November: jumlah IDR (10.000.000 + 4.200.000 + 2.400.000)', sNov.totals.amount.IDR, 16600000);
  eq('November: jumlah USD dipisah (USD 1.000,00)', sNov.totals.amount.USD, 100000);
  var sSinar = R.summarize(rs, R.filterEntries(rs, { from: '2026-11-01', to: '2026-11-30', clientIds: ['c-sinar'] }));
  eq('Filter klien PT Sinar: 25 jam', sSinar.totals.seconds, 25 * 3600);
  eq('Filter klien PT Sinar: jumlah = fee jasa invoice (10.000.000)', sSinar.totals.amount.IDR, inv1.calc.fee);
  ok('Filter klien hanya berisi 1 klien', sSinar.rows.length === 1 && sSinar.rows[0].clientId === 'c-sinar');
  var sDec = R.summarize(rs, R.filterEntries(rs, R.presetRange('this_month', T)));
  eq('Desember: total jam 13:00:00 (5:55 + 7:05)', sDec.totals.seconds, 13 * 3600);
  eq('Desember: jumlah USD PT Global = USD 212,50', sDec.totals.amount.USD, 21250);
  // Pembulatan sekali per klien, sama seperti invoice.
  var mini = { clients: [{ id: 'k', currency: 'IDR', rate: 400000 }], invoices: [], entries: [
    { id: 'a', clientId: 'k', date: '2026-12-01', seconds: 1200 }, { id: 'b', clientId: 'k', date: '2026-12-02', seconds: 1200 }] };
  eq('Jumlah per baris 20 menit = Rp133.333', R.entryAmount(mini, mini.entries[0]), 133333);
  eq('Total klien 40 menit dibulatkan sekali = Rp266.667 (bukan 266.666)', R.summarize(mini, mini.entries).totals.amount.IDR, 266667);
  var wk = R.weekly(rs, R.filterEntries(rs, nov), nov);
  eq('Mingguan November: jumlah semua minggu = total jam', wk.reduce(function (s, w) { return s + w.total; }, 0), 85 * 3600);
  eq('Mingguan 23–29 Nov: 29:30', wk.filter(function (w) { return w.weekStart === '2026-11-23'; })[0].total, 29.5 * 3600);
  var w1 = wk[0];
  ok('Mingguan: total per hari = total per klien', w1.dayTotals.reduce(function (a, b) { return a + b; }, 0) === w1.rows.reduce(function (a, r) { return a + r.total; }, 0));
  var ex = R.expenseReport(rs, nov);
  eq('Biaya November: reimbursement IDR 535.000', ex.totals.IDR.reimburse, 535000);
  eq('Biaya November: biaya tools IDR 181.550', ex.totals.IDR.tools, 181550);
  var exDec = R.expenseReport(rs, { from: '2026-12-01', to: '2026-12-31', clientIds: ['c-global'] });
  eq('Biaya Desember PT Global: total USD 20,50', exDec.totals.USD.total, 2050);
  ok('Entri November sudah ditagih semua (tidak bisa ditagih dua kali)', R.filterEntries(rs, nov).every(function (e) { return !!e.invoiceId; }));

  section('Kolom Waktu: data lama dilengkapi jam mulai & selesai');
  ok('Semua entri data contoh punya jam mulai dan selesai', rs.entries.every(function (e) { return /^\d\d:\d\d$/.test(e.startTime) && /^\d\d:\d\d$/.test(e.endTime); }));
  var old = window.TKSeed.seedState();
  old.entries.forEach(function (e) { delete e.startTime; delete e.endTime; }); // seperti data yang tersimpan sebelum ada jam mulai/selesai
  old.entries.push({ id: 'buatan-sendiri', clientId: 'c-sinar', date: '2026-12-10', seconds: 600, description: 'Entri lama pengguna' });
  old.entries[0].seconds += 60; // entri contoh yang sudah diubah pengguna tidak disentuh
  var secsBefore = old.entries.map(function (e) { return e.seconds; }).join();
  var fixed = window.TKStore.fillMissingTimes(old, window.TKSeed.seedState());
  eq('Entri data contoh yang belum diubah dilengkapi', fixed, old.entries.length - 2);
  ok('Entri yang diubah atau dibuat sendiri tidak diberi jam karangan', !old.entries[0].startTime && !old.entries[old.entries.length - 1].startTime);
  ok('Durasi (dasar perhitungan) tidak berubah', old.entries.map(function (e) { return e.seconds; }).join() === secsBefore);
  eq('Jam diambil dari data contoh', old.entries[1].startTime + '–' + old.entries[1].endTime, rs.entries[1].startTime + '–' + rs.entries[1].endTime);

  section('Ekspor Excel');
  var X = window.TKXlsx;
  eq('CRC32("abc") benar', X.crc32(new TextEncoder().encode('abc')), 0x352441C2);
  var xb = X.build('Timesheet', [['Date', 'Amount'], ['2026-12-01', 133333]]);
  ok('File .xlsx dibuat (diawali tanda ZIP "PK")', xb[0] === 0x50 && xb[1] === 0x4B);
  eq('Tanggal Excel: 09/12/2026 = nomor seri 46365', X.dateSerial('2026-12-09'), 46365);
  eq('Jam Excel: 12:00 = 0,5 hari', X.timeSerial('12:00'), 0.5);

  // Isi file timesheet dari data contoh (Sinar November, sudah ditagih INV-TK-2611-001; Kopi; satu entri USD)
  var xs = window.TKSeed.seedState();
  var sinarNov = xs.entries.filter(function (e) { return e.clientId === 'c-sinar' && e.date < '2026-12-01'; });
  var globalDec = xs.entries.filter(function (e) { return e.clientId === 'c-global'; });
  var xr = R.excelRows(xs, [{ clientId: 'c-sinar', entries: sinarNov }, { clientId: 'c-global', entries: globalDec }]);
  var files = X.unzipText(X.build('Timesheet', xr.rows, { boldRows: xr.boldRows, freezeRows: 1 }));
  var sheet = files['xl/worksheets/sheet1.xml'], styles = files['xl/styles.xml'];
  function cellXml(ref) { var m = sheet.match(new RegExp('<c r="' + ref + '"[^>]*>.*?</c>')); return m ? m[0] : ''; }
  function cellVal(ref) { var m = cellXml(ref).match(/<v>([^<]*)<\/v>/); return m ? +m[1] : null; }
  function cellText(ref) { var m = cellXml(ref).match(/<t[^>]*>([^<]*)<\/t>/); return m ? m[1] : null; }
  function cellFmt(ref) {
    var s = +(cellXml(ref).match(/ s="(\d+)"/) || [0, 0])[1];
    var xf = styles.match(/<cellXfs[^>]*>(.*)<\/cellXfs>/)[1].match(/<xf [^>]*\/>/g)[s];
    var id = xf.match(/numFmtId="(\d+)"/)[1];
    var custom = styles.match(new RegExp('numFmtId="' + id + '" formatCode="([^"]*)"'));
    return { id: +id, code: custom ? custom[1] : null, bold: / fontId="1"/.test(xf) };
  }
  ok('Baris judul dikunci (freeze) di baris 1', /<pane ySplit="1" topLeftCell="A2"[^>]*state="frozen"/.test(sheet));
  ok('Baris judul tebal', cellFmt('A1').bold && cellFmt('J1').bold);
  eq('Judul kolom Invoice', cellText('J1'), 'Invoice');
  eq('Tanggal disimpan sebagai angka tanggal (3 Nov 2026)', cellVal('A2'), X.dateSerial('2026-11-03'));
  ok('Tanggal bukan teks', cellXml('A2').indexOf('inlineStr') < 0);
  eq('Format tanggal dd/mm/yyyy', cellFmt('A2').code, 'dd/mm/yyyy');
  eq('Jam mulai = nilai waktu Excel', cellVal('D2'), X.timeSerial(sinarNov[0].startTime));
  eq('Format jam mulai hh:mm', cellFmt('D2').code, 'hh:mm');
  eq('Format jam selesai hh:mm', cellFmt('E2').code, 'hh:mm');
  eq('Durasi 6 jam = 0,25 hari', cellVal('F2'), 0.25);
  eq('Format durasi [h]:mm:ss (bisa lebih dari 24 jam)', cellFmt('F2').code, '[h]:mm:ss');
  eq('Kolom Invoice berisi nomor invoice untuk entri yang sudah ditagih', cellText('J2'), 'INV-TK-2611-001');
  eq('Jumlah IDR: angka dengan pemisah ribuan tanpa desimal (#,##0)', cellFmt('H2').id, 3);
  eq('Jumlah IDR baris pertama = 6 jam × 400.000', cellVal('H2'), 2400000);
  var sinarTotalRow = xr.boldRows[1] + 1;
  eq('Baris Total klien IDR', cellText('A' + sinarTotalRow), 'Total');
  ok('Baris Total tebal', cellFmt('A' + sinarTotalRow).bold && cellFmt('H' + sinarTotalRow).bold);
  eq('Total durasi 25 jam (lebih dari 24 jam tetap benar)', cellVal('F' + sinarTotalRow), 25 / 24);
  ok('Total durasi = SUM durasi baris', Math.abs(cellVal('F' + sinarTotalRow) - [2, 3, 4, 5, 6].reduce(function (s, r) { return s + cellVal('F' + r); }, 0)) < 1e-9);
  eq('Total jumlah Sinar 10.000.000', cellVal('H' + sinarTotalRow), 10000000);
  var usdRow = sinarTotalRow + 2;
  eq('Jumlah USD: dua desimal (#,##0.00)', cellFmt('H' + usdRow).id, 4);
  eq('Jumlah USD dalam dolar, bukan sen (2 jam × USD 30)', cellVal('H' + usdRow), 60);
  eq('Kolom Invoice kosong untuk entri yang belum ditagih', cellText('J' + usdRow), null);
  ok('Baris entri biasa tidak tebal', !cellFmt('C' + usdRow).bold);

  // ===== 8. CSV BCA =====
  section('Pencocokan CSV BCA');
  var p = B.parse(window.TK_SAMPLE_CSV);
  eq('Nomor rekening terbaca', p.account, '0000000000');
  eq('Baris PEND diabaikan', p.skippedPend, 2);
  eq('Baris debit (DB) diabaikan', p.skippedDebit, 5);
  eq('Baris kredit (CR) dibaca', p.rows.length, 6);
  eq('Tidak ada baris gagal dibaca', p.errors.length, 0);
  eq('Tahun diambil dari Periode', p.rows[0].date, '2026-11-20');
  eq('Jumlah dibaca dalam sen: 12.345,67', p.rows.filter(function (r) { return r.date === '2026-12-08'; })[0].sen, 1234567);
  ok('Tidak ada baris PEND di hasil', p.rows.every(function (r) { return r.description.indexOf('YAYASAN CONTOH') < 0; }));

  var unpaid = st.invoices.filter(function (i) { return !S.paymentFor(st, i.id); }).map(function (i) {
    return { id: i.id, number: i.number, currency: i.currency, transfer: i.calc.transfer, fxRateMilli: i.fx ? i.fx.rateMilli : null };
  });
  var sug = B.suggest(p.rows, unpaid);
  function matchedNumbers(rowDate) {
    var s = sug.filter(function (x) { return x.row.date === rowDate; })[0];
    return s.matches.map(function (m) { return unpaid.filter(function (u) { return u.id === m.invoiceId; })[0].number; }).join(',');
  }
  eq('Mutasi 10.566.550 disarankan ke INV-TK-2611-001', matchedNumbers('2026-12-01'), 'INV-TK-2611-001');
  eq('Mutasi 4.245.000 disarankan ke INV-TK-2611-002', matchedNumbers('2026-12-03'), 'INV-TK-2611-002');
  eq('Invoice yang sudah lunas tidak disarankan lagi', matchedNumbers('2026-12-02'), '');
  var yay = unpaid.filter(function (u) { return u.number === 'INV-TK-2611-004'; })[0];
  eq('Yayasan (withheld): ditransfer 2.400.000 − PPh 21 60.000 = 2.340.000', yay.transfer, 2340000);
  ok('INV-TK-2611-004 (Rp2.340.000) TIDAK dipasangkan dengan baris PEND Rp2.340.000', sug.every(function (s) {
    return s.matches.every(function (m) { return m.invoiceId !== yay.id; });
  }));
  var usdSug = B.suggest([{ sen: 1810000000, date: '2026-12-05', description: 'x' }],
    [{ id: 'u1', number: 'X', currency: 'USD', transfer: 100000, fxRateMilli: 18155000 }]);
  eq('Invoice USD: disarankan sebagai perkiraan (kurs bisa beda)', usdSug[0].matches.length ? usdSug[0].matches[0].kind : 'none', 'approx');

  // ===== Tampilkan =====
  function render(extra) {
    var all = results.concat(extra || []);
    var pass = all.filter(function (r) { return r.ok; }).length;
    var html = '<p class="summary ' + (pass === all.length ? 'ok' : 'fail') + '">' + pass + ' dari ' + all.length + ' test lolos' +
      (pass === all.length ? ' ✓' : ' ✗') + '</p>';
    var cur = null;
    all.forEach(function (r) {
      if (r.group !== cur) { if (cur !== null) html += '</table>'; cur = r.group; html += '<h2>' + r.group + '</h2><table>'; }
      html += '<tr class="' + (r.ok ? 'ok' : 'fail') + '"><td>' + (r.ok ? '✓' : '✗') + '</td><td>' + r.name + '</td><td>' +
        (r.ok ? String(r.actual) : 'dapat <b>' + r.actual + '</b>, seharusnya <b>' + r.expected + '</b>') + '</td></tr>';
    });
    html += '</table>';
    document.getElementById('out').innerHTML = html;
    document.title = (pass === all.length ? 'LOLOS ' : 'GAGAL ') + pass + '/' + all.length + ' - Test TagihKuy';
    window.TK_TEST_RESULT = { pass: pass, total: all.length, failed: all.filter(function (r) { return !r.ok; }) };
  }

  // Test ke-181: salinan CSV contoh di aplikasi.
  // Lewat server (http): bandingkan langsung dengan file contoh/mutasi-bca-contoh.csv.
  // Klik dua kali (file://): browser tidak mengizinkan membaca file lain, jadi diperiksa bahwa
  // salinannya lengkap: total 6 baris CR = "Mutasi Kredit : 34,013,895.67" dan ada baris "Saldo Akhir".
  // Dengan begitu jumlah test sama (181) di kedua cara membuka.
  if (location.protocol.indexOf('http') === 0) {
    render();
    fetch('contoh/mutasi-bca-contoh.csv').then(function (r) { return r.text(); }).then(function (t) {
      render([{ group: 'Pencocokan CSV BCA', name: 'File contoh/mutasi-bca-contoh.csv sama dengan salinan di aplikasi', ok: t === window.TK_SAMPLE_CSV, actual: t === window.TK_SAMPLE_CSV, expected: true }]);
    }).catch(function () {
      render([{ group: 'Pencocokan CSV BCA', name: 'File contoh/mutasi-bca-contoh.csv sama dengan salinan di aplikasi', ok: false, actual: 'file tidak bisa dibaca', expected: true }]);
    });
  } else {
    var crTotal = p.rows.reduce(function (s, r) { return s + r.sen; }, 0);
    var complete = crTotal === 3401389567 && window.TK_SAMPLE_CSV.indexOf('"Saldo Akhir : 56,908,926.54"') >= 0;
    render([{ group: 'Pencocokan CSV BCA', name: 'Salinan CSV contoh lengkap: total kredit 34.013.895,67 sama dengan ringkasan CSV, ada Saldo Akhir (dibuka tanpa server)', ok: complete, actual: crTotal, expected: 3401389567 }]);
  }
})();
