/* «Деньги у мастеров» (шаг 11а, migration_41).
   • Выезд: кнопка «Оплата от клиента» — сколько клиент должен по итогу после пересчёта работ, запись оплаты
     (идёт в финансы сделки и, если деньги у мастера, — ему «на руки»).
   • Мастер в «Графике»: строка «У меня на руках», расход по чеку (фото чека — на диск компании), история.
   • Директор / администратор / бухгалтер: «Итоги» → «Деньги у мастеров» — кто сколько держит, проверка чеков,
     «Принять в кассу», удержать из ЗП, выдать аванс, выплатить, отмена ошибочной записи.
   Настройка «сигнал, если деньги на руках дольше N дней» — kp_conf.cash.days (по умолчанию 3). */
(function () {
  'use strict';

  var KIND = {client: 'Оплата клиента', advance: 'Аванс от компании', expense: 'Расход по чеку', handover: 'Сдал в кассу',
    deduct: 'Удержано из ЗП', payout: 'Выплачено мастеру', tosalary: 'Расход в ЗП'};
  var SIGN = {client: 1, advance: 1, payout: 1, tosalary: 1, expense: -1, handover: -1, deduct: -1};
  var conf = null, list = null, my = null, busy = false;

  function E(s) { return typeof esc === 'function' ? esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]; }); }
  function N(v) { var n = parseFloat(String(v == null ? '' : v).replace(/\s/g, '').replace(',', '.')); return isFinite(n) ? n : 0; }
  function money(n) { return Math.round(n || 0).toLocaleString('ru-RU') + ' ₽'; }
  function role() { var r = document.body.dataset.crmRole || (typeof getCrmRole === 'function' ? getCrmRole() : ''); return (r === 'superadmin' || r === 'director' || !r) ? 'director' : r; }
  function isBoss() { var r = role(); return r === 'director' || r === 'admin' || r === 'accountant'; }
  function me() { return String((window.currentEmployeeData && currentEmployeeData.name) || '').trim(); }
  function q(s) { return String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'"); }
  function toastMsg(t, k) { if (typeof toast === 'function') toast(t, k || 'success'); }
  function job(id) { return (window.getScheduleJobs ? getScheduleJobs() : []).filter(function (x) { return String(x.id) === String(id); })[0]; }
  function dt(iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('ru-RU', {day: '2-digit', month: '2-digit'}) + ' ' + d.toLocaleTimeString('ru-RU', {hour: '2-digit', minute: '2-digit'}); }
  function curMonth() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); }
  function methods() {
    var m = (window.settings && settings.paymentMethods) || [];
    m = Array.isArray(m) ? m.map(function (x) { return x && x.name; }).filter(Boolean) : [];
    return m.length ? m : ['Наличные', 'Перевод'];
  }
  async function rpc(fn, args) {
    if (!window.sb || typeof rpcAuthParams !== 'function') return {ok: false, message: 'Нет связи'};
    try {
      var r = await sb.rpc(fn, Object.assign(rpcAuthParams(), args || {}));
      if (r && !r.error && r.data) return r.data;
      return {ok: false, message: 'Нет связи с сервером'};
    } catch (e) { return {ok: false, message: 'Нет связи с сервером'}; }
  }
  async function loadConf() {
    if (conf) return conf;
    var r = await rpc('kp_conf_get');
    conf = r.ok ? (r.conf || {}) : {};
    return conf;
  }
  function cashDays() { var d = N(conf && conf.cash && conf.cash.days); return d > 0 ? d : 3; }

  /* ── окно ── */
  function modal(title, body) {
    close();
    var ov = document.createElement('div'); ov.className = 'fld-sign-ov'; ov.id = 'cashOv';
    ov.innerHTML = '<div class="fld-sign cash-dlg" role="dialog" aria-modal="true" aria-label="' + E(title) + '">' +
      '<div class="fld-sign-h"><b>' + E(title) + '</b><button class="fin-x" data-kp-click="kpCashClose()" aria-label="Закрыть">×</button></div>' + body + '</div>';
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    document.body.appendChild(ov);
    return ov;
  }
  function close() { var o = document.getElementById('cashOv'); if (o) o.remove(); }
  function err(t) { var e = document.getElementById('cashErr'); if (e) e.textContent = t || ''; }
  function chips(name, list, on) {
    return '<div class="cash-chips" role="radiogroup">' + list.map(function (m, i) {
      var sel = on ? m === on : i === 0;
      return '<button type="button" class="cash-chip' + (sel ? ' on' : '') + '" data-v="' + E(m) + '" data-kp-click="kpCashChip(this)" aria-pressed="' + sel + '">' + E(m) + '</button>';
    }).join('') + '</div>';
  }
  function chipVal() { var c = document.querySelector('#cashOv .cash-chip.on'); return c ? c.getAttribute('data-v') : ''; }
  function chip(b) { [].forEach.call(b.parentNode.children, function (x) { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }); }

  /* ════════ 1. Выезд: оплата от клиента ════════ */
  function canPay(j) {
    var r = role();
    if (r === 'master') return !!me() && j.assigned_master === me();
    return isBoss() && !!j.assigned_master;
  }
  function paidOf(j) { return ((j.field && j.field.pays) || []).filter(function (p) { return !p.cancel; }).reduce(function (s, p) { return s + N(p.amount); }, 0); }
  function wrapField() {
    if (typeof window.kpFieldBlock !== 'function') return false;
    if (window.kpFieldBlock.__cash) return true;
    var orig = window.kpFieldBlock;
    var w = function (j) {
      var h = orig(j);
      try {
        if (h && /^\d+$/.test(String(j.id || '')) && canPay(j)) {
          var s = paidOf(j);
          var btn = '<button class="btn btn-ghost btn-sm" data-kp-click="kpCashPay(\''+kpJs(j.id)+'\')">' + kpIco('cash') + ' ' + (s ? 'Оплачено ' + money(s) : 'Оплата от клиента') + '</button>';
          h = h.replace('<div class="fld-tools">', '<div class="fld-tools">' + btn);
        }
      } catch (e) {}
      return h;
    };
    w.__cash = true;
    window.kpFieldBlock = w;
    if (window.kpScheduleRerender) kpScheduleRerender();
    return true;
  }

  async function payOpen(id) {
    var j = job(id); if (!j) return;
    modal('Оплата от клиента', '<div class="fin-muted fin-small">' + E(j.clientName || '') + (j.address ? ' · ' + E(j.address) : '') + '</div>' +
      '<div class="cash-due" id="cashDue">Считаю сумму…</div>' +
      '<label class="cash-f"><span>Сколько заплатил клиент, ₽</span><input class="fin-in" id="cashAmt" type="number" min="0" step="1" inputmode="decimal" placeholder="0"></label>' +
      '<div class="cash-f"><span>Как</span>' + chips('m', methods()) + '</div>' +
      '<label class="res-check cash-hand"><input type="checkbox" id="cashHand" checked> Деньги у ' + (role() === 'master' ? 'меня' : 'мастера') + ' (наличные или перевод на карту мастера)</label>' +
      (role() !== 'master' ? '<div class="fin-muted fin-small">Записывается на мастера: ' + E(j.assigned_master) + '</div>' : '') +
      '<div class="fld-err" id="cashErr"></div>' +
      '<div class="fin-actions"><button class="btn btn-ghost btn-sm" data-kp-click="kpCashExpense(\''+kpJs(id)+'\')">' + kpIco('receipt') + ' Расход по чеку</button>' +
      '<button class="btn btn-primary btn-sm" id="cashSave" data-kp-click="kpCashPaySave(\''+kpJs(id)+'\')">Записать оплату</button></div>' +
      '<div id="cashPays"></div>');
    var r = await rpc('kp_job_due', {p_job_id: +id});
    var box = document.getElementById('cashDue'); if (!box) return;
    if (!r.ok) { box.innerHTML = '<span class="fin-muted">' + E(r.message || 'Не удалось посчитать') + '</span>'; return; }
    if (r.num) {
      box.innerHTML = '<div class="fin-row"><span>По сделке ' + E(r.num) + (r.changed ? ' <span class="fin-muted">(с учётом работ по факту)</span>' : '') + '</span><b>' + money(r.total) + '</b></div>' +
        '<div class="fin-row"><span>Уже оплачено</span><span>' + money(r.paid) + '</span></div>' +
        '<div class="fin-row fin-strong"><span>Осталось получить</span><span class="' + (r.left > 0 ? 'res-neg' : 'res-pos') + '">' + money(r.left) + '</span></div>';
      var a = document.getElementById('cashAmt'); if (a && !a.value && r.left > 0) a.value = Math.round(r.left);
    } else {
      box.innerHTML = '<span class="fin-muted fin-small">Выезд не привязан к сделке — оплата запишется только у мастера.</span>';
    }
    var pays = (r.pays || []);
    var pl = document.getElementById('cashPays');
    if (pl && pays.length) pl.innerHTML = '<div class="fld-fh">Записано на этом выезде</div>' + pays.map(function (p) {
      return '<div class="fin-row' + (p.cancel ? ' cash-cancel' : '') + '"><span>' + dt(p.at) + ' · ' + E(p.method || '') + (p.hand ? ' · у мастера' : ' · компании') + (p.cancel ? ' · отменено' : '') + '</span><span>' + money(p.amount) + '</span></div>';
    }).join('');
  }
  async function paySave(id) {
    if (busy) return;
    var j = job(id); if (!j) return;
    var amt = N((document.getElementById('cashAmt') || {}).value);
    if (amt <= 0) { err('Укажите сумму'); return; }
    var hand = !!(document.getElementById('cashHand') || {}).checked;
    busy = true; var b = document.getElementById('cashSave'); if (b) b.disabled = true;
    var r = await rpc('kp_cash_add', {p: {kind: 'client', job_id: +id, amount: amt, method: chipVal(), hand: hand, master: j.assigned_master}});
    busy = false; if (b) b.disabled = false;
    if (!r.ok) { err(r.message || 'Не удалось сохранить'); return; }
    j.field = j.field || {};
    j.field.pays = (j.field.pays || []).concat([{amount: amt, method: chipVal(), hand: hand, at: new Date().toISOString(), cashId: r.id}]);
    close();
    toastMsg('Оплата записана' + (r.warn ? '. ' + r.warn : ''), r.warn ? 'error' : 'success');
    my = null; refreshAll();
    if (window.kpScheduleRerender) kpScheduleRerender();
    if (window.kpFin && kpFin.load) kpFin.load(true);
  }

  /* ════════ 2. Расход по чеку (мастер; бухгалтер — за мастера) ════════ */
  function expOpen(jobId, master) {
    var j = jobId ? job(jobId) : null;
    master = master || (j && j.assigned_master) || '';
    modal('Расход по чеку', (j ? '<div class="fin-muted fin-small">Выезд: ' + E(j.clientName || '') + '</div>' : '') +
      (role() !== 'master' && master ? '<div class="fin-muted fin-small">Мастер: ' + E(master) + '</div>' : '') +
      '<label class="cash-f"><span>Сумма, ₽</span><input class="fin-in" id="cashAmt" type="number" min="0" step="1" inputmode="decimal" placeholder="0"></label>' +
      '<label class="cash-f"><span>На что потратили</span><input class="fin-in" id="cashNote" maxlength="300" placeholder="Например: фреон R32, 1 баллон"></label>' +
      '<div class="cash-f"><span>Фото чека</span><button type="button" class="btn btn-ghost btn-sm" id="cashPhotoBtn" data-kp-click="kpCashPhoto()">' + kpIco('camera') + ' Сфотографировать чек</button>' +
      '<span class="fin-muted fin-small" id="cashPhotoName"></span></div>' +
      '<div class="fin-muted fin-small">' + (role() === 'master' ? 'Директор проверит чек — после этого расход вычтется из денег у вас на руках.' : 'Расход сразу засчитывается.') + '</div>' +
      '<div class="fld-err" id="cashErr"></div>' +
      '<div class="fin-actions"><button class="btn btn-ghost btn-sm" data-kp-click="kpCashClose()">Отмена</button>' +
      '<button class="btn btn-primary btn-sm" id="cashSave" data-kp-click="kpCashExpenseSave(\'' + q(jobId || '') + '\',\''+kpJs(master)+'\')">Записать расход</button></div>');
    expFile = null;
  }
  var expFile = null;
  function expPhoto() {
    var inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.setAttribute('capture', 'environment');
    inp.onchange = function () { expFile = inp.files && inp.files[0] || null; var n = document.getElementById('cashPhotoName'); if (n) n.textContent = expFile ? '✓ фото выбрано' : ''; };
    inp.click();
  }
  async function expSave(jobId, master) {
    if (busy) return;
    var amt = N((document.getElementById('cashAmt') || {}).value), note = String((document.getElementById('cashNote') || {}).value || '').trim();
    if (amt <= 0) { err('Укажите сумму'); return; }
    if (!note) { err('Напишите, на что потратили'); return; }
    busy = true; var b = document.getElementById('cashSave'); if (b) b.disabled = true;
    var path = '';
    if (expFile) {
      try {
        var st = window.kpDisk ? await kpDisk.status() : null;
        if (!st || !st.connected) throw new Error('Диск компании не подключён — чек сохранится без фото');
        var j = jobId ? job(jobId) : null, qs = (j && j.quoteSnapshot) || {};
        var dir = j ? kpDisk.dealDir(j.clientName, j.phone, qs.quoteNum || '', j.address) + '/Чеки' : 'app:/Чеки мастеров/' + (master || me() || 'Мастер');
        var blob = await kpDisk.compressImage(expFile);
        path = await kpDisk.upload(dir, 'чек_' + new Date().toISOString().slice(0, 16).replace(/[T:]/g, '-') + '.jpg', blob, j ? j.id : null);
      } catch (e) { toastMsg(e.message || 'Фото чека не загрузилось', 'error'); }
    }
    var r = await rpc('kp_cash_add', {p: {kind: 'expense', job_id: jobId ? +jobId : null, amount: amt, note: note, receipt: path, master: master}});
    busy = false; if (b) b.disabled = false;
    if (!r.ok) { err(r.message || 'Не удалось сохранить'); return; }
    close();
    toastMsg(role() === 'master' ? 'Расход записан — ждёт проверки' : 'Расход записан');
    my = null; list = null; refreshAll();
  }

  /* ════════ 3. Мастер: строка «У меня на руках» в «Графике» ════════ */
  async function myBar() {
    var page = document.getElementById('page-schedule');
    if (!page || role() !== 'master' || !page.classList.contains('active')) return;
    var bar = document.getElementById('cashMyBar');
    if (!bar) {
      bar = document.createElement('div'); bar.id = 'cashMyBar'; bar.className = 'cash-bar';
      var head = page.querySelector('.page-header');
      if (head && head.nextSibling) page.insertBefore(bar, head.nextSibling); else page.insertBefore(bar, page.firstChild);
    }
    if (!my) { var r = await rpc('kp_cash_my'); my = r.ok ? r : {balance: 0, pending: 0, moves: []}; }
    var b = N(my.balance);
    bar.innerHTML = '<div class="cash-bar-t"><span>' + (b >= 0 ? 'У меня на руках' : 'Компания должна мне') + ':</span> <b>' + money(Math.abs(b)) + '</b>' +
      (N(my.pending) ? ' <span class="fin-muted fin-small">· чеки на проверке ' + money(my.pending) + '</span>' : '') + '</div>' +
      '<div class="cash-bar-a"><button class="btn btn-ghost btn-sm" data-kp-click="kpCashExpense()">' + kpIco('receipt') + ' Расход по чеку</button>' +
      '<button class="fin-link" data-kp-click="kpCashMyHistory()">История</button></div>';
  }
  function myHistory() {
    var mv = (my && my.moves) || [];
    modal('Мои деньги', mv.length ? '<div class="cash-hist">' + mv.map(function (m) {
      var st = m.status === 'pending' ? ' · ждёт проверки' : m.status === 'rejected' ? ' · не принят' : m.status === 'cancel' ? ' · отменено' : '';
      return '<div class="fin-row' + (m.status === 'cancel' || m.status === 'rejected' ? ' cash-cancel' : '') + '"><span>' + dt(m.created_at) + ' · ' + E(KIND[m.kind] || m.kind) +
        (m.note ? ' · ' + E(m.note) : '') + (m.deal_num ? ' · КП ' + E(m.deal_num) : '') + st + '</span><span class="cash-amt">' + (SIGN[m.kind] > 0 ? '+' : '−') + money(m.amount) + '</span></div>';
    }).join('') + '</div>' : '<div class="wh-empty">Записей пока нет</div>');
  }

  /* ════════ 4. «Итоги» → «Деньги у мастеров» ════════ */
  async function draw(el) {
    if (!el) return;
    if (!list) {
      el.innerHTML = '<div class="wh-empty">Загружаю…</div>';
      await loadConf();
      var r = await rpc('kp_cash_list');
      if (!r.ok) { el.innerHTML = '<div class="wh-empty">' + E(r.message || 'Не удалось загрузить') + '</div>'; return; }
      list = r;
    }
    var ms = list.masters || [], mv = list.moves || [], days = cashDays(), now = Date.now();
    var hold = 0, owe = 0, late = 0;
    ms.forEach(function (m) { var b = N(m.balance); if (b > 0) hold += b; else owe -= b; if (b > 0 && m.since && (now - new Date(m.since)) / 864e5 > days) late++; });
    var pend = mv.filter(function (m) { return m.status === 'pending'; });
    var html = '<div class="res-tiles">' +
      tile('На руках у мастеров', money(hold)) + tile('Компания должна мастерам', money(owe), owe > 0 ? 'res-neg' : '') +
      tile('Чеки ждут проверки', String(pend.length), pend.length ? 'res-neg' : '') +
      tile('Деньги на руках дольше ' + days + ' дн.', String(late), late ? 'res-neg' : '') + '</div>';
    if (pend.length) {
      html += '<div class="res-card"><h4>Чеки на проверку</h4>' + pend.map(function (m) {
        return '<div class="cash-row"><div class="cash-row-t"><b>' + E(m.master) + '</b> · ' + money(m.amount) + '<div class="fin-muted fin-small">' + E(m.note || '') + ' · ' + dt(m.created_at) +
          (m.deal_num ? ' · КП ' + E(m.deal_num) : '') + '</div></div><div class="cash-row-a">' +
          (m.receipt ? '<button class="fin-link" data-kp-click="kpDisk.open(\''+kpJs(m.receipt)+'\')">Фото чека</button>' : '<span class="fin-muted fin-small">без фото</span>') +
          '<button class="btn btn-ghost btn-sm" data-kp-click="kpCashResolve(' + m.id + ',false)">Не принять</button><button class="btn btn-primary btn-sm" data-kp-click="kpCashResolve(' + m.id + ',true)">Принять</button></div></div>';
      }).join('') + '</div>';
    }
    html += '<div class="res-card"><h4>Мастера</h4><div class="res-table-wrap"><table class="wh-tbl cash-tbl"><thead><tr><th>Мастер</th><th class="ta-r">На руках</th><th>С какого дня</th><th></th></tr></thead><tbody>' +
      (ms.length ? ms.map(function (m) {
        var b = N(m.balance), lt = b > 0 && m.since && (now - new Date(m.since)) / 864e5 > days, n = q(m.name);
        var acts = b > 0
          ? '<button class="btn btn-primary btn-sm" data-kp-click="kpCashOp(\'handover\',\''+kpJs(n)+'\',' + b + ')">Принять в кассу</button><button class="fin-link" data-kp-click="kpCashOp(\'deduct\',\''+kpJs(n)+'\',' + b + ')">Удержать из ЗП</button>'
          : b < 0 ? '<button class="btn btn-primary btn-sm" data-kp-click="kpCashOp(\'payout\',\''+kpJs(n)+'\',' + (-b) + ')">Выплатить</button><button class="fin-link" data-kp-click="kpCashOp(\'tosalary\',\''+kpJs(n)+'\',' + (-b) + ')">Добавить к ЗП</button>' : '';
        acts += '<button class="fin-link" data-kp-click="kpCashOp(\'advance\',\''+kpJs(n)+'\',0)">Выдать аванс</button><button class="fin-link" data-kp-click="kpCashExpense(\'\',\''+kpJs(n)+'\')">Расход</button>';
        return '<tr class="wh-row"><td><b>' + E(m.name) + '</b>' + (m.pending ? '<div class="fin-muted fin-small">чеков на проверке: ' + m.pending + '</div>' : '') + '</td>' +
          '<td class="ta-r ' + (b > 0 ? '' : b < 0 ? 'res-neg' : 'fin-muted') + '">' + (b < 0 ? 'должны ему ' : '') + money(Math.abs(b)) + '</td>' +
          '<td' + (lt ? ' class="res-neg"' : '') + '>' + (b > 0 && m.since ? new Date(m.since).toLocaleDateString('ru-RU') + (lt ? ' · дольше ' + days + ' дн.' : '') : '—') + '</td>' +
          '<td><div class="cash-acts">' + acts + '</div></td></tr>';
      }).join('') : '<tr><td colspan="4" class="wh-empty">Мастеров нет. Добавьте их в разделе «Сотрудники».</td></tr>') + '</tbody></table></div>' +
      '<div class="cash-set">Сигнал, если деньги у мастера на руках дольше <input class="fin-in" id="cashDays" type="number" min="1" max="60" value="' + days + '"' + (role() === 'accountant' ? ' disabled' : '') + ' data-kp-change="kpCashDays(this.value)"> дн.</div></div>';
    html += '<div class="res-card"><h4>История</h4><div class="res-table-wrap"><table class="wh-tbl cash-tbl"><thead><tr><th>Когда</th><th>Мастер</th><th>Что</th><th class="ta-r">Сумма</th><th>Кто записал</th><th></th></tr></thead><tbody>' +
      (mv.length ? mv.map(function (m) {
        var off = m.status === 'cancel' || m.status === 'rejected';
        var st = m.status === 'pending' ? '<span class="res-badge">ждёт проверки</span>' : m.status === 'rejected' ? '<span class="res-badge">не принят</span>' : m.status === 'cancel' ? '<span class="res-badge">отменено</span>' : '';
        return '<tr class="wh-row' + (off ? ' cash-cancel' : '') + '"><td>' + dt(m.created_at) + '</td><td>' + E(m.master) + '</td><td>' + E(KIND[m.kind] || m.kind) +
          (m.method ? ' · ' + E(m.method) : '') + (m.note ? '<div class="fin-muted fin-small">' + E(m.note) + '</div>' : '') + (m.deal_num ? '<div class="fin-muted fin-small">КП ' + E(m.deal_num) + '</div>' : '') + (m.month ? '<div class="fin-muted fin-small">ведомость ' + E(m.month) + '</div>' : '') + ' ' + st + '</td>' +
          '<td class="ta-r">' + (SIGN[m.kind] > 0 ? '+' : '−') + money(m.amount) + '</td><td>' + E(m.created_by || '') + '</td>' +
          '<td>' + (off ? '' : '<button class="fin-link" data-kp-click="kpCashCancel(' + m.id + ')">Отменить</button>') + '</td></tr>';
      }).join('') : '<tr><td colspan="6" class="wh-empty">Записей пока нет. Мастер записывает оплату клиента в карточке выезда.</td></tr>') + '</tbody></table></div></div>';
    el.innerHTML = html;
  }
  function tile(l, v, cls) { return '<div class="res-tile"><div class="res-tile-l">' + l + '</div><div class="res-tile-v ' + (cls || '') + '">' + v + '</div></div>'; }

  var OPS = {handover: ['Принять в кассу', 'Мастер сдал деньги — они больше не у него на руках.'],
    deduct: ['Удержать из ЗП', 'Сумма вычтется из зарплаты мастера в выбранном месяце («Итоги» → «Зарплата»).'],
    advance: ['Выдать аванс', 'Деньги на расходники или бензин — будут числиться у мастера на руках.'],
    payout: ['Выплатить мастеру', 'Компания вернула мастеру его деньги, потраченные на работу.'],
    tosalary: ['Добавить к ЗП', 'Сумма прибавится к зарплате мастера в выбранном месяце.']};
  function op(kind, master, amt) {
    var o = OPS[kind]; if (!o) return;
    modal(o[0] + ' · ' + master, '<div class="fin-muted fin-small">' + o[1] + '</div>' +
      '<label class="cash-f"><span>Сумма, ₽</span><input class="fin-in" id="cashAmt" type="number" min="0" step="1" value="' + (amt ? Math.round(amt) : '') + '" placeholder="0"></label>' +
      (kind === 'deduct' || kind === 'tosalary' ? '<label class="cash-f"><span>Месяц ведомости</span><input class="fin-in" id="cashMonth" type="month" value="' + curMonth() + '"></label>' : '') +
      '<label class="cash-f"><span>Комментарий</span><input class="fin-in" id="cashNote" maxlength="300" placeholder="Необязательно"></label>' +
      '<div class="fld-err" id="cashErr"></div>' +
      '<div class="fin-actions"><button class="btn btn-ghost btn-sm" data-kp-click="kpCashClose()">Отмена</button><button class="btn btn-primary btn-sm" id="cashSave" data-kp-click="kpCashOpSave(\''+kpJs(kind)+'\',\''+kpJs(master)+'\')">' + o[0] + '</button></div>');
  }
  async function opSave(kind, master) {
    if (busy) return;
    var amt = N((document.getElementById('cashAmt') || {}).value);
    if (amt <= 0) { err('Укажите сумму'); return; }
    var mEl = document.getElementById('cashMonth');
    busy = true;
    var r = await rpc('kp_cash_add', {p: {kind: kind, master: master, amount: amt, note: (document.getElementById('cashNote') || {}).value || '', month: mEl ? mEl.value : ''}});
    busy = false;
    if (!r.ok) { err(r.message || 'Не удалось сохранить'); return; }
    close(); toastMsg('Записано'); list = null; refreshAll();
  }
  async function resolve(id, okv) {
    var r = await rpc('kp_cash_resolve', {p_id: id, p_ok: !!okv});
    if (!r.ok) { toastMsg(r.message || 'Не удалось', 'error'); return; }
    toastMsg(okv ? 'Чек принят' : 'Чек не принят'); list = null; refreshAll();
  }
  async function cancel(id) {
    if (typeof kpConfirm === 'function') { if (!(await kpConfirm('Отменить эту запись? Она останется в истории с пометкой «отменено».'))) return; }
    var r = await rpc('kp_cash_cancel', {p_id: id});
    if (!r.ok) { toastMsg(r.message || 'Не удалось', 'error'); return; }
    toastMsg(r.warn || 'Запись отменена', r.warn ? 'error' : 'success'); list = null; refreshAll();
    if (window.kpFin && kpFin.load) kpFin.load(true);
  }
  async function setDays(v) {
    var d = Math.max(1, Math.min(60, Math.round(N(v)) || 3));
    var r = await rpc('kp_conf_set', {p_part: 'cash', p_value: Object.assign({}, (conf && conf.cash) || {}, {days: d})});
    if (!r.ok) { toastMsg(r.message || 'Не удалось сохранить', 'error'); return; }
    conf = conf || {}; conf.cash = Object.assign({}, conf.cash || {}, {days: d});
    toastMsg('Сохранено'); var el = document.getElementById('cashRoot'); if (el) draw(el);
  }

  function refreshAll() {
    var el = document.getElementById('cashRoot'); if (el && document.body.contains(el)) draw(el);
    myBar();
  }

  /* ── запуск ── */
  function start() {
    var tries = 0;
    (function w() { if (!wrapField() && ++tries < 60) setTimeout(w, 500); })();
    var sp = document.getElementById('page-schedule');
    if (sp) new MutationObserver(function () { if (sp.classList.contains('active')) { my = null; myBar(); } }).observe(sp, {attributes: true, attributeFilter: ['class']});
    setTimeout(function wait() { if (window.currentKeyId && document.body.dataset.crmRole) myBar(); else setTimeout(wait, 1000); }, 1200);
  }

  function go(h) {
    if (typeof navTo !== 'function') return;
    if (h === '#cash' && isBoss()) { navTo('accountant'); setTimeout(function () { if (typeof resTab === 'function') resTab('cash'); }, 300); }
    else { navTo('schedule'); setTimeout(function () { my = null; myBar(); }, 300); }
  }

  Object.assign(window, {kpCashGo: go, kpCashPay: payOpen, kpCashPaySave: paySave, kpCashClose: close, kpCashChip: chip,
    kpCashExpense: expOpen, kpCashExpenseSave: expSave, kpCashPhoto: expPhoto, kpCashMyHistory: myHistory,
    kpCashDraw: function (el) { list = null; return draw(el); }, kpCashOp: op, kpCashOpSave: opSave, kpCashResolve: resolve, kpCashCancel: cancel, kpCashDays: setDays});
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
