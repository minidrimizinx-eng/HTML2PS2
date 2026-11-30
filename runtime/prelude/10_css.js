/* ==== CSS: parser, seletores, cascata ==== */
var __sheets = [];        /* {rules:[{sel, spec, decls, order}]} */
var __ruleOrder = 0;
var __hasHover = false;
var __keyframes = {};

function __stripComments(s) { return s.replace(/\/\*[\s\S]*?\*\//g, ''); }

function parseDecls(text) {
  var out = [];
  var parts = [], cur = '', depth = 0, q = null;
  for (var i = 0; i < text.length; i++) {
    var ch = text[i];
    if (q) { cur += ch; if (ch === q) q = null; continue; }
    if (ch === '"' || ch === "'") { q = ch; cur += ch; continue; }
    if (ch === '(') depth++; else if (ch === ')') depth--;
    if (ch === ';' && depth === 0) { parts.push(cur); cur = ''; } else cur += ch;
  }
  parts.push(cur);
  for (var j = 0; j < parts.length; j++) {
    var d = parts[j], k = d.indexOf(':');
    if (k < 0) continue;
    var name = d.slice(0, k).trim().toLowerCase(), val = d.slice(k + 1).trim();
    if (!name) continue;
    var imp = false;
    if (/!\s*important$/i.test(val)) { imp = true; val = val.replace(/!\s*important$/i, '').trim(); }
    expandShorthand(name, val, out, imp);
  }
  return out;
}

function __splitTop(v) {   /* separa por espacos fora de parenteses */
  var out = [], cur = '', depth = 0;
  for (var i = 0; i < v.length; i++) {
    var ch = v[i];
    if (ch === '(') depth++; else if (ch === ')') depth--;
    if (/\s/.test(ch) && depth === 0) { if (cur) out.push(cur); cur = ''; } else cur += ch;
  }
  if (cur) out.push(cur);
  return out;
}
function __box4(v) {
  var p = __splitTop(v);
  if (p.length === 1) return [p[0], p[0], p[0], p[0]];
  if (p.length === 2) return [p[0], p[1], p[0], p[1]];
  if (p.length === 3) return [p[0], p[1], p[2], p[1]];
  return [p[0], p[1], p[2], p[3]];
}
var __SIDES = ['top', 'right', 'bottom', 'left'];
var __BSTYLES = /^(none|hidden|dotted|dashed|solid|double|groove|ridge|inset|outset)$/;
function __isColorTok(t) { return parseColor(t) !== null; }
var __LATE_SH = /^(margin|padding|inset|border(-top|-right|-bottom|-left|-width|-style|-color|-radius)?|background|font|flex|flex-flow|gap|grid-gap|place-items|place-content|overflow|text-decoration|(margin|padding|inset)-(inline|block)(-start|-end)?|border-(inline|block)(-start|-end)?)$/;
function expandShorthand(n, v, out, imp) {
  function push(a, b) { out.push([a, b, imp]); }
  var i, p;
  if (v.indexOf('var(') >= 0 && __LATE_SH.test(n)) { push('_sh:' + n, v); return; }
  /* propriedades logicas (horizontal, escrita da esquerda p/ direita) */
  var lg = /^(margin|padding|inset|border)-(inline|block)(-start|-end)?(-width|-style|-color)?$/.exec(n);
  if (lg) {
    var sd = lg[2] === 'inline' ? ['left', 'right'] : ['top', 'bottom'];
    var pp = __splitTop(v), vals = lg[3] ? [v] : [pp[0], pp[1] || pp[0]];
    var sides = lg[3] === '-start' ? [sd[0]] : lg[3] === '-end' ? [sd[1]] : sd;
    for (i = 0; i < sides.length; i++) {
      var val = lg[3] ? v : vals[i];
      if (lg[1] === 'inset') push(sides[i], val);
      else if (lg[1] === 'border') { if (lg[4]) push('border-' + sides[i] + lg[4], val); else expandShorthand('border-' + sides[i], v, out, imp); }
      else push(lg[1] + '-' + sides[i], val);
    }
    return;
  }
  var lsz = /^(min-|max-)?(inline|block)-size$/.exec(n);
  if (lsz) { push((lsz[1] || '') + (lsz[2] === 'inline' ? 'width' : 'height'), v); return; }
  switch (n) {
  case 'margin': case 'padding':
    p = __box4(v); for (i = 0; i < 4; i++) push(n + '-' + __SIDES[i], p[i]); return;
  case 'inset':
    p = __box4(v); for (i = 0; i < 4; i++) push(__SIDES[i], p[i]); return;
  case 'border': case 'border-top': case 'border-right': case 'border-bottom': case 'border-left': case 'outline': {
    if (n === 'outline') return;
    var w = 'medium', s = 'none', c = 'currentcolor';
    if (v !== 'none' && v !== '0') {
      __splitTop(v).forEach(function (t) {
        if (__BSTYLES.test(t)) s = t; else if (/^[\d.]|^(thin|medium|thick)$/.test(t)) w = t; else c = t;
      });
    } else w = '0';
    var sides = n === 'border' ? __SIDES : [n.slice(7)];
    sides.forEach(function (sd) { push('border-' + sd + '-width', w); push('border-' + sd + '-style', s); push('border-' + sd + '-color', c); });
    return; }
  case 'border-width': case 'border-style': case 'border-color':
    p = __box4(v); var suf = n.slice(6); for (i = 0; i < 4; i++) push('border-' + __SIDES[i] + '-' + suf, p[i]); return;
  case 'border-radius':
    p = __box4(v.split('/')[0].trim());
    push('border-top-left-radius', p[0]); push('border-top-right-radius', p[1]); push('border-bottom-right-radius', p[2]); push('border-bottom-left-radius', p[3]); return;
  case 'background': {
    if (v === 'none') { push('background-color', 'transparent'); push('background-image', 'none'); return; }
    var col = null, img = null, rest = [];
    var layers = v.split(/,(?![^(]*\))/);
    var last = layers[layers.length - 1];
    __splitTop(layers[0]).forEach(function (t) {
      if (/^(url|linear-gradient|radial-gradient|repeating-linear-gradient)\(/i.test(t)) img = t;
    });
    __splitTop(last).forEach(function (t) {
      if (/^(url|linear-gradient|radial-gradient|repeating-linear-gradient)\(/i.test(t)) { if (!img) img = t; }
      else if (__isColorTok(t)) col = t; else rest.push(t);
    });
    push('background-color', col || 'transparent');
    push('background-image', img || 'none');
    var rs = rest.join(' ');
    var rep = /(no-repeat|repeat-x|repeat-y|repeat|space|round)/.exec(rs);
    push('background-repeat', rep ? rep[1] : 'repeat');
    if (rs.indexOf('/') >= 0) { push('background-size', rs.split('/')[1].trim().split(/\s+(?=no-repeat|repeat|fixed|scroll)/)[0]); push('background-position', rs.split('/')[0].trim()); }
    else { var pos = rest.filter(function (t) { return !/repeat|fixed|scroll|local|border-box|padding-box|content-box/.test(t); }).join(' '); if (pos) push('background-position', pos); }
    return; }
  case 'font': {
    var t = __splitTop(v.replace(/\s*\/\s*/, '/'));
    for (i = 0; i < t.length; i++) {
      var tk = t[i];
      if (/^(bold|bolder|[5-9]00)$/.test(tk)) push('font-weight', tk);
      else if (/^(italic|oblique)$/.test(tk)) push('font-style', tk);
      else if (/^[\d.]/.test(tk) || /^(small|medium|large|x-large|xx-large|smaller|larger|x-small)/.test(tk)) {
        var fs = tk.split('/'); push('font-size', fs[0]); if (fs[1]) push('line-height', fs[1]);
        push('font-family', t.slice(i + 1).join(' ')); break;
      }
    }
    return; }
  case 'flex': {
    if (v === 'none') { push('flex-grow', '0'); push('flex-shrink', '0'); push('flex-basis', 'auto'); return; }
    if (v === 'auto') { push('flex-grow', '1'); push('flex-shrink', '1'); push('flex-basis', 'auto'); return; }
    p = __splitTop(v); push('flex-grow', p[0]); if (p[1] && /^[\d.]+$/.test(p[1])) { push('flex-shrink', p[1]); if (p[2]) push('flex-basis', p[2]); } else if (p[1]) push('flex-basis', p[1]); else push('flex-basis', '0');
    return; }
  case 'flex-flow':
    __splitTop(v).forEach(function (t) { if (/wrap/.test(t)) push('flex-wrap', t); else push('flex-direction', t); }); return;
  case 'gap': case 'grid-gap':
    p = __splitTop(v); push('row-gap', p[0]); push('column-gap', p[1] || p[0]); return;
  case 'place-items': p = __splitTop(v); push('align-items', p[0]); push('justify-items', p[1] || p[0]); return;
  case 'place-content': p = __splitTop(v); push('align-content', p[0]); push('justify-content', p[1] || p[0]); return;
  case 'overflow': p = __splitTop(v); push('overflow', p[0]); return;
  case 'transition': case 'animation':
    push(n, v); return;
  case 'text-decoration': push('text-decoration-line', v.indexOf('underline') >= 0 ? 'underline' : v.indexOf('line-through') >= 0 ? 'line-through' : 'none'); return;
  default:
    if (n.indexOf('-webkit-') === 0 || n.indexOf('-moz-') === 0 || n.indexOf('-ms-') === 0) n = n.replace(/^-(webkit|moz|ms)-/, '');
    push(n, v);
  }
}

/* ---------- seletores ---------- */
/* seletor compilado: lista de compostos da direita p/ esquerda: [{tag,id,cls[],attrs[],pseudo[]}, comb, ...] */
function parseSelector(s) {
  s = s.trim();
  var tokens = [], i = 0, cur = null;
  function newComp() { cur = { tag: null, id: null, cls: [], attrs: [], pseudo: [] }; tokens.push(cur); }
  var pendingComb = null;
  while (i < s.length) {
    var ch = s[i];
    if (/\s/.test(ch) || ch === '>' || ch === '+' || ch === '~') {
      var comb = ' ';
      while (i < s.length && /[\s>+~]/.test(s[i])) { if (s[i] !== ' ' && !/\s/.test(s[i])) comb = s[i]; i++; }
      if (cur) { tokens.push(comb); cur = null; }
      continue;
    }
    if (!cur) newComp();
    var m;
    if (ch === '*') { i++; continue; }
    if (ch === '#') { m = /^#([\w-]+)/.exec(s.slice(i)); if (!m) return null; cur.id = m[1]; i += m[0].length; continue; }
    if (ch === '.') { m = /^\.([\w-]+)/.exec(s.slice(i)); if (!m) return null; cur.cls.push(m[1]); i += m[0].length; continue; }
    if (ch === '[') {
      m = /^\[\s*([\w-]+)\s*(?:([~|^$*]?=)\s*(?:"([^"]*)"|'([^']*)'|([^\]\s]*))\s*)?(?:\s+i)?\]/.exec(s.slice(i));
      if (!m) return null; cur.attrs.push([m[1].toLowerCase(), m[2] || null, m[3] !== undefined ? m[3] : m[4] !== undefined ? m[4] : m[5]]); i += m[0].length; continue;
    }
    if (ch === ':') {
      m = /^::?([\w-]+)(\(((?:[^()]|\([^()]*\))*)\))?/.exec(s.slice(i)); if (!m) return null;
      var pn = m[1].toLowerCase();
      if (s[i + 1] === ':' || pn === 'before' || pn === 'after' || pn === 'placeholder' || pn === 'selection' || pn === 'first-letter' || pn === 'first-line' || pn === '-webkit-scrollbar') return null;
      var arg = m[3];
      if (pn === 'not' || pn === 'is' || pn === 'where') arg = arg.split(',').map(function (x) { return parseSelector(x); }).filter(Boolean);
      if (pn === 'hover') __hasHover = true;
      cur.pseudo.push([pn, arg]); i += m[0].length; continue;
    }
    m = /^[\w-]+/.exec(s.slice(i)); if (!m) return null;
    cur.tag = m[0].toLowerCase(); i += m[0].length;
  }
  if (!tokens.length || typeof tokens[tokens.length - 1] === 'string') return null;
  tokens.reverse();
  return tokens;
}
function selSpec(t) {
  var a = 0, b = 0, c = 0;
  for (var i = 0; i < t.length; i += 2) {
    var x = t[i]; if (x.id) a++; b += x.cls.length + x.attrs.length;
    x.pseudo.forEach(function (p) { if (p[0] !== 'not' && p[0] !== 'where') b++; });
    if (x.tag) c++;
  }
  return a * 10000 + b * 100 + c;
}
function __nth(expr, idx) {   /* idx 1-based */
  expr = expr.replace(/\s/g, '').toLowerCase();
  if (expr === 'odd') return idx % 2 === 1;
  if (expr === 'even') return idx % 2 === 0;
  var m = /^([+-]?\d*)n([+-]\d+)?$/.exec(expr);
  if (!m) return idx === parseInt(expr, 10);
  var a = m[1] === '' || m[1] === '+' ? 1 : m[1] === '-' ? -1 : parseInt(m[1], 10), b = m[2] ? parseInt(m[2], 10) : 0;
  if (a === 0) return idx === b;
  return (idx - b) / a >= 0 && (idx - b) % a === 0;
}
function matchComp(el, c) {
  if (el.nodeType !== 1) return false;
  if (c.tag && c.tag !== el._tag) return false;
  if (c.id && el._attrs.id !== c.id) return false;
  if (c.cls.length) { var cl = el._clsList(); for (var i = 0; i < c.cls.length; i++) if (cl.indexOf(c.cls[i]) < 0) return false; }
  for (var j = 0; j < c.attrs.length; j++) {
    var a = c.attrs[j], v = el._attrs[a[0]];
    if (v === undefined) return false;
    if (a[1]) {
      var w = a[2];
      if (a[1] === '=' && v !== w) return false;
      if (a[1] === '~=' && v.split(/\s+/).indexOf(w) < 0) return false;
      if (a[1] === '^=' && v.indexOf(w) !== 0) return false;
      if (a[1] === '$=' && v.slice(-w.length) !== w) return false;
      if (a[1] === '*=' && v.indexOf(w) < 0) return false;
      if (a[1] === '|=' && v !== w && v.indexOf(w + '-') !== 0) return false;
    }
  }
  for (var k = 0; k < c.pseudo.length; k++) {
    var p = c.pseudo[k], n = p[0], par = el.parentNode;
    var sibs = par ? par.children : [el];
    switch (n) {
    case 'first-child': if (sibs[0] !== el) return false; break;
    case 'last-child': if (sibs[sibs.length - 1] !== el) return false; break;
    case 'only-child': if (sibs.length !== 1) return false; break;
    case 'nth-child': if (!__nth(p[1], sibs.indexOf(el) + 1)) return false; break;
    case 'nth-last-child': if (!__nth(p[1], sibs.length - sibs.indexOf(el))) return false; break;
    case 'first-of-type': case 'last-of-type': case 'nth-of-type': {
      var same = sibs.filter(function (s) { return s._tag === el._tag; });
      if (n === 'first-of-type' && same[0] !== el) return false;
      if (n === 'last-of-type' && same[same.length - 1] !== el) return false;
      if (n === 'nth-of-type' && !__nth(p[1], same.indexOf(el) + 1)) return false;
      break; }
    case 'not': for (var q = 0; q < p[1].length; q++) if (matchSel(el, p[1][q])) return false; break;
    case 'is': case 'where': { var ok = false; for (var q2 = 0; q2 < p[1].length; q2++) if (matchSel(el, p[1][q2])) ok = true; if (!ok) return false; break; }
    case 'hover': if (!__isHovered(el)) return false; break;
    case 'active': if (!__isActive(el)) return false; break;
    case 'focus': case 'focus-visible': case 'focus-within': if (document.activeElement !== el || el === document.body) return false; break;
    case 'root': if (el !== document.documentElement) return false; break;
    case 'empty': if (el.childNodes.length) return false; break;
    case 'checked': if (!el.checked) return false; break;
    case 'disabled': if (!el.disabled) return false; break;
    case 'enabled': if (el.disabled) return false; break;
    case 'link': case 'any-link': if (el._tag !== 'a') return false; break;
    case 'visited': case 'target': return false;
    default: return false;
    }
  }
  return true;
}
function matchSel(el, t) {
  if (!matchComp(el, t[0])) return false;
  var cur = el;
  for (var i = 1; i < t.length; i += 2) {
    var comb = t[i], comp = t[i + 1];
    if (comb === '>') { cur = cur.parentNode; if (!cur || cur.nodeType !== 1 || !matchComp(cur, comp)) return false; }
    else if (comb === ' ') {
      cur = cur.parentNode;
      while (cur && cur.nodeType === 1 && !matchComp(cur, comp)) cur = cur.parentNode;
      if (!cur || cur.nodeType !== 1) return false;
      /* backtracking simples: aceitavel para seletores de jogos */
    } else if (comb === '+') { cur = cur.previousElementSibling; if (!cur || !matchComp(cur, comp)) return false; }
    else if (comb === '~') {
      cur = cur.previousElementSibling;
      while (cur && !matchComp(cur, comp)) cur = cur.previousElementSibling;
      if (!cur) return false;
    }
  }
  return true;
}
var __selCache = new Map();
function compileSelectorList(s) {
  var c = __selCache.get(s);
  if (c) return c;
  c = s.split(/,(?![^(]*\))/).map(function (x) { return parseSelector(x); });
  if (c.some(function (x) { return !x; })) { c = c.filter(Boolean); if (!c.length) throw new SyntaxError("seletor invalido: '" + s + "'"); }
  __selCache.set(s, c);
  return c;
}

function __mediaOk(q) {
  q = q.toLowerCase();
  if (/\bprint\b/.test(q) && !/screen/.test(q)) return false;
  var ok = true;
  q.replace(/\(\s*(min|max)-(width|height|aspect-ratio)\s*:\s*([\d.]+)(px|em|rem)?(?:\s*\/\s*([\d.]+))?\s*\)/g, function (_, mm, dim, v, u, den) {
    v = parseFloat(v) * (u === 'em' || u === 'rem' ? 16 : 1);
    var cur = dim === 'width' ? SW : dim === 'height' ? SH : SW / SH;
    if (dim === 'aspect-ratio') v = v / (parseFloat(den) || 1);
    if (mm === 'min' && cur < v) ok = false;
    if (mm === 'max' && cur > v) ok = false;
  });
  if (/orientation\s*:\s*portrait/.test(q)) ok = false;
  if (/hover\s*:\s*none/.test(q) || /pointer\s*:\s*coarse/.test(q)) ok = false;
  return ok;
}
function parseCSS(text, base) {
  text = __stripComments(text);
  var rules = [];
  var i = 0;
  function block(start) {   /* devolve indice do } correspondente */
    var d = 0, q = null;
    for (var j = start; j < text.length; j++) {
      var ch = text[j];
      if (q) { if (ch === q && text[j - 1] !== '\\') q = null; continue; }
      if (ch === '"' || ch === "'") q = ch;
      else if (ch === '{') d++;
      else if (ch === '}') { d--; if (d === 0) return j; }
    }
    return text.length;
  }
  function parseRange(a, b, out) {
    var k = a;
    while (k < b) {
      var open = text.indexOf('{', k);
      var semi = text.indexOf(';', k);
      if (open < 0 || open >= b) break;
      if (semi >= 0 && semi < open && /^\s*@/.test(text.slice(k, semi))) { k = semi + 1; continue; }  /* @import/@charset */
      var head = text.slice(k, open).trim();
      var close = block(open);
      if (head.charAt(0) === '@') {
        var low = head.toLowerCase();
        if (low.indexOf('@media') === 0) { if (__mediaOk(head.slice(6))) parseRange(open + 1, close, out); }
        else if (low.indexOf('@supports') === 0) parseRange(open + 1, close, out);
        else if (/^@(-webkit-)?keyframes/.test(low)) {
          var name = head.split(/\s+/)[1];
          var frames = [];
          var inner = text.slice(open + 1, close);
          inner.replace(/([^{}]+)\{([^{}]*)\}/g, function (_, sel, body) {
            var decl = parseDecls(body);
            sel.split(',').forEach(function (s) { s = s.trim(); var p = s === 'from' ? 0 : s === 'to' ? 1 : parseFloat(s) / 100; frames.push({ p: p, d: decl }); });
          });
          frames.sort(function (x, y) { return x.p - y.p; });
          __keyframes[name] = frames;
        }
      } else if (head) {
        var decls = parseDecls(text.slice(open + 1, close));
        decls.forEach(function (d) { if (/url\(/i.test(d[1])) d[1] = d[1].replace(/url\(\s*['"]?([^'")]+)['"]?\s*\)/gi, function (_, u) { return /^data:/.test(u) ? 'url(' + u + ')' : 'url("' + resolvePath(u, base) + '")'; }); });
        head.split(/,(?![^(]*\))/).forEach(function (sel) {
          var t = parseSelector(sel);
          if (t) out.push({ sel: t, spec: selSpec(t), decls: decls, order: __ruleOrder++, text: sel.trim() });
        });
      }
      k = close + 1;
    }
  }
  parseRange(0, text.length, rules);
  return rules;
}
function addStyleSheet(text, base, ownerNode) {
  var rules;
  try { rules = parseCSS(text, base || __docBase); } catch (e) { console.warn('CSS ignorado: ' + e.message); rules = []; }
  var sheet = { rules: rules, ownerNode: ownerNode || null, disabled: false };
  sheet.cssRules = rules.map(function (r) { return { selectorText: r.text, style: {} }; });
  sheet.insertRule = function (txt, idx) { var nr = parseCSS(txt, __docBase); Array.prototype.push.apply(sheet.rules, nr); __invalidateAll(); return idx || 0; };
  sheet.deleteRule = function () {};
  __sheets.push(sheet);
  __invalidateAll();
  return sheet;
}

/* ---------- valores ---------- */
var INHERITED = { color: 1, 'font-size': 1, 'font-weight': 1, 'font-style': 1, 'font-family': 1, 'line-height': 1, 'text-align': 1, visibility: 1, 'white-space': 1, 'letter-spacing': 1, 'text-transform': 1, cursor: 1, 'text-shadow': 1, 'image-rendering': 1, 'word-break': 1, 'pointer-events': 1, 'list-style-type': 1, 'text-indent': 1, 'word-spacing': 1 };
var UA_DEFAULTS = {
  display: 'inline', position: 'static', color: '#000', 'font-size': '16px', 'font-weight': 'normal', 'font-style': 'normal',
  'line-height': 'normal', 'text-align': 'start', visibility: 'visible', opacity: '1', 'background-color': 'transparent',
  'background-image': 'none', 'background-repeat': 'repeat', 'background-size': 'auto', 'background-position': '0% 0%',
  'white-space': 'normal', 'z-index': 'auto', overflow: 'visible', transform: 'none', 'transform-origin': '50% 50%',
  'box-sizing': 'content-box', 'flex-direction': 'row', 'justify-content': 'flex-start', 'align-items': 'stretch',
  'flex-wrap': 'nowrap', 'flex-grow': '0', 'flex-shrink': '1', 'flex-basis': 'auto', 'align-self': 'auto', 'row-gap': '0', 'column-gap': '0',
  'letter-spacing': 'normal', 'text-transform': 'none', 'pointer-events': 'auto', 'object-fit': 'fill', 'image-rendering': 'auto',
  'text-shadow': 'none', 'box-shadow': 'none', 'vertical-align': 'baseline', float: 'none', 'text-decoration-line': 'none', 'list-style-type': 'disc', 'text-indent': '0', 'word-spacing': '0', order: '0'
};
var UA_SHEET = 'html,body,div,p,h1,h2,h3,h4,h5,h6,ul,ol,li,header,footer,section,article,nav,main,aside,form,fieldset,figure,figcaption,dl,dt,dd,pre,blockquote,hr,address,details,summary,center,menu,table,tr,tbody,thead,tfoot,caption{display:block}' +
  'li{display:list-item}table{display:block}td,th{display:inline-block}' +
  'head,script,style,link,meta,title,template,noscript,audio,source,base,datalist,option,param,track{display:none}' +
  'body{margin:8px}h1{font-size:2em;margin:0.67em 0;font-weight:bold}h2{font-size:1.5em;margin:0.83em 0;font-weight:bold}h3{font-size:1.17em;margin:1em 0;font-weight:bold}' +
  'h4{margin:1.33em 0;font-weight:bold}h5{font-size:0.83em;margin:1.67em 0;font-weight:bold}h6{font-size:0.67em;margin:2.33em 0;font-weight:bold}' +
  'p,ul,ol,blockquote,pre,figure,dl{margin:1em 0}ul,ol{padding-left:40px}b,strong,th{font-weight:bold}i,em{font-style:italic}small{font-size:0.83em}big{font-size:1.2em}' +
  'center{text-align:center}hr{border:1px solid #888;margin:0.5em 0}a{color:#0000ee;text-decoration:underline}' +
  'button,input,select,textarea{display:inline-block;font-size:13px;padding:2px 6px;border:2px solid #767676;background-color:#efefef;color:#000}' +
  'button{padding:2px 8px;text-align:center}input[type=hidden]{display:none}pre,code{font-family:monospace}pre{white-space:pre}canvas,img,video,svg,iframe{display:inline}' +
  'progress{display:inline-block;width:160px;height:16px;background-color:#ddd}[hidden]{display:none}';
