/* TagihKuy - tampilan aplikasi. Perhitungan uang ada di calc.js, penyimpanan di store.js. */
(function () {
  'use strict';
  var C = window.TKCalc, S = window.TKStore, B = window.TKBca;

  var state = S.load();
  if (!state) { state = window.TKSeed.seedState(); S.save(state); }
  else if (S.fillMissingTimes(state, window.TKSeed.seedState())) S.save(state);

  var view = document.getElementById('view');
  var MODE_LABEL = { gross_up: 'Gross up', withheld: 'Dipotong (withheld)', none: 'Tanpa pajak' };
  var SLIP_LABEL = { pending: 'Belum diterima', received: 'Sudah diterima', na: 'Tidak ada PPh 21' };
  var MONTH_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  var MONTH_ID_FULL = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  var MONTH_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var RATE_API = 'https://api.frankfurter.dev/v2/rate/USD/IDR?providers=BI';

  // ---------- util ----------
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function persist() { if (!S.save(state)) toast('Gagal menyimpan. Penyimpanan browser penuh atau diblokir.'); }
  function money(a, cur) { return C.formatMoney(a, cur, 'id'); }
  function moneyEn(a, cur) { return C.formatMoney(a, cur, 'en'); }
  function numEn(a, cur) { return moneyEn(a, cur).replace(/^-?(IDR |USD )/, a < 0 ? '-' : ''); }
  function moneyInput(a, cur) { return money(a, cur).replace(/^(Rp|USD )/, ''); }
  function fmtDate(iso) { if (!iso) return '-'; var p = iso.split('-'); return +p[2] + ' ' + MONTH_ID[+p[1] - 1] + ' ' + p[0]; }
  function fmtDateEn(iso) { if (!iso) return '-'; var p = iso.split('-'); return +p[2] + ' ' + MONTH_EN[+p[1] - 1] + ' ' + p[0]; }
  function today() { return S.todayISO(); }
  function client(id) { return S.findClient(state, id); }
  function clientName(id) { var c = client(id); return c ? c.name : '(klien terhapus)'; }
  function invoiceById(id) { return state.invoices.filter(function (i) { return i.id === id; })[0] || null; }
  function byDateDesc(a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : (b.createdAt || 0) - (a.createdAt || 0); }
  function sortedClients() { return state.clients.slice().sort(function (a, b) { return a.name.localeCompare(b.name); }); }
  function clientOptions(selected, placeholder) {
    return (placeholder ? '<option value="">' + esc(placeholder) + '</option>' : '') + sortedClients().map(function (c) {
      return '<option value="' + c.id + '"' + (c.id === selected ? ' selected' : '') + '>' + esc(c.name) + ' (' + c.currency + ')</option>';
    }).join('');
  }
  function invoiceStatus(inv) {
    if (S.isVoid(inv)) return '<span class="pill void">Dibatalkan</span><div class="muted small">' + fmtDate(inv.voidedAt) + ' · ' + esc(inv.voidReason) + '</div>';
    if (S.paymentFor(state, inv.id)) return '<span class="pill ok">Lunas</span>';
    if (today() > inv.dueDate) return '<span class="pill bad">Lewat jatuh tempo</span>';
    return '<span class="pill warn">Belum dibayar</span>';
  }
  var toastTimer;
  function toast(msg) {
    var t = document.getElementById('toast');
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove('show'); }, 3200);
  }
  function formData(form) {
    var o = {}; new FormData(form).forEach(function (v, k) { o[k] = typeof v === 'string' ? v.trim() : v; }); return o;
  }

  // ---------- router ----------
  var views = {};
  var current = { tab: 'jam', arg: null };
  function route() {
    var h = (location.hash || '#jam').slice(1).split('/');
    current.tab = views[h[0]] ? h[0] : 'jam';
    current.arg = h[1] || null;
    document.querySelectorAll('#tabs a').forEach(function (a) { a.classList.toggle('active', a.dataset.tab === current.tab); });
    showActiveTab();
    render();
  }
  function render() {
    views[current.tab](current.arg);
    // Matikan pesan bawaan browser; pemeriksaan dilakukan validateForm().
    view.querySelectorAll('form').forEach(function (f) { f.noValidate = true; });
    renderTimerStrip();
  }
  window.addEventListener('hashchange', function () { route(); window.scrollTo(0, 0); });
  // Sinkron jika aplikasi dibuka di dua tab.
  window.addEventListener('storage', function (e) {
    if (e.key === S.KEY) { var s = S.load(); if (s) { state = s; render(); } }
  });

  // ---------- event delegation ----------
  var actions = {}, forms = {}, changes = {}, inputs = {};
  view.addEventListener('click', function (e) {
    var t = e.target.closest('[data-action]');
    if (t && actions[t.dataset.action]) { e.preventDefault(); actions[t.dataset.action](t, e); }
  });
  // ---------- menu samping: buka/tutup (pilihan disimpan di localStorage) ----------
  var SIDE_KEY = 'tagihkuy.sideCollapsed';
  function setSideCollapsed(on) {
    document.body.classList.toggle('side-collapsed', on);
    var b = document.getElementById('side-toggle');
    if (b) {
      b.textContent = on ? '»' : '«';
      var label = on ? 'Buka menu' : 'Sembunyikan menu';
      b.title = label; b.setAttribute('aria-label', label); b.setAttribute('aria-expanded', on ? 'false' : 'true');
    }
  }
  try { setSideCollapsed(localStorage.getItem(SIDE_KEY) === '1'); } catch (err) { setSideCollapsed(false); }
  document.getElementById('side-toggle').addEventListener('click', function () {
    var on = !document.body.classList.contains('side-collapsed');
    setSideCollapsed(on);
    try { localStorage.setItem(SIDE_KEY, on ? '1' : '0'); } catch (err) { /* abaikan */ }
  });

  // ---------- HP: menu atas digeser ke samping ----------
  // Tanda pudar di tepi menunjukkan masih ada menu lain; roda mouse ikut menggeser ke samping.
  var sideNav = document.getElementById('tabs');
  function updateNavFade() {
    var max = sideNav.scrollWidth - sideNav.clientWidth;
    sideNav.classList.toggle('more-right', max > 4 && sideNav.scrollLeft < max - 4);
    sideNav.classList.toggle('more-left', max > 4 && sideNav.scrollLeft > 4);
  }
  function showActiveTab() {
    var a = sideNav.querySelector('a.active');
    if (a && sideNav.scrollWidth > sideNav.clientWidth) {
      sideNav.scrollLeft = a.offsetLeft - (sideNav.clientWidth - a.offsetWidth) / 2;
    }
    updateNavFade();
  }
  sideNav.addEventListener('scroll', updateNavFade, { passive: true });
  window.addEventListener('resize', updateNavFade);
  sideNav.addEventListener('wheel', function (e) {
    if (sideNav.scrollWidth > sideNav.clientWidth && Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      sideNav.scrollLeft += e.deltaY;
      e.preventDefault();
    }
  }, { passive: false });

  document.getElementById('timer-strip').addEventListener('click', function (e) {
    var t = e.target.closest('[data-action]');
    if (t && actions[t.dataset.action]) { e.preventDefault(); actions[t.dataset.action](t, e); }
  });
  view.addEventListener('submit', function (e) {
    var f = e.target.closest('form[data-form]');
    if (!f || !forms[f.dataset.form]) return;
    e.preventDefault();
    // Tanggal yang diketik lalu langsung Enter belum memicu "change": baca dulu.
    f.querySelectorAll('.date-text').forEach(function (el) { readDateText(el, true); });
    if (!validateForm(f)) return;
    forms[f.dataset.form](f);
  });
  view.addEventListener('change', function (e) {
    if (e.target.classList.contains('date-text')) return readDateText(e.target, false);
    if (e.target.classList.contains('date-native')) return setDateField(e.target.closest('.date-field'), e.target.value, false);
    if (e.target.classList.contains('time-in')) {
      var tn = S.normalizeTime(e.target.value);
      clearFieldError(e.target);
      if (tn) e.target.value = tn;
      else if (e.target.value.trim()) fieldError(e.target, 'Jam harus format 24 jam, contoh 08:19 atau 23:30.');
    }
    var t = e.target.closest('[data-change]');
    if (t && changes[t.dataset.change]) changes[t.dataset.change](t, e);
  });
  view.addEventListener('input', function (e) {
    if (e.target.matches('input, textarea')) clearFieldError(e.target);
    var t = e.target.closest('[data-input]');
    if (t && inputs[t.dataset.input]) inputs[t.dataset.input](t, e);
  });

  // ---------- kolom jam (24 jam) & tanggal (dd/mm/yyyy) ----------
  // Kolom bawaan browser mengikuti bahasa laptop (bisa AM/PM atau mm/dd/yyyy),
  // jadi dipakai kotak teks biasa. Tanggal tetap bisa dipilih dari kalender lewat ikon.
  function timeInput(name, value, label) {
    return '<input type="text" class="time-in" name="' + name + '" value="' + esc(value || '') + '" inputmode="numeric" maxlength="5" placeholder="08:00"' +
      ' autocomplete="off" required data-input="manual-dur" aria-label="' + esc(label) + ' (24 jam, contoh 08:19)" title="Format 24 jam, contoh 08:19 atau 23:30">';
  }
  function dateInput(o) {
    var v = o.value || '';
    return '<span class="date-field"' + (o.hook ? ' data-date-hook="' + o.hook + '"' : '') + '>' +
      '<input type="text" class="date-text" value="' + S.isoToDMY(v) + '" inputmode="numeric" maxlength="10" placeholder="dd/mm/yyyy" autocomplete="off"' +
      (o.required ? ' required' : '') + ' aria-label="' + esc(o.label || 'Tanggal') + ' (dd/mm/yyyy)" title="Format dd/mm/yyyy, contoh 09/12/2026">' +
      '<input type="hidden" class="date-iso"' + (o.name ? ' name="' + o.name + '"' : '') + ' value="' + esc(v) + '">' +
      '<button type="button" class="icon-btn date-btn" data-action="date-pick" title="Pilih dari kalender" aria-label="Pilih ' + esc((o.label || 'tanggal').toLowerCase()) + ' dari kalender">' + ICON.cal + '</button>' +
      '<input type="date" class="date-native" tabindex="-1" aria-hidden="true" value="' + esc(v) + '"></span>';
  }
  function setDateField(field, iso, silent) {
    if (!field) return;
    var text = field.querySelector('.date-text');
    field.querySelector('.date-iso').value = iso || '';
    field.querySelector('.date-native').value = iso || '';
    text.value = S.isoToDMY(iso);
    clearFieldError(text);
    var hook = field.dataset.dateHook;
    if (!silent && hook && changes[hook] && iso) changes[hook]({ value: iso });
  }
  function readDateText(el, silent) {
    var field = el.closest('.date-field');
    var iso = S.dmyToISO(el.value);
    if (iso) {
      if (iso !== field.querySelector('.date-iso').value || !silent) setDateField(field, iso, silent);
      return;
    }
    field.querySelector('.date-iso').value = '';
    if (!silent && el.value.trim()) fieldError(el, 'Tanggal harus format dd/mm/yyyy, contoh 09/12/2026.');
  }
  actions['date-pick'] = function (t) {
    var n = t.parentNode.querySelector('.date-native');
    try { n.showPicker(); } catch (err) { t.parentNode.querySelector('.date-text').focus(); toast('Ketik tanggal dengan format dd/mm/yyyy.'); }
  };

  // ---------- pesan salah input: di bawah kolom yang salah, garis merah, Bahasa Indonesia ----------
  // Pesan bawaan browser (mis. "Please include an '@'") tidak dipakai: semua form diberi novalidate.
  var errSeq = 0;
  function errTarget(el) { var df = el.closest && el.closest('.date-field'); return df ? { host: df, input: df.querySelector('.date-text') } : { host: el, input: el }; }
  function fieldError(el, msg) {
    if (!el) return toast(msg);
    var t = errTarget(el);
    clearFieldError(t.input);
    t.input.classList.add('invalid');
    t.input.setAttribute('aria-invalid', 'true');
    var box = document.createElement('div');
    box.className = 'field-err'; box.id = 'err-' + (++errSeq); box.setAttribute('role', 'alert'); box.textContent = msg;
    t.host.insertAdjacentElement('afterend', box);
    t.input.setAttribute('aria-describedby', box.id);
    return false;
  }
  function clearFieldError(el) {
    var t = errTarget(el);
    t.input.classList.remove('invalid'); t.input.removeAttribute('aria-invalid');
    var next = t.host.nextElementSibling;
    if (next && next.classList.contains('field-err')) next.remove();
  }
  function clearFieldErrors(scope) {
    scope.querySelectorAll('.field-err').forEach(function (b) { b.remove(); });
    scope.querySelectorAll('.invalid').forEach(function (x) { x.classList.remove('invalid'); x.removeAttribute('aria-invalid'); });
  }
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  // Pemeriksaan umum sebelum form diproses. Mengembalikan true kalau semua isian benar.
  function validateForm(f) {
    clearFieldErrors(f);
    var first = null;
    function bad(el, msg) { fieldError(el, msg); if (!first) first = errTarget(el).input; }
    f.querySelectorAll('input, select, textarea').forEach(function (el) {
      if (el.type === 'hidden' || el.classList.contains('date-native') || el.disabled || el.type === 'file') return;
      var v = (el.value || '').trim();
      if (el.classList.contains('date-text')) {
        var iso = S.dmyToISO(v);
        if (!v && el.required) bad(el, 'Tanggal wajib diisi (dd/mm/yyyy).');
        else if (v && !iso) bad(el, 'Tanggal harus format dd/mm/yyyy, contoh 09/12/2026.');
        return;
      }
      if (el.classList.contains('time-in')) {
        if (!v) bad(el, 'Jam wajib diisi.');
        else if (!S.normalizeTime(v)) bad(el, 'Jam harus format 24 jam, contoh 08:19 atau 23:30.');
        return;
      }
      if (el.required && !v) {
        if (el.dataset.err) { bad(el, el.dataset.err); return; }
        var lab = el.closest('label'), name = el.getAttribute('aria-label') || '';
        if (lab) {
          var cl = lab.cloneNode(true);
          cl.querySelectorAll('input, select, textarea, .field-err').forEach(function (x) { x.remove(); });
          name = cl.textContent.split('(')[0].trim() || name;
        }
        bad(el, el.tagName === 'SELECT' ? (name ? 'Pilih ' + name.toLowerCase() + '.' : 'Pilih salah satu.') : (name ? name + ' wajib diisi.' : 'Wajib diisi.'));
        return;
      }
      if (v && el.type === 'email' && !EMAIL_RE.test(v)) { bad(el, 'Email harus berisi @ dan nama domain, contoh nama@contoh.com.'); return; }
      if (v && el.type === 'number') {
        var n = Number(v), mn = el.min === '' ? -Infinity : Number(el.min), mx = el.max === '' ? Infinity : Number(el.max);
        if (!Number.isInteger(n) || n < mn || n > mx) bad(el, 'Isi angka bulat dari ' + el.min + ' sampai ' + el.max + '.');
      }
    });
    if (first) first.focus();
    return !first;
  }

  // ---------- kotak tanya Ya / Tidak ----------
  var askOpts = null;
  function ask(o) {
    askOpts = o;
    var root = document.getElementById('modal-root');
    root.innerHTML = '<div class="modal-back"><div class="modal" role="alertdialog" aria-modal="true" aria-labelledby="ask-title" aria-describedby="ask-text">' +
      '<h2 id="ask-title">' + esc(o.title) + '</h2><div id="ask-text">' + o.html + '</div>' +
      '<div class="actions"><button type="button" class="btn primary" data-ask="yes">' + esc(o.yes || 'Ya') + '</button>' +
      (o.no === null ? '' : '<button type="button" class="btn" data-ask="no">' + esc(o.no || 'Tidak') + '</button>') + '</div></div></div>';
    var first = o.focusSelector && root.querySelector(o.focusSelector);
    (first || root.querySelector(o.focusNo ? '[data-ask="no"]' : '[data-ask="yes"]')).focus();
  }
  function answerAsk(yes) {
    var o = askOpts; if (!o) return;
    var root = document.getElementById('modal-root');
    // Isian di dalam kotak (mis. alasan) diperiksa dulu; kalau salah, kotak tetap terbuka.
    if (yes && o.validate) {
      clearFieldErrors(root);
      var bad = o.validate(root);
      if (bad) { fieldError(bad.el, bad.msg); bad.el.focus(); return; }
    }
    // Ambil isian dulu sebelum kotak ditutup.
    var values = {};
    root.querySelectorAll('input[id], textarea[id]').forEach(function (el) { values[el.id] = el.value; });
    askOpts = null;
    root.innerHTML = '';
    var fn = yes ? o.onYes : o.onNo;
    if (fn) fn(values);
  }
  // Pengganti confirm() bawaan browser untuk hapus/reset: tombol "Ya" dan "Batal",
  // kursor awal di "Batal" supaya tekan Enter tidak langsung menghapus.
  function confirmBox(title, text, onYes, no) {
    ask({ title: title, html: '<p>' + text + '</p>', yes: 'Ya', no: no || 'Batal', focusNo: true, onYes: onYes });
  }
  document.getElementById('modal-root').addEventListener('click', function (e) {
    var b = e.target.closest('[data-ask]');
    if (b) answerAsk(b.dataset.ask === 'yes');
  });
  document.addEventListener('keydown', function (e) {
    if (!askOpts) return;
    if (e.key === 'Escape') answerAsk(false);
    else if (e.key === 'Enter' && e.target.matches && e.target.matches('#modal-root input')) { e.preventDefault(); answerAsk(true); }
  });
  document.getElementById('modal-root').addEventListener('input', function (e) {
    if (e.target.matches('input, textarea')) clearFieldError(e.target);
  });

  // =====================================================================
  // LAPORAN (Ringkasan, Rinci, Mingguan, Biaya)
  // =====================================================================
  var R = window.TKReport;
  var REP_TABS = [['ringkasan', 'Ringkasan'], ['rinci', 'Rinci'], ['mingguan', 'Mingguan'], ['biaya', 'Biaya']];
  var rep = {
    tab: 'rinci', unit: 'month', range: null, clientIds: [], pending: null, selected: {},
    periodOpen: false, clientOpen: false, exportOpen: false, calMonth: null, calPick: null, pick: null
  };
  function repRange() {
    if (!rep.range) { rep.range = R.presetRange('this_month', today()); rep.unit = 'month'; }
    return rep.range;
  }
  function repFilter() { var r = repRange(); return { from: r.from, to: r.to, clientIds: rep.clientIds }; }
  function repEntries() { return R.filterEntries(state, repFilter()); }
  function setRange(r, unit) { rep.range = r; rep.unit = unit; rep.selected = {}; rep.calPick = null; }
  function amountText(obj) {
    var keys = Object.keys(obj);
    if (!keys.length) return money(0, 'IDR');
    return keys.sort().map(function (cur) { return money(obj[cur], cur); }).join(' · ');
  }
  function periodLabel() {
    var r = repRange(), p = R.matchPreset(r, today());
    if (p) return R.PRESET_LABEL[p];
    return r.from === r.to ? fmtDate(r.from) : fmtDate(r.from) + ' – ' + fmtDate(r.to);
  }
  function closePopovers() { rep.periodOpen = rep.clientOpen = rep.exportOpen = false; rep.pending = null; rep.calPick = null; }
  document.addEventListener('click', function (e) {
    if (current.tab !== 'laporan' || !(rep.periodOpen || rep.clientOpen || rep.exportOpen)) return;
    if (e.target.closest('.popover, [data-popover-toggle]')) return;
    closePopovers(); render();
  });

  function calendarMonthHtml(monthIso) {
    var r = repRange();
    var first = R.monthStart(monthIso), last = R.monthEnd(monthIso);
    var p = first.split('-');
    var h = '<div class="cal-month"><div class="cal-title">' + MONTH_ID_FULL[+p[1] - 1] + ' ' + p[0] + '</div><div class="cal-grid">' +
      ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map(function (d) { return '<span class="cal-dow">' + d + '</span>'; }).join('');
    var lead = (new Date(+p[0], +p[1] - 1, 1).getDay() + 6) % 7;
    for (var i = 0; i < lead; i++) h += '<span></span>';
    for (var d = first; d <= last; d = R.addDays(d, 1)) {
      var cls = 'cal-day';
      if (rep.calPick ? d === rep.calPick : (d >= r.from && d <= r.to)) cls += ' in';
      if (!rep.calPick && (d === r.from || d === r.to)) cls += ' edge';
      if (d === today()) cls += ' today';
      h += '<button type="button" class="' + cls + '" data-action="rep-day" data-d="' + d + '">' + (+d.slice(8)) + '</button>';
    }
    return h + '</div></div>';
  }

  function repToolbarHtml() {
    var period = '<div class="pop-wrap">' +
      '<button type="button" class="btn period-btn" data-action="rep-period-toggle" data-popover-toggle>' +
      '<svg viewBox="0 0 24 24" class="ico"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>' + esc(periodLabel()) + '</button>' +
      '<button type="button" class="btn icon-only" data-action="rep-shift" data-dir="-1" title="Periode sebelumnya" aria-label="Periode sebelumnya">‹</button>' +
      '<button type="button" class="btn icon-only" data-action="rep-shift" data-dir="1" title="Periode berikutnya" aria-label="Periode berikutnya">›</button>';
    if (rep.periodOpen) {
      var cm = rep.calMonth || R.monthStart(repRange().to, -1);
      period += '<div class="popover period-pop"><div class="preset-list">' + R.PRESETS.map(function (p) {
        return '<button type="button" data-action="rep-preset" data-p="' + p + '"' + (R.matchPreset(repRange(), today()) === p ? ' class="on"' : '') + '>' + R.PRESET_LABEL[p] + '</button>';
      }).join('') + '</div><div class="cal"><div class="cal-nav"><button type="button" class="icon-btn" data-action="rep-cal" data-dir="-1" aria-label="Bulan sebelumnya">‹</button>' +
        '<span class="muted small">' + (rep.calPick ? 'Pilih tanggal akhir' : 'Klik tanggal awal, lalu tanggal akhir') + '</span>' +
        '<button type="button" class="icon-btn" data-action="rep-cal" data-dir="1" aria-label="Bulan berikutnya">›</button></div>' +
        '<div class="cal-months">' + calendarMonthHtml(cm) + calendarMonthHtml(R.monthStart(cm, 1)) + '</div></div></div>';
    }
    period += '</div>';
    var sel = rep.pending || rep.clientIds;
    var cLabel = rep.clientIds.length ? 'Klien (' + rep.clientIds.length + ')' : 'Klien: semua';
    var clientF = '<div class="pop-wrap"><button type="button" class="btn" data-action="rep-client-toggle" data-popover-toggle>' + esc(cLabel) + ' ▾</button>';
    if (rep.clientOpen) {
      clientF += '<div class="popover client-pop"><div class="pop-actions"><a href="#" data-action="rep-client-all">Pilih semua</a><a href="#" data-action="rep-client-none">Kosongkan</a></div>' +
        sortedClients().map(function (c) {
          return '<label class="pop-check"><input type="checkbox" data-change="rep-client" value="' + c.id + '"' + (sel.indexOf(c.id) >= 0 ? ' checked' : '') + '>' +
            '<span class="dot" style="background:' + clientColor(c.id) + '"></span>' + esc(c.name) + '</label>';
        }).join('') + '<p class="muted small" style="margin:8px 0 0">Tidak ada yang dicentang = semua klien. Tekan "Terapkan filter".</p></div>';
    }
    clientF += '</div>';
    var dirty = rep.pending && rep.pending.slice().sort().join() !== rep.clientIds.slice().sort().join();
    return '<div class="rep-toolbar">' +
      '<div class="seg-tabs">' + REP_TABS.map(function (t) { return '<a href="#laporan/' + t[0] + '"' + (rep.tab === t[0] ? ' class="on"' : '') + '>' + t[1] + '</a>'; }).join('') + '</div>' +
      '<div class="rep-period">' + period + '</div></div>' +
      '<div class="rep-filter"><span class="label">Filter</span>' + clientF +
      '<button type="button" class="btn primary" data-action="rep-apply" data-popover-toggle>Terapkan filter</button>' +
      (dirty ? '<span class="muted small">Pilihan klien belum diterapkan</span>' : '') + '</div>';
  }

  function repTotalsHtml(sum) {
    var selCount = Object.keys(rep.selected).filter(function (k) { return rep.selected[k]; }).length;
    return '<div class="rep-totals"><div class="rep-tot-text">Total jam <b>' + dur(sum.totals.seconds) + '</b>' +
      '<span class="sep"></span>Jumlah <b>' + amountText(sum.totals.amount) + '</b>' +
      (selCount ? '<span class="sep"></span><span class="pill info">' + selCount + ' dipilih</span>' : '') + '</div>' +
      '<div class="rep-tot-actions"><button type="button" class="btn primary small" data-action="rep-invoice">Buat invoice</button>' +
      '<button type="button" class="btn small" data-action="rep-print" title="Cetak timesheet">Cetak</button>' +
      '<div class="pop-wrap"><button type="button" class="btn small" data-action="rep-export-toggle" data-popover-toggle>Ekspor ▾</button>' +
      (rep.exportOpen ? '<div class="popover export-pop"><button type="button" data-action="rep-export-pdf">PDF</button><button type="button" data-action="rep-export-xlsx">Excel (.xlsx)</button></div>' : '') +
      '</div></div></div>';
  }

  views.laporan = function (tab) {
    if (tab && REP_TABS.some(function (t) { return t[0] === tab; })) rep.tab = tab;
    var h = '<h1>Laporan</h1>' + repToolbarHtml();
    if (rep.tab === 'biaya') {
      h += repExpenseHtml();
    } else {
      var entries = repEntries();
      var sum = R.summarize(state, entries);
      h += '<div class="card rep-card">' + repTotalsHtml(sum);
      if (!entries.length) h += '<p class="empty">Tidak ada catatan jam di periode dan filter ini.</p>';
      else if (rep.tab === 'ringkasan') h += repSummaryHtml(sum);
      else if (rep.tab === 'mingguan') h += repWeeklyHtml(entries);
      else h += repDetailedHtml(entries);
      h += '</div>';
    }
    if (rep.pick) h += repPickHtml();
    view.innerHTML = h;
  };

  function repSummaryHtml(sum) {
    var max = sum.rows.reduce(function (m, r) { return Math.max(m, r.seconds); }, 1);
    return '<div class="table-wrap"><table class="t"><thead><tr><th>Klien</th><th class="num">Entri</th><th style="width:30%"></th><th class="num">Durasi</th><th class="num">Jumlah</th></tr></thead><tbody>' +
      sum.rows.map(function (r) {
        return '<tr><td>' + clientTag(r.clientId) + '</td><td class="num">' + r.count + '</td>' +
          '<td><span class="bar" style="width:' + Math.max(2, Math.round(r.seconds / max * 100)) + '%;background:' + clientColor(r.clientId) + '"></span></td>' +
          '<td class="num"><b>' + dur(r.seconds) + '</b></td><td class="num">' + money(r.amount, r.currency) + '</td></tr>';
      }).join('') +
      '<tr class="tot"><td>Total</td><td class="num">' + sum.rows.reduce(function (s, r) { return s + r.count; }, 0) + '</td><td></td><td class="num"><b>' + dur(sum.totals.seconds) + '</b></td><td class="num"><b>' + amountText(sum.totals.amount) + '</b></td></tr>' +
      '</tbody></table></div><p class="muted small">Jumlah per klien = total detik × rate, dibulatkan sekali (sama seperti fee jasa di invoice). Total dipisah per mata uang.</p>';
  }

  function repDetailedHtml(entries) {
    var open = entries.filter(function (e) { return !e.invoiceId; });
    var allSel = open.length && open.every(function (e) { return rep.selected[e.id]; });
    return '<div class="table-wrap"><table class="t rep-detail"><thead><tr>' +
      '<th style="width:28px"><input type="checkbox" data-change="rep-sel-all" aria-label="Pilih semua yang belum ditagih"' + (allSel ? ' checked' : '') + (open.length ? '' : ' disabled') + '></th>' +
      '<th>Entri</th><th class="num">Jumlah</th><th>Waktu</th><th class="num">Durasi</th></tr></thead><tbody>' +
      entries.map(function (e) {
        var inv = e.invoiceId ? invoiceById(e.invoiceId) : null;
        return '<tr' + (inv ? ' class="billed"' : '') + '><td><input type="checkbox" data-change="rep-sel" value="' + e.id + '"' +
          (inv ? ' disabled title="Sudah ditagih"' : (rep.selected[e.id] ? ' checked' : '')) + ' aria-label="Pilih entri"></td>' +
          '<td><div class="e-main"><span class="e-desc">' + esc(e.description) + '</span>' + clientTag(e.clientId) +
          (inv ? '<a class="pill ok" href="#invoice/' + inv.id + '" title="Sudah ditagih">✓ ' + esc(inv.number) + '</a>' : '') + '</div></td>' +
          '<td class="num">' + money(R.entryAmount(state, e), R.entryCurrency(state, e)) + '</td>' +
          '<td class="nowrap">' + timeRange(e) + '<div class="muted small">' + fmtDate(e.date) + '</div></td>' +
          '<td class="num"><b>' + dur(e.seconds) + '</b></td></tr>';
      }).join('') + '</tbody></table></div>' +
      '<p class="muted small">Centang entri lalu tekan Buat invoice. Kalau tidak ada yang dicentang, semua entri yang belum ditagih di hasil filter yang dipakai. Entri bertanda ✓ sudah ditagih dan tidak bisa dipilih. Jumlah per baris dibulatkan sendiri-sendiri; total dihitung dari total detik lalu dibulatkan sekali, jadi bisa berbeda Rp1.</p>';
  }

  function repWeeklyHtml(entries) {
    var weeks = R.weekly(state, entries, repFilter()).filter(function (w) { return w.total > 0; });
    if (!weeks.length) return '<p class="empty">Tidak ada data.</p>';
    return weeks.map(function (w) {
      return '<h2 class="week-title">' + fmtDate(w.days[0]) + ' – ' + fmtDate(w.days[6]) + '</h2><div class="table-wrap"><table class="t weekly"><thead><tr><th>Klien</th>' +
        w.days.map(function (d, i) { return '<th class="num' + (w.inRange[i] ? '' : ' out') + '">' + dayLabel(d) + '</th>'; }).join('') + '<th class="num">Total</th></tr></thead><tbody>' +
        w.rows.map(function (r) {
          return '<tr><td>' + clientTag(r.clientId) + '</td>' + r.perDay.map(function (s, i) {
            return '<td class="num' + (w.inRange[i] ? '' : ' out') + '">' + (s ? C.formatHM(s) : '<span class="muted">—</span>') + '</td>';
          }).join('') + '<td class="num"><b>' + C.formatHM(r.total) + '</b></td></tr>';
        }).join('') +
        '<tr class="tot"><td>Total</td>' + w.dayTotals.map(function (s, i) { return '<td class="num' + (w.inRange[i] ? '' : ' out') + '">' + (s ? C.formatHM(s) : '—') + '</td>'; }).join('') +
        '<td class="num"><b>' + C.formatHM(w.total) + '</b></td></tr></tbody></table></div>';
    }).join('') + '<p class="muted small">Jam ditampilkan dalam format jam:menit. Kolom abu-abu berada di luar periode yang dipilih.</p>';
  }

  function repExpenseHtml() {
    var r = R.expenseReport(state, repFilter());
    var curs = Object.keys(r.totals).sort();
    var tot = curs.map(function (c) { return money(r.totals[c].total, c); }).join(' · ') || money(0, 'IDR');
    var h = '<div class="card rep-card"><div class="rep-totals"><div class="rep-tot-text">Total biaya: <b>' + tot + '</b>' +
      curs.map(function (c) { return '<span class="sep"></span><span class="small">' + c + ': reimbursement ' + money(r.totals[c].reimburse, c) + ' · tools ' + money(r.totals[c].tools, c) + '</span>'; }).join('') + '</div></div>';
    if (!r.items.length) return h + '<p class="empty">Tidak ada biaya di periode dan filter ini.</p></div>';
    return h + '<div class="table-wrap"><table class="t"><thead><tr><th>Tanggal</th><th>Klien</th><th>Jenis</th><th>Deskripsi</th><th class="num">Jumlah</th><th>Status</th></tr></thead><tbody>' +
      r.items.map(function (x) {
        var inv = x.invoiceId ? invoiceById(x.invoiceId) : null;
        return '<tr><td class="nowrap">' + fmtDate(x.date) + '</td><td>' + clientTag(x.clientId) + '</td>' +
          '<td>' + (x.kind === 'tools' ? '<span class="pill info">Biaya tools</span>' : '<span class="pill ok">Reimbursement</span>') + '</td>' +
          '<td>' + esc(x.description) + '</td><td class="num">' + money(x.amount, R.entryCurrency(state, x)) + '</td>' +
          '<td>' + (inv ? '<a href="#invoice/' + inv.id + '">' + esc(inv.number) + '</a>' : '<span class="pill warn">Belum ditagih</span>') + '</td></tr>';
      }).join('') + '</tbody></table></div></div>';
  }

  function repPickHtml() {
    return '<div class="modal-back"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="pick-title"><h2 id="pick-title">Pilih klien untuk invoice</h2>' +
      '<p class="small">Satu invoice hanya untuk satu klien. Entri yang dipakai berasal dari ' + rep.pick.clients.length + ' klien:</p>' +
      rep.pick.clients.map(function (c) {
        return '<button type="button" class="pick-row" data-action="rep-pick" data-id="' + c.clientId + '">' + clientTag(c.clientId) +
          '<span class="muted small">' + c.count + ' entri · ' + dur(c.seconds) + '</span></button>';
      }).join('') + '<div class="actions"><button type="button" class="btn" data-action="rep-pick-cancel">Batal</button></div></div></div>';
  }

  // --- aksi toolbar ---
  actions['rep-period-toggle'] = function () { var o = !rep.periodOpen; closePopovers(); rep.periodOpen = o; rep.calMonth = R.monthStart(repRange().to, -1); render(); };
  actions['rep-preset'] = function (t) { setRange(R.presetRange(t.dataset.p, today()), R.PRESET_UNIT[t.dataset.p]); closePopovers(); render(); };
  actions['rep-shift'] = function (t) { setRange(R.shiftRange(repRange(), rep.unit, +t.dataset.dir), rep.unit); closePopovers(); render(); };
  actions['rep-cal'] = function (t) { rep.calMonth = R.monthStart(rep.calMonth || repRange().from, +t.dataset.dir); render(); };
  actions['rep-day'] = function (t) {
    var d = t.dataset.d;
    if (!rep.calPick) { rep.calPick = d; render(); return; }
    var a = rep.calPick < d ? rep.calPick : d, b = rep.calPick < d ? d : rep.calPick;
    setRange({ from: a, to: b }, 'custom'); closePopovers(); render();
  };
  actions['rep-client-toggle'] = function () {
    var o = !rep.clientOpen; var keep = rep.pending; closePopovers(); rep.clientOpen = o;
    rep.pending = keep || rep.clientIds.slice(); render();
  };
  changes['rep-client'] = function (t) {
    rep.pending = rep.pending || rep.clientIds.slice();
    if (t.checked) { if (rep.pending.indexOf(t.value) < 0) rep.pending.push(t.value); }
    else rep.pending = rep.pending.filter(function (id) { return id !== t.value; });
    render();
  };
  actions['rep-client-all'] = function () { rep.pending = state.clients.map(function (c) { return c.id; }); render(); };
  actions['rep-client-none'] = function () { rep.pending = []; render(); };
  actions['rep-apply'] = function () {
    if (rep.pending) rep.clientIds = rep.pending.slice();
    rep.selected = {}; closePopovers(); render(); toast('Filter diterapkan.');
  };
  changes['rep-sel'] = function (t) { rep.selected[t.value] = t.checked; render(); };
  changes['rep-sel-all'] = function (t) {
    repEntries().forEach(function (e) { if (!e.invoiceId) rep.selected[e.id] = t.checked; });
    render();
  };
  actions['rep-export-toggle'] = function () { var o = !rep.exportOpen; closePopovers(); rep.exportOpen = o; render(); };

  // Entri yang dipakai: yang dicentang (Detailed), atau semua hasil filter.
  function repChosenEntries() {
    var all = repEntries();
    var sel = rep.tab === 'rinci' ? all.filter(function (e) { return rep.selected[e.id]; }) : [];
    return { list: sel.length ? sel : all, fromSelection: sel.length > 0 };
  }

  // --- Create invoice ---
  actions['rep-invoice'] = function () {
    var ch = repChosenEntries();
    var cand = ch.list.filter(function (e) { return !e.invoiceId; });
    if (!cand.length) return toast(ch.fromSelection ? 'Entri yang dipilih sudah ditagih semua.' : 'Semua entri di hasil filter ini sudah ditagih.');
    var groups = {}, order = [];
    cand.forEach(function (e) {
      if (!groups[e.clientId]) { groups[e.clientId] = { clientId: e.clientId, ids: [], count: 0, seconds: 0 }; order.push(e.clientId); }
      groups[e.clientId].ids.push(e.id); groups[e.clientId].count++; groups[e.clientId].seconds += e.seconds;
    });
    if (order.length > 1) { rep.pick = { clients: order.map(function (id) { return groups[id]; }) }; render(); return; }
    startInvoiceFromEntries(order[0], groups[order[0]].ids);
  };
  actions['rep-pick'] = function (t) {
    var g = rep.pick.clients.filter(function (c) { return c.clientId === t.dataset.id; })[0];
    rep.pick = null;
    startInvoiceFromEntries(g.clientId, g.ids);
  };
  actions['rep-pick-cancel'] = function () { rep.pick = null; render(); };

  function startInvoiceFromEntries(clientId, ids) {
    var c = client(clientId);
    draft = newDraft();
    draft.clientId = clientId;
    draft.mode = c.taxMode;
    draft.fromReport = ids.length;
    var maxDate = state.entries.filter(function (e) { return ids.indexOf(e.id) >= 0; }).reduce(function (m, e) { return e.date > m ? e.date : m; }, draft.date);
    draft.date = maxDate;
    state.entries.forEach(function (e) {
      if (e.clientId === clientId && !e.invoiceId && ids.indexOf(e.id) < 0) draft.excludedEntries[e.id] = true;
    });
    rep.selected = {};
    location.hash = '#invoice';
    if (c.currency === 'USD') loadDraftRate();
    toast(ids.length + ' entri ' + c.name + ' dimasukkan ke form invoice.');
  }

  // --- Print & Export timesheet (terpisah dari invoice) ---
  function timesheetData() {
    var ch = repChosenEntries();
    var list = ch.list.slice().sort(function (a, b) {
      var na = clientName(a.clientId), nb = clientName(b.clientId);
      if (na !== nb) return na < nb ? -1 : 1;
      if (a.date !== b.date) return a.date < b.date ? -1 : 1;
      return (a.startTime || '') < (b.startTime || '') ? -1 : 1;
    });
    var groups = [], byId = {};
    list.forEach(function (e) {
      if (!byId[e.clientId]) { byId[e.clientId] = { clientId: e.clientId, entries: [] }; groups.push(byId[e.clientId]); }
      byId[e.clientId].entries.push(e);
    });
    groups.forEach(function (g) { g.sum = R.summarize(state, g.entries).rows[0]; });
    return { groups: groups, total: R.summarize(state, list).totals, range: repRange(), count: list.length };
  }
  function timesheetHtml(d) {
    var p = state.profile || {};
    var period = d.range.from === d.range.to ? fmtDateEn(d.range.from) : fmtDateEn(d.range.from) + ' – ' + fmtDateEn(d.range.to);
    return '<article class="paper">' +
      '<div class="row"><div>' + (p.logo ? '<img class="logo" src="' + esc(p.logo) + '" alt="Logo">' : '') + '<div class="from-name">' + esc(p.name || '') + '</div>' +
      (p.title ? '<div>' + esc(p.title) + '</div>' : '') + '</div><div style="text-align:right"><h1>TIMESHEET</h1><div class="detail">Period: ' + period + '</div></div></div>' +
      d.groups.map(function (g) {
        var cur = g.sum.currency;
        return '<h2 style="margin:26px 0 0;font-size:16px">' + esc(clientName(g.clientId)) + '</h2>' +
          '<table class="items" style="margin-top:8px"><thead><tr><th>Date</th><th>Work description</th><th class="num">Hours (h:mm)</th><th class="num">Amount (' + cur + ')</th></tr></thead><tbody>' +
          g.entries.map(function (e) {
            return '<tr><td style="white-space:nowrap">' + fmtDateEn(e.date) + '</td><td>' + esc(e.description) + '</td><td class="num">' + C.formatHM(e.seconds) + '</td><td class="num">' + numEn(R.entryAmount(state, e), cur) + '</td></tr>';
          }).join('') +
          '<tr class="total"><td colspan="2">Total</td><td class="num">' + C.formatHM(g.sum.seconds) + ' (' + C.formatDecimalHours(g.sum.seconds, 'en') + ')</td><td class="num">' + numEn(g.sum.amount, cur) + '</td></tr></tbody></table>';
      }).join('') +
      '<p class="detail" style="margin-top:16px">Amounts are hours × hourly rate before tax. Client totals are calculated from total time and rounded once. This timesheet is not an invoice.</p></article>';
  }
  function printTimesheet() {
    var d = timesheetData();
    if (!d.count) return toast('Tidak ada catatan jam untuk dicetak.');
    var box = document.getElementById('print-sheet');
    box.innerHTML = timesheetHtml(d);
    document.body.classList.add('print-sheet-mode');
    window.print();
  }
  window.addEventListener('afterprint', function () { document.body.classList.remove('print-sheet-mode'); });
  actions['rep-print'] = function () { printTimesheet(); };
  actions['rep-export-pdf'] = function () {
    closePopovers(); render();
    toast('Di jendela cetak, pilih "Save as PDF".');
    setTimeout(printTimesheet, 50);
  };
  actions['rep-export-xlsx'] = function () {
    closePopovers(); render();
    var d = timesheetData();
    if (!d.count) return toast('Tidak ada catatan jam untuk diekspor.');
    var x = R.excelRows(state, d.groups);
    var bytes = window.TKXlsx.build('Timesheet', x.rows, { boldRows: x.boldRows, freezeRows: 1, widths: [12, 28, 48, 8, 8, 12, 14, 16, 9, 18] });
    window.TKXlsx.download(bytes, 'timesheet-' + d.range.from + '_' + d.range.to + '.xlsx');
    toast('File Excel diunduh.');
  };

  // =====================================================================
  // 1. KLIEN
  // =====================================================================
  var editingClientId = null;
  function clientHasData(id) {
    return state.entries.some(function (e) { return e.clientId === id; }) ||
      state.expenses.some(function (x) { return x.clientId === id; }) ||
      state.invoices.some(function (i) { return i.clientId === id; });
  }
  views.klien = function () {
    var c = editingClientId ? client(editingClientId) : null;
    var locked = c && clientHasData(c.id);
    var cur = c ? c.currency : 'IDR';
    var rows = sortedClients().map(function (k) {
      return '<tr><td><b>' + esc(k.name) + '</b><div class="muted small">' + esc(k.email || '') + '</div></td>' +
        '<td>' + k.currency + '</td><td class="num">' + money(k.rate, k.currency) + '</td>' +
        '<td>' + MODE_LABEL[k.taxMode] + '</td><td class="num">' + (k.termsDays || 0) + ' hari</td>' +
        '<td class="num"><button class="btn small" data-action="client-edit" data-id="' + k.id + '">Ubah</button> ' +
        '<button class="btn small danger" data-action="client-delete" data-id="' + k.id + '">Hapus</button></td></tr>';
    }).join('');
    view.innerHTML =
      '<h1>Klien</h1><p class="lead">Nama, rate per jam, mata uang, mode pajak default, dan tenggat pembayaran setiap klien.</p>' +
      '<div class="card"><h2>' + (c ? 'Ubah klien' : 'Tambah klien') + '</h2>' +
      '<form data-form="client" autocomplete="off"><div class="grid">' +
      '<label class="f">Nama klien<input type="text" name="name" required value="' + esc(c ? c.name : '') + '"></label>' +
      '<label class="f">Email (opsional)<input type="email" name="email" value="' + esc(c ? c.email : '') + '"></label>' +
      '<label class="f">Mata uang<select name="currency" data-change="client-currency"' + (locked ? ' disabled title="Tidak bisa diubah karena klien sudah punya data"' : '') + '>' +
      '<option value="IDR"' + (cur === 'IDR' ? ' selected' : '') + '>IDR (Rupiah)</option><option value="USD"' + (cur === 'USD' ? ' selected' : '') + '>USD (Dolar AS)</option></select></label>' +
      '<label class="f"><span>Rate per jam (<span id="rate-cur">' + cur + '</span>)</span><input type="text" inputmode="decimal" name="rate" required placeholder="' + (cur === 'USD' ? '25,00' : '400.000') + '" value="' + (c ? moneyInput(c.rate, c.currency) : '') + '"></label>' +
      '<label class="f">Mode pajak default<select name="taxMode">' +
      ['gross_up', 'withheld', 'none'].map(function (m) { return '<option value="' + m + '"' + ((c ? c.taxMode : 'gross_up') === m ? ' selected' : '') + '>' + MODE_LABEL[m] + '</option>'; }).join('') +
      '</select></label>' +
      '<label class="f">Tenggat pembayaran (hari)<input type="number" min="0" max="365" step="1" name="termsDays" required value="' + (c ? c.termsDays : 14) + '"></label>' +
      '<label class="f wide">Alamat (untuk "Bill to" di invoice)<textarea name="address">' + esc(c ? c.address : '') + '</textarea></label>' +
      '</div>' + (locked ? '<p class="muted small">Mata uang tidak bisa diubah karena klien ini sudah punya jam, biaya, atau invoice.</p>' : '') +
      '<div class="actions"><button class="btn primary" type="submit">' + (c ? 'Simpan perubahan' : 'Tambah klien') + '</button>' +
      (c ? '<button class="btn" type="button" data-action="client-cancel">Batal</button>' : '') + '</div></form></div>' +
      '<div class="card"><h2>Daftar klien (' + state.clients.length + ')</h2><div class="table-wrap"><table class="t"><thead><tr>' +
      '<th>Nama</th><th>Mata uang</th><th class="num">Rate / jam</th><th>Mode pajak</th><th class="num">Tenggat</th><th></th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="6" class="empty">Belum ada klien.</td></tr>') + '</tbody></table></div>' +
      '<p class="muted small">Klien di luar negeri biasanya memakai mode "Tanpa pajak", karena mereka bukan pemotong PPh 21.</p></div>';
  };
  changes['client-currency'] = function (t) {
    document.getElementById('rate-cur').textContent = t.value;
    t.form.rate.placeholder = t.value === 'USD' ? '25,00' : '400.000';
  };
  forms.client = function (f) {
    var d = formData(f);
    var c = editingClientId ? client(editingClientId) : null;
    var cur = (c && clientHasData(c.id)) ? c.currency : d.currency;
    var rate = C.parseMoney(d.rate, cur);
    var terms = parseInt(d.termsDays, 10);
    if (!d.name) return fieldError(f.name, 'Nama klien wajib diisi.');
    if (!Number.isSafeInteger(rate) || rate <= 0) {
      return fieldError(f.rate, cur === 'USD' ? 'Rate harus angka lebih dari 0, contoh 25,00 (pakai koma untuk sen).' : 'Rate harus angka lebih dari 0, contoh 400.000.');
    }
    if (!Number.isSafeInteger(terms) || terms < 0) return fieldError(f.termsDays, 'Tenggat harus angka hari (0 atau lebih).');
    var data = { name: d.name, email: d.email, address: d.address, currency: cur, rate: rate, taxMode: d.taxMode, termsDays: terms };
    if (c) { Object.assign(c, data); toast('Klien diperbarui.'); }
    else { data.id = S.uid(); state.clients.push(data); toast('Klien ditambahkan.'); }
    editingClientId = null; persist(); render();
  };
  actions['client-edit'] = function (t) { editingClientId = t.dataset.id; render(); window.scrollTo(0, 0); };
  actions['client-cancel'] = function () { editingClientId = null; render(); };
  actions['client-delete'] = function (t) {
    var c = client(t.dataset.id);
    if (clientHasData(c.id)) return toast('Klien ini sudah punya jam, biaya, atau invoice, jadi tidak bisa dihapus.');
    confirmBox('Hapus klien', 'Hapus klien <b>' + esc(c.name) + '</b>?', function () {
      state.clients = state.clients.filter(function (k) { return k.id !== c.id; });
      persist(); render(); toast('Klien dihapus.');
    });
  };

  // =====================================================================
  // 2. CATAT JAM (timer + manual)
  // =====================================================================
  function timerClockText() { return dur(S.timerElapsedSeconds(state.timer)); }
  function renderTimerStrip() {
    var el = document.getElementById('timer-strip');
    if (!state.timer || current.tab === 'jam' || current.tab === 'invoice' && current.arg) { el.hidden = true; el.innerHTML = ''; return; }
    el.hidden = false;
    el.innerHTML = '<span>⏱ Timer berjalan: <b>' + esc(clientName(state.timer.clientId)) + '</b> · ' + esc(state.timer.description) + '</span>' +
      '<span class="clock js-clock">' + timerClockText() + '</span>' +
      '<button class="btn small primary" data-action="timer-stop">Stop &amp; simpan</button> <a class="btn small" href="#jam">Buka</a>';
  }
  setInterval(function () {
    if (!state.timer) return;
    var s = timerClockText();
    document.querySelectorAll('.js-clock').forEach(function (el) { el.textContent = s; });
  }, 1000);

  // Ikon garis sederhana (bukan ikon merek mana pun).
  var ICON = {
    timer: '<svg viewBox="0 0 24 24"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 1.5M9.5 2.5h5"/></svg>',
    list: '<svg viewBox="0 0 24 24"><path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/></svg>',
    play: '<svg viewBox="0 0 24 24"><path d="M7 4.5v15l12-7.5z"/></svg>',
    trash: '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/></svg>',
    close: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    cal: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>'
  };
  var DOT_COLORS = ['#e5484d', '#3e63dd', '#30a46c', '#f76b15', '#8e4ec6', '#12a594', '#d6409f', '#a18072'];
  function clientColor(id) {
    var h = 0; String(id).split('').forEach(function (ch) { h = (h * 31 + ch.charCodeAt(0)) >>> 0; });
    return DOT_COLORS[h % DOT_COLORS.length];
  }
  function clientTag(id) {
    return '<span class="e-client" style="color:' + clientColor(id) + '"><span class="dot" style="background:' + clientColor(id) + '"></span>' + esc(clientName(id)) + '</span>';
  }
  // Durasi dengan jam 2 digit, seperti 02:58:40.
  function dur(secs) { var s = C.formatDuration(secs); return s.length < 8 ? '0' + s : s; }
  var DAY_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
  function dayLabel(iso) { var p = iso.split('-'); return DAY_ID[new Date(+p[0], +p[1] - 1, +p[2]).getDay()] + ', ' + fmtDate(iso).replace(' ' + p[0], ''); }

  var trackerMode = 'timer'; // 'timer' atau 'manual'

  function trackerHtml() {
    if (state.timer) {
      return '<div class="tracker">' +
        '<div class="desc-static">' + esc(state.timer.description) + '</div>' +
        '<div class="seg">' + clientTag(state.timer.clientId) + '</div>' +
        '<div class="seg muted">Mulai ' + S.hhmm(new Date(state.timer.startedAt)) + '</div>' +
        '<div class="seg clock js-clock">' + dur(S.timerElapsedSeconds(state.timer)) + '</div>' +
        '<div class="seg"><button class="btn-track stop" type="button" data-action="timer-stop">STOP</button>' +
        '<button class="icon-btn danger" type="button" data-action="timer-cancel" title="Batalkan timer" aria-label="Batalkan timer">' + ICON.close + '</button></div></div>';
    }
    var toggle = '<div class="mode-toggle">' +
      '<button type="button" class="icon-btn' + (trackerMode === 'timer' ? ' on' : '') + '" data-action="mode-timer" title="Mode timer" aria-label="Mode timer">' + ICON.timer + '</button>' +
      '<button type="button" class="icon-btn' + (trackerMode === 'manual' ? ' on' : '') + '" data-action="mode-manual" title="Mode manual (isi jam mulai & selesai)" aria-label="Mode manual">' + ICON.list + '</button></div>';
    var desc = '<input class="desc" type="text" name="description" required placeholder="Sedang mengerjakan apa?" aria-label="Deskripsi pekerjaan" data-err="Isi dulu sedang mengerjakan apa.">';
    var cli = '<div class="seg"><select name="clientId" required aria-label="Klien">' + clientOptions('', 'Pilih klien') + '</select></div>';
    if (trackerMode === 'timer') {
      return '<form class="tracker" data-form="timer-start" autocomplete="off">' + desc + cli +
        '<div class="seg clock">00:00:00</div>' +
        '<div class="seg"><button class="btn-track" type="submit">START</button></div>' + toggle + '</form>';
    }
    var now = S.hhmm(new Date());
    return '<form class="tracker" data-form="entry" autocomplete="off">' + desc + cli +
      '<div class="seg">' + timeInput('start', now, 'Jam mulai') + ' – ' + timeInput('end', now, 'Jam selesai') + '</div>' +
      '<div class="seg">' + dateInput({ name: 'date', value: today(), required: true, label: 'Tanggal' }) + '</div>' +
      '<div class="seg clock" id="manual-dur">00:00:00</div>' +
      '<div class="seg"><button class="btn-track" type="submit">TAMBAH</button></div>' + toggle + '</form>';
  }

  // "23:30 – 01:15 +1" (tanda +1 = selesai keesokan harinya).
  function timeRange(e) {
    if (!e.startTime) return '—';
    return esc(e.startTime) + ' – ' + esc(e.endTime) + (e.endTime < e.startTime ? '<sup class="plus1" title="Selesai keesokan harinya (lewat tengah malam)">+1</sup>' : '');
  }
  function entryRowHtml(e) {
    var inv = e.invoiceId ? invoiceById(e.invoiceId) : null;
    return '<div class="entry-row">' +
      '<div class="e-main"><span class="e-desc">' + esc(e.description) + '</span>' + clientTag(e.clientId) + '</div>' +
      '<div class="e-status">' + (inv ? '<a class="pill ok" href="#invoice/' + inv.id + '">' + esc(inv.number) + '</a>' : '<span class="pill warn">Belum ditagih</span>') + '</div>' +
      '<div class="e-time">' + timeRange(e) + '</div>' +
      '<div class="e-dur">' + dur(e.seconds) + '</div>' +
      '<div class="e-act"><button class="icon-btn" data-action="entry-continue" data-id="' + e.id + '" title="Lanjutkan timer dengan pekerjaan ini" aria-label="Lanjutkan timer">' + ICON.play + '</button>' +
      (inv ? '' : '<button class="icon-btn danger" data-action="entry-delete" data-id="' + e.id + '" title="Hapus" aria-label="Hapus">' + ICON.trash + '</button>') + '</div></div>';
  }

  views.jam = function () {
    var weeks = {};
    state.entries.forEach(function (e) {
      var w = S.weekStartISO(e.date);
      (weeks[w] = weeks[w] || {})[e.date] = (weeks[w][e.date] || []).concat([e]);
    });
    var thisWeek = S.weekStartISO(today()), lastWeek = S.addDays(thisWeek, -7);
    var list = Object.keys(weeks).sort().reverse().map(function (w) {
      var days = weeks[w];
      var wTotal = 0;
      var daysHtml = Object.keys(days).sort().reverse().map(function (d) {
        var items = days[d].slice().sort(function (a, b) {
          return (b.startTime || '') < (a.startTime || '') ? -1 : (b.startTime || '') > (a.startTime || '') ? 1 : (b.createdAt || 0) - (a.createdAt || 0);
        });
        var dTotal = items.reduce(function (s, e) { return s + e.seconds; }, 0);
        wTotal += dTotal;
        return '<div class="day"><div class="day-head"><span>' + dayLabel(d) + '</span><span>Total: <b>' + dur(dTotal) + '</b></span></div>' +
          items.map(entryRowHtml).join('') + '</div>';
      }).join('');
      var label = w === thisWeek ? 'Minggu ini' : w === lastWeek ? 'Minggu lalu' : fmtDate(w).replace(/ \d{4}$/, '') + ' – ' + fmtDate(S.addDays(w, 6));
      return '<div class="week-head"><span>' + label + '</span><span>Total minggu: <b>' + dur(wTotal) + '</b></span></div>' + daysHtml;
    }).join('');
    view.innerHTML = '<h1 class="sr-only">Catat jam</h1>' + trackerHtml() +
      (list || '<p class="empty">Belum ada catatan jam. Isi "Sedang mengerjakan apa?", pilih klien, lalu tekan START.</p>') +
      '<p class="muted small">Waktu dicatat sampai detik dan tidak dibulatkan. Timer tetap berjalan walaupun halaman di-refresh atau ditutup, karena yang disimpan adalah waktu mulainya.</p>';
  };
  actions['mode-timer'] = function () { trackerMode = 'timer'; render(); };
  actions['mode-manual'] = function () { trackerMode = 'manual'; render(); };
  inputs['manual-dur'] = function (t) {
    if (t && t.classList) t.classList.remove('invalid');
    var f = view.querySelector('form[data-form="entry"]'), out = document.getElementById('manual-dur');
    if (!f || !out) return;
    var chk = S.checkManualTimes(f.start.value, f.end.value);
    out.classList.toggle('warn-text', chk.status === 'ask_midnight' || chk.long);
    out.title = chk.status === 'ask_midnight' ? 'Jam selesai lebih awal dari jam mulai: akan ditanya apakah lewat tengah malam' : chk.long ? 'Lebih dari 12 jam: akan diminta konfirmasi' : '';
    out.textContent = chk.status === 'invalid' ? '--:--:--' : dur(chk.seconds);
  };
  function markTimes(f, bad) {
    // bad = false -> bersihkan; bad = teks pesan -> kedua kolom jam merah, pesan di bawah kolom jam.
    clearFieldError(f.start); clearFieldError(f.end);
    if (!bad) return;
    f.start.classList.add('invalid');
    fieldError(f.end, bad);
    f.end.focus();
  }
  function startTimer(clientId, description) {
    state.timer = { clientId: clientId, description: description, startedAt: Date.now() };
  }
  function stopTimerToEntry() {
    var secs = S.timerElapsedSeconds(state.timer);
    var start = new Date(state.timer.startedAt);
    if (secs >= 1) {
      state.entries.push({
        id: S.uid(), clientId: state.timer.clientId, date: S.todayISO(start),
        startTime: S.hhmm(start), endTime: S.hhmm(new Date(state.timer.startedAt + secs * 1000)),
        description: state.timer.description, seconds: secs, invoiceId: null, source: 'timer', createdAt: Date.now()
      });
    }
    state.timer = null;
    return secs;
  }
  forms['timer-start'] = function (f) {
    var d = formData(f);
    if (!d.description) return fieldError(f.description, 'Isi dulu sedang mengerjakan apa.');
    if (!d.clientId) return fieldError(f.clientId, 'Pilih klien.');
    startTimer(d.clientId, d.description);
    persist(); render(); toast('Timer dimulai.');
  };
  actions['timer-stop'] = function () {
    if (!state.timer) return;
    if (S.timerElapsedSeconds(state.timer) < 1) return toast('Timer belum berjalan satu detik pun.');
    var secs = stopTimerToEntry();
    persist(); render(); toast('Waktu ' + dur(secs) + ' disimpan.');
  };
  actions['timer-cancel'] = function () {
    confirmBox('Batalkan timer', 'Batalkan timer? Waktu yang sudah berjalan <b>tidak</b> akan disimpan.', function () {
      state.timer = null; persist(); render(); toast('Timer dibatalkan.');
    }, 'Tidak');
  };
  actions['entry-continue'] = function (t) {
    var e = state.entries.filter(function (x) { return x.id === t.dataset.id; })[0];
    if (!e) return;
    var msg = 'Timer dimulai: ' + e.description;
    if (state.timer) { var secs = stopTimerToEntry(); msg = 'Timer sebelumnya disimpan (' + dur(secs) + '). ' + msg; }
    startTimer(e.clientId, e.description);
    persist();
    if (current.tab !== 'jam') location.hash = '#jam'; else render();
    window.scrollTo(0, 0);
    toast(msg);
  };
  // Simpan entri manual. Urutan pemeriksaan:
  // 1) jam harus format 24 jam, 2) selesai lebih awal dari mulai -> tanya "lewat tengah malam?",
  // 3) durasi > 12 jam -> minta konfirmasi. Kalau dijawab Tidak, tidak disimpan dan kolom jam ditandai merah.
  forms.entry = function (f) {
    var d = formData(f);
    markTimes(f, false);
    if (!d.description) return fieldError(f.description, 'Isi dulu sedang mengerjakan apa.');
    if (!d.clientId) return fieldError(f.clientId, 'Pilih klien.');
    if (!d.date) return fieldError(f.querySelector('.date-text'), 'Tanggal harus format dd/mm/yyyy, contoh 09/12/2026.');
    var chk = S.checkManualTimes(d.start, d.end);
    if (chk.status === 'invalid') {
      return fieldError(chk.start ? f.end : f.start, 'Jam harus format 24 jam, contoh 08:19 atau 23:30.');
    }
    f.start.value = chk.start; f.end.value = chk.end;
    if (chk.status === 'zero') return markTimes(f, 'Jam selesai harus berbeda dari jam mulai.');
    var span = chk.start + ' – ' + chk.end + (chk.crossesMidnight ? ' keesokan harinya' : '');
    var refuse = function () {
      markTimes(f, chk.crossesMidnight && !chk.long ? 'Jam selesai lebih awal dari jam mulai. Perbaiki jamnya.' : 'Tidak disimpan. Periksa jam mulai dan jam selesai.');
    };
    var save = function () {
      state.entries.push({ id: S.uid(), clientId: d.clientId, date: d.date, startTime: chk.start, endTime: chk.end, description: d.description, seconds: chk.seconds, invoiceId: null, source: 'manual', createdAt: Date.now() });
      persist(); render(); toast('Catatan jam ditambahkan (' + dur(chk.seconds) + ').');
    };
    var checkLong = function () {
      if (!chk.long) return save();
      ask({
        title: 'Durasi lebih dari 12 jam',
        html: '<p>Entri ini berdurasi <b>' + dur(chk.seconds) + '</b> (' + span + '). Apakah durasi ini benar?</p>',
        yes: 'Ya, simpan', no: 'Tidak', onYes: save, onNo: refuse
      });
    };
    if (chk.status === 'ask_midnight') {
      return ask({
        title: 'Periksa jam',
        html: '<p>Jam selesai lebih awal dari jam mulai. Apakah pekerjaan ini melewati tengah malam?</p>' +
          '<p class="muted small">Kalau Ya: ' + fmtDate(d.date) + ' jam ' + span + ', durasi ' + dur(chk.seconds) + '.</p>',
        yes: 'Ya', no: 'Tidak', onYes: checkLong, onNo: refuse
      });
    }
    checkLong();
  };
  actions['entry-delete'] = function (t) {
    var e = state.entries.filter(function (x) { return x.id === t.dataset.id; })[0];
    if (!e) return;
    confirmBox('Hapus catatan jam', 'Hapus catatan jam <b>' + esc(e.description) + '</b> (' + fmtDate(e.date) + ', ' + dur(e.seconds) + ')?', function () {
      state.entries = state.entries.filter(function (x) { return x.id !== e.id; });
      persist(); render(); toast('Catatan jam dihapus.');
    });
  };

  // =====================================================================
  // 3. BIAYA
  // =====================================================================
  views.biaya = function () {
    var list = state.expenses.slice().sort(byDateDesc);
    var rows = list.map(function (x) {
      var c = client(x.clientId), inv = x.invoiceId ? invoiceById(x.invoiceId) : null;
      return '<tr><td>' + fmtDate(x.date) + '</td><td>' + esc(clientName(x.clientId)) + '</td>' +
        '<td>' + (x.kind === 'tools' ? '<span class="pill info">Biaya tools</span>' : '<span class="pill ok">Reimbursement</span>') + '</td>' +
        '<td>' + esc(x.description) + '</td><td class="num">' + money(x.amount, c ? c.currency : 'IDR') + '</td>' +
        '<td>' + (inv ? '<a href="#invoice/' + inv.id + '">' + esc(inv.number) + '</a>' : '<span class="pill warn">Belum ditagih</span>') + '</td>' +
        '<td class="num">' + (inv ? '' : '<button class="btn small danger" data-action="expense-delete" data-id="' + x.id + '">Hapus</button>') + '</td></tr>';
    }).join('');
    view.innerHTML =
      '<h1>Biaya klien</h1><p class="lead">Catat biaya yang ditagihkan ke klien. Biaya ini otomatis masuk ke invoice bersama jam kerja, jadi tidak perlu ditagih terpisah. Dicatat dalam mata uang klien, tanpa konversi.</p>' +
      '<div class="card"><div class="grid">' +
      '<div class="note"><b>Reimbursement</b> (bensin, makan meeting): ditagih sesuai struk, tanpa markup, <b>tidak</b> kena PPh 21, dan tidak masuk pendapatan.</div>' +
      '<div class="note"><b>Biaya tools</b> (misalnya langganan Claude): masuk pendapatan dan <b>ikut</b> dihitung PPh 21.</div></div></div>' +
      '<div class="card"><h2>Tambah biaya</h2><form data-form="expense" autocomplete="off"><div class="grid">' +
      '<label class="f">Tanggal' + dateInput({ name: 'date', value: today(), required: true, label: 'Tanggal' }) + '</label>' +
      '<label class="f">Klien<select name="clientId" required data-change="expense-client">' + clientOptions('', 'Pilih klien…') + '</select></label>' +
      '<label class="f">Jenis<select name="kind"><option value="reimburse">Reimbursement (sesuai struk)</option><option value="tools">Biaya tools (kena PPh 21)</option></select></label>' +
      '<label class="f"><span>Jumlah (<span id="exp-cur">mata uang klien</span>)</span><input type="text" inputmode="decimal" name="amount" required></label>' +
      '<label class="f wide">Deskripsi (berbahasa Inggris, karena tampil di invoice)<input type="text" name="description" required placeholder="Fuel for client meeting (receipt)"></label>' +
      '</div><div class="actions"><button class="btn primary" type="submit">Tambah biaya</button></div></form></div>' +
      '<div class="card"><h2>Daftar biaya (' + list.length + ')</h2><div class="table-wrap"><table class="t"><thead><tr>' +
      '<th>Tanggal</th><th>Klien</th><th>Jenis</th><th>Deskripsi</th><th class="num">Jumlah</th><th>Status</th><th></th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="7" class="empty">Belum ada biaya.</td></tr>') + '</tbody></table></div></div>';
  };
  changes['expense-client'] = function (t) {
    var c = client(t.value);
    document.getElementById('exp-cur').textContent = c ? c.currency : 'mata uang klien';
    t.form.amount.placeholder = c && c.currency === 'USD' ? '12,50' : '135.000';
  };
  forms.expense = function (f) {
    var d = formData(f), c = client(d.clientId);
    if (!d.date) return fieldError(f.querySelector('.date-text'), 'Tanggal harus format dd/mm/yyyy, contoh 09/12/2026.');
    if (!c) return fieldError(f.clientId, 'Pilih klien.');
    if (!d.description) return fieldError(f.description, 'Deskripsi wajib diisi.');
    var amt = C.parseMoney(d.amount, c.currency);
    if (!Number.isSafeInteger(amt) || amt <= 0) {
      return fieldError(f.amount, c.currency === 'USD' ? 'Jumlah harus angka lebih dari 0, contoh 12,50 (pakai koma untuk sen).' : 'Jumlah harus angka lebih dari 0, contoh 135.000.');
    }
    state.expenses.push({ id: S.uid(), clientId: c.id, date: d.date, kind: d.kind, description: d.description, amount: amt, invoiceId: null, createdAt: Date.now() });
    persist(); render(); toast('Biaya ditambahkan.');
  };
  actions['expense-delete'] = function (t) {
    var x = state.expenses.filter(function (y) { return y.id === t.dataset.id; })[0];
    if (!x) return;
    var c = client(x.clientId);
    confirmBox('Hapus biaya', 'Hapus biaya <b>' + esc(x.description) + '</b> (' + money(x.amount, c ? c.currency : 'IDR') + ')?', function () {
      state.expenses = state.expenses.filter(function (y) { return y.id !== x.id; });
      persist(); render(); toast('Biaya dihapus.');
    });
  };

  // =====================================================================
  // 4 & 5. INVOICE + KURS BI
  // =====================================================================
  var draft = null;
  function newDraft() { return { clientId: '', date: today(), mode: 'gross_up', excludedEntries: {}, excludedExpenses: {}, fx: null }; }

  function fetchBIRate(date) {
    var url = RATE_API + (date <= today() ? '&date=' + date : '');
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error('Server kurs membalas ' + r.status);
      return r.json();
    }).then(function (j) {
      var rm = C.parseRate(Number(j.rate));
      if (!Number.isSafeInteger(rm) || rm <= 0) throw new Error('Kurs tidak terbaca');
      return { rateMilli: rm, rateDate: j.date, source: 'Bank Indonesia (Frankfurter API)' };
    });
  }
  function loadDraftRate() {
    if (!draft) return;
    var c = client(draft.clientId);
    if (!c || c.currency !== 'USD') { draft.fx = null; return; }
    var req = { clientId: draft.clientId, date: draft.date };
    draft.fx = { rateMilli: null, rateDate: '', source: '', status: 'loading', message: 'Mengambil kurs BI…' };
    render();
    fetchBIRate(draft.date).then(function (fx) {
      if (!draft || draft.clientId !== req.clientId || draft.date !== req.date) return;
      fx.status = 'ok';
      fx.message = fx.rateDate === draft.date ? '' :
        (draft.date > today() ? 'Tanggal invoice ada di masa depan, jadi dipakai kurs terbaru.' : 'Tanggal invoice jatuh di hari libur atau akhir pekan, jadi dipakai kurs hari kerja terakhir.');
      draft.fx = fx;
      if (current.tab === 'invoice' && !current.arg) render();
    }).catch(function (err) {
      if (!draft || draft.clientId !== req.clientId || draft.date !== req.date) return;
      draft.fx = { rateMilli: null, rateDate: draft.date, source: 'Manual (diisi pengguna)', status: 'error', message: 'Kurs BI gagal diambil (' + err.message + '). Isi kurs secara manual.' };
      if (current.tab === 'invoice' && !current.arg) render();
    });
  }
  function draftItems() {
    var entries = state.entries.filter(function (e) { return e.clientId === draft.clientId && !e.invoiceId && e.date <= draft.date; })
      .sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    var expenses = state.expenses.filter(function (x) { return x.clientId === draft.clientId && !x.invoiceId && x.date <= draft.date; })
      .sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    return {
      entries: entries, expenses: expenses,
      entryIds: entries.filter(function (e) { return !draft.excludedEntries[e.id]; }).map(function (e) { return e.id; }),
      expenseIds: expenses.filter(function (x) { return !draft.excludedExpenses[x.id]; }).map(function (x) { return x.id; })
    };
  }
  function draftCalc() {
    var c = client(draft.clientId); if (!c) return null;
    var it = draftItems();
    var secs = state.entries.filter(function (e) { return it.entryIds.indexOf(e.id) >= 0; }).reduce(function (s, e) { return s + e.seconds; }, 0);
    var tools = 0, reimb = 0;
    state.expenses.forEach(function (x) { if (it.expenseIds.indexOf(x.id) >= 0) { if (x.kind === 'tools') tools += x.amount; else reimb += x.amount; } });
    var r = C.computeInvoice({ fee: C.serviceFee(secs, c.rate), tools: tools, reimb: reimb, mode: draft.mode });
    r.seconds = secs; r.items = it;
    return r;
  }
  function calcSummaryHtml(r, cur, fx) {
    var rows = [
      ['Fee jasa (' + C.formatHM(r.seconds) + ' jam)', money(r.fee, cur)],
      ['Biaya tools', money(r.tools, cur)]
    ];
    if (r.mode === 'gross_up') rows.push(['Tambahan gross up', money(r.grossUpAmount, cur)]);
    rows.push(['<b>Bruto (dasar PPh 21)</b>', '<b>' + money(r.gross, cur) + '</b>']);
    rows.push(['Reimbursement (tanpa PPh 21)', money(r.reimb, cur)]);
    var h = '<table class="summary-table">' + rows.map(function (x) { return '<tr><td>' + x[0] + '</td><td>' + x[1] + '</td></tr>'; }).join('') +
      '<tr class="strong"><td>Total invoice</td><td>' + money(r.total, cur) + '</td></tr>' +
      '<tr><td>PPh 21 (2,5%)' + (r.mode === 'none' ? ' — tidak ada' : ' dipotong klien') + '</td><td>' + (r.pph ? '-' : '') + money(r.pph, cur) + '</td></tr>' +
      '<tr class="strong"><td>Harus ditransfer klien</td><td>' + money(r.transfer, cur) + '</td></tr>';
    if (cur === 'USD' && fx && fx.rateMilli) {
      h += '<tr><td class="muted">Setara rupiah (total invoice × kurs)</td><td class="muted">' + money(C.usdCentsToIdr(r.total, fx.rateMilli), 'IDR') + '</td></tr>';
    }
    return h + '</table>' + (r.mode === 'gross_up' ? '<p class="muted small">Cek: bruto − PPh 21 = ' + money(r.gross - r.pph, cur) + ' = fee jasa + biaya tools.</p>' : '');
  }

  views.invoice = function (id) {
    if (id) return renderInvoiceDoc(id);
    var html = '<h1>Invoice</h1><p class="lead">Invoice berbahasa Inggris dengan PPh 21 2,5%, timesheet, dan payment details. Bisa dicetak atau disimpan sebagai PDF.</p>';
    if (!draft) {
      html += '<div class="actions" style="margin:0 0 18px"><button class="btn primary" data-action="draft-new">+ Buat invoice baru</button></div>';
    } else {
      html += renderDraft();
    }
    var list = state.invoices.slice().sort(function (a, b) { return a.number < b.number ? 1 : -1; });
    var rows = list.map(function (inv) {
      var isVoid = S.isVoid(inv);
      // Tombol Batalkan hanya untuk invoice yang belum dibatalkan dan belum ada pembayarannya.
      var canVoid = !isVoid && !S.paymentFor(state, inv.id);
      return '<tr' + (isVoid ? ' class="void-row"' : '') + '><td class="nowrap"><a href="#invoice/' + inv.id + '"><b>' + esc(inv.number) + '</b></a></td><td class="client-cell">' + esc(inv.client.name) + '</td>' +
        '<td class="nowrap">' + fmtDate(inv.date) + '</td><td class="nowrap">' + fmtDate(inv.dueDate) + '</td><td>' + MODE_LABEL[inv.mode] + '</td>' +
        '<td class="num nowrap">' + money(inv.calc.total, inv.currency) + '</td><td class="num nowrap">' + money(inv.calc.transfer, inv.currency) + '</td>' +
        '<td class="status-cell">' + invoiceStatus(inv) + '</td><td class="num nowrap"><a class="btn small" href="#invoice/' + inv.id + '">Lihat</a> ' +
        (canVoid ? '<button class="btn small danger" data-action="invoice-void" data-id="' + inv.id + '">Batalkan</button>' : '') + '</td></tr>';
    }).join('');
    // Total hanya dari invoice yang tidak dibatalkan, dipisah per mata uang.
    var totals = {};
    list.forEach(function (inv) { if (!S.isVoid(inv)) totals[inv.currency] = (totals[inv.currency] || 0) + inv.calc.total; });
    var totalText = Object.keys(totals).sort().map(function (k) { return money(totals[k], k); }).join(' · ');
    html += '<div class="card"><h2>Daftar invoice (' + list.length + ')</h2><div class="table-wrap"><table class="t"><thead><tr>' +
      '<th>Nomor</th><th>Klien</th><th>Tanggal</th><th>Jatuh tempo</th><th>Pajak</th><th class="num">Total invoice</th><th class="num">Ditransfer</th><th>Status</th><th></th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="9" class="empty">Belum ada invoice.</td></tr>') + '</tbody>' +
      (totalText ? '<tfoot><tr class="strong"><td colspan="5">Total invoice (tanpa yang dibatalkan)</td><td class="num" colspan="2">' + totalText + '</td><td colspan="2"></td></tr></tfoot>' : '') +
      '</table></div>' +
      '<p class="muted small">Invoice yang belum dibayar bisa dibatalkan (dengan alasan). Invoice tetap tersimpan dengan status "Dibatalkan" dan tanda VOID, nomornya tidak dipakai ulang, dan jam serta biayanya bisa ditagih ulang. Invoice yang sudah ada pembayarannya harus dihapus pembayarannya dulu.</p></div>';
    view.innerHTML = html;
  };

  function renderDraft() {
    var c = client(draft.clientId);
    var h = '<div class="card"><h2>Buat invoice baru</h2><div class="grid">' +
      '<label class="f">Klien<select data-change="draft-client">' + clientOptions(draft.clientId, 'Pilih klien…') + '</select></label>' +
      '<label class="f">Tanggal invoice' + dateInput({ value: draft.date, hook: 'draft-date', required: true, label: 'Tanggal invoice' }) + '</label>' +
      '<label class="f">Mode pajak<select data-change="draft-mode">' +
      ['gross_up', 'withheld', 'none'].map(function (m) { return '<option value="' + m + '"' + (draft.mode === m ? ' selected' : '') + '>' + MODE_LABEL[m] + '</option>'; }).join('') +
      '</select></label>';
    if (c) h += '<div class="f small muted" style="align-self:end">Nomor: <b>' + C.nextInvoiceNumber(state.invoices.map(function (i) { return i.number; }), draft.date) + '</b><br>Jatuh tempo: ' + fmtDate(S.addDays(draft.date, c.termsDays)) + ' (' + c.termsDays + ' hari)</div>';
    h += '</div>';
    if (!c) return h + '<div class="actions"><button class="btn" data-action="draft-cancel">Batal</button></div></div>';

    var it = draftItems();
    if (draft.fromReport) h += '<p class="note small" style="margin-top:10px">Dari Laporan: ' + draft.fromReport + ' entri sudah dicentang. Jam lain milik klien ini yang belum ditagih tidak dicentang, tapi bisa ditambahkan. Biaya yang belum ditagih tetap tercentang otomatis seperti biasa.</p>';
    h += '<h2 style="margin-top:18px">Jam kerja yang ditagih</h2>';
    h += it.entries.length ? '<div class="check-list">' + it.entries.map(function (e) {
      return '<label><input type="checkbox" data-change="draft-entry" value="' + e.id + '"' + (draft.excludedEntries[e.id] ? '' : ' checked') + '>' +
        '<span>' + fmtDate(e.date) + ' · ' + esc(e.description) + '</span><span class="amt">' + C.formatHM(e.seconds) + '</span></label>';
    }).join('') + '</div>' : '<p class="muted">Tidak ada jam yang belum ditagih sampai tanggal invoice.</p>';
    h += '<h2 style="margin-top:18px">Biaya yang ditagih</h2>';
    h += it.expenses.length ? '<div class="check-list">' + it.expenses.map(function (x) {
      return '<label><input type="checkbox" data-change="draft-expense" value="' + x.id + '"' + (draft.excludedExpenses[x.id] ? '' : ' checked') + '>' +
        '<span>' + fmtDate(x.date) + ' · ' + (x.kind === 'tools' ? 'Biaya tools' : 'Reimbursement') + ' · ' + esc(x.description) + '</span><span class="amt">' + money(x.amount, c.currency) + '</span></label>';
    }).join('') + '</div>' : '<p class="muted">Tidak ada biaya yang belum ditagih.</p>';

    if (c.currency === 'USD') {
      var fx = draft.fx || {};
      h += '<h2 style="margin-top:18px">Kurs USD → IDR</h2><div class="grid">' +
        '<label class="f">Kurs (1 USD = … IDR)<input type="text" inputmode="decimal" data-input="draft-rate" value="' + (fx.rateMilli ? C.formatRate(fx.rateMilli, 'id') : '') + '" placeholder="18.155"' + (fx.status === 'loading' ? ' disabled' : '') + '></label>' +
        '<label class="f">Tanggal kurs' + dateInput({ value: fx.rateDate || '', hook: 'draft-rate-date', label: 'Tanggal kurs' }) + '</label>' +
        '<div class="f small muted" style="align-self:end">Sumber: <b id="fx-source">' + esc(fx.source || '-') + '</b><br>' +
        '<a href="#" data-action="draft-fetch-rate">Ambil ulang kurs BI</a></div></div>' +
        (fx.message ? '<p class="note ' + (fx.status === 'error' ? 'bad' : fx.status === 'ok' ? 'warn' : '') + ' small" style="margin-top:10px">' + esc(fx.message) + '</p>' : '') +
        '<p class="muted small">Kurs, tanggal kurs, dan sumbernya disimpan di invoice. Kalau kurs diubah manual, sumbernya otomatis tercatat sebagai "Manual". Untuk desimal, pakai koma (contoh: 18.375,5).</p>';
    }
    h += '<h2 style="margin-top:18px">Ringkasan</h2><div id="draft-preview">' + calcSummaryHtml(draftCalc(), c.currency, draft.fx) + '</div>' +
      '<div class="actions"><button class="btn primary" data-action="draft-create">Buat invoice</button><button class="btn" data-action="draft-cancel">Batal</button></div></div>';
    return h;
  }
  function refreshDraftPreview() {
    var el = document.getElementById('draft-preview'), c = client(draft.clientId);
    if (el && c) el.innerHTML = calcSummaryHtml(draftCalc(), c.currency, draft.fx);
  }
  actions['draft-new'] = function () { draft = newDraft(); render(); };
  actions['draft-cancel'] = function () { draft = null; render(); };
  changes['draft-client'] = function (t) {
    draft.clientId = t.value; draft.excludedEntries = {}; draft.excludedExpenses = {};
    var c = client(t.value);
    if (c) draft.mode = c.taxMode;
    if (c && c.currency === 'USD') loadDraftRate(); else { draft.fx = null; render(); }
  };
  changes['draft-date'] = function (t) {
    if (!t.value) return;
    draft.date = t.value;
    var c = client(draft.clientId);
    if (c && c.currency === 'USD') loadDraftRate(); else render();
  };
  changes['draft-mode'] = function (t) { draft.mode = t.value; refreshDraftPreview(); };
  changes['draft-entry'] = function (t) { draft.excludedEntries[t.value] = !t.checked; refreshDraftPreview(); };
  changes['draft-expense'] = function (t) { draft.excludedExpenses[t.value] = !t.checked; refreshDraftPreview(); };
  inputs['draft-rate'] = function (t) {
    var rm = C.parseRate(t.value);
    draft.fx = draft.fx || { rateDate: draft.date };
    draft.fx.rateMilli = Number.isSafeInteger(rm) && rm > 0 ? rm : null;
    draft.fx.source = 'Manual (diisi pengguna)';
    draft.fx.status = 'manual';
    var s = document.getElementById('fx-source'); if (s) s.textContent = draft.fx.source;
    refreshDraftPreview();
  };
  changes['draft-rate-date'] = function (t) {
    draft.fx = draft.fx || {};
    draft.fx.rateDate = t.value;
  };
  actions['draft-fetch-rate'] = function () { loadDraftRate(); };
  actions['draft-create'] = function () {
    var c = client(draft.clientId);
    var q = function (s) { return view.querySelector(s); };
    clearFieldErrors(view);
    if (!c) return fieldError(q('[data-change="draft-client"]'), 'Pilih klien.');
    var it = draftItems();
    if (!it.entryIds.length && !it.expenseIds.length) return toast('Pilih minimal satu jam kerja atau biaya.');
    var fx = null;
    if (c.currency === 'USD') {
      if (!draft.fx || !draft.fx.rateMilli) return fieldError(q('[data-input="draft-rate"]'), 'Kurs harus angka lebih dari 0, contoh 18.155 (pakai koma untuk desimal).');
      if (!draft.fx.rateDate) return fieldError(q('[data-date-hook="draft-rate-date"] .date-text'), 'Tanggal kurs harus format dd/mm/yyyy.');
      fx = { rateMilli: draft.fx.rateMilli, rateDate: draft.fx.rateDate, source: draft.fx.source };
    }
    try {
      var inv = S.buildInvoice(state, { clientId: c.id, date: draft.date, mode: draft.mode, entryIds: it.entryIds, expenseIds: it.expenseIds, fx: fx });
      S.commitInvoice(state, inv);
      persist(); draft = null;
      location.hash = '#invoice/' + inv.id;
      toast('Invoice ' + inv.number + ' dibuat.');
    } catch (err) { toast(err.message); }
  };
  actions['invoice-void'] = function (t) {
    var inv = invoiceById(t.dataset.id);
    if (!inv || S.isVoid(inv)) return;
    var pay = S.paymentFor(state, inv.id);
    if (pay) {
      return ask({
        title: 'Invoice tidak bisa dibatalkan',
        html: '<p>Invoice <b>' + esc(inv.number) + '</b> sudah punya catatan pembayaran (' + fmtDate(pay.date) + ', ' + money(pay.receivedIdr, 'IDR') + ').</p>' +
          '<p>Hapus pembayarannya dulu di menu <b>Pembayaran</b>, baru invoice bisa dibatalkan.</p>',
        yes: 'Tutup', no: null
      });
    }
    ask({
      title: 'Batalkan invoice',
      html: '<p>Batalkan invoice <b>' + esc(inv.number) + '</b> (' + esc(inv.client.name) + ', ' + money(inv.calc.total, inv.currency) + ')?</p>' +
        '<p class="muted small">Invoice tetap ada di daftar dengan status "Dibatalkan" dan tanda VOID. Nomornya tidak dipakai ulang. Jam kerja dan biayanya bisa ditagih ulang.</p>' +
        '<label class="f">Alasan pembatalan<input type="text" id="void-reason" maxlength="120" placeholder="contoh: salah tarif, diganti invoice baru" autocomplete="off"></label>',
      yes: 'Ya, batalkan', no: 'Tidak', focusSelector: '#void-reason',
      validate: function (root) {
        var el = root.querySelector('#void-reason');
        return el.value.trim() ? null : { el: el, msg: 'Alasan pembatalan wajib diisi.' };
      },
      onYes: function (values) {
        try { S.voidInvoice(state, inv.id, values['void-reason'], today()); }
        catch (err) { return toast(err.message); }
        persist(); render(); toast('Invoice ' + inv.number + ' dibatalkan.');
      }
    });
  };
  actions.print = function () { window.print(); };

  function renderInvoiceDoc(id) {
    var inv = invoiceById(id);
    if (!inv) { view.innerHTML = '<p>Invoice tidak ditemukan. <a href="#invoice">Kembali</a></p>'; return; }
    var pay = S.paymentFor(state, inv.id);
    var status = S.isVoid(inv) ? '<span class="pill void">Dibatalkan ' + fmtDate(inv.voidedAt) + '</span><span class="small">Alasan: ' + esc(inv.voidReason) + '</span>'
      : pay ? '<span class="pill ok">Lunas ' + fmtDate(pay.date) + '</span>' : '<a class="btn" href="#pembayaran/' + inv.id + '">Catat pembayaran</a>';
    view.innerHTML = '<div class="doc-toolbar"><a class="btn" href="#invoice">← Daftar invoice</a>' +
      '<button class="btn primary" data-action="print">Cetak / Simpan PDF</button>' + status +
      '<span class="muted small">Di jendela cetak, pilih "Save as PDF" untuk menyimpan sebagai PDF.</span></div>' +
      invoiceDocHtml(inv, state.profile || {});
  }

  function invoiceDocHtml(inv, p) {
    var cur = inv.currency, r = inv.calc;
    var tools = inv.expenses.filter(function (x) { return x.kind === 'tools'; });
    var reimb = inv.expenses.filter(function (x) { return x.kind !== 'tools'; });
    var line = function (desc, detail, amt, cls) {
      return '<tr' + (cls ? ' class="' + cls + '"' : '') + '><td>' + desc + (detail ? '<div class="detail">' + detail + '</div>' : '') + '</td><td class="num">' + amt + '</td></tr>';
    };
    var body = '';
    if (inv.totalSeconds > 0 || r.fee > 0) {
      body += line('Professional accounting services',
        C.formatDecimalHours(inv.totalSeconds, 'en') + ' hours (' + C.formatHM(inv.totalSeconds) + ') × ' + esc(moneyEn(inv.rate, cur)) + ' per hour · see attached timesheet',
        numEn(r.fee, cur));
    }
    tools.forEach(function (x) { body += line('Tools: ' + esc(x.description), fmtDateEn(x.date), numEn(x.amount, cur)); });
    if (inv.mode === 'gross_up') body += line('PPh 21 gross-up', 'Added so that the net amount after 2.5% PPh 21 withholding equals the fee and tools', numEn(r.grossUpAmount, cur));
    body += line(inv.mode === 'none' ? 'Subtotal' : 'Gross amount subject to PPh 21', '', numEn(r.gross, cur), 'sub');
    reimb.forEach(function (x) { body += line('Reimbursement: ' + esc(x.description), fmtDateEn(x.date) + ' · at cost per receipt · not subject to PPh 21', numEn(x.amount, cur)); });
    body += line('Total invoice', '', numEn(r.total, cur), 'total');
    if (r.pph > 0) body += line('Less: PPh 21 withheld by client', '2.5% × ' + esc(moneyEn(r.gross, cur)), '(' + numEn(r.pph, cur) + ')');
    body += line('Amount to transfer', '', esc(moneyEn(r.transfer, cur)), 'due');

    var taxNote;
    if (inv.mode === 'gross_up') taxNote = 'PPh 21 (2.5%) has been grossed up: after the client withholds PPh 21 of ' + moneyEn(r.pph, cur) + ', the net amount equals the agreed fee and tools cost. Please send the PPh 21 withholding slip (bukti potong).';
    else if (inv.mode === 'withheld') taxNote = 'The client withholds PPh 21 of 2.5% (' + moneyEn(r.pph, cur) + ') from this invoice. Please send the PPh 21 withholding slip (bukti potong).';
    else taxNote = 'No PPh 21 withholding applies to this invoice.';
    if (reimb.length) taxNote += ' Reimbursements are charged at cost based on receipts and are not subject to PPh 21.';

    var fxNote = '';
    if (cur === 'USD' && inv.fx) {
      fxNote = '<p class="detail" style="margin-top:6px">Exchange rate reference: USD 1 = IDR ' + C.formatRate(inv.fx.rateMilli, 'en') +
        ' (' + esc(inv.fx.source) + ', rate date ' + fmtDateEn(inv.fx.rateDate) + '). IDR equivalent of total invoice: ' +
        moneyEn(C.usdCentsToIdr(r.total, inv.fx.rateMilli), 'IDR') + '.</p>';
    }

    var kv = function (k, v) { return v ? '<div class="kv"><span class="detail">' + k + '</span><b>' + esc(v) + '</b></div>' : ''; };
    var payBox = '<div class="box"><h3>Payment details</h3><div class="pay-grid">' +
      '<div><div class="label">' + (cur === 'USD' ? 'Bank transfer (IDR account)' : 'Bank transfer') + '</div>' + kv('Bank', p.bankName) + kv('Account number', p.bankAccount) + kv('Account name', p.bankHolder) + '</div>';
    if (cur === 'USD') {
      payBox += '<div><div class="label">International wire (SWIFT)</div>' + kv('SWIFT code', p.swiftCode) + kv('Bank address', p.bankAddress) + kv('Beneficiary account', p.bankAccount) + '</div>' +
        '<div><div class="label">Wise</div>' + kv('Account / email', p.wise) + '</div>' +
        '<div><div class="label">PayPal</div>' + kv('Email', p.paypal) + '</div>';
    }
    payBox += '</div><div class="ref">Please include invoice number ' + esc(inv.number) + ' in your transfer reference / description.</div></div>';

    var from = (p.logo ? '<img class="logo" src="' + esc(p.logo) + '" alt="Logo">' : '') +
      '<div class="from-name">' + esc(p.name || '') + '</div>' + (p.title ? '<div>' + esc(p.title) + '</div>' : '') +
      '<div style="white-space:pre-line">' + esc(p.address || '') + '</div>' +
      (p.email ? '<div>' + esc(p.email) + '</div>' : '') + (p.phone ? '<div>' + esc(p.phone) + '</div>' : '') +
      (p.npwp ? '<div>NPWP: ' + esc(p.npwp) + '</div>' : '');

    var sheetRows = inv.entries.map(function (e) {
      return '<tr><td style="white-space:nowrap">' + fmtDateEn(e.date) + '</td><td>' + esc(e.description) + '</td><td class="num">' + C.formatHM(e.seconds) + '</td></tr>';
    }).join('');
    var period = inv.entries.length ? fmtDateEn(inv.entries[0].date) + ' – ' + fmtDateEn(inv.entries[inv.entries.length - 1].date) : '-';
    var timesheet = inv.entries.length ? '<div class="page-break"><div class="row"><div><h2 style="margin:0">Timesheet</h2><div class="detail">Attachment to invoice ' + esc(inv.number) + '</div></div>' +
      '<div style="text-align:right"><b>' + esc(inv.client.name) + '</b><div class="detail">Period: ' + period + '</div></div></div>' +
      '<table class="items"><thead><tr><th>Date</th><th>Work description</th><th class="num">Hours (h:mm)</th></tr></thead><tbody>' + sheetRows +
      '<tr class="total"><td colspan="2">Total hours</td><td class="num">' + C.formatHM(inv.totalSeconds) + ' (' + C.formatDecimalHours(inv.totalSeconds, 'en') + ')</td></tr></tbody></table></div>' : '';

    var voidMark = S.isVoid(inv) ? '<div class="void-stamp" aria-hidden="true">VOID</div>' +
      '<p class="void-note">VOID — this invoice was cancelled on ' + fmtDateEn(inv.voidedAt) + '. Reason: ' + esc(inv.voidReason) + '. Do not pay this invoice.</p>' : '';
    return '<article class="paper' + (S.isVoid(inv) ? ' is-void' : '') + '">' + voidMark +
      '<div class="row"><div>' + from + '</div><div style="text-align:right"><h1>INVOICE</h1>' +
      '<table class="meta" style="margin-left:auto;margin-top:8px"><tr><td>Invoice no.</td><td><b>' + esc(inv.number) + '</b></td></tr>' +
      '<tr><td>Invoice date</td><td>' + fmtDateEn(inv.date) + '</td></tr><tr><td>Due date</td><td>' + fmtDateEn(inv.dueDate) + '</td></tr>' +
      '<tr><td>Terms</td><td>' + inv.termsDays + ' days</td></tr><tr><td>Currency</td><td>' + cur + '</td></tr></table></div></div>' +
      '<div class="bill-to" style="margin-top:22px"><div class="label">Bill to</div><b>' + esc(inv.client.name) + '</b>' +
      (inv.client.address ? '<div style="white-space:pre-line">' + esc(inv.client.address) + '</div>' : '') +
      (inv.client.email ? '<div>' + esc(inv.client.email) + '</div>' : '') + '</div>' +
      '<table class="items"><thead><tr><th>Description</th><th class="num">Amount (' + cur + ')</th></tr></thead><tbody>' + body + '</tbody></table>' +
      '<p class="detail tax-note" style="margin-top:12px">' + esc(taxNote) + '</p>' + fxNote + payBox + timesheet + '</article>';
  }

  // =====================================================================
  // 6. PEMBAYARAN
  // =====================================================================
  function unpaidInvoices() { return S.unpaidInvoices(state); }
  function defaultPph(inv) { return inv.currency === 'USD' ? C.usdCentsToIdr(inv.calc.pph, inv.fx.rateMilli) : inv.calc.pph; }

  views.pembayaran = function (invId) {
    var unpaid = unpaidInvoices();
    var sel = unpaid.filter(function (i) { return i.id === invId; })[0] || null;
    var form = '<div class="card"><h2>Catat pembayaran</h2>';
    if (!unpaid.length) form += '<p class="muted">Semua invoice sudah lunas.</p>';
    else {
      form += '<form data-form="payment" autocomplete="off"><div class="grid">' +
        '<label class="f wide">Invoice<select name="invoiceId" data-change="pay-inv" required><option value="">Pilih invoice…</option>' +
        unpaid.map(function (i) { return '<option value="' + i.id + '"' + (sel && sel.id === i.id ? ' selected' : '') + '>' + esc(i.number + ' · ' + i.client.name + ' · ditransfer ' + money(i.calc.transfer, i.currency)) + '</option>'; }).join('') +
        '</select></label>';
      if (sel) {
        form += '<label class="f">Tanggal diterima' + dateInput({ name: 'date', value: today(), required: true, label: 'Tanggal diterima' }) + '</label>' +
          '<label class="f">Jumlah diterima di rekening (Rp)<input type="text" inputmode="numeric" name="receivedIdr" required data-input="pay-calc" value="' + (sel.currency === 'IDR' ? moneyInput(sel.calc.transfer, 'IDR') : '') + '" placeholder="18.040.000"></label>' +
          '<label class="f">PPh 21 dipotong klien (Rp, sesuai bukti potong)<input type="text" inputmode="numeric" name="pphIdr" data-input="pay-calc" value="' + moneyInput(defaultPph(sel), 'IDR') + '"></label>' +
          '<label class="f">Status bukti potong<select name="slipStatus">' +
          ['pending', 'received', 'na'].map(function (s) { return '<option value="' + s + '"' + ((sel.calc.pph ? 'pending' : 'na') === s ? ' selected' : '') + '>' + SLIP_LABEL[s] + '</option>'; }).join('') + '</select></label>' +
          '</div><div class="note small" style="margin-top:12px">' +
          'Harus ditransfer: <b>' + money(sel.calc.transfer, sel.currency) + '</b> · PPh 21 di invoice: <b>' + money(sel.calc.pph, sel.currency) + '</b>' +
          (sel.currency === 'USD' ? '<br>Total invoice ' + money(sel.calc.total, 'USD') + ' × kurs ' + C.formatRate(sel.fx.rateMilli, 'id') + ' = tercatat <b>' + money(C.usdCentsToIdr(sel.calc.total, sel.fx.rateMilli), 'IDR') + '</b>' +
            (sel.calc.pph ? '<br>PPh 21 di kolom atas adalah perkiraan (PPh USD × kurs invoice). Ganti dengan angka rupiah di bukti potong.' : '') +
            '<div id="pay-fx" style="margin-top:6px"></div>' : '') +
          '</div><div class="actions"><button class="btn primary" type="submit">Simpan pembayaran</button></div>';
      } else form += '</div>';
      form += '</form>';
    }
    form += '</div>';

    var pays = state.payments.slice().sort(byDateDesc);
    var rows = pays.map(function (p) {
      var inv = invoiceById(p.invoiceId);
      if (!inv) return '';
      var fx = p.fxDiffIdr == null ? '<span class="muted">—</span>' :
        '<span class="' + (p.fxDiffIdr >= 0 ? 'pos' : 'neg') + '">' + (p.fxDiffIdr >= 0 ? 'Laba ' : 'Rugi ') + money(Math.abs(p.fxDiffIdr), 'IDR') + '</span>' +
        '<div class="muted small">tercatat ' + money(p.fxBookedIdr, 'IDR') + '</div>';
      return '<tr><td><a href="#invoice/' + inv.id + '">' + esc(inv.number) + '</a><div class="muted small">' + esc(inv.client.name) + '</div></td>' +
        '<td>' + fmtDate(p.date) + '</td><td class="num">' + money(p.receivedIdr, 'IDR') + '</td><td class="num">' + money(p.pphIdr, 'IDR') + '</td>' +
        '<td><select data-change="slip" data-id="' + p.id + '">' + ['pending', 'received', 'na'].map(function (s) {
          return '<option value="' + s + '"' + (p.slipStatus === s ? ' selected' : '') + '>' + SLIP_LABEL[s] + '</option>';
        }).join('') + '</select></td><td class="num">' + fx + '</td>' +
        '<td>' + (p.source === 'bca' ? '<span class="pill info">CSV BCA</span>' : 'Manual') + '</td>' +
        '<td class="num"><button class="btn small danger" data-action="payment-delete" data-id="' + p.id + '">Hapus</button></td></tr>';
    }).join('');
    var totalFx = pays.reduce(function (s, p) { return s + (p.fxDiffIdr || 0); }, 0);
    view.innerHTML = '<h1>Pembayaran</h1><p class="lead">Catat uang yang masuk, PPh 21 yang dipotong klien, status bukti potong, dan selisih kurs untuk klien USD.</p>' +
      form + '<div class="card"><h2>Pembayaran tercatat (' + pays.length + ')</h2><div class="table-wrap"><table class="t"><thead><tr>' +
      '<th>Invoice</th><th>Tanggal</th><th class="num">Diterima</th><th class="num">PPh 21 dipotong</th><th>Bukti potong</th><th class="num">Selisih kurs</th><th>Sumber</th><th></th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="8" class="empty">Belum ada pembayaran.</td></tr>') + '</tbody></table></div>' +
      (pays.some(function (p) { return p.fxDiffIdr != null; }) ? '<p class="small">Total selisih kurs: <span class="' + (totalFx >= 0 ? 'pos' : 'neg') + '">' + (totalFx >= 0 ? 'Laba ' : 'Rugi ') + money(Math.abs(totalFx), 'IDR') + '</span></p>' : '') +
      '<p class="muted small">Selisih kurs = (rupiah diterima + PPh 21 menurut bukti potong) − (total invoice USD × kurs invoice).</p></div>';
    if (sel) inputs['pay-calc']();
  };
  changes['pay-inv'] = function (t) { location.hash = t.value ? '#pembayaran/' + t.value : '#pembayaran'; };
  inputs['pay-calc'] = function () {
    var f = view.querySelector('form[data-form="payment"]'); var out = document.getElementById('pay-fx');
    if (!f || !out) return;
    var inv = invoiceById(f.invoiceId.value);
    var rec = C.parseMoney(f.receivedIdr.value, 'IDR'), pph = C.parseMoney(f.pphIdr.value || '0', 'IDR');
    if (!inv || !Number.isSafeInteger(rec) || !Number.isSafeInteger(pph)) { out.innerHTML = ''; return; }
    var d = C.fxDifference(inv.calc.total, inv.fx.rateMilli, rec, pph).diff;
    out.innerHTML = 'Selisih kurs: <span class="' + (d >= 0 ? 'pos' : 'neg') + '">' + (d >= 0 ? 'Laba ' : 'Rugi ') + money(Math.abs(d), 'IDR') + '</span>';
  };
  forms.payment = function (f) {
    var d = formData(f);
    var rec = C.parseMoney(d.receivedIdr, 'IDR'), pph = C.parseMoney(d.pphIdr || '0', 'IDR');
    if (!d.invoiceId) return fieldError(f.invoiceId, 'Pilih invoice.');
    if (!d.date) return fieldError(f.querySelector('.date-text'), 'Tanggal harus format dd/mm/yyyy, contoh 09/12/2026.');
    if (!Number.isSafeInteger(rec) || rec <= 0) return fieldError(f.receivedIdr, 'Jumlah diterima harus angka rupiah lebih dari 0, contoh 18.040.000.');
    if (!Number.isSafeInteger(pph) || pph < 0) return fieldError(f.pphIdr, 'PPh 21 harus angka rupiah (0 atau lebih), contoh 254.539.');
    var pay;
    try { pay = S.buildPayment(state, { invoiceId: d.invoiceId, date: d.date, receivedIdr: rec, pphIdr: pph, slipStatus: d.slipStatus, source: 'manual' }); }
    catch (err) { return fieldError(f.invoiceId, err.message); }
    state.payments.push(pay); persist();
    toast('Pembayaran dicatat.');
    location.hash = '#pembayaran';
    render();
  };
  changes.slip = function (t) {
    state.payments.forEach(function (p) { if (p.id === t.dataset.id) p.slipStatus = t.value; });
    persist(); toast('Status bukti potong diperbarui.');
  };
  actions['payment-delete'] = function (t) {
    var p = state.payments.filter(function (y) { return y.id === t.dataset.id; })[0];
    if (!p) return;
    var inv = invoiceById(p.invoiceId);
    confirmBox('Hapus pembayaran', 'Hapus catatan pembayaran' + (inv ? ' <b>' + esc(inv.number) + '</b>' : '') + ' (' + money(p.receivedIdr, 'IDR') + ')? Invoice-nya akan kembali berstatus belum dibayar.', function () {
      state.payments = state.payments.filter(function (y) { return y.id !== p.id; });
      persist(); render(); toast('Pembayaran dihapus.');
    });
  };

  // =====================================================================
  // 7. COCOKKAN CSV BCA
  // =====================================================================
  var bca = null; // hasil baca CSV (hanya di memori, tidak disimpan)
  function rowKey(row) { return (bca.parsed.account || '') + '|' + row.date + '|' + row.sen + '|' + row.description; }

  views.bca = function () {
    var h = '<h1>Cocokkan mutasi BCA</h1><p class="lead">Unggah CSV mutasi BCA (KlikBCA). Baris PEND dan uang keluar (DB) diabaikan. Aplikasi menyarankan invoice berdasarkan jumlah yang harus ditransfer, lalu Anda yang mengonfirmasi.</p>' +
      '<div class="card"><h2>Unggah file</h2><div class="actions" style="margin-top:0">' +
      '<label class="btn primary">Pilih file CSV…<input type="file" accept=".csv,text/csv" data-change="bca-file" hidden></label>' +
      '<button class="btn" data-action="bca-sample">Pakai contoh CSV fiktif</button>' +
      '<button class="btn" data-action="bca-download">Unduh contoh CSV</button></div>' +
      '<p class="muted small">File hanya dibaca di browser Anda, tidak diunggah ke server mana pun.</p></div>';
    if (bca) {
      var p = bca.parsed;
      var unpaid = unpaidInvoices();
      var sug = B.suggest(p.rows, unpaid.map(function (i) {
        return { id: i.id, number: i.number, currency: i.currency, transfer: i.calc.transfer, fxRateMilli: i.fx ? i.fx.rateMilli : null };
      }));
      h += '<div class="card"><h2>' + esc(bca.fileName) + '</h2><p class="small">' +
        (p.name ? 'Rekening <b>' + esc(p.account) + '</b> a.n. ' + esc(p.name) + ' · ' : '') + (p.period ? 'Periode ' + esc(p.period) + '<br>' : '') +
        '<b>' + p.rows.length + '</b> baris uang masuk (CR) dibaca · <b>' + p.skippedPend + '</b> baris PEND diabaikan · <b>' + p.skippedDebit + '</b> baris uang keluar (DB) diabaikan' +
        (p.errors.length ? ' · <span class="neg">' + p.errors.length + ' baris tidak terbaca</span>' : '') + '</p>' +
        (p.rows.length === 0 && p.errors.length === 0 ? '<p class="note bad">Tidak ada baris mutasi yang terbaca. Pastikan file berasal dari KlikBCA (Mutasi Rekening, format CSV).</p>' : '') +
        '<div class="table-wrap"><table class="t"><thead><tr><th>Tanggal</th><th>Keterangan</th><th class="num">Jumlah</th><th>Saran invoice</th><th></th></tr></thead><tbody>' +
        sug.map(function (s, idx) {
          var row = s.row, key = rowKey(row);
          var done = state.payments.filter(function (x) { return x.bankLine === key; })[0];
          var cell, act = '';
          if (done) {
            var di = invoiceById(done.invoiceId);
            cell = '<span class="pill ok">✓ Dicatat ke ' + esc(di ? di.number : '?') + '</span>';
          } else if (s.matches.length) {
            cell = '<select data-row="' + idx + '">' + s.matches.map(function (m) {
              var i = invoiceById(m.invoiceId);
              return '<option value="' + i.id + '">' + esc(i.number + ' · ' + i.client.name) + ' · ' + (m.kind === 'exact' ? 'jumlah cocok tepat' : 'perkiraan dari ' + money(i.calc.transfer, 'USD') + ' × kurs invoice ≈ ' + money(m.estIdr, 'IDR')) + '</option>';
            }).join('') + '</select>';
            act = '<button class="btn small primary" data-action="bca-confirm" data-idx="' + idx + '">Konfirmasi</button>';
          } else cell = '<span class="muted">Tidak ada invoice yang cocok</span>';
          return '<tr><td style="white-space:nowrap">' + fmtDate(row.date) + '</td><td class="small">' + esc(row.description) + '</td>' +
            '<td class="num">' + formatSen(row.sen) + '</td><td>' + cell + '</td><td class="num">' + act + '</td></tr>';
        }).join('') + '</tbody></table></div>' +
        '<p class="muted small">Invoice USD disarankan jika selisihnya ≤ 3% dari (jumlah ditransfer × kurs invoice), karena kurs saat uang masuk biasanya berbeda. Setelah dikonfirmasi, cek PPh 21 dan status bukti potong di tab Pembayaran.</p></div>';
      bca.sug = sug;
    }
    view.innerHTML = h;
  };
  function formatSen(sen) {
    var rp = Math.floor(sen / 100), s = sen % 100;
    return money(rp, 'IDR') + (s ? ',' + (s < 10 ? '0' : '') + s : '');
  }
  function loadCsvText(text, name) {
    try { bca = { parsed: B.parse(text), fileName: name }; }
    catch (e) { bca = null; toast('File tidak bisa dibaca: ' + e.message); }
    render();
  }
  changes['bca-file'] = function (t) {
    var file = t.files && t.files[0]; if (!file) return;
    var reader = new FileReader();
    reader.onload = function () { loadCsvText(String(reader.result), file.name); };
    reader.onerror = function () { toast('File tidak bisa dibaca.'); };
    reader.readAsText(file);
  };
  actions['bca-sample'] = function () { loadCsvText(window.TK_SAMPLE_CSV, 'mutasi-bca-contoh.csv (fiktif)'); };
  actions['bca-download'] = function () {
    var blob = new Blob([window.TK_SAMPLE_CSV], { type: 'text/csv' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'mutasi-bca-contoh.csv';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  };
  actions['bca-confirm'] = function (t) {
    var idx = +t.dataset.idx, s = bca.sug[idx];
    var sel = view.querySelector('select[data-row="' + idx + '"]');
    var inv = invoiceById(sel.value);
    if (!inv || S.paymentFor(state, inv.id)) return toast('Invoice ini sudah lunas.');
    var pph = defaultPph(inv);
    var pay = S.buildPayment(state, {
      invoiceId: inv.id, date: s.row.date, receivedIdr: C.divRound(s.row.sen, 100), pphIdr: pph,
      slipStatus: pph ? 'pending' : 'na', source: 'bca', bankLine: rowKey(s.row)
    });
    state.payments.push(pay); persist(); render();
    toast('Pembayaran ' + inv.number + ' dicatat. Cek PPh 21 dan bukti potong di tab Pembayaran.');
  };

  // =====================================================================
  // PENGATURAN > AKUN
  // =====================================================================
  var PROFILE_FIELDS = [
    ['Identitas', [['name', 'Nama'], ['title', 'Jabatan / profesi'], ['email', 'Email', 'email'], ['phone', 'Telepon'], ['npwp', 'NPWP'], ['address', 'Alamat', 'textarea']]],
    ['Rekening IDR', [['bankName', 'Nama bank'], ['bankAccount', 'Nomor rekening'], ['bankHolder', 'Atas nama']]],
    ['Untuk klien USD', [['swiftCode', 'SWIFT code'], ['bankAddress', 'Alamat bank', 'textarea'], ['wise', 'Wise (email / detail akun)'], ['paypal', 'PayPal (email)', 'email']]]
  ];
  views.akun = function () {
    var p = state.profile || {};
    var h = '<h1>Pengaturan › Akun</h1><p class="lead">Data ini tampil di header invoice dan bagian Payment details. Semua data tersimpan di browser ini saja, karena aplikasi tidak memakai login.</p>' +
      '<form data-form="profile" autocomplete="off">';
    PROFILE_FIELDS.forEach(function (g) {
      h += '<div class="card"><h2>' + g[0] + '</h2><div class="grid">' + g[1].map(function (f) {
        return f[2] === 'textarea' ? '<label class="f wide">' + f[1] + '<textarea name="' + f[0] + '">' + esc(p[f[0]]) + '</textarea></label>'
          : '<label class="f">' + f[1] + '<input type="' + (f[2] || 'text') + '" name="' + f[0] + '" value="' + esc(p[f[0]]) + '"></label>';
      }).join('') + '</div></div>';
    });
    h += '<div class="card"><h2>Logo</h2>' + (p.logo ? '<img class="logo-preview" src="' + esc(p.logo) + '" alt="Logo saat ini">' : '<p class="muted small">Belum ada logo. Invoice menampilkan nama Anda dalam huruf tebal.</p>') +
      '<div class="actions"><label class="btn">Unggah logo (PNG/JPG, maks. 300 KB)<input type="file" accept="image/png,image/jpeg" data-change="logo" hidden></label>' +
      (p.logo ? '<button class="btn danger" type="button" data-action="logo-remove">Hapus logo</button>' : '') + '</div></div>' +
      '<div class="actions" style="margin-bottom:18px"><button class="btn primary big" type="submit">Simpan pengaturan</button></div></form>' +
      '<div class="card"><h2>Data contoh</h2><p class="small">Kembalikan semua data ke data contoh fiktif. Semua perubahan Anda di browser ini akan hilang.</p>' +
      '<div class="actions"><button class="btn danger" data-action="reset">Reset ke data contoh</button><a class="btn" href="tests.html">Buka halaman test</a></div></div>';
    view.innerHTML = h;
  };
  forms.profile = function (f) {
    var d = formData(f);
    state.profile = Object.assign({}, state.profile, d);
    persist(); toast('Pengaturan disimpan.');
  };
  changes.logo = function (t) {
    var file = t.files && t.files[0]; if (!file) return;
    var btn = t.closest('label');
    clearFieldError(btn);
    if (!/^image\/(png|jpeg)$/.test(file.type)) { t.value = ''; return fieldError(btn, 'Logo harus file PNG atau JPG.'); }
    if (file.size > 300 * 1024) { t.value = ''; return fieldError(btn, 'Ukuran logo maksimal 300 KB (file ini ' + Math.ceil(file.size / 1024) + ' KB).'); }
    var reader = new FileReader();
    reader.onload = function () { state.profile.logo = String(reader.result); persist(); render(); toast('Logo disimpan.'); };
    reader.readAsDataURL(file);
  };
  actions['logo-remove'] = function () { state.profile.logo = ''; persist(); render(); };
  actions.reset = function () {
    confirmBox('Reset ke data contoh', 'Reset semua data ke data contoh fiktif? Semua perubahan Anda di browser ini akan <b>hilang</b>.', function () {
      state = window.TKSeed.seedState(); draft = null; bca = null; editingClientId = null; persist();
      location.hash = '#klien'; render(); toast('Data dikembalikan ke data contoh.');
    });
  };

  // =====================================================================
  // PANDUAN (bagian buka-tutup; hanya teks, tidak mengubah data)
  // =====================================================================
  var GUIDE = [
    { t: 'Sebelum mulai', s: 'Data tersimpan di browser ini saja, dan isinya masih data contoh fiktif.',
      p: ['Aplikasi tidak memakai login. Semua data tersimpan di browser yang sedang Anda pakai, tidak dikirim ke server mana pun.',
        'Data tidak pindah sendiri ke browser atau laptop lain. Di browser lain, aplikasi mulai lagi dengan data contoh.',
        'Kalau data browser dihapus (cookie dan data situs) atau aplikasi dibuka di mode penyamaran, datanya hilang. Belum ada fitur cadangan data.',
        'Semua nama, rekening, NPWP, dan transaksi bawaan adalah <b>data contoh fiktif</b>. Untuk mengembalikannya, buka Pengaturan lalu tekan <b>Reset ke data contoh</b>.'],
      img: ['contoh.png', 'Kotak Data contoh di halaman Pengaturan'], go: ['#akun', 'Pengaturan'] },
    { t: 'Pengaturan', s: 'Isi data Anda sekali, lalu otomatis tampil di setiap invoice.',
      p: ['Isi <b>Identitas</b> (nama, jabatan, email, telepon, NPWP, alamat) dan <b>Rekening IDR</b>, lalu tekan <b>Simpan pengaturan</b>.',
        'Kotak <b>Untuk klien USD</b> (SWIFT, alamat bank, Wise, PayPal) hanya tampil di invoice USD. Invoice IDR hanya menampilkan rekening IDR.',
        'Logo boleh PNG atau JPG, maksimal 300 KB, dan langsung tersimpan saat diunggah. Tanpa logo, invoice menampilkan nama Anda.',
        'Data ini dibaca setiap kali invoice dibuka, jadi perubahannya juga terlihat di invoice lama.'],
      img: ['akun.png', 'Kotak Identitas dan Rekening IDR di Pengaturan'], go: ['#akun', 'Pengaturan'] },
    { t: 'Klien', s: 'Simpan rate per jam, mata uang, mode pajak, dan tenggat bayar setiap klien.',
      p: ['Isi nama klien, mata uang (IDR atau USD), rate per jam, mode pajak default, tenggat pembayaran (hari), dan alamat untuk "Bill to" di invoice.',
        'Rate ditulis seperti biasa: <b>400.000</b> untuk Rp400.000 per jam, <b>25,00</b> untuk USD 25 per jam (koma untuk sen).',
        'Mode pajak default otomatis dipakai saat membuat invoice, tetapi masih bisa diganti di form invoice. Klien di luar negeri biasanya memakai <b>Tanpa pajak</b>.',
        'Setelah klien punya jam, biaya, atau invoice, mata uangnya tidak bisa diubah dan kliennya tidak bisa dihapus.'],
      img: ['klien.png', 'Daftar klien'], go: ['#klien', 'Klien'] },
    { t: 'Catat jam', s: 'Pakai timer Start/Stop, atau isi jam mulai dan jam selesai secara manual.',
      p: ['<b>Timer:</b> isi "Sedang mengerjakan apa?", pilih klien, tekan <b>Start</b>, lalu <b>Stop</b> untuk menyimpan. Timer tetap berjalan walaupun halaman di-refresh atau ditutup. Selama timer berjalan, halaman lain (kecuali tampilan dokumen invoice) menampilkan bar timer dengan tombol <b>Stop &amp; simpan</b>.',
        '<b>Manual:</b> klik ikon daftar di ujung kanan, isi jam mulai, jam selesai, dan tanggal, lalu tekan <b>Tambah</b>. Jam memakai format 24 jam; ketikan 819 otomatis menjadi 08:19.',
        'Kalau jam selesai lebih awal dari jam mulai, aplikasi bertanya apakah pekerjaan melewati tengah malam. Durasi lebih dari 12 jam diminta konfirmasi dulu.',
        'Tombol ▷ melanjutkan timer dengan pekerjaan yang sama. Entri yang sudah ditagih tidak bisa dihapus.',
        'Waktu dicatat per detik. Fee jasa = total detik × rate ÷ 3.600, dibulatkan sekali per invoice. Contoh: 25 jam × Rp400.000 = <b>Rp10.000.000</b>.'],
      img: ['jam.png', 'Baris pencatat jam dan daftar entri'], go: ['#jam', 'Catat jam'] },
    { t: 'Biaya klien', s: 'Catat biaya tools dan reimbursement yang ditagihkan ke klien.',
      p: ['Isi tanggal, klien, jenis biaya, jumlah, dan deskripsi. Jumlah ditulis dalam mata uang klien, tanpa konversi. Deskripsi berbahasa Inggris karena tampil di invoice.',
        '<b>Biaya tools</b> (misalnya langganan software): masuk pendapatan dan <b>ikut</b> dasar PPh 21.',
        '<b>Reimbursement</b> (bensin, makan meeting): ditagih sesuai struk tanpa markup, <b>tidak</b> kena PPh 21, dan bukan pendapatan.',
        'Biaya yang belum ditagih otomatis tercentang saat membuat invoice untuk klien itu, asalkan tanggal biayanya tidak lewat dari tanggal invoice.'],
      ex: '<b>Contoh angka (dari halaman test):</b><br>Fee jasa Rp10.000.000 + biaya tools Rp181.550 = dasar PPh 21 <b>Rp10.181.550</b>.<br>Reimbursement Rp385.000 ditambahkan ke total invoice, di luar dasar PPh 21.',
      img: ['biaya.png', 'Penjelasan Reimbursement dan Biaya tools di halaman Biaya klien'], go: ['#biaya', 'Biaya klien'] },
    { t: 'Laporan', s: 'Lihat jam dan jumlah per periode, lalu buat invoice atau ekspor timesheet.',
      p: ['Ada empat tab: <b>Ringkasan</b> (per klien), <b>Rinci</b> (per entri), <b>Mingguan</b> (jam per hari), dan <b>Biaya</b>.',
        'Pilih periode (Hari ini sampai Tahun lalu, atau rentang sendiri di kalender). Panah ‹ › menggeser satu periode. Bawaannya Bulan ini.',
        'Pilihan klien baru berlaku setelah tombol <b>Terapkan filter</b>. Jumlah IDR dan USD ditampilkan terpisah.',
        '<b>Buat invoice:</b> di tab Rinci, centang entri (atau biarkan kosong untuk semua hasil filter). Satu invoice hanya untuk satu klien.',
        '<b>Cetak</b> dan <b>Ekspor</b> (PDF atau Excel) membuat timesheet berbahasa Inggris, bukan invoice.'],
      img: ['laporan.png', 'Tab Ringkasan di Laporan'], go: ['#laporan', 'Laporan'] },
    { t: 'Invoice', s: 'Buat invoice berbahasa Inggris dengan PPh 21 dan kurs BI, lalu simpan sebagai PDF.',
      p: ['Tekan <b>+ Buat invoice baru</b>, pilih klien dan tanggal invoice. Jam dan biaya yang belum ditagih sampai tanggal itu otomatis tercentang; hilangkan centang yang tidak ingin ditagih.',
        'Nomor dibuat otomatis: <b>INV-TK-YYMM-NNN</b> dari bulan tanggal invoice, contoh INV-TK-2612-001. Nomor urut mulai dari 001 lagi setiap bulan. Jatuh tempo = tanggal invoice + tenggat klien.',
        '<b>Klien USD:</b> kurs Bank Indonesia diambil otomatis (butuh internet). Hari libur memakai kurs hari kerja terakhir; tanggal di masa depan memakai kurs terbaru. Kurs bisa diubah manual, sumbernya lalu tercatat "Manual".',
        'Buka invoice, tekan <b>Cetak / Simpan PDF</b>, lalu pilih "Save as PDF" di jendela cetak. Timesheet ikut di halaman berikutnya.',
        'Invoice yang sudah dibuat tidak bisa diubah. Kalau salah dan belum dibayar, tekan <b>Batalkan</b> dan isi alasannya: invoice diberi tanda <b>VOID</b>, nomornya tidak dipakai ulang, dan jam serta biayanya bisa ditagih lagi.'],
      ex: '<b>Tiga mode PPh 21 (2,5%)</b> untuk fee Rp10.000.000, tools Rp181.550, reimbursement Rp385.000:' +
        '<table class="t guide-table"><thead><tr><th>Mode</th><th class="num">Bruto</th><th class="num">PPh 21</th><th class="num">Total invoice</th><th class="num">Ditransfer</th></tr></thead><tbody>' +
        '<tr><td>Gross up</td><td class="num">10.442.615</td><td class="num">261.065</td><td class="num">10.827.615</td><td class="num">10.566.550</td></tr>' +
        '<tr><td>Dipotong</td><td class="num">10.181.550</td><td class="num">254.539</td><td class="num">10.566.550</td><td class="num">10.312.011</td></tr>' +
        '<tr><td>Tanpa pajak</td><td class="num">10.181.550</td><td class="num">0</td><td class="num">10.566.550</td><td class="num">10.566.550</td></tr></tbody></table>' +
        '<span class="small">Gross up: PPh 21 ditambahkan supaya setelah dipotong klien, Anda tetap menerima fee + tools penuh. Dipotong: PPh 21 dipotong dari tagihan. Tanpa pajak: tidak ada PPh 21.</span>',
      img: ['invoice.png', 'Invoice INV-TK-2611-001, mode gross up'], go: ['#invoice', 'Invoice'] },
    { t: 'Pembayaran', s: 'Catat uang masuk, PPh 21 yang dipotong, bukti potong, dan selisih kurs.',
      p: ['Pilih invoice yang belum dibayar, lalu isi tanggal diterima dan jumlah yang masuk ke rekening. Jumlah diterima <b>selalu dalam rupiah</b>, juga untuk klien USD.',
        'Isi PPh 21 yang dipotong klien dalam rupiah sesuai <b>bukti potong</b>. Angka awalnya diambil dari invoice; untuk klien USD angka itu hanya perkiraan (PPh 21 USD × kurs invoice).',
        'Status bukti potong: Belum diterima, Sudah diterima, atau Tidak ada PPh 21. Statusnya bisa diganti nanti langsung di tabel.',
        'Klien USD: <b>selisih kurs = (rupiah diterima + PPh 21 menurut bukti potong) − (total invoice USD × kurs invoice)</b>. Positif = laba, negatif = rugi.',
        'Setelah dicatat, invoice berstatus Lunas. Menghapus pembayaran membuat invoice kembali belum dibayar.'],
      ex: '<b>Contoh (dari halaman test):</b><br>USD 1.000 × kurs 18.155 = tercatat Rp18.155.000.<br>Diterima Rp18.040.000, PPh 21 Rp0.<br>Selisih kurs = 18.040.000 − 18.155.000 = <b>rugi Rp115.000</b>.',
      img: ['bayar.png', 'Tabel Pembayaran tercatat dengan selisih kurs'], go: ['#pembayaran', 'Pembayaran'] },
    { t: 'Cocokkan BCA', s: 'Unggah mutasi KlikBCA (CSV) dan cocokkan uang masuk dengan invoice.',
      p: ['Unggah file CSV mutasi rekening dari KlikBCA. File hanya dibaca di browser Anda, tidak dikirim ke server.',
        'Hanya uang masuk (CR) yang dibaca. Baris PEND dan uang keluar (DB) diabaikan.',
        'Invoice IDR disarankan kalau jumlahnya <b>persis sama</b> dengan jumlah yang harus ditransfer. Invoice USD disarankan sebagai perkiraan kalau selisihnya ≤ 3% dari (jumlah ditransfer × kurs invoice).',
        'Aplikasi hanya menyarankan; Anda yang menekan <b>Konfirmasi</b>. Setelah itu cek PPh 21 dan status bukti potong di menu Pembayaran.',
        'Untuk mencoba, tekan <b>Pakai contoh CSV fiktif</b>. Hasil baca file tidak disimpan, jadi setelah halaman di-refresh file perlu diunggah lagi.'],
      img: ['bca.png', 'Hasil Pakai contoh CSV fiktif dengan saran invoice'], go: ['#bca', 'Cocokkan BCA'] },
    { t: 'Menu samping dan HP', s: 'Lipat menu samping di laptop, dan geser menu atas di HP.',
      p: ['Di laptop, tombol <b>«</b> di tepi kanan menu melipat menu menjadi ikon saja, dan <b>»</b> membukanya lagi. Pilihan ini diingat browser.',
        'Saat menu dilipat, arahkan kursor ke ikon untuk melihat nama menunya.',
        'Di HP, menu pindah ke bagian atas. Geser ke samping untuk melihat menu lain; tepi yang memudar berarti masih ada menu.',
        'Menu yang sedang dibuka otomatis digeser supaya terlihat.'],
      imgs: [['lipat.png', 'Menu samping saat dilipat'], ['hp.png', 'Menu atas di layar HP']], go: ['#jam', 'Catat jam'] },
    { t: 'Tanya jawab', s: 'Jawaban singkat untuk pertanyaan yang sering muncul.',
      p: ['<b>Kenapa data saya hilang?</b> Biasanya karena data browser dihapus, memakai mode penyamaran, atau aplikasi dibuka di browser atau laptop lain.',
        '<b>Kenapa total di Laporan beda Rp1 dari jumlah baris?</b> Total dihitung dari total detik lalu dibulatkan sekali, sedangkan setiap baris dibulatkan sendiri.',
        '<b>PPh 21 di bukti potong beda dari invoice USD?</b> Bukti potong memakai kurs pajak (KMK), sedangkan aplikasi memakai kurs BI. Isi angka dari bukti potong di menu Pembayaran.',
        '<b>Kurs BI gagal diambil?</b> Periksa internet lalu klik <b>Ambil ulang kurs BI</b>, atau isi kurs secara manual.',
        '<b>Invoice salah?</b> Kalau belum dibayar, batalkan lalu buat ulang. Kalau sudah ada pembayarannya, hapus pembayarannya dulu di menu Pembayaran.'],
      ex: '<b>Ingin memastikan perhitungannya benar?</b><br>Halaman test menjalankan semua contoh angka di Panduan ini secara otomatis dan menunjukkan berapa test yang lolos.',
      go: ['tests.html', 'Lihat test perhitungan', true] }
  ];
  var QUICK = [['#akun', 'Pengaturan'], ['#klien', 'Klien'], ['#jam', 'Catat jam'], ['#biaya', 'Biaya klien'], ['#laporan', 'Laporan'], ['#invoice', 'Invoice'], ['#pembayaran', 'Pembayaran']];
  var CHEVRON = '<svg class="guide-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
  function guideFig(im) {
    return '<figure class="guide-fig"><img src="img/panduan/' + im[0] + '" alt="' + esc(im[1]) + '" loading="lazy"><figcaption>' + esc(im[1]) + ' (data fiktif)</figcaption></figure>';
  }
  views.panduan = function () {
    var h = '<h1>Panduan</h1><p class="lead">Cara memakai TagihKuy langkah demi langkah. Klik judul bagian untuk membuka atau menutupnya.</p>' +
      '<div class="card guide-quick"><h2>Mulai cepat</h2><ol class="quick-steps">' +
      QUICK.map(function (q) { return '<li><a href="' + q[0] + '">' + q[1] + '</a></li>'; }).join('') + '</ol></div>';
    h += GUIDE.map(function (g, i) {
      var media = (g.ex ? '<div class="note guide-ex">' + g.ex + '</div>' : '') +
        (g.img ? guideFig(g.img) : '') +
        (g.imgs ? '<div class="guide-figs">' + g.imgs.map(guideFig).join('') + '</div>' : '');
      return '<section class="guide-item">' +
        '<h2 class="guide-h"><button type="button" class="guide-btn" data-action="guide-toggle" aria-expanded="false" aria-controls="guide-p' + i + '">' +
        '<span class="guide-no">' + i + '</span><span class="guide-tt"><span class="guide-title">' + g.t + '</span><span class="guide-sum">' + g.s + '</span></span>' + CHEVRON + '</button></h2>' +
        '<div class="guide-body" id="guide-p' + i + '" hidden><div class="guide-text"><ul>' + g.p.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>' +
        '<a class="btn primary" href="' + g.go[0] + '">' + (g.go[2] ? g.go[1] : 'Buka ' + g.go[1]) + '</a></div>' +
        (media ? '<div class="guide-media">' + media + '</div>' : '') + '</div></section>';
    }).join('');
    view.innerHTML = h;
  };
  actions['guide-toggle'] = function (t) {
    var open = t.getAttribute('aria-expanded') !== 'true';
    t.setAttribute('aria-expanded', open ? 'true' : 'false');
    document.getElementById(t.getAttribute('aria-controls')).hidden = !open;
    t.closest('.guide-item').classList.toggle('open', open);
  };

  route();
})();
