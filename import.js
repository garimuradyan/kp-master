/* Перенос данных из другой CRM или Excel (пункт 29.5, Beta, решение владельца 22.12.2026; макет документы/макет_перенос_данных.html).
   • Файл читается на компьютере (Excel, CSV, таблица HTML), в CRM уходят только выбранные колонки — порциями в kp_import_rows (migration_74).
   • Названия колонок в выгрузках зависят от настроек старой программы: CRM угадывает по названию, человек проверяет.
   • Шаги выгрузки amoCRM и Битрикс24 сверены со справкой 22.12.2026 (amocrm.ru/support/export, helpdesk.bitrix24.ru/open/20966844).
   • Отмена — 7 дней (kp_import_undo). Переносят директор и администратор. Окно и карточка — свои обработчики, без data-kp-click. */
(function () {
  'use strict';
  var SRC = {amo: 'amoCRM', b24: 'Битрикс24', xls: 'Excel'};
  var KIND = {d: ['Сделки', 'Вместе с их клиентами'], c: ['Клиенты', 'Имя, телефон, почта, адрес'], p: ['Прайс', 'Работы, оборудование, материалы']};
  var TAB = {works: 'Работы', equipment: 'Оборудование', materials: 'Материалы'};
  var BATCH = 100;
  var BETA = '<span class="beta-tag">Beta</span>';
  var W = null;

  function E(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]; }); }
  function $(id) { return document.getElementById(id); }
  function note(t, k) { if (typeof toast === 'function') toast(t, k || 'success'); }
  function rpcP(x) { return Object.assign(typeof rpcAuthParams === 'function' ? rpcAuthParams() : {}, x || {}); }
  function pl(n, a, b, c) { n = Math.abs(n) % 100; var m = n % 10; if (n > 10 && n < 20) return c; if (m > 1 && m < 5) return b; return m === 1 ? a : c; }
  function num(n) { return Number(n || 0).toLocaleString('ru-RU'); }
  function nDeals(n) { return num(n) + ' ' + pl(n, 'сделка', 'сделки', 'сделок'); }
  function ph10(p) { return String(p || '').replace(/\D/g, '').slice(-10); }
  function p2(n) { return ('0' + n).slice(-2); }
  function role() { var r = document.body.dataset.crmRole || (typeof getCrmRole === 'function' ? getCrmRole() : ''); return typeof kpNormRole === 'function' ? kpNormRole(r) : r; }
  function boss() { var r = role(); return !r || r === 'director' || r === 'admin' || r === 'superadmin' || r === 'owner'; }
  function hasDeals() { return !window.kpModOn || kpModOn('deals'); }
  function low(s) { return String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim(); }

  /* ══════════ чтение файла ══════════ */
  function decode(buf) {
    var b = new Uint8Array(buf);
    if (b[0] === 0xFF && b[1] === 0xFE) return new TextDecoder('utf-16le').decode(buf);
    if (b[0] === 0xFE && b[1] === 0xFF) return new TextDecoder('utf-16be').decode(buf);
    try { return new TextDecoder('utf-8', {fatal: true}).decode(buf).replace(/^\uFEFF/, ''); } catch (e) { return new TextDecoder('windows-1251').decode(buf); }
  }
  function cell(X, c) {
    if (!c || c.v == null) return '';
    if (c.t === 'n') {
      if (c.z && X.SSF && X.SSF.is_date(c.z)) {
        var d = X.SSF.parse_date_code(c.v);
        if (d && d.y > 1900) return d.y + '-' + p2(d.m) + '-' + p2(d.d) + (d.H || d.M ? ' ' + p2(d.H) + ':' + p2(d.M) : '');
      }
      return String(c.v);
    }
    if (c.t === 'b') return c.v ? 'да' : 'нет';
    if (c.t === 'e') return '';
    return String(c.v).replace(/\u00a0/g, ' ').trim();
  }
  async function readFile(file) {
    var X = await kpXlsx.lib(), buf = await file.arrayBuffer(), b = new Uint8Array(buf), wb;
    var bin = (b[0] === 0x50 && b[1] === 0x4B) || (b[0] === 0xD0 && b[1] === 0xCF);
    wb = bin ? X.read(buf, {type: 'array', cellNF: true}) : X.read(decode(buf), {type: 'string', raw: true});
    for (var s = 0; s < wb.SheetNames.length; s++) {
      var ws = wb.Sheets[wb.SheetNames[s]]; if (!ws || !ws['!ref']) continue;
      var R = X.utils.decode_range(ws['!ref']), rows = [];
      for (var r = R.s.r; r <= R.e.r; r++) {
        var row = [], any = false;
        for (var c = R.s.c; c <= R.e.c; c++) { var v = cell(X, ws[X.utils.encode_cell({r: r, c: c})]); if (v !== '') any = true; row.push(v); }
        if (any) rows.push({n: r + 1, v: row});
      }
      if (rows.length > 1) return rows;
    }
    return [];
  }

  /* ══════════ куда какая колонка ══════════ */
  // many: можно выбрать для нескольких колонок (имя и фамилия, рабочий и мобильный)
  function targets(kind) {
    if (kind === 'p') return kpCatalogCols(W.tab).map(function (c) { return {k: c.k, n: c.label, type: c.type, al: [c.label].concat(c.aliases || [])}; });
    var a = kind === 'd' ? [{k: 'id', n: '№ сделки'}, {k: 'title', n: 'Название сделки'}] : [];
    a.push({k: 'name', n: 'Имя клиента', many: 1}, {k: 'org', n: 'Компания клиента'}, {k: 'phone', n: 'Телефон', many: 1}, {k: 'email', n: 'Почта', many: 1}, {k: 'addr', n: 'Адрес', many: 1});
    if (kind === 'd') a.push({k: 'total', n: 'Сумма сделки'}, {k: 'status', n: 'Стадия'}, {k: 'resp', n: 'Ответственный'}, {k: 'at', n: 'Дата создания'}, {k: 'closed', n: 'Дата закрытия'}, {k: 'reason', n: 'Причина отказа'});
    else a.push({k: 'bday', n: 'Дата рождения'});
    a.push({k: 'note', n: kind === 'd' ? 'Примечание' : 'Заметки', many: 1});
    return a;
  }
  function cfDefs(kind) { return window.kpCf && kind !== 'p' ? kpCf.defs(kind) : []; }
  function guess(h, kind) {
    var s = low(h).replace(/["«»*]/g, '').trim(), side = '', m;
    // «Контакт: Рабочий телефон» и «Рабочий телефон (контакт)» — поле контакта, не сделки
    if ((m = s.match(/^(контакт|компания)\s*[:.]\s*(.+)$/))) { side = m[1]; s = m[2]; }
    else if ((m = s.match(/^(.+?)\s*\((контакт|компания|сделка)\)$/))) { side = m[2]; s = m[1]; }
    if (/телефон|phone|^моб|whatsapp/.test(s) && !/факс|домен/.test(s)) return 'phone';
    if (/e-?mail|почта|электронн/.test(s)) return 'email';
    if (/адрес/.test(s) && !/сайт|ip|юридич/.test(s)) return 'addr';
    if (/примечани|комментари|заметк/.test(s)) return 'note';
    if (side === 'компания') return /^(название|наименование)/.test(s) ? 'org' : '';
    if (/^(компания|название компании|организация|компания клиента|компания контакта)$/.test(s)) return 'org';
    if (/^(основной контакт|контакт|клиент|фио|полное имя|имя клиента|имя контакта|фио клиента|имя|фамилия|отчество)$/.test(s)) return 'name';
    if (side === 'контакт') return /^(название|наименование)$/.test(s) ? 'name' : '';
    if (kind === 'c') return /^(название|наименование)$/.test(s) ? 'name' : /рождени/.test(s) ? 'bday' : '';
    if (/^(id|ид|№|номер)( сделки| кп)?$/.test(s)) return 'id';
    if (/^(название|наименование|тема)( сделки)?$/.test(s)) return 'title';
    if (/^(сумма|бюджет|стоимость)( сделки)?$/.test(s) || /^бюджет/.test(s)) return 'total';
    if (/^(этап|стадия|статус)( сделки)?$/.test(s)) return 'status';
    if (/^ответственн/.test(s)) return 'resp';
    if (/^(дата создания( сделки)?|создан[ао]?|дата)$/.test(s)) return 'at';
    if (/^(дата закрытия( сделки)?|дата завершения|закрыта)$/.test(s)) return 'closed';
    if (/причина/.test(s)) return 'reason';
    return '';
  }
  function mapCols() {
    var kind = W.kind, best = -1, hr = 0, T = targets(kind);
    for (var r = 0; r < Math.min(W.all.length, 10); r++) {
      var hit = W.all[r].v.filter(function (h) { return h && (kind === 'p' ? guessP(h, T) : guess(h, kind)); }).length, full = W.all[r].v.filter(Boolean).length;
      var sc = hit * 100 + (full > 1 ? 1 : 0); if (sc > best) { best = sc; hr = r; }
    }
    W.hdr = W.all[hr].v; W.rows = W.all.slice(hr + 1);
    var defs = cfDefs(kind), used = {}, empty = 0;
    W.cols = [];
    W.hdr.forEach(function (h, i) {
      var ex = ''; for (var j = 0; j < W.rows.length && !ex; j++) ex = W.rows[j].v[i] || '';
      if (!ex) { empty++; return; }
      var to = '', f = defs.filter(function (d) { return low(d.n) === low(h); })[0];
      if (f) to = 'cf:' + f.k; else to = kind === 'p' ? guessP(h, T) : guess(h, kind);
      var t = T.filter(function (x) { return x.k === to; })[0];
      if (to && !(t && t.many)) { if (used[to]) to = ''; else used[to] = 1; }
      W.cols.push({i: i, n: h || 'Колонка ' + (i + 1), ex: ex, to: to});
    });
    // есть полное имя — отдельные «Имя», «Фамилия», «Отчество» не нужны
    var nm = W.cols.filter(function (c) { return c.to === 'name'; });
    var whole = nm.filter(function (c) { return !/^(имя|фамилия|отчество)( \(контакт\))?$/.test(low(c.n).replace(/^контакт\s*[:.]\s*/, '')); });
    if (whole.length) nm.forEach(function (c) { if (c !== whole[0]) c.to = ''; });
    W.empty = empty;
  }
  function guessP(h, T) {
    var s = low(h).replace(/[*.,()]/g, ' ').replace(/\s+/g, ' ').trim();
    var x = T.filter(function (t) { return t.al.some(function (a) { return low(a).replace(/[.,()]/g, ' ').replace(/\s+/g, ' ').trim() === s; }); })[0]
      || T.filter(function (t) { return t.al.some(function (a) { return a.length > 3 && s.indexOf(low(a)) === 0; }); })[0];
    return x ? x.k : '';
  }

  /* ══════════ значения ══════════ */
  function money(v) {
    var s = String(v || '').split('|')[0].replace(/[^\d.,-]/g, ''); if (!/\d/.test(s)) return 0;
    var c = s.lastIndexOf(','), d = s.lastIndexOf('.');
    if (c >= 0 && d >= 0) s = c > d ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    else if (c >= 0 || d >= 0) { var q = c >= 0 ? ',' : '.', p = s.split(q); s = p.length === 2 && p[1].length !== 3 ? p.join('.') : p.join(''); }
    var n = parseFloat(s); return isFinite(n) && n > 0 ? Math.min(Math.round(n), 99999999) : 0;
  }
  function date(v) {
    var s = String(v || '').trim(), m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T]+(\d{1,2}):(\d{2}))?/), y, mo, d;
    if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; } else { m = s.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})(?:[ ,T]+(\d{1,2}):(\d{2}))?/); if (!m) return null; y = +m[3]; mo = +m[2]; d = +m[1]; }
    var x = new Date(y, mo - 1, d, +m[4] || 0, +m[5] || 0);
    return x.getFullYear() === y && x.getMonth() === mo - 1 && x.getDate() === d ? x : null;
  }
  function ymd(d) { return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  function phones(v) {
    return String(v || '').split(/[,;\n]+/).map(function (s) { s = s.replace(/^'/, '').trim(); var g = s.replace(/\D/g, ''); if (g.length < 5) return '';
      if (g.length === 11 && (g[0] === '8' || g[0] === '7')) g = g.slice(1);
      if (g.length === 10 && !/^\+(?!7)/.test(s)) return '+7 (' + g.slice(0, 3) + ') ' + g.slice(3, 6) + '-' + g.slice(6, 8) + '-' + g.slice(8);
      return s.slice(0, 40); }).filter(Boolean);
  }
  function hash(s) { var a = 5381, b = 52711; for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); a = (a * 33 ^ c) >>> 0; b = (b * 31 ^ c) >>> 0; } return a.toString(36) + b.toString(36); }
  function vals(row, k) { return W.cols.filter(function (c) { return c.to === k; }).map(function (c) { return String(row.v[c.i] || '').trim(); }).filter(Boolean); }
  function has(k) { return W.cols.some(function (c) { return c.to === k; }); }
  // вид нового поля: все значения — числа или даты, иначе текст
  function newType(c) {
    var n = true, d = true;
    W.rows.forEach(function (r) { var v = String(r.v[c.i] || '').trim(); if (!v) return; if (!/^-?\d{1,12}([.,]\d{1,4})?$/.test(v)) n = false; if (!date(v)) d = false; });
    return n ? 'num' : d ? 'date' : 'text';
  }
  function cfVal(f, v) {   // значение для поля или null, если не подходит
    if (f.t === 'date') { var d = date(v); return d ? ymd(d) : null; }
    if (f.t === 'num') { var s = v.replace(/\s/g, '').replace(',', '.'); return /^-?\d{1,12}(\.\d+)?$/.test(s) ? Math.round(+s * 1e4) / 1e4 : null; }
    if (f.t === 'phone') return v.length <= 20 && /^[0-9 +()\-]+$/.test(v) ? v : null;
    if (f.t === 'url') return v.length <= 300 && !/\s|^(javascript|data|vbscript):/i.test(v) ? v : null;
    if (f.t === 'text') return v.length <= 500 ? v : null;
    if (f.t === 'multi') { var ps = v.split(/[,;]/).filter(function (x) { return x.trim(); }), r0 = (kpCf.fromRow(W.kind, [f.n], [v]) || {})[f.k]; return r0 && r0.length === ps.length ? r0 : null; }
    var r = kpCf.fromRow(W.kind, [f.n], [v]); return r ? r[f.k] : null;
  }

  // строки файла → то, что уйдёт в базу
  function build() {
    var out = [], bad = [], seen = {}, merged = 0, lost = 0, defs = cfDefs(W.kind), nums = {};
    (window.historyData || []).forEach(function (h) { if (h.num) nums[String(h.num)] = ph10(h.clientPhone) || low(h.clientName); });
    W.rows.forEach(function (row) {
      var extra = [], nm = vals(row, 'name'), parts = W.cols.filter(function (c) { return c.to === 'name' && row.v[c.i]; });
      // «Имя», «Фамилия», «Отчество» отдельными колонками — в привычном порядке
      var ord = {'фамилия': 0, 'имя': 1, 'отчество': 2};
      if (parts.length > 1) nm = parts.slice().sort(function (a, b) { var x = ord[low(a.n).replace(/[^а-я]/g, '').replace('контакт', '')], y = ord[low(b.n).replace(/[^а-я]/g, '').replace('контакт', '')]; return (x == null ? 9 : x) - (y == null ? 9 : y); }).map(function (c) { return row.v[c.i]; });
      var org = vals(row, 'org')[0] || '', name = nm.join(' ').slice(0, 200), ph = [];
      vals(row, 'phone').forEach(function (v) { phones(v).forEach(function (p) { if (!ph.some(function (x) { return ph10(x) === ph10(p); })) ph.push(p); }); });
      var em = []; vals(row, 'email').forEach(function (v) { v.split(/[,;\s]+/).forEach(function (x) { if (/@/.test(x) && em.indexOf(x) < 0) em.push(x); }); });
      if (org && name) extra.push('Компания: ' + org);
      if (ph.length > 1) extra.push('Другие телефоны: ' + ph.slice(1).join(', '));
      if (em.length > 1) extra.push('Другая почта: ' + em.slice(1).join(', '));
      var c = {name: name || org, phone: ph[0] || '', email: em[0] || '', address: vals(row, 'addr').join(', ').slice(0, 300)}, cf = {};
      if (!c.name && !c.phone) { bad.push({row: row, m: 'нет имени и телефона'}); return; }
      defs.forEach(function (f) {
        var v = vals(row, 'cf:' + f.k)[0]; if (!v) return;
        var x = cfVal(f, v); if (x == null) { lost++; extra.push(f.n + ': ' + v); } else cf[f.k] = x;
      });
      W.cols.forEach(function (col) { if (col.to === 'new' && col.k) { var v = String(row.v[col.i] || '').trim(); if (!v) return;
        var x = cfVal({k: col.k, n: col.n, t: col.t}, v); if (x == null) { lost++; extra.push(col.n + ': ' + v); } else cf[col.k] = x; } });
      var txt = vals(row, 'note').concat(extra).join('\n').slice(0, 3000);
      if (W.kind === 'c') {
        c.notes = txt; c.cf = cf; var b = date(vals(row, 'bday')[0]); if (b) c.birthday = ymd(b);
        var kk = ph10(c.phone) || low(c.email) || low(c.name); if (seen[kk]) merged++; seen[kk] = 1;
        out.push({i: row.n, c: c, src: row}); return;
      }
      var id = vals(row, 'id')[0] || '', key;
      if (id) {
        key = W.src + ':' + id + (W.src === 'xls' ? ':' + ph10(c.phone) + ':' + low(c.name) : '');
        if (seen[key]) { merged++; return; }   // сделка с товарами занимает несколько строк
        seen[key] = 1;
        if (nums[id] && nums[id] === (ph10(c.phone) || low(c.name))) { W.own++; return; }   // такая сделка уже есть: перенесена раньше или выгружена отсюда же
      } else {
        key = W.src + ':h' + hash([c.phone, c.name, vals(row, 'title')[0], vals(row, 'total')[0], vals(row, 'at')[0]].join('|')); seen[key] = (seen[key] || 0) + 1;
        if (seen[key] > 1) key += '#' + seen[key];
      }
      var st = vals(row, 'status')[0] || '', rs = vals(row, 'resp')[0] || '', at = date(vals(row, 'at')[0]), cl = date(vals(row, 'closed')[0]);
      var d = {key: key.slice(0, 200), num: id, title: vals(row, 'title')[0] || '', total: money(vals(row, 'total')[0]), status: W.st[st] || W.st[''] || 'new',
        resp: W.rs[rs] || '', reason: vals(row, 'reason')[0] || '', note: txt, cf: cf};
      if (at) d.at = at.toISOString();
      if (cl && (d.status === 'done' || d.status === 'lost')) d.closed = cl.toISOString();
      out.push({i: row.n, c: c, d: d, src: row});
    });
    W.out = out; W.bad = bad; W.merged = merged; W.lost = lost;
  }

  /* ══════════ стадии и сотрудники ══════════ */
  function guessStage(s) {
    var L = kpStages(), x = L.filter(function (z) { return low(z.n) === low(s); })[0]; if (x) return x.k;
    s = low(s);
    if (/не реализ|отказ|провал|проигр|нецелев|спам|lost/.test(s)) return 'lost';
    if (/успешн|выполнен|завершен|оплачен|won/.test(s)) return 'done';
    var k = /переговор|соглас|договор|решени/.test(s) ? 'agree' : /предложен|(^| )кп( |$)|счет/.test(s) ? 'sent' : /в работе|монтаж|работ/.test(s) ? 'prog' : 'new';
    return L.some(function (z) { return z.k === k; }) ? k : 'new';
  }
  function team() {
    var a = []; function add(n) { n = String(n || '').trim(); if (n && a.indexOf(n) < 0) a.push(n); }
    if (window.currentKeyData) add(currentKeyData.master_name);
    (window.teamData || []).forEach(function (e) { if (e.role !== 'warehouse' && e.role !== 'accountant') add(e.name); });
    return a;
  }
  function uniq(k) { var m = {}, o = []; W.rows.forEach(function (r) { var v = vals(r, k)[0] || ''; if (!m[v]) { m[v] = {v: v, n: 0}; o.push(m[v]); } m[v].n++; }); return o.sort(function (a, b) { return (a.v ? 0 : 1) - (b.v ? 0 : 1) || b.n - a.n; }); }
  function mapPeople() {
    var T = team(); W.su = uniq('status'); W.ru = uniq('resp'); W.st = W.st || {}; W.rs = W.rs || {};
    W.su.forEach(function (u) { if (!W.st[u.v]) W.st[u.v] = u.v ? guessStage(u.v) : 'new'; });
    W.ru.forEach(function (u) { if (W.rs[u.v] == null) { var w = low(u.v).split(' ').sort().join(' '); W.rs[u.v] = u.v ? T.filter(function (n) { return low(n).split(' ').sort().join(' ') === w; })[0] || '' : ''; } });
  }

  /* ══════════ окно ══════════ */
  function steps() { return W.kind === 'd' ? ['Файл', 'Колонки', 'Стадии и сотрудники', 'Проверка'] : ['Файл', 'Колонки', 'Проверка']; }
  function lastStep() { return steps().length - 1; }
  function shell() {
    var ov = $('impDlg'); if (ov) return ov;
    ov = document.createElement('div'); ov.className = 'acc-ov'; ov.id = 'impDlg';
    ov.innerHTML = '<div class="acc-dlg imp-dlg" role="dialog" aria-modal="true" aria-label="Перенос данных"></div>';
    document.body.appendChild(ov); document.body.classList.add('acc-lock');
    ov.addEventListener('click', onClick); ov.addEventListener('change', onChange);
    ov.addEventListener('dragover', function (e) { var z = e.target.closest('.imp-drop'); if (e.dataTransfer) e.preventDefault(); if (z) z.classList.add('on'); });
    ov.addEventListener('dragleave', function (e) { var z = e.target.closest('.imp-drop'); if (z) z.classList.remove('on'); });
    ov.addEventListener('drop', function (e) { e.preventDefault(); var f = e.dataTransfer && e.dataTransfer.files[0]; if (f && W && W.step === 0 && !W.busy) pick(f); });
    return ov;
  }
  function close() {
    if (W && W.busy) return;
    var ov = $('impDlg'); if (ov) ov.remove(); W = null;
    if (!document.querySelector('.acc-ov')) document.body.classList.remove('acc-lock');
  }
  function opt(v, t, cur) { return '<option value="' + E(v) + '"' + (v === cur ? ' selected' : '') + '>' + E(t) + '</option>'; }
  function draw() {
    var ov = shell(), d = ov.querySelector('.imp-dlg'), S = steps();
    var h = '<button type="button" class="acc-x" data-i="close" aria-label="Закрыть"' + (W.busy ? ' disabled' : '') + '>×</button><div class="acc-t">Перенос данных ' + BETA + '</div>';
    if (W.done) h += doneHtml();
    else {
      h += '<p class="acc-s">Файл остаётся на вашем компьютере: в CRM попадут только выбранные колонки.</p><ol class="imp-steps">' + S.map(function (s, i) {
        return '<li class="' + (i === W.step ? 'on' : i < W.step ? 'ok' : '') + '"><i>' + (i < W.step ? '✓' : i + 1) + '</i><span>' + s + '</span></li>'; }).join('') + '</ol>';
      h += W.step === 0 ? fileHtml() : W.step === 1 ? colsHtml() : W.step === lastStep() ? checkHtml() : peopleHtml();
    }
    d.innerHTML = h;
  }
  function err() { return '<div class="acc-err imp-err"' + (W.err ? '' : ' hidden') + '>' + E(W.err || '') + '</div>'; }
  function card(a, v, t, s, on) { return '<button type="button" class="' + (on ? 'on' : '') + '" data-i="' + a + '" data-v="' + v + '" aria-pressed="' + !!on + '"><b>' + t + '</b><span>' + s + '</span></button>'; }
  function how() {
    var L;
    if (W.src === 'amo') L = W.kind === 'd'
      ? ['Откройте «Сделки». В «Поиск и фильтр» выберите «Все этапы», иначе закрытые сделки не попадут в файл.', 'Справа вверху нажмите «Ещё» → «Экспорт» → «По активному фильтру».', 'Выберите формат Excel и скачайте файл.']
      : ['Откройте «Контакты» и выберите контакты, компании или всё вместе.', 'Нажмите «Ещё» → «Экспорт».', 'Выберите формат Excel и скачайте файл.'];
    else if (W.src === 'b24') L = W.kind === 'd'
      ? ['Откройте «Сделки» и включите вид «Список». Проверьте, что фильтр показывает все нужные сделки.', 'Нажмите «Настройки» (шестерёнка) → «Экспорт в Excel».', 'Отметьте «Экспортировать все поля» и «Экспортировать все поля контактов и компаний», чтобы в файл попали телефоны.', 'Нажмите «Выполнить» и скачайте файл.']
      : ['Откройте «Контакты» в виде «Список».', 'Нажмите «Настройки» (шестерёнка) → «Экспорт в Excel».', 'Отметьте «Экспортировать все поля», нажмите «Выполнить» и скачайте файл.', 'В файл попадут контакты с отметкой «Участвует в экспорте контактов». На части тарифов Битрикс24 экспорта контактов нет.'];
    else L = ['Подойдёт любая таблица, где в первой строке — названия колонок, а в каждой следующей — одна запись.', 'Если таблицы нет, скачайте шаблон и заполните его.'];
    return '<div class="imp-how"><b>' + (W.src === 'xls' ? 'Какой нужен файл' : 'Как получить файл в ' + SRC[W.src]) + '</b><ol>' + L.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ol></div>';
  }
  function fileHtml() {
    var ks = hasDeals() ? ['d', 'c', 'p'] : ['c', 'p'];
    var h = '<div class="imp-l">Что переносим</div><div class="imp-cards n' + ks.length + '">' + ks.map(function (k) { return card('kind', k, KIND[k][0], KIND[k][1], W.kind === k); }).join('') + '</div>';
    if (W.kind === 'p') h += '<div class="imp-l">Раздел каталога</div><div class="imp-cards n3 is-low">' + Object.keys(TAB).map(function (t) { return card('tab', t, TAB[t], '', W.tab === t); }).join('') + '</div>';
    else h += '<div class="imp-l">Откуда</div><div class="imp-cards n3">' + card('src', 'amo', 'amoCRM', 'Файл выгрузки', W.src === 'amo') + card('src', 'b24', 'Битрикс24', 'Файл выгрузки', W.src === 'b24') +
      card('src', 'xls', 'Excel или другая программа', 'Любая таблица или наш шаблон', W.src === 'xls') + '</div>';
    h += how() + '<label class="imp-drop' + (W.file ? ' has' : '') + '"><input type="file" id="impFile" accept=".xlsx,.xls,.csv,.txt,.html,.htm"' + (W.busy ? ' disabled' : '') + '>' +
      (W.busy ? '<b>Читаю файл…</b><span>Большой файл может читаться до минуты</span>' : W.file ? '<b>' + E(W.file.name) + '</b><span>' + num(W.rows.length) + ' ' + pl(W.rows.length, 'строка', 'строки', 'строк') + '. Нажмите, чтобы выбрать другой</span>'
        : '<b>Выберите файл или перетащите сюда</b><span>Excel или CSV</span>') + '</label>' + err();
    return h + '<div class="imp-foot"><button type="button" class="btn btn-ghost" data-i="tpl">Скачать шаблон</button><span class="imp-sp"></span><button type="button" class="btn btn-primary" data-i="next"' + (W.file && !W.busy ? '' : ' disabled') + '>Далее</button></div>';
  }
  function colsHtml() {
    var T = targets(W.kind), D = cfDefs(W.kind), n = W.cols.filter(function (c) { return c.to; }).length;
    var h = '<p class="imp-p">CRM подобрала колонки по названиям. Проверьте и поправьте, если что-то не так.</p><div class="imp-map"><div class="imp-mh"><span>Колонка в файле</span><span>Пример</span><span>Куда в CRM</span></div>' +
      W.cols.map(function (c, j) {
        return '<div class="imp-mr' + (c.to ? '' : ' off') + '"><b>' + E(c.n) + '</b><span class="imp-ex" title="' + E(String(c.ex).slice(0, 300)) + '">' + E(String(c.ex).slice(0, 80)) + '</span><select data-col="' + j + '" aria-label="Куда перенести «' + E(c.n) + '»">' +
          opt('', 'Не переносить', c.to) + T.map(function (t) { return opt(t.k, t.n, c.to); }).join('') +
          (D.length ? '<optgroup label="Свои поля">' + D.map(function (f) { return opt('cf:' + f.k, f.n, c.to); }).join('') + '</optgroup>' : '') +
          (W.kind !== 'p' && window.kpCf ? opt('new', 'Создать своё поле', c.to) : '') + '</select></div>';
      }).join('') + '</div>';
    if (W.kind === 'd' && !has('at')) h += '<div class="pl-note">Дата создания не выбрана: сделки запишутся сегодняшним днём и попадут в «Аналитику» этого месяца.</div>';
    if (W.kind !== 'p' && !has('phone')) h += '<div class="pl-note">Телефон не выбран: CRM не сможет узнать клиентов, которые у вас уже есть, по номеру.</div>';
    return h + err() + foot('Переносим ' + n + ' ' + pl(n, 'колонку', 'колонки', 'колонок') + ' из ' + W.cols.length + (W.empty ? '. Пустые колонки скрыты: ' + W.empty : ''));
  }
  function foot(t, btn) {
    return '<div class="imp-foot"><span class="imp-ft">' + (t || '') + '</span><button type="button" class="btn btn-ghost" data-i="back"' + (W.busy ? ' disabled' : '') + '>Назад</button>' +
      (btn || '<button type="button" class="btn btn-primary" data-i="next">Далее</button>') + '</div>';
  }
  function peopleHtml() {
    var S = kpStages(), T = team();
    function tbl(a, b, list, f) { return '<div class="imp-map imp-map2"><div class="imp-mh"><span>' + a + '</span><span>' + b + '</span></div>' + list.map(f).join('') + '</div>'; }
    return tbl('Стадия в файле', 'Стадия у вас', W.su, function (u, i) {
      return '<div class="imp-mr"><b>' + E(u.v || 'Не указана') + '<small>' + nDeals(u.n) + '</small></b><select data-st="' + i + '" aria-label="Стадия">' + S.map(function (s) { return opt(s.k, s.n, W.st[u.v]); }).join('') + '</select></div>'; }) +
      tbl('Ответственный в файле', 'Сотрудник у вас', W.ru, function (u, i) {
        return '<div class="imp-mr"><b>' + E(u.v || 'Не указан') + '<small>' + nDeals(u.n) + '</small></b><select data-rs="' + i + '" aria-label="Ответственный">' + opt('', 'Без ответственного', W.rs[u.v]) + T.map(function (n) { return opt(n, n, W.rs[u.v]); }).join('') + '</select></div>'; }) +
      foot('Сотрудника нет в списке — добавьте его в «Сотрудниках» и вернитесь');
  }
  function preview() {
    var byP = {}, byE = {}, byN = {}, keys = {}, r = {add: 0, neu: 0, old: 0, rep: 0};
    (window.contactsData || []).forEach(function (c) { var p = ph10(c.phone), e = low(c.email); if (p) byP[p] = 1; else byN[low(c.name)] = 1; if (e) byE[e] = 1; });
    (window.historyData || []).forEach(function (h) { if (h.imp && h.imp.key) keys[h.imp.key] = 1; });
    var seenOld = {};
    W.out.forEach(function (x) {
      if (x.d) { if (keys[x.d.key]) { r.rep++; return; } r.add++; }
      var p = ph10(x.c.phone), e = low(x.c.email), n = low(x.c.name), k = p ? 'p' + p : e ? 'e' + e : 'n' + n, known = p ? byP[p] : e ? byE[e] : byN[n];
      if (known === 1) { if (!seenOld[k]) { seenOld[k] = 1; r.old++; } } else if (!known) { r.neu++; if (p) byP[p] = 2; else byN[n] = 2; if (e && !byE[e]) byE[e] = 2; }
    });
    r.rep += W.own; return r;
  }
  function tile(n, t, c) { return '<div class="imp-tile' + (c ? ' ' + c : '') + '"><b>' + num(n) + '</b><span>' + t + '</span></div>'; }
  function checkHtml() {
    var h, go, n;
    if (W.kind === 'p') {
      var p = W.pr; n = p.add.length + p.upd.length;
      h = '<p class="imp-p">До кнопки «Перенести» в CRM ничего не меняется.</p><div class="imp-tiles">' + tile(p.add.length, pl(p.add.length, 'новая позиция', 'новые позиции', 'новых позиций')) + tile(p.upd.length, 'обновим по названию') + tile(W.bad.length, pl(W.bad.length, 'строка', 'строки', 'строк') + ' с ошибкой', W.bad.length ? 'bad' : '') + '</div>';
      go = 'Перенести прайс';
    } else {
      var v = W.pv = preview(), dl = W.kind === 'd'; n = dl ? v.add : v.neu + v.old;
      h = '<p class="imp-p">До кнопки «Перенести» в CRM ничего не меняется.</p><div class="imp-tiles">' + (dl ? tile(v.add, pl(v.add, 'сделку', 'сделки', 'сделок') + ' добавим') : '') + tile(v.neu, pl(v.neu, 'новый клиент', 'новых клиента', 'новых клиентов')) +
        tile(v.old, pl(v.old, 'клиент', 'клиента', 'клиентов') + ' уже есть') + tile(W.bad.length, pl(W.bad.length, 'строка', 'строки', 'строк') + ' с ошибкой', W.bad.length ? 'bad' : '') + '</div>';
      if (v.old) h += '<div class="imp-l">Если такой клиент уже есть</div><div class="imp-cards n2">' + card('fill', '1', 'Дополнить пустые поля', 'Заполненное у вас не меняется', W.fill) + card('fill', '', 'Не трогать', dl ? 'Сделка привяжется, карточка клиента останется прежней' : 'Карточка клиента останется прежней', !W.fill) + '</div>';
      var L = [];
      if (v.rep) L.push('Уже есть в CRM и не повторятся: ' + nDeals(v.rep) + '.');
      if (W.merged) L.push(dl ? 'Одна сделка в нескольких строках файла: объединили ' + num(W.merged) + ' ' + pl(W.merged, 'строку', 'строки', 'строк') + '.' : 'Один клиент в нескольких строках файла: объединим ' + num(W.merged) + '.');
      if (W.lost) L.push('Не подошли к своим полям: ' + num(W.lost) + ' ' + pl(W.lost, 'значение', 'значения', 'значений') + '. Они сохранятся текстом в ' + (dl ? 'примечании' : 'заметках') + '.');
      if (dl) L.push('Оплаты не создаются: в «Итоги», зарплаты и долги клиентов эти сделки не попадут, пока по ним не появится выезд или оплата.');
      if (window.kpQuotesLoading) L.push('Старые сделки ещё загружаются, число повторов может вырасти.');
      if (L.length) h += '<ul class="imp-ul">' + L.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>';
      go = !n ? 'Перенести' : dl ? 'Перенести ' + nDeals(n).replace('сделка', 'сделку') : 'Перенести клиентов';
    }
    if (W.bad.length) h += '<div class="imp-badln"><span>' + num(W.bad.length) + ' ' + pl(W.bad.length, 'строку', 'строки', 'строк') + ' не перенесём: ' + E(badWhy()) + '.</span><button type="button" class="imp-link" data-i="bad">Скачать эти строки</button></div>';
    if (W.busy || W.at) h += '<div class="imp-prog"><i style="width:' + Math.round((W.at || 0) / Math.max(1, W.send ? W.send.length : 1) * 100) + '%"></i></div><p class="imp-p imp-pt">' + (W.busy ? 'Переносим: ' : 'Остановились: ') + num(W.at || 0) + ' из ' + num(W.send ? W.send.length : 0) + (W.busy ? '. Не закрывайте страницу.' : '.') + '</p>';
    h += err();
    var b = '<button type="button" class="btn btn-primary" data-i="go"' + (W.busy || !n ? ' disabled' : '') + '>' + (W.busy ? 'Переносим…' : W.id ? 'Продолжить' : go) + '</button>';
    if (W.id && !W.busy) return h + '<div class="imp-foot"><span class="imp-ft"></span><button type="button" class="btn btn-ghost" data-i="undo">Отменить перенос</button>' + b + '</div>';
    return h + foot(n ? '' : 'Переносить нечего', b);
  }
  function badWhy() { var m = {}; W.bad.forEach(function (b) { m[b.m] = 1; }); return Object.keys(m).slice(0, 3).join(', '); }
  function doneHtml() {
    var r = W.done, t, b;
    if (W.kind === 'p') { t = 'Новых позиций: ' + num(r.created) + ', обновлено: ' + num(r.updated) + '.'; b = 'Открыть каталог'; }
    else {
      t = (W.kind === 'd' ? 'Сделок добавлено: ' + num(r.deals) + '. ' : '') + 'Новых клиентов: ' + num(r.created) + ', дополнено: ' + num(r.updated) + '.' + (r.repeats ? ' Повторов пропущено: ' + num(r.repeats) + '.' : '');
      b = W.kind === 'd' ? 'Открыть сделки' : 'Открыть клиентов';
    }
    return '<div class="acc-ok"><div class="acc-ok-ic"><svg viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"/></svg></div><div class="acc-t">Перенос завершён</div><p class="acc-s">' + t + '</p></div>' +
      (W.bad.length ? '<div class="imp-badln"><span>Не перенесли строк: ' + num(W.bad.length) + ' (' + E(badWhy()) + ').</span><button type="button" class="imp-link" data-i="bad">Скачать эти строки</button></div>' : '') + err() +
      '<div class="imp-foot"><span class="imp-ft">Отменить можно в течение 7 дней</span><button type="button" class="btn btn-ghost" data-i="undo"' + (W.busy ? ' disabled' : '') + '>' + (W.busy ? 'Отменяем…' : 'Отменить перенос') + '</button><button type="button" class="btn btn-primary" data-i="open"' + (W.busy ? ' disabled' : '') + '>' + b + '</button></div>';
  }

  /* ══════════ действия ══════════ */
  function resetFile() { W.file = null; W.all = W.rows = []; W.cols = []; W.st = null; W.rs = null; W.err = ''; }
  async function pick(f) {
    resetFile(); W.busy = true; draw();
    var me = W, rows = null;
    try { await new Promise(function (ok) { setTimeout(ok, 30); }); rows = await readFile(f); } catch (e) { console.error('Перенос данных: файл не прочитан', e); }
    if (W !== me) return; W.busy = false;
    if (!rows) W.err = 'Не удалось прочитать файл. Откройте его в Excel, сохраните как .xlsx и выберите снова.';
    else if (rows.length < 2) W.err = 'В файле нет строк с данными: нужна строка с названиями колонок и хотя бы одна запись.';
    else { W.file = f; W.all = rows; mapCols(); if (!W.rows.length) { resetFile(); W.err = 'В файле нет строк с данными под названиями колонок.'; } }
    draw();
  }
  function next() {
    W.err = '';
    if (W.step === 1) {
      if (W.kind === 'p' && !has('name')) { W.err = 'Выберите колонку с названием позиции.'; draw(); return; }
      if (W.kind !== 'p' && !has('name') && !has('phone') && !has('org')) { W.err = 'Выберите колонку с именем клиента или телефоном.'; draw(); return; }
      if (!newFields()) { draw(); return; }
    }
    W.step++;
    if (W.kind === 'd' && W.step === 2) mapPeople();
    if (W.step === lastStep()) { W.own = 0; W.id = 0; W.at = 0; if (W.kind === 'p') buildPrice(); else build(); }
    draw(); var ov = $('impDlg'); if (ov) ov.scrollTop = 0;
  }
  // новые поля получают ключ и вид заранее, создаются только по кнопке «Перенести»
  function newFields() {
    var A = (window.kpCf ? kpCf.all(W.kind) : []).slice(), names = {}, mx = 0, add = W.cols.filter(function (c) { return c.to === 'new'; });
    A.forEach(function (f) { names[low(f.n)] = 1; mx = Math.max(mx, +String(f.k).slice(1) || 0); });
    if (A.length + add.length > 30) { W.err = 'Своих полей может быть не больше 30, сейчас ' + A.length + '. Уберите лишние колонки.'; return false; }
    add.forEach(function (c) { var n = c.n.slice(0, 56), b = n, i = 2; while (names[low(n)]) n = b + ' ' + i++; names[low(n)] = 1; c.k = 'f' + (++mx); c.fn = n; c.t = newType(c); });
    return true;
  }
  function buildPrice() {
    var T = targets('p'), cur = {}, D = kpCatalogData()[W.tab] || [], out = {add: [], upd: []}, seen = {}; W.bad = []; W.merged = W.lost = 0;
    D.forEach(function (it) { cur[kpCatalogKey(W.tab, it)] = 1; });
    W.rows.forEach(function (row) {
      var o = {}; T.forEach(function (t) { if (!has(t.k)) return; var v = vals(row, t.k)[0] || ''; o[t.k] = t.type === 'money' ? money2(v) : v; });
      if (!o.name) { W.bad.push({row: row, m: 'нет названия'}); return; }
      if (T.some(function (t) { return t.type === 'money' && o[t.k] == null && has(t.k); })) { W.bad.push({row: row, m: 'цена — не число'}); return; }
      var k = kpCatalogKey(W.tab, o); if (seen[k]) { Object.assign(seen[k], o); W.merged++; return; } seen[k] = o; (cur[k] ? out.upd : out.add).push(o);
    });
    W.pr = out;
  }
  function money2(v) { if (!String(v).trim()) return 0; var p = kpXlsx.parseNum(String(v).replace(/\u00a0/g, '')); if (p.ok) return p.v; return /\d/.test(v) ? money(v) : null; }
  function wait(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
  async function call(fn, args) {   // {ok, data} или {stop: текст} или {retry: true}
    var r; try { r = await sb.rpc(fn, rpcP(args)); } catch (e) { return {retry: true}; }
    if (r.error || !r.data) return {retry: true};
    if (r.data.ok === false) return /не успел/.test(r.data.message || '') ? {retry: true} : {stop: r.data.message || 'Не удалось перенести данные'};
    return {ok: true, data: r.data};
  }
  async function go() {
    var me = W; W.err = ''; W.busy = true;
    if (!W.id) W.send = W.kind === 'p' ? [1] : W.out.slice();
    draw();
    function stop(t) { if (W !== me) return; W.busy = false; W.err = t; draw(); }
    if (!W.id) {
      var add = W.cols.filter(function (c) { return c.to === 'new'; });
      if (add.length && !W.made) {
        var cf = {c: kpCf.all('c').slice(), d: kpCf.all('d').slice()};
        cf[W.kind] = cf[W.kind].concat(add.map(function (c) { return {k: c.k, n: c.fn, t: c.t}; }));
        var f = await call('kp_cfields_save', {p_defs: cf}); if (!f.ok) return stop(f.stop || 'Нет связи. Попробуйте ещё раз.');
        settings.cfields = f.data.cfields; W.made = true;
      }
      var s = await call('kp_import_start', {p_kind: W.kind, p_src: W.kind === 'p' ? 'xls' : W.src, p_file: W.file.name});
      if (!s.ok) return stop(s.stop || 'Нет связи. Попробуйте ещё раз.');
      W.id = s.data.id; W.at = 0; W.sum = {deals: 0, created: 0, updated: 0, repeats: W.own || 0};
    }
    var pn = 0, pu = 0;
    if (W.kind === 'p') {
      var P = W.pr, tab = W.tab;
      var ok = await kpCatalogEdit(function (cat) {
        var ix = {}; cat[tab].forEach(function (it) { ix[kpCatalogKey(tab, it)] = it; });
        P.add.concat(P.upd).forEach(function (o) { var it = ix[kpCatalogKey(tab, o)]; if (it) { Object.assign(it, o); pu++; } else { cat[tab].push(Object.assign({}, o)); pn++; } });
      });
      if (!ok) return stop('Не удалось сохранить каталог. Попробуйте ещё раз.');
      W.at = 1;
    } else {
      var size = BATCH, tries = 0;
      while (W.at < W.send.length) {
        var part = W.send.slice(W.at, W.at + size);
        var r = await call('kp_import_rows', {p_id: W.id, p_fill: !!W.fill, p_rows: part.map(function (x) { return x.d ? {i: x.i, c: x.c, d: x.d} : {i: x.i, c: x.c}; })});
        if (W !== me) return;
        if (r.stop) return stop(r.stop);
        if (r.retry) { if (++tries > 6) return stop('Связь прервалась. Перенесённое сохранено — нажмите «Продолжить».'); size = Math.max(10, Math.floor(size / 2)); await wait(1000 * tries); continue; }
        tries = 0; W.at += part.length; var d = r.data;
        ['deals', 'created', 'updated', 'repeats'].forEach(function (k) { W.sum[k] += +d[k] || 0; });
        (d.bad || []).forEach(function (b) { var x = part.filter(function (y) { return String(y.i) === String(b.i); })[0]; if (x) W.bad.push({row: x.src, m: b.m}); });
        progress();
      }
    }
    var fin = null; for (var i = 0; i < 4 && !(fin && fin.ok); i++) { fin = await call('kp_import_finish', {p_id: W.id, p_new: pn, p_upd: pu}); if (fin.stop) break; if (!fin.ok) await wait(1500); }
    if (!fin.ok) return stop(fin.stop || 'Связь прервалась. Нажмите «Продолжить».');
    W.done = {deals: fin.data.deals, created: fin.data.created, updated: fin.data.updated, repeats: W.sum.repeats};
    await reload(); if (W !== me) return; W.busy = false; draw();
  }
  function progress() {
    var b = document.querySelector('#impDlg .imp-prog i'), t = document.querySelector('#impDlg .imp-pt');
    if (b) b.style.width = Math.round(W.at / W.send.length * 100) + '%';
    if (t) t.textContent = 'Переносим: ' + num(W.at) + ' из ' + num(W.send.length) + '. Не закрывайте страницу.';
  }
  async function reload() { if (typeof loadUserData === 'function') await loadUserData(); drawCard(true); }
  async function undo(id, tick) {   // порциями; возвращает {removed, kept} или {err}
    var o = {q: 0, c: 0, kept: 0}, tries = 0;
    for (;;) {
      var r = await call('kp_import_undo', {p_id: id});
      if (r.stop) return {err: r.stop};
      if (r.retry) { if (++tries > 5) return {err: 'Связь прервалась. Нажмите «Отменить перенос» ещё раз.'}; await wait(1000 * tries); continue; }
      tries = 0; if (r.data.t === 'q') o.q += r.data.removed; else if (r.data.t === 'c') o.c += r.data.removed; o.kept += +r.data.kept || 0;
      if (tick) tick(r.data.left); if (!r.data.left) return o;
    }
  }
  function undoMsg(o) { note('Перенос отменён' + (o.kept ? '. Оставили записи, с которыми уже работали: ' + num(o.kept) : ' ✓')); }
  function ask(t, fn) { appConfirm(t, fn, 'Отменить перенос'); }

  async function onClick(e) {
    var b = e.target.closest('[data-i]'); if (!b || b.disabled || !W) return;
    var a = b.dataset.i, v = b.dataset.v;
    if (a === 'close') return close();
    if (a === 'kind') { if (W.kind !== v) { W.kind = v; resetFile(); draw(); } return; }
    if (a === 'src') { if (W.src !== v) { W.src = v; resetFile(); draw(); } return; }
    if (a === 'tab') { if (W.tab !== v) { W.tab = v; resetFile(); draw(); } return; }
    if (a === 'fill') { W.fill = !!v; draw(); return; }
    if (a === 'tpl') return template();
    if (a === 'next') return next();
    if (a === 'back') { W.err = ''; W.step--; draw(); return; }
    if (a === 'bad') return saveBad();
    if (a === 'go') return go();
    if (a === 'open') { var p = {d: 'deals', c: 'contacts', p: 'catalog'}[W.kind]; close(); if (typeof navTo === 'function') navTo(p); return; }
    if (a === 'undo') { var id = W.id; ask('Отменить перенос? Перенесённые записи, которые с тех пор не меняли, будут удалены.', async function () {
      if (!W) return; W.busy = true; W.err = ''; draw(); var o = await undo(id); W.busy = false; if (o.err) { W.err = o.err; draw(); return; } close(); await reload(); undoMsg(o); }); }
  }
  function onChange(e) {
    var t = e.target; if (!W) return;
    if (t.id === 'impFile') { if (t.files[0]) pick(t.files[0]); return; }
    if (t.dataset.col) {
      var c = W.cols[+t.dataset.col], x = targets(W.kind).filter(function (z) { return z.k === t.value; })[0];
      if (t.value && t.value !== 'new' && !(x && x.many)) W.cols.forEach(function (z) { if (z !== c && z.to === t.value) z.to = ''; });   // одно место — одна колонка
      c.to = t.value; W.made = false; W.err = ''; var ov = $('impDlg'), y = ov.scrollTop; draw(); ov.scrollTop = y;
      var s = ov.querySelector('select[data-col="' + t.dataset.col + '"]'); if (s) s.focus({preventScroll: true}); return;
    }
    if (t.dataset.st) W.st[W.su[+t.dataset.st].v] = t.value;
    if (t.dataset.rs) W.rs[W.ru[+t.dataset.rs].v] = t.value;
  }
  function saveBad() { kpXlsx.writeXlsx('Строки_с_ошибками.xlsx', 'Строки', [['Строка', 'Причина'].concat(W.hdr)].concat(W.bad.map(function (b) { return [b.row.n, b.m].concat(b.row.v); })), [8, 26]); }

  /* ══════════ шаблон и выгрузка: одни и те же колонки ══════════ */
  var DH = ['№ сделки', 'Название сделки', 'Имя клиента', 'Телефон', 'Почта', 'Адрес', 'Сумма сделки', 'Стадия', 'Ответственный', 'Дата создания', 'Причина отказа', 'Примечание'];
  var CH = ['Имя клиента', 'Телефон', 'Почта', 'Адрес', 'Заметки', 'Дата рождения'];
  var DW = [16, 34, 28, 20, 24, 34, 14, 18, 24, 14, 20, 34], CW = [30, 20, 26, 36, 36, 14];
  function cfHead(k) { return window.kpCf ? kpCf.csvHead(k) : []; }
  function template() {
    var how = ['Как заполнять шаблон', '', '1. Названия колонок в первой строке лучше не менять: по ним CRM сама поймёт, что куда.', '2. Одна строка — одна запись. Примеры удалите.', '3. Нужны имя или телефон клиента, остальное можно оставить пустым.', '4. Даты — ДД.ММ.ГГГГ, сумма — числом.'];
    if (W.kind === 'p') {
      var c = kpCatalogCols(W.tab); how[4] = '3. Обязательно только название.'; how[5] = '4. Цены — числом. Позиция с тем же названием обновится, новая добавится.';
      return kpXlsx.writeXlsx('Шаблон_Прайс_' + TAB[W.tab] + '.xlsx', TAB[W.tab], [c.map(function (x) { return x.label; }), c.map(function (x) { return x.ex[0]; }), c.map(function (x) { return x.ex[1]; })], c.map(function (x) { return x.k === 'name' ? 46 : 18; }), how);
    }
    var D = W.kind === 'd', x = cfHead(W.kind), z = x.map(function () { return ''; }), S = kpStages();
    kpXlsx.writeXlsx(D ? 'Шаблон_Сделки.xlsx' : 'Шаблон_Клиенты.xlsx', D ? 'Сделки' : 'Клиенты', D
      ? [DH.concat(x), ['101', 'Монтаж кондиционера', 'Иванов Иван', '+7 (900) 000-00-01', 'ivan@example.ru', 'ул. Примерная, 1', 25000, S[0].n, team()[0] || '', '15.03.2026', '', ''].concat(z), ['102', 'Обслуживание', 'ООО «Пример»', '+7 (900) 000-00-02', '', '', 8000, kpStName('done'), '', '20.04.2026', '', 'Звонить после 12'].concat(z)]
      : [CH.concat(x), ['Иванов Иван', '+7 (900) 000-00-01', 'ivan@example.ru', 'ул. Примерная, 1', '', '15.03.1985'].concat(z), ['ООО «Пример»', '+7 (900) 000-00-02', '', '', 'Звонить после 12', ''].concat(z)], D ? DW : CW, how);
  }
  function ru(s) { var d = date(s) || (s ? new Date(s) : null); return d && !isNaN(d) ? p2(d.getDate()) + '.' + p2(d.getMonth() + 1) + '.' + d.getFullYear() : ''; }
  function stamp() { return ymd(new Date()); }
  function exportDeals() {
    if (window.kpQuotesLoading) return note('Старые сделки ещё загружаются. Повторите через несколько секунд.', 'error');
    var L = (window.historyData || []).filter(function (h) { return !h.spam; }); if (!L.length) return note('Сделок пока нет', 'error');
    var x = cfHead('d');
    kpXlsx.writeXlsx('Сделки_' + stamp() + '.xlsx', 'Сделки', [DH.concat(x)].concat(L.map(function (h) {
      var c = h.client || {}, s = (h.services || [])[0] || (h.equipment || [])[0] || {};
      return [String(h.num || ''), h.title || s.name || '', h.clientName || '', h.clientPhone || '', c.email || '', c.addr || h.clientAddress || '', Math.round(+h.total || 0), kpStName(h.status), h.responsible_name || '', ru(h.date), (h.lost && kpStKey(h.status) === 'lost' && h.lost.reason) || '', (h.imp && h.imp.note) || ''].concat(x.length ? kpCf.csvVals('d', h.cf) : []);
    })), DW);
  }
  function exportClients() {
    var L = window.contactsData || []; if (!L.length) return note('Клиентов пока нет', 'error');
    var x = cfHead('c');
    kpXlsx.writeXlsx('Клиенты_' + stamp() + '.xlsx', 'Клиенты', [CH.concat(x)].concat(L.map(function (c) { return [c.name || '', c.phone || '', c.email || '', c.address || '', c.notes || '', ru(c.birthday)].concat(x.length ? kpCf.csvVals('c', c.cf) : []); })), CW);
  }

  /* ══════════ карточка в «Настройках» ══════════ */
  var list = null, busyCard = 0;
  function cardEl() {
    var c = $('importCard'); if (c) return c;
    var page = $('page-settings'); if (!page) return null;
    c = document.createElement('div'); c.className = 'card'; c.id = 'importCard';
    var before = $('auditCard'); if (before && before.parentNode === page) page.insertBefore(c, before); else page.appendChild(c);
    c.innerHTML = '<div class="card-title"><span class="icon"></span>Перенос данных ' + BETA + '</div><p class="settings-note">Клиенты, сделки и прайс из amoCRM, Битрикс24 или Excel. И наоборот: выгрузка ваших данных в Excel для другой программы.</p>' +
      '<div class="lead-btns"><button type="button" class="btn btn-primary btn-sm" data-ic="open">Перенести данные</button><button type="button" class="btn btn-ghost btn-sm" data-ic="xd">Выгрузить сделки</button><button type="button" class="btn btn-ghost btn-sm" data-ic="xc">Выгрузить клиентов</button></div><div class="imp-log"></div>';
    c.addEventListener('click', function (e) {
      var b = e.target.closest('[data-ic]'); if (!b || b.disabled) return; var a = b.dataset.ic;
      if (a === 'open') open(); if (a === 'xd') exportDeals(); if (a === 'xc') exportClients();
      if (a === 'undo') { var id = +b.dataset.id; ask('Отменить перенос? Перенесённые записи, которые с тех пор не меняли, будут удалены.', async function () {
        busyCard = id; logHtml(); var o = await undo(id); busyCard = 0; if (o.err) { logHtml(); note(o.err, 'error'); return; } undoMsg(o); await reload(); }); }
    });
    return c;
  }
  function logHtml() {
    var h = document.querySelector('#importCard .imp-log'); if (!h) return;
    h.innerHTML = (list || []).map(function (x) {
      var w = x.kind === 'd' ? 'сделок ' + num(x.deals) + ', новых клиентов ' + num(x.created) : x.kind === 'c' ? 'новых клиентов ' + num(x.created) + ', дополнено ' + num(x.updated) : 'прайс: новых ' + num(x.created) + ', обновлено ' + num(x.updated);
      return '<div class="imp-lr"><div><b>' + E(x.kind === 'p' ? 'Прайс из Excel' : KIND[x.kind][0] + ' из ' + SRC[x.src]) + '</b><span>' + E(ru(x.at) + ' · ' + x.who + ' · ' + w) + '</span></div>' +
        (x.undone ? '<em>Отменён</em>' : x.can ? '<button type="button" class="btn btn-ghost btn-sm" data-ic="undo" data-id="' + (+x.id) + '"' + (busyCard ? ' disabled' : '') + '>' + (busyCard === x.id ? 'Отменяем…' : 'Отменить') + '</button>' : '') + '</div>';
    }).join('');
  }
  async function drawCard(force) {
    var c = cardEl(); if (!c) return; var b = boss(); c.style.display = b ? '' : 'none'; if (!b) return;
    c.querySelector('[data-ic="xd"]').hidden = !hasDeals();
    if (!force && !document.querySelector('#page-settings.active')) return;
    var r = await call('kp_import_list', {}); if (r.ok) { list = r.data.items; logHtml(); }
  }

  function open(kind) {
    if (!boss()) return note('Переносить данные могут директор и администратор', 'error');
    if (typeof loadCatalogFromServer === 'function') loadCatalogFromServer();
    W = {kind: kind && (kind !== 'd' || hasDeals()) ? kind : hasDeals() ? 'd' : 'c', src: 'amo', tab: 'works', step: 0, fill: true, all: [], rows: [], cols: [], bad: [], own: 0};
    draw();
  }
  window.kpImpOpen = open;

  /* ══════════ кнопки в разделах, карточка сделки ══════════ */
  function dealsBtn() {
    var hdr = document.querySelector('#page-deals .page-header-row'), b = $('impDealsBtn'); if (!hdr) return;
    if (!boss()) { if (b) b.remove(); return; } if (b) return;
    b = document.createElement('button'); b.type = 'button'; b.id = 'impDealsBtn'; b.className = 'btn btn-ghost btn-sm imp-hb'; b.innerHTML = 'Импорт ' + BETA;
    b.addEventListener('click', function () { open('d'); });
    hdr.insertBefore(b, hdr.querySelector('.btn-primary'));
  }
  function init() {
    // менеджеру — прежняя загрузка клиентов из нашего CSV, директору и администратору — общее окно
    var old = window.importContacts;
    window.importContacts = function () { if (boss()) open('c'); else if (old) old(); };
    var sp = window.showPage;
    if (typeof sp === 'function') {
      window.showPage = function (p) { var r = sp.apply(this, arguments); if (p === 'settings') drawCard(); if (p === 'deals') dealsBtn(); return r; };
      Object.keys(sp).forEach(function (k) { window.showPage[k] = sp[k]; });   // отметки других модулей, чтобы они не оборачивали второй раз
    }
    if (typeof kpDealBlock === 'function') kpDealBlock('imp', -8, function (h, slot) {
      if (!h.imp) { slot.innerHTML = ''; return; }
      slot.innerHTML = '<div class="imp-deal"><b>Перенесена из ' + E(SRC[h.imp.src] || 'Excel') + (h.imp.at ? ' ' + ru(h.imp.at) : '') + '</b>' + (h.imp.note ? '<p>' + E(h.imp.note) + '</p>' : '') + '</div>';
    });
    window.addEventListener('beforeunload', function (e) { if (W && W.busy && W.id) { e.preventDefault(); e.returnValue = ''; } });
    cardEl(); dealsBtn();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
