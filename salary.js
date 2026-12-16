/* «Моя зарплата» мастера (migration_42, kp_my_salary).
   Цифры считает база по тем же правилам, что «Итоги» → «Зарплата» у директора; мастер видит только своё.
   «У меня на руках» — из «Денег у мастеров» (kp_cash_my). */
(function () {
  'use strict';

  var data = null, cash = null, month = '', loading = false;
  var MN = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];

  function E(s) { return typeof esc === 'function' ? esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]; }); }
  function N(v) { var n = parseFloat(v); return isFinite(n) ? n : 0; }
  function money(n) { return Math.round(n || 0).toLocaleString('ru-RU') + ' ₽'; }
  function mLabel(m) { var p = String(m || '').split('-'); return p.length === 2 ? MN[+p[1] - 1] + ' ' + p[0] : m; }
  function curMonth() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); }
  function fmt(d) { var m = String(d || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + '.' + m[2] : ''; }
  function plural(n, a, b, c) { var m = n % 10, h = n % 100; return m === 1 && h !== 11 ? a : (m >= 2 && m <= 4 && (h < 10 || h >= 20) ? b : c); }
  function root() { return document.getElementById('mySalRoot'); }
  async function rpc(fn) {
    try { var r = await sb.rpc(fn, rpcAuthParams()); return r && !r.error && r.data ? r.data : {ok: false, message: 'Нет связи с сервером'}; }
    catch (e) { return {ok: false, message: 'Нет связи с сервером'}; }
  }

  async function render() {
    var el = root(); if (!el || loading) return;
    loading = true;
    el.innerHTML = '<div class="wh-empty">Считаю зарплату…</div>';
    var r = await rpc('kp_my_salary'), c = await rpc('kp_cash_my');
    loading = false;
    if (!r.ok) { el.innerHTML = '<div class="wh-empty">' + E(r.message || 'Не удалось загрузить') + '</div>'; return; }
    data = r; cash = c.ok ? c : null;
    if (!month) month = curMonth();
    draw();
  }
  function empty(m) { return {month: m, deals: [], montages: 0, masterPay: 0, base: 0, bonus: 0, deduction: 0, advance: 0, cashDed: 0, cashAdd: 0, note: '', toPay: 0}; }
  function draw() {
    var el = root(); if (!el || !data) return;
    var list = data.months || [], ms = list.map(function (x) { return x.month; });
    if (ms.indexOf(curMonth()) < 0) ms.unshift(curMonth());
    if (ms.indexOf(month) < 0) ms.push(month);
    ms.sort().reverse();
    var m = list.filter(function (x) { return x.month === month; })[0] || empty(month);
    var hand = cash ? N(cash.balance) : null;

    var h = '<div class="res-top"><select class="emp-input res-month" data-kp-change="kpMySalMonth(this.value)" aria-label="Месяц">' +
      ms.map(function (x) { return '<option value="' + x + '"' + (x === month ? ' selected' : '') + '>' + mLabel(x) + '</option>'; }).join('') + '</select></div>';
    h += '<div class="res-tiles">' + tile('К выплате', money(m.toPay), m.toPay < 0 ? 'res-neg' : 'res-pos') +
      tile('Монтажей', String(m.montages)) +
      (hand == null ? '' : tile(hand >= 0 ? 'У меня на руках' : 'Компания должна мне', money(Math.abs(hand)))) + '</div>';

    h += '<div class="res-cols"><div class="res-card"><h4>За монтажи</h4>' +
      (m.deals.length ? m.deals.map(function (d) {
        return '<div class="fin-row"><span>' + fmt(d.date) + ' · ' + E(d.client || 'клиент') + ' · КП ' + E(d.num) +
          (d.manual ? ' <span class="fin-muted fin-small">(сумму задал директор)</span>' : '') + '</span><span class="sal-amt">' + money(d.pay) + '</span></div>';
      }).join('') + '<div class="fin-row fin-strong"><span>Итого за монтажи</span><span class="sal-amt">' + money(m.masterPay) + '</span></div>'
        : '<div class="fin-muted fin-small">В этом месяце монтажей нет</div>') +
      (data.payOnDone ? '<div class="fin-muted fin-small sal-hint">Монтаж засчитывается после отметки «Выполнено» на выезде.</div>' : '') + '</div>';

    var rows = [];
    if (N(m.base)) rows.push(['Оклад', '+' + money(m.base)]);
    if (N(m.bonus)) rows.push(['Премия', '+' + money(m.bonus)]);
    if (N(m.cashAdd)) rows.push(['Мои расходы в ЗП', '+' + money(m.cashAdd)]);
    if (N(m.deduction)) rows.push(['Вычет', '−' + money(m.deduction)]);
    if (N(m.advance)) rows.push(['Аванс выплачен', '−' + money(m.advance)]);
    if (N(m.cashDed)) rows.push(['Удержано: деньги на руках', '−' + money(m.cashDed)]);
    h += '<div class="res-card"><h4>Начисления и вычеты</h4>' +
      (rows.length ? rows.map(function (x) { return '<div class="fin-row"><span>' + x[0] + '</span><span class="sal-amt">' + x[1] + '</span></div>'; }).join('')
        : '<div class="fin-muted fin-small">Премий, вычетов и авансов нет</div>') +
      (m.note ? '<div class="fin-muted fin-small sal-note">Комментарий: ' + E(m.note) + '</div>' : '') +
      '<div class="fin-row fin-strong res-topay"><span>К выплате</span><span class="sal-amt ' + (m.toPay < 0 ? 'res-neg' : '') + '">' + money(m.toPay) + '</span></div></div></div>';

    var past = list.filter(function (x) { return x.month !== month; });
    if (past.length) {
      h += '<div class="res-card"><h4>Другие месяцы</h4>' + past.map(function (x) {
        return '<button type="button" class="sal-month" data-kp-click="kpMySalMonth(\''+kpJs(x.month)+'\')"><span>' + mLabel(x.month) + ' · ' + x.montages + ' ' +
          plural(x.montages, 'монтаж', 'монтажа', 'монтажей') + '</span><span class="sal-amt">' + money(x.toPay) + ' ›</span></button>';
      }).join('') + '</div>';
    }
    el.innerHTML = h;
  }
  function tile(l, v, cls) { return '<div class="res-tile"><div class="res-tile-l">' + l + '</div><div class="res-tile-v ' + (cls || '') + '">' + v + '</div></div>'; }
  function setMonth(m) { if (!/^\d{4}-\d{2}$/.test(m)) return; month = m; draw(); window.scrollTo({top: 0, behavior: 'smooth'}); }

  Object.assign(window, {renderMySalary: render, kpMySalMonth: setMonth});
})();
