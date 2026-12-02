/* ==== estilo computado, layout e pintura do DOM ==== */
var __uaRules = null;
var __ruleIndex = null, __ruleIndexGen = -1, __sheetsLen = -1;
function __buildIndex() {
  if (!__uaRules) { var o = __ruleOrder; __uaRules = parseCSS(UA_SHEET, ''); __uaRules.forEach(function (r) { r.ua = true; }); __ruleOrder = o + 1; }
  var idx = { id: {}, cls: {}, tag: {}, any: [] };
  function add(r) {
    var c = r.sel[0];
    if (c.id) (idx.id[c.id] || (idx.id[c.id] = [])).push(r);
    else if (c.cls.length) (idx.cls[c.cls[0]] || (idx.cls[c.cls[0]] = [])).push(r);
    else if (c.tag) (idx.tag[c.tag] || (idx.tag[c.tag] = [])).push(r);
    else idx.any.push(r);
  }
  __uaRules.forEach(add);
  __sheets.forEach(function (s) { if (!s.disabled) s.rules.forEach(add); });
  __ruleIndex = idx;
}
function __matchRules(el) {
  if (el._mgen === __matchGen) return el._mrules;
  if (__ruleIndexGen !== __matchGen) { __buildIndex(); __ruleIndexGen = __matchGen; }
  var cand = [], idx = __ruleIndex, i;
  var id = el._attrs.id; if (id && idx.id[id]) cand = cand.concat(idx.id[id]);
  var cl = el._clsList(); for (i = 0; i < cl.length; i++) if (idx.cls[cl[i]]) cand = cand.concat(idx.cls[cl[i]]);
  if (idx.tag[el._tag]) cand = cand.concat(idx.tag[el._tag]);
  cand = cand.concat(idx.any);
  var out = [];
  for (i = 0; i < cand.length; i++) if (out.indexOf(cand[i]) < 0 && matchSel(el, cand[i].sel)) out.push(cand[i]);
  out.sort(function (a, b) { return (a.ua ? 0 : 1) - (b.ua ? 0 : 1) || a.spec - b.spec || a.order - b.order; });
  el._mrules = out; el._mgen = __matchGen;
  return out;
}

/* ---------- comprimentos ---------- */
/* {px, pct} ; 'auto' -> null */
function __len(v, fs) {
  if (v === undefined || v === null) return null;
  v = String(v).trim();
  if (v === 'auto' || v === '' || v === 'none' || v === 'initial' || v === 'unset' || v === 'fit-content' || v === 'max-content' || v === 'min-content') return null;
  var m = /^([+-]?\d*\.?\d+(?:e[+-]?\d+)?)(px|%|em|rem|[dsl]?vw|[dsl]?vh|[dsl]?vmin|[dsl]?vmax|[dsl]?vi|[dsl]?vb|cqw|cqh|cqi|cqb|cqmin|cqmax|pt|pc|in|cm|mm|q|ch|ex|ic|lh|rlh|cap|fr)?$/i.exec(v);
  if (m) {
    var n = parseFloat(m[1]), u = (m[2] || 'px').toLowerCase();
    u = u.replace(/^[dsl](v)/, '$1').replace(/^cq/, 'v');
    if (u === 'vi') u = 'vw'; if (u === 'vb') u = 'vh';
    if (u === 'q') return { px: n * 0.945, pct: 0 };
    if (u === 'ic' || u === 'cap') u = 'em';
    if (u === 'lh') return { px: n * fs * 1.2, pct: 0 };
    if (u === 'rlh') return { px: n * __rootFs * 1.2, pct: 0 };
    switch (u) {
    case 'px': return { px: n, pct: 0 };
    case '%': return { px: 0, pct: n };
    case 'em': return { px: n * fs, pct: 0 };
    case 'rem': return { px: n * __rootFs, pct: 0 };
    case 'vw': return { px: n * SW / 100, pct: 0 };
    case 'vh': return { px: n * SH / 100, pct: 0 };
    case 'vmin': return { px: n * Math.min(SW, SH) / 100, pct: 0 };
    case 'vmax': return { px: n * Math.max(SW, SH) / 100, pct: 0 };
    case 'pt': return { px: n * 4 / 3, pct: 0 };
    case 'pc': return { px: n * 16, pct: 0 };
    case 'in': return { px: n * 96, pct: 0 };
    case 'cm': return { px: n * 37.8, pct: 0 };
    case 'mm': return { px: n * 3.78, pct: 0 };
    case 'ch': case 'ex': return { px: n * fs * 0.5, pct: 0 };
    case 'fr': return { px: 0, pct: 0, fr: n };
    }
  }
  if (v === 'thin') return { px: 1, pct: 0 };
  if (v === 'medium') return { px: 3, pct: 0 };
  if (v === 'thick') return { px: 5, pct: 0 };
  var cm = /^(calc|min|max|clamp)\((.*)\)$/i.exec(v);
  if (cm) {
    var fn = cm[1].toLowerCase();
    if (fn === 'calc') return __calc(cm[2], fs);
    var args = cm[2].split(/,(?![^(]*\))/).map(function (a) { return __len(a.trim(), fs); });
    if (args.some(function (a) { return !a; })) return null;
    /* min/max/clamp com % : aproxima resolvendo contra a largura da tela */
    var vals = args.map(function (a) { return a.px + a.pct * SW / 100; });
    if (fn === 'min') return { px: Math.min.apply(null, vals), pct: 0 };
    if (fn === 'max') return { px: Math.max.apply(null, vals), pct: 0 };
    return { px: Math.max(vals[0], Math.min(vals[1], vals[2])), pct: 0 };
  }
  if (/^-?\d*\.?\d+$/.test(v)) return { px: parseFloat(v), pct: 0 };
  return null;
}
function __calc(expr, fs) {
  /* soma de termos; cada termo pode ser a*b ou a/b */
  var toks = expr.replace(/\(/g, ' ( ').replace(/\)/g, ' ) ').split(/\s+/).filter(Boolean);
  var pos = 0;
  function prim() {
    var t = toks[pos++];
    if (t === '(') { var r = sum(); pos++; return r; }
    if (/^calc$/i.test(t)) return prim();
    if (/^calc\(/i.test(t)) { toks.splice(pos, 0, t.slice(5)); return prim(); }
    var l = __len(t, fs);
    if (l) { if (/^-?[\d.]+$/.test(t)) l.num = true; return l; }
    return { px: 0, pct: 0 };
  }
  function prod() {
    var a = prim();
    while (toks[pos] === '*' || toks[pos] === '/') {
      var op = toks[pos++], b = prim();
      if (op === '*') { if (b.num) a = { px: a.px * b.px, pct: a.pct * b.px, num: a.num }; else if (a.num) a = { px: b.px * a.px, pct: b.pct * a.px }; }
      else if (b.px) a = { px: a.px / b.px, pct: a.pct / b.px, num: a.num };
    }
    return a;
  }
  function sum() {
    var a = prod();
    while (toks[pos] === '+' || toks[pos] === '-') { var op = toks[pos++], b = prod(); a = op === '+' ? { px: a.px + b.px, pct: a.pct + b.pct } : { px: a.px - b.px, pct: a.pct - b.pct }; }
    return a;
  }
  try { return sum(); } catch (e) { return null; }
}
function __res(l, ref) { return l ? l.px + (l.pct ? l.pct * (ref || 0) / 100 : 0) : 0; }
var __rootFs = 16;

/* ---------- animacoes / transicoes CSS ---------- */
function __interp(a, b, t) {
  if (a === b) return a;
  var ca = parseColor(a), cb = parseColor(b);
  if (ca && cb) return 'rgba(' + (ca[0] + (cb[0] - ca[0]) * t) + ',' + (ca[1] + (cb[1] - ca[1]) * t) + ',' + (ca[2] + (cb[2] - ca[2]) * t) + ',' + (ca[3] + (cb[3] - ca[3]) * t) + ')';
  var re = /-?\d*\.?\d+(?:e-?\d+)?/g;
  var na = String(a).match(re) || [], nb = String(b).match(re) || [];
  if (na.length === nb.length && String(a).replace(re, '#') === String(b).replace(re, '#')) {
    var i = 0;
    return String(b).replace(re, function () { var x = parseFloat(na[i]), y = parseFloat(nb[i]); i++; return String(x + (y - x) * t); });
  }
  if (a === 'none' && /^(translate|rotate|scale)/.test(b)) return __interp(String(b).replace(re, function (n, off, str) { return /scale/.test(str.slice(Math.max(0, off - 8), off)) ? '1' : '0'; }), b, t);
  return t < 0.5 ? a : b;
}
function __ease(name, t) {
  name = name || 'ease';
  if (name === 'linear') return t;
  if (name === 'ease-in') return t * t;
  if (name === 'ease-out') return 1 - (1 - t) * (1 - t);
  if (/^steps\((\d+)/.test(name)) { var n = +RegExp.$1; return Math.min(1, Math.floor(t * n) / n); }
  if (name === 'step-end') return t < 1 ? 0 : 1;
  if (name === 'step-start') return t > 0 ? 1 : 1;
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}
function __time(s) { s = String(s || '0').trim(); var v = parseFloat(s) || 0; return /ms$/.test(s) ? v : v * 1000; }
var __animActive = false;
function __applyAnimations(el, spec, now) {
  var an = spec['animation-name'], a = spec.animation;
  var name = an, dur = spec['animation-duration'], tf = spec['animation-timing-function'], cnt = spec['animation-iteration-count'], dir = spec['animation-direction'], delay = spec['animation-delay'], fill = spec['animation-fill-mode'];
  if (a && a !== 'none') {
    var first = a.split(/,(?![^(]*\))/)[0];
    var parts = __splitTop(first), times = [];
    parts.forEach(function (p) {
      if (/^-?[\d.]+m?s$/.test(p)) times.push(p);
      else if (/^(linear|ease|ease-in|ease-out|ease-in-out|step-start|step-end)$|^steps\(|^cubic-bezier\(/.test(p)) tf = tf || p;
      else if (p === 'infinite' || /^[\d.]+$/.test(p)) cnt = cnt || p;
      else if (/^(normal|reverse|alternate|alternate-reverse)$/.test(p)) dir = dir || p;
      else if (/^(forwards|backwards|both|none)$/.test(p)) fill = fill || p;
      else if (/^(running|paused)$/.test(p)) { /* ignora */ }
      else name = name || p;
    });
    dur = dur || times[0]; delay = delay || times[1];
  }
  if (!name || name === 'none' || !__keyframes[name]) return;
  var D = __time(dur); if (D <= 0) return;
  if (el._animName !== name) { el._animName = name; el._animStart = now; }
  var t = now - el._animStart - __time(delay);
  if (t < 0) { if (fill !== 'backwards' && fill !== 'both') return; t = 0; }
  var iters = cnt === 'infinite' ? Infinity : (parseFloat(cnt) || 1);
  var it = Math.floor(t / D), f = (t % D) / D;
  if (it >= iters) { if (fill !== 'forwards' && fill !== 'both') return; it = iters - 1; f = 1; }
  else __animActive = true;
  var rev = dir === 'reverse' || (dir === 'alternate' && it % 2 === 1) || (dir === 'alternate-reverse' && it % 2 === 0);
  if (rev) f = 1 - f;
  var frames = __keyframes[name];
  /* coleta propriedades */
  var props = {};
  frames.forEach(function (fr) { fr.d.forEach(function (d) { props[d[0]] = 1; }); });
  for (var p in props) {
    var prev = null, next = null;
    for (var i = 0; i < frames.length; i++) {
      var val = null; frames[i].d.forEach(function (d) { if (d[0] === p) val = d[1]; });
      if (val === null) continue;
      if (frames[i].p <= f) prev = [frames[i].p, val];
      if (frames[i].p >= f && !next) next = [frames[i].p, val];
    }
    var base = spec[p] !== undefined ? spec[p] : UA_DEFAULTS[p];
    if (!prev) prev = [0, base]; if (!next) next = [1, base];
    var lt = next[0] > prev[0] ? (f - prev[0]) / (next[0] - prev[0]) : 0;
    spec[p] = __interp(prev[1], next[1], __ease(tf, lt));
  }
}
var __TRANS = { opacity: 1, transform: 1, left: 1, top: 1, right: 1, bottom: 1, width: 1, height: 1, 'background-color': 1, color: 1, 'border-top-color': 1, 'font-size': 1, 'margin-left': 1, 'margin-top': 1, 'border-radius': 1 };
function __applyTransitions(el, spec, now) {
  var tr = spec.transition, tp = spec['transition-property'], td = spec['transition-duration'];
  if ((!tr || tr === 'none') && !td) { el._trPrev = null; return; }
  var defs = [];
  if (tr && tr !== 'none') tr.split(/,(?![^(]*\))/).forEach(function (x) {
    var p = __splitTop(x.trim()), prop = 'all', dur = 0, delay = 0, fn = 'ease', nt = 0;
    p.forEach(function (q) { if (/^-?[\d.]+m?s$/.test(q)) { if (nt++ === 0) dur = __time(q); else delay = __time(q); } else if (/^(linear|ease|ease-in|ease-out|ease-in-out)$|^steps|^cubic/.test(q)) fn = q; else prop = q; });
    defs.push([prop, dur, delay, fn]);
  });
  else (tp || 'all').split(',').forEach(function (p, i) { var ds = String(td).split(','); defs.push([p.trim(), __time(ds[i] || ds[0]), 0, spec['transition-timing-function'] || 'ease']); });
  var prev = el._trPrev || {}, cur = {}, act = el._trAct || (el._trAct = {});
  for (var k in __TRANS) {
    var d = null;
    for (var i = 0; i < defs.length; i++) if (defs[i][0] === k || defs[i][0] === 'all' || (defs[i][0] === 'border-color' && k === 'border-top-color')) d = defs[i];
    if (!d || d[1] <= 0) continue;
    var v = spec[k] !== undefined ? spec[k] : UA_DEFAULTS[k];
    cur[k] = v;
    if (el._trPrev && prev[k] !== undefined && prev[k] !== v) {
      var from = act[k] ? act[k].shown : prev[k];
      act[k] = { from: from, to: v, start: now + d[2], dur: d[1], fn: d[3], shown: from };
    }
    var a = act[k];
    if (a && a.to === v) {
      var t = (now - a.start) / a.dur;
      if (t >= 1) delete act[k];
      else { if (t < 0) t = 0; a.shown = __interp(a.from, a.to, __ease(a.fn, t)); spec[k] = a.shown; __animActive = true; }
    } else if (a) delete act[k];
  }
  el._trPrev = cur;
}

/* ---------- estilo computado ---------- */
function __computeStyle(el, pcs, now) {
  var rules = __matchRules(el);
  var spec = {};
  if (pcs) { var ps = pcs._spec; for (var k in INHERITED) if (ps[k] !== undefined) spec[k] = ps[k]; }
  var imp = [], hasSh = false;
  for (var i = 0; i < rules.length; i++) {
    var d = rules[i].decls;
    for (var j = 0; j < d.length; j++) { if (d[j][2]) imp.push(d[j]); else { if (d[j][0].charCodeAt(0) === 95) { hasSh = true; delete spec[d[j][0]]; } spec[d[j][0]] = d[j][1]; } }
  }
  if (el._st) { var map = el._st._map; for (var sk in map) { if (sk.charCodeAt(0) === 95) { hasSh = true; delete spec[sk]; } spec[sk] = map[sk]; } }
  for (var q = 0; q < imp.length; q++) { if (imp[q][0].charCodeAt(0) === 95) { hasSh = true; delete spec[imp[q][0]]; } spec[imp[q][0]] = imp[q][1]; }
  if (hasSh) spec = __expandLateShorthands(spec, el);
  /* presentational attrs */
  if (el._tag === 'img' || el._tag === 'canvas' || el._tag === 'video' || el._tag === 'iframe' || el._tag === 'svg') {
    if (spec.width === undefined && el._attrs.width !== undefined) spec.width = /%$/.test(el._attrs.width) ? el._attrs.width : (parseFloat(el._attrs.width) || 0) + 'px';
    if (spec.height === undefined && el._attrs.height !== undefined) spec.height = /%$/.test(el._attrs.height) ? el._attrs.height : (parseFloat(el._attrs.height) || 0) + 'px';
  }
  if (el._attrs.bgcolor && spec['background-color'] === undefined) spec['background-color'] = el._attrs.bgcolor;
  if (el._attrs.align === 'center' && spec['text-align'] === undefined) spec['text-align'] = 'center';
  if (el._tag === 'font' && el._attrs.color) spec.color = el._attrs.color;
  /* inherit/initial */
  for (var n in spec) {
    var v = spec[n];
    if (v === 'inherit') { if (pcs && pcs._spec[n] !== undefined) spec[n] = pcs._spec[n]; else delete spec[n]; }
    else if (v === 'initial' || v === 'unset' || v === 'revert') { if (v === 'unset' && INHERITED[n] && pcs && pcs._spec[n] !== undefined) spec[n] = pcs._spec[n]; else delete spec[n]; }
    else if (typeof v === 'string' && v.indexOf('var(') >= 0) spec[n] = __resolveVars(v, el, spec);
  }
  if (spec.animation || spec['animation-name']) __applyAnimations(el, spec, now);
  if (spec.transition || spec['transition-duration']) __applyTransitions(el, spec, now);
  return __finishStyle(el, spec, pcs);
}
function __expandLateShorthands(spec, el) {
  /* "_sh:background" = shorthand com var(): resolve e expande na ordem certa */
  var out = {};
  for (var k in spec) {
    if (k.charCodeAt(0) === 95 && k.indexOf('_sh:') === 0) {
      var tmp = []; expandShorthand(k.slice(4), __resolveVars(spec[k], el, spec), tmp, false);
      for (var i = 0; i < tmp.length; i++) { delete out[tmp[i][0]]; out[tmp[i][0]] = tmp[i][1]; }
    } else { delete out[k]; out[k] = spec[k]; }
  }
  return out;
}
function __resolveVars(v, el, spec) {
  var guard = 0;
  while (v.indexOf('var(') >= 0 && guard++ < 10) {
    v = v.replace(/var\(\s*(--[\w-]+)\s*(?:,\s*((?:[^()]|\([^()]*\))*))?\)/g, function (_, name, fb) {
      var val = spec[name];
      if (val === undefined) { var n = el.parentNode; while (n && n.nodeType === 1) { if (n._cs && n._cs._spec[name] !== undefined) { val = n._cs._spec[name]; break; } n = n.parentNode; } }
      return val !== undefined ? val : (fb !== undefined ? fb : '');
    });
  }
  return v;
}
function __sp(spec, k) { var v = spec[k]; return v === undefined ? UA_DEFAULTS[k] : v; }
function __finishStyle(el, spec, pcs) {
  var cs = { _spec: spec };
  var pfs = pcs ? pcs.fontSize : 16;
  var fsv = spec['font-size'];
  var fs = pfs;
  if (fsv !== undefined && fsv !== (pcs && pcs._spec['font-size'])) {
    var kw = { 'xx-small': 9, 'x-small': 10, small: 13, medium: 16, large: 18, 'x-large': 24, 'xx-large': 32, 'xxx-large': 48 };
    if (kw[fsv]) fs = kw[fsv]; else if (fsv === 'smaller') fs = pfs * 0.83; else if (fsv === 'larger') fs = pfs * 1.2;
    else { var l = __len(fsv, pfs); if (l) fs = l.px + l.pct * pfs / 100; }
  }
  cs.fontSize = fs;
  if (el === document.documentElement) __rootFs = fs;
  for (var cp in spec) if (cp.charCodeAt(0) === 45 && cp.charCodeAt(1) === 45) { /* variavel CSS: ja esta em _spec */ }
  var d = __sp(spec, 'display');
  if (el._attrs.hidden !== undefined && spec.display === undefined) d = 'none';
  cs.display = d;
  cs.position = __sp(spec, 'position');
  cs.float = __sp(spec, 'float');
  cs.color = parseColor(__sp(spec, 'color')) || (pcs ? pcs.color : [0, 0, 0, 1]);
  var fw = __sp(spec, 'font-weight');
  cs.bold = fw === 'bold' || fw === 'bolder' || parseInt(fw, 10) >= 600;
  cs.italic = /italic|oblique/.test(__sp(spec, 'font-style'));
  var lh = __sp(spec, 'line-height');
  if (lh === 'normal') cs.lineHeight = fs * 1.2;
  else if (/^[\d.]+$/.test(lh)) cs.lineHeight = fs * parseFloat(lh);
  else { var ll = __len(lh, fs); cs.lineHeight = ll ? ll.px + ll.pct * fs / 100 : fs * 1.2; }
  cs.textAlign = __sp(spec, 'text-align');
  cs.visible = __sp(spec, 'visibility') !== 'hidden' && __sp(spec, 'visibility') !== 'collapse';
  cs.opacity = Math.max(0, Math.min(1, parseFloat(__sp(spec, 'opacity'))));
  if (isNaN(cs.opacity)) cs.opacity = 1;
  var bgc = parseColor(__sp(spec, 'background-color'));
  cs.bg = bgc && bgc[3] > 0 ? bgc : null;
  var bgi = __sp(spec, 'background-image');
  cs.bgImg = bgi && bgi !== 'none' ? bgi : null;
  cs.bgSize = __sp(spec, 'background-size'); cs.bgPos = __sp(spec, 'background-position'); cs.bgRepeat = __sp(spec, 'background-repeat');
  cs.ws = __sp(spec, 'white-space');
  var z = __sp(spec, 'z-index'); cs.z = z === 'auto' ? null : (parseInt(z, 10) || 0);
  cs.overflow = __sp(spec, 'overflow');
  cs.transform = __sp(spec, 'transform');
  if (spec.translate || spec.rotate || spec.scale) cs.transform = ((spec.translate ? 'translate(' + spec.translate.split(/\s+/).join(',') + ') ' : '') + (spec.rotate ? 'rotate(' + spec.rotate + ') ' : '') + (spec.scale ? 'scale(' + spec.scale.split(/\s+/).join(',') + ') ' : '') + (cs.transform !== 'none' ? cs.transform : '')).trim();
  cs.tOrigin = __sp(spec, 'transform-origin');
  cs.boxSizing = __sp(spec, 'box-sizing');
  cs.ls = parseFloat(__sp(spec, 'letter-spacing')) || 0;
  cs.tt = __sp(spec, 'text-transform');
  cs.pe = __sp(spec, 'pointer-events') !== 'none';
  cs.fit = __sp(spec, 'object-fit');
  cs.pixel = /pixelated|crisp-edges|optimizespeed/i.test(__sp(spec, 'image-rendering'));
  cs.tshadow = __sp(spec, 'text-shadow');
  cs.bshadow = __sp(spec, 'box-shadow');
  cs.decor = __sp(spec, 'text-decoration-line');
  cs.valign = __sp(spec, 'vertical-align');
  cs.listStyle = __sp(spec, 'list-style-type');
  cs.indent = __len(__sp(spec, 'text-indent'), fs);
  /* caixa */
  cs.w = __len(spec.width, fs); cs.h = __len(spec.height, fs);
  cs.fitW = !cs.w && /^(fit-content|max-content|min-content)/.test(spec.width || '');
  cs.minW = __len(spec['min-width'], fs); cs.maxW = __len(spec['max-width'], fs);
  cs.minH = __len(spec['min-height'], fs); cs.maxH = __len(spec['max-height'], fs);
  if (spec['aspect-ratio'] && spec['aspect-ratio'] !== 'auto') { var ar = spec['aspect-ratio'].split('/'); cs.aspect = parseFloat(ar[0]) / (parseFloat(ar[1]) || 1); }
  cs.m = []; cs.p = []; cs.b = []; cs.bc = []; cs.r = [];
  for (var i = 0; i < 4; i++) {
    var s = __SIDES[i];
    var mv = spec['margin-' + s];
    cs.m.push(mv === 'auto' ? 'auto' : (__len(mv, fs) || { px: 0, pct: 0 }));
    cs.p.push(__len(spec['padding-' + s], fs) || { px: 0, pct: 0 });
    var bs = spec['border-' + s + '-style'];
    var bw = (bs && bs !== 'none' && bs !== 'hidden') ? (__len(spec['border-' + s + '-width'] || 'medium', fs) || { px: 3 }).px : 0;
    cs.b.push(bw);
    var bcv = spec['border-' + s + '-color'];
    cs.bc.push(!bcv || bcv === 'currentcolor' || bcv === 'currentColor' ? cs.color : (parseColor(bcv) || cs.color));
  }
  ['top-left', 'top-right', 'bottom-right', 'bottom-left'].forEach(function (c) { var r = __len((spec['border-' + c + '-radius'] || '0').split(/\s+/)[0], fs); cs.r.push(r || { px: 0, pct: 0 }); });
  cs.inset = __SIDES.map(function (s) { return __len(spec[s], fs); });
  /* flex */
  cs.fdir = __sp(spec, 'flex-direction'); cs.fwrap = __sp(spec, 'flex-wrap') !== 'nowrap';
  cs.jc = __sp(spec, 'justify-content'); cs.ai = __sp(spec, 'align-items'); cs.as = __sp(spec, 'align-self');
  cs.ac = spec['align-content'] || 'normal';
  cs.grow = parseFloat(__sp(spec, 'flex-grow')) || 0; cs.shrink = parseFloat(__sp(spec, 'flex-shrink')); if (isNaN(cs.shrink)) cs.shrink = 1;
  cs.basis = __len(__sp(spec, 'flex-basis'), fs);
  cs.order = parseInt(__sp(spec, 'order'), 10) || 0;
  cs.rgap = __len(__sp(spec, 'row-gap'), fs) || { px: 0, pct: 0 }; cs.cgap = __len(__sp(spec, 'column-gap'), fs) || { px: 0, pct: 0 };
  cs.gridCols = spec['grid-template-columns'];
  cs.gridCol = spec['grid-column']; cs.gridRow = spec['grid-row'];
  cs.ji = spec['justify-items'] || 'stretch'; cs.js = spec['justify-self'];
  return cs;
}

/* ---------- arvore de estilos ---------- */
function __styleTree(el, pcs, now) {
  el._cs = __computeStyle(el, pcs, now);
  for (var i = 0; i < el.childNodes.length; i++) { var c = el.childNodes[i]; if (c.nodeType === 1) __styleTree(c, el._cs, now); }
}

/* ---------- layout ---------- */
function __isInlineLevel(n) {
  if (n.nodeType === 3) return true;
  if (n.nodeType !== 1) return false;
  var cs = n._cs, d = cs.display;
  if (cs.position === 'absolute' || cs.position === 'fixed') return false;
  if (cs.float === 'left' || cs.float === 'right') return true;
  return d === 'inline' || d === 'inline-block' || d === 'inline-flex' || d === 'inline-grid' || d === 'inline-table' || d === 'contents' && false;
}
function __isAtomicInline(n) {
  if (n.nodeType !== 1) return false;
  var cs = n._cs, d = cs.display, t = n._tag;
  if (d !== 'inline') return true;
  if (t === 'img' || t === 'canvas' || t === 'input' || t === 'textarea' || t === 'select' || t === 'button' || t === 'svg' || t === 'video' || t === 'iframe' || t === 'progress' || t === 'br') return true;
  /* inline com fundo/borda/padding vira bloco atomico (aproximacao) */
  if (cs.bg || cs.bgImg || cs.b[0] || cs.b[1] || cs.b[2] || cs.b[3] || cs.p[1].px || cs.p[3].px || cs.transform !== 'none' || cs.position === 'relative' && (cs.inset[0] || cs.inset[3])) return true;
  return false;
}
function __replacedSize(el) {
  var t = el._tag;
  if (t === 'img') { return [el._nw || 0, el._nh || 0]; }
  if (t === 'canvas') return [el.width, el.height];
  if (t === 'video' || t === 'iframe') return [300, 150];
  if (t === 'svg') return [+(el._attrs.width || 300) || 300, +(el._attrs.height || 150) || 150];
  if (t === 'input' || t === 'textarea' || t === 'select') {
    var ty = (el._attrs.type || 'text').toLowerCase();
    if (ty === 'checkbox' || ty === 'radio') return [13, 13];
    if (ty === 'range') return [129, 16];
    if (ty === 'color') return [50, 27];
    if (t === 'textarea') return [180, el._cs.lineHeight * 2];
    return [150, Math.round(el._cs.lineHeight)];
  }
  if (t === 'progress') return [160, 16];
  return null;
}
function __mbp(cs, cbw) {   /* margens/bordas/paddings resolvidos */
  var r = {};
  r.ml = cs.m[3] === 'auto' ? 0 : __res(cs.m[3], cbw); r.mr = cs.m[1] === 'auto' ? 0 : __res(cs.m[1], cbw);
  r.mt = cs.m[0] === 'auto' ? 0 : __res(cs.m[0], cbw); r.mb = cs.m[2] === 'auto' ? 0 : __res(cs.m[2], cbw);
  r.pl = __res(cs.p[3], cbw); r.pr = __res(cs.p[1], cbw); r.pt = __res(cs.p[0], cbw); r.pb = __res(cs.p[2], cbw);
  r.bl = cs.b[3]; r.br = cs.b[1]; r.bt = cs.b[0]; r.bb = cs.b[2];
  return r;
}
function __clampW(cs, w, cbw, horiz) {
  var mx = horiz ? cs.maxW : cs.maxH, mn = horiz ? cs.minW : cs.minH;
  if (mx) w = Math.min(w, __res(mx, cbw));
  if (mn) w = Math.max(w, __res(mn, cbw));
  return w;
}

/* layout de um elemento em nivel de bloco.
   x,y: canto superior esquerdo da caixa de margem. availW: largura disponivel (para % e auto).
   o: {shrink:bool, forceW: largura da caixa de borda, forceH, cbH: altura definida do bloco pai (para %)}
   devolve o box */
function __layoutBox(el, x, y, availW, o) {
  var cs = el._cs;
  o = o || {};
  var r = __mbp(cs, availW);
  var b = { el: el, x: 0, y: 0, w: 0, h: 0, ml: r.ml, mr: r.mr, mt: r.mt, mb: r.mb, pl: r.pl, pr: r.pr, pt: r.pt, pb: r.pb, bl: r.bl, br: r.br, bt: r.bt, bb: r.bb, frags: null, kids: null, abs: null };
  el._box = b;
  var padH = r.pl + r.pr + r.bl + r.br, padV = r.pt + r.pb + r.bt + r.bb;
  var rep = __replacedSize(el);
  var cw;     /* largura do conteudo */
  if (o.forceW !== undefined) cw = o.forceW - padH;
  else if (cs.w) { cw = __res(cs.w, availW); if (cs.boxSizing === 'border-box') cw -= padH; }
  else if (rep) {
    if (cs.h && rep[1]) { var hh = __res(cs.h, o.cbH || 0); if (cs.boxSizing === 'border-box') hh -= padV; cw = rep[0] * hh / rep[1]; }
    else cw = rep[0];
  }
  else if (o.shrink || cs.fitW) cw = null;
  else cw = availW - r.ml - r.mr - padH;
  if (cw !== null) { cw = __clampW(cs, cw + (cs.boxSizing === 'border-box' ? padH : 0), availW, true) - (cs.boxSizing === 'border-box' ? padH : 0); if (cw < 0) cw = 0; }

  /* altura definida? */
  var chDef = null;
  if (o.forceH !== undefined) chDef = o.forceH - padV;
  else if (cs.h && (cs.h.pct === 0 || o.cbH != null)) { chDef = __res(cs.h, o.cbH); if (cs.boxSizing === 'border-box') chDef -= padV; }
  else if (rep && cw !== null) { chDef = rep[0] ? cw * rep[1] / rep[0] : rep[1]; if (cs.w === null && !cs.h && rep) chDef = rep[1] * (rep[0] ? cw / rep[0] : 1); }
  else if (cs.aspect && cw !== null) chDef = cw / cs.aspect;
  if (chDef !== null) { chDef = __clampW(cs, chDef + (cs.boxSizing === 'border-box' ? padV : 0), o.cbH || 0, false) - (cs.boxSizing === 'border-box' ? padV : 0); if (chDef < 0) chDef = 0; }

  var cx = x + r.ml + r.bl + r.pl, cy = y + r.mt + r.bt + r.pt;
  var contentH = 0, usedW = 0;
  if (!rep || el._tag === 'button') {
    var inner = cw !== null ? cw : Math.max(0, availW - r.ml - r.mr - padH);
    var res = __layoutContent(el, cx, cy, inner, chDef, cw === null);
    if (cw === null) {
      cw = __clampW(cs, Math.min(res.usedW, inner), availW, true);
      if (Math.abs(cw - inner) > 0.5 || cs.textAlign === 'center' || cs.textAlign === 'right' || cs.display.indexOf('flex') >= 0) res = __layoutContent(el, cx, cy, cw, chDef, false);
    }
    contentH = res.h; usedW = res.usedW;
  }
  var ch = chDef !== null ? chDef : __clampW(cs, contentH, o.cbH || 0, false);
  b.x = x + r.ml; b.y = y + r.mt; b.w = cw + padH; b.h = ch + padV;
  b.contentH = contentH;
  return b;
}

/* conteudo: flex / grid / fluxo normal */
function __layoutContent(el, cx, cy, cw, chDef, measuring) {
  var d = el._cs.display;
  var r;
  if (d === 'flex' || d === 'inline-flex') r = __layoutFlex(el, cx, cy, cw, chDef, measuring);
  else if (d === 'grid' || d === 'inline-grid') r = __layoutGrid(el, cx, cy, cw, chDef, measuring);
  else r = __layoutFlow(el, cx, cy, cw, chDef, measuring);
  return r;
}

/* fila de absolutos: posicionados apos o bloco conteiner estar pronto */
var __absQueue = [];
function __staticPos(n, x, y) { n._static = [x, y]; __absQueue.push(n); }

/* ---------- fluxo normal (blocos + linhas de texto) ---------- */
function __layoutFlow(el, cx, cy, cw, chDef, measuring) {
  var kids = el.childNodes, y = cy, usedW = 0, prevMb = 0, first = true;
  var inl = [];
  var frags = [];
  el._box && (el._box.frags = frags);
  function flushInline() {
    if (!inl.length) return;
    var r = __layoutInline(el, inl, cx, y, cw, frags, measuring);
    if (r.h > 0 || r.usedW > 0) { y += r.h; usedW = Math.max(usedW, r.usedW); prevMb = 0; first = false; }
    inl = [];
  }
  for (var i = 0; i < kids.length; i++) {
    var n = kids[i];
    if (n.nodeType === 8) continue;
    if (n.nodeType === 1) {
      var cs = n._cs;
      if (cs.display === 'none') { n._box = null; continue; }
      if (cs.position === 'absolute' || cs.position === 'fixed') { __staticPos(n, cx, y); continue; }
      if (cs.display === 'contents') { inl.push(n); continue; }
    }
    if (__isInlineLevel(n)) { inl.push(n); continue; }
    flushInline();
    /* bloco */
    var r = __mbp(n._cs, cw);
    var collapse = first ? 0 : Math.min(prevMb, r.mt);
    var b = __layoutBox(n, cx, y - collapse, cw, { cbH: chDef });
    /* margin:auto centraliza */
    var ncs = n._cs;
    if (ncs.m[1] === 'auto' || ncs.m[3] === 'auto') {
      var free = cw - b.w - (ncs.m[3] === 'auto' ? 0 : b.ml) - (ncs.m[1] === 'auto' ? 0 : b.mr);
      if (free > 0) { var nx = cx + (ncs.m[3] === 'auto' && ncs.m[1] === 'auto' ? free / 2 : ncs.m[3] === 'auto' ? free : 0) + (ncs.m[3] === 'auto' ? 0 : b.ml); __shift(n, nx - b.x, 0); }
    }
    y = b.y + b.h + b.mb; prevMb = b.mb; first = false;
    usedW = Math.max(usedW, b.w + b.ml + b.mr);
    if (ncs.position === 'relative') __relShift(n, cw, chDef);
  }
  flushInline();
  return { h: y - cy, usedW: usedW };
}
function __relShift(n, cw, ch) {
  var cs = n._cs, ins = cs.inset, dx = 0, dy = 0;
  if (ins[3]) dx = __res(ins[3], cw); else if (ins[1]) dx = -__res(ins[1], cw);
  if (ins[0]) dy = __res(ins[0], ch || 0); else if (ins[2]) dy = -__res(ins[2], ch || 0);
  if (dx || dy) __shift(n, dx, dy);
}
/* v2.1.1: a posicao estatica de um absoluto acompanha o PAI quando ele se move, mas nao o proprio no
   (antes: absoluto dentro de absoluto sem left/top ficava com o deslocamento em dobro - peças do 2048 -
   e, no 1o quadro, filhos ainda sem caixa nao eram deslocados e apareciam em 0,0) */
function __shift(n, dx, dy, sub) {
  if (!dx && !dy) return;
  if (sub && n._static) { n._static[0] += dx; n._static[1] += dy; }
  var b = n._box; if (!b) return;
  b.x += dx; b.y += dy;
  if (b.frags) for (var i = 0; i < b.frags.length; i++) { b.frags[i].x += dx; b.frags[i].y += dy; }
  for (var j = 0; j < n.childNodes.length; j++) {
    var c = n.childNodes[j];
    if (c.nodeType !== 1 || (c._cs && c._cs.position === 'fixed')) continue;
    if (c._box) __shift(c, dx, dy, true);
    else if (c._static) { c._static[0] += dx; c._static[1] += dy; }
  }
}

/* ---------- linhas ---------- */
function __collectInline(nodes, out, cs0) {
  for (var i = 0; i < nodes.length; i++) {
    var n = nodes[i];
    if (n.nodeType === 3) { out.push({ t: 'text', s: n.data, cs: n.parentNode._cs }); continue; }
    if (n.nodeType !== 1) continue;
    var cs = n._cs;
    if (cs.display === 'none') { n._box = null; continue; }
    if (cs.position === 'absolute' || cs.position === 'fixed') { out.push({ t: 'abs', n: n }); continue; }
    if (n._tag === 'br') { out.push({ t: 'br', n: n, cs: cs }); n._box = null; continue; }
    if (__isAtomicInline(n) || cs.display !== 'inline' && cs.display !== 'contents') { out.push({ t: 'box', n: n }); continue; }
    out.push({ t: 'open', n: n });
    __collectInline(n.childNodes, out, cs);
    out.push({ t: 'close', n: n });
  }
}
function __xform(s, tt) { if (tt === 'uppercase') return s.toUpperCase(); if (tt === 'lowercase') return s.toLowerCase(); if (tt === 'capitalize') return s.replace(/(^|\s)(\S)/g, function (m, a, b) { return a + b.toUpperCase(); }); return s; }
function __layoutInline(owner, nodes, x0, y0, width, frags, measuring) {
  var items = []; __collectInline(nodes, items);
  var ocs = owner._cs;
  var lines = [], line = null, usedW = 0;
  var lastSpace = true;
  var spanStack = [];
  function newLine() {
    line = { items: [], w: 0, asc: 0, desc: 0, lh: 0 };
    lines.push(line);
    if (lines.length === 1 && ocs.indent) line.w = __res(ocs.indent, width);
    lastSpace = true;
  }
  newLine();
  function strut(cs) {
    var lh = cs.lineHeight, fs = cs.fontSize;
    var asc = FONT.ascent * fs / FONT.size, desc = FONT.descent * fs / FONT.size;
    var half = (lh - (asc + desc)) / 2;
    line.asc = Math.max(line.asc, asc + half); line.desc = Math.max(line.desc, desc + half);
  }
  __fontInit();
  strut(ocs);
  for (var i = 0; i < items.length; i++) {
    var it = items[i];
    if (it.t === 'open') { spanStack.push(it.n); it.n._box = null; it.n._inlineOwner = owner; continue; }
    if (it.t === 'close') { spanStack.pop(); continue; }
    if (it.t === 'abs') { __staticPos(it.n, x0 + line.w, y0); continue; }
    if (it.t === 'br') { strut(it.cs); line.br = true; newLine(); continue; }
    if (it.t === 'box') {
      var n = it.n, cs = n._cs;
      var b = __layoutBox(n, 0, 0, width, { shrink: true });
      var bw = b.w + b.ml + b.mr, bh = b.h + b.mt + b.mb;
      if (line.w + bw > width + 0.5 && line.items.length && ocs.ws !== 'nowrap' && ocs.ws !== 'pre') newLine();
      var asc = bh, desc = 0;
      if (cs.valign === 'middle') { var mid = (FONT.ascent - FONT.descent) / 2 * ocs.fontSize / FONT.size / 2; asc = bh / 2 + mid; desc = bh / 2 - mid; }
      else if (cs.valign === 'top' || cs.valign === 'text-top') { asc = Math.min(bh, line.asc || bh); desc = bh - asc; }
      else if (n._tag === 'button' || n._tag === 'input' || n._tag === 'select' || cs.display.indexOf('inline-') === 0 && n._tag !== 'img' && n._tag !== 'canvas') { /* baseline do texto interno ~ fundo */ desc = Math.min(bh * 0.25, FONT.descent * cs.fontSize / FONT.size + b.pb + b.bb); asc = bh - desc; }
      line.items.push({ t: 'box', n: n, x: line.w, w: bw, asc: asc, desc: desc });
      line.asc = Math.max(line.asc, asc); line.desc = Math.max(line.desc, desc);
      line.w += bw; lastSpace = false;
      continue;
    }
    /* texto */
    var tcs = it.cs, pre = tcs.ws === 'pre' || tcs.ws === 'pre-wrap' || tcs.ws === 'break-spaces', nowrap = tcs.ws === 'nowrap' || tcs.ws === 'pre';
    var s = __xform(it.s, tcs.tt);
    var fs = tcs.fontSize, spc = tcs.ls;
    var pieces;
    if (pre) pieces = s.split(/(\n)/);
    else { s = s.replace(/[\t\n\r\f ]+/g, ' '); pieces = [s]; }
    for (var p = 0; p < pieces.length; p++) {
      var piece = pieces[p];
      if (piece === '\n') { strut(tcs); newLine(); continue; }
      if (!piece) continue;
      var words = pre ? piece.split(/( +)/) : piece.split(/( )/);
      for (var w = 0; w < words.length; w++) {
        var word = words[w];
        if (!word) continue;
        if (word === ' ' && !pre) {
          if (lastSpace) continue;
          var sw = __textWidth(' ', fs, spc);
          line.items.push({ t: 'sp', w: sw, cs: tcs }); line.w += sw; lastSpace = true; continue;
        }
        var ww = __textWidth(word, fs, spc);
        if (line.w + ww > width + 0.5 && line.items.length && !nowrap) {
          /* remove espaco final */
          while (line.items.length && line.items[line.items.length - 1].t === 'sp') { line.w -= line.items.pop().w; }
          newLine();
          if (word.trim() === '' ) continue;
        }
        /* palavra maior que a linha: quebra por caracteres */
        if (ww > width && !nowrap && word.length > 1 && /word-break|break-all/.test(String(tcs._spec['word-break'] || tcs._spec['overflow-wrap'] || ''))) {
          var acc = '';
          for (var ci = 0; ci < word.length; ci++) {
            var tw = __textWidth(acc + word[ci], fs, spc);
            if (tw > width - line.w && acc) { line.items.push({ t: 'txt', s: acc, w: __textWidth(acc, fs, spc), cs: tcs, span: spanStack[spanStack.length - 1] }); strut(tcs); newLine(); acc = ''; }
            acc += word[ci];
          }
          word = acc; ww = __textWidth(word, fs, spc);
        }
        strut(tcs);
        line.items.push({ t: 'txt', s: word, w: ww, cs: tcs, x: line.w, span: spanStack[spanStack.length - 1] });
        line.w += ww; lastSpace = word.charAt(word.length - 1) === ' ';
      }
    }
  }
  /* posiciona */
  var y = y0, total = 0;
  for (var L = 0; L < lines.length; L++) {
    var ln = lines[L];
    while (ln.items.length && ln.items[ln.items.length - 1].t === 'sp') ln.w -= ln.items.pop().w;
    if (!ln.items.length && !ln.br) { if (L === lines.length - 1 && L > 0) continue; if (lines.length === 1) { return { h: 0, usedW: 0 }; } }
    var lh = ln.asc + ln.desc;
    usedW = Math.max(usedW, ln.w);
    var off = 0, ta = ocs.textAlign;
    if (!measuring) {
      if (ta === 'center' || ta === '-webkit-center') off = (width - ln.w) / 2;
      else if (ta === 'right' || ta === 'end' || ta === '-webkit-right') off = width - ln.w;
    }
    var base = y + ln.asc, px = x0 + off;
    if (L === 0 && ocs.indent) px += __res(ocs.indent, width);
    for (var k = 0; k < ln.items.length; k++) {
      var q = ln.items[k];
      if (q.t === 'txt') frags.push({ x: px, y: base, s: q.s, w: q.w, cs: q.cs, span: q.span });
      else if (q.t === 'box') {
        var bx = q.n._box;
        __shift(q.n, px + bx.ml - bx.x, base - q.asc + bx.mt - bx.y);
        if (q.n._cs.position === 'relative') __relShift(q.n, width, null);
      }
      px += q.w;
    }
    y += lh; total += lh;
  }
  return { h: total, usedW: usedW };
}

/* ---------- flex ---------- */
function __layoutFlex(el, cx, cy, cw, chDef, measuring) {
  var cs = el._cs, row = cs.fdir.indexOf('row') === 0, rev = cs.fdir.indexOf('reverse') > 0;
  var items = [];
  for (var i = 0; i < el.childNodes.length; i++) {
    var n = el.childNodes[i];
    if (n.nodeType === 3) {
      if (!/\S/.test(n.data)) continue;
      /* texto solto vira item anonimo */
      if (!n._anon) { n._anon = document.createElement('span'); }
      var an = n._anon; an._cs = __finishStyle(an, { display: 'block' }, cs); an._anonText = n; an.childNodes = [n]; n.parentNode = el;
      items.push(an); continue;
    }
    if (n.nodeType !== 1) continue;
    var ncs = n._cs;
    if (ncs.display === 'none') { n._box = null; continue; }
    if (ncs.position === 'absolute' || ncs.position === 'fixed') { __staticPos(n, cx, cy); continue; }
    items.push(n);
  }
  items.sort(function (a, b) { return (a._cs.order - b._cs.order) || 0; });
  if (rev) items.reverse();
  var mainSize = row ? cw : chDef;
  var gapMain = row ? __res(cs.cgap, cw) : __res(cs.rgap, chDef || 0), gapCross = row ? __res(cs.rgap, chDef || 0) : __res(cs.cgap, cw);
  /* tamanho base */
  var data = items.map(function (n) {
    var ics = n._cs, r = __mbp(ics, cw);
    var mMain = row ? r.ml + r.mr : r.mt + r.mb;
    var basis = null;
    if (ics.basis && !(ics.basis.pct && mainSize == null)) basis = __res(ics.basis, mainSize || 0);
    else if (row && ics.w) basis = null;
    var b;
    if (row) {
      b = __layoutBox(n, 0, 0, cw, basis !== null ? { forceW: basis + (ics.boxSizing === 'border-box' ? 0 : r.pl + r.pr + r.bl + r.br) } : { shrink: !ics.w, cbH: chDef });
      if (basis !== null && ics.boxSizing === 'border-box') { /* ok */ }
    } else {
      var stretchW = (ics.as === 'stretch' || (ics.as === 'auto' && (cs.ai === 'stretch' || cs.ai === 'normal'))) && !ics.w;
      b = __layoutBox(n, 0, 0, cw, stretchW ? { forceW: cw - r.ml - r.mr, cbH: chDef } : { shrink: !ics.w, cbH: chDef });
      if (basis !== null) b = __layoutBox(n, 0, 0, cw, stretchW ? { forceW: cw - r.ml - r.mr, forceH: basis, cbH: chDef } : { shrink: !ics.w, forceH: basis, cbH: chDef });
    }
    var size = row ? b.w : b.h;
    return { n: n, b: b, base: size, main: size, mMain: mMain, cross: row ? b.h + b.mt + b.mb : b.w + b.ml + b.mr, grow: ics.grow, shrink: ics.shrink };
  });
  /* linhas */
  var lines = [], cur = [], used = 0;
  data.forEach(function (d) {
    var need = d.base + d.mMain + (cur.length ? gapMain : 0);
    if (cs.fwrap && mainSize != null && cur.length && used + need > mainSize + 0.5) { lines.push(cur); cur = []; used = 0; need = d.base + d.mMain; }
    cur.push(d); used += need;
  });
  if (cur.length) lines.push(cur);
  var crossPos = 0, usedMain = 0;
  var lineInfo = [];
  lines.forEach(function (ln) {
    var sum = 0; ln.forEach(function (d, k) { sum += d.base + d.mMain + (k ? gapMain : 0); });
    var free = (mainSize != null ? mainSize : sum) - sum;
    if (free > 0) { var tg = 0; ln.forEach(function (d) { tg += d.grow; }); if (tg > 0) ln.forEach(function (d) { d.main = d.base + free * d.grow / tg; }); }
    else if (free < 0) { var ts = 0; ln.forEach(function (d) { ts += d.shrink * d.base; }); if (ts > 0) ln.forEach(function (d) { d.main = Math.max(0, d.base + free * d.shrink * d.base / ts); }); }
    /* relayout com tamanho final no eixo principal */
    var lineCross = 0;
    ln.forEach(function (d) {
      var n = d.n, ics = n._cs;
      var o = row ? { forceW: d.main, cbH: chDef } : { forceH: d.main, cbH: chDef };
      if (!row) { var sw = (ics.as === 'stretch' || (ics.as === 'auto' && (cs.ai === 'stretch' || cs.ai === 'normal'))) && !ics.w; if (sw) o.forceW = cw - d.b.ml - d.b.mr; else o.shrink = !ics.w; if (o.shrink) delete o.forceW; }
      if (Math.abs(d.main - d.base) > 0.5 || row) d.b = __layoutBox(n, 0, 0, cw, o);
      d.cross = row ? d.b.h + d.b.mt + d.b.mb : d.b.w + d.b.ml + d.b.mr;
      lineCross = Math.max(lineCross, d.cross);
    });
    lineInfo.push({ ln: ln, cross: lineCross, sum: ln.reduce(function (s, d, k) { return s + d.main + d.mMain + (k ? gapMain : 0); }, 0) });
  });
  var crossSize = row ? chDef : cw;
  if (lines.length === 1 && crossSize != null && row) lineInfo[0].cross = Math.max(lineInfo[0].cross, crossSize);
  if (lines.length === 1 && !row) lineInfo[0].cross = cw;
  var totalCross = lineInfo.reduce(function (s, l, k) { return s + l.cross + (k ? gapCross : 0); }, 0);
  var cstart = 0;
  if (crossSize != null && lines.length > 1) {
    var cfree = crossSize - totalCross;
    if (cs.ac === 'center') cstart = cfree / 2; else if (cs.ac === 'flex-end' || cs.ac === 'end') cstart = cfree;
  }
  crossPos = cstart;
  lineInfo.forEach(function (li) {
    var ln = li.ln, msize = mainSize != null ? mainSize : li.sum, free = msize - li.sum;
    var start = 0, between = gapMain;
    var autos = 0; ln.forEach(function (d) { var m = d.n._cs.m; if (row) { if (m[3] === 'auto') autos++; if (m[1] === 'auto') autos++; } else { if (m[0] === 'auto') autos++; if (m[2] === 'auto') autos++; } });
    var autoEach = autos && free > 0 ? free / autos : 0;
    if (!autos && free > 0 && !measuring) {
      var jc = cs.jc;
      if (rev && (jc === 'flex-start' || jc === 'start')) jc = 'flex-end'; else if (rev && (jc === 'flex-end' || jc === 'end')) jc = 'flex-start';
      if (jc === 'center') start = free / 2;
      else if (jc === 'flex-end' || jc === 'end' || jc === 'right') start = free;
      else if (jc === 'space-between' && ln.length > 1) between = gapMain + free / (ln.length - 1);
      else if (jc === 'space-around') { between = gapMain + free / ln.length; start = free / ln.length / 2; }
      else if (jc === 'space-evenly') { between = gapMain + free / (ln.length + 1); start = between - gapMain; }
    }
    var pos = start;
    ln.forEach(function (d, k) {
      var n = d.n, b = d.b, ics = n._cs, m = ics.m;
      if (k) pos += between;
      if (row && m[3] === 'auto') pos += autoEach; if (!row && m[0] === 'auto') pos += autoEach;
      var al = ics.as !== 'auto' ? ics.as : cs.ai;
      var crossOff = 0, cfree2 = li.cross - d.cross;
      if (al === 'center') crossOff = cfree2 / 2;
      else if (al === 'flex-end' || al === 'end') crossOff = cfree2;
      else if ((al === 'stretch' || al === 'normal') && cfree2 > 0 && (row ? !ics.h : !ics.w)) {
        b = d.b = __layoutBox(n, 0, 0, cw, row ? { forceW: d.main, forceH: li.cross - b.mt - b.mb, cbH: chDef } : { forceW: li.cross - b.ml - b.mr, forceH: d.main, cbH: chDef });
      }
      var tx, ty;
      if (row) { tx = cx + pos + b.ml; ty = cy + crossPos + crossOff + b.mt; }
      else { tx = cx + crossPos + crossOff + b.ml; ty = cy + pos + b.mt; }
      __shift(n, tx - b.x, ty - b.y);
      if (ics.position === 'relative') __relShift(n, cw, chDef);
      pos += d.main + d.mMain;
      if (row && m[1] === 'auto') pos += autoEach; if (!row && m[2] === 'auto') pos += autoEach;
    });
    usedMain = Math.max(usedMain, pos);
    crossPos += li.cross + gapCross;
  });
  var contentCross = crossPos - gapCross - cstart;
  if (!lineInfo.length) contentCross = 0;
  if (row) return { h: contentCross, usedW: measuring ? lineInfo.reduce(function (s, l) { return Math.max(s, l.sum); }, 0) : cw };
  return { h: usedMain, usedW: measuring ? lineInfo.reduce(function (s, l) { return Math.max(s, l.ln.reduce(function (a, d) { return Math.max(a, d.cross); }, 0)); }, 0) : cw };
}

/* ---------- grid (basico) ---------- */
function __gridCols(spec, cw, gap) {
  if (!spec || spec === 'none') return [cw];
  var s = spec.replace(/repeat\(\s*(\d+)\s*,\s*([^)]*(?:\([^)]*\))?[^)]*)\)/g, function (_, n, v) { var o = []; for (var i = 0; i < +n; i++) o.push(v.trim()); return o.join(' '); });
  s = s.replace(/repeat\(\s*auto-(fill|fit)\s*,\s*minmax\(\s*([^,]+),[^)]*\)\s*\)/g, function (_, k, mn) { var w = (__len(mn.trim(), 16) || { px: 100 }).px || 100; var n = Math.max(1, Math.floor((cw + gap) / (w + gap))); var o = []; for (var i = 0; i < n; i++) o.push('1fr'); return o.join(' '); });
  s = s.replace(/minmax\(\s*[^,]+,\s*([^)]+)\)/g, '$1');
  var toks = __splitTop(s), fixed = 0, frs = 0, cols = [];
  toks.forEach(function (t) { var l = __len(t, 16); if (!l || t === 'auto') { cols.push({ fr: 1 }); frs++; } else if (l.fr) { cols.push({ fr: l.fr }); frs += l.fr; } else { var v = __res(l, cw); cols.push({ px: v }); fixed += v; } });
  var free = Math.max(0, cw - fixed - gap * (cols.length - 1));
  return cols.map(function (c) { return c.px !== undefined ? c.px : free * c.fr / (frs || 1); });
}
function __layoutGrid(el, cx, cy, cw, chDef, measuring) {
  var cs = el._cs, cg = __res(cs.cgap, cw), rg = __res(cs.rgap, chDef || 0);
  var cols = __gridCols(cs.gridCols, cw, cg);
  var items = el.childNodes.filter(function (n) { return n.nodeType === 1 && n._cs.display !== 'none' && n._cs.position !== 'absolute' && n._cs.position !== 'fixed'; });
  el.childNodes.forEach(function (n) { if (n.nodeType === 1 && (n._cs.position === 'absolute' || n._cs.position === 'fixed')) __staticPos(n, cx, cy); });
  var y = cy, col = 0, rowH = 0, rowItems = [];
  function endRow() { rowItems.forEach(function (it) { if (cs.ai === 'center') __shift(it.n, 0, (rowH - it.h) / 2); else if (cs.ai === 'end') __shift(it.n, 0, rowH - it.h); else if (cs.ai === 'stretch' || cs.ai === 'normal') { if (!it.n._cs.h) { var b = it.n._box; __layoutBox(it.n, b.x - b.ml, b.y - b.mt, it.w, { forceW: it.w - b.ml - b.mr, forceH: rowH - b.mt - b.mb }); } } }); y += rowH + rg; rowH = 0; col = 0; rowItems = []; }
  items.forEach(function (n) {
    var span = 1, gc = n._cs.gridCol;
    if (gc) { var m = /span\s+(\d+)/.exec(gc); if (m) span = +m[1]; else { var mm = /^(\d+)\s*\/\s*(-?\d+)/.exec(gc); if (mm) { var a = +mm[1], b2 = +mm[2]; if (b2 < 0) b2 = cols.length + 2 + b2; span = Math.max(1, b2 - a); } } }
    span = Math.min(span, cols.length);
    if (col + span > cols.length) endRow();
    var x = cx; for (var i = 0; i < col; i++) x += cols[i] + cg;
    var w = 0; for (var j = col; j < col + span; j++) w += cols[j] + (j > col ? cg : 0);
    var b = __layoutBox(n, x, y, w, n._cs.w ? {} : { forceW: w - __mbp(n._cs, w).ml - __mbp(n._cs, w).mr });
    if (n._cs.w && (cs.ji === 'center' || n._cs.js === 'center')) __shift(n, (w - b.w) / 2, 0);
    var h = b.h + b.mt + b.mb; rowH = Math.max(rowH, h); rowItems.push({ n: n, h: h, w: w });
    col += span; if (col >= cols.length) endRow();
  });
  if (col > 0) endRow();
  var h = items.length ? y - rg - cy : 0;
  return { h: h, usedW: cw };
}

/* ---------- absolutos ---------- */
function __containingBlock(n) {
  if (n._cs.position === 'fixed') return { x: 0, y: 0, w: SW, h: SH };
  var p = n.parentNode;
  while (p && p.nodeType === 1) {
    var pcs = p._cs;
    if (pcs && (pcs.position !== 'static' || pcs.transform !== 'none') && p._box) { var b = p._box; return { x: b.x + b.bl, y: b.y + b.bt, w: b.w - b.bl - b.br, h: b.h - b.bt - b.bb }; }
    p = p.parentNode;
  }
  return { x: 0, y: 0, w: SW, h: SH };
}
function __layoutAbs(n) {
  var cs = n._cs, cb = __containingBlock(n), ins = cs.inset;
  var L = ins[3], R = ins[1], T = ins[0], B = ins[2];
  var r = __mbp(cs, cb.w);
  var padH = r.pl + r.pr + r.bl + r.br, padV = r.pt + r.pb + r.bt + r.bb;
  var o = { cbH: cb.h };
  if (!cs.w && L && R && !__replacedSize(n)) o.forceW = cb.w - __res(L, cb.w) - __res(R, cb.w) - r.ml - r.mr;
  else if (!cs.w) o.shrink = true;
  if (!cs.h && T && B && !__replacedSize(n)) o.forceH = cb.h - __res(T, cb.h) - __res(B, cb.h) - r.mt - r.mb;
  var b = __layoutBox(n, 0, 0, cb.w, o);
  var x, y;
  var autoML = cs.m[3] === 'auto', autoMR = cs.m[1] === 'auto', autoMT = cs.m[0] === 'auto', autoMB = cs.m[2] === 'auto';
  if (L && R && (autoML || autoMR)) {
    var free = cb.w - __res(L, cb.w) - __res(R, cb.w) - b.w;
    x = cb.x + __res(L, cb.w) + (autoML && autoMR ? free / 2 : autoML ? free - b.mr : b.ml);
  } else if (L) x = cb.x + __res(L, cb.w) + b.ml;
  else if (R) x = cb.x + cb.w - __res(R, cb.w) - b.mr - b.w;
  else x = (n._static ? n._static[0] : cb.x) + b.ml;
  if (T && B && (autoMT || autoMB)) {
    var freeV = cb.h - __res(T, cb.h) - __res(B, cb.h) - b.h;
    y = cb.y + __res(T, cb.h) + (autoMT && autoMB ? freeV / 2 : autoMT ? freeV - b.mb : b.mt);
  } else if (T) y = cb.y + __res(T, cb.h) + b.mt;
  else if (B) y = cb.y + cb.h - __res(B, cb.h) - b.mb - b.h;
  else y = (n._static ? n._static[1] : cb.y) + b.mt;
  __shift(n, x - b.x, y - b.y);
}

/* ---------- layout geral ---------- */
var __layoutCount = 0;
function __doLayout(now) {
  var root = document.documentElement;
  if (!root) return;
  __animActive = false;
  __styleTree(root, null, now);
  __absQueue = [];
  __layoutBox(root, 0, 0, SW, { forceW: SW, cbH: SH });
  var rb = root._box; if (rb.h < SH) rb.h = SH;
  /* absolutos (podem gerar novos absolutos aninhados) */
  for (var i = 0; i < __absQueue.length && i < 5000; i++) {
    var n = __absQueue[i];
    if (!n.isConnected) continue;
    __layoutAbs(n);
  }
  __layoutCount++;
}
function __ensureLayout() {
  if (__dirty && document.documentElement) { __dirty = false; __doLayout(performance.now()); __needPaint = true; }
}
var __needPaint = true;

/* ---------- transformacoes CSS ---------- */
function __parseAngle(s) { var v = parseFloat(s) || 0; if (/grad/.test(s)) return v * Math.PI / 200; if (/rad/.test(s)) return v; if (/turn/.test(s)) return v * 2 * Math.PI; return v * Math.PI / 180; }
function __cssMatrix(t, w, h, fs) {
  var m = [1, 0, 0, 1, 0, 0];
  var re = /(\w+)\(([^)]*)\)/g, mm;
  while ((mm = re.exec(t))) {
    var f = mm[1].toLowerCase(), a = mm[2].split(/\s*,\s*|\s+/).filter(Boolean);
    var L = function (v, ref) { var l = __len(v, fs); return l ? __res(l, ref) : 0; };
    switch (f) {
    case 'translate': m = __mmul(m, [1, 0, 0, 1, L(a[0], w), a[1] !== undefined ? L(a[1], h) : 0]); break;
    case 'translatex': m = __mmul(m, [1, 0, 0, 1, L(a[0], w), 0]); break;
    case 'translatey': m = __mmul(m, [1, 0, 0, 1, 0, L(a[0], h)]); break;
    case 'translate3d': m = __mmul(m, [1, 0, 0, 1, L(a[0], w), L(a[1], h)]); break;
    case 'scale': case 'scale3d': { var sx = parseFloat(a[0]), sy = a[1] !== undefined ? parseFloat(a[1]) : sx; m = __mmul(m, [sx, 0, 0, sy, 0, 0]); break; }
    case 'scalex': m = __mmul(m, [parseFloat(a[0]), 0, 0, 1, 0, 0]); break;
    case 'scaley': m = __mmul(m, [1, 0, 0, parseFloat(a[0]), 0, 0]); break;
    case 'rotate': case 'rotatez': { var r = __parseAngle(a[0]), c = Math.cos(r), s = Math.sin(r); m = __mmul(m, [c, s, -s, c, 0, 0]); break; }
    case 'skew': case 'skewx': m = __mmul(m, [1, f === 'skew' && a[1] ? Math.tan(__parseAngle(a[1])) : 0, Math.tan(__parseAngle(a[0])), 1, 0, 0]); break;
    case 'skewy': m = __mmul(m, [1, Math.tan(__parseAngle(a[0])), 0, 1, 0, 0]); break;
    case 'matrix': m = __mmul(m, a.slice(0, 6).map(parseFloat)); break;
    case 'matrix3d': { var v = a.map(parseFloat); m = __mmul(m, [v[0], v[1], v[4], v[5], v[12], v[13]]); break; }
    }
  }
  return m;
}
function __originOf(cs, b) {
  var p = String(cs.tOrigin).split(/\s+/), ox = b.w / 2, oy = b.h / 2;
  function kw(v, ref, horiz) {
    if (v === 'left' || v === 'top') return 0; if (v === 'right' || v === 'bottom') return ref; if (v === 'center') return ref / 2;
    var l = __len(v, cs.fontSize); return l ? __res(l, ref) : ref / 2;
  }
  if (p[0]) { if (p[0] === 'top' || p[0] === 'bottom') { oy = kw(p[0], b.h); if (p[1]) ox = kw(p[1], b.w); } else { ox = kw(p[0], b.w); if (p[1]) oy = kw(p[1], b.h); } }
  return [b.x + ox, b.y + oy];
}

/* ---------- pintura ---------- */
var __domCv = -1;
var __paintList = [];     /* para hit-test: {el, inv, x,y,w,h, clip} */
var __fit = { s: 1, x: 0, y: 0 };
function __pageBg() {
  var h = document.documentElement, b = document.body;
  if (h && h._cs && h._cs.bg) return h._cs.bg;
  if (b && b._cs && b._cs.bg) return b._cs.bg;
  return CFG.fundo ? (parseColor(CFG.fundo) || [255, 255, 255, 1]) : [255, 255, 255, 1];
}
function __P(m, x, y) { return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]; }
function __rectQuad(m, x, y, w, h, c, a) {
  if (w <= 0 || h <= 0 || c[3] * a <= 0) return;
  N.quad(m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5], m[0] * (x + w) + m[2] * y + m[4], m[1] * (x + w) + m[3] * y + m[5],
    m[0] * (x + w) + m[2] * (y + h) + m[4], m[1] * (x + w) + m[3] * (y + h) + m[5], m[0] * x + m[2] * (y + h) + m[4], m[1] * x + m[3] * (y + h) + m[5], c[0], c[1], c[2], c[3] * 255 * a);
}
function __rrPoints(x, y, w, h, r, segs) {   /* contorno de retangulo arredondado */
  var pts = [], corners = [[x + w - r[1], y + r[1], r[1], -Math.PI / 2], [x + w - r[2], y + h - r[2], r[2], 0], [x + r[3], y + h - r[3], r[3], Math.PI / 2], [x + r[0], y + r[0], r[0], Math.PI]];
  for (var c = 0; c < 4; c++) {
    var k = corners[c], n = segs ? segs[c] : (k[2] > 0 ? Math.max(3, Math.min(12, Math.ceil(k[2] / 2))) : 0);
    if (!n) { pts.push(k[0], k[1]); continue; }
    for (var i = 0; i <= n; i++) { var a = k[3] + Math.PI / 2 * i / n; pts.push(k[0] + Math.cos(a) * k[2], k[1] + Math.sin(a) * k[2]); }
  }
  return pts;
}
function __fillPoly(m, pts, c, a) {
  if (c[3] * a <= 0) return;
  var t = [];
  for (var i = 0; i < pts.length; i += 2) { var p = __P(m, pts[i], pts[i + 1]); t.push(p[0], p[1]); }
  TBc = [c[0], c[1], c[2], c[3] * 255 * a];
  var n = t.length / 2;
  for (var j = 1; j < n - 1; j++) __tri(t[0], t[1], t[j * 2], t[j * 2 + 1], t[j * 2 + 2], t[j * 2 + 3]);
  __triFlush();
}
function __radii(cs, b) {
  var mx = Math.min(b.w, b.h) / 2;
  return cs.r.map(function (r) { return Math.min(mx, __res(r, b.w)); });
}
/* gradientes CSS */
function __cssGradient(str, x, y, w, h, m, alpha) {
  var mm = /^(repeating-)?(linear|radial|conic)-gradient\((.*)\)$/i.exec(str.trim());
  if (!mm) return false;
  var args = mm[3].split(/,(?![^(]*\))/).map(function (s) { return s.trim(); });
  var type = mm[2].toLowerCase(), ang = Math.PI, first = args[0];
  if (type === 'linear') {
    if (/deg|rad|turn|grad/.test(first) && !parseColor(first)) { ang = __parseAngle(first); args.shift(); }
    else if (/^to /.test(first)) {
      var dirs = first.slice(3);
      var dx = /left/.test(dirs) ? -1 : /right/.test(dirs) ? 1 : 0, dy = /top/.test(dirs) ? -1 : /bottom/.test(dirs) ? 1 : 0;
      ang = Math.atan2(dx, -dy); args.shift();
    }
  } else if (!parseColor(first.split(/\s+/)[0])) args.shift();
  var stops = [];
  args.forEach(function (a, i) {
    var p = __splitTop(a), c = parseColor(p[0]); if (!c) return;
    var pos = p[1] !== undefined ? (/%$/.test(p[1]) ? parseFloat(p[1]) / 100 : null) : null;
    stops.push([pos, c]);
    if (p[2] !== undefined && /%$/.test(p[2])) stops.push([parseFloat(p[2]) / 100, c]);
  });
  if (stops.length < 1) return false;
  if (stops[0][0] === null) stops[0][0] = 0;
  if (stops[stops.length - 1][0] === null) stops[stops.length - 1][0] = 1;
  for (var i = 1; i < stops.length - 1; i++) if (stops[i][0] === null) { var j = i; while (stops[j][0] === null) j++; var a0 = stops[i - 1][0], a1 = stops[j][0]; for (var k = i; k < j; k++) stops[k][0] = a0 + (a1 - a0) * (k - i + 1) / (j - i + 1); }
  var g = new CanvasGradient('linear', [0, 0, 1, 1]);
  stops.forEach(function (s) { g._stops.push([Math.max(0, Math.min(1, s[0])), s[1]]); });
  var ev;
  if (type === 'linear') {
    var sx = Math.sin(ang), sy = -Math.cos(ang), len = Math.abs(w * sx) + Math.abs(h * sy), cx0 = x + w / 2, cy0 = y + h / 2;
    ev = function (px, py) { return ((px - cx0) * sx + (py - cy0) * sy) / (len || 1) + 0.5; };
  } else if (type === 'radial') {
    var rcx = x + w / 2, rcy = y + h / 2, circ = /circle/.test(mm[3]), rx = circ ? Math.hypot(w, h) / 2 : w / Math.SQRT2, ry = circ ? rx : h / Math.SQRT2;
    if (/closest-side/.test(mm[3])) { rx = circ ? Math.min(w, h) / 2 : w / 2; ry = circ ? rx : h / 2; }
    ev = function (px, py) { return Math.sqrt(Math.pow((px - rcx) / rx, 2) + Math.pow((py - rcy) / ry, 2)); };
  } else { var ccx = x + w / 2, ccy = y + h / 2; ev = function (px, py) { var a = Math.atan2(px - ccx, -(py - ccy)) / (2 * Math.PI); return a - Math.floor(a); }; }
  var N2 = type === 'linear' ? 6 : 10;
  for (var gy = 0; gy < N2; gy++) for (var gx = 0; gx < N2; gx++) {
    var x0 = x + w * gx / N2, x1 = x + w * (gx + 1) / N2, y0 = y + h * gy / N2, y1 = y + h * (gy + 1) / N2;
    var c00 = g._at(ev(x0, y0), alpha), c10 = g._at(ev(x1, y0), alpha), c11 = g._at(ev(x1, y1), alpha), c01 = g._at(ev(x0, y1), alpha);
    var p00 = __P(m, x0, y0), p10 = __P(m, x1, y0), p11 = __P(m, x1, y1), p01 = __P(m, x0, y1);
    __triC(p00[0], p00[1], c00, p10[0], p10[1], c10, p11[0], p11[1], c11);
    __triC(p00[0], p00[1], c00, p11[0], p11[1], c11, p01[0], p01[1], c01);
  }
  __triCFlush();
  return true;
}
var __bgImgCache = new Map();
function __bgTex(url) {
  var c = __bgImgCache.get(url);
  if (c !== undefined) return c;
  var info = N.image(url);
  c = info ? { tex: info[0], w: info[1], h: info[2] } : null;
  if (!c) console.warn('imagem de fundo nao encontrada: ' + url);
  __bgImgCache.set(url, c);
  return c;
}
function __paintBgImage(cs, b, m, alpha, clipRect) {
  var layers = cs.bgImg.split(/,(?![^(]*\))/).reverse();
  var x = b.x + b.bl, y = b.y + b.bt, w = b.w - b.bl - b.br, h = b.h - b.bt - b.bb;
  for (var li = 0; li < layers.length; li++) {
    var L = layers[li].trim();
    if (/gradient\(/i.test(L)) { __cssGradient(L, x, y, w, h, m, alpha); continue; }
    var u = /url\(\s*['"]?([^'")]+)['"]?\s*\)/i.exec(L); if (!u) continue;
    var t = __bgTex(u[1]); if (!t) continue;
    var iw = t.w, ih = t.h, sz = String(cs.bgSize).split(',')[0].trim();
    if (sz === 'cover' || sz === 'contain') { var s = sz === 'cover' ? Math.max(w / iw, h / ih) : Math.min(w / iw, h / ih); iw *= s; ih *= s; }
    else if (sz !== 'auto') {
      var ps = sz.split(/\s+/), lw = __len(ps[0], cs.fontSize), lh = ps[1] ? __len(ps[1], cs.fontSize) : null;
      var nw = lw ? __res(lw, w) : null, nh = lh ? __res(lh, h) : null;
      if (nw !== null && nh === null) { nh = ih * nw / iw; } else if (nh !== null && nw === null) nw = iw * nh / ih;
      if (nw !== null) { iw = nw; ih = nh; }
    }
    var pp = String(cs.bgPos).split(',')[0].trim().split(/\s+/), px = 0, py = 0;
    var kp = function (v, free) { if (v === 'left' || v === 'top') return 0; if (v === 'center') return free / 2; if (v === 'right' || v === 'bottom') return free; var l = __len(v, cs.fontSize); return l ? l.px + l.pct * free / 100 : 0; };
    if (pp.length === 1) { if (pp[0] === 'top' || pp[0] === 'bottom') { py = kp(pp[0], h - ih); px = (w - iw) / 2; } else { px = kp(pp[0], w - iw); py = (h - ih) / 2; } }
    else if (pp[0] === 'top' || pp[0] === 'bottom') { py = kp(pp[0], h - ih); px = kp(pp[1], w - iw); }
    else { px = kp(pp[0], w - iw); py = kp(pp[1], h - ih); }
    var rep = String(cs.bgRepeat).split(',')[0].trim();
    var rx = rep === 'repeat' || rep === 'repeat-x' || rep === 'round' || rep === 'space', ry = rep === 'repeat' || rep === 'repeat-y' || rep === 'round' || rep === 'space';
    var sm = cs.pixel ? 0 : 1;
    var x0 = rx ? x + px - Math.ceil(px / iw) * iw : x + px, y0 = ry ? y + py - Math.ceil(py / ih) * ih : y + py;
    var nx = rx ? Math.ceil((x + w - x0) / iw) : 1, ny = ry ? Math.ceil((y + h - y0) / ih) : 1;
    if (nx * ny > 1500) { nx = Math.min(nx, 40); ny = Math.min(ny, 40); }
    for (var j = 0; j < ny; j++) for (var i = 0; i < nx; i++) {
      var tx = x0 + i * iw, ty = y0 + j * ih;
      /* recorta na caixa (UV proporcional) */
      var ax = Math.max(tx, x), ay = Math.max(ty, y), bx = Math.min(tx + iw, x + w), by = Math.min(ty + ih, y + h);
      if (bx <= ax || by <= ay) continue;
      var u0 = (ax - tx) / iw * t.w, v0 = (ay - ty) / ih * t.h, u1 = (bx - tx) / iw * t.w, v1 = (by - ty) / ih * t.h;
      var p0 = __P(m, ax, ay), p1 = __P(m, bx, ay), p2 = __P(m, bx, by), p3 = __P(m, ax, by);
      N.texQuad(t.tex, p0[0], p0[1], p1[0], p1[1], p2[0], p2[1], p3[0], p3[1], u0, v0, u1, v1, 255, 255, 255, 255 * alpha, sm);
    }
  }
}
function __shadowParse(s, fs) {
  if (!s || s === 'none') return null;
  var first = s.split(/,(?![^(]*\))/)[0], toks = __splitTop(first), nums = [], col = null, inset = false;
  toks.forEach(function (t) { if (t === 'inset') inset = true; else { var c = parseColor(t); if (c) col = c; else { var l = __len(t, fs); if (l) nums.push(l.px); } } });
  return { x: nums[0] || 0, y: nums[1] || 0, blur: nums[2] || 0, spread: nums[3] || 0, c: col || [0, 0, 0, 0.5], inset: inset };
}
function __paintText(fr, m, alpha) {
  var cs = fr.cs, c = cs.color, a = c[3] * 255 * alpha;
  if (a <= 0 || !fr.s) return;
  var ts = cs.tshadow !== 'none' ? __shadowParse(cs.tshadow, cs.fontSize) : null;
  if (ts && ts.c[3] > 0) {
    var m2 = m.slice(); m2[4] += m[0] * ts.x + m[2] * ts.y; m2[5] += m[1] * ts.x + m[3] * ts.y;
    var sa = ts.c[3] * 255 * alpha * (ts.blur > 2 ? 0.6 : 1);
    if (ts.blur > 2 && !ts.x && !ts.y) { /* brilho: varias copias */ var r = Math.min(3, ts.blur / 3); [[-r, 0], [r, 0], [0, -r], [0, r]].forEach(function (o) { var m3 = m.slice(); m3[4] += o[0]; m3[5] += o[1]; __drawGlyphs(fr.s, fr.x, fr.y, cs.fontSize, cs.bold, cs.italic, ts.c[0], ts.c[1], ts.c[2], sa * 0.5, m3, cs.ls); }); }
    else __drawGlyphs(fr.s, fr.x, fr.y, cs.fontSize, cs.bold, cs.italic, ts.c[0], ts.c[1], ts.c[2], sa, m2, cs.ls);
  }
  __drawGlyphs(fr.s, fr.x, fr.y, cs.fontSize, cs.bold, cs.italic, c[0], c[1], c[2], a, m, cs.ls);
  if (cs.decor === 'underline' || cs.decor === 'line-through') {
    var th = Math.max(1, cs.fontSize / 14), yy = cs.decor === 'underline' ? fr.y + cs.fontSize * 0.12 : fr.y - cs.fontSize * 0.3;
    __rectQuad(m, fr.x, yy, fr.w, th, c, alpha);
  }
}
function __clipInter(a, b) { if (!a) return b; if (!b) return a; return [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])]; }
function __bboxOf(m, x, y, w, h) {
  var p = [__P(m, x, y), __P(m, x + w, y), __P(m, x + w, y + h), __P(m, x, y + h)];
  var x0 = Math.min(p[0][0], p[1][0], p[2][0], p[3][0]), y0 = Math.min(p[0][1], p[1][1], p[2][1], p[3][1]);
  var x1 = Math.max(p[0][0], p[1][0], p[2][0], p[3][0]), y1 = Math.max(p[0][1], p[1][1], p[2][1], p[3][1]);
  return [x0, y0, x1, y1];
}
function __setClip(c) { if (c) N.clip(c[0], c[1], c[2], c[3]); else N.noClip(); }

function __paintEl(el, m, alpha, clip) {
  var cs = el._cs, b = el._box;
  if (!cs || !b || cs.display === 'none') return;
  alpha *= cs.opacity;
  if (alpha <= 0.002) { __recordHit(el, m, b, clip, false); return; }
  if (cs.transform !== 'none' && cs.transform) {
    var o = __originOf(cs, b);
    var tm = __cssMatrix(cs.transform, b.w, b.h, cs.fontSize);
    m = __mmul(m, __mmul([1, 0, 0, 1, o[0], o[1]], __mmul(tm, [1, 0, 0, 1, -o[0], -o[1]])));
  }
  b.m = m;
  var vis = cs.visible;
  if (vis) {
    var bs = cs.bshadow !== 'none' ? __shadowParse(cs.bshadow, cs.fontSize) : null;
    var rad = __radii(cs, b), rounded = rad[0] || rad[1] || rad[2] || rad[3];
    if (bs && !bs.inset && bs.c[3] > 0) {
      var steps = bs.blur > 0 ? 3 : 1;
      for (var si = 0; si < steps; si++) {
        var grow = bs.spread + (bs.blur > 0 ? bs.blur * (si + 1) / (steps + 1) : 0);
        var sc = [bs.c[0], bs.c[1], bs.c[2], bs.c[3] / steps * (bs.blur > 0 ? 0.8 : 1)];
        var rr = rad.map(function (r) { return r + grow; });
        __fillPoly(m, __rrPoints(b.x + bs.x - grow, b.y + bs.y - grow, b.w + grow * 2, b.h + grow * 2, rr), sc, alpha);
      }
    }
    if (cs.bg) {
      if (rounded) __fillPoly(m, __rrPoints(b.x, b.y, b.w, b.h, rad), cs.bg, alpha);
      else __rectQuad(m, b.x, b.y, b.w, b.h, cs.bg, alpha);
    }
    if (cs.bgImg) {
      var bc = __clipInter(clip, __bboxOf(m, b.x, b.y, b.w, b.h));
      __setClip(bc);
      __paintBgImage(cs, b, m, alpha, bc);
      __setClip(clip);
    }
    /* bordas */
    if (b.bt || b.br || b.bb || b.bl) {
      if (rounded) {
        var segs = rad.map(function (r) { return r > 0 ? Math.max(3, Math.min(12, Math.ceil(r / 2))) : 1; });
        var outer = __rrPoints(b.x, b.y, b.w, b.h, rad, segs);
        var inr = rad.map(function (r, i) { return Math.max(0, r - Math.max(b.bt, b.bl)); });
        var inner = __rrPoints(b.x + b.bl, b.y + b.bt, b.w - b.bl - b.br, b.h - b.bt - b.bb, inr, segs);
        if (outer.length === inner.length) {
          var bc0 = cs.bc[0]; TBc = [bc0[0], bc0[1], bc0[2], bc0[3] * 255 * alpha];
          var np = outer.length / 2;
          for (var k = 0; k < np; k++) {
            var k2 = (k + 1) % np;
            var A = __P(m, outer[k * 2], outer[k * 2 + 1]), B = __P(m, outer[k2 * 2], outer[k2 * 2 + 1]), C = __P(m, inner[k2 * 2], inner[k2 * 2 + 1]), D = __P(m, inner[k * 2], inner[k * 2 + 1]);
            __tri(A[0], A[1], B[0], B[1], C[0], C[1]); __tri(A[0], A[1], C[0], C[1], D[0], D[1]);
          }
          __triFlush();
        }
      } else {
        __rectQuad(m, b.x, b.y, b.w, b.bt, cs.bc[0], alpha);
        __rectQuad(m, b.x, b.y + b.h - b.bb, b.w, b.bb, cs.bc[2], alpha);
        __rectQuad(m, b.x, b.y + b.bt, b.bl, b.h - b.bt - b.bb, cs.bc[3], alpha);
        __rectQuad(m, b.x + b.w - b.br, b.y + b.bt, b.br, b.h - b.bt - b.bb, cs.bc[1], alpha);
      }
    }
    if (bs && bs.inset && bs.c[3] > 0) {
      var t = Math.max(1, bs.blur / 2 + bs.spread);
      __rectQuad(m, b.x + b.bl, b.y + b.bt, b.w - b.bl - b.br, t, bs.c, alpha * 0.7);
      __rectQuad(m, b.x + b.bl, b.y + b.h - b.bb - t, b.w - b.bl - b.br, t, bs.c, alpha * 0.4);
    }
    /* conteudo substituido */
    var cx = b.x + b.bl + b.pl, cy = b.y + b.bt + b.pt, cw = b.w - b.bl - b.br - b.pl - b.pr, ch = b.h - b.bt - b.bb - b.pt - b.pb;
    var tag = el._tag;
    if (tag === 'img' && el._tex >= 0 && el._loaded) {
      var iw = el._nw, ih = el._nh, dx = cx, dy = cy, dw = cw, dh = ch, u0 = 0, v0 = 0, u1 = iw, v1 = ih;
      if (cs.fit === 'contain' || cs.fit === 'scale-down') { var s1 = Math.min(cw / iw, ch / ih); if (cs.fit === 'scale-down') s1 = Math.min(1, s1); dw = iw * s1; dh = ih * s1; dx = cx + (cw - dw) / 2; dy = cy + (ch - dh) / 2; }
      else if (cs.fit === 'cover') { var s2 = Math.max(cw / iw, ch / ih); var vw = cw / s2, vh = ch / s2; u0 = (iw - vw) / 2; v0 = (ih - vh) / 2; u1 = u0 + vw; v1 = v0 + vh; }
      else if (cs.fit === 'none') { dw = Math.min(iw, cw); dh = Math.min(ih, ch); dx = cx + (cw - dw) / 2; dy = cy + (ch - dh) / 2; u0 = (iw - dw) / 2; v0 = (ih - dh) / 2; u1 = u0 + dw; v1 = v0 + dh; }
      var q0 = __P(m, dx, dy), q1 = __P(m, dx + dw, dy), q2 = __P(m, dx + dw, dy + dh), q3 = __P(m, dx, dy + dh);
      var smooth = !cs.pixel && (Math.abs(dw - iw) > 0.5 || Math.abs(dh - ih) > 0.5 || m[1] || m[2]);
      N.texQuad(el._tex, q0[0], q0[1], q1[0], q1[1], q2[0], q2[1], q3[0], q3[1], u0, v0, u1, v1, 255, 255, 255, 255 * alpha, smooth ? 1 : 0);
    } else if (tag === 'canvas') {
      var W = el.width, H = el.height;
      if (W > 0 && H > 0 && cw > 0 && ch > 0) {
        var cm = __mmul(m, [cw / W, 0, 0, ch / H, cx, cy]);
        var cc = __clipInter(clip, __bboxOf(m, cx, cy, cw, ch));
        __setClip(cc);
        N.sub(el._cid, cm[0], cm[1], cm[2], cm[3], cm[4], cm[5], Math.round(255 * alpha));
        __setClip(clip);
      }
    } else if (tag === 'input' || tag === 'textarea' || tag === 'select') {
      var ty = (el._attrs.type || 'text').toLowerCase();
      if (ty === 'checkbox' || ty === 'radio') {
        __rectQuad(m, b.x, b.y, b.w, b.h, [255, 255, 255, 1], alpha);
        if (el.checked) __rectQuad(m, b.x + 3, b.y + 3, b.w - 6, b.h - 6, [0, 100, 220, 1], alpha);
      } else if (ty === 'range') {
        var mn = +(el._attrs.min || 0), mx = +(el._attrs.max || 100), val = parseFloat(el.value); if (isNaN(val)) val = (mn + mx) / 2;
        __rectQuad(m, cx, cy + ch / 2 - 2, cw, 4, [180, 180, 180, 1], alpha);
        var f = (val - mn) / ((mx - mn) || 1); __rectQuad(m, cx + f * (cw - 10), cy, 10, ch, [0, 100, 220, 1], alpha);
      } else {
        var txt = tag === 'select' ? el.value : el.value, ph = false;
        if (!txt && el._attrs.placeholder) { txt = el._attrs.placeholder; ph = true; }
        if (ty === 'password') txt = txt.replace(/./g, '\u2022');
        if (txt) {
          var col = ph ? [117, 117, 117, 1] : cs.color, fs0 = cs.fontSize;
          __drawGlyphs(String(txt), cx, cy + (ch - (FONT.ascent + FONT.descent) * fs0 / FONT.size) / 2 + FONT.ascent * fs0 / FONT.size, fs0, cs.bold, cs.italic, col[0], col[1], col[2], col[3] * 255 * alpha, m, cs.ls);
        }
      }
    } else if (tag === 'progress') {
      var pv = el.value / (el.max || 1);
      __rectQuad(m, b.x, b.y, b.w * Math.max(0, Math.min(1, pv)), b.h, cs.color[3] && cs._spec.color ? cs.color : [0, 117, 255, 1], alpha);
    }
    if (cs.display === 'list-item' && cs.listStyle !== 'none' && b.frags && b.frags.length) {
      var f0 = b.frags[0], bul = cs.listStyle === 'decimal' ? (el.parentNode.children.indexOf(el) + 1) + '.' : cs.listStyle === 'square' ? '\u25aa' : '\u2022';
      __drawGlyphs(bul, b.x - cs.fontSize * 0.9, f0.y, cs.fontSize, false, false, cs.color[0], cs.color[1], cs.color[2], cs.color[3] * 255 * alpha, m, 0);
    }
  }
  __recordHit(el, m, b, clip, vis);
  /* filhos */
  var cclip = clip;
  if (cs.overflow === 'hidden' || cs.overflow === 'clip' || cs.overflow === 'auto' || cs.overflow === 'scroll') {
    cclip = __clipInter(clip, __bboxOf(m, b.x + b.bl, b.y + b.bt, b.w - b.bl - b.br, b.h - b.bt - b.bb));
    __setClip(cclip);
  }
  if (b.frags && vis) for (var fi = 0; fi < b.frags.length; fi++) __paintText(b.frags[fi], m, alpha);
  else if (b.frags && !vis) { /* filhos visiveis ainda pintam texto proprio */ }
  var kids = el.childNodes, neg = [], flow = [], pos = [];
  for (var i = 0; i < kids.length; i++) {
    var n = kids[i];
    if (n.nodeType !== 1) { if (n._anon && n._anon._box) flow.push(n._anon); continue; }
    if (!n._cs || n._cs.display === 'none') continue;
    var p = n._cs.position;
    if (p !== 'static' || n._cs.transform !== 'none' || n._cs.opacity < 1) {
      if (n._cs.z !== null && n._cs.z < 0) neg.push(n); else pos.push(n);
    } else flow.push(n);
  }
  if (neg.length > 1) neg.sort(function (a, b) { return a._cs.z - b._cs.z; });
  if (pos.length > 1) { pos.forEach(function (n, i) { n._ord = i; }); pos.sort(function (a, b) { return ((a._cs.z || 0) - (b._cs.z || 0)) || a._ord - b._ord; }); }
  for (var a1 = 0; a1 < neg.length; a1++) __paintEl(neg[a1], m, alpha, cclip);
  for (var a2 = 0; a2 < flow.length; a2++) __paintEl(flow[a2], m, alpha, cclip);
  for (var a3 = 0; a3 < pos.length; a3++) __paintEl(pos[a3], m, alpha, cclip);
  if (cclip !== clip) __setClip(clip);
}
function __recordHit(el, m, b, clip, vis) {
  __paintList.push({ el: el, m: m, b: b, clip: clip, vis: vis });
}
function __anonPaintFix() {
  /* itens anonimos de flex (texto solto) precisam do pai certo */
}
function __computeFit() {
  var mode = CFG.tela || 'auto';
  __fit = { s: 1, x: 0, y: 0 };
  if (mode === 'original') return;
  var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, any = false, mainCv = null, bestA = 0;
  for (var i = 0; i < __paintList.length; i++) {
    var r = __paintList[i], b = r.b, el = r.el, cs = el._cs;
    if (!r.vis || !b || b.w <= 0 || b.h <= 0) continue;
    if (el === document.documentElement || el === document.body) continue;
    var important = el._tag === 'canvas' || el._tag === 'img' || cs.bg || cs.bgImg || b.bt || b.bl || (b.frags && b.frags.length);
    if (!important) continue;
    var bb = __bboxOf(r.m, b.x, b.y, b.w, b.h);
    if (bb[2] <= 0 || bb[3] <= 0 || bb[0] >= SW || bb[1] >= SH) continue;
    if (cs.position === 'fixed' && bb[0] <= 0 && bb[1] <= 0 && bb[2] >= SW && bb[3] >= SH && el._tag !== 'canvas') continue;
    x0 = Math.min(x0, bb[0]); y0 = Math.min(y0, bb[1]); x1 = Math.max(x1, bb[2]); y1 = Math.max(y1, bb[3]); any = true;
    if (el._tag === 'canvas' && b.w * b.h > bestA) { bestA = b.w * b.h; mainCv = bb; }
  }
  if (mode === 'canvas' && mainCv) { x0 = mainCv[0]; y0 = mainCv[1]; x1 = mainCv[2]; y1 = mainCv[3]; any = true; }
  if (!any) return;
  var w = x1 - x0, h = y1 - y0;
  if (mode === 'canvas' || mode === 'preencher') {
    var s0 = Math.min(SW / w, SH / h);
    __fit = { s: s0, x: (SW - w * s0) / 2 - x0 * s0, y: (SH - h * s0) / 2 - y0 * s0 };
    return;
  }
  if (x0 >= -0.5 && y0 >= -0.5 && x1 <= SW + 0.5 && y1 <= SH + 0.5) return;
  var s = Math.min(SW / w, SH / h, 1);
  __fit = { s: s, x: (SW - w * s) / 2 - x0 * s, y: (SH - h * s) / 2 - y0 * s };
}
function __paintDOM() {
  if (__domCv < 0) __domCv = N.canvasNew();
  __fontInit();
  __target(__domCv);
  N.canvasReset(__domCv);
  __paintList = [];
  var root = document.documentElement;
  if (root && root._box) __paintEl(root, [1, 0, 0, 1, 0, 0], 1, null);
  __computeFit();
  __needPaint = false;
}
function __screenRect(b) {
  if (b.m) { var bb = __bboxOf(b.m, b.x, b.y, b.w, b.h); return [bb[0], bb[1], bb[2] - bb[0], bb[3] - bb[1]]; }
  return [b.x, b.y, b.w, b.h];
}
/* tela -> pagina */
function __toPage(sx, sy) { return [(sx - __fit.x) / __fit.s, (sy - __fit.y) / __fit.s]; }
function __hitTest(x, y) {
  for (var i = __paintList.length - 1; i >= 0; i--) {
    var r = __paintList[i], el = r.el;
    if (!r.vis || !el._cs.pe || !el.isConnected) continue;
    if (r.clip && (x < r.clip[0] || y < r.clip[1] || x > r.clip[2] || y > r.clip[3])) continue;
    var inv = __minv(r.m), lx = inv[0] * x + inv[2] * y + inv[4], ly = inv[1] * x + inv[3] * y + inv[5], b = r.b;
    if (lx >= b.x && ly >= b.y && lx < b.x + b.w && ly < b.y + b.h) return el._anonText ? el._anonText.parentNode : el;
  }
  return document.body || document.documentElement;
}
