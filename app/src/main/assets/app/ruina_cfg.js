// ============================================================================
// Ruina HD Remake — 画面/显示设置全局状态（localStorage 持久化，不落 native）
// ============================================================================
(function () {
  'use strict';
  var LS = 'ruina_display_cfg';
  var DEFAULTS = {
    font: 0,          // 固定内置衬线（保留字段兼容旧存档，不再提供切换）
    textScale: 100,   // 百分比 100 = 原始
    textSpeed: 100,   // 百分比 100 = 原始速度
    gameSpeed: 100,   // 百分比 100 = 原始
    battleSpeed: 100, // 百分比 100 = 原始
    showFps: 1        // 0 关 / 1 开（默认打开）
  };
  // 字体固定为内置衬线：不覆盖任何 CSS 变量，也不落系统 sans-serif
  var FONTS = [
    null
  ];
  var cfg = {};
  try { var raw = localStorage.getItem(LS); cfg = raw ? JSON.parse(raw) : {}; } catch (e) { cfg = {}; }
  if (!cfg || typeof cfg !== 'object') cfg = {};
  for (var k in DEFAULTS) if (!(k in cfg)) cfg[k] = DEFAULTS[k];
  // 旧版本黑体/宋体档位全部并回默认内置衬线
  if (cfg.font !== 0) { cfg.font = 0; save(); }

  function save() { try { localStorage.setItem(LS, JSON.stringify(cfg)); } catch (e) {} }

  var styleEl = null;
  function ensureStyle() {
    if (styleEl) return styleEl;
    styleEl = document.createElement('style');
    styleEl.id = 'ruina-display-cfg';
    (document.head || document.documentElement).appendChild(styleEl);
    return styleEl;
  }
  function applyFont() {
    var f = FONTS[cfg.font] || null;
    var root = document.documentElement;
    if (!root) return;
    if (f) {
      root.style.setProperty('--font-serif', f);
      root.style.setProperty('--font-ui', f);
    } else {
      root.style.removeProperty('--font-serif');
      root.style.removeProperty('--font-ui');
    }
  }
  function applyScale() {
    var s = cfg.textScale / 100;
    var px = function (n) { return (n * s).toFixed(2) + 'px'; };
    var css =
      '.dialogue-text{font-size:' + px(18) + ' !important}' +
      '.choice-btn{font-size:' + px(16) + ' !important}' +
      '.folio-title{font-size:' + px(16.5) + ' !important}' +
      '.chip-btn{font-size:' + px(11) + ' !important}' +
      '.folio-btn{font-size:' + px(12) + ' !important}' +
      '.diary-log{font-size:' + px(12) + ' !important}';
    ensureStyle().textContent = css;
  }
  function applyFps() {
    var el = document.getElementById('ruina-fps');
    if (cfg.showFps && !el && document.body) {
      el = document.createElement('div');
      el.id = 'ruina-fps';
      el.style.cssText = 'position:fixed;top:4px;left:50%;transform:translateX(-50%);z-index:2147483647;' +
        'font:700 11px\/1.2 var(--font-ui);color:#f6e7c7;background:rgba(20,13,8,.72);' +
        'border:1px solid rgba(216,179,106,.55);padding:2px 9px;border-radius:999px;' +
        'letter-spacing:.04em;white-space:nowrap;pointer-events:none;' +
        'box-shadow:0 2px 6px rgba(0,0,0,.35);';
      el.textContent = '-- FPS';
      document.body.appendChild(el);
    }
    if (el) el.style.display = cfg.showFps ? '' : 'none';
  }
  function applyAll() { applyFont(); applyScale(); applyFps(); }

  window.RuinaCfg = {
    get: function (key) { return cfg[key]; },
    set: function (key, value) {
      if (!(key in DEFAULTS)) return;
      cfg[key] = value;
      save();
      applyAll();
    },
    // 文字速度 × 游戏倍速共同作用于打字机间隔；系数越小越快
    typeInterval: function (base) {
      var ts = cfg.textSpeed > 0 ? cfg.textSpeed : 100;
      var gs = cfg.gameSpeed > 0 ? cfg.gameSpeed : 100;
      var v = base * (100 / ts) * (100 / gs);
      return Math.max(1, Math.round(v));
    },
    // 游戏倍速系数，作用于解释器 sleep
    gameFactor: function () {
      var gs = cfg.gameSpeed > 0 ? cfg.gameSpeed : 100;
      return 100 / gs;
    },
    // 战斗倍速系数，作用于战斗 pace
    battleFactor: function () {
      var bs = cfg.battleSpeed > 0 ? cfg.battleSpeed : 100;
      return 100 / bs;
    },
    apply: applyAll
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', applyAll);
  } else {
    applyAll();
  }
})();
