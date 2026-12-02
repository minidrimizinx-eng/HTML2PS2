/* ==== HTML2PS2 prelude: nucleo (globais, timers, eventos, cores) ==== */
'use strict';
var N = __ps2;
var G = globalThis;
var SCREEN = N.screenSize();
var SW = SCREEN[0], SH = SCREEN[1];
var MANIFEST = {};
try { MANIFEST = JSON.parse(N.manifest()); } catch (e) { MANIFEST = {}; }
var CFG = MANIFEST.config || {};

/* ---------- v2.1.1: pedacos do prelude carregados sob demanda (economia de RAM no PS2) ----------
 * tools/embed.py tira do prelude os trechos marcados com chunk; o codigo fica comprimido no runtime
 * e so e compilado quando o jogo usa a API. __lazyEval faz um eval DIRETO aqui dentro, entao o
 * pedaco enxerga todas as variaveis internas do prelude (N, G, utilitarios...). */
var __lazyDone = {};
function __lazyEval(__src) { eval(__src); }
function __lazyLoad(name) {
  if (__lazyDone[name]) return;
  __lazyDone[name] = true;
  var src = N.chunk(name);
  if (typeof src !== 'string') throw new Error('[html2ps2] pedaco do runtime ausente: ' + name);
  __lazyEval(src);
  src = null;
}
/* gatilhos: o pedaco e carregado no primeiro acesso a qualquer um dos nomes (obj, propriedade) */
function __lazyDef(name, targets) {
  function load() {
    if (__lazyDone[name]) return;
    for (var i = 0; i < targets.length; i++) { var d = Object.getOwnPropertyDescriptor(targets[i][0], targets[i][1]); if (d && d.get && d.get._lz) delete targets[i][0][targets[i][1]]; }
    try { __lazyLoad(name); } catch (e) { N.log('[ERRO] carregando ' + name + ': ' + (e && e.message)); throw e; }
  }
  targets.forEach(function (t) {
    var obj = t[0], prop = t[1];
    var get = function () { load(); return obj[prop]; };
    get._lz = true;
    Object.defineProperty(obj, prop, {
      configurable: true, enumerable: false, get: get,
      set: function (v) { load(); Object.defineProperty(this, prop, { value: v, writable: true, configurable: true, enumerable: true }); }
    });
  });
}

G.window = G; G.self = G; G.top = G; G.parent = G; G.frames = G;
G.innerWidth = SW; G.innerHeight = SH; G.outerWidth = SW; G.outerHeight = SH;
G.devicePixelRatio = 1; G.scrollX = 0; G.scrollY = 0; G.pageXOffset = 0; G.pageYOffset = 0;
G.screen = { width: SW, height: SH, availWidth: SW, availHeight: SH, colorDepth: 24, pixelDepth: 24, orientation: { type: 'landscape-primary', angle: 0, addEventListener: function () {} } };
G.navigator = { userAgent: 'Mozilla/5.0 (PlayStation 2; HTML2PS2) QuickJS', appVersion: '5.0 (PlayStation 2; HTML2PS2)', appName: 'Netscape', appCodeName: 'Mozilla', product: 'Gecko', vendor: '', cookieEnabled: false, platform: 'PS2', language: 'pt-BR', languages: ['pt-BR', 'en'], onLine: false, maxTouchPoints: 1, hardwareConcurrency: 1, vibrate: function () { return false; }, getGamepads: function () { return __gpList(); } };
G.location = { href: 'file:///index.html', protocol: 'file:', host: '', hostname: '', port: '', pathname: '/index.html', search: '', hash: '', origin: 'null', reload: function () { N.log('[html2ps2] location.reload() -> reiniciando'); __h2pReload(); }, assign: function () {}, replace: function () {}, toString: function () { return this.href; } };
G.history = { length: 1, state: null, pushState: function () {}, replaceState: function () {}, back: function () {}, forward: function () {}, go: function () {} };

/* ---------- console ---------- */
function __fmt(a) {
  var out = [], i0 = 0;
  /* console.log('%c texto', 'css...'): tira o %c e os estilos */
  if (typeof a[0] === 'string' && a[0].indexOf('%c') >= 0) {
    var nc = a[0].split('%c').length - 1;
    out.push(a[0].replace(/%c/g, '').replace(/\s+/g, ' ').trim()); i0 = 1 + nc;
  }
  for (var i = i0; i < a.length; i++) {
    var v = a[i];
    if (typeof v === 'string') out.push(v);
    else if (v instanceof Error) out.push(v.name + ': ' + v.message);
    else if (typeof v === 'object' && v !== null) { try { out.push(JSON.stringify(v)); } catch (e) { out.push(String(v)); } }
    else out.push(String(v));
  }
  return out.join(' ');
}
var __timers0 = {};
/* ultimas linhas do console (mostradas na tela com fps:"detalhe") */
var __logTail = [];
var __nlog = N.log;
N.log = function (s) { s = String(s); __logTail.push(s.length > 90 ? s.slice(0, 90) + '...' : s); if (__logTail.length > 10) __logTail.shift(); __nlog(s); };
G.console = {
  log: function () { N.log(__fmt(arguments)); }, info: function () { N.log(__fmt(arguments)); },
  debug: function () { N.log(__fmt(arguments)); },
  warn: function () { N.log('[aviso] ' + __fmt(arguments)); },
  error: function () { var s = __fmt(arguments); N.log('[erro] ' + s); __consoleErrors.push(s); if (__consoleErrors.length > 4) __consoleErrors.shift(); },
  trace: function () {}, group: function () {}, groupEnd: function () {}, groupCollapsed: function () {},
  table: function (t) { N.log(__fmt([t])); }, assert: function (c) { if (!c) N.log('[assert] ' + __fmt(Array.prototype.slice.call(arguments, 1))); },
  time: function (l) { __timers0[l || 'default'] = N.now(); },
  timeEnd: function (l) { l = l || 'default'; N.log(l + ': ' + (N.now() - (__timers0[l] || 0)).toFixed(1) + 'ms'); },
  count: function () {}, clear: function () {}, dir: function (o) { N.log(__fmt([o])); }
};
var __consoleErrors = [];
G.alert = function (m) { N.log('[alert] ' + m); __showToast(String(m)); };
G.confirm = function (m) { N.log('[confirm] ' + m); return true; };
G.prompt = function (m, d) { N.log('[prompt] ' + m); return d !== undefined ? String(d) : ''; };

/* ---------- tempo e timers ---------- */
var T0 = N.now();
G.performance = { now: function () { return N.now() - T0; }, timeOrigin: Date.now(), mark: function () {}, measure: function () {}, getEntriesByName: function () { return []; } };
var __timers = [];          /* {id, t, fn, args, iv} */
var __timerId = 1;
function __addTimer(fn, ms, args, iv) {
  ms = +ms || 0; if (ms < 0) ms = 0;
  var id = __timerId++;
  __timers.push({ id: id, t: N.now() - T0 + ms, fn: fn, args: args, iv: iv ? Math.max(ms, 1) : 0 });
  return id;
}
G.setTimeout = function (fn, ms) { return __addTimer(fn, ms, Array.prototype.slice.call(arguments, 2), false); };
G.setInterval = function (fn, ms) { return __addTimer(fn, ms, Array.prototype.slice.call(arguments, 2), true); };
G.clearTimeout = G.clearInterval = function (id) {
  for (var i = 0; i < __timers.length; i++) if (__timers[i].id === id) { __timers.splice(i, 1); return; }
};
G.setImmediate = function (fn) { return __addTimer(fn, 0, Array.prototype.slice.call(arguments, 1), false); };
G.queueMicrotask = function (fn) { Promise.resolve().then(fn); };
function __runTimers(now) {
  var guard = 0;
  for (;;) {
    var best = -1;
    for (var i = 0; i < __timers.length; i++) if (__timers[i].t <= now && (best < 0 || __timers[i].t < __timers[best].t)) best = i;
    if (best < 0 || ++guard > 500) break;
    var t = __timers[best];
    if (t.iv) { t.t += t.iv; if (t.t < now - 250) t.t = now + t.iv; } else __timers.splice(best, 1);
    try {
      if (typeof t.fn === 'function') t.fn.apply(G, t.args); else (0, eval)(String(t.fn));
    } catch (e) { __reportError(e); }
    __drainJobs();
  }
}
var __raf = [], __rafId = 1;
G.requestAnimationFrame = G.webkitRequestAnimationFrame = function (fn) { var id = __rafId++; __raf.push({ id: id, fn: fn }); return id; };
G.cancelAnimationFrame = function (id) { for (var i = 0; i < __raf.length; i++) if (__raf[i].id === id) { __raf.splice(i, 1); return; } };
G.requestIdleCallback = function (fn) { return setTimeout(function () { fn({ didTimeout: false, timeRemaining: function () { return 5; } }); }, 1); };
G.cancelIdleCallback = G.clearTimeout;
function __drainJobs() { /* promessas sao executadas pelo C apos cada quadro; aqui nada */ }

function __reportError(e) {
  var msg = (e && e.stack) ? (e.name + ': ' + e.message + '\n' + e.stack) : String(e);
  if (G.onerror) { try { if (G.onerror(String(e && e.message || e), 'game', 0, 0, e) === true) return; } catch (e2) {} }
  __h2p_error(msg);
}
var __errorText = null, __errorTime = 0;
G.__h2p_error = function (msg) {
  N.log('[ERRO JS] ' + msg);
  __errorText = String(msg).split('\n').slice(0, 10);
  __errorTime = N.now();
};
var __toast = null, __toastTime = 0;
function __showToast(m) { __toast = m; __toastTime = N.now(); }

/* ---------- eventos ---------- */
function Event(type, init) {
  init = init || {};
  this.type = String(type); this.bubbles = !!init.bubbles; this.cancelable = !!init.cancelable;
  this.defaultPrevented = false; this.target = null; this.currentTarget = null; this.eventPhase = 0;
  this.timeStamp = performance.now(); this.isTrusted = false; this._stop = false; this._stopNow = false;
  this.composed = false; this.detail = init.detail;
}
Event.prototype.preventDefault = function () { if (this.cancelable !== false) this.defaultPrevented = true; this.returnValue = false; };
Event.prototype.stopPropagation = function () { this._stop = true; this.cancelBubble = true; };
Event.prototype.stopImmediatePropagation = function () { this._stop = true; this._stopNow = true; };
Event.prototype.composedPath = function () { var p = [], n = this.target; while (n) { p.push(n); n = n.parentNode || (n === document ? G : null); } return p; };
Event.NONE = 0; Event.CAPTURING_PHASE = 1; Event.AT_TARGET = 2; Event.BUBBLING_PHASE = 3;
function __subEvent(name, fields) {
  var C = function (type, init) {
    Event.call(this, type, init); init = init || {};
    for (var k in fields) this[k] = (init[k] !== undefined) ? init[k] : fields[k];
  };
  C.prototype = Object.create(Event.prototype); C.prototype.constructor = C;
  Object.defineProperty(C, 'name', { value: name });
  G[name] = C; return C;
}
G.Event = Event;
__subEvent('CustomEvent', { detail: null });
__subEvent('UIEvent', { view: null, detail: 0 });
__subEvent('KeyboardEvent', { key: '', code: '', keyCode: 0, which: 0, charCode: 0, location: 0, repeat: false, ctrlKey: false, shiftKey: false, altKey: false, metaKey: false, isComposing: false });
G.KeyboardEvent.prototype.getModifierState = function () { return false; };
var __mouseFields = { clientX: 0, clientY: 0, pageX: 0, pageY: 0, screenX: 0, screenY: 0, offsetX: 0, offsetY: 0, x: 0, y: 0, movementX: 0, movementY: 0, button: 0, buttons: 0, ctrlKey: false, shiftKey: false, altKey: false, metaKey: false, relatedTarget: null };
__subEvent('MouseEvent', __mouseFields);
var __pf = {}; for (var __k in __mouseFields) __pf[__k] = __mouseFields[__k];
__pf.pointerId = 1; __pf.pointerType = 'mouse'; __pf.isPrimary = true; __pf.pressure = 0; __pf.width = 1; __pf.height = 1;
__subEvent('PointerEvent', __pf);
__subEvent('WheelEvent', { deltaX: 0, deltaY: 0, deltaZ: 0, deltaMode: 0, clientX: 0, clientY: 0 });
__subEvent('TouchEvent', { touches: [], targetTouches: [], changedTouches: [], ctrlKey: false, shiftKey: false, altKey: false, metaKey: false });
__subEvent('FocusEvent', { relatedTarget: null });
__subEvent('GamepadEvent', { gamepad: null });
__subEvent('ProgressEvent', { loaded: 0, total: 0, lengthComputable: false });
__subEvent('ErrorEvent', { message: '', filename: '', lineno: 0, colno: 0, error: null });
G.MouseEvent.prototype.getModifierState = G.KeyboardEvent.prototype.getModifierState;
G.PointerEvent.prototype.getModifierState = G.KeyboardEvent.prototype.getModifierState;

function EventTarget() {}
EventTarget.prototype.addEventListener = function (type, fn, opt) {
  if (!fn) return;
  var cap = typeof opt === 'boolean' ? opt : !!(opt && opt.capture);
  var once = !!(opt && typeof opt === 'object' && opt.once);
  if (!this._ls) Object.defineProperty(this, '_ls', { value: {}, writable: true, enumerable: false });
  var l = this._ls[type] || (this._ls[type] = []);
  for (var i = 0; i < l.length; i++) if (l[i].fn === fn && l[i].cap === cap) return;
  l.push({ fn: fn, cap: cap, once: once });
  if (type === 'gamepadconnected' && this === G) __gpAnnounce(fn);
};
EventTarget.prototype.removeEventListener = function (type, fn, opt) {
  if (!this._ls || !this._ls[type]) return;
  var cap = typeof opt === 'boolean' ? opt : !!(opt && opt.capture);
  var l = this._ls[type];
  for (var i = 0; i < l.length; i++) if (l[i].fn === fn && l[i].cap === cap) { l.splice(i, 1); return; }
};
function __invoke(node, ev, capPhase) {
  ev.currentTarget = node;
  var l = node._ls && node._ls[ev.type];
  if (l && l.length) {
    l = l.slice();
    for (var i = 0; i < l.length; i++) {
      var e = l[i];
      if (ev.eventPhase !== 2 && e.cap !== capPhase) continue;
      if (e.once) node.removeEventListener(ev.type, e.fn, e.cap);
      try {
        var r = (typeof e.fn === 'function') ? e.fn.call(node, ev) : e.fn.handleEvent(ev);
        if (r === false) ev.preventDefault();
      } catch (err) { __reportError(err); }
      if (ev._stopNow) return;
    }
  }
  if (!capPhase) {
    var h = node['on' + ev.type];
    if (typeof h === 'function') {
      try { var r2 = h.call(node, ev); if (r2 === false) ev.preventDefault(); } catch (err) { __reportError(err); }
    }
  }
}
EventTarget.prototype.dispatchEvent = function (ev) {
  ev.target = this;
  var path = [];
  var n = this.parentNode || (this === document ? G : null);
  while (n) { path.push(n); n = n.parentNode || (n === document ? G : null); }
  ev.eventPhase = 1;
  for (var i = path.length - 1; i >= 0 && !ev._stop; i--) __invoke(path[i], ev, true);
  if (!ev._stop) { ev.eventPhase = 2; __invoke(this, ev, false); }
  if (ev.bubbles) {
    ev.eventPhase = 3;
    for (var j = 0; j < path.length && !ev._stop; j++) __invoke(path[j], ev, false);
  }
  ev.eventPhase = 0; ev.currentTarget = null;
  return !ev.defaultPrevented;
};
G.EventTarget = EventTarget;
G.addEventListener = function (t, f, o) { return EventTarget.prototype.addEventListener.call(G, t, f, o); };
G.removeEventListener = function (t, f, o) { return EventTarget.prototype.removeEventListener.call(G, t, f, o); };
G.dispatchEvent = function (ev) { ev.target = G; ev.eventPhase = 2; __invoke(G, ev, false); return !ev.defaultPrevented; };

/* ---------- cores ---------- */
var __named = {};
('aliceblue f0f8ff antiquewhite faebd7 aqua 00ffff aquamarine 7fffd4 azure f0ffff beige f5f5dc bisque ffe4c4 black 000000 blanchedalmond ffebcd blue 0000ff blueviolet 8a2be2 brown a52a2a burlywood deb887 cadetblue 5f9ea0 chartreuse 7fff00 chocolate d2691e coral ff7f50 cornflowerblue 6495ed cornsilk fff8dc crimson dc143c cyan 00ffff darkblue 00008b darkcyan 008b8b darkgoldenrod b8860b darkgray a9a9a9 darkgrey a9a9a9 darkgreen 006400 darkkhaki bdb76b darkmagenta 8b008b darkolivegreen 556b2f darkorange ff8c00 darkorchid 9932cc darkred 8b0000 darksalmon e9967a darkseagreen 8fbc8f darkslateblue 483d8b darkslategray 2f4f4f darkslategrey 2f4f4f darkturquoise 00ced1 darkviolet 9400d3 deeppink ff1493 deepskyblue 00bfff dimgray 696969 dimgrey 696969 dodgerblue 1e90ff firebrick b22222 floralwhite fffaf0 forestgreen 228b22 fuchsia ff00ff gainsboro dcdcdc ghostwhite f8f8ff gold ffd700 goldenrod daa520 gray 808080 grey 808080 green 008000 greenyellow adff2f honeydew f0fff0 hotpink ff69b4 indianred cd5c5c indigo 4b0082 ivory fffff0 khaki f0e68c lavender e6e6fa lavenderblush fff0f5 lawngreen 7cfc00 lemonchiffon fffacd lightblue add8e6 lightcoral f08080 lightcyan e0ffff lightgoldenrodyellow fafad2 lightgray d3d3d3 lightgrey d3d3d3 lightgreen 90ee90 lightpink ffb6c1 lightsalmon ffa07a lightseagreen 20b2aa lightskyblue 87cefa lightslategray 778899 lightslategrey 778899 lightsteelblue b0c4de lightyellow ffffe0 lime 00ff00 limegreen 32cd32 linen faf0e6 magenta ff00ff maroon 800000 mediumaquamarine 66cdaa mediumblue 0000cd mediumorchid ba55d3 mediumpurple 9370db mediumseagreen 3cb371 mediumslateblue 7b68ee mediumspringgreen 00fa9a mediumturquoise 48d1cc mediumvioletred c71585 midnightblue 191970 mintcream f5fffa mistyrose ffe4e1 moccasin ffe4b5 navajowhite ffdead navy 000080 oldlace fdf5e6 olive 808000 olivedrab 6b8e23 orange ffa500 orangered ff4500 orchid da70d6 palegoldenrod eee8aa palegreen 98fb98 paleturquoise afeeee palevioletred db7093 papayawhip ffefd5 peachpuff ffdab9 peru cd853f pink ffc0cb plum dda0dd powderblue b0e0e6 purple 800080 rebeccapurple 663399 red ff0000 rosybrown bc8f8f royalblue 4169e1 saddlebrown 8b4513 salmon fa8072 sandybrown f4a460 seagreen 2e8b57 seashell fff5ee sienna a0522d silver c0c0c0 skyblue 87ceeb slateblue 6a5acd slategray 708090 slategrey 708090 snow fffafa springgreen 00ff7f steelblue 4682b4 tan d2b48c teal 008080 thistle d8bfd8 tomato ff6347 turquoise 40e0d0 violet ee82ee wheat f5deb3 white ffffff whitesmoke f5f5f5 yellow ffff00 yellowgreen 9acd32').split(' ').forEach(function (v, i, a) {
  if (i % 2 === 0) { var h = parseInt(a[i + 1], 16); __named[v] = [(h >> 16) & 255, (h >> 8) & 255, h & 255, 1]; }
});
__named.transparent = [0, 0, 0, 0];
var __colorCache = new Map();
function __hsl(h, s, l) {
  h = ((h % 360) + 360) % 360 / 360;
  function f(n) { var k = (n + h * 12) % 12; var a = s * Math.min(l, 1 - l); return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); }
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}
function __num(s, scale) { s = s.trim(); if (s.charAt(s.length - 1) === '%') return parseFloat(s) * scale / 100; return parseFloat(s); }
/* devolve [r,g,b,a] (rgb 0..255, a 0..1) ou null */
/* Intl minimo (o QuickJS nao tem). Sem Segmenter: as bibliotecas usam o caminho alternativo. */
if (typeof G.Intl === 'undefined') {
  (function () {
    var NF = function (loc, o) { this._o = o || {}; };
    NF.prototype.format = function (n) {
      var o = this._o, d = o.maximumFractionDigits;
      var s = d !== undefined ? (+n).toFixed(Math.min(20, d)).replace(/\.?0+$/, '') : String(+n);
      if (o.minimumFractionDigits) s = (+n).toFixed(o.minimumFractionDigits);
      if (o.useGrouping !== false) { var p = s.split('.'); p[0] = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ','); s = p.join('.'); }
      if (o.style === 'percent') s = (n * 100).toFixed(o.maximumFractionDigits || 0) + '%';
      return s;
    };
    NF.prototype.formatToParts = function (n) { return [{ type: 'integer', value: this.format(n) }]; };
    NF.prototype.resolvedOptions = function () { return { locale: 'pt-BR', numberingSystem: 'latn' }; };
    var DF = function (loc, o) { this._o = o || {}; };
    DF.prototype.format = function (d) { d = d === undefined ? new Date() : new Date(d); return d.toLocaleString(); };
    DF.prototype.formatToParts = function (d) { return [{ type: 'literal', value: this.format(d) }]; };
    DF.prototype.resolvedOptions = function () { return { locale: 'pt-BR', timeZone: 'UTC', calendar: 'gregory' }; };
    var CO = function (loc, o) { this._o = o || {}; };
    CO.prototype.compare = function (a, b) { a = String(a); b = String(b); if (this._o.sensitivity === 'base' || this._o.sensitivity === 'accent') { a = a.toLowerCase(); b = b.toLowerCase(); } return a < b ? -1 : a > b ? 1 : 0; };
    CO.prototype.resolvedOptions = function () { return { locale: 'pt-BR' }; };
    var PR = function () {};
    PR.prototype.select = function (n) { return n === 1 ? 'one' : 'other'; };
    var mk = function (C) { var f = function (l, o) { return new C(l, o); }; f.prototype = C.prototype; f.supportedLocalesOf = function (l) { return [].concat(l || []); }; return f; };
    G.Intl = { NumberFormat: mk(NF), DateTimeFormat: mk(DF), Collator: mk(CO), PluralRules: mk(PR), getCanonicalLocales: function (l) { return [].concat(l || []); } };
  })();
}
function parseColor(str) {
  if (str == null) return null;
  if (typeof str !== 'string') str = String(str);
  var c = __colorCache.get(str);
  if (c !== undefined) return c;
  var s = str.trim().toLowerCase(), r = null;
  var fm = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*(\d*\.?\d+)\s*)?\)$/.exec(s);
  if (fm) {
    r = [Math.min(255, +fm[1]), Math.min(255, +fm[2]), Math.min(255, +fm[3]), fm[4] === undefined ? 1 : Math.max(0, Math.min(1, +fm[4]))];
    if (__colorCache.size > 2000) __colorCache.clear();
    __colorCache.set(str, r);
    return r;
  }
  if (s.charAt(0) === '#') {
    var h = s.slice(1);
    if (h.length === 3 || h.length === 4) {
      r = [parseInt(h[0] + h[0], 16), parseInt(h[1] + h[1], 16), parseInt(h[2] + h[2], 16), h.length === 4 ? parseInt(h[3] + h[3], 16) / 255 : 1];
    } else if (h.length === 6 || h.length === 8) {
      r = [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16), h.length === 8 ? parseInt(h.substr(6, 2), 16) / 255 : 1];
    }
    if (r && r.some(isNaN)) r = null;
  } else if (__named[s]) r = __named[s];
  else {
    var m = /^(rgba?|hsla?)\(([^)]*)\)$/.exec(s);
    if (m) {
      var parts = m[2].replace(/\s*\/\s*/, ',').split(/\s*,\s*|\s+/).filter(function (x) { return x.length; });
      var a = parts.length > 3 ? __num(parts[3], 1) : 1;
      if (m[1].charAt(0) === 'r') r = [__num(parts[0], 255), __num(parts[1], 255), __num(parts[2], 255), a];
      else { var rgb = __hsl(parseFloat(parts[0]) * (/turn/.test(parts[0]) ? 360 : /rad/.test(parts[0]) ? 180 / Math.PI : 1), __num(parts[1], 1) / (parts[1].indexOf('%') >= 0 ? 1 : 100), __num(parts[2], 1) / (parts[2].indexOf('%') >= 0 ? 1 : 100)); r = [rgb[0], rgb[1], rgb[2], a]; }
      for (var i = 0; i < 4; i++) { if (isNaN(r[i])) { r = null; break; } }
      if (r) { r[0] = Math.max(0, Math.min(255, r[0])); r[1] = Math.max(0, Math.min(255, r[1])); r[2] = Math.max(0, Math.min(255, r[2])); r[3] = Math.max(0, Math.min(1, r[3])); }
    }
  }
  if (__colorCache.size > 2000) __colorCache.clear();
  __colorCache.set(str, r);
  return r;
}

/* ---------- caminhos ---------- */
function resolvePath(p, base) {
  p = String(p).trim();
  if (/^(https?:)?\/\//i.test(p)) { var u = p.replace(/^(https?:)?\/\/[^/]*\//i, ''); p = u; base = ''; }
  p = p.replace(/^file:\/\/\/?/i, '');
  p = p.split('#')[0].split('?')[0];
  try { p = decodeURIComponent(p); } catch (e) {}
  p = p.replace(/\\/g, '/');
  var parts;
  if (p.charAt(0) === '/') parts = [];
  else parts = (base || '').split('/').slice(0, -1);
  p.split('/').forEach(function (s) {
    if (s === '' || s === '.') return;
    if (s === '..') parts.pop(); else parts.push(s);
  });
  return parts.join('/');
}
var __docBase = MANIFEST.html || 'index.html';
