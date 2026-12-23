/* Замена устройства сотрудником (migration_77, решение владельца 23.12.2026). LF.
   • Вход: мест нет → окно «Какое устройство заменить?» (kpEmpDeviceBusy, зовёт doEmployeeLogin в app.js и kpDeviceBusy в plan.js).
     5 раз за 30 дней — сам, дальше запрос директору; окно ждёт ответа и входит само.
   • «Сотрудники» → «Устройства» (kpEmpDevices): список, запрос «Разрешить / Отказать», история, «Сбросить все».
   Уведомление ведёт сюда по #empdev-<id сотрудника>. */
(function () {
  'use strict';
  var ICO = {pc: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect class="f" x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/></svg>',
    phone: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect class="f" x="6" y="2" width="12" height="20" rx="2.5"/><path d="M11 18h2"/></svg>'};
  var ID = 'empDevBusy', BID = 'empDevDlg', timer = null;
  function dt(s) {
    var d = new Date(s); if (!s || isNaN(d)) return '';
    return d.toLocaleDateString('ru-RU') + ' в ' + d.toLocaleTimeString('ru-RU', {hour: '2-digit', minute: '2-digit'});
  }
  function row(x, right) {
    return '<div class="pl-row"><span class="pl-ic g-company">' + ICO[x.kind === 'phone' ? 'phone' : 'pc'] + '</span><div class="pl-tx"><b>' + esc(x.name) + '</b>' +
      (x.copied ? '<span>Вход скопировали, поэтому он закрыт</span>' : x.seen ? '<span>Был в CRM ' + esc(dt(x.seen)) + '</span>' : '') + '</div>' + (right ? '<div class="pl-r">' + right + '</div>' : '') + '</div>';
  }
  function fail(ov, t) { var e = ov.querySelector('.acc-err'); e.textContent = t; e.hidden = false; }
  var NONET = 'Нет связи с сервером. Попробуйте ещё раз.';
  async function rpc(fn, a) { var r = null; try { r = await sb.rpc(fn, a); } catch (e) {} return r && !r.error && r.data || null; }

  /* ══ вход: мест нет ══ */
  function busy(r, retry) {
    clearTimeout(timer);
    if (r.asked) { waiting(r.asked, retry); return; }
    var items = r.items || [], left = +r.left || 0;
    var self = function (x) { return left > 0 && !x.copied; };
    var any = items.some(self), ask = items.some(function (x) { return !self(x); });
    var h = '<div class="acc-t">' + (items.length > 1 ? 'Все места заняты' : 'Место занято') + '</div>' +
      '<p class="acc-s">' + (items.length > 1 ? 'Какое устройство заменить на это' : 'Заменить это устройство на новое') + (r.name ? ' (' + esc(r.name) + ')' : '') + '? На старом вход сразу закроется.</p>' +
      items.map(function (x) {
        return row(x, '<button type="button" class="btn ' + (self(x) ? 'btn-primary' : 'btn-ghost') + '" data-ed="' + esc(x.id) + '">' + (self(x) ? 'Заменить' : 'Попросить') + '</button>');
      }).join('') +
      '<p class="acc-s pl-dev-n">' + (any ? 'Осталось замен на 30 дней:\u00a0' + left + '.' : '') +
      (ask ? (any ? ' ' : '') + (left > 0 ? 'Закрытое устройство заменяет директор.' : 'Свои замены на 30 дней кончились, поэтому нужно разрешение директора.') + ' Нажмите «Попросить», ему придёт запрос.' : '') + '</p>' +
      (r.often ? '<p class="acc-note">Окно появляется часто? Возможно, браузер стирает данные сайтов при закрытии. Добавьте ' + esc(location.hostname) + ' в исключения в настройках браузера.</p>' : '') +
      '<div class="acc-err" hidden></div>';
    var ov = window.kpAccDlg(ID, h);
    ov.addEventListener('click', async function (e) {
      var b = e.target.closest('[data-ed]'); if (!b || b.disabled) return;
      var all = ov.querySelectorAll('[data-ed]'); all.forEach(function (x) { x.disabled = true; });
      var d = await rpc('kp_emp_device_swap', {p_token: r.swap, p_device_id: getDeviceId(), p_old: b.getAttribute('data-ed')});
      if (!d || !d.ok) { all.forEach(function (x) { x.disabled = false; }); fail(ov, (d && d.message) || NONET); return; }
      if (d.asked) { waiting(d.asked, retry); return; }
      window.kpAccClose(ID); retry();
    });
  }
  function waiting(id, retry) {
    var ov = window.kpAccDlg(ID, '<div class="acc-t">Запрос отправлен</div><p class="acc-s">Директор получил уведомление. Как только он разрешит, CRM откроется сама. Если закроете окно, просто войдите позже ещё раз.</p>' +
      '<div class="acc-err" hidden></div><div class="acc-acts acc-end"><button type="button" class="btn btn-ghost" data-ed-x>Закрыть</button></div>');
    ov.querySelector('[data-ed-x]').onclick = function () { window.kpAccClose(ID); };
    (function next() {
      timer = setTimeout(async function () {
        if (!ov.isConnected) return;
        var d = await rpc('kp_emp_device_wait', {p_req: id, p_device_id: getDeviceId()});
        if (!ov.isConnected) return;
        if (d && d.ok && d.status !== 'wait') {
          if (d.status === 'deny') { ov.querySelector('.acc-t').textContent = 'Директор отказал'; ov.querySelector('.acc-s').textContent = 'Войдите со своего прежнего устройства или свяжитесь с директором.'; return; }
          window.kpAccClose(ID); retry(); return;
        }
        next();
      }, 5000);
    })();
  }

  /* ══ руководству ══ */
  var ACT = {swap: 'Замена без разрешения', allow: 'Замену разрешили', deny: 'В замене отказали', reset: 'Все устройства сброшены'};
  async function boss(id) {
    var d = await rpc('kp_emp_devices', Object.assign(rpcAuthParams(), {p_employee_id: id}));
    if (!d || !d.ok) { toast((d && d.message) || NONET, 'error'); return; }
    var q = d.req, h = '<div class="acc-t">Устройства</div><p class="acc-s">' + esc(d.name) + ' · занято ' + d.items.length + ' из ' + d.limit + '</p>';
    if (q) h += '<div class="ed-req"><b>Просит заменить устройство</b><span>«' + esc(q.old || 'Устройство') + '» на «' + esc(q.name || 'новое') + '», ' + esc(dt(q.at)) + '</span>' +
      (d.me ? '<span>Свой запрос разрешает директор или другой администратор.</span>' : '<span>Если это не ваш сотрудник, откажите и смените ему пароль.</span>' +
      '<div class="acc-acts"><button type="button" class="btn btn-primary" data-ed-y>Разрешить</button><button type="button" class="btn btn-ghost" data-ed-n>Отказать</button></div>') + '</div>';
    h += d.items.length ? d.items.map(function (x) { return row(x); }).join('') : '<p class="acc-s">Входов ещё не было.</p>';
    h += '<p class="acc-s pl-dev-n">Замен без разрешения на 30 дней осталось: ' + d.left + ' из ' + d.total + '.</p>';
    if (d.log.length) h += '<div class="pl-grp">История</div><div class="ed-log">' + d.log.map(function (x) {
      return '<div><b>' + (ACT[x.a] || '') + '</b><span>' + (x.a === 'reset' ? '' : '«' + esc(x.old || 'Устройство') + '» → «' + esc(x.name || 'новое') + '» · ') + esc(dt(x.at)) + (x.a !== 'swap' && x.who ? ' · ' + esc(x.who) : '') + '</span></div>';
    }).join('') + '</div>';
    h += '<div class="acc-err" hidden></div><div class="acc-acts acc-end">' + (d.items.length && !d.me ? '<button type="button" class="btn btn-ghost" data-ed-r>Сбросить все</button>' : '') + '<button type="button" class="btn btn-ghost" data-ed-x>Закрыть</button></div>';
    var ov = window.kpAccDlg(BID, h);
    ov.addEventListener('click', async function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.hasAttribute('data-ed-x')) { window.kpAccClose(BID); return; }
      if (b.hasAttribute('data-ed-r')) { window.kpAccClose(BID); resetEmpDevices(id); return; }
      var y = b.hasAttribute('data-ed-y'); if (!y && !b.hasAttribute('data-ed-n')) return;
      b.disabled = true;
      var r = await rpc('kp_emp_device_decide', Object.assign(rpcAuthParams(), {p_req: q.id, p_ok: y}));
      if (!r || !r.ok) { b.disabled = false; fail(ov, (r && r.message) || NONET); return; }
      toast(y ? 'Разрешено: сотрудник может войти' : 'Отказано', 'success');
      if (document.getElementById('employeesList')) loadEmployees();
      boss(id);
    });
  }
  function go(h) {
    var m = String(h || '').match(/^#empdev-([0-9a-f-]{36})$/); if (!m) return;
    if (typeof navTo === 'function') navTo('employees');
    boss(m[1]);
  }
  function hash() {
    if (!/^#empdev-/.test(location.hash)) return;
    var h = location.hash, n = 0; history.replaceState(null, '', location.pathname + location.search);
    (function wait() { if (window.currentKeyId && document.body.dataset.crmRole) { go(h); return; } if (++n < 150) setTimeout(wait, 400); })();
  }
  hash(); window.addEventListener('hashchange', hash);
  window.kpEmpDeviceBusy = busy; window.kpEmpDevices = boss; window.kpEmpDevGo = go;
})();
