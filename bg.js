/* Фоны разделов: картинка из ./bg/<имя>.webp (на телефоне <имя>_m.webp).
   Раздел → имя картинки. Разделы без картинки остаются с обычным фоном.
   Новую картинку: положить в bg/ и дописать строку сюда. */
(function () {
  var MAP = {
    dashboard: 'dashboard',
    'new': 'kp', history: 'kp',
    deals: 'deals', kanban: 'deals',
    contacts: 'contacts',
    schedule: 'schedule', tasks: 'tasks', mysalary: 'results', calls: 'calls', chats: 'chats',
    service: 'service', warehouse: 'warehouse', catalog: 'catalog', files: 'files',
    employees: 'employees', settings: 'settings', analytics: 'analytics', about: 'about', learn: 'learn',
    accountant: 'results', master: 'master'
  };
  var VER = '4';
  function set(name) {
    var b = document.body; if (!b) return;
    var img = MAP[name];
    if (!img) { b.removeAttribute('data-bg'); return; }
    b.setAttribute('data-bg', img);
    b.style.setProperty('--kp-bg', 'url("./bg/' + img + '.webp?v=' + VER + '")');
    b.style.setProperty('--kp-bg-m', 'url("./bg/' + img + '_m.webp?v=' + VER + '")');
  }
  function current() {
    var app = document.getElementById('appWrap');
    var p = document.querySelector('.page.active');
    // на экране входа фон не трогаем — там свой
    if (!app || app.style.display === 'none' || !p) { set(''); return; }
    set(p.id.replace(/^page-/, ''));
  }
  function start() {
    current();
    // следим, какой раздел открыт
    var mo = new MutationObserver(function () { current(); });
    document.querySelectorAll('.page').forEach(function (p) {
      mo.observe(p, { attributes: true, attributeFilter: ['class'] });
    });
    var app = document.getElementById('appWrap');
    if (app) mo.observe(app, { attributes: true, attributeFilter: ['style', 'class'] });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
