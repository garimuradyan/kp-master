/* pdfsave.js — «Сохранить как PDF» одним нажатием (решение владельца 18.12.2026).
 *
 * Окно документа (КП, договор, акт) открывается поверх CRM (kpDocWin), а не новой вкладкой. Раньше кнопка открывала окно печати
 * браузера, где надо было ещё выбрать «Сохранить как PDF». Теперь кнопка сразу собирает PDF (jsPDF +
 * html2canvas с cdn.jsdelivr.net, грузятся только при сохранении) и скачивает файл; для бумаги — «Печать».
 * Подключён диск компании — копия файла сама ложится в папку сделки клиента (kpDisk.dealDir).
 *
 * kpDocWin()            — окно документа: возвращает window, в него пишут document.write. Новую вкладку у части людей
 *                         глушит браузер или блокировщик рекламы (about:blank#blocked), поэтому документ — в рамке на этой же
 *                         странице. На iPhone и iPad печать из рамки ненадёжна — там прежняя вкладка.
 * kpPdfBar()            — разметка кнопок для окна документа (стили внутри, при печати скрыты).
 * kpSavePdf(btn)        — обработчик кнопки в окне документа; данные для диска — w.kpPdfMeta {name, phone, num, addr}.
 * kpHtmlToPdf(html)     — страница документа → PDF A4 (Blob). Листы — элементы .doc-page / .page;
 *                         страницы режутся между строками и блоками, а не посередине строки.
 * Концы строк — LF.
 */
(function () {
  'use strict';
  var libs = null;
  function loadLibs() {
    if (window.jspdf && window.html2canvas) return Promise.resolve();
    if (libs) return libs;
    function add(src, sri) {
      return new Promise(function (res, rej) {
        var sc = document.createElement('script'); sc.src = src; sc.integrity = sri; sc.crossOrigin = 'anonymous';
        sc.onload = res; sc.onerror = function () { rej(new Error('Не загрузилась библиотека PDF — проверьте интернет')); };
        document.head.appendChild(sc);
      });
    }
    libs = Promise.all([
      add('https://cdn.jsdelivr.net/npm/jspdf@4.2.1/dist/jspdf.umd.min.js', 'sha384-qovJwSBbRDPP5cEjCp8S0UP66wrvnjaa60XMOGzTNanrThcrGfXfnZkvgY8N1KT3'),
      add('https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js', 'sha384-ZZ1pncU3bQe8y31yfZdMFdSpttDoPmOZg2wguVK9almUodir1PghgT0eY7Mrty8H')
    ]).catch(function (e) { libs = null; throw e; });
    return libs;
  }

  // что нельзя разрывать между страницами: строки таблиц, абзацы, подписи, итоги
  var KEEP = '.doc-sign-grid,.doc-sign-wrap,.doc-total,.doc-meta,.sig,.tot,.bt,img';
  var BLOCK = /^(block|flex|grid|list-item|table|inline-block|inline-flex)$/;
  function atoms(page, win) {
    var out = [];
    (function walk(el) {
      for (var c = el.firstElementChild; c; c = c.nextElementSibling) {
        var cs = win.getComputedStyle(c);
        if (cs.display === 'none' || cs.position === 'absolute' || cs.position === 'fixed') continue;
        if (c.matches(KEEP) || c.tagName === 'TR') { out.push(c); continue; }
        if (c.tagName === 'TABLE' || c.tagName === 'TBODY' || c.tagName === 'THEAD') { walk(c); continue; }
        var inner = false;
        for (var d = c.firstElementChild; d && !inner; d = d.nextElementSibling) {
          var ds = win.getComputedStyle(d).display;
          if (BLOCK.test(ds) || ds === 'table-row-group' || ds === 'table-row') inner = true;
        }
        if (inner) walk(c); else out.push(c);
      }
    })(page);
    return out;
  }
  // сдвинуть блоки, которые попали на границу листа, на следующий лист (с полем сверху)
  // длинный текст одним блоком (текст договора с переносами строк) — по абзацу на блок, чтобы резать между абзацами
  function splitText(page, win) {
    [].slice.call(page.querySelectorAll('*')).forEach(function (el) {
      if (el.children.length || !/pre-line|pre-wrap/.test(win.getComputedStyle(el).whiteSpace)) return;
      var t = el.textContent; if (t.indexOf('\n') < 0) return;
      var doc = el.ownerDocument, lh = win.getComputedStyle(el).lineHeight, fw = win.getComputedStyle(el, '::first-line').fontWeight, first = true;
      el.textContent = '';
      t.split('\n').forEach(function (line) {
        var d = doc.createElement('div'); d.style.whiteSpace = 'pre-line';
        if (line.trim()) { d.textContent = line; if (first) { d.style.fontWeight = fw; first = false; } } else d.style.height = lh;
        el.appendChild(d);
      });
    });
  }
  function paginate(page, win) {
    splitText(page, win);
    var W = page.getBoundingClientRect().width, H = W * 297 / 210, M = Math.round(W * 0.05);
    var list = atoms(page, win);
    for (var i = 0; i < list.length; i++) {
      var el = list[i], top0 = page.getBoundingClientRect().top, r = el.getBoundingClientRect();
      var y0 = r.top - top0, y1 = r.bottom - top0, h = y1 - y0;
      // заголовок не остаётся внизу листа без своего текста: проверяем вместе со следующим блоком
      if (/^H[1-6]$/.test(el.tagName) || el.matches('.doc-sign-title')) { var nx = list[i + 1]; if (nx) y1 = Math.max(y1, Math.min(nx.getBoundingClientRect().bottom - top0, y0 + H * 0.3)); h = y1 - y0; }
      if (h <= 0 || h > H - 2 * M || (h > H * 0.3 && !el.matches(KEEP))) continue;
      var k = Math.floor(y0 / H), lim = (k + 1) * H - M;
      if (y1 <= lim) { if (y0 < k * H + M && k > 0) push(el, k * H + M - y0); continue; }
      push(el, (k + 1) * H + M - y0);
    }
    function push(el, dy) {
      if (dy <= 0) return;
      var doc = el.ownerDocument, sp;
      if (el.tagName === 'TR') {
        sp = doc.createElement('tr'); sp.setAttribute('data-pdf-gap', '1');
        var td = doc.createElement('td'); td.colSpan = 99; td.style.cssText = 'padding:0;border:0;background:#fff;height:' + dy + 'px';
        sp.appendChild(td);
      } else {
        sp = doc.createElement('div'); sp.setAttribute('data-pdf-gap', '1'); sp.style.cssText = 'height:' + dy + 'px;flex:none;margin:0;padding:0';
        var p = el.parentElement, ps = p && win.getComputedStyle(p).display;
        // в строке flex/grid отступ ставим перед всей строкой
        while (p && p !== page && /flex|grid/.test(ps) && win.getComputedStyle(p).flexDirection !== 'column') { el = p; p = el.parentElement; ps = p && win.getComputedStyle(p).display; }
      }
      el.parentNode.insertBefore(sp, el);
    }
  }

  // html2canvas рисует на холсте основной страницы: шрифт документа (PT Sans в КП) должен быть загружен и здесь,
  // иначе холст берёт запасной шрифт другой ширины и слова слипаются
  async function fontsHere(src) {
    [].forEach.call(src.querySelectorAll('link[rel="stylesheet"][href^="https://fonts.googleapis.com/"]'), function (l) {
      if (!document.querySelector('link[rel="stylesheet"][href="' + l.getAttribute('href') + '"]')) {
        var n = document.createElement('link'); n.rel = 'stylesheet'; n.href = l.getAttribute('href'); document.head.appendChild(n);
      }
    });
    if (!src.fonts || !document.fonts) return;
    var want = [];
    src.fonts.forEach(function (f) {
      if (f.status === 'loaded') want.push(document.fonts.load((f.style === 'italic' ? 'italic ' : '') + f.weight + ' 16px ' + f.family, 'Аа Aa ,.0').catch(function () { }));
    });
    await Promise.race([Promise.all(want), new Promise(function (r) { setTimeout(r, 5000); })]);
  }
  function fontsIn(src, cd) {
    if (!cd.fonts || !src.fonts) return null;
    var want = [];
    src.fonts.forEach(function (f) { if (f.status === 'loaded') want.push(cd.fonts.load((f.style === 'italic' ? 'italic ' : '') + f.weight + ' 16px ' + f.family, 'Аа Aa ,.0').catch(function () { })); });
    return Promise.race([Promise.all(want).then(function () { return cd.fonts.ready; }), new Promise(function (r) { setTimeout(r, 5000); })]);
  }
  window.kpHtmlToPdf = async function (html) {
    await loadLibs();
    var fr = document.createElement('iframe');
    fr.setAttribute('aria-hidden', 'true');
    fr.style.cssText = 'position:fixed;left:-10000px;top:0;width:794px;height:1123px;border:0;visibility:hidden';
    document.body.appendChild(fr);
    try {
      await new Promise(function (res) {
        fr.onload = res;
        fr.srcdoc = html.replace('</head>', '<style>.pbtn,.pbar{display:none!important}html,body{background:#fff!important;padding:0!important;margin:0!important}' +
          '.doc-page{box-shadow:none!important;border-radius:0!important;max-width:none!important;margin:0!important;padding:40px 44px!important}' +
          '.page{box-shadow:none!important;max-width:none!important;margin:0!important}</style></head>');
      });
      var doc = fr.contentDocument, win = fr.contentWindow;
      try { if (doc.fonts && doc.fonts.ready) await Promise.race([doc.fonts.ready, new Promise(function (r) { setTimeout(r, 4000); })]); } catch (x) { }
      await fontsHere(doc);
      await Promise.all([].map.call(doc.images, function (im) { return im.complete ? 0 : new Promise(function (r) { im.onload = im.onerror = r; }); }));
      var pdf = new window.jspdf.jsPDF({unit: 'mm', format: 'a4', orientation: 'portrait'}), first = true;
      var pages = doc.querySelectorAll('.doc-page');
      if (!pages.length) pages = doc.querySelectorAll('.page');
      if (!pages.length) pages = [doc.body];
      for (var i = 0; i < pages.length; i++) {
        paginate(pages[i], win);
        var hgt = pages[i].scrollHeight, sc = hgt * 2 > 30000 ? Math.max(1, 30000 / hgt) : 2;
        var cv = await window.html2canvas(pages[i], {scale: sc, useCORS: true, backgroundColor: '#ffffff', windowWidth: 794,
          // шрифт документа (PT Sans в КП) должен загрузиться и в копии страницы, иначе слова слипаются
          onclone: function (cd) { return fontsIn(doc, cd); }});
        var pw = 210, ph = 297, ih = cv.height * pw / cv.width, img = cv.toDataURL('image/jpeg', 0.92);
        for (var y = 0; y < ih - 1; y += ph) { if (!first) pdf.addPage(); first = false; pdf.addImage(img, 'JPEG', 0, -y, pw, ih); }
      }
      return pdf.output('blob');
    } finally { fr.remove(); }
  };

  window.kpDocWin = function () {
    if (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return window.open('', '_blank');
    var old = document.getElementById('kpDocWin'); if (old) old.kpClose();
    var box = document.createElement('div'), back = document.activeElement, ov = document.body.style.overflow;
    box.id = 'kpDocWin'; box.className = 'kp-docwin'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Документ');
    box.innerHTML = '<div class="kp-docwin-h"><b>Документ</b><button type="button" class="btn btn-ghost btn-sm">✕ Закрыть</button></div><iframe title="Документ"></iframe>';
    function key(e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } }
    function close() { document.removeEventListener('keydown', key, true); box.remove(); document.body.style.overflow = ov; try { if (back) back.focus(); } catch (x) { } }
    box.kpClose = close; box.querySelector('button').addEventListener('click', close); document.addEventListener('keydown', key, true);
    document.body.appendChild(box); document.body.style.overflow = 'hidden';
    var fr = box.querySelector('iframe'), w = fr.contentWindow, title = document.title;
    // имя файла в окне печати браузер берёт с заголовка страницы; Esc работает и внутри документа
    // запись документа (document.open) снимает обработчики, поэтому ставим их после каждой загрузки рамки
    function before() { title = document.title; document.title = w.document.title || title; }
    function after() { document.title = title; }
    function bind() { w.addEventListener('beforeprint', before); w.addEventListener('afterprint', after); w.addEventListener('keydown', key, true); }
    fr.addEventListener('load', bind);
    box.querySelector('button').focus();
    return w;
  };

  window.kpPdfBar = function (maxW) {
    var w = (maxW || 820) + 'px';
    return '<style>.pbar{display:flex;gap:10px;max-width:' + w + ';margin:0 auto 16px}.pbar button{font:600 15px -apple-system,"Segoe UI",Arial,sans-serif;border-radius:10px;padding:13px 18px;cursor:pointer;border:0}' +
      '.pbar .pbtn{flex:1;margin:0;max-width:none;width:auto;display:block;background:#111;color:#fff}.pbar .pbtn[disabled]{opacity:.7;cursor:progress}.pbar .pprint{background:#fff;color:#111;border:1px solid #cbd5e1}' +
      '.pbar-msg{max-width:' + w + ';margin:-6px auto 14px;font:13px -apple-system,"Segoe UI",Arial,sans-serif;color:#475569;text-align:center}.pbar-msg:empty{display:none}' +
      '@media print{.pbar,.pbar-msg{display:none!important}}</style>' +
      '<div class="pbar"><button type="button" class="pbtn" data-kp-click="kpSavePdf(this)">Сохранить как PDF</button>' +
      '<button type="button" class="pprint" data-kp-click="window.print()">Печать</button></div><div class="pbar-msg" role="status"></div>';
  };

  var busy = false;
  window.kpSavePdf = async function (btn) {
    if (busy || !btn) return;
    var doc = btn.ownerDocument, w = doc.defaultView, msg = doc.querySelector('.pbar-msg');
    var say = function (t) { if (msg) msg.textContent = t; };
    var name = String(doc.title || 'Документ').replace(/[\\/:*?"<>|]+/g, ' ').trim() + '.pdf';
    busy = true; btn.disabled = true; var label = btn.textContent; btn.textContent = 'Готовлю PDF…'; say('');
    try {
      var blob = await window.kpHtmlToPdf('<!DOCTYPE html>' + doc.documentElement.outerHTML);
      // ссылку на файл нажимаем на самой странице CRM, а не внутри документа с адресом about:blank
      var own = w && w !== window && w.parent === window ? document : doc;
      var url = URL.createObjectURL(blob), a = own.createElement('a');
      a.href = url; a.download = name; a.style.display = 'none'; own.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
      say('Файл «' + name + '» скачан — он в папке «Загрузки».');
      var m = w && w.kpPdfMeta;
      if (m && window.kpDisk) {
        var st = null; try { st = await kpDisk.status(); } catch (x) { }
        if (st && st.connected) {
          try { await kpDisk.upload(kpDisk.dealDir(m.name, m.phone, m.num, m.addr), name, blob); say('Файл «' + name + '» скачан и сохранён на диске компании в папке клиента.'); }
          catch (e) { say('Файл «' + name + '» скачан. На диск компании не сохранён: ' + ((e && e.message) || 'ошибка диска')); }
        }
      }
    } catch (e) {
      say((e && e.message) || 'Не удалось собрать PDF — попробуйте «Печать» → «Сохранить как PDF»');
    } finally { busy = false; btn.disabled = false; btn.textContent = label; }
  };
})();
