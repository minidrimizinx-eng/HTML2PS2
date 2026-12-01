/* ==== entrada: controle do PS2 -> teclado / mouse / toque / Gamepad API ==== */
var PADB = { select: 0x0001, l3: 0x0002, r3: 0x0004, start: 0x0008, up: 0x0010, right: 0x0020, down: 0x0040, left: 0x0080,
  l2: 0x0100, r2: 0x0200, l1: 0x0400, r1: 0x0800, triangle: 0x1000, circle: 0x2000, cross: 0x4000, square: 0x8000 };
var KEYS = {
  ArrowUp: ['ArrowUp', 38], ArrowDown: ['ArrowDown', 40], ArrowLeft: ['ArrowLeft', 37], ArrowRight: ['ArrowRight', 39],
  Space: [' ', 32], Enter: ['Enter', 13], Escape: ['Escape', 27], Tab: ['Tab', 9], Backspace: ['Backspace', 8],
  ShiftLeft: ['Shift', 16], ShiftRight: ['Shift', 16], ControlLeft: ['Control', 17], ControlRight: ['Control', 17], AltLeft: ['Alt', 18]
};
'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').forEach(function (c) { KEYS['Key' + c] = [c.toLowerCase(), c.charCodeAt(0)]; });
for (var __d = 0; __d <= 9; __d++) KEYS['Digit' + __d] = [String(__d), 48 + __d];
for (var __f = 1; __f <= 12; __f++) KEYS['F' + __f] = ['F' + __f, 111 + __f];
var DEFAULT_MAP = {
  up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'], left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'],
  cross: ['Space', 'mouse'], circle: ['KeyX'], square: ['KeyZ'], triangle: ['KeyC'],
  l1: ['KeyQ'], r1: ['KeyE'], l2: ['ShiftLeft'], r2: ['KeyF'],
  start: ['Enter'], select: ['Escape'], l3: [], r3: ['mouse2']
};
var MAP = {};
(function () {
  var user = CFG.controles || {};
  for (var k in DEFAULT_MAP) {
    var v = user[k] !== undefined ? user[k] : DEFAULT_MAP[k];
    if (typeof v === 'string') v = v ? [v] : [];
    MAP[k] = v.map(function (x) { return x === ' ' ? 'Space' : x; });
  }
})();
/* estado */
var __keyDown = {};         /* code -> {t: inicio, next: proximo repeat} */
var __prevBtn = 0;
var __cursor = { x: SW / 2, y: SH / 2, shown: false, last: -1e9, down: false, down2: false };
var __hoverEl = null, __activeEl = null;
function __isHovered(el) { var n = __hoverEl; while (n) { if (n === el) return true; n = n.parentNode; } return false; }
function __isActive(el) { var n = __activeEl; while (n) { if (n === el) return true; n = n.parentNode; } return false; }
function __hasListeners(types) {
  var targets = [G, document, document.body, document.documentElement, document.activeElement];
  for (var i = 0; i < targets.length; i++) {
    var t = targets[i]; if (!t) continue;
    for (var j = 0; j < types.length; j++) { if ((t._ls && t._ls[types[j]] && t._ls[types[j]].length) || typeof t['on' + types[j]] === 'function') return true; }
  }
  return false;
}
var __anyKeyListeners = false, __anyTouch = false;
function __keyEvent(type, code, repeat) {
  var k = KEYS[code] || [code, 0];
  var ev = new KeyboardEvent(type, { key: k[0], code: code, keyCode: k[1], which: k[1], charCode: type === 'keypress' ? k[1] : 0, repeat: !!repeat, bubbles: true, cancelable: true, shiftKey: !!__keyDown.ShiftLeft, ctrlKey: !!__keyDown.ControlLeft });
  ev.isTrusted = true;
  var tgt = document.activeElement || document.body || document.documentElement || document;
  tgt.dispatchEvent(ev);
  return ev;
}
function __press(code, now) {
  if (__keyDown[code]) return;
  __keyDown[code] = { t: now, next: now + 500 };
  var ev = __keyEvent('keydown', code, false);
  if (!ev.defaultPrevented && (KEYS[code] && (KEYS[code][0].length === 1 || code === 'Enter'))) __keyEvent('keypress', code, false);
  /* Enter/Espaco em <button> focado = clique */
  var ae = document.activeElement;
  if ((code === 'Enter' || code === 'Space') && ae && ae._tag === 'button' && !ev.defaultPrevented) ae.click();
}
function __release(code) {
  if (!__keyDown[code]) return;
  delete __keyDown[code];
  __keyEvent('keyup', code, false);
}
function __mouseInit(type, btn, extra) {
  var p = __toPage(__cursor.x, __cursor.y);
  var o = { bubbles: true, cancelable: true, clientX: p[0], clientY: p[1], pageX: p[0], pageY: p[1], screenX: __cursor.x, screenY: __cursor.y, x: p[0], y: p[1], button: btn || 0,
    buttons: (__cursor.down ? 1 : 0) | (__cursor.down2 ? 2 : 0) };
  if (extra) for (var k in extra) o[k] = extra[k];
  return o;
}
function __mouseDispatch(C, type, btn, extra) {
  var p = __toPage(__cursor.x, __cursor.y);
  __ensureLayout();
  var tgt = __pointerLocked && document.pointerLockElement ? document.pointerLockElement : __hitTest(p[0], p[1]);
  var init = __mouseInit(type, btn, extra);
  var ev = new C(type, init);
  ev.isTrusted = true;
  if (tgt && tgt._box) { var r = __screenRect(tgt._box); ev.offsetX = p[0] - r[0]; ev.offsetY = p[1] - r[1]; }
  (tgt || document).dispatchEvent(ev);
  return { ev: ev, tgt: tgt };
}
function __touchList(tgt) {
  var p = __toPage(__cursor.x, __cursor.y);
  var t = { identifier: 0, target: tgt, clientX: p[0], clientY: p[1], pageX: p[0], pageY: p[1], screenX: __cursor.x, screenY: __cursor.y, radiusX: 10, radiusY: 10, force: 1 };
  var l = [t]; l.item = function (i) { return l[i] || null; };
  return l;
}
function __emptyList() { var l = []; l.item = function () { return null; }; return l; }
var __touchTarget = null;
function __pointerDown(btn) {
  if (btn === 0) __cursor.down = true; else __cursor.down2 = true;
  var r = __mouseDispatch(PointerEvent, 'pointerdown', btn, { pointerType: __anyTouch ? 'touch' : 'mouse', pressure: 0.5, isPrimary: true });
  var prevented = r.ev.defaultPrevented;
  var tgt = r.tgt;
  if (btn === 0 && __anyTouch) {
    __touchTarget = tgt;
    var tl = __touchList(tgt);
    var te = new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: tl, targetTouches: tl, changedTouches: tl });
    tgt.dispatchEvent(te);
    if (te.defaultPrevented) prevented = true;
  }
  if (!prevented || !__anyTouch) __mouseDispatch(MouseEvent, 'mousedown', btn);
  __activeEl = tgt; if (__hasHover) __invalidateAll();
  if (tgt && tgt.focus && /^(button|input|select|textarea|a)$/.test(tgt._tag)) tgt.focus();
  __downTarget = tgt; __downPrevented = prevented;
}
var __downTarget = null, __downPrevented = false;
function __pointerUp(btn) {
  if (btn === 0) __cursor.down = false; else __cursor.down2 = false;
  var r = __mouseDispatch(PointerEvent, 'pointerup', btn, { pointerType: __anyTouch ? 'touch' : 'mouse', pressure: 0, isPrimary: true });
  var prevented = __downPrevented;
  if (btn === 0 && __anyTouch && __touchTarget) {
    var tl = __touchList(__touchTarget);
    var te = new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: __emptyList(), targetTouches: __emptyList(), changedTouches: tl });
    __touchTarget.dispatchEvent(te);
    if (te.defaultPrevented) prevented = true;
    __touchTarget = null;
  }
  if (!prevented || !__anyTouch) {
    var u = __mouseDispatch(MouseEvent, 'mouseup', btn);
    if (btn === 0) { var c = __mouseDispatch(MouseEvent, 'click', 0, { detail: 1 }); __defaultAction(c.tgt, c.ev); }
    else if (btn === 2) __mouseDispatch(MouseEvent, 'contextmenu', 2);
  }
  __activeEl = null; if (__hasHover) __invalidateAll();
}
function __defaultAction(tgt, ev) {
  if (ev.defaultPrevented || !tgt) return;
  var n = tgt;
  while (n && n.nodeType === 1) {
    if (n._tag === 'input') { var ty = (n._attrs.type || '').toLowerCase(); if (ty === 'checkbox') { n.checked = !n.checked; n.dispatchEvent(new Event('change', { bubbles: true })); n.dispatchEvent(new Event('input', { bubbles: true })); } else if (ty === 'radio') { n.checked = true; n.dispatchEvent(new Event('change', { bubbles: true })); } return; }
    if (n._tag === 'label' && n._attrs['for']) { var t = document.getElementById(n._attrs['for']); if (t && t !== tgt) t.click(); return; }
    if (n._tag === 'button' && (n._attrs.type || 'submit') === 'submit') { var f = n.closest('form'); if (f) { var se = new Event('submit', { bubbles: true, cancelable: true }); f.dispatchEvent(se); } return; }
    if (n._tag === 'a' && n._attrs.href && /^#/.test(n._attrs.href) === false && !/^javascript:/i.test(n._attrs.href)) { console.log('link ignorado no PS2: ' + n._attrs.href); return; }
    if (n._tag === 'a' && /^javascript:/i.test(n._attrs.href || '')) { try { (0, eval)(decodeURIComponent(n._attrs.href.slice(11))); } catch (e) { __reportError(e); } return; }
    n = n.parentNode;
  }
}
function __moveCursor(dx, dy) {
  var ox = __cursor.x, oy = __cursor.y;
  if (!__pointerLocked) {
    __cursor.x = Math.max(0, Math.min(SW - 1, __cursor.x + dx));
    __cursor.y = Math.max(0, Math.min(SH - 1, __cursor.y + dy));
  }
  var mx = __pointerLocked ? dx : __cursor.x - ox, my = __pointerLocked ? dy : __cursor.y - oy;
  if (!mx && !my) return;
  var p = __toPage(__cursor.x, __cursor.y);
  __ensureLayout();
  var tgt = __pointerLocked && document.pointerLockElement ? document.pointerLockElement : __hitTest(p[0], p[1]);
  if (tgt !== __hoverEl) {
    var old = __hoverEl; __hoverEl = tgt;
    if (old) { old.dispatchEvent(new MouseEvent('mouseout', __mouseInit('mouseout', 0, { relatedTarget: tgt }))); old.dispatchEvent(new MouseEvent('mouseleave', __mouseInit('mouseleave', 0, { bubbles: false }))); old.dispatchEvent(new PointerEvent('pointerleave', __mouseInit('pointerleave', 0, { bubbles: false }))); }
    if (tgt) { tgt.dispatchEvent(new MouseEvent('mouseover', __mouseInit('mouseover', 0, { relatedTarget: old }))); tgt.dispatchEvent(new MouseEvent('mouseenter', __mouseInit('mouseenter', 0, { bubbles: false }))); tgt.dispatchEvent(new PointerEvent('pointerenter', __mouseInit('pointerenter', 0, { bubbles: false }))); }
    if (__hasHover) __invalidateAll();
  }
  __mouseDispatch(PointerEvent, 'pointermove', 0, { movementX: mx, movementY: my, pointerType: __anyTouch ? 'touch' : 'mouse' });
  __mouseDispatch(MouseEvent, 'mousemove', 0, { movementX: mx, movementY: my });
  if (__anyTouch && __touchTarget) {
    var tl = __touchList(__touchTarget);
    __touchTarget.dispatchEvent(new TouchEvent('touchmove', { bubbles: true, cancelable: true, touches: tl, targetTouches: tl, changedTouches: tl }));
  }
}

/* Gamepad API */
var __gp = [null, null];
var __gpAnnounced = false;
function __mkGamepad(i) {
  var bt = []; for (var k = 0; k < 17; k++) bt.push({ pressed: false, touched: false, value: 0 });
  return { id: 'PS2 DualShock 2 (STANDARD GAMEPAD Vendor: 054c Product: 0005)', index: i, connected: true, mapping: 'standard', timestamp: 0, buttons: bt, axes: [0, 0, 0, 0],
    vibrationActuator: { type: 'dual-rumble', playEffect: function () { return Promise.resolve('complete'); }, reset: function () { return Promise.resolve('complete'); } },
    hapticActuators: [] };
}
var __gpPolledAt = -1e9, __gpPollCount = 0;
function __gpList() { __gpPolledAt = G.performance.now(); __gpPollCount++; return [__gp[0], __gp[1], null, null]; }
/* o jogo le o controle sozinho? entao os botoes nao viram teclado (evita comando duplicado) */
function __gameUsesGamepad(now) {
  var m = CFG.teclado;
  if (m === true || m === 'sim') return false;
  if (m === false || m === 'nao' || m === 'não') return true;
  return __gpPollCount > 30 && G.performance.now() - __gpPolledAt < 1000;
}
function __gpAnnounce(fn) {
  if (!__gpAnnounced) return;
  for (var i = 0; i < 2; i++) if (__gp[i]) { (function (g) { setTimeout(function () { try { var e = new GamepadEvent('gamepadconnected', { gamepad: g }); e.gamepad = g; fn.call(G, e); } catch (er) { __reportError(er); } }, 0); })(__gp[i]); }
}
var STD = [PADB.cross, PADB.circle, PADB.square, PADB.triangle, PADB.l1, PADB.r1, PADB.l2, PADB.r2, PADB.select, PADB.start, PADB.l3, PADB.r3, PADB.up, PADB.down, PADB.left, PADB.right];
function __axis(v) { var f = (v - 128) / 127; if (Math.abs(f) < 0.12) return 0; return Math.max(-1, Math.min(1, f)); }

function __pollInput(now) {
  __anyKeyListeners = __hasListeners(['keydown', 'keyup', 'keypress']);
  __anyTouch = __hasListeners(['touchstart', 'touchend', 'touchmove']) || !!(document.querySelector && __touchOnElements());
  var mainBtn = 0, rx = 128, ry = 128;
  for (var port = 0; port < 2; port++) {
    var st = N.pad(port);
    var ok = st[0], btn = st[1];
    if (!ok) {
      if (__gp[port]) { var gp0 = __gp[port]; __gp[port] = null; gp0.connected = false; var de = new GamepadEvent('gamepaddisconnected', { gamepad: gp0 }); de.gamepad = gp0; G.dispatchEvent(de); }
      continue;
    }
    if (!__gp[port]) {
      __gp[port] = __mkGamepad(port);
      if (__gpAnnounced) { var ce = new GamepadEvent('gamepadconnected', { gamepad: __gp[port] }); ce.gamepad = __gp[port]; G.dispatchEvent(ce); }
    }
    var g = __gp[port];
    g.timestamp = now;
    for (var b = 0; b < 16; b++) { var pr = !!(btn & STD[b]); g.buttons[b].pressed = pr; g.buttons[b].touched = pr; g.buttons[b].value = pr ? 1 : 0; }
    g.axes[0] = __axis(st[2]); g.axes[1] = __axis(st[3]); g.axes[2] = __axis(st[4]); g.axes[3] = __axis(st[5]);
    if (port === 0) {
      /* L3 + R3 juntos: troca o painel de diagnostico (desligado > FPS > detalhe > grafico) */
      var both = (btn & (PADB.l3 | PADB.r3)) === (PADB.l3 | PADB.r3);
      if (both && !__diagCombo && CFG.diagnostico !== false) { __diagMode = (__diagMode + 1) % 4; __toast = ['Diagnostico: desligado', 'Diagnostico: FPS', 'Diagnostico: detalhe', 'Diagnostico: grafico'][__diagMode]; __toastTime = now; }
      __diagCombo = both;
      if (both) btn &= ~(PADB.l3 | PADB.r3);
      mainBtn = btn;
      /* analogico esquerdo -> direcionais */
      if (st[2] < 64) mainBtn |= PADB.left; if (st[2] > 192) mainBtn |= PADB.right;
      if (st[3] < 64) mainBtn |= PADB.up; if (st[3] > 192) mainBtn |= PADB.down;
      rx = st[4]; ry = st[5];
    }
  }
  /* cursor no analogico direito */
  var ax = rx - 128, ay = ry - 128;
  if (Math.abs(ax) < 24) ax = 0; if (Math.abs(ay) < 24) ay = 0;
  if (ax || ay) {
    var sp = function (v) { var f = (Math.abs(v) - 24) / 103; return (v < 0 ? -1 : 1) * (1 + f * f * 9); };
    __cursor.shown = true; __cursor.last = now;
    __moveCursor(ax ? sp(ax) : 0, ay ? sp(ay) : 0);
  } else if (now - __cursor.last > 4000) __cursor.shown = false;
  /* botoes -> teclas/mouse */
  var gpMode = __gameUsesGamepad(now);
  if (gpMode && !__gpModeWas) { for (var hk in __keyDown) __release(hk); }
  __gpModeWas = gpMode;
  var changed = mainBtn ^ __prevBtn;
  var mouseMode = __cursor.shown || !__anyKeyListeners;
  for (var name in PADB) {
    var bit = PADB[name];
    var acts = MAP[name] || [];
    var down = !!(mainBtn & bit);
    if (changed & bit) {
      for (var i = 0; i < acts.length; i++) {
        var a = acts[i];
        if (a === 'mouse' || a === 'mouse2') {
          var bnum = a === 'mouse' ? 0 : 2;
          if (down) { if (mouseMode || a === 'mouse2') { __pointerDown(bnum); __mouseHeld[name] = true; } }
          else if (__mouseHeld[name]) { __pointerUp(bnum); __mouseHeld[name] = false; }
          continue;
        }
        /* Espaco nao e enviado junto com o clique quando o cursor esta ativo */
        if (down && __mouseHeld[name] && acts.indexOf('mouse') >= 0 && __anyKeyListeners) continue;
        if (gpMode) { if (!down && __keyDown[a]) __release(a); continue; }
        if (down) __press(a, now); else __release(a);
      }
    }
  }
  __prevBtn = mainBtn;
  /* auto-repeat de tecla segurada */
  for (var code in __keyDown) {
    var kd = __keyDown[code];
    if (now >= kd.next) { kd.next = now + 33; __keyEvent('keydown', code, true); }
  }
}
var __mouseHeld = {}, __gpModeWas = false;
var __touchCache = { gen: -1, v: false };
function __touchOnElements() {
  if (__touchCache.gen === __matchGen) return __touchCache.v;
  var found = !!__walk(document, function (n) { return !!((n._ls && (n._ls.touchstart || n._ls.touchend)) || n.ontouchstart || n.ontouchend); });
  __touchCache = { gen: __matchGen, v: found };
  return found;
}
/* elementos com listeners de teclado tambem contam */
var __origAdd = EventTarget.prototype.addEventListener;

/* ---------- sobreposicoes (cursor, erros) ---------- */
function __drawCursor() {
  if (!__cursor.shown || __pointerLocked) return;
  var x = __cursor.x, y = __cursor.y;
  var outline = [0, 0, 0, 17, 5, 13, 9, 20, 12, 19, 8, 12, 14, 12];
  var inner = [1.5, 3, 1.5, 14.5, 5.5, 11, 9, 17.5, 10.3, 17, 7, 10.8, 11.5, 10.8];
  function poly(p, c) { var t = []; for (var i = 0; i < p.length; i += 2) t.push(x + p[i], y + p[i + 1]); var idx = __triangulate(t); TBc = c; for (var j = 0; j < idx.length; j += 3) __tri(t[idx[j] * 2], t[idx[j] * 2 + 1], t[idx[j + 1] * 2], t[idx[j + 1] * 2 + 1], t[idx[j + 2] * 2], t[idx[j + 2] * 2 + 1]); __triFlush(); }
  poly(outline, [0, 0, 0, 255]);
  poly(inner, __cursor.down ? [255, 220, 80, 255] : [255, 255, 255, 255]);
}
function __drawOverlay(now) {
  var I = [1, 0, 0, 1, 0, 0];
  if (__errorText && now - __errorTime < 12000) {
    var lines = __errorText, h = 22 + lines.length * 17;
    N.quad(8, 8, SW - 8, 8, SW - 8, 8 + h, 8, 8 + h, 150, 0, 0, 225);
    __drawGlyphs('Erro no JavaScript do jogo:', 16, 26, 15, true, false, 255, 230, 120, 255, I, 0);
    for (var i = 0; i < lines.length; i++) {
      var s = lines[i]; if (s.length > 80) s = s.slice(0, 79) + '\u2026';
      __drawGlyphs(s, 16, 44 + i * 17, 13, false, false, 255, 255, 255, 255, I, 0);
    }
  }
  if (__toast && now - __toastTime < 4000) {
    var lines2 = String(__toast).split('\n').slice(0, 6), w = 0;
    lines2.forEach(function (l) { w = Math.max(w, __textWidth(l, 16, 0)); });
    w = Math.min(SW - 40, w + 32); var h2 = 20 + lines2.length * 20, x0 = (SW - w) / 2, y0 = (SH - h2) / 2;
    N.quad(x0, y0, x0 + w, y0, x0 + w, y0 + h2, x0, y0 + h2, 20, 20, 30, 235);
    lines2.forEach(function (l, i) { __drawGlyphs(l, x0 + 16, y0 + 26 + i * 20, 16, false, false, 255, 255, 255, 255, I, 0); });
  }
  if (__diagMode) __drawDiag(now, I);
}
/* ---- painel de diagnostico (HTML2PS2 NEXT) ---- */
var __diagMode = CFG.fps === 'grafico' ? 3 : (CFG.fps === 'detalhe' || CFG.fps === 2) ? 2 : CFG.fps ? 1 : 0, __diagCombo = false;
var __ftHist = new Float32Array(120), __ftPos = 0, __diagTxt = null, __diagAt = 0;
function __diagFrame(dt) { __ftHist[__ftPos] = dt; __ftPos = (__ftPos + 1) % 120; }
function __diagStats() {
  var a = Array.prototype.slice.call(__ftHist).filter(function (x) { return x > 0; });
  if (!a.length) return { avg: 0, min: 0, low: 0, worst: 0 };
  var sum = 0, worst = 0; a.forEach(function (x) { sum += x; if (x > worst) worst = x; });
  var s = a.slice().sort(function (x, y) { return y - x; }), k = Math.max(1, Math.floor(a.length / 100));
  var lowT = 0; for (var i = 0; i < k; i++) lowT += s[i];
  return { avg: 1000 / (sum / a.length), low: 1000 / (lowT / k), worst: worst };
}
function __diagLine(t, x, y, r, g, b, I) { __drawGlyphs(t, x + 1, y + 1, 13, false, false, 0, 0, 0, 200, I, 0); __drawGlyphs(t, x, y, 13, false, false, r, g, b, 255, I, 0); }
function __drawDiag(now, I) {
  var Y = [255, 255, 0];
  __drawGlyphs(Math.round(__fps) + ' fps', SW - 70, 20, 14, true, false, 255, 255, 0, 255, I, 0);
  if (__diagMode === 1) return;
  if (now - __diagAt > 500 || !__diagTxt) {
    __diagAt = now;
    var st = __diagStats(), m = N.mem ? N.mem(true) : [0, 0, 0], ss = N.stats ? N.stats() : [0, 0, 0, 0, 0], au = N.auInfo ? N.auInfo() : [0, 0, 0, 0, 0];
    __diagTxt = [
      'media ' + st.avg.toFixed(1) + '  1% ' + st.low.toFixed(1) + ' fps',
      'pior quadro ' + st.worst.toFixed(1) + ' ms',
      'entrada ' + __prof[0].toFixed(1) + '  jogo ' + __prof[1].toFixed(1),
      'dom ' + __prof[2].toFixed(1) + '  desenho ' + __prof[3].toFixed(1),
      'gpu ' + __prof[4].toFixed(1) + (__glOn ? '  webgl ' + __prof[5].toFixed(1) : '') + ' ms',
      'RAM ' + (m[0] / 1024).toFixed(1) + ' / 32 MB  (heap ' + (m[1] / 1024).toFixed(1) + ')',
      'tri ' + ss[0] + '  sprites ' + ss[1] + (ss[2] ? '  3D ' + ss[2] : ''),
      'texturas ' + ss[3] + ' (' + (ss[4] / 1024).toFixed(1) + ' MB extra)',
      au[0] ? 'som ' + au[1] + ' Hz  vozes ' + au[2] + ' (pico ' + au[3] + ')' + (au[4] ? '  falhas ' + au[4] : '') : (__auRate > 0 ? 'som pronto (nenhum tocou ainda)' : 'som desligado (opcao)')
    ];
  }
  var x0 = SW - 214, y0 = 32, h = __diagTxt.length * 15 + 8;
  N.quad(x0 - 6, y0, SW - 4, y0, SW - 4, y0 + h, x0 - 6, y0 + h, 0, 0, 0, 150);
  for (var k = 0; k < __diagTxt.length; k++) __diagLine(__diagTxt[k], x0, y0 + 16 + k * 15, Y[0], Y[1], Y[2], I);
  if (__diagMode === 3) {
    /* grafico dos ultimos 120 quadros: verde ate 16,7 ms (60 fps), amarelo ate 33,3 ms (30), vermelho acima */
    var gx = 8, gy = SH - 12, gh = 70, bw = 2;
    N.quad(gx - 4, gy - gh - 18, gx + 120 * bw + 4, gy - gh - 18, gx + 120 * bw + 4, gy + 4, gx - 4, gy + 4, 0, 0, 0, 160);
    for (var i = 0; i < 120; i++) {
      var v = __ftHist[(__ftPos + i) % 120]; if (!(v > 0)) continue;
      var hh = Math.min(gh, v / 50 * gh), c = v <= 17.5 ? [60, 220, 90] : v <= 34 ? [240, 200, 40] : [240, 60, 60];
      N.quad(gx + i * bw, gy - hh, gx + i * bw + bw, gy - hh, gx + i * bw + bw, gy, gx + i * bw, gy, c[0], c[1], c[2], 230);
    }
    var l60 = gy - 16.7 / 50 * gh, l30 = gy - 33.3 / 50 * gh;
    N.quad(gx, l60, gx + 240, l60, gx + 240, l60 + 1, gx, l60 + 1, 255, 255, 255, 120);
    N.quad(gx, l30, gx + 240, l30, gx + 240, l30 + 1, gx, l30 + 1, 255, 255, 255, 120);
    __diagLine('tempo de quadro (ms)  60fps / 30fps', gx, gy - gh - 5, 255, 255, 255, I);
  } else {
    for (var q = 0; q < __logTail.length; q++) __drawGlyphs(__logTail[q], 6, SH - 8 - (__logTail.length - q) * 14, 11, false, false, 255, 255, 160, 255, I, 0);
  }
}
var __fps = 60, __lastFrame = 0, __memTxt = '', __frameNo = 0;
