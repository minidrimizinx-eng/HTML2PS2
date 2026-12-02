/* ==== v2.1 compatibilidade: DOM (classes, history, custom elements, shadow DOM, MutationObserver,
   Range/Selection/TreeWalker, Web Animations, CSSOM) ==== */

/* ---------- location + history de verdade (hash, pushState, popstate, hashchange) ---------- */
(function () {
  var L = G.location, cur = null, initHref = null;
  function U() { if (!cur) { cur = new URL('file:///' + String(__docBase || 'index.html').replace(/^\/+/, '')); initHref = cur.href; } return cur; }
  var entries = [{ state: null, url: null }], idx = 0;
  function entryURL(e) { return e.url || (U(), initHref); }
  function fireNav(oldHref, state, hashOnly) {
    setTimeout(function () {
      G.dispatchEvent(new PopStateEvent('popstate', { state: state }));
      var o = new URL(oldHref), n = U();
      if (o.hash !== n.hash || hashOnly) G.dispatchEvent(new HashChangeEvent('hashchange', { oldURL: oldHref, newURL: n.href }));
    }, 0);
  }
  function nav(u, replace) {
    var old = U(), nu = new URL(String(u), old.href);
    if (nu.href.split('#')[0] === old.href.split('#')[0] && (nu.hash || String(u).indexOf('#') >= 0 || nu.href === old.href)) {
      if (nu.href === old.href) return;
      var oldHref = old.href;
      if (replace) entries[idx] = { state: null, url: nu.href }; else { entries.splice(idx + 1); entries.push({ state: null, url: nu.href }); idx++; }
      cur = nu;
      fireNav(oldHref, null, true);
      return;
    }
    if (nu.href.split('#')[0].split('?')[0] === old.href.split('#')[0].split('?')[0]) { N.log('[html2ps2] location -> ' + nu.href + ': reiniciando o jogo'); __h2pReload(); return; }
    N.log('[aviso] navegacao para ' + nu.href + ' ignorada (no PS2 o jogo e uma pagina so)');
  }
  ['href', 'protocol', 'host', 'hostname', 'port', 'pathname', 'search', 'hash', 'origin'].forEach(function (k) {
    Object.defineProperty(L, k, {
      get: function () { return U()[k]; },
      set: function (v) { if (k === 'origin') return; if (k === 'href') { nav(v); return; } var u = new URL(U().href); u[k] = v; nav(u.href); },
      enumerable: true, configurable: true
    });
  });
  L.assign = function (u) { nav(u); }; L.replace = function (u) { nav(u, true); };
  L.toString = function () { return U().href; }; L.valueOf = function () { return L; };
  L.ancestorOrigins = { length: 0, item: function () { return null; }, contains: function () { return false; } };
  G.history = {
    get length() { return entries.length; },
    get state() { return entries[idx].state; },
    scrollRestoration: 'auto',
    pushState: function (state, title, url) { var s = __sclone(state, new Map()); var nu = url == null ? U() : new URL(String(url), U().href); entries.splice(idx + 1); entries.push({ state: s, url: nu.href }); idx++; cur = nu; },
    replaceState: function (state, title, url) { var s = __sclone(state, new Map()); var nu = url == null ? U() : new URL(String(url), U().href); entries[idx] = { state: s, url: nu.href }; cur = nu; },
    go: function (n) {
      n = n | 0; if (!n) { __h2pReload(); return; }
      var ni = idx + n; if (ni < 0 || ni >= entries.length) return;
      setTimeout(function () { var oldHref = U().href; idx = ni; cur = new URL(entryURL(entries[idx])); var o = new URL(oldHref); G.dispatchEvent(new PopStateEvent('popstate', { state: entries[idx].state })); if (o.hash !== cur.hash) G.dispatchEvent(new HashChangeEvent('hashchange', { oldURL: oldHref, newURL: cur.href })); }, 0);
    },
    back: function () { this.go(-1); }, forward: function () { this.go(1); }
  };
  G.History = function History() {}; G.Location = function Location() {};
  __defGet(document, 'URL', function () { return U().href; });
  __defGet(document, 'documentURI', function () { return U().href; });
  __defGet(document, 'baseURI', function () { return U().href; });
  document.domain = '';
  __defGet(Node.prototype, 'baseURI', function () { return U().href; });
})();

/* ---------- colecoes e interfaces (instanceof funciona com os arrays do runtime) ---------- */
function __iface(name, test, proto) {
  var C = function () { throw new TypeError('Illegal constructor'); };
  Object.defineProperty(C, 'name', { value: name });
  if (proto) C.prototype = proto;
  Object.defineProperty(C, Symbol.hasInstance, { value: test });
  G[name] = C; return C;
}
function __isNodeArr(o) { return Array.isArray(o) && (o.length === 0 || (o[0] != null && typeof o[0].nodeType === 'number')); }
__iface('NodeList', __isNodeArr);
__iface('HTMLCollection', __isNodeArr);
__iface('RadioNodeList', __isNodeArr);
__iface('HTMLAllCollection', __isNodeArr);
__iface('DOMTokenList', function (o) { return !!o && typeof o.toggle === 'function' && typeof o.contains === 'function' && typeof o.add === 'function'; });
__iface('CSSStyleDeclaration', function (o) { return !!o && typeof o.setProperty === 'function' && typeof o.getPropertyValue === 'function'; });
__iface('CSS2Properties', function (o) { return !!o && typeof o.setProperty === 'function' && typeof o.getPropertyValue === 'function'; });
__iface('DOMStringMap', function (o) { return false; });
__iface('NamedNodeMap', function (o) { return Array.isArray(o) && typeof o.getNamedItem === 'function'; });
__iface('Attr', function (o) { return !!o && o.nodeType === 2; });
__iface('DOMStringList', function (o) { return Array.isArray(o) && typeof o.contains === 'function'; });
G.DocumentType = function DocumentType() {};
document.doctype = Object.assign(Object.create(G.DocumentType.prototype), { nodeType: 10, name: 'html', publicId: '', systemId: '', nodeName: 'html' });

/* atributos como objetos Attr / NamedNodeMap */
function __mkAttr(el, k) {
  return { nodeType: 2, name: k, localName: k, nodeName: k, prefix: null, namespaceURI: null, specified: true, ownerElement: el, ownerDocument: document,
    get value() { return el ? el._attrs[k] : this._v; }, set value(v) { if (el) el.setAttribute(k, v); else this._v = String(v); },
    get nodeValue() { return this.value; }, set nodeValue(v) { this.value = v; }, get textContent() { return this.value; } };
}
__defGet(Element.prototype, 'attributes', function () {
  var el = this, a = Object.keys(this._attrs).map(function (k) { return __mkAttr(el, k); });
  a.getNamedItem = function (n) { n = String(n).toLowerCase(); return el._attrs[n] === undefined ? null : __mkAttr(el, n); };
  a.getNamedItemNS = function (ns, n) { return a.getNamedItem(n); };
  a.setNamedItem = function (at) { var old = a.getNamedItem(at.name); el.setAttribute(at.name, at.value); return old; };
  a.removeNamedItem = function (n) { var old = a.getNamedItem(n); if (!old) throw new DOMException("atributo '" + n + "' nao existe", 'NotFoundError'); el.removeAttribute(n); return old; };
  a.forEach(function (at) { if (!(at.name in a) && !/^\d/.test(at.name)) a[at.name] = at; });
  return a;
});
Element.prototype.getAttributeNode = function (n) { n = String(n).toLowerCase(); return this._attrs[n] === undefined ? null : __mkAttr(this, n); };
Element.prototype.getAttributeNodeNS = function (ns, n) { return this.getAttributeNode(n); };
Element.prototype.setAttributeNode = Element.prototype.setAttributeNodeNS = function (at) { var old = this.getAttributeNode(at.name); this.setAttribute(at.name, at.value); return old; };
Element.prototype.removeAttributeNode = function (at) { this.removeAttribute(at.name); return at; };
Element.prototype.removeAttributeNS = function (ns, n) { this.removeAttribute(n); };
Element.prototype.hasAttributeNS = function (ns, n) { return this.hasAttribute(n); };
document.createAttribute = document.createAttributeNS = function (a, b) { var at = __mkAttr(null, String(b === undefined ? a : b).toLowerCase()); at._v = ''; return at; };

/* ---------- CharacterData / Text / Comment ---------- */
function CharacterData() { throw new TypeError('Illegal constructor'); }
CharacterData.prototype = Object.create(Node.prototype);
CharacterData.prototype.constructor = CharacterData;
Object.setPrototypeOf(Text.prototype, CharacterData.prototype);
Object.setPrototypeOf(Comment.prototype, CharacterData.prototype);
__defGet(CharacterData.prototype, 'length', function () { return this.data.length; });
CharacterData.prototype._setData = function (v) { var old = this.data; this.data = v; __touch(); __invalidateAll(); if (__moCount) __moQueue(this, 'characterData', { oldValue: old }); };
CharacterData.prototype.appendData = function (s) { this._setData(this.data + String(s)); };
CharacterData.prototype.insertData = function (o, s) { this._setData(this.data.slice(0, o) + String(s) + this.data.slice(o)); };
CharacterData.prototype.deleteData = function (o, c) { this._setData(this.data.slice(0, o) + this.data.slice(o + c)); };
CharacterData.prototype.replaceData = function (o, c, s) { this._setData(this.data.slice(0, o) + String(s) + this.data.slice(o + c)); };
CharacterData.prototype.substringData = function (o, c) { if (o > this.data.length) throw new DOMException('offset invalido', 'IndexSizeError'); return this.data.substr(o, c); };
Text.prototype.splitText = function (off) {
  if (off > this.data.length) throw new DOMException('offset invalido', 'IndexSizeError');
  var n = document.createTextNode(this.data.slice(off)); this._setData(this.data.slice(0, off));
  if (this.parentNode) this.parentNode.insertBefore(n, this.nextSibling);
  return n;
};
__defGet(Text.prototype, 'wholeText', function () { var s = this, t = ''; while (s.previousSibling && s.previousSibling.nodeType === 3) s = s.previousSibling; while (s && s.nodeType === 3) { t += s.data; s = s.nextSibling; } return t; });
Text.prototype.assignedSlot = null;
G.CharacterData = CharacterData;
G.CDATASection = function CDATASection() { throw new TypeError('Illegal constructor'); }; G.CDATASection.prototype = Object.create(Text.prototype);
G.ProcessingInstruction = function ProcessingInstruction() { throw new TypeError('Illegal constructor'); }; G.ProcessingInstruction.prototype = Object.create(CharacterData.prototype);
document.createCDATASection = function (d) { var t = document.createTextNode(d); Object.setPrototypeOf(t, G.CDATASection.prototype); return t; };
document.createProcessingInstruction = function (target, d) { var c = document.createComment('?' + target + ' ' + d + '?'); Object.setPrototypeOf(c, G.ProcessingInstruction.prototype); c.target = target; return c; };

/* ---------- DocumentFragment, <template> ---------- */
function DocumentFragment() { return document.createDocumentFragment(); }
DocumentFragment.prototype = Object.create(Node.prototype);
DocumentFragment.prototype.constructor = DocumentFragment;
DocumentFragment.prototype.nodeName = '#document-fragment';
DocumentFragment.prototype.getElementById = function (id) { id = String(id); return __walk(this, function (n) { return n._attrs.id === id; }); };
G.DocumentFragment = DocumentFragment;
document.createDocumentFragment = function () { var f = Object.create(DocumentFragment.prototype); __initNode(f, 11); return f; };
var __serialize0 = __serialize;
__serialize = function (n) {
  if (n.nodeType === 1 && n._tag === 'template' && n._content) {
    var s = __serialize0(n), i = s.lastIndexOf('</template>');
    return s.slice(0, i) + n._content.childNodes.map(__serialize).join('') + s.slice(i);
  }
  return __serialize0(n);
};
function __defElem2(name, tags, parentProto, proto) {
  var C = function () { throw new TypeError('Illegal constructor'); };
  C.prototype = Object.create(parentProto || Element.prototype);
  C.prototype.constructor = C;
  if (proto) Object.getOwnPropertyNames(proto).forEach(function (k) { Object.defineProperty(C.prototype, k, Object.getOwnPropertyDescriptor(proto, k)); });
  Object.defineProperty(C, 'name', { value: name });
  if (!G[name] || G[name] === Element || G[name] === G.HTMLElement) G[name] = C;
  tags.forEach(function (t) { if (!__elemClasses[t] || __elemClasses[t] === G.HTMLElement) __elemClasses[t] = C; });
  return C;
}
__defElem2('HTMLTemplateElement', ['template'], null, {
  get content() {
    if (!this._content) Object.defineProperty(this, '_content', { value: document.createDocumentFragment(), writable: true, configurable: true });
    if (this.childNodes.length) { var kids = this.childNodes.slice(); for (var i = 0; i < kids.length; i++) this._content.appendChild(kids[i]); }
    return this._content;
  },
  get innerHTML() { return this.content.childNodes.map(__serialize).join(''); },
  set innerHTML(v) { var c = this.content; c._removeAll(); c.appendChild(parseHTMLFragment(v == null ? '' : String(v))); },
  cloneNode: function (deep) { var n = Node.prototype.cloneNode.call(this, false); if (deep) n.content.appendChild(this.content.cloneNode(true)); return n; },
  shadowRootMode: ''
});
document.addEventListener('DOMContentLoaded', function () { document.getElementsByTagName('template').forEach(function (t) { t.content; }); }, true);

/* ---------- outros elementos HTML ---------- */
(function () {
  var rs = __reflectStr, rn = __reflectNum;
  function rb(n) { return { get: function () { return this._attrs[n] !== undefined; }, set: function (v) { if (v) this.setAttribute(n, ''); else this.removeAttribute(n); }, configurable: true }; }
  function def(name, tags, props, parent) { var o = {}; Object.getOwnPropertyNames(props).forEach(function (k) { var ds = Object.getOwnPropertyDescriptor(props, k), d = ds.value; if (ds.get || ds.set) Object.defineProperty(o, k, ds); else if (d && typeof d === 'object' && (d.get || d.set)) Object.defineProperty(o, k, d); else o[k] = d; }); return __defElem2(name, tags, parent, o); }
  def('HTMLDialogElement', ['dialog'], {
    open: rb('open'), returnValue: '', closedBy: 'any',
    show: function () { this.setAttribute('open', ''); },
    showModal: function () { this.setAttribute('open', ''); this._modal = true; var f = this.querySelector('[autofocus]') || this.querySelector('button,input,select,textarea'); if (f && f.focus) f.focus(); },
    close: function (rv) { if (!this.hasAttribute('open')) return; if (rv !== undefined) this.returnValue = String(rv); this.removeAttribute('open'); this._modal = false; var self = this; setTimeout(function () { self.dispatchEvent(new Event('close')); }, 0); },
    requestClose: function (rv) { var e = new Event('cancel', { cancelable: true }); this.dispatchEvent(e); if (!e.defaultPrevented) this.close(rv); }
  });
  def('HTMLDetailsElement', ['details'], { get open() { return this._attrs.open !== undefined; }, set open(v) { var was = this.open; if (v) this.setAttribute('open', ''); else this.removeAttribute('open'); if (was !== !!v) { var self = this; setTimeout(function () { self.dispatchEvent(new ToggleEvent('toggle', { oldState: was ? 'open' : 'closed', newState: v ? 'open' : 'closed' })); }, 0); } }, name: rs('name') });
  def('HTMLProgressElement', ['progress'], { get value() { return parseFloat(this._attrs.value) || 0; }, set value(v) { this.setAttribute('value', +v); }, get max() { return parseFloat(this._attrs.max) || 1; }, set max(v) { this.setAttribute('max', +v); }, get position() { return this._attrs.value === undefined ? -1 : this.value / this.max; }, get labels() { return []; } });
  def('HTMLMeterElement', ['meter'], { get value() { return parseFloat(this._attrs.value) || 0; }, set value(v) { this.setAttribute('value', +v); }, get min() { return parseFloat(this._attrs.min) || 0; }, set min(v) { this.setAttribute('min', +v); }, get max() { return this._attrs.max !== undefined ? parseFloat(this._attrs.max) : 1; }, set max(v) { this.setAttribute('max', +v); }, low: 0, high: 1, optimum: 0.5 });
  def('HTMLOutputElement', ['output'], { get value() { return this.textContent; }, set value(v) { this.textContent = v; }, get defaultValue() { return this.textContent; }, name: rs('name'), type: 'output' });
  if (G.HTMLInputElement) {
    def('HTMLTextAreaElement', ['textarea'], { rows: rn('rows', 2), cols: rn('cols', 20), wrap: rs('wrap'), get type() { return 'textarea'; }, get textLength() { return this.value.length; }, get defaultValue() { return this.textContent; }, set defaultValue(v) { this.textContent = v; } }, G.HTMLInputElement.prototype);
  }
  def('HTMLSlotElement', ['slot'], { name: rs('name'), assignedNodes: function (o) { return (this._assigned || []).slice(); }, assignedElements: function (o) { return (this._assigned || []).filter(function (n) { return n.nodeType === 1; }); }, assign: function () { this._assigned = Array.prototype.slice.call(arguments); } });
  def('HTMLTableRowElement', ['tr'], { get cells() { return this.children.filter(function (c) { return c._tag === 'td' || c._tag === 'th'; }); }, get rowIndex() { var t = this.closest('table'); return t ? t.rows.indexOf(this) : -1; }, get sectionRowIndex() { return this.parentNode ? this.parentNode.children.indexOf(this) : -1; }, insertCell: function (i) { var c = document.createElement('td'); var cells = this.cells; if (i === undefined || i < 0 || i >= cells.length) this.appendChild(c); else this.insertBefore(c, cells[i]); return c; }, deleteCell: function (i) { var c = this.cells[i < 0 ? this.cells.length - 1 : i]; if (c) c.remove(); } });
  def('HTMLTableCellElement', ['td', 'th'], { colSpan: rn('colspan', 1), rowSpan: rn('rowspan', 1), get cellIndex() { return this.parentNode && this.parentNode.cells ? this.parentNode.cells.indexOf(this) : -1; }, headers: rs('headers'), scope: rs('scope'), abbr: rs('abbr') });
  var rowsOf = function (n) { var out = []; n.children.forEach(function (c) { if (c._tag === 'tr') out.push(c); else if (/^(thead|tbody|tfoot)$/.test(c._tag)) c.children.forEach(function (r) { if (r._tag === 'tr') out.push(r); }); }); return out; };
  def('HTMLTableSectionElement', ['thead', 'tbody', 'tfoot'], { get rows() { return rowsOf(this); }, insertRow: function (i) { var r = document.createElement('tr'); var rows = this.rows; if (i === undefined || i < 0 || i >= rows.length) this.appendChild(r); else this.insertBefore(r, rows[i]); return r; }, deleteRow: function (i) { var r = this.rows[i < 0 ? this.rows.length - 1 : i]; if (r) r.remove(); } });
  if (G.HTMLTableElement) {
    var TP = G.HTMLTableElement.prototype;
    Object.defineProperty(TP, 'rows', { get: function () { return rowsOf(this); }, configurable: true });
    Object.defineProperty(TP, 'tBodies', { get: function () { return this.children.filter(function (c) { return c._tag === 'tbody'; }); }, configurable: true });
    Object.defineProperty(TP, 'tHead', { get: function () { return this.children.find(function (c) { return c._tag === 'thead'; }) || null; }, configurable: true });
    Object.defineProperty(TP, 'tFoot', { get: function () { return this.children.find(function (c) { return c._tag === 'tfoot'; }) || null; }, configurable: true });
    Object.defineProperty(TP, 'caption', { get: function () { return this.children.find(function (c) { return c._tag === 'caption'; }) || null; }, configurable: true });
    TP.insertRow = function (i) { var r = document.createElement('tr'), rows = this.rows; if (i === undefined || i < 0 || i >= rows.length) { var b = this.tBodies[this.tBodies.length - 1] || this; b.appendChild(r); } else rows[i].parentNode.insertBefore(r, rows[i]); return r; };
    TP.deleteRow = function (i) { var r = this.rows[i < 0 ? this.rows.length - 1 : i]; if (r) r.remove(); };
    TP.createTHead = function () { return this.tHead || this.insertBefore(document.createElement('thead'), this.firstChild); };
    TP.createTBody = function () { return this.appendChild(document.createElement('tbody')); };
    TP.createTFoot = function () { return this.tFoot || this.appendChild(document.createElement('tfoot')); };
    TP.createCaption = function () { return this.caption || this.insertBefore(document.createElement('caption'), this.firstChild); };
    TP.deleteTHead = function () { if (this.tHead) this.tHead.remove(); }; TP.deleteTFoot = function () { if (this.tFoot) this.tFoot.remove(); }; TP.deleteCaption = function () { if (this.caption) this.caption.remove(); };
  }
  def('HTMLTableCaptionElement', ['caption'], {}); def('HTMLTableColElement', ['col', 'colgroup'], { span: rn('span', 1) });
  def('HTMLFieldSetElement', ['fieldset'], { disabled: rb('disabled'), name: rs('name'), get elements() { return this.querySelectorAll('input,select,textarea,button'); }, type: 'fieldset' });
  def('HTMLLegendElement', ['legend'], {}); def('HTMLOptGroupElement', ['optgroup'], { label: rs('label'), disabled: rb('disabled') });
  def('HTMLDataListElement', ['datalist'], { get options() { return this.querySelectorAll('option'); } });
  def('HTMLPreElement', ['pre', 'listing', 'xmp'], {}); def('HTMLQuoteElement', ['blockquote', 'q'], { cite: rs('cite') }); def('HTMLModElement', ['ins', 'del'], { cite: rs('cite'), dateTime: rs('datetime') });
  def('HTMLPictureElement', ['picture'], {}); def('HTMLSourceElement', ['source'], { src: rs('src'), type: rs('type'), srcset: rs('srcset'), media: rs('media'), sizes: rs('sizes') });
  def('HTMLTrackElement', ['track'], { src: rs('src'), kind: rs('kind'), label: rs('label'), srclang: rs('srclang'), readyState: 0, track: null });
  def('HTMLEmbedElement', ['embed'], { src: rs('src'), type: rs('type') }); def('HTMLObjectElement', ['object'], { data: rs('data'), type: rs('type'), name: rs('name'), contentDocument: null, contentWindow: null });
  def('HTMLParamElement', ['param'], { name: rs('name'), value: rs('value') }); def('HTMLMapElement', ['map'], { name: rs('name'), get areas() { return this.querySelectorAll('area'); } });
  def('HTMLAreaElement', ['area'], { href: rs('href'), alt: rs('alt'), coords: rs('coords'), shape: rs('shape') });
  def('HTMLTimeElement', ['time'], { dateTime: rs('datetime') }); def('HTMLDataElement', ['data'], { value: rs('value') });
  def('HTMLMenuElement', ['menu'], {}); def('HTMLDListElement', ['dl'], {}); def('HTMLDivElement', ['center'], {});
  def('HTMLMetaElement', ['meta'], { name: rs('name'), content: rs('content'), httpEquiv: rs('http-equiv'), charset: rs('charset') });
  def('HTMLTitleElement', ['title'], { get text() { return this.textContent; }, set text(v) { this.textContent = v; } });
  def('HTMLBaseElement', ['base'], { href: rs('href'), target: rs('target') });
  def('HTMLFontElement', ['font'], { color: rs('color'), face: rs('face'), size: rs('size') });
  def('HTMLMarqueeElement', ['marquee'], { start: function () {}, stop: function () {} });
  def('HTMLUnknownElement', [], {});
  def('HTMLFrameSetElement', ['frameset'], {}); def('HTMLFrameElement', ['frame'], {});
  def('HTMLNoScriptElement', [], {});
  G.HTMLFormControlsCollection = G.HTMLCollection; G.HTMLOptionsCollection = G.HTMLCollection;
  if (G.HTMLOptionElement) {
    G.Option = function Option(text, value, defSel, sel) { var o = document.createElement('option'); if (text !== undefined) o.textContent = String(text); if (value !== undefined) o.setAttribute('value', String(value)); if (defSel) o.setAttribute('selected', ''); if (sel) o.selected = true; return o; };
    G.Option.prototype = G.HTMLOptionElement.prototype;
  }
  G.Audio = G.Audio || function Audio(src) { var a = document.createElement('audio'); if (src !== undefined) a.src = src; return a; };
})();
UA_SHEET += 'dialog{display:none;position:fixed;left:15%;right:15%;top:20%;background-color:#fff;color:#000;border:3px solid #000;padding:16px;z-index:2147483000}dialog[open]{display:block}slot{display:inline}summary{display:block}progress,meter{display:inline-block;width:160px;height:16px}';

/* ---------- SVG: classes e utilitarios (getBBox, createSVGPoint, ...) ---------- */
(function () {
  function SVGElement() { throw new TypeError('Illegal constructor'); }
  SVGElement.prototype = Object.create(Element.prototype); SVGElement.prototype.constructor = SVGElement;
  G.SVGElement = SVGElement;
  var len = function (n) { return { get: function () { var el = this, a = function () { var v = el._attrs[n]; return { value: parseFloat(v) || 0, valueAsString: v || '0', unitType: 1, newValueSpecifiedUnits: function (u, x) { el.setAttribute(n, x); }, convertToSpecifiedUnits: function () {} }; }; return { get baseVal() { var o = a(); Object.defineProperty(o, 'value', { get: function () { return parseFloat(el._attrs[n]) || 0; }, set: function (x) { el.setAttribute(n, x); } }); return o; }, get animVal() { return a(); } }; }, configurable: true }; };
  var gfx = __defElem2('SVGGraphicsElement', [], SVGElement.prototype, {
    getBBox: function () { var r = this.getBoundingClientRect(); return new DOMRect(r.left, r.top, r.width, r.height); },
    getCTM: function () { return new DOMMatrix(); }, getScreenCTM: function () { var r = this.getBoundingClientRect(); return new DOMMatrix([1, 0, 0, 1, r.left, r.top]); },
    get ownerSVGElement() { var p = this.parentNode; while (p && p._tag !== 'svg') p = p.parentNode; return p || null; },
    get viewportElement() { return this.ownerSVGElement; },
    get transform() { return { baseVal: { numberOfItems: 0, consolidate: function () { return null; }, appendItem: function () {}, clear: function () {}, getItem: function () { return null; } } }; }
  });
  var geo = __defElem2('SVGGeometryElement', [], gfx.prototype, {
    getTotalLength: function () { var p = new Path2D(this._attrs.d || ''), L = 0, x = 0, y = 0; p._cmds.forEach(function (c) { var a = c[1]; if (c[0] === 'moveTo') { x = a[0]; y = a[1]; } else if (a.length >= 2) { var nx = a[a.length - 2], ny = a[a.length - 1]; L += Math.hypot(nx - x, ny - y); x = nx; y = ny; } }); return L; },
    getPointAtLength: function (d) { var p = new Path2D(this._attrs.d || ''), L = 0, x = 0, y = 0, res = null; p._cmds.forEach(function (c) { if (res) return; var a = c[1]; if (c[0] === 'moveTo') { x = a[0]; y = a[1]; return; } if (a.length < 2) return; var nx = a[a.length - 2], ny = a[a.length - 1], s = Math.hypot(nx - x, ny - y); if (L + s >= d && s > 0) { var t = (d - L) / s; res = new DOMPoint(x + (nx - x) * t, y + (ny - y) * t); } L += s; x = nx; y = ny; }); return res || new DOMPoint(x, y); },
    isPointInFill: function () { return false; }, isPointInStroke: function () { return false; }
  });
  __defElem2('SVGSVGElement', ['svg'], gfx.prototype, {
    createSVGPoint: function () { var p = new DOMPoint(); p.matrixTransform = function (m) { var r = m.transformPoint(p); var q = new DOMPoint(r.x, r.y); q.matrixTransform = p.matrixTransform; return q; }; return p; },
    createSVGMatrix: function () { return new DOMMatrix(); }, createSVGRect: function () { return new DOMRect(); }, createSVGNumber: function () { return { value: 0 }; },
    createSVGLength: function () { return { value: 0, unitType: 1 }; }, createSVGTransform: function () { return { matrix: new DOMMatrix(), setTranslate: function () {}, setScale: function () {}, setRotate: function () {} }; },
    get viewBox() { var v = (this._attrs.viewbox || this._attrs.viewBox || '0 0 0 0').split(/[\s,]+/).map(Number); return { baseVal: { x: v[0] || 0, y: v[1] || 0, width: v[2] || 0, height: v[3] || 0 }, animVal: { x: v[0] || 0, y: v[1] || 0, width: v[2] || 0, height: v[3] || 0 } }; },
    get width() { return len('width').get.call(this); }, get height() { return len('height').get.call(this); },
    suspendRedraw: function () { return 0; }, unsuspendRedraw: function () {}, unsuspendRedrawAll: function () {}, forceRedraw: function () {},
    pauseAnimations: function () {}, unpauseAnimations: function () {}, animationsPaused: function () { return false; }, getCurrentTime: function () { return 0; }, setCurrentTime: function () {},
    getElementById: function (id) { return this.querySelector('#' + id); }, currentScale: 1
  });
  var attrsOf = { rect: ['x', 'y', 'width', 'height', 'rx', 'ry'], circle: ['cx', 'cy', 'r'], ellipse: ['cx', 'cy', 'rx', 'ry'], line: ['x1', 'y1', 'x2', 'y2'], image: ['x', 'y', 'width', 'height'], use: ['x', 'y', 'width', 'height'], foreignobject: ['x', 'y', 'width', 'height'], text: [], tspan: [] };
  var names = { path: 'SVGPathElement', rect: 'SVGRectElement', circle: 'SVGCircleElement', ellipse: 'SVGEllipseElement', line: 'SVGLineElement', polyline: 'SVGPolylineElement', polygon: 'SVGPolygonElement' };
  Object.keys(names).forEach(function (t) { var p = {}; (attrsOf[t] || []).forEach(function (a) { Object.defineProperty(p, a, len(a)); }); __defElem2(names[t], [t], geo.prototype, p); });
  var more = { g: 'SVGGElement', text: 'SVGTextElement', tspan: 'SVGTSpanElement', image: 'SVGImageElement', use: 'SVGUseElement', defs: 'SVGDefsElement', symbol: 'SVGSymbolElement', foreignobject: 'SVGForeignObjectElement', switch: 'SVGSwitchElement' };
  Object.keys(more).forEach(function (t) { var p = {}; (attrsOf[t] || []).forEach(function (a) { Object.defineProperty(p, a, len(a)); }); if (t === 'text' || t === 'tspan') { p.getComputedTextLength = function () { return (this.textContent || '').length * 8; }; p.getNumberOfChars = function () { return (this.textContent || '').length; }; } __defElem2(more[t], [t], gfx.prototype, p); });
  var plain = { lineargradient: 'SVGLinearGradientElement', radialgradient: 'SVGRadialGradientElement', stop: 'SVGStopElement', clippath: 'SVGClipPathElement', mask: 'SVGMaskElement', pattern: 'SVGPatternElement', filter: 'SVGFilterElement', marker: 'SVGMarkerElement', animate: 'SVGAnimateElement', animatetransform: 'SVGAnimateTransformElement', desc: 'SVGDescElement', metadata: 'SVGMetadataElement', fegaussianblur: 'SVGFEGaussianBlurElement', feoffset: 'SVGFEOffsetElement', fecolormatrix: 'SVGFEColorMatrixElement' };
  Object.keys(plain).forEach(function (t) { __defElem2(plain[t], [t], SVGElement.prototype, {}); });
  G.SVGGraphicsElement = gfx; G.SVGGeometryElement = geo;
  G.SVGAnimatedLength = G.SVGLength = G.SVGMatrix = G.SVGPoint = G.SVGRect = G.SVGNumber = G.SVGTransform = function () {};
  G.MathMLElement = function MathMLElement() { throw new TypeError('Illegal constructor'); };
  G.MathMLElement.prototype = Object.create(Element.prototype);
})();

/* ---------- propriedades/metodos de Element e Node que faltavam ---------- */
(function () {
  var EP = Element.prototype, NP = Node.prototype;
  var SVGT = /^(svg|g|path|rect|circle|ellipse|line|polyline|polygon|text|tspan|defs|use|symbol|lineargradient|radialgradient|stop|clippath|mask|pattern|filter|marker|image|foreignobject)$/;
  __defGet(EP, 'namespaceURI', function () { return (this instanceof G.SVGElement || SVGT.test(this._tag)) ? 'http://www.w3.org/2000/svg' : this._tag === 'math' ? 'http://www.w3.org/1998/Math/MathML' : 'http://www.w3.org/1999/xhtml'; });
  EP.prefix = null;
  function rstr(n, def) { __defGet(EP, n.replace(/-(\w)/g, function (m, c) { return c.toUpperCase(); }), function () { var v = this._attrs[n.toLowerCase()]; return v === undefined ? (def || '') : v; }, function (v) { this.setAttribute(n.toLowerCase(), v); }); }
  ['lang', 'dir', 'accessKey', 'nonce', 'slot', 'enterKeyHint', 'inputMode', 'autocapitalize', 'role'].forEach(function (n) { rstr(n === 'accessKey' ? 'accesskey' : n === 'enterKeyHint' ? 'enterkeyhint' : n === 'inputMode' ? 'inputmode' : n); });
  __defGet(EP, 'accessKey', function () { return this._attrs.accesskey || ''; }, function (v) { this.setAttribute('accesskey', v); });
  __defGet(EP, 'enterKeyHint', function () { return this._attrs.enterkeyhint || ''; }, function (v) { this.setAttribute('enterkeyhint', v); });
  __defGet(EP, 'inputMode', function () { return this._attrs.inputmode || ''; }, function (v) { this.setAttribute('inputmode', v); });
  function rbool(prop, attr, def) { __defGet(EP, prop, function () { var v = this._attrs[attr]; return v === undefined ? def : v !== 'false'; }, function (v) { this.setAttribute(attr, v ? 'true' : 'false'); }); }
  rbool('translate', 'translate', true); rbool('spellcheck', 'spellcheck', true);
  __defGet(EP, 'autofocus', function () { return this._attrs.autofocus !== undefined; }, function (v) { if (v) this.setAttribute('autofocus', ''); else this.removeAttribute('autofocus'); });
  __defGet(EP, 'inert', function () { return this._attrs.inert !== undefined; }, function (v) { if (v) this.setAttribute('inert', ''); else this.removeAttribute('inert'); });
  __defGet(EP, 'contentEditable', function () { var v = this._attrs.contenteditable; return v === undefined ? 'inherit' : (v === '' ? 'true' : v); }, function (v) { if (v === 'inherit') this.removeAttribute('contenteditable'); else this.setAttribute('contenteditable', v); });
  __defGet(EP, 'isContentEditable', function () { var n = this; while (n && n.nodeType === 1) { var v = n._attrs.contenteditable; if (v !== undefined) return v !== 'false'; n = n.parentNode; } return document.designMode === 'on'; });
  __defGet(EP, 'popover', function () { var v = this._attrs.popover; return v === undefined ? null : (v || 'auto'); }, function (v) { if (v === null) this.removeAttribute('popover'); else this.setAttribute('popover', v); });
  __defGet(EP, 'part', function () { var el = this; return { add: function (p) { var l = (el._attrs.part || '').split(/\s+/).filter(Boolean); if (l.indexOf(p) < 0) l.push(p); el.setAttribute('part', l.join(' ')); }, remove: function (p) { el.setAttribute('part', (el._attrs.part || '').split(/\s+/).filter(function (x) { return x && x !== p; }).join(' ')); }, contains: function (p) { return (el._attrs.part || '').split(/\s+/).indexOf(p) >= 0; }, toggle: function (p) { if (this.contains(p)) { this.remove(p); return false; } this.add(p); return true; }, get value() { return el._attrs.part || ''; } }; });
  __defGet(EP, 'draggable', function () { var v = this._attrs.draggable; return v === undefined ? (this._tag === 'img' || (this._tag === 'a' && this._attrs.href !== undefined)) : v === 'true'; }, function (v) { this.setAttribute('draggable', v ? 'true' : 'false'); });
  EP.assignedSlot = null;
  EP.showPopover = function () { this.setAttribute('open', ''); this.style.display = 'block'; this.dispatchEvent(new ToggleEvent('toggle', { oldState: 'closed', newState: 'open' })); };
  EP.hidePopover = function () { this.removeAttribute('open'); this.style.display = 'none'; this.dispatchEvent(new ToggleEvent('toggle', { oldState: 'open', newState: 'closed' })); };
  EP.togglePopover = function (f) { var open = this.style.display === 'block'; if (f === undefined) f = !open; if (f) this.showPopover(); else this.hidePopover(); return f; };
  EP.scrollIntoViewIfNeeded = function () {};
  EP.getHTML = function (o) { return this.innerHTML; };
  EP.setHTMLUnsafe = EP.setHTML = function (h) { this.innerHTML = h; };
  EP.checkVisibility = function (o) {
    o = o || {}; __ensureLayout();
    var n = this; if (!n.isConnected) return false;
    while (n && n.nodeType === 1) {
      var cs = n._cs;
      if (!cs || cs.display === 'none') return false;
      if ((o.checkOpacity || o.opacityProperty) && cs.opacity === 0) return false;
      if ((o.checkVisibilityCSS || o.visibilityProperty) && n === this && (cs.visibility === 'hidden' || cs.visibility === 'collapse')) return false;
      n = n.parentNode;
    }
    return true;
  };
  EP.computedStyleMap = function () {
    var el = this, cs = getComputedStyle(el);
    function val(p) { var v = cs.getPropertyValue(p); if (v === '' || v == null) return null; var m = /^(-?[\d.]+(?:e-?\d+)?)([a-z%]*)$/i.exec(String(v).trim()); if (m) return { value: parseFloat(m[1]), unit: m[2] === '%' ? 'percent' : (m[2] || 'number'), toString: function () { return v; } }; return { value: v, toString: function () { return v; } }; }
    return { get: val, getAll: function (p) { var v = val(p); return v ? [v] : []; }, has: function (p) { return val(p) !== null; }, get size() { return 0; }, forEach: function () {}, entries: function () { return [][Symbol.iterator](); }, keys: function () { return [][Symbol.iterator](); }, values: function () { return [][Symbol.iterator](); } };
  };
  EP.attributeStyleMap = null;
  __defGet(EP, 'attributeStyleMap', function () { var el = this; return { set: function (p, v) { el.style.setProperty(p, String(v)); }, get: function (p) { var v = el.style.getPropertyValue(p); return v ? { value: parseFloat(v), toString: function () { return v; } } : null; }, delete: function (p) { el.style.removeProperty(p); }, has: function (p) { return !!el.style.getPropertyValue(p); }, clear: function () { el.style.cssText = ''; } }; });
  NP.isEqualNode = function (o) {
    if (!o || o.nodeType !== this.nodeType) return false;
    if (this.nodeType === 3 || this.nodeType === 8) return this.data === o.data;
    if (this.nodeType === 1) {
      if (this._tag !== o._tag) return false;
      var a = Object.keys(this._attrs), b = Object.keys(o._attrs);
      if (a.length !== b.length) return false;
      for (var i = 0; i < a.length; i++) if (this._attrs[a[i]] !== o._attrs[a[i]]) return false;
    }
    if (this.childNodes.length !== o.childNodes.length) return false;
    for (var j = 0; j < this.childNodes.length; j++) if (!this.childNodes[j].isEqualNode(o.childNodes[j])) return false;
    return true;
  };
  NP.lookupNamespaceURI = function (p) { if (p === 'xml') return 'http://www.w3.org/XML/1998/namespace'; if (p === 'xmlns') return 'http://www.w3.org/2000/xmlns/'; if (p) { var n = this; while (n && n._attrs) { if (n._attrs['xmlns:' + p]) return n._attrs['xmlns:' + p]; n = n.parentNode; } return null; } return this.nodeType === 1 ? this.namespaceURI : 'http://www.w3.org/1999/xhtml'; };
  NP.lookupPrefix = function () { return null; };
  NP.isDefaultNamespace = function (ns) { return ns === this.lookupNamespaceURI(null); };
  NP.normalize = function () {
    var kids = this.childNodes.slice();
    for (var i = 0; i < kids.length; i++) {
      var c = kids[i];
      if (c.nodeType === 3) {
        if (c.data === '') { if (c.parentNode) c.parentNode.removeChild(c); continue; }
        var s = c.nextSibling;
        while (s && s.nodeType === 3) { c.data += s.data; var nx = s.nextSibling; this.removeChild(s); s = nx; }
      } else if (c.nodeType === 1) c.normalize();
    }
    __touch();
  };
  function path(n) { var p = []; while (n) { p.unshift(n); n = n.parentNode; } return p; }
  NP.compareDocumentPosition = function (o) {
    if (o === this) return 0;
    var a = path(this), b = path(o);
    if (a[0] !== b[0]) return 1 | 32 | 2;
    if (this.contains(o)) return 16 | 4;
    if (o.contains(this)) return 8 | 2;
    var i = 0; while (a[i] === b[i]) i++;
    var par = a[i - 1], ia = par.childNodes.indexOf(a[i]), ib = par.childNodes.indexOf(b[i]);
    return ia < ib ? 4 : 2;
  };
  Node.DOCUMENT_POSITION_DISCONNECTED = 1; Node.DOCUMENT_POSITION_PRECEDING = 2; Node.DOCUMENT_POSITION_FOLLOWING = 4; Node.DOCUMENT_POSITION_CONTAINS = 8; Node.DOCUMENT_POSITION_CONTAINED_BY = 16; Node.DOCUMENT_POSITION_IMPLEMENTATION_SPECIFIC = 32;
  Node.ATTRIBUTE_NODE = 2; Node.CDATA_SECTION_NODE = 4; Node.ENTITY_REFERENCE_NODE = 5; Node.ENTITY_NODE = 6; Node.PROCESSING_INSTRUCTION_NODE = 7; Node.DOCUMENT_TYPE_NODE = 10; Node.NOTATION_NODE = 12;
  ['ELEMENT_NODE', 'ATTRIBUTE_NODE', 'TEXT_NODE', 'CDATA_SECTION_NODE', 'PROCESSING_INSTRUCTION_NODE', 'COMMENT_NODE', 'DOCUMENT_NODE', 'DOCUMENT_TYPE_NODE', 'DOCUMENT_FRAGMENT_NODE', 'DOCUMENT_POSITION_DISCONNECTED', 'DOCUMENT_POSITION_PRECEDING', 'DOCUMENT_POSITION_FOLLOWING', 'DOCUMENT_POSITION_CONTAINS', 'DOCUMENT_POSITION_CONTAINED_BY', 'DOCUMENT_POSITION_IMPLEMENTATION_SPECIFIC'].forEach(function (k) { if (NP[k] === undefined) NP[k] = Node[k]; });
  var gr = NP.getRootNode;
  NP.getRootNode = function (o) { var n = this; while (n.parentNode) { if (n._isShadowContent && !(o && o.composed)) return n._isShadowContent; n = n.parentNode; } return n; };
  /* document */
  document.importNode = function (n, deep) { return n.cloneNode(!!deep); };
  document.adoptNode = function (n) { if (n.parentNode) n.parentNode.removeChild(n); return n; };
  document.hasStorageAccess = function () { return Promise.resolve(true); };
  document.requestStorageAccess = function () { return Promise.resolve(); };
  document.queryCommandSupported = document.queryCommandEnabled = function () { return false; };
  document.queryCommandState = function () { return false; }; document.queryCommandValue = function () { return ''; };
  if (!document.execCommand) document.execCommand = function () { return false; };
  document.designMode = 'off'; document.dir = ''; document.contentType = 'text/html'; document.inputEncoding = 'UTF-8'; document.charset = 'UTF-8';
  document.lastModified = new Date().toLocaleString(); document.xmlVersion = null; document.fgColor = ''; document.bgColor = ''; document.linkColor = '';
  document.pictureInPictureEnabled = false; document.pictureInPictureElement = null; document.wasDiscarded = false; document.prerendering = false; document.fragmentDirective = {};
  document.exitPictureInPicture = function () { return Promise.resolve(); };
  document.caretPositionFromPoint = function (x, y) { var n = document.elementFromPoint(x, y); return n ? { offsetNode: n, offset: 0, getClientRect: function () { return n.getBoundingClientRect(); } } : null; };
  document.caretRangeFromPoint = function (x, y) { var r = document.createRange(), n = document.elementFromPoint(x, y); if (n) r.setStart(n, 0); return r; };
  document.startViewTransition = function (cb) {
    if (typeof cb === 'object' && cb) cb = cb.update;
    var done = Promise.resolve().then(function () { return cb ? cb() : undefined; });
    var tr = { updateCallbackDone: done, ready: done.then(function () {}), finished: done.then(function () {}), skipTransition: function () {}, types: new Set() };
    tr.ready.catch(function () {}); tr.finished.catch(function () {});
    return tr;
  };
  G.ViewTransition = function ViewTransition() {};
  var impl = document.implementation;
  impl.createHTMLDocument = function (title) { var d = __newDocument(''); if (title !== undefined) { var t = document.createElement('title'); t.textContent = String(title); d.head.appendChild(t); } return d; };
  impl.createDocument = function (ns, qn) { var d = __newDocument(null); if (qn) { var r = document.createElement(qn); d.appendChild(r); } return d; };
  impl.createDocumentType = function (n, p, s) { return { nodeType: 10, name: n, publicId: p || '', systemId: s || '' }; };
  impl.hasFeature = function () { return true; };
})();

/* documento separado (DOMParser, createHTMLDocument): nao mexe na pagina do jogo */
function __newDocument(html, xml) {
  var d = Object.create(Document.prototype); __initNode(d, 9);
  ['createElement', 'createElementNS', 'createTextNode', 'createComment', 'createDocumentFragment', 'createEvent', 'createRange', 'createTreeWalker', 'createNodeIterator', 'importNode', 'adoptNode', 'createAttribute', 'createCDATASection', 'createProcessingInstruction'].forEach(function (k) { if (document[k]) d[k] = document[k].bind(document); });
  d.defaultView = null; d.readyState = 'complete'; d.characterSet = 'UTF-8'; d.contentType = xml ? 'application/xml' : 'text/html'; d.location = null; d.cookie = '';
  d.getElementById = function (id) { id = String(id); return __walk(d, function (n) { return n._attrs.id === id; }); };
  d.getElementsByName = function (nm) { var out = []; __walk(d, function (n) { if (n._attrs.name === nm) out.push(n); }); return out; };
  d.implementation = document.implementation;
  if (html === null) { __defGet(d, 'documentElement', function () { return d.children[0] || null; }); return d; }
  var frag = parseHTMLFragment(String(html || ''));
  if (xml) {
    var kids = frag.childNodes.slice(); for (var i = 0; i < kids.length; i++) d.appendChild(kids[i]);
    __defGet(d, 'documentElement', function () { return d.children[0] || null; });
    return d;
  }
  var root = document.createElement('html'), head = document.createElement('head'), body = document.createElement('body');
  root.appendChild(head); root.appendChild(body); d.appendChild(root);
  var HEAD = { title: 1, meta: 1, link: 1, style: 1, base: 1 };
  frag.childNodes.slice().forEach(function (n) { if (n.nodeType === 1 && HEAD[n._tag] && !body.childNodes.length) head.appendChild(n); else body.appendChild(n); });
  d.documentElement = root; d.head = head; d.body = body;
  __defGet(d, 'title', function () { var t = head.querySelector('title'); return t ? t.textContent : ''; }, function (v) { var t = head.querySelector('title'); if (!t) { t = document.createElement('title'); head.appendChild(t); } t.textContent = v; });
  d.scripts = body.getElementsByTagName('script'); d.images = body.getElementsByTagName('img'); d.forms = body.getElementsByTagName('form'); d.links = body.querySelectorAll('a[href]');
  return d;
}
G.DOMParser = function DOMParser() {};
G.DOMParser.prototype.parseFromString = function (s, type) {
  type = String(type || 'text/html');
  var xml = /xml/.test(type) && type !== 'text/html';
  var d = __newDocument(String(s).replace(/^\s*<\?xml[^>]*\?>/, '').replace(/^\s*<!DOCTYPE[^>]*>/i, ''), xml);
  if (xml && !d.documentElement) { var e = document.createElement('parsererror'); e.textContent = 'XML invalido'; d.appendChild(e); }
  return d;
};
G.XMLSerializer = function XMLSerializer() {};
G.XMLSerializer.prototype.serializeToString = function (n) {
  if (!n) throw new TypeError('XMLSerializer: no invalido');
  if (n.nodeType === 9) return n.documentElement ? __serialize(n.documentElement) : n.childNodes.map(__serialize).join('');
  if (n.nodeType === 1 && n._tag === 'svg' && !n._attrs.xmlns) { var s = __serialize(n); return s.replace(/^<svg/, '<svg xmlns="http://www.w3.org/2000/svg"'); }
  return __serialize(n);
};
G.XMLDocument = Document;

/* ---------- MutationObserver de verdade ---------- */
var __moCount = 0, __moPending = [], __moSched = false;
function MutationRecord(type, target, info, keepOld) {
  this.type = type; this.target = target;
  this.addedNodes = info.addedNodes || []; this.removedNodes = info.removedNodes || [];
  this.previousSibling = info.previousSibling || null; this.nextSibling = info.nextSibling || null;
  this.attributeName = info.attributeName === undefined ? null : info.attributeName; this.attributeNamespace = null;
  this.oldValue = keepOld && info.oldValue !== undefined ? info.oldValue : null;
}
G.MutationRecord = MutationRecord;
function __moQueue(target, type, info) {
  var n = target, hit = null;
  while (n) {
    var regs = n._mo;
    if (regs) for (var i = 0; i < regs.length; i++) {
      var r = regs[i], o = r.opt;
      if (n !== target && !o.subtree) continue;
      if (type === 'childList' && !o.childList) continue;
      if (type === 'attributes' && (!o.attributes || (o.attributeFilter && o.attributeFilter.indexOf(info.attributeName) < 0))) continue;
      if (type === 'characterData' && !o.characterData) continue;
      var keep = type === 'attributes' ? !!o.attributeOldValue : type === 'characterData' ? !!o.characterDataOldValue : false;
      if (!hit) hit = new Map();
      hit.set(r.o, (hit.get(r.o) || false) || keep);
    }
    n = n.parentNode;
  }
  if (!hit) return;
  hit.forEach(function (keep, obs) {
    obs._recs.push(new MutationRecord(type, target, info, keep));
    if (__moPending.indexOf(obs) < 0) __moPending.push(obs);
  });
  if (!__moSched) { __moSched = true; Promise.resolve().then(__moDeliver); }
}
function __moDeliver() {
  __moSched = false;
  var list = __moPending; __moPending = [];
  list.forEach(function (o) { var r = o._recs; o._recs = []; if (r.length) { try { o._cb.call(o, r, o); } catch (e) { __reportError(e); } } });
}
class MutationObserver {
  constructor(cb) { if (typeof cb !== 'function') throw new TypeError("Failed to construct 'MutationObserver': parameter 1 is not of type 'MutationCallback'."); this._cb = cb; this._recs = []; this._targets = []; }
  observe(target, opt) {
    if (!target || typeof target.nodeType !== 'number') throw new TypeError("MutationObserver.observe: o alvo nao e um Node");
    opt = Object.assign({}, opt || {});
    if ((opt.attributeOldValue || opt.attributeFilter) && opt.attributes === undefined) opt.attributes = true;
    if (opt.characterDataOldValue && opt.characterData === undefined) opt.characterData = true;
    if (!opt.childList && !opt.attributes && !opt.characterData) throw new TypeError("MutationObserver.observe: informe childList, attributes e/ou characterData");
    if (opt.attributeFilter) opt.attributeFilter = Array.from(opt.attributeFilter, function (a) { return String(a).toLowerCase(); });
    if (!target._mo) Object.defineProperty(target, '_mo', { value: [], writable: true, configurable: true });
    for (var i = 0; i < target._mo.length; i++) if (target._mo[i].o === this) { target._mo[i].opt = opt; return; }
    target._mo.push({ o: this, opt: opt }); this._targets.push(target); __moCount++;
  }
  disconnect() { var self = this; this._targets.forEach(function (t) { var n = t._mo.length; t._mo = t._mo.filter(function (r) { return r.o !== self; }); __moCount -= n - t._mo.length; }); this._targets = []; this._recs = []; }
  takeRecords() { var r = this._recs; this._recs = []; return r; }
}
G.MutationObserver = G.WebKitMutationObserver = MutationObserver;

/* ---------- ganchos de mutacao (MutationObserver + custom elements) ---------- */
var __ceCount = 0;
(function () {
  var NP = Node.prototype, EP = Element.prototype;
  var ib = NP.insertBefore, dt = NP._detach, ra = NP._removeAll, sa = EP.setAttribute, rma = EP.removeAttribute;
  NP.insertBefore = function (c, ref) {
    if (!__moCount && !__ceCount) return ib.call(this, c, ref);
    if (c && c.nodeType === 11) return ib.call(this, c, ref);
    var r = ib.call(this, c, ref);
    if (__moCount) __moQueue(this, 'childList', { addedNodes: [c], previousSibling: c.previousSibling, nextSibling: c.nextSibling });
    if (__ceCount && this.isConnected) __ceConnect(c);
    return r;
  };
  NP._detach = function (c) {
    if (!__moCount && !__ceCount) return dt.call(this, c);
    var prev = __moCount ? c.previousSibling : null, next = __moCount ? c.nextSibling : null, was = __ceCount && c.isConnected;
    dt.call(this, c);
    if (__moCount) __moQueue(this, 'childList', { removedNodes: [c], previousSibling: prev, nextSibling: next });
    if (was) __ceDisconnect(c);
  };
  NP._removeAll = function () {
    if ((!__moCount && !__ceCount) || !this.childNodes.length) return ra.call(this);
    var kids = this.childNodes.slice(), was = __ceCount && this.isConnected;
    ra.call(this);
    if (__moCount) __moQueue(this, 'childList', { removedNodes: kids });
    if (was) kids.forEach(__ceDisconnect);
  };
  EP.setAttribute = function (n, v) {
    if (!__moCount && !this._ce) return sa.call(this, n, v);
    var ln = String(n).toLowerCase(), old = this._attrs[ln];
    sa.call(this, n, v);
    if (__moCount) __moQueue(this, 'attributes', { attributeName: ln, oldValue: old === undefined ? null : old });
    if (this._ce && this._ce.observed.indexOf(ln) >= 0 && typeof this.attributeChangedCallback === 'function') { try { this.attributeChangedCallback(ln, old === undefined ? null : old, String(v), null); } catch (e) { __reportError(e); } }
  };
  EP.removeAttribute = function (n) {
    var ln = String(n).toLowerCase(), old = this._attrs[ln];
    rma.call(this, n);
    if (old === undefined) return;
    if (__moCount) __moQueue(this, 'attributes', { attributeName: ln, oldValue: old });
    if (this._ce && this._ce.observed.indexOf(ln) >= 0 && typeof this.attributeChangedCallback === 'function') { try { this.attributeChangedCallback(ln, old, null, null); } catch (e) { __reportError(e); } }
  };
  /* textContent/nodeValue de Text gera registro characterData */
  var tc = Object.getOwnPropertyDescriptor(NP, 'nodeValue');
  __defGet(NP, 'nodeValue', tc.get, function (v) { if ((this.nodeType === 3 || this.nodeType === 8) && __moCount) { this._setData(String(v)); return; } tc.set.call(this, v); });
})();

/* ---------- Custom Elements ---------- */
var __ceDefs = {}, __ceByCtor = new Map(), __ceWhen = {}, __ceUp = null;
HTMLElement = G.HTMLElement = function HTMLElement() {
  var nt = new.target;
  if (!nt || nt === HTMLElement) throw new TypeError('Illegal constructor');
  if (__ceUp) { var e = __ceUp; __ceUp = null; return e; }
  var def = __ceByCtor.get(nt);
  if (!def) throw new TypeError("Illegal constructor: registre a classe com customElements.define() antes de usar new");
  var el = Object.create(nt.prototype); __initElement(el, def.name); el._ce = def;
  return el;
};
HTMLElement.prototype = Element.prototype;
Object.defineProperty(Element.prototype, 'constructor', { value: HTMLElement, writable: true, configurable: true });
function __ceUpgrade(el) {
  if (el._ce || el.nodeType !== 1) return;
  var def = __ceDefs[el._is || el._tag]; if (!def) return;
  Object.setPrototypeOf(el, def.ctor.prototype);
  el._ce = def;
  __ceUp = el;
  try { new def.ctor(); } catch (e) { __reportError(e); } finally { __ceUp = null; }
  if (typeof el.attributeChangedCallback === 'function') def.observed.forEach(function (a) { if (el._attrs[a] !== undefined) { try { el.attributeChangedCallback(a, null, el._attrs[a], null); } catch (e) { __reportError(e); } } });
}
function __ceConnect(n) {
  if (n.nodeType !== 1) return;
  if (!n._ce && __ceDefs[n._is || n._tag]) __ceUpgrade(n);
  if (n._ce && typeof n.connectedCallback === 'function') { try { n.connectedCallback(); } catch (e) { __reportError(e); } }
  var kids = n.childNodes.slice(); for (var i = 0; i < kids.length; i++) __ceConnect(kids[i]);
}
function __ceDisconnect(n) {
  if (n.nodeType !== 1) return;
  if (n._ce && typeof n.disconnectedCallback === 'function') { try { n.disconnectedCallback(); } catch (e) { __reportError(e); } }
  var kids = n.childNodes.slice(); for (var i = 0; i < kids.length; i++) __ceDisconnect(kids[i]);
}
var __origCreate = document.createElement;
document.createElement = function (t, opt) {
  var el = __origCreate.call(document, t);
  var is = opt && (typeof opt === 'string' ? opt : opt.is);
  if (is) { el._is = String(is); el._attrs.is = el._is; }
  if (__ceCount && __ceDefs[el._is || el._tag]) __ceUpgrade(el);
  return el;
};
var customElements = {
  define: function (name, C, opt) {
    name = String(name);
    if (!/^[a-z][a-z0-9._\-\u00b7\u00c0-\uffff]*-[a-z0-9._\-\u00b7\u00c0-\uffff]*$/.test(name)) throw new DOMException("'" + name + "' nao e um nome valido de custom element (precisa ter hifen e letras minusculas)", 'SyntaxError');
    if (__ceDefs[name]) throw new DOMException("O nome '" + name + "' ja foi definido", 'NotSupportedError');
    if (typeof C !== 'function') throw new TypeError('customElements.define: o construtor nao e uma funcao');
    if (__ceByCtor.has(C)) throw new DOMException('Este construtor ja foi usado em outro custom element', 'NotSupportedError');
    var obs = []; try { obs = Array.from(C.observedAttributes || [], function (a) { return String(a).toLowerCase(); }); } catch (e) {}
    var def = { name: name, ctor: C, observed: obs, ext: opt && opt.extends };
    __ceDefs[name] = def; __ceByCtor.set(C, def); __ceCount++;
    var list = [];
    __walk(document, function (n) { if ((n._is || n._tag) === name && !n._ce) list.push(n); });
    list.forEach(function (el) { __ceUpgrade(el); if (el.isConnected && typeof el.connectedCallback === 'function') { try { el.connectedCallback(); } catch (e) { __reportError(e); } } });
    if (__ceWhen[name]) { __ceWhen[name].ok(C); delete __ceWhen[name]; }
  },
  get: function (name) { var d = __ceDefs[String(name)]; return d ? d.ctor : undefined; },
  getName: function (C) { var d = __ceByCtor.get(C); return d ? d.name : null; },
  whenDefined: function (name) {
    name = String(name);
    if (__ceDefs[name]) return Promise.resolve(__ceDefs[name].ctor);
    if (!__ceWhen[name]) { var w = {}; w.p = new Promise(function (ok) { w.ok = ok; }); __ceWhen[name] = w; }
    return __ceWhen[name].p;
  },
  upgrade: function (root) { __walk(root, function (n) { if (!n._ce) __ceUpgrade(n); }); }
};
G.customElements = customElements;
G.CustomElementRegistry = function CustomElementRegistry() {};
G.ElementInternals = function ElementInternals() {};
Element.prototype.attachInternals = function () {
  var el = this;
  return { form: el.closest ? el.closest('form') : null, labels: [], states: new Set(), validity: { valid: true }, validationMessage: '', willValidate: false, shadowRoot: el._shadow || null,
    setFormValue: function () {}, setValidity: function () {}, checkValidity: function () { return true; }, reportValidity: function () { return true; }, role: null, ariaLabel: null };
};

/* ---------- Shadow DOM (simplificado: o conteudo da sombra e desenhado dentro do host) ---------- */
function ShadowRoot() { throw new TypeError('Illegal constructor'); }
ShadowRoot.prototype = Object.create(DocumentFragment.prototype);
ShadowRoot.prototype.constructor = ShadowRoot;
(function () {
  var SP = ShadowRoot.prototype;
  function fixCSS(host, html) {
    var tag = host._tag;
    return String(html).replace(/:host-context\(([^)]*)\)/g, '$1 ' + tag).replace(/:host\(([^)]*)\)/g, tag + '$1').replace(/:host\b/g, tag).replace(/::slotted\(([^)]*)\)/g, tag + ' $1').replace(/::part\(([^)]*)\)/g, ' [part~="$1"]');
  }
  function mark(sr, n) { if (n.nodeType === 1 || n.nodeType === 3) { Object.defineProperty(n, '_isShadowContent', { value: sr, writable: true, configurable: true }); } }
  function distribute(sr) {
    var host = sr.host, light = host._light || [];
    if (!light.length) return;
    var slots = host.querySelectorAll('slot');
    if (!slots.length) return;
    var used = [];
    slots.forEach(function (s) {
      var nm = s.getAttribute('name') || '';
      var mine = light.filter(function (n) { if (used.indexOf(n) >= 0) return false; var sl = n.nodeType === 1 ? (n.getAttribute('slot') || '') : ''; if (n.nodeType === 3 && !/\S/.test(n.data)) return nm === ''; return sl === nm; });
      if (!mine.length) return;
      var had = s._assigned && s._assigned.length;
      s._removeAll();
      mine.forEach(function (n) { used.push(n); s.appendChild(n); n.assignedSlot = s; });
      s._assigned = mine;
      if (!had) setTimeout(function () { s.dispatchEvent(new Event('slotchange', { bubbles: true })); }, 0);
    });
  }
  function fwd(name) { SP[name] = function () { var h = this.host; var a = Array.prototype.slice.call(arguments); if (name === 'append' || name === 'prepend' || name === 'appendChild' || name === 'insertBefore' || name === 'replaceChildren' || name === 'replaceChild') a.forEach(function (x) { if (x && typeof x === 'object' && x.nodeType) { if (x.nodeType === 11) x.childNodes.forEach(function (k) { mark(this, k); }, this); else mark(this, x); } }, this); var r = Node.prototype[name].apply(h, a); distribute(this); return r; }; }
  ['appendChild', 'insertBefore', 'removeChild', 'replaceChild', 'append', 'prepend', 'replaceChildren', 'contains', 'hasChildNodes', 'querySelector', 'querySelectorAll', 'getElementsByTagName', 'getElementsByClassName'].forEach(fwd);
  SP.getElementById = function (id) { return this.host.querySelector('#' + String(id).replace(/[^\w-]/g, '\\$&')); };
  SP.addEventListener = function (t, f, o) { this.host.addEventListener(t, f, o); };
  SP.removeEventListener = function (t, f, o) { this.host.removeEventListener(t, f, o); };
  SP.dispatchEvent = function (e) { return this.host.dispatchEvent(e); };
  ['childNodes', 'children', 'firstChild', 'lastChild', 'firstElementChild', 'lastElementChild', 'childElementCount'].forEach(function (k) { __defGet(SP, k, function () { return this.host[k]; }); });
  __defGet(SP, 'innerHTML', function () { return this.host.innerHTML; }, function (v) { var h = this.host; h.innerHTML = fixCSS(h, v == null ? '' : v); var self = this; h.childNodes.forEach(function (n) { mark(self, n); }); distribute(this); });
  __defGet(SP, 'textContent', function () { return this.host.textContent; }, function (v) { this.host.textContent = v; });
  __defGet(SP, 'activeElement', function () { var a = document.activeElement; return a && this.host.contains(a) && a !== this.host ? a : null; });
  __defGet(SP, 'styleSheets', function () { return []; });
  __defGet(SP, 'adoptedStyleSheets', function () { return this._adopted || []; }, function (v) { var self = this; this._adopted = Array.from(v); __adoptSheets(this, this._adopted.map(function (s) { return { s: s, host: self.host }; })); });
  __defGet(SP, 'fullscreenElement', function () { return null; });
  SP.getSelection = function () { return G.getSelection(); };
  SP.elementFromPoint = function (x, y) { return document.elementFromPoint(x, y); };
  SP.elementsFromPoint = function (x, y) { return document.elementsFromPoint ? document.elementsFromPoint(x, y) : []; };
  SP.getAnimations = function () { return document.getAnimations ? document.getAnimations() : []; };
  SP.setHTMLUnsafe = SP.setHTML = function (h) { this.innerHTML = h; };
  SP.getHTML = function () { return this.innerHTML; };
  SP.cloneNode = function () { throw new DOMException('ShadowRoot nao pode ser clonado', 'NotSupportedError'); };
  Element.prototype.attachShadow = function (init) {
    if (!init || (init.mode !== 'open' && init.mode !== 'closed')) throw new TypeError("attachShadow: informe { mode: 'open' } ou { mode: 'closed' }");
    if (this._shadow) throw new DOMException('Este elemento ja tem um shadow root', 'NotSupportedError');
    var sr = Object.create(SP); sr.nodeType = 11; sr.parentNode = null; sr.ownerDocument = document;
    sr.host = this; sr.mode = init.mode; sr.delegatesFocus = !!init.delegatesFocus; sr.slotAssignment = init.slotAssignment || 'named'; sr.clonable = !!init.clonable; sr.serializable = !!init.serializable;
    var light = this.childNodes.slice(); this._light = light;
    for (var i = 0; i < light.length; i++) this._detach(light[i]);
    Object.defineProperty(this, '_shadow', { value: sr, writable: true, configurable: true });
    return sr;
  };
  __defGet(Element.prototype, 'shadowRoot', function () { return this._shadow && this._shadow.mode === 'open' ? this._shadow : null; });
  G.ShadowRoot = ShadowRoot;
})();

/* ---------- CSSOM: CSSStyleSheet construivel, adoptedStyleSheets, CSS.supports de verdade ---------- */
var __adoptMap = new Map();
function __adoptSheets(owner, list) {
  var old = __adoptMap.get(owner) || [];
  old.forEach(function (rec) { var i = __sheets.indexOf(rec); if (i >= 0) __sheets.splice(i, 1); });
  var recs = list.map(function (it) { var s = it.s, txt = it.host ? String(s._text).replace(/:host\(([^)]*)\)/g, it.host._tag + '$1').replace(/:host\b/g, it.host._tag) : s._text; var rec = addStyleSheet(txt, __docBase, null); rec._from = s; return rec; });
  __adoptMap.set(owner, recs);
  list.forEach(function (it) { if (it.s._owners.indexOf(owner) < 0) it.s._owners.push(owner); });
  __invalidateAll();
}
function CSSRule() {}
CSSRule.STYLE_RULE = 1; CSSRule.CHARSET_RULE = 2; CSSRule.IMPORT_RULE = 3; CSSRule.MEDIA_RULE = 4; CSSRule.FONT_FACE_RULE = 5; CSSRule.PAGE_RULE = 6; CSSRule.KEYFRAMES_RULE = 7; CSSRule.KEYFRAME_RULE = 8; CSSRule.SUPPORTS_RULE = 12;
G.CSSRule = CSSRule; G.CSSStyleRule = G.CSSMediaRule = G.CSSKeyframesRule = G.CSSKeyframeRule = G.CSSFontFaceRule = G.CSSImportRule = G.CSSSupportsRule = G.CSSGroupingRule = G.CSSLayerBlockRule = CSSRule;
function __splitRules(text) {
  var out = [], depth = 0, start = 0, q = null;
  text = String(text).replace(/\/\*[\s\S]*?\*\//g, '');
  for (var i = 0; i < text.length; i++) {
    var c = text[i];
    if (q) { if (c === q && text[i - 1] !== '\\') q = null; continue; }
    if (c === '"' || c === "'") q = c;
    else if (c === '{') depth++;
    else if (c === '}') { depth--; if (depth === 0) { out.push(text.slice(start, i + 1).trim()); start = i + 1; } }
    else if (c === ';' && depth === 0) { var s = text.slice(start, i + 1).trim(); if (s) out.push(s); start = i + 1; }
  }
  return out.filter(Boolean);
}
function __ruleObj(txt, sheet) {
  var m = /^([^{]*)\{([\s\S]*)\}$/.exec(txt), sel = m ? m[1].trim() : '';
  var type = /^@media/i.test(sel) ? 4 : /^@keyframes|^@-webkit-keyframes/i.test(sel) ? 7 : /^@font-face/i.test(sel) ? 5 : /^@import/i.test(txt) ? 3 : /^@supports/i.test(sel) ? 12 : 1;
  var r = Object.create(CSSRule.prototype);
  r.type = type; r.cssText = txt; r.selectorText = type === 1 ? sel : undefined; r.parentStyleSheet = sheet; r.parentRule = null;
  if (type === 1 && m) { var st = { _map: {} }; String(m[2]).split(';').forEach(function (d) { var c = d.indexOf(':'); if (c > 0) st._map[d.slice(0, c).trim().toLowerCase()] = d.slice(c + 1).trim(); }); st.getPropertyValue = function (k) { return st._map[k] || ''; }; st.setProperty = function (k, v) { st._map[k] = String(v); }; st.removeProperty = function (k) { delete st._map[k]; }; Object.defineProperty(st, 'cssText', { get: function () { return Object.keys(st._map).map(function (k) { return k + ': ' + st._map[k] + ';'; }).join(' '); } }); r.style = st; }
  if (type === 4) { r.media = { mediaText: sel.replace(/^@media\s*/i, '') }; r.conditionText = r.media.mediaText; r.cssRules = __splitRules(m ? m[2] : '').map(function (t) { return __ruleObj(t, sheet); }); }
  if (type === 7) { r.name = sel.replace(/^@(-webkit-)?keyframes\s*/i, ''); r.cssRules = []; }
  return r;
}
class CSSStyleSheet {
  constructor(opt) { this._text = ''; this._owners = []; this.disabled = !!(opt && opt.disabled); this.media = { mediaText: (opt && opt.media) || '', length: 0, appendMedium: function () {}, deleteMedium: function () {} }; this.ownerNode = null; this.ownerRule = null; this.href = null; this.title = null; this.type = 'text/css'; this.parentStyleSheet = null; this._rules = []; }
  get cssRules() { var self = this; return this._rules.map(function (t) { return __ruleObj(t, self); }); }
  get rules() { return this.cssRules; }
  replaceSync(text) { this._text = String(text); this._rules = __splitRules(this._text).filter(function (r) { return !/^@import/i.test(r); }); this._reapply(); }
  replace(text) { try { this.replaceSync(text); return Promise.resolve(this); } catch (e) { return Promise.reject(e); } }
  insertRule(rule, idx) { idx = idx === undefined ? 0 : idx >>> 0; if (idx > this._rules.length) throw new DOMException('indice invalido', 'IndexSizeError'); this._rules.splice(idx, 0, String(rule).trim()); this._text = this._rules.join('\n'); this._reapply(); return idx; }
  deleteRule(idx) { if (idx >= this._rules.length) throw new DOMException('indice invalido', 'IndexSizeError'); this._rules.splice(idx, 1); this._text = this._rules.join('\n'); this._reapply(); }
  addRule(sel, st, idx) { return this.insertRule(sel + '{' + st + '}', idx === undefined ? this._rules.length : idx), -1; }
  removeRule(i) { this.deleteRule(i || 0); }
  _reapply() { var self = this; this._owners.forEach(function (o) { var list = o === document ? document._adopted : o._adopted; __adoptSheets(o, (list || []).map(function (s) { return { s: s, host: o === document ? null : o.host }; })); }); }
}
Object.defineProperty(CSSStyleSheet, Symbol.hasInstance, { value: function (o) { return !!o && (Object.getPrototypeOf(o) === CSSStyleSheet.prototype || (Array.isArray(o.rules) && 'ownerNode' in o && typeof o.insertRule === 'function')); } });
G.CSSStyleSheet = CSSStyleSheet; G.StyleSheet = CSSStyleSheet;
__iface('StyleSheetList', function (o) { return o === __sheets || (Array.isArray(o) && o.length > 0 && o[0] instanceof CSSStyleSheet); });
__iface('MediaList', function (o) { return !!o && 'mediaText' in o; });
__defGet(document, 'adoptedStyleSheets', function () { return document._adopted || []; }, function (v) { document._adopted = Array.from(v); __adoptSheets(document, document._adopted.map(function (s) { return { s: s, host: null }; })); });
(function () {
  var C = G.CSS || (G.CSS = {});
  var NO = { 'backdrop-filter': 1, '-webkit-backdrop-filter': 1, 'mask': 1, 'mask-image': 1, '-webkit-mask-image': 1, '-webkit-mask': 1, 'container-type': 1, 'container': 1, 'scroll-snap-type': 1, 'offset-path': 1, 'clip-path': 1, '-webkit-clip-path': 1, 'shape-outside': 1, 'mix-blend-mode': 1, 'background-blend-mode': 1, 'scroll-timeline': 1, 'view-timeline': 1, 'anchor-name': 1, 'position-anchor': 1, 'perspective': 1, 'transform-style': 1, 'backface-visibility': 1 };
  var KNOWN = /^(-webkit-|-moz-)?(margin|padding|border|outline|width|height|min-|max-|top|left|right|bottom|inset|background|color|opacity|font|text-|letter-spacing|word-|line-height|white-space|display|position|z-index|overflow|visibility|transform|transition|animation|flex|grid|gap|row-gap|column-gap|justify-|align-|place-|order|box-|cursor|pointer-events|user-select|touch-action|filter|object-|image-rendering|vertical-align|float|clear|list-style|content|quotes|aspect-ratio|will-change|appearance|caret-color|accent-color|tab-size|direction|unicode-bidi|writing-mode|resize|scroll-behavior|overscroll-behavior|isolation|table-layout|border-collapse|border-spacing|empty-cells|caption-side|counter-|hyphens|orphans|widows|zoom|translate|rotate|scale|all)/;
  C.supports = function (a, b) {
    var prop, val;
    if (b === undefined) {
      var s = String(a).trim();
      if (/^selector\(/i.test(s)) return !/:has\(/.test(s);
      if (/\bor\b/.test(s)) return s.split(/\bor\b/).some(function (x) { return C.supports(x.trim()); });
      if (/\band\b/.test(s)) return s.split(/\band\b/).every(function (x) { return C.supports(x.trim()); });
      if (/^not\s/i.test(s)) return !C.supports(s.replace(/^not\s*/i, ''));
      var m = /^\(?\s*([\w-]+)\s*:\s*([\s\S]+?)\s*\)?$/.exec(s); if (!m) return false; prop = m[1]; val = m[2];
    } else { prop = String(a); val = String(b); }
    prop = prop.trim().toLowerCase(); val = String(val).trim();
    if (prop.indexOf('--') === 0) return true;
    if (NO[prop]) return false;
    if (prop === 'display') return /^(block|inline|inline-block|flex|inline-flex|grid|inline-grid|none|list-item|table|table-cell|table-row|flow-root)$/.test(val);
    if (prop === 'position') return /^(static|relative|absolute|fixed|sticky)$/.test(val);
    if (/^(width|height)$/.test(prop) && /^(fit-content|min-content|max-content|-webkit-fill-available)$/.test(val)) return false;
    if (/color\(|lab\(|lch\(|oklch\(|oklab\(|color-mix\(/.test(val)) return false;
    return prop in UA_DEFAULTS || KNOWN.test(prop);
  };
  C.escape = function (s) {
    s = String(s); var out = '';
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i), ch = s.charAt(i);
      if (c === 0) out += '\ufffd';
      else if ((c >= 1 && c <= 31) || c === 127 || (i === 0 && c >= 48 && c <= 57) || (i === 1 && c >= 48 && c <= 57 && s.charCodeAt(0) === 45)) out += '\\' + c.toString(16) + ' ';
      else if (i === 0 && ch === '-' && s.length === 1) out += '\\-';
      else if (c >= 128 || ch === '-' || ch === '_' || /[0-9a-zA-Z]/.test(ch)) out += ch;
      else out += '\\' + ch;
    }
    return out;
  };
  C.registerProperty = function () {};
  C.highlights = new Map();
  C.paintWorklet = C.layoutWorklet = C.animationWorklet = { addModule: function () { return Promise.resolve(); } };
  function unit(u) { return function (v) { return { value: +v, unit: u, toString: function () { return v + (u === 'number' ? '' : u === 'percent' ? '%' : u); }, to: function () { return this; } }; }; }
  ['px', 'em', 'rem', 'vw', 'vh', 'vmin', 'vmax', 'deg', 'rad', 'turn', 's', 'ms', 'fr', 'ch', 'ex', 'cm', 'mm', 'in', 'pt', 'pc', 'Hz', 'kHz', 'dpi', 'dppx'].forEach(function (u) { C[u] = unit(u); });
  C.number = unit('number'); C.percent = unit('percent');
  G.CSSUnitValue = function CSSUnitValue(v, u) { return unit(u)(v); };
  G.CSSStyleValue = G.CSSNumericValue = G.CSSKeywordValue = function () {};
})();

/*@chunk range*/
/* ---------- Range, StaticRange, Selection ---------- */
function __nodeLen(n) { return n.nodeType === 3 || n.nodeType === 8 ? n.data.length : n.childNodes.length; }
function __idxOf(n) { return n.parentNode ? n.parentNode.childNodes.indexOf(n) : 0; }
function __bpCmp(a, ao, b, bo) {
  if (a === b) return ao === bo ? 0 : ao < bo ? -1 : 1;
  var pos = a.compareDocumentPosition(b);
  if (pos & 4) { if (pos & 16) { var c = b; while (c.parentNode !== a) c = c.parentNode; return __idxOf(c) < ao ? 1 : -1; } return -1; }
  if (pos & 8) { var c2 = a; while (c2.parentNode !== b) c2 = c2.parentNode; return __idxOf(c2) < bo ? -1 : 1; }
  return 1;
}
class AbstractRange {}
class Range extends AbstractRange {
  constructor() { super(); this.startContainer = document; this.startOffset = 0; this.endContainer = document; this.endOffset = 0; }
  get collapsed() { return this.startContainer === this.endContainer && this.startOffset === this.endOffset; }
  get commonAncestorContainer() { var a = this.startContainer; while (a && !(a === this.endContainer || a.contains(this.endContainer))) a = a.parentNode; return a || document; }
  setStart(n, o) { if (o > __nodeLen(n)) throw new DOMException('offset invalido', 'IndexSizeError'); this.startContainer = n; this.startOffset = o; if (__bpCmp(n, o, this.endContainer, this.endOffset) > 0 || this.endContainer.getRootNode() !== n.getRootNode()) { this.endContainer = n; this.endOffset = o; } }
  setEnd(n, o) { if (o > __nodeLen(n)) throw new DOMException('offset invalido', 'IndexSizeError'); this.endContainer = n; this.endOffset = o; if (__bpCmp(this.startContainer, this.startOffset, n, o) > 0 || this.startContainer.getRootNode() !== n.getRootNode()) { this.startContainer = n; this.startOffset = o; } }
  setStartBefore(n) { this.setStart(n.parentNode, __idxOf(n)); } setStartAfter(n) { this.setStart(n.parentNode, __idxOf(n) + 1); }
  setEndBefore(n) { this.setEnd(n.parentNode, __idxOf(n)); } setEndAfter(n) { this.setEnd(n.parentNode, __idxOf(n) + 1); }
  selectNode(n) { var p = n.parentNode, i = __idxOf(n); this.startContainer = this.endContainer = p; this.startOffset = i; this.endOffset = i + 1; }
  selectNodeContents(n) { this.startContainer = this.endContainer = n; this.startOffset = 0; this.endOffset = __nodeLen(n); }
  collapse(toStart) { if (toStart) { this.endContainer = this.startContainer; this.endOffset = this.startOffset; } else { this.startContainer = this.endContainer; this.startOffset = this.endOffset; } }
  cloneRange() { var r = new Range(); r.startContainer = this.startContainer; r.startOffset = this.startOffset; r.endContainer = this.endContainer; r.endOffset = this.endOffset; return r; }
  detach() {}
  compareBoundaryPoints(how, src) { var a, ao, b, bo; if (how === 0) { a = this.startContainer; ao = this.startOffset; b = src.startContainer; bo = src.startOffset; } else if (how === 1) { a = this.endContainer; ao = this.endOffset; b = src.startContainer; bo = src.startOffset; } else if (how === 2) { a = this.endContainer; ao = this.endOffset; b = src.endContainer; bo = src.endOffset; } else { a = this.startContainer; ao = this.startOffset; b = src.endContainer; bo = src.endOffset; } return __bpCmp(a, ao, b, bo); }
  comparePoint(n, o) { if (__bpCmp(n, o, this.startContainer, this.startOffset) < 0) return -1; if (__bpCmp(n, o, this.endContainer, this.endOffset) > 0) return 1; return 0; }
  isPointInRange(n, o) { try { return this.comparePoint(n, o) === 0; } catch (e) { return false; } }
  intersectsNode(n) { var p = n.parentNode; if (!p) return true; var i = __idxOf(n); return __bpCmp(p, i, this.endContainer, this.endOffset) < 0 && __bpCmp(p, i + 1, this.startContainer, this.startOffset) > 0; }
  _nodes() {
    /* nos de texto / elementos folha dentro da faixa, em ordem */
    var out = [], root = this.commonAncestorContainer, self = this;
    if (root.nodeType === 3) return [root];
    __walk(root, function (n) { if (n === root) return; var l = n.nodeType === 3 || !n.childNodes.length; if (l && self.intersectsNode(n)) out.push(n); });
    var texts = []; (function rec(n) { for (var i = 0; i < n.childNodes.length; i++) { var c = n.childNodes[i]; if (c.nodeType === 3) { if (self.intersectsNode(c)) texts.push(c); } else rec(c); } })(root);
    return texts.length ? texts : out;
  }
  toString() {
    var s = this.startContainer, e = this.endContainer;
    if (s === e && s.nodeType === 3) return s.data.slice(this.startOffset, this.endOffset);
    var out = '', self = this;
    this._nodes().forEach(function (n) { if (n.nodeType !== 3) return; var d = n.data; if (n === e) d = d.slice(0, self.endOffset); if (n === s) d = d.slice(self.startOffset); out += d; });
    return out;
  }
  cloneContents() {
    var f = document.createDocumentFragment(), s = this.startContainer, e = this.endContainer;
    if (s === e) {
      if (s.nodeType === 3 || s.nodeType === 8) { f.appendChild(document.createTextNode(s.data.slice(this.startOffset, this.endOffset))); return f; }
      for (var i = this.startOffset; i < this.endOffset; i++) f.appendChild(s.childNodes[i].cloneNode(true));
      return f;
    }
    var root = this.commonAncestorContainer, self = this;
    root.childNodes.forEach(function (c) { if (self.intersectsNode(c)) f.appendChild(c.cloneNode(true)); });
    return f;
  }
  deleteContents() {
    var s = this.startContainer, e = this.endContainer;
    if (s === e) {
      if (s.nodeType === 3 || s.nodeType === 8) { s.deleteData(this.startOffset, this.endOffset - this.startOffset); this.collapse(true); return; }
      for (var i = this.endOffset - 1; i >= this.startOffset; i--) s.removeChild(s.childNodes[i]);
      this.endOffset = this.startOffset; return;
    }
    var self = this, kill = [];
    this._nodes().forEach(function (n) { if (n === s && n.nodeType === 3) n.deleteData(self.startOffset, n.data.length - self.startOffset); else if (n === e && n.nodeType === 3) n.deleteData(0, self.endOffset); else kill.push(n); });
    kill.forEach(function (n) { if (n.parentNode) n.parentNode.removeChild(n); });
    this.collapse(true);
  }
  extractContents() { var f = this.cloneContents(); this.deleteContents(); return f; }
  insertNode(n) {
    var s = this.startContainer, o = this.startOffset;
    if (s.nodeType === 3) { var rest = s.splitText(o); s.parentNode.insertBefore(n, rest); }
    else s.insertBefore(n, s.childNodes[o] || null);
    if (this.collapsed) { this.setEndAfter(n.nodeType === 11 ? n : n); }
  }
  surroundContents(p) { var f = this.extractContents(); p._removeAll(); p.appendChild(f); this.insertNode(p); this.selectNode(p); }
  createContextualFragment(html) {
    var f = parseHTMLFragment(String(html));
    __walk(f, function (n) { if (n._tag === 'script') n._executed = false; });
    return f;
  }
  getBoundingClientRect() { var n = this.commonAncestorContainer; if (n.nodeType === 3) n = n.parentNode; return n && n.getBoundingClientRect ? n.getBoundingClientRect() : new DOMRect(); }
  getClientRects() { return [this.getBoundingClientRect()]; }
}
Range.START_TO_START = 0; Range.START_TO_END = 1; Range.END_TO_END = 2; Range.END_TO_START = 3;
class StaticRange extends AbstractRange { constructor(i) { super(); this.startContainer = i.startContainer; this.startOffset = i.startOffset; this.endContainer = i.endContainer; this.endOffset = i.endOffset; } get collapsed() { return this.startContainer === this.endContainer && this.startOffset === this.endOffset; } }
G.Range = Range; G.StaticRange = StaticRange; G.AbstractRange = AbstractRange;
document.createRange = function () { return new Range(); };
class Selection {
  constructor() { this._r = null; this.direction = 'none'; }
  get rangeCount() { return this._r ? 1 : 0; }
  get anchorNode() { return this._r ? this._r.startContainer : null; } get anchorOffset() { return this._r ? this._r.startOffset : 0; }
  get focusNode() { return this._r ? this._r.endContainer : null; } get focusOffset() { return this._r ? this._r.endOffset : 0; }
  get isCollapsed() { return !this._r || this._r.collapsed; }
  get type() { return !this._r ? 'None' : this._r.collapsed ? 'Caret' : 'Range'; }
  getRangeAt(i) { if (!this._r || i !== 0) throw new DOMException('indice de range invalido', 'IndexSizeError'); return this._r; }
  addRange(r) { if (!this._r) { this._r = r; this._ch(); } }
  removeRange(r) { if (this._r === r) { this._r = null; this._ch(); } }
  removeAllRanges() { if (this._r) { this._r = null; this._ch(); } }
  empty() { this.removeAllRanges(); }
  collapse(n, o) { if (!n) { this.removeAllRanges(); return; } var r = new Range(); r.setStart(n, o || 0); this._r = r; this._ch(); }
  setPosition(n, o) { this.collapse(n, o); }
  collapseToStart() { if (this._r) { this._r.collapse(true); this._ch(); } }
  collapseToEnd() { if (this._r) { this._r.collapse(false); this._ch(); } }
  extend(n, o) { if (!this._r) throw new DOMException('sem selecao', 'InvalidStateError'); this._r.setEnd(n, o || 0); this._ch(); }
  selectAllChildren(n) { var r = new Range(); r.selectNodeContents(n); this._r = r; this._ch(); }
  setBaseAndExtent(a, ao, f, fo) { var r = new Range(); r.setStart(a, ao); r.setEnd(f, fo); this._r = r; this._ch(); }
  containsNode(n, partial) { if (!this._r) return false; return this._r.intersectsNode(n); }
  deleteFromDocument() { if (this._r) this._r.deleteContents(); }
  modify() {}
  getComposedRanges() { return this._r ? [new StaticRange(this._r)] : []; }
  toString() { return this._r ? this._r.toString() : ''; }
  _ch() { setTimeout(function () { document.dispatchEvent(new Event('selectionchange')); }, 0); }
}
G.Selection = Selection;
var __selection = new Selection();
G.getSelection = document.getSelection = function () { return __selection; };
/*@fimchunk*/
__lazyDef('range', [[G,'Range'],[G,'StaticRange'],[G,'AbstractRange'],[G,'Selection'],[G,'getSelection'],[document,'createRange'],[document,'getSelection']]);

/*@chunk treewalker*/
/* ---------- TreeWalker, NodeIterator, NodeFilter ---------- */
var NodeFilter = { FILTER_ACCEPT: 1, FILTER_REJECT: 2, FILTER_SKIP: 3, SHOW_ALL: 0xFFFFFFFF, SHOW_ELEMENT: 0x1, SHOW_ATTRIBUTE: 0x2, SHOW_TEXT: 0x4, SHOW_CDATA_SECTION: 0x8, SHOW_ENTITY_REFERENCE: 0x10, SHOW_ENTITY: 0x20, SHOW_PROCESSING_INSTRUCTION: 0x40, SHOW_COMMENT: 0x80, SHOW_DOCUMENT: 0x100, SHOW_DOCUMENT_TYPE: 0x200, SHOW_DOCUMENT_FRAGMENT: 0x400, SHOW_NOTATION: 0x800 };
G.NodeFilter = NodeFilter;
function __nfAccept(w, n) {
  if (!((1 << (n.nodeType - 1)) & w.whatToShow)) return 3;
  if (!w.filter) return 1;
  var r = typeof w.filter === 'function' ? w.filter(n) : w.filter.acceptNode(n);
  return r === undefined ? 1 : r;
}
class TreeWalker {
  constructor(root, what, filter) { this.root = root; this.whatToShow = what === undefined || what === null ? 0xFFFFFFFF : what >>> 0; this.filter = filter || null; this.currentNode = root; }
  parentNode() { var n = this.currentNode; while (n && n !== this.root) { n = n.parentNode; if (n && __nfAccept(this, n) === 1) { this.currentNode = n; return n; } } return null; }
  _tc(first) {
    var node = first ? this.currentNode.firstChild : this.currentNode.lastChild;
    while (node) {
      var r = __nfAccept(this, node);
      if (r === 1) { this.currentNode = node; return node; }
      if (r === 3) { var c = first ? node.firstChild : node.lastChild; if (c) { node = c; continue; } }
      while (node) { var s = first ? node.nextSibling : node.previousSibling; if (s) { node = s; break; } var p = node.parentNode; if (!p || p === this.root || p === this.currentNode) return null; node = p; }
    }
    return null;
  }
  firstChild() { return this._tc(true); } lastChild() { return this._tc(false); }
  _ts(next) {
    var node = this.currentNode; if (node === this.root) return null;
    for (;;) {
      var s = next ? node.nextSibling : node.previousSibling;
      while (s) { node = s; var r = __nfAccept(this, node); if (r === 1) { this.currentNode = node; return node; } s = next ? node.firstChild : node.lastChild; if (r === 2 || !s) s = next ? node.nextSibling : node.previousSibling; }
      node = node.parentNode; if (!node || node === this.root) return null; if (__nfAccept(this, node) === 1) return null;
    }
  }
  nextSibling() { return this._ts(true); } previousSibling() { return this._ts(false); }
  nextNode() {
    var node = this.currentNode, r = 1;
    for (;;) {
      while (r !== 2 && node.childNodes && node.childNodes.length) { node = node.childNodes[0]; r = __nfAccept(this, node); if (r === 1) { this.currentNode = node; return node; } }
      var sib = null, t = node;
      while (t) { if (t === this.root) return null; sib = t.nextSibling; if (sib) break; t = t.parentNode; }
      if (!sib) return null;
      node = sib; r = __nfAccept(this, node); if (r === 1) { this.currentNode = node; return node; }
    }
  }
  previousNode() {
    var node = this.currentNode;
    while (node !== this.root) {
      var sib = node.previousSibling;
      while (sib) { node = sib; var r = __nfAccept(this, node); while (r !== 2 && node.childNodes && node.childNodes.length) { node = node.lastChild; r = __nfAccept(this, node); } if (r === 1) { this.currentNode = node; return node; } sib = node.previousSibling; }
      if (node === this.root || !node.parentNode) return null;
      node = node.parentNode; if (__nfAccept(this, node) === 1) { this.currentNode = node; return node; }
    }
    return null;
  }
}
class NodeIterator {
  constructor(root, what, filter) { this.root = root; this.whatToShow = what === undefined || what === null ? 0xFFFFFFFF : what >>> 0; this.filter = filter || null; this.referenceNode = root; this.pointerBeforeReferenceNode = true; }
  _list() { var out = []; (function rec(n) { out.push(n); for (var i = 0; i < (n.childNodes ? n.childNodes.length : 0); i++) rec(n.childNodes[i]); })(this.root); return out; }
  nextNode() { var l = this._list(), i = l.indexOf(this.referenceNode); if (i < 0) i = 0; else if (!this.pointerBeforeReferenceNode) i++; this.pointerBeforeReferenceNode = false; for (; i < l.length; i++) if (__nfAccept(this, l[i]) === 1) { this.referenceNode = l[i]; return l[i]; } return null; }
  previousNode() { var l = this._list(), i = l.indexOf(this.referenceNode); if (this.pointerBeforeReferenceNode) i--; this.pointerBeforeReferenceNode = true; for (; i >= 0; i--) if (__nfAccept(this, l[i]) === 1) { this.referenceNode = l[i]; return l[i]; } return null; }
  detach() {}
}
G.TreeWalker = TreeWalker; G.NodeIterator = NodeIterator;
document.createTreeWalker = function (r, w, f) { return new TreeWalker(r, w, f); };
document.createNodeIterator = function (r, w, f) { return new NodeIterator(r, w, f); };
/*@fimchunk*/
__lazyDef('treewalker', [[G,'TreeWalker'],[G,'NodeIterator'],[G,'NodeFilter'],[document,'createTreeWalker'],[document,'createNodeIterator']]);

/*@chunk xpath*/
/* ---------- XPath basico (document.evaluate converte para seletor CSS) ---------- */
var XPathResult = { ANY_TYPE: 0, NUMBER_TYPE: 1, STRING_TYPE: 2, BOOLEAN_TYPE: 3, UNORDERED_NODE_ITERATOR_TYPE: 4, ORDERED_NODE_ITERATOR_TYPE: 5, UNORDERED_NODE_SNAPSHOT_TYPE: 6, ORDERED_NODE_SNAPSHOT_TYPE: 7, ANY_UNORDERED_NODE_TYPE: 8, FIRST_ORDERED_NODE_TYPE: 9 };
G.XPathResult = function XPathResult() {}; Object.assign(G.XPathResult, XPathResult); Object.assign(G.XPathResult.prototype, XPathResult);
function __xpathToCSS(x) {
  var s = String(x).trim(), css = '', i = 0;
  if (s.indexOf('//') !== 0 && s.indexOf('/') !== 0 && s.indexOf('.//') !== 0) s = './/' + s;
  s = s.replace(/^\.\/\//, '//').replace(/^\.\//, '/');
  var re = /(\/\/?)([\w*-]+|\*)((?:\[[^\]]+\])*)/g, m, first = true;
  while ((m = re.exec(s))) {
    var sep = m[1] === '//' ? (first ? '' : ' ') : (first ? ':scope > ' : ' > ');
    var tag = m[2] === '*' ? '*' : m[2].toLowerCase(), preds = '';
    (m[3].match(/\[[^\]]+\]/g) || []).forEach(function (p) {
      p = p.slice(1, -1).trim(); var pm;
      if (/^\d+$/.test(p)) preds += ':nth-of-type(' + p + ')';
      else if ((pm = /^@([\w-]+)\s*=\s*['"]([^'"]*)['"]$/.exec(p))) preds += '[' + pm[1] + '="' + pm[2] + '"]';
      else if ((pm = /^@([\w-]+)$/.exec(p))) preds += '[' + pm[1] + ']';
      else if ((pm = /^contains\(\s*@([\w-]+)\s*,\s*['"]([^'"]*)['"]\s*\)$/.exec(p))) preds += '[' + pm[1] + '*="' + pm[2] + '"]';
      else if (p === 'last()') preds += ':last-of-type';
      else throw new DOMException('XPath nao suportado no PS2: ' + x, 'NotSupportedError');
    });
    css += sep + tag + preds; first = false;
  }
  if (!css) throw new DOMException('XPath nao suportado no PS2: ' + x, 'NotSupportedError');
  return css.replace(/^:scope > html > body/, 'body').replace(/^:scope > html/, 'html');
}
document.evaluate = function (expr, ctx, ns, type) {
  ctx = ctx || document;
  var e = String(expr).trim(), list, num = null, m;
  if ((m = /^count\((.*)\)$/.exec(e))) num = (ctx.nodeType === 9 ? document : ctx).querySelectorAll(__xpathToCSS(m[1])).length;
  else { var root = ctx.nodeType === 9 ? document.documentElement : ctx; var css = __xpathToCSS(e); list = css.indexOf(':scope') === 0 ? root.querySelectorAll(css.replace(/^:scope > /, '')).filter(function (n) { return n.parentNode === root || (ctx.nodeType === 9 && n === root); }) : (ctx.nodeType === 9 ? document : ctx).querySelectorAll(css); if (ctx.nodeType === 9 && /^html\b/.test(css) && !list.length && css === 'html') list = [document.documentElement]; }
  var r = Object.create(G.XPathResult.prototype), it = 0;
  r.resultType = num !== null ? 1 : (type || 4);
  r.numberValue = num !== null ? num : NaN; r.booleanValue = num !== null ? num > 0 : !!(list && list.length); r.stringValue = list && list[0] ? list[0].textContent : '';
  r.snapshotLength = list ? list.length : 0; r.snapshotItem = function (i) { return list && list[i] || null; };
  r.singleNodeValue = list && list[0] || null; r.iterateNext = function () { return list && list[it++] || null; }; r.invalidIteratorState = false;
  return r;
};
document.createExpression = function (e) { return { evaluate: function (ctx, t) { return document.evaluate(e, ctx, null, t); } }; };
document.createNSResolver = function (n) { return n; };
G.XPathEvaluator = function XPathEvaluator() { this.evaluate = document.evaluate; this.createExpression = document.createExpression; };
G.XPathExpression = function XPathExpression() {};
/*@fimchunk*/
__lazyDef('xpath', [[G,'XPathEvaluator'],[G,'XPathExpression'],[G,'XPathResult'],[document,'evaluate'],[document,'createExpression'],[document,'createNSResolver']]);

/*@chunk animations*/
/* ---------- Web Animations (el.animate de verdade, Animation, KeyframeEffect, document.timeline) ---------- */
var __waRun = [], __waDone = [], __waTicking = false;
function __waTick() {
  var list = __waRun.slice();
  for (var i = 0; i < list.length; i++) { try { list[i]._tick(); } catch (e) { __reportError(e); } }
  if (__waRun.length) requestAnimationFrame(__waTick); else __waTicking = false;
}
function __waAdd(a) { var i = __waDone.indexOf(a); if (i >= 0) __waDone.splice(i, 1); if (__waRun.indexOf(a) < 0) __waRun.push(a); if (!__waTicking) { __waTicking = true; requestAnimationFrame(__waTick); } }
function __waRemove(a) { var i = __waRun.indexOf(a); if (i >= 0) __waRun.splice(i, 1); i = __waDone.indexOf(a); if (i >= 0) __waDone.splice(i, 1); }
function __parseKF(kf) {
  if (!kf) return [];
  if (!Array.isArray(kf)) {
    var props = Object.keys(kf).filter(function (k) { return k !== 'offset' && k !== 'easing' && k !== 'composite'; }), n = 0;
    props.forEach(function (p) { var v = kf[p]; n = Math.max(n, Array.isArray(v) ? v.length : 1); });
    var arr = [];
    for (var i = 0; i < n; i++) {
      var f = {};
      props.forEach(function (p) { var v = Array.isArray(kf[p]) ? kf[p] : [kf[p]]; if (v.length === 1 && n > 1) { if (i === n - 1) f[p] = v[0]; } else if (i < v.length) f[p] = v[i]; });
      if (Array.isArray(kf.offset)) f.offset = kf.offset[i];
      if (Array.isArray(kf.easing)) f.easing = kf.easing[i]; else if (kf.easing) f.easing = kf.easing;
      arr.push(f);
    }
    kf = arr;
  }
  var out = kf.map(function (f) { var o = { offset: f.offset == null ? null : +f.offset, easing: f.easing || 'linear', props: {} }; for (var k in f) if (k !== 'offset' && k !== 'easing' && k !== 'composite' && f[k] != null) o.props[k.indexOf('-') >= 0 ? k : __kebab(k)] = String(f[k]); return o; });
  if (out.length === 1 && out[0].offset === null) out[0].offset = 1;
  if (out.length && out[0].offset === null) out[0].offset = 0;
  if (out.length > 1 && out[out.length - 1].offset === null) out[out.length - 1].offset = 1;
  for (var j = 1; j < out.length - 1; j++) if (out[j].offset === null) { var e = j; while (out[e].offset === null) e++; var a = out[j - 1].offset, b = out[e].offset; for (var k2 = j; k2 < e; k2++) out[k2].offset = a + (b - a) * (k2 - j + 1) / (e - j + 1); }
  return out;
}
class AnimationEffect {}
class KeyframeEffect extends AnimationEffect {
  constructor(target, kf, opt) {
    super();
    if (target instanceof KeyframeEffect) { var src = target; target = src.target; kf = src._kfRaw; opt = Object.assign({}, src._opt); }
    this.target = target || null; this.pseudoElement = null; this.composite = 'replace'; this.iterationComposite = 'replace';
    this._kfRaw = kf; this._kf = __parseKF(kf); this._opt = typeof opt === 'number' ? { duration: opt } : Object.assign({}, opt || {}); this._saved = null;
  }
  getKeyframes() { return this._kf.map(function (f) { var o = { offset: f.offset, computedOffset: f.offset, easing: f.easing, composite: 'auto' }; for (var p in f.props) o[p.replace(/-(\w)/g, function (m, c) { return c.toUpperCase(); })] = f.props[p]; return o; }); }
  setKeyframes(kf) { this._clear(); this._kfRaw = kf; this._kf = __parseKF(kf); }
  getTiming() { var t = this._timing(); return { delay: t.delay, endDelay: t.endDelay, fill: this._opt.fill || 'auto', iterationStart: t.iterationStart, iterations: t.iterations, duration: this._opt.duration === undefined ? 'auto' : this._opt.duration, direction: t.direction, easing: t.easing }; }
  updateTiming(t) { Object.assign(this._opt, t || {}); }
  getComputedTiming() { var t = this._timing(), a = this._anim, lt = a ? a.currentTime : null; var r = { delay: t.delay, endDelay: t.endDelay, fill: t.fill, iterationStart: t.iterationStart, iterations: t.iterations, duration: t.duration, direction: t.direction, easing: t.easing, activeDuration: t.activeDuration, endTime: t.delay + t.activeDuration + t.endDelay, localTime: lt, progress: null, currentIteration: null }; if (lt !== null && t.duration > 0) { var at = Math.min(Math.max(lt - t.delay, 0), t.activeDuration); var ov = at / t.duration + t.iterationStart; r.currentIteration = Math.min(Math.floor(ov), t.iterations - 1); r.progress = ov - Math.floor(ov) || (at >= t.activeDuration ? 1 : 0); } return r; }
  _timing() {
    var o = this._opt, d = o.duration === undefined || o.duration === 'auto' ? 0 : Math.max(0, +o.duration || 0), it = o.iterations === undefined ? 1 : +o.iterations;
    if (!(it >= 0)) it = 1;
    return { duration: d, iterations: it, delay: +o.delay || 0, endDelay: +o.endDelay || 0, iterationStart: +o.iterationStart || 0, direction: o.direction || 'normal', fill: !o.fill || o.fill === 'auto' ? 'none' : o.fill, easing: o.easing || 'linear', activeDuration: it === Infinity ? (d ? Infinity : 0) : d * it };
  }
  _applyAt(t) {
    if (!this.target || t === null) { this._clear(); return; }
    var T = this._timing(), at;
    if (t < T.delay) { if (T.fill === 'backwards' || T.fill === 'both') at = 0; else { this._clear(); return; } }
    else if (t >= T.delay + T.activeDuration) { if (T.fill === 'forwards' || T.fill === 'both') at = T.activeDuration; else { this._clear(); return; } }
    else at = t - T.delay;
    var p, iter;
    if (T.duration === 0) { iter = Math.max(0, Math.ceil(T.iterations + T.iterationStart) - 1); p = (T.iterations + T.iterationStart) % 1 || 1; if (t < T.delay) { iter = Math.floor(T.iterationStart); p = T.iterationStart % 1; } }
    else { var ov = at / T.duration + T.iterationStart; iter = Math.floor(ov); p = ov - iter; if (at >= T.activeDuration && T.activeDuration > 0 && p === 0 && T.iterations !== Infinity) { iter = iter - 1; p = 1; } }
    var dir = T.direction, rev = dir === 'reverse' || (dir === 'alternate' && iter % 2 === 1) || (dir === 'alternate-reverse' && iter % 2 === 0);
    if (rev) p = 1 - p;
    this._write(__ease(T.easing, p));
  }
  _write(p) {
    var el = this.target, kf = this._kf, st = el.style, self = this;
    if (!this._saved) { this._saved = {}; this._base = {}; }
    var props = {}; kf.forEach(function (f) { for (var k in f.props) props[k] = 1; });
    for (var prop in props) {
      if (!(prop in this._saved)) { this._saved[prop] = st.getPropertyValue(prop); this._base[prop] = this._saved[prop] || __csValue(el, prop) || UA_DEFAULTS[prop] || ''; }
      var fr = kf.filter(function (f) { return prop in f.props; }).map(function (f) { return { o: f.offset, v: f.props[prop], e: f.easing }; });
      if (fr[0].o > 0) fr.unshift({ o: 0, v: this._base[prop], e: 'linear' });
      if (fr[fr.length - 1].o < 1) fr.push({ o: 1, v: this._base[prop], e: 'linear' });
      var a = fr[0], b = fr[fr.length - 1];
      for (var i = 0; i < fr.length - 1; i++) if (p >= fr[i].o && p <= fr[i + 1].o) { a = fr[i]; b = fr[i + 1]; break; }
      if (p < 0) { a = fr[0]; b = fr[1]; } else if (p > 1) { a = fr[fr.length - 2]; b = fr[fr.length - 1]; }
      var lt = b.o > a.o ? (p - a.o) / (b.o - a.o) : (p >= b.o ? 1 : 0);
      var v = lt <= 0 && p >= 0 ? a.v : lt >= 1 && p <= 1 ? b.v : __interp(a.v, b.v, __ease(a.e, lt));
      if (st.getPropertyValue(prop) !== v) st.setProperty(prop, v);
    }
  }
  _clear() {
    if (!this._saved || !this.target) { this._saved = null; return; }
    var st = this.target.style, sv = this._saved; this._saved = null;
    for (var k in sv) { if (sv[k]) st.setProperty(k, sv[k]); else st.removeProperty(k); }
  }
  _commit() { if (this._saved) { var st = this.target.style; for (var k in this._saved) this._saved[k] = st.getPropertyValue(k); } }
}
class AnimationTimeline { get currentTime() { return performance.now(); } }
class DocumentTimeline extends AnimationTimeline { constructor(o) { super(); this._origin = o && o.originTime || 0; } get currentTime() { return performance.now() - this._origin; } }
G.AnimationEffect = AnimationEffect; G.KeyframeEffect = KeyframeEffect; G.AnimationTimeline = AnimationTimeline; G.DocumentTimeline = DocumentTimeline;
G.ScrollTimeline = G.ViewTimeline = function () { throw new DOMException('ScrollTimeline nao e suportado no PS2', 'NotSupportedError'); };
document.timeline = new DocumentTimeline();
__subEvent('AnimationPlaybackEvent', { currentTime: null, timelineTime: null });
class Animation extends EventTarget {
  constructor(effect, timeline) {
    super();
    this._effect = null; this.effect = effect || null; this.timeline = timeline === undefined ? document.timeline : timeline;
    this.id = ''; this.onfinish = this.oncancel = this.onremove = null; this.replaceState = 'active';
    this._rate = 1; this._start = null; this._hold = null; this._state = 'idle'; this._settled = false;
    this._mk(); this.ready = Promise.resolve(this);
  }
  get effect() { return this._effect; }
  set effect(e) { if (this._effect) { this._effect._clear(); this._effect._anim = null; } this._effect = e || null; if (e) e._anim = this; }
  _mk() { var self = this; this.finished = new Promise(function (ok, bad) { self._fok = ok; self._fbad = bad; }); this.finished.catch(function () {}); this._settled = false; }
  _now() { return document.timeline.currentTime; }
  get playState() { return this._state; }
  get pending() { return false; }
  get currentTime() { if (this._state === 'idle') return null; if (this._hold !== null) return this._hold; return (this._now() - this._start) * this._rate; }
  set currentTime(t) { if (t === null) return; t = +t; if (this._state === 'running') this._start = this._now() - t / this._rate; else { this._hold = t; if (this._state === 'idle' || this._state === 'finished') this._state = 'paused'; } this._apply(); this._check(); }
  get startTime() { return this._state === 'running' ? this._start : null; }
  set startTime(t) { if (t === null) { this.pause(); return; } this._start = +t; this._hold = null; this._state = 'running'; if (this._settled) this._mk(); __waAdd(this); this._apply(); }
  get playbackRate() { return this._rate; }
  set playbackRate(r) { var ct = this.currentTime; this._rate = +r || 0; if (ct !== null && this._state === 'running') this._start = this._now() - (this._rate ? ct / this._rate : 0); }
  updatePlaybackRate(r) { this.playbackRate = r; }
  _end() { var t = this._effect ? this._effect._timing() : null; return t ? Math.max(0, t.delay + t.activeDuration + t.endDelay) : 0; }
  play() {
    var end = this._end(), ct = this.currentTime;
    if (this._state === 'idle' || this._state === 'finished' || ct === null || (this._rate > 0 && ct >= end) || (this._rate < 0 && ct <= 0)) { ct = this._rate < 0 ? end : 0; if (this._settled) this._mk(); }
    if (end === Infinity && this._rate < 0) throw new DOMException('Nao da para tocar ao contrario uma animacao infinita', 'InvalidStateError');
    this._state = 'running'; this._hold = null; this._start = this._now() - (this._rate ? ct / this._rate : 0);
    __waAdd(this); this._apply();
  }
  pause() { var ct = this.currentTime; if (ct === null) ct = this._rate < 0 ? this._end() : 0; this._hold = ct; this._state = 'paused'; __waRemove(this); __waDone.push(this); this._apply(); }
  finish() { if (this._rate === 0 || (this._rate > 0 && this._end() === Infinity)) throw new DOMException('Nao da para terminar esta animacao', 'InvalidStateError'); this._hold = this._rate < 0 ? 0 : this._end(); this._state = 'running'; this._apply(); this._check(true); }
  cancel() {
    if (this._state === 'idle') return;
    this._state = 'idle'; this._hold = null; this._start = null; __waRemove(this);
    if (this._effect) this._effect._clear();
    if (!this._settled) { this._settled = true; this._fbad(new DOMException('The user aborted a request.', 'AbortError')); }
    this._mk();
    this.dispatchEvent(new AnimationPlaybackEvent('cancel', { currentTime: null, timelineTime: this._now() }));
  }
  reverse() { var ct = this.currentTime; this._rate = -this._rate; if (ct === null) { this.play(); return; } this._state = 'running'; this._hold = null; if (this._settled) this._mk(); this._start = this._now() - ct / this._rate; __waAdd(this); this._apply(); }
  persist() { this.replaceState = 'persisted'; }
  commitStyles() { if (this._effect) this._effect._commit(); }
  _apply() { if (this._effect) this._effect._applyAt(this.currentTime); }
  _tick() { this._apply(); this._check(); }
  _check(force) {
    if (this._state !== 'running') return;
    var ct = this.currentTime, end = this._end();
    if (force || (this._rate > 0 && ct >= end) || (this._rate < 0 && ct <= 0)) {
      this._hold = this._rate < 0 ? 0 : end; this._state = 'finished';
      __waRemove(this); __waDone.push(this); if (__waDone.length > 300) __waDone.shift();
      this._apply();
      if (!this._settled) { this._settled = true; this._fok(this); }
      var self = this, ev = new AnimationPlaybackEvent('finish', { currentTime: this._hold, timelineTime: this._now() });
      Promise.resolve().then(function () { self.dispatchEvent(ev); });
    }
  }
}
G.Animation = Animation; G.CSSAnimation = G.CSSTransition = Animation;
Element.prototype.animate = function (kf, opt) {
  var eff = new KeyframeEffect(this, kf, opt), a = new Animation(eff, opt && opt.timeline !== undefined ? opt.timeline : document.timeline);
  if (opt && typeof opt === 'object' && opt.id) a.id = String(opt.id);
  a.play();
  return a;
};
function __animsOf(el, sub) { return __waRun.concat(__waDone).filter(function (a) { var t = a._effect && a._effect.target; return t && (t === el || (sub && el.contains(t))) && a._state !== 'idle'; }); }
Element.prototype.getAnimations = function (o) { return __animsOf(this, o && o.subtree); };
document.getAnimations = function () { return __animsOf(document, true); };
/*@fimchunk*/
__lazyDef('animations', [[G,'Animation'],[G,'AnimationEffect'],[G,'KeyframeEffect'],[G,'AnimationTimeline'],[G,'DocumentTimeline'],[G,'CSSAnimation'],[G,'CSSTransition'],[G,'ScrollTimeline'],[G,'ViewTimeline'],[Element.prototype,'animate'],[Element.prototype,'getAnimations'],[document,'timeline'],[document,'getAnimations']]);

