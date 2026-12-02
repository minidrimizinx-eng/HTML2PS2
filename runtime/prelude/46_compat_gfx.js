/* ==== v2.1 compatibilidade: graficos (geometria, canvas -> PNG, FontFace, contextos extras) ==== */

/* ---------- geometria: DOMPoint, DOMRect, DOMQuad (+ ReadOnly), DOMMatrix mais completo ---------- */
class DOMPointReadOnly {
  constructor(x, y, z, w) { this._x = +x || 0; this._y = +y || 0; this._z = +z || 0; this._w = w === undefined ? 1 : +w; }
  get x() { return this._x; } get y() { return this._y; } get z() { return this._z; } get w() { return this._w; }
  static fromPoint(p) { p = p || {}; return new this(p.x, p.y, p.z, p.w); }
  matrixTransform(m) { m = m instanceof DOMMatrix ? m : new DOMMatrix(m); var r = m.transformPoint(this); return new DOMPoint(r.x, r.y, r.z, r.w); }
  toJSON() { return { x: this.x, y: this.y, z: this.z, w: this.w }; }
}
class DOMPoint extends DOMPointReadOnly {
  get x() { return this._x; } set x(v) { this._x = +v; } get y() { return this._y; } set y(v) { this._y = +v; }
  get z() { return this._z; } set z(v) { this._z = +v; } get w() { return this._w; } set w(v) { this._w = +v; }
}
class DOMRectReadOnly {
  constructor(x, y, w, h) { this._x = +x || 0; this._y = +y || 0; this._w = +w || 0; this._h = +h || 0; }
  get x() { return this._x; } get y() { return this._y; } get width() { return this._w; } get height() { return this._h; }
  get left() { return Math.min(this._x, this._x + this._w); } get right() { return Math.max(this._x, this._x + this._w); }
  get top() { return Math.min(this._y, this._y + this._h); } get bottom() { return Math.max(this._y, this._y + this._h); }
  static fromRect(r) { r = r || {}; return new this(r.x, r.y, r.width, r.height); }
  toJSON() { return { x: this.x, y: this.y, width: this.width, height: this.height, top: this.top, right: this.right, bottom: this.bottom, left: this.left }; }
}
class DOMRect extends DOMRectReadOnly {
  get x() { return this._x; } set x(v) { this._x = +v; } get y() { return this._y; } set y(v) { this._y = +v; }
  get width() { return this._w; } set width(v) { this._w = +v; } get height() { return this._h; } set height(v) { this._h = +v; }
  /* compatibilidade com codigo antigo que escrevia left/top direto */
  get left() { return Math.min(this._x, this._x + this._w); } set left(v) { this._x = +v; }
  get top() { return Math.min(this._y, this._y + this._h); } set top(v) { this._y = +v; }
  get right() { return Math.max(this._x, this._x + this._w); } set right(v) { this._w = +v - this._x; }
  get bottom() { return Math.max(this._y, this._y + this._h); } set bottom(v) { this._h = +v - this._y; }
}
class DOMQuad {
  constructor(p1, p2, p3, p4) { this.p1 = DOMPoint.fromPoint(p1); this.p2 = DOMPoint.fromPoint(p2); this.p3 = DOMPoint.fromPoint(p3); this.p4 = DOMPoint.fromPoint(p4); }
  static fromRect(r) { r = r || {}; var x = +r.x || 0, y = +r.y || 0, w = +r.width || 0, h = +r.height || 0; return new DOMQuad({ x: x, y: y }, { x: x + w, y: y }, { x: x + w, y: y + h }, { x: x, y: y + h }); }
  static fromQuad(q) { return new DOMQuad(q.p1, q.p2, q.p3, q.p4); }
  getBounds() { var xs = [this.p1.x, this.p2.x, this.p3.x, this.p4.x], ys = [this.p1.y, this.p2.y, this.p3.y, this.p4.y]; var x0 = Math.min.apply(null, xs), y0 = Math.min.apply(null, ys); return new DOMRect(x0, y0, Math.max.apply(null, xs) - x0, Math.max.apply(null, ys) - y0); }
  toJSON() { return { p1: this.p1.toJSON(), p2: this.p2.toJSON(), p3: this.p3.toJSON(), p4: this.p4.toJSON() }; }
}
G.DOMPointReadOnly = DOMPointReadOnly; G.DOMPoint = DOMPoint; G.DOMRectReadOnly = DOMRectReadOnly; G.DOMRect = DOMRect; G.DOMQuad = DOMQuad;
G.DOMRectList = function DOMRectList() {};
(function () {
  var Old = DOMMatrix, P = Old.prototype;
  function parseTf(s) {
    var m = [1, 0, 0, 1, 0, 0], re = /(\w+)\(([^)]*)\)/g, t;
    s = String(s).trim(); if (!s || s === 'none') return m;
    while ((t = re.exec(s))) {
      var f = t[1], a = t[2].split(/[\s,]+/).filter(Boolean).map(function (v) { return parseFloat(v) * (/deg$/.test(v) ? Math.PI / 180 : /turn$/.test(v) ? 2 * Math.PI : /grad$/.test(v) ? Math.PI / 200 : 1); }), k;
      var rawDeg = t[2].split(/[\s,]+/).filter(Boolean);
      if (f === 'matrix') k = a.slice(0, 6);
      else if (f === 'matrix3d') k = [a[0], a[1], a[4], a[5], a[12], a[13]];
      else if (f === 'translate' || f === 'translate3d') k = [1, 0, 0, 1, a[0] || 0, a[1] || 0];
      else if (f === 'translateX') k = [1, 0, 0, 1, a[0], 0];
      else if (f === 'translateY') k = [1, 0, 0, 1, 0, a[0]];
      else if (f === 'scale' || f === 'scale3d') k = [a[0], 0, 0, a[1] === undefined ? a[0] : a[1], 0, 0];
      else if (f === 'scaleX') k = [a[0], 0, 0, 1, 0, 0];
      else if (f === 'scaleY') k = [1, 0, 0, a[0], 0, 0];
      else if (f === 'rotate' || f === 'rotateZ') { var r = /deg|turn|grad|rad/.test(rawDeg[0]) ? a[0] : a[0] * Math.PI / 180; k = [Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0]; }
      else if (f === 'skewX') k = [1, 0, Math.tan(a[0]), 1, 0, 0];
      else if (f === 'skewY') k = [1, Math.tan(a[0]), 0, 1, 0, 0];
      else if (f === 'skew') k = [1, Math.tan(a[1] || 0), Math.tan(a[0]), 1, 0, 0];
      else throw new DOMException("DOMMatrix: funcao de transform '" + f + "' nao suportada", 'SyntaxError');
      m = __mmul(m, k);
    }
    return m;
  }
  DOMMatrix = function DOMMatrix(init) {
    if (!(this instanceof DOMMatrix)) throw new TypeError("Failed to construct 'DOMMatrix': use 'new'");
    var m = [1, 0, 0, 1, 0, 0];
    if (typeof init === 'string') m = parseTf(init);
    else if (init && typeof init.length === 'number' && init.length >= 6) { var arr = Array.prototype.slice.call(init); m = arr.length === 16 ? [arr[0], arr[1], arr[4], arr[5], arr[12], arr[13]] : arr.slice(0, 6); }
    else if (init && typeof init === 'object' && 'a' in init) m = [init.a, init.b, init.c, init.d, init.e, init.f];
    this.a = +m[0]; this.b = +m[1]; this.c = +m[2]; this.d = +m[3]; this.e = +m[4]; this.f = +m[5];
  };
  DOMMatrix.prototype = P; P.constructor = DOMMatrix;
  var map = { m11: 'a', m12: 'b', m21: 'c', m22: 'd', m41: 'e', m42: 'f' };
  Object.keys(map).forEach(function (k) { Object.defineProperty(P, k, { get: function () { return this[map[k]]; }, set: function (v) { this[map[k]] = +v; }, configurable: true }); });
  ['m13', 'm14', 'm23', 'm24', 'm31', 'm32', 'm34', 'm43'].forEach(function (k) { Object.defineProperty(P, k, { get: function () { return 0; }, set: function () {}, configurable: true }); });
  ['m33', 'm44'].forEach(function (k) { Object.defineProperty(P, k, { get: function () { return 1; }, set: function () {}, configurable: true }); });
  function self(name, fn) { P[name + 'Self'] = function () { var r = fn.apply(this, arguments); this.a = r.a; this.b = r.b; this.c = r.c; this.d = r.d; this.e = r.e; this.f = r.f; return this; }; }
  P.scale = function (sx, sy, sz, ox, oy) { if (sx === undefined) sx = 1; if (sy === undefined) sy = sx; var m = this; if (ox || oy) m = m.translate(ox || 0, oy || 0); m = m.multiply(new DOMMatrix([sx, 0, 0, sy, 0, 0])); if (ox || oy) m = m.translate(-(ox || 0), -(oy || 0)); return m; };
  P.scaleNonUniform = function (sx, sy) { return this.scale(sx, sy === undefined ? 1 : sy); };
  P.scale3d = function (s, ox, oy) { return this.scale(s, s, 1, ox, oy); };
  P.rotate = function (rx, ry, rz) { var deg = ry === undefined && rz === undefined ? rx : (rz || 0); var r = (deg || 0) * Math.PI / 180, c = Math.cos(r), s = Math.sin(r); return this.multiply(new DOMMatrix([c, s, -s, c, 0, 0])); };
  P.rotateFromVector = function (x, y) { return this.rotate(Math.atan2(y, x) * 180 / Math.PI); };
  P.rotateAxisAngle = function (x, y, z, ang) { return this.rotate(z >= 0 ? ang : -ang); };
  P.skewX = function (d) { return this.multiply(new DOMMatrix([1, 0, Math.tan((d || 0) * Math.PI / 180), 1, 0, 0])); };
  P.skewY = function (d) { return this.multiply(new DOMMatrix([1, Math.tan((d || 0) * Math.PI / 180), 0, 1, 0, 0])); };
  P.flipX = function () { return this.multiply(new DOMMatrix([-1, 0, 0, 1, 0, 0])); };
  P.flipY = function () { return this.multiply(new DOMMatrix([1, 0, 0, -1, 0, 0])); };
  P.preMultiplySelf = function (o) { var r = new DOMMatrix(o).multiply(this); this.a = r.a; this.b = r.b; this.c = r.c; this.d = r.d; this.e = r.e; this.f = r.f; return this; };
  ['multiply', 'translate', 'scale', 'scale3d', 'rotate', 'rotateFromVector', 'rotateAxisAngle', 'skewX', 'skewY'].forEach(function (k) { self(k, P[k]); });
  P.setMatrixValue = function (s) { var m = parseTf(s); this.a = m[0]; this.b = m[1]; this.c = m[2]; this.d = m[3]; this.e = m[4]; this.f = m[5]; return this; };
  P.transformPoint = function (p) { p = p || {}; var x = +p.x || 0, y = +p.y || 0; return new DOMPoint(this.a * x + this.c * y + this.e, this.b * x + this.d * y + this.f, +p.z || 0, p.w === undefined ? 1 : +p.w); };
  P.toFloat32Array = function () { return new Float32Array([this.a, this.b, 0, 0, this.c, this.d, 0, 0, 0, 0, 1, 0, this.e, this.f, 0, 1]); };
  P.toFloat64Array = function () { return new Float64Array([this.a, this.b, 0, 0, this.c, this.d, 0, 0, 0, 0, 1, 0, this.e, this.f, 0, 1]); };
  P.toString = function () { return 'matrix(' + [this.a, this.b, this.c, this.d, this.e, this.f].join(', ') + ')'; };
  P.toJSON = function () { var o = {}; ['a', 'b', 'c', 'd', 'e', 'f', 'm11', 'm12', 'm13', 'm14', 'm21', 'm22', 'm23', 'm24', 'm31', 'm32', 'm33', 'm34', 'm41', 'm42', 'm43', 'm44', 'is2D', 'isIdentity'].forEach(function (k) { o[k] = this[k]; }, this); return o; };
  DOMMatrix.fromMatrix = function (o) { return new DOMMatrix(o || undefined); };
  DOMMatrix.fromFloat32Array = DOMMatrix.fromFloat64Array = function (a) { return new DOMMatrix(a); };
  G.DOMMatrix = G.DOMMatrixReadOnly = G.WebKitCSSMatrix = G.SVGMatrix = DOMMatrix;
})();
Element.prototype.getBoxQuads = function () { var r = this.getBoundingClientRect(); return [DOMQuad.fromRect(r)]; };

/* ---------- PNG (canvas.toDataURL / toBlob / convertToBlob) ---------- */
function __pngEncode(w, h, rgba) {
  var row = w * 4 + 1, raw = new Uint8Array(row * h);
  for (var y = 0; y < h; y++) { raw[y * row] = 0; raw.set(rgba.subarray(y * w * 4, (y + 1) * w * 4), y * row + 1); }
  var def = __deflateStored(raw), ad = __adler32(raw);
  var z = new Uint8Array(def.length + 6); z[0] = 0x78; z[1] = 0x01; z.set(def, 2);
  z[z.length - 4] = ad >>> 24; z[z.length - 3] = (ad >>> 16) & 255; z[z.length - 2] = (ad >>> 8) & 255; z[z.length - 1] = ad & 255;
  function chunk(type, data) {
    var c = new Uint8Array(12 + data.length), n = data.length;
    c[0] = n >>> 24; c[1] = (n >>> 16) & 255; c[2] = (n >>> 8) & 255; c[3] = n & 255;
    for (var i = 0; i < 4; i++) c[4 + i] = type.charCodeAt(i);
    c.set(data, 8);
    var crc = __crc32(c.subarray(4, 8 + n));
    c[8 + n] = crc >>> 24; c[9 + n] = (crc >>> 16) & 255; c[10 + n] = (crc >>> 8) & 255; c[11 + n] = crc & 255;
    return c;
  }
  var ihdr = new Uint8Array(13);
  ihdr[0] = w >>> 24; ihdr[1] = (w >>> 16) & 255; ihdr[2] = (w >>> 8) & 255; ihdr[3] = w & 255;
  ihdr[4] = h >>> 24; ihdr[5] = (h >>> 16) & 255; ihdr[6] = (h >>> 8) & 255; ihdr[7] = h & 255;
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  var parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', z), chunk('IEND', new Uint8Array(0))];
  var tot = 0; parts.forEach(function (p) { tot += p.length; });
  var out = new Uint8Array(tot), o = 0; parts.forEach(function (p) { out.set(p, o); o += p.length; });
  return out;
}
var __canvasURLs = [];   /* ultimos toDataURL: img.src = canvas.toDataURL() nao precisa decodificar de novo */
function __canvasPixels(cv) {
  var w = cv.width | 0, h = cv.height | 0;
  if (!w || !h) return null;
  var px = null;
  if (cv._ctx && cv._ctx.getImageData) { try { px = cv._ctx.getImageData(0, 0, w, h).data; } catch (e) { px = null; } }
  else if (cv._gl && cv._gl.readPixels) {
    try { var gl = cv._gl, b = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, 0x1908, 0x1401, b); px = new Uint8ClampedArray(w * h * 4); for (var y = 0; y < h; y++) px.set(b.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); } catch (e2) { px = null; }
  }
  if (!px) px = new Uint8ClampedArray(w * h * 4);
  return { w: w, h: h, data: px };
}
function __canvasPNG(cv) {
  var p = __canvasPixels(cv);
  if (!p) return null;
  if (p.w * p.h > 640 * 512) console.warn('toDataURL: canvas grande (' + p.w + 'x' + p.h + '), pode gastar muita memoria no PS2');
  return { png: __pngEncode(p.w, p.h, new Uint8Array(p.data.buffer, p.data.byteOffset, p.data.length)), px: p };
}
function __canvasToDataURL(type, q) {
  if (!this.width || !this.height) return 'data:,';
  type = String(type || 'image/png').toLowerCase();
  if (type !== 'image/png' && !__canvasToDataURL._warned) { __canvasToDataURL._warned = true; console.warn('toDataURL(' + type + '): o PS2 gera sempre PNG'); }
  var r = __canvasPNG(this);
  if (!r) return 'data:,';
  var url = 'data:image/png;base64,' + __b64enc(r.png);
  __canvasURLs.push({ url: url, px: r.px }); if (__canvasURLs.length > 3) __canvasURLs.shift();
  return url;
}
function __canvasToBlob(cb, type, q) {
  if (typeof cb !== 'function') throw new TypeError('toBlob: o primeiro argumento precisa ser uma funcao');
  var self = this;
  setTimeout(function () { var r = __canvasPNG(self); cb(r ? new Blob([r.png], { type: 'image/png' }) : null); }, 0);
}
(function () {
  var P = G.HTMLCanvasElement.prototype;
  P.toDataURL = __canvasToDataURL;
  P.toBlob = __canvasToBlob;
  P.convertToBlob = function (o) { var self = this; return new Promise(function (ok) { var r = __canvasPNG(self); ok(new Blob(r ? [r.png] : [], { type: 'image/png' })); }); };
  P.captureStream = function (fps) { var s = new (G.MediaStream || Object)(); s._canvas = this; return s; };
  var gc = P.getContext;
  P.getContext = function (type, opt) {
    type = String(type).toLowerCase();
    if (type === 'bitmaprenderer') {
      if (this._bmr) return this._bmr;
      if (this._ctx || this._gl) return null;
      this._ctx = new CanvasRenderingContext2D(this); this._bmr = new ImageBitmapRenderingContext(this);
      return this._bmr;
    }
    if (this._bmr) return null;
    return gc.call(this, type, opt);
  };
})();
/* img.src = blob:... ou um toDataURL recente */
(function () {
  var old = __loadImage;
  __loadImage = function (img, src) {
    src = src ? String(src) : src;
    if (src && /^data:image\/png;base64,/.test(src)) {
      for (var i = __canvasURLs.length - 1; i >= 0; i--) if (__canvasURLs[i].url === src) {
        var p = __canvasURLs[i].px, id = N.texNew(p.w, p.h, p.data);
        if (id >= 0) {
          img._loaded = true; img._tex = id; img._nw = p.w; img._nh = p.h; img._opaque = false; img._avg = [128, 128, 128];
          __touch(); Promise.resolve().then(function () { img.dispatchEvent(new Event('load')); });
          return;
        }
      }
    }
    if (src && /^blob:/i.test(src)) {
      var b = __blobs[src.split('#')[0]];
      if (b && b._bytes) {
        var u = b._bytes(), mime = b.type || (u[0] === 0x89 ? 'image/png' : u[0] === 0xff ? 'image/jpeg' : u[0] === 0x47 ? 'image/gif' : u[0] === 0x42 ? 'image/bmp' : 'image/png');
        if (mime === 'image/jpg') mime = 'image/jpeg';
        return old(img, 'data:' + mime + ';base64,' + __b64enc(u));
      }
      if (b && b._path) return old(img, b._path);
    }
    return old(img, src);
  };
})();

/* ---------- ImageBitmap, createImageBitmap mais completo, OffscreenCanvas de verdade ---------- */
class ImageBitmap {
  constructor() { throw new TypeError('Illegal constructor'); }
  close() { this._closed = true; this.width = 0; this.height = 0; }
}
function __mkBitmap(src, w, h) { var b = Object.create(ImageBitmap.prototype); b._bitmapOf = src; b.width = w; b.height = h; return b; }
G.ImageBitmap = ImageBitmap;
Object.defineProperty(ImageBitmap, Symbol.hasInstance, { value: function (o) { return !!o && (Object.getPrototypeOf(o) === ImageBitmap.prototype || !!o._bitmapOf); } });
(function () {
  var old = G.createImageBitmap;
  G.createImageBitmap = function (src, a, b, c, d) {
    var opt = typeof a === 'object' ? a : (typeof d === 'object' ? null : arguments[5]);
    if (src === undefined || src === null) return Promise.reject(new TypeError("createImageBitmap: a imagem e nula"));
    if (src instanceof G.Blob) {
      return new Promise(function (ok, bad) {
        var img = new Image(), u = URL.createObjectURL(src);
        img.onload = function () { URL.revokeObjectURL(u); ok(G.createImageBitmap(img, a, b, c, d)); };
        img.onerror = function () { URL.revokeObjectURL(u); bad(new DOMException('createImageBitmap: nao foi possivel decodificar a imagem', 'InvalidStateError')); };
        img.src = u;
      });
    }
    if (src instanceof ImageBitmap && src._bitmapOf) src = src._bitmapOf;
    if (src instanceof G.VideoFrame) src = src._src;
    if (typeof b === 'number' && typeof c === 'number') {
      /* recorte: copia para um canvas */
      return old(src).then(function (s) {
        var cv = document.createElement('canvas'); cv.width = Math.abs(c); cv.height = Math.abs(d);
        cv.getContext('2d').drawImage(s, a, b, c, d, 0, 0, Math.abs(c), Math.abs(d));
        return __mkBitmap(cv, cv.width, cv.height);
      });
    }
    return old(src).then(function (s) {
      var w = s.naturalWidth || s.width || 0, h = s.naturalHeight || s.height || 0;
      if (opt && (opt.resizeWidth || opt.resizeHeight || opt.imageOrientation === 'flipY')) {
        var rw = opt.resizeWidth || Math.round(w * (opt.resizeHeight / h)), rh = opt.resizeHeight || Math.round(h * (opt.resizeWidth / w));
        var cv = document.createElement('canvas'); cv.width = rw; cv.height = rh; var x = cv.getContext('2d');
        if (opt.imageOrientation === 'flipY') { x.translate(0, rh); x.scale(1, -1); }
        x.drawImage(s, 0, 0, rw, rh);
        return __mkBitmap(cv, rw, rh);
      }
      return __mkBitmap(s, w, h);
    });
  };
  /* drawImage / texImage2D / createPattern aceitam ImageBitmap e VideoFrame */
  var unwrap = function (o) { return o && o._bitmapOf ? o._bitmapOf : (o && o._isVideoFrame ? o._src : o); };
  var di = C2.drawImage;
  C2.drawImage = function (img) { var u = unwrap(img); if (u === img) return di.apply(this, arguments); var a = Array.prototype.slice.call(arguments); a[0] = u; return di.apply(this, a); };
  var cp = C2.createPattern;
  if (cp) C2.createPattern = function (img, rep) { return cp.call(this, unwrap(img), rep); };
  if (G.WebGLRenderingContext && G.WebGLRenderingContext.prototype) {
    var GP = G.WebGLRenderingContext.prototype;
    ['texImage2D', 'texSubImage2D'].forEach(function (k) { var f = GP[k]; if (typeof f === 'function') GP[k] = function () { var a = Array.prototype.slice.call(arguments); for (var i = 0; i < a.length; i++) a[i] = unwrap(a[i]); return f.apply(this, a); }; });
  }
})();
class ImageBitmapRenderingContext {
  constructor(canvas) { this.canvas = canvas; }
  transferFromImageBitmap(b) {
    var x = this.canvas._ctx; x.clearRect(0, 0, this.canvas.width, this.canvas.height);
    if (b) { var s = b._bitmapOf || b; x.drawImage(s, 0, 0, this.canvas.width, this.canvas.height); if (b.close) b.close(); }
  }
}
G.ImageBitmapRenderingContext = ImageBitmapRenderingContext;
G.OffscreenCanvasRenderingContext2D = function OffscreenCanvasRenderingContext2D() { throw new TypeError('Illegal constructor'); };
G.OffscreenCanvasRenderingContext2D.prototype = CanvasRenderingContext2D.prototype;
Object.defineProperty(G.OffscreenCanvasRenderingContext2D, Symbol.hasInstance, { value: function (o) { return o instanceof CanvasRenderingContext2D && !!o.canvas && !!o.canvas._offscreen; } });
G.OffscreenCanvas = function OffscreenCanvas(w, h) {
  if (!new.target) throw new TypeError("Failed to construct 'OffscreenCanvas': use 'new'");
  var c = document.createElement('canvas'); c.width = w; c.height = h; c._offscreen = true;
  c.convertToBlob = G.HTMLCanvasElement.prototype.convertToBlob;
  c.transferToImageBitmap = function () {
    var cv = document.createElement('canvas'); cv.width = c.width; cv.height = c.height;
    cv.getContext('2d').drawImage(c, 0, 0);
    if (c._ctx && c._ctx.clearRect) c._ctx.clearRect(0, 0, c.width, c.height);
    return __mkBitmap(cv, cv.width, cv.height);
  };
  c.oncontextlost = c.oncontextrestored = null;
  return c;
};
Object.defineProperty(G.OffscreenCanvas, Symbol.hasInstance, { value: function (o) { return !!o && !!o._offscreen; } });
G.HTMLCanvasElement.prototype.transferControlToOffscreen = function () { this._offscreen = true; return this; };

/* ---------- isPointInPath com regra nonzero/evenodd, isPointInStroke de verdade ---------- */
(function () {
  function inPaths(paths, x, y, rule) {
    var wind = 0, odd = false;
    for (var i = 0; i < paths.length; i++) {
      var p = paths[i].p, n = p.length / 2;
      for (var k = 0, j = n - 1; k < n; j = k++) {
        var xi = p[k * 2], yi = p[k * 2 + 1], xj = p[j * 2], yj = p[j * 2 + 1];
        if ((yi > y) !== (yj > y)) {
          var xc = (xj - xi) * (y - yi) / (yj - yi) + xi;
          if (x < xc) { odd = !odd; wind += yj > yi ? 1 : -1; }
        }
      }
    }
    return rule === 'evenodd' ? odd : wind !== 0;
  }
  function onStroke(paths, x, y, hw) {
    for (var i = 0; i < paths.length; i++) {
      var pa = paths[i], p = pa.p, n = p.length / 2, segs = pa.closed ? n : n - 1;
      if (n === 1 && Math.hypot(x - p[0], y - p[1]) <= hw) return true;
      for (var k = 0; k < segs; k++) {
        var j = (k + 1) % n, ax = p[k * 2], ay = p[k * 2 + 1], bx = p[j * 2], by = p[j * 2 + 1];
        var dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy, t = L ? ((x - ax) * dx + (y - ay) * dy) / L : 0;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        if (Math.hypot(x - (ax + t * dx), y - (ay + t * dy)) <= hw) return true;
      }
    }
    return false;
  }
  C2.isPointInPath = function (a, b, c, d) {
    var saved = null, x = a, y = b, rule = c;
    if (a instanceof Path2D) { saved = this._usePath(a); x = b; y = c; rule = d; }
    x = +x; y = +y;
    var r = isFinite(x) && isFinite(y) ? inPaths(this._paths, x, y, rule) : false;
    if (saved) { this._paths = saved[0]; this._cur = saved[1]; }
    return r;
  };
  C2.isPointInStroke = function (a, b, c) {
    var saved = null, x = a, y = b;
    if (a instanceof Path2D) { saved = this._usePath(a); x = b; y = c; }
    var m = this._s && this._s.m, sc = m ? Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) || 1 : 1;
    var r = isFinite(+x) && isFinite(+y) ? onStroke(this._paths, +x, +y, (this.lineWidth || 1) * sc / 2) : false;
    if (saved) { this._paths = saved[0]; this._cur = saved[1]; }
    return r;
  };
})();

/* ---------- FontFace e document.fonts (FontFaceSet) ---------- */
__subEvent('FontFaceSetLoadEvent', { fontfaces: [] });
var __fontInfo = {};
class FontFace {
  constructor(family, source, desc) {
    if (arguments.length < 2) throw new TypeError("Failed to construct 'FontFace': 2 argumentos sao obrigatorios");
    desc = desc || {};
    this.family = String(family).replace(/^['"]|['"]$/g, '');
    this.style = desc.style || 'normal'; this.weight = String(desc.weight || 'normal'); this.stretch = desc.stretch || 'normal';
    this.unicodeRange = desc.unicodeRange || 'U+0-10FFFF'; this.variant = desc.variant || 'normal'; this.featureSettings = desc.featureSettings || 'normal';
    this.display = desc.display || 'auto'; this.ascentOverride = this.descentOverride = this.lineGapOverride = 'normal';
    this._src = source; this.status = 'unloaded';
    var self = this; this.loaded = new Promise(function (ok, bad) { self._ok = ok; self._bad = bad; }); this.loaded.catch(function () {});
    if (typeof source !== 'string') { this.status = 'loaded'; this._ok(this); }
  }
  load() {
    if (this.status !== 'unloaded') return this.loaded;
    this.status = 'loading';
    if (document.fonts && document.fonts._s && document.fonts._s.has(this)) document.fonts._track(this);
    var self = this, src = String(this._src), urls = [], m, re = /url\(\s*(['"]?)([^'")]+)\1\s*\)/g;
    while ((m = re.exec(src))) urls.push(m[2]);
    /* v2.1.1: arquivos de fonte (.ttf/.otf/.woff) nunca vao para o PS2 (o texto usa a fonte embutida),
       entao a fonte SEMPRE "carrega". Na v2.1 isto rejeitava a promessa e jogos que esperam
       document.fonts.load(...) / font.load() antes de comecar paravam com erro. */
    if (urls.length && !__fontInfo[self.family]) { __fontInfo[self.family] = 1; N.log('[info] fonte "' + self.family + '" substituida pela fonte embutida do PS2'); }
    setTimeout(function () { self.status = 'loaded'; self._ok(self); }, 0);
    return this.loaded;
  }
}
G.FontFace = FontFace;
class FontFaceSet extends EventTarget {
  constructor() { super(); this._s = new Set(); this.status = 'loaded'; this.onloading = this.onloadingdone = this.onloadingerror = null; this._pending = 0; this._mkReady(); this._readyOk(this); }
  _mkReady() { var self = this; this.ready = new Promise(function (ok) { self._readyOk = ok; }); }
  get size() { return this._s.size; }
  add(f) { if (!(f instanceof FontFace)) throw new TypeError("FontFaceSet.add: o argumento nao e um FontFace"); this._s.add(f); return this; }
  delete(f) { return this._s.delete(f); }
  has(f) { return this._s.has(f); }
  clear() { this._s.clear(); }
  forEach(cb, t) { var self = this; this._s.forEach(function (f) { cb.call(t, f, f, self); }); }
  values() { return this._s.values(); } keys() { return this._s.values(); } entries() { return this._s.entries(); }
  [Symbol.iterator]() { return this._s.values(); }
  _match(font) {
    var fam = String(font || '').replace(/^.*?\d[\w%.]*\s*(\/\s*[\w%.]+\s*)?/, '').split(',').map(function (s) { return s.trim().replace(/^['"]|['"]$/g, '').toLowerCase(); });
    var out = []; this._s.forEach(function (f) { if (fam.indexOf(f.family.toLowerCase()) >= 0) out.push(f); });
    return out;
  }
  _track(f) {
    /* uma fonte deste conjunto comecou a carregar: document.fonts.ready espera por ela */
    var self = this;
    this.status = 'loading'; this._pending++;
    if (this._pending === 1) { this._mkReady(); this.dispatchEvent(new FontFaceSetLoadEvent('loading', { fontfaces: [f] })); }
    f.loaded.then(function () { return true; }, function () { return false; }).then(function (ok) {
      self._pending--;
      self.dispatchEvent(new FontFaceSetLoadEvent(ok ? 'loadingdone' : 'loadingerror', { fontfaces: [f] }));
      if (!self._pending) { self.status = 'loaded'; self._readyOk(self); }
    });
  }
  load(font, text) {
    var list = this._match(font);
    if (!list.length) return Promise.resolve([]);
    return Promise.all(list.map(function (f) { return f.load(); }));
  }
  check(font, text) { var l = this._match(font); return l.every(function (f) { return f.status === 'loaded'; }); }
}
G.FontFaceSet = FontFaceSet;
document.fonts = new FontFaceSet();
/* @font-face das folhas de estilo entram em document.fonts */
(function () {
  function scan(text) {
    var re = /@font-face\s*\{([^}]*)\}/gi, m;
    while ((m = re.exec(String(text)))) {
      var body = m[1], fam = /font-family\s*:\s*([^;]+)/i.exec(body), src = /src\s*:\s*([^;]+)/i.exec(body);
      if (!fam) continue;
      var w = /font-weight\s*:\s*([^;]+)/i.exec(body), st = /font-style\s*:\s*([^;]+)/i.exec(body);
      try { var f = new FontFace(fam[1].trim(), src ? src[1].trim() : 'local(x)', { weight: w ? w[1].trim() : undefined, style: st ? st[1].trim() : undefined }); document.fonts.add(f); f.load().catch(function () {}); } catch (e) {}
    }
  }
  var old = addStyleSheet;
  addStyleSheet = function (text, base, owner) { if (/@font-face/i.test(text)) scan(text); return old.apply(this, arguments); };
})();
G.FontFaceSource = function () {};

/*@chunk webcodecs*/
/* ---------- VideoFrame (WebCodecs basico: so empacota imagens/canvas) ---------- */
class VideoFrame {
  constructor(src, init) {
    init = init || {};
    if (src instanceof VideoFrame) src = src._src;
    if (src && src._bitmapOf) src = src._bitmapOf;
    var buf = src && (src instanceof ArrayBuffer || ArrayBuffer.isView(src));
    if (buf) {
      var w = init.codedWidth, h = init.codedHeight;
      if (!w || !h) throw new TypeError('VideoFrame: informe codedWidth e codedHeight');
      if (init.format && !/^(RGBA|RGBX|BGRA|BGRX)$/.test(init.format)) throw new DOMException('VideoFrame: formato ' + init.format + ' nao suportado no PS2 (use RGBA)', 'NotSupportedError');
      var u8 = src instanceof ArrayBuffer ? new Uint8ClampedArray(src) : new Uint8ClampedArray(src.buffer, src.byteOffset, src.byteLength);
      var id = new ImageData(new Uint8ClampedArray(u8.slice(0, w * h * 4)), w, h);
      if (/^BGR/.test(init.format || '')) { var d = id.data; for (var i = 0; i < d.length; i += 4) { var t = d[i]; d[i] = d[i + 2]; d[i + 2] = t; } }
      src = __canvasFromImageData(id);
    }
    if (!src) throw new TypeError('VideoFrame: fonte invalida');
    this._src = src; this._isVideoFrame = true;
    var W = src.videoWidth || src.naturalWidth || src.width || 0, H = src.videoHeight || src.naturalHeight || src.height || 0;
    this.format = init.format || 'RGBA'; this.codedWidth = W; this.codedHeight = H;
    this.codedRect = new DOMRectReadOnly(0, 0, W, H); this.visibleRect = init.visibleRect ? DOMRectReadOnly.fromRect(init.visibleRect) : new DOMRectReadOnly(0, 0, W, H);
    this.displayWidth = init.displayWidth || W; this.displayHeight = init.displayHeight || H;
    this.timestamp = init.timestamp || 0; this.duration = init.duration === undefined ? null : init.duration;
    this.colorSpace = { primaries: 'bt709', transfer: 'iec61966-2-1', matrix: 'rgb', fullRange: true, toJSON: function () { return this; } };
  }
  allocationSize() { return this.codedWidth * this.codedHeight * 4; }
  copyTo(dst) { var cv = this._src._isCanvas ? this._src : null; if (!cv) { cv = document.createElement('canvas'); cv.width = this.codedWidth; cv.height = this.codedHeight; cv.getContext('2d').drawImage(this._src, 0, 0); } var p = __canvasPixels(cv); var u = dst instanceof ArrayBuffer ? new Uint8Array(dst) : new Uint8Array(dst.buffer, dst.byteOffset, dst.byteLength); u.set(p.data.subarray(0, Math.min(u.length, p.data.length))); return Promise.resolve([{ offset: 0, stride: this.codedWidth * 4 }]); }
  clone() { if (this._closed) throw new DOMException('VideoFrame fechado', 'InvalidStateError'); return new VideoFrame(this._src, { timestamp: this.timestamp, duration: this.duration }); }
  close() { this._closed = true; }
}
G.VideoFrame = VideoFrame;
['VideoDecoder', 'VideoEncoder', 'AudioDecoder', 'AudioEncoder', 'ImageDecoder'].forEach(function (n) {
  var C = function () { throw new DOMException(n + ' (WebCodecs) nao e suportado no PS2', 'NotSupportedError'); };
  C.isConfigSupported = function () { return Promise.resolve({ supported: false }); };
  if (n === 'ImageDecoder') C.isTypeSupported = function (t) { return Promise.resolve(/^image\/(png|jpeg|gif|bmp)$/.test(t)); };
  G[n] = C;
});
G.EncodedVideoChunk = G.EncodedAudioChunk = G.AudioData = function () { throw new DOMException('WebCodecs nao e suportado no PS2', 'NotSupportedError'); };
/*@fimchunk*/
__lazyDef('webcodecs', [[G,'VideoFrame'],[G,'AudioData'],[G,'EncodedAudioChunk'],[G,'EncodedVideoChunk'],[G,'VideoDecoder'],[G,'VideoEncoder'],[G,'AudioDecoder'],[G,'AudioEncoder'],[G,'ImageDecoder']]);

