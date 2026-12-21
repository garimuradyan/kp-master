/* Свои поля клиента и сделки (пункт 29.2, migration_71, решение владельца 21.12.2026).
   Описание — settings.cfields {c: [...], d: [...]}, поле {k, n, t, o: [{i, n, off}], req, flt, col, kp, off}.
   Значения: клиента — contacts.cf, сделки — quotes.data.cf. Меняет описание только kp_cfields_save (директор/админ).
   В КП клиенту — только поля сделки с галочкой «Показывать клиенту в КП» (kp); остальное — внутреннее.
   Обработчики — свои (addEventListener), без data-kp-click. */
(function () {
  'use strict';

  var TYPES = [['text', 'Текст'], ['num', 'Число'], ['date', 'Дата'], ['list', 'Список'], ['multi', 'Несколько из списка'], ['bool', 'Да / Нет'], ['phone', 'Телефон'], ['url', 'Ссылка']];
  var TNAME = {}; TYPES.forEach(function (t) { TNAME[t[0]] = t[1]; });
  var MAX = 30;
  var KIND = { c: 'Клиент', d: 'Сделка' };

  function E(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function msg(t, k) { if (typeof toast === 'function') toast(t, k || 'success'); }
  function rpcP(x) { return Object.assign(typeof rpcAuthParams === 'function' ? rpcAuthParams() : {}, x || {}); }
  function clone(o) { return JSON.parse(JSON.stringify(o == null ? null : o)); }
  function role() { var r = typeof getCrmRole === 'function' ? getCrmRole() : ''; r = document.body.dataset.crmRole || r; return typeof kpNormRole === 'function' ? kpNormRole(r) : r; }
  function boss() { var r = role(); return !r || r === 'director' || r === 'admin' || r === 'superadmin'; }
  function canFill() { return boss() || role() === 'manager'; }
  function plural(n, a, b, c) { var m = n % 10, h = n % 100; return m === 1 && h !== 11 ? a : m >= 2 && m <= 4 && (h < 10 || h >= 20) ? b : c; }

  function all(kind) { var c = window.settings && settings.cfields; return c && Array.isArray(c[kind]) ? c[kind] : []; }
  function defs(kind) { return all(kind).filter(function (f) { return !f.off; }); }
  function empty(v) { return v == null || v === '' || (Array.isArray(v) && !v.length) || (typeof v === 'string' && !v.trim()); }
  function opt(f, id) { var o = (f.o || []).filter(function (x) { return x.i === id; })[0]; return o; }
  function fmt(f, v) {
    if (empty(v)) return '';
    switch (f.t) {
      case 'num': var n = Number(v); return isFinite(n) ? n.toLocaleString('ru-RU', { maximumFractionDigits: 4 }) : String(v);
      case 'date': var m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? m[3] + '.' + m[2] + '.' + m[1] : String(v);
      case 'bool': return v === true ? 'Да' : v === false ? 'Нет' : '';
      case 'list': var o = opt(f, v); return o ? o.n : '';
      case 'multi': return (Array.isArray(v) ? v : []).map(function (id) { var o = opt(f, id); return o ? o.n : ''; }).filter(Boolean).join(', ');
      default: return String(v);
    }
  }
  function nextKey(list, pre) {
    var n = 0; list.forEach(function (x) { var m = String(x[pre === 'f' ? 'k' : 'i'] || '').match(/^\w(\d+)$/); if (m) n = Math.max(n, +m[1]); });
    return pre + (n + 1);
  }

  /* ── поля ввода ── */
  function input(f, v, pfx) {
    var id = pfx + f.k, req = f.req ? ' <i class="cf-req">*</i>' : '', h = '<div class="field cf-f" data-cf-k="' + E(f.k) + '" data-cf-t="' + f.t + '">';
    if (f.t === 'multi') {
      h += '<label>' + E(f.n) + req + '</label><div class="cf-multi">';
      var sel = Array.isArray(v) ? v : [];
      (f.o || []).forEach(function (o) {
        if (o.off && sel.indexOf(o.i) < 0) return;
        h += '<label class="ch-check cf-ch"><input type="checkbox" value="' + E(o.i) + '"' + (sel.indexOf(o.i) >= 0 ? ' checked' : '') + '><span>' + E(o.n) + '</span></label>';
      });
      return h + '</div></div>';
    }
    h += '<label for="' + E(id) + '">' + E(f.n) + req + '</label>';
    if (f.t === 'list' || f.t === 'bool') {
      h += '<select id="' + E(id) + '"><option value="">—</option>';
      if (f.t === 'bool') h += '<option value="1"' + (v === true ? ' selected' : '') + '>Да</option><option value="0"' + (v === false ? ' selected' : '') + '>Нет</option>';
      else (f.o || []).forEach(function (o) { if (o.off && o.i !== v) return; h += '<option value="' + E(o.i) + '"' + (o.i === v ? ' selected' : '') + '>' + E(o.n) + '</option>'; });
      return h + '</select></div>';
    }
    var a = f.t === 'date' ? 'type="date"' : f.t === 'num' ? 'type="text" inputmode="decimal" maxlength="20"' : f.t === 'phone' ? 'type="tel" maxlength="20"' : f.t === 'url' ? 'type="url" maxlength="300" placeholder="https://"' : 'type="text" maxlength="500"';
    return h + '<input id="' + E(id) + '" ' + a + ' value="' + E(v == null ? '' : v) + '"></div>';
  }
  function inputs(list, vals, pfx) { vals = vals || {}; return '<div class="cf-grid">' + list.map(function (f) { return input(f, vals[f.k], pfx); }).join('') + '</div>'; }
  // прочитать поля из блока: {ключ: значение|null}; false — ошибка (сообщение уже показано)
  function read(box, kind) {
    var out = {}, bad = '';
    [].forEach.call(box.querySelectorAll('.cf-f'), function (el) {
      if (bad) return;
      var k = el.dataset.cfK, t = el.dataset.cfT, f = all(kind).filter(function (x) { return x.k === k; })[0], v = null;
      if (!f) return;
      if (t === 'multi') { v = [].map.call(el.querySelectorAll('input:checked'), function (x) { return x.value; }); if (!v.length) v = null; }
      else {
        var i = el.querySelector('input,select'), s = i ? String(i.value || '').trim() : '';
        if (t === 'bool') v = s === '1' ? true : s === '0' ? false : null;
        else if (t === 'num') { if (s) { var n = s.replace(/\s/g, '').replace(',', '.'); if (!/^-?\d{1,12}(\.\d{1,4})?$/.test(n)) bad = 'Поле «' + f.n + '»: нужно число'; else v = +n; } }
        else if (t === 'phone') { if (s && !/^[0-9 +()\-]{1,20}$/.test(s)) bad = 'Поле «' + f.n + '»: неверный телефон'; else v = s || null; }
        else if (t === 'url') { if (s && (/\s/.test(s) || /^(javascript|data|vbscript):/i.test(s))) bad = 'Поле «' + f.n + '»: неверная ссылка'; else v = s || null; }
        else v = s || null;
      }
      if (!bad && f.req && v == null) bad = 'Заполните поле «' + f.n + '»';
      out[k] = v;
    });
    if (bad) { msg(bad, 'error'); return false; }
    return out;
  }
  function merge(old, vals) { var r = Object.assign({}, old || {}); Object.keys(vals || {}).forEach(function (k) { if (vals[k] == null) delete r[k]; else r[k] = vals[k]; }); return r; }
  function kv(list, vals) {
    return list.map(function (f) { var s = fmt(f, (vals || {})[f.k]); return s ? '<span>' + E(f.n) + '</span><b>' + (f.t === 'url' && /^https?:\/\//i.test(s) ? '<a href="' + E(s) + '" target="_blank" rel="noopener noreferrer">' + E(s) + '</a>' : E(s)) + '</b>' : ''; }).join('');
  }

  /* ── карточка клиента ── */
  function contactSec() {
    var m = document.getElementById('contactModal'); if (!m) return null;
    var s = document.getElementById('cfContactSec');
    if (!s) {
      s = document.createElement('div'); s.id = 'cfContactSec'; s.className = 'cf-sec';
      var act = m.querySelector('.modal-actions'); if (act) act.parentNode.insertBefore(s, act); else m.querySelector('.kp-modal-box').appendChild(s);
    }
    return s;
  }
  function contactFill(c) {
    var s = contactSec(); if (!s) return;
    var list = defs('c');
    s.hidden = !list.length;
    s.innerHTML = list.length ? '<div class="cf-h">Дополнительно</div>' + inputs(list, c && c.cf, 'cfc-') : '';
  }
  // для saveContact: undefined — полей нет (cf не отправлять), false — ошибка
  function contactRead(cid) {
    var s = document.getElementById('cfContactSec');
    if (!s || s.hidden || !defs('c').length) return undefined;
    var v = read(s, 'c'); if (v === false) return false;
    var c = cid ? (window.contactsData || []).filter(function (x) { return x.id === cid; })[0] : null;
    return merge(c && c.cf, v);
  }

  /* ── форма КП: поля сделки «в КП» ── */
  var formCf = {};
  function kpDefs() { return defs('d').filter(function (f) { return f.kp; }); }
  function formBox() {
    var notes = document.getElementById('c-notes'); if (!notes) return null;
    var w = document.getElementById('cfKpWrap');
    if (!w) {
      var fld = notes.closest('.field');
      w = document.createElement('div'); w.id = 'cfKpWrap'; w.className = 'field span2 cf-kp';
      fld.parentNode.insertBefore(w, fld.nextSibling);
      w.addEventListener('input', formSync); w.addEventListener('change', formSync);
    }
    return w;
  }
  function formRender() {
    var w = formBox(); if (!w) return;
    var list = kpDefs();
    w.hidden = !list.length;
    w.innerHTML = list.length ? '<div class="cf-h">Об объекте<small>видно клиенту в КП</small></div>' + inputs(list, formCf, 'cfk-') : '';
    var ro = document.getElementById('c-addr'); if (ro && ro.hasAttribute('readonly')) [].forEach.call(w.querySelectorAll('input,select'), function (x) { x.disabled = true; });
  }
  function formSync() {
    var w = document.getElementById('cfKpWrap'); if (!w || w.hidden) return;
    var v = {};
    [].forEach.call(w.querySelectorAll('.cf-f'), function (el) {   // без проверки — только запомнить
      var k = el.dataset.cfK, t = el.dataset.cfT;
      if (t === 'multi') { var a = [].map.call(el.querySelectorAll('input:checked'), function (x) { return x.value; }); v[k] = a.length ? a : null; return; }
      var i = el.querySelector('input,select'), s = i ? String(i.value || '').trim() : '';
      v[k] = t === 'bool' ? (s === '1' ? true : s === '0' ? false : null) : t === 'num' ? (s && isFinite(+s.replace(/\s/g, '').replace(',', '.')) ? +s.replace(/\s/g, '').replace(',', '.') : (s || null)) : (s || null);
    });
    formCf = merge(formCf, v);
  }
  // перед сохранением КП: проверить и положить в entry.cf
  function formApply(entry) {
    var w = document.getElementById('cfKpWrap');
    if (w && !w.hidden) { var v = read(w, 'd'); if (v === false) { if (typeof nextStep === 'function') nextStep(1); return false; } formCf = merge(formCf, v); }
    entry.cf = merge(entry.cf, formCf);
    Object.keys(entry.cf).forEach(function (k) { if (!all('d').some(function (f) { return f.k === k; })) delete entry.cf[k]; });
    return true;
  }
  function kpRows() {
    formSync();
    return kpDefs().map(function (f) { return [f.n, fmt(f, formCf[f.k])]; }).filter(function (r) { return r[1]; });
  }

  /* ── фильтры ── */
  var F = { c: {}, d: {} };
  function active(kind) { return Object.keys(F[kind]).filter(function (k) { return defs(kind).some(function (f) { return f.k === k && f.flt; }); }); }
  function match(kind, cf) {
    var keys = active(kind); if (!keys.length) return true; cf = cf || {};
    return keys.every(function (k) {
      var f = all(kind).filter(function (x) { return x.k === k; })[0], c = F[kind][k], v = cf[k];
      if (f.t === 'list') return c.indexOf(v) >= 0;
      if (f.t === 'multi') return Array.isArray(v) && v.some(function (x) { return c.indexOf(x) >= 0; });
      if (f.t === 'bool') return c === 'n' ? v !== true : v === true;
      if (f.t === 'num') { if (empty(v)) return false; var n = +v; return (c.a === '' || n >= +c.a) && (c.b === '' || n <= +c.b); }
      if (f.t === 'date') { if (empty(v)) return false; return (!c.a || v >= c.a) && (!c.b || v <= c.b); }
      return !empty(v) && String(v).toLowerCase().indexOf(String(c).toLowerCase()) >= 0;
    });
  }
  function filter(kind, list) { return active(kind).length ? list.filter(function (x) { return match(kind, kind === 'd' ? x.cf : x.cf); }) : list; }
  function chipText(kind, k) {
    var f = all(kind).filter(function (x) { return x.k === k; })[0], c = F[kind][k];
    if (f.t === 'list' || f.t === 'multi') return f.n + ': ' + c.map(function (i) { var o = opt(f, i); return o ? o.n : ''; }).join(', ');
    if (f.t === 'bool') return f.n + ': ' + (c === 'n' ? 'нет' : 'да');
    if (f.t === 'num' || f.t === 'date') { var a = f.t === 'date' ? fmt(f, c.a) : c.a, b = f.t === 'date' ? fmt(f, c.b) : c.b; return f.n + ': ' + (a && b ? a + ' – ' + b : a ? 'от ' + a : 'до ' + b); }
    return f.n + ': «' + c + '»';
  }
  function barHtml(kind) {
    var fl = defs(kind).filter(function (f) { return f.flt; });
    if (!fl.length) return '';
    var ch = active(kind).map(function (k) { return '<span class="cf-chip">' + E(chipText(kind, k)) + '<button type="button" data-cf-a="unf" data-k="' + E(k) + '" aria-label="Убрать фильтр">✕</button></span>'; }).join('');
    return '<button type="button" class="btn btn-ghost btn-sm cf-fbtn' + (ch ? ' is-on' : '') + '" data-cf-a="fpop">' +
      '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 5h18l-7 8v6l-4 2v-8z"/></svg> Фильтр' +
      (ch ? ' · ' + active(kind).length : '') + '</button>' + ch;
  }
  function bars() {
    [['c', 'contacts'], ['d', 'deals']].forEach(function (p) {
      var kind = p[0], b = document.getElementById('cfBar-' + kind);
      if (!b) {
        var host = kind === 'c' ? document.querySelector('#page-contacts .contacts-toolbar') : document.querySelector('#page-deals .deals-ftab-row');
        if (!host) return;
        b = document.createElement('div'); b.id = 'cfBar-' + kind; b.className = 'cf-bar'; b.dataset.kind = kind;
        if (kind === 'c') host.parentNode.insertBefore(b, host.nextSibling); else host.parentNode.parentNode.insertBefore(b, host.parentNode.nextSibling);
        b.addEventListener('click', barClick);
      }
      b.innerHTML = barHtml(kind); b.hidden = !b.innerHTML;
    });
  }
  function rerender(kind) {
    if (kind === 'c' && typeof renderContacts === 'function') { var s = document.getElementById('contactsSearch'); renderContacts(s ? s.value : ''); }
    if (kind === 'd' && typeof renderDealsPage === 'function') { if (typeof _dealsShown !== 'undefined') window._dealsShown = 100; renderDealsPage(); }
    bars();
  }
  function barClick(e) {
    var b = e.target.closest('[data-cf-a]'); if (!b) return;
    var kind = this.dataset.kind;
    if (b.dataset.cfA === 'unf') { delete F[kind][b.dataset.k]; rerender(kind); return; }
    if (b.dataset.cfA === 'fpop') pop(kind, b);
  }
  function pop(kind, btn) {
    var old = document.getElementById('cfPop'); if (old) { old.remove(); if (old.dataset.kind === kind) return; }
    var fl = defs(kind).filter(function (f) { return f.flt; });
    var p = document.createElement('div'); p.id = 'cfPop'; p.className = 'cf-pop'; p.dataset.kind = kind;
    var h = '<div class="cf-pop-t">Фильтр по своим полям</div><div class="cf-pop-b">';
    fl.forEach(function (f) {
      var c = F[kind][f.k];
      h += '<div class="cf-pf" data-k="' + E(f.k) + '" data-t="' + f.t + '"><div class="cf-pl">' + E(f.n) + '</div>';
      if (f.t === 'list' || f.t === 'multi') h += '<div class="cf-multi">' + (f.o || []).filter(function (o) { return !o.off; }).map(function (o) { return '<label class="ch-check cf-ch"><input type="checkbox" value="' + E(o.i) + '"' + (c && c.indexOf(o.i) >= 0 ? ' checked' : '') + '><span>' + E(o.n) + '</span></label>'; }).join('') + '</div>';
      else if (f.t === 'bool') h += '<select><option value="">Все</option><option value="y"' + (c === 'y' ? ' selected' : '') + '>Да</option><option value="n"' + (c === 'n' ? ' selected' : '') + '>Нет</option></select>';
      else if (f.t === 'num' || f.t === 'date') { var ty = f.t === 'date' ? 'date' : 'text" inputmode="decimal'; h += '<div class="cf-range"><input type="' + ty + '" data-r="a" placeholder="от" value="' + E(c ? c.a : '') + '"><span>—</span><input type="' + ty + '" data-r="b" placeholder="до" value="' + E(c ? c.b : '') + '"></div>'; }
      else h += '<input type="text" maxlength="60" placeholder="Содержит…" value="' + E(c || '') + '">';
      h += '</div>';
    });
    h += '</div><div class="cf-pop-f"><button type="button" class="btn btn-ghost btn-sm" data-p="clear">Сбросить</button><button type="button" class="btn btn-primary btn-sm" data-p="go">Показать</button></div>';
    p.innerHTML = h;
    document.body.appendChild(p);
    var r = btn.getBoundingClientRect(), w = Math.min(340, window.innerWidth - 24);
    p.style.width = w + 'px';
    p.style.left = Math.max(12, Math.min(r.left + window.scrollX, window.scrollX + window.innerWidth - w - 12)) + 'px';
    p.style.top = (r.bottom + window.scrollY + 6) + 'px';
    p.addEventListener('click', function (e) {
      var a = e.target.closest('[data-p]'); if (!a) return;
      if (a.dataset.p === 'clear') { F[kind] = {}; p.remove(); rerender(kind); return; }
      var nf = {};
      [].forEach.call(p.querySelectorAll('.cf-pf'), function (el) {
        var k = el.dataset.k, t = el.dataset.t;
        if (t === 'list' || t === 'multi') { var v = [].map.call(el.querySelectorAll('input:checked'), function (x) { return x.value; }); if (v.length) nf[k] = v; }
        else if (t === 'bool') { var s = el.querySelector('select').value; if (s) nf[k] = s; }
        else if (t === 'num' || t === 'date') {
          var A = el.querySelector('[data-r=a]').value.trim().replace(',', '.'), B = el.querySelector('[data-r=b]').value.trim().replace(',', '.');
          if (t === 'num') { if (A && !isFinite(+A)) A = ''; if (B && !isFinite(+B)) B = ''; }
          if (A || B) nf[k] = { a: A, b: B };
        } else { var x = el.querySelector('input').value.trim(); if (x) nf[k] = x; }
      });
      F[kind] = nf; p.remove(); rerender(kind);
    });
    setTimeout(function () {
      function out(e) { if (!p.isConnected) { document.removeEventListener('mousedown', out); return; } if (!p.contains(e.target) && !e.target.closest('[data-cf-a="fpop"]')) { p.remove(); document.removeEventListener('mousedown', out); } }
      document.addEventListener('mousedown', out);
    }, 0);
  }

  /* ── колонки в списках ── */
  function cols(kind) { return defs(kind).filter(function (f) { return f.col; }); }
  function cells(kind, cf) { return cols(kind).map(function (f) { var s = fmt(f, (cf || {})[f.k]); return '<td class="cf-td" data-label="' + E(f.n) + '">' + (s ? E(s) : '<span class="contact-empty">—</span>') + '</td>'; }).join(''); }
  function head(table, kind, beforeLast) {
    var tr = table && table.querySelector('thead tr'); if (!tr) return;
    [].forEach.call(tr.querySelectorAll('.cf-th'), function (x) { x.remove(); });
    var ref = beforeLast ? tr.lastElementChild : null;
    cols(kind).forEach(function (f) { var th = document.createElement('th'); th.className = 'cf-th'; th.textContent = f.n; tr.insertBefore(th, ref); });
  }
  function ncols(kind) { return cols(kind).length; }

  /* ── выгрузка и импорт (CSV) ── */
  function csvHead(kind) { return defs(kind).map(function (f) { return f.n; }); }
  function csvVals(kind, cf) { return defs(kind).map(function (f) { return fmt(f, (cf || {})[f.k]); }); }
  function fromRow(kind, hdr, cols) {
    var out = {}, any = false;
    defs(kind).forEach(function (f) {
      var i = hdr.map(function (h) { return String(h || '').trim().toLowerCase(); }).indexOf(f.n.toLowerCase()); if (i < 0) return;
      any = true;
      var s = String(cols[i] || '').trim(), v = null;
      if (!s) { out[f.k] = null; return; }
      if (f.t === 'num') { var n = s.replace(/\s/g, '').replace(',', '.'); v = isFinite(+n) ? +n : null; }
      else if (f.t === 'bool') v = /^(да|yes|1|true|\+)$/i.test(s) ? true : /^(нет|no|0|false|-)$/i.test(s) ? false : null;
      else if (f.t === 'date') { var m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/), m2 = s.match(/^(\d{4})-(\d{2})-(\d{2})$/); v = m ? m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2) : m2 ? s : null; }
      else if (f.t === 'list') { var o = (f.o || []).filter(function (x) { return !x.off && x.n.toLowerCase() === s.toLowerCase(); })[0]; v = o ? o.i : null; }
      else if (f.t === 'multi') { v = s.split(/[,;]/).map(function (p) { p = p.trim().toLowerCase(); var o = (f.o || []).filter(function (x) { return !x.off && x.n.toLowerCase() === p; })[0]; return o ? o.i : null; }).filter(Boolean); if (!v.length) v = null; }
      else v = s;
      out[f.k] = v;
    });
    return any ? out : null;
  }

  /* ── карточка сделки ── */
  var dealEdit = null;
  function dealBlock(h, slot) {
    if (!h || !slot) return;
    var dl = defs('d'), cl = defs('c');
    var c = null;
    if (cl.length) { var ph = String(h.clientPhone || (h.client && h.client.phone) || '').replace(/\D/g, '').slice(-10); if (ph.length === 10) c = (window.contactsData || []).filter(function (x) { return String(x.phone || '').replace(/\D/g, '').slice(-10) === ph; })[0]; }
    var cv = c ? kv(cl, c.cf) : '';
    if (!dl.length && !cv) { slot.innerHTML = ''; return; }
    var html = '';
    if (dl.length) {
      var ed = canFill() && dealEdit === h.id;
      html += '<div class="cf-deal"><div class="cf-h">Поля сделки' + (canFill() && !ed ? '<button type="button" class="fin-link" data-cf-a="dedit">Изменить</button>' : '') + '</div>';
      if (ed) html += '<div class="cf-dform">' + inputs(dl, h.cf, 'cfd-') + '<div class="cf-foot"><button type="button" class="btn btn-ghost btn-sm" data-cf-a="dcancel">Отмена</button><button type="button" class="btn btn-primary btn-sm" data-cf-a="dsave">Сохранить</button></div></div>';
      else { var x = kv(dl, h.cf); html += x ? '<div class="cf-kv">' + x + '</div>' : '<div class="fin-muted fin-small">Не заполнено</div>'; }
      html += '</div>';
    }
    if (cv) html += '<div class="cf-deal"><div class="cf-h">Клиент</div><div class="cf-kv">' + cv + '</div></div>';
    slot.innerHTML = html;
    slot.onclick = async function (e) {
      var a = e.target.closest('[data-cf-a]'); if (!a) return;
      if (a.dataset.cfA === 'dedit') { dealEdit = h.id; dealBlock(h, slot); var f = slot.querySelector('input,select'); if (f) f.focus(); return; }
      if (a.dataset.cfA === 'dcancel') { dealEdit = null; dealBlock(h, slot); return; }
      if (a.dataset.cfA === 'dsave') {
        var v = read(slot.querySelector('.cf-dform'), 'd'); if (v === false) return;
        a.disabled = true;
        var r = await sb.rpc('kp_cf_deal_set', rpcP({ p_quote_id: h.id, p_cf: v }));
        var d = r && r.data;
        if (r.error || !d || d.ok === false) { a.disabled = false; msg((d && d.message) || 'Нет связи. Попробуйте ещё раз.', 'error'); return; }
        h.cf = d.cf || {};
        var hh = (window.historyData || []).filter(function (x) { return String(x.id) === String(h.id); })[0]; if (hh) hh.cf = h.cf;
        if (window._dealsActiveDeal && String(_dealsActiveDeal.id) === String(h.id)) _dealsActiveDeal.cf = h.cf;
        dealEdit = null; dealBlock(h, slot); msg('Поля сделки сохранены ✓');
        if (typeof renderDealsPage === 'function' && document.getElementById('page-deals') && document.getElementById('page-deals').classList.contains('active')) renderDealsPage();
      }
    };
  }

  /* ── карточка выезда: поля сделки (только смотреть) ── */
  var jobC = {};
  function jobHtml(id) {
    var c = jobC[id]; if (!c || !c.cf) return '';
    var x = kv(defs('d'), c.cf); return x ? '<div class="cf-h">Поля сделки</div><div class="cf-kv">' + x + '</div>' : '';
  }
  async function jobLoad(id) {
    var c = jobC[id] || (jobC[id] = {});
    if (c.busy || (c.at && Date.now() - c.at < 60000)) return;
    c.busy = true;
    try {
      var r = await sb.rpc('kp_job_cf', rpcP({ p_job_id: +id }));
      var d = r && r.data; if (!r.error && d && d.ok !== false) { c.cf = d.cf || {}; c.at = Date.now(); }
    } catch (e) { }
    c.busy = false;
    [].forEach.call(document.querySelectorAll('.cf-job[data-cf-job="' + id + '"]'), function (el) { el.innerHTML = jobHtml(id); el.hidden = !el.innerHTML; });
  }
  function hookJob() {
    var o = window.kpFieldBlock; if (typeof o !== 'function' || o._cf) return;
    window.kpFieldBlock = function (j) {
      var h = o.apply(this, arguments);
      if (!j || !/^\d+$/.test(String(j.id || '')) || !defs('d').length || j.serviceOf) return h;
      setTimeout(function () { jobLoad(String(j.id)); }, 0);
      var in_ = jobHtml(String(j.id));
      return '<div class="cf-job" data-cf-job="' + E(j.id) + '"' + (in_ ? '' : ' hidden') + '>' + in_ + '</div>' + h;
    };
    window.kpFieldBlock._cf = 1;
  }

  /* ── «Настройки» → «Свои поля» ── */
  var D = null, tab = 'c', dirty = false, busy = false;
  function card() {
    var c = document.getElementById('cfieldsCard'); if (c) return c;
    var page = document.getElementById('page-settings'); if (!page) return null;
    c = document.createElement('div'); c.className = 'card'; c.id = 'cfieldsCard';
    var before = document.getElementById('diskCard') || document.getElementById('payMethodsCard');
    var st = document.getElementById('stagesCard'); if (st && st.parentNode === page) before = st.nextSibling;
    if (before && before.parentNode === page) page.insertBefore(c, before); else page.appendChild(c);
    c.addEventListener('click', cardClick);
    return c;
  }
  function used(kind, k, oid) {
    var src = kind === 'c' ? (window.contactsData || []) : (window.historyData || []);
    return src.some(function (x) { var v = x.cf && x.cf[k]; if (empty(v)) return false; if (!oid) return true; return v === oid || (Array.isArray(v) && v.indexOf(oid) >= 0); });
  }
  var IC = {
    edit: '<svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
    eye: '<svg viewBox="0 0 24 24"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    off: '<svg viewBox="0 0 24 24"><path d="M10.7 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-2.2 3.2M6.6 6.6C3.7 8.4 2 12 2 12s3.5 7 10 7c1.9 0 3.6-.6 5.1-1.5"/><path d="m2 2 20 20"/></svg>',
    drag: '<svg viewBox="0 0 24 24"><circle cx="9" cy="6" r="1.4"/><circle cx="15" cy="6" r="1.4"/><circle cx="9" cy="12" r="1.4"/><circle cx="15" cy="12" r="1.4"/><circle cx="9" cy="18" r="1.4"/><circle cx="15" cy="18" r="1.4"/></svg>'
  };
  function row(f, i, ed) {
    var sub = (f.t === 'list' || f.t === 'multi') ? (f.o || []).filter(function (o) { return !o.off; }).map(function (o) { return o.n; }).join(', ') : '';
    if (f.off) sub = 'скрыто — значения сохранены';
    var tags = '<span class="cf-ty">' + TNAME[f.t] + '</span>' + (f.req ? '<span class="cf-tag req">обязательно</span>' : '') + (f.flt ? '<span class="cf-tag flt">в фильтре</span>' : '') +
      (f.col ? '<span class="cf-tag">в списке</span>' : '') + (f.kp ? '<span class="cf-tag kp">в КП</span>' : '') + (f.off ? '<span class="cf-tag hid">скрыто</span>' : '');
    return '<div class="cf-row' + (f.off ? ' is-off' : '') + '" data-i="' + i + '"><span class="cf-drag' + (ed ? '' : ' is-fixed') + '">' + IC.drag + '</span>' +
      '<div class="cf-fn"><b>' + E(f.n) + '</b>' + (sub ? '<small>' + E(sub) + '</small>' : '') + '<div class="cf-tags">' + tags + '</div></div>' +
      (ed ? '<div class="cf-ia"><button type="button" class="kst-ib" data-cf-a="edit" data-i="' + i + '" title="Изменить" aria-label="Изменить">' + IC.edit + '</button>' +
        '<button type="button" class="kst-ib" data-cf-a="hide" data-i="' + i + '" title="' + (f.off ? 'Показать' : 'Скрыть') + '" aria-label="' + (f.off ? 'Показать' : 'Скрыть') + '">' + (f.off ? IC.off : IC.eye) + '</button></div>' : '') + '</div>';
  }
  function render() {
    var c = card(); if (!c) return;
    if (!D) D = { c: clone(all('c')) || [], d: clone(all('d')) || [] };
    var ed = boss(), L = D[tab];
    var h = '<div class="card-title"><span class="icon">' + (typeof kpIco === 'function' ? kpIco('clipboard', 14) : '') + '</span>Свои поля</div>' +
      '<p class="settings-note">Дополнительные поля для клиентов и сделок: появляются в карточке клиента и карточке сделки, по ним можно фильтровать списки, они попадают в выгрузку. ' +
      'Клиенту в КП уходят только поля сделки с галочкой «Показывать клиенту в КП».' + (ed ? '' : ' Настраивают поля директор и администратор.') + '</p>' +
      '<div class="cf-tabs">' + ['c', 'd'].map(function (k) { return '<button type="button" class="cf-tab' + (k === tab ? ' on' : '') + '" data-cf-a="tab" data-k="' + k + '">' + KIND[k] + ' <span>' + D[k].length + '</span></button>'; }).join('') + '</div>' +
      '<div class="cf-list">' + (L.length ? L.map(function (f, i) { return row(f, i, ed); }).join('') : '<div class="cf-none">Полей пока нет</div>') + '</div>';
    if (ed) {
      h += L.length < MAX ? '<button type="button" class="cf-add" data-cf-a="add">+ Добавить поле</button>' : '<div class="fin-muted fin-small">Не больше ' + MAX + ' полей</div>';
      h += '<div class="kst-foot"><span class="fin-muted fin-small">До ' + MAX + ' полей у клиента и ' + MAX + ' у сделки</span>' +
        (dirty ? '<button type="button" class="btn btn-ghost btn-sm" data-cf-a="reset">Отменить</button>' : '') +
        '<button type="button" class="btn btn-primary btn-sm" data-cf-a="save"' + (busy || !dirty ? ' disabled' : '') + '>Сохранить</button></div>';
    }
    c.innerHTML = h;
    if (ed && window.Sortable) {
      var el = c.querySelector('.cf-list');
      if (el && L.length > 1) Sortable.create(el, { handle: '.cf-drag', animation: 150, onEnd: function (ev) {
        if (ev.oldIndex === ev.newIndex) return;
        var m = D[tab].splice(ev.oldIndex, 1)[0]; D[tab].splice(ev.newIndex, 0, m); dirty = true; render();
      } });
    }
  }
  function cardClick(e) {
    var a = e.target.closest('[data-cf-a]'); if (!a) return;
    var act = a.dataset.cfA, i = +a.dataset.i;
    if (act === 'tab') { tab = a.dataset.k; render(); return; }
    if (!boss()) return;
    if (act === 'add') { dlg(null); return; }
    if (act === 'edit') { dlg(i); return; }
    if (act === 'hide') { D[tab][i].off = !D[tab][i].off; dirty = true; render(); return; }
    if (act === 'reset') { D = null; dirty = false; render(); return; }
    if (act === 'save') save();
  }
  async function save() {
    if (busy) return; busy = true; render();
    var r = await sb.rpc('kp_cfields_save', rpcP({ p_defs: { c: D.c, d: D.d } }));
    var d = r && r.data; busy = false;
    if (r.error || !d || d.ok === false) { render(); msg((d && d.message) || 'Нет связи. Попробуйте ещё раз.', 'error'); return; }
    settings.cfields = d.cfields; D = null; dirty = false;
    refreshAll(); msg('Поля сохранены ✓');
  }

  // окно поля
  function dlg(i) {
    var isNew = i == null, f = isNew ? { k: '', n: '', t: 'text', o: [], req: false, flt: false, col: false, kp: false } : clone(D[tab][i]);
    if (!f.o) f.o = [];
    var hasData = !isNew && used(tab, f.k);
    var old = document.getElementById('cfDlg'); if (old) old.remove();
    var w = document.createElement('div'); w.className = 'kst-dlg-ov'; w.id = 'cfDlg';
    function opts() {
      return f.o.map(function (o, j) {
        return '<div class="cf-opt' + (o.off ? ' is-off' : '') + '"><input type="text" maxlength="60" data-oj="' + j + '" value="' + E(o.n) + '" aria-label="Вариант"' + (o.off ? ' disabled' : '') + '>' +
          '<button type="button" class="kst-ib" data-d="ohide" data-oj="' + j + '" title="' + (o.off ? 'Вернуть' : 'Убрать') + '" aria-label="' + (o.off ? 'Вернуть' : 'Убрать') + '">' + (o.off ? IC.off : '✕') + '</button></div>';
      }).join('');
    }
    function draw() {
      var lst = f.t === 'list' || f.t === 'multi';
      w.innerHTML = '<div class="kst-dlg cf-dlg" role="dialog" aria-modal="true" aria-labelledby="cfDlgT">' +
        '<div class="kst-dlg-t" id="cfDlgT">' + (isNew ? 'Новое поле' : 'Поле «' + E(f.n) + '»') + ' · ' + (tab === 'c' ? 'клиента' : 'сделки') + '</div>' +
        '<div class="field"><label for="cfDlgN">Название</label><input id="cfDlgN" maxlength="60" value="' + E(f.n) + '" placeholder="' + (tab === 'c' ? 'Например: Откуда узнали о нас' : 'Например: Этаж') + '"></div>' +
        '<div class="cf-pl">Вид поля</div><div class="cf-types">' + TYPES.map(function (t) { return '<button type="button" class="cf-type' + (t[0] === f.t ? ' on' : '') + '" data-d="type" data-t="' + t[0] + '"' + (hasData && t[0] !== f.t ? ' disabled' : '') + '>' + t[1] + '</button>'; }).join('') + '</div>' +
        (hasData ? '<div class="fin-muted fin-small cf-gap">В поле уже есть данные — вид поля не меняется.</div>' : '') +
        (lst ? '<div class="cf-pl">Варианты</div><div class="cf-opts">' + opts() + '</div><button type="button" class="fin-link" data-d="oadd">+ Вариант</button>' : '') +
        '<div class="cf-checks">' +
        '<label class="ch-check cf-chk"><input type="checkbox" data-c="req"' + (f.req ? ' checked' : '') + '><span>Обязательное<small>' + (tab === 'c' ? 'без него не сохранить клиента' : 'без него не сохранить поля сделки') + '</small></span></label>' +
        '<label class="ch-check cf-chk"><input type="checkbox" data-c="flt"' + (f.flt ? ' checked' : '') + '><span>Фильтр по этому полю<small>в «' + (tab === 'c' ? 'Клиентах' : 'Сделках') + '»</small></span></label>' +
        '<label class="ch-check cf-chk"><input type="checkbox" data-c="col"' + (f.col ? ' checked' : '') + '><span>Показывать в списке<small>отдельной колонкой в «' + (tab === 'c' ? 'Клиентах' : 'Сделках') + '»</small></span></label>' +
        (tab === 'd' ? '<label class="ch-check cf-chk"><input type="checkbox" data-c="kp"' + (f.kp ? ' checked' : '') + '><span>Показывать клиенту в КП<small>для деталей объекта и монтажа: этаж, вышка. Поля для аналитики не отмечайте — останутся внутри</small></span></label>' : '') +
        '</div>' +
        '<div class="kst-foot">' + (isNew ? '' : '<button type="button" class="btn btn-ghost btn-sm cf-del" data-d="del">Удалить поле</button>') +
        '<button type="button" class="btn btn-ghost btn-sm" data-d="no">Отмена</button><button type="button" class="btn btn-primary btn-sm" data-d="ok">' + (isNew ? 'Добавить поле' : 'Готово') + '</button></div></div>';
    }
    function pull() {
      var n = w.querySelector('#cfDlgN'); if (n) f.n = n.value;
      [].forEach.call(w.querySelectorAll('[data-oj]'), function (x) { if (x.tagName === 'INPUT') f.o[+x.dataset.oj].n = x.value; });
      [].forEach.call(w.querySelectorAll('[data-c]'), function (x) { f[x.dataset.c] = x.checked; });
    }
    draw();
    document.body.appendChild(w);
    var nm = w.querySelector('#cfDlgN'); if (nm) nm.focus();
    function close() { w.remove(); document.removeEventListener('keydown', esc); }
    function esc(e) { if (e.key === 'Escape') close(); }
    document.addEventListener('keydown', esc);
    w.addEventListener('click', function (e) {
      if (e.target === w) { close(); return; }
      var b = e.target.closest('[data-d]'); if (!b) return;
      var d = b.dataset.d;
      if (d === 'no') { close(); return; }
      pull();
      if (d === 'type') { f.t = b.dataset.t; if ((f.t === 'list' || f.t === 'multi') && !f.o.length) f.o.push({ i: 'o1', n: '', off: false }); draw(); return; }
      if (d === 'oadd') { if (f.o.length >= 50) { msg('Не больше 50 вариантов', 'error'); return; } f.o.push({ i: nextKey(f.o, 'o'), n: '', off: false }); draw(); var ins = w.querySelectorAll('.cf-opt input'); if (ins.length) ins[ins.length - 1].focus(); return; }
      if (d === 'ohide') {
        var j = +b.dataset.oj, o = f.o[j];
        if (o.off) o.off = false;
        else if (!isNew && used(tab, f.k, o.i)) { o.off = true; msg('Вариант уже выбран у кого-то — он скрыт, значения сохранены', 'info'); }
        else f.o.splice(j, 1);
        draw(); return;
      }
      if (d === 'del') {
        if (used(tab, f.k)) { msg('В поле есть данные — его можно только скрыть', 'error'); return; }
        D[tab].splice(i, 1); dirty = true; close(); render(); return;
      }
      if (d === 'ok') {
        f.n = String(f.n || '').trim();
        if (!f.n) { msg('Впишите название поля', 'error'); return; }
        if (D[tab].some(function (x, j) { return j !== i && x.n.trim().toLowerCase() === f.n.toLowerCase(); })) { msg('Поле «' + f.n + '» уже есть', 'error'); return; }
        if (f.t === 'list' || f.t === 'multi') {
          f.o = f.o.filter(function (o) { o.n = String(o.n || '').trim(); return o.n || o.off; });
          if (!f.o.some(function (o) { return !o.off; })) { msg('Добавьте хотя бы один вариант', 'error'); draw(); return; }
          var seen = {}, dup = '';
          f.o.forEach(function (o) { var k = o.n.toLowerCase(); if (seen[k]) dup = o.n; seen[k] = 1; });
          if (dup) { msg('Вариант «' + dup + '» повторяется', 'error'); return; }
        } else f.o = [];
        var out = { k: f.k || nextKey(D.c.concat(D.d), 'f'), n: f.n, t: f.t, req: !!f.req, flt: !!f.flt, col: !!f.col, off: !!f.off };
        if (f.o.length) out.o = f.o;
        if (tab === 'd') out.kp = !!f.kp;
        if (isNew) D[tab].push(out); else D[tab][i] = out;
        dirty = true; close(); render();
      }
    });
  }

  function refreshAll() {
    render(); bars(); formRender();
    if (typeof renderContacts === 'function' && document.getElementById('contactsTbody')) { var s = document.getElementById('contactsSearch'); renderContacts(s ? s.value : ''); }
    if (typeof renderDealsPage === 'function') renderDealsPage();
  }

  /* ── подключение ── */
  function wrap(name, after) {
    var o = window[name]; if (typeof o !== 'function' || o._cf) return;
    window[name] = function () { var r = o.apply(this, arguments); try { after.apply(this, [r].concat([].slice.call(arguments))); } catch (e) { console.error('cfields', name, e); } return r; };
    window[name]._cf = 1;
  }
  function hook() {
    wrap('openContactModal', function (r, id) { var c = typeof id === 'number' ? (window.contactsData || []).filter(function (x) { return x.id === id; })[0] : null; contactFill(c); });
    wrap('renderContacts', function () {
      head(document.querySelector('#page-contacts .contacts-table'), 'c', true);
      var er = document.querySelector('#contactsEmptyRow td'); if (er) er.colSpan = 6 + ncols('c');
      var hint = document.querySelector('#contactsEmptyRow span:last-child');
      if (hint && active('c').length && (window.contactsData || []).length) hint.textContent = 'Ничего не найдено — измените фильтр';
    });
    wrap('renderDealsPage', function () {
      head(document.getElementById('dealsTbl'), 'd', false);
      [].forEach.call(document.querySelectorAll('#dealsBody td.deals-empty'), function (td) { td.colSpan = 6 + ncols('d'); });
    });
    wrap('loadFromHistory', function (r, id) { var h = (window.historyData || []).filter(function (x) { return x.id === id; })[0]; formCf = clone((h && h.cf) || {}) || {}; formRender(); });
    wrap('copyFromHistory', function (r, id) {
      var h = (window.historyData || []).filter(function (x) { return x.id === id; })[0], src = (h && h.cf) || {};
      formCf = {}; kpDefs().forEach(function (f) { if (!empty(src[f.k])) formCf[f.k] = clone(src[f.k]); }); formRender();
    });
    wrap('applySettings', function () { if (!dirty) D = null; render(); bars(); formRender(); });
    wrap('showPage', function (r, p) { if (p === 'settings') render(); if (p === 'contacts' || p === 'deals') bars(); if (p === 'new') formRender(); });
    hookJob();
    if (typeof kpDealBlock === 'function') kpDealBlock('cf', -5, function (h, slot) { dealEdit = null; dealBlock(h, slot); });
  }
  document.addEventListener('DOMContentLoaded', function () { hook(); setTimeout(hookJob, 0); });

  window.kpCf = {
    defs: defs, all: all, fmt: fmt, match: match, filter: filter, cells: cells, ncols: ncols,
    contactRead: contactRead, formApply: formApply, formReset: function () { formCf = {}; formRender(); }, kpRows: kpRows,
    csvHead: csvHead, csvVals: csvVals, fromRow: fromRow
  };
})();
