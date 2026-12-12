/*
 * TagihKuy - modul perhitungan uang.
 * SEMUA jumlah uang disimpan sebagai BILANGAN BULAT dalam satuan terkecil:
 *   IDR -> rupiah (1 = Rp1)
 *   USD -> sen    (100 = USD 1,00)
 * Kurs disimpan sebagai bilangan bulat "per seribu": 18.375,005 -> 18375005.
 */
(function (root) {
  'use strict';

  var PPH21_NUM = 25;      // 2,5% = 25 / 1000
  var PPH21_DEN = 1000;
  var RATE_SCALE = 1000;   // kurs disimpan x1000

  function assertInt(n, name) {
    if (!Number.isSafeInteger(n)) throw new Error((name || 'nilai') + ' harus bilangan bulat, dapat: ' + n);
  }

  // Pembagian bilangan bulat dengan pembulatan setengah ke atas (untuk nilai >= 0).
  function divRound(num, den) {
    assertInt(num, 'pembilang'); assertInt(den, 'penyebut');
    if (den <= 0) throw new Error('penyebut harus positif');
    var neg = num < 0;
    var a = Math.abs(num);
    var q = Math.floor(a / den);
    var r = a - q * den;
    if (2 * r >= den) q += 1;
    return neg ? -q : q;
  }

  // Versi BigInt untuk perkalian yang bisa melewati batas aman JavaScript.
  function bigDivRound(num, den) {
    num = BigInt(num); den = BigInt(den);
    var neg = num < 0n;
    var a = neg ? -num : num;
    var q = a / den;
    var r = a - q * den;
    if (2n * r >= den) q += 1n;
    var out = Number(neg ? -q : q);
    assertInt(out, 'hasil');
    return out;
  }

  // PPh 21 2,5% dari dasar (sudah dibulatkan ke satuan terkecil).
  function pph21(base) {
    assertInt(base, 'dasar PPh 21');
    return divRound(base * PPH21_NUM, PPH21_DEN);
  }

  // Gross up: cari bruto terkecil sehingga bruto - PPh21(bruto) == dasar PERSIS.
  function grossUp(base) {
    assertInt(base, 'dasar PPh 21');
    if (base === 0) return 0;
    var g = divRound(base * PPH21_DEN, PPH21_DEN - PPH21_NUM);
    var net = function (x) { return x - pph21(x); };
    var guard = 0;
    while (net(g) < base && guard++ < 1000) g++;
    while (net(g) > base && guard++ < 1000) g--;
    while (g > 0 && net(g - 1) === base && guard++ < 1000) g--;
    if (net(g) !== base) throw new Error('Gross up tidak menemukan bruto yang tepat untuk ' + base);
    return g;
  }

  // Fee jasa = total detik x rate per jam / 3600, dibulatkan SEKALI.
  function serviceFee(totalSeconds, ratePerHour) {
    assertInt(totalSeconds, 'detik'); assertInt(ratePerHour, 'rate');
    return bigDivRound(BigInt(totalSeconds) * BigInt(ratePerHour), 3600);
  }

  /*
   * Hitung semua angka invoice.
   * mode: 'gross_up' | 'withheld' | 'none'
   */
  function computeInvoice(opts) {
    var fee = opts.fee, tools = opts.tools || 0, reimb = opts.reimb || 0, mode = opts.mode;
    assertInt(fee, 'fee'); assertInt(tools, 'biaya tools'); assertInt(reimb, 'reimbursement');
    var base = fee + tools;
    var gross, pph;
    if (mode === 'gross_up') {
      gross = grossUp(base);
      pph = gross - base;
    } else if (mode === 'withheld') {
      gross = base;
      pph = pph21(base);
    } else if (mode === 'none') {
      gross = base;
      pph = 0;
    } else {
      throw new Error('Mode pajak tidak dikenal: ' + mode);
    }
    var total = gross + reimb;
    return {
      fee: fee, tools: tools, reimb: reimb, mode: mode,
      base: base,                 // dasar PPh 21 = fee jasa + biaya tools
      grossUpAmount: gross - base,// tambahan gross up (0 jika bukan gross up)
      gross: gross,               // bruto (DPP PPh 21)
      pph: pph,                   // PPh 21
      total: total,               // total invoice = bruto + reimbursement
      transfer: total - pph       // yang harus ditransfer klien
    };
  }

  // Kurs: teks/angka -> bilangan bulat x1000. "18.155" bisa berarti 18155 (format Indonesia).
  function parseRate(input) {
    if (typeof input === 'number') {
      var v = Math.round(input * RATE_SCALE);
      assertInt(v, 'kurs');
      return v;
    }
    var s = String(input).trim().replace(/\s/g, '');
    if (!s) return NaN;
    // Format Indonesia: titik = ribuan, koma = desimal.
    s = s.replace(/\./g, '').replace(',', '.');
    if (!/^\d+(\.\d+)?$/.test(s)) return NaN;
    var parts = s.split('.');
    var frac = (parts[1] || '').slice(0, 3);
    while (frac.length < 3) frac += '0';
    return parseInt(parts[0], 10) * RATE_SCALE + parseInt(frac, 10);
  }

  // USD (sen) x kurs (x1000) -> rupiah, dibulatkan.
  function usdCentsToIdr(cents, rateMilli) {
    assertInt(cents, 'sen'); assertInt(rateMilli, 'kurs');
    return bigDivRound(BigInt(cents) * BigInt(rateMilli), 100 * RATE_SCALE);
  }

  /*
   * Selisih kurs (rupiah) = (rupiah diterima + PPh 21 bukti potong dalam rupiah)
   *                        - (total invoice USD x kurs invoice)
   * Positif = laba, negatif = rugi.
   */
  function fxDifference(totalUsdCents, rateMilli, receivedIdr, pphIdr) {
    assertInt(receivedIdr, 'rupiah diterima'); assertInt(pphIdr || 0, 'PPh 21 rupiah');
    var booked = usdCentsToIdr(totalUsdCents, rateMilli);
    return { booked: booked, diff: receivedIdr + (pphIdr || 0) - booked };
  }

  // Nomor invoice: INV-TK-YYMM-NNN, urut ulang tiap bulan.
  function nextInvoiceNumber(existingNumbers, isoDate) {
    var yymm = isoDate.slice(2, 4) + isoDate.slice(5, 7);
    var prefix = 'INV-TK-' + yymm + '-';
    var max = 0;
    (existingNumbers || []).forEach(function (n) {
      if (n && n.indexOf(prefix) === 0) {
        var k = parseInt(n.slice(prefix.length), 10);
        if (k > max) max = k;
      }
    });
    var seq = String(max + 1);
    while (seq.length < 3) seq = '0' + seq;
    return prefix + seq;
  }

  // ---------- Format tampilan ----------
  function groupThousands(intStr, sep) {
    return intStr.replace(/\B(?=(\d{3})+(?!\d))/g, sep);
  }

  // Format uang. style 'id' -> 1.234.567,89 ; 'en' -> 1,234,567.89
  function formatMoney(amount, currency, style) {
    assertInt(amount, 'jumlah');
    var en = style === 'en';
    var tSep = en ? ',' : '.', dSep = en ? '.' : ',';
    var neg = amount < 0;
    var a = Math.abs(amount);
    var s;
    if (currency === 'USD') {
      var whole = Math.floor(a / 100), cents = a % 100;
      s = groupThousands(String(whole), tSep) + dSep + (cents < 10 ? '0' : '') + cents;
      s = (en ? 'USD ' : 'USD ') + s;
    } else {
      s = (en ? 'IDR ' : 'Rp') + groupThousands(String(a), tSep);
    }
    return neg ? '-' + s : s;
  }

  function formatRate(rateMilli, style) {
    var en = style === 'en';
    var whole = Math.floor(rateMilli / RATE_SCALE);
    var frac = String(rateMilli % RATE_SCALE);
    while (frac.length < 3) frac = '0' + frac;
    frac = frac.replace(/0+$/, '');
    var s = groupThousands(String(whole), en ? ',' : '.');
    return frac ? s + (en ? '.' : ',') + frac : s;
  }

  // Input uang dari pengguna -> satuan terkecil. IDR: "10.000.000" ; USD: "1.000,50" atau "1000.50"
  function parseMoney(input, currency) {
    var s = String(input == null ? '' : input).trim().replace(/\s|Rp|IDR|USD|\$/gi, '');
    if (!s) return NaN;
    var neg = s[0] === '-';
    if (neg) s = s.slice(1);
    if (currency === 'USD') {
      // Terima "1.234,56" (Indonesia) atau "1,234.56" / "1234.56" (Inggris).
      var lastComma = s.lastIndexOf(','), lastDot = s.lastIndexOf('.');
      var decSep = null;
      if (lastComma > lastDot && s.length - lastComma - 1 <= 2) decSep = ',';
      else if (lastDot > lastComma && s.length - lastDot - 1 <= 2) decSep = '.';
      var intPart = s, fracPart = '';
      if (decSep) { var i = s.lastIndexOf(decSep); intPart = s.slice(0, i); fracPart = s.slice(i + 1); }
      intPart = intPart.replace(/[.,]/g, '');
      if (!/^\d+$/.test(intPart) || !/^\d{0,2}$/.test(fracPart)) return NaN;
      while (fracPart.length < 2) fracPart += '0';
      var v = parseInt(intPart, 10) * 100 + parseInt(fracPart, 10);
      return neg ? -v : v;
    }
    s = s.replace(/[.,]/g, '');
    if (!/^\d+$/.test(s)) return NaN;
    var r = parseInt(s, 10);
    return neg ? -r : r;
  }

  function formatDuration(seconds) {
    var h = Math.floor(seconds / 3600), m = Math.floor((seconds % 3600) / 60), s = seconds % 60;
    return h + ':' + (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }
  function formatHM(seconds) {
    var h = Math.floor(seconds / 3600), m = Math.floor((seconds % 3600) / 60);
    return h + ':' + (m < 10 ? '0' : '') + m;
  }
  // Jam desimal 2 angka (tampilan saja, tidak dipakai menghitung uang).
  function formatDecimalHours(seconds, style) {
    var hundredths = divRound(seconds * 100, 3600);
    var w = Math.floor(hundredths / 100), f = hundredths % 100;
    return w + (style === 'en' ? '.' : ',') + (f < 10 ? '0' : '') + f;
  }

  root.TKCalc = {
    divRound: divRound, pph21: pph21, grossUp: grossUp, serviceFee: serviceFee,
    computeInvoice: computeInvoice, parseRate: parseRate, usdCentsToIdr: usdCentsToIdr,
    fxDifference: fxDifference, nextInvoiceNumber: nextInvoiceNumber,
    formatMoney: formatMoney, formatRate: formatRate, parseMoney: parseMoney,
    formatDuration: formatDuration, formatHM: formatHM, formatDecimalHours: formatDecimalHours,
    RATE_SCALE: RATE_SCALE
  };
})(typeof window !== 'undefined' ? window : globalThis);
