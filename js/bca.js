/*
 * TagihKuy - membaca CSV mutasi BCA (format KlikBCA "Informasi Rekening - Mutasi Rekening")
 * dan menyarankan pasangan invoice berdasarkan jumlah yang harus ditransfer.
 * Jumlah mutasi dibaca sebagai bilangan bulat dalam SEN (Rp1 = 100 sen).
 */
(function (root) {
  'use strict';

  // Pecah satu baris CSV dengan tanda kutip.
  function splitCsvLine(line) {
    var out = [], cur = '', q = false;
    for (var i = 0; i < line.length; i++) {
      var c = line[i];
      if (q) {
        if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
        else if (c === '"') q = false;
        else cur += c;
      } else if (c === '"') q = true;
      else if (c === ',') { out.push(cur); cur = ''; }
      else cur += c;
    }
    out.push(cur);
    return out.map(function (s) { return s.trim(); });
  }

  // "8,716,243.56 CR" -> { sen: 871624356, type: 'CR' }
  function parseAmount(text) {
    var m = /^([\d,]+)(?:\.(\d{1,2}))?\s*(CR|DB)$/i.exec(String(text).trim());
    if (!m) return null;
    var whole = parseInt(m[1].replace(/,/g, ''), 10);
    var frac = (m[2] || '0');
    if (frac.length === 1) frac += '0';
    return { sen: whole * 100 + parseInt(frac, 10), type: m[3].toUpperCase() };
  }

  function parse(text) {
    var lines = String(text).replace(/^﻿/, '').split(/\r?\n/);
    var result = { account: '', name: '', period: null, rows: [], skippedPend: 0, skippedDebit: 0, errors: [] };
    var startY = null, startM = null, endY = null;
    var inTable = false;
    lines.forEach(function (line, idx) {
      if (!line.trim()) return;
      var cells = splitCsvLine(line);
      var first = cells[0] || '';
      var mAcc = /^No\. rekening\s*:\s*(.+)$/i.exec(first);
      if (mAcc) { result.account = mAcc[1].trim(); return; }
      var mName = /^Nama\s*:\s*(.+)$/i.exec(first);
      if (mName) { result.name = mName[1].trim(); return; }
      var mPer = /^Periode\s*:\s*(\d{2})\/(\d{2})\/(\d{4})\s*-\s*(\d{2})\/(\d{2})\/(\d{4})/i.exec(first);
      if (mPer) {
        startM = parseInt(mPer[2], 10); startY = parseInt(mPer[3], 10); endY = parseInt(mPer[6], 10);
        result.period = mPer[3] + '-' + mPer[2] + '-' + mPer[1] + ' s/d ' + mPer[6] + '-' + mPer[5] + '-' + mPer[4];
        return;
      }
      if (/^Tanggal Transaksi$/i.test(first)) { inTable = true; return; }
      if (!inTable) return;
      if (/^(Saldo Awal|Mutasi Debet|Mutasi Kredit|Saldo Akhir)/i.test(first)) { inTable = false; return; }
      if (cells.length < 4) return;

      var dateCell = first.toUpperCase();
      var amt = parseAmount(cells[3]);
      if (dateCell === 'PEND') { result.skippedPend++; return; }
      if (!amt) { result.errors.push('Baris ' + (idx + 1) + ': jumlah tidak terbaca'); return; }
      if (amt.type !== 'CR') { result.skippedDebit++; return; }
      var mD = /^(\d{2})\/(\d{2})$/.exec(first);
      if (!mD) { result.errors.push('Baris ' + (idx + 1) + ': tanggal tidak terbaca'); return; }
      var month = parseInt(mD[2], 10);
      var year = startY == null ? new Date().getFullYear() : (month >= startM ? startY : endY);
      result.rows.push({
        line: idx + 1,
        date: year + '-' + mD[2] + '-' + mD[1],
        description: cells[1].replace(/\s+/g, ' ').trim(),
        branch: cells[2],
        sen: amt.sen
      });
    });
    return result;
  }

  /*
   * Sarankan pasangan.
   * invoices: [{ id, number, currency, transfer, fxRateMilli }] yang belum lunas.
   *  - IDR: cocok jika jumlah mutasi == jumlah yang harus ditransfer (tepat sampai sen).
   *  - USD: jumlah ditransfer (USD) dikonversi pakai kurs invoice; cocok jika selisih <= toleransi (default 3%).
   */
  function suggest(rows, invoices, opts) {
    var tolPermille = (opts && opts.usdTolerancePermille) || 30;
    var C = root.TKCalc;
    return rows.map(function (row) {
      var matches = [];
      invoices.forEach(function (inv) {
        if (inv.currency === 'IDR') {
          if (inv.transfer * 100 === row.sen) matches.push({ invoiceId: inv.id, kind: 'exact' });
        } else if (inv.currency === 'USD' && inv.fxRateMilli) {
          var estIdr = C.usdCentsToIdr(inv.transfer, inv.fxRateMilli);
          var diffSen = Math.abs(row.sen - estIdr * 100);
          if (diffSen * 1000 <= estIdr * 100 * tolPermille) matches.push({ invoiceId: inv.id, kind: 'approx', estIdr: estIdr });
        }
      });
      matches.sort(function (a, b) { return (a.kind === 'exact' ? 0 : 1) - (b.kind === 'exact' ? 0 : 1); });
      return { row: row, matches: matches };
    });
  }

  root.TKBca = { parse: parse, parseAmount: parseAmount, splitCsvLine: splitCsvLine, suggest: suggest };
})(typeof window !== 'undefined' ? window : globalThis);
