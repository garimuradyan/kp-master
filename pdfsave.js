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
 * PDF настоящий (решение владельца 23.12.2026): страницу раскладывает браузер в скрытой рамке, а buildText переносит её
 *                         в jsPDF текстом (вложенный шрифт PT Sans), линиями и заливками; картинки — только фото, логотип, подпись,
 *                         печать, баннер и редкие знаки, которых нет в шрифте. Не загрузился шрифт — прежний снимок (buildPicture).
 * kpHtmlToPdf(html)     — страница документа → PDF A4 (Blob). Листы — элементы .doc-page / .page;
 *                         страницы режутся между строками и блоками, а не посередине строки.
 * Концы строк — LF.
 */
(function () {
  'use strict';
  var libs = null;
  function loadLibs(picture) {
    if (window.jspdf && (window.html2canvas || !picture)) return Promise.resolve();
    if (libs && (libs.picture || !picture)) return libs;
    function add(src, sri) {
      return new Promise(function (res, rej) {
        var sc = document.createElement('script'); sc.src = src; sc.integrity = sri; sc.crossOrigin = 'anonymous';
        sc.onload = res; sc.onerror = function () { rej(new Error('Не загрузилась библиотека PDF — проверьте интернет')); };
        document.head.appendChild(sc);
      });
    }
    var all = Promise.all([
      window.jspdf ? null : add('https://cdn.jsdelivr.net/npm/jspdf@4.2.1/dist/jspdf.umd.min.js', 'sha384-qovJwSBbRDPP5cEjCp8S0UP66wrvnjaa60XMOGzTNanrThcrGfXfnZkvgY8N1KT3'),
      !picture ? null : add('https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js', 'sha384-ZZ1pncU3bQe8y31yfZdMFdSpttDoPmOZg2wguVK9almUodir1PghgT0eY7Mrty8H')
    ]).catch(function (e) { libs = null; throw e; });
    all.picture = !!picture; libs = all;
    return all;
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
      if (/^H[1-6]$/.test(el.tagName) || el.matches('.doc-sign-title,.wish')) { var nx = list[i + 1]; if (nx) y1 = Math.max(y1, Math.min(nx.getBoundingClientRect().bottom - top0, y0 + H * 0.3)); h = y1 - y0; }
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
        var td = doc.createElement('td'); td.colSpan = [].reduce.call(el.cells, function (s, c) { return s + c.colSpan; }, 0) || 1;   // ровно по числу колонок: лишние сжимают таблицу
        td.style.cssText = 'padding:0;border:0;background:#fff;height:' + dy + 'px';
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
  // ── шрифт документа: один и тот же файл для раскладки в рамке и для PDF ──
  var FONTS = {normal: 'https://fonts.gstatic.com/s/ptsans/v18/jizaRExUiTo99u79P0U.ttf', bold: 'https://fonts.gstatic.com/s/ptsans/v18/jizfRExUiTo99u79B_mh4Ok.ttf'}, fontsP = null;
  function loadFonts() {
    if (!fontsP) fontsP = Promise.all(['normal', 'bold'].map(function (k) {
      return Promise.race([fetch(FONTS[k]).then(function (x) { if (!x.ok) throw new Error('шрифт ' + x.status); return x.arrayBuffer(); }),
        new Promise(function (_, no) { setTimeout(function () { no(new Error('шрифт не загрузился')); }, 12000); })]);
    })).then(function (a) {
      return a.map(function (buf) { var u = new Uint8Array(buf), s = ''; for (var i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return {buf: buf, b64: btoa(s)}; });
    }).catch(function (e) { fontsP = null; throw e; });
    return fontsP;
  }
  function openFrame(html, css) {
    var fr = document.createElement('iframe');
    fr.setAttribute('aria-hidden', 'true');
    fr.style.cssText = 'position:fixed;left:-10000px;top:0;width:794px;height:1123px;border:0;visibility:hidden';
    document.body.appendChild(fr);
    return new Promise(function (res) {
      fr.onload = function () { res(fr); };
      fr.srcdoc = html.replace('</head>', '<style>.pbtn,.pbar,.pbar-msg{display:none!important}html,body{background:#fff!important;padding:0!important;margin:0!important}' +
        '.doc-page{box-shadow:none!important;border-radius:0!important;max-width:none!important;margin:0!important;padding:40px 44px!important}' +
        '.page{box-shadow:none!important;max-width:none!important;margin:0!important}' + (css || '') + '</style></head>');
    });
  }
  function imagesReady(doc) { return Promise.all([].map.call(doc.images, function (im) { return im.complete ? 0 : new Promise(function (r) { im.onload = im.onerror = r; }); })); }
  function pagesOf(doc) { var a = doc.querySelectorAll('.doc-page'); if (!a.length) a = doc.querySelectorAll('.page'); return a.length ? a : [doc.body]; }

  function rgba(c) {
    var m = /rgba?\(([^)]+)\)/.exec(c || ''); if (!m) return null;
    var a = m[1].split(/[\s,\/]+/).filter(Boolean).map(parseFloat); if (a.length < 4) a.push(1);
    if (!(a[3] > 0)) return null;
    return a[3] >= 1 ? a.slice(0, 3) : a.slice(0, 3).map(function (v) { return Math.round(255 - (255 - v) * a[3]); });   // полупрозрачное — на белом листе
  }
  function loadImg(src) {
    return new Promise(function (res, rej) {
      var im = new Image(); if (/^https?:/.test(src)) im.crossOrigin = 'anonymous';
      im.onload = function () { res(im); }; im.onerror = function () { rej(new Error('Картинка документа не загрузилась')); }; im.src = src;
    });
  }
  // картинка в рамке w×h так, как её показывает браузер (contain / cover), с запасом чёткости для печати
  async function imgOp(src, w, h, fit, px, py, alpha) {
    var im = await loadImg(src), nw = im.naturalWidth || w, nh = im.naturalHeight || h, svg = /^data:image\/svg|\.svg(\?|$)/i.test(src);
    var k = fit === 'cover' ? Math.max(w / nw, h / nh) : fit === 'fill' ? 0 : Math.min(w / nw, h / nh);
    var dw = k ? nw * k : w, dh = k ? nh * k : h, sc = svg ? 4 : Math.max(1, Math.min(4, nw / dw));
    var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * sc)); c.height = Math.max(1, Math.round(h * sc));
    var g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.globalAlpha = alpha;
    g.drawImage(im, (w - dw) * px * sc, (h - dh) * py * sc, dw * sc, dh * sc);
    var d = g.getImageData(0, 0, c.width, c.height).data, clear = false;
    for (var i = 3; i < d.length; i += 4) if (d[i] < 250) { clear = true; break; }
    return clear ? {data: c.toDataURL('image/png'), f: 'PNG'} : {data: c.toDataURL('image/jpeg', 0.92), f: 'JPEG'};
  }

  async function buildText(html) {
    var fonts = await loadFonts();
    await loadLibs(false);
    var fr = await openFrame(html.replace(/<link[^>]+fonts\.googleapis\.com[^>]*>/g, ''),
      '*{font-family:KpPdf,Arial,sans-serif!important;font-style:normal!important;font-kerning:none!important;font-variant:normal!important;font-variant-numeric:normal!important;font-variant-ligatures:none!important;text-rendering:geometricPrecision!important}');
    try {
      var doc = fr.contentDocument, win = fr.contentWindow;
      var faces = fonts.map(function (f, i) { return new win.FontFace('KpPdf', f.buf.slice(0), {weight: i ? '700' : '400'}); });
      await Promise.all(faces.map(function (f) { return f.load(); })); faces.forEach(function (f) { doc.fonts.add(f); });
      await imagesReady(doc);
      // узкие пробелы из сумм — обычным неразрывным, мягкие переносы в документе не нужны
      var tw = doc.createTreeWalker(doc.body, 4), t; while ((t = tw.nextNode())) { var v = t.nodeValue.replace(/[\u202f\u2009\u2007]/g, '\u00a0').replace(/\u00ad/g, ''); if (v !== t.nodeValue) t.nodeValue = v; }

      var pdf = new window.jspdf.jsPDF({unit: 'mm', format: 'a4', orientation: 'portrait', compress: true}), first = true;
      ['normal', 'bold'].forEach(function (k, i) { pdf.addFileToVFS('KpPdf-' + k + '.ttf', fonts[i].b64); pdf.addFont('KpPdf-' + k + '.ttf', 'KpPdf', k); });
      pdf.setProperties({title: doc.title || 'Документ'}); if (pdf.setLanguage) pdf.setLanguage('ru');
      var has = {};
      function glyph(ch, w) { var k = w + ch; if (has[k] === undefined) { pdf.setFont('KpPdf', w); has[k] = !!pdf.internal.getFont().metadata.characterToGlyph(ch.codePointAt(0)); } return has[k]; }
      var asc = {};
      function ascent(fs, bold) {   // от верха строки текста до её базовой линии — меряет сам браузер
        var k = fs + '|' + bold; if (asc[k] !== undefined) return asc[k];
        var d = doc.createElement('div'); d.style.cssText = 'position:absolute;left:0;top:0;visibility:hidden;white-space:nowrap;line-height:normal;font-size:' + fs + 'px;font-weight:' + (bold ? 700 : 400);
        d.innerHTML = '<span>Hg</span><span style="display:inline-block;width:1px;height:0"></span>'; doc.body.appendChild(d);
        asc[k] = d.lastChild.getBoundingClientRect().bottom - d.firstChild.getBoundingClientRect().top; d.remove(); return asc[k];
      }

      var pages = pagesOf(doc);
      for (var n = 0; n < pages.length; n++) {
        var page = pages[n]; paginate(page, win);
        var pr = page.getBoundingClientRect(), W = pr.width, H = W * 297 / 210, mm = 210 / W, ops = [], ord = 0;
        var put = function (z, y0, y1, fn) { ops.push({z: z, i: ord++, y0: y0, y1: y1, fn: fn}); };
        var fill = function (z, x, y, w, h, c, rad) {
          if (w <= 0 || h <= 0) return;
          put(z, y, y + h, function (oy) { pdf.setFillColor(c[0], c[1], c[2]); if (rad > 0.5) pdf.roundedRect(x * mm, (y - oy) * mm, w * mm, h * mm, rad * mm, rad * mm, 'F'); else pdf.rect(x * mm, (y - oy) * mm, w * mm, h * mm, 'F'); });
        };
        var image = function (z, x, y, w, h, im) { var key = 'i' + n + '_' + ord; put(z, y, y + h, function (oy) { pdf.addImage(im.data, im.f, x * mm, (y - oy) * mm, w * mm, h * mm, key, 'FAST'); }); };
        var strike = function (el) { for (var i = 0; el && el !== page && i < 4; i++, el = el.parentElement) if (/line-through/.test(win.getComputedStyle(el).textDecorationLine)) return true; return false; };

        var text = function (node, z) {
          var el = node.parentElement, cs = win.getComputedStyle(el), c = rgba(cs.color); if (!c) return;
          var fs = parseFloat(cs.fontSize), bold = (parseInt(cs.fontWeight, 10) || 400) >= 600, ls = parseFloat(cs.letterSpacing) || 0, st = bold ? 'bold' : 'normal', s = node.nodeValue, run = null, cut = strike(el), up = cs.textTransform === 'uppercase';
          var rg = doc.createRange();
          var flush = function () {
            var q = run; run = null; if (!q || !q.s.trim()) return;
            var y = q.top, base = y + ascent(fs, bold), mid = y + q.h / 2;
            put(z, mid, mid, function (oy) {
              pdf.setTextColor(c[0], c[1], c[2]); pdf.setFont('KpPdf', st); pdf.setFontSize(fs * mm * 72 / 25.4);
              pdf.text(q.s.replace(/\s+$/, ''), q.x * mm, (base - oy) * mm, {charSpace: ls * mm, baseline: 'alphabetic'});
              if (cut) { pdf.setFillColor(c[0], c[1], c[2]); pdf.rect(q.x * mm, (base - fs * 0.27 - oy) * mm, (q.r - q.x) * mm, Math.max(0.6, fs / 18) * mm, 'F'); }
            });
          };
          for (var i = 0; i < s.length;) {
            var ch = String.fromCodePoint(s.codePointAt(i)), j = i + ch.length;
            rg.setStart(node, i); rg.setEnd(node, j); i = j;
            var rs = rg.getClientRects(), b = rs[rs.length - 1];
            if (!b || (!b.width && /\s/.test(ch))) continue;
            var x = b.left - pr.left, top = b.top - pr.top, shown = up ? ch.toUpperCase() : /[\n\t\r]/.test(ch) ? ' ' : ch;
            if (run && (Math.abs(top - run.top) > fs * 0.3 || Math.abs(x - run.r) > 0.6)) flush();
            if (!glyph(shown[0] === ch[0] ? shown : shown[0], st)) {   // знака нет в шрифте — рисуем только его
              flush(); if (!b.width) continue;
              (function (x, top, w, h) {
                var k = 5, cv = document.createElement('canvas'); cv.width = Math.ceil((w + 2) * k); cv.height = Math.ceil(h * k);
                var g = cv.getContext('2d'); g.scale(k, k); g.fillStyle = 'rgb(' + c.join(',') + ')'; g.font = (bold ? '700 ' : '400 ') + fs + 'px "PT Sans","Segoe UI",Arial,sans-serif'; g.fillText(shown, 0, ascent(fs, bold));
                image(z, x, top, w + 2, h, {data: cv.toDataURL('image/png'), f: 'PNG'});
              })(x, top, b.width, b.height);
              continue;
            }
            if (!run) run = {s: '', x: x, top: top, h: b.height, r: x};
            run.s += shown; run.r = b.right - pr.left;
          }
          flush();
        };

        var walk = async function (el, z) {
          var cs = win.getComputedStyle(el); if (cs.display === 'none') return;
          if (cs.position === 'absolute' || cs.position === 'relative' && cs.zIndex !== 'auto') z = 1 + (parseInt(cs.zIndex, 10) || 0);
          var b = el.getBoundingClientRect(), x = b.left - pr.left, y = b.top - pr.top, w = b.width, h = b.height, rad = Math.min(parseFloat(cs.borderTopLeftRadius) || 0, h / 2);
          var bw = ['Top', 'Right', 'Bottom', 'Left'].map(function (s) { var v = cs['border' + s + 'Style'] === 'none' ? 0 : parseFloat(cs['border' + s + 'Width']) || 0; return {w: v, c: v ? rgba(cs['border' + s + 'Color']) : null}; });
          if (w && h) {
            var bg = rgba(cs.backgroundColor); if (bg && !(bg[0] === 255 && bg[1] === 255 && bg[2] === 255)) fill(z, x, y, w, h, bg, rad);
            var u = /url\("?(.+?)"?\)/.exec(cs.backgroundImage);
            if (u) { var bp = cs.backgroundPosition.split(' ').map(function (q) { return /%$/.test(q) ? parseFloat(q) / 100 : 0.5; }); image(z, x, y, w, h, await imgOp(u[1], w, h, cs.backgroundSize === 'cover' ? 'cover' : 'contain', bp[0], bp[1], parseFloat(cs.opacity))); }
            if (el.tagName === 'IMG' && el.naturalWidth) {
              var iw = w - bw[1].w - bw[3].w, ih = h - bw[0].w - bw[2].w;
              image(z, x + bw[3].w, y + bw[0].w, iw, ih, await imgOp(el.currentSrc || el.src, iw, ih, cs.objectFit, 0.5, 0.5, parseFloat(cs.opacity)));
            }
            if (rad > 0.5 && bw.every(function (q) { return q.c && q.w === bw[0].w; })) {
              (function (c, v) { put(z, y, y + h, function (oy) { pdf.setDrawColor(c[0], c[1], c[2]); pdf.setLineWidth(v * mm); pdf.roundedRect((x + v / 2) * mm, (y + v / 2 - oy) * mm, (w - v) * mm, (h - v) * mm, rad * mm, rad * mm, 'S'); }); })(bw[0].c, bw[0].w);
            } else {
              if (bw[0].c) fill(z, x, y, w, bw[0].w, bw[0].c); if (bw[2].c) fill(z, x, y + h - bw[2].w, w, bw[2].w, bw[2].c);
              if (bw[3].c) fill(z, x, y, bw[3].w, h, bw[3].c); if (bw[1].c) fill(z, x + w - bw[1].w, y, bw[1].w, h, bw[1].c);
            }
          }
          for (var ch = el.firstChild; ch; ch = ch.nextSibling) { if (ch.nodeType === 3) text(ch, z); else if (ch.nodeType === 1 && !/^(STYLE|SCRIPT|BR)$/.test(ch.tagName)) await walk(ch, z); }
        };
        await walk(page, 0);
        ops.sort(function (a, b) { return a.z - b.z || a.i - b.i; });
        var total = Math.max(1, Math.ceil((page.scrollHeight - 1) / H));
        for (var k = 0; k < total; k++) {
          if (!first) pdf.addPage(); first = false;
          for (var m = 0; m < ops.length; m++) { var o = ops[m]; if (o.y0 === o.y1 ? Math.floor(o.y0 / H) === k : o.y1 > k * H + 0.01 && o.y0 < (k + 1) * H - 0.01) o.fn(k * H); }
        }
      }
      return pdf.output('blob');
    } finally { fr.remove(); }
  }

  // запасной путь: снимок страницы (если не загрузился шрифт)
  async function buildPicture(html) {
    await loadLibs(true);
    var fr = await openFrame(html);
    try {
      var doc = fr.contentDocument, win = fr.contentWindow;
      try { if (doc.fonts && doc.fonts.ready) await Promise.race([doc.fonts.ready, new Promise(function (r) { setTimeout(r, 4000); })]); } catch (x) { }
      await fontsHere(doc);
      await imagesReady(doc);
      var pdf = new window.jspdf.jsPDF({unit: 'mm', format: 'a4', orientation: 'portrait'}), first = true, pages = pagesOf(doc);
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
  }
  window.kpHtmlToPdf = async function (html) {
    try { return await buildText(html); }
    catch (e) { console.warn('PDF текстом не собрался, делаю снимок:', e && e.message); return buildPicture(html); }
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
