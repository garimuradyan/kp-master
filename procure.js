/* Шаг 11д «Закупки» (migration_47).
   • «Склад» → переключатель «Склад / Закупки / Поставщики».
   • Закупки: заказы поставщикам со статусами (черновик → отправлен → ждём → пришло частично / пришло, отменён),
     один заказ — под несколько сделок (у каждой позиции своя сделка или «на склад»), резервы под сделки.
   • Поставщики: название, что возит, менеджер, телефон, почта; импорт / экспорт / «Скачать шаблон».
   • Окно заказа: «Написать письмо» (почта с готовым текстом менеджеру поставщика), «Скопировать текст», «Пришло».
     Пришедшее — на склад (kp_order_receive), позиции под сделку — в резерв, ответственному уведомление.
   • Карточка сделки: «Склад и закупки» — чего не хватает, «Заказать недостающее», «Зарезервировать со склада».
   Заказывают менеджер, админ, директор; «Пришло» — ещё и склад; бухгалтер только смотрит; мастер не видит. */
(function () {
  'use strict';

  var ST = {draft: 'Черновик', sent: 'Запрошено', wait: 'Ждём', partial: 'Пришло частично', done: 'Пришло', cancel: 'Отменён'};
  var ST_CLS = {draft: 'pc-st-draft', sent: 'pc-st-sent', wait: 'pc-st-wait', partial: 'pc-st-wait', done: 'pc-st-done', cancel: 'pc-st-cancel'};
  var D = null, tab = 'wh', filt = 'all', loading = null, cur = null, busy = false;

  function E(s) { return typeof esc === 'function' ? esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]; }); }
  function N(v) { var n = parseFloat(String(v == null ? '' : v).replace(/\s/g, '').replace(',', '.')); return isFinite(n) ? n : 0; }
  function R(n) { return Math.round(n * 1000) / 1000; }
  function money(n) { return Math.round(n || 0).toLocaleString('ru-RU') + ' ₽'; }
  function role() { var r = document.body.dataset.crmRole || (typeof getCrmRole === 'function' ? getCrmRole() : ''); return (r === 'superadmin' || r === 'director' || !r) ? 'director' : r; }
  function canSee() { var r = role(); return r !== 'master'; }
  function canOrder() { return !!(D && D.can && D.can.order); }
  function canRecv() { return !!(D && D.can && D.can.receive); }
  function msg(t, k) { if (typeof toast === 'function') toast(t, k || 'success'); }
  function key(s) { return String(s || '').trim().toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' '); }
  function d2(s) { var m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + '.' + m[2] + '.' + m[1] : ''; }
  function deals() { return window.historyData || []; }
  function dealBy(num) { return deals().filter(function (h) { return String(h.num) === String(num); })[0]; }
  function dealLabel(num) { var h = dealBy(num); return 'КП ' + num + (h && h.clientName ? ' · ' + h.clientName : ''); }
  function sup(id) { return ((D && D.suppliers) || []).filter(function (s) { return String(s.id) === String(id); })[0]; }
  function order(id) { return ((D && D.orders) || []).filter(function (o) { return String(o.id) === String(id); })[0]; }
  function sum(o) { return (o.items || []).reduce(function (s, it) { return s + N(it.qty) * N(it.price); }, 0); }
  // оплата поставщику (migration_60): долг = пришло (got × цена) − оплачено; отменённый заказ — только оплаченное (аванс к возврату)
  function gotSum(o) { return o.status === 'cancel' ? 0 : (o.items || []).reduce(function (s, it) { return s + N(it.got) * N(it.price); }, 0); }
  function paidSum(o) { return (o.pays || []).reduce(function (s, p) { return s + N(p.amount); }, 0); }
  function canPay() { return !!(D && D.can && D.can.pay); }
  function today() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function supVat(o) { var s = o && sup(o.supplierId); return !!(s && s.vat); }
  function payRow(p, vat) {
    return '<div class="pc-pay"><input type="date" data-pp="date" value="' + E(p.date || today()) + '" aria-label="Дата оплаты">' +
      '<input data-pp="method" maxlength="60" list="pcPayM" placeholder="Способ (счёт, наличные…)" value="' + E(p.method || '') + '" aria-label="Способ оплаты">' +
      '<input data-pp="amount" type="number" min="0" step="0.01" placeholder="Сумма" value="' + (p.amount == null ? '' : E(p.amount)) + '" aria-label="Сумма">' +
      '<button class="fin-x" data-pc-payrm aria-label="Удалить оплату">×</button>' +
      (vat ? '<label class="res-check pc-sf"><input type="checkbox" data-pp="sf"' + (p.sf === false ? '' : ' checked') + '> Счёт-фактура получена</label>' : '') + '</div>';
  }
  function payBlock(o) {
    var got = gotSum(o), paid = paidSum(o), left = sum(o) - got, debt = got - paid;
    var h = '<div class="pc-paybox"><div class="pc-h">Оплата поставщику</div>' +
      '<div class="fin-row"><span>Сумма заказа</span><span>' + money(sum(o)) + '</span></div>' +
      '<div class="fin-row"><span>Пришло товара на</span><span>' + money(got) + '</span></div>' +
      '<div class="fin-row"><span>Оплачено</span><span>' + money(paid) + '</span></div>' +
      '<div class="fin-row fin-strong"><span>' + (debt >= 0 ? 'Должны поставщику' : 'Аванс поставщику') + '</span><span class="' + (debt > 0.5 ? 'res-neg' : debt < -0.5 ? 'res-pos' : '') + '">' + money(Math.abs(debt)) + '</span></div>' +
      (o.status !== 'cancel' && left > 0.5 ? '<div class="pc-sub">Ещё не пришло на ' + money(left) + '.</div>' : '');
    if (canPay()) {
      h += '<div id="pcPays" data-vat="' + (supVat(o) ? 1 : '') + '">' + (o.pays || []).map(function (p) { return payRow(p, supVat(o)); }).join('') + '</div><datalist id="pcPayM"><option value="Безналичный расчёт"><option value="Наличные"><option value="Карта"></datalist>' +
        '<div class="pc-paybtn"><button class="fin-link" data-pc-payadd>+ Оплата поставщику</button><button class="btn btn-ghost btn-sm" data-pc-paysave>Сохранить оплаты</button></div>';
    } else if ((o.pays || []).length) {
      h += (o.pays || []).map(function (p) { return '<div class="fin-row fin-small"><span class="fin-muted">' + d2(p.date) + (p.method ? ' · ' + E(p.method) : '') + (supVat(o) && p.sf === false ? ' · без счёта-фактуры' : '') + '</span><span>' + money(p.amount) + '</span></div>'; }).join('');
    }
    return h + '</div>';
  }
  async function savePays() {
    if (busy || !cur || !cur.order) return;
    var pays = [].map.call(document.querySelectorAll('#pcPays .pc-pay'), function (row) {
      var g = function (k) { return (row.querySelector('[data-pp="' + k + '"]') || {}).value || ''; };
      var sf = row.querySelector('[data-pp="sf"]');
      return {date: g('date'), method: g('method').trim(), amount: N(g('amount')), sf: sf ? sf.checked : true};
    }).filter(function (p) { return p.amount || p.method; });
    var bad = pays.filter(function (p) { return !(p.amount > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(p.date); })[0];
    if (bad) { err(!(bad.amount > 0) ? 'Сумма оплаты — больше нуля' : 'Укажите дату оплаты'); return; }
    busy = true; var r = await rpc('kp_order_pay', {p_id: +cur.order, p_pays: pays}); busy = false;
    if (!r.ok) { err(r.message || 'Оплаты не сохранились'); return; }
    msg('Оплаты поставщику сохранены'); var id = cur.order;
    await load(true); render(); openOrder(id);
  }
  async function rpc(fn, p) {
    var res = await sb.rpc(fn, Object.assign(rpcAuthParams(), p || {}));
    if (res.error) return {ok: false, message: 'Нет связи с сервером. Попробуйте ещё раз.'};
    return res.data || {ok: false, message: 'Ошибка'};
  }
  async function load(force) {
    if (D && !force) return D;
    if (loading) return loading;
    loading = (async function () {
      var r = await rpc('kp_purchase_data');
      loading = null;
      if (!r.ok) return null;
      D = r; return D;
    })();
    return loading;
  }

  /* ── свободно на складе, резервы, «едет» ── */
  function stockBy(name) { var k = key(name); return ((D && D.stock) || []).filter(function (s) { return key(s.n) === k; })[0]; }
  function reserved(whId, deal) {
    return ((D && D.reserves) || []).reduce(function (s, r) { return s + (String(r.whId) === String(whId) && (deal == null || r.deal === deal) ? N(r.qty) : 0); }, 0);
  }
  function onWay(name, deal) {
    var k = key(name), s = 0;
    ((D && D.orders) || []).forEach(function (o) {
      if (['draft', 'sent', 'wait', 'partial'].indexOf(o.status) < 0) return;
      (o.items || []).forEach(function (it) { if (key(it.n) === k && (deal == null || it.deal === deal)) s += Math.max(0, N(it.qty) - N(it.got)); });
    });
    return s;
  }
  // чего не хватает по сделке: оборудование КП против резерва и заказанного
  function need(h) {
    var by = {};
    (h.equipment || []).forEach(function (e) {
      var n = String(e.name || '').trim(); if (!n) return;
      var k = key(n); if (!by[k]) by[k] = {n: n, unit: e.unit || 'шт.', need: 0, price: 0};
      by[k].need += N(e.qty) || 1;
    });
    return Object.keys(by).map(function (k) {
      var x = by[k], st = stockBy(x.n), num = String(h.num);
      x.whId = st ? st.id : null;
      x.res = st ? reserved(st.id, num) : 0;
      x.free = st ? Math.max(0, N(st.q) - reserved(st.id)) : 0;
      x.way = onWay(x.n, num);
      x.miss = Math.max(0, R(x.need - x.res - x.way));
      return x;
    });
  }

  /* ── окно ── */
  function modal(title, body) {
    var old = document.getElementById('pcOv'); if (old) old.remove();
    var ov = document.createElement('div'); ov.className = 'fld-sign-ov'; ov.id = 'pcOv';
    ov.innerHTML = '<div class="fld-sign pc-dlg" role="dialog" aria-modal="true" aria-label="' + E(title) + '">' +
      '<div class="fld-sign-h"><b>' + E(title) + '</b><button class="fin-x" data-pc-close aria-label="Закрыть">×</button></div>' + body + '</div>';
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    document.body.appendChild(ov);
  }
  function close() { var o = document.getElementById('pcOv'); if (o) o.remove(); cur = null; }
  function err(t) { var e = document.getElementById('pcErr'); if (e) e.textContent = t || ''; }
  function ask(text, ok) {
    return new Promise(function (res) {
      if (typeof appConfirm !== 'function') { res(true); return; }
      var done = false, fin = function (v) { if (!done) { done = true; res(v); } };
      appConfirm(text, function () { fin(true); }, ok);
      // «Отмена» — окно просто закрывается: ждём, пока оно исчезнет
      var t = setInterval(function () { var m = document.getElementById('appConfirmOverlay'); if (!m || !m.classList.contains('visible')) { clearInterval(t); setTimeout(function () { fin(false); }, 50); } }, 300);
    });
  }

  /* ── раздел «Склад»: переключатель ── */
  function ensureSwitch() {
    var page = document.getElementById('page-warehouse'); if (!page || !canSee()) return null;
    if (!document.getElementById('pcSwitch')) {
      var head = page.querySelector('.page-header');
      var sw = document.createElement('div'); sw.id = 'pcSwitch'; sw.className = 'wh-tabs pc-switch';
      sw.innerHTML = '<button class="wh-tab" data-pc-tab="wh">Склад</button><button class="wh-tab" data-pc-tab="orders">Закупки</button><button class="wh-tab" data-pc-tab="sup">Поставщики</button>';
      if (head) head.insertAdjacentElement('afterend', sw); else page.prepend(sw);
      var box = document.createElement('div'); box.id = 'pcBox'; box.className = 'pc-box';
      sw.insertAdjacentElement('afterend', box);
    }
    [].forEach.call(document.querySelectorAll('#pcSwitch [data-pc-tab]'), function (b) { b.classList.toggle('on', b.getAttribute('data-pc-tab') === tab); });
    page.classList.toggle('pc-mode', tab !== 'wh');
    return document.getElementById('pcBox');
  }
  async function render() {
    var box = ensureSwitch(); if (!box) return;
    if (tab === 'wh') { box.innerHTML = ''; return; }
    if (!D) { box.innerHTML = '<div class="card"><div class="fin-muted">Загружаю закупки…</div></div>'; await load(); }
    if (!D) { box.innerHTML = '<div class="card"><div class="fin-muted">Не удалось загрузить закупки. <button class="btn btn-ghost btn-sm" data-pc-reload>Повторить</button></div></div>'; return; }
    box.innerHTML = tab === 'orders' ? ordersHtml() : supHtml();
  }

  function ordersHtml() {
    var all = D.orders || [], cnt = {all: all.length};
    all.forEach(function (o) { cnt[o.status] = (cnt[o.status] || 0) + 1; });
    var tabs = [['all', 'Все'], ['draft', 'Черновик'], ['sent', 'Запрошено'], ['wait', 'Ждём'], ['partial', 'Частично'], ['done', 'Пришло'], ['cancel', 'Отменён']]
      .filter(function (t) { return t[0] === 'all' || cnt[t[0]]; });
    var list = all.filter(function (o) { return filt === 'all' || o.status === filt; });
    var h = '<div class="card pc-card"><div class="pc-head"><div class="wh-tabs pc-filter">' + tabs.map(function (t) {
      return '<button class="wh-tab' + (filt === t[0] ? ' on' : '') + '" data-pc-filt="' + t[0] + '">' + t[1] + ' ' + (cnt[t[0]] || 0) + '</button>';
    }).join('') + '</div>' + (canOrder() ? '<div class="pc-btns"><button class="btn btn-ghost btn-sm" data-pc-askall>Запросить всё</button><button class="btn btn-primary btn-sm" data-pc-new>+ Новый заказ</button></div>' : '') + '</div>';
    if (!list.length) h += '<div class="pc-empty">' + (all.length ? 'Заказов с таким статусом нет' : 'Заказов поставщикам ещё нет. ' + (canOrder() ? 'Нажмите «+ Новый заказ» или «Заказать недостающее» в карточке сделки.' : '')) + '</div>';
    else h += '<div class="pc-scroll"><table class="admin-table pc-tbl"><thead><tr><th>№</th><th>Поставщик</th><th>Под сделки</th><th class="ta-r">Сумма</th><th>Статус</th></tr></thead><tbody>' +
      list.map(function (o) {
        var ds = []; (o.items || []).forEach(function (it) { if (it.deal && ds.indexOf(it.deal) < 0) ds.push(it.deal); });
        var hasStock = (o.items || []).some(function (it) { return !it.deal; });
        return '<tr class="pc-row" data-pc-order="' + o.id + '" tabindex="0"><td class="pc-nw">З-' + o.num + '</td>' +
          '<td><div class="pc-name">' + E((o.supplier || '—') + (o.contact && o.contact.name ? ' · ' + o.contact.name : '')) + '</div><div class="pc-sub">' + (o.items || []).length + ' поз.' + (o.due && ['done', 'cancel'].indexOf(o.status) < 0 ? ' · ждём к ' + d2(o.due) : '') + '</div></td>' +
          '<td>' + (ds.length ? ds.map(function (d) { return '<div class="pc-name">' + E(dealLabel(d)) + '</div>'; }).join('') : '') + (hasStock ? '<div class="pc-sub">на склад</div>' : '') + '</td>' +
          '<td class="ta-r pc-nw">' + money(sum(o)) + '</td><td>' + stBadge(o) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
    h += '</div>';
    // резервы
    var rs = D.reserves || [];
    h += '<div class="card pc-card"><div class="pc-h">Резерв под сделки<span>товар на складе, отложенный под сделку; списание в сделку снимает резерв</span></div>';
    if (!rs.length) h += '<div class="pc-empty">Резервов нет</div>';
    else h += '<div class="pc-scroll"><table class="admin-table pc-tbl"><thead><tr><th>Позиция</th><th>Сделка</th><th class="ta-r">Кол-во</th><th></th></tr></thead><tbody>' + rs.map(function (r) {
      return '<tr><td>' + E(r.name) + '</td><td>' + E(dealLabel(r.deal)) + '</td><td class="ta-r">' + R(N(r.qty)) + '</td><td class="ta-r">' +
        (canRecv() ? '<button class="btn btn-ghost btn-sm" data-pc-unres="' + r.id + '">Снять</button>' : '') + '</td></tr>';
    }).join('') + '</tbody></table></div>';
    return h + '</div>';
  }

  function supHtml() {
    var list = D.suppliers || [];
    var h = '<div class="card pc-card"><div class="pc-head"><div class="pc-h">Поставщики<span>у каждого — один или несколько менеджеров с почтой для заказов</span></div>' +
      '<div class="pc-btns">' + (canOrder() ? '<button class="btn btn-ghost btn-sm" data-pc-imp>Импорт</button>' : '') +
      '<button class="btn btn-ghost btn-sm" data-pc-exp>Экспорт</button><button class="btn btn-ghost btn-sm" data-pc-tpl>Скачать шаблон</button>' +
      (canOrder() ? '<button class="btn btn-primary btn-sm" data-pc-sup="">+ Добавить</button>' : '') + '</div></div>';
    if (!list.length) h += '<div class="pc-empty">Поставщиков ещё нет. Добавьте вручную или загрузите списком по шаблону.</div>';
    h += '<div class="pc-remind">' + (D.can && D.can.conf ? '<label class="pc-rem-l">Напоминать, если поставщик молчит <input id="pcRemind" class="pc-in pc-rem-in" inputmode="numeric" maxlength="2" value="' + E(D.remind) + '" aria-label="Рабочих дней"> раб. дн.</label><span class="pc-sub">0 — не напоминать. Напоминание придёт тому, кто запрашивал.</span>'
      : '<span class="pc-sub">' + (N(D.remind) > 0 ? 'Если поставщик молчит ' + D.remind + ' раб. дн., придёт напоминание.' : 'Напоминания о молчащих поставщиках выключены.') + '</span>') + '</div>';
    var bySup = {};   // пришло / оплачено / долг по поставщику (по его заказам)
    (D.orders || []).forEach(function (o) { var b = bySup[o.supplierId] = bySup[o.supplierId] || {got: 0, paid: 0, last: ''}; b.got += gotSum(o); b.paid += paidSum(o);
      (o.pays || []).forEach(function (p) { if (String(p.date) > b.last) b.last = String(p.date); }); });
    var tot = Object.keys(bySup).reduce(function (s, k) { return s + Math.max(0, bySup[k].got - bySup[k].paid); }, 0);
    if (list.length && tot > 0.5) h += '<div class="pc-debt">Всего должны поставщикам: <b class="res-neg">' + money(tot) + '</b></div>';
    if (list.length) h += '<div class="pc-scroll"><table class="admin-table pc-tbl"><thead><tr><th>Поставщик</th><th>Менеджеры</th><th class="ta-r">Пришло</th><th class="ta-r">Оплачено</th><th class="ta-r">Долг</th><th></th></tr></thead><tbody>' + list.map(function (s) {
      var cs = s.contacts || [], b = bySup[s.id] || {got: 0, paid: 0, last: ''}, dbt = b.got - b.paid;
      return '<tr><td><div class="pc-name">' + E(s.name) + (s.vat ? ' <span class="pc-main">с НДС</span>' : '') + '</div>' + (s.inn ? '<div class="pc-sub">ИНН ' + E(s.inn) + (s.kpp ? ' · КПП ' + E(s.kpp) : '') + '</div>' : '') + (s.goods ? '<div class="pc-sub">' + E(s.goods) + '</div>' : '') + '</td>' +
        '<td>' + (cs.length ? cs.map(function (c, i) {
          return '<div class="pc-ct"><div class="pc-ct-t"><div class="pc-name">' + E(c.name || 'Менеджер') + (c.main ? ' <span class="pc-main">главный</span>' : '') + '</div><div class="pc-sub">' + E([c.phone, c.email].filter(Boolean).join(' · ')) + '</div>' +
            ((c.brands || []).length ? '<div class="pc-sub pc-brl">' + E(c.brands.join(', ')) + '</div>' : '') + '</div>' +
            (c.email ? '<button class="btn btn-ghost btn-sm" data-pc-mailsup="' + s.id + ':' + i + '" aria-label="Написать ' + E(c.name || c.email) + '"><svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="1.5" y="3" width="13" height="10" rx="1.5"/><path d="M2 4l6 5 6-5"/></svg></button>' : '') + '</div>';
        }).join('') : '<span class="pc-sub">—</span>') + '</td>' +
        '<td class="ta-r pc-nw">' + money(b.got) + '</td><td class="ta-r pc-nw">' + money(b.paid) + (b.last ? '<div class="pc-sub">' + d2(b.last) + '</div>' : '') + '</td>' +
        '<td class="ta-r pc-nw">' + (Math.abs(dbt) < 0.5 ? (b.got ? '<span class="res-badge res-badge-ok">оплачено</span>' : '—') : dbt > 0 ? '<span class="res-neg">' + money(dbt) + '</span>' : '<span class="res-pos">аванс ' + money(-dbt) + '</span>') + '</td>' +
        '<td class="ta-r pc-act">' + (canOrder() || canPay() ? '<button class="btn btn-ghost btn-sm" data-pc-sup="' + s.id + '">Изменить</button>' : '') + '</td></tr>';
    }).join('') + '</tbody></table></div>';
    return h + '<input type="file" id="pcImpFile" accept=".xlsx,.xls,.csv" hidden></div>';
  }

  /* ── поставщик ── */
  function ctRow(c) {
    return '<div class="pc-ctrow"><input class="pc-in" data-c="name" maxlength="120" value="' + E(c.name || '') + '" placeholder="Имя менеджера" aria-label="Имя менеджера">' +
      '<input class="pc-in" data-c="phone" type="tel" maxlength="40" value="' + E(c.phone || '') + '" placeholder="Телефон" aria-label="Телефон">' +
      '<input class="pc-in" data-c="email" type="email" maxlength="120" value="' + E(c.email || '') + '" placeholder="Почта" aria-label="Почта">' +
      '<button class="fin-x" data-pc-ctrm aria-label="Убрать менеджера">×</button>' +
      '<div class="pc-ctb"><div class="pc-chips" data-pc-chips><span class="pc-sub pc-chl">Бренды и товары:</span>' + (c.brands || []).map(chip).join('') +
      '<input class="pc-in pc-bin" maxlength="40" placeholder="Haier, медная труба… Enter" aria-label="Бренд или товар"></div>' +
      '<label class="pc-mainl"><input type="radio" name="pcMain" data-c-main' + (c.main ? ' checked' : '') + '> Главный менеджер <span class="pc-sub">— получает всё, что не подошло другим</span></label></div></div>';
  }
  function chip(b) { return '<span class="pc-chip" data-b="' + E(b) + '">' + E(b) + '<button type="button" class="pc-chip-x" data-pc-chiprm aria-label="Убрать ' + E(b) + '">✕</button></span>'; }
  function addChips(inp) {
    var box = inp.closest('[data-pc-chips]'); if (!box) return;
    var have = [].map.call(box.querySelectorAll('.pc-chip'), function (x) { return key(x.getAttribute('data-b')); });
    String(inp.value || '').split(/[,;]/).map(function (s) { return s.trim().slice(0, 40); }).filter(Boolean).forEach(function (b) {
      if (have.indexOf(key(b)) > -1 || have.length >= 30) return; have.push(key(b)); inp.insertAdjacentHTML('beforebegin', chip(b));
    });
    inp.value = '';
  }
  function openSup(id) {
    var s = id ? sup(id) : {}; if (id && !s) return;
    cur = {sup: id || ''};
    var f = function (k, l, ph) { return '<label class="pc-f"><span>' + l + '</span><input id="pcS_' + k + '" maxlength="' + (k === 'note' ? 500 : k === 'goods' ? 200 : 120) + '" value="' + E(s[k] || '') + '" placeholder="' + E(ph) + '"></label>'; };
    var cs = (s.contacts || []).length ? s.contacts : [{}];
    modal(id ? 'Поставщик' : 'Новый поставщик', '<div class="pc-grid">' + f('name', 'Название *', 'Климат-Опт') + f('goods', 'Что возит', 'Daikin, медь, кронштейны') + f('note', 'Заметка', 'Отсрочка 14 дней') +
      '<label class="pc-f"><span>ИНН</span><input id="pcS_inn" inputmode="numeric" maxlength="12" value="' + E(s.inn || '') + '" placeholder="10 или 12 цифр"></label>' +
      '<label class="pc-f"><span>КПП (у ИП нет)</span><input id="pcS_kpp" maxlength="9" value="' + E(s.kpp || '') + '" placeholder="9 знаков"></label></div>' +
      '<label class="res-check pc-vat"><input type="checkbox" id="pcS_vat"' + (s.vat ? ' checked' : '') + '> Работает с НДС — выставляет счета-фактуры</label>' +
      '<div class="pc-sub">ИНН и КПП нужны бухгалтеру в выгрузке за месяц. По поставщику с НДС входящий НДС идёт к вычету (ст. 171, 172 НК).</div>' +
      '<div class="pc-f"><span>Менеджеры поставщика</span><div id="pcCts">' + cs.map(ctRow).join('') + '</div></div>' +
      '<button class="btn btn-ghost btn-sm pc-add" data-pc-ctadd>+ Менеджер</button>' +
      '<div id="pcErr" class="pc-err" role="alert"></div><div class="pc-foot">' + (id && canOrder() ? '<button class="btn btn-ghost btn-sm pc-del" data-pc-supdel="' + id + '">Удалить</button>' : '') +
      '<button class="btn btn-primary" data-pc-supsave>Сохранить</button></div>');
  }
  var MAIL_RE = /^[^@\s<>"]+@[^@\s<>"]+\.[^@\s<>"]+$/;
  async function saveSup() {
    if (busy || !cur) return;
    var p = {id: cur.sup}; ['name', 'goods', 'note', 'inn', 'kpp'].forEach(function (k) { p[k] = (document.getElementById('pcS_' + k) || {}).value || ''; });
    p.inn = p.inn.replace(/\s/g, ''); p.kpp = p.kpp.replace(/\s/g, '').toUpperCase(); p.vat = !!(document.getElementById('pcS_vat') || {}).checked;
    if (p.inn && !/^(\d{10}|\d{12})$/.test(p.inn)) { err('ИНН — 10 цифр (компания) или 12 цифр (ИП)'); return; }
    if (p.kpp && !/^\d{4}[0-9A-Z]{2}\d{3}$/.test(p.kpp)) { err('КПП — 9 знаков (у ИП КПП нет — оставьте пустым)'); return; }
    p.contacts = [].map.call(document.querySelectorAll('#pcCts .pc-ctrow'), function (row) {
      var c = {}; [].forEach.call(row.querySelectorAll('[data-c]'), function (el) { c[el.getAttribute('data-c')] = el.value.trim(); });
      var bi = row.querySelector('.pc-bin'); if (bi && bi.value.trim()) addChips(bi);
      c.brands = [].map.call(row.querySelectorAll('.pc-chip'), function (x) { return x.getAttribute('data-b'); });
      var mr = row.querySelector('[data-c-main]'); c.main = !!(mr && mr.checked); return c;
    }).filter(function (c) { return c.name || c.phone || c.email; });
    if (!p.name.trim()) { err('Впишите название поставщика'); return; }
    var bad = p.contacts.filter(function (c) { return c.email && !MAIL_RE.test(c.email); })[0];
    if (bad) { err('Почта «' + bad.email + '» написана неверно'); return; }
    busy = true; var r = await rpc('kp_supplier_save', {p: p}); busy = false;
    if (!r.ok) { err(r.message || 'Не сохранилось'); return; }
    close(); msg('Поставщик сохранён'); await load(true); render();
  }
  async function delSup(id) {
    var s = sup(id); if (!s) return;
    var ok = await ask('Удалить поставщика «' + s.name + '»? В старых заказах название останется.', 'Удалить');
    if (!ok) return;
    var r = await rpc('kp_supplier_delete', {p_id: +id});
    if (!r.ok) { msg(r.message || 'Не удалилось', 'error'); return; }
    close(); msg('Поставщик удалён'); await load(true); render();
  }

  /* ── импорт / экспорт поставщиков ── */
  var COLS = [{k: 'name', label: 'Название', req: true, aliases: ['поставщик', 'наименование', 'компания']}, {k: 'goods', label: 'Что возит', aliases: ['товары', 'бренды']},
    {k: 'manager', label: 'Менеджер', aliases: ['контакт', 'имя менеджера']}, {k: 'phone', label: 'Телефон', aliases: ['тел']},
    {k: 'email', label: 'Почта', aliases: ['email', 'e mail', 'эл почта', 'электронная почта']}, {k: 'note', label: 'Заметка', aliases: ['примечание', 'комментарий']},
    {k: 'brands', label: 'Бренды и товары менеджера', aliases: ['бренды менеджера', 'бренды и товары']}, {k: 'main', label: 'Главный', aliases: ['главный менеджер']}];
  var NOTE = ['Как заполнять шаблон «Поставщики»', '', '1. Не меняйте названия колонок в первой строке. «Название» обязательно.',
    '2. Одна строка — один менеджер поставщика. Несколько менеджеров у одного поставщика — несколько строк с одним названием.', '3. Почта — адрес менеджера, на него уходят заказы. Примеры замените своими или удалите.',
    '4. Поставщик с тем же названием обновится, менеджер с той же почтой (или именем) — тоже; новые добавятся. Ничего не удаляется.',
    '5. «Бренды и товары менеджера» — через запятую: по ним программа решает, какому менеджеру писать («Haier» — все позиции, где в названии есть Haier).',
    '6. «Главный» — «да» у одного менеджера поставщика: ему уходит всё, что не подошло другим.', '7. Можно сохранять как .xlsx или .csv.'];
  function head() { return COLS.map(function (c) { return c.label + (c.req ? ' *' : ''); }); }
  function tpl() {
    if (!window.kpXlsx) return;
    kpXlsx.writeXlsx('Шаблон_Поставщики.xlsx', 'Поставщики', [head(), ['Климат-Опт', 'Daikin, Mitsubishi, медь', 'Ольга', '+7 900 111-22-33', 'olga@example.ru', 'Отсрочка 14 дней', 'Daikin, Mitsubishi', ''],
      ['Климат-Опт', '', 'Сергей', '+7 900 111-22-44', 'sergey@example.ru', '', '', 'да'],
      ['Медь-Сервис', 'Труба, кабель, кронштейны', 'Андрей', '', 'andrey@example.ru', '', '', 'да']], [30, 30, 20, 18, 28, 30, 30, 12], NOTE);
  }
  function exp() {
    if (!window.kpXlsx) return;
    var rows = [];
    (D.suppliers || []).forEach(function (s) {
      var cs = (s.contacts || []).length ? s.contacts : [{}];
      cs.forEach(function (c) { rows.push([s.name, s.goods || '', c.name || '', c.phone || '', c.email || '', s.note || '', (c.brands || []).join(', '), c.main ? 'да' : '']); });
    });
    kpXlsx.writeXlsx('Поставщики.xlsx', 'Поставщики', [head()].concat(rows), [30, 30, 20, 18, 28, 30, 30, 12]);
  }
  async function imp(file) {
    if (!file || !window.kpXlsx) return;
    var rows; try { rows = await kpXlsx.readSheet(file); } catch (e) { msg('Не удалось прочитать файл. Сохраните его как .xlsx или .csv по шаблону.', 'error'); return; }
    var m = kpXlsx.mapHeader(rows, COLS);
    if (!m) { msg('Не нашёл колонку «Название». Скачайте шаблон и заполните по нему.', 'error'); return; }
    var out = rows.slice(m.row + 1).map(function (r) { var o = {}; COLS.forEach(function (c) { o[c.k] = m.map[c.k] != null ? String(r[m.map[c.k]] == null ? '' : r[m.map[c.k]]).trim() : ''; }); return o; })
      .filter(function (o) { return o.name; });
    if (!out.length) { msg('В файле нет поставщиков', 'error'); return; }
    var r = await rpc('kp_supplier_import', {p_rows: out});
    if (!r.ok) { msg(r.message || 'Не загрузилось', 'error'); return; }
    msg('Новых поставщиков ' + r.added + ', обновлено строк ' + r.updated + (r.skipped ? ', пропущено ' + r.skipped + ' (нет названия или неверная почта)' : ''));
    await load(true); render();
  }

  /* ── заказ ── */
  function names() {
    var s = {}; ((D && D.stock) || []).forEach(function (x) { if (x.n) s[x.n] = 1; });
    try { var c = typeof kpCatalogData === 'function' ? kpCatalogData() : null; if (c) ['equipment', 'materials'].forEach(function (t) { (c[t] || []).forEach(function (it) { if (it.name) s[it.name] = 1; }); }); } catch (e) {}
    return Object.keys(s).sort();
  }
  function dealOpts(sel) {
    var list = deals().slice(0, 400), seen = {};
    var o = '<option value="">на склад</option>';
    if (sel && !dealBy(sel)) o += '<option value="' + E(sel) + '" selected>КП ' + E(sel) + '</option>';
    list.forEach(function (h) { if (!h.num || seen[h.num]) return; seen[h.num] = 1; o += '<option value="' + E(h.num) + '"' + (String(h.num) === String(sel) ? ' selected' : '') + '>' + E(dealLabel(h.num)) + '</option>'; });
    return o;
  }
  function itemRow(it, i, edit) {
    if (!edit) return '<tr><td><div class="pc-name">' + E(it.n) + '</div><div class="pc-sub">' + (it.deal ? E(dealLabel(it.deal)) : 'на склад') + '</div></td>' +
      '<td class="ta-r">' + R(N(it.qty)) + ' ' + E(it.unit || 'шт.') + (N(it.got) ? '<div class="pc-sub">пришло ' + R(N(it.got)) + '</div>' : '') + '</td><td class="ta-r">' + money(N(it.price)) + '</td></tr>';
    return '<tr data-pc-i="' + i + '"><td><input class="pc-in" data-k="n" list="pcNames" maxlength="140" value="' + E(it.n || '') + '" placeholder="Название" aria-label="Позиция">' +
      '<select class="pc-in pc-deal" data-k="deal" aria-label="Под сделку">' + dealOpts(it.deal || '') + '</select></td>' +
      '<td class="ta-r pc-qc" data-cap="Кол-во"><input class="pc-in pc-num" data-k="qty" inputmode="decimal" value="' + E(it.qty == null ? '' : it.qty) + '" aria-label="Количество"><input class="pc-in pc-unit" data-k="unit" maxlength="12" value="' + E(it.unit || 'шт.') + '" aria-label="Единица"></td>' +
      '<td class="ta-r pc-pc" data-cap="Цена закупки"><input class="pc-in pc-num pc-price" data-k="price" inputmode="decimal" value="' + E(it.price == null ? '' : it.price) + '" aria-label="Цена закупки"></td>' +
      '<td class="pc-rmc"><button class="fin-x pc-rm" data-pc-rm="' + i + '" aria-label="Убрать позицию">×</button></td></tr>';
  }
  function readItems() {
    return [].map.call(document.querySelectorAll('#pcItems tr[data-pc-i]'), function (tr) {
      var o = {}; [].forEach.call(tr.querySelectorAll('[data-k]'), function (el) { o[el.getAttribute('data-k')] = el.value; });
      o.qty = N(o.qty); o.price = N(o.price); return o;
    });
  }
  function openOrder(id, pre) {
    var o = id ? order(id) : null; if (id && !o) { msg('Заказ не найден', 'error'); return; }
    o = o || {status: 'draft', items: pre && pre.items || [{n: '', qty: 1, unit: 'шт.', price: 0, deal: ''}], supplierId: '', due: '', note: ''};
    var edit = canOrder() && ['draft', 'sent', 'wait'].indexOf(o.status) > -1;
    cur = {order: id || '', o: o};
    var sups = D.suppliers || [];
    var h = '';
    if (id && edit && o.status !== 'wait') h += '<div class="pc-meta pc-askline">' + stBadge(o) + (o.askedAt ? '<span class="pc-sub">' + E(VIA[o.askedVia] || '') + '</span>' : '<span class="pc-sub">Поставщику ещё не писали</span>') + '</div>';
    if (edit) {
      if (!sups.length) h += '<div class="pc-warn">Сначала добавьте поставщика: «Склад» → «Поставщики» → «+ Добавить».</div>';
      h += '<div class="pc-grid"><label class="pc-f"><span>Поставщик *</span><select id="pcSup"><option value="">— выберите —</option>' + sups.map(function (s) {
        return '<option value="' + s.id + '"' + (String(s.id) === String(o.supplierId) ? ' selected' : '') + '>' + E(s.name) + '</option>';
      }).join('') + '</select></label><label class="pc-f"><span>Кому из менеджеров</span><select id="pcCt">' + ctOpts(o.supplierId, o.contact) + '</select></label><label class="pc-f"><span>Ждём к</span><input id="pcDue" type="date" value="' + E(o.due || '') + '"></label></div>';
    } else {
      h += '<div class="pc-meta">' + stBadge(o) + ' ' + E(o.supplier || '') + (o.contact && o.contact.name ? ' (' + E(o.contact.name) + ')' : '') + (o.due ? ' · ждём к ' + d2(o.due) : '') + (o.author ? ' · заказал ' + E(o.author) : '') + '</div>';
    }
    h += '<div class="pc-scroll"><table class="pc-items' + (edit ? ' pc-edit' : '') + '"><thead><tr><th>Позиция и сделка</th><th class="ta-r">Кол-во</th><th class="ta-r">Цена закупки</th>' + (edit ? '<th class="pc-rmc"><span class="pc-sr">Убрать</span></th>' : '') + '</tr></thead><tbody id="pcItems">' +
      o.items.map(function (it, i) { return itemRow(it, i, edit); }).join('') + '</tbody></table></div>';
    if (edit) h += '<datalist id="pcNames">' + names().map(function (n) { return '<option value="' + E(n) + '">'; }).join('') + '</datalist><button class="btn btn-ghost btn-sm pc-add" data-pc-addrow>+ Позиция</button>';
    h += '<div class="pc-total">Итого: <b id="pcSum">' + money(sum(o)) + '</b></div>';
    if (id && (o.status !== 'cancel' || (o.pays || []).length)) h += payBlock(o);
    h += edit ? '<label class="pc-f"><span>Комментарий для себя</span><input id="pcNote" maxlength="1000" value="' + E(o.note || '') + '"></label>' : (o.note ? '<div class="pc-sub">' + E(o.note) + '</div>' : '');
    h += '<div id="pcErr" class="pc-err" role="alert"></div><div class="pc-foot pc-foot-ord">';
    if (id) {
      var s = sup(o.supplierId), canAsk = canOrder() && ['draft', 'sent'].indexOf(o.status) > -1;
      if (canAsk && D.mail && contactOf(o).email) h += '<button class="btn btn-primary btn-sm" data-pc-chatmail>' + (o.askedAt ? 'Напомнить с почты компании' : 'Отправить с почты компании') + '</button>';
      if (contactOf(o).email && o.status !== 'cancel') h += '<button class="btn btn-ghost btn-sm" data-pc-mail><svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="1.5" y="3" width="13" height="10" rx="1.5"/><path d="M2 4l6 5 6-5"/></svg> Открыть в почте</button>';
      if (o.status !== 'cancel') h += '<button class="btn btn-ghost btn-sm" data-pc-copy>Скопировать таблицей</button>';
      if (canOrder() && o.status === 'draft') h += '<button class="btn btn-ghost btn-sm" data-pc-st="sent">Отметить «Запрошено»</button>';
      if (canOrder() && o.status === 'sent' && o.askedAt) h += '<button class="btn btn-ghost btn-sm" data-pc-ans="' + (o.answeredAt ? 0 : 1) + '">' + (o.answeredAt ? 'Снять «Ответили»' : 'Поставщик ответил') + '</button>';
      if (canOrder() && o.status === 'sent') h += '<button class="btn btn-ghost btn-sm" data-pc-st="wait">Счёт оплачен — «Ждём»</button>';
      if (canOrder() && ['draft', 'sent', 'wait'].indexOf(o.status) > -1) h += '<button class="btn btn-ghost btn-sm pc-del" data-pc-st="cancel">Отменить заказ</button>';
      if (canOrder() && o.status === 'cancel') h += '<button class="btn btn-ghost btn-sm" data-pc-st="draft">Вернуть в черновик</button>';
      if (canRecv() && ['draft', 'sent', 'wait', 'partial'].indexOf(o.status) > -1) h += '<button class="btn btn-success btn-sm" data-pc-recv>Принять товар</button>';
    }
    if (edit) h += '<button class="btn btn-primary" data-pc-save>' + (id ? 'Сохранить' : 'Создать заказ') + '</button>';
    h += '</div>';
    modal(id ? 'Заказ З-' + o.num : 'Новый заказ поставщику', h);
  }
  function liveSum() { var e = document.getElementById('pcSum'); if (e) e.textContent = money(sum({items: readItems()})); }
  async function saveOrder() {
    if (busy || !cur || cur.recv) return;
    var items = readItems().filter(function (it) { return String(it.n).trim() || it.qty; });
    var p = {id: cur.order, supplierId: (document.getElementById('pcSup') || {}).value || '', contact: (document.getElementById('pcCt') || {}).value || '', due: (document.getElementById('pcDue') || {}).value || '',
      note: (document.getElementById('pcNote') || {}).value || '', items: items};
    if (!p.supplierId) { err('Выберите поставщика'); return; }
    if (!items.length) { err('Добавьте позиции в заказ'); return; }
    var bad = items.filter(function (it) { return !String(it.n).trim() || !(it.qty > 0); })[0];
    if (bad) { err(!String(bad.n).trim() ? 'У каждой позиции должно быть название' : 'Количество «' + bad.n + '» — больше нуля'); return; }
    busy = true; var r = await rpc('kp_order_save', {p: p}); busy = false;
    if (!r.ok) { err(r.message || 'Не сохранилось'); return; }
    msg(cur.order ? 'Заказ сохранён' : 'Заказ З-' + r.num + ' создан');
    await load(true); render(); openOrder(r.id);
  }
  async function setStatus(st) {
    if (busy || !cur || !cur.order) return;
    if (st === 'cancel' && !(await ask('Отменить заказ? Его можно будет вернуть в черновик.', 'Отменить заказ'))) return;
    busy = true; var r = await rpc('kp_order_status', {p_id: +cur.order, p_status: st}); busy = false;
    if (!r.ok) { err(r.message || 'Не получилось'); return; }
    var id = cur.order; await load(true); render(); openOrder(id); msg(ST[st] || 'Готово');
  }
  // менеджеры поставщика для выбора в заказе; выбран тот, кому ушёл заказ (по почте или имени)
  function ctOpts(sid, ct) {
    var s = sup(sid), cs = (s && s.contacts) || [];
    if (!cs.length) return '<option value="">' + (s ? 'у поставщика нет менеджеров' : '— сначала поставщик —') + '</option>';
    var pick = 0;
    if (ct && (ct.email || ct.name)) cs.forEach(function (c, i) { if ((ct.email && c.email === ct.email) || (!ct.email && c.name === ct.name)) pick = i; });
    return cs.map(function (c, i) { return '<option value="' + i + '"' + (i === pick ? ' selected' : '') + '>' + E((c.name || 'Менеджер') + (c.email ? ' · ' + c.email : '')) + '</option>'; }).join('');
  }
  function contactOf(o) {
    if (o.contact && (o.contact.email || o.contact.name)) return o.contact;
    var s = sup(o.supplierId); return (s && (s.contacts || [])[0]) || {};
  }
  // ── запрос поставщику (migration_61): письмо таблицей, «Запрошено», «Ответили» ──
  var VIA = {mail: 'открыли в почте', copy: 'скопировали письмо', chat: 'с почты компании через «Чаты»', hand: 'отмечено вручную'};
  function wdays(from) { // рабочие дни (пн–пт) после даты запроса до сегодня
    var d = new Date(from); if (isNaN(d)) return 0; d.setHours(0, 0, 0, 0);
    var t = new Date(); t.setHours(0, 0, 0, 0); var n = 0;
    while (d < t && n < 400) { d.setDate(d.getDate() + 1); var w = d.getDay(); if (w > 0 && w < 6) n++; }
    return n;
  }
  function dShort(s) { var d = new Date(s); return isNaN(d) ? '' : String(d.getDate()).padStart(2, '0') + '.' + String(d.getMonth() + 1).padStart(2, '0'); }
  function daysW(n) { return n + ' ' + (n % 10 === 1 && n % 100 !== 11 ? 'раб. день' : 'раб. дн.'); }
  function stBadge(o) {
    if (o.status === 'sent' && o.askedAt) {
      if (o.answeredAt) return '<span class="pc-st pc-st-done">Ответили ' + dShort(o.answeredAt) + '</span>';
      var w = wdays(o.askedAt), lim = N(D && D.remind);
      if (lim > 0 && w >= lim) return '<span class="pc-st pc-st-cancel">Запрошено ' + dShort(o.askedAt) + ' · ответа нет ' + daysW(w) + '</span>';
      return '<span class="pc-st pc-st-sent">Запрошено ' + dShort(o.askedAt) + '</span>';
    }
    return '<span class="pc-st ' + ST_CLS[o.status] + '">' + ST[o.status] + '</span>';
  }
  // строки письма: сделки поставщику не называем — «объект 1», «объект 2», «на склад»
  function letterRows(items) {
    var obj = [];
    return (items || []).map(function (it) {
      var note = 'на склад';
      if (it.deal) { var i = obj.indexOf(String(it.deal)); if (i < 0) { obj.push(String(it.deal)); i = obj.length - 1; } note = 'объект ' + (i + 1); }
      return {n: String(it.n || ''), q: String(R(N(it.qty))), u: String(it.unit || 'шт.'), note: note};
    });
  }
  function letter(o) {
    var ct = contactOf(o), company = (window.settings && settings.company) || '';
    var me = String((window.currentEmployeeData && currentEmployeeData.name) || (window.settings && settings.name) || '').trim();
    var phone = String((window.settings && settings.phone) || '').trim();
    var again = !!o.askedAt && !o.answeredAt;
    var rows = letterRows(o.items);
    var intro = 'Здравствуйте' + (ct.name ? ', ' + ct.name : '') + '!\n' + (again ? 'Напоминаем о нашем запросе от ' + dShort(o.askedAt) + '. ' : '') + 'Просим подтвердить наличие и выставить счёт:';
    var outro = (o.due ? 'Нужно к ' + d2(o.due) + '.\n' : '') + 'Спасибо!\n' + [me, company, phone].filter(Boolean).join(', ');
    var lines = rows.map(function (r, i) { return (i + 1) + '. ' + r.n + ' — ' + r.q + ' ' + r.u + ' (' + r.note + ')'; });
    return {to: ct.email || '', subject: (again ? 'Напоминание: запрос З-' : 'Запрос З-') + o.num + (company ? ' — ' + company : ''),
      intro: intro, outro: outro, rows: rows, body: intro + '\n\n' + lines.join('\n') + '\n\n' + outro};
  }
  function letterHtml(l) {
    var td = 'border:1px solid #d1d5db;padding:6px 10px';
    var br = function (t) { return E(t).replace(/\n/g, '<br>'); };
    return '<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.5">' + br(l.intro) +
      '<table style="border-collapse:collapse;margin:12px 0"><thead><tr style="background:#f3f4f6"><th style="' + td + '">№</th><th style="' + td + ';text-align:left">Наименование</th><th style="' + td + '">Кол-во</th><th style="' + td + '">Ед.</th><th style="' + td + ';text-align:left">Примечание</th></tr></thead><tbody>' +
      l.rows.map(function (r, i) { return '<tr><td style="' + td + '">' + (i + 1) + '</td><td style="' + td + '">' + E(r.n) + '</td><td style="' + td + ';text-align:right">' + E(r.q) + '</td><td style="' + td + '">' + E(r.u) + '</td><td style="' + td + '">' + E(r.note) + '</td></tr>'; }).join('') +
      '</tbody></table>' + br(l.outro) + '</div>';
  }
  async function markAsked(o, via) {
    if (!o || !o.id || !canOrder() || ['draft', 'sent'].indexOf(o.status) < 0) return;
    var r = await rpc('kp_order_status', {p_id: +o.id, p_status: 'sent', p_via: via});
    if (r.ok) { await load(true); render(); if (cur && String(cur.order) === String(o.id) && document.getElementById('pcOv') && !cur.res) openOrder(o.id); }
  }
  function mail(o) {
    var l = letter(o); if (!l.to) { msg('У менеджера поставщика не указана почта', 'error'); return; }
    location.href = 'mailto:' + encodeURIComponent(l.to) + '?subject=' + encodeURIComponent(l.subject) + '&body=' + encodeURIComponent(l.body);
    markAsked(o, 'mail');
  }
  function copy(o) {
    var l = letter(o), t = 'Тема: ' + l.subject + '\n\n' + l.body;
    var done = function () { msg('Письмо скопировано таблицей — вставьте в почту или мессенджер'); markAsked(o, 'copy'); };
    function fallback() { var a = document.createElement('textarea'); a.value = t; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); done(); } catch (e) {} a.remove(); }
    try {
      if (window.ClipboardItem && navigator.clipboard && navigator.clipboard.write) {
        navigator.clipboard.write([new ClipboardItem({'text/html': new Blob([letterHtml(l)], {type: 'text/html'}), 'text/plain': new Blob([t], {type: 'text/plain'})})]).then(done, function () {
          navigator.clipboard.writeText(t).then(done, fallback);
        });
      } else if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done, fallback);
      else fallback();
    } catch (e) { fallback(); }
  }
  var API = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? 'http://localhost:8787' : 'https://api.kpmaster.online';
  async function chatMail(o) {
    var l = letter(o);
    try {
      var r = await fetch(API + '/chat/order', {method: 'POST', headers: {'Content-Type': 'text/plain'},
        body: JSON.stringify(Object.assign(rpcAuthParams(), {order_id: +o.id, data: {subject: l.subject, text: l.body, intro: l.intro, outro: l.outro, rows: l.rows}}))});
      return await r.json().catch(function () { return {ok: false, message: 'Ошибка сервера'}; });
    } catch (e) { return {ok: false, message: 'Нет связи с сервером'}; }
  }
  async function sendChat() {
    if (busy || !cur || !cur.o) return;
    busy = true; err(''); var b = document.querySelector('[data-pc-chatmail]'); if (b) { b.disabled = true; b.textContent = 'Отправляю…'; }
    var r = await chatMail(cur.o); busy = false;
    if (!r.ok) { if (b) { b.disabled = false; b.textContent = 'Отправить с почты компании'; } err(r.message || r.error || 'Письмо не ушло'); return; }
    var id = cur.order; msg('Письмо ушло с почты компании — ответ придёт в «Чаты»'); await load(true); render(); openOrder(id);
  }
  async function setAnswered(on) {
    if (busy || !cur || !cur.order) return;
    busy = true; var r = await rpc('kp_order_answered', {p_id: +cur.order, p_on: !!on}); busy = false;
    if (!r.ok) { err(r.message || 'Не получилось'); return; }
    var id = cur.order; await load(true); render(); openOrder(id);
  }
  async function saveRemind(v) {
    var n = Math.max(0, Math.min(30, parseInt(v, 10) || 0));
    var r = await rpc('kp_conf_set', {p_part: 'procure', p_value: {remind: n}});
    if (!r.ok) { msg(r.message || 'Не сохранилось', 'error'); return; }
    if (D) D.remind = n; msg(n ? 'Напомню, если поставщик молчит ' + daysW(n) : 'Напоминания выключены'); render();
  }

  // ── «Запросить всё»: нехватка по сделкам «В работе» + черновики → по поставщикам и менеджерам ──
  function mainIdx(s) { var cs = (s && s.contacts) || []; for (var i = 0; i < cs.length; i++) if (cs[i].main) return i; return 0; }
  function route(n) {
    var k = key(n), best = null, bl = 0, sups = (D && D.suppliers) || [];
    sups.forEach(function (s) { (s.contacts || []).forEach(function (c, i) { (c.brands || []).forEach(function (b) {
      var kb = key(b); if (kb && k.indexOf(kb) > -1 && kb.length > bl) { bl = kb.length; best = {sid: String(s.id), ci: i}; }
    }); }); });
    if (best) return best;
    sups.forEach(function (s) { String(s.goods || '').split(/[,;]/).forEach(function (g) {
      var kg = key(g); if (kg && k.indexOf(kg) > -1 && kg.length > bl) { bl = kg.length; best = {sid: String(s.id), ci: mainIdx(s)}; }
    }); });
    if (best) return best;
    if (sups.length === 1 && (sups[0].contacts || []).length) return {sid: String(sups[0].id), ci: mainIdx(sups[0])};
    return {sid: '', ci: 0};
  }
  // «мои» — сделки, где я ответственный, и черновики, которые создал я (два менеджера закупают каждый под свои сделки)
  function mine(name) { return !!D.me && String(name || '').trim() === String(D.me).trim(); }
  function askCollect(mode) {
    var rows = [], used = {};   // свободный остаток склада делится между сделками, а не берётся каждой целиком
    deals().filter(function (h) { return (window.kpStWork ? kpStWork(h.status) : h.status === 'prog') && h.num && (mode === 'all' || mine(h.responsible_name)); }).forEach(function (h) {
      need(h).forEach(function (x) {
        var fr = x.whId ? Math.max(0, (x.free || 0) - (used[x.whId] || 0)) : 0, take = Math.min(fr, x.miss);
        if (x.whId) used[x.whId] = (used[x.whId] || 0) + take;
        var q = R(x.miss - take); if (!(q > 0)) return;
        var rt = route(x.n); rows.push({n: x.n, qty: q, unit: x.unit || 'шт.', deal: String(h.num), sid: rt.sid, ci: rt.ci, on: true});
      });
    });
    var drafts = ((D && D.orders) || []).filter(function (o) { return o.status === 'draft' && (mode === 'all' || mine(o.author)); }).map(function (o) { return {id: o.id, on: true}; });
    return {rows: rows, drafts: drafts, mode: mode};
  }
  function toOpts(r) {
    var o = '<option value=""' + (r.sid ? '' : ' selected') + '>— выбрать поставщика —</option>';
    ((D && D.suppliers) || []).forEach(function (s) {
      var cs = (s.contacts || []).length ? s.contacts : [{name: 'без менеджера'}];
      o += '<optgroup label="' + E(s.name) + '">' + cs.map(function (c, i) {
        var v = s.id + ':' + i;
        return '<option value="' + v + '"' + (String(r.sid) === String(s.id) && r.ci === i ? ' selected' : '') + '>' + E((c.name || 'Менеджер') + (c.main ? ' (главный)' : (c.brands || []).length ? ' (' + c.brands.slice(0, 3).join(', ') + ')' : '')) + '</option>';
      }).join('') + '</optgroup>';
    });
    return o;
  }
  function askGroups() {
    var A = cur.ask, g = {}, order = [];
    A.rows.forEach(function (r, i) { var k = r.sid ? r.sid + ':' + r.ci : '-'; if (!g[k]) { g[k] = []; order.push(k); } g[k].push(i); });
    order.sort(function (a, b) { return a === '-' ? 1 : b === '-' ? -1 : 0; });
    return order.map(function (k) { return {k: k, idx: g[k]}; });
  }
  function askHtml() {
    var A = cur.ask, groups = askGroups(), nLet = 0, h = '';
    var sw = '<div class="wh-tabs pc-askmode" role="tablist"><button class="wh-tab' + (A.mode === 'all' ? '' : ' on') + '" data-rq-mode="mine" role="tab" aria-selected="' + (A.mode !== 'all') + '">Мои сделки</button>' +
      '<button class="wh-tab' + (A.mode === 'all' ? ' on' : '') + '" data-rq-mode="all" role="tab" aria-selected="' + (A.mode === 'all') + '">Все сделки</button></div>';
    if (!A.rows.length && !A.drafts.length) return sw + '<div class="pc-empty">Запрашивать нечего: по ' + (A.mode === 'all' ? 'сделкам' : 'вашим сделкам') + ' «В работе» всё есть на складе или уже заказано, черновиков заказов нет.' + (A.mode === 'all' ? '' : ' Посмотрите «Все сделки».') + '</div>' +
      '<div class="pc-foot"><button class="btn btn-primary" data-pc-close>Понятно</button></div>';
    h += sw + '<div class="pc-sub">Нехватка оборудования по ' + (A.mode === 'all' ? 'всем сделкам' : 'вашим сделкам') + ' «В работе» (свободное на складе уже вычтено) и черновики заказов. Ничего не уйдёт, пока вы не нажмёте кнопку внизу. Позицию можно снять галочкой или передать другому менеджеру.</div>';
    groups.forEach(function (gr) {
      var on = gr.idx.filter(function (i) { return A.rows[i].on; }).length;
      var s = gr.k === '-' ? null : sup(gr.k.split(':')[0]), c = s ? ((s.contacts || [])[+gr.k.split(':')[1]] || {}) : null;
      if (s && on) nLet++;
      h += '<div class="pc-grp"><div class="pc-grp-h"><div class="pc-grp-t">' + (s ? '<b>' + E(s.name) + ' → ' + E((c && c.name) || 'менеджер') + (c && c.main ? ' (главный)' : '') + '</b> <span class="pc-sub">' + E((c && c.email) || 'нет почты') + ((c && (c.brands || []).length) ? ' · ' + E(c.brands.join(', ')) : '') + '</span>'
        : '<b>Без поставщика</b> <span class="pc-sub">— название не подошло ни одному поставщику</span>') + '</div>' +
        (s ? (on ? '<span class="pc-st pc-st-sent">письмо ' + nLet + '</span>' : '') : '<span class="pc-st pc-st-wait">выберите</span>') + '</div>' +
        '<div class="pc-scroll"><table class="pc-items pc-asktbl"><thead><tr><th class="pc-ckc"><span class="pc-sr">Запросить</span></th><th>Позиция</th><th class="ta-r pc-qh">Кол-во</th><th class="pc-dh">Для сделки</th><th class="pc-th">Кому</th></tr></thead><tbody>' +
        gr.idx.map(function (i) { var r = A.rows[i];
          return '<tr><td class="pc-ckc"><label class="res-check"><input type="checkbox" data-rq-on="' + i + '"' + (r.on ? ' checked' : '') + ' aria-label="Запросить ' + E(r.n) + '"></label></td><td><div class="pc-name">' + E(r.n) + '</div></td>' +
            '<td class="ta-r pc-nw">' + R(r.qty) + ' ' + E(r.unit) + '</td><td><div class="pc-sub">' + E(dealLabel(r.deal)) + '</div></td>' +
            '<td><select class="pc-in pc-to" data-rq-to="' + i + '" aria-label="Кому">' + toOpts(r) + '</select></td></tr>'; }).join('') + '</tbody></table></div></div>';
    });
    A.drafts.forEach(function (d, j) {
      var o = order(d.id); if (!o) return; if (d.on) nLet++;
      var ct = contactOf(o);
      h += '<div class="pc-grp"><div class="pc-grp-h"><div class="pc-grp-t pc-drt"><label class="res-check pc-inl"><input type="checkbox" data-rq-dr="' + j + '"' + (d.on ? ' checked' : '') + ' aria-label="Запросить черновик З-' + o.num + '"></label><div class="pc-drt-t"><b>Черновик З-' + o.num + ': ' + E(o.supplier || '') + (ct.name ? ' → ' + E(ct.name) : '') + '</b> <span class="pc-sub">' + E(ct.email || 'нет почты') + ' · ' + (o.items || []).length + ' поз.</span></div></div>' +
        (d.on ? '<span class="pc-st pc-st-sent">письмо ' + nLet + '</span>' : '') + '</div></div>';
    });
    var stray = A.rows.some(function (r) { return r.on && !r.sid; });
    A.n = nLet;
    h += '<div id="pcErr" class="pc-err" role="alert">' + (stray ? 'Есть позиции без поставщика — выберите, кому их запросить, или снимите галочку.' : '') + '</div>';
    if (!D.mail) h += '<div class="pc-sub">Почта компании не подключена в «Чатах» — после создания у каждого запроса будут кнопки «Открыть в почте» и «Скопировать таблицей».</div>';
    h += '<div class="pc-foot"><button class="btn btn-ghost" data-pc-close>Отмена</button><button class="btn btn-primary" data-pc-asksend' + (stray || !nLet ? ' disabled' : '') + '>' +
      (D.mail ? 'Отправить ' + nLet + ' ' + plural(nLet, 'письмо', 'письма', 'писем') + ' с почты компании' : 'Создать ' + nLet + ' ' + plural(nLet, 'запрос', 'запроса', 'запросов')) + '</button></div>';
    return h;
  }
  function plural(n, a, b, c) { return n % 10 === 1 && n % 100 !== 11 ? a : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? b : c; }
  function askDraw() { var b = document.getElementById('pcAskBody'); if (b) b.innerHTML = askHtml(); }
  async function askAll() {
    await load(true); if (!D) { msg('Не удалось загрузить закупки', 'error'); return; }
    if (window.kpQuotesLoading) msg('Сделки ещё догружаются — список может быть неполным', 'info');
    cur = {ask: askCollect(D.boss ? 'all' : 'mine')};
    modal('Запросить всё у поставщиков', '<div id="pcAskBody">' + askHtml() + '</div>');
    var dl = document.querySelector('#pcOv .pc-dlg'); if (dl) dl.classList.add('pc-dlg-w');
  }
  async function askSend() {
    if (busy || !cur || !cur.ask) return;
    var A = cur.ask, groups = askGroups(), jobs = [];
    groups.forEach(function (gr) { if (gr.k === '-') return; var it = gr.idx.filter(function (i) { return A.rows[i].on; }).map(function (i) { return A.rows[i]; });
      if (it.length) jobs.push({sid: gr.k.split(':')[0], ci: +gr.k.split(':')[1], items: it}); });
    A.drafts.forEach(function (d) { if (d.on) jobs.push({order: d.id}); });
    if (!jobs.length) return;
    busy = true; var btn = document.querySelector('[data-pc-asksend]'); if (btn) { btn.disabled = true; btn.textContent = 'Отправляю…'; }
    var res = [];
    for (var j = 0; j < jobs.length; j++) {
      var jb = jobs[j], id = jb.order, num = '';
      if (!id) {
        var r = await rpc('kp_order_save', {p: {supplierId: jb.sid, contact: jb.ci, due: '', note: '', items: jb.items.map(function (x) { return {n: x.n, qty: x.qty, unit: x.unit, price: 0, deal: x.deal}; })}});
        if (!r.ok) { res.push({ok: false, t: (sup(jb.sid) || {}).name || 'Поставщик', m: r.message || 'Не создан'}); continue; }
        id = r.id; num = r.num;
      }
      res.push({id: id, num: num});
    }
    await load(true);
    for (var k = 0; k < res.length; k++) {
      var x = res[k]; if (!x.id) continue;
      var o = order(x.id); if (!o) continue; x.num = o.num; x.t = (o.supplier || '') + (contactOf(o).name ? ' → ' + contactOf(o).name : '');
      if (D.mail && contactOf(o).email) { var m = await chatMail(o); x.ok = !!m.ok; x.sent = !!m.ok; if (!m.ok) x.m = m.message || m.error || 'Письмо не ушло'; }
      else x.ok = true;
    }
    busy = false; await load(true); render();
    cur = {res: res};
    var h = '<div class="pc-sub">' + (D.mail ? 'Письма с почты компании: ответы поставщиков придут в «Чаты», заказ сам получит отметку «Ответили».' : 'Запросы созданы. Отправьте каждый удобным способом — заказ получит отметку «Запрошено».') + '</div>' +
      res.map(function (x) {
        var o = x.id ? order(x.id) : null;
        return '<div class="pc-resrow"><div class="pc-grp-t"><b>' + (x.num ? 'З-' + x.num + ' · ' : '') + E(x.t || '') + '</b>' + (x.m ? '<div class="pc-err">' + E(x.m) + '</div>' : '') + '</div><div class="pc-btns">' +
          (x.sent ? '<span class="pc-st pc-st-done">Отправлено ✓</span>' : o ? ((contactOf(o).email ? '<button class="btn btn-ghost btn-sm" data-pc-rmail="' + o.id + '">Открыть в почте</button>' : '') +
            '<button class="btn btn-ghost btn-sm" data-pc-rcopy="' + o.id + '">Скопировать таблицей</button><button class="btn btn-ghost btn-sm" data-pc-order="' + o.id + '">Открыть заказ</button>') : '') + '</div></div>';
      }).join('') + '<div class="pc-foot"><button class="btn btn-primary" data-pc-close>Готово</button></div>';
    modal('Запросы поставщикам', h);
  }

  /* ── «Пришло» ── */
  function openRecv() {
    if (!cur || !cur.order) return;
    var o = cur.o; cur.recv = true;
    var h = '<div class="pc-sub">Впишите, сколько пришло. Можно частично — остальное будет ждать. Пришедшее попадёт на склад, позиции под сделку — в резерв, менеджеру сделки придёт уведомление.</div>' +
      '<div class="pc-scroll"><table class="pc-items"><thead><tr><th>Позиция</th><th class="ta-r">Заказано</th><th class="ta-r">Пришло сейчас</th></tr></thead><tbody>' +
      o.items.map(function (it, i) {
        var left = Math.max(0, R(N(it.qty) - N(it.got)));
        return '<tr><td><div class="pc-name">' + E(it.n) + '</div><div class="pc-sub">' + (it.deal ? E(dealLabel(it.deal)) : 'на склад') + '</div></td>' +
          '<td class="ta-r">' + R(N(it.qty)) + ' ' + E(it.unit || 'шт.') + (N(it.got) ? '<div class="pc-sub">было ' + R(N(it.got)) + '</div>' : '') + '</td>' +
          '<td class="ta-r">' + (left ? '<input class="pc-in pc-num" data-pc-got="' + i + '" inputmode="decimal" value="' + left + '" aria-label="Пришло: ' + E(it.n) + '">' : '<span class="pc-sub">всё пришло</span>') + '</td></tr>';
      }).join('') + '</tbody></table></div><div id="pcErr" class="pc-err" role="alert"></div>' +
      '<div class="pc-foot"><button class="btn btn-ghost btn-sm" data-pc-back>Назад</button><button class="btn btn-primary" data-pc-recvsave>Принять на склад</button></div>';
    modal('Пришло по заказу З-' + o.num, h);
  }
  async function saveRecv() {
    if (busy || !cur || !cur.recv) return;
    var got = [], bad = '';
    [].forEach.call(document.querySelectorAll('[data-pc-got]'), function (el) {
      var i = +el.getAttribute('data-pc-got'), q = N(el.value), it = cur.o.items[i];
      if (q < 0) bad = 'Количество не может быть меньше нуля';
      else if (q > R(N(it.qty) - N(it.got))) bad = '«' + it.n + '»: пришло больше, чем заказано';
      else if (q > 0) got.push({i: i, qty: q});
    });
    if (bad) { err(bad); return; }
    if (!got.length) { err('Отметьте, сколько пришло'); return; }
    busy = true; var r = await rpc('kp_order_receive', {p_id: +cur.order, p_got: got}); busy = false;
    if (!r.ok) { err(r.message || 'Не получилось'); return; }
    var id = cur.order; close();
    msg(r.status === 'done' ? 'Всё пришло — товар на складе' : 'Принято на склад, остальное ждём');
    await load(true); render();
    if (typeof loadWarehouseFromServer === 'function') loadWarehouseFromServer();   // склад на экране — свежий
    if (id) openOrder(id);
  }

  /* ── карточка сделки ── */
  async function dealBlock(h) {
    var box = document.getElementById('pcDeal'); if (!box) return;
    if (!(h.equipment || []).some(function (e) { return String(e.name || '').trim(); })) { box.remove(); return; }
    await load(true);
    box = document.getElementById('pcDeal'); if (!box) return;
    if (!D) { box.innerHTML = '<div class="dp-fact-h">Склад и закупки</div><div class="fin-muted fin-small">Не удалось загрузить</div>'; return; }
    var L = need(h), miss = L.filter(function (x) { return x.miss > 0; }), canRes = L.filter(function (x) { return x.miss > 0 && x.free > 0 && x.whId; });
    box.innerHTML = '<div class="dp-fact-h">Склад и закупки</div><div class="pc-scroll"><table class="pc-items pc-need"><thead><tr><th>Оборудование</th><th class="ta-r">Нужно</th><th class="ta-r">В резерве</th><th class="ta-r">Едет</th><th class="ta-r">Свободно</th></tr></thead><tbody>' +
      L.map(function (x) {
        return '<tr><td>' + E(x.n) + (x.miss ? '<div class="pc-miss">не хватает ' + x.miss + '</div>' : '<div class="pc-ok">хватает</div>') + '</td><td class="ta-r">' + R(x.need) + '</td><td class="ta-r">' + R(x.res) + '</td><td class="ta-r">' + R(x.way) + '</td><td class="ta-r">' + R(x.free) + '</td></tr>';
      }).join('') + '</tbody></table></div><div class="pc-btns">' +
      (canRecv() && canRes.length ? '<button class="btn btn-ghost btn-sm" data-pc-resdeal="' + E(h.id) + '">Зарезервировать со склада</button>' : '') +
      (canOrder() && miss.length ? '<button class="btn btn-ghost btn-sm" data-pc-orderdeal="' + E(h.id) + '"><svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 1.5h2l1.6 8h8l1.4-5.5H4"/><circle cx="6" cy="13.5" r="1"/><circle cx="12" cy="13.5" r="1"/></svg> Заказать недостающее</button>' : '') + '</div>';
  }
  function dealById(id) { return deals().filter(function (h) { return String(h.id) === String(id); })[0]; }
  async function orderDeal(id) {
    var h = dealById(id); if (!h) return;
    await load(true); if (!D) { msg('Не удалось загрузить закупки', 'error'); return; }
    var L = need(h);
    // свободное на складе сначала резервируем, заказываем остальное
    var items = L.filter(function (x) { return x.miss > 0; }).map(function (x) {
      var q = Math.max(0, R(x.miss - (x.whId ? x.free : 0)));
      return {n: x.n, qty: q, unit: x.unit, price: 0, deal: String(h.num)};
    }).filter(function (x) { return x.qty > 0; });
    if (canRecv() && L.some(function (x) { return x.miss > 0 && x.free > 0 && x.whId; })) await reserveDeal(id, true);
    if (!items.length) { msg('Всё нужное есть на складе — зарезервировано под сделку'); return; }
    openOrder('', {items: items});
  }
  async function reserveDeal(id, quiet) {
    var h = dealById(id); if (!h) return;
    await load(true); if (!D) return;
    var n = 0, fail = '';
    for (var x of need(h)) {
      if (!(x.miss > 0 && x.free > 0 && x.whId)) continue;
      var q = R(x.res + Math.min(x.miss, x.free));
      var r = await rpc('kp_reserve_set', {p_deal: String(h.num), p_wh_id: String(x.whId), p_qty: q});
      if (r.ok) n++; else fail = r.message || 'Не получилось';
    }
    await load(true);
    if (!quiet) msg(fail ? fail : n ? 'Зарезервировано под сделку' : 'Резервировать нечего', fail ? 'error' : 'success');
    var b = document.getElementById('pcDeal'); if (b && h) dealBlock(h);
  }
  async function unres(rid) {
    var r0 = ((D && D.reserves) || []).filter(function (r) { return String(r.id) === String(rid); })[0]; if (!r0) return;
    var r = await rpc('kp_reserve_set', {p_deal: r0.deal, p_wh_id: String(r0.whId), p_qty: 0});
    if (!r.ok) { msg(r.message || 'Не получилось', 'error'); return; }
    msg('Резерв снят'); await load(true); render();
  }
  function wrapDeal() {
    if (typeof window.kpDealBlock !== 'function') return false;
    kpDealBlock('procure', 30, function (h, slot) {
      var rl = role();
      if (!(h && h.num && (rl === 'director' || rl === 'admin' || rl === 'manager'))) return;
      slot.innerHTML = '<div class="dp-fact pc-dp" id="pcDeal"><div class="dp-fact-h">Склад и закупки</div><div class="fin-muted fin-small">Проверяю склад…</div></div>';
      dealBlock(dealById(h.id) || h);
    });
    return true;
  }

  /* ── раздел «Склад»: подменяем отрисовку, чтобы был переключатель ── */
  function wrapWh() {
    if (typeof window.renderWarehousePage !== 'function') return false;
    if (window.renderWarehousePage.__pc) return true;
    var orig = window.renderWarehousePage;
    window.renderWarehousePage = function () { var r = orig.apply(this, arguments); try { render(); } catch (e) {} return r; };
    window.renderWarehousePage.__pc = true;
    return true;
  }

  /* ── склад без затирания: в базу уходит «было → стало», база меняет только своё (kp_wh_merge) ── */
  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function setWh(list) {
    if (!Array.isArray(window._whItems)) { window._whItems = list; return; }
    window._whItems.length = 0; list.forEach(function (w) { window._whItems.push(w); });
  }
  var whChain = Promise.resolve();
  function saveWh() {
    whChain = whChain.then(async function () {
      if (!window.sb || !window.currentKeyId || !Array.isArray(window._whItems)) return;
      var sent = clone(window._whItems), base = window._whBase ? window._whBase : null;
      window._whBase = sent;   // следующее сохранение считает разницу уже от этого
      var res;
      try { res = await sb.rpc('kp_save_warehouse', Object.assign(rpcAuthParams(), {p_items: sent, p_base: base})); } catch (e) { res = {error: e}; }
      if (res.error || (typeof rpcFailed === 'function' && rpcFailed(res)) || !res.data || !res.data.ok) {
        window._whBase = base;
        if (typeof toast === 'function') toast('Склад не сохранён на сервере — изменения пропадут после перезагрузки', 'error');
        return;
      }
      // пока ждали ответ, здесь ничего не меняли — показываем склад из базы (с чужими приходами)
      if (Array.isArray(res.data.items) && JSON.stringify(window._whItems) === JSON.stringify(sent)) {
        setWh(res.data.items); window._whBase = clone(res.data.items);
        if (document.getElementById('wh-stat-count') && typeof renderWarehousePage === 'function') renderWarehousePage();
      }
    });
    return whChain;
  }
  function wrapWhSave() {
    if (typeof window.loadWarehouseFromServer !== 'function') return false;
    if (window.saveWarehouseToServer && window.saveWarehouseToServer.__pc) return true;
    var origLoad = window.loadWarehouseFromServer;
    window.loadWarehouseFromServer = async function () {
      var r = await origLoad.apply(this, arguments);
      if (Array.isArray(window._whItems)) window._whBase = clone(window._whItems);
      return r;
    };
    window.saveWarehouseToServer = saveWh;
    window.saveWarehouseToServer.__pc = true;
    return true;
  }

  /* ── КП: оборудование «Со склада» — те же названия, что на складе ── */
  function salePrice(name) {
    var k = key(name), hit = (window.equipmentItems || []).filter(function (e) { return key(e.name) === k; })[0];
    if (hit) return {price: N(hit.price), unit: hit.unit || 'шт.'};
    try {
      var c = typeof kpCatalogData === 'function' ? kpCatalogData() : null, t = window.kpCatalogEquipmentTitle;
      var e = c && (c.equipment || []).filter(function (it) { return key(t ? t(it) : it.name) === k || key(it.name) === k; })[0];
      if (e) return {price: N(e.price), unit: e.unit || 'шт.'};
      var m = c && (c.materials || []).filter(function (it) { return key(it.name) === k; })[0];
      if (m) return {price: N(m.price), unit: m.unit || 'шт.'};
    } catch (er) {}
    return {price: 0, unit: 'шт.'};
  }
  function whList(q) {
    var k = key(q);
    var list = ((D && D.stock) || []).filter(function (x) { return x.n && (!k || key(x.n).indexOf(k) > -1 || key(x.cat).indexOf(k) > -1); })
      .sort(function (a, b) { return String(a.n).localeCompare(String(b.n), 'ru'); });
    if (!list.length) return '<div class="pc-empty">' + (((D && D.stock) || []).length ? 'Ничего не нашлось' : 'Склад пуст') + '</div>';
    return list.map(function (x) {
      var free = Math.max(0, N(x.q) - reserved(x.id)), sp = salePrice(x.n);
      return '<label class="pc-whrow"><input type="checkbox" data-pc-whpick="' + E(x.id) + '"><span class="pc-whname"><span class="pc-name">' + E(x.n) + '</span><span class="pc-sub">' +
        (x.cat ? E(x.cat) + ' · ' : '') + (free > 0 ? 'свободно ' + R(free) : 'нет на складе — можно заказать') + '</span></span><span class="pc-whp">' + (sp.price ? money(sp.price) : '—') + '</span></label>';
    }).join('');
  }
  async function openFromWh() {
    await load(true);
    if (!D) { msg('Не удалось загрузить склад', 'error'); return; }
    cur = {fromWh: true};
    modal('Оборудование со склада', '<input class="pc-in" id="pcWhQ" placeholder="Поиск по названию" aria-label="Поиск по складу">' +
      '<div class="pc-sub">Название подставится точно как на складе. Цена — из прайса оборудования, если такая позиция там есть.</div>' +
      '<div id="pcWhList" class="pc-whlist">' + whList('') + '</div>' +
      '<div class="pc-foot"><button class="btn btn-primary" data-pc-whadd>Добавить в КП</button></div>');
    var q = document.getElementById('pcWhQ'); if (q) q.focus();
  }
  function addFromWh() {
    var ids = [].map.call(document.querySelectorAll('[data-pc-whpick]:checked'), function (el) { return el.getAttribute('data-pc-whpick'); });
    if (!ids.length) { msg('Отметьте позиции', 'error'); return; }
    ids.forEach(function (id) {
      var x = ((D && D.stock) || []).filter(function (s) { return String(s.id) === String(id); })[0]; if (!x) return;
      var sp = salePrice(x.n);
      if (typeof addEquipmentRow === 'function') addEquipmentRow(x.n, sp.price, 1, sp.unit, false);
    });
    close(); msg('Добавлено позиций: ' + ids.length);
  }
  function whBtn() {
    var b = document.querySelector('button[data-kp-click="addFromEquipmentList()"]');
    if (!b) return false;
    if (!document.querySelector('[data-pc-fromwh]')) b.insertAdjacentHTML('afterend', '<button class="btn btn-ghost btn-sm" data-pc-fromwh><svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 1.5l6 3v7l-6 3-6-3v-7z"/><path d="M2 4.5l6 3 6-3"/><line x1="8" y1="7.5" x2="8" y2="14.5"/></svg> Со склада</button>');
    return true;
  }

  // уведомление «#purchase-<id>»
  window.kpPurchaseGo = async function (h) {
    var m = String(h || '').match(/^#purchase-(\d+)$/); if (!m) return;
    await load(true); if (!D) { msg('Не удалось загрузить закупки', 'error'); return; }
    openOrder(m[1]);
  };
  // выход из программы — забыть данные
  window.kpPurchaseReset = function () { D = null; tab = 'wh'; filt = 'all'; window._whBase = null; close(); };

  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-pc-tab],[data-pc-filt],[data-pc-new],[data-pc-order],[data-pc-close],[data-pc-sup],[data-pc-supsave],[data-pc-supdel],[data-pc-mailsup],[data-pc-ctadd],[data-pc-ctrm],[data-pc-fromwh],[data-pc-whadd],[data-pc-imp],[data-pc-exp],[data-pc-tpl],[data-pc-addrow],[data-pc-rm],[data-pc-save],[data-pc-st],[data-pc-mail],[data-pc-copy],[data-pc-recv],[data-pc-payadd],[data-pc-payrm],[data-pc-paysave],[data-pc-recvsave],[data-pc-back],[data-pc-orderdeal],[data-pc-resdeal],[data-pc-unres],[data-pc-reload],[data-pc-askall],[data-pc-asksend],[data-pc-chatmail],[data-pc-ans],[data-pc-chiprm],[data-pc-rmail],[data-pc-rcopy],[data-rq-mode]');
    if (!t) return;
    var a = function (n) { return t.getAttribute(n); };
    if (t.hasAttribute('data-pc-tab')) { tab = a('data-pc-tab'); if (tab !== 'wh') load(true).then(render); render(); }
    else if (t.hasAttribute('data-pc-filt')) { filt = a('data-pc-filt'); render(); }
    else if (t.hasAttribute('data-pc-reload')) load(true).then(render);
    else if (t.hasAttribute('data-pc-new')) openOrder('');
    else if (t.hasAttribute('data-pc-order')) openOrder(a('data-pc-order'));
    else if (t.hasAttribute('data-pc-close')) close();
    else if (t.hasAttribute('data-pc-payadd')) { var pb = document.getElementById('pcPays'); if (pb) { pb.insertAdjacentHTML('beforeend', payRow({}, !!pb.getAttribute('data-vat'))); pb.lastElementChild.querySelector('[data-pp="amount"]').focus(); } }
    else if (t.hasAttribute('data-pc-payrm')) { var pr0 = t.closest('.pc-pay'); if (pr0) pr0.remove(); }
    else if (t.hasAttribute('data-pc-paysave')) savePays();
    else if (t.hasAttribute('data-pc-sup')) openSup(a('data-pc-sup'));
    else if (t.hasAttribute('data-pc-supsave')) saveSup();
    else if (t.hasAttribute('data-pc-supdel')) delSup(a('data-pc-supdel'));
    else if (t.hasAttribute('data-pc-mailsup')) {
      var pr = a('data-pc-mailsup').split(':'), s = sup(pr[0]), c = s && (s.contacts || [])[+pr[1] || 0];
      if (c && c.email) location.href = 'mailto:' + encodeURIComponent(c.email);
    }
    else if (t.hasAttribute('data-pc-ctadd')) {
      var box = document.getElementById('pcCts'); if (!box) return;
      if (box.children.length >= 20) { err('Не больше 20 менеджеров'); return; }
      box.insertAdjacentHTML('beforeend', ctRow({})); box.lastElementChild.querySelector('input').focus();
    }
    else if (t.hasAttribute('data-pc-fromwh')) openFromWh();
    else if (t.hasAttribute('data-pc-whadd')) addFromWh();
    else if (t.hasAttribute('data-pc-ctrm')) { var row = t.closest('.pc-ctrow'); if (row) row.remove(); }
    else if (t.hasAttribute('data-pc-imp')) { var f = document.getElementById('pcImpFile'); if (f) { f.value = ''; f.click(); } }
    else if (t.hasAttribute('data-pc-exp')) exp();
    else if (t.hasAttribute('data-pc-tpl')) tpl();
    else if (t.hasAttribute('data-pc-addrow')) {
      var tb = document.getElementById('pcItems'); if (!tb) return;
      var n = tb.querySelectorAll('tr[data-pc-i]').length; if (n >= 100) { err('В заказе не больше 100 позиций'); return; }
      tb.insertAdjacentHTML('beforeend', itemRow({n: '', qty: 1, unit: 'шт.', price: 0, deal: ''}, n, true));
    }
    else if (t.hasAttribute('data-pc-rm')) { var tr = t.closest('tr'); if (tr) tr.remove(); liveSum(); }
    else if (t.hasAttribute('data-pc-save')) saveOrder();
    else if (t.hasAttribute('data-pc-st')) setStatus(a('data-pc-st'));
    else if (t.hasAttribute('data-pc-mail')) { if (cur && cur.o) mail(cur.o); }
    else if (t.hasAttribute('data-pc-copy')) { if (cur && cur.o) copy(cur.o); }
    else if (t.hasAttribute('data-pc-recv')) openRecv();
    else if (t.hasAttribute('data-pc-recvsave')) saveRecv();
    else if (t.hasAttribute('data-pc-back')) { if (cur) openOrder(cur.order); }
    else if (t.hasAttribute('data-pc-orderdeal')) orderDeal(a('data-pc-orderdeal'));
    else if (t.hasAttribute('data-pc-resdeal')) reserveDeal(a('data-pc-resdeal'));
    else if (t.hasAttribute('data-pc-unres')) unres(a('data-pc-unres'));
    else if (t.hasAttribute('data-pc-askall')) askAll();
    else if (t.hasAttribute('data-rq-mode')) { if (cur && cur.ask && cur.ask.mode !== a('data-rq-mode')) { cur.ask = askCollect(a('data-rq-mode')); askDraw(); } }
    else if (t.hasAttribute('data-pc-asksend')) askSend();
    else if (t.hasAttribute('data-pc-chatmail')) sendChat();
    else if (t.hasAttribute('data-pc-ans')) setAnswered(a('data-pc-ans') === '1');
    else if (t.hasAttribute('data-pc-chiprm')) { var cp = t.closest('.pc-chip'); if (cp) cp.remove(); }
    else if (t.hasAttribute('data-pc-rmail')) { var ro = order(a('data-pc-rmail')); if (ro) mail(ro); }
    else if (t.hasAttribute('data-pc-rcopy')) { var rc = order(a('data-pc-rcopy')); if (rc) copy(rc); }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.target.matches && e.target.matches('[data-pc-order]')) openOrder(e.target.getAttribute('data-pc-order'));
    if (e.key === 'Escape' && document.getElementById('pcOv')) close();
    if (e.key === 'Enter' && e.target.classList && e.target.classList.contains('pc-bin')) { e.preventDefault(); addChips(e.target); }
    if (e.key === 'Backspace' && e.target.classList && e.target.classList.contains('pc-bin') && !e.target.value) { var pv = e.target.previousElementSibling; if (pv && pv.classList.contains('pc-chip')) pv.remove(); }
  });
  document.addEventListener('input', function (e) {
    if (e.target.closest && e.target.closest('#pcItems')) { liveSum(); err(''); }
    if (e.target && e.target.classList && e.target.classList.contains('pc-bin') && /[,;]/.test(e.target.value)) addChips(e.target);
    if (e.target && e.target.id === 'pcWhQ') { var l = document.getElementById('pcWhList'); if (l) l.innerHTML = whList(e.target.value); }
  });
  document.addEventListener('change', function (e) {
    if (e.target && e.target.id === 'pcImpFile') imp(e.target.files && e.target.files[0]);
    if (e.target && e.target.id === 'pcRemind') saveRemind(e.target.value);
    if (cur && cur.ask && e.target && e.target.hasAttribute) {
      if (e.target.hasAttribute('data-rq-on')) { cur.ask.rows[+e.target.getAttribute('data-rq-on')].on = e.target.checked; askDraw(); }
      else if (e.target.hasAttribute('data-rq-dr')) { cur.ask.drafts[+e.target.getAttribute('data-rq-dr')].on = e.target.checked; askDraw(); }
      else if (e.target.hasAttribute('data-rq-to')) { var rr = cur.ask.rows[+e.target.getAttribute('data-rq-to')], vv = e.target.value.split(':'); rr.sid = vv[0] || ''; rr.ci = +(vv[1] || 0); askDraw(); }
    }
    if (e.target && e.target.id === 'pcSup') { var c = document.getElementById('pcCt'); if (c) c.innerHTML = ctOpts(e.target.value, null); }
  });

  function wrapOut() {
    if (typeof window.doLogout !== 'function') return false;
    if (window.doLogout.__pc) return true;
    var orig = window.doLogout;
    window.doLogout = function () { try { window.kpPurchaseReset(); } catch (e) {} return orig.apply(this, arguments); };
    window.doLogout.__pc = true;
    return true;
  }

  (function hook() { var a = wrapDeal(), b = wrapWh(), c = wrapOut(), d = wrapWhSave(), f = whBtn(); if (!(a && b && c && d && f)) setTimeout(hook, 400); })();
})();
