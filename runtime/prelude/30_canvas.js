/* ==== Canvas 2D ==== */
var __curTarget = -1;
function __target(id) { if (__curTarget !== id) { N.target(id); __curTarget = id; } }

/* ---------- lote de triangulos ---------- */
var TB = new Float32Array(6 * 2048), TBn = 0, TBc = [0, 0, 0, 255];
function __triFlush() { if (TBn) { N.tris(TB, TBn, TBc[0], TBc[1], TBc[2], TBc[3]); TBn = 0; } }
function __tri(x0, y0, x1, y1, x2, y2) {
  if (TBn === 2048) __triFlush();
  var o = TBn * 6; TB[o] = x0; TB[o + 1] = y0; TB[o + 2] = x1; TB[o + 3] = y1; TB[o + 4] = x2; TB[o + 5] = y2; TBn++;
}
/* lote com cor por vertice (gradientes) */
var TC = new Float32Array(18 * 1024), TCn = 0;
function __triCFlush() { if (TCn) { N.trisC(TC, TCn); TCn = 0; } }
function __triC(x0, y0, c0, x1, y1, c1, x2, y2, c2) {
  if (TCn === 1024) __triCFlush();
  var o = TCn * 18;
  TC[o] = x0; TC[o + 1] = y0; TC[o + 2] = c0[0]; TC[o + 3] = c0[1]; TC[o + 4] = c0[2]; TC[o + 5] = c0[3];
  TC[o + 6] = x1; TC[o + 7] = y1; TC[o + 8] = c1[0]; TC[o + 9] = c1[1]; TC[o + 10] = c1[2]; TC[o + 11] = c1[3];
  TC[o + 12] = x2; TC[o + 13] = y2; TC[o + 14] = c2[0]; TC[o + 15] = c2[1]; TC[o + 16] = c2[2]; TC[o + 17] = c2[3];
  TCn++;
}

/* ---------- fonte ---------- */
var FONT = null, GLYPH = null;
function __fontInit() {
  if (FONT) return;
  FONT = N.font();
  GLYPH = new Map();
  var g = FONT.glyphs;
  for (var i = 0; i < g.length; i += 8) GLYPH.set(g[i], i);
  FONT.q = GLYPH.get(63);
}
var __fontCache = new Map();
function __parseFont(f) {
  var c = __fontCache.get(f);
  if (c) return c;
  var size = 10, bold = false, italic = false;
  var m = /(\d*\.?\d+)\s*(px|pt|em|rem|%)/i.exec(f);
  if (m) { size = parseFloat(m[1]); var u = m[2].toLowerCase(); if (u === 'pt') size *= 4 / 3; else if (u === 'em' || u === 'rem') size *= 16; else if (u === '%') size *= 0.16; }
  if (/\bbold\b|\b[6-9]00\b|\bbolder\b/i.test(f)) bold = true;
  if (/\bitalic\b|\boblique\b/i.test(f)) italic = true;
  c = { size: size, bold: bold, italic: italic, mono: /monospace|courier|consol|mono/i.test(f) };
  __fontCache.set(f, c);
  return c;
}
var __measureCache = new Map();
function __textWidth(str, size, spacing) {
  __fontInit();
  var key = str + '\u0000' + size + '\u0000' + (spacing || 0);
  var w = __measureCache.get(key);
  if (w !== undefined) return w;
  var g = FONT.glyphs, adv = 0, sc = size / FONT.size;
  for (var i = 0; i < str.length; i++) {
    var gi = GLYPH.get(str.charCodeAt(i)); if (gi === undefined) gi = FONT.q;
    adv += g[gi + 7] / 64 * sc + (spacing || 0);
  }
  if (__measureCache.size > 4000) __measureCache.clear();
  __measureCache.set(key, adv);
  return adv;
}
/* desenha texto: (x,y) = ponto na linha de base (esquerda). m = matriz [a,b,c,d,e,f]
   Os quads dos glifos ficam em cache (coordenadas locais) e vao para o C numa chamada so. */
var __glyphRunCache = new Map();
function __glyphRun(str, size, bold, italic, spacing, sxs) {
  var key = str + '\u0001' + size + '\u0001' + (bold ? 1 : 0) + (italic ? 1 : 0) + '\u0001' + (spacing || 0) + '\u0001' + sxs;
  var run = __glyphRunCache.get(key);
  if (run) return run;
  var gl = FONT.glyphs, sc = size / FONT.size, top = -FONT.ascent * sc;
  var pen = 0, sh = italic ? 0.2 : 0;
  var passes = bold ? 2 : 1, boff = Math.max(0.6, size / 22);
  var buf = new Float32Array(str.length * passes * 12), n = 0;
  for (var i = 0; i < str.length; i++) {
    var code = str.charCodeAt(i);
    var gi = GLYPH.get(code); if (gi === undefined) gi = FONT.q;
    var adv = gl[gi + 7] / 64 * sc * sxs;
    if (code !== 32 && code !== 160) {
      var gw = gl[gi + 3], gh = gl[gi + 4];
      var x0 = pen + gl[gi + 5] * sc * sxs, y0 = top + gl[gi + 6] * sc, x1 = x0 + gw * sc * sxs, y1 = y0 + gh * sc;
      var u0 = gl[gi + 1], v0 = gl[gi + 2];
      for (var p = 0; p < passes; p++) {
        var ox = p * boff, o = n * 12;
        buf[o] = x0 + ox - sh * y0; buf[o + 1] = y0;
        buf[o + 2] = x1 + ox - sh * y0; buf[o + 3] = y0;
        buf[o + 4] = x1 + ox - sh * y1; buf[o + 5] = y1;
        buf[o + 6] = x0 + ox - sh * y1; buf[o + 7] = y1;
        buf[o + 8] = u0; buf[o + 9] = v0; buf[o + 10] = u0 + gw; buf[o + 11] = v0 + gh;
        n++;
      }
    }
    pen += adv + (spacing || 0);
  }
  run = { buf: buf, n: n };
  if (__glyphRunCache.size > 600) __glyphRunCache.clear();
  __glyphRunCache.set(key, run);
  return run;
}
function __drawGlyphs(str, x, y, size, bold, italic, r, g, b, a, m, spacing, sx) {
  __fontInit();
  if (a <= 0 || !str) return;
  var run = __glyphRun(str, size, bold, italic, spacing, sx || 1);
  if (!run.n) return;
  N.texQuadsM(FONT.tex, run.buf, run.n, m[0], m[1], m[2], m[3], m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5], r, g, b, a, 1);
}

/* ---------- gradientes e padroes ---------- */
function CanvasGradient(type, a) { this._type = type; this._a = a; this._stops = []; }
CanvasGradient.prototype.addColorStop = function (o, c) {
  var col = parseColor(c); if (!col) throw new SyntaxError('cor invalida: ' + c);
  o = +o; if (!(o >= 0 && o <= 1)) throw new RangeError('offset fora de 0..1');
  this._stops.push([o, col]); this._stops.sort(function (x, y) { return x[0] - y[0]; });
};
CanvasGradient.prototype._at = function (t, alpha) {
  var s = this._stops;
  if (!s.length) return [0, 0, 0, 0];
  if (t <= s[0][0]) { var c0 = s[0][1]; return [c0[0], c0[1], c0[2], c0[3] * 255 * alpha]; }
  for (var i = 1; i < s.length; i++) {
    if (t <= s[i][0]) {
      var a = s[i - 1], b = s[i], f = (t - a[0]) / ((b[0] - a[0]) || 1);
      return [a[1][0] + (b[1][0] - a[1][0]) * f, a[1][1] + (b[1][1] - a[1][1]) * f, a[1][2] + (b[1][2] - a[1][2]) * f, (a[1][3] + (b[1][3] - a[1][3]) * f) * 255 * alpha];
    }
  }
  var cl = s[s.length - 1][1]; return [cl[0], cl[1], cl[2], cl[3] * 255 * alpha];
};
/* prepara avaliacao em espaco de dispositivo com a matriz m */
CanvasGradient.prototype._prep = function (m) {
  var a = this._a, sc = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) || 1;
  if (this._type === 'linear') {
    var x0 = m[0] * a[0] + m[2] * a[1] + m[4], y0 = m[1] * a[0] + m[3] * a[1] + m[5];
    var x1 = m[0] * a[2] + m[2] * a[3] + m[4], y1 = m[1] * a[2] + m[3] * a[3] + m[5];
    var dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy || 1;
    return function (x, y) { return ((x - x0) * dx + (y - y0) * dy) / l2; };
  }
  if (this._type === 'radial') {
    var cx = m[0] * a[3] + m[2] * a[4] + m[4], cy = m[1] * a[3] + m[3] * a[4] + m[5];
    var r0 = a[2] * sc, r1 = a[5] * sc;
    return function (x, y) { var d = Math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy)); return (d - r0) / ((r1 - r0) || 1); };
  }
  /* conic */
  var ccx = m[0] * a[1] + m[2] * a[2] + m[4], ccy = m[1] * a[1] + m[3] * a[2] + m[5], st = a[0];
  return function (x, y) { var ang = Math.atan2(y - ccy, x - ccx) - st; ang = ang / (2 * Math.PI); return ang - Math.floor(ang); };
};
G.CanvasGradient = CanvasGradient;
function CanvasPattern(img, rep) { this._img = img; this._rep = rep || 'repeat'; this._m = null; }
CanvasPattern.prototype.setTransform = function (m) { this._m = m ? [m.a, m.b, m.c, m.d, m.e, m.f] : null; };
G.CanvasPattern = CanvasPattern;

/* ---------- matriz ---------- */
function __mmul(a, b) {
  return [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
}
function __minv(m) {
  var det = m[0] * m[3] - m[1] * m[2];
  if (!det) return [1, 0, 0, 1, 0, 0];
  var id = 1 / det;
  return [m[3] * id, -m[1] * id, -m[2] * id, m[0] * id, (m[2] * m[5] - m[3] * m[4]) * id, (m[1] * m[4] - m[0] * m[5]) * id];
}
function DOMMatrix(init) {
  var m = [1, 0, 0, 1, 0, 0];
  if (Array.isArray(init) && init.length >= 6) m = init.length === 16 ? [init[0], init[1], init[4], init[5], init[12], init[13]] : init.slice(0, 6);
  this.a = m[0]; this.b = m[1]; this.c = m[2]; this.d = m[3]; this.e = m[4]; this.f = m[5];
}
Object.defineProperties(DOMMatrix.prototype, {
  m11: { configurable: true, get: function () { return this.a; } }, m12: { configurable: true, get: function () { return this.b; } }, m21: { configurable: true, get: function () { return this.c; } },
  m22: { configurable: true, get: function () { return this.d; } }, m41: { configurable: true, get: function () { return this.e; } }, m42: { configurable: true, get: function () { return this.f; } },
  is2D: { configurable: true, get: function () { return true; } }, isIdentity: { configurable: true, get: function () { return this.a === 1 && this.b === 0 && this.c === 0 && this.d === 1 && this.e === 0 && this.f === 0; } }
});
DOMMatrix.prototype._arr = function () { return [this.a, this.b, this.c, this.d, this.e, this.f]; };
DOMMatrix.prototype.multiply = function (o) { return new DOMMatrix(__mmul(this._arr(), o._arr ? o._arr() : [o.a, o.b, o.c, o.d, o.e, o.f])); };
DOMMatrix.prototype.inverse = function () { return new DOMMatrix(__minv(this._arr())); };
DOMMatrix.prototype.invertSelf = function () { var m = __minv(this._arr()); DOMMatrix.call(this, m); return this; };
DOMMatrix.prototype.translate = function (x, y) { return this.multiply(new DOMMatrix([1, 0, 0, 1, x || 0, y || 0])); };
DOMMatrix.prototype.scale = function (sx, sy) { if (sy === undefined) sy = sx; return this.multiply(new DOMMatrix([sx, 0, 0, sy, 0, 0])); };
DOMMatrix.prototype.rotate = function (deg) { var r = (deg || 0) * Math.PI / 180, c = Math.cos(r), s = Math.sin(r); return this.multiply(new DOMMatrix([c, s, -s, c, 0, 0])); };
DOMMatrix.prototype.transformPoint = function (p) { p = p || {}; var x = p.x || 0, y = p.y || 0; return { x: this.a * x + this.c * y + this.e, y: this.b * x + this.d * y + this.f, z: 0, w: 1 }; };
G.DOMMatrix = G.DOMMatrixReadOnly = G.WebKitCSSMatrix = DOMMatrix;
G.DOMPoint = function (x, y) { this.x = x || 0; this.y = y || 0; this.z = 0; this.w = 1; };
G.DOMRect = function (x, y, w, h) { this.x = this.left = x || 0; this.y = this.top = y || 0; this.width = w || 0; this.height = h || 0; this.right = this.x + this.width; this.bottom = this.y + this.height; };

/* ---------- Path2D ---------- */
function Path2D(src) {
  this._cmds = [];
  if (src instanceof Path2D) this._cmds = src._cmds.slice();
  else if (typeof src === 'string') __parseSVGPath(this, src);
}
['moveTo', 'lineTo', 'closePath', 'rect', 'roundRect', 'arc', 'arcTo', 'ellipse', 'quadraticCurveTo', 'bezierCurveTo'].forEach(function (k) {
  Path2D.prototype[k] = function () { this._cmds.push([k, Array.prototype.slice.call(arguments)]); };
});
Path2D.prototype.addPath = function (p, m) { var self = this; if (m) self._cmds.push(['_push', [m]]); p._cmds.forEach(function (c) { self._cmds.push(c); }); if (m) self._cmds.push(['_pop', []]); };
G.Path2D = Path2D;
function __parseSVGPath(p, d) {
  var toks = d.match(/[a-zA-Z]|-?(?:\d*\.\d+|\d+\.?)(?:e[-+]?\d+)?/g) || [];
  var i = 0, cmd = '', x = 0, y = 0, sx = 0, sy = 0, lcx = 0, lcy = 0;
  function n() { return parseFloat(toks[i++]); }
  while (i < toks.length) {
    if (/[a-zA-Z]/.test(toks[i])) cmd = toks[i++];
    var rel = cmd === cmd.toLowerCase(), C = cmd.toUpperCase();
    var ox = rel ? x : 0, oy = rel ? y : 0;
    if (C === 'M') { x = ox + n(); y = oy + n(); sx = x; sy = y; p.moveTo(x, y); cmd = rel ? 'l' : 'L'; }
    else if (C === 'L') { x = ox + n(); y = oy + n(); p.lineTo(x, y); }
    else if (C === 'H') { x = (rel ? x : 0) + n(); p.lineTo(x, y); }
    else if (C === 'V') { y = (rel ? y : 0) + n(); p.lineTo(x, y); }
    else if (C === 'Z') { p.closePath(); x = sx; y = sy; }
    else if (C === 'C') { var a1 = ox + n(), b1 = oy + n(), a2 = ox + n(), b2 = oy + n(); x = ox + n(); y = oy + n(); p.bezierCurveTo(a1, b1, a2, b2, x, y); lcx = a2; lcy = b2; }
    else if (C === 'S') { var c1x = 2 * x - lcx, c1y = 2 * y - lcy, a3 = ox + n(), b3 = oy + n(); x = ox + n(); y = oy + n(); p.bezierCurveTo(c1x, c1y, a3, b3, x, y); lcx = a3; lcy = b3; }
    else if (C === 'Q') { var q1 = ox + n(), q2 = oy + n(); x = ox + n(); y = oy + n(); p.quadraticCurveTo(q1, q2, x, y); lcx = q1; lcy = q2; }
    else if (C === 'T') { var t1 = 2 * x - lcx, t2 = 2 * y - lcy; x = ox + n(); y = oy + n(); p.quadraticCurveTo(t1, t2, x, y); lcx = t1; lcy = t2; }
    else if (C === 'A') { n(); n(); n(); n(); n(); x = ox + n(); y = oy + n(); p.lineTo(x, y); }
    else i++;
    if (C !== 'C' && C !== 'S' && C !== 'Q' && C !== 'T') { lcx = x; lcy = y; }
  }
}

/* ---------- triangulacao ---------- */
function __area(p) { var a = 0, n = p.length; for (var i = 0, j = n - 2; i < n; j = i, i += 2) a += p[j] * p[i + 1] - p[i] * p[j + 1]; return a / 2; }
function __isConvex(p) {
  var n = p.length / 2, sign = 0;
  for (var i = 0; i < n; i++) {
    var ax = p[i * 2], ay = p[i * 2 + 1], bx = p[((i + 1) % n) * 2], by = p[((i + 1) % n) * 2 + 1], cx = p[((i + 2) % n) * 2], cy = p[((i + 2) % n) * 2 + 1];
    var cr = (bx - ax) * (cy - by) - (by - ay) * (cx - bx);
    if (cr !== 0) { var s = cr > 0 ? 1 : -1; if (sign === 0) sign = s; else if (s !== sign) return false; }
  }
  return true;
}
/* devolve lista de indices (triplas) - poligonos grandes sao triangulados em C */
var __TRI_IN = new Float32Array(8192), __TRI_OUT = new Int32Array(3 * 4096);
function __triangulate(p) {
  var n = p.length / 2, out = [];
  if (n < 3) return out;
  if (n <= 4096) {
    if (n * 2 > __TRI_IN.length) __TRI_IN = new Float32Array(n * 2);
    __TRI_IN.set(p);
    var cnt = N.triangulate(__TRI_IN, n, __TRI_OUT);
    return __TRI_OUT.subarray(0, cnt);
  }
  if (__isConvex(p)) { for (var i = 1; i < n - 1; i++) out.push(0, i, i + 1); return out; }
  var idx = []; for (var k = 0; k < n; k++) idx.push(k);
  if (__area(p) < 0) idx.reverse();
  var guard = 0;
  while (idx.length > 3 && guard++ < 5000) {
    var found = false;
    for (var e = 0; e < idx.length; e++) {
      var i0 = idx[(e + idx.length - 1) % idx.length], i1 = idx[e], i2 = idx[(e + 1) % idx.length];
      var ax = p[i0 * 2], ay = p[i0 * 2 + 1], bx = p[i1 * 2], by = p[i1 * 2 + 1], cx = p[i2 * 2], cy = p[i2 * 2 + 1];
      var cr = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (cr <= 0) continue;
      var inside = false;
      for (var q = 0; q < idx.length; q++) {
        var t = idx[q]; if (t === i0 || t === i1 || t === i2) continue;
        var px = p[t * 2], py = p[t * 2 + 1];
        var d1 = (bx - ax) * (py - ay) - (by - ay) * (px - ax), d2 = (cx - bx) * (py - by) - (cy - by) * (px - bx), d3 = (ax - cx) * (py - cy) - (ay - cy) * (px - cx);
        if (d1 >= 0 && d2 >= 0 && d3 >= 0) { inside = true; break; }
      }
      if (inside) continue;
      out.push(i0, i1, i2); idx.splice(e, 1); found = true; break;
    }
    if (!found) { for (var f = 1; f < idx.length - 1; f++) out.push(idx[0], idx[f], idx[f + 1]); return out; }
  }
  if (idx.length === 3) out.push(idx[0], idx[1], idx[2]);
  return out;
}

/* ---------- contexto 2D ---------- */
var __ID = [1, 0, 0, 1, 0, 0];
function __defState() {
  return { fillStyle: '#000000', strokeStyle: '#000000', fc: [0, 0, 0, 1], sc: [0, 0, 0, 1], lineWidth: 1, lineCap: 'butt', lineJoin: 'miter', miterLimit: 10,
    globalAlpha: 1, gco: 'source-over', font: '10px sans-serif', pf: __parseFont('10px sans-serif'), textAlign: 'start', textBaseline: 'alphabetic',
    smooth: true, smoothQ: 'low', m: [1, 0, 0, 1, 0, 0], clip: null, dash: [], dashOff: 0, shadowBlur: 0, shadowColor: 'rgba(0, 0, 0, 0)', shadowOffsetX: 0, shadowOffsetY: 0,
    direction: 'ltr', filter: 'none', letterSpacing: '0px', ls: 0 };
}
function CanvasRenderingContext2D(canvas) {
  this.canvas = canvas;
  this._s = __defState();
  this._stack = [];
  this._paths = []; this._cur = null;
  this._owned = [];
}
G.CanvasRenderingContext2D = CanvasRenderingContext2D;
var C2 = CanvasRenderingContext2D.prototype;
C2._t = function () { __target(this.canvas._cid); };
C2._resetAll = function () {
  this._s = __defState(); this._stack = []; this._paths = []; this._cur = null;
  this._freeOwned();
};
C2._freeOwned = function () { for (var i = 0; i < this._owned.length; i++) N.texFree(this._owned[i]); this._owned = []; };
C2._reset = function () { this._t(); N.canvasReset(this.canvas._cid); this._freeOwned(); this._reemitClip(); __touchCanvas(this.canvas); };
C2.getContextAttributes = function () { return { alpha: true, desynchronized: false, colorSpace: 'srgb', willReadFrequently: false }; };
C2.isContextLost = function () { return false; };
C2.reset = function () { this._resetAll(); this._t(); N.canvasReset(this.canvas._cid); };

function __styleProp(name, key) {
  Object.defineProperty(C2, name, {
    get: function () { return this._s[name]; },
    set: function (v) {
      if (v instanceof CanvasGradient || v instanceof CanvasPattern) { this._s[name] = v; this._s[key] = v; return; }
      var c = parseColor(v); if (!c) return;
      this._s[name] = typeof v === 'string' ? v : String(v); this._s[key] = c;
    }
  });
}
__styleProp('fillStyle', 'fc'); __styleProp('strokeStyle', 'sc');
Object.defineProperty(C2, 'lineWidth', { get: function () { return this._s.lineWidth; }, set: function (v) { v = +v; if (v > 0 && isFinite(v)) this._s.lineWidth = v; } });
Object.defineProperty(C2, 'globalAlpha', { get: function () { return this._s.globalAlpha; }, set: function (v) { v = +v; if (v >= 0 && v <= 1) this._s.globalAlpha = v; } });
Object.defineProperty(C2, 'font', { get: function () { return this._s.font; }, set: function (v) { this._s.font = String(v); this._s.pf = __parseFont(this._s.font); } });
Object.defineProperty(C2, 'globalCompositeOperation', { get: function () { return this._s.gco; }, set: function (v) { this._s.gco = String(v); } });
Object.defineProperty(C2, 'imageSmoothingEnabled', { get: function () { return this._s.smooth; }, set: function (v) { this._s.smooth = !!v; } });
Object.defineProperty(C2, 'webkitImageSmoothingEnabled', { get: function () { return this._s.smooth; }, set: function (v) { this._s.smooth = !!v; } });
Object.defineProperty(C2, 'mozImageSmoothingEnabled', { get: function () { return this._s.smooth; }, set: function (v) { this._s.smooth = !!v; } });
Object.defineProperty(C2, 'letterSpacing', { get: function () { return this._s.letterSpacing; }, set: function (v) { this._s.letterSpacing = String(v); this._s.ls = parseFloat(v) || 0; } });
['lineCap', 'lineJoin', 'miterLimit', 'textAlign', 'textBaseline', 'shadowBlur', 'shadowColor', 'shadowOffsetX', 'shadowOffsetY', 'direction', 'filter'].forEach(function (k) {
  Object.defineProperty(C2, k, { get: function () { return this._s[k]; }, set: function (v) { this._s[k] = v; } });
});
Object.defineProperty(C2, 'imageSmoothingQuality', { get: function () { return this._s.smoothQ; }, set: function (v) { this._s.smoothQ = v; } });
Object.defineProperty(C2, 'lineDashOffset', { get: function () { return this._s.dashOff; }, set: function (v) { this._s.dashOff = +v || 0; } });
Object.defineProperty(C2, 'fontKerning', { get: function () { return 'auto'; }, set: function () {} });
Object.defineProperty(C2, 'textRendering', { get: function () { return 'auto'; }, set: function () {} });
C2.setLineDash = function (a) { this._s.dash = Array.isArray(a) ? a.map(Number).filter(function (x) { return x >= 0; }) : []; if (this._s.dash.length % 2) this._s.dash = this._s.dash.concat(this._s.dash); };
C2.getLineDash = function () { return this._s.dash.slice(); };

C2.save = function () { var s = this._s, c = Object.assign({}, s); c.m = s.m.slice(); this._stack.push(c); };
C2.restore = function () {
  if (!this._stack.length) return;
  var old = this._s.clip;
  this._s = this._stack.pop();
  var nw = this._s.clip;
  if (old !== nw && !(old && nw && old[0] === nw[0] && old[1] === nw[1] && old[2] === nw[2] && old[3] === nw[3])) this._reemitClip();
};
C2._reemitClip = function () { this._t(); var c = this._s.clip; if (c) N.clip(c[0], c[1], c[2], c[3]); else N.noClip(); };

/* transformacoes */
C2.translate = function (x, y) { var m = this._s.m; m[4] += m[0] * x + m[2] * y; m[5] += m[1] * x + m[3] * y; };
C2.scale = function (x, y) { var m = this._s.m; m[0] *= x; m[1] *= x; m[2] *= y; m[3] *= y; };
C2.rotate = function (a) { var c = Math.cos(a), s = Math.sin(a), m = this._s.m; var a0 = m[0], b0 = m[1], c0 = m[2], d0 = m[3]; m[0] = a0 * c + c0 * s; m[1] = b0 * c + d0 * s; m[2] = -a0 * s + c0 * c; m[3] = -b0 * s + d0 * c; };
C2.transform = function (a, b, c, d, e, f) { this._s.m = __mmul(this._s.m, [a, b, c, d, e, f]); };
C2.setTransform = function (a, b, c, d, e, f) {
  if (a === undefined) { this._s.m = [1, 0, 0, 1, 0, 0]; return; }
  if (typeof a === 'object') { this._s.m = [a.a !== undefined ? a.a : a.m11, a.b !== undefined ? a.b : a.m12, a.c !== undefined ? a.c : a.m21, a.d !== undefined ? a.d : a.m22, a.e !== undefined ? a.e : a.m41 || 0, a.f !== undefined ? a.f : a.m42 || 0]; return; }
  this._s.m = [+a, +b, +c, +d, +e, +f];
};
C2.resetTransform = function () { this._s.m = [1, 0, 0, 1, 0, 0]; };
C2.getTransform = function () { return new DOMMatrix(this._s.m.slice()); };

/* caminhos (pontos ja transformados) */
C2.beginPath = function () { this._paths = []; this._cur = null; };
C2._pt = function (x, y) { var m = this._s.m; return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]; };
C2._ensure = function (x, y) { if (!this._cur) { this.moveTo(x, y); } };
C2.moveTo = function (x, y) { x = +x; y = +y; if (!isFinite(x) || !isFinite(y)) return; var p = this._pt(x, y); this._cur = { p: [p[0], p[1]], closed: false, ux: x, uy: y, sx: x, sy: y }; this._paths.push(this._cur); };
C2.lineTo = function (x, y) {
  x = +x; y = +y; if (!isFinite(x) || !isFinite(y)) return;
  if (!this._cur) { this.moveTo(x, y); return; }
  if (this._cur.closed) this.moveTo(this._cur.sx, this._cur.sy);
  var p = this._pt(x, y); var c = this._cur.p;
  if (c[c.length - 2] !== p[0] || c[c.length - 1] !== p[1]) c.push(p[0], p[1]);
  this._cur.ux = x; this._cur.uy = y;
};
C2.closePath = function () { if (this._cur) { this._cur.closed = true; this._cur.ux = this._cur.sx; this._cur.uy = this._cur.sy; } };
C2._segs = function (r) { var m = this._s.m; var s = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) * r; return Math.max(8, Math.min(64, Math.ceil(s * 0.7))); };
C2.arc = function (x, y, r, a0, a1, ccw) {
  x = +x; y = +y; r = +r; a0 = +a0; a1 = +a1;
  if (!isFinite(x + y + r + a0 + a1)) return;
  if (r < 0) throw new RangeError("IndexSizeError: raio negativo");
  var sweep = a1 - a0, TAU = Math.PI * 2;
  if (!ccw) { if (sweep >= TAU) sweep = TAU; else if (sweep < 0) { sweep = sweep % TAU; if (sweep < 0) sweep += TAU; } }
  else { if (sweep <= -TAU) sweep = -TAU; else if (sweep > 0) { sweep = sweep % TAU; if (sweep > 0) sweep -= TAU; } }
  var n = Math.max(2, Math.ceil(this._segs(r) * Math.abs(sweep) / TAU));
  var ca = Math.cos(a0), sa = Math.sin(a0), d = sweep / n, cd = Math.cos(d), sd = Math.sin(d);
  var px = x + ca * r, py = y + sa * r;
  if (!this._cur || this._cur.closed) this.moveTo(px, py); else this.lineTo(px, py);
  var m = this._s.m, c = this._cur.p;
  for (var i = 1; i <= n; i++) {
    var nc = ca * cd - sa * sd; sa = sa * cd + ca * sd; ca = nc;
    if (i === n) { ca = Math.cos(a0 + sweep); sa = Math.sin(a0 + sweep); }
    var ux = x + ca * r, uy = y + sa * r;
    c.push(m[0] * ux + m[2] * uy + m[4], m[1] * ux + m[3] * uy + m[5]);
  }
  this._cur.ux = x + ca * r; this._cur.uy = y + sa * r;
};
C2.ellipse = function (x, y, rx, ry, rot, a0, a1, ccw) {
  x = +x; y = +y; rx = +rx; ry = +ry; rot = +rot || 0; a0 = +a0; a1 = +a1;
  if (!isFinite(x + y + rx + ry + a0 + a1)) return;
  if (rx < 0 || ry < 0) throw new RangeError('IndexSizeError: raio negativo');
  var sweep = a1 - a0, TAU = Math.PI * 2;
  if (!ccw) { if (sweep >= TAU) sweep = TAU; else if (sweep < 0) { sweep = sweep % TAU; if (sweep < 0) sweep += TAU; } }
  else { if (sweep <= -TAU) sweep = -TAU; else if (sweep > 0) { sweep = sweep % TAU; if (sweep > 0) sweep -= TAU; } }
  var n = Math.max(2, Math.ceil(this._segs(Math.max(rx, ry)) * Math.abs(sweep) / TAU));
  var cr = Math.cos(rot), sr = Math.sin(rot);
  for (var i = 0; i <= n; i++) {
    var a = a0 + sweep * i / n, ex = Math.cos(a) * rx, ey = Math.sin(a) * ry;
    var px = x + ex * cr - ey * sr, py = y + ex * sr + ey * cr;
    if (i === 0 && (!this._cur || this._cur.closed)) this.moveTo(px, py); else this.lineTo(px, py);
  }
};
C2.arcTo = function (x1, y1, x2, y2, r) {
  if (!this._cur) { this.moveTo(x1, y1); return; }
  var x0 = this._cur.ux, y0 = this._cur.uy;
  var d1x = x0 - x1, d1y = y0 - y1, d2x = x2 - x1, d2y = y2 - y1;
  var l1 = Math.hypot(d1x, d1y), l2 = Math.hypot(d2x, d2y);
  if (!r || l1 === 0 || l2 === 0) { this.lineTo(x1, y1); return; }
  d1x /= l1; d1y /= l1; d2x /= l2; d2y /= l2;
  var cosA = d1x * d2x + d1y * d2y; var ang = Math.acos(Math.max(-1, Math.min(1, cosA)));
  if (Math.abs(Math.sin(ang)) < 1e-6) { this.lineTo(x1, y1); return; }
  var dist = r / Math.tan(ang / 2);
  var t1x = x1 + d1x * dist, t1y = y1 + d1y * dist, t2x = x1 + d2x * dist, t2y = y1 + d2y * dist;
  var bx = d1x + d2x, by = d1y + d2y, bl = Math.hypot(bx, by); bx /= bl; by /= bl;
  var cd = r / Math.sin(ang / 2), cx = x1 + bx * cd, cy = y1 + by * cd;
  var s = Math.atan2(t1y - cy, t1x - cx), e = Math.atan2(t2y - cy, t2x - cx);
  var cross = d1x * d2y - d1y * d2x;
  this.lineTo(t1x, t1y);
  this.arc(cx, cy, r, s, e, cross > 0);
};
C2.quadraticCurveTo = function (cx, cy, x, y) {
  this._ensure(cx, cy);
  var x0 = this._cur.ux, y0 = this._cur.uy, n = Math.max(6, Math.min(24, Math.ceil(Math.hypot(x - x0, y - y0) / 6)));
  for (var i = 1; i <= n; i++) { var t = i / n, u = 1 - t; this.lineTo(u * u * x0 + 2 * u * t * cx + t * t * x, u * u * y0 + 2 * u * t * cy + t * t * y); }
};
C2.bezierCurveTo = function (c1x, c1y, c2x, c2y, x, y) {
  this._ensure(c1x, c1y);
  var x0 = this._cur.ux, y0 = this._cur.uy, n = Math.max(8, Math.min(32, Math.ceil((Math.hypot(c1x - x0, c1y - y0) + Math.hypot(c2x - c1x, c2y - c1y) + Math.hypot(x - c2x, y - c2y)) / 6)));
  for (var i = 1; i <= n; i++) {
    var t = i / n, u = 1 - t;
    this.lineTo(u * u * u * x0 + 3 * u * u * t * c1x + 3 * u * t * t * c2x + t * t * t * x, u * u * u * y0 + 3 * u * u * t * c1y + 3 * u * t * t * c2y + t * t * t * y);
  }
};
C2.rect = function (x, y, w, h) { this.moveTo(x, y); this.lineTo(x + w, y); this.lineTo(x + w, y + h); this.lineTo(x, y + h); this.closePath(); this._cur.isRect = [x, y, w, h]; };
C2.roundRect = function (x, y, w, h, r) {
  var rr = Array.isArray(r) ? r : [r === undefined ? 0 : r];
  function v(q) { return typeof q === 'object' ? (q.x || 0) : (+q || 0); }
  var tl, tr, br, bl;
  if (rr.length === 1) tl = tr = br = bl = v(rr[0]);
  else if (rr.length === 2) { tl = br = v(rr[0]); tr = bl = v(rr[1]); }
  else if (rr.length === 3) { tl = v(rr[0]); tr = bl = v(rr[1]); br = v(rr[2]); }
  else { tl = v(rr[0]); tr = v(rr[1]); br = v(rr[2]); bl = v(rr[3]); }
  var mx = Math.min(Math.abs(w), Math.abs(h)) / 2; tl = Math.min(tl, mx); tr = Math.min(tr, mx); br = Math.min(br, mx); bl = Math.min(bl, mx);
  this.moveTo(x + tl, y);
  this.lineTo(x + w - tr, y); if (tr) this.arc(x + w - tr, y + tr, tr, -Math.PI / 2, 0);
  this.lineTo(x + w, y + h - br); if (br) this.arc(x + w - br, y + h - br, br, 0, Math.PI / 2);
  this.lineTo(x + bl, y + h); if (bl) this.arc(x + bl, y + h - bl, bl, Math.PI / 2, Math.PI);
  this.lineTo(x, y + tl); if (tl) this.arc(x + tl, y + tl, tl, Math.PI, Math.PI * 1.5);
  this.closePath();
};
C2._usePath = function (path) {
  if (!(path instanceof Path2D)) return null;
  var saved = [this._paths, this._cur];
  this._paths = []; this._cur = null;
  var self = this;
  path._cmds.forEach(function (c) {
    if (c[0] === '_push') { self.save(); var m = c[1][0]; self.transform(m.a, m.b, m.c, m.d, m.e, m.f); }
    else if (c[0] === '_pop') self.restore();
    else self[c[0]].apply(self, c[1]);
  });
  return saved;
};

/* cor de preenchimento atual -> [r,g,b,a255] ou null (gradiente/padrao) */
C2._solid = function (key) {
  var st = this._s[key];
  if (st instanceof CanvasGradient || st instanceof CanvasPattern) return null;
  var c = st, a = c[3] * this._s.globalAlpha * 255;
  if (this._s.gco === 'destination-out' || this._s.gco === 'copy' && false) return [0, 0, 0, 0];
  return [c[0], c[1], c[2], a];
};
/* corta o poligono (lista plana x,y + t por vertice) pela reta t = v, mantendo o lado (keepAbove) */
function __clipT(P, T, v, keepAbove) {
  var outP = [], outT = [], n = T.length;
  for (var i = 0; i < n; i++) {
    var j = (i + 1) % n, ti = T[i], tj = T[j];
    var ini = keepAbove ? ti >= v : ti <= v, inj = keepAbove ? tj >= v : tj <= v;
    if (ini) { outP.push(P[i * 2], P[i * 2 + 1]); outT.push(ti); }
    if (ini !== inj) { var f = (v - ti) / (tj - ti); outP.push(P[i * 2] + (P[j * 2] - P[i * 2]) * f, P[i * 2 + 1] + (P[j * 2 + 1] - P[i * 2 + 1]) * f); outT.push(v); }
  }
  return [outP, outT];
}
function __gradColorInto(style, t, ga, o) {
  var s = style._stops, n = s.length, c;
  if (t <= s[0][0]) c = s[0][1];
  else if (t >= s[n - 1][0]) c = s[n - 1][1];
  else {
    for (var i = 1; i < n; i++) if (t <= s[i][0]) break;
    var A = s[i - 1], B = s[i], f = (t - A[0]) / ((B[0] - A[0]) || 1), a1 = A[1], b1 = B[1];
    TC[o] = a1[0] + (b1[0] - a1[0]) * f; TC[o + 1] = a1[1] + (b1[1] - a1[1]) * f; TC[o + 2] = a1[2] + (b1[2] - a1[2]) * f; TC[o + 3] = (a1[3] + (b1[3] - a1[3]) * f) * 255 * ga;
    return;
  }
  TC[o] = c[0]; TC[o + 1] = c[1]; TC[o + 2] = c[2]; TC[o + 3] = c[3] * 255 * ga;
}
function __triCt(style, ga, ax, ay, ta, bx, by, tb, cx, cy, tc) {
  if (TCn === 1024) __triCFlush();
  var o = TCn * 18;
  TC[o] = ax; TC[o + 1] = ay; __gradColorInto(style, ta, ga, o + 2);
  TC[o + 6] = bx; TC[o + 7] = by; __gradColorInto(style, tb, ga, o + 8);
  TC[o + 12] = cx; TC[o + 13] = cy; __gradColorInto(style, tc, ga, o + 14);
  TCn++;
}
/* gradiente radial concentrico -> textura 64x64 em cache (muito mais rapido que subdividir) */
var __radTexCache = new Map();
function __radialTexFor(style) {
  var a = style._a;
  if (a[0] !== a[3] || a[1] !== a[4] || !(a[5] > 0) || a[2] < 0 || a[2] >= a[5]) return -1;
  var key = (a[2] / a[5]).toFixed(3);
  for (var i = 0; i < style._stops.length; i++) { var st = style._stops[i]; key += '|' + st[0].toFixed(3) + ',' + st[1].join(','); }
  var t = __radTexCache.get(key);
  if (t !== undefined) return t;
  var arr = new Float32Array(style._stops.length * 5);
  style._stops.forEach(function (st, k) { arr[k * 5] = st[0]; arr[k * 5 + 1] = st[1][0]; arr[k * 5 + 2] = st[1][1]; arr[k * 5 + 3] = st[1][2]; arr[k * 5 + 4] = st[1][3]; });
  t = N.radialTex(a[2] / a[5], arr, style._stops.length);
  if (__radTexCache.size > 48) { __radTexCache.forEach(function (v) { if (v >= 0) N.texFree(v); }); __radTexCache.clear(); }
  __radTexCache.set(key, t);
  return t;
}
/* fillRect com gradiente radial: quad texturizado na area do circulo + retangulos com a cor final fora dele */
C2._radialRect = function (style, x, y, w, h) {
  var tex = __radialTexFor(style); if (tex < 0) return false;
  var a = style._a, cx = a[0], cy = a[1], r = a[5], ga = this._s.globalAlpha;
  if (w < 0) { x += w; w = -w; } if (h < 0) { y += h; h = -h; }
  var bx0 = Math.max(x, cx - r), by0 = Math.max(y, cy - r), bx1 = Math.min(x + w, cx + r), by1 = Math.min(y + h, cy + r);
  var m = this._s.m, al = Math.round(255 * ga);
  var self = this, last = style._stops[style._stops.length - 1][1];
  var solid = function (x0, y0, x1, y1) { if (x1 > x0 && y1 > y0 && last[3] > 0) self._quad(x0, y0, x1 - x0, y1 - y0, [last[0], last[1], last[2], last[3] * 255 * ga]); };
  if (bx1 > bx0 && by1 > by0) {
    var u0 = (bx0 - (cx - r)) / (2 * r) * 64, v0 = (by0 - (cy - r)) / (2 * r) * 64, u1 = (bx1 - (cx - r)) / (2 * r) * 64, v1 = (by1 - (cy - r)) / (2 * r) * 64;
    N.texQuad(tex, m[0] * bx0 + m[2] * by0 + m[4], m[1] * bx0 + m[3] * by0 + m[5], m[0] * bx1 + m[2] * by0 + m[4], m[1] * bx1 + m[3] * by0 + m[5],
      m[0] * bx1 + m[2] * by1 + m[4], m[1] * bx1 + m[3] * by1 + m[5], m[0] * bx0 + m[2] * by1 + m[4], m[1] * bx0 + m[3] * by1 + m[5], u0, v0, u1, v1, 255, 255, 255, al, 1);
    solid(x, y, x + w, by0); solid(x, by1, x + w, y + h); solid(x, by0, bx0, by1); solid(bx1, by0, x + w, by1);
  } else solid(x, y, x + w, y + h);
  __touchCanvas(this.canvas);
  return true;
};
/* caminho = circulo concentrico ao gradiente que termina transparente: tambem vira textura */
C2._radialFast = function (style, pts, idx) {
  var a = style._a, st = style._stops; if (!st.length || st[st.length - 1][1][3] > 0.01) return false;
  if (a[0] !== a[3] || a[1] !== a[4]) return false;
  var m = this._s.m;
  if (m[1] !== 0 || m[2] !== 0) return false;
  var cxs = m[0] * a[3] + m[4], cys = m[3] * a[4] + m[5], rs = a[5] * Math.abs(m[0]);
  /* todos os pontos dentro do circulo do gradiente (com folga) e o caminho cobre quase todo o circulo? */
  var minx = 1e9, miny = 1e9, maxx = -1e9, maxy = -1e9;
  for (var i = 0; i < pts.length; i += 2) { var px = pts[i], py = pts[i + 1]; if (px < minx) minx = px; if (px > maxx) maxx = px; if (py < miny) miny = py; if (py > maxy) maxy = py; }
  if (minx > cxs - rs * 0.97 || maxx < cxs + rs * 0.97 || miny > cys - rs * 0.97 || maxy < cys + rs * 0.97) return false;
  if (pts.length < 16) return false;
  var tex = __radialTexFor(style); if (tex < 0) return false;
  var al = Math.round(255 * this._s.globalAlpha);
  N.texQuad(tex, cxs - rs, cys - rs, cxs + rs, cys - rs, cxs + rs, cys + rs, cxs - rs, cys + rs, 0, 0, 64, 64, 255, 255, 255, al, 1);
  __touchCanvas(this.canvas);
  return true;
};
C2._fillTris = function (pts, idx, key) {
  var style = this._s[key];
  if (style instanceof CanvasGradient) {
    var ev = style._prep(this._s.m), ga = this._s.globalAlpha;
    if (!style._stops.length) return;
    if (style._type === 'linear') {
      /* entre duas paradas a cor varia linearmente: o Gouraud do GS e exato. So corta nas paradas. */
      var offs = []; style._stops.forEach(function (st) { if (offs[offs.length - 1] !== st[0]) offs.push(st[0]); });
      for (var i = 0; i < idx.length; i += 3) {
        var a = idx[i] * 2, b = idx[i + 1] * 2, c = idx[i + 2] * 2;
        var P = [pts[a], pts[a + 1], pts[b], pts[b + 1], pts[c], pts[c + 1]];
        var T = [ev(P[0], P[1]), ev(P[2], P[3]), ev(P[4], P[5])];
        var tmin = Math.min(T[0], T[1], T[2]), tmax = Math.max(T[0], T[1], T[2]);
        var cuts = []; for (var k = 0; k < offs.length; k++) if (offs[k] > tmin && offs[k] < tmax) cuts.push(offs[k]);
        if (!cuts.length) { __triCt(style, ga, P[0], P[1], T[0], P[2], P[3], T[1], P[4], P[5], T[2]); continue; }
        var restP = P, restT = T;
        for (var q = 0; q <= cuts.length; q++) {
          var piece;
          if (q < cuts.length) { piece = __clipT(restP, restT, cuts[q], false); var r2 = __clipT(restP, restT, cuts[q], true); restP = r2[0]; restT = r2[1]; }
          else piece = [restP, restT];
          var pp = piece[0], pt = piece[1];
          for (var f = 1; f + 1 < pt.length; f++) __triCt(style, ga, pp[0], pp[1], pt[0], pp[f * 2], pp[f * 2 + 1], pt[f], pp[f * 2 + 2], pp[f * 2 + 3], pt[f + 1]);
        }
      }
      __triCFlush();
      return;
    }
    /* radial/conico: subdivide (pouco) */
    if (this._radialFast(style, pts, idx)) return;
    var sub = function (ax, ay, bx, by, cx, cy, depth) {
      var big = Math.max(Math.abs(ax - bx) + Math.abs(ay - by), Math.abs(bx - cx) + Math.abs(by - cy), Math.abs(cx - ax) + Math.abs(cy - ay));
      if (depth < 3 && big > 40) {
        var abx = (ax + bx) / 2, aby = (ay + by) / 2, bcx = (bx + cx) / 2, bcy = (by + cy) / 2, cax = (cx + ax) / 2, cay = (cy + ay) / 2;
        sub(ax, ay, abx, aby, cax, cay, depth + 1); sub(abx, aby, bx, by, bcx, bcy, depth + 1);
        sub(cax, cay, bcx, bcy, cx, cy, depth + 1); sub(abx, aby, bcx, bcy, cax, cay, depth + 1);
        return;
      }
      __triCt(style, ga, ax, ay, ev(ax, ay), bx, by, ev(bx, by), cx, cy, ev(cx, cy));
    };
    for (var i3 = 0; i3 < idx.length; i3 += 3) { var a3 = idx[i3] * 2, b3 = idx[i3 + 1] * 2, c3 = idx[i3 + 2] * 2; sub(pts[a3], pts[a3 + 1], pts[b3], pts[b3 + 1], pts[c3], pts[c3 + 1], 0); }
    __triCFlush();
    return;
  }
  var s;
  if (style instanceof CanvasPattern) { var pc = style._img && style._img._avg; s = pc ? [pc[0], pc[1], pc[2], 255 * this._s.globalAlpha] : [128, 128, 128, 255 * this._s.globalAlpha]; }
  else s = this._solid(key);
  if (!s || s[3] <= 0) return;
  TBc = s;
  for (var j = 0; j < idx.length; j += 3) { var p = idx[j] * 2, q = idx[j + 1] * 2, r = idx[j + 2] * 2; __tri(pts[p], pts[p + 1], pts[q], pts[q + 1], pts[r], pts[r + 1]); }
  __triFlush();
};
C2.fill = function (a, b) {
  var saved = this._usePath(a);
  this._t();
  var sh = this._shadowed();
  for (var i = 0; i < this._paths.length; i++) {
    var sp = this._paths[i];
    if (sp.p.length < 6) continue;
    if (sp.isRect && this._s.fillStyle instanceof CanvasPattern) { var r = sp.isRect; this._patternRect(r[0], r[1], r[2], r[3]); continue; }
    var pts = sp.p, idx = __triangulate(pts);
    if (sh) this._shadowTris(pts, idx);
    this._fillTris(pts, idx, 'fc');
  }
  if (saved) { this._paths = saved[0]; this._cur = saved[1]; }
  __touchCanvas(this.canvas);
};
C2._shadowed = function () { if (__fxSimple) return null; var c = parseColor(this._s.shadowColor); return c && c[3] > 0 && (this._s.shadowOffsetX || this._s.shadowOffsetY || this._s.shadowBlur) ? c : null; };
C2._shadowTris = function (pts, idx) {
  var c = parseColor(this._s.shadowColor), ox = this._s.shadowOffsetX, oy = this._s.shadowOffsetY;
  TBc = [c[0], c[1], c[2], c[3] * 255 * this._s.globalAlpha * (this._s.shadowBlur > 0 ? 0.6 : 1)];
  for (var j = 0; j < idx.length; j += 3) { var p = idx[j] * 2, q = idx[j + 1] * 2, r = idx[j + 2] * 2; __tri(pts[p] + ox, pts[p + 1] + oy, pts[q] + ox, pts[q + 1] + oy, pts[r] + ox, pts[r + 1] + oy); }
  __triFlush();
};
/* aplica tracejado: devolve lista de polilinhas */
function __dashify(pts, closed, dash, off, scale) {
  if (closed) pts = pts.concat([pts[0], pts[1]]);
  var out = [], cur = null, di = 0, left = dash[0] * scale, on = true;
  off = (off * scale) % (dash.reduce(function (s, x) { return s + x; }, 0) * scale || 1);
  while (off > 0) { if (off >= left) { off -= left; di = (di + 1) % dash.length; left = dash[di] * scale; on = !on; } else { left -= off; off = 0; } }
  if (on) { cur = [pts[0], pts[1]]; out.push(cur); }
  for (var i = 2; i < pts.length; i += 2) {
    var x0 = pts[i - 2], y0 = pts[i - 1], x1 = pts[i], y1 = pts[i + 1], len = Math.hypot(x1 - x0, y1 - y0), pos = 0;
    while (len - pos > left) {
      pos += left; var t = pos / len, px = x0 + (x1 - x0) * t, py = y0 + (y1 - y0) * t;
      if (on) { cur.push(px, py); cur = null; } else { cur = [px, py]; out.push(cur); }
      on = !on; di = (di + 1) % dash.length; left = dash[di] * scale;
      if (left <= 0) left = 0.5;
    }
    left -= len - pos;
    if (on) cur.push(x1, y1);
  }
  return out.filter(function (p) { return p.length >= 4; });
}
C2.stroke = function (a) {
  var saved = this._usePath(a);
  this._t();
  var st = this._s, m = st.m;
  var scale = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) || 1;
  var hw = st.lineWidth * scale / 2;
  if (hw < 0.5) hw = 0.5;
  var style = st.strokeStyle, grad = style instanceof CanvasGradient, s = null, ev = null;
  if (!grad) { s = this._solid('sc'); if (!s) s = [128, 128, 128, 255 * st.globalAlpha]; if (s[3] <= 0) { if (saved) { this._paths = saved[0]; this._cur = saved[1]; } return; } TBc = s; }
  else ev = style._prep(m);
  var self = this;
  var emit = function (ax, ay, bx, by, cx, cy) {
    if (!grad) __tri(ax, ay, bx, by, cx, cy);
    else __triC(ax, ay, style._at(ev(ax, ay), st.globalAlpha), bx, by, style._at(ev(bx, by), st.globalAlpha), cx, cy, style._at(ev(cx, cy), st.globalAlpha));
  };
  var disc = function (x, y, r, a0, a1) {
    var n = Math.max(4, Math.min(24, Math.ceil(r * 1.2 * (a1 - a0) / Math.PI)));
    for (var i = 0; i < n; i++) { var t0 = a0 + (a1 - a0) * i / n, t1 = a0 + (a1 - a0) * (i + 1) / n; emit(x, y, x + Math.cos(t0) * r, y + Math.sin(t0) * r, x + Math.cos(t1) * r, y + Math.sin(t1) * r); }
  };
  var lines = [];
  for (var i = 0; i < this._paths.length; i++) {
    var sp = this._paths[i];
    if (sp.p.length < 4) continue;
    if (st.dash.length && st.dash.some(function (x) { return x > 0; })) __dashify(sp.p, sp.closed, st.dash, st.dashOff, scale).forEach(function (q) { lines.push([q, false]); });
    else lines.push([sp.p, sp.closed]);
  }
  var round = st.lineJoin === 'round', thick = hw > 1.2;
  for (var L = 0; L < lines.length; L++) {
    var p = lines[L][0], closed = lines[L][1], n = p.length / 2;
    var segCount = closed ? n : n - 1;
    for (var k = 0; k < segCount; k++) {
      var x0 = p[k * 2], y0 = p[k * 2 + 1], k1 = (k + 1) % n, x1 = p[k1 * 2], y1 = p[k1 * 2 + 1];
      var dx = x1 - x0, dy = y1 - y0, len = Math.sqrt(dx * dx + dy * dy);
      if (len < 1e-6) continue;
      var nx = -dy / len * hw, ny = dx / len * hw;
      var ex = 0, ey = 0, sx = 0, sy = 0;
      if (!closed && st.lineCap === 'square') { if (k === 0) { sx = -dx / len * hw; sy = -dy / len * hw; } if (k === segCount - 1) { ex = dx / len * hw; ey = dy / len * hw; } }
      emit(x0 + nx + sx, y0 + ny + sy, x1 + nx + ex, y1 + ny + ey, x1 - nx + ex, y1 - ny + ey);
      emit(x0 + nx + sx, y0 + ny + sy, x1 - nx + ex, y1 - ny + ey, x0 - nx + sx, y0 - ny + sy);
      /* juncao */
      if (thick && (closed || k < segCount - 1)) {
        var k2 = (k + 2) % n, x2 = p[k2 * 2], y2 = p[k2 * 2 + 1];
        var dx2 = x2 - x1, dy2 = y2 - y1, len2 = Math.sqrt(dx2 * dx2 + dy2 * dy2);
        if (len2 > 1e-6) {
          if (round) disc(x1, y1, hw, 0, Math.PI * 2);
          else {
            var nx2 = -dy2 / len2 * hw, ny2 = dx2 / len2 * hw;
            emit(x1, y1, x1 + nx, y1 + ny, x1 + nx2, y1 + ny2);
            emit(x1, y1, x1 - nx, y1 - ny, x1 - nx2, y1 - ny2);
            if (st.lineJoin === 'miter') {
              /* ponta do miter */
              var cr = dx * dy2 - dy * dx2;
              if (Math.abs(cr) > 1e-6) {
                var sgn = cr > 0 ? -1 : 1;
                var ax = x1 + sgn * nx, ay = y1 + sgn * ny, bx = x1 + sgn * nx2, by = y1 + sgn * ny2;
                var t = ((bx - ax) * dy2 - (by - ay) * dx2) / (dx * dy2 - dy * dx2);
                var mx = ax + dx * t, my = ay + dy * t;
                var ml = Math.hypot(mx - x1, my - y1) / hw;
                if (ml <= st.miterLimit && isFinite(mx)) emit(ax, ay, mx, my, bx, by);
              }
            }
          }
        }
      }
    }
    if (!closed && st.lineCap === 'round' && thick) {
      var a0 = Math.atan2(p[3] - p[1], p[2] - p[0]), a1 = Math.atan2(p[p.length - 1] - p[p.length - 3], p[p.length - 2] - p[p.length - 4]);
      disc(p[0], p[1], hw, a0 + Math.PI / 2, a0 + Math.PI * 1.5);
      disc(p[p.length - 2], p[p.length - 1], hw, a1 - Math.PI / 2, a1 + Math.PI / 2);
    }
  }
  if (grad) __triCFlush(); else __triFlush();
  if (saved) { this._paths = saved[0]; this._cur = saved[1]; }
  __touchCanvas(this.canvas);
};
C2.clip = function (a) {
  var saved = this._usePath(a);
  var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (var i = 0; i < this._paths.length; i++) { var p = this._paths[i].p; for (var k = 0; k < p.length; k += 2) { if (p[k] < x0) x0 = p[k]; if (p[k] > x1) x1 = p[k]; if (p[k + 1] < y0) y0 = p[k + 1]; if (p[k + 1] > y1) y1 = p[k + 1]; } }
  if (x0 > x1) { x0 = y0 = 0; x1 = y1 = 0; }
  var c = this._s.clip;
  if (c) { x0 = Math.max(x0, c[0]); y0 = Math.max(y0, c[1]); x1 = Math.min(x1, c[2]); y1 = Math.min(y1, c[3]); if (x1 < x0) x1 = x0; if (y1 < y0) y1 = y0; }
  this._s.clip = [x0, y0, x1, y1];
  this._reemitClip();
  if (saved) { this._paths = saved[0]; this._cur = saved[1]; }
};
C2.isPointInPath = function (a, b, c) {
  var saved = null, x = a, y = b;
  if (a instanceof Path2D) { saved = this._usePath(a); x = b; y = c; }
  var inside = false;
  for (var i = 0; i < this._paths.length; i++) {
    var p = this._paths[i].p, n = p.length / 2;
    for (var k = 0, j = n - 1; k < n; j = k++) {
      var xi = p[k * 2], yi = p[k * 2 + 1], xj = p[j * 2], yj = p[j * 2 + 1];
      if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside;
    }
  }
  if (saved) { this._paths = saved[0]; this._cur = saved[1]; }
  return inside;
};
C2.isPointInStroke = function () { return false; };

/* retangulos */
C2._covers = function (x, y, w, h) {   /* o retangulo (espaco do usuario) cobre o canvas inteiro? */
  var m = this._s.m;
  if (m[1] !== 0 || m[2] !== 0 || this._s.clip) return false;
  var X0 = m[0] * x + m[4], Y0 = m[3] * y + m[5], X1 = m[0] * (x + w) + m[4], Y1 = m[3] * (y + h) + m[5];
  if (X0 > X1) { var t = X0; X0 = X1; X1 = t; } if (Y0 > Y1) { var t2 = Y0; Y0 = Y1; Y1 = t2; }
  return X0 <= 0.5 && Y0 <= 0.5 && X1 >= this.canvas.width - 0.5 && Y1 >= this.canvas.height - 0.5;
};
C2._quad = function (x, y, w, h, c) {
  var m = this._s.m;
  var ax = m[0] * x + m[2] * y + m[4], ay = m[1] * x + m[3] * y + m[5];
  var bx = m[0] * (x + w) + m[2] * y + m[4], by = m[1] * (x + w) + m[3] * y + m[5];
  var cx = m[0] * (x + w) + m[2] * (y + h) + m[4], cy = m[1] * (x + w) + m[3] * (y + h) + m[5];
  var dx = m[0] * x + m[2] * (y + h) + m[4], dy = m[1] * x + m[3] * (y + h) + m[5];
  N.quad(ax, ay, bx, by, cx, cy, dx, dy, c[0], c[1], c[2], c[3]);
};
C2.fillRect = function (x, y, w, h) {
  x = +x; y = +y; w = +w; h = +h;
  if (!w || !h || !isFinite(x + y + w + h)) return;
  this._t();
  var style = this._s.fillStyle;
  if (style instanceof CanvasPattern) { this._patternRect(x, y, w, h); return; }
  if (style instanceof CanvasGradient) {
    if (style._type === 'radial' && this._radialRect(style, x, y, w, h)) return;
    var pts = [], m = this._s.m, gx = style._type === 'linear' ? 1 : 4, gy = gx, idx = [];
    for (var j = 0; j <= gy; j++) for (var i = 0; i <= gx; i++) { var ux = x + w * i / gx, uy = y + h * j / gy; pts.push(m[0] * ux + m[2] * uy + m[4], m[1] * ux + m[3] * uy + m[5]); }
    for (var j2 = 0; j2 < gy; j2++) for (var i2 = 0; i2 < gx; i2++) { var a = j2 * (gx + 1) + i2; idx.push(a, a + 1, a + gx + 2, a, a + gx + 2, a + gx + 1); }
    if (this._covers(x, y, w, h) && style._stops.every(function (s) { return s[1][3] >= 1; }) && this._s.globalAlpha >= 1) this._reset();
    this._fillTris(pts, idx, 'fc');
    __touchCanvas(this.canvas);
    return;
  }
  var c = this._solid('fc');
  if (c[3] <= 0) return;
  if (c[3] >= 254.5 && this._s.gco === 'source-over' && this._covers(x, y, w, h)) this._reset();
  var sh = this._shadowed();
  if (sh) { var ox = this._s.shadowOffsetX, oy = this._s.shadowOffsetY; this.save(); this._s.m = [1, 0, 0, 1, ox, oy]; this._s.m = __mmul(this._s.m, this._stack[this._stack.length - 1].m); this._quad(x, y, w, h, [sh[0], sh[1], sh[2], sh[3] * 255 * this._s.globalAlpha * (this._s.shadowBlur > 0 ? 0.6 : 1)]); var cl = this._s.clip; this._s = this._stack.pop(); this._s.clip = cl; }
  this._quad(x, y, w, h, c);
  __touchCanvas(this.canvas);
};
C2.strokeRect = function (x, y, w, h) {
  var sp = this._paths, cu = this._cur;
  this._paths = []; this._cur = null;
  this.rect(x, y, w, h); this.stroke();
  this._paths = sp; this._cur = cu;
};
C2.clearRect = function (x, y, w, h) {
  x = +x; y = +y; w = +w; h = +h;
  if (!isFinite(x + y + w + h)) return;
  if (this._covers(x, y, w, h)) { this._reset(); return; }
  /* limpeza parcial: o PS2 nao consegue "apagar" para transparente; pinta com a cor de fundo */
  this._t();
  var bg = __canvasClearColor(this.canvas);
  this._quad(x, y, w, h, bg);
  __touchCanvas(this.canvas);
};
C2._patternRect = function (x, y, w, h) {
  var pat = this._s.fillStyle, img = pat._img, src = __imgSource(img);
  if (!src) return;
  var iw = src.w, ih = src.h, rep = pat._rep;
  var rx = rep === 'repeat' || rep === 'repeat-x' || rep === '', ry = rep === 'repeat' || rep === 'repeat-y' || rep === '';
  var tx0 = rx ? Math.floor(x / iw) : 0, tx1 = rx ? Math.ceil((x + w) / iw) : 1, ty0 = ry ? Math.floor(y / ih) : 0, ty1 = ry ? Math.ceil((y + h) / ih) : 1;
  if ((tx1 - tx0) * (ty1 - ty0) > 3000) { TBc = [128, 128, 128, 255]; this._quad(x, y, w, h, [128, 128, 128, 255]); return; }
  for (var ty = ty0; ty < ty1; ty++) for (var tx = tx0; tx < tx1; tx++) {
    var px = tx * iw, py = ty * ih;
    var ax = Math.max(px, x), ay = Math.max(py, y), bx = Math.min(px + iw, x + w), by = Math.min(py + ih, y + h);
    if (bx <= ax || by <= ay) continue;
    this._img(src, ax - px, ay - py, bx - ax, by - ay, ax, ay, bx - ax, by - ay);
  }
  __touchCanvas(this.canvas);
};

/* imagens */
function __imgSource(img) {
  if (!img) return null;
  if (img._isCanvas) return { canvas: img._cid, w: img.width, h: img.height, el: img };
  if (img._bitmapOf) return __imgSource(img._bitmapOf);
  if (img._tex !== undefined && img._tex >= 0) return { tex: img._tex, w: img._nw, h: img._nh, opaque: img._opaque, el: img };
  if (img instanceof ImageData || (img.data && img.width && img.height && img.data.length === img.width * img.height * 4)) { var c = __canvasFromImageData(img); return __imgSource(c); }
  return null;
}
C2._img = function (src, sx, sy, sw, sh, dx, dy, dw, dh) {
  var m = this._s.m, a = Math.round(255 * this._s.globalAlpha);
  if (a <= 0) return;
  if (src.tex !== undefined) {
    var m0 = m[0], m1 = m[1], m2 = m[2], m3 = m[3], m4 = m[4], m5 = m[5], ex = dx + dw, ey = dy + dh;
    var sm = this._s.smooth && (dw - sw > 0.01 || sw - dw > 0.01 || dh - sh > 0.01 || sh - dh > 0.01 || m1 !== 0 || m2 !== 0 || (m4 | 0) !== m4 || (dx | 0) !== dx) ? 1 : 0;
    N.texQuad(src.tex, m0 * dx + m2 * dy + m4, m1 * dx + m3 * dy + m5, m0 * ex + m2 * dy + m4, m1 * ex + m3 * dy + m5,
      m0 * ex + m2 * ey + m4, m1 * ex + m3 * ey + m5, m0 * dx + m2 * ey + m4, m1 * dx + m3 * ey + m5, sx, sy, sx + sw, sy + sh, 255, 255, 255, a, sm);
  } else {
    /* canvas dentro de canvas: replay com recorte no retangulo de destino */
    var sxs = dw / sw, sys = dh / sh;
    var mm = __mmul(m, [sxs, 0, 0, sys, dx - sx * sxs, dy - sy * sys]);
    var corners = [[dx, dy], [dx + dw, dy], [dx + dw, dy + dh], [dx, dy + dh]], x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    corners.forEach(function (c) { var px = m[0] * c[0] + m[2] * c[1] + m[4], py = m[1] * c[0] + m[3] * c[1] + m[5]; x0 = Math.min(x0, px); y0 = Math.min(y0, py); x1 = Math.max(x1, px); y1 = Math.max(y1, py); });
    var cl = this._s.clip; if (cl) { x0 = Math.max(x0, cl[0]); y0 = Math.max(y0, cl[1]); x1 = Math.min(x1, cl[2]); y1 = Math.min(y1, cl[3]); }
    N.clip(x0, y0, x1, y1);
    N.sub(src.canvas, mm[0], mm[1], mm[2], mm[3], mm[4], mm[5], a);
    this._reemitClip();
  }
};
C2.drawImage = function (img, a1, a2, a3, a4, a5, a6, a7, a8) {
  var src = __imgSource(img);
  if (!src) {
    if (img === undefined || img === null) throw new TypeError("drawImage: imagem invalida (undefined)");
    return;   /* imagem ainda nao carregada: o navegador tambem nao desenha nada */
  }
  var sx = 0, sy = 0, sw = src.w, sh = src.h, dx, dy, dw, dh;
  if (arguments.length <= 3) { dx = a1; dy = a2; dw = sw; dh = sh; }
  else if (arguments.length <= 5) { dx = a1; dy = a2; dw = a3; dh = a4; }
  else { sx = a1; sy = a2; sw = a3; sh = a4; dx = a5; dy = a6; dw = a7; dh = a8; }
  sx = +sx; sy = +sy; sw = +sw; sh = +sh; dx = +dx; dy = +dy; dw = +dw; dh = +dh;
  if (!isFinite(sx + sy + sw + sh + dx + dy + dw + dh) || !sw || !sh || !dw || !dh) return;
  if (sw < 0) { sx += sw; sw = -sw; } if (sh < 0) { sy += sh; sh = -sh; }
  /* recorta a origem ao tamanho da imagem (ajustando o destino) */
  var fx = dw / sw, fy = dh / sh;
  if (sx < 0) { dx -= sx * fx; dw += sx * fx; sw += sx; sx = 0; }
  if (sy < 0) { dy -= sy * fy; dh += sy * fy; sh += sy; sy = 0; }
  if (sx + sw > src.w) { var ex = sx + sw - src.w; sw -= ex; dw -= ex * fx; }
  if (sy + sh > src.h) { var ey = sy + sh - src.h; sh -= ey; dh -= ey * fy; }
  if (sw <= 0 || sh <= 0) return;
  this._t();
  if (src.opaque && this._s.globalAlpha >= 1 && this._covers(dx, dy, dw, dh)) this._reset();
  this._img(src, sx, sy, sw, sh, dx, dy, dw, dh);
  __touchCanvas(this.canvas);
};
C2.createLinearGradient = function (x0, y0, x1, y1) { return new CanvasGradient('linear', [+x0, +y0, +x1, +y1]); };
C2.createRadialGradient = function (x0, y0, r0, x1, y1, r1) { return new CanvasGradient('radial', [+x0, +y0, +r0, +x1, +y1, +r1]); };
C2.createConicGradient = function (a, x, y) { return new CanvasGradient('conic', [+a, +x, +y]); };
C2.createPattern = function (img, rep) { if (!img) return null; return new CanvasPattern(img, rep); };

/* texto */
C2._textX = function (w) {
  var al = this._s.textAlign, rtl = this._s.direction === 'rtl';
  if (al === 'center') return -w / 2;
  if (al === 'right' || (al === 'end' && !rtl) || (al === 'start' && rtl)) return -w;
  return 0;
};
C2._textY = function (size) {
  var asc = FONT.ascent * size / FONT.size, desc = FONT.descent * size / FONT.size, em = size;
  switch (this._s.textBaseline) {
  case 'top': return asc * 0.93;
  case 'hanging': return asc * 0.8;
  case 'middle': return asc - (asc + desc) / 2 + desc * 0.15;
  case 'bottom': case 'ideographic': return -desc;
  default: return 0;
  }
};
C2.fillText = function (text, x, y, maxW) { this._text(text, x, y, maxW, 'fc'); };
C2.strokeText = function (text, x, y, maxW) {
  var st = this._s, hw = Math.max(0.75, st.lineWidth / 2);
  var offs = [[-hw, 0], [hw, 0], [0, -hw], [0, hw], [-hw * 0.7, -hw * 0.7], [hw * 0.7, hw * 0.7], [hw * 0.7, -hw * 0.7], [-hw * 0.7, hw * 0.7]];
  if (hw < 1.5) offs = offs.slice(0, 4);
  for (var i = 0; i < offs.length; i++) this._text(text, x + offs[i][0], y + offs[i][1], maxW, 'sc');
};
C2._text = function (text, x, y, maxW, key) {
  text = String(text).replace(/[\t\n\r\f]/g, ' ');
  x = +x; y = +y; if (!isFinite(x) || !isFinite(y) || !text) return;
  __fontInit();
  this._t();
  var pf = this._s.pf, size = pf.size;
  var w = __textWidth(text, size, this._s.ls), sx = 1;
  if (maxW !== undefined && maxW > 0 && w > maxW) { sx = maxW / w; w = maxW; }
  var style = this._s[key], c;
  if (style instanceof CanvasGradient) { var ev = style._prep(this._s.m); var mid = this._pt(x + this._textX(w) + w / 2, y); c = style._at(ev(mid[0], mid[1]), this._s.globalAlpha); }
  else if (style instanceof CanvasPattern) c = [128, 128, 128, 255 * this._s.globalAlpha];
  else c = this._solid(key);
  if (c[3] <= 0) return;
  var bx = x + this._textX(w), by = y + this._textY(size);
  var sh = this._shadowed();
  if (sh && key === 'fc') {
    var m2 = this._s.m.slice(); m2[4] += this._s.shadowOffsetX; m2[5] += this._s.shadowOffsetY;
    __drawGlyphs(text, bx, by, size, pf.bold, pf.italic, sh[0], sh[1], sh[2], sh[3] * c[3] * (this._s.shadowBlur > 0 ? 0.7 : 1), m2, this._s.ls, sx);
  }
  __drawGlyphs(text, bx, by, size, pf.bold, pf.italic, c[0], c[1], c[2], c[3], this._s.m, this._s.ls, sx);
  __touchCanvas(this.canvas);
};
C2.measureText = function (text) {
  __fontInit();
  var size = this._s.pf.size, w = __textWidth(String(text), size, this._s.ls);
  var asc = FONT.ascent * size / FONT.size, desc = FONT.descent * size / FONT.size;
  var l = -this._textX(w);
  return { width: w, actualBoundingBoxLeft: l, actualBoundingBoxRight: w - l, actualBoundingBoxAscent: asc * 0.75, actualBoundingBoxDescent: desc * 0.6,
    fontBoundingBoxAscent: asc, fontBoundingBoxDescent: desc, emHeightAscent: asc, emHeightDescent: desc, alphabeticBaseline: 0, hangingBaseline: asc * 0.8, ideographicBaseline: -desc };
};

/* pixels */
function ImageData(a, b, c) {
  if (a instanceof Uint8ClampedArray) { this.data = a; this.width = b; this.height = c || (a.length / 4 / b); }
  else { this.width = a; this.height = b; this.data = new Uint8ClampedArray(a * b * 4); }
  this.colorSpace = 'srgb';
}
G.ImageData = ImageData;
var __gidWarn = false;
C2.createImageData = function (w, h) { if (typeof w === 'object') return new ImageData(w.width, w.height); return new ImageData(Math.abs(Math.floor(w)) || 1, Math.abs(Math.floor(h)) || 1); };
C2.getImageData = function (x, y, w, h) {
  x = Math.floor(+x || 0); y = Math.floor(+y || 0); w = Math.max(1, Math.floor(+w || 1)); h = Math.max(1, Math.floor(+h || 1));
  var img = new ImageData(w, h);
  __triFlush(); __triCFlush();
  var ab = N.readPixels ? N.readPixels(this.canvas._cid, x, y, w, h) : null;
  if (ab) img.data.set(new Uint8Array(ab));
  else if (!__gidWarn) { __gidWarn = true; console.warn('getImageData: area grande demais para ler'); }
  return img;
};
C2.putImageData = function (img, dx, dy, dirX, dirY, dirW, dirH) {
  var w = img.width, h = img.height;
  dx = Math.floor(+dx || 0); dy = Math.floor(+dy || 0);
  this._t();
  if (dx <= 0 && dy <= 0 && dx + w >= this.canvas.width && dy + h >= this.canvas.height) this._reset();
  var id = N.texNew(w, h, img.data);
  if (id < 0) return;
  this._owned.push(id);
  var sx = 0, sy = 0, sw = w, sh = h;
  if (dirW !== undefined) { sx = dirX; sy = dirY; sw = dirW; sh = dirH; }
  N.texQuad(id, dx + sx, dy + sy, dx + sx + sw, dy + sy, dx + sx + sw, dy + sy + sh, dx + sx, dy + sy + sh, sx, sy, sx + sw, sy + sh, 255, 255, 255, 255, 0);
  __touchCanvas(this.canvas);
};
C2.drawFocusIfNeeded = function () {};
C2.scrollPathIntoView = function () {};

/* ---------- <canvas> ---------- */
var __canvasList = [];
function __initCanvasElement(el) {
  el._isCanvas = true;
  el._cid = N.canvasNew();
  el._ctx = null;
  if (el._cid < 0) throw new Error('canvas demais (maximo 512)');
  __canvasList.push(el);
}
function __touchCanvas(c) { /* o conteudo e reproduzido ao vivo via primitiva SUB; nada a fazer */ }
function __canvasClearColor(cv) {
  var n = cv;
  while (n && n.nodeType === 1) { var cs = n._cs; if (cs && cs.bg && cs.bg[3] > 0) return [cs.bg[0], cs.bg[1], cs.bg[2], 255]; n = n.parentNode; }
  var b = __pageBg(); return [b[0], b[1], b[2], 255];
}
function __canvasFromImageData(img) {
  var c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  c.getContext('2d').putImageData(img, 0, 0);
  return c;
}
__defElem('HTMLCanvasElement', ['canvas'], {
  get width() { var v = this._attrs.width; return v === undefined ? 300 : (parseInt(v, 10) || 0); },
  set width(v) { this._attrs.width = String(Math.max(0, Math.floor(+v || 0))); this._resize(); },
  get height() { var v = this._attrs.height; return v === undefined ? 150 : (parseInt(v, 10) || 0); },
  set height(v) { this._attrs.height = String(Math.max(0, Math.floor(+v || 0))); this._resize(); },
  _resize: function () { N.canvasReset(this._cid); if (this._ctx) this._ctx._resetAll(); __invalidateAll(); },
  _attrChanged: function (n) { if (n === 'width' || n === 'height') { N.canvasReset(this._cid); if (this._ctx) this._ctx._resetAll(); } },
  getContext: function (type) {
    type = String(type).toLowerCase();
    if (type === '2d') { if (this._gl) return null; if (!this._ctx) this._ctx = new CanvasRenderingContext2D(this); return this._ctx; }
    if (type === 'webgl' || type === 'experimental-webgl' || type === 'webgl2') {
      if (this._ctx) return null;
      return __glGetContext(this, type, arguments[1]);
    }
    if (type === 'webgpu') return null;
    if (type === 'bitmaprenderer') return { transferFromImageBitmap: function () {} };
    return null;
  },
  toDataURL: function () { return 'data:image/png;base64,'; },
  toBlob: function (cb) { setTimeout(function () { cb(new Blob([])); }, 0); },
  captureStream: function () { return {}; },
  transferControlToOffscreen: function () { return this; }
});
G.OffscreenCanvas = function (w, h) {
  var c = document.createElement('canvas'); c.width = w; c.height = h;
  c.convertToBlob = function () { return Promise.resolve(new Blob([])); };
  c.transferToImageBitmap = function () { return { _bitmapOf: c, width: c.width, height: c.height, close: function () {} }; };
  return c;
};
G.ImageBitmap = function () {};
G.createImageBitmap = function (src, a, b, c, d) {
  if (src instanceof ImageData) return Promise.resolve(__canvasFromImageData(src));
  if (src && src._isCanvas) return Promise.resolve(src);
  if (src && src._tex !== undefined) {
    if (src._loaded) return Promise.resolve(src);
    return new Promise(function (ok, bad) { src.addEventListener('load', function () { ok(src); }); src.addEventListener('error', bad); });
  }
  return Promise.resolve(src);
};
