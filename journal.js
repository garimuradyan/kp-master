/* Климат-журнал (migration_38). Отраслевой журнал для климатических компаний — не уведомления.
   • Страница до входа: блок «Свежее в Климат-журнале» (3 статьи) перед «Связаться».
   • После входа: раздел «Журнал» в меню для всех ролей — список, рубрики, чтение внутри программы.
   • Кабинет владельца сервиса (Админ): карточка «Климат-журнал» — статьи, редактор, обложка, публикация.
   Публичные страницы kpmaster.online/journal/… собирает сервер-приёмник (/journal/sync) и кладёт в GitHub.
   Картинки сжимаются здесь в webp и уходят на сервер (/journal/upload) → хранилище Supabase. */
(function () {
  'use strict';
  var LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  var API = LOCAL ? 'http://localhost:8787' : 'https://api.kpmaster.online';
  var PAGE = 20;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]; }); }
  function toastMsg(t, k) { if (typeof toast === 'function') toast(t, k || 'success'); }
  var MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  function dateRu(s) { var d = new Date(s); return isNaN(d) ? '' : d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear(); }
  function mins(n) { return (Number(n) || 1) + ' мин'; }
  function pubUrl(slug) { return LOCAL ? API + '/journal/page/' + slug : '/journal/' + slug + '/'; }
  function homeUrl() { return LOCAL ? API + '/journal/index' : '/journal/'; }
  function isAdmin() { return !!(window.currentKeyData && currentKeyData.is_admin && !window.currentEmployeeData); }
  function auth() { return typeof rpcAuthParams === 'function' ? rpcAuthParams() : {}; }
  async function rpc(fn, args) { if (!window.sb) return {ok: false, message: 'Нет связи'}; var r = await sb.rpc(fn, args || {}); return r && !r.error && r.data ? r.data : {ok: false, message: (r && r.error && r.error.message) || 'Ошибка'}; }
  async function api(path, body) {
    try {
      var r = await fetch(API + path, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(Object.assign(auth(), body || {}))});
      return await r.json();
    } catch (e) { return {ok: false, message: 'Сервер не отвечает'}; }
  }

  /* ── текст статьи: только разрешённые теги (то же правило, что на сервере) ── */
  var ALLOW = {P: 1, H2: 1, H3: 1, STRONG: 1, EM: 1, U: 1, S: 1, UL: 1, OL: 1, LI: 1, A: 1, BLOCKQUOTE: 1, IMG: 1, FIGURE: 1, FIGCAPTION: 1, BR: 1, HR: 1};
  var MAPT = {B: 'STRONG', I: 'EM', H1: 'H2', H4: 'H3', H5: 'H3', H6: 'H3', DIV: 'P'};
  var DROP = {SCRIPT: 1, STYLE: 1, IFRAME: 1, OBJECT: 1, EMBED: 1, SVG: 1, MATH: 1, TEMPLATE: 1, NOSCRIPT: 1, FORM: 1, TEXTAREA: 1, SELECT: 1, INPUT: 1, BUTTON: 1, LINK: 1, META: 1};
  function clean(html) {
    var doc = new DOMParser().parseFromString('<body>' + (html || '') + '</body>', 'text/html');
    function walk(node, out) {
      Array.prototype.forEach.call(node.childNodes, function (n) {
        if (n.nodeType === 3) { out.appendChild(document.createTextNode(n.nodeValue)); return; }
        if (n.nodeType !== 1 || DROP[n.tagName]) return;
        var t = MAPT[n.tagName] || n.tagName;
        if (!ALLOW[t]) { walk(n, out); return; }
        var el = document.createElement(t);
        if (t === 'A') {
          var h = (n.getAttribute('href') || '').trim();
          if (/^(https?:\/\/|mailto:|\/|#)/i.test(h)) el.setAttribute('href', h);
        }
        if (t === 'IMG') {
          var s = (n.getAttribute('src') || '').trim();
          if (!/^https:\/\//i.test(s)) return;
          el.setAttribute('src', s); el.setAttribute('alt', n.getAttribute('alt') || '');
        }
        walk(n, el);
        out.appendChild(el);
      });
    }
    var box = document.createElement('div');
    walk(doc.body, box);
    // текст прямо в корне — в абзацы
    var res = document.createElement('div'), p = null;
    Array.prototype.slice.call(box.childNodes).forEach(function (n) {
      var inline = n.nodeType === 3 || /^(STRONG|EM|U|S|A|BR)$/.test(n.tagName);
      if (inline) { if (n.nodeType === 3 && !n.nodeValue.trim() && !p) return; if (!p) { p = document.createElement('p'); res.appendChild(p); } p.appendChild(n); }
      else { p = null; res.appendChild(n); }
    });
    return res.innerHTML.replace(/<p>(\s|&nbsp;|<br>)*<\/p>/g, '').trim();
  }

  /* ── картинка: уменьшить и сжать в webp ── */
  function shrink(file, maxW) {
    return new Promise(function (ok, bad) {
      var img = new Image(), u = URL.createObjectURL(file);
      img.onload = function () {
        URL.revokeObjectURL(u);
        var w = img.naturalWidth, h = img.naturalHeight, k = Math.min(1, maxW / w);
        var c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        c.toBlob(function (b) {
          if (b && b.type === 'image/webp') return ok(b);
          c.toBlob(function (j) { j ? ok(j) : bad(new Error('Не удалось сжать')); }, 'image/jpeg', 0.85);
        }, 'image/webp', 0.82);
      };
      img.onerror = function () { URL.revokeObjectURL(u); bad(new Error('Это не картинка')); };
      img.src = u;
    });
  }
  async function upload(file, maxW) {
    var b = await shrink(file, maxW);
    var data = await new Promise(function (ok) { var fr = new FileReader(); fr.onload = function () { ok(String(fr.result).split(',')[1]); }; fr.readAsDataURL(b); });
    var r = await api('/journal/upload', {data: data, type: b.type});
    if (!r || !r.ok) throw new Error((r && r.message) || 'Не удалось загрузить');
    return r.url;
  }

  /* ── адрес статьи из заголовка ── */
  var TR = {а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya'};
  function slugify(s) {
    s = String(s || '').toLowerCase().split('').map(function (c) { return TR[c] != null ? TR[c] : c; }).join('');
    s = s.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    if (s.length > 70) s = s.slice(0, 70).replace(/-[^-]*$/, '');
    return s;
  }

  // без обложки — без картинки (в списке кабинета — пустой серый квадрат для ровного ряда)
  function cover(p, cls) {
    if (p.cover) return '<div class="jr-ph ' + (cls || '') + '"><img src="' + esc(p.cover) + '" alt="" loading="lazy"></div>';
    return cls === 'jr-ph-sm' ? '<div class="jr-ph jr-ph-sm"></div>' : '';
  }
  function rub(p) { return '<span class="jr-rub" data-c="' + esc(p.rubric_color || 'grey') + '">' + esc(p.rubric_name || '') + '</span>'; }
  function metaLine(p) { return dateRu(p.published_at) + ' · ' + mins(p.minutes) + ' чтения' + (p.partner ? ' · Партнёрский материал' : ''); }

  /* ════════ Страница до входа: блок с 3 статьями ════════ */
  async function landing() {
    var wrap = document.getElementById('publicAboutWrap');
    if (!wrap || document.getElementById('lp-journal')) return;
    var r = await rpc('kp_journal_list', {p_rubric: null, p_limit: 3, p_offset: 0});
    if (!r.ok || !r.items || !r.items.length || document.getElementById('lp-journal')) return;
    var sec = document.createElement('section');
    sec.className = 'lp-section lp-journal'; sec.id = 'lp-journal';
    sec.innerHTML = '<div class="lp-jr-head"><h2 class="lp-section-title">Климат-журнал: новые публикации</h2>' +
      '<a class="lp-jr-all" href="' + homeUrl() + '">Все публикации →</a></div><div class="lp-jr-list">' +
      r.items.map(function (p) {
        return '<a class="lp-jr-item' + (p.cover ? '' : ' noimg') + '" href="' + pubUrl(p.slug) + '">' + cover(p) + '<div class="lp-jr-txt">' + rub(p) +
          '<b>' + esc(p.title) + '</b><span class="jr-meta">' + metaLine(p) + '</span></div></a>';
      }).join('') + '</div>';
    var before = wrap.querySelector('.lp-contact');
    if (before) before.parentNode.insertBefore(sec, before); else (wrap.querySelector('.lp-page') || wrap).appendChild(sec);
  }

  /* ── свежая статья: один запрос на страницу ── */
  var latestP = null;
  function latest() {
    if (!latestP) latestP = rpc('kp_journal_list', {p_rubric: null, p_limit: 1, p_offset: 0}).then(function (r) { return r.ok && r.items && r.items[0] || null; });
    return latestP;
  }

  /* ════════ Экран входа: карточка свежей статьи рядом с окном входа ════════ */
  async function authCard() {
    var wrap = document.getElementById('authWrap');
    if (!wrap || document.getElementById('jrAuthCard')) return;
    var p = await latest();
    if (!p || document.getElementById('jrAuthCard')) return;
    var a = document.createElement('aside');
    a.className = 'jr-auth-card'; a.id = 'jrAuthCard';
    a.innerHTML = '<div class="jr-auth-k">Климат-журнал · новое</div>' +
      '<a class="jr-auth-main" href="' + pubUrl(p.slug) + '">' + cover(p) + rub(p) + '<b>' + esc(p.title) + '</b>' +
      (p.excerpt ? '<span class="jr-auth-ex">' + esc(p.excerpt) + '</span>' : '') + '<span class="jr-meta">' + metaLine(p) + '</span>' +
      '<span class="jr-auth-go">Читать статью →</span></a>' +
      '<a class="jr-auth-all" href="' + homeUrl() + '">Все публикации журнала</a>';
    wrap.classList.add('has-jr');
    wrap.appendChild(a);
  }

  /* ════════ «Главная»: строка о новой статье (✕ — скрыть до следующей) ════════ */
  var SEEN = 'kp_jr_seen';
  function seen() { try { return localStorage.getItem(SEEN) || ''; } catch (e) { return ''; } }
  async function dashNote() {
    var page = document.getElementById('page-dashboard');
    if (!page || !page.classList.contains('active')) return;
    var p = await latest();
    var old = document.getElementById('jrDashNote');
    if (!p || seen() === p.slug) { if (old) old.remove(); return; }
    if (old) return;
    var d = document.createElement('div');
    d.className = 'jr-dash-note'; d.id = 'jrDashNote';
    d.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 22h14a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2"/><path d="M18 14h-8M15 18h-5M10 6h8v4h-8z"/></svg>' +
      '<span class="jr-dash-t">Новое в Климат-журнале: <b>' + esc(p.title) + '</b></span>' +
      '<button class="jr-dash-go" type="button">Читать →</button>' +
      '<button class="jr-dash-x" type="button" title="Скрыть" aria-label="Скрыть">✕</button>';
    d.querySelector('.jr-dash-go').onclick = function () {
      try { localStorage.setItem(SEEN, p.slug); } catch (e) {}
      d.remove();
      if (typeof navTo === 'function') navTo('journal');
      setTimeout(function () { read(p.slug); }, 80);
    };
    d.querySelector('.jr-dash-x').onclick = function () { try { localStorage.setItem(SEEN, p.slug); } catch (e) {} d.remove(); };
    var head = page.querySelector('.page-header');
    if (head && head.nextSibling) page.insertBefore(d, head.nextSibling); else page.insertBefore(d, page.firstChild);
  }

  /* ════════ Раздел «Журнал» в программе ════════ */
  // журнал открыт всем ролям (сразу, до входа — applyRoleNav смотрит эти списки)
  try {
    if (window.KP_ALL_PAGES && KP_ALL_PAGES.indexOf('journal') < 0) KP_ALL_PAGES.push('journal');
    if (window._crmRoleMap) Object.keys(_crmRoleMap).forEach(function (k) { var l = _crmRoleMap[k]; if (l !== KP_ALL_PAGES && l.indexOf('journal') < 0) l.push('journal'); });
  } catch (e) {}
  var st = {rubric: '', items: [], rubrics: [], total: 0, loading: false, reading: null};
  function mountPage() {
    if (document.getElementById('page-journal')) return;
    var ref = document.getElementById('page-about');
    if (!ref) return;
    var pg = document.createElement('div');
    pg.className = 'page'; pg.id = 'page-journal';
    pg.innerHTML = '<div class="page-header"><div class="page-header-title"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 22h14a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2"/><path d="M18 14h-8M15 18h-5M10 6h8v4h-8z"/></svg>Климат-журнал</div>' +
      '<div class="page-header-sub">Отраслевое издание: рынок, нормативы, монтаж и управление компанией</div></div><div id="jrRoot"></div>';
    ref.parentNode.insertBefore(pg, ref);
    // пункт меню — перед «О сервисе»
    var about = document.querySelector('.sidebar-nav-item[data-page="about"]');
    if (about && !document.querySelector('.sidebar-nav-item[data-page="journal"]')) {
      var b = document.createElement('button');
      b.className = 'sidebar-nav-item'; b.setAttribute('data-page', 'journal');
      b.setAttribute('data-kp-click', "navTo('journal')");
      b.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 22h14a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2"/><path d="M18 14h-8M15 18h-5M10 6h8v4h-8z"/></svg>Журнал';
      about.parentNode.insertBefore(b, about);
    }
    new MutationObserver(function () { if (pg.classList.contains('active')) openPage(); }).observe(pg, {attributes: true, attributeFilter: ['class']});
  }
  var lastOpen = 0;
  function openPage() {
    if (Date.now() - lastOpen < 400) return;
    lastOpen = Date.now();
    st.reading = null;
    if (!st.items.length) load(true); else renderList();
  }
  async function load(reset) {
    if (st.loading) return;
    st.loading = true;
    if (reset) { st.items = []; renderList(); }
    var r = await rpc('kp_journal_list', {p_rubric: st.rubric || null, p_limit: PAGE, p_offset: reset ? 0 : st.items.length});
    st.loading = false;
    if (!r.ok) { var root = document.getElementById('jrRoot'); if (root) root.innerHTML = '<div class="jr-empty">Журнал сейчас не загрузился. Попробуйте позже.</div>'; return; }
    st.rubrics = r.rubrics || []; st.total = r.total || 0;
    st.items = (reset ? [] : st.items).concat(r.items || []);
    renderList();
  }
  function renderList() {
    var root = document.getElementById('jrRoot');
    if (!root) return;
    if (st.reading) return;
    var h = '<div class="jr-chips"><button class="jr-chip' + (!st.rubric ? ' on' : '') + '" data-jr-rub="">Все</button>' +
      st.rubrics.map(function (r) { return '<button class="jr-chip' + (st.rubric === r.code ? ' on' : '') + '" data-jr-rub="' + esc(r.code) + '">' + esc(r.name) + '</button>'; }).join('') + '</div>';
    if (st.loading && !st.items.length) h += '<div class="jr-empty">Загружаю…</div>';
    else if (!st.items.length) h += '<div class="jr-empty">' + (st.rubric ? 'В этой рубрике пока нет статей.' : 'Публикации появятся в ближайшее время.') + '</div>';
    else {
      var lead = st.items[0];
      h += '<button class="jr-lead' + (lead.cover ? '' : ' noimg') + '" data-jr-open="' + esc(lead.slug) + '">' + cover(lead) + '<div class="jr-lead-txt">' + rub(lead) +
        '<h2>' + esc(lead.title) + '</h2>' + (lead.excerpt ? '<p>' + esc(lead.excerpt) + '</p>' : '') + '<span class="jr-meta">' + metaLine(lead) + '</span></div></button>';
      h += '<div class="jr-grid">' + st.items.slice(1).map(function (p) {
        return '<button class="jr-card' + (p.cover ? '' : ' noimg') + '" data-jr-open="' + esc(p.slug) + '">' + cover(p) + rub(p) +
          '<b>' + esc(p.title) + '</b>' + (p.excerpt ? '<span class="jr-ex">' + esc(p.excerpt) + '</span>' : '') + '<span class="jr-meta">' + metaLine(p) + '</span></button>';
      }).join('') + '</div>';
      if (st.items.length < st.total) h += '<div class="jr-more"><button class="btn btn-secondary" data-jr-more>' + (st.loading ? 'Загружаю…' : 'Показать ещё') + '</button></div>';
    }
    root.innerHTML = h;
  }
  async function read(slug) {
    var root = document.getElementById('jrRoot');
    if (!root) return;
    st.reading = slug;
    root.innerHTML = '<div class="jr-empty">Загружаю…</div>';
    var r = await rpc('kp_journal_get', {p_slug: slug});
    if (st.reading !== slug) return;
    if (!r.ok) { root.innerHTML = '<div class="jr-empty">Статья не найдена. <button class="btn btn-secondary btn-sm" data-jr-back>К списку</button></div>'; return; }
    var p = r.post;
    root.innerHTML = '<article class="jr-art"><button class="jr-back" data-jr-back>← Все статьи</button>' +
      (p.partner ? '<span class="jr-partner">Партнёрский материал · ' + esc(p.partner) + '</span>' : '') +
      rub(p) + '<h1>' + esc(p.title) + '</h1>' +
      (p.excerpt ? '<p class="jr-lede">' + esc(p.excerpt) + '</p>' : '') +
      '<div class="jr-meta jr-art-meta"><span>' + dateRu(p.published_at) + '</span><span>' + mins(p.minutes) + ' чтения</span></div>' +
      (p.cover ? '<figure class="jr-cover"><img src="' + esc(p.cover) + '" alt=""></figure>' : '') +
      '<div class="jr-body">' + clean(p.body) + '</div>' +
      '<div class="jr-share"><a class="btn btn-secondary btn-sm" href="' + pubUrl(p.slug) + '" target="_blank" rel="noopener">Открыть на сайте</a>' +
      '<button class="btn btn-secondary btn-sm" data-jr-copy="' + esc(p.slug) + '">Скопировать ссылку</button></div></article>';
    root.querySelectorAll('.jr-body a[href^="http"]').forEach(function (a) { a.target = '_blank'; a.rel = 'noopener'; });
    try { window.scrollTo(0, 0); } catch (e) {}
    rpc('kp_journal_view', {p_slug: slug});
  }
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-jr-rub],[data-jr-open],[data-jr-more],[data-jr-back],[data-jr-copy]');
    if (!t || !document.getElementById('jrRoot') || !document.getElementById('jrRoot').contains(t)) return;
    if (t.hasAttribute('data-jr-rub')) { st.rubric = t.getAttribute('data-jr-rub'); load(true); }
    else if (t.hasAttribute('data-jr-open')) read(t.getAttribute('data-jr-open'));
    else if (t.hasAttribute('data-jr-more')) load(false);
    else if (t.hasAttribute('data-jr-back')) { st.reading = null; renderList(); }
    else if (t.hasAttribute('data-jr-copy')) {
      var u = 'https://kpmaster.online/journal/' + t.getAttribute('data-jr-copy') + '/';
      try { navigator.clipboard.writeText(u).then(function () { toastMsg('Ссылка скопирована'); }); } catch (x) { window.prompt('Ссылка на статью', u); }
    }
  });

  /* ════════ Кабинет владельца сервиса: редактор ════════ */
  var adm = {items: [], rubrics: [], loaded: false};
  function mountAdmin() {
    if (!isAdmin()) return;
    var page = document.getElementById('page-admin');
    if (!page || document.getElementById('adminJournalCard')) return;
    var card = document.createElement('div');
    card.className = 'card'; card.id = 'adminJournalCard';
    card.innerHTML = '<div class="card-title jr-adm-title"><span>Климат-журнал</span><span class="jr-adm-btns"><button class="btn btn-secondary btn-sm" id="jrRubs">Рубрики</button><button class="btn btn-primary btn-sm" id="jrNew">Новая статья</button></span></div>' +
      '<div class="jr-adm-sub">Статьи видят все: на странице до входа, в разделе «Журнал» и на <a href="' + homeUrl() + '" target="_blank" rel="noopener">kpmaster.online/journal</a>.</div>' +
      '<div id="jrAdmList"><div class="jr-empty">Загружаю…</div></div>';
    var news = document.getElementById('adminNewsCard');
    if (news && news.parentNode === page) page.insertBefore(card, news.nextSibling); else page.appendChild(card);
    card.querySelector('#jrNew').onclick = function () { edit(null); };
    card.querySelector('#jrRubs').onclick = function () { rubrics(); };
    admLoad();
  }
  async function admLoad() {
    var r = await rpc('kp_admin_journal_list', auth());
    var box = document.getElementById('jrAdmList');
    if (!box) return;
    if (!r.ok) { box.innerHTML = '<div class="jr-empty">' + esc(r.message || 'Ошибка') + '</div>'; return; }
    adm.items = r.items || []; adm.rubrics = r.rubrics || []; adm.loaded = true;
    if (!adm.items.length) { box.innerHTML = '<div class="jr-empty">Статей пока нет. Нажмите «Новая статья».</div>'; return; }
    box.innerHTML = '<div class="jr-adm-list">' + adm.items.map(function (p) {
      return '<button class="jr-adm-row" data-jr-edit="' + p.id + '">' + cover(p, 'jr-ph-sm') + '<span class="jr-adm-main"><b>' + esc(p.title) + '</b>' +
        '<span class="jr-meta">' + esc(p.rubric_name || '') + ' · ' + (p.status === 'published' ? dateRu(p.published_at) + ' · ' + (p.views || 0) + ' просм.' : 'изменён ' + dateRu(p.updated_at)) + '</span></span>' +
        '<span class="jr-st ' + (p.status === 'published' ? 'on' : '') + '">' + (p.status === 'published' ? 'Опубликовано' : 'Черновик') + '</span></button>';
    }).join('') + '</div>';
    box.querySelectorAll('[data-jr-edit]').forEach(function (b) { b.onclick = function () { edit(Number(b.getAttribute('data-jr-edit'))); }; });
  }

  /* ── Рубрики: добавить, переименовать, цвет, порядок, скрыть ── */
  var COLORS = [['blue', 'Синий'], ['violet', 'Фиолетовый'], ['orange', 'Оранжевый'], ['green', 'Зелёный'], ['cyan', 'Бирюзовый'], ['red', 'Красный'], ['grey', 'Серый']];
  async function rubrics() {
    if (!adm.loaded) await admLoad();
    var list = adm.rubrics.map(function (r) { return {code: r.code, name: r.name, color: r.color || 'grey', hidden: !!r.hidden, posts: r.posts || 0}; });
    var ov = document.createElement('div');
    ov.className = 'jr-rm-ov'; ov.id = 'jrRm';
    document.body.appendChild(ov);
    function row(r, i) {
      return '<div class="jr-rm-row' + (r.hidden ? ' off' : '') + '">' +
        '<span class="jr-rm-move"><button type="button" class="btn btn-secondary btn-sm" data-up="' + i + '" title="Выше"' + (i ? '' : ' disabled') + '>↑</button>' +
        '<button type="button" class="btn btn-secondary btn-sm" data-down="' + i + '" title="Ниже"' + (i < list.length - 1 ? '' : ' disabled') + '>↓</button></span>' +
        '<input class="jr-rm-name" data-name="' + i + '" maxlength="40" value="' + esc(r.name) + '" placeholder="Название рубрики">' +
        '<span class="jr-rm-colors">' + COLORS.map(function (c) { return '<button type="button" class="jr-rm-dot' + (r.color === c[0] ? ' on' : '') + '" data-c="' + c[0] + '" data-color="' + i + '" title="' + c[1] + '"></button>'; }).join('') + '</span>' +
        '<label class="ch-check jr-rm-hide"><input type="checkbox" data-hide="' + i + '"' + (r.hidden ? ' checked' : '') + '> Скрыть</label>' +
        '<span class="jr-rm-cnt">' + (r.posts ? r.posts + ' ст.' : '') + '</span>' +
        '<button type="button" class="btn btn-secondary btn-sm jr-rm-del" data-del="' + i + '" title="' + (r.posts ? 'В рубрике есть статьи — её можно только скрыть' : 'Удалить') + '"' + (r.posts ? ' disabled' : '') + '>✕</button></div>';
    }
    function draw() {
      ov.innerHTML = '<div class="jr-rm"><div class="jr-rm-head"><b>Рубрики журнала</b><button type="button" class="btn btn-secondary btn-sm" data-x>Закрыть</button></div>' +
        '<div class="jr-rm-sub">Порядок здесь — порядок на сайте. Рубрику со статьями удалить нельзя — только скрыть: её статьи останутся на сайте, но рубрики не будет в списке.</div>' +
        '<div class="jr-rm-list">' + list.map(row).join('') + '</div>' +
        '<div class="jr-rm-foot"><button type="button" class="btn btn-secondary btn-sm" data-add>+ Добавить рубрику</button><button type="button" class="btn btn-primary btn-sm" data-save>Сохранить</button></div></div>';
    }
    draw();
    ov.addEventListener('input', function (e) { var i = e.target.getAttribute('data-name'); if (i != null) list[i].name = e.target.value; });
    ov.addEventListener('change', function (e) { var i = e.target.getAttribute('data-hide'); if (i != null) { list[i].hidden = e.target.checked; draw(); } });
    ov.addEventListener('click', async function (e) {
      var t = e.target.closest('button'); if (!t) { if (e.target === ov) ov.remove(); return; }
      var a;
      if (t.hasAttribute('data-x')) { ov.remove(); return; }
      if ((a = t.getAttribute('data-up')) != null) { a = +a; list.splice(a - 1, 0, list.splice(a, 1)[0]); draw(); return; }
      if ((a = t.getAttribute('data-down')) != null) { a = +a; list.splice(a + 1, 0, list.splice(a, 1)[0]); draw(); return; }
      if ((a = t.getAttribute('data-color')) != null) { list[a].color = t.getAttribute('data-c'); draw(); return; }
      if ((a = t.getAttribute('data-del')) != null) { list.splice(+a, 1); draw(); return; }
      if (t.hasAttribute('data-add')) { list.push({code: '', name: '', color: 'grey', hidden: false, posts: 0}); draw(); var ins = ov.querySelectorAll('.jr-rm-name'); ins[ins.length - 1].focus(); return; }
      if (t.hasAttribute('data-save')) {
        t.disabled = true;
        var r = await rpc('kp_admin_journal_rubrics_save', Object.assign(auth(), {p_items: list.map(function (x) { return {code: x.code, name: x.name.trim(), color: x.color, hidden: x.hidden}; })}));
        t.disabled = false;
        if (!r.ok) { toastMsg(r.message || 'Ошибка', 'error'); return; }
        ov.remove(); st.items = []; await admLoad();
        await sync('Рубрики сохранены');
      }
    });
  }

  var ed = null; // {id, status, slugTouched, cover}
  async function edit(id) {
    var p = {title: '', slug: '', excerpt: '', body: '', cover: '', rubric: (adm.rubrics.filter(function (r) { return !r.hidden; })[0] || adm.rubrics[0] || {}).code || '', partner: '', status: 'draft'};
    if (id) {
      var r = await rpc('kp_admin_journal_get', Object.assign(auth(), {p_id: id}));
      if (!r.ok) { toastMsg(r.message || 'Ошибка', 'error'); return; }
      p = r.post;
    }
    ed = {id: id || null, status: p.status || 'draft', slugTouched: !!id, cover: p.cover || ''};
    var ov = document.createElement('div');
    ov.className = 'jr-ed-ov'; ov.id = 'jrEd';
    ov.innerHTML = '<div class="jr-ed" role="dialog" aria-label="Статья Климат-журнала">' +
      '<div class="jr-ed-bar"><button class="btn btn-secondary btn-sm" data-ed="close">← Закрыть</button><span class="jr-st ' + (ed.status === 'published' ? 'on' : '') + '" id="jrEdSt">' + (ed.status === 'published' ? 'Опубликовано' : 'Черновик') + '</span>' +
      '<span class="jr-ed-sp"></span>' +
      (id ? '<button class="btn btn-secondary btn-sm jr-danger" data-ed="del">Удалить</button>' : '') +
      '<button class="btn btn-secondary btn-sm" data-ed="preview">Предпросмотр</button>' +
      '<button class="btn btn-secondary btn-sm" data-ed="save">' + (ed.status === 'published' ? 'Снять с публикации' : 'Сохранить черновик') + '</button>' +
      '<button class="btn btn-primary btn-sm" data-ed="publish">' + (ed.status === 'published' ? 'Сохранить и обновить' : 'Опубликовать') + '</button></div>' +
      '<div class="jr-ed-scroll"><div class="jr-ed-paper">' +
      '<textarea class="jr-ed-title" id="jrTitle" rows="1" maxlength="200" placeholder="Заголовок статьи">' + esc(p.title) + '</textarea>' +
      '<textarea class="jr-ed-ex" id="jrEx" rows="2" maxlength="400" placeholder="Коротко, о чём статья (видно в карточке и в поиске)">' + esc(p.excerpt) + '</textarea>' +
      '<div class="jr-ed-cover" id="jrCoverBox"></div>' +
      '<div class="jr-tools" id="jrTools">' +
      '<button type="button" data-cmd="h2" title="Подзаголовок">Подзаголовок</button><button type="button" data-cmd="h3" title="Малый подзаголовок">Малый</button><button type="button" data-cmd="p" title="Обычный текст">Текст</button>' +
      '<i></i><button type="button" data-cmd="bold" title="Жирный"><b>Ж</b></button><button type="button" data-cmd="italic" title="Курсив"><em>К</em></button>' +
      '<i></i><button type="button" data-cmd="ul" title="Список">• Список</button><button type="button" data-cmd="ol" title="Нумерованный список">1. Список</button><button type="button" data-cmd="quote" title="Цитата">« Цитата</button>' +
      '<i></i><button type="button" data-cmd="link" title="Ссылка">Ссылка</button><button type="button" data-cmd="img" title="Фото в текст">Фото</button><button type="button" data-cmd="hr" title="Разделитель">—</button></div>' +
      '<div class="jr-ed-body jr-body" id="jrBody" contenteditable="true" data-ph="Текст статьи. Выделите слово — и нажмите кнопку сверху."></div>' +
      '</div>' +
      '<aside class="jr-ed-side">' +
      '<label class="jr-f"><span>Рубрика</span><select id="jrRub">' + adm.rubrics.filter(function (r) { return !r.hidden || r.code === p.rubric; }).map(function (r) { return '<option value="' + esc(r.code) + '"' + (r.code === p.rubric ? ' selected' : '') + '>' + esc(r.name) + '</option>'; }).join('') + '</select></label>' +
      '<label class="jr-f"><span>Адрес страницы</span><div class="jr-slug"><em>/journal/</em><input id="jrSlug" maxlength="90" value="' + esc(p.slug) + '" placeholder="adres-stati" autocomplete="off" spellcheck="false"></div></label>' +
      '<label class="jr-f"><span>Партнёрский материал</span><input id="jrPartner" maxlength="120" value="' + esc(p.partner || '') + '" placeholder="Имя партнёра — если статья рекламная"></label>' +
      '<div class="jr-hint">Рекламную статью помечаем «Партнёрский материал» — так требует закон о рекламе.</div>' +
      '<div class="jr-hint">Текст из Word вставляется без лишнего оформления. Фото сжимаются автоматически.</div>' +
      '</aside></div><input type="file" accept="image/*" id="jrFile" hidden></div>';
    document.body.appendChild(ov);
    document.body.classList.add('jr-ed-open');
    var body = ov.querySelector('#jrBody');
    body.innerHTML = clean(p.body || '');
    drawCover();
    var title = ov.querySelector('#jrTitle'), slug = ov.querySelector('#jrSlug');
    function grow(t) { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; }
    [title, ov.querySelector('#jrEx')].forEach(function (t) { grow(t); t.addEventListener('input', function () { grow(t); }); });
    title.addEventListener('input', function () { if (!ed.slugTouched) slug.value = slugify(title.value); });
    slug.addEventListener('input', function () { ed.slugTouched = true; slug.value = slug.value.toLowerCase().replace(/[^a-z0-9-]/g, ''); });
    title.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); ov.querySelector('#jrEx').focus(); } });
    // вставка — только текст, без чужого оформления
    body.addEventListener('paste', function (e) {
      var cd = e.clipboardData; if (!cd) return;
      e.preventDefault();
      var html = cd.getData('text/html');
      if (html) document.execCommand('insertHTML', false, clean(html.replace(/\sstyle="[^"]*"/gi, '')));
      else document.execCommand('insertText', false, cd.getData('text/plain'));
    });
    body.addEventListener('drop', function (e) { if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) { e.preventDefault(); } });
    var savedRange = null;
    function keepSel() { var s = window.getSelection(); if (s.rangeCount && body.contains(s.anchorNode)) savedRange = s.getRangeAt(0).cloneRange(); }
    body.addEventListener('keyup', keepSel); body.addEventListener('mouseup', keepSel); body.addEventListener('blur', keepSel);
    function restoreSel() { body.focus(); if (savedRange) { var s = window.getSelection(); s.removeAllRanges(); s.addRange(savedRange); } }
    var fileFor = null;
    ov.querySelector('#jrTools').addEventListener('mousedown', function (e) { if (e.target.closest('button')) e.preventDefault(); });
    ov.querySelector('#jrTools').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-cmd]'); if (!b) return;
      var c = b.getAttribute('data-cmd');
      restoreSel();
      if (c === 'h2' || c === 'h3' || c === 'p') document.execCommand('formatBlock', false, '<' + c + '>');
      else if (c === 'bold') document.execCommand('bold');
      else if (c === 'italic') document.execCommand('italic');
      else if (c === 'ul') document.execCommand('insertUnorderedList');
      else if (c === 'ol') document.execCommand('insertOrderedList');
      else if (c === 'quote') document.execCommand('formatBlock', false, '<blockquote>');
      else if (c === 'hr') document.execCommand('insertHorizontalRule');
      else if (c === 'link') {
        var u = window.prompt('Адрес ссылки (https://…)', 'https://');
        if (u && /^(https?:\/\/|mailto:|\/)/i.test(u.trim())) document.execCommand('createLink', false, u.trim());
      } else if (c === 'img') { fileFor = 'body'; ov.querySelector('#jrFile').click(); }
      keepSel();
    });
    ov.querySelector('#jrFile').addEventListener('change', async function (e) {
      var f = e.target.files && e.target.files[0]; e.target.value = '';
      if (!f) return;
      var what = fileFor; fileFor = null;
      toastMsg('Загружаю фото…', 'info');
      try {
        var url = await upload(f, what === 'cover' ? 1600 : 1400);
        if (what === 'cover') { ed.cover = url; drawCover(); }
        else { restoreSel(); document.execCommand('insertHTML', false, '<figure><img src="' + esc(url) + '" alt=""><figcaption>Подпись к фото</figcaption></figure><p><br></p>'); keepSel(); }
        toastMsg('Фото загружено');
      } catch (x) { toastMsg(x.message || 'Не удалось загрузить фото', 'error'); }
    });
    function drawCover() {
      var box = ov.querySelector('#jrCoverBox');
      box.innerHTML = ed.cover
        ? '<img src="' + esc(ed.cover) + '" alt=""><div class="jr-cover-btns"><button type="button" class="btn btn-secondary btn-sm" data-cv="set">Заменить</button><button type="button" class="btn btn-secondary btn-sm" data-cv="del">Убрать</button></div>'
        : '<button type="button" class="jr-cover-add" data-cv="set"><b>+ Обложка</b><span>Широкое фото, лучше 1600×1000. Видно в карточке и при отправке ссылки.</span></button>';
    }
    ov.querySelector('#jrCoverBox').addEventListener('click', function (e) {
      var b = e.target.closest('[data-cv]'); if (!b) return;
      if (b.getAttribute('data-cv') === 'del') { ed.cover = ''; drawCover(); return; }
      fileFor = 'cover'; ov.querySelector('#jrFile').click();
    });
    ov.querySelector('.jr-ed-bar').addEventListener('click', function (e) {
      var b = e.target.closest('[data-ed]'); if (!b) return;
      var a = b.getAttribute('data-ed');
      if (a === 'close') close();
      else if (a === 'publish') save('published');
      else if (a === 'save') save('draft');
      else if (a === 'preview') preview();
      else if (a === 'del') del();
    });
    ov.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
    setTimeout(function () { (id ? body : title).focus(); }, 50);
  }
  function close() {
    var ov = document.getElementById('jrEd');
    if (ov) ov.remove();
    document.body.classList.remove('jr-ed-open');
    ed = null;
  }
  function form() {
    var ov = document.getElementById('jrEd');
    return {
      p_id: ed.id, p_title: ov.querySelector('#jrTitle').value.trim(), p_slug: ov.querySelector('#jrSlug').value.trim() || slugify(ov.querySelector('#jrTitle').value),
      p_excerpt: ov.querySelector('#jrEx').value.trim(), p_body: clean(ov.querySelector('#jrBody').innerHTML), p_cover: ed.cover || null,
      p_rubric: ov.querySelector('#jrRub').value, p_partner: ov.querySelector('#jrPartner').value.trim() || null
    };
  }
  var busy = false;
  async function save(status, quiet) {
    if (busy || !ed) return null;
    busy = true;
    try {
      var f = form();
      var r = await rpc('kp_admin_journal_save', Object.assign(auth(), f, {p_status: status}));
      if (!r.ok) { toastMsg(r.message || 'Не сохранилось', 'error'); return null; }
      var was = r.was_published;
      ed.id = r.post.id; ed.status = r.post.status; ed.slugTouched = true;
      var ov = document.getElementById('jrEd');
      if (ov) {
        ov.querySelector('#jrSlug').value = r.post.slug;
        var s = ov.querySelector('#jrEdSt'); s.textContent = ed.status === 'published' ? 'Опубликовано' : 'Черновик'; s.classList.toggle('on', ed.status === 'published');
        ov.querySelector('[data-ed="save"]').textContent = ed.status === 'published' ? 'Снять с публикации' : 'Сохранить черновик';
        ov.querySelector('[data-ed="publish"]').textContent = ed.status === 'published' ? 'Сохранить и обновить' : 'Опубликовать';
        if (!ov.querySelector('[data-ed="del"]')) ov.querySelector('[data-ed="preview"]').insertAdjacentHTML('beforebegin', '<button class="btn btn-secondary btn-sm jr-danger" data-ed="del">Удалить</button>');
      }
      if (!quiet) {
        if (status === 'published' || was) await sync(status === 'published' ? (was ? 'Статья обновлена' : 'Опубликовано') : 'Снято с публикации');
        else toastMsg('Черновик сохранён');
      }
      st.items = []; admLoad();
      return r.post;
    } finally { busy = false; }
  }
  async function sync(okText) {
    var r = await api('/journal/sync', {});
    if (!r.ok) { toastMsg(okText + ', но страницы сайта не обновились: ' + (r.message || 'ошибка'), 'error'); return; }
    if (r.off) toastMsg(okText + ' (сайт — после подключения GitHub)', 'info');
    else toastMsg(okText + (r.changed ? '. На сайте появится через 1–2 минуты' : ''));
  }
  async function preview() {
    var w = window.open('', '_blank');
    var p = await save(ed.status, true);
    if (!p) { if (w) w.close(); return; }
    var r = await api('/journal/preview', {id: p.id});
    if (!r.ok) { if (w) w.close(); toastMsg(r.message || 'Предпросмотр не открылся', 'error'); return; }
    if (!w) { toastMsg('Разрешите всплывающие окна для предпросмотра', 'error'); return; }
    // окно предпросмотра живёт по правилу CRM (встроенный код запрещён) — скрипты публичной страницы убираем, вид тот же
    w.document.open(); w.document.write(String(r.html).replace(/<script>[\s\S]*?<\/script>/g, '')); w.document.close();
  }
  async function del() {
    var go = async function () {
      var r = await rpc('kp_admin_journal_delete', Object.assign(auth(), {p_id: ed.id}));
      if (!r.ok) { toastMsg(r.message || 'Ошибка', 'error'); return; }
      close();
      if (r.was_published) await sync('Статья удалена'); else toastMsg('Статья удалена');
      st.items = []; admLoad();
    };
    if (typeof appConfirm === 'function') appConfirm('Удалить статью насовсем? Вернуть её будет нельзя.', go);
    else if (window.confirm('Удалить статью насовсем? Вернуть её будет нельзя.')) go();
  }

  /* ── запуск ── */
  function start() {
    mountPage();
    landing();
    authCard();
    var dp = document.getElementById('page-dashboard');
    if (dp) { new MutationObserver(function () { if (dp.classList.contains('active')) dashNote(); }).observe(dp, {attributes: true, attributeFilter: ['class'], childList: true}); dashNote(); }
    var ap = document.getElementById('page-admin');
    if (ap) new MutationObserver(function () { if (ap.classList.contains('active')) mountAdmin(); }).observe(ap, {attributes: true, attributeFilter: ['class']});
    // после входа — пункт меню по роли (applyRoleNav прячет недоступные)
    var app = document.getElementById('appWrap');
    if (app) new MutationObserver(function () { if (app.style.display !== 'none') mountPage(); }).observe(app, {attributes: true, attributeFilter: ['style']});
    var pub = document.getElementById('publicAboutWrap');
    if (pub) new MutationObserver(function () { if (pub.style.display !== 'none') landing(); }).observe(pub, {attributes: true, attributeFilter: ['style']});
  }
  window.kpJournalClean = clean;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
