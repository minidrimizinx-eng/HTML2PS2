/* ==== v2.1 compatibilidade: utilitarios, eventos, rede, streams, mensagens, workers ==== */
/* Tudo aqui implementa APIs do navegador que antes faltavam ou eram apenas "stubs". */

/* ---------- utilitarios de bytes ---------- */
function __u8(x) {
  if (x == null) return new Uint8Array(0);
  if (x instanceof Uint8Array) return x;
  if (x instanceof ArrayBuffer || (typeof SharedArrayBuffer !== 'undefined' && x instanceof SharedArrayBuffer)) return new Uint8Array(x);
  if (ArrayBuffer.isView(x)) return new Uint8Array(x.buffer, x.byteOffset, x.byteLength);
  if (x._bytes) return x._bytes();
  return __utf8enc(String(x));
}
function __utf8enc(s) {
  s = unescape(encodeURIComponent(String(s)));
  var a = new Uint8Array(s.length);
  for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
  return a;
}
function __bin(u) {
  var out = '', CH = 8192;
  for (var i = 0; i < u.length; i += CH) out += String.fromCharCode.apply(null, u.subarray(i, Math.min(u.length, i + CH)));
  return out;
}
function __utf8dec(u) {
  u = __u8(u);
  if (u.length >= 3 && u[0] === 0xEF && u[1] === 0xBB && u[2] === 0xBF) u = u.subarray(3);
  var s = __bin(u);
  try { return decodeURIComponent(escape(s)); } catch (e) {
    /* UTF-8 invalido: decodifica caractere a caractere trocando erros por U+FFFD */
    var o = '', i = 0;
    while (i < u.length) {
      var c = u[i], n = c < 0x80 ? 1 : c >= 0xF0 ? 4 : c >= 0xE0 ? 3 : c >= 0xC0 ? 2 : 0;
      if (!n) { o += '\ufffd'; i++; continue; }
      try { o += decodeURIComponent(escape(__bin(u.subarray(i, i + n)))); i += n; } catch (e2) { o += '\ufffd'; i++; }
    }
    return o;
  }
}
function __b64enc(u) { return btoa(__bin(__u8(u))); }
function __b64dec(s) { var b = atob(String(s).replace(/[\s]/g, '')), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
function __ab(u) { u = __u8(u); return u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength); }
var __MIME = { html: 'text/html', htm: 'text/html', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', txt: 'text/plain', xml: 'application/xml', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp', mp3: 'audio/mpeg', ogg: 'audio/ogg', wav: 'audio/wav', m4a: 'audio/mp4', mp4: 'video/mp4', webm: 'video/webm', wasm: 'application/wasm', glsl: 'text/plain', csv: 'text/csv', ttf: 'font/ttf', otf: 'font/otf', woff: 'font/woff', woff2: 'font/woff2', bin: 'application/octet-stream' };
function __mimeOf(p) { var m = /\.([a-z0-9]+)$/i.exec(String(p)); return (m && __MIME[m[1].toLowerCase()]) || 'application/octet-stream'; }

/* TextEncoder / TextDecoder completos (encodeInto, fatal, stream) */
G.TextEncoder = function TextEncoder() { this.encoding = 'utf-8'; };
G.TextEncoder.prototype.encode = function (s) { return __utf8enc(s === undefined ? '' : s); };
G.TextEncoder.prototype.encodeInto = function (s, dst) { var u = __utf8enc(s), n = Math.min(u.length, dst.length); while (n > 0 && n < u.length && (u[n] & 0xC0) === 0x80) n--; dst.set(u.subarray(0, n)); var r = __utf8dec(u.subarray(0, n)); return { read: r.length, written: n }; };
G.TextDecoder = function TextDecoder(label, opt) {
  this.encoding = String(label || 'utf-8').toLowerCase().replace('utf8', 'utf-8'); this.fatal = !!(opt && opt.fatal); this.ignoreBOM = !!(opt && opt.ignoreBOM); this._rest = null;
};
G.TextDecoder.prototype.decode = function (a, opt) {
  var u = a == null ? new Uint8Array(0) : __u8(a);
  if (this.encoding === 'latin1' || this.encoding === 'iso-8859-1' || this.encoding === 'ascii' || this.encoding === 'windows-1252') return __bin(u);
  if (this.encoding === 'utf-16le' || this.encoding === 'utf-16') { var s = ''; for (var i = 0; i + 1 < u.length; i += 2) s += String.fromCharCode(u[i] | (u[i + 1] << 8)); return s; }
  if (this._rest) { var m = new Uint8Array(this._rest.length + u.length); m.set(this._rest); m.set(u, this._rest.length); u = m; this._rest = null; }
  if (opt && opt.stream) {
    /* guarda uma sequencia UTF-8 incompleta no final para a proxima chamada */
    var k = u.length, back = 0;
    while (k > 0 && back < 4 && (u[k - 1] & 0xC0) === 0x80) { k--; back++; }
    if (k > 0) { var c = u[k - 1], need = c >= 0xF0 ? 4 : c >= 0xE0 ? 3 : c >= 0xC0 ? 2 : 1; if (need > back + 1) { this._rest = u.slice(k - 1); u = u.subarray(0, k - 1); } }
  }
  if (this.fatal) { try { return decodeURIComponent(escape(__bin(u))); } catch (e) { throw new TypeError('The encoded data was not valid.'); } }
  return __utf8dec(u);
};

/* ---------- DOMException ---------- */
var __DOMEX_CODES = { IndexSizeError: 1, HierarchyRequestError: 3, WrongDocumentError: 4, InvalidCharacterError: 5, NoModificationAllowedError: 7, NotFoundError: 8, NotSupportedError: 9, InvalidStateError: 11, SyntaxError: 12, InvalidModificationError: 13, NamespaceError: 14, InvalidAccessError: 15, TypeMismatchError: 17, SecurityError: 18, NetworkError: 19, AbortError: 20, URLMismatchError: 21, QuotaExceededError: 22, TimeoutError: 23, InvalidNodeTypeError: 24, DataCloneError: 25 };
class DOMException extends Error {
  constructor(message, name) {
    super(message === undefined ? '' : String(message));
    var nm = typeof name === 'object' && name ? name.name : name;
    Object.defineProperty(this, 'name', { value: nm === undefined ? 'Error' : String(nm), writable: true, configurable: true });
    Object.defineProperty(this, 'code', { value: __DOMEX_CODES[this.name] || 0, configurable: true });
  }
}
Object.keys(__DOMEX_CODES).forEach(function (k) { var c = k.replace(/Error$/, '').replace(/([a-z])([A-Z])/g, '$1_$2').toUpperCase() + '_ERR'; DOMException[c] = DOMException.prototype[c] = __DOMEX_CODES[k]; });
G.DOMException = DOMException;

/* ---------- structuredClone de verdade (Map, Set, Date, typed arrays, ciclos) ---------- */
var __CLONE_ERRS = { Error: 1, EvalError: 1, RangeError: 1, ReferenceError: 1, SyntaxError: 1, TypeError: 1, URIError: 1 };
function __sclone(v, map) {
  var t = typeof v;
  if (v === null || (t !== 'object' && t !== 'function')) {
    if (t === 'symbol') throw new DOMException('Symbol nao pode ser clonado', 'DataCloneError');
    return v;
  }
  if (t === 'function') throw new DOMException((v.name || 'function') + ' nao pode ser clonada', 'DataCloneError');
  if (map.has(v)) return map.get(v);
  var o, i;
  if (Array.isArray(v)) { o = new Array(v.length); map.set(v, o); for (i = 0; i < v.length; i++) if (i in v) o[i] = __sclone(v[i], map); return o; }
  if (v instanceof Date) o = new Date(v.getTime());
  else if (v instanceof RegExp) o = new RegExp(v.source, v.flags);
  else if (v instanceof Map) { o = new Map(); map.set(v, o); v.forEach(function (val, k) { o.set(__sclone(k, map), __sclone(val, map)); }); return o; }
  else if (v instanceof Set) { o = new Set(); map.set(v, o); v.forEach(function (val) { o.add(__sclone(val, map)); }); return o; }
  else if (v instanceof ArrayBuffer) o = v.slice(0);
  else if (ArrayBuffer.isView(v)) {
    var buf = map.get(v.buffer); if (!buf) { buf = v.buffer.slice(0); map.set(v.buffer, buf); }
    o = (v instanceof DataView) ? new DataView(buf, v.byteOffset, v.byteLength) : new v.constructor(buf, v.byteOffset, v.length);
  }
  else if (v instanceof Error) { var EC = __CLONE_ERRS[v.name] ? G[v.name] : Error; o = new EC(v.message); if (v.stack) o.stack = v.stack; if ('cause' in v) o.cause = __sclone(v.cause, map); }
  else if (G.Blob && v instanceof G.Blob) return v;
  else if (G.ImageData && v instanceof G.ImageData) o = new G.ImageData(new Uint8ClampedArray(v.data), v.width, v.height);
  else if (v instanceof Boolean || v instanceof Number || v instanceof String) o = Object(v.valueOf());
  /* v2.1.1: ImageBitmap / OffscreenCanvas / VideoFrame sao clonaveis/transferiveis no navegador; aqui tudo roda no
     mesmo processo, entao passa a propria referencia (PixiJS 7/8 decodificam texturas num Worker e mandam o ImageBitmap) */
  else if (v._bitmapOf || v._isVideoFrame || v._offscreen || (G.ImageBitmap && typeof G.ImageBitmap === 'function' && v instanceof G.ImageBitmap)) return v;
  else if (typeof v.nodeType === 'number' || v instanceof WeakMap || v instanceof WeakSet || v instanceof Promise || (G.WeakRef && v instanceof G.WeakRef)) throw new DOMException(Object.prototype.toString.call(v) + ' nao pode ser clonado', 'DataCloneError');
  else if (v instanceof MessagePort) return v;
  else { o = {}; map.set(v, o); var ks = Object.keys(v); for (i = 0; i < ks.length; i++) o[ks[i]] = __sclone(v[ks[i]], map); return o; }
  map.set(v, o);
  return o;
}
G.structuredClone = function structuredClone(v, opt) { if (arguments.length === 0) throw new TypeError("structuredClone: 1 argumento necessario"); return __sclone(v, new Map()); };

/* serializacao com tipos (para gravar no cartao: indexedDB, caches) */
function __tagW(v) {
  if (v === undefined) return { $u: 1 };
  if (v === null || typeof v === 'boolean' || typeof v === 'string') return v;
  if (typeof v === 'number') return isFinite(v) ? (v === 0 && 1 / v < 0 ? { $n: '-0' } : v) : { $n: String(v) };
  if (typeof v === 'bigint') return { $b: String(v) };
  if (typeof v !== 'object') return null;
  if (v instanceof Date) return { $d: v.getTime() };
  if (v instanceof Map) return { $m: Array.from(v, function (e) { return [__tagW(e[0]), __tagW(e[1])]; }) };
  if (v instanceof Set) return { $s: Array.from(v, __tagW) };
  if (v instanceof ArrayBuffer) return { $ab: __b64enc(new Uint8Array(v)) };
  if (ArrayBuffer.isView(v)) return { $ta: v.constructor.name, d: __b64enc(v) };
  if (G.Blob && v instanceof G.Blob) return { $bl: __b64enc(v._bytes()), t: v.type, n: v.name === undefined ? null : v.name };
  if (v instanceof RegExp) return { $r: v.source, f: v.flags };
  if (Array.isArray(v)) return v.map(__tagW);
  var o = {};
  for (var k in v) if (Object.prototype.hasOwnProperty.call(v, k)) o[k.charAt(0) === '$' ? '$' + k : k] = __tagW(v[k]);
  return o;
}
function __tagR(v) {
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map(__tagR);
  if ('$u' in v) return undefined;
  if ('$n' in v) return v.$n === '-0' ? -0 : Number(v.$n);
  if ('$b' in v) return BigInt(v.$b);
  if ('$d' in v) return new Date(v.$d);
  if ('$m' in v) return new Map(v.$m.map(function (e) { return [__tagR(e[0]), __tagR(e[1])]; }));
  if ('$s' in v) return new Set(v.$s.map(__tagR));
  if ('$ab' in v) return __ab(__b64dec(v.$ab));
  if ('$ta' in v) { var u = __b64dec(v.d), C = G[v.$ta]; if (v.$ta === 'DataView') return new DataView(u.buffer); return C ? new C(u.buffer, 0, u.length / (C.BYTES_PER_ELEMENT || 1)) : u; }
  if ('$bl' in v) return v.n !== null ? new G.File([__b64dec(v.$bl)], v.n, { type: v.t }) : new G.Blob([__b64dec(v.$bl)], { type: v.t });
  if ('$r' in v) return new RegExp(v.$r, v.f);
  var o = {};
  for (var k in v) o[k.charAt(0) === '$' ? k.slice(1) : k] = __tagR(v[k]);
  return o;
}
function __hash8(s) { var h = 0x811c9dc5; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return ('0000000' + h.toString(16).toUpperCase()).slice(-8); }
var __gameHash = __hash8((MANIFEST && MANIFEST.title) || 'jogo');

/* ---------- eventos que faltavam ---------- */
(function () {
  function ev(name, fields) { if (!G[name]) __subEvent(name, fields); }
  var mf = {}; for (var k in __mouseFields) mf[k] = __mouseFields[k];
  mf.dataTransfer = null;
  ev('MessageEvent', { data: null, origin: '', lastEventId: '', source: null, ports: [] });
  ev('InputEvent', { data: null, inputType: '', isComposing: false, dataTransfer: null });
  ev('CompositionEvent', { data: '' });
  ev('DragEvent', mf);
  ev('ClipboardEvent', { clipboardData: null });
  ev('AnimationEvent', { animationName: '', elapsedTime: 0, pseudoElement: '' });
  ev('TransitionEvent', { propertyName: '', elapsedTime: 0, pseudoElement: '' });
  ev('HashChangeEvent', { oldURL: '', newURL: '' });
  ev('PopStateEvent', { state: null, hasUAVisualTransition: false });
  ev('StorageEvent', { key: null, oldValue: null, newValue: null, url: '', storageArea: null });
  ev('PromiseRejectionEvent', { promise: null, reason: undefined });
  ev('PageTransitionEvent', { persisted: false });
  ev('BeforeUnloadEvent', { returnValue: '' });
  ev('SubmitEvent', { submitter: null });
  ev('FormDataEvent', { formData: null });
  ev('ToggleEvent', { oldState: '', newState: '' });
  ev('DeviceOrientationEvent', { alpha: null, beta: null, gamma: null, absolute: false });
  ev('DeviceMotionEvent', { acceleration: null, accelerationIncludingGravity: null, rotationRate: null, interval: 16 });
  ev('SecurityPolicyViolationEvent', { violatedDirective: '', blockedURI: '' });
  ev('IDBVersionChangeEvent', { oldVersion: 0, newVersion: null });
  ev('MediaQueryListEvent', { media: '', matches: false });
  ev('SpeechSynthesisEvent', { utterance: null, charIndex: 0, elapsedTime: 0, name: '' });
  ev('SpeechSynthesisErrorEvent', { utterance: null, error: '' });
  ev('CloseEvent', { code: 1006, reason: '', wasClean: false });
  /* initXxxEvent antigos */
  Event.prototype.initEvent = function (type, b, c) { this.type = String(type); this.bubbles = !!b; this.cancelable = !!c; };
  G.CustomEvent.prototype.initCustomEvent = function (type, b, c, d) { this.initEvent(type, b, c); this.detail = d; };
  G.MouseEvent.prototype.initMouseEvent = G.KeyboardEvent.prototype.initKeyboardEvent = G.UIEvent.prototype.initUIEvent = function (type, b, c) { this.initEvent(type, b, c); };
  Object.defineProperty(Event.prototype, 'srcElement', { get: function () { return this.target; }, configurable: true });
  Object.defineProperty(Event.prototype, 'returnValue', { get: function () { return !this.defaultPrevented; }, set: function (v) { if (v === false && this.cancelable !== false) this.defaultPrevented = true; }, configurable: true });
})();

/* promessas rejeitadas sem .catch() -> 'unhandledrejection' (o C chama __h2p_rej) */
var __rejPending = [], __rejTimer = 0;
G.__h2p_rej = function (p, reason, handled) {
  if (handled) {
    for (var i = 0; i < __rejPending.length; i++) if (__rejPending[i][0] === p) { __rejPending.splice(i, 1); return; }
    return;
  }
  __rejPending.push([p, reason]);
  if (!__rejTimer) __rejTimer = setTimeout(function () {
    __rejTimer = 0;
    var list = __rejPending; __rejPending = [];
    list.forEach(function (it) {
      var e = new PromiseRejectionEvent('unhandledrejection', { cancelable: true, promise: it[0], reason: it[1] });
      try { G.dispatchEvent(e); } catch (er) {}
      if (!e.defaultPrevented) { var r = it[1]; N.log('[aviso] promessa rejeitada sem tratamento: ' + (r && r.stack ? r.name + ': ' + r.message : String(r))); }
    });
  }, 0);
};
G.reportError = function reportError(e) {
  var ev = new ErrorEvent('error', { cancelable: true, message: String(e && e.message || e), error: e });
  G.dispatchEvent(ev);
  if (!ev.defaultPrevented) __reportError(e);
};

/* ---------- AbortController / AbortSignal ---------- */
class AbortSignal extends EventTarget {
  constructor() { super(); this.aborted = false; this.reason = undefined; this.onabort = null; }
  throwIfAborted() { if (this.aborted) throw this.reason; }
  _abort(r) {
    if (this.aborted) return;
    this.aborted = true;
    this.reason = r === undefined ? new DOMException('signal is aborted without reason', 'AbortError') : r;
    this.dispatchEvent(new Event('abort'));
  }
  static abort(r) { var s = new AbortSignal(); s._abort(r); return s; }
  static timeout(ms) { var s = new AbortSignal(); setTimeout(function () { s._abort(new DOMException('signal timed out', 'TimeoutError')); }, ms); return s; }
  static any(list) {
    var s = new AbortSignal(); list = Array.from(list);
    for (var i = 0; i < list.length; i++) if (list[i].aborted) { s._abort(list[i].reason); return s; }
    list.forEach(function (x) { x.addEventListener('abort', function () { s._abort(x.reason); }); });
    return s;
  }
}
class AbortController { constructor() { this.signal = new AbortSignal(); } abort(r) { this.signal._abort(r); } }
G.AbortSignal = AbortSignal; G.AbortController = AbortController;

/* ---------- URL e URLSearchParams ---------- */
class URLSearchParams {
  constructor(init) {
    this._l = []; this._url = null;
    if (init == null) return;
    if (init instanceof URLSearchParams) { this._l = init._l.map(function (p) { return p.slice(); }); return; }
    if (typeof init === 'object') {
      if (typeof init[Symbol.iterator] === 'function') { for (var p of init) { p = Array.from(p); if (p.length !== 2) throw new TypeError('URLSearchParams: par invalido'); this._l.push([String(p[0]), String(p[1])]); } }
      else for (var k in init) if (Object.prototype.hasOwnProperty.call(init, k)) this._l.push([k, String(init[k])]);
      return;
    }
    this._parse(String(init));
  }
  _parse(s) {
    this._l = [];
    s = s.replace(/^\?/, '');
    var dec = function (x) { x = x.replace(/\+/g, ' '); try { return decodeURIComponent(x); } catch (e) { return x; } };
    var self = this;
    s.split('&').forEach(function (kv) { if (!kv) return; var i = kv.indexOf('='); if (i < 0) self._l.push([dec(kv), '']); else self._l.push([dec(kv.slice(0, i)), dec(kv.slice(i + 1))]); });
  }
  _upd() { if (this._url) { var s = this.toString(); this._url._search = s ? '?' + s : ''; } }
  get size() { return this._l.length; }
  append(k, v) { this._l.push([String(k), String(v)]); this._upd(); }
  delete(k, v) { k = String(k); this._l = this._l.filter(function (p) { return !(p[0] === k && (v === undefined || p[1] === String(v))); }); this._upd(); }
  get(k) { k = String(k); for (var i = 0; i < this._l.length; i++) if (this._l[i][0] === k) return this._l[i][1]; return null; }
  getAll(k) { k = String(k); return this._l.filter(function (p) { return p[0] === k; }).map(function (p) { return p[1]; }); }
  has(k, v) { k = String(k); return this._l.some(function (p) { return p[0] === k && (v === undefined || p[1] === String(v)); }); }
  set(k, v) {
    k = String(k); v = String(v); var found = false;
    this._l = this._l.filter(function (p) { if (p[0] !== k) return true; if (found) return false; found = true; p[1] = v; return true; });
    if (!found) this._l.push([k, v]);
    this._upd();
  }
  sort() { this._l.sort(function (a, b) { return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0; }); this._upd(); }
  forEach(cb, t) { this._l.slice().forEach(function (p) { cb.call(t, p[1], p[0], this); }, this); }
  *entries() { for (var i = 0; i < this._l.length; i++) yield [this._l[i][0], this._l[i][1]]; }
  *keys() { for (var i = 0; i < this._l.length; i++) yield this._l[i][0]; }
  *values() { for (var i = 0; i < this._l.length; i++) yield this._l[i][1]; }
  [Symbol.iterator]() { return this.entries(); }
  toString() {
    var enc = function (s) { return encodeURIComponent(s).replace(/%20/g, '+').replace(/[!'()~]/g, function (c) { return '%' + c.charCodeAt(0).toString(16).toUpperCase(); }); };
    return this._l.map(function (p) { return enc(p[0]) + '=' + enc(p[1]); }).join('&');
  }
}
var __SPECIAL = { 'http:': 80, 'https:': 443, 'ws:': 80, 'wss:': 443, 'ftp:': 21, 'file:': 0 };
function __rmDots(path) {
  var out = [];
  var segs = path.split('/');
  for (var i = 0; i < segs.length; i++) {
    var s = segs[i];
    if (s === '..') { if (out.length > 1) out.pop(); if (i === segs.length - 1) out.push(''); }
    else if (s === '.') { if (i === segs.length - 1) out.push(''); }
    else out.push(s);
  }
  var r = out.join('/');
  return r.charAt(0) === '/' ? r : '/' + r;
}
class URL {
  constructor(url, base) {
    url = String(url).replace(/^[\s\u0000-\u001f]+|[\s\u0000-\u001f]+$/g, '').replace(/[\t\n\r]/g, '');
    var m = /^([a-zA-Z][a-zA-Z0-9+.\-]*):(.*)$/.exec(url);
    if (!m) {
      if (base === undefined) throw new TypeError("Failed to construct 'URL': Invalid URL '" + url + "'");
      var b = base instanceof URL ? base : new URL(String(base));
      if (b._opaque) throw new TypeError("Failed to construct 'URL': Invalid URL");
      this._from(b);
      if (url.slice(0, 2) === '//' || url.slice(0, 2) === '\\\\') { this._parseRest(b._protocol, url.slice(2)); return; }
      var hi = url.indexOf('#'), frag = hi >= 0 ? url.slice(hi) : '';
      var rest = hi >= 0 ? url.slice(0, hi) : url;
      var qi = rest.indexOf('?'), q = qi >= 0 ? rest.slice(qi) : null;
      var path = qi >= 0 ? rest.slice(0, qi) : rest;
      path = path.replace(/\\/g, '/');
      if (path) {
        if (path.charAt(0) !== '/') path = b._pathname.replace(/[^/]*$/, '') + path;
        this._pathname = __rmDots(path);
        this._search = q === null || q === '?' ? '' : q;
      } else if (q !== null) this._search = q === '?' ? '' : q;
      this._hash = frag === '#' ? '' : frag;
      this._enc();
      return;
    }
    var proto = m[1].toLowerCase() + ':';
    var after = m[2];
    if (__SPECIAL[proto] !== undefined) {
      if (base !== undefined && after.slice(0, 2) !== '//' && proto !== 'file:') {
        var b2 = base instanceof URL ? base : new URL(String(base));
        if (b2._protocol === proto) return new URL(after, b2);
      }
      if (proto === 'file:') this._parseRest(proto, after.slice(0, 2) === '//' ? after.slice(2) : '/' + after.replace(/^\/+/, ''));
      else this._parseRest(proto, after.replace(/^[\\/]*/, ''));
      return;
    }
    /* esquema opaco (blob:, data:, about:, mailto:, javascript:) */
    this._protocol = proto; this._opaque = true; this._username = this._password = this._hostname = this._port = '';
    var h2 = after.indexOf('#'); this._hash = h2 >= 0 ? after.slice(h2) : ''; if (h2 >= 0) after = after.slice(0, h2);
    var q2 = after.indexOf('?'); this._search = q2 >= 0 && proto !== 'data:' ? after.slice(q2) : ''; if (q2 >= 0 && proto !== 'data:') after = after.slice(0, q2);
    this._pathname = after;
  }
  _from(b) { this._protocol = b._protocol; this._username = b._username; this._password = b._password; this._hostname = b._hostname; this._port = b._port; this._pathname = b._pathname; this._search = b._search; this._hash = ''; this._opaque = false; }
  _parseRest(proto, s) {
    this._protocol = proto; this._opaque = false;
    var hi = s.indexOf('#'); this._hash = hi >= 0 ? s.slice(hi) : ''; if (hi >= 0) s = s.slice(0, hi);
    if (this._hash === '#') this._hash = '';
    var qi = s.indexOf('?'); this._search = qi >= 0 ? s.slice(qi) : ''; if (qi >= 0) s = s.slice(0, qi);
    if (this._search === '?') this._search = '';
    s = s.replace(/\\/g, '/');
    var si = s.indexOf('/'); var auth = si >= 0 ? s.slice(0, si) : s; var path = si >= 0 ? s.slice(si) : '/';
    var at = auth.lastIndexOf('@'); var cred = at >= 0 ? auth.slice(0, at) : ''; var hp = at >= 0 ? auth.slice(at + 1) : auth;
    var ci = cred.indexOf(':'); this._username = ci >= 0 ? cred.slice(0, ci) : cred; this._password = ci >= 0 ? cred.slice(ci + 1) : '';
    var pm = /^(\[[^\]]*\]|[^:]*)(?::(\d*))?$/.exec(hp);
    if (!pm) throw new TypeError("Failed to construct 'URL': Invalid URL");
    this._hostname = pm[1].toLowerCase(); this._port = pm[2] || '';
    if (this._port !== '' && +this._port === __SPECIAL[proto]) this._port = '';
    if (this._port !== '') this._port = String(+this._port);
    if (!this._hostname && proto !== 'file:') throw new TypeError("Failed to construct 'URL': Invalid URL");
    this._pathname = __rmDots(path);
    this._enc();
  }
  _enc() {
    var e = function (s, re) { return s.replace(re, function (c) { return encodeURIComponent(c); }); };
    this._pathname = e(this._pathname, /[ "<>`{}\u0080-\uffff]/g);
    this._search = e(this._search, /[ "<>\u0080-\uffff]/g);
    this._hash = e(this._hash, /[ "<>`\u0080-\uffff]/g);
  }
  get protocol() { return this._protocol; } set protocol(v) { v = String(v).replace(/:.*$/, '').toLowerCase() + ':'; if (/^[a-z][a-z0-9+.\-]*:$/.test(v)) this._protocol = v; }
  get username() { return this._username; } set username(v) { this._username = encodeURIComponent(String(v)); }
  get password() { return this._password; } set password(v) { this._password = encodeURIComponent(String(v)); }
  get hostname() { return this._hostname; } set hostname(v) { if (!this._opaque) this._hostname = String(v).toLowerCase(); }
  get port() { return this._port; } set port(v) { v = String(v).replace(/\D.*$/, ''); this._port = v === '' || +v === __SPECIAL[this._protocol] ? '' : String(+v); }
  get host() { return this._hostname + (this._port ? ':' + this._port : ''); } set host(v) { var p = String(v).split(':'); this.hostname = p[0]; if (p.length > 1) this.port = p[1]; }
  get pathname() { return this._pathname; } set pathname(v) { if (this._opaque) return; v = String(v); this._pathname = __rmDots(v.charAt(0) === '/' ? v : '/' + v); this._enc(); }
  get search() { return this._search; } set search(v) { v = String(v); this._search = v === '' || v === '?' ? '' : (v.charAt(0) === '?' ? v : '?' + v); this._enc(); if (this._sp) this._sp._parse(this._search); }
  get hash() { return this._hash; } set hash(v) { v = String(v); this._hash = v === '' || v === '#' ? '' : (v.charAt(0) === '#' ? v : '#' + v); this._enc(); }
  get searchParams() { if (!this._sp) { this._sp = new URLSearchParams(this._search); this._sp._url = this; } return this._sp; }
  get origin() { if (this._protocol === 'blob:') { try { return new URL(this._pathname).origin; } catch (e) { return 'null'; } } if (this._opaque || this._protocol === 'file:' || __SPECIAL[this._protocol] === undefined) return 'null'; return this._protocol + '//' + this.host; }
  get href() {
    if (this._opaque) return this._protocol + this._pathname + this._search + this._hash;
    var cred = this._username ? this._username + (this._password ? ':' + this._password : '') + '@' : '';
    return this._protocol + '//' + cred + this.host + this._pathname + this._search + this._hash;
  }
  set href(v) { var u = new URL(String(v)); var self = this; Object.keys(u).forEach(function (k) { if (k !== '_sp') self[k] = u[k]; }); if (this._sp) this._sp._parse(this._search); }
  toString() { return this.href; }
  toJSON() { return this.href; }
  static canParse(u, b) { try { new URL(u, b); return true; } catch (e) { return false; } }
  static parse(u, b) { try { return new URL(u, b); } catch (e) { return null; } }
}
var __blobs = {}, __blobN = 0;
URL.createObjectURL = function (b) { if (b && b._path) return b._path; var u = 'blob:null/' + (++__blobN).toString(16) + '-h2p'; __blobs[u] = b; return u; };
URL.revokeObjectURL = function (u) { delete __blobs[u]; };
G.URL = URL; G.webkitURL = URL; G.URLSearchParams = URLSearchParams;

/* carrega uma URL: blob:, data:, arquivo do jogo; http(s) so se o arquivo existir no jogo */
function __loadURL(u) {
  u = String(u);
  if (/^blob:/i.test(u)) { var b = __blobs[u.split('#')[0]]; if (!b) return { err: 'blob revogado ou inexistente' }; return { status: 200, bytes: b._bytes(), type: b.type || '' }; }
  if (/^data:/i.test(u)) {
    var ci = u.indexOf(','); if (ci < 0) return { err: 'data: invalido' };
    var meta = u.slice(5, ci), body = u.slice(ci + 1), b64 = /;base64$/i.test(meta);
    var type = meta.replace(/;base64$/i, '') || 'text/plain;charset=US-ASCII';
    var bytes;
    try { bytes = b64 ? __b64dec(decodeURIComponent(body)) : __utf8enc(decodeURIComponent(body)); } catch (e) { bytes = b64 ? __b64dec(body) : __utf8enc(body); }
    return { status: 200, bytes: bytes, type: type };
  }
  if (/^(about|javascript|mailto|ws|wss):/i.test(u)) return { err: 'esquema nao suportado' };
  var p = resolvePath(u, __docBase);
  if (p && N.exists(p)) return { status: 200, path: p, type: __mimeOf(p) };
  if (/^https?:/i.test(u)) return { err: 'sem internet no PS2' };
  return { status: 404, bytes: new Uint8Array(0), type: 'text/plain' };
}
function __absURL(u) { try { return new URL(String(u), G.location.href).href; } catch (e) { return String(u); } }

/* ---------- Blob / File ---------- */
G.Blob = function Blob(parts, opt) {
  if (parts !== undefined && (parts === null || typeof parts !== 'object')) throw new TypeError("Failed to construct 'Blob': The provided value cannot be converted to a sequence.");
  this.type = (opt && opt.type ? String(opt.type) : '').toLowerCase(); this._parts = parts ? Array.from(parts) : []; this.size = this._bytes().length;
};
G.Blob.prototype._bytes = function () {
  if (this._u8) return this._u8;
  var chunks = [], n = 0;
  this._parts.forEach(function (p) { var u = (p && p._bytes) ? p._bytes() : (typeof p === 'string' ? __utf8enc(p) : (p instanceof ArrayBuffer || ArrayBuffer.isView(p) ? __u8(p) : __utf8enc(String(p)))); chunks.push(u); n += u.length; });
  var o = new Uint8Array(n), k = 0; chunks.forEach(function (u) { o.set(u, k); k += u.length; });
  this._parts = null;
  return (this._u8 = o);
};
G.Blob.prototype.arrayBuffer = function () { return Promise.resolve(__ab(this._bytes())); };
G.Blob.prototype.bytes = function () { return Promise.resolve(this._bytes().slice()); };
G.Blob.prototype.text = function () { return Promise.resolve(__utf8dec(this._bytes())); };
G.Blob.prototype.slice = function (a, b, t) { var u = this._bytes(); return new G.Blob([u.slice(a === undefined ? 0 : a, b === undefined ? u.length : b)], { type: t || '' }); };
G.Blob.prototype.stream = function () { var u = this._bytes(); return new G.ReadableStream({ start: function (c) { for (var i = 0; i < u.length; i += 65536) c.enqueue(u.slice(i, i + 65536)); c.close(); } }); };
Object.defineProperty(G.Blob.prototype, Symbol.toStringTag, { value: 'Blob' });
class File extends G.Blob {
  constructor(parts, name, opt) {
    super(parts, opt);
    if (name === undefined) throw new TypeError("Failed to construct 'File': 2 arguments required");
    this.name = String(name); this.lastModified = opt && opt.lastModified !== undefined ? +opt.lastModified : Date.now(); this.webkitRelativePath = '';
  }
  get lastModifiedDate() { return new Date(this.lastModified); }
}
Object.defineProperty(File.prototype, Symbol.toStringTag, { value: 'File' });
G.File = File;
G.FileList = function FileList() { throw new TypeError('Illegal constructor'); };

/* ---------- FileReader / FileReaderSync ---------- */
function __readBlobAs(blob, kind, enc) {
  if (!blob || !blob._bytes) throw new TypeError("FileReader: o parametro nao e um Blob");
  var u = blob._bytes();
  if (kind === 'text') { var e = String(enc || 'utf-8').toLowerCase(); return (e === 'utf-8' || e === 'utf8') ? __utf8dec(u) : new G.TextDecoder(e).decode(u); }
  if (kind === 'dataurl') return 'data:' + (blob.type || 'application/octet-stream') + ';base64,' + __b64enc(u);
  if (kind === 'ab') return __ab(u);
  return __bin(u);
}
class FileReader extends EventTarget {
  constructor() { super(); this.readyState = 0; this.result = null; this.error = null; this.onload = this.onloadstart = this.onloadend = this.onprogress = this.onerror = this.onabort = null; }
  _read(blob, kind, enc) {
    var r = this;
    if (r.readyState === 1) throw new DOMException('O objeto ja esta lendo', 'InvalidStateError');
    r.readyState = 1; r.result = null; r.error = null; var tok = r._tok = {};
    setTimeout(function () {
      if (r._tok !== tok) return;
      var size = blob && blob.size || 0;
      r.dispatchEvent(new ProgressEvent('loadstart', { loaded: 0, total: size, lengthComputable: true }));
      try { r.result = __readBlobAs(blob, kind, enc); } catch (e) {
        r.readyState = 2; r.error = new DOMException(e.message, 'NotReadableError');
        r.dispatchEvent(new ProgressEvent('error')); r.dispatchEvent(new ProgressEvent('loadend')); return;
      }
      r.readyState = 2;
      ['progress', 'load', 'loadend'].forEach(function (t) { r.dispatchEvent(new ProgressEvent(t, { loaded: size, total: size, lengthComputable: true })); });
    }, 0);
  }
  readAsText(b, enc) { this._read(b, 'text', enc); }
  readAsDataURL(b) { this._read(b, 'dataurl'); }
  readAsArrayBuffer(b) { this._read(b, 'ab'); }
  readAsBinaryString(b) { this._read(b, 'bin'); }
  abort() { if (this.readyState !== 1) return; this._tok = null; this.readyState = 2; this.result = null; this.dispatchEvent(new ProgressEvent('abort')); this.dispatchEvent(new ProgressEvent('loadend')); }
}
FileReader.EMPTY = FileReader.prototype.EMPTY = 0; FileReader.LOADING = FileReader.prototype.LOADING = 1; FileReader.DONE = FileReader.prototype.DONE = 2;
G.FileReader = FileReader;
G.FileReaderSync = function FileReaderSync() {};
G.FileReaderSync.prototype.readAsText = function (b, e) { return __readBlobAs(b, 'text', e); };
G.FileReaderSync.prototype.readAsDataURL = function (b) { return __readBlobAs(b, 'dataurl'); };
G.FileReaderSync.prototype.readAsArrayBuffer = function (b) { return __readBlobAs(b, 'ab'); };
G.FileReaderSync.prototype.readAsBinaryString = function (b) { return __readBlobAs(b, 'bin'); };

var __readAll = null;
/*@chunk streams*/
/* ---------- Streams (ReadableStream, WritableStream, TransformStream) ---------- */
class ReadableStreamDefaultReader {
  constructor(stream) {
    if (stream._reader) throw new TypeError('ReadableStream ja esta bloqueado por outro leitor');
    this._s = stream; stream._reader = this; var self = this;
    this.closed = new Promise(function (ok, bad) { self._closedOk = ok; self._closedBad = bad; });
    this.closed.catch(function () {});
    if (stream._state === 'closed') this._closedOk(); else if (stream._state === 'errored') this._closedBad(stream._err);
  }
  read(view) {
    var s = this._s;
    if (!s) return Promise.reject(new TypeError('leitor liberado'));
    var p;
    if (s._q.length) { var v = s._q.shift(); p = Promise.resolve({ value: v, done: false }); s._pull(); }
    else if (s._state === 'closed') p = Promise.resolve({ value: undefined, done: true });
    else if (s._state === 'errored') p = Promise.reject(s._err);
    else { p = new Promise(function (ok, bad) { s._waits.push([ok, bad]); }); s._pull(); }
    if (view) return p.then(function (r) { if (r.done) return { value: view.subarray ? view.subarray(0, 0) : view, done: true }; var u = __u8(r.value), d = new Uint8Array(view.buffer, view.byteOffset, view.byteLength), n = Math.min(u.length, d.length); d.set(u.subarray(0, n)); if (n < u.length) s._q.unshift(u.slice(n)); return { value: new view.constructor(view.buffer, view.byteOffset, n / (view.BYTES_PER_ELEMENT || 1)), done: false }; });
    return p;
  }
  releaseLock() { if (this._s) { this._s._reader = null; this._s = null; } }
  cancel(r) { return this._s ? this._s.cancel(r, true) : Promise.resolve(); }
}
class ReadableStream {
  constructor(src, strategy) {
    src = src || {};
    this._src = src; this._q = []; this._waits = []; this._state = 'readable'; this._err = undefined; this._reader = null;
    this._closeReq = false; this._started = false; this._pulling = false; this._again = false;
    this._hwm = strategy && strategy.highWaterMark !== undefined ? strategy.highWaterMark : (src.type === 'bytes' ? 0 : 1);
    var s = this;
    this._ctl = {
      enqueue: function (c) { if (s._closeReq || s._state !== 'readable') throw new TypeError('ReadableStream: enqueue apos close'); if (s._waits.length) s._waits.shift()[0]({ value: c, done: false }); else s._q.push(c); s._pull(); },
      close: function () { if (s._closeReq) return; s._closeReq = true; s._flush(); },
      error: function (e) { if (s._state !== 'readable') return; s._state = 'errored'; s._err = e; s._q = []; s._flush(); },
      get desiredSize() { return s._state === 'errored' ? null : s._state === 'closed' ? 0 : s._hwm - s._q.length; },
      byobRequest: null
    };
    var r;
    try { r = src.start ? src.start.call(src, this._ctl) : undefined; } catch (e) { this._ctl.error(e); throw e; }
    Promise.resolve(r).then(function () { s._started = true; s._pull(); }, function (e) { s._ctl.error(e); });
  }
  get locked() { return !!this._reader; }
  _flush() {
    if (this._state === 'errored') { var e = this._err; this._waits.splice(0).forEach(function (w) { w[1](e); }); if (this._reader) this._reader._closedBad(e); return; }
    if (this._closeReq && !this._q.length && this._state === 'readable') {
      this._state = 'closed';
      this._waits.splice(0).forEach(function (w) { w[0]({ value: undefined, done: true }); });
      if (this._reader) this._reader._closedOk();
    }
  }
  _pull() {
    var s = this;
    if (!s._started || s._closeReq || s._state !== 'readable' || !s._src.pull) { if (s._closeReq) s._flush(); return; }
    if (!(s._waits.length > 0 || s._q.length < s._hwm)) return;
    if (s._pulling) { s._again = true; return; }
    s._pulling = true;
    var r;
    try { r = s._src.pull.call(s._src, s._ctl); } catch (e) { s._ctl.error(e); return; }
    Promise.resolve(r).then(function () { s._pulling = false; if (s._again) { s._again = false; s._pull(); } }, function (e) { s._pulling = false; s._ctl.error(e); });
  }
  getReader(opt) { return new ReadableStreamDefaultReader(this); }
  cancel(reason, fromReader) {
    if (this._reader && !fromReader) return Promise.reject(new TypeError('ReadableStream bloqueado'));
    if (this._state === 'closed') return Promise.resolve();
    if (this._state === 'errored') return Promise.reject(this._err);
    this._q = []; this._closeReq = true; this._flush();
    return Promise.resolve(this._src.cancel ? this._src.cancel(reason) : undefined).then(function () {});
  }
  pipeTo(dest, opt) {
    opt = opt || {};
    var rd = this.getReader(), wr = dest.getWriter(), sig = opt.signal;
    return new Promise(function (ok, bad) {
      var stop = false;
      if (sig) { if (sig.aborted) { stop = true; } sig.addEventListener('abort', function () { stop = true; if (!opt.preventAbort) wr.abort(sig.reason); if (!opt.preventCancel) rd.cancel(sig.reason); bad(sig.reason); }); }
      function step() {
        if (stop) return;
        rd.read().then(function (r) {
          if (r.done) { rd.releaseLock(); var c = opt.preventClose ? Promise.resolve() : wr.close(); return c.then(function () { wr.releaseLock(); ok(); }); }
          return wr.write(r.value).then(step);
        }).catch(function (e) { if (!opt.preventAbort) wr.abort(e); bad(e); });
      }
      step();
    });
  }
  pipeThrough(t, opt) { this.pipeTo(t.writable, opt).catch(function () {}); return t.readable; }
  tee() {
    var rd = this.getReader(), c1, c2;
    var a = new ReadableStream({ start: function (c) { c1 = c; } }), b = new ReadableStream({ start: function (c) { c2 = c; } });
    (function step() { rd.read().then(function (r) { if (r.done) { c1.close(); c2.close(); return; } c1.enqueue(r.value); c2.enqueue(r.value); step(); }, function (e) { c1.error(e); c2.error(e); }); })();
    return [a, b];
  }
  values(opt) {
    var rd = this.getReader(), keep = opt && opt.preventCancel;
    return {
      next: function () { return rd.read(); },
      return: function (v) { if (!keep) rd.cancel(); else rd.releaseLock(); return Promise.resolve({ value: v, done: true }); },
      [Symbol.asyncIterator]: function () { return this; }
    };
  }
  [Symbol.asyncIterator](opt) { return this.values(opt); }
  static from(it) {
    var iter = it[Symbol.asyncIterator] ? it[Symbol.asyncIterator]() : it[Symbol.iterator]();
    return new ReadableStream({ pull: function (c) { return Promise.resolve(iter.next()).then(function (r) { if (r.done) c.close(); else return Promise.resolve(r.value).then(function (v) { c.enqueue(v); }); }); }, cancel: function (r) { if (iter.return) iter.return(r); } }, { highWaterMark: 0 });
  }
}
function __readAllF(stream) {
  var rd = stream.getReader(), chunks = [], n = 0;
  return new Promise(function (ok, bad) {
    (function step() { rd.read().then(function (r) { if (r.done) { var o = new Uint8Array(n), k = 0; chunks.forEach(function (u) { o.set(u, k); k += u.length; }); ok(o); return; } var u = typeof r.value === 'string' ? __utf8enc(r.value) : __u8(r.value); chunks.push(u); n += u.length; step(); }, bad); })();
  });
}
class WritableStreamDefaultWriter {
  constructor(ws) {
    if (ws._writer) throw new TypeError('WritableStream ja esta bloqueado');
    this._w = ws; ws._writer = this; var self = this;
    this.closed = new Promise(function (ok, bad) { self._ok = ok; self._bad = bad; }); this.closed.catch(function () {});
    this.ready = Promise.resolve();
  }
  get desiredSize() { return this._w ? Math.max(0, this._w._hwm - this._w._inflight) : null; }
  write(c) { return this._w._write(c); }
  close() { var self = this; return this._w._close().then(function () { self._ok(); }, function (e) { self._bad(e); throw e; }); }
  abort(r) { return this._w.abort(r, true); }
  releaseLock() { if (this._w) { this._w._writer = null; this._w = null; } }
}
class WritableStream {
  constructor(sink, strategy) {
    sink = sink || {}; this._sink = sink; this._writer = null; this._state = 'writable'; this._err = undefined; this._inflight = 0;
    this._hwm = strategy && strategy.highWaterMark !== undefined ? strategy.highWaterMark : 1;
    var s = this, ac = new AbortController();
    this._ctl = { error: function (e) { if (s._state === 'writable') { s._state = 'errored'; s._err = e; } }, signal: ac.signal };
    this._ac = ac;
    this._chain = Promise.resolve().then(function () { return sink.start ? sink.start.call(sink, s._ctl) : undefined; });
    this._chain.catch(function (e) { s._ctl.error(e); });
  }
  get locked() { return !!this._writer; }
  getWriter() { return new WritableStreamDefaultWriter(this); }
  _write(c) {
    var s = this;
    if (s._state !== 'writable') return Promise.reject(s._err || new TypeError('WritableStream fechado'));
    s._inflight++;
    var p = s._chain.then(function () { if (s._state === 'errored') throw s._err; return s._sink.write ? s._sink.write.call(s._sink, c, s._ctl) : undefined; });
    s._chain = p.then(function () { s._inflight--; }, function (e) { s._inflight--; s._ctl.error(e); });
    return p;
  }
  _close() {
    var s = this;
    if (s._state !== 'writable') return Promise.reject(s._err || new TypeError('WritableStream fechado'));
    s._state = 'closing';
    var p = s._chain.then(function () { if (s._err) throw s._err; return s._sink.close ? s._sink.close.call(s._sink) : undefined; }).then(function () { s._state = 'closed'; });
    s._chain = p.catch(function () {});
    return p;
  }
  close() { if (this._writer) return Promise.reject(new TypeError('WritableStream bloqueado')); return this._close(); }
  abort(r, fromWriter) {
    if (this._writer && !fromWriter) return Promise.reject(new TypeError('WritableStream bloqueado'));
    this._state = 'errored'; this._err = r; this._ac.abort(r);
    return Promise.resolve(this._sink.abort ? this._sink.abort.call(this._sink, r) : undefined).then(function () {});
  }
}
class TransformStream {
  constructor(t, ws, rs) {
    t = t || {}; var rc, self = this;
    this.readable = new ReadableStream({ start: function (c) { rc = c; }, cancel: function (r) { if (t.cancel) return t.cancel(r); } }, rs || { highWaterMark: Infinity });
    var tc = { enqueue: function (c) { rc.enqueue(c); }, error: function (e) { rc.error(e); }, terminate: function () { try { rc.close(); } catch (e) {} }, get desiredSize() { return rc.desiredSize; } };
    var started = Promise.resolve(t.start ? t.start.call(t, tc) : undefined);
    this.writable = new WritableStream({
      write: function (c) { return started.then(function () { return t.transform ? t.transform.call(t, c, tc) : tc.enqueue(c); }); },
      close: function () { return started.then(function () { return t.flush ? t.flush.call(t, tc) : undefined; }).then(function () { try { rc.close(); } catch (e) {} }); },
      abort: function (r) { rc.error(r); }
    }, ws);
  }
}
G.ReadableStream = ReadableStream; G.WritableStream = WritableStream; G.TransformStream = TransformStream;
G.ReadableStreamDefaultReader = ReadableStreamDefaultReader; G.WritableStreamDefaultWriter = WritableStreamDefaultWriter;
G.ByteLengthQueuingStrategy = function (o) { this.highWaterMark = o.highWaterMark; this.size = function (c) { return c.byteLength; }; };
G.CountQueuingStrategy = function (o) { this.highWaterMark = o.highWaterMark; this.size = function () { return 1; }; };
G.TextEncoderStream = function TextEncoderStream() { var t = new TransformStream({ transform: function (c, ctl) { ctl.enqueue(__utf8enc(c)); } }); this.readable = t.readable; this.writable = t.writable; this.encoding = 'utf-8'; };
G.TextDecoderStream = function TextDecoderStream(label, opt) { var d = new G.TextDecoder(label, opt); var t = new TransformStream({ transform: function (c, ctl) { var s = d.decode(c, { stream: true }); if (s) ctl.enqueue(s); }, flush: function (ctl) { var s = d.decode(); if (s) ctl.enqueue(s); } }); this.readable = t.readable; this.writable = t.writable; this.encoding = d.encoding; };
__readAll = __readAllF;
/*@fimchunk*/
__lazyDef('streams', [[G,'ReadableStream'],[G,'ReadableStreamDefaultReader'],[G,'WritableStream'],[G,'WritableStreamDefaultWriter'],[G,'TransformStream'],[G,'ByteLengthQueuingStrategy'],[G,'CountQueuingStrategy'],[G,'TextDecoderStream'],[G,'TextEncoderStream']]);

/* ---------- compressao: inflate completo + deflate (blocos simples) ---------- */
var __CRC = (function () { var t = new Int32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c; } return t; })();
function __crc32(u, crc) { crc = (crc === undefined ? 0 : crc) ^ -1; for (var i = 0; i < u.length; i++) crc = __CRC[(crc ^ u[i]) & 255] ^ (crc >>> 8); return (crc ^ -1) >>> 0; }
function __adler32(u) { var a = 1, b = 0; for (var i = 0; i < u.length;) { var e = Math.min(u.length, i + 3800); for (; i < e; i++) { a += u[i]; b += a; } a %= 65521; b %= 65521; } return ((b << 16) | a) >>> 0; }
var __inflate = (function () {
  function Tree() { this.table = new Uint16Array(16); this.trans = new Uint16Array(288); }
  var sl = new Tree(), sd = new Tree();
  var lbits = new Uint8Array(30), lbase = new Uint16Array(30), dbits = new Uint8Array(30), dbase = new Uint16Array(30);
  var CLC = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
  function bb(bits, base, delta, first) { var i, sum; for (i = 0; i < delta; i++) bits[i] = 0; for (i = 0; i < 30 - delta; i++) bits[i + delta] = (i / delta) | 0; for (sum = first, i = 0; i < 30; i++) { base[i] = sum; sum += 1 << bits[i]; } }
  bb(lbits, lbase, 4, 3); bb(dbits, dbase, 2, 1); lbits[28] = 0; lbase[28] = 258;
  var offs = new Uint16Array(16);
  function build(t, L, off, num) { var i, sum; for (i = 0; i < 16; i++) t.table[i] = 0; for (i = 0; i < num; i++) t.table[L[off + i]]++; t.table[0] = 0; for (sum = 0, i = 0; i < 16; i++) { offs[i] = sum; sum += t.table[i]; } for (i = 0; i < num; i++) if (L[off + i]) t.trans[offs[L[off + i]]++] = i; }
  (function () { var i; sl.table[7] = 24; sl.table[8] = 152; sl.table[9] = 112; for (i = 0; i < 24; i++) sl.trans[i] = 256 + i; for (i = 0; i < 144; i++) sl.trans[24 + i] = i; for (i = 0; i < 8; i++) sl.trans[168 + i] = 280 + i; for (i = 0; i < 112; i++) sl.trans[176 + i] = 144 + i; sd.table[5] = 32; for (i = 0; i < 32; i++) sd.trans[i] = i; })();
  return function inflateRaw(src, start) {
    var si = start || 0, tag = 0, bc = 0, out = new Uint8Array(Math.max(4096, src.length * 4)), n = 0;
    function grow(k) { if (n + k <= out.length) return; var o = new Uint8Array(Math.max(out.length * 2, n + k)); o.set(out.subarray(0, n)); out = o; }
    function bit() { if (!bc--) { if (si >= src.length) throw new TypeError('inflate: dados truncados'); tag = src[si++]; bc = 7; } var b = tag & 1; tag >>>= 1; return b; }
    function bits(num, base) { var v = 0; for (var k = 0; k < num; k++) v |= bit() << k; return v + base; }
    function sym(t) { var sum = 0, cur = 0, len = 0; do { cur = 2 * cur + bit(); ++len; sum += t.table[len]; cur -= t.table[len]; } while (cur >= 0 && len < 16); return t.trans[sum + cur]; }
    var lt = new Tree(), dt = new Tree(), L = new Uint8Array(320);
    function dyn() {
      var hlit = bits(5, 257), hdist = bits(5, 1), hclen = bits(4, 4), i;
      for (i = 0; i < 19; i++) L[i] = 0;
      for (i = 0; i < hclen; i++) L[CLC[i]] = bits(3, 0);
      build(lt, L, 0, 19);
      for (var num = 0; num < hlit + hdist;) {
        var s = sym(lt), prev, len;
        if (s === 16) { prev = L[num - 1]; for (len = bits(2, 3); len; --len) L[num++] = prev; }
        else if (s === 17) { for (len = bits(3, 3); len; --len) L[num++] = 0; }
        else if (s === 18) { for (len = bits(7, 11); len; --len) L[num++] = 0; }
        else L[num++] = s;
      }
      build(lt, L, 0, hlit); build(dt, L, hlit, hdist);
    }
    function block(lT, dT) {
      for (;;) {
        var s = sym(lT);
        if (s === 256) return;
        if (s < 256) { grow(1); out[n++] = s; }
        else { s -= 257; var len = bits(lbits[s], lbase[s]); var ds = sym(dT); var off = n - bits(dbits[ds], dbase[ds]); if (off < 0) throw new TypeError('inflate: distancia invalida'); grow(len); for (var k = 0; k < len; k++) out[n++] = out[off + k]; }
      }
    }
    var fin;
    do {
      fin = bit(); var type = bits(2, 0);
      if (type === 0) { bc = 0; var len = src[si] | (src[si + 1] << 8); si += 4; grow(len); out.set(src.subarray(si, si + len), n); n += len; si += len; }
      else if (type === 1) block(sl, sd);
      else if (type === 2) { dyn(); block(lt, dt); }
      else throw new TypeError('inflate: tipo de bloco invalido');
    } while (!fin);
    return { out: out.slice(0, n), end: si };
  };
})();
function __deflateStored(u) {
  var n = u.length, blocks = Math.max(1, Math.ceil(n / 65535)), out = new Uint8Array(n + blocks * 5), o = 0;
  for (var b = 0; b < blocks; b++) { var st = b * 65535, len = Math.min(65535, n - st); out[o++] = b === blocks - 1 ? 1 : 0; out[o++] = len & 255; out[o++] = len >> 8; out[o++] = ~len & 255; out[o++] = (~len >> 8) & 255; out.set(u.subarray(st, st + len), o); o += len; }
  return out;
}
function __compress(u, fmt) {
  var raw = __deflateStored(u), o;
  if (fmt === 'deflate-raw') return raw;
  if (fmt === 'deflate') { o = new Uint8Array(raw.length + 6); o[0] = 0x78; o[1] = 0x01; o.set(raw, 2); var a = __adler32(u); o[raw.length + 2] = a >>> 24; o[raw.length + 3] = (a >>> 16) & 255; o[raw.length + 4] = (a >>> 8) & 255; o[raw.length + 5] = a & 255; return o; }
  o = new Uint8Array(raw.length + 18); o.set([0x1f, 0x8b, 8, 0, 0, 0, 0, 0, 0, 255]); o.set(raw, 10);
  var c = __crc32(u), k = raw.length + 10; o[k] = c & 255; o[k + 1] = (c >>> 8) & 255; o[k + 2] = (c >>> 16) & 255; o[k + 3] = c >>> 24; var l = u.length; o[k + 4] = l & 255; o[k + 5] = (l >>> 8) & 255; o[k + 6] = (l >>> 16) & 255; o[k + 7] = l >>> 24;
  return o;
}
function __decompress(u, fmt) {
  if (fmt === 'deflate-raw') return __inflate(u, 0).out;
  if (fmt === 'deflate') { if ((u[0] & 15) !== 8 || ((u[0] << 8) | u[1]) % 31) throw new TypeError('DecompressionStream: cabecalho zlib invalido'); return __inflate(u, u[1] & 32 ? 6 : 2).out; }
  var outs = [], pos = 0, total = 0;
  while (pos < u.length && u[pos] === 0x1f && u[pos + 1] === 0x8b) {
    var fl = u[pos + 3], i = pos + 10;
    if (fl & 4) i += 2 + (u[i] | (u[i + 1] << 8));
    if (fl & 8) { while (u[i]) i++; i++; }
    if (fl & 16) { while (u[i]) i++; i++; }
    if (fl & 2) i += 2;
    var r = __inflate(u, i); outs.push(r.out); total += r.out.length; pos = r.end + 8;
  }
  if (!outs.length) throw new TypeError('DecompressionStream: cabecalho gzip invalido');
  if (outs.length === 1) return outs[0];
  var o = new Uint8Array(total), k = 0; outs.forEach(function (x) { o.set(x, k); k += x.length; }); return o;
}
function __zStream(fmt, fn, name) {
  fmt = String(fmt);
  if (fmt !== 'gzip' && fmt !== 'deflate' && fmt !== 'deflate-raw') throw new TypeError("Failed to construct '" + name + "': Unsupported compression format: '" + fmt + "'");
  var chunks = [], n = 0;
  var t = new G.TransformStream({ transform: function (c) { var u = __u8(c).slice(); chunks.push(u); n += u.length; }, flush: function (ctl) { var all = new Uint8Array(n), k = 0; chunks.forEach(function (u) { all.set(u, k); k += u.length; }); ctl.enqueue(fn(all, fmt)); } });
  this.readable = t.readable; this.writable = t.writable;
}
G.CompressionStream = function CompressionStream(fmt) { __zStream.call(this, fmt, __compress, 'CompressionStream'); };
G.DecompressionStream = function DecompressionStream(fmt) { __zStream.call(this, fmt, __decompress, 'DecompressionStream'); };

/* ---------- Headers, Request, Response, FormData, fetch ---------- */
class Headers {
  constructor(init) {
    this._m = new Map();
    if (init == null) return;
    if (init instanceof Headers) { var self = this; init._m.forEach(function (v, k) { self._m.set(k, v); }); return; }
    if (typeof init[Symbol.iterator] === 'function') { for (var p of init) { p = Array.from(p); if (p.length !== 2) throw new TypeError('Headers: par invalido'); this.append(p[0], p[1]); } }
    else for (var k in init) if (Object.prototype.hasOwnProperty.call(init, k)) this.append(k, init[k]);
  }
  append(k, v) { k = String(k).toLowerCase(); v = String(v).trim(); var o = this._m.get(k); this._m.set(k, o !== undefined ? o + ', ' + v : v); }
  set(k, v) { this._m.set(String(k).toLowerCase(), String(v).trim()); }
  get(k) { var v = this._m.get(String(k).toLowerCase()); return v === undefined ? null : v; }
  has(k) { return this._m.has(String(k).toLowerCase()); }
  delete(k) { this._m.delete(String(k).toLowerCase()); }
  getSetCookie() { return []; }
  forEach(cb, t) { for (var e of this.entries()) cb.call(t, e[1], e[0], this); }
  *entries() { var ks = Array.from(this._m.keys()).sort(); for (var i = 0; i < ks.length; i++) yield [ks[i], this._m.get(ks[i])]; }
  *keys() { for (var e of this.entries()) yield e[0]; }
  *values() { for (var e of this.entries()) yield e[1]; }
  [Symbol.iterator]() { return this.entries(); }
}
G.Headers = Headers;
function __fdVal(v, fn) { if (v instanceof G.Blob) { if (v instanceof File && fn === undefined) return v; return new File([v], fn !== undefined ? String(fn) : (v.name || 'blob'), { type: v.type }); } return String(v); }
class FormData {
  constructor(form, submitter) {
    this._e = [];
    if (form && form.nodeType === 1) {
      var self = this;
      form.querySelectorAll('input,select,textarea,button').forEach(function (el) {
        var nm = el.getAttribute('name'); if (!nm || el.disabled || el.hasAttribute('disabled')) return;
        var tp = (el.getAttribute('type') || '').toLowerCase();
        if (el._tag === 'button' || tp === 'submit' || tp === 'button' || tp === 'reset' || tp === 'image') { if (el === submitter) self.append(nm, el.value || ''); return; }
        if ((tp === 'checkbox' || tp === 'radio') && !el.checked) return;
        if (tp === 'file') return;
        if (el._tag === 'select' && el.multiple && el.selectedOptions) { Array.from(el.selectedOptions).forEach(function (o) { self.append(nm, o.value); }); return; }
        self.append(nm, (tp === 'checkbox' || tp === 'radio') && !el.hasAttribute('value') ? 'on' : el.value);
      });
    }
  }
  append(k, v, fn) { this._e.push([String(k), __fdVal(v, fn)]); }
  set(k, v, fn) { k = String(k); var i = this._e.findIndex(function (p) { return p[0] === k; }); var val = __fdVal(v, fn); this._e = this._e.filter(function (p, j) { return p[0] !== k || j === i; }); if (i >= 0) this._e[this._e.findIndex(function (p) { return p[0] === k; })][1] = val; else this._e.push([k, val]); }
  get(k) { k = String(k); for (var i = 0; i < this._e.length; i++) if (this._e[i][0] === k) return this._e[i][1]; return null; }
  getAll(k) { k = String(k); return this._e.filter(function (p) { return p[0] === k; }).map(function (p) { return p[1]; }); }
  has(k) { k = String(k); return this._e.some(function (p) { return p[0] === k; }); }
  delete(k) { k = String(k); this._e = this._e.filter(function (p) { return p[0] !== k; }); }
  forEach(cb, t) { this._e.slice().forEach(function (p) { cb.call(t, p[1], p[0], this); }, this); }
  *entries() { for (var i = 0; i < this._e.length; i++) yield [this._e[i][0], this._e[i][1]]; }
  *keys() { for (var i = 0; i < this._e.length; i++) yield this._e[i][0]; }
  *values() { for (var i = 0; i < this._e.length; i++) yield this._e[i][1]; }
  [Symbol.iterator]() { return this.entries(); }
}
G.FormData = FormData;
function __bodyInit(o, body) {
  o._bytes = null; o._stream = null; o._lazy = null; o._used = false;
  if (body == null) return;
  var ct = null;
  if (typeof body === 'string') { o._bytes = __utf8enc(body); ct = 'text/plain;charset=UTF-8'; }
  else if (body instanceof URLSearchParams) { o._bytes = __utf8enc(body.toString()); ct = 'application/x-www-form-urlencoded;charset=UTF-8'; }
  else if (body instanceof FormData) {
    var bnd = '----H2PFormBoundary' + Math.random().toString(36).slice(2), parts = [];
    body._e.forEach(function (p) {
      if (typeof p[1] === 'string') parts.push('--' + bnd + '\r\nContent-Disposition: form-data; name="' + p[0] + '"\r\n\r\n' + p[1] + '\r\n');
      else { parts.push('--' + bnd + '\r\nContent-Disposition: form-data; name="' + p[0] + '"; filename="' + p[1].name + '"\r\nContent-Type: ' + (p[1].type || 'application/octet-stream') + '\r\n\r\n'); parts.push(p[1]); parts.push('\r\n'); }
    });
    parts.push('--' + bnd + '--\r\n');
    o._bytes = new G.Blob(parts)._bytes(); ct = 'multipart/form-data; boundary=' + bnd;
  }
  else if (body instanceof G.Blob) { o._bytes = body._bytes(); if (body.type) ct = body.type; }
  else if (body instanceof ArrayBuffer || ArrayBuffer.isView(body)) o._bytes = __u8(body).slice();
  else if (__lazyDone.streams && body instanceof G.ReadableStream) o._stream = body;
  else { o._bytes = __utf8enc(String(body)); ct = 'text/plain;charset=UTF-8'; }
  if (ct && !o.headers.has('content-type')) o.headers.set('content-type', ct);
}
var __Body = {
  _consume: function () {
    if (this._used) return Promise.reject(new TypeError('Body has already been consumed.'));
    this._used = true;
    if (this._lazy) { var p = this._lazy; return new Promise(function (ok) { ok(new Uint8Array(N.readBin(p) || new ArrayBuffer(0))); }); }
    if (this._stream) return __readAll(this._stream);
    return Promise.resolve(this._bytes || new Uint8Array(0));
  },
  arrayBuffer: function () { return this._consume().then(__ab); },
  bytes: function () { return this._consume().then(function (u) { return u.slice(); }); },
  text: function () {
    if (this._lazy && !this._used) { this._used = true; var p = this._lazy; return new Promise(function (ok) { ok(N.readText(p) || ''); }); }
    return this._consume().then(__utf8dec);
  },
  json: function () { return this.text().then(function (s) { return JSON.parse(s); }); },
  blob: function () { var t = this.headers.get('content-type') || '', lz = this._lazy; return this._consume().then(function (u) { var b = new G.Blob([u], { type: t }); if (lz && !u.length) b._path = lz; /* imagem convertida pelo compilador: o blob aponta para o arquivo */ return b; }); },
  formData: function () { return this.text().then(function (s) { var f = new FormData(); new URLSearchParams(s).forEach(function (v, k) { f.append(k, v); }); return f; }); }
};
function __bodyProps(proto) {
  Object.keys(__Body).forEach(function (k) { Object.defineProperty(proto, k, { value: __Body[k], writable: true, configurable: true }); });
  Object.defineProperty(proto, 'bodyUsed', { get: function () { return !!this._used; }, configurable: true });
  Object.defineProperty(proto, 'body', { get: function () {
    if (this._bytes === null && !this._stream && !this._lazy) return null;
    if (!this._bodyS) { var self = this; this._bodyS = this._stream || new G.ReadableStream({ start: function (c) { self._consume().then(function (u) { for (var i = 0; i < u.length; i += 65536) c.enqueue(u.slice(i, i + 65536)); c.close(); }, function (e) { c.error(e); }); } }); this._stream = this._bodyS; }
    return this._bodyS;
  }, configurable: true });
}
class Request {
  constructor(input, init) {
    init = init || {};
    var src = input instanceof Request ? input : null;
    this._raw = src ? src._raw : String(input);
    this.url = src ? src.url : __absURL(input);
    this.method = String(init.method || (src ? src.method : 'GET')).toUpperCase();
    this.headers = new Headers(init.headers !== undefined ? init.headers : (src ? src.headers : undefined));
    this.signal = init.signal || (src ? src.signal : new AbortController().signal);
    this.mode = init.mode || (src ? src.mode : 'cors'); this.credentials = init.credentials || (src ? src.credentials : 'same-origin');
    this.cache = init.cache || 'default'; this.redirect = init.redirect || 'follow'; this.referrer = 'about:client'; this.referrerPolicy = init.referrerPolicy || '';
    this.integrity = init.integrity || ''; this.keepalive = !!init.keepalive; this.destination = ''; this.priority = init.priority || 'auto'; this.duplex = init.duplex || 'half';
    if ((this.method === 'GET' || this.method === 'HEAD') && init.body != null) throw new TypeError("Failed to construct 'Request': Request with GET/HEAD method cannot have body.");
    if (init.body !== undefined) __bodyInit(this, init.body);
    else if (src) { this._bytes = src._bytes; this._stream = src._stream; this._lazy = null; this._used = false; }
    else __bodyInit(this, null);
  }
  clone() { if (this._used) throw new TypeError('Request ja consumido'); return new Request(this); }
}
__bodyProps(Request.prototype);
G.Request = Request;
class Response {
  constructor(body, init) {
    init = init || {};
    this.status = init.status === undefined ? 200 : init.status | 0;
    if (this.status < 200 || this.status > 599) throw new RangeError("Failed to construct 'Response': The status provided (" + this.status + ") is outside the range [200, 599].");
    this.statusText = init.statusText === undefined ? '' : String(init.statusText);
    this.headers = new Headers(init.headers);
    this.type = 'default'; this.url = ''; this.redirected = false;
    __bodyInit(this, body);
  }
  get ok() { return this.status >= 200 && this.status < 300; }
  clone() {
    if (this._used) throw new TypeError('Response ja consumido');
    var r = new Response(null, { status: this.status, statusText: this.statusText, headers: this.headers });
    r.url = this.url; r.type = this.type; r._bytes = this._bytes; r._lazy = this._lazy;
    if (this._stream) { var t = this._stream.tee(); this._stream = this._bodyS = t[0]; r._stream = t[1]; }
    return r;
  }
  static json(d, init) { init = init || {}; var h = new Headers(init.headers); if (!h.has('content-type')) h.set('content-type', 'application/json'); return new Response(JSON.stringify(d), { status: init.status, statusText: init.statusText, headers: h }); }
  static error() { var r = new Response(null, { status: 200 }); r.status = 0; r.type = 'error'; return r; }
  static redirect(u, s) { return new Response(null, { status: s || 302, headers: { location: String(u) } }); }
}
__bodyProps(Response.prototype);
G.Response = Response;
function __respFromLoad(r, url) {
  var res = new Response(null, { status: r.status === 404 ? 404 : 200, statusText: r.status === 404 ? 'Not Found' : 'OK' });
  res.url = url; res.type = 'basic';
  if (r.path) { res._lazy = r.path; }
  else res._bytes = r.bytes;
  if (r.type) res.headers.set('content-type', r.type);
  var len = r.bytes ? r.bytes.length : -1;
  if (len >= 0) res.headers.set('content-length', String(len));
  return res;
}
G.fetch = function fetch(input, init) {
  var req;
  try { req = new Request(input, init); } catch (e) { return Promise.reject(e); }
  var sig = req.signal;
  if (sig && sig.aborted) return Promise.reject(sig.reason);
  return new Promise(function (ok, bad) {
    var done = false;
    if (sig) sig.addEventListener('abort', function () { if (!done) { done = true; bad(sig.reason); } });
    setTimeout(function () {
      if (done) return;
      done = true;
      var r = __loadURL(req._raw);
      if (r.err) { bad(new TypeError('Failed to fetch: ' + req._raw + ' (' + r.err + ')')); return; }
      var res = __respFromLoad(r, req.url);
      if (req.method === 'HEAD') { res._bytes = new Uint8Array(0); res._lazy = null; }
      ok(res);
    }, 0);
  });
};

/* ---------- XMLHttpRequest completo ---------- */
function XMLHttpRequest() {
  this.readyState = 0; this.status = 0; this.statusText = ''; this.responseText = ''; this.response = ''; this.responseType = ''; this.responseURL = ''; this.responseXML = null;
  this.timeout = 0; this.withCredentials = false; this.upload = new EventTarget(); this._rh = null; this._h = new Headers(); this._tok = null;
  this.onload = this.onerror = this.onabort = this.onloadend = this.onloadstart = this.onprogress = this.onreadystatechange = this.ontimeout = null;
}
XMLHttpRequest.prototype = Object.create(EventTarget.prototype);
XMLHttpRequest.prototype.constructor = XMLHttpRequest;
['UNSENT', 'OPENED', 'HEADERS_RECEIVED', 'LOADING', 'DONE'].forEach(function (k, i) { XMLHttpRequest[k] = XMLHttpRequest.prototype[k] = i; });
XMLHttpRequest.prototype._ev = function (t, l, tot) { this.dispatchEvent(t === 'readystatechange' ? new Event(t) : new ProgressEvent(t, { loaded: l || 0, total: tot || 0, lengthComputable: tot > 0 })); };
XMLHttpRequest.prototype.open = function (m, u, async) { this._m = String(m).toUpperCase(); this._url = String(u); this._async = async !== false; this._tok = null; this.readyState = 1; this.status = 0; this.response = ''; this.responseText = ''; this._ev('readystatechange'); };
XMLHttpRequest.prototype.setRequestHeader = function (k, v) { if (this.readyState !== 1) throw new DOMException('setRequestHeader: estado invalido', 'InvalidStateError'); this._h.append(k, v); };
XMLHttpRequest.prototype.overrideMimeType = function (m) { this._mime = String(m); };
XMLHttpRequest.prototype.getResponseHeader = function (k) { return this._rh ? this._rh.get(k) : null; };
XMLHttpRequest.prototype.getAllResponseHeaders = function () { if (!this._rh) return ''; var s = ''; this._rh.forEach(function (v, k) { s += k + ': ' + v + '\r\n'; }); return s; };
XMLHttpRequest.prototype.abort = function () {
  var x = this; var was = x._tok; x._tok = null;
  if (was && x.readyState > 0 && x.readyState < 4) { x.readyState = 4; x.status = 0; x._ev('readystatechange'); x._ev('abort'); x._ev('loadend'); }
  x.readyState = 0;
};
XMLHttpRequest.prototype.send = function (body) {
  var x = this;
  if (x.readyState !== 1) throw new DOMException('send: estado invalido (chame open antes)', 'InvalidStateError');
  var tok = x._tok = {};
  function run() {
    if (x._tok !== tok) return;
    x._ev('loadstart', 0, 0);
    var r = __loadURL(x._url);
    if (r.err) { x.readyState = 4; x.status = 0; x._ev('readystatechange'); x._ev('error'); x._ev('loadend'); x._tok = null; return; }
    var u8 = null, txt = null;
    var getU8 = function () { if (!u8) u8 = r.bytes || new Uint8Array(N.readBin(r.path) || new ArrayBuffer(0)); return u8; };
    var getTxt = function () { if (txt === null) txt = r.path && !r.bytes ? (N.readText(r.path) || '') : __utf8dec(getU8()); return txt; };
    x.status = r.status; x.statusText = r.status === 200 ? 'OK' : 'Not Found'; x.responseURL = __absURL(x._url);
    var mime = x._mime || r.type || 'text/plain';
    x._rh = new Headers({ 'content-type': mime });
    x.readyState = 2; x._ev('readystatechange');
    x.readyState = 3; x._ev('readystatechange');
    var rt = x.responseType, total = 0;
    try {
      if (rt === 'arraybuffer') { x.response = __ab(getU8()); total = x.response.byteLength; }
      else if (rt === 'blob') { x.response = new G.Blob([getU8()], { type: mime }); total = x.response.size; if (r.path && !total) x.response._path = r.path; }
      else if (rt === 'json') { var t = getTxt(); total = t.length; try { x.response = JSON.parse(t); } catch (e) { x.response = null; } }
      else if (rt === 'document') { var t2 = getTxt(); total = t2.length; x.response = x.responseXML = new G.DOMParser().parseFromString(t2, /xml/.test(mime) ? 'text/xml' : 'text/html'); }
      else { x.responseText = x.response = getTxt(); total = x.responseText.length; if (/xml/.test(mime) || /\.xml$/i.test(x._url)) { try { x.responseXML = new G.DOMParser().parseFromString(x.responseText, 'text/xml'); } catch (e) {} } }
    } catch (e) { __reportError(e); }
    x._rh.set('content-length', String(r.bytes ? r.bytes.length : total));
    x.readyState = 4; x._tok = null;
    x._ev('progress', total, total); x._ev('readystatechange'); x._ev('load', total, total); x._ev('loadend', total, total);
  }
  if (x._async === false) run(); else setTimeout(run, 0);
};
G.XMLHttpRequest = XMLHttpRequest;
G.XMLHttpRequestEventTarget = EventTarget; G.XMLHttpRequestUpload = EventTarget;

/* WebSocket / EventSource: sem rede no PS2 -> conexao falha de forma educada (sem travar o jogo) */
function __offlineSock(self, url, kind) {
  self.url = String(url); self.readyState = 0; self.bufferedAmount = 0; self.extensions = ''; self.protocol = ''; self.binaryType = 'blob'; self.withCredentials = false;
  self.onopen = self.onerror = self.onclose = self.onmessage = null;
  setTimeout(function () {
    if (self.readyState === 3) return;
    self.readyState = kind === 'ws' ? 3 : 2;
    N.log('[aviso] ' + (kind === 'ws' ? 'WebSocket' : 'EventSource') + ' sem internet no PS2: ' + self.url);
    self.dispatchEvent(new Event('error'));
    if (kind === 'ws') self.dispatchEvent(new CloseEvent('close', { code: 1006, reason: 'sem rede', wasClean: false }));
  }, 50);
}
class WebSocket extends EventTarget {
  constructor(url, protocols) { super(); __offlineSock(this, url, 'ws'); }
  send() { if (this.readyState === 0) throw new DOMException("Failed to execute 'send' on 'WebSocket': Still in CONNECTING state.", 'InvalidStateError'); }
  close() { if (this.readyState < 2) { this.readyState = 3; this.dispatchEvent(new CloseEvent('close', { code: 1000, wasClean: true })); } }
}
['CONNECTING', 'OPEN', 'CLOSING', 'CLOSED'].forEach(function (k, i) { WebSocket[k] = WebSocket.prototype[k] = i; });
class EventSource extends EventTarget { constructor(url, o) { super(); __offlineSock(this, url, 'es'); } close() { this.readyState = 2; } }
EventSource.CONNECTING = 0; EventSource.OPEN = 1; EventSource.CLOSED = 2;
G.WebSocket = WebSocket; G.EventSource = EventSource;

/* ---------- MessageChannel, BroadcastChannel, window.postMessage ---------- */
class MessagePort extends EventTarget {
  constructor() { super(); this._other = null; this._q = []; this._started = false; this._closed = false; this._onm = null; this.onmessageerror = null; }
  get onmessage() { return this._onm; }
  set onmessage(f) { this._onm = f; this.start(); }
  postMessage(d, transfer) {
    var o = this._other; if (!o || this._closed) return;
    var ports = Array.isArray(transfer) ? transfer.filter(function (p) { return p instanceof MessagePort; }) : (transfer && transfer.transfer ? transfer.transfer.filter(function (p) { return p instanceof MessagePort; }) : []);
    var v = __sclone(d, new Map());
    setTimeout(function () { o._deliver(v, ports); }, 0);
  }
  _deliver(v, ports) { if (this._closed) return; if (!this._started) { this._q.push([v, ports]); return; } this.dispatchEvent(new MessageEvent('message', { data: v, ports: ports || [] })); }
  start() { if (this._started) return; this._started = true; var q = this._q, self = this; this._q = []; q.forEach(function (m) { setTimeout(function () { self._deliver(m[0], m[1]); }, 0); }); }
  close() { this._closed = true; }
}
class MessageChannel { constructor() { this.port1 = new MessagePort(); this.port2 = new MessagePort(); this.port1._other = this.port2; this.port2._other = this.port1; } }
G.MessagePort = MessagePort; G.MessageChannel = MessageChannel;
var __bcAll = {};
class BroadcastChannel extends EventTarget {
  constructor(name) { super(); this.name = String(name); this.onmessage = null; this.onmessageerror = null; this._closed = false; (__bcAll[this.name] || (__bcAll[this.name] = [])).push(this); }
  postMessage(d) {
    if (this._closed) throw new DOMException('BroadcastChannel fechado', 'InvalidStateError');
    var self = this, v = __sclone(d, new Map());
    (__bcAll[this.name] || []).slice().forEach(function (c) { if (c !== self) setTimeout(function () { if (!c._closed) c.dispatchEvent(new MessageEvent('message', { data: __sclone(v, new Map()) })); }, 0); });
  }
  close() { this._closed = true; var l = __bcAll[this.name] || []; var i = l.indexOf(this); if (i >= 0) l.splice(i, 1); }
}
G.BroadcastChannel = BroadcastChannel;
G.postMessage = function postMessage(data, origin, transfer) {
  var v = __sclone(data, new Map()), ports = Array.isArray(transfer) ? transfer : (origin && origin.transfer) || [];
  setTimeout(function () { G.dispatchEvent(new MessageEvent('message', { data: v, origin: 'null', source: G, ports: ports })); }, 0);
};

/*@chunk workers*/
/* ---------- Web Workers (executados no mesmo processo, com escopo proprio) ---------- */
function __workerSrc(url) {
  var r = __loadURL(url);
  if (r.err || r.status !== 200) return null;
  return r.path && !r.bytes ? N.readText(r.path) : __utf8dec(r.bytes);
}
function __workerRun(scope, src, name) {
  /* modulos simples: tira "export" e converte import estatico de arquivos em importScripts */
  if (/^\s*(import|export)\s/m.test(src)) {
    src = src.replace(/^\s*import\s+(?:[\w*{}\s,]+from\s+)?['"]([^'"]+)['"];?/gm, function (m, u) { return 'importScripts(' + JSON.stringify(u) + ');'; })
      .replace(/^\s*export\s+default\s+/gm, 'var __default = ').replace(/^\s*export\s+(?=(var|let|const|function|class|async)\b)/gm, '').replace(/^\s*export\s*\{[^}]*\};?/gm, '');
  }
  var f = new Function('__s', 'with(__s){' + src + '\n}\n//# sourceURL=' + name);
  f.call(scope, scope);
}
function __mkWorkerScope(owner, name, base) {
  var s = Object.create(EventTarget.prototype);
  var timers = [];
  s.self = s; s.globalThis = s; s.name = name || ''; s.onmessage = null; s.onerror = null; s.onmessageerror = null; s.onconnect = null; s._closed = false;
  s.location = { href: __absURL(base), toString: function () { return this.href; } }; s.navigator = G.navigator;
  s.postMessage = function (d, transfer) { if (s._closed) return; var v = __sclone(d, new Map()); setTimeout(function () { if (!owner._dead) owner.dispatchEvent(new MessageEvent('message', { data: v })); }, 0); };
  s.close = function () { s._closed = true; timers.forEach(clearTimeout); };
  s.importScripts = function () {
    for (var i = 0; i < arguments.length; i++) {
      var u = String(arguments[i]), src = __workerSrc(/^(blob|data):/.test(u) ? u : resolvePath(u, resolvePath(base, __docBase)));
      if (src === null) src = __workerSrc(u);
      if (src === null) throw new DOMException("importScripts: falha ao carregar '" + u + "'", 'NetworkError');
      __workerRun(s, src, u);
    }
  };
  var wrapT = function (fn, iv) { return function (cb, ms) { var args = Array.prototype.slice.call(arguments, 2); var id = (iv ? setInterval : setTimeout)(function () { if (!s._closed && !owner._dead) { try { cb.apply(s, args); } catch (e) { owner._err(e); } } }, ms); timers.push(id); return id; }; };
  s.setTimeout = wrapT(setTimeout, false); s.setInterval = wrapT(setInterval, true);
  s.clearTimeout = s.clearInterval = function (id) { clearTimeout(id); };
  s._recv = function (v, ports) { if (s._closed) return; s.dispatchEvent(new MessageEvent('message', { data: v, ports: ports || [] })); };
  s.FileReaderSync = G.FileReaderSync;
  s.WorkerGlobalScope = s.DedicatedWorkerGlobalScope = function () {};
  return s;
}
class Worker extends EventTarget {
  constructor(url, opt) {
    super();
    this.onmessage = null; this.onerror = null; this.onmessageerror = null; this._dead = false;
    var w = this, u = url instanceof URL ? url.href : String(url);
    var scope = this._scope = __mkWorkerScope(w, opt && opt.name, u);
    var src = __workerSrc(u);
    setTimeout(function () {
      if (w._dead) return;
      if (src === null) { w._err(new Error("Worker: script nao encontrado: '" + u + "'")); return; }
      try { __workerRun(scope, src, u); } catch (e) { w._err(e); }
    }, 0);
  }
  postMessage(d, transfer) { var s = this._scope, v = __sclone(d, new Map()); var ports = Array.isArray(transfer) ? transfer.filter(function (p) { return p instanceof MessagePort; }) : []; setTimeout(function () { s._recv(v, ports); }, 0); }
  terminate() { this._dead = true; this._scope.close(); }
  _err(e) {
    var ev = new ErrorEvent('error', { cancelable: true, message: String(e && e.message || e), error: e, filename: '', lineno: 0 });
    this.dispatchEvent(ev);
    if (!ev.defaultPrevented) N.log('[erro no Worker] ' + (e && e.stack ? e.name + ': ' + e.message + '\n' + e.stack : String(e)));
  }
}
G.Worker = Worker;
var __sharedW = {};
class SharedWorker extends EventTarget {
  constructor(url, opt) {
    super();
    var u = String(url), key = u + '|' + (typeof opt === 'string' ? opt : (opt && opt.name) || '');
    var ch = new MessageChannel(); this.port = ch.port1; this.onerror = null;
    var sw = __sharedW[key];
    if (!sw) {
      var host = { _dead: false, dispatchEvent: function () {}, _err: function (e) { N.log('[erro no SharedWorker] ' + (e && e.message || e)); } };
      sw = __sharedW[key] = { scope: __mkWorkerScope(host, key, u), ready: false, q: [] };
      var src = __workerSrc(u);
      setTimeout(function () { if (src !== null) { try { __workerRun(sw.scope, src, u); } catch (e) { host._err(e); } } sw.ready = true; sw.q.forEach(function (p) { sw.scope.dispatchEvent(new MessageEvent('connect', { data: '', ports: [p] })); }); sw.q = []; }, 0);
    }
    if (sw.ready) { var p2 = ch.port2; setTimeout(function () { sw.scope.dispatchEvent(new MessageEvent('connect', { data: '', ports: [p2] })); }, 0); }
    else sw.q.push(ch.port2);
  }
}
G.SharedWorker = SharedWorker;
/*@fimchunk*/
__lazyDef('workers', [[G,'Worker'],[G,'SharedWorker']]);

/* ---------- WeakRef: mantem o alvo vivo ate o fim da tarefa atual (como no navegador) ---------- */
if (G.WeakRef) {
  var __WR = G.WeakRef, __wrKeep = [], __wrT = 0;
  var __wrHold = function (o) { __wrKeep.push(o); if (!__wrT) __wrT = setTimeout(function () { __wrKeep = []; __wrT = 0; }, 0); };
  G.WeakRef = class WeakRef extends __WR { constructor(t) { super(t); __wrHold(t); } deref() { var v = super.deref(); if (v !== undefined) __wrHold(v); return v; } };
}
