/* /f 히어로용 어댑터 — 웹북 움직임 자산의 원본 코드는 그대로 두고, 글자·버튼을 숨기고, 팔레트를 /f 색(노랑·주황·흰)으로 맞추고, 보이지 않을 때 멈춘다. */
(function () {
  var TINTS = {
    amber: 'grayscale(.2) sepia(1) saturate(2.4) hue-rotate(-14deg) brightness(1.08) contrast(1.1)',
    orange: 'grayscale(.2) sepia(1) saturate(3) hue-rotate(-32deg) brightness(1.05) contrast(1.1)',
    none: 'none'
  };
  var tint = (new URLSearchParams(location.search)).get('tint') || window.HERO_TINT || 'amber';
  var st = document.createElement('style');
  st.textContent = 'html{background:#07090d!important;filter:' + (TINTS[tint] || TINTS.amber) + '}' +
    'nav,header,footer,button,a,h1,h2,h3,h4,p,small,label{visibility:hidden!important}' +
    'canvas{position:fixed!important;left:0!important;top:0!important;width:100vw!important;height:100vh!important;max-width:none!important;max-height:none!important;border-radius:0!important;margin:0!important}' +
    '::selection{background:transparent}';
  document.documentElement.appendChild(st);

  /* 안 보일 때 멈춤: requestAnimationFrame 을 붙잡았다가 enter 에서 다시 */
  var raf = window.requestAnimationFrame.bind(window), paused = false, held = [];
  window.requestAnimationFrame = function (cb) {
    return raf(function (t) { if (paused) { held.push(cb); } else { cb(t); } });
  };
  addEventListener('message', function (e) {
    var d = e.data || {};
    if (d.k === 'leave') { paused = true; }
    else if (d.k === 'enter' && paused) { paused = false; var h = held; held = []; h.forEach(function (cb) { raf(cb); }); }
  });

  /* 글자가 든 요소 숨기기(캔버스·영상·그림 제외) */
  function hideText() {
    var keep = /^(CANVAS|VIDEO|SVG|IMG|SCRIPT|STYLE|LINK|META|HEAD|HTML|BODY|PATH|G|DEFS)$/;
    [].forEach.call(document.querySelectorAll('body *'), function (e) {
      if (keep.test(e.tagName.toUpperCase()) || e.closest('svg')) return;
      var own = [].some.call(e.childNodes, function (n) { return n.nodeType === 3 && n.textContent.trim(); });
      if (own) e.style.setProperty('visibility', 'hidden', 'important');
    });
  }
  [300, 1200, 3000, 6000].forEach(function (ms) { setTimeout(hideText, ms); });
  [200, 900, 2500].forEach(function (ms) { setTimeout(function () { window.dispatchEvent(new Event('resize')); }, ms); });
  document.addEventListener('DOMContentLoaded', hideText);
})();
