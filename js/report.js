/*
 * TagihKuy - logika Reports: periode, filter, total per klien, tabel mingguan, biaya.
 * Tidak mengubah perhitungan invoice: amount memakai TKCalc.serviceFee yang sama.
 */
(function (root) {
  'use strict';
  var C = root.TKCalc;

  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function toDate(iso) { var p = iso.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function toISO(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function addDays(iso, n) { var d = toDate(iso); d.setDate(d.getDate() + n); return toISO(d); }
  function weekStart(iso) { var d = toDate(iso); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return toISO(d); }
  function monthStart(iso, shift) { var d = toDate(iso); return toISO(new Date(d.getFullYear(), d.getMonth() + (shift || 0), 1)); }
  function monthEnd(iso) { var d = toDate(iso); return toISO(new Date(d.getFullYear(), d.getMonth() + 1, 0)); }
  function daysBetween(a, b) { return Math.round((toDate(b) - toDate(a)) / 86400000); }

  var PRESETS = ['today', 'yesterday', 'this_week', 'last_week', 'past_two_weeks', 'this_month', 'last_month', 'this_year', 'last_year'];
  var PRESET_LABEL = {
    today: 'Hari ini', yesterday: 'Kemarin', this_week: 'Minggu ini', last_week: 'Minggu lalu', past_two_weeks: 'Dua minggu terakhir',
    this_month: 'Bulan ini', last_month: 'Bulan lalu', this_year: 'Tahun ini', last_year: 'Tahun lalu'
  };
  var PRESET_UNIT = {
    today: 'day', yesterday: 'day', this_week: 'week', last_week: 'week', past_two_weeks: 'two_weeks',
    this_month: 'month', last_month: 'month', this_year: 'year', last_year: 'year'
  };

  // Rentang tanggal sebuah preset, relatif terhadap "hari ini". Minggu dimulai Senin.
  function presetRange(preset, today) {
    var ws = weekStart(today), y = today.slice(0, 4);
    switch (preset) {
      case 'today': return { from: today, to: today };
      case 'yesterday': return { from: addDays(today, -1), to: addDays(today, -1) };
      case 'this_week': return { from: ws, to: addDays(ws, 6) };
      case 'last_week': return { from: addDays(ws, -7), to: addDays(ws, -1) };
      case 'past_two_weeks': return { from: addDays(ws, -7), to: addDays(ws, 6) };
      case 'this_month': return { from: monthStart(today), to: monthEnd(today) };
      case 'last_month': var lm = monthStart(today, -1); return { from: lm, to: monthEnd(lm) };
      case 'this_year': return { from: y + '-01-01', to: y + '-12-31' };
      case 'last_year': return { from: (+y - 1) + '-01-01', to: (+y - 1) + '-12-31' };
    }
    throw new Error('Periode tidak dikenal: ' + preset);
  }

  // Mundur (dir = -1) atau maju (dir = 1) satu periode.
  function shiftRange(r, unit, dir) {
    switch (unit) {
      case 'day': return { from: addDays(r.from, dir), to: addDays(r.to, dir) };
      case 'week': return { from: addDays(r.from, 7 * dir), to: addDays(r.to, 7 * dir) };
      case 'two_weeks': return { from: addDays(r.from, 14 * dir), to: addDays(r.to, 14 * dir) };
      case 'month': var m = monthStart(r.from, dir); return { from: m, to: monthEnd(m) };
      case 'year': var y = +r.from.slice(0, 4) + dir; return { from: y + '-01-01', to: y + '-12-31' };
      default: var len = daysBetween(r.from, r.to) + 1; return { from: addDays(r.from, len * dir), to: addDays(r.to, len * dir) };
    }
  }

  // Nama preset jika rentang sama persis dengan salah satu preset hari ini, selain itu null.
  function matchPreset(r, today) {
    for (var i = 0; i < PRESETS.length; i++) {
      var p = presetRange(PRESETS[i], today);
      if (p.from === r.from && p.to === r.to) return PRESETS[i];
    }
    return null;
  }

  function findById(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }

  // Rate yang berlaku untuk entri: rate di invoice jika sudah ditagih, selain itu rate klien saat ini.
  function entryRate(state, e) {
    if (e.invoiceId) { var inv = findById(state.invoices, e.invoiceId); if (inv) return inv.rate; }
    var c = findById(state.clients, e.clientId);
    return c ? c.rate : 0;
  }
  function entryCurrency(state, e) { var c = findById(state.clients, e.clientId); return c ? c.currency : 'IDR'; }
  function entryAmount(state, e) { return C.serviceFee(e.seconds, entryRate(state, e)); }

  function inFilter(item, f) {
    return item.date >= f.from && item.date <= f.to && (!f.clientIds || !f.clientIds.length || f.clientIds.indexOf(item.clientId) >= 0);
  }

  function filterEntries(state, f) {
    return state.entries.filter(function (e) { return inFilter(e, f); }).sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      var sa = a.startTime || '', sb = b.startTime || '';
      return sa < sb ? 1 : sa > sb ? -1 : 0;
    });
  }

  /*
   * Total per klien. Amount klien = jumlah dari (total detik x rate) per kelompok rate, dibulatkan SEKALI
   * per kelompok, sama seperti fee jasa di invoice. Total amount dipisah per mata uang.
   */
  function summarize(state, entries) {
    var byClient = {}, order = [];
    entries.forEach(function (e) {
      if (!byClient[e.clientId]) { byClient[e.clientId] = { clientId: e.clientId, currency: entryCurrency(state, e), seconds: 0, byRate: {}, count: 0 }; order.push(e.clientId); }
      var g = byClient[e.clientId], rate = entryRate(state, e);
      g.seconds += e.seconds; g.count++;
      g.byRate[rate] = (g.byRate[rate] || 0) + e.seconds;
    });
    var totals = { seconds: 0, amount: {} };
    var rows = order.map(function (id) {
      var g = byClient[id], amount = 0;
      Object.keys(g.byRate).forEach(function (rate) { amount += C.serviceFee(g.byRate[rate], +rate); });
      totals.seconds += g.seconds;
      totals.amount[g.currency] = (totals.amount[g.currency] || 0) + amount;
      return { clientId: id, currency: g.currency, seconds: g.seconds, amount: amount, count: g.count };
    });
    return { rows: rows, totals: totals };
  }

  // Tabel mingguan: satu tabel per minggu (Senin–Minggu) di dalam rentang, baris per klien.
  function weekly(state, entries, f) {
    var weeks = [];
    for (var w = weekStart(f.from); w <= f.to; w = addDays(w, 7)) {
      var days = [];
      for (var i = 0; i < 7; i++) days.push(addDays(w, i));
      var rows = {}, order = [];
      var dayTotals = [0, 0, 0, 0, 0, 0, 0], total = 0;
      entries.forEach(function (e) {
        var idx = days.indexOf(e.date);
        if (idx < 0) return;
        if (!rows[e.clientId]) { rows[e.clientId] = { clientId: e.clientId, perDay: [0, 0, 0, 0, 0, 0, 0], total: 0 }; order.push(e.clientId); }
        rows[e.clientId].perDay[idx] += e.seconds;
        rows[e.clientId].total += e.seconds;
        dayTotals[idx] += e.seconds;
        total += e.seconds;
      });
      weeks.push({ weekStart: w, days: days, inRange: days.map(function (d) { return d >= f.from && d <= f.to; }), rows: order.map(function (id) { return rows[id]; }), dayTotals: dayTotals, total: total });
    }
    return weeks;
  }

  // Daftar biaya dengan filter periode & klien, total per mata uang dan per jenis.
  function expenseReport(state, f) {
    var items = state.expenses.filter(function (x) { return inFilter(x, f); }).sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
    var totals = {};
    items.forEach(function (x) {
      var cur = entryCurrency(state, x);
      var t = totals[cur] = totals[cur] || { tools: 0, reimburse: 0, total: 0 };
      t[x.kind === 'tools' ? 'tools' : 'reimburse'] += x.amount;
      t.total += x.amount;
    });
    return { items: items, totals: totals };
  }

  /*
   * Isi file Excel timesheet (Bahasa Inggris). groups: [{ clientId, entries }] (urutan sudah ditentukan pemanggil).
   * Sel berupa objek bertipe supaya Excel membaca angka sungguhan:
   *   date (dd/mm/yyyy), time (hh:mm), duration ([h]:mm:ss), idr (#,##0), usd (#,##0.00), dec2 (0.00).
   * Total per klien = total detik × rate, dibulatkan sekali (sama seperti invoice), jadi bisa beda Rp1 dari jumlah baris.
   */
  var EXCEL_HEADER = ['Date', 'Client', 'Work description', 'Start', 'End', 'Duration', 'Hours (decimal)', 'Amount', 'Currency', 'Invoice'];
  function excelRows(state, groups) {
    var rows = [EXCEL_HEADER.slice()], bold = [0];
    var clientName = function (id) { var c = findById(state.clients, id); return c ? c.name : '(deleted client)'; };
    groups.forEach(function (g) {
      var sum = summarize(state, g.entries).rows[0];
      var cur = sum.currency, fmt = cur === 'USD' ? 'usd' : 'idr';
      var money = function (amt) { return { v: cur === 'USD' ? amt / 100 : amt, fmt: fmt }; };
      g.entries.forEach(function (e) {
        var inv = e.invoiceId ? findById(state.invoices, e.invoiceId) : null;
        rows.push([
          { v: e.date, fmt: 'date' }, clientName(e.clientId), e.description,
          e.startTime ? { v: e.startTime, fmt: 'time' } : null, e.endTime ? { v: e.endTime, fmt: 'time' } : null,
          { v: e.seconds, fmt: 'duration' }, { v: Math.round(e.seconds / 36) / 100, fmt: 'dec2' },
          money(entryAmount(state, e)), cur, inv ? inv.number : null
        ]);
      });
      bold.push(rows.length);
      rows.push(['Total', clientName(g.clientId), null, null, null, { v: sum.seconds, fmt: 'duration' },
        { v: Math.round(sum.seconds / 36) / 100, fmt: 'dec2' }, money(sum.amount), cur, null]);
      rows.push([]);
    });
    return { rows: rows, boldRows: bold };
  }

  root.TKReport = {
    excelRows: excelRows, EXCEL_HEADER: EXCEL_HEADER,
    PRESETS: PRESETS, PRESET_LABEL: PRESET_LABEL, PRESET_UNIT: PRESET_UNIT,
    presetRange: presetRange, shiftRange: shiftRange, matchPreset: matchPreset,
    addDays: addDays, weekStart: weekStart, monthStart: monthStart, monthEnd: monthEnd,
    entryRate: entryRate, entryCurrency: entryCurrency, entryAmount: entryAmount,
    filterEntries: filterEntries, summarize: summarize, weekly: weekly, expenseReport: expenseReport
  };
})(typeof window !== 'undefined' ? window : globalThis);
