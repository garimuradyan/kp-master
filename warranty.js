/* Шаг 11в «Гарантийные случаи» (migration_44, kp_job_warranty).
   • Карточка сделки → «Гарантийное обращение»: действует ли гарантия (срок — из «ТО и гарантия», kp_service_list),
     кто монтировал, что стоит; жалоба → бесплатный выезд вида «Гарантия» в «График» тому же мастеру.
     Гарантия закончилась → обычный платный «Ремонт».
   • Выезд «Гарантия» → «Итог гарантии»: причина (ошибка монтажа / брак / вина клиента — платно / не подтвердилось),
     что сделали, затраты.
   • «Аналитика» → блок «Гарантия»: обращения, причины, затраты, переделки по мастерам, брак по оборудованию. */
(function () {
  'use strict';

  var COMPLAINTS = ['Течёт', 'Не холодит', 'Не греет', 'Шумит', 'Ошибка на дисплее', 'Запах', 'Не включается'];
  var REASONS = [['install', 'Ошибка монтажа'], ['equipment', 'Брак оборудования'], ['client', 'Вина клиента — платно'], ['none', 'Не подтвердилось']];
  var RL = {}; REASONS.forEach(function (r) { RL[r[0]] = r[1]; });
  var MONTAGE = {one_stage: 1, second_stage: 1, ready_route: 1, first_stage: 1, route: 1};
  var svc = null, svcAt = 0, cur = null, busy = false;

  function E(s) { return typeof esc === 'function' ? esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]; }); }
  function N(v) { var n = parseFloat(String(v == null ? '' : v).replace(/\s/g, '').replace(',', '.')); return isFinite(n) ? n : 0; }
  function role() { var r = document.body.dataset.crmRole || (typeof getCrmRole === 'function' ? getCrmRole() : ''); return (r === 'superadmin' || r === 'director' || !r) ? 'director' : r; }
  function me() { return String((window.currentEmployeeData && currentEmployeeData.name) || '').trim(); }
  function isStaff() { var r = role(); return r === 'director' || r === 'admin' || r === 'manager'; }
  function canAct(j) { return isStaff() || (role() === 'master' && !!me() && j.assigned_master === me()); }
  function jobs() { return window.getScheduleJobs ? getScheduleJobs() : []; }
  function job(id) { return jobs().filter(function (x) { return String(x.id) === String(id); })[0]; }
  function d2(s) { var m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + '.' + m[2] + '.' + m[1] : ''; }
  function today() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function money(n) { return Math.round(n || 0).toLocaleString('ru-RU') + ' ₽'; }
  function msg(t, k) { if (typeof toast === 'function') toast(t, k || 'success'); }
  function err(t) { var e = document.getElementById('wrErr'); if (e) e.textContent = t || ''; }
  function deal(id) { return (window.historyData || []).filter(function (h) { return String(h.id) === String(id); })[0]; }
  function uniq(a) { var m = {}; return a.filter(function (x) { x = String(x || '').trim(); if (!x || m[x]) return false; m[x] = 1; return true; }); }
  function modal(title, body) {
    var old = document.getElementById('wrOv'); if (old) old.remove();  // cur не трогаем — его уже поставил вызвавший
    var ov = document.createElement('div'); ov.className = 'fld-sign-ov'; ov.id = 'wrOv';
    ov.innerHTML = '<div class="fld-sign wr-dlg" role="dialog" aria-modal="true" aria-label="' + E(title) + '">' +
      '<div class="fld-sign-h"><b>' + E(title) + '</b><button class="fin-x" data-wr-close aria-label="Закрыть">×</button></div>' + body + '</div>';
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    document.body.appendChild(ov);
  }
  function close() { var o = document.getElementById('wrOv'); if (o) o.remove(); cur = null; }
  function chips(list, on, multi) {
    return '<div class="cash-chips wr-chips"' + (multi ? '' : ' role="radiogroup"') + '>' + list.map(function (x) {
      var v = Array.isArray(x) ? x[0] : x, l = Array.isArray(x) ? x[1] : x, sel = multi ? on.indexOf(v) > -1 : on === v;
      return '<button type="button" class="cash-chip' + (sel ? ' on' : '') + '" data-wr-chip="' + E(v) + '" aria-pressed="' + sel + '">' + E(l) + '</button>';
    }).join('') + '</div>';
  }

  async function service() {
    if (svc && Date.now() - svcAt < 60000) return svc;
    try {
      var r = await sb.rpc('kp_service_list', Object.assign(rpcAuthParams(), {p_make_tasks: false}));
      if (r && !r.error && r.data && r.data.ok !== false) { svc = r.data; svcAt = Date.now(); }
    } catch (e) {}
    return svc;
  }
  function dealJobs(num) { return jobs().filter(function (j) { return j.quoteSnapshot && String(j.quoteSnapshot.quoteNum || '') === String(num); }); }
  function installers(num) { return uniq(dealJobs(num).filter(function (j) { return MONTAGE[j.visitType]; }).map(function (j) { return j.assigned_master; })); }
  function warJobs(num) { return jobs().filter(function (j) { return j.visitType === 'warranty' && j.warranty && String(j.warranty.num) === String(num); }); }

  /* ── 1. Обращение из карточки сделки ── */
  async function openCase(dealId) {
    var h = deal(dealId); if (!h || !h.num) { msg('Сделка без номера КП', 'error'); return; }
    modal('Гарантийное обращение', '<div class="fin-muted fin-small">' + E(h.clientName || '') + ' · КП ' + E(h.num) + '</div><div id="wrInfo" class="wr-info">Проверяю гарантию…</div><div id="wrForm"></div>');
    var d = await service();
    var row = d && (d.rows || []).filter(function (r) { return String(r.num) === String(h.num); })[0];
    if (!document.getElementById('wrInfo')) return;
    var until = row && row.warrantyUntil || '', inst = row && row.install || '', t = (d && d.today) || today();
    var valid = !!until && until >= t;
    var masters = installers(h.num);
    var eq = uniq((h.equipment || []).map(function (x) { return x && x.name ? x.name + (N(x.qty) > 1 ? ' × ' + N(x.qty) : '') : ''; }));
    cur = {deal: h, until: until, valid: valid, masters: masters, eq: eq, complaint: [], master: masters[0] || ''};
    var info = until ? (valid ? '<div class="wr-ok">Гарантия действует до ' + d2(until) + (inst ? ' (монтаж ' + d2(inst) + ')' : '') + '</div>'
                             : '<div class="wr-bad">Гарантия закончилась ' + d2(until) + ' — выезд будет обычным платным ремонтом</div>')
                     : '<div class="wr-bad">Срок гарантии не известен: монтаж не отмечен выполненным. Проверьте в «ТО и гарантия».</div>';
    info += '<div class="fin-row"><span>Монтировал</span><span>' + (masters.length ? E(masters.join(', ')) : '—') + '</span></div>' +
      '<div class="fin-row"><span>Оборудование</span><span class="wr-eq">' + (eq.length ? E(eq.join(', ')) : '—') + '</span></div>';
    var past = warJobs(h.num);
    if (past.length) info += '<div class="fin-row"><span>Уже обращались</span><span>' + past.length + ' раз' + (past.length > 1 && past.length < 5 ? 'а' : '') + '</span></div>';
    document.getElementById('wrInfo').innerHTML = info;
    drawCase();
  }
  function drawCase() {
    var f = document.getElementById('wrForm'); if (!f || !cur) return;
    f.innerHTML = '<div class="cash-f"><span>Что случилось</span>' + chips(COMPLAINTS, cur.complaint, true) + '</div>' +
      '<label class="cash-f"><span>Подробнее</span><textarea class="fin-in" id="wrText" rows="3" maxlength="1000" placeholder="Капает с внутреннего блока после 20 минут работы"></textarea></label>' +
      '<div class="fld-err" id="wrErr"></div>' +
      '<div class="fin-actions"><button class="btn btn-ghost btn-sm" data-wr-close>Отмена</button><button class="btn btn-primary btn-sm" data-wr-go>' +
      (cur.valid ? 'Поставить гарантийный выезд' : 'Поставить платный ремонт') + '</button></div>' +
      '<div class="fin-muted fin-small">Выезд откроется в «Графике» — выберите дату и время' + (cur.master ? ', мастер — ' + E(cur.master) : '') + '.</div>';
  }
  function goCase() {
    if (!cur) return;
    var t = (document.getElementById('wrText') || {}).value || '';
    if (!cur.complaint.length && !t.trim()) { err('Отметьте, что случилось, или напишите'); return; }
    var h = cur.deal, c = cur, what = c.complaint.concat(t.trim() ? [t.trim()] : []).join('. ');
    var w = c.valid ? {num: String(h.num), complaint: c.complaint, text: t.trim(), until: c.until, installedBy: c.masters, equipment: c.eq, at: new Date().toISOString(), by: me()} : null;
    close();
    if (typeof navTo === 'function') navTo('schedule');
    setTimeout(function () {
      if (!window.kpSchedulePrefill) { msg('График не загружен', 'error'); return; }
      kpSchedulePrefill({visitType: c.valid ? 'warranty' : 'repair', clientName: h.clientName || (h.client && h.client.name) || '', phone: h.clientPhone || (h.client && h.client.phone) || '',
        address: (h.client && h.client.addr) || h.clientAddress || '', serviceOf: String(h.num), master: c.master, warranty: w,
        notes: (c.valid ? 'Гарантия по КП ' : 'Ремонт (гарантия закончилась) по КП ') + h.num + ': ' + what});
      msg(c.valid ? 'Гарантийный выезд: выберите дату и сохраните' : 'Платный ремонт: добавьте работы, выберите дату и сохраните');
    }, 150);
  }

  /* ── 2. Итог гарантийного выезда ── */
  function openRes(id) {
    var j = job(id); if (!j) return;
    var w = j.warranty || {}, r = (j.field && j.field.warranty) || {};
    cur = {job: String(id), reason: r.reason || ''};
    var ro = !canAct(j);
    modal('Итог гарантии', '<div class="fin-muted fin-small">' + E(j.clientName || '') + (w.num ? ' · КП ' + E(w.num) : '') +
      ((w.complaint || []).length || w.text ? ' · жалоба: ' + E((w.complaint || []).concat(w.text ? [w.text] : []).join('. ')) : '') + '</div>' +
      (ro ? '<div class="fin-row"><span>Причина</span><span>' + E(RL[r.reason] || 'не указана') + '</span></div>' +
            (r.did ? '<div class="sv-text">' + E(r.did) + '</div>' : '') + (N(r.cost) ? '<div class="fin-row"><span>Затраты</span><span>' + money(r.cost) + '</span></div>' : '') +
            '<div class="fin-actions"><button class="btn btn-ghost btn-sm" data-wr-close>Закрыть</button></div>'
         : '<div class="cash-f"><span>Причина</span><div id="wrReasons">' + chips(REASONS, cur.reason, false) + '</div></div>' +
           '<div class="fin-muted fin-small" id="wrClientHint"' + (cur.reason === 'client' ? '' : ' hidden') + '>Вина клиента — отметьте работы в «Работы на объекте» и примите оплату, как на обычном выезде.</div>' +
           '<label class="cash-f"><span>Что сделали</span><textarea class="fin-in" id="wrDid" rows="3" maxlength="1000" placeholder="Переложил дренаж, был обратный уклон"></textarea></label>' +
           '<label class="cash-f"><span>Затраты на материалы, ₽ (не обязательно)</span><input class="fin-in" id="wrCost" type="number" min="0" step="1" inputmode="decimal" placeholder="0"></label>' +
           '<div class="fld-err" id="wrErr"></div>' +
           '<div class="fin-actions"><button class="btn btn-ghost btn-sm" data-wr-close>Отмена</button><button class="btn btn-primary btn-sm" data-wr-save>Сохранить</button></div>'));
    var dd = document.getElementById('wrDid'); if (dd) dd.value = r.did || '';
    var cc = document.getElementById('wrCost'); if (cc && N(r.cost)) cc.value = N(r.cost);
  }
  async function saveRes() {
    if (!cur || !cur.job || busy) return;
    if (!cur.reason) { err('Выберите причину'); return; }
    busy = true;
    var b = document.querySelector('#wrOv [data-wr-save]'); if (b) b.disabled = true;
    var res;
    try { res = await sb.rpc('kp_job_warranty', Object.assign(rpcAuthParams(), {p_job_id: +cur.job, p: {reason: cur.reason, did: (document.getElementById('wrDid') || {}).value || '', cost: (document.getElementById('wrCost') || {}).value || ''}})); }
    catch (e) { res = null; }
    busy = false; if (b) b.disabled = false;
    if (!res || res.error || !res.data) { err('Нет связи с сервером'); return; }
    if (!res.data.ok) { err(res.data.message || 'Не удалось сохранить'); return; }
    var j = job(cur.job); if (j) j.field = res.data.field;
    close(); msg('Итог гарантии сохранён');
    if (window.kpScheduleRerender) kpScheduleRerender();
  }

  /* ── кнопка и строка в карточке выезда ── */
  function wrapField() {
    if (typeof window.kpFieldBlock !== 'function') return false;
    if (window.kpFieldBlock.__war) return true;
    var orig = window.kpFieldBlock;
    var w = function (j) {
      var h = orig(j);
      try {
        if (!h || j.visitType !== 'warranty' || !/^\d+$/.test(String(j.id || ''))) return h;
        var r = j.field && j.field.warranty, wd = j.warranty || {};
        if (canAct(j) || r) h = h.replace('<div class="fld-tools">', '<div class="fld-tools"><button class="btn btn-ghost btn-sm" data-wr-res="' + E(j.id) + '">' + kpIco('shield') + ' ' + (r ? 'Итог: ' + E(RL[r.reason] || '') : 'Итог гарантии') + '</button>');
        var line = (wd.complaint || []).length || wd.text ? 'Жалоба: ' + E((wd.complaint || []).concat(wd.text ? [wd.text] : []).join('. ')) : '';
        if (wd.installedBy && wd.installedBy.length) line += (line ? ' · ' : '') + 'монтировал ' + E(wd.installedBy.join(', '));
        if (line) h = h.replace(/<\/div>$/, '<div class="wr-line">' + kpIco('shield') + ' ' + line + '</div></div>');
      } catch (e) {}
      return h;
    };
    w.__war = true;
    window.kpFieldBlock = w;
    if (window.kpScheduleRerender) kpScheduleRerender();
    return true;
  }

  /* ── кнопка в карточке сделки ── */
  function wrapDeal() {
    if (typeof window.openDealPanel !== 'function') return false;
    if (window.openDealPanel.__war) return true;
    var orig = window.openDealPanel;
    window.openDealPanel = function (hJson) {
      var r = orig.apply(this, arguments);
      try {
        var h = typeof hJson === 'string' ? JSON.parse(hJson) : hJson;
        var body = document.getElementById('dpBody');
        if (body && h && h.id && h.num && isStaff()) {
          var past = warJobs(h.num);
          body.insertAdjacentHTML('beforeend', '<div class="dp-fact wr-dp">' +
            (past.length ? '<div class="dp-fact-h">Гарантийные обращения</div>' + past.map(function (j) {
              var res = j.field && j.field.warranty;
              return '<div class="fin-row"><span>' + d2(j.date) + ' · ' + E(((j.warranty || {}).complaint || []).join(', ') || 'обращение') + '</span><span>' + E(res ? RL[res.reason] : 'итога нет') + '</span></div>';
            }).join('') : '') +
            (typeof kpCanEditKP === 'function' && kpCanEditKP() ? '<button class="btn btn-ghost btn-sm" data-wr-case="' + E(h.id) + '">' + kpIco('shield') + ' Гарантийное обращение</button>' : '') + '</div>');
        }
      } catch (e) {}
      return r;
    };
    window.openDealPanel.__war = true;
    return true;
  }

  /* ── 3. «Аналитика» → «Гарантия» ── */
  function span() {
    var p = window._anPeriod || 'year', n = new Date(), a = null;
    if (p === 'month') a = new Date(n.getFullYear(), n.getMonth(), 1);
    else if (p === 'quarter') a = new Date(n.getFullYear(), Math.floor(n.getMonth() / 3) * 3, 1);
    else if (p === 'year') a = new Date(n.getFullYear(), 0, 1);
    var f = function (d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
    return {a: a ? f(a) : '0000-00-00', b: '9999-99-99'};
  }
  function analytics() {
    var box = document.getElementById('stAn'); if (!box || !isStaff()) return;
    var old = document.getElementById('wrAn'); if (old) old.remove();
    var P = span(), inP = function (j) { return j.date && j.date >= P.a && j.date < P.b; };
    var all = jobs(), W = all.filter(function (j) { return j.visitType === 'warranty' && j.warranty && inP(j); });
    var by = {install: 0, equipment: 0, client: 0, none: 0, open: 0}, cost = 0, redo = {}, brk = {};
    W.forEach(function (j) {
      var r = j.field && j.field.warranty;
      if (!r) { by.open++; return; }
      by[r.reason] = (by[r.reason] || 0) + 1; cost += N(r.cost);
      if (r.reason === 'install') (j.warranty.installedBy || []).forEach(function (m) { redo[m] = (redo[m] || 0) + 1; });
      if (r.reason === 'equipment') (j.warranty.equipment || []).forEach(function (e) { var k = String(e).replace(/\s×\s\d+$/, ''); brk[k] = (brk[k] || 0) + 1; });
    });
    var mont = {};
    all.forEach(function (j) { if (MONTAGE[j.visitType] && j.assigned_master && inP(j)) mont[j.assigned_master] = (mont[j.assigned_master] || 0) + 1; });
    var tile = function (l, v) { return '<div class="wr-tile"><div class="wr-tl">' + l + '</div><div class="wr-tv">' + v + '</div></div>'; };
    var masters = Object.keys(redo).sort(function (a, b) { return redo[b] - redo[a]; });
    var eqs = Object.keys(brk).sort(function (a, b) { return brk[b] - brk[a]; }).slice(0, 10);
    var h = '<div class="st-card wr-an" id="wrAn"><div class="st-card-t">Гарантия<span>гарантийные выезды за период</span></div>';
    if (!W.length) h += '<div class="st-empty">За этот период гарантийных обращений не было</div>';
    else {
      h += '<div class="wr-tiles">' + tile('Обращений', W.length) + tile('Ошибка монтажа', by.install) + tile('Брак оборудования', by.equipment) +
        tile('Вина клиента', by.client) + tile('Не подтвердилось', by.none) + tile('Затраты', money(cost)) + (by.open ? tile('Без итога', by.open) : '') + '</div>';
      h += '<div class="wr-cols"><div><div class="wr-h">Переделки по мастерам</div>' + (masters.length ? masters.map(function (m) {
        var n = mont[m] || 0;
        return '<div class="fin-row"><span>' + E(m) + (n ? ' · монтажей ' + n : '') + '</span><span>' + redo[m] + (n ? ' · ' + Math.round(redo[m] * 100 / n) + '%' : '') + '</span></div>';
      }).join('') : '<div class="fin-muted fin-small">Ошибок монтажа нет</div>') + '</div>' +
        '<div><div class="wr-h">Брак по оборудованию</div>' + (eqs.length ? eqs.map(function (e) {
          return '<div class="fin-row"><span>' + E(e) + '</span><span>' + brk[e] + '</span></div>';
        }).join('') : '<div class="fin-muted fin-small">Брака не было</div>') + '</div></div>';
    }
    box.insertAdjacentHTML('beforeend', h + '</div>');
  }
  function wrapAn() {
    if (typeof window.renderAnalyticsPage !== 'function' || !window.renderAnalyticsPage.toString().match(/stAn/)) return false;
    if (window.renderAnalyticsPage.__war) return true;
    var orig = window.renderAnalyticsPage;
    window.renderAnalyticsPage = function () { var r = orig.apply(this, arguments); try { analytics(); } catch (e) {} return r; };
    window.renderAnalyticsPage.__war = true;
    return true;
  }

  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-wr-case],[data-wr-res],[data-wr-close],[data-wr-chip],[data-wr-go],[data-wr-save]');
    if (!t) return;
    if (t.hasAttribute('data-wr-case')) openCase(t.getAttribute('data-wr-case'));
    else if (t.hasAttribute('data-wr-res')) openRes(t.getAttribute('data-wr-res'));
    else if (t.hasAttribute('data-wr-close')) close();
    else if (!cur) return;
    else if (t.hasAttribute('data-wr-chip')) {
      var v = t.getAttribute('data-wr-chip');
      if (cur.deal) { var i = cur.complaint.indexOf(v); if (i > -1) cur.complaint.splice(i, 1); else cur.complaint.push(v); t.classList.toggle('on', i < 0); t.setAttribute('aria-pressed', i < 0); }
      else { cur.reason = v; [].forEach.call(t.parentNode.children, function (x) { x.classList.toggle('on', x === t); x.setAttribute('aria-pressed', x === t); });
        var hint = document.getElementById('wrClientHint'); if (hint) hint.hidden = v !== 'client'; }
      err('');
    }
    else if (t.hasAttribute('data-wr-go')) goCase();
    else if (t.hasAttribute('data-wr-save')) saveRes();
  });

  (function hook() { var a = wrapField(), b = wrapDeal(), c = wrapAn(); if (!(a && b && c)) setTimeout(hook, 400); })();
  Object.assign(window, {kpWarrantyCase: openCase, kpWarrantyResult: openRes});
})();
