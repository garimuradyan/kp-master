/* Шаг 11е «Загрузка бригад».
   • «График» → кнопка «Загрузка» (директор / админ / менеджер): неделя × мастера, часы занят / рабочие часы дня,
     цвет: зелёный — свободен, жёлтый — частично, красный — забит; выходной и отпуск видны.
     Ниже — «Ближайшее окно» на выбранный вид работ (с сегодняшнего дня, 21 день вперёд).
   • Окно выезда: «Окончание» само ставится по длительности вида работ (пока его не правили руками),
     подсказка «Свободно: мастер — дата, время» с кнопкой «Выбрать» и предупреждение о пересечении у мастера.
   • Настройки (директор / админ, кнопка «Настройки» в карточке): длительность каждого вида, рабочий день,
     выходные по дням недели и отпуска мастеров. Хранятся в kp_conf.load (kp_conf_set проверяет права в базе).
   Время выезда: «Окончание» − «Начало», если окончание позже; иначе — длительность вида из настроек. */
(function () {
  'use strict';

  var TYPES = [['inspection', 'Осмотр', 1], ['first_stage', 'Первый этап', 3], ['second_stage', 'Второй этап', 4], ['one_stage', 'Монтаж в один этап', 5],
    ['route', 'Закладка трассы', 3], ['ready_route', 'Монтаж на готовую трассу', 4], ['maintenance', 'ТО', 1.5], ['repair', 'Ремонт', 2], ['warranty', 'Гарантия', 2]];
  var WD = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
  var conf = null, confLoading = null, weekShift = 0, findType = 'one_stage', endTouched = false, slotT = null;

  function E(s) { return typeof esc === 'function' ? esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]; }); }
  function role() { var r = document.body.dataset.crmRole || (typeof getCrmRole === 'function' ? getCrmRole() : ''); return (r === 'superadmin' || r === 'director' || !r) ? 'director' : r; }
  function isStaff() { var r = role(); return r === 'director' || r === 'admin' || r === 'manager'; }
  function isBoss() { var r = role(); return r === 'director' || r === 'admin'; }
  function jobs() { return window.getScheduleJobs ? getScheduleJobs() : []; }
  function msg(t, k) { if (typeof toast === 'function') toast(t, k || 'success'); }
  function pad(n) { return String(n).padStart(2, '0'); }
  function key(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parse(k) { var m = String(k || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; }
  function dm(k) { var d = parse(k); return d ? pad(d.getDate()) + '.' + pad(d.getMonth() + 1) : ''; }
  function mins(t) { var m = String(t || '').match(/^(\d{1,2}):(\d{2})/); return m ? +m[1] * 60 + +m[2] : null; }
  function hhmm(m) { return pad(Math.floor(m / 60)) + ':' + pad(m % 60); }
  function hrs(m) { var h = Math.round(m / 6) / 10; return String(h).replace('.', ','); }
  function open() { try { return localStorage.getItem('kp_sch_load') === '1'; } catch (e) { return false; } }
  function setOpen(v) { try { localStorage.setItem('kp_sch_load', v ? '1' : '0'); } catch (e) {} }
  function masters() {
    var src = (window.employeesData && employeesData.length) ? employeesData : (window.teamData || []);
    return src.filter(function (e) { return e.role === 'master' && e.name && e.active !== false; }).map(function (e) { return e.name; })
      .filter(function (n, i, a) { return a.indexOf(n) === i; }).sort(function (a, b) { return a.localeCompare(b, 'ru'); });
  }

  /* ── настройки ── */
  function C() {
    var c = (conf && conf.load) || {};
    var dur = {}; TYPES.forEach(function (t) { var v = c.dur && +c.dur[t[0]]; dur[t[0]] = v > 0 && v <= 24 ? v : t[2]; });
    return {
      dur: dur,
      from: mins(c.from) != null ? c.from : '09:00', to: mins(c.to) != null ? c.to : '18:00',
      satTo: c.satTo === '' ? '' : (mins(c.satTo) != null ? c.satTo : '15:00'), sun: !!c.sun,
      off: c.off && typeof c.off === 'object' ? c.off : {}, vac: c.vac && typeof c.vac === 'object' ? c.vac : {}
    };
  }
  async function rpc(fn, args) {
    if (!window.sb || typeof rpcAuthParams !== 'function') return {ok: false, message: 'Нет связи'};
    try { var r = await sb.rpc(fn, Object.assign(rpcAuthParams(), args || {})); return (r && !r.error && r.data) ? r.data : {ok: false, message: 'Нет связи с сервером'}; }
    catch (e) { return {ok: false, message: 'Нет связи с сервером'}; }
  }
  var confFor = '';
  function loadConf() {
    var who = String(window.currentKeyId || '') + '|' + role();
    if (conf && confFor === who) return Promise.resolve(conf);
    if (confFor !== who) { conf = null; confFor = who; }
    if (!confLoading) confLoading = rpc('kp_conf_get').then(function (r) { confLoading = null; if (r && r.ok) conf = r.conf || {}; return conf; });
    return confLoading;
  }

  /* ── расчёт ── */
  // рабочие минуты мастера в день: [from, to] или null (выходной / отпуск)
  function workSpan(c, m, k) {
    var d = parse(k); if (!d) return null;
    var vac = (c.vac[m] || []).filter(function (v) { return v && v.from <= k && k <= v.to; })[0];
    if (vac) return {vac: vac};
    var wd = d.getDay();
    if ((c.off[m] || []).indexOf(wd) > -1) return {off: true};
    if (wd === 0 && !c.sun) return {off: true};
    var to = wd === 6 ? (c.satTo === '' ? null : c.satTo) : c.to;
    if (!to) return {off: true};
    var a = mins(c.from), b = mins(to);
    return b > a ? {a: a, b: b} : {off: true};
  }
  function jobSpan(c, j) {
    var a = mins(j.start); if (a == null) a = mins(c.from);
    var b = mins(j.end);
    if (b == null || b <= a) b = a + Math.round((c.dur[j.visitType] || 2) * 60);
    return [a, b];
  }
  function busy(c, m, k, skipId) {
    return jobs().filter(function (j) { return j.date === k && j.assigned_master === m && String(j.id) !== String(skipId || ''); })
      .map(function (j) { return jobSpan(c, j).concat([j]); }).sort(function (x, y) { return x[0] - y[0]; });
  }
  function freeSlot(c, m, k, need, after) {
    var w = workSpan(c, m, k); if (!w || w.a == null) return null;
    var t = Math.max(w.a, after || 0), list = busy(c, m, k);
    for (var i = 0; i < list.length; i++) {
      if (list[i][0] - t >= need && t + need <= w.b) return t;
      t = Math.max(t, list[i][1]);
    }
    return t + need <= w.b ? t : null;
  }
  function nowAfter(k) { var d = new Date(); return k === key(d) ? Math.ceil((d.getHours() * 60 + d.getMinutes()) / 30) * 30 : 0; }
  function findSlots(c, type, fromKey, max, onlyDay) {
    var need = Math.round((c.dur[type] || 2) * 60), out = [], ms = masters(), d = parse(fromKey) || new Date(), today = key(new Date());
    for (var i = 0; i < (onlyDay ? 1 : 21) && out.length < max; i++) {
      var k = key(new Date(d.getFullYear(), d.getMonth(), d.getDate() + i));
      if (k < today) continue;
      var day = [];
      ms.forEach(function (m) { var t = freeSlot(c, m, k, need, nowAfter(k)); if (t != null) day.push({m: m, k: k, t: t, need: need}); });
      day.sort(function (x, y) { return x.t - y.t; });
      out = out.concat(day.filter(function (s) { return !out.some(function (o) { return o.m === s.m; }); }));
    }
    return out.slice(0, max);
  }

  /* ── карточка «Загрузка» ── */
  function ensureCard() {
    var lay = document.querySelector('#page-schedule .schedule-layout'); if (!lay) return null;
    var c = document.getElementById('schLoadCard');
    if (!c) { c = document.createElement('div'); c.id = 'schLoadCard'; c.className = 'card sch-load-card'; c.hidden = true; lay.parentNode.insertBefore(c, lay.nextSibling); }
    var tb = document.querySelector('#page-schedule .schedule-toolbar');
    if (tb && !document.getElementById('schLoadBtn') && isStaff())
      tb.insertAdjacentHTML('beforeend', '<button class="btn btn-ghost btn-sm" id="schLoadBtn" data-ld-toggle aria-pressed="false">' + kpIco('chart') + ' Загрузка</button>');
    return c;
  }
  function weekStart() {
    var d = parse(window.kpScheduleDay ? kpScheduleDay() : '') || new Date();
    var wd = (d.getDay() + 6) % 7;
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() - wd + weekShift * 7);
  }
  async function render() {
    var card = ensureCard(); if (!card) return;
    var b = document.getElementById('schLoadBtn');
    if (!isStaff() || !open()) { card.hidden = true; if (b) b.setAttribute('aria-pressed', 'false'); return; }
    if (b) b.setAttribute('aria-pressed', 'true');
    card.hidden = false;
    if (!conf) { card.innerHTML = '<div class="card-title">Загрузка бригад</div><div class="fin-muted fin-small">Загрузка…</div>'; await loadConf(); if (!conf) { card.innerHTML = '<div class="card-title">Загрузка бригад</div><div class="fin-muted fin-small">Нет связи с сервером</div>'; return; } }
    var c = C(), ws = weekStart(), days = [];
    for (var i = 0; i < 7; i++) { var d = new Date(ws.getFullYear(), ws.getMonth(), ws.getDate() + i); if (d.getDay() !== 0 || c.sun) days.push(key(d)); }
    var ms = masters();
    var head = '<tr><th>Мастер</th>' + days.map(function (k) { return '<th>' + WD[parse(k).getDay()] + ' ' + parse(k).getDate() + '</th>'; }).join('') + '</tr>';
    var rows = ms.map(function (m) {
      return '<tr><td data-label="Мастер" class="ld-name"></td>' + days.map(function (k) {
        var w = workSpan(c, m, k), lbl = WD[parse(k).getDay()] + ' ' + parse(k).getDate();
        if (w.vac) return '<td data-label="' + lbl + '"><span class="ld-cell ld-x">отпуск</span></td>';
        if (w.off) return '<td data-label="' + lbl + '"><span class="ld-cell ld-x">выходной</span></td>';
        var used = busy(c, m, k).reduce(function (s, x) { return s + Math.max(0, Math.min(x[1], w.b) - Math.max(x[0], w.a)); }, 0);
        var cap = w.b - w.a, p = used / cap;
        return '<td data-label="' + lbl + '"><button type="button" class="ld-cell ' + (p >= .85 ? 'ld-full' : p > 0 ? 'ld-half' : 'ld-free') + '" data-ld-day="' + k + '" title="Открыть день">' + hrs(used) + '/' + hrs(cap) + ' ч</button></td>';
      }).join('') + '</tr>';
    }).join('');
    var opts = TYPES.map(function (t) { return '<option value="' + t[0] + '"' + (t[0] === findType ? ' selected' : '') + '>' + E(t[1]) + ' · ' + hrs(c.dur[t[0]] * 60) + ' ч</option>'; }).join('');
    var slots = findSlots(c, findType, key(new Date()), 3);
    var we = new Date(ws.getFullYear(), ws.getMonth(), ws.getDate() + 6);
    card.innerHTML = '<div class="ld-head"><div class="card-title">Загрузка бригад</div>' +
      '<div class="ld-nav"><button class="btn btn-ghost btn-sm" data-ld-week="-1" aria-label="Прошлая неделя">‹</button><span>' + dm(key(ws)) + ' – ' + dm(key(we)) + '</span>' +
      '<button class="btn btn-ghost btn-sm" data-ld-week="1" aria-label="Следующая неделя">›</button>' + (isBoss() ? '<button class="btn btn-ghost btn-sm" data-ld-conf>' + kpIco('gear') + ' Настройки</button>' : '') + '</div></div>' +
      (ms.length ? '<div class="ld-wrap"><table class="admin-table ld-tbl"><thead>' + head + '</thead><tbody>' + rows + '</tbody></table></div>'
        : '<div class="fin-muted fin-small">Нет мастеров — добавьте сотрудников с ролью «Мастер»</div>') +
      '<div class="ld-find"><label class="ld-find-l"><span>Ближайшее окно на</span><select class="fin-in" id="ldType">' + opts + '</select></label>' +
      '<div class="ld-slots">' + (slots.length ? slots.map(function (s) {
        return '<span class="ld-slot"><b></b> — ' + WD[parse(s.k).getDay()] + ' ' + dm(s.k) + ' с ' + hhmm(s.t) + '</span>';
      }).join('') : '<span class="fin-muted fin-small">Свободных окон на 3 недели вперёд нет</span>') + '</div></div>' +
      '<div class="fin-muted fin-small">Часы считаются по «Начало — Окончание» выезда, без окончания — по длительности вида работ из настроек.</div>';
    var nm = card.querySelectorAll('.ld-name'); ms.forEach(function (m, i) { nm[i].textContent = m; });
    var sb_ = card.querySelectorAll('.ld-slot b'); slots.forEach(function (s, i) { sb_[i].textContent = s.m; });
  }

  /* ── окно настроек ── */
  function openConf() {
    var c = C(), ms = masters();
    var ov = document.createElement('div'); ov.className = 'fld-sign-ov'; ov.id = 'ldOv';
    ov.innerHTML = '<div class="fld-sign ld-dlg" role="dialog" aria-modal="true" aria-label="Загрузка: настройки">' +
      '<div class="fld-sign-h"><b>Загрузка: настройки</b><button class="fin-x" data-ld-close aria-label="Закрыть">×</button></div>' +
      '<div class="ld-sec">Сколько длится выезд, ч</div><div class="ld-grid">' + TYPES.map(function (t) {
        return '<label class="cash-f"><span>' + E(t[1]) + '</span><input class="fin-in" type="number" min="0.5" max="24" step="0.5" data-ld-dur="' + t[0] + '" value="' + c.dur[t[0]] + '"></label>';
      }).join('') + '</div>' +
      '<div class="ld-sec">Рабочий день</div><div class="ld-grid">' +
      '<label class="cash-f"><span>Начало</span><input class="fin-in" type="time" id="ldFrom" value="' + E(c.from) + '"></label>' +
      '<label class="cash-f"><span>Конец (пн–пт)</span><input class="fin-in" type="time" id="ldTo" value="' + E(c.to) + '"></label>' +
      '<label class="cash-f"><span>Суббота до (пусто — выходной)</span><input class="fin-in" type="time" id="ldSat" value="' + E(c.satTo) + '"></label>' +
      '<label class="cash-f ld-chk"><span class="ch-check"><input type="checkbox" id="ldSun"' + (c.sun ? ' checked' : '') + '></span><span>Воскресенье — рабочий</span></label></div>' +
      '<div class="ld-sec">Выходные и отпуска мастеров</div>' + (ms.length ? ms.map(function (m, i) {
        var off = c.off[m] || [], vac = (c.vac[m] || []).filter(function (v) { return v.to >= key(new Date()); })[0] || {};
        return '<div class="ld-emp" data-ld-emp="' + i + '"><div class="ld-emp-n"></div><div class="ld-days">' + [1, 2, 3, 4, 5, 6, 0].map(function (wd) {
          return '<button type="button" class="cash-chip' + (off.indexOf(wd) > -1 ? ' on' : '') + '" data-ld-off="' + wd + '" aria-pressed="' + (off.indexOf(wd) > -1) + '">' + WD[wd] + '</button>';
        }).join('') + '</div><div class="ld-vac"><label class="cash-f"><span>Отпуск с</span><input class="fin-in" type="date" data-ld-vf value="' + E(vac.from || '') + '"></label>' +
          '<label class="cash-f"><span>по</span><input class="fin-in" type="date" data-ld-vt value="' + E(vac.to || '') + '"></label></div></div>';
      }).join('') + '<div class="fin-muted fin-small">Отмеченные дни недели — постоянные выходные мастера.</div>' : '<div class="fin-muted fin-small">Мастеров нет</div>') +
      '<div class="fld-err" id="ldErr"></div><div class="fin-actions"><button class="btn btn-ghost btn-sm" data-ld-close>Отмена</button><button class="btn btn-primary btn-sm" data-ld-save>Сохранить</button></div></div>';
    ov.addEventListener('click', function (e) { if (e.target === ov) ov.remove(); });
    document.body.appendChild(ov);
    var names = ov.querySelectorAll('.ld-emp-n'); ms.forEach(function (m, i) { names[i].textContent = m; });
  }
  async function saveConf() {
    var ov = document.getElementById('ldOv'); if (!ov) return;
    var er = document.getElementById('ldErr'), c = C(), ms = masters(), out = {dur: {}, off: {}, vac: {}};
    [].forEach.call(ov.querySelectorAll('[data-ld-dur]'), function (i) { var v = +String(i.value).replace(',', '.'); if (v > 0 && v <= 24) out.dur[i.getAttribute('data-ld-dur')] = Math.round(v * 2) / 2; });
    out.from = ov.querySelector('#ldFrom').value || '09:00'; out.to = ov.querySelector('#ldTo').value || '18:00';
    out.satTo = ov.querySelector('#ldSat').value || ''; out.sun = ov.querySelector('#ldSun').checked;
    if (mins(out.to) <= mins(out.from)) { er.textContent = 'Конец рабочего дня должен быть позже начала'; return; }
    if (out.satTo && mins(out.satTo) <= mins(out.from)) { er.textContent = 'Суббота: конец должен быть позже начала'; return; }
    var bad = '';
    ms.forEach(function (m, i) {
      var box = ov.querySelector('[data-ld-emp="' + i + '"]'); if (!box) return;
      var off = [].filter.call(box.querySelectorAll('[data-ld-off]'), function (b) { return b.classList.contains('on'); }).map(function (b) { return +b.getAttribute('data-ld-off'); });
      if (off.length) out.off[m] = off;
      var f = box.querySelector('[data-ld-vf]').value, t = box.querySelector('[data-ld-vt]').value;
      var keep = (c.vac[m] || []).filter(function (v) { return v.to < key(new Date()); }).slice(-5);   // прошлые отпуска оставляем для истории загрузки
      if (f || t) { if (!f || !t || t < f) bad = bad || m; else keep.push({from: f, to: t}); }
      if (keep.length) out.vac[m] = keep;
    });
    if (bad) { er.textContent = 'Отпуск: укажите обе даты, «по» не раньше «с» (' + bad + ')'; return; }
    var b = ov.querySelector('[data-ld-save]'); b.disabled = true;
    var r = await rpc('kp_conf_set', {p_part: 'load', p_value: out});
    b.disabled = false;
    if (!r || !r.ok) { er.textContent = (r && r.message) || 'Не удалось сохранить'; return; }
    conf = conf || {}; conf.load = out;
    ov.remove(); msg('Настройки загрузки сохранены'); render();
  }

  /* ── окно выезда: окончание по виду, подсказка «свободно», пересечение ── */
  function hintBox() {
    var m = document.getElementById('schMaster'); if (!m) return null;
    var h = document.getElementById('schLoadHint');
    if (!h) { h = document.createElement('div'); h.id = 'schLoadHint'; h.className = 'sch-load-hint'; h.hidden = true; m.parentNode.appendChild(h); }
    return h;
  }
  function autoEnd() {
    if (endTouched || !conf) return;
    var s = document.getElementById('schStart'), e = document.getElementById('schEnd'), t = document.getElementById('schVisitType');
    var a = mins(s && s.value); if (a == null || !e || !t) return;
    var b = Math.min(23 * 60 + 59, a + Math.round((C().dur[t.value] || 2) * 60));
    e.value = hhmm(b);
  }
  function modalHint() {
    var h = hintBox(); if (!h || !isStaff() || !conf) return;
    var c = C(), d = (document.getElementById('schDate') || {}).value, m = (document.getElementById('schMaster') || {}).value,
      t = (document.getElementById('schVisitType') || {}).value || 'inspection', id = (document.getElementById('scheduleEditId') || {}).value || '';
    var s = mins((document.getElementById('schStart') || {}).value), e = mins((document.getElementById('schEnd') || {}).value);
    if (s != null && (e == null || e <= s)) e = s + Math.round((c.dur[t] || 2) * 60);
    var html = '';
    if (d && m && s != null) {
      var clash = busy(c, m, d, id).filter(function (x) { return x[0] < e && s < x[1]; })[0];
      var w = workSpan(c, m, d);
      if (w && w.vac) html += '<div class="ld-warn">У мастера в этот день отпуск</div>';
      else if (w && w.off) html += '<div class="ld-warn">У мастера в этот день выходной</div>';
      if (clash) html += '<div class="ld-warn">Пересечение: в ' + hhmm(clash[0]) + '–' + hhmm(clash[1]) + ' у мастера уже выезд</div>';
    }
    var slots = d ? findSlots(c, t, d, 3) : [];
    if (!m || html) {
      if (slots.length) html += '<div class="ld-sl-t">Свободно (' + hrs(c.dur[t] * 60) + ' ч):</div>' + slots.map(function (x, i) {
        return '<div class="ld-sl"><span><b></b> — ' + WD[parse(x.k).getDay()] + ' ' + dm(x.k) + ', ' + hhmm(x.t) + '–' + hhmm(x.t + x.need) + '</span><button type="button" class="btn btn-ghost btn-sm" data-ld-pick="' + i + '">Выбрать</button></div>';
      }).join('');
    }
    h.innerHTML = html; h.hidden = !html; h._slots = slots;
    var bs = h.querySelectorAll('.ld-sl b'); slots.forEach(function (x, i) { if (bs[i]) bs[i].textContent = x.m; });
  }
  function pick(i) {
    var h = document.getElementById('schLoadHint'), s = h && h._slots && h._slots[i]; if (!s) return;
    var sel = document.getElementById('schMaster');
    if (sel) { if (![].some.call(sel.options, function (o) { return o.value === s.m; })) sel.add(new Option(s.m, s.m)); sel.value = s.m; }
    var d = document.getElementById('schDate'); if (d) d.value = s.k;
    var st = document.getElementById('schStart'); if (st) st.value = hhmm(s.t);
    var en = document.getElementById('schEnd'); if (en) en.value = hhmm(s.t + s.need);
    endTouched = false;
    modalHint();
  }

  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-ld-toggle],[data-ld-week],[data-ld-day],[data-ld-conf],[data-ld-close],[data-ld-save],[data-ld-off],[data-ld-pick]');
    if (!t) return;
    if (t.hasAttribute('data-ld-toggle')) { setOpen(!open()); weekShift = 0; render(); }
    else if (t.hasAttribute('data-ld-week')) { weekShift += +t.getAttribute('data-ld-week'); render(); }
    else if (t.hasAttribute('data-ld-day')) { weekShift = 0; if (window.selectScheduleDate) selectScheduleDate(t.getAttribute('data-ld-day')); var dc = document.querySelector('.schedule-day-card'); if (dc) dc.scrollIntoView({behavior: 'smooth', block: 'start'}); }
    else if (t.hasAttribute('data-ld-conf')) openConf();
    else if (t.hasAttribute('data-ld-close')) { var o = document.getElementById('ldOv'); if (o) o.remove(); }
    else if (t.hasAttribute('data-ld-save')) saveConf();
    else if (t.hasAttribute('data-ld-off')) { var on = !t.classList.contains('on'); t.classList.toggle('on', on); t.setAttribute('aria-pressed', on); }
    else if (t.hasAttribute('data-ld-pick')) pick(+t.getAttribute('data-ld-pick'));
  });
  document.addEventListener('change', function (e) {
    var id = e.target && e.target.id;
    if (id === 'ldType') { findType = e.target.value; render(); return; }
    if (id === 'schEnd') endTouched = true;
    if (id === 'schVisitType' || id === 'schStart') autoEnd();
    if (/^sch(Date|Master|VisitType|Start|End)$/.test(id || '')) { clearTimeout(slotT); slotT = setTimeout(modalHint, 100); }
  });

  (function hook() {
    if (typeof window.renderSchedule !== 'function' || typeof window.openScheduleModal !== 'function') { setTimeout(hook, 400); return; }
    if (!window.renderSchedule.__load) {
      var orig = window.renderSchedule;
      window.renderSchedule = function () { var r = orig.apply(this, arguments); try { render(); } catch (e) {} return r; };
      window.renderSchedule.__load = true;
    }
    if (!window.openScheduleModal.__load) {
      var om = window.openScheduleModal;
      window.openScheduleModal = function (jobId) {
        var r = om.apply(this, arguments);
        endTouched = !!jobId;   // у существующего выезда окончание не трогаем
        var h = hintBox(); if (h) h.hidden = true;
        if (isStaff()) loadConf().then(function () { if (!jobId) autoEnd(); modalHint(); });
        return r;
      };
      window.openScheduleModal.__load = true;
      // флаги других обёрток (map.js) переносим, чтобы они не обернули второй раз
      if (om.__map) window.openScheduleModal.__map = true;
    }
    var pg = document.getElementById('page-schedule'); if (pg && pg.classList.contains('active')) render();
  })();
  window.kpLoadReset = function () { conf = null; };
})();
