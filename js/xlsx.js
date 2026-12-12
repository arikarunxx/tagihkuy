/*
 * TagihKuy - pembuat file Excel (.xlsx) sederhana, tanpa library dan tanpa internet.
 * File .xlsx adalah arsip ZIP berisi beberapa file XML. Arsip dibuat tanpa kompresi ("stored").
 */
(function (root) {
  'use strict';

  var CRC_TABLE = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();

  function crc32(bytes) {
    var c = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  function utf8(s) { return new TextEncoder().encode(s); }

  // files: [{ name, data: Uint8Array }] -> Uint8Array (ZIP)
  function zip(files) {
    var parts = [], central = [], offset = 0;
    var now = new Date();
    var dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
    var dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
    files.forEach(function (f) {
      var name = utf8(f.name), data = f.data, crc = crc32(data);
      var h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
      h.setUint16(10, dosTime, true); h.setUint16(12, dosDate, true); h.setUint32(14, crc, true);
      h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
      parts.push(new Uint8Array(h.buffer), name, data);
      var c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
      c.setUint16(12, dosTime, true); c.setUint16(14, dosDate, true); c.setUint32(16, crc, true);
      c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true);
      c.setUint16(30, 0, true); c.setUint16(32, 0, true); c.setUint16(34, 0, true); c.setUint16(36, 0, true); c.setUint32(38, 0, true);
      c.setUint32(42, offset, true);
      central.push(new Uint8Array(c.buffer), name);
      offset += 30 + name.length + data.length;
    });
    var cdSize = central.reduce(function (s, p) { return s + p.length; }, 0);
    var e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
    e.setUint32(12, cdSize, true); e.setUint32(16, offset, true);
    var all = parts.concat(central, [new Uint8Array(e.buffer)]);
    var out = new Uint8Array(all.reduce(function (s, p) { return s + p.length; }, 0)), pos = 0;
    all.forEach(function (p) { out.set(p, pos); pos += p.length; });
    return out;
  }

  function xmlEsc(s) {
    return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; })
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  }
  function colName(i) { var s = ''; i++; while (i > 0) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }

  /*
   * Format angka Excel. Urutan menentukan nomor gaya: gaya = urutan × 2 (+1 kalau tebal).
   * date/time/duration memakai nilai tanggal-waktu Excel sungguhan (bisa diurutkan dan dijumlahkan dengan SUM).
   */
  var FORMATS = [
    { key: 'general', id: 0 },
    { key: 'date', id: 164, code: 'dd/mm/yyyy' },
    { key: 'time', id: 165, code: 'hh:mm' },
    { key: 'duration', id: 166, code: '[h]:mm:ss' },
    { key: 'idr', id: 3 },        // #,##0
    { key: 'usd', id: 4 },        // #,##0.00
    { key: 'dec2', id: 2 }        // 0.00
  ];
  function fmtIndex(key) { for (var i = 0; i < FORMATS.length; i++) if (FORMATS[i].key === key) return i; throw new Error('Format tidak dikenal: ' + key); }

  // "2026-12-09" -> nomor seri tanggal Excel (hari sejak 30 Des 1899).
  function dateSerial(iso) {
    var p = String(iso).split('-');
    return Math.round((Date.UTC(+p[0], +p[1] - 1, +p[2]) - Date.UTC(1899, 11, 30)) / 86400000);
  }
  // "08:30" -> bagian dari satu hari (0,354166…).
  function timeSerial(hhmm) { var p = String(hhmm).split(':'); return (+p[0] * 60 + +p[1]) / 1440; }
  function durationSerial(seconds) { return seconds / 86400; }

  // Nilai sel {v, fmt} -> angka Excel.
  function cellNumber(c) {
    if (c.fmt === 'date') return dateSerial(c.v);
    if (c.fmt === 'time') return timeSerial(c.v);
    if (c.fmt === 'duration') return durationSerial(c.v);
    return c.v;
  }

  /*
   * rows: array of arrays. Sel boleh berupa:
   *   angka -> angka biasa; teks -> teks; null -> kosong;
   *   { v, fmt } -> angka dengan format (lihat FORMATS), mis. { v: '2026-12-09', fmt: 'date' }.
   * opts.boldRows: baris tebal (default baris 0). opts.widths: lebar kolom. opts.freezeRows: jumlah baris atas yang dikunci.
   */
  function build(sheetName, rows, opts) {
    opts = opts || {};
    var boldRows = opts.boldRows || [0];
    var sheetRows = rows.map(function (r, ri) {
      var b = boldRows.indexOf(ri) >= 0 ? 1 : 0;
      return '<row r="' + (ri + 1) + '">' + r.map(function (v, ci) {
        if (v === null || v === undefined || v === '') return '';
        var ref = colName(ci) + (ri + 1);
        if (typeof v === 'object') {
          var s = fmtIndex(v.fmt) * 2 + b;
          return '<c r="' + ref + '" s="' + s + '"><v>' + cellNumber(v) + '</v></c>';
        }
        var st = ' s="' + b + '"';
        if (typeof v === 'number' && isFinite(v)) return '<c r="' + ref + '"' + st + '><v>' + v + '</v></c>';
        return '<c r="' + ref + '" t="inlineStr"' + st + '><is><t xml:space="preserve">' + xmlEsc(v) + '</t></is></c>';
      }).join('') + '</row>';
    }).join('');
    var cols = opts.widths ? '<cols>' + opts.widths.map(function (w, i) { return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>'; }).join('') + '</cols>' : '';
    var fr = opts.freezeRows || 0;
    var views = '<sheetViews><sheetView workbookViewId="0">' + (fr ? '<pane ySplit="' + fr + '" topLeftCell="A' + (fr + 1) + '" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A' + (fr + 1) + '" sqref="A' + (fr + 1) + '"/>' : '') + '</sheetView></sheetViews>';
    var custom = FORMATS.filter(function (f) { return f.code; });
    var numFmts = '<numFmts count="' + custom.length + '">' + custom.map(function (f) { return '<numFmt numFmtId="' + f.id + '" formatCode="' + xmlEsc(f.code) + '"/>'; }).join('') + '</numFmts>';
    var xfs = [];
    FORMATS.forEach(function (f) {
      [0, 1].forEach(function (bold) {
        xfs.push('<xf numFmtId="' + f.id + '" fontId="' + bold + '" fillId="0" borderId="0" xfId="0"' + (f.id ? ' applyNumberFormat="1"' : '') + (bold ? ' applyFont="1"' : '') + '/>');
      });
    });
    var styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' + numFmts +
      '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
      '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
      '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="' + xfs.length + '">' + xfs.join('') + '</cellXfs></styleSheet>';
    var files = [
      ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'],
      ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
      ['xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="' + xmlEsc(sheetName).slice(0, 31) + '" sheetId="1" r:id="rId1"/></sheets></workbook>'],
      ['xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'],
      ['xl/styles.xml', styles],
      ['xl/worksheets/sheet1.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' + views + cols + '<sheetData>' + sheetRows + '</sheetData></worksheet>']
    ];
    return zip(files.map(function (f) { return { name: f[0], data: utf8(f[1]) }; }));
  }

  function download(bytes, filename) {
    var blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1500);
  }

  // Baca isi arsip ZIP tanpa kompresi (yang dibuat zip() di atas) -> { namaFile: teks }. Dipakai oleh test.
  function unzipText(bytes) {
    var out = {}, pos = 0, dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    while (pos + 30 <= bytes.length && dv.getUint32(pos, true) === 0x04034b50) {
      var size = dv.getUint32(pos + 18, true), nameLen = dv.getUint16(pos + 26, true), extra = dv.getUint16(pos + 28, true);
      var name = new TextDecoder().decode(bytes.subarray(pos + 30, pos + 30 + nameLen));
      var start = pos + 30 + nameLen + extra;
      out[name] = new TextDecoder().decode(bytes.subarray(start, start + size));
      pos = start + size;
    }
    return out;
  }

  root.TKXlsx = { crc32: crc32, zip: zip, build: build, download: download, unzipText: unzipText, dateSerial: dateSerial, timeSerial: timeSerial };
})(typeof window !== 'undefined' ? window : globalThis);
