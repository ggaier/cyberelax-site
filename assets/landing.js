/* Cyberelax Landing Page Interaction Script
 * - Instant ZH/EN language toggle (?lang= -> localStorage -> navigator.language -> en)
 * - Click-to-activate WebGL2 zen-cliff stage facade (prevents scroll-trapping)
 */
(function () {
  'use strict';

  var STORAGE_KEY = 'cyberelax_site_lang';
  var STAGE_URL = './stage/zen-cliff.html?hud=minimal&audio=0&time=night&weather=mist';

  var btnZh = document.getElementById('btn-zh');
  var btnEn = document.getElementById('btn-en');
  var zhPanels = document.querySelectorAll('[data-panel="zh"]');
  var enPanels = document.querySelectorAll('[data-panel="en"]');

  function applyLang(lang, persist) {
    var isEn = lang === 'en';
    document.documentElement.lang = isEn ? 'en' : 'zh-CN';
    document.title = isEn
      ? 'Cyberelax · Relax, Focus, and Move On.'
      : 'Cyberelax · 放松，专注，然后继续';

    for (var i = 0; i < zhPanels.length; i++) {
      zhPanels[i].hidden = isEn;
    }
    for (var j = 0; j < enPanels.length; j++) {
      enPanels[j].hidden = !isEn;
    }

    if (btnZh) btnZh.setAttribute('aria-pressed', String(!isEn));
    if (btnEn) btnEn.setAttribute('aria-pressed', String(isEn));

    if (persist) {
      try {
        window.localStorage.setItem(STORAGE_KEY, isEn ? 'en' : 'zh');
      } catch (_) {
        // Ignore private browsing storage restrictions
      }
    }
  }

  function detectInitialLang() {
    var params = new URLSearchParams(window.location.search || '');
    var q = (params.get('lang') || '').toLowerCase();
    if (q === 'zh' || q === 'en') return q;

    try {
      var saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === 'zh' || saved === 'en') return saved;
    } catch (_) {
      // Ignore storage access errors
    }

    var nav = (navigator.language || '').toLowerCase();
    if (nav.indexOf('zh') === 0) return 'zh';
    return 'en';
  }

  if (btnZh) {
    btnZh.addEventListener('click', function () {
      applyLang('zh', true);
    });
  }
  if (btnEn) {
    btnEn.addEventListener('click', function () {
      applyLang('en', true);
    });
  }

  applyLang(detectInitialLang(), false);

  // Interactive zen-cliff stage facade
  var stageViewport = document.getElementById('stage-viewport');
  var stageFacade = document.getElementById('stage-facade');
  var launchButtons = document.querySelectorAll('[data-action="launch-stage"]');
  var closeButtons = document.querySelectorAll('[data-action="close-stage"]');
  var activeFrame = null;

  function mountStage() {
    if (!stageViewport || activeFrame) return;
    var iframe = document.createElement('iframe');
    iframe.className = 'stage-iframe';
    iframe.src = STAGE_URL;
    iframe.loading = 'lazy';
    iframe.title = 'Cyberelax Zen Cliff Interactive Stage';
    iframe.setAttribute('allow', 'autoplay');
    stageViewport.appendChild(iframe);
    activeFrame = iframe;

    if (stageFacade) stageFacade.hidden = true;
    for (var i = 0; i < closeButtons.length; i++) {
      closeButtons[i].hidden = false;
    }
  }

  function unmountStage() {
    if (activeFrame && activeFrame.parentNode) {
      activeFrame.parentNode.removeChild(activeFrame);
    }
    activeFrame = null;
    if (stageFacade) stageFacade.hidden = false;
    for (var i = 0; i < closeButtons.length; i++) {
      closeButtons[i].hidden = true;
    }
  }

  for (var a = 0; a < launchButtons.length; a++) {
    launchButtons[a].addEventListener('click', mountStage);
  }
  for (var b = 0; b < closeButtons.length; b++) {
    closeButtons[b].addEventListener('click', unmountStage);
  }
})();
