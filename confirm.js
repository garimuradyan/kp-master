/* Подтверждение выездов (пункт 25, migration_66, решение владельца 17.12.2026).
   • Рабочие дни компании — общая настройка (settings.workDays [0..6], settings.holidays [даты]):
     «Настройки» → «Компания» и первый вход (onboard.js). kpWorkDaysRead / kpWorkDaysFill / kpWorkDaysHtml.
   • «График» → кнопка «Подтверждения»: выезды, которые подтверждаем сегодня (последний рабочий день перед ними),
     чей клиент, статус, кнопки «Подтвердил / Не дозвонился / Отказ / Перенос», «Позвонить», «Написать».
     Менеджер видит своих клиентов или всех — как выбрал директор (kp_conf.confirm.scope).
   • Значок статуса у выездов в «Графике» — у всех, и у мастера.
   • «Настройки» → «Подтверждение выездов» (директор/админ): включить, автоотправка клиенту, время напоминаний, текст.
   • Уведомление «#confirm» открывает список. */
(function () {
  'use strict';

  var WD = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'], WD_ORDER = [1, 2, 3, 4, 5, 6, 0];
  var WD_FULL = ['воскресенье', 'понедельник', 'вторник', 'среду', 'четверг', 'пятницу', 'субботу'];
  var VL = {inspection: 'Осмотр', first_stage: 'Первый этап', second_stage: 'Второй этап', one_stage: 'Монтаж', route: 'Трасса', ready_route: 'Монтаж на трассу', maintenance: 'ТО', repair: 'Ремонт', warranty: 'Гарантия'};
  var OLD_TEXT = 'Здравствуйте, {имя}! Напоминаем: {дата} {время} к вам приедет мастер компании «{компания}» ({работа}). Всё в силе? Ответьте, пожалуйста: «Да» — ждём, «Нет» — перенесём.';
  var DEF_TEXT = 'Здравствуйте, {имя}! Напоминаем: {дата} {время} к вам приедет мастер компании «{компания}» ({работа}).';
  // вопрос цифрами CRM добавляет сама (kp_confirm_ask в базе) — по нему понимает ответ клиента
  var ASK = 'Ответьте, пожалуйста, одной цифрой:\n1 — всё в силе, ждём мастера\n2 — нужно перенести\n3 — отменить выезд';
  var conf = null, data = null, busy = false, filt = 'all';

  function E(s) { return typeof esc === 'function' ? esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]; }); }
  function role() { var r = document.body.dataset.crmRole || (typeof getCrmRole === 'function' ? getCrmRole() : ''); return (r === 'superadmin' || r === 'director' || !r) ? 'director' : r; }
  function isStaff() { var r = role(); return r === 'director' || r === 'admin' || r === 'manager'; }
  function isBoss() { var r = role(); return r === 'director' || r === 'admin'; }
  function me() { return String((window.currentEmployeeData && currentEmployeeData.name) || '').trim() || (typeof kpOwnerName === 'function' ? kpOwnerName() : ''); }
  function msg(t, k) { if (typeof toast === 'function') toast(t, k || 'success'); }
  function S() { return window.settings || {}; }
  function key(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function pd(s) { var m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; }
  function d2(s) { var m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + '.' + m[2] : ''; }
  function dayName(s) { var d = pd(s); return d ? WD_FULL[d.getDay()] : ''; }
  function plural(n, a, b, c) { var m = n % 10, h = n % 100; return m === 1 && h !== 11 ? a : (m >= 2 && m <= 4 && (h < 12 || h > 14) ? b : c); }
  async function rpc(fn, args) {
    if (!window.sb || typeof rpcAuthParams !== 'function') return {ok: false, message: 'Нет связи'};
    try { var r = await sb.rpc(fn, Object.assign(rpcAuthParams(), args || {})); return (r && !r.error && r.data) ? r.data : {ok: false, message: (r && r.error && r.error.message) || 'Нет связи с сервером'}; }
    catch (e) { return {ok: false, message: 'Нет связи с сервером'}; }
  }
  async function loadConf(force) {
    if (conf && !force) return conf;
    var r = await rpc('kp_conf_get');
    if (r && r.ok) conf = r.conf || {};
    return conf || {};
  }
  function C() {
    var c = (conf && conf.confirm) || {};
    return {on: c.on === true, send: c.send === true, sendAt: c.sendAt || '10:00', remindAt: c.remindAt == null ? '10:00' : c.remindAt,
      remind2At: c.remind2At == null ? '16:00' : c.remind2At, bossAt: c.bossAt == null ? '17:00' : c.bossAt,
      types: Array.isArray(c.types) ? c.types : Object.keys(VL), scope: c.scope === 'all' ? 'all' : 'own', text: (c.text && c.text !== OLD_TEXT) ? c.text : DEF_TEXT};
  }

  /* ── 1. рабочие дни компании ── */
  function workDays() { var w = S().workDays; return Array.isArray(w) && w.length ? w.map(Number) : [1, 2, 3, 4, 5]; }
  function holidays() { var h = S().holidays; return Array.isArray(h) ? h.filter(function (x) { return /^\d{4}-\d{2}-\d{2}$/.test(x); }) : []; }
  // общая разметка: галочки пн–вс (и в «Настройках», и на первом входе)
  window.kpWorkDaysHtml = function (prefix, days) {
    days = days || workDays();
    return '<div class="wd-row" role="group" aria-label="Рабочие дни">' + WD_ORDER.map(function (d) {
      return '<label class="wd-chip"><input type="checkbox" data-wd="' + prefix + '" value="' + d + '"' + (days.indexOf(d) >= 0 ? ' checked' : '') + '><span>' + WD[d] + '</span></label>';
    }).join('') + '</div>';
  };
  window.kpWorkDaysPick = function (prefix) {
    var v = [].slice.call(document.querySelectorAll('input[data-wd="' + prefix + '"]')).filter(function (x) { return x.checked; }).map(function (x) { return +x.value; });
    return v.length ? v : null;
  };
  var hol = null;   // нерабочие даты в окне настроек (пока не сохранили)
  function settingsBlock() {
    var anchor = document.getElementById('s-city'); if (!anchor) return null;
    var grid = anchor.closest('.form-grid'); if (!grid) return null;
    var b = document.getElementById('wdBlock');
    if (!b) {
      b = document.createElement('div'); b.id = 'wdBlock'; b.className = 'wd-block';
      grid.parentNode.insertBefore(b, grid.nextSibling);
    }
    return b;
  }
  function drawHol() {
    var box = document.getElementById('wdHolList'); if (!box) return;
    var list = (hol || []).slice().sort();
    box.innerHTML = list.length ? list.map(function (x) { return '<span class="wd-hol">' + E(d2(x) + '.' + x.slice(0, 4)) + '<button type="button" class="wd-hol-x" data-wd-hol-del="' + E(x) + '" aria-label="Убрать дату">×</button></span>'; }).join('') : '<span class="fin-muted fin-small">Нет</span>';
  }
  window.kpWorkDaysFill = function () {
    var b = settingsBlock(); if (!b) return;
    hol = holidays();
    b.innerHTML = '<div class="settings-subtitle">Рабочие дни компании</div>' +
      '<p class="settings-note">По ним CRM решает, когда напоминать и подтверждать выезды: выезд подтверждают в последний рабочий день перед ним. Например, если воскресенье выходной, выезды на понедельник подтверждают в субботу.</p>' +
      kpWorkDaysHtml('s') +
      '<div class="wd-hol-row"><span class="wd-hol-lbl">Нерабочие даты (праздники)</span><span id="wdHolList" class="wd-hol-list"></span>' +
      '<span class="wd-hol-add"><input type="date" id="wdHolIn" aria-label="Нерабочая дата"><button type="button" class="btn btn-ghost btn-sm" data-wd-hol-add>Добавить</button></span></div>';
    drawHol();
  };
  window.kpWorkDaysRead = function () {
    var w = document.querySelector('input[data-wd="s"]') ? kpWorkDaysPick('s') : null;
    return {workDays: w || S().workDays || null, holidays: hol ? hol.slice().sort() : holidays()};
  };

  /* ── 2. значки в «Графике» ── */
  var ST = {
    ok: ['Подтверждён', 'cf-ok'], no: ['Отказ', 'cf-no'], move: ['Просит перенос', 'cf-wait'], nocall: ['Не дозвонились', 'cf-wait'], sent: ['Ждём ответа', 'cf-sent'], '': ['Не подтверждён', 'cf-wait']
  };
  function stOf(c) { c = c || {}; var s = c.st || ''; return ST[s] ? s : ''; }
  function badge(c, small) {
    var s = stOf(c), t = ST[s];
    var txt = s === 'ok' ? '✓ ' + t[0] : s === 'nocall' && c && c.tries > 1 ? t[0] + ' ×' + c.tries : t[0];
    return '<span class="cf-badge ' + t[1] + (small ? ' cf-sm' : '') + '">' + E(txt) + '</span>';
  }
  function today() { return key(new Date()); }
  function decorate() {
    var on = !!(conf && C().on), jobs = window.getScheduleJobs ? getScheduleJobs() : [], t = today();
    jobs.forEach(function (j) {
      var marked = !!(j.confirm && j.confirm.st);
      // отмеченный выезд — значок всегда; «Не подтверждён» — только если компания включила подтверждение
      if (!j.date || j.date < t || !(marked || (on && C().types.indexOf(j.visitType || 'one_stage') >= 0))) return;
      if (j.field && (j.field.status === 'done' || j.field.signature)) return;
      var el = document.getElementById('sjob-' + j.id); if (!el) return;
      var top = el.querySelector('.schedule-job-top'); if (!top || top.querySelector('.cf-badge')) return;
      top.insertAdjacentHTML('beforeend', badge(j.confirm, true));
    });
  }

  /* ── 3. карточка «Подтверждения» в «Графике» ── */
  function open() { try { return localStorage.getItem('kp_sch_cf') === '1'; } catch (e) { return false; } }
  function setOpen(v) { try { localStorage.setItem('kp_sch_cf', v ? '1' : '0'); } catch (e) {} }
  function ensureCard() {
    var lay = document.querySelector('#page-schedule .schedule-layout'); if (!lay) return null;
    var c = document.getElementById('schCfCard');
    if (!c) { c = document.createElement('div'); c.id = 'schCfCard'; c.className = 'card sch-cf-card'; c.hidden = true; lay.parentNode.insertBefore(c, lay); }
    var tb = document.querySelector('#page-schedule .schedule-toolbar');
    if (tb && !document.getElementById('schCfBtn') && isStaff()) {
      tb.insertAdjacentHTML('beforeend', '<button class="btn btn-ghost btn-sm" id="schCfBtn" data-cf-toggle aria-pressed="false">' + (typeof kpIco === 'function' ? kpIco('calcheck') : '') + ' Подтверждения</button>');
    }
    return c;
  }
  function render() {
    var c = ensureCard(); if (!c) return;
    loadConf().then(decorate);
    var b = document.getElementById('schCfBtn');
    if (!isStaff() || !open()) { c.hidden = true; if (b) b.setAttribute('aria-pressed', 'false'); return; }
    if (b) b.setAttribute('aria-pressed', 'true');
    c.hidden = false;
    if (!data) { c.innerHTML = '<div class="card-title">Подтверждение выездов</div><div class="fin-muted fin-small">Загрузка…</div>'; load(); return; }
    draw(c);
  }
  async function load() {
    if (busy) return; busy = true;
    var r = await rpc('kp_confirm_list');
    busy = false;
    data = r && r.ok ? r : {err: (r && r.message) || 'Не удалось загрузить'};
    var c = document.getElementById('schCfCard'); if (c && !c.hidden) draw(c);
  }
  function daysLabel(days) {
    if (!days || !days.length) return '';
    if (days.length === 1) return dayName(days[0]) + ', ' + d2(days[0]);
    return d2(days[0]) + '–' + d2(days[days.length - 1]);
  }
  function draw(c) {
    if (data.err) { c.innerHTML = '<div class="card-title">Подтверждение выездов</div><div class="fld-err">' + E(data.err) + '</div>'; return; }
    var items = data.items || [], days = data.days || [];
    var cnt = {all: items.length, ok: 0, wait: 0, bad: 0};
    items.forEach(function (x) { var s = stOf(x.confirm); if (s === 'ok') cnt.ok++; else if (s === 'no') cnt.bad++; else cnt.wait++; });
    var when = data.workday ? 'подтвердить сегодня' : 'подтвердить в ближайший рабочий день';
    var h = '<div class="cf-head"><div class="card-title">Выезды на ' + E(daysLabel(days)) + '</div><span class="fin-muted fin-small">' + E(when) + '</span></div>';
    if (!data.on) h += '<div class="cf-off">Автоматические напоминания выключены — отмечать можно вручную. ' + (isBoss() ? 'Включить: «Настройки» → «Подтверждение выездов».' : 'Включает директор или администратор.') + '</div>';
    h += '<div class="cf-kpi">' +
      '<div><b>' + cnt.all + '</b><span>' + plural(cnt.all, 'выезд', 'выезда', 'выездов') + '</span></div>' +
      '<div><b class="cf-c-ok">' + cnt.ok + '</b><span>подтверждено</span></div>' +
      '<div><b class="cf-c-wait">' + cnt.wait + '</b><span>не подтверждено</span></div>' +
      '<div><b class="cf-c-no">' + cnt.bad + '</b><span>отказ</span></div></div>';
    var F = [['all', 'Все'], ['wait', 'Не подтверждены'], ['ok', 'Подтверждены']];
    if (data.scope === 'all' && !isBoss()) F.push(['mine', 'Мои клиенты']);
    h += '<div class="cf-filt" role="group" aria-label="Фильтр">' + F.map(function (f) { return '<button type="button" class="cf-chip' + (filt === f[0] ? ' on' : '') + '" data-cf-filt="' + f[0] + '">' + f[1] + '</button>'; }).join('') + '</div>';
    var list = items.filter(function (x) {
      var s = stOf(x.confirm);
      if (filt === 'ok') return s === 'ok';
      if (filt === 'wait') return s !== 'ok' && s !== 'no';
      if (filt === 'mine') return x.owner === me();
      return true;
    });
    if (!list.length) {
      h += '<div class="fin-muted fin-small cf-empty">' + (items.length ? 'Здесь пусто — смените фильтр.' : 'На эти дни выездов нет.') + '</div>';
    } else {
      h += '<table class="wh-tbl cf-tbl"><thead><tr><th>Время</th><th>Клиент</th><th>Работа</th><th>Мастер</th><th>Чей клиент</th><th>Статус</th><th>Действие</th></tr></thead><tbody>' +
        list.map(row).join('') + '</tbody></table>';
    }
    c.innerHTML = h;
  }
  function row(x) {
    var cf = x.confirm || {}, s = stOf(cf);
    var sub = '';
    if (cf.via === 'chat' && (s === 'ok' || s === 'move' || s === 'no')) sub = 'ответил в чате';   // ответ цифрой — статус уже всё говорит
    else if (cf.reply && s !== 'ok') sub = 'клиент: «' + cf.reply + '»' + (cf.errs ? ' — попросили ответить цифрой' : '');
    else if (s === 'ok') sub = cf.by ? 'отметил(а) ' + cf.by : '';
    else if (s === 'sent') sub = 'сообщение отправлено';
    else if (cf.failed) sub = 'сообщение не ушло — позвоните';
    else if (cf.nochat) sub = 'чата нет — позвоните';
    else if (cf.moved_from) sub = 'перенесён с ' + d2(cf.moved_from) + (cf.moved_from.length > 10 ? cf.moved_from.slice(10) : '');
    if (cf.note) sub += (sub ? ' · ' : '') + cf.note;
    var tel = String(x.phone || '').replace(/[^\d+]/g, '');
    var acts = x.done ? '<span class="fin-muted fin-small">выезд уже выполнен</span>' :
      '<div class="cf-acts">' +
      (s !== 'ok' ? '<button class="btn btn-primary btn-sm" data-cf-set="ok" data-cf-id="' + x.id + '">Подтвердил</button>' : '') +
      (s !== 'ok' && s !== 'no' ? '<button class="btn btn-ghost btn-sm" data-cf-set="nocall" data-cf-id="' + x.id + '">Не дозвонился</button>' : '') +
      (s !== 'no' ? '<button class="btn btn-ghost btn-sm" data-cf-move="' + x.id + '">Перенос</button>' : '') +
      (s !== 'no' ? '<button class="btn btn-ghost btn-sm" data-cf-set="no" data-cf-id="' + x.id + '">Отказ</button>' : '') +
      (tel ? '<a class="btn btn-ghost btn-sm" href="tel:' + E(tel) + '">Позвонить</a>' : '') +
      (x.chat ? '<button class="btn btn-ghost btn-sm" data-cf-chat="' + Number(x.chat) + '">Написать</button>' : '') +
      (s ? '<button class="btn btn-ghost btn-sm" data-cf-set="" data-cf-id="' + x.id + '">Сбросить</button>' : '') + '</div>';
    return '<tr><td data-label="Время">' + E(x.start || '—') + (data.days && data.days.length > 1 ? '<div class="fin-muted fin-small">' + E(d2(x.date)) + '</div>' : '') + '</td>' +
      '<td data-label="Клиент"><b class="cf-name">' + E(x.client || 'Без имени') + '</b>' + (x.phone ? '<div class="fin-muted fin-small cf-ph">' + E(x.phone) + '</div>' : '') + '</td>' +
      '<td data-label="Работа">' + E(VL[x.type] || 'Выезд') + '</td>' +
      '<td data-label="Мастер">' + E(x.master || '—') + '</td>' +
      '<td data-label="Чей клиент">' + E(x.owner || '—') + '</td>' +
      '<td data-label="Статус">' + badge(cf) + (sub ? '<div class="fin-muted fin-small cf-sub">' + E(sub) + '</div>' : '') + '</td>' +
      '<td data-label="Действие">' + acts + '</td></tr>';
  }
  async function setSt(id, st, btn) {
    var note = '';
    if (st === 'no') {
      if (!confirm('Клиент отказался от выезда? Отметим «Отказ». Сам выезд останется в графике — удалите его, если он больше не нужен.')) return;
    }
    if (btn) btn.disabled = true;
    var r = await rpc('kp_job_confirm', {p_job_id: Number(id), p_st: st, p_note: note});
    if (btn) btn.disabled = false;
    if (!r || !r.ok) { msg((r && r.message) || 'Не удалось отметить', 'error'); return; }
    (data.items || []).forEach(function (x) { if (String(x.id) === String(id)) x.confirm = r.confirm; });
    var j = (window.getScheduleJobs ? getScheduleJobs() : []).find(function (x) { return String(x.id) === String(id); });
    if (j) j.confirm = r.confirm;
    msg(st === 'ok' ? 'Выезд подтверждён ✓' : st === 'no' ? 'Отмечен отказ' : st === 'nocall' ? 'Отмечено: не дозвонились' : 'Отметка снята');
    if (typeof window.kpScheduleRerender === 'function') window.kpScheduleRerender(); else render();
    try { modalRow(); } catch (e) {}
  }

  /* ── 4. «Настройки» → «Подтверждение выездов» ── */
  async function settingsCard() {
    var pg = document.getElementById('page-settings'); if (!pg || !isStaff()) return;
    var after = document.getElementById('reviewsCard') || document.getElementById('serviceCard'); if (!after) return;
    var card = document.getElementById('confirmCard');
    if (!card) { card = document.createElement('div'); card.className = 'card'; card.id = 'confirmCard'; after.parentNode.insertBefore(card, after.nextSibling); }
    await loadConf(true);
    var c = C(), ro = !isBoss(), dis = ro ? ' disabled' : '';
    var wdTxt = workDays().slice().sort(function (a, b) { return (a || 7) - (b || 7); }).map(function (d) { return WD[d]; }).join(', ');
    card.innerHTML = '<div class="card-title">Подтверждение выездов</div>' +
      '<p class="settings-note">Выезд подтверждают в последний рабочий день перед ним (рабочие дни компании: ' + E(wdTxt) + ' — меняются выше, в блоке «Компания»). ' +
      'Список — «График» → «Подтверждения». Ответственному приходят напоминания (колокольчик и push), директору — сводка. Если включена отправка, CRM сама пишет клиенту в его чат с компанией и просит ответить цифрой: 1 — всё в силе (выезд подтверждается сам), 2 — перенести, 3 — отменить (ответственному приходит уведомление). Ответил не цифрой — CRM вежливо попросит цифру, после второго раза — уведомление «позвоните». Чата нет — выезд остаётся «позвонить».</p>' +
      '<label class="rv-on"><span class="ch-check"><input type="checkbox" id="cfOn"' + (c.on ? ' checked' : '') + dis + '></span><span>Напоминать о подтверждении выездов (по умолчанию выключено)</span></label>' +
      '<label class="rv-on"><span class="ch-check"><input type="checkbox" id="cfSend"' + (c.send ? ' checked' : '') + dis + '></span><span>Отправлять клиенту сообщение автоматически (в его чат: WhatsApp, Telegram, Max, ВК, Авито)</span></label>' +
      '<div class="rv-grid cf-times">' +
      '<div class="field"><label for="cfSendAt">Время отправки клиенту</label><input id="cfSendAt" type="time" value="' + E(c.sendAt) + '"' + dis + '></div>' +
      '<div class="field"><label for="cfRemAt">Напомнить ответственному</label><input id="cfRemAt" type="time" value="' + E(c.remindAt) + '"' + dis + '></div>' +
      '<div class="field"><label for="cfRem2At">Повторное напоминание</label><input id="cfRem2At" type="time" value="' + E(c.remind2At) + '"' + dis + '></div>' +
      '<div class="field"><label for="cfBossAt">Сводка директору и админам</label><input id="cfBossAt" type="time" value="' + E(c.bossAt) + '"' + dis + '></div>' +
      '</div><div class="fin-muted fin-small cf-hint">Повторное — только если подтверждены не все. Пустое время — это напоминание не присылать. Клиентам пишем до 20:00.</div>' +
      '<div class="field"><label>Кого видит менеджер в «Подтверждениях»</label><div class="cf-seg" role="radiogroup">' +
      '<label class="rv-on"><input type="radio" name="cfScope" value="own"' + (c.scope === 'own' ? ' checked' : '') + dis + '><span>Только своих клиентов</span></label>' +
      '<label class="rv-on"><input type="radio" name="cfScope" value="all"' + (c.scope === 'all' ? ' checked' : '') + dis + '><span>Всех — если кто-то не работает, подтвердят другие</span></label></div></div>' +
      '<div class="field"><label>Какие выезды подтверждать</label><div class="cf-types">' + Object.keys(VL).map(function (t) {
        return '<label class="rv-on"><span class="ch-check"><input type="checkbox" data-cf-type value="' + t + '"' + (c.types.indexOf(t) >= 0 ? ' checked' : '') + dis + '></span><span>' + E(VL[t]) + '</span></label>';
      }).join('') + '</div></div>' +
      '<div class="field"><label for="cfText">Текст сообщения клиенту</label><textarea id="cfText" rows="3" maxlength="1000"' + dis + '></textarea>' +
      '<div class="fin-muted fin-small">Подставляется: {имя} {дата} {время} {работа} {адрес} {мастер} {компания}. Например: «в понедельник 21.12 с 10:00 до 13:00».</div>' +
      '<div class="cf-ask"><div class="cf-ask-l">В конце CRM всегда добавит (не меняется — по нему CRM понимает ответ):</div><div class="cf-ask-t">' + E(ASK).replace(/\n/g, '<br>') + '</div></div></div>' +
      '<div class="fld-err" id="cfErr"></div>' + (ro ? '<div class="fin-muted fin-small">Менять может директор или администратор.</div>' : '<button class="btn btn-primary btn-sm" data-cf-save>Сохранить</button>');
    document.getElementById('cfText').value = c.text;
  }
  async function saveConf() {
    var er = document.getElementById('cfErr'); er.textContent = '';
    var v = function (id) { return String((document.getElementById(id) || {}).value || '').trim(); };
    var types = [].slice.call(document.querySelectorAll('input[data-cf-type]')).filter(function (x) { return x.checked; }).map(function (x) { return x.value; });
    if (!types.length) { er.textContent = 'Отметьте хотя бы один вид выезда'; return; }
    var sc = document.querySelector('input[name="cfScope"]:checked');
    var out = {on: document.getElementById('cfOn').checked, send: document.getElementById('cfSend').checked, 
      sendAt: v('cfSendAt') || '10:00', remindAt: v('cfRemAt'), remind2At: v('cfRem2At'), bossAt: v('cfBossAt'),
      scope: sc ? sc.value : 'own', types: types, text: v('cfText') || DEF_TEXT};
    if (out.send && out.sendAt >= '20:00') { er.textContent = 'Клиентам пишем до 20:00 — поставьте время раньше'; return; }
    var b = document.querySelector('[data-cf-save]'); if (b) b.disabled = true;
    var r = await rpc('kp_conf_set', {p_part: 'confirm', p_value: out});
    if (b) b.disabled = false;
    if (!r || !r.ok) { er.textContent = (r && r.message) || 'Не удалось сохранить'; return; }
    conf = conf || {}; conf.confirm = out; data = null;
    msg('Настройки подтверждения сохранены');
  }

  /* ── окно выезда: строка «Подтверждение» (только у сохранённого выезда, отмечают менеджер, админ, директор) ── */
  function modalRow() {
    var idEl = document.getElementById('scheduleEditId'), notes = document.getElementById('schNotes'); if (!idEl || !notes) return;
    var box = document.getElementById('schCfRow');
    if (!box) { box = document.createElement('div'); box.id = 'schCfRow'; box.className = 'field sch-cf-row'; var f = notes.closest('.field') || notes.parentNode; f.parentNode.insertBefore(box, f); }
    var id = String(idEl.value || ''), j = /^\d+$/.test(id) && (window.getScheduleJobs ? getScheduleJobs() : []).find(function (x) { return String(x.id) === id; });
    if (!j || !isStaff()) { box.hidden = true; box.innerHTML = ''; return; }
    var s = stOf(j.confirm);
    box.hidden = false;
    box.innerHTML = '<label>Подтверждение клиентом</label><div class="sch-cf-line">' + badge(j.confirm) +
      (s !== 'ok' ? '<button type="button" class="btn btn-ghost btn-sm" data-cf-set="ok" data-cf-id="' + j.id + '">Подтвердил</button>' : '') +
      (s !== 'ok' && s !== 'no' ? '<button type="button" class="btn btn-ghost btn-sm" data-cf-set="nocall" data-cf-id="' + j.id + '">Не дозвонился</button>' : '') +
      (s ? '<button type="button" class="btn btn-ghost btn-sm" data-cf-set="" data-cf-id="' + j.id + '">Сбросить</button>' : '') + '</div>' +
      '<div class="fin-muted fin-small">Если поменяете дату или время, подтверждение начнётся заново.</div>';
  }
  (function hookModal() {
    if (typeof window.openScheduleModal !== 'function') { setTimeout(hookModal, 400); return; }
    if (window.openScheduleModal.__cf) return;
    var om = window.openScheduleModal;
    window.openScheduleModal = function () { var r = om.apply(this, arguments); try { modalRow(); } catch (e) {} return r; };
    window.openScheduleModal.__cf = true;
  })();
  // выезд сохранили (в том числе «Перенос» из списка) — список подтверждений загрузить заново
  (function hookSave() {
    if (typeof window.saveScheduleJob !== 'function') { setTimeout(hookSave, 400); return; }
    if (window.saveScheduleJob.__cf) return;
    var sv = window.saveScheduleJob;
    window.saveScheduleJob = async function () { data = null; var r = await sv.apply(this, arguments); data = null; try { render(); } catch (e) {} return r; };
    window.saveScheduleJob.__cf = true;
  })();

  /* ── 5. уведомление #confirm ── */
  window.kpConfirmGo = function () {
    if (!isStaff()) return;
    setOpen(true); data = null;
    if (typeof navTo === 'function') navTo('schedule');
    setTimeout(function () { render(); var c = document.getElementById('schCfCard'); if (c) c.scrollIntoView({block: 'start', behavior: 'smooth'}); }, 300);
  };

  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-cf-toggle],[data-cf-filt],[data-cf-set],[data-cf-move],[data-cf-chat],[data-cf-save],[data-wd-hol-add],[data-wd-hol-del]');
    if (!t) return;
    if (t.hasAttribute('data-cf-toggle')) { setOpen(!open()); data = null; render(); return; }
    if (t.hasAttribute('data-cf-filt')) { filt = t.getAttribute('data-cf-filt'); var c = document.getElementById('schCfCard'); if (c && data) draw(c); return; }
    if (t.hasAttribute('data-cf-set')) { setSt(t.getAttribute('data-cf-id'), t.getAttribute('data-cf-set'), t); return; }
    if (t.hasAttribute('data-cf-move')) { if (typeof openScheduleModal === 'function') { openScheduleModal(String(t.getAttribute('data-cf-move'))); msg('Поставьте новую дату или время и сохраните — подтверждение начнётся заново', 'info'); } return; }
    if (t.hasAttribute('data-cf-chat')) { if (typeof kpChatOpen === 'function') kpChatOpen(Number(t.getAttribute('data-cf-chat'))); return; }
    if (t.hasAttribute('data-cf-save')) { saveConf(); return; }
    if (t.hasAttribute('data-wd-hol-add')) {
      var inp = document.getElementById('wdHolIn'), d = inp && inp.value;
      if (!d) { msg('Выберите дату', 'error'); return; }
      hol = hol || []; if (hol.indexOf(d) < 0) hol.push(d); inp.value = ''; drawHol();
      msg('Дата добавлена — нажмите «Сохранить настройки»', 'info'); return;
    }
    if (t.hasAttribute('data-wd-hol-del')) { var x = t.getAttribute('data-wd-hol-del'); hol = (hol || []).filter(function (y) { return y !== x; }); drawHol(); return; }
  });

  (function hook() {
    if (typeof window.renderSchedule !== 'function') { setTimeout(hook, 400); return; }
    if (window.renderSchedule.__cf) return;
    var orig = window.renderSchedule;
    window.renderSchedule = function () { var r = orig.apply(this, arguments); try { render(); } catch (e) {} return r; };
    window.renderSchedule.__cf = true;
    var pg = document.getElementById('page-schedule'); if (pg && pg.classList.contains('active')) render();
  })();
  (function hookSettings() {
    if (typeof window.showPage !== 'function') { setTimeout(hookSettings, 400); return; }
    if (window.showPage.__cf) return;
    var orig = window.showPage;
    window.showPage = function (p) {
      var r = orig.apply(this, arguments);
      if (p === 'settings') { try { kpWorkDaysFill(); } catch (e) {} setTimeout(function () { settingsCard(); }, 200); }
      if (p === 'schedule') data = null;
      return r;
    };
    window.showPage.__cf = true;
    var pg = document.getElementById('page-settings'); if (pg && pg.classList.contains('active')) { kpWorkDaysFill(); setTimeout(settingsCard, 200); }
  })();
  // новый вход — не показываем подтверждения прошлой компании
  (function hookLogout() {
    if (typeof window.doLogout !== 'function') { setTimeout(hookLogout, 400); return; }
    if (window.doLogout.__cf) return;
    var orig = window.doLogout;
    window.doLogout = function () { conf = null; data = null; hol = null; return orig.apply(this, arguments); };
    window.doLogout.__cf = true;
  })();
})();
