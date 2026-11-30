/* ==== DOM ==== */
var __dirty = true;           /* precisa refazer estilo/layout/pintura */
var __matchGen = 1;           /* invalida cache de seletores */
function __invalidateAll() { __matchGen++; __dirty = true; }
function __touch() { __dirty = true; }

function Node() {}
Node.prototype = Object.create(EventTarget.prototype);
Node.prototype.constructor = Node;
Node.ELEMENT_NODE = 1; Node.TEXT_NODE = 3; Node.COMMENT_NODE = 8; Node.DOCUMENT_NODE = 9; Node.DOCUMENT_FRAGMENT_NODE = 11;
Node.DOCUMENT_POSITION_CONTAINED_BY = 16; Node.DOCUMENT_POSITION_CONTAINS = 8;
function __initNode(n, type) {
  n.nodeType = type; n.parentNode = null; n.childNodes = []; n.ownerDocument = G.document || null;
}
function __defGet(proto, name, get, set) { Object.defineProperty(proto, name, { get: get, set: set, configurable: true, enumerable: false }); }
__defGet(Node.prototype, 'firstChild', function () { return this.childNodes[0] || null; });
__defGet(Node.prototype, 'lastChild', function () { return this.childNodes[this.childNodes.length - 1] || null; });
__defGet(Node.prototype, 'parentElement', function () { var p = this.parentNode; return p && p.nodeType === 1 ? p : null; });
__defGet(Node.prototype, 'isConnected', function () { var n = this; while (n) { if (n === document) return true; n = n.parentNode; } return false; });
__defGet(Node.prototype, 'nextSibling', function () { var p = this.parentNode; if (!p) return null; var c = p.childNodes; return c[c.indexOf(this) + 1] || null; });
__defGet(Node.prototype, 'previousSibling', function () { var p = this.parentNode; if (!p) return null; var c = p.childNodes; var i = c.indexOf(this); return i > 0 ? c[i - 1] : null; });
__defGet(Node.prototype, 'nextElementSibling', function () { var n = this.nextSibling; while (n && n.nodeType !== 1) n = n.nextSibling; return n; });
__defGet(Node.prototype, 'previousElementSibling', function () { var n = this.previousSibling; while (n && n.nodeType !== 1) n = n.previousSibling; return n; });
__defGet(Node.prototype, 'children', function () { return this.childNodes.filter(function (c) { return c.nodeType === 1; }); });
__defGet(Node.prototype, 'childElementCount', function () { return this.children.length; });
__defGet(Node.prototype, 'firstElementChild', function () { return this.children[0] || null; });
__defGet(Node.prototype, 'lastElementChild', function () { var c = this.children; return c[c.length - 1] || null; });
__defGet(Node.prototype, 'nodeValue', function () { return this.nodeType === 3 || this.nodeType === 8 ? this.data : null; }, function (v) { if (this.nodeType === 3 || this.nodeType === 8) { this.data = String(v); __touch(); } });
__defGet(Node.prototype, 'textContent', function () {
  if (this.nodeType === 3 || this.nodeType === 8) return this.data;
  var s = ''; for (var i = 0; i < this.childNodes.length; i++) { var c = this.childNodes[i]; if (c.nodeType !== 8) s += c.textContent; } return s;
}, function (v) {
  if (this.nodeType === 3 || this.nodeType === 8) { this.data = String(v); __touch(); return; }
  this._removeAll();
  if (v !== null && v !== undefined && String(v) !== '') this.appendChild(document.createTextNode(String(v)));
  __touch();
});

function __checkScripts(n) {
  if (__booting) return;
  if (n.nodeType === 1) {
    if (n._tag === 'script' && !n._executed && !n._fromHTML) __execDynamicScript(n);
    else if (n._tag === 'style' && !n._sheet && !n._fromHTML) n._sheet = addStyleSheet(n.textContent, __docBase, n);
    else if (n._tag === 'link' && !n._sheet && /stylesheet/i.test(n._attrs.rel || '')) __loadLinkSheet(n);
    for (var i = 0; i < n.childNodes.length; i++) __checkScripts(n.childNodes[i]);
  }
}
Node.prototype._removeAll = function () {
  for (var i = 0; i < this.childNodes.length; i++) { var c = this.childNodes[i]; c.parentNode = null; if (c._sheet) __removeSheet(c); }
  this.childNodes = [];
  __invalidateAll();
};
function __removeSheet(n) { var i = __sheets.indexOf(n._sheet); if (i >= 0) __sheets.splice(i, 1); n._sheet = null; }
Node.prototype.appendChild = function (c) { return this.insertBefore(c, null); };
Node.prototype.insertBefore = function (c, ref) {
  if (c == null) throw new TypeError('appendChild: argumento nulo');
  if (c.nodeType === 11) {
    var list = c.childNodes.slice();
    for (var i = 0; i < list.length; i++) this.insertBefore(list[i], ref);
    return c;
  }
  if (c === this || (c.contains && c.contains(this))) throw new Error('HierarchyRequestError');
  if (c.parentNode) c.parentNode._detach(c);
  var idx = ref ? this.childNodes.indexOf(ref) : -1;
  if (idx < 0) this.childNodes.push(c); else this.childNodes.splice(idx, 0, c);
  c.parentNode = this;
  __invalidateAll();
  if (this.isConnected) __checkScripts(c);
  return c;
};
Node.prototype._detach = function (c) {
  var i = this.childNodes.indexOf(c);
  if (i >= 0) this.childNodes.splice(i, 1);
  c.parentNode = null;
  if (c._sheet) __removeSheet(c);
  __invalidateAll();
};
Node.prototype.removeChild = function (c) {
  if (!c || c.parentNode !== this) throw new Error("NotFoundError: o no nao e filho deste elemento");
  this._detach(c); return c;
};
Node.prototype.replaceChild = function (n, old) { this.insertBefore(n, old); this.removeChild(old); return old; };
Node.prototype.hasChildNodes = function () { return this.childNodes.length > 0; };
Node.prototype.contains = function (o) { while (o) { if (o === this) return true; o = o.parentNode; } return false; };
Node.prototype.getRootNode = function () { var n = this; while (n.parentNode) n = n.parentNode; return n; };
Node.prototype.isSameNode = function (o) { return o === this; };
Node.prototype.normalize = function () {};
Node.prototype.compareDocumentPosition = function (o) { return this.contains(o) ? 20 : o.contains(this) ? 10 : 4; };
Node.prototype.cloneNode = function (deep) {
  var n;
  if (this.nodeType === 3) return document.createTextNode(this.data);
  if (this.nodeType === 8) return document.createComment(this.data);
  if (this.nodeType === 11) n = document.createDocumentFragment();
  else {
    n = document.createElement(this._tag);
    for (var k in this._attrs) n.setAttribute(k, this._attrs[k]);
  }
  if (deep) for (var i = 0; i < this.childNodes.length; i++) n.appendChild(this.childNodes[i].cloneNode(true));
  return n;
};
function __toNodes(args) {
  var out = [];
  for (var i = 0; i < args.length; i++) out.push(typeof args[i] === 'object' && args[i] ? args[i] : document.createTextNode(String(args[i])));
  return out;
}
Node.prototype.append = function () { var a = __toNodes(arguments); for (var i = 0; i < a.length; i++) this.appendChild(a[i]); };
Node.prototype.prepend = function () { var a = __toNodes(arguments), f = this.firstChild; for (var i = 0; i < a.length; i++) this.insertBefore(a[i], f); };
Node.prototype.replaceChildren = function () { this._removeAll(); this.append.apply(this, arguments); };
Node.prototype.remove = function () { if (this.parentNode) this.parentNode._detach(this); };
Node.prototype.before = function () { var p = this.parentNode; if (!p) return; var a = __toNodes(arguments); for (var i = 0; i < a.length; i++) p.insertBefore(a[i], this); };
Node.prototype.after = function () { var p = this.parentNode; if (!p) return; var a = __toNodes(arguments), nx = this.nextSibling; for (var i = 0; i < a.length; i++) p.insertBefore(a[i], nx); };
Node.prototype.replaceWith = function () { var p = this.parentNode; if (!p) return; this.before.apply(this, arguments); this.remove(); };

/* busca */
function __walk(root, fn) {
  var st = root.childNodes.slice().reverse();
  while (st.length) {
    var n = st.pop();
    if (n.nodeType !== 1) continue;
    if (fn(n) === true) return n;
    for (var i = n.childNodes.length - 1; i >= 0; i--) st.push(n.childNodes[i]);
  }
  return null;
}
Node.prototype.querySelectorAll = function (s) {
  var sels = compileSelectorList(String(s)), out = [];
  __walk(this, function (n) { for (var i = 0; i < sels.length; i++) if (matchSel(n, sels[i])) { out.push(n); break; } });
  out.item = function (i) { return out[i] || null; };
  return out;
};
Node.prototype.querySelector = function (s) {
  var sels = compileSelectorList(String(s));
  return __walk(this, function (n) { for (var i = 0; i < sels.length; i++) if (matchSel(n, sels[i])) return true; });
};
Node.prototype.getElementsByTagName = function (t) {
  t = String(t).toLowerCase(); var out = [];
  __walk(this, function (n) { if (t === '*' || n._tag === t) out.push(n); });
  out.item = function (i) { return out[i] || null; };
  return out;
};
Node.prototype.getElementsByClassName = function (c) {
  var cs = String(c).trim().split(/\s+/), out = [];
  __walk(this, function (n) { var l = n._clsList(); for (var i = 0; i < cs.length; i++) if (l.indexOf(cs[i]) < 0) return; out.push(n); });
  out.item = function (i) { return out[i] || null; };
  return out;
};

/* ---------- texto ---------- */
function Text(data) { __initNode(this, 3); this.data = data === undefined ? '' : String(data); }
Text.prototype = Object.create(Node.prototype); Text.prototype.constructor = Text;
Text.prototype.nodeName = '#text';
__defGet(Text.prototype, 'length', function () { return this.data.length; });
__defGet(Text.prototype, 'wholeText', function () { return this.data; });
Text.prototype.appendData = function (s) { this.data += s; __touch(); };
function Comment(data) { __initNode(this, 8); this.data = String(data || ''); }
Comment.prototype = Object.create(Node.prototype); Comment.prototype.constructor = Comment; Comment.prototype.nodeName = '#comment';
G.Node = Node; G.Text = Text; G.Comment = Comment;

/* ---------- style (CSSStyleDeclaration) ---------- */
function __kebab(n) { if (n === 'cssFloat') return 'float'; return n.replace(/[A-Z]/g, function (m) { return '-' + m.toLowerCase(); }).replace(/^(webkit|moz|ms)-/, '-$1-'); }
var __UNITLESS = { opacity: 1, 'z-index': 1, 'font-weight': 1, 'line-height': 1, 'flex-grow': 1, 'flex-shrink': 1, order: 1, zoom: 1, 'flex': 1 };
function __makeStyle(el) {
  var map = {};       /* nome-kebab -> valor */
  var order = [];
  function setv(k, v) {
    if (v === null || v === undefined || v === '') {
      if (map[k] !== undefined) { delete map[k]; order.splice(order.indexOf(k), 1); }
    } else {
      if (typeof v === 'number' && !__UNITLESS[k] && v !== 0) v = v + 'px';
      v = String(v).trim();
      if (map[k] === undefined) order.push(k);
      map[k] = v;
    }
    el._styleMemo = null;
    __touch();
  }
  function cssText() { return order.map(function (k) { return k + ': ' + map[k] + ';'; }).join(' '); }
  var api = {
    setProperty: function (k, v) { var d = parseDecls(k + ':' + v); if (!d.length) setv(k, null); d.forEach(function (x) { setv(x[0], x[1]); }); },
    getPropertyValue: function (k) { return map[k] || ''; },
    removeProperty: function (k) { var o = map[k] || ''; setv(k, null); return o; },
    item: function (i) { return order[i] || ''; },
    getPropertyPriority: function () { return ''; }
  };
  var target = { _map: map };
  return new Proxy(target, {
    get: function (t, p) {
      if (p === '_map') return map;
      if (typeof p !== 'string') return undefined;
      if (api[p]) return api[p];
      if (p === 'cssText') return cssText();
      if (p === 'length') return order.length;
      if (/^\d+$/.test(p)) return order[+p];
      var k = p.indexOf('-') >= 0 ? p : __kebab(p);
      if (map[k] !== undefined) return map[k];
      /* atalhos compostos lidos de volta */
      if (k === 'margin' || k === 'padding') { var a = __SIDES.map(function (s) { return map[k + '-' + s] || ''; }); return a[0] ? a.join(' ') : ''; }
      return '';
    },
    set: function (t, p, v) {
      if (typeof p !== 'string') return true;
      if (p === 'cssText') {
        for (var k0 in map) delete map[k0];
        order.length = 0;
        parseDecls(String(v)).forEach(function (x) { setv(x[0], x[1]); });
        __touch(); return true;
      }
      var k = p.indexOf('-') >= 0 ? p : __kebab(p);
      if (v === null || v === undefined || v === '') {
        var d0 = []; expandShorthand(k, 'initial', d0, false);
        d0.forEach(function (x) { setv(x[0], null); }); setv(k, null);
        return true;
      }
      if (typeof v === 'number' && !__UNITLESS[k] && v !== 0) v = v + 'px';
      var d = []; expandShorthand(k, String(v), d, false);
      if (d.length === 1 && d[0][0] === k) setv(k, d[0][1]);
      else d.forEach(function (x) { setv(x[0], x[1]); });
      return true;
    },
    has: function (t, p) { return true; },
    ownKeys: function () { return order.map(function (k) { return k.replace(/-([a-z])/g, function (_, c) { return c.toUpperCase(); }); }); },
    getOwnPropertyDescriptor: function (t, p) { return { value: this.get(t, p), writable: true, enumerable: true, configurable: true }; }
  });
}

/* ---------- Element ---------- */
function Element() {}
Element.prototype = Object.create(Node.prototype);
Element.prototype.constructor = Element;
function __initElement(el, tag) {
  __initNode(el, 1);
  el._tag = tag; el._attrs = {}; el._st = null; el._cls = null;
  el._box = null; el._cs = null;
}
__defGet(Element.prototype, 'style', function () { if (!this._st) this._st = __makeStyle(this); return this._st; }, function (v) { this.style.cssText = v; });
__defGet(Element.prototype, 'tagName', function () { return this._tag.toUpperCase(); });
__defGet(Element.prototype, 'nodeName', function () { return this._tag.toUpperCase(); });
__defGet(Element.prototype, 'localName', function () { return this._tag; });
__defGet(Element.prototype, 'id', function () { return this._attrs.id || ''; }, function (v) { this.setAttribute('id', v); });
__defGet(Element.prototype, 'className', function () { return this._attrs['class'] || ''; }, function (v) { this.setAttribute('class', v); });
__defGet(Element.prototype, 'title', function () { return this._attrs.title || ''; }, function (v) { this.setAttribute('title', v); });
__defGet(Element.prototype, 'hidden', function () { return this._attrs.hidden !== undefined; }, function (v) { if (v) this.setAttribute('hidden', ''); else this.removeAttribute('hidden'); });
__defGet(Element.prototype, 'tabIndex', function () { return +(this._attrs.tabindex || -1); }, function (v) { this.setAttribute('tabindex', v); });
__defGet(Element.prototype, 'disabled', function () { return this._attrs.disabled !== undefined; }, function (v) { if (v) this.setAttribute('disabled', ''); else this.removeAttribute('disabled'); });
__defGet(Element.prototype, 'draggable', function () { return false; }, function () {});
__defGet(Element.prototype, 'attributes', function () {
  var self = this; return Object.keys(this._attrs).map(function (k) { return { name: k, value: self._attrs[k], nodeName: k, nodeValue: self._attrs[k] }; });
});
Element.prototype._clsList = function () {
  if (this._cls === null) { var c = this._attrs['class']; this._cls = c ? c.trim().split(/\s+/) : []; }
  return this._cls;
};
Element.prototype.getAttribute = function (n) { n = String(n).toLowerCase(); var v = this._attrs[n]; return v === undefined ? null : v; };
Element.prototype.hasAttribute = function (n) { return this._attrs[String(n).toLowerCase()] !== undefined; };
Element.prototype.hasAttributes = function () { return Object.keys(this._attrs).length > 0; };
Element.prototype.getAttributeNames = function () { return Object.keys(this._attrs); };
Element.prototype.setAttribute = function (n, v) {
  n = String(n).toLowerCase(); v = String(v);
  this._attrs[n] = v;
  if (n === 'class') this._cls = null;
  if (n === 'style') { this.style.cssText = v; }
  if (n.indexOf('on') === 0 && n.length > 2) {
    try { this[n] = new Function('event', v); } catch (e) { console.warn('atributo ' + n + ' invalido: ' + e.message); }
  }
  if (this._attrChanged) this._attrChanged(n, v);
  __invalidateAll();
};
Element.prototype.setAttributeNS = function (ns, n, v) { this.setAttribute(n, v); };
Element.prototype.getAttributeNS = function (ns, n) { return this.getAttribute(n); };
Element.prototype.removeAttribute = function (n) {
  n = String(n).toLowerCase();
  if (this._attrs[n] === undefined) return;
  delete this._attrs[n];
  if (n === 'class') this._cls = null;
  if (n === 'style' && this._st) this._st.cssText = '';
  if (this._attrChanged) this._attrChanged(n, null);
  __invalidateAll();
};
Element.prototype.toggleAttribute = function (n, force) {
  var has = this.hasAttribute(n);
  if (force === true || (force === undefined && !has)) { this.setAttribute(n, ''); return true; }
  this.removeAttribute(n); return false;
};
Element.prototype.matches = Element.prototype.webkitMatchesSelector = function (s) {
  var sels = compileSelectorList(String(s));
  for (var i = 0; i < sels.length; i++) if (matchSel(this, sels[i])) return true;
  return false;
};
Element.prototype.closest = function (s) { var n = this; while (n && n.nodeType === 1) { if (n.matches(s)) return n; n = n.parentNode; } return null; };
Element.prototype.focus = function () { var old = document.activeElement; if (old === this) return; document.activeElement = this; if (old && old.dispatchEvent) old.dispatchEvent(new FocusEvent('blur')); this.dispatchEvent(new FocusEvent('focus')); if (__hasFocusRules) __invalidateAll(); };
Element.prototype.blur = function () { if (document.activeElement === this) document.activeElement = document.body; };
var __hasFocusRules = false;
Element.prototype.click = function () {
  var b = this._box, x = 0, y = 0;
  if (b) { x = b.x + b.w / 2; y = b.y + b.h / 2; }
  this.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: x, clientY: y }));
};
Element.prototype.scrollIntoView = function () {}; Element.prototype.scrollTo = function () {}; Element.prototype.scrollBy = function () {};
Element.prototype.requestFullscreen = Element.prototype.webkitRequestFullscreen = Element.prototype.mozRequestFullScreen = function () { document.fullscreenElement = this; return Promise.resolve(); };
Element.prototype.requestPointerLock = function () { document.pointerLockElement = this; __pointerLocked = true; document.dispatchEvent(new Event('pointerlockchange')); };
Element.prototype.setPointerCapture = Element.prototype.releasePointerCapture = function () {};
Element.prototype.hasPointerCapture = function () { return false; };
Element.prototype.animate = function (frames, opts) {
  var p = Promise.resolve(); var a = { finished: p, ready: p, cancel: function () {}, finish: function () {}, pause: function () {}, play: function () {}, reverse: function () {}, onfinish: null, playState: 'finished', currentTime: 0 };
  /* aplica o estado final */
  if (Array.isArray(frames) && frames.length && opts && (opts.fill === 'forwards' || opts.fill === 'both')) { var last = frames[frames.length - 1]; for (var k in last) if (k !== 'offset' && k !== 'easing') this.style[k] = last[k]; }
  var self = this; setTimeout(function () { if (a.onfinish) a.onfinish({ target: a }); }, (opts && (opts.duration || opts)) || 0);
  return a;
};
Element.prototype.getAnimations = function () { return []; };
var __pointerLocked = false;

__defGet(Element.prototype, 'classList', function () {
  var el = this;
  if (el._classListObj) return el._classListObj;
  var o = {
    add: function () { var l = el._clsList().slice(); for (var i = 0; i < arguments.length; i++) if (l.indexOf(arguments[i]) < 0) l.push(String(arguments[i])); el.setAttribute('class', l.join(' ')); },
    remove: function () { var l = el._clsList().slice(), ch = false; for (var i = 0; i < arguments.length; i++) { var k = l.indexOf(arguments[i]); if (k >= 0) { l.splice(k, 1); ch = true; } } if (ch) el.setAttribute('class', l.join(' ')); },
    contains: function (c) { return el._clsList().indexOf(c) >= 0; },
    toggle: function (c, f) { var has = o.contains(c); if (f === true || (f === undefined && !has)) { if (!has) o.add(c); return true; } if (has) o.remove(c); return false; },
    replace: function (a, b) { if (!o.contains(a)) return false; o.remove(a); o.add(b); return true; },
    item: function (i) { return el._clsList()[i] || null; },
    forEach: function (f, t) { el._clsList().slice().forEach(f, t); },
    toString: function () { return el.className; }
  };
  Object.defineProperty(o, 'length', { get: function () { return el._clsList().length; } });
  Object.defineProperty(o, 'value', { get: function () { return el.className; } });
  o[Symbol.iterator] = function () { return el._clsList().slice()[Symbol.iterator](); };
  el._classListObj = o;
  return o;
});
__defGet(Element.prototype, 'dataset', function () {
  var el = this;
  return new Proxy({}, {
    get: function (t, p) { if (typeof p !== 'string') return undefined; var v = el._attrs['data-' + __kebab(p)]; return v; },
    set: function (t, p, v) { el.setAttribute('data-' + __kebab(p), v); return true; },
    deleteProperty: function (t, p) { el.removeAttribute('data-' + __kebab(p)); return true; },
    has: function (t, p) { return el._attrs['data-' + __kebab(p)] !== undefined; },
    ownKeys: function () { return Object.keys(el._attrs).filter(function (k) { return k.indexOf('data-') === 0; }).map(function (k) { return k.slice(5).replace(/-([a-z])/g, function (_, c) { return c.toUpperCase(); }); }); },
    getOwnPropertyDescriptor: function (t, p) { return { value: el._attrs['data-' + __kebab(p)], writable: true, enumerable: true, configurable: true }; }
  });
});

/* innerHTML / outerHTML */
var __VOID = { area: 1, base: 1, br: 1, col: 1, embed: 1, hr: 1, img: 1, input: 1, link: 1, meta: 1, param: 1, source: 1, track: 1, wbr: 1 };
function __escHTML(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
function __serialize(n) {
  if (n.nodeType === 3) return (n.parentNode && (n.parentNode._tag === 'script' || n.parentNode._tag === 'style')) ? n.data : __escHTML(n.data);
  if (n.nodeType === 8) return '<!--' + n.data + '-->';
  if (n.nodeType === 11) return n.childNodes.map(__serialize).join('');
  var s = '<' + n._tag;
  for (var k in n._attrs) s += ' ' + k + '="' + String(n._attrs[k]).replace(/&/g, '&amp;').replace(/"/g, '&quot;') + '"';
  if (n._st && n._st.length && n._attrs.style === undefined) s += ' style="' + n._st.cssText + '"';
  s += '>';
  if (__VOID[n._tag]) return s;
  return s + n.childNodes.map(__serialize).join('') + '</' + n._tag + '>';
}
__defGet(Element.prototype, 'innerHTML', function () { return this.childNodes.map(__serialize).join(''); }, function (v) {
  this._removeAll();
  var frag = parseHTMLFragment(v === null || v === undefined ? '' : String(v));
  this.appendChild(frag);
});
__defGet(Element.prototype, 'outerHTML', function () { return __serialize(this); }, function (v) {
  var p = this.parentNode; if (!p) return;
  p.insertBefore(parseHTMLFragment(String(v)), this); p.removeChild(this);
});
__defGet(Element.prototype, 'innerText', function () {
  if (this._tag === 'br') return '\n';
  var s = '';
  for (var i = 0; i < this.childNodes.length; i++) { var c = this.childNodes[i]; if (c.nodeType === 3) s += c.data.replace(/\s+/g, ' '); else if (c.nodeType === 1) s += c.innerText + (/^(div|p|li|h\d)$/.test(c._tag) ? '\n' : ''); }
  return s;
}, function (v) {
  this._removeAll();
  var parts = String(v === null || v === undefined ? '' : v).split('\n');
  for (var i = 0; i < parts.length; i++) {
    if (i) this.appendChild(document.createElement('br'));
    if (parts[i]) this.appendChild(document.createTextNode(parts[i]));
  }
});
__defGet(Element.prototype, 'outerText', function () { return this.innerText; });
Element.prototype.insertAdjacentHTML = function (pos, html) {
  var f = parseHTMLFragment(String(html)); this._insAdj(pos, f);
};
Element.prototype.insertAdjacentElement = function (pos, el) { this._insAdj(pos, el); return el; };
Element.prototype.insertAdjacentText = function (pos, t) { this._insAdj(pos, document.createTextNode(t)); };
Element.prototype._insAdj = function (pos, n) {
  pos = String(pos).toLowerCase();
  if (pos === 'beforebegin') { if (this.parentNode) this.parentNode.insertBefore(n, this); }
  else if (pos === 'afterbegin') this.insertBefore(n, this.firstChild);
  else if (pos === 'beforeend') this.appendChild(n);
  else if (pos === 'afterend') { if (this.parentNode) this.parentNode.insertBefore(n, this.nextSibling); }
};

/* dimensoes (forcam layout) */
function __box(el) { __ensureLayout(); return el._box; }
Element.prototype.getBoundingClientRect = function () {
  var b = __box(this);
  if (!b) return { x: 0, y: 0, left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, toJSON: function () { return this; } };
  var r = __screenRect(b);
  return { x: r[0], y: r[1], left: r[0], top: r[1], right: r[0] + r[2], bottom: r[1] + r[3], width: r[2], height: r[3], toJSON: function () { return this; } };
};
Element.prototype.getClientRects = function () { return [this.getBoundingClientRect()]; };
__defGet(Element.prototype, 'offsetWidth', function () { var b = __box(this); return b ? Math.round(b.w) : 0; });
__defGet(Element.prototype, 'offsetHeight', function () { var b = __box(this); return b ? Math.round(b.h) : 0; });
__defGet(Element.prototype, 'clientWidth', function () { if (this === document.documentElement) return SW; var b = __box(this); return b ? Math.round(b.w - b.bl - b.br) : 0; });
__defGet(Element.prototype, 'clientHeight', function () { if (this === document.documentElement) return SH; var b = __box(this); return b ? Math.round(b.h - b.bt - b.bb) : 0; });
__defGet(Element.prototype, 'scrollWidth', function () { return this.clientWidth; });
__defGet(Element.prototype, 'scrollHeight', function () { return this.clientHeight; });
__defGet(Element.prototype, 'offsetLeft', function () { var b = __box(this); if (!b) return 0; var p = this.offsetParent; return Math.round(b.x - (p && p._box ? p._box.x : 0)); });
__defGet(Element.prototype, 'offsetTop', function () { var b = __box(this); if (!b) return 0; var p = this.offsetParent; return Math.round(b.y - (p && p._box ? p._box.y : 0)); });
__defGet(Element.prototype, 'offsetParent', function () { __ensureLayout(); var p = this.parentNode; while (p && p.nodeType === 1) { if (p._cs && p._cs.position !== 'static') return p; if (p === document.body) return p; p = p.parentNode; } return document.body; });
__defGet(Element.prototype, 'clientLeft', function () { var b = __box(this); return b ? b.bl : 0; });
__defGet(Element.prototype, 'clientTop', function () { var b = __box(this); return b ? b.bt : 0; });
Element.prototype.scrollLeft = 0; Element.prototype.scrollTop = 0;

/* ---------- elementos especificos ---------- */
var __elemClasses = {};
function __defElem(name, tags, proto) {
  var C = function () { throw new TypeError('Illegal constructor'); };
  C.prototype = Object.create(Element.prototype);
  C.prototype.constructor = C;
  for (var k in proto) {
    var d = Object.getOwnPropertyDescriptor(proto, k);
    Object.defineProperty(C.prototype, k, d);
  }
  Object.defineProperty(C, 'name', { value: name });
  G[name] = C;
  tags.forEach(function (t) { __elemClasses[t] = C; });
  return C;
}
var HTMLElement = G.HTMLElement = function () { throw new TypeError('Illegal constructor'); };
HTMLElement.prototype = Element.prototype;
G.Element = Element;
G.SVGElement = Element;

function __reflectNum(name, def) {
  return { get: function () { var v = this._attrs[name]; return v === undefined ? def : (parseInt(v, 10) || 0); }, set: function (v) { this.setAttribute(name, Math.max(0, Math.floor(+v || 0))); }, configurable: true };
}
function __reflectStr(name) { return { get: function () { return this._attrs[name] || ''; }, set: function (v) { this.setAttribute(name, v); }, configurable: true }; }

__defElem('HTMLDivElement', ['div'], {});
__defElem('HTMLSpanElement', ['span'], {});
__defElem('HTMLParagraphElement', ['p'], {});
__defElem('HTMLHeadingElement', ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'], {});
__defElem('HTMLBodyElement', ['body'], {});
__defElem('HTMLHeadElement', ['head'], {});
__defElem('HTMLHtmlElement', ['html'], {});
__defElem('HTMLAnchorElement', ['a'], { get href() { return this._attrs.href || ''; }, set href(v) { this.setAttribute('href', v); } });
__defElem('HTMLLinkElement', ['link'], { get href() { return this._attrs.href || ''; }, set href(v) { this.setAttribute('href', v); }, get rel() { return this._attrs.rel || ''; }, set rel(v) { this.setAttribute('rel', v); } });
__defElem('HTMLStyleElement', ['style'], { get sheet() { return this._sheet || null; } });
__defElem('HTMLScriptElement', ['script'], {
  get src() { return this._attrs.src || ''; }, set src(v) { this.setAttribute('src', v); },
  get type() { return this._attrs.type || ''; }, set type(v) { this.setAttribute('type', v); },
  get text() { return this.textContent; }, set text(v) { this.textContent = v; },
  async: false, defer: false
});
__defElem('HTMLUListElement', ['ul'], {}); __defElem('HTMLOListElement', ['ol'], {}); __defElem('HTMLLIElement', ['li'], {});
__defElem('HTMLBRElement', ['br'], {}); __defElem('HTMLHRElement', ['hr'], {});
__defElem('HTMLTableElement', ['table'], {});
__defElem('HTMLIFrameElement', ['iframe'], {});
__defElem('HTMLVideoElement', ['video'], { play: function () { return Promise.resolve(); }, pause: function () {}, load: function () {} });
__defElem('HTMLButtonElement', ['button'], {
  get type() { return this._attrs.type || 'submit'; }, set type(v) { this.setAttribute('type', v); },
  get value() { return this._attrs.value || ''; }, set value(v) { this.setAttribute('value', v); }
});
__defElem('HTMLInputElement', ['input', 'textarea'], {
  get value() { return this._value !== undefined ? this._value : (this._attrs.value || (this._tag === 'textarea' ? this.textContent : '')); },
  set value(v) { this._value = String(v); __touch(); },
  get valueAsNumber() { return parseFloat(this.value); }, set valueAsNumber(v) { this.value = String(v); },
  get checked() { return this._checked !== undefined ? this._checked : this._attrs.checked !== undefined; },
  set checked(v) { this._checked = !!v; __invalidateAll(); },
  get type() { return (this._attrs.type || 'text').toLowerCase(); }, set type(v) { this.setAttribute('type', v); },
  get placeholder() { return this._attrs.placeholder || ''; }, set placeholder(v) { this.setAttribute('placeholder', v); },
  get min() { return this._attrs.min || ''; }, get max() { return this._attrs.max || ''; }, get step() { return this._attrs.step || ''; },
  get name() { return this._attrs.name || ''; },
  select: function () {}, setSelectionRange: function () {}
});
__defElem('HTMLSelectElement', ['select'], {
  get value() { var o = this.querySelector('option[selected]') || this.querySelector('option'); return this._value !== undefined ? this._value : (o ? (o._attrs.value !== undefined ? o._attrs.value : o.textContent) : ''); },
  set value(v) { this._value = String(v); __touch(); },
  get options() { return this.getElementsByTagName('option'); }, get selectedIndex() { return 0; }
});
__defElem('HTMLOptionElement', ['option'], { get value() { return this._attrs.value !== undefined ? this._attrs.value : this.textContent; }, get text() { return this.textContent; } });
__defElem('HTMLProgressElement', ['progress'], { get value() { return +(this._attrs.value || 0); }, set value(v) { this.setAttribute('value', v); }, get max() { return +(this._attrs.max || 1); }, set max(v) { this.setAttribute('max', v); } });
__defElem('HTMLLabelElement', ['label'], {});
__defElem('HTMLFormElement', ['form'], { submit: function () {}, reset: function () {} });

/* <img> e Image */
/* imagens data: embutidas no codigo foram convertidas pelo compilador (nome = fnv1a da URI) */
function __dataName(src) {
  if (!/^data:image\/(png|jpe?g|gif|webp|bmp);base64,/i.test(src)) return null;
  var h = 0x811c9dc5;
  for (var i = 0; i < src.length; i++) { h ^= src.charCodeAt(i) & 255; h = Math.imul(h, 16777619); }
  return '__data/' + ('0000000' + (h >>> 0).toString(16)).slice(-8);
}
function __loadImage(img, src) {
  img._loaded = false; img._tex = -1; img._nw = 0; img._nh = 0;
  if (!src) return;
  var isData = /^data:/i.test(src);
  var path = isData ? __dataName(src) : resolvePath(src, __docBase);
  var info = path ? N.image(path) : null;
  if (!info && isData && /^data:image\/(png|jpe?g|gif|bmp);base64,/i.test(src)) info = N.imageData(src);   /* decodifica no PS2 */
  var ok = !!info;
  if (ok) { img._tex = info[0]; img._nw = info[1]; img._nh = info[2]; img._opaque = !!info[3]; img._avg = [info[4], info[5], info[6]]; img._loaded = true; }
  else if (isData) console.warn('imagem data: em formato nao suportado: ' + src.slice(0, 40) + '...');
  else console.warn('imagem nao encontrada: ' + src + ' (o compilador inclui apenas arquivos da pasta do jogo)');
  __touch();
  var ev = ok ? 'load' : 'error';
  Promise.resolve().then(function () { img.dispatchEvent(new Event(ev)); });
}
var HTMLImageElement = __defElem('HTMLImageElement', ['img'], {
  get src() { return this._src || ''; },
  set src(v) { this._attrs.src = String(v); this._src = String(v); __loadImage(this, String(v)); __invalidateAll(); },
  get currentSrc() { return this._src || ''; },
  get width() { var a = this._attrs.width; if (a !== undefined) return parseInt(a, 10) || 0; var b = this._box; return (b && this.isConnected) ? Math.round(b.w) : (this._nw || 0); },
  set width(v) { this.setAttribute('width', Math.floor(+v || 0)); },
  get height() { var a = this._attrs.height; if (a !== undefined) return parseInt(a, 10) || 0; var b = this._box; return (b && this.isConnected) ? Math.round(b.h) : (this._nh || 0); },
  set height(v) { this.setAttribute('height', Math.floor(+v || 0)); },
  get naturalWidth() { return this._nw || 0; }, get naturalHeight() { return this._nh || 0; },
  get complete() { return this._loaded !== false || !this._src; },
  get alt() { return this._attrs.alt || ''; }, set alt(v) { this.setAttribute('alt', v); },
  crossOrigin: null, loading: 'eager', decoding: 'auto',
  decode: function () { return this._loaded ? Promise.resolve() : Promise.reject(new Error('imagem nao carregada')); },
  _attrChanged: function (n, v) { if (n === 'src' && v !== this._src) { this._src = v || ''; __loadImage(this, this._src); } }
});
G.Image = function (w, h) {
  var img = document.createElement('img');
  if (w !== undefined) img.width = w;
  if (h !== undefined) img.height = h;
  return img;
};
G.Image.prototype = HTMLImageElement.prototype;

/* <audio>: o PS2 roda sem som nesta versao - objeto falso que nao quebra o jogo */
var __audioWarned = false;
function __audioStub(el) {
  if (!__audioWarned) { __audioWarned = true; console.warn('audio ainda nao e suportado no PS2 (o jogo roda sem som)'); }
}
var HTMLAudioElement = __defElem('HTMLAudioElement', ['audio'], {
  play: function () { __audioStub(this); this.paused = false; var s = this; setTimeout(function () { s.dispatchEvent(new Event('play')); }, 0); return Promise.resolve(); },
  pause: function () { this.paused = true; }, load: function () {}, canPlayType: function () { return 'maybe'; },
  get src() { return this._attrs.src || ''; }, set src(v) { this._attrs.src = String(v); var s = this; setTimeout(function () { s.dispatchEvent(new Event('canplaythrough')); s.dispatchEvent(new Event('loadeddata')); }, 0); },
  paused: true, volume: 1, muted: false, loop: false, currentTime: 0, duration: 1, playbackRate: 1, readyState: 4, autoplay: false, preload: 'auto', ended: false,
  cloneNode: function () { var a = new Audio(this.src); a.volume = this.volume; return a; },
  fastSeek: function () {}
});
G.Audio = function (src) { var a = document.createElement('audio'); if (src) a.src = src; return a; };
G.Audio.prototype = HTMLAudioElement.prototype;
G.HTMLMediaElement = HTMLAudioElement;

/* Web Audio falso */
function __AP(v) { return { value: v, defaultValue: v, setValueAtTime: function (x) { this.value = x; return this; }, linearRampToValueAtTime: function (x) { this.value = x; return this; }, exponentialRampToValueAtTime: function (x) { this.value = x; return this; }, setTargetAtTime: function (x) { this.value = x; return this; }, cancelScheduledValues: function () { return this; }, setValueCurveAtTime: function () { return this; }, cancelAndHoldAtTime: function () { return this; } }; }
function __AN(extra) {
  var n = { connect: function (d) { return d; }, disconnect: function () {}, start: function () { __audioStub(); }, stop: function () {}, addEventListener: function () {}, removeEventListener: function () {}, onended: null, numberOfInputs: 1, numberOfOutputs: 1, channelCount: 2 };
  for (var k in extra) n[k] = extra[k];
  return n;
}
function AudioContext() {
  this.currentTime = 0; this.sampleRate = 44100; this.state = 'running'; this.destination = __AN({}); this.listener = __AN({ setPosition: function () {}, setOrientation: function () {} });
  var self = this; this._t = setInterval(function () { self.currentTime = performance.now() / 1000; }, 16);
}
AudioContext.prototype = {
  createGain: function () { return __AN({ gain: __AP(1) }); },
  createOscillator: function () { return __AN({ frequency: __AP(440), detune: __AP(0), type: 'sine', setPeriodicWave: function () {} }); },
  createBufferSource: function () { return __AN({ buffer: null, loop: false, playbackRate: __AP(1), detune: __AP(0), loopStart: 0, loopEnd: 0 }); },
  createBiquadFilter: function () { return __AN({ frequency: __AP(350), Q: __AP(1), gain: __AP(0), type: 'lowpass' }); },
  createDynamicsCompressor: function () { return __AN({ threshold: __AP(-24), knee: __AP(30), ratio: __AP(12), attack: __AP(0.003), release: __AP(0.25) }); },
  createStereoPanner: function () { return __AN({ pan: __AP(0) }); },
  createPanner: function () { return __AN({ setPosition: function () {}, positionX: __AP(0), positionY: __AP(0), positionZ: __AP(0) }); },
  createDelay: function () { return __AN({ delayTime: __AP(0) }); },
  createConvolver: function () { return __AN({ buffer: null }); },
  createWaveShaper: function () { return __AN({ curve: null }); },
  createAnalyser: function () { return __AN({ fftSize: 2048, frequencyBinCount: 1024, getByteFrequencyData: function () {}, getFloatFrequencyData: function () {}, getByteTimeDomainData: function () {} }); },
  createMediaElementSource: function () { return __AN({}); },
  createPeriodicWave: function () { return {}; },
  createBuffer: function (ch, len, rate) { var d = []; for (var i = 0; i < ch; i++) d.push(new Float32Array(len)); return { numberOfChannels: ch, length: len, sampleRate: rate, duration: len / rate, getChannelData: function (i) { return d[i]; }, copyToChannel: function () {} }; },
  decodeAudioData: function (buf, ok) { var b = this.createBuffer(2, 1, 44100); if (ok) setTimeout(function () { ok(b); }, 0); return Promise.resolve(b); },
  resume: function () { this.state = 'running'; return Promise.resolve(); }, suspend: function () { return Promise.resolve(); }, close: function () { return Promise.resolve(); },
  addEventListener: function () {}, removeEventListener: function () {}
};
G.AudioContext = G.webkitAudioContext = AudioContext;
G.OfflineAudioContext = AudioContext;

/* ---------- Document ---------- */
function Document() { __initNode(this, 9); }
Document.prototype = Object.create(Node.prototype);
Document.prototype.constructor = Document;
Document.prototype.nodeName = '#document';
var document = new Document();
G.document = document; G.Document = Document; G.HTMLDocument = Document;
document.ownerDocument = null;
document.readyState = 'loading';
document.hidden = false; document.visibilityState = 'visible';
document.fullscreenElement = null; document.fullscreenEnabled = true; document.pointerLockElement = null;
document.cookie = ''; document.referrer = ''; document.characterSet = 'UTF-8'; document.compatMode = 'CSS1Compat';
document.styleSheets = __sheets; document.fonts = { ready: Promise.resolve(), load: function () { return Promise.resolve([]); }, add: function () {}, check: function () { return true; }, addEventListener: function () {} };
document.location = G.location; document.defaultView = G;
document.createElement = function (t) {
  t = String(t).toLowerCase();
  var C = __elemClasses[t] || HTMLElement;
  var el = Object.create(C.prototype);
  __initElement(el, t);
  if (t === 'canvas') __initCanvasElement(el);
  return el;
};
document.createElementNS = function (ns, t) { return document.createElement(String(t).replace(/^.*:/, '')); };
document.createTextNode = function (s) { return new Text(s); };
document.createComment = function (s) { return new Comment(s); };
document.createDocumentFragment = function () { var f = Object.create(Node.prototype); __initNode(f, 11); f.nodeName = '#document-fragment'; return f; };
document.createEvent = function (t) { var e = new Event(''); e.initEvent = function (type, b, c) { this.type = type; this.bubbles = b; this.cancelable = c; }; e.initCustomEvent = function (type, b, c, d) { this.initEvent(type, b, c); this.detail = d; }; e.initMouseEvent = e.initEvent; e.initKeyboardEvent = e.initEvent; return e; };
document.getElementById = function (id) { id = String(id); return __walk(document, function (n) { return n._attrs.id === id; }); };
document.getElementsByName = function (nm) { var out = []; __walk(document, function (n) { if (n._attrs.name === nm) out.push(n); }); return out; };
document.elementFromPoint = function (x, y) { __ensureLayout(); return __hitTest(x, y) || document.body; };
document.elementsFromPoint = function (x, y) { var e = document.elementFromPoint(x, y), out = []; while (e && e.nodeType === 1) { out.push(e); e = e.parentNode; } return out; };
document.hasFocus = function () { return true; };
document.exitFullscreen = document.webkitExitFullscreen = function () { document.fullscreenElement = null; return Promise.resolve(); };
document.exitPointerLock = function () { document.pointerLockElement = null; __pointerLocked = false; document.dispatchEvent(new Event('pointerlockchange')); };
document.execCommand = function () { return false; };
document.open = function () {}; document.close = function () {};
document.write = document.writeln = function () {
  var html = Array.prototype.join.call(arguments, '');
  var tgt = document.body || document.documentElement;
  if (tgt) tgt.appendChild(parseHTMLFragment(html));
};
__defGet(document, 'documentElement', function () { return this.childNodes.filter(function (n) { return n.nodeType === 1; })[0] || null; });
__defGet(document, 'head', function () { var h = this.documentElement; return h ? h.children.filter(function (n) { return n._tag === 'head'; })[0] || null : null; });
__defGet(document, 'body', function () { var h = this.documentElement; return h ? h.children.filter(function (n) { return n._tag === 'body'; })[0] || null : null; });
__defGet(document, 'title', function () { var t = this.querySelector('title'); return t ? t.textContent : ''; }, function (v) { var t = this.querySelector('title'); if (t) t.textContent = v; });
__defGet(document, 'scrollingElement', function () { return this.documentElement; });
__defGet(document, 'images', function () { return this.getElementsByTagName('img'); });
__defGet(document, 'scripts', function () { return this.getElementsByTagName('script'); });
__defGet(document, 'forms', function () { return this.getElementsByTagName('form'); });
__defGet(document, 'links', function () { return this.getElementsByTagName('a'); });
document.activeElement = null;
document.implementation = { createHTMLDocument: function () { return document; } };

G.getComputedStyle = function (el, pseudo) {
  __ensureLayout();
  return new Proxy({}, {
    get: function (t, p) {
      if (typeof p !== 'string') return undefined;
      if (p === 'getPropertyValue') return function (k) { return __csValue(el, k); };
      return __csValue(el, p.indexOf('-') >= 0 ? p : __kebab(p));
    }
  });
};
function __csValue(el, k) {
  var cs = el && el._cs; if (!cs) return '';
  var b = el._box;
  if (k === 'width' && b) return (b.w - b.pl - b.pr - b.bl - b.br) + 'px';
  if (k === 'height' && b) return (b.h - b.pt - b.pb - b.bt - b.bb) + 'px';
  if (k === 'color' || k === 'background-color') { var c = cs[k === 'color' ? 'color' : 'bg']; return c ? (c[3] < 1 ? 'rgba(' + Math.round(c[0]) + ', ' + Math.round(c[1]) + ', ' + Math.round(c[2]) + ', ' + c[3] + ')' : 'rgb(' + Math.round(c[0]) + ', ' + Math.round(c[1]) + ', ' + Math.round(c[2]) + ')') : 'rgba(0, 0, 0, 0)'; }
  if (k === 'font-size') return cs.fontSize + 'px';
  if (k === 'opacity') return String(cs.opacity);
  var raw = cs._spec && cs._spec[k];
  if (raw !== undefined) return raw;
  return UA_DEFAULTS[k] || '';
}
G.matchMedia = function (q) { return { matches: __mediaOk(String(q)), media: String(q), addListener: function () {}, removeListener: function () {}, addEventListener: function () {}, removeEventListener: function () {}, onchange: null }; };
G.scrollTo = G.scroll = G.scrollBy = function () {};
G.focus = G.blur = function () {};
G.open = function () { return null; }; G.close = function () {}; G.print = function () {}; G.stop = function () {};
G.postMessage = function (data) { setTimeout(function () { var e = new Event('message'); e.data = data; e.origin = 'null'; e.source = G; G.dispatchEvent(e); }, 0); };
G.getSelection = function () { return { removeAllRanges: function () {}, addRange: function () {}, toString: function () { return ''; } }; };
G.MutationObserver = function (cb) { this.observe = function () {}; this.disconnect = function () {}; this.takeRecords = function () { return []; }; };
G.ResizeObserver = function (cb) { var self = this, els = []; this.observe = function (el) { els.push(el); setTimeout(function () { try { cb(els.map(function (e) { var r = e.getBoundingClientRect(); return { target: e, contentRect: r, contentBoxSize: [{ inlineSize: r.width, blockSize: r.height }] }; }), self); } catch (er) { __reportError(er); } }, 0); }; this.unobserve = function () {}; this.disconnect = function () {}; };
G.IntersectionObserver = function (cb) { var self = this; this.observe = function (el) { setTimeout(function () { cb([{ target: el, isIntersecting: true, intersectionRatio: 1 }], self); }, 0); }; this.unobserve = function () {}; this.disconnect = function () {}; };
G.DOMParser = function () { this.parseFromString = function (s) { var f = parseHTMLFragment(s); var d = { body: f, querySelector: function (q) { return f.querySelector(q); }, querySelectorAll: function (q) { return f.querySelectorAll(q); }, getElementById: function (id) { return f.querySelector('#' + id); }, documentElement: f }; return d; }; };
G.CSS = { supports: function () { return false; }, escape: function (s) { return String(s).replace(/[^\w-]/g, '\\$&'); } };
G.Worker = function () { throw new Error('Web Workers nao sao suportados no PS2'); };
G.WebSocket = function () { throw new Error('Sem rede no PS2'); };
G.XMLHttpRequest = function () {
  var x = this; x.readyState = 0; x.status = 0; x.responseText = ''; x.response = null; x.responseType = ''; x.onload = null; x.onreadystatechange = null; x.onerror = null;
  x.open = function (m, url) { x._url = url; x.readyState = 1; };
  x.setRequestHeader = function () {}; x.overrideMimeType = function () {}; x.getAllResponseHeaders = function () { return ''; }; x.getResponseHeader = function () { return null; };
  x.addEventListener = function (t, f) { x['on' + t] = f; }; x.abort = function () {};
  x.send = function () {
    var p = resolvePath(x._url, __docBase);
    setTimeout(function () {
      var ok = N.exists(p);
      x.readyState = 4; x.status = ok ? 200 : 404; x.statusText = ok ? 'OK' : 'Not Found';
      if (ok) {
        if (x.responseType === 'arraybuffer') x.response = N.readBin(p);
        else { x.responseText = N.readText(p) || ''; x.response = x.responseType === 'json' ? JSON.parse(x.responseText) : x.responseText; }
      }
      if (x.onreadystatechange) x.onreadystatechange({ target: x });
      if (ok && x.onload) x.onload({ target: x }); if (!ok && x.onerror) x.onerror({ target: x });
      if (x.onloadend) x.onloadend({ target: x });
    }, 0);
  };
};
function Response(body, path) { this._b = body; this._p = path; this.ok = body !== null; this.status = this.ok ? 200 : 404; this.statusText = this.ok ? 'OK' : 'Not Found'; this.url = path; this.headers = { get: function () { return null; }, has: function () { return false; } }; }
Response.prototype.text = function () { return Promise.resolve(N.readText(this._p) || ''); };
Response.prototype.json = function () { var p = this._p; return new Promise(function (ok, bad) { try { ok(JSON.parse(N.readText(p))); } catch (e) { bad(e); } }); };
Response.prototype.arrayBuffer = function () { return Promise.resolve(N.readBin(this._p)); };
Response.prototype.blob = function () { var p = this._p; return Promise.resolve({ _path: p, size: 0, type: '' }); };
Response.prototype.clone = function () { return new Response(this._b, this._p); };
G.Response = Response;
G.fetch = function (url) {
  var p = resolvePath(typeof url === 'object' && url.url ? url.url : String(url), __docBase);
  if (!N.exists(p)) {
    if (/^https?:/i.test(String(url))) return Promise.reject(new TypeError('Failed to fetch (sem internet no PS2): ' + url));
    return Promise.resolve(new Response(null, p));
  }
  return Promise.resolve(new Response(true, p));
};
G.URL = G.URL || function (u, b) { this.href = String(u); this.pathname = this.href; this.searchParams = new G.URLSearchParams(''); this.toString = function () { return this.href; }; };
G.URL.createObjectURL = function (b) { return b && b._path ? b._path : 'blob:none'; };
G.URL.revokeObjectURL = function () {};
G.URLSearchParams = G.URLSearchParams || function (s) {
  var m = {}; String(s || '').replace(/^\?/, '').split('&').forEach(function (kv) { if (!kv) return; var p = kv.split('='); m[decodeURIComponent(p[0])] = decodeURIComponent(p[1] || ''); });
  this.get = function (k) { return m[k] !== undefined ? m[k] : null; }; this.has = function (k) { return m[k] !== undefined; }; this.set = function (k, v) { m[k] = String(v); }; this.toString = function () { return Object.keys(m).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(m[k]); }).join('&'); };
};
G.Blob = function (parts, opt) { this.size = 0; this.type = (opt && opt.type) || ''; this._parts = parts; };
G.FileReader = function () { this.readAsDataURL = this.readAsText = this.readAsArrayBuffer = function () { var s = this; setTimeout(function () { s.result = ''; if (s.onload) s.onload({ target: s }); }, 0); }; };
G.TextEncoder = G.TextEncoder || function () { this.encode = function (s) { s = unescape(encodeURIComponent(String(s))); var a = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; }; };
G.TextDecoder = G.TextDecoder || function () { this.decode = function (a) { if (!a) return ''; a = new Uint8Array(a.buffer || a); var s = ''; for (var i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); try { return decodeURIComponent(escape(s)); } catch (e) { return s; } }; };
if (!G.atob) {
  var __b64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  G.btoa = function (s) { s = String(s); var o = ''; for (var i = 0; i < s.length; i += 3) { var a = s.charCodeAt(i), b = s.charCodeAt(i + 1), c = s.charCodeAt(i + 2); var n = (a << 16) | ((b || 0) << 8) | (c || 0); o += __b64[(n >> 18) & 63] + __b64[(n >> 12) & 63] + (isNaN(b) ? '=' : __b64[(n >> 6) & 63]) + (isNaN(c) ? '=' : __b64[n & 63]); } return o; };
  G.atob = function (s) { s = String(s).replace(/[^A-Za-z0-9+/]/g, ''); var o = ''; for (var i = 0; i < s.length; i += 4) { var n = (__b64.indexOf(s[i]) << 18) | (__b64.indexOf(s[i + 1]) << 12) | ((__b64.indexOf(s[i + 2]) & 63) << 6) | (__b64.indexOf(s[i + 3]) & 63); o += String.fromCharCode((n >> 16) & 255); if (s[i + 2]) o += String.fromCharCode((n >> 8) & 255); if (s[i + 3]) o += String.fromCharCode(n & 255); } return o; };
}
G.structuredClone = G.structuredClone || function (o) { return JSON.parse(JSON.stringify(o)); };
G.crypto = { getRandomValues: function (a) { for (var i = 0; i < a.length; i++) a[i] = Math.floor(Math.random() * 256); return a; }, randomUUID: function () { return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) { var r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }); } };

/* localStorage -> cartao de memoria (gravacao adiada) */
var __lsData = {};
/* cada jogo tem o seu arquivo no cartao (mc0:/HTML2PS2/LS_<hash do titulo>.JSN); antes da v1.3 todos usavam 'ls' */
var __lsKey = (function () { var t = String((MANIFEST && MANIFEST.title) || ''); if (!t) return 'ls'; var h = 0x811c9dc5; for (var i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return 'LS_' + ('0000000' + h.toString(16).toUpperCase()).slice(-8); })();
try { var __lsRaw = N.load(__lsKey); if (!__lsRaw && __lsKey !== 'ls') __lsRaw = N.load('ls'); if (__lsRaw) __lsData = JSON.parse(__lsRaw); } catch (e) { __lsData = {}; }
var __lsDirtyAt = 0;
function __lsTouch() { __lsDirtyAt = N.now() || 1; }
function __lsFlush(now) { if (__lsDirtyAt && now - __lsDirtyAt > 1500) { __lsDirtyAt = 0; N.save(__lsKey, JSON.stringify(__lsData)); } }
function __mkStorage(data, persist) {
  var api = {
    getItem: function (k) { k = String(k); return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null; },
    setItem: function (k, v) { data[String(k)] = String(v); if (persist) __lsTouch(); },
    removeItem: function (k) { delete data[String(k)]; if (persist) __lsTouch(); },
    clear: function () { for (var k in data) delete data[k]; if (persist) __lsTouch(); },
    key: function (i) { return Object.keys(data)[i] || null; }
  };
  return new Proxy(data, {
    get: function (t, p) { if (api[p]) return api[p]; if (p === 'length') return Object.keys(data).length; if (typeof p === 'string' && Object.prototype.hasOwnProperty.call(data, p)) return data[p]; return undefined; },
    set: function (t, p, v) { api.setItem(p, v); return true; },
    deleteProperty: function (t, p) { api.removeItem(p); return true; }
  });
}
G.localStorage = __mkStorage(__lsData, true);
G.sessionStorage = __mkStorage({}, false);
G.indexedDB = undefined;

/* ---------- parser de HTML ---------- */
var __ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', copy: '\u00a9', reg: '\u00ae', trade: '\u2122', hellip: '\u2026', mdash: '\u2014', ndash: '\u2013', laquo: '\u00ab', raquo: '\u00bb', middot: '\u00b7', bull: '\u2022', times: '\u00d7', divide: '\u00f7', deg: '\u00b0', euro: '\u20ac', pound: '\u00a3', yen: '\u00a5', cent: '\u00a2', sect: '\u00a7', para: '\u00b6', iexcl: '\u00a1', iquest: '\u00bf', larr: '\u2190', rarr: '\u2192', uarr: '\u2191', darr: '\u2193', hearts: '\u2665', spades: '\u2660', clubs: '\u2663', diams: '\u2666', star: '\u2606', check: '\u2713', lsquo: '\u2018', rsquo: '\u2019', ldquo: '\u201c', rdquo: '\u201d', frac12: '\u00bd', frac14: '\u00bc', frac34: '\u00be', sup2: '\u00b2', sup3: '\u00b3', plusmn: '\u00b1', micro: '\u00b5', ordf: '\u00aa', ordm: '\u00ba' };
'Agrave:c0 Aacute:c1 Acirc:c2 Atilde:c3 Auml:c4 Aring:c5 AElig:c6 Ccedil:c7 Egrave:c8 Eacute:c9 Ecirc:ca Euml:cb Igrave:cc Iacute:cd Icirc:ce Iuml:cf ETH:d0 Ntilde:d1 Ograve:d2 Oacute:d3 Ocirc:d4 Otilde:d5 Ouml:d6 Oslash:d8 Ugrave:d9 Uacute:da Ucirc:db Uuml:dc Yacute:dd THORN:de szlig:df agrave:e0 aacute:e1 acirc:e2 atilde:e3 auml:e4 aring:e5 aelig:e6 ccedil:e7 egrave:e8 eacute:e9 ecirc:ea euml:eb igrave:ec iacute:ed icirc:ee iuml:ef eth:f0 ntilde:f1 ograve:f2 oacute:f3 ocirc:f4 otilde:f5 ouml:f6 oslash:f8 ugrave:f9 uacute:fa ucirc:fb uuml:fc yacute:fd thorn:fe yuml:ff'.split(' ').forEach(function (p) { var a = p.split(':'); __ENT[a[0]] = String.fromCharCode(parseInt(a[1], 16)); });
function decodeEntities(s) {
  if (s.indexOf('&') < 0) return s;
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);?/gi, function (m, e) {
    if (e[0] === '#') { var c = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); try { return String.fromCodePoint(c); } catch (er) { return m; } }
    return __ENT[e] !== undefined ? __ENT[e] : m;
  });
}
var __RAW = { script: 1, style: 1, textarea: 1, title: 1, xmp: 1, noscript: 1 };
var __AUTOCLOSE_P = /^(address|article|aside|blockquote|div|dl|fieldset|footer|form|h[1-6]|header|hr|menu|nav|ol|p|pre|section|table|ul)$/;
function parseHTMLInto(root, html, fromDoc) {
  var stack = [root], i = 0, len = html.length;
  function top() { return stack[stack.length - 1]; }
  function closeTo(tag) {
    for (var k = stack.length - 1; k > 0; k--) if (stack[k]._tag === tag) { stack.length = k; return true; }
    return false;
  }
  while (i < len) {
    var lt = html.indexOf('<', i);
    if (lt < 0) lt = len;
    if (lt > i) { top().appendChild(new Text(decodeEntities(html.slice(i, lt)))); i = lt; continue; }
    if (html.startsWith('<!--', i)) { var e = html.indexOf('-->', i + 4); if (e < 0) e = len; top().appendChild(new Comment(html.slice(i + 4, e))); i = e + 3; continue; }
    if (html[i + 1] === '!' || html[i + 1] === '?') { var e2 = html.indexOf('>', i); i = e2 < 0 ? len : e2 + 1; continue; }
    if (html[i + 1] === '/') {
      var m = /^<\/\s*([a-zA-Z][\w:-]*)[^>]*>/.exec(html.slice(i, i + 200));
      if (m) { var tg = m[1].toLowerCase(); if (tg !== 'html' && tg !== 'body' && tg !== 'head') closeTo(tg); else if (tg === 'head') closeTo('head'); i += m[0].length; continue; }
      top().appendChild(new Text('<')); i++; continue;
    }
    var mt = /^<([a-zA-Z][\w:-]*)/.exec(html.slice(i, i + 64));
    if (!mt) { top().appendChild(new Text('<')); i++; continue; }
    var tag = mt[1].toLowerCase();
    i += mt[0].length;
    /* atributos */
    var attrs = {}, selfClose = false;
    for (;;) {
      while (i < len && /\s/.test(html[i])) i++;
      if (i >= len) break;
      if (html[i] === '>') { i++; break; }
      if (html[i] === '/' && html[i + 1] === '>') { selfClose = true; i += 2; break; }
      if (html[i] === '/') { i++; continue; }
      var ma = /^([^\s=>\/]+)/.exec(html.slice(i, i + 256));
      if (!ma) { i++; continue; }
      var an = ma[1].toLowerCase(); i += ma[0].length;
      while (i < len && /\s/.test(html[i])) i++;
      var av = '';
      if (html[i] === '=') {
        i++; while (i < len && /\s/.test(html[i])) i++;
        var q = html[i];
        if (q === '"' || q === "'") { var qe = html.indexOf(q, i + 1); if (qe < 0) qe = len; av = html.slice(i + 1, qe); i = qe + 1; }
        else { var mu = /^[^\s>]*/.exec(html.slice(i)); av = mu[0]; i += av.length; }
      }
      if (attrs[an] === undefined) attrs[an] = decodeEntities(av);
    }
    if (tag === 'html' || tag === 'head' || tag === 'body') {
      var ex = fromDoc ? (tag === 'html' ? document.documentElement : (tag === 'head' ? document.head : document.body)) : null;
      if (ex) {
        for (var k1 in attrs) ex.setAttribute(k1, attrs[k1]);
        if (tag !== 'html') { stack = [root, document.documentElement, ex]; }
        continue;
      }
      if (!fromDoc) continue;
    }
    /* fechamentos implicitos */
    if (tag === 'li') { for (var s1 = stack.length - 1; s1 > 0; s1--) { var tt = stack[s1]._tag; if (tt === 'li') { stack.length = s1; break; } if (tt === 'ul' || tt === 'ol') break; } }
    if (tag === 'option') { if (top()._tag === 'option') stack.pop(); }
    if (tag === 'p' || __AUTOCLOSE_P.test(tag)) { if (top()._tag === 'p') stack.pop(); }
    if ((tag === 'td' || tag === 'th') && (top()._tag === 'td' || top()._tag === 'th')) stack.pop();
    if (tag === 'tr') closeTo('tr');
    var el = document.createElement(tag);
    for (var k2 in attrs) el.setAttribute(k2, attrs[k2]);
    el._fromHTML = !!fromDoc;
    if (tag === 'script' && !fromDoc) el._executed = true;
    top().appendChild(el);
    if (__RAW[tag] && !selfClose) {
      var endRe = new RegExp('</' + tag + '\\s*>', 'i');
      var rest = html.slice(i);
      var me = endRe.exec(rest);
      var raw = me ? rest.slice(0, me.index) : rest;
      if (raw) el.appendChild(new Text(tag === 'textarea' || tag === 'title' ? decodeEntities(raw) : raw));
      i += me ? me.index + me[0].length : rest.length;
      continue;
    }
    if (!selfClose && !__VOID[tag]) stack.push(el);
  }
}
function parseHTMLFragment(html) {
  var f = document.createDocumentFragment();
  var wasBooting = __booting; __booting = true;
  try { parseHTMLInto(f, html, false); } finally { __booting = wasBooting; }
  return f;
}
var __booting = true;
