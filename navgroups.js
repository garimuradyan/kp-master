// Меню разделов группами (решение владельца 15.12.2026, макет документы/макет_оформление.html, вкладка 4).
// Видимость разделов по-прежнему решает applyRoleNav (style.display у кнопок); здесь только порядок, заголовки групп и сворачивание.
// Пустая группа (у роли нет её разделов) не показывается; если разделов у роли мало (мастер, склад) — без групп.
// Свёрнутые группы запоминаются в localStorage.kp_nav_closed; группа с открытым разделом всегда раскрыта.
(function () {
  'use strict';
  var GROUPS = [
    ['sales', 'Продажи', ['dashboard', 'new', 'deals', 'kanban', 'history', 'contacts', 'tasks']],
    ['comm', 'Связь с клиентами', ['chats', 'calls']],
    ['work', 'Работы', ['schedule', 'master', 'mysalary', 'service']],
    ['money', 'Деньги', ['accountant', 'analytics']],
    ['stock', 'Склад', ['warehouse', 'catalog']],
    ['company', 'Компания', ['employees', 'files', 'settings', 'learn', 'about', 'admin']]
  ];
  var FEW = 5; // столько разделов и меньше — группы не нужны
  var KEY = 'kp_nav_closed';
  var nav, heads = {}, busy = false;

  function closed() { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } }
  function saveClosed(c) { try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) { } }
  function item(p) { return nav.querySelector('.sidebar-nav-item[data-page="' + p + '"]'); }
  function allowed(el) { return el && el.style.display !== 'none'; }

  function build() {
    nav = document.querySelector('.sidebar-nav');
    if (!nav || nav.dataset.ng) return false;
    nav.dataset.ng = '1';
    var known = {};
    GROUPS.forEach(function (g) {
      var h = document.createElement('button');
      h.type = 'button'; h.className = 'nav-grp'; h.dataset.grp = g[0];
      h.setAttribute('aria-expanded', 'true');
      h.innerHTML = '<span></span><i aria-hidden="true">▾</i>';
      h.firstChild.textContent = g[1];
      nav.appendChild(h); heads[g[0]] = h;
      g[2].forEach(function (p) { known[p] = 1; var el = item(p); if (el) { el.dataset.grp = g[0]; nav.appendChild(el); } });
    });
    // разделы, которых нет в списке групп (новые), — в конец «Компании», чтобы не потерялись
    Array.prototype.slice.call(nav.querySelectorAll('.sidebar-nav-item[data-page]')).forEach(function (el) {
      if (!known[el.getAttribute('data-page')]) { el.dataset.grp = 'company'; nav.appendChild(el); }
    });
    nav.addEventListener('click', function (ev) {
      var h = ev.target.closest && ev.target.closest('.nav-grp');
      if (!h || !nav.contains(h)) return;
      var c = closed(), g = h.dataset.grp;
      if (c[g]) delete c[g]; else c[g] = 1;
      saveClosed(c); update();
    });
    new MutationObserver(function () { if (!busy) update(); }).observe(nav, { subtree: true, attributes: true, attributeFilter: ['style', 'class'] });
    return true;
  }

  function update() {
    if (!nav) return;
    busy = true;
    var items = Array.prototype.slice.call(nav.querySelectorAll('.sidebar-nav-item[data-page]'));
    var vis = items.filter(allowed);
    var flat = vis.length <= FEW, c = closed();
    nav.classList.toggle('nav-flat', flat);
    GROUPS.forEach(function (g) {
      var h = heads[g[0]], mine = vis.filter(function (el) { return el.dataset.grp === g[0]; });
      var hasActive = mine.some(function (el) { return el.classList.contains('active'); });
      var shut = !flat && !!c[g[0]] && !hasActive;
      h.hidden = flat || !mine.length;
      h.setAttribute('aria-expanded', shut ? 'false' : 'true');
      h.classList.toggle('shut', shut);
      items.forEach(function (el) { if (el.dataset.grp === g[0]) el.classList.toggle('ng-shut', shut); });
    });
    busy = false;
  }

  function start() { if (build()) update(); }
  if (document.readyState !== 'loading') start(); else document.addEventListener('DOMContentLoaded', start);
  window.kpNavGroupsUpdate = update;
})();
