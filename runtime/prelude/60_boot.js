/* ==== carga da pagina e laco principal ==== */
function __readFile(path) { return N.readText(path); }
function __loadLinkSheet(n) {
  var href = n._attrs.href; if (!href) return;
  var p = resolvePath(href, __docBase);
  var txt = N.readText(p);
  if (txt === null) { if (!/^https?:/i.test(href)) console.warn('CSS nao encontrado: ' + href); else console.warn('CSS externo ignorado (sem internet): ' + href); return; }
  n._sheet = addStyleSheet(txt, p, n);
  Promise.resolve().then(function () { n.dispatchEvent(new Event('load')); });
}
function __scriptRunnable(n) {
  var t = (n._attrs.type || '').toLowerCase().trim();
  return t === '' || t === 'text/javascript' || t === 'application/javascript' || t === 'module' || t === 'text/ecmascript' || t === 'application/ecmascript' || t === 'javascript';
}
function __scriptCode(n) {
  var src = n._attrs.src;
  if (src) {
    var p = resolvePath(src, __docBase);
    var code = N.readText(p);
    if (code === null) {
      if (/^https?:|^\/\//i.test(src)) console.warn('script externo ignorado (o PS2 nao tem internet; baixe o arquivo para a pasta do jogo): ' + src);
      else console.warn('script nao encontrado: ' + src);
      return null;
    }
    return [code, p];
  }
  return [n.textContent, __docBase + '#inline'];
}
function __runScript(n) {
  n._executed = true;
  if (!__scriptRunnable(n)) return true;
  var c = __scriptCode(n);
  if (!c) { Promise.resolve().then(function () { n.dispatchEvent(new Event('error')); }); return false; }
  document.currentScript = n;
  var ok;
  if ((n._attrs.type || '').toLowerCase() === 'module') {
    var pr = N.evalModule(c[0], c[1]);
    ok = pr !== null;
    if (pr && pr.then) pr.then(null, function (e) { __reportError(e); });
  } else ok = N.evalScript(c[0], c[1]);
  document.currentScript = null;
  __touch();
  if (n._attrs.src) Promise.resolve().then(function () { n.dispatchEvent(new Event(ok ? 'load' : 'error')); });
  return ok;
}
function __execDynamicScript(n) {
  if (!n._attrs.src && !n.textContent) return;    /* sera executado quando receber conteudo */
  if (!n._attrs.src) { if (n.isConnected !== false) __runScript(n); return; }   /* inline: sincrono, como no navegador */
  setTimeout(function () { if (!n._executed) __runScript(n); }, 0);
}
function __exposeIds() {
  __walk(document, function (n) {
    var id = n._attrs.id;
    if (id && /^[A-Za-z_$][\w$]*$/.test(id) && !(id in G)) {
      try { Object.defineProperty(G, id, { value: n, writable: true, configurable: true, enumerable: false }); } catch (e) {}
    }
  });
}

/* esqueleto */
(function () {
  var html = document.createElement('html'), head = document.createElement('head'), body = document.createElement('body');
  html.appendChild(head); html.appendChild(body);
  document.appendChild(html);
})();

/* parser que respeita head/body */
var __HEADTAGS = { meta: 1, title: 1, link: 1, style: 1, script: 1, base: 1, noscript: 1, template: 1 };
function __parseDocument(src) {
  /* divide em antes/depois do <body> para decidir onde o conteudo vai */
  var lower = src.toLowerCase();
  var bodyIdx = lower.search(/<body[\s>]/);
  var headPart = '', bodyPart = src;
  if (bodyIdx >= 0) {
    headPart = src.slice(0, bodyIdx);
    bodyPart = src.slice(bodyIdx);
  } else {
    /* sem <body>: tudo que for de cabecalho vai para o head ate o primeiro elemento "visivel" */
    var re = /<([a-zA-Z][\w-]*)|[^<\s]/g, m, cut = src.length, inRaw = null;
    var headEnd = lower.indexOf('</head>');
    if (headEnd >= 0) cut = headEnd + 7;
    else {
      while ((m = re.exec(src))) {
        if (m[1]) {
          var t = m[1].toLowerCase();
          if (t === 'html' || t === 'head' || __HEADTAGS[t]) {
            if (t === 'script' || t === 'style' || t === 'title' || t === 'noscript' || t === 'template') { var e = lower.indexOf('</' + t, re.lastIndex); if (e >= 0) re.lastIndex = e; }
            continue;
          }
          cut = m.index; break;
        } else {
          /* texto visivel fora de tags */
          var before = src.slice(0, m.index);
          if (/<!--[^]*$/.test(before) && before.lastIndexOf('-->') < before.lastIndexOf('<!--')) continue;
          if (before.lastIndexOf('<') > before.lastIndexOf('>')) continue;
          cut = m.index; break;
        }
      }
    }
    headPart = src.slice(0, cut); bodyPart = src.slice(cut);
  }
  parseHTMLInto(document.head, headPart.replace(/<\/?head[^>]*>/gi, '').replace(/<\/?html[^>]*>/gi, function (t) { var mm = /<html([^>]*)>/i.exec(t); if (mm) { var a = mm[1].match(/([\w-]+)\s*=\s*"([^"]*)"/g) || []; a.forEach(function (kv) { var p = /([\w-]+)\s*=\s*"([^"]*)"/.exec(kv); document.documentElement.setAttribute(p[1], p[2]); }); } return ''; }).replace(/<!doctype[^>]*>/i, ''), true);
  /* elementos de corpo que cairam no head por engano vao para o body */
  document.head.childNodes.slice().forEach(function (n) { if (n.nodeType === 1 && !__HEADTAGS[n._tag]) document.body.appendChild(n); else if (n.nodeType === 3 && /\S/.test(n.data)) document.body.appendChild(n); });
  parseHTMLInto(document.documentElement, bodyPart.replace(/<\/html\s*>/gi, ''), true);
  /* conteudo apos </body> */
  document.documentElement.childNodes.slice().forEach(function (n) { if (n !== document.head && n !== document.body) { if (n.nodeType === 1 || (n.nodeType === 3 && /\S/.test(n.data))) document.body.appendChild(n); else document.documentElement.removeChild(n); } });
}

var __started = false;
function __boot() {
  var src = N.readText(__docBase);
  if (src === null) { __h2p_error('Arquivo HTML principal nao encontrado: ' + __docBase); return; }
  __booting = true;
  __parseDocument(src);
  document.activeElement = document.body;
  /* folhas de estilo em ordem */
  __walk(document, function (n) {
    if (n._tag === 'style') n._sheet = addStyleSheet(n.textContent, __docBase, n);
    else if (n._tag === 'link' && /stylesheet/i.test(n._attrs.rel || '')) __loadLinkSheet(n);
  });
  __booting = false;
  __exposeIds();
  /* scripts: classicos em ordem; defer e module depois */
  var scripts = [];
  __walk(document, function (n) { if (n._tag === 'script') scripts.push(n); });
  var deferred = [];
  scripts.forEach(function (n) {
    if (n._executed) return;
    if ((n._attrs.type || '').toLowerCase() === 'module' || (n.hasAttribute('defer') && n._attrs.src)) { deferred.push(n); return; }
    __runScript(n);
  });
  deferred.forEach(function (n) { if (!n._executed) __runScript(n); });
  document.readyState = 'interactive';
  document.dispatchEvent(new Event('readystatechange'));
  var dcl = new Event('DOMContentLoaded', { bubbles: true });
  document.dispatchEvent(dcl);
  setTimeout(function () {
    document.readyState = 'complete';
    document.dispatchEvent(new Event('readystatechange'));
    var le = new Event('load');
    le.target = document;
    __invoke(G, le, false);
    G.dispatchEvent(new Event('pageshow'));
    G.dispatchEvent(new Event('resize'));
    __gpAnnounced = true;
    for (var i = 0; i < 2; i++) if (__gp[i]) { var ce = new GamepadEvent('gamepadconnected', { gamepad: __gp[i] }); ce.gamepad = __gp[i]; G.dispatchEvent(ce); }
    document.dispatchEvent(new Event('visibilitychange'));
  }, 0);
  __started = true;
}
function __h2pReload() { N.reload ? N.reload() : null; }

G.__h2p_frame = function () {
  var now = performance.now();
  if (!__started) {
    try { __boot(); } catch (e) { __reportError(e); __started = true; }
  }
  if (__lastFrame) { var dt = now - __lastFrame; if (dt > 0) { __fps = __fps * 0.9 + (1000 / dt) * 0.1; __diagFrame(dt); } }
  __lastFrame = now; __frameNo++;
  var p0 = N.now();
  try { __pollInput(now); } catch (e) { __reportError(e); }
  __runTimers(now);
  try { __auTick(now); } catch (e) { __reportError(e); }
  var p1 = N.now();
  if (__raf.length) {
    var list = __raf; __raf = [];
    var ts = performance.now();
    for (var i = 0; i < list.length; i++) { try { list[i].fn(ts); } catch (e) { __reportError(e); } }
  }
  var p2 = N.now();
  __lsFlush(p2);
  try {
    __ensureLayout();
    if (__animActive) __dirty = true;
    if (__needPaint) __paintDOM();
  } catch (e) { __reportError(e); __dirty = false; __needPaint = false; }
  var p3 = N.now();
  var bg = __pageBg();
  N.frameBegin(bg[0], bg[1], bg[2]);
  __curTarget = -1;
  if (__domCv >= 0) {
    var f = __fit;
    N.present(__domCv, f.s, 0, 0, f.s, f.x, f.y, 255, 0, 0, SW, SH);
  }
  __drawCursor();
  __drawOverlay(now);
  var p4 = N.now();
  N.frameEnd();
  __glFrame++;
  var p5 = N.now();
  var pr = [p1 - p0, p2 - p1, p3 - p2, p4 - p3, p5 - p4];
  for (var k = 0; k < 5; k++) __prof[k] = __prof[k] * 0.9 + pr[k] * 0.1;
  if (N.glTime) __prof[5] = __prof[5] * 0.9 + N.glTime() * 0.1;
};
var __prof = [0, 0, 0, 0, 0, 0];
