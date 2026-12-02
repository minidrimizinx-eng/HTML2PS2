/* ==== v2.1 compatibilidade: indexedDB, cripto, performance, navigator, Intl, fala, extras ==== */

/*@chunk indexeddb*/
/* ---------- indexedDB (em memoria, gravado no cartao de memoria) ---------- */
var __idbData = null, __idbSaveT = 0, __idbKey = 'ID_' + __gameHash;
function __idbLoad() {
  if (__idbData) return __idbData;
  __idbData = {};
  try { var raw = N.load(__idbKey); if (raw) __idbData = __tagR(JSON.parse(raw)) || {}; } catch (e) { N.log('[aviso] indexedDB: dados do cartao ilegiveis, comecando vazio'); __idbData = {}; }
  return __idbData;
}
function __idbSave() {
  if (__idbSaveT) return;
  __idbSaveT = setTimeout(function () { __idbSaveT = 0; try { N.save(__idbKey, JSON.stringify(__tagW(__idbData))); } catch (e) { N.log('[aviso] indexedDB: falha ao gravar: ' + e.message); } }, 1200);
}
function __idbType(k) {
  if (typeof k === 'number') return isNaN(k) ? -1 : 1;
  if (k instanceof Date) return isNaN(k.getTime()) ? -1 : 2;
  if (typeof k === 'string') return 3;
  if (k instanceof ArrayBuffer || ArrayBuffer.isView(k)) return 4;
  if (Array.isArray(k)) return 5;
  return -1;
}
function __idbValid(k) { var t = __idbType(k); if (t < 0) return false; if (t === 5) { for (var i = 0; i < k.length; i++) if (!__idbValid(k[i])) return false; } return true; }
function __idbCmp(a, b) {
  var ta = __idbType(a), tb = __idbType(b);
  if (ta < 0 || tb < 0) throw new DOMException('A chave fornecida nao e valida', 'DataError');
  if (ta !== tb) return ta < tb ? -1 : 1;
  if (ta === 1 || ta === 3) return a < b ? -1 : a > b ? 1 : 0;
  if (ta === 2) { a = a.getTime(); b = b.getTime(); return a < b ? -1 : a > b ? 1 : 0; }
  if (ta === 4) { var x = __u8(a), y = __u8(b); for (var i = 0; i < Math.min(x.length, y.length); i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1; return x.length === y.length ? 0 : x.length < y.length ? -1 : 1; }
  for (var j = 0; j < Math.min(a.length, b.length); j++) { var c = __idbCmp(a[j], b[j]); if (c) return c; }
  return a.length === b.length ? 0 : a.length < b.length ? -1 : 1;
}
function __kpGet(v, kp) {
  if (Array.isArray(kp)) { var out = []; for (var i = 0; i < kp.length; i++) { var x = __kpGet(v, kp[i]); if (x === undefined) return undefined; out.push(x); } return out; }
  if (kp === '') return v;
  var parts = String(kp).split('.');
  for (var j = 0; j < parts.length; j++) {
    if (v == null) return undefined;
    if (typeof v === 'string' && parts[j] === 'length') { v = v.length; continue; }
    if (typeof v !== 'object') return undefined;
    v = v[parts[j]];
  }
  return v;
}
function __kpSet(v, kp, key) {
  var parts = String(kp).split('.');
  for (var j = 0; j < parts.length - 1; j++) { if (v[parts[j]] == null) v[parts[j]] = {}; v = v[parts[j]]; }
  v[parts[parts.length - 1]] = key;
}
function __idbFind(recs, k) {
  var lo = 0, hi = recs.length;
  while (lo < hi) { var mid = (lo + hi) >> 1, c = __idbCmp(recs[mid][0], k); if (c === 0) return { i: mid, found: true }; if (c < 0) lo = mid + 1; else hi = mid; }
  return { i: lo, found: false };
}
class IDBKeyRange {
  constructor(l, u, lo, uo) { this.lower = l; this.upper = u; this.lowerOpen = !!lo; this.upperOpen = !!uo; }
  includes(k) {
    if (!__idbValid(k)) throw new DOMException('chave invalida', 'DataError');
    if (this.lower !== undefined) { var c = __idbCmp(k, this.lower); if (c < 0 || (c === 0 && this.lowerOpen)) return false; }
    if (this.upper !== undefined) { var c2 = __idbCmp(k, this.upper); if (c2 > 0 || (c2 === 0 && this.upperOpen)) return false; }
    return true;
  }
  static only(k) { if (!__idbValid(k)) throw new DOMException('chave invalida', 'DataError'); return new IDBKeyRange(k, k, false, false); }
  static lowerBound(k, o) { if (!__idbValid(k)) throw new DOMException('chave invalida', 'DataError'); return new IDBKeyRange(k, undefined, o, true); }
  static upperBound(k, o) { if (!__idbValid(k)) throw new DOMException('chave invalida', 'DataError'); return new IDBKeyRange(undefined, k, true, o); }
  static bound(l, u, lo, uo) { if (!__idbValid(l) || !__idbValid(u)) throw new DOMException('chave invalida', 'DataError'); if (__idbCmp(l, u) > 0) throw new DOMException('limite inferior maior que o superior', 'DataError'); return new IDBKeyRange(l, u, lo, uo); }
}
function __idbRange(q) {
  if (q === undefined || q === null) return null;
  if (q instanceof IDBKeyRange) return q;
  if (!__idbValid(q)) throw new DOMException('A chave ou faixa fornecida nao e valida', 'DataError');
  return IDBKeyRange.only(q);
}
function __strList(arr) { var a = arr.slice().sort(); a.contains = function (s) { return a.indexOf(s) >= 0; }; a.item = function (i) { return a[i] === undefined ? null : a[i]; }; return a; }
class IDBRequest extends EventTarget {
  constructor() { super(); this.result = undefined; this.error = null; this.source = null; this.transaction = null; this.readyState = 'pending'; this.onsuccess = null; this.onerror = null; }
}
class IDBOpenDBRequest extends IDBRequest { constructor() { super(); this.onupgradeneeded = null; this.onblocked = null; } }
function __idbLink(child, parent) { Object.defineProperty(child, 'parentNode', { value: parent, writable: true, configurable: true, enumerable: false }); }
class IDBTransaction extends EventTarget {
  constructor(db, names, mode) {
    super();
    this.db = db; this.mode = mode || 'readonly'; this._names = names; this.error = null; this.durability = 'default';
    this.oncomplete = this.onerror = this.onabort = null;
    this._q = []; this._pending = 0; this._done = false; this._sched = false;
    __idbLink(this, db);
    if (this.mode !== 'readonly') {
      var snap = {}, stores = db._meta.stores;
      var list = this.mode === 'versionchange' ? Object.keys(stores) : names;
      list.forEach(function (n) { var st = stores[n]; if (st) snap[n] = { recs: st.recs.slice(), cur: st.cur, idx: Object.assign({}, st.idx) }; });
      this._snap = snap; this._snapStores = Object.assign({}, stores); this._snapVer = db._meta.version;
    }
    var t = this; setTimeout(function () { t._finish(); }, 0);
  }
  get objectStoreNames() { return __strList(this.mode === 'versionchange' ? Object.keys(this.db._meta.stores) : this._names); }
  objectStore(n) {
    if (this._done) throw new DOMException('A transacao ja terminou', 'InvalidStateError');
    if (this.mode !== 'versionchange' && this._names.indexOf(n) < 0) throw new DOMException("objectStore '" + n + "' nao faz parte desta transacao", 'NotFoundError');
    if (!this.db._meta.stores[n]) throw new DOMException("objectStore '" + n + "' nao existe", 'NotFoundError');
    return new IDBObjectStore(this, n);
  }
  _req(source, fn, req) {
    if (this._done) throw new DOMException('A transacao nao esta ativa', 'TransactionInactiveError');
    var r = req || new IDBRequest();
    if (!req) { r.source = source; r.transaction = this; __idbLink(r, this); }
    r.readyState = 'pending';
    this._q.push([r, fn]); this._pending++;
    if (!this._sched) { this._sched = true; var t = this; Promise.resolve().then(function () { t._run(); }); }
    return r;
  }
  _run() {
    this._sched = false;
    while (this._q.length && !this._done) {
      var it = this._q.shift(), r = it[0];
      try { r.result = it[1](); r.error = null; r.readyState = 'done'; this._pending--; r.dispatchEvent(new Event('success')); }
      catch (e) {
        this._pending--;
        r.readyState = 'done'; r.result = undefined;
        r.error = e instanceof DOMException ? e : new DOMException(e && e.message || String(e), 'UnknownError');
        var ev = new Event('error', { bubbles: true, cancelable: true });
        r.dispatchEvent(ev);
        if (!ev.defaultPrevented && !this._done) { this._abort(r.error); return; }
      }
    }
    var t = this; setTimeout(function () { t._finish(); }, 0);
  }
  _finish() {
    if (this._done || this._q.length || this._pending) return;
    this._done = true;
    if (this.mode !== 'readonly') __idbSave();
    this.dispatchEvent(new Event('complete'));
  }
  _abort(err) {
    if (this._done) return;
    this._done = true; this.error = err || null;
    var meta = this.db._meta;
    if (this._snap) {
      if (this.mode === 'versionchange') { meta.stores = this._snapStores; meta.version = this._snapVer; }
      for (var n in this._snap) { var st = meta.stores[n]; if (st) { st.recs = this._snap[n].recs; st.cur = this._snap[n].cur; st.idx = this._snap[n].idx; } }
    }
    var q = this._q; this._q = []; this._pending = 0;
    q.forEach(function (it) { it[0].readyState = 'done'; it[0].error = new DOMException('transacao abortada', 'AbortError'); it[0].dispatchEvent(new Event('error', { bubbles: true, cancelable: true })); });
    this.dispatchEvent(new Event('abort', { bubbles: true }));
  }
  abort() { if (this._done) throw new DOMException('A transacao ja terminou', 'InvalidStateError'); this._abort(null); }
  commit() { var t = this; setTimeout(function () { t._finish(); }, 0); }
}
function __idbEntries(st, idx) {
  if (!idx) return st.recs.map(function (r) { return [r[0], r[0], r[1]]; });
  var out = [];
  st.recs.forEach(function (r) {
    var ik = __kpGet(r[1], idx.keyPath);
    if (ik === undefined) return;
    if (idx.multiEntry && Array.isArray(ik)) { var seen = []; ik.forEach(function (k) { if (__idbValid(k) && !seen.some(function (s) { return __idbCmp(s, k) === 0; })) { seen.push(k); out.push([k, r[0], r[1]]); } }); }
    else if (__idbValid(ik)) out.push([ik, r[0], r[1]]);
  });
  out.sort(function (a, b) { return __idbCmp(a[0], b[0]) || __idbCmp(a[1], b[1]); });
  return out;
}
function __idbSelect(st, idx, q, count) {
  var range = __idbRange(q), all = __idbEntries(st, idx), out = [];
  count = count === undefined || count === 0 ? Infinity : count >>> 0;
  for (var i = 0; i < all.length && out.length < count; i++) if (!range || range.includes(all[i][0])) out.push(all[i]);
  return out;
}
class IDBCursor {
  constructor(src, dir, req, step) { this.source = src; this.direction = dir; this.request = req; this.key = undefined; this.primaryKey = undefined; this._step = step; this._got = true; }
  continue(key) { if (!this._got) throw new DOMException('O cursor ja esta avancando', 'InvalidStateError'); this._got = false; this._step(key, 1); }
  continuePrimaryKey(key, pk) { this.continue(key); }
  advance(n) { if (!(n > 0)) throw new TypeError('advance: contagem deve ser > 0'); this._got = false; this._step(undefined, n >>> 0); }
  update(v) { var s = this._store(); return s.keyPath !== null ? s.put(v) : s.put(v, this.primaryKey); }
  delete() { return this._store().delete(this.primaryKey); }
  _store() { return this.source instanceof IDBIndex ? this.source.objectStore : this.source; }
}
class IDBCursorWithValue extends IDBCursor { constructor(a, b, c, d) { super(a, b, c, d); this.value = undefined; } }
function __idbCursor(src, tx, st, idx, q, dir, keyOnly) {
  dir = dir || 'next';
  var range = __idbRange(q), list = null, pos = -1, rev = dir === 'prev' || dir === 'prevunique', uniq = /unique/.test(dir);
  var req = new IDBRequest(); req.source = src; req.transaction = tx; __idbLink(req, tx);
  var cur = keyOnly ? new IDBCursor(src, dir, req, step) : new IDBCursorWithValue(src, dir, req, step);
  function find(target, n) {
    if (!list) { list = __idbEntries(st, idx).filter(function (e) { return !range || range.includes(e[0]); }); if (rev) list.reverse(); }
    while (n-- > 0) {
      var last = pos >= 0 && pos < list.length ? list[pos][0] : undefined;
      pos++;
      while (pos < list.length) {
        var k = list[pos][0];
        if (uniq && last !== undefined && __idbCmp(k, last) === 0) { pos++; continue; }
        if (target !== undefined && (rev ? __idbCmp(k, target) > 0 : __idbCmp(k, target) < 0)) { pos++; continue; }
        break;
      }
    }
    if (pos >= list.length) return null;
    var e = list[pos];
    cur.key = __sclone(e[0], new Map()); cur.primaryKey = __sclone(e[1], new Map()); if (!keyOnly) cur.value = __sclone(e[2], new Map()); cur._got = true;
    return cur;
  }
  function step(target, n) { tx._req(src, function () { return find(target, n); }, req); }
  tx._req(src, function () { return find(undefined, 1); }, req);
  return req;
}
class IDBIndex {
  constructor(store, name) { this.objectStore = store; this._n = name; }
  get _def() { var d = this.objectStore._st().idx[this._n]; if (!d) throw new DOMException("indice '" + this._n + "' nao existe", 'NotFoundError'); return d; }
  get name() { return this._n; }
  get keyPath() { return this._def.keyPath; }
  get unique() { return !!this._def.unique; }
  get multiEntry() { return !!this._def.multiEntry; }
  _sel(q, c) { return __idbSelect(this.objectStore._st(), this._def, q, c); }
  get(q) { var s = this; return this.objectStore._tx._req(this, function () { var r = s._sel(q, 1)[0]; return r ? __sclone(r[2], new Map()) : undefined; }); }
  getKey(q) { var s = this; return this.objectStore._tx._req(this, function () { var r = s._sel(q, 1)[0]; return r ? __sclone(r[1], new Map()) : undefined; }); }
  getAll(q, c) { var s = this; return this.objectStore._tx._req(this, function () { return s._sel(q, c).map(function (r) { return __sclone(r[2], new Map()); }); }); }
  getAllKeys(q, c) { var s = this; return this.objectStore._tx._req(this, function () { return s._sel(q, c).map(function (r) { return __sclone(r[1], new Map()); }); }); }
  count(q) { var s = this; return this.objectStore._tx._req(this, function () { return s._sel(q).length; }); }
  openCursor(q, d) { return __idbCursor(this, this.objectStore._tx, this.objectStore._st(), this._def, q, d, false); }
  openKeyCursor(q, d) { return __idbCursor(this, this.objectStore._tx, this.objectStore._st(), this._def, q, d, true); }
}
class IDBObjectStore {
  constructor(tx, name) { this._tx = tx; this._n = name; }
  get transaction() { return this._tx; }
  get name() { return this._n; }
  _st() { var st = this._tx.db._meta.stores[this._n]; if (!st) throw new DOMException("objectStore '" + this._n + "' foi removido", 'InvalidStateError'); return st; }
  get keyPath() { return this._st().keyPath; }
  get autoIncrement() { return !!this._st().autoInc; }
  get indexNames() { return __strList(Object.keys(this._st().idx)); }
  _ro() { if (this._tx.mode === 'readonly') throw new DOMException('A transacao e somente leitura', 'ReadOnlyError'); }
  _put(value, key, noOver) {
    this._ro();
    var st = this._st(), v = __sclone(value, new Map()), k;
    if (st.keyPath !== null && st.keyPath !== undefined) {
      if (key !== undefined) throw new DOMException('O objectStore usa keyPath; nao passe a chave separada', 'DataError');
      k = __kpGet(v, st.keyPath);
      if (k === undefined) { if (!st.autoInc) throw new DOMException('O objeto nao tem a chave (keyPath ' + st.keyPath + ')', 'DataError'); k = st.cur++; __kpSet(v, st.keyPath, k); }
    } else {
      k = key;
      if (k === undefined) { if (!st.autoInc) throw new DOMException('Este objectStore precisa de uma chave', 'DataError'); k = st.cur++; }
    }
    if (!__idbValid(k)) throw new DOMException('A chave fornecida nao e valida', 'DataError');
    k = __sclone(k, new Map());
    return this._tx._req(this, function () {
      if (typeof k === 'number' && st.autoInc && k >= st.cur) st.cur = Math.floor(k) + 1;
      var f = __idbFind(st.recs, k);
      if (f.found && noOver) throw new DOMException('Ja existe um registro com essa chave', 'ConstraintError');
      for (var n in st.idx) {
        var d = st.idx[n]; if (!d.unique) continue;
        var ik = __kpGet(v, d.keyPath); if (ik === undefined || !__idbValid(ik)) continue;
        for (var i = 0; i < st.recs.length; i++) { if (__idbCmp(st.recs[i][0], k) === 0) continue; var o = __kpGet(st.recs[i][1], d.keyPath); if (o !== undefined && __idbValid(o) && __idbCmp(o, ik) === 0) throw new DOMException("O indice unico '" + n + "' ja tem esse valor", 'ConstraintError'); }
      }
      if (f.found) st.recs[f.i][1] = v; else st.recs.splice(f.i, 0, [k, v]);
      return __sclone(k, new Map());
    });
  }
  put(v, k) { return this._put(v, k, false); }
  add(v, k) { return this._put(v, k, true); }
  get(q) { var st = this._st(); if (q === undefined) throw new DOMException('get: chave obrigatoria', 'DataError'); return this._tx._req(this, function () { var r = __idbSelect(st, null, q, 1)[0]; return r ? __sclone(r[2], new Map()) : undefined; }); }
  getKey(q) { var st = this._st(); return this._tx._req(this, function () { var r = __idbSelect(st, null, q, 1)[0]; return r ? __sclone(r[0], new Map()) : undefined; }); }
  getAll(q, c) { var st = this._st(); return this._tx._req(this, function () { return __idbSelect(st, null, q, c).map(function (r) { return __sclone(r[2], new Map()); }); }); }
  getAllKeys(q, c) { var st = this._st(); return this._tx._req(this, function () { return __idbSelect(st, null, q, c).map(function (r) { return __sclone(r[0], new Map()); }); }); }
  count(q) { var st = this._st(); return this._tx._req(this, function () { return __idbSelect(st, null, q).length; }); }
  delete(q) { this._ro(); var st = this._st(), range = __idbRange(q); if (!range) throw new DOMException('delete: chave obrigatoria', 'DataError'); return this._tx._req(this, function () { st.recs = st.recs.filter(function (r) { return !range.includes(r[0]); }); return undefined; }); }
  clear() { this._ro(); var st = this._st(); return this._tx._req(this, function () { st.recs = []; return undefined; }); }
  openCursor(q, d) { return __idbCursor(this, this._tx, this._st(), null, q, d, false); }
  openKeyCursor(q, d) { return __idbCursor(this, this._tx, this._st(), null, q, d, true); }
  createIndex(name, keyPath, opt) {
    if (this._tx.mode !== 'versionchange') throw new DOMException('createIndex so pode ser chamado em onupgradeneeded', 'InvalidStateError');
    var st = this._st(); if (st.idx[name]) throw new DOMException("O indice '" + name + "' ja existe", 'ConstraintError');
    st.idx[name] = { keyPath: keyPath, unique: !!(opt && opt.unique), multiEntry: !!(opt && opt.multiEntry) };
    return new IDBIndex(this, name);
  }
  deleteIndex(name) { if (this._tx.mode !== 'versionchange') throw new DOMException('deleteIndex so pode ser chamado em onupgradeneeded', 'InvalidStateError'); delete this._st().idx[name]; }
  index(name) { if (!this._st().idx[name]) throw new DOMException("indice '" + name + "' nao existe", 'NotFoundError'); return new IDBIndex(this, name); }
}
class IDBDatabase extends EventTarget {
  constructor(name, meta) { super(); this.name = name; this._meta = meta; this._vtx = null; this._closed = false; this.onversionchange = this.onclose = this.onabort = this.onerror = null; }
  get version() { return this._meta.version; }
  get objectStoreNames() { return __strList(Object.keys(this._meta.stores)); }
  createObjectStore(name, opt) {
    if (!this._vtx || this._vtx._done) throw new DOMException('createObjectStore so pode ser chamado em onupgradeneeded', 'InvalidStateError');
    name = String(name);
    if (this._meta.stores[name]) throw new DOMException("O objectStore '" + name + "' ja existe", 'ConstraintError');
    var kp = opt && opt.keyPath !== undefined ? opt.keyPath : null, ai = !!(opt && opt.autoIncrement);
    if (ai && (kp === '' || Array.isArray(kp))) throw new DOMException('autoIncrement nao combina com esse keyPath', 'InvalidAccessError');
    this._meta.stores[name] = { keyPath: kp, autoInc: ai, cur: 1, recs: [], idx: {} };
    return new IDBObjectStore(this._vtx, name);
  }
  deleteObjectStore(name) { if (!this._vtx || this._vtx._done) throw new DOMException('deleteObjectStore so pode ser chamado em onupgradeneeded', 'InvalidStateError'); if (!this._meta.stores[name]) throw new DOMException("objectStore '" + name + "' nao existe", 'NotFoundError'); delete this._meta.stores[name]; }
  transaction(names, mode, opt) {
    if (this._closed) throw new DOMException('O banco esta fechado', 'InvalidStateError');
    if (this._vtx && !this._vtx._done) throw new DOMException('Ha uma atualizacao de versao em andamento', 'InvalidStateError');
    names = typeof names === 'string' ? [names] : Array.from(names);
    if (!names.length) throw new DOMException('Lista de objectStores vazia', 'InvalidAccessError');
    var self = this;
    names.forEach(function (n) { if (!self._meta.stores[n]) throw new DOMException("objectStore '" + n + "' nao existe", 'NotFoundError'); });
    mode = mode || 'readonly';
    if (mode !== 'readonly' && mode !== 'readwrite') throw new TypeError('modo de transacao invalido: ' + mode);
    var t = new IDBTransaction(this, names, mode); if (opt && opt.durability) t.durability = opt.durability;
    return t;
  }
  close() { this._closed = true; }
}
var indexedDB = {
  open: function (name, version) {
    name = String(name);
    if (version !== undefined) { version = Number(version); if (!(version >= 1) || version !== Math.floor(version)) throw new TypeError('indexedDB.open: versao invalida'); }
    var r = new IDBOpenDBRequest(), data = __idbLoad();
    setTimeout(function () {
      var meta = data[name], old = meta ? meta.version : 0;
      var ver = version === undefined ? (old || 1) : version;
      if (ver < old) { r.readyState = 'done'; r.error = new DOMException('A versao pedida (' + ver + ') e menor que a existente (' + old + ')', 'VersionError'); r.dispatchEvent(new Event('error', { cancelable: true })); return; }
      if (!meta) meta = data[name] = { version: 0, stores: {} };
      var db = new IDBDatabase(name, meta);
      r.result = db; r.readyState = 'done';
      if (ver > old) {
        var tx = new IDBTransaction(db, [], 'versionchange');
        meta.version = ver; db._vtx = tx; r.transaction = tx;
        tx.addEventListener('complete', function () { db._vtx = null; r.transaction = null; __idbSave(); r.dispatchEvent(new Event('success')); });
        tx.addEventListener('abort', function () { db._vtx = null; r.transaction = null; if (old === 0) delete data[name]; r.result = undefined; r.error = tx.error || new DOMException('atualizacao abortada', 'AbortError'); r.dispatchEvent(new Event('error', { cancelable: true })); });
        r.dispatchEvent(new IDBVersionChangeEvent('upgradeneeded', { oldVersion: old, newVersion: ver }));
      } else r.dispatchEvent(new Event('success'));
    }, 0);
    return r;
  },
  deleteDatabase: function (name) {
    var r = new IDBOpenDBRequest(), data = __idbLoad();
    setTimeout(function () { var old = data[name] ? data[name].version : 0; delete data[name]; __idbSave(); r.readyState = 'done'; r.result = undefined; r.dispatchEvent(new IDBVersionChangeEvent('success', { oldVersion: old, newVersion: null })); }, 0);
    return r;
  },
  databases: function () { var d = __idbLoad(); return Promise.resolve(Object.keys(d).map(function (n) { return { name: n, version: d[n].version }; })); },
  cmp: function (a, b) { return __idbCmp(a, b); }
};
G.indexedDB = indexedDB;
G.IDBFactory = function IDBFactory() {}; G.IDBFactory.prototype = indexedDB;
G.IDBKeyRange = IDBKeyRange; G.IDBRequest = IDBRequest; G.IDBOpenDBRequest = IDBOpenDBRequest; G.IDBTransaction = IDBTransaction;
G.IDBDatabase = IDBDatabase; G.IDBObjectStore = IDBObjectStore; G.IDBIndex = IDBIndex; G.IDBCursor = IDBCursor; G.IDBCursorWithValue = IDBCursorWithValue;
/*@fimchunk*/
__lazyDef('indexeddb', [[G,'indexedDB'],[G,'IDBFactory'],[G,'IDBDatabase'],[G,'IDBTransaction'],[G,'IDBObjectStore'],[G,'IDBIndex'],[G,'IDBCursor'],[G,'IDBCursorWithValue'],[G,'IDBKeyRange'],[G,'IDBRequest'],[G,'IDBOpenDBRequest']]);

/*@chunk cacheapi*/
/* ---------- Cache API (memoria; util para jogos que usam caches.open) ---------- */
class Cache {
  constructor() { this._m = []; }
  _key(r) { return typeof r === 'string' ? __absURL(r) : (r instanceof URL ? r.href : r.url); }
  match(r, o) { var k = this._key(r); var e = this._m.find(function (x) { return x[0] === k || (o && o.ignoreSearch && x[0].split('?')[0] === k.split('?')[0]); }); return Promise.resolve(e ? e[1].clone() : undefined); }
  matchAll(r) { var k = r === undefined ? null : this._key(r); return Promise.resolve(this._m.filter(function (x) { return k === null || x[0] === k; }).map(function (x) { return x[1].clone(); })); }
  put(r, res) { var k = this._key(r), self = this; return res.arrayBuffer().then(function (ab) { var c = new Response(ab, { status: res.status, statusText: res.statusText, headers: res.headers }); c.url = k; self._m = self._m.filter(function (x) { return x[0] !== k; }); self._m.push([k, c]); }); }
  add(r) { var self = this; return fetch(r).then(function (res) { if (!res.ok) throw new TypeError('Cache.add: resposta ' + res.status); return self.put(r, res); }); }
  addAll(list) { var self = this; return Promise.all(Array.from(list).map(function (r) { return self.add(r); })).then(function () {}); }
  delete(r) { var k = this._key(r), n = this._m.length; this._m = this._m.filter(function (x) { return x[0] !== k; }); return Promise.resolve(this._m.length !== n); }
  keys() { return Promise.resolve(this._m.map(function (x) { return new Request(x[0]); })); }
}
var __caches = {};
G.Cache = Cache;
G.caches = {
  open: function (n) { return Promise.resolve(__caches[n] || (__caches[n] = new Cache())); },
  has: function (n) { return Promise.resolve(!!__caches[n]); },
  delete: function (n) { var h = !!__caches[n]; delete __caches[n]; return Promise.resolve(h); },
  keys: function () { return Promise.resolve(Object.keys(__caches)); },
  match: function (r, o) { var ks = Object.keys(__caches); return ks.reduce(function (p, k) { return p.then(function (v) { return v || __caches[k].match(r, o); }); }, Promise.resolve(undefined)); }
};
G.CacheStorage = function CacheStorage() {};
/*@fimchunk*/
__lazyDef('cacheapi', [[G,'caches'],[G,'Cache'],[G,'CacheStorage']]);

/*@chunk subtle*/
/* ---------- crypto.subtle (digest SHA-1/256/384/512, HMAC) e randomUUID ---------- */
function __sha1(u) {
  var l = u.length, nb = ((l + 8) >> 6) + 1, w = new Int32Array(nb * 16), i;
  for (i = 0; i < l; i++) w[i >> 2] |= u[i] << (24 - (i & 3) * 8);
  w[l >> 2] |= 0x80 << (24 - (l & 3) * 8); w[nb * 16 - 1] = l * 8; w[nb * 16 - 2] = Math.floor(l / 0x20000000);
  var h0 = 0x67452301, h1 = 0xEFCDAB89 | 0, h2 = 0x98BADCFE | 0, h3 = 0x10325476, h4 = 0xC3D2E1F0 | 0, W = new Int32Array(80);
  for (var b = 0; b < nb * 16; b += 16) {
    for (i = 0; i < 16; i++) W[i] = w[b + i];
    for (i = 16; i < 80; i++) { var x = W[i - 3] ^ W[i - 8] ^ W[i - 14] ^ W[i - 16]; W[i] = (x << 1) | (x >>> 31); }
    var a = h0, bb = h1, c = h2, d = h3, e = h4;
    for (i = 0; i < 80; i++) {
      var f, k;
      if (i < 20) { f = (bb & c) | (~bb & d); k = 0x5A827999; } else if (i < 40) { f = bb ^ c ^ d; k = 0x6ED9EBA1; } else if (i < 60) { f = (bb & c) | (bb & d) | (c & d); k = 0x8F1BBCDC | 0; } else { f = bb ^ c ^ d; k = 0xCA62C1D6 | 0; }
      var t = (((a << 5) | (a >>> 27)) + f + e + k + W[i]) | 0; e = d; d = c; c = (bb << 30) | (bb >>> 2); bb = a; a = t;
    }
    h0 = (h0 + a) | 0; h1 = (h1 + bb) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0; h4 = (h4 + e) | 0;
  }
  var o = new Uint8Array(20), hs = [h0, h1, h2, h3, h4];
  for (i = 0; i < 20; i++) o[i] = (hs[i >> 2] >>> (24 - (i & 3) * 8)) & 255;
  return o;
}
var __K256 = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
function __sha256(u) {
  var l = u.length, nb = ((l + 8) >> 6) + 1, w = new Int32Array(nb * 16), i;
  for (i = 0; i < l; i++) w[i >> 2] |= u[i] << (24 - (i & 3) * 8);
  w[l >> 2] |= 0x80 << (24 - (l & 3) * 8); w[nb * 16 - 1] = l * 8; w[nb * 16 - 2] = Math.floor(l / 0x20000000);
  var H = new Int32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]), W = new Int32Array(64);
  for (var b = 0; b < nb * 16; b += 16) {
    for (i = 0; i < 16; i++) W[i] = w[b + i];
    for (i = 16; i < 64; i++) { var x = W[i - 15], y = W[i - 2]; var s0 = ((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3); var s1 = ((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10); W[i] = (W[i - 16] + s0 + W[i - 7] + s1) | 0; }
    var a = H[0], bb = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
    for (i = 0; i < 64; i++) {
      var S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7)), ch = (e & f) ^ (~e & g);
      var t1 = (h + S1 + ch + __K256[i] + W[i]) | 0;
      var S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10)), mj = (a & bb) ^ (a & c) ^ (bb & c);
      var t2 = (S0 + mj) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = bb; bb = a; a = (t1 + t2) | 0;
    }
    H[0] += a; H[1] += bb; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
  }
  var o = new Uint8Array(32);
  for (i = 0; i < 32; i++) o[i] = (H[i >> 2] >>> (24 - (i & 3) * 8)) & 255;
  return o;
}
function __sha512(u, is384) {
  var M = BigInt.asUintN, B = BigInt, m64 = function (x) { return M(64, x); };
  var K = '428a2f98d728ae22 7137449123ef65cd b5c0fbcfec4d3b2f e9b5dba58189dbbc 3956c25bf348b538 59f111f1b605d019 923f82a4af194f9b ab1c5ed5da6d8118 d807aa98a3030242 12835b0145706fbe 243185be4ee4b28c 550c7dc3d5ffb4e2 72be5d74f27b896f 80deb1fe3b1696b1 9bdc06a725c71235 c19bf174cf692694 e49b69c19ef14ad2 efbe4786384f25e3 0fc19dc68b8cd5b5 240ca1cc77ac9c65 2de92c6f592b0275 4a7484aa6ea6e483 5cb0a9dcbd41fbd4 76f988da831153b5 983e5152ee66dfab a831c66d2db43210 b00327c898fb213f bf597fc7beef0ee4 c6e00bf33da88fc2 d5a79147930aa725 06ca6351e003826f 142929670a0e6e70 27b70a8546d22ffc 2e1b21385c26c926 4d2c6dfc5ac42aed 53380d139d95b3df 650a73548baf63de 766a0abb3c77b2a8 81c2c92e47edaee6 92722c851482353b a2bfe8a14cf10364 a81a664bbc423001 c24b8b70d0f89791 c76c51a30654be30 d192e819d6ef5218 d69906245565a910 f40e35855771202a 106aa07032bbd1b8 19a4c116b8d2d0c8 1e376c085141ab53 2748774cdf8eeb99 34b0bcb5e19b48a8 391c0cb3c5c95a63 4ed8aa4ae3418acb 5b9cca4f7763e373 682e6ff3d6b2b8a3 748f82ee5defb2fc 78a5636f43172f60 84c87814a1f0ab72 8cc702081a6439ec 90befffa23631e28 a4506cebde82bde9 bef9a3f7b2c67915 c67178f2e372532b ca273eceea26619c d186b8c721c0c207 eada7dd6cde0eb1e f57d4f7fee6ed178 06f067aa72176fba 0a637dc5a2c898a6 113f9804bef90dae 1b710b35131c471b 28db77f523047d84 32caab7b40c72493 3c9ebe0a15c9bebc 431d67c49c100d4c 4cc5d4becb3e42b6 597f299cfc657e2a 5fcb6fab3ad6faec 6c44198c4a475817'.split(' ').map(function (h) { return B('0x' + h); });
  var H = (is384 ? 'cbbb9d5dc1059ed8 629a292a367cd507 9159015a3070dd17 152fecd8f70e5939 67332667ffc00b31 8eb44a8768581511 db0c2e0d64f98fa7 47b5481dbefa4fa4' : '6a09e667f3bcc908 bb67ae8584caa73b 3c6ef372fe94f82b a54ff53a5f1d36f1 510e527fade682d1 9b05688c2b3e6c1f 1f83d9abfb41bd6b 5be0cd19137e2179').split(' ').map(function (h) { return B('0x' + h); });
  var rot = function (x, n) { return m64((x >> B(n)) | (x << B(64 - n))); };
  var l = u.length, padLen = ((l + 17 + 127) >> 7) << 7, p = new Uint8Array(padLen);
  p.set(u); p[l] = 0x80; var bits = l * 8; for (var q = 0; q < 6; q++) p[padLen - 1 - q] = Math.floor(bits / Math.pow(256, q)) & 255;
  var W = new Array(80);
  for (var b = 0; b < padLen; b += 128) {
    for (var i = 0; i < 16; i++) { var v = 0n; for (var j = 0; j < 8; j++) v = (v << 8n) | B(p[b + i * 8 + j]); W[i] = v; }
    for (i = 16; i < 80; i++) { var s0 = rot(W[i - 15], 1) ^ rot(W[i - 15], 8) ^ (W[i - 15] >> 7n); var s1 = rot(W[i - 2], 19) ^ rot(W[i - 2], 61) ^ (W[i - 2] >> 6n); W[i] = m64(W[i - 16] + s0 + W[i - 7] + s1); }
    var a = H[0], bb = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
    for (i = 0; i < 80; i++) {
      var S1 = rot(e, 14) ^ rot(e, 18) ^ rot(e, 41), ch = (e & f) ^ (m64(~e) & g), t1 = m64(h + S1 + ch + K[i] + W[i]);
      var S0 = rot(a, 28) ^ rot(a, 34) ^ rot(a, 39), mj = (a & bb) ^ (a & c) ^ (bb & c), t2 = m64(S0 + mj);
      h = g; g = f; f = e; e = m64(d + t1); d = c; c = bb; bb = a; a = m64(t1 + t2);
    }
    H = [m64(H[0] + a), m64(H[1] + bb), m64(H[2] + c), m64(H[3] + d), m64(H[4] + e), m64(H[5] + f), m64(H[6] + g), m64(H[7] + h)];
  }
  var outLen = is384 ? 48 : 64, o = new Uint8Array(outLen);
  for (i = 0; i < outLen; i++) o[i] = Number((H[i >> 3] >> B(56 - (i & 7) * 8)) & 255n);
  return o;
}
function __hashFn(alg) {
  var n = String(typeof alg === 'object' && alg ? alg.name : alg).toUpperCase().replace(/^SHA(\d)/, 'SHA-$1');
  if (n === 'SHA-1') return { f: __sha1, block: 64 };
  if (n === 'SHA-256') return { f: __sha256, block: 64 };
  if (n === 'SHA-384') return { f: function (u) { return __sha512(u, true); }, block: 128 };
  if (n === 'SHA-512') return { f: function (u) { return __sha512(u, false); }, block: 128 };
  return null;
}
function __hmac(h, key, data) {
  if (key.length > h.block) key = h.f(key);
  var k = new Uint8Array(h.block); k.set(key);
  var ip = new Uint8Array(h.block + data.length), op = new Uint8Array(h.block + (h.block === 64 ? 32 : 64));
  for (var i = 0; i < h.block; i++) { ip[i] = k[i] ^ 0x36; op[i] = k[i] ^ 0x5c; }
  ip.set(data, h.block);
  var inner = h.f(ip), o2 = new Uint8Array(h.block + inner.length); o2.set(op.subarray(0, h.block)); o2.set(inner, h.block);
  return h.f(o2);
}
class CryptoKey { constructor(type, alg, ext, usages, raw) { this.type = type; this.algorithm = alg; this.extractable = !!ext; this.usages = Array.from(usages || []); Object.defineProperty(this, '_raw', { value: raw }); } }
G.CryptoKey = CryptoKey;
function __notSup(op) { return Promise.reject(new DOMException('crypto.subtle.' + op + ' nao e suportado no PS2', 'NotSupportedError')); }
G.crypto.subtle = {
  digest: function (alg, data) { var h = __hashFn(alg); if (!h) return Promise.reject(new DOMException('Algoritmo nao suportado: ' + (alg && alg.name || alg), 'NotSupportedError')); try { return Promise.resolve(__ab(h.f(__u8(data).slice()))); } catch (e) { return Promise.reject(e); } },
  importKey: function (fmt, keyData, alg, ext, usages) {
    var name = String(typeof alg === 'object' ? alg.name : alg).toUpperCase();
    if (fmt !== 'raw' || (name !== 'HMAC' && name !== 'PBKDF2')) return __notSup('importKey(' + fmt + ', ' + name + ')');
    return Promise.resolve(new CryptoKey('secret', { name: name, hash: alg.hash ? { name: String(alg.hash.name || alg.hash) } : undefined }, ext, usages, __u8(keyData).slice()));
  },
  exportKey: function (fmt, key) { if (fmt !== 'raw' || !key.extractable) return __notSup('exportKey'); return Promise.resolve(__ab(key._raw)); },
  generateKey: function (alg, ext, usages) {
    var name = String(alg && alg.name || alg).toUpperCase(); if (name !== 'HMAC') return __notSup('generateKey(' + name + ')');
    var h = __hashFn(alg.hash), raw = new Uint8Array(alg.length ? alg.length >> 3 : h.block); G.crypto.getRandomValues(raw);
    return Promise.resolve(new CryptoKey('secret', { name: 'HMAC', hash: { name: String(alg.hash.name || alg.hash) } }, ext, usages, raw));
  },
  sign: function (alg, key, data) { if (key.algorithm.name !== 'HMAC') return __notSup('sign'); var h = __hashFn(key.algorithm.hash); return Promise.resolve(__ab(__hmac(h, key._raw, __u8(data)))); },
  verify: function (alg, key, sig, data) { if (key.algorithm.name !== 'HMAC') return __notSup('verify'); var h = __hashFn(key.algorithm.hash), a = __hmac(h, key._raw, __u8(data)), b = __u8(sig); if (a.length !== b.length) return Promise.resolve(false); var d = 0; for (var i = 0; i < a.length; i++) d |= a[i] ^ b[i]; return Promise.resolve(d === 0); },
  deriveBits: function (alg, key, len) {
    if (String(alg.name).toUpperCase() !== 'PBKDF2') return __notSup('deriveBits');
    var h = __hashFn(alg.hash), salt = __u8(alg.salt), it = alg.iterations | 0, outLen = len >> 3, hl = h.block === 64 ? (h.f === __sha1 ? 20 : 32) : 64, out = new Uint8Array(outLen);
    for (var blk = 1, pos = 0; pos < outLen; blk++) {
      var s = new Uint8Array(salt.length + 4); s.set(salt); s[salt.length] = blk >>> 24; s[salt.length + 1] = (blk >>> 16) & 255; s[salt.length + 2] = (blk >>> 8) & 255; s[salt.length + 3] = blk & 255;
      var u = __hmac(h, key._raw, s), t = u.slice();
      for (var i = 1; i < it; i++) { u = __hmac(h, key._raw, u); for (var j = 0; j < t.length; j++) t[j] ^= u[j]; }
      out.set(t.subarray(0, Math.min(hl, outLen - pos)), pos); pos += hl;
    }
    return Promise.resolve(out.buffer);
  },
  encrypt: function () { return __notSup('encrypt'); }, decrypt: function () { return __notSup('decrypt'); },
  deriveKey: function () { return __notSup('deriveKey'); }, wrapKey: function () { return __notSup('wrapKey'); }, unwrapKey: function () { return __notSup('unwrapKey'); }
};
/*@fimchunk*/
__lazyDef('subtle', [[G.crypto,'subtle'],[G,'CryptoKey']]);

G.crypto.getRandomValues = function (a) {
  if (!ArrayBuffer.isView(a) || a instanceof Float32Array || a instanceof Float64Array) throw new DOMException('getRandomValues: tipo de array invalido', 'TypeMismatchError');
  if (a.byteLength > 65536) throw new DOMException('getRandomValues: mais de 65536 bytes', 'QuotaExceededError');
  var u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
  for (var i = 0; i < u.length; i++) u[i] = (Math.random() * 256) | 0;
  return a;
};
G.Crypto = function Crypto() {}; G.SubtleCrypto = function SubtleCrypto() {};

/* ---------- performance: mark/measure/getEntries + PerformanceObserver ---------- */
(function () {
  var P = G.performance, entries = [], observers = [];
  function PerformanceEntry(name, type, start, dur, detail) { this.name = name; this.entryType = type; this.startTime = start; this.duration = dur; if (detail !== undefined) this.detail = detail; }
  PerformanceEntry.prototype.toJSON = function () { return { name: this.name, entryType: this.entryType, startTime: this.startTime, duration: this.duration, detail: this.detail }; };
  G.PerformanceEntry = PerformanceEntry; G.PerformanceMark = PerformanceEntry; G.PerformanceMeasure = PerformanceEntry;
  function push(e) {
    entries.push(e); if (entries.length > 2000) entries.splice(0, 500);
    observers.forEach(function (o) { if (o._types.indexOf(e.entryType) >= 0) { o._buf.push(e); if (!o._t) o._t = setTimeout(function () { o._t = 0; var b = o._buf; o._buf = []; if (b.length) try { o._cb(new PerformanceObserverEntryList(b), o); } catch (er) { __reportError(er); } }, 0); } });
  }
  function PerformanceObserverEntryList(l) { this._l = l; }
  PerformanceObserverEntryList.prototype.getEntries = function () { return this._l.slice(); };
  PerformanceObserverEntryList.prototype.getEntriesByType = function (t) { return this._l.filter(function (e) { return e.entryType === t; }); };
  PerformanceObserverEntryList.prototype.getEntriesByName = function (n, t) { return this._l.filter(function (e) { return e.name === n && (!t || e.entryType === t); }); };
  function markTime(m) { if (m === undefined) return P.now(); if (typeof m === 'number') return m; for (var i = entries.length - 1; i >= 0; i--) if (entries[i].entryType === 'mark' && entries[i].name === m) return entries[i].startTime; if (m === 'navigationStart' || m === 'fetchStart') return 0; throw new DOMException("A marca '" + m + "' nao existe", 'SyntaxError'); }
  P.mark = function (name, opt) { var e = new PerformanceEntry(String(name), 'mark', opt && opt.startTime !== undefined ? opt.startTime : P.now(), 0, opt ? opt.detail : null); push(e); return e; };
  P.measure = function (name, a, b) {
    var s, e2, detail = null;
    if (a && typeof a === 'object') { detail = a.detail; s = a.start !== undefined ? markTime(a.start) : (a.duration !== undefined && a.end !== undefined ? markTime(a.end) - a.duration : 0); e2 = a.end !== undefined ? markTime(a.end) : (a.duration !== undefined ? s + a.duration : P.now()); }
    else { s = a === undefined ? 0 : markTime(a); e2 = b === undefined ? P.now() : markTime(b); }
    var e = new PerformanceEntry(String(name), 'measure', s, e2 - s, detail); push(e); return e;
  };
  P.getEntries = function () { return entries.slice(); };
  P.getEntriesByType = function (t) { return entries.filter(function (e) { return e.entryType === t; }); };
  P.getEntriesByName = function (n, t) { return entries.filter(function (e) { return e.name === n && (!t || e.entryType === t); }); };
  P.clearMarks = function (n) { entries = entries.filter(function (e) { return !(e.entryType === 'mark' && (n === undefined || e.name === n)); }); };
  P.clearMeasures = function (n) { entries = entries.filter(function (e) { return !(e.entryType === 'measure' && (n === undefined || e.name === n)); }); };
  P.clearResourceTimings = function () {}; P.setResourceTimingBufferSize = function () {};
  P.toJSON = function () { return { timeOrigin: P.timeOrigin }; };
  P.timing = { navigationStart: P.timeOrigin, fetchStart: P.timeOrigin, domLoading: P.timeOrigin, domInteractive: P.timeOrigin, domContentLoadedEventStart: P.timeOrigin, domComplete: P.timeOrigin, loadEventStart: P.timeOrigin, loadEventEnd: P.timeOrigin };
  P.navigation = { type: 0, redirectCount: 0 };
  P.eventCounts = new Map();
  P.addEventListener = P.removeEventListener = function () {};
  Object.defineProperty(P, 'memory', { get: function () { var m = N.mem ? N.mem(true) : null; var used = Array.isArray(m) ? m[0] : (typeof m === 'number' ? m : 0); return { usedJSHeapSize: used, totalJSHeapSize: used, jsHeapSizeLimit: 24 * 1024 * 1024 }; }, configurable: true });
  P.measureUserAgentSpecificMemory = function () { return Promise.resolve({ bytes: P.memory.usedJSHeapSize, breakdown: [] }); };
  function PerformanceObserver(cb) { this._cb = cb; this._types = []; this._buf = []; this._t = 0; }
  PerformanceObserver.prototype.observe = function (o) { o = o || {}; var t = o.entryTypes || (o.type ? [o.type] : []); var self = this; t.forEach(function (x) { if (self._types.indexOf(x) < 0) self._types.push(x); }); if (observers.indexOf(this) < 0) observers.push(this); if (o.buffered) entries.forEach(function (e) { if (self._types.indexOf(e.entryType) >= 0) self._buf.push(e); }); };
  PerformanceObserver.prototype.disconnect = function () { var i = observers.indexOf(this); if (i >= 0) observers.splice(i, 1); };
  PerformanceObserver.prototype.takeRecords = function () { var b = this._buf; this._buf = []; return b; };
  PerformanceObserver.supportedEntryTypes = ['mark', 'measure'];
  G.PerformanceObserver = PerformanceObserver; G.PerformanceObserverEntryList = PerformanceObserverEntryList;
  G.Performance = function Performance() {};
})();

/* ---------- navigator: APIs que faltavam ---------- */
(function () {
  var nav = G.navigator, clip = '';
  function evt(o) { o.addEventListener = o.removeEventListener = function () {}; o.dispatchEvent = function () { return true; }; return o; }
  nav.clipboard = evt({
    writeText: function (t) { clip = String(t); return Promise.resolve(); },
    readText: function () { return Promise.resolve(clip); },
    write: function (items) { return Promise.resolve(); },
    read: function () { return Promise.resolve([]); }
  });
  G.ClipboardItem = function ClipboardItem(d) { this.types = Object.keys(d || {}); this._d = d; this.getType = function (t) { return Promise.resolve(d[t]); }; };
  G.ClipboardItem.supports = function () { return true; };
  nav.storage = { estimate: function () { var u = 0; try { u = JSON.stringify(__lsData).length; } catch (e) {} return Promise.resolve({ usage: u, quota: 8 * 1024 * 1024, usageDetails: {} }); }, persist: function () { return Promise.resolve(true); }, persisted: function () { return Promise.resolve(true); }, getDirectory: function () { return Promise.reject(new DOMException('Sistema de arquivos privado nao existe no PS2', 'NotSupportedError')); } };
  var granted = { 'gamepad': 1, 'persistent-storage': 1, 'clipboard-read': 1, 'clipboard-write': 1, 'storage-access': 1, 'screen-wake-lock': 1, 'fullscreen': 1, 'pointer-lock': 1, 'keyboard-lock': 1 };
  nav.permissions = { query: function (d) { var n = d && d.name; return Promise.resolve(evt({ name: n, state: granted[n] ? 'granted' : 'denied', onchange: null })); } };
  nav.wakeLock = { request: function (type) { var s = evt({ type: type || 'screen', released: false, onrelease: null, release: function () { s.released = true; return Promise.resolve(); } }); return Promise.resolve(s); } };
  nav.getBattery = function () { return Promise.resolve(evt({ charging: true, chargingTime: 0, dischargingTime: Infinity, level: 1, onchargingchange: null, onlevelchange: null })); };
  nav.keyboard = { lock: function () { return Promise.resolve(); }, unlock: function () {}, getLayoutMap: function () { var m = new Map(); 'abcdefghijklmnopqrstuvwxyz'.split('').forEach(function (c) { m.set('Key' + c.toUpperCase(), c); }); for (var i = 0; i < 10; i++) m.set('Digit' + i, String(i)); return Promise.resolve(m); } };
  nav.mediaDevices = evt({ enumerateDevices: function () { return Promise.resolve([]); }, getUserMedia: function () { return Promise.reject(new DOMException('Sem camera/microfone no PS2', 'NotFoundError')); }, getDisplayMedia: function () { return Promise.reject(new DOMException('Captura de tela indisponivel no PS2', 'NotAllowedError')); }, getSupportedConstraints: function () { return {}; }, ondevicechange: null });
  var reg = evt({ scope: '/', active: null, installing: null, waiting: null, navigationPreload: { enable: function () { return Promise.resolve(); } }, update: function () { return Promise.resolve(); }, unregister: function () { return Promise.resolve(true); }, showNotification: function () { return Promise.resolve(); }, getNotifications: function () { return Promise.resolve([]); } });
  nav.serviceWorker = evt({ controller: null, ready: Promise.resolve(reg), register: function (u) { N.log('[html2ps2] serviceWorker.register(' + u + ') ignorado: o jogo ja roda offline no PS2'); return Promise.resolve(reg); }, getRegistration: function () { return Promise.resolve(undefined); }, getRegistrations: function () { return Promise.resolve([]); }, startMessages: function () {}, oncontrollerchange: null, onmessage: null });
  nav.connection = evt({ effectiveType: '4g', type: 'none', downlink: 0, rtt: 0, saveData: false, onchange: null });
  nav.userActivation = { isActive: true, hasBeenActive: true };
  nav.deviceMemory = 0.25; nav.pdfViewerEnabled = false; nav.webdriver = false; nav.doNotTrack = null;
  nav.javaEnabled = function () { return false; };
  nav.sendBeacon = function () { return false; };
  nav.share = function () { return Promise.reject(new DOMException('Compartilhar indisponivel no PS2', 'NotAllowedError')); };
  nav.canShare = function () { return false; };
  nav.registerProtocolHandler = nav.unregisterProtocolHandler = function () {};
  nav.setAppBadge = nav.clearAppBadge = function () { return Promise.resolve(); };
  nav.mediaSession = { metadata: null, playbackState: 'none', setActionHandler: function () {}, setPositionState: function () {} };
  G.MediaMetadata = function MediaMetadata(o) { Object.assign(this, { title: '', artist: '', album: '', artwork: [] }, o || {}); };
  nav.userAgentData = { brands: [{ brand: 'HTML2PS2', version: '2' }], mobile: false, platform: 'PS2', getHighEntropyValues: function () { return Promise.resolve({ brands: this.brands, mobile: false, platform: 'PS2', architecture: 'mips', bitness: '64', model: 'SCPH', platformVersion: '2', uaFullVersion: '2.1' }); }, toJSON: function () { return { brands: this.brands, mobile: false, platform: 'PS2' }; } };
  /* Web Locks: executa os pedidos em fila por nome */
  var locks = {};
  nav.locks = {
    request: function (name, opt, cb) {
      if (typeof opt === 'function') { cb = opt; opt = {}; }
      var q = locks[name] || (locks[name] = Promise.resolve());
      var p = q.then(function () { return cb({ name: name, mode: (opt && opt.mode) || 'exclusive' }); });
      locks[name] = p.catch(function () {});
      return p;
    },
    query: function () { return Promise.resolve({ held: [], pending: [] }); }
  };
  if (!nav.vibrate) nav.vibrate = function () { return false; };
})();

/*@chunk notification*/
/* ---------- Notification (sem notificacoes do sistema no PS2: mostra um aviso na tela) ---------- */
class Notification extends EventTarget {
  constructor(title, opt) {
    super(); opt = opt || {};
    this.title = String(title); this.body = opt.body || ''; this.icon = opt.icon || ''; this.tag = opt.tag || ''; this.data = opt.data === undefined ? null : opt.data; this.silent = !!opt.silent;
    this.onclick = this.onshow = this.onclose = this.onerror = null;
    var self = this;
    if (Notification.permission === 'granted') { __showToast(this.title + (this.body ? ': ' + this.body : '')); setTimeout(function () { self.dispatchEvent(new Event('show')); }, 0); }
    else setTimeout(function () { self.dispatchEvent(new Event('error')); }, 0);
  }
  close() { this.dispatchEvent(new Event('close')); }
  static requestPermission(cb) { Notification.permission = 'granted'; if (cb) cb('granted'); return Promise.resolve('granted'); }
}
Notification.permission = 'default'; Notification.maxActions = 0;
G.Notification = Notification;
/*@fimchunk*/
__lazyDef('notification', [[G,'Notification']]);

/*@chunk speech*/
/* ---------- speechSynthesis (sem voz no PS2: dispara os eventos com o tempo estimado) ---------- */
class SpeechSynthesisUtterance extends EventTarget {
  constructor(text) { super(); this.text = text === undefined ? '' : String(text); this.lang = 'pt-BR'; this.voice = null; this.volume = 1; this.rate = 1; this.pitch = 1; this.onstart = this.onend = this.onerror = this.onpause = this.onresume = this.onboundary = this.onmark = null; }
}
G.SpeechSynthesisUtterance = SpeechSynthesisUtterance;
G.SpeechSynthesisVoice = function SpeechSynthesisVoice() {};
G.speechSynthesis = (function () {
  var q = [], cur = null, timer = 0, ss = Object.create(EventTarget.prototype);
  function next() {
    cur = q.shift() || null; ss.speaking = !!cur; ss.pending = q.length > 0;
    if (!cur) return;
    var u = cur; u.dispatchEvent(new SpeechSynthesisEvent('start', { utterance: u }));
    if (u.text) N.log('[fala] ' + u.text);
    var ms = Math.max(300, u.text.length * 65 / (u.rate || 1));
    timer = setTimeout(function () { timer = 0; u.dispatchEvent(new SpeechSynthesisEvent('end', { utterance: u, elapsedTime: ms / 1000 })); next(); }, ms);
  }
  ss.speaking = false; ss.pending = false; ss.paused = false; ss.onvoiceschanged = null;
  ss.speak = function (u) { q.push(u); ss.pending = true; if (!cur) next(); };
  ss.cancel = function () { q = []; if (timer) { clearTimeout(timer); timer = 0; } if (cur) { var u = cur; cur = null; u.dispatchEvent(new SpeechSynthesisErrorEvent('error', { utterance: u, error: 'canceled' })); } ss.speaking = false; ss.pending = false; };
  ss.pause = function () { ss.paused = true; }; ss.resume = function () { ss.paused = false; };
  ss.getVoices = function () { return []; };
  return ss;
})();
G.SpeechSynthesis = function SpeechSynthesis() {};
/*@fimchunk*/
__lazyDef('speech', [[G,'speechSynthesis'],[G,'SpeechSynthesis'],[G,'SpeechSynthesisUtterance'],[G,'SpeechSynthesisVoice']]);

/*@chunk intl*/
/* ---------- Intl: Segmenter, RelativeTimeFormat, ListFormat, DisplayNames, Locale ---------- */
(function () {
  var I = G.Intl || (G.Intl = {});
  function mk(C) { var f = function (l, o) { if (!new.target) throw new TypeError("Constructor Intl requires 'new'"); return new C(l, o); }; f.prototype = C.prototype; f.supportedLocalesOf = function (l) { return [].concat(l || []); }; return f; }
  var loc = function (l) { return (Array.isArray(l) ? l[0] : l) || 'pt-BR'; };
  if (!I.Segmenter) {
    var SG = function (l, o) { this._l = loc(l); this._g = (o && o.granularity) || 'grapheme'; };
    var COMB = /[\u0300-\u036f\u1ab0-\u1aff\u1dc0-\u1dff\u20d0-\u20ff\ufe00-\ufe0f\ufe20-\ufe2f\u200d]|\ud83c[\udffb-\udfff]|\udb40[\udc20-\udc7f]/;
    SG.prototype.segment = function (str) {
      str = String(str); var g = this._g, segs = [];
      if (g === 'grapheme') {
        var cps = Array.from(str), idx = 0;
        for (var i = 0; i < cps.length; i++) {
          var c = cps[i];
          if (segs.length && (COMB.test(c) || segs[segs.length - 1].segment.slice(-1) === '\u200d' || (/[\ud83c][\udde6-\uddff]/.test(c) && /^[\ud83c][\udde6-\uddff]$/.test(segs[segs.length - 1].segment)))) { segs[segs.length - 1].segment += c; }
          else segs.push({ segment: c, index: idx, input: str });
          idx += c.length;
        }
      } else if (g === 'word') {
        var re = /[\p{L}\p{N}_'\u2019-]+|\s+|[^\p{L}\p{N}_\s]/gu, m;
        while ((m = re.exec(str))) segs.push({ segment: m[0], index: m.index, input: str, isWordLike: /[\p{L}\p{N}]/u.test(m[0]) });
      } else {
        var re2 = /[^.!?\u3002]+[.!?\u3002]*\s*/g, m2;
        while ((m2 = re2.exec(str))) { if (!m2[0]) break; segs.push({ segment: m2[0], index: m2.index, input: str }); }
      }
      var res = { containing: function (i) { i = i | 0; for (var k = 0; k < segs.length; k++) if (i >= segs[k].index && i < segs[k].index + segs[k].segment.length) return segs[k]; return undefined; } };
      res[Symbol.iterator] = function () { return segs[Symbol.iterator](); };
      return res;
    };
    SG.prototype.resolvedOptions = function () { return { locale: this._l, granularity: this._g }; };
    I.Segmenter = mk(SG);
  }
  if (!I.RelativeTimeFormat) {
    var PT = { year: ['ano', 'anos'], quarter: ['trimestre', 'trimestres'], month: ['mês', 'meses'], week: ['semana', 'semanas'], day: ['dia', 'dias'], hour: ['hora', 'horas'], minute: ['minuto', 'minutos'], second: ['segundo', 'segundos'] };
    var EN = { year: ['year', 'years'], quarter: ['quarter', 'quarters'], month: ['month', 'months'], week: ['week', 'weeks'], day: ['day', 'days'], hour: ['hour', 'hours'], minute: ['minute', 'minutes'], second: ['second', 'seconds'] };
    var RT = function (l, o) { this._l = loc(l); this._o = o || {}; this._en = /^en/i.test(this._l); };
    RT.prototype.format = function (v, unit) {
      v = Number(v); unit = String(unit).replace(/s$/, ''); var T = this._en ? EN : PT; if (!T[unit]) throw new RangeError('Invalid unit argument for format() \'' + unit + '\'');
      if (this._o.numeric === 'auto') {
        if (unit === 'day' && Math.abs(v) <= 1) return this._en ? (v === 0 ? 'today' : v > 0 ? 'tomorrow' : 'yesterday') : (v === 0 ? 'hoje' : v > 0 ? 'amanhã' : 'ontem');
        if (v === 0 && unit === 'second') return this._en ? 'now' : 'agora';
      }
      var a = Math.abs(v), w = T[unit][a === 1 ? 0 : 1];
      return this._en ? (v < 0 || Object.is(v, -0) ? a + ' ' + w + ' ago' : 'in ' + a + ' ' + w) : (v < 0 || Object.is(v, -0) ? 'há ' + a + ' ' + w : 'em ' + a + ' ' + w);
    };
    RT.prototype.formatToParts = function (v, u) { return [{ type: 'literal', value: this.format(v, u) }]; };
    RT.prototype.resolvedOptions = function () { return { locale: this._l, style: this._o.style || 'long', numeric: this._o.numeric || 'always', numberingSystem: 'latn' }; };
    I.RelativeTimeFormat = mk(RT);
  }
  if (!I.ListFormat) {
    var LF = function (l, o) { this._l = loc(l); this._o = o || {}; };
    LF.prototype.format = function (list) {
      var a = Array.from(list, String), en = /^en/i.test(this._l), t = this._o.type || 'conjunction';
      var w = t === 'disjunction' ? (en ? 'or' : 'ou') : t === 'unit' ? '' : (en ? 'and' : 'e');
      if (a.length < 2) return a.join('');
      if (!w) return a.join(', ');
      return a.slice(0, -1).join(', ') + (en && a.length > 2 ? ',' : '') + ' ' + w + ' ' + a[a.length - 1];
    };
    LF.prototype.formatToParts = function (l) { return Array.from(l, function (v) { return { type: 'element', value: String(v) }; }); };
    LF.prototype.resolvedOptions = function () { return { locale: this._l, type: this._o.type || 'conjunction', style: this._o.style || 'long' }; };
    I.ListFormat = mk(LF);
  }
  if (!I.DisplayNames) {
    var NAMES = { 'pt': 'português', 'pt-BR': 'português (Brasil)', 'en': 'inglês', 'es': 'espanhol', 'fr': 'francês', 'de': 'alemão', 'it': 'italiano', 'ja': 'japonês', 'BR': 'Brasil', 'US': 'Estados Unidos', 'PT': 'Portugal', 'BRL': 'Real brasileiro', 'USD': 'Dólar americano', 'EUR': 'Euro' };
    var DN = function (l, o) { this._l = loc(l); this._o = o || {}; };
    DN.prototype.of = function (c) { return NAMES[c] || (this._o.fallback === 'none' ? undefined : String(c)); };
    DN.prototype.resolvedOptions = function () { return { locale: this._l, type: this._o.type, style: 'long', fallback: this._o.fallback || 'code' }; };
    I.DisplayNames = mk(DN);
  }
  if (!I.Locale) {
    var LC = function (tag, o) { var p = String(tag).split(/[-_]/); this.baseName = String(tag); this.language = p[0]; this.region = p.find(function (x, i) { return i > 0 && /^[A-Z]{2}$|^\d{3}$/.test(x); }); this.script = p.find(function (x, i) { return i > 0 && /^[A-Z][a-z]{3}$/.test(x); }); };
    LC.prototype.toString = function () { return this.baseName; };
    LC.prototype.maximize = LC.prototype.minimize = function () { return this; };
    I.Locale = mk(LC);
  }
  if (I.DateTimeFormat && !I.DateTimeFormat.prototype.formatRange) I.DateTimeFormat.prototype.formatRange = function (a, b) { return this.format(a) + ' – ' + this.format(b); };
  if (!I.supportedValuesOf) I.supportedValuesOf = function () { return []; };
})();
/*@fimchunk*/
G.Intl = G.Intl || {};
__lazyDef('intl', [[G.Intl,'Segmenter'],[G.Intl,'RelativeTimeFormat'],[G.Intl,'ListFormat'],[G.Intl,'DisplayNames'],[G.Intl,'Locale'],[G.Intl,'supportedValuesOf']]);

/* ---------- janela: globais que faltavam ---------- */
if (typeof G.Window !== 'function') (function () {
  var WP = Object.create(Object.getPrototypeOf(G));
  var W = function Window() { throw new TypeError('Illegal constructor'); };
  W.prototype = WP;
  Object.defineProperty(WP, 'constructor', { value: W, writable: true, configurable: true, enumerable: false });
  try { Object.setPrototypeOf(G, WP); } catch (e) { Object.defineProperty(W, Symbol.hasInstance, { value: function (o) { return o === G; } }); }
  G.Window = W;
})();
G.origin = 'null';
G.isSecureContext = true; G.crossOriginIsolated = false;
G.visualViewport = Object.assign(Object.create(EventTarget.prototype), { width: SW, height: SH, scale: 1, offsetLeft: 0, offsetTop: 0, pageLeft: 0, pageTop: 0, onresize: null, onscroll: null });
G.locationbar = G.menubar = G.personalbar = G.scrollbars = G.statusbar = G.toolbar = { visible: false };
G.screenX = G.screenY = G.screenLeft = G.screenTop = 0;
G.name = G.name || ''; G.status = ''; G.closed = false; G.opener = null; G.frameElement = null; G.length = 0;
G.styleMedia = { type: 'screen', matchMedium: function () { return false; } };
G.getScreenDetails = function () { return Promise.resolve({ screens: [G.screen], currentScreen: G.screen }); };
G.showOpenFilePicker = G.showSaveFilePicker = G.showDirectoryPicker = function () { return Promise.reject(new DOMException('Seletor de arquivos indisponivel no PS2', 'AbortError')); };
G.launchQueue = { setConsumer: function () {} };
G.trustedTypes = { createPolicy: function (n, r) { return { createHTML: r && r.createHTML || function (s) { return s; }, createScript: r && r.createScript || function (s) { return s; }, createScriptURL: r && r.createScriptURL || function (s) { return s; } }; }, isHTML: function () { return false; } };
G.scheduler = {
  postTask: function (cb, o) { var d = (o && o.delay) || 0, sig = o && o.signal; return new Promise(function (ok, bad) { var id = setTimeout(function () { try { ok(cb()); } catch (e) { bad(e); } }, d); if (sig) sig.addEventListener('abort', function () { clearTimeout(id); bad(sig.reason); }); }); },
  yield: function () { return new Promise(function (ok) { setTimeout(ok, 0); }); }
};
G.TaskController = class TaskController extends AbortController { setPriority() {} };
G.queueMicrotask = function queueMicrotask(fn) { if (typeof fn !== 'function') throw new TypeError("queueMicrotask: o argumento nao e uma funcao"); Promise.resolve().then(function () { try { fn(); } catch (e) { __reportError(e); } }); };
