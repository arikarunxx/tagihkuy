/*
 * TagihKuy - penyimpanan data di browser (localStorage) dan logika invoice.
 */
(function (root) {
  'use strict';
  var C = root.TKCalc;
  var KEY = 'tagihkuy.v1';

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  // Tanggal lokal (bukan UTC) dalam format YYYY-MM-DD.
  function todayISO(d) {
    d = d || new Date();
    var m = d.getMonth() + 1, day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  }

  function addDays(iso, days) {
    var p = iso.split('-');
    var d = new Date(+p[0], +p[1] - 1, +p[2]);
    d.setDate(d.getDate() + days);
    return todayISO(d);
  }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  // Jam lokal "HH:MM" dari objek Date.
  function hhmm(d) { return pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }

  function timeToMinutes(t) {
    var m = /^(\d{1,2}):(\d{2})$/.exec(String(t || '').trim());
    if (!m) return NaN;
    var h = +m[1], mi = +m[2];
    if (h > 23 || mi > 59) return NaN;
    return h * 60 + mi;
  }

  // Durasi (detik) dari jam mulai & selesai "HH:MM". Jika selesai < mulai, dianggap lewat tengah malam.
  function durationFromTimes(start, end) {
    var a = timeToMinutes(start), b = timeToMinutes(end);
    if (isNaN(a) || isNaN(b)) return NaN;
    var d = b - a;
    if (d < 0) d += 24 * 60;
    return d * 60;
  }

  // Ketikan jam -> "HH:MM" (format 24 jam). Menerima "8:19", "08.19", "0819", "819".
  // Mengembalikan null kalau bukan jam 24 jam yang sah (mis. "24:00", "8:60", "11:19 PM").
  function normalizeTime(input) {
    var s = String(input == null ? '' : input).trim();
    var m = /^(\d{1,2})[:.](\d{2})$/.exec(s) || /^(\d{1,2})(\d{2})$/.exec(s);
    if (!m) return null;
    var h = +m[1], mi = +m[2];
    if (h > 23 || mi > 59) return null;
    return pad2(h) + ':' + pad2(mi);
  }

  var LONG_ENTRY_SECONDS = 12 * 3600;

  // Pemeriksaan input manual sebelum disimpan.
  // status: 'invalid' (jam tidak terbaca), 'zero' (mulai = selesai),
  //         'ask_midnight' (selesai lebih awal dari mulai -> tanya pengguna dulu), 'ok'.
  // seconds: durasi kalau disimpan (untuk 'ask_midnight' = durasi lewat tengah malam).
  // long: durasi lebih dari 12 jam -> minta konfirmasi.
  function checkManualTimes(start, end) {
    var a = normalizeTime(start), b = normalizeTime(end);
    if (!a || !b) return { status: 'invalid', start: a, end: b, seconds: NaN, crossesMidnight: false, long: false };
    var am = timeToMinutes(a), bm = timeToMinutes(b);
    if (am === bm) return { status: 'zero', start: a, end: b, seconds: 0, crossesMidnight: false, long: false };
    var cross = bm < am;
    var secs = ((bm - am + (cross ? 1440 : 0)) * 60);
    return { status: cross ? 'ask_midnight' : 'ok', start: a, end: b, seconds: secs, crossesMidnight: cross, long: secs > LONG_ENTRY_SECONDS };
  }

  // Tanggal format Indonesia: "2026-12-09" <-> "09/12/2026". Menerima juga "9/12/2026", "9-12-2026", "9.12.2026".
  function isoToDMY(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    return m ? m[3] + '/' + m[2] + '/' + m[1] : '';
  }
  function dmyToISO(input) {
    var m = /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})$/.exec(String(input == null ? '' : input).trim());
    if (!m) return null;
    var d = +m[1], mo = +m[2], y = +m[3];
    var dt = new Date(y, mo - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
    return y + '-' + pad2(mo) + '-' + pad2(d);
  }

  function addMinutesToTime(t, minutes) {
    var total = ((timeToMinutes(t) + minutes) % 1440 + 1440) % 1440;
    return pad2(Math.floor(total / 60)) + ':' + pad2(total % 60);
  }

  // Tanggal hari Senin dari minggu yang memuat tanggal ini.
  function weekStartISO(iso) {
    var p = iso.split('-');
    var d = new Date(+p[0], +p[1] - 1, +p[2]);
    var back = (d.getDay() + 6) % 7; // Senin = 0
    d.setDate(d.getDate() - back);
    return todayISO(d);
  }

  function emptyState() {
    return { version: 1, profile: {}, clients: [], entries: [], expenses: [], invoices: [], payments: [], timer: null };
  }

  function load() {
    try {
      var raw = root.localStorage.getItem(KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) { /* abaikan, pakai data contoh */ }
    return null;
  }

  // Data yang tersimpan sebelum ada jam mulai/selesai: lengkapi entri data contoh
  // (id, tanggal, dan durasi sama) dengan jam dari data contoh terbaru.
  // Durasi tidak diubah, jadi perhitungan tetap sama. Mengembalikan jumlah entri yang diperbaiki.
  function fillMissingTimes(state, seed) {
    var byId = {}, fixed = 0;
    (seed.entries || []).forEach(function (e) { byId[e.id] = e; });
    (state.entries || []).forEach(function (e) {
      var s = byId[e.id];
      if (!e.startTime && s && s.startTime && s.date === e.date && s.seconds === e.seconds) {
        e.startTime = s.startTime; e.endTime = s.endTime; fixed++;
      }
    });
    return fixed;
  }

  function save(state) {
    try {
      root.localStorage.setItem(KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      return false;
    }
  }

  // Lama timer berjalan, dihitung dari waktu mulai yang tersimpan -> tetap benar walau halaman di-refresh.
  function timerElapsedSeconds(timer, nowMs) {
    if (!timer || !timer.startedAt) return 0;
    return Math.max(0, Math.floor(((nowMs == null ? Date.now() : nowMs) - timer.startedAt) / 1000));
  }

  function findClient(state, id) {
    for (var i = 0; i < state.clients.length; i++) if (state.clients[i].id === id) return state.clients[i];
    return null;
  }

  /*
   * Susun invoice (belum disimpan).
   * opts: { clientId, date, mode, entryIds, expenseIds, fx: { rateMilli, rateDate, source } }
   */
  function buildInvoice(state, opts) {
    var client = findClient(state, opts.clientId);
    if (!client) throw new Error('Klien tidak ditemukan');
    var entries = state.entries.filter(function (e) { return opts.entryIds.indexOf(e.id) >= 0; });
    var expenses = state.expenses.filter(function (x) { return (opts.expenseIds || []).indexOf(x.id) >= 0; });
    var totalSeconds = entries.reduce(function (s, e) { return s + e.seconds; }, 0);
    var fee = C.serviceFee(totalSeconds, client.rate);
    var tools = 0, reimb = 0;
    expenses.forEach(function (x) { if (x.kind === 'tools') tools += x.amount; else reimb += x.amount; });
    var calc = C.computeInvoice({ fee: fee, tools: tools, reimb: reimb, mode: opts.mode });
    var number = C.nextInvoiceNumber(state.invoices.map(function (i) { return i.number; }), opts.date);
    var inv = {
      id: uid(),
      number: number,
      clientId: client.id,
      client: { name: client.name, address: client.address || '', email: client.email || '' },
      currency: client.currency,
      rate: client.rate,
      date: opts.date,
      dueDate: addDays(opts.date, client.termsDays || 0),
      termsDays: client.termsDays || 0,
      mode: opts.mode,
      totalSeconds: totalSeconds,
      entries: entries
        .slice().sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; })
        .map(function (e) { return { id: e.id, date: e.date, description: e.description, seconds: e.seconds }; }),
      expenses: expenses.map(function (x) { return { id: x.id, date: x.date, kind: x.kind, description: x.description, amount: x.amount }; }),
      calc: calc,
      fx: null,
      createdAt: Date.now()
    };
    if (client.currency === 'USD') {
      if (!opts.fx || !Number.isSafeInteger(opts.fx.rateMilli) || opts.fx.rateMilli <= 0) throw new Error('Invoice USD wajib punya kurs');
      inv.fx = { rateMilli: opts.fx.rateMilli, rateDate: opts.fx.rateDate, source: opts.fx.source };
    }
    return inv;
  }

  // Simpan invoice dan kunci jam & biaya yang dipakai.
  function commitInvoice(state, inv) {
    state.invoices.push(inv);
    var eIds = inv.entries.map(function (e) { return e.id; });
    var xIds = inv.expenses.map(function (x) { return x.id; });
    state.entries.forEach(function (e) { if (eIds.indexOf(e.id) >= 0) e.invoiceId = inv.id; });
    state.expenses.forEach(function (x) { if (xIds.indexOf(x.id) >= 0) x.invoiceId = inv.id; });
    return inv;
  }

  function paymentFor(state, invId) {
    for (var i = 0; i < state.payments.length; i++) if (state.payments[i].invoiceId === invId) return state.payments[i];
    return null;
  }

  function isVoid(inv) { return !!(inv && inv.status === 'void'); }

  /*
   * Batalkan invoice (pengganti "hapus"). Invoice tetap disimpan dengan status "void",
   * tanggal batal, dan alasan; nomornya tidak dipakai ulang. Jam kerja dan biayanya
   * dibuka lagi supaya bisa ditagih ulang. Invoice yang sudah ada pembayarannya tidak bisa dibatalkan.
   */
  function voidInvoice(state, invId, reason, dateISO) {
    var inv = null;
    state.invoices.forEach(function (i) { if (i.id === invId) inv = i; });
    if (!inv) throw new Error('Invoice tidak ditemukan.');
    if (isVoid(inv)) throw new Error('Invoice ' + inv.number + ' sudah dibatalkan.');
    if (paymentFor(state, invId)) throw new Error('Invoice ' + inv.number + ' sudah punya catatan pembayaran. Hapus pembayarannya dulu di menu Pembayaran.');
    reason = String(reason == null ? '' : reason).trim();
    if (!reason) throw new Error('Alasan pembatalan wajib diisi.');
    inv.status = 'void';
    inv.voidedAt = dateISO || todayISO();
    inv.voidReason = reason;
    state.entries.forEach(function (e) { if (e.invoiceId === invId) e.invoiceId = null; });
    state.expenses.forEach(function (x) { if (x.invoiceId === invId) x.invoiceId = null; });
    return inv;
  }

  // Invoice yang masih bisa dibayar: belum dibayar dan tidak dibatalkan.
  function unpaidInvoices(state) {
    return state.invoices.filter(function (i) { return !isVoid(i) && !paymentFor(state, i.id); })
      .sort(function (a, b) { return a.number < b.number ? -1 : 1; });
  }

  /*
   * Buat catatan pembayaran. Untuk invoice USD dihitung selisih kurs.
   * p: { invoiceId, date, receivedIdr, pphIdr, slipStatus, source }
   */
  function buildPayment(state, p) {
    var inv = null;
    state.invoices.forEach(function (i) { if (i.id === p.invoiceId) inv = i; });
    if (!inv) throw new Error('Invoice tidak ditemukan');
    if (isVoid(inv)) throw new Error('Invoice ' + inv.number + ' sudah dibatalkan, jadi tidak bisa dicatat pembayarannya.');
    var pay = {
      id: uid(), invoiceId: inv.id, date: p.date,
      receivedIdr: p.receivedIdr, pphIdr: p.pphIdr || 0,
      slipStatus: p.slipStatus || (p.pphIdr ? 'pending' : 'na'),
      source: p.source || 'manual', bankLine: p.bankLine || null,
      fxBookedIdr: null, fxDiffIdr: null
    };
    if (inv.currency === 'USD') {
      var fx = C.fxDifference(inv.calc.total, inv.fx.rateMilli, pay.receivedIdr, pay.pphIdr);
      pay.fxBookedIdr = fx.booked;
      pay.fxDiffIdr = fx.diff;
    }
    return pay;
  }

  root.TKStore = {
    KEY: KEY, uid: uid, todayISO: todayISO, addDays: addDays, emptyState: emptyState,
    hhmm: hhmm, timeToMinutes: timeToMinutes, durationFromTimes: durationFromTimes,
    addMinutesToTime: addMinutesToTime, weekStartISO: weekStartISO,
    normalizeTime: normalizeTime, checkManualTimes: checkManualTimes, LONG_ENTRY_SECONDS: LONG_ENTRY_SECONDS,
    isoToDMY: isoToDMY, dmyToISO: dmyToISO,
    load: load, save: save, fillMissingTimes: fillMissingTimes, timerElapsedSeconds: timerElapsedSeconds, findClient: findClient,
    buildInvoice: buildInvoice, commitInvoice: commitInvoice,
    isVoid: isVoid, voidInvoice: voidInvoice, unpaidInvoices: unpaidInvoices,
    paymentFor: paymentFor, buildPayment: buildPayment
  };
})(typeof window !== 'undefined' ? window : globalThis);
