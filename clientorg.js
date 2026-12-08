/* Клиент в КП: частное лицо / ИП / компания + реквизиты для договора.
   Подсказки по ИНН или названию — через наш приёмник (/party/suggest, DaData; ключ только на сервере).
   Не нашли или сервис молчит — сохраняется то, что вписали руками.
   Данные лежат в сделке: client.kind ('person' | 'ip' | 'org') и client.org {name, inn, kpp, ogrn, addr, post, boss, basis, bank}. */
(function () {
  var API = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? 'http://localhost:8787' : 'https://api.kpmaster.online';
  var FIELDS = ['name', 'inn', 'kpp', 'ogrn', 'addr', 'post', 'boss', 'basis', 'bank'];
  var kind = 'person', items = [], sel = -1, timer = null, reqNo = 0;

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]; }); }
  function val(k) { var el = $('c-org-' + k); return el ? el.value.trim() : ''; }

  // контрольная сумма ИНН (10 цифр — компания, 12 — ИП/физлицо)
  function innOk(v) {
    v = String(v || '');
    var d = v.split('').map(Number);
    function ch(w, n) { var s = 0; for (var i = 0; i < w.length; i++) s += w[i] * d[i]; return (s % 11) % 10 === d[n]; }
    if (/^\d{10}$/.test(v)) return ch([2, 4, 10, 3, 5, 9, 4, 6, 8], 9);
    if (/^\d{12}$/.test(v)) return ch([7, 2, 4, 10, 3, 5, 9, 4, 6, 8], 10) && ch([3, 7, 2, 4, 10, 3, 5, 9, 4, 6, 8], 11);
    return false;
  }

  function build() {
    var card = document.querySelector('#section-client .card');
    var grid = card && card.querySelector('.form-grid');
    if (!grid || $('cKindSeg')) return;
    var seg = document.createElement('div');
    seg.className = 'legal-form-seg';
    seg.id = 'cKindSeg';
    seg.setAttribute('role', 'group');
    seg.setAttribute('aria-label', 'Кто клиент');
    seg.innerHTML = '<button type="button" data-k="person">Частное лицо</button><button type="button" data-k="ip">ИП</button><button type="button" data-k="org">Компания</button>';
    seg.addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) setKind(b.getAttribute('data-k'), true); });
    grid.parentNode.insertBefore(seg, grid);

    var box = document.createElement('div');
    box.id = 'cOrgBox';
    box.className = 'corg-box';
    box.style.display = 'none';
    box.innerHTML =
      '<div class="corg-title">Реквизиты для договора</div>' +
      '<div class="form-grid">' +
      '<div class="field span2 corg-search"><label for="c-org-q">Найти по ИНН или названию</label>' +
        '<input id="c-org-q" type="text" autocomplete="off" maxlength="120" placeholder="7701234567 или «Север-Строй»" role="combobox" aria-expanded="false" aria-controls="cOrgList"/>' +
        '<div class="corg-list" id="cOrgList" role="listbox" hidden></div>' +
        '<div class="corg-hint" id="cOrgHint">Выберите из списка — реквизиты заполнятся сами. Не нашлось — впишите ниже вручную.</div></div>' +
      '<div class="field span2"><label for="c-org-name" id="l-org-name">Название</label><input id="c-org-name" type="text" maxlength="200" placeholder="ООО «Север-Строй»"/></div>' +
      '<div class="field"><label for="c-org-inn">ИНН</label><input id="c-org-inn" type="text" inputmode="numeric" maxlength="12" placeholder="7701234567"/><div class="corg-err" id="cOrgInnErr" hidden>Проверьте ИНН: не сходится контрольная цифра</div></div>' +
      '<div class="field corg-only"><label for="c-org-kpp">КПП</label><input id="c-org-kpp" type="text" inputmode="numeric" maxlength="9" placeholder="770101001"/></div>' +
      '<div class="field"><label for="c-org-ogrn" id="l-org-ogrn">ОГРН</label><input id="c-org-ogrn" type="text" inputmode="numeric" maxlength="15" placeholder="1027700000000"/></div>' +
      '<div class="field span2"><label for="c-org-addr">Юридический адрес</label><input id="c-org-addr" type="text" maxlength="300" placeholder="г. Москва, ул. Примерная, д. 1"/></div>' +
      '<div class="field corg-only"><label for="c-org-post">Должность руководителя</label><input id="c-org-post" type="text" maxlength="100" placeholder="Генеральный директор"/></div>' +
      '<div class="field corg-only"><label for="c-org-boss">ФИО руководителя</label><input id="c-org-boss" type="text" maxlength="100" placeholder="Петров Алексей Сергеевич"/></div>' +
      '<div class="field corg-only"><label for="c-org-basis">Действует на основании</label><input id="c-org-basis" type="text" maxlength="100" list="cOrgBasisList" placeholder="Устава"/>' +
        '<datalist id="cOrgBasisList"><option value="Устава"><option value="доверенности № … от …"></datalist></div>' +
      '<div class="field span2"><label for="c-org-bank">Банковские реквизиты <span class="corg-opt">необязательно</span></label><input id="c-org-bank" type="text" maxlength="300" placeholder="р/с …, банк …, БИК …, к/с …"/></div>' +
      '</div>' +
      '<div class="corg-warn" id="cOrgWarn" hidden></div>';
    grid.parentNode.insertBefore(box, grid.nextSibling);

    var q = $('c-org-q');
    q.addEventListener('input', function () { schedule(q.value, false); });
    q.addEventListener('keydown', keys);
    q.addEventListener('focus', function () { if (items.length) show(true); });
    $('c-org-inn').addEventListener('input', function () {
      var v = this.value.replace(/\D/g, '');
      if (v !== this.value) this.value = v;
      $('cOrgInnErr').hidden = !(v.length === 10 || v.length === 12) || innOk(v);
      // вписали полный ИНН, а названия ещё нет — подтягиваем сами
      if ((v.length === 10 || v.length === 12) && innOk(v) && !val('name')) schedule(v, true);
    });
    ['c-org-kpp', 'c-org-ogrn'].forEach(function (id) { $(id).addEventListener('input', function () { var v = this.value.replace(/\D/g, ''); if (v !== this.value) this.value = v; }); });
    document.addEventListener('pointerdown', function (e) { if (!e.target.closest('.corg-search')) show(false); });
    setKind('person', false);
  }

  function setKind(k, user) {
    kind = (k === 'ip' || k === 'org') ? k : 'person';
    var seg = $('cKindSeg'), box = $('cOrgBox');
    if (!seg) return;
    seg.querySelectorAll('button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-k') === kind); });
    box.style.display = kind === 'person' ? 'none' : '';
    box.classList.toggle('is-ip', kind === 'ip');
    $('l-org-name').textContent = kind === 'ip' ? 'ИП (ФИО предпринимателя)' : 'Название';
    $('c-org-name').placeholder = kind === 'ip' ? 'ИП Иванов Иван Иванович' : 'ООО «Север-Строй»';
    $('l-org-ogrn').textContent = kind === 'ip' ? 'ОГРНИП' : 'ОГРН';
    $('c-org-ogrn').placeholder = kind === 'ip' ? '304770000000000' : '1027700000000';
    $('c-org-inn').placeholder = kind === 'ip' ? '770000000000' : '7701234567';
    var nameLbl = document.querySelector('label[for="c-name"]') || ($('c-name') && $('c-name').parentNode.querySelector('label'));
    if (nameLbl) nameLbl.textContent = kind === 'person' ? 'ФИО *' : 'Контактное лицо *';
    if (user && kind === 'org' && !val('basis')) $('c-org-basis').value = 'Устава';
    if (user && kind !== 'person') setTimeout(function () { if (!val('name')) $('c-org-q').focus(); }, 30);
  }

  function schedule(text, auto) {
    clearTimeout(timer);
    var t = String(text || '').trim();
    if (t.length < 3) { items = []; show(false); hint(''); return; }
    timer = setTimeout(function () { lookup(t, auto); }, auto ? 50 : 350);
  }

  function hint(msg, bad) {
    var h = $('cOrgHint');
    if (!h) return;
    h.textContent = msg || 'Выберите из списка — реквизиты заполнятся сами. Не нашлось — впишите ниже вручную.';
    h.classList.toggle('bad', !!bad);
  }

  async function lookup(t, auto) {
    var my = ++reqNo;
    if (!auto) hint('Ищем…');
    var res = null;
    try {
      var auth = typeof rpcAuthParams === 'function' ? rpcAuthParams() : {};
      var r = await fetch(API + '/party/suggest', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(Object.assign({}, auth, {query: t}))});
      res = await r.json();
    } catch (e) { res = {ok: false, code: 'net'}; }
    if (my !== reqNo) return;   // пришёл ответ на старый запрос
    if (!res || !res.ok) {
      items = []; show(false);
      if (!auto) hint('Поиск сейчас недоступен — заполните поля вручную, всё сохранится.', true);
      return;
    }
    items = res.items || [];
    if (auto) {   // ИНН вписан руками: одно совпадение — заполняем пустые поля, без списка
      if (items.length) fill(items[0], true);
      return;
    }
    sel = -1;
    if (!items.length) { show(false); hint('Ничего не нашлось. Проверьте ИНН или заполните поля вручную — сохранится то, что вписали.', true); return; }
    hint('');
    render(); show(true);
  }

  function render() {
    var list = $('cOrgList');
    list.innerHTML = items.map(function (it, i) {
      var dead = it.status && it.status !== 'ACTIVE';
      return '<div class="corg-item' + (i === sel ? ' on' : '') + '" role="option" data-i="' + i + '">' +
        '<div class="corg-item-n">' + esc(it.name) + (dead ? ' <span class="corg-dead">' + (it.status === 'LIQUIDATING' ? 'ликвидируется' : 'не действует') + '</span>' : '') + '</div>' +
        '<div class="corg-item-s">' + esc([it.inn ? 'ИНН ' + it.inn : '', it.addr].filter(Boolean).join(' · ')) + '</div></div>';
    }).join('');
    list.querySelectorAll('.corg-item').forEach(function (el) {
      el.addEventListener('pointerdown', function (e) { e.preventDefault(); pick(+el.getAttribute('data-i')); });
    });
  }

  function show(on) {
    var list = $('cOrgList'), q = $('c-org-q');
    if (!list) return;
    list.hidden = !(on && items.length);
    q.setAttribute('aria-expanded', list.hidden ? 'false' : 'true');
  }

  function keys(e) {
    var list = $('cOrgList');
    if (list.hidden) return;
    if (e.key === 'ArrowDown') { sel = Math.min(items.length - 1, sel + 1); render(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); render(); e.preventDefault(); }
    else if (e.key === 'Enter') { if (sel >= 0) { pick(sel); e.preventDefault(); } }
    else if (e.key === 'Escape') { show(false); }
  }

  function pick(i) {
    var it = items[i];
    if (!it) return;
    fill(it, false);
    $('c-org-q').value = '';
    items = []; show(false);
    hint('Реквизиты заполнены. Проверьте и при необходимости поправьте.');
  }

  // onlyEmpty — не трогать то, что человек уже вписал сам
  function fill(it, onlyEmpty) {
    if ((it.type === 'ip') !== (kind === 'ip')) setKind(it.type === 'ip' ? 'ip' : 'org', false);
    var map = {name: it.name, inn: it.inn, kpp: it.kpp, ogrn: it.ogrn, addr: it.addr, post: it.post ? cap(it.post) : '', boss: it.type === 'ip' ? '' : it.boss};
    Object.keys(map).forEach(function (k) {
      var el = $('c-org-' + k);
      if (!el || !map[k]) return;
      if (onlyEmpty && el.value.trim()) return;
      el.value = map[k];
    });
    if (kind === 'org' && !val('basis')) $('c-org-basis').value = 'Устава';
    $('cOrgInnErr').hidden = true;
    var w = $('cOrgWarn');
    var dead = it.status && it.status !== 'ACTIVE';
    w.hidden = !dead;
    if (dead) w.textContent = 'Внимание: по данным налоговой эта ' + (it.type === 'ip' ? 'запись ИП' : 'организация') + ' ' + (it.status === 'LIQUIDATING' ? 'в процессе ликвидации' : 'не действует') + '. Уточните реквизиты у клиента.';
  }
  function cap(s) { s = String(s).toLowerCase(); return s.charAt(0).toUpperCase() + s.slice(1); }

  function collect() {
    var o = {};
    FIELDS.forEach(function (k) { var v = val(k); if (v) o[k] = v; });
    return o;
  }

  // заполнить форму из сохранённой сделки (null — очистить)
  window.kpOrgFill = function (client) {
    if (!$('cKindSeg')) build();
    if (!$('cKindSeg')) return;
    var o = (client && client.org) || {};
    FIELDS.forEach(function (k) { var el = $('c-org-' + k); if (el) el.value = o[k] || ''; });
    $('c-org-q').value = '';
    $('cOrgWarn').hidden = true;
    $('cOrgInnErr').hidden = true;
    items = []; show(false); hint('');
    setKind(client && client.kind, false);
  };

  window.resetContractTemplateB2B = function () {
    var el = $('s-contract-body-b2b');
    if (!el) return;
    appConfirm('Вернуть стандартный текст договора для компаний и ИП?', function () {
      el.value = window.KP_DEFAULT_CONTRACT_BODY_B2B || '';
      toast('Стандартный договор для компаний восстановлен', 'success');
    });
  };

  function wrap() {
    var gcd = window.getClientData;
    if (typeof gcd === 'function' && !gcd._org) {
      window.getClientData = function () {
        var c = gcd.apply(this, arguments);
        if (kind !== 'person') { c.kind = kind; c.org = collect(); }
        return c;
      };
      window.getClientData._org = true;
    }
    var vc = window.validateClient;
    if (typeof vc === 'function' && !vc._org) {
      window.validateClient = function () {
        if (kind !== 'person' && !val('name')) {
          toast(kind === 'ip' ? 'Впишите ИП (ФИО предпринимателя) или выберите «Частное лицо»' : 'Впишите название компании или выберите «Частное лицо»', 'error');
          return false;
        }
        return vc.apply(this, arguments);
      };
      window.validateClient._org = true;
    }
    ['loadFromHistory', 'copyFromHistory'].forEach(function (fn) {
      var f = window[fn];
      if (typeof f !== 'function' || f._org) return;
      window[fn] = function (id) {
        var r = f.apply(this, arguments);
        var h = (window.historyData || []).find(function (x) { return x.id === id; });
        if (h) window.kpOrgFill(h.client || null);
        return r;
      };
      window[fn]._org = true;
    });
    // поле настроек: показать стандартный текст, пока своего нет
    var b2b = $('s-contract-body-b2b');
    if (b2b && !b2b.value) b2b.value = (window.settings && settings.contractBodyB2B) || window.KP_DEFAULT_CONTRACT_BODY_B2B || '';
  }

  function start() { build(); wrap(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
