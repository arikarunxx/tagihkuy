/*
 * TagihKuy - data contoh FIKTIF untuk penguji. Semua nama, rekening, dan NPWP adalah rekaan.
 */
(function (root) {
  'use strict';
  var S = root.TKStore;

  function h(hours, minutes) { return hours * 3600 + (minutes || 0) * 60; }

  function seedState() {
    var st = S.emptyState();
    st.profile = {
      name: 'Sari Wulandari',
      title: 'Freelance Accountant',
      address: 'Jl. Contoh Fiktif No. 12, Denpasar, Bali 80361',
      email: 'sari.wulandari@example.com',
      phone: '+62 812 0000 0000',
      npwp: '0000 0000 0000 0000',
      bankName: 'Bank Central Asia (BCA)',
      bankAccount: '0000000000',
      bankHolder: 'Sari Wulandari',
      swiftCode: 'CENAIDJA',
      bankAddress: 'Menara BCA, Jl. M.H. Thamrin No. 1, Jakarta 10310, Indonesia',
      wise: 'sari.wulandari@example.com',
      paypal: 'sari.wulandari@example.com',
      logo: ''
    };

    function client(id, name, currency, rate, taxMode, termsDays, address, email) {
      var c = { id: id, name: name, currency: currency, rate: rate, taxMode: taxMode, termsDays: termsDays, address: address, email: email };
      st.clients.push(c);
      return c;
    }
    client('c-sinar', 'PT Sinar Contoh Abadi', 'IDR', 400000, 'gross_up', 14, 'Jl. Fiktif Raya No. 1, Jakarta Selatan', 'finance@sinarcontoh.example');
    client('c-kopi', 'CV Kopi Fiktif Nusantara', 'IDR', 350000, 'withheld', 30, 'Jl. Kopi Contoh No. 8, Bandung', 'admin@kopifiktif.example');
    client('c-yayasan', 'Yayasan Contoh Cerdas', 'IDR', 300000, 'withheld', 7, 'Jl. Pendidikan Fiktif No. 3, Yogyakarta', 'bendahara@contohcerdas.example');
    client('c-maple', 'Maple Harbor Studio Ltd', 'USD', 2500, 'none', 30, '100 Example Street, Auckland, New Zealand', 'accounts@mapleharbor.example');
    client('c-global', 'PT Global Dummy Indonesia', 'USD', 3000, 'withheld', 14, 'Gedung Contoh Lt. 9, Jakarta Pusat', 'ap@globaldummy.example');

    var n = 0;
    var STARTS = ['08:30', '09:00', '13:15', '10:00', '14:00'];
    function entry(clientId, date, description, seconds) {
      // Jam mulai fiktif yang bervariasi; jam selesai = mulai + durasi (durasi tetap sumber perhitungan).
      var start = STARTS[n % STARTS.length];
      var end = S.addMinutesToTime(start, seconds / 60);
      var e = { id: 'e' + (++n), clientId: clientId, date: date, startTime: start, endTime: end, description: description, seconds: seconds, invoiceId: null, source: 'manual' };
      st.entries.push(e);
      return e.id;
    }
    function expense(clientId, date, kind, description, amount) {
      var x = { id: 'x' + (++n), clientId: clientId, date: date, kind: kind, description: description, amount: amount, invoiceId: null };
      st.expenses.push(x);
      return x.id;
    }

    // --- PT Sinar Contoh Abadi: CONTOH ANGKA WAJIB (25 jam x Rp400.000, gross up) ---
    var sinarE = [
      entry('c-sinar', '2026-11-03', 'Bank reconciliation October 2026', h(6)),
      entry('c-sinar', '2026-11-05', 'Accounts payable review and vendor ledger cleanup', h(5, 30)),
      entry('c-sinar', '2026-11-12', 'Monthly closing journal entries', h(4, 30)),
      entry('c-sinar', '2026-11-19', 'PPh 21 and PPh 23 tax calculation', h(5)),
      entry('c-sinar', '2026-11-26', 'Management report and meeting with director', h(4))
    ];
    var sinarX = [
      expense('c-sinar', '2026-11-10', 'tools', 'Claude subscription (client share, November)', 181550),
      expense('c-sinar', '2026-11-26', 'reimburse', 'Fuel for client meeting (receipt)', 135000),
      expense('c-sinar', '2026-11-26', 'reimburse', 'Meeting lunch with director (receipt)', 250000)
    ];
    S.commitInvoice(st, S.buildInvoice(st, { clientId: 'c-sinar', date: '2026-11-30', mode: 'gross_up', entryIds: sinarE, expenseIds: sinarX }));

    // --- CV Kopi Fiktif: withheld ---
    var kopiE = [
      entry('c-kopi', '2026-11-04', 'Inventory costing review', h(4)),
      entry('c-kopi', '2026-11-18', 'Sales reconciliation with POS report', h(3)),
      entry('c-kopi', '2026-11-25', 'Financial statements November draft', h(5))
    ];
    var kopiX = [expense('c-kopi', '2026-11-18', 'reimburse', 'Parking and fuel to client office (receipt)', 150000)];
    S.commitInvoice(st, S.buildInvoice(st, { clientId: 'c-kopi', date: '2026-11-30', mode: 'withheld', entryIds: kopiE, expenseIds: kopiX }));

    // --- Maple Harbor (USD, luar negeri, no tax): CONTOH SELISIH KURS ---
    var mapleE = [
      entry('c-maple', '2026-11-02', 'Xero bookkeeping catch-up (Oct)', h(8)),
      entry('c-maple', '2026-11-09', 'Payroll journal and GST review', h(8)),
      entry('c-maple', '2026-11-16', 'Fixed asset register update', h(8)),
      entry('c-maple', '2026-11-23', 'Accounts receivable aging review', h(8)),
      entry('c-maple', '2026-11-27', 'Month-end close support', h(8))
    ];
    var mapleInv = S.commitInvoice(st, S.buildInvoice(st, {
      clientId: 'c-maple', date: '2026-11-30', mode: 'none', entryIds: mapleE, expenseIds: [],
      fx: { rateMilli: 18155000, rateDate: '2026-11-30', source: 'Contoh fiktif (diisi manual)' }
    }));
    st.payments.push(S.buildPayment(st, { invoiceId: mapleInv.id, date: '2026-12-02', receivedIdr: 18040000, pphIdr: 0, slipStatus: 'na', source: 'manual' }));

    // --- Yayasan Contoh Cerdas: withheld (yayasan di Indonesia memotong PPh 21), belum dibayar ---
    // 8 jam x Rp300.000 = 2.400.000; PPh 21 60.000; ditransfer 2.340.000.
    var yayE = [
      entry('c-yayasan', '2026-11-11', 'Donation receipt reconciliation', h(3, 30)),
      entry('c-yayasan', '2026-11-24', 'Annual budget preparation', h(4, 30))
    ];
    S.commitInvoice(st, S.buildInvoice(st, { clientId: 'c-yayasan', date: '2026-11-30', mode: 'withheld', entryIds: yayE, expenseIds: [] }));

    // --- Desember: belum ditagih, untuk dicoba penguji ---
    entry('c-sinar', '2026-12-02', 'Bank reconciliation November 2026', h(2, 15));
    entry('c-sinar', '2026-12-08', 'Year-end closing checklist', h(3, 40));
    entry('c-global', '2026-12-01', 'Intercompany reconciliation', h(2));
    entry('c-global', '2026-12-04', 'Transfer pricing documentation support', h(3, 20));
    entry('c-global', '2026-12-09', 'Audit PBC list preparation', h(1, 45));
    expense('c-global', '2026-12-04', 'tools', 'Claude subscription (client share, December)', 1250);
    expense('c-global', '2026-12-09', 'reimburse', 'Taxi to client office (receipt)', 800);
    expense('c-sinar', '2026-12-08', 'reimburse', 'Meeting coffee (receipt)', 96000);

    return st;
  }

  root.TKSeed = { seedState: seedState };
})(typeof window !== 'undefined' ? window : globalThis);
