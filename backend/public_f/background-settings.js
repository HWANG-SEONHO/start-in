/* Adjust this one value at home: 0.08 means 8% of source video light reaches the screen. */
window.FIEXR_BACKGROUND_LEVEL = 0.15;
(function () {
  function applyBackgroundLevel() {
    var level = Math.min(0.20, Math.max(0.01, Number(window.FIEXR_BACKGROUND_LEVEL) || 0.08));
    var shadowTransmission = 1 - 0.765;
    var bg02 = document.getElementById('bgv');
    if (bg02) {
      bg02.style.setProperty('filter', 'brightness(' + (level / shadowTransmission) + ') saturate(.4) blur(1px)', 'important');
    }
    var shade03 = document.querySelector('#bgv3+i');
    if (shade03) {
      shade03.style.setProperty('background-color', 'rgba(0,0,0,' + (1 - level / shadowTransmission) + ')', 'important');
    }
    var bg04 = document.querySelector('.p1v .vbg');
    if (bg04) {
      bg04.style.setProperty('opacity', String(level / (1.05 * (1 - .72))), 'important');
    }
  }
  document.addEventListener('DOMContentLoaded', applyBackgroundLevel);
  document.addEventListener('click', function (event) {
    if (event.target.closest && event.target.closest('.bgsel[data-v="bgv"]')) {
      requestAnimationFrame(applyBackgroundLevel);
    }
  });
})();