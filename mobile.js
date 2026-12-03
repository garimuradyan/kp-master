/* Телефон: широкие таблицы превращаются в карточки.
   Каждой ячейке ставим подпись из заголовка столбца (data-label), а вид карточек задаёт styles.css
   (блок «ТЕЛЕФОН: таблицы карточками»). На компьютере ничего не меняется. */
(function(){
  var SEL='table.wh-tbl:not(.wh-inv-tbl),table.admin-table';
  function label(t){
    var heads=[].map.call(t.querySelectorAll('thead th'),function(th){return th.textContent.trim();});
    if(!heads.length)return;
    [].forEach.call(t.querySelectorAll('tbody tr, tfoot tr'),function(tr){
      var i=0;
      [].forEach.call(tr.children,function(td){
        var l=heads[i]||'';
        if(td.getAttribute('data-label')!==l)td.setAttribute('data-label',l);
        i+=td.colSpan||1;
      });
    });
  }
  var t=null;
  function run(){t=null;[].forEach.call(document.querySelectorAll(SEL),label);}
  function later(){if(!t)t=setTimeout(run,60);}
  function start(){
    run();
    new MutationObserver(later).observe(document.body,{childList:true,subtree:true});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();
