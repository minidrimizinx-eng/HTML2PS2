/*@chunk webgl*/
/* 34_glsl.js - compilador GLSL ES (1.00 e 3.00) -> JavaScript, usado pelo WebGL.
 *
 * Vertex shader: executado de verdade (em JS) por vertice.
 * Fragment shader: executado POR VERTICE (sombreamento Gouraud, como os jogos de PS2). texture2D() devolve
 * branco e registra a textura/coordenada; o GS do PS2 multiplica a textura pela cor do vertice depois,
 * com coordenadas perspectiva-corretas (STQ). Isso cobre os shaders comuns (cor, textura*cor, luz).
 */
var __GLSL = (function () {
  'use strict';

  /* ======================= pre-processador ======================= */
  var TOKRE = /[A-Za-z_]\w*|\d+\.?\d*(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?|##|\s+|[^\w\s]/g;
  function toks(s) { return s.match(TOKRE) || []; }

  function expandText(text, macros, hide) {
    var t = toks(text), out = '';
    for (var i = 0; i < t.length; i++) {
      var w = t[i], m = macros[w];
      if (!m || (hide && hide[w]) || !/^[A-Za-z_]/.test(w)) { out += w; continue; }
      var h2 = Object.create(hide || null); h2[w] = 1;
      if (!m.params) { out += ' ' + expandText(m.body, macros, h2) + ' '; continue; }
      /* macro com argumentos: precisa de '(' */
      var j = i + 1; while (j < t.length && /^\s+$/.test(t[j])) j++;
      if (t[j] !== '(') { out += w; continue; }
      var depth = 0, args = [], cur = '', k;
      for (k = j; k < t.length; k++) {
        var c = t[k];
        if (c === '(') { if (depth++ > 0) cur += c; continue; }
        if (c === ')') { if (--depth === 0) break; cur += c; continue; }
        if (c === ',' && depth === 1) { args.push(cur); cur = ''; continue; }
        cur += c;
      }
      if (cur.trim() !== '' || args.length) args.push(cur);
      var bt = toks(m.body), body = '';
      for (var b = 0; b < bt.length; b++) {
        var pi = m.params.indexOf(bt[b]);
        body += pi >= 0 ? expandText((args[pi] || '').trim(), macros, hide) : bt[b];
      }
      body = body.replace(/\s*##\s*/g, '');
      out += ' ' + expandText(body, macros, h2) + ' ';
      i = k;
    }
    return out;
  }

  function evalCond(expr, macros) {
    expr = expr.replace(/defined\s*\(\s*(\w+)\s*\)|defined\s+(\w+)/g, function (_, a, b) { return macros[a || b] ? ' 1 ' : ' 0 '; });
    expr = expandText(expr, macros, null);
    expr = expr.replace(/[A-Za-z_]\w*/g, '0').replace(/(\d)[uU]\b/g, '$1');
    try { return !!(new Function('return (' + expr + ');'))(); } catch (e) { return false; }
  }

  function preprocess(src, errs) {
    src = String(src).replace(/\r\n?/g, '\n').replace(/\\\n/g, '');
    src = src.replace(/\/\*[\s\S]*?\*\//g, function (m) { return m.replace(/[^\n]/g, ' '); }).replace(/\/\/[^\n]*/g, '');
    var lines = src.split('\n'), out = [], version = 100;
    var macros = Object.create(null);
    macros.GL_ES = { body: '1' }; macros.GL_FRAGMENT_PRECISION_HIGH = { body: '1' }; macros.__VERSION__ = { body: '100' };
    var stack = [], active = true;
    for (var li = 0; li < lines.length; li++) {
      var line = lines[li], m = /^\s*#\s*(\w*)\s*(.*)$/.exec(line);
      if (!m) { out.push(active ? expandText(line, macros, null) : ''); continue; }
      var d = m[1], rest = m[2].trim(), top = stack[stack.length - 1];
      if (d === 'if' || d === 'ifdef' || d === 'ifndef') {
        var cond = false;
        if (active) {
          var nm = (rest.match(/^\w+/) || [''])[0];
          cond = d === 'ifdef' ? !!macros[nm] : d === 'ifndef' ? !macros[nm] : evalCond(rest, macros);
        }
        stack.push({ parent: active, taken: cond }); active = active && cond;
      } else if (d === 'elif') {
        if (top) { if (top.parent && !top.taken) { var c2 = evalCond(rest, macros); top.taken = c2; active = c2; } else active = false; }
      } else if (d === 'else') {
        if (top) { active = top.parent && !top.taken; top.taken = true; }
      } else if (d === 'endif') {
        var p = stack.pop(); active = p ? p.parent : true;
      } else if (!active) {
        /* nada */
      } else if (d === 'define') {
        var dm = /^(\w+)/.exec(rest);
        if (dm) {
          var name = dm[1], after = rest.slice(name.length);
          if (after.charAt(0) === '(') {
            var close = after.indexOf(')');
            var params = after.slice(1, close).split(',').map(function (s) { return s.trim(); }).filter(function (s) { return s; });
            macros[name] = { params: params, body: after.slice(close + 1).trim() };
          } else macros[name] = { body: after.trim() };
        }
      } else if (d === 'undef') {
        delete macros[(rest.match(/^\w+/) || [''])[0]];
      } else if (d === 'version') {
        version = parseInt(rest, 10) || 100; macros.__VERSION__ = { body: String(version) };
      } else if (d === 'error') {
        errs.push('#error ' + rest);
      }
      out.push('');
    }
    return { src: out.join('\n'), version: version };
  }

  /* ======================= tokens ======================= */
  var OPS = ['<<=', '>>=', '++', '--', '<<', '>>', '<=', '>=', '==', '!=', '&&', '||', '^^', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^='];
  var RE_ID = /[A-Za-z_]\w*/y, RE_NUM = /(?:0[xX][0-9a-fA-F]+|(?:\d+\.\d*|\.\d+|\d+)(?:[eE][+-]?\d+)?)[uUfF]?/y;
  function tokenize(src) {
    var out = [], i = 0, n = src.length, line = 1, m;
    while (i < n) {
      var c = src.charAt(i);
      if (c === '\n') { line++; i++; continue; }
      if (c === ' ' || c === '\t' || c === '\r' || c === '\f' || c === '\v') { i++; continue; }
      RE_ID.lastIndex = i;
      if ((m = RE_ID.exec(src))) { out.push({ t: 'id', v: m[0], l: line }); i += m[0].length; continue; }
      RE_NUM.lastIndex = i;
      if ((m = RE_NUM.exec(src))) {
        var s = m[0], isF = !/^0[xX]/.test(s) && /[.eEfF]/.test(s);
        var num = s.replace(/[uUfF]$/, '');
        out.push({ t: 'num', v: /^0[xX]/.test(num) ? parseInt(num, 16) : (/^0\d+$/.test(num) ? parseInt(num, 8) : parseFloat(num)), f: isF, l: line });
        i += s.length; continue;
      }
      var op = null;
      for (var k = 0; k < OPS.length; k++) if (src.substr(i, OPS[k].length) === OPS[k]) { op = OPS[k]; break; }
      if (!op) op = c;
      out.push({ t: 'op', v: op, l: line }); i += op.length;
    }
    out.push({ t: 'eof', v: '', l: line });
    return out;
  }

  /* ======================= tipos ======================= */
  var BASIC = {};
  ('void bool int uint float vec2 vec3 vec4 bvec2 bvec3 bvec4 ivec2 ivec3 ivec4 uvec2 uvec3 uvec4 mat2 mat3 mat4 ' +
    'mat2x2 mat2x3 mat2x4 mat3x2 mat3x3 mat3x4 mat4x2 mat4x3 mat4x4 sampler2D samplerCube sampler3D sampler2DShadow ' +
    'samplerCubeShadow sampler2DArray sampler2DArrayShadow isampler2D isampler3D isamplerCube isampler2DArray ' +
    'usampler2D usampler3D usamplerCube usampler2DArray samplerExternalOES').split(' ').forEach(function (t) { BASIC[t] = 1; });
  var QUALS = { 'const': 1, attribute: 1, uniform: 1, varying: 1, 'in': 1, out: 1, inout: 1, centroid: 1, flat: 1, smooth: 1, invariant: 1, highp: 1, mediump: 1, lowp: 1, precise: 1, layout: 1, noperspective: 1 };
  function normT(t) {
    if (t === 'uint') return 'int';
    var m = /^uvec([234])$/.exec(t); if (m) return 'ivec' + m[1];
    m = /^mat([234])x([234])$/.exec(t); if (m && m[1] === m[2]) return 'mat' + m[1];
    if (/^[iu]?sampler/.test(t)) return t.replace(/^[iu]/, '');
    return t;
  }
  function isArrT(t) { return t.charAt(t.length - 1) === ']'; }
  function elemT(t) { return t.slice(0, t.lastIndexOf('[')); }
  function arrN(t) { return parseInt(t.slice(t.lastIndexOf('[') + 1), 10) || 0; }
  function isScal(t) { return t === 'float' || t === 'int' || t === 'bool'; }
  function isVec(t) { return /^[bi]?vec[234]$/.test(t); }
  function vdim(t) { if (isScal(t)) return 1; var m = /^[bi]?vec([234])$/.exec(t); return m ? +m[1] : 0; }
  function matCR(t) { var m = /^mat([234])(?:x([234]))?$/.exec(t); return m ? [+m[1], m[2] ? +m[2] : +m[1]] : null; }
  function isMat(t) { return !!matCR(t); }
  function isSamp(t) { return /^sampler/.test(t); }
  function compT(t) { if (t === 'int' || /^ivec/.test(t)) return 'int'; if (t === 'bool' || /^bvec/.test(t)) return 'bool'; return 'float'; }
  function vecOf(ct, n) { if (n === 1) return ct; return (ct === 'int' ? 'ivec' : ct === 'bool' ? 'bvec' : 'vec') + n; }
  function matName(C, R) { return C === R ? 'mat' + C : 'mat' + C + 'x' + R; }
  function ncomp(t) { if (isScal(t)) return 1; if (isVec(t)) return vdim(t); var cr = matCR(t); return cr ? cr[0] * cr[1] : 0; }

  /* ======================= parser ======================= */
  function Parser(tokens, structs) { this.t = tokens; this.i = 0; this.structs = structs; }
  var P = Parser.prototype;
  P.peek = function (o) { return this.t[this.i + (o || 0)]; };
  P.next = function () { return this.t[this.i++]; };
  P.is = function (v, o) { var k = this.t[this.i + (o || 0)]; return k.v === v && k.t !== 'num'; };
  P.eat = function (v) { if (this.is(v)) { this.i++; return true; } return false; };
  P.expect = function (v) { var k = this.next(); if (k.v !== v) throw new Error('linha ' + k.l + ': esperava "' + v + '" e achou "' + k.v + '"'); return k; };
  P.err = function (msg) { throw new Error('linha ' + this.peek().l + ': ' + msg); };
  P.isType = function (o) { var k = this.peek(o); return k.t === 'id' && (BASIC[k.v] || this.structs[k.v]); };
  P.ident = function () { var k = this.next(); if (k.t !== 'id') throw new Error('linha ' + k.l + ': esperava um nome e achou "' + k.v + '"'); return k.v; };

  P.quals = function () {
    var q = {};
    for (;;) {
      var k = this.peek();
      if (k.t !== 'id' || !QUALS[k.v]) break;
      this.i++;
      if (k.v === 'layout') {
        this.expect('(');
        while (!this.is(')')) { var nm = this.ident(); if (this.eat('=')) { var v = this.next(); if (nm === 'location') q.location = v.v; } this.eat(','); }
        this.expect(')');
      } else q[k.v] = true;
    }
    return q;
  };
  P.typeSpec = function () {
    if (this.is('struct')) return this.structDef();
    var k = this.next();
    if (k.t !== 'id' || !(BASIC[k.v] || this.structs[k.v])) throw new Error('linha ' + k.l + ': tipo desconhecido "' + k.v + '"');
    var t = normT(k.v);
    if (this.is('[')) { this.i++; if (this.is(']')) { this.i++; t += '[]'; } else { var e = this.expr(); this.expect(']'); t += '[' + this.constInt(e) + ']'; } }
    return t;
  };
  P.structDef = function () {
    this.expect('struct');
    var name = this.peek().t === 'id' && !this.is('{') ? this.ident() : '__anon' + (this.i);
    this.expect('{');
    var fields = [];
    this.structs[name] = fields;
    while (!this.is('}')) {
      this.quals();
      var ft = this.typeSpec();
      do {
        var fn = this.ident(), t2 = ft;
        if (this.eat('[')) { var e = this.expr(); this.expect(']'); t2 = ft + '[' + this.constInt(e) + ']'; }
        fields.push({ n: fn, t: t2 });
      } while (this.eat(','));
      this.expect(';');
    }
    this.expect('}');
    return name;
  };
  P.constInt = function (e) {
    var v = constEval(e, this.consts || {});
    if (typeof v !== 'number') this.err('tamanho de array precisa ser constante');
    return v | 0;
  };

  P.program = function () {
    var decls = [];
    this.consts = {}; this.blocks = [];
    while (this.peek().t !== 'eof') {
      if (this.eat(';')) continue;
      if (this.is('precision')) { while (!this.eat(';')) this.i++; continue; }
      if (this.is('invariant') && this.peek(1).t === 'id' && !this.isType(1) && !QUALS[this.peek(1).v]) { while (!this.eat(';')) this.i++; continue; }
      var q = this.quals();
      /* v2.1.1: 'layout(std140) uniform;' / 'precision ... ;' sem nome = so muda o padrao (Babylon.js) */
      if (this.eat(';')) continue;
      /* bloco de interface (uniform Bloco { ... } nome;) */
      if ((q.uniform || q['in'] || q.out) && this.peek().t === 'id' && this.is('{', 1)) {
        var bname = this.ident();
        this.i--; this.t[this.i] = { t: 'id', v: 'struct', l: this.peek().l };
        this.t.splice(this.i + 1, 0, { t: 'id', v: bname, l: 0 });
        var sname = this.structDef();
        if (q.uniform) this.blocks.push({ n: bname, inst: this.peek().t === 'id' ? this.peek().v : null, fields: this.structs[sname] });
        if (this.peek().t === 'id') {
          var inst = this.ident(), it = sname;
          if (this.eat('[')) { var ae = this.expr(); this.expect(']'); it += '[' + this.constInt(ae) + ']'; }
          decls.push({ k: 'var', q: q, t: it, n: inst });
        } else this.structs[sname].forEach(function (f) { decls.push({ k: 'var', q: q, t: f.t, n: f.n }); });
        this.expect(';');
        continue;
      }
      if (this.is('struct') && this.is('{', 2) || this.is('struct') && this.is('{', 1)) {
        var sn = this.structDef();
        if (this.eat(';')) continue;
        decls.push.apply(decls, this.varList(q, sn, true));
        continue;
      }
      var t = this.typeSpec();
      if (this.peek().t === 'id' && this.is('(', 1)) { decls.push(this.func(t)); continue; }
      if (this.eat(';')) continue;
      decls.push.apply(decls, this.varList(q, t, true));
    }
    return decls;
  };
  P.varList = function (q, t, global) {
    var out = [];
    do {
      var n = this.ident(), vt = t;
      if (this.eat('[')) {
        if (this.eat(']')) vt = t + '[]';
        else { var e = this.expr(); this.expect(']'); vt = t + '[' + this.constInt(e) + ']'; }
      }
      var init = null;
      if (this.eat('=')) init = this.assign();
      if (/\[\]$/.test(vt)) {
        if (init && init.k === 'call' && init.args) vt = vt.slice(0, -2) + '[' + init.args.length + ']';
        else vt = vt.slice(0, -2) + '[1]';
      }
      if (q['const'] && init) { var cv = constEval(init, this.consts); if (cv !== undefined) this.consts[n] = cv; }
      out.push({ k: 'var', q: q, t: vt, n: n, init: init });
    } while (this.eat(','));
    this.expect(';');
    return out;
  };
  P.func = function (ret) {
    var name = this.ident(), params = [];
    this.expect('(');
    if (this.is('void') && this.is(')', 1)) this.i++;
    while (!this.is(')')) {
      var q = this.quals(), t = this.typeSpec(), n = '';
      if (this.peek().t === 'id') n = this.ident();
      if (this.eat('[')) { var e = this.expr(); this.expect(']'); t += '[' + this.constInt(e) + ']'; }
      params.push({ q: q.out ? (q.inout ? 'inout' : 'out') : q.inout ? 'inout' : 'in', t: t, n: n || ('__p' + params.length) });
      if (!this.eat(',')) break;
    }
    this.expect(')');
    if (this.eat(';')) return { k: 'proto', n: name, ret: ret, params: params };
    return { k: 'func', n: name, ret: ret, params: params, body: this.block() };
  };
  P.block = function () {
    this.expect('{');
    var body = [];
    while (!this.is('}')) { if (this.peek().t === 'eof') this.err('fim inesperado'); var s = this.stmt(); if (s) body.push(s); }
    this.expect('}');
    return { k: 'block', body: body };
  };
  P.isDecl = function () {
    var k = this.peek();
    if (k.t !== 'id') return false;
    if (QUALS[k.v] || k.v === 'struct') return true;
    if (!this.isType()) return false;
    var n = this.peek(1);
    if (n.t === 'id') return true;
    if (n.v === '[') { /* tipo[N] nome */ var j = 2; while (this.peek(j).v !== ']' && this.peek(j).t !== 'eof') j++; return this.peek(j + 1).t === 'id'; }
    return false;
  };
  P.stmt = function () {
    var k = this.peek();
    if (k.v === ';' && k.t === 'op') { this.i++; return null; }
    if (k.v === '{' && k.t === 'op') return this.block();
    if (k.t === 'id') {
      switch (k.v) {
        case 'precision': while (!this.eat(';')) this.i++; return null;
        case 'if': {
          this.i++; this.expect('('); var c = this.expr(); this.expect(')');
          var th = this.stmt(), el = null;
          if (this.eat('else')) el = this.stmt();
          return { k: 'if', c: c, t: th, f: el };
        }
        case 'for': {
          this.i++; this.expect('(');
          var init = null;
          if (!this.eat(';')) { if (this.isDecl()) { var q = this.quals(); var t = this.typeSpec(); init = { k: 'decl', vars: this.varList(q, t) }; } else { init = { k: 'expr', e: this.expr() }; this.expect(';'); } }
          var cond = this.is(';') ? null : this.expr(); this.expect(';');
          var step = this.is(')') ? null : this.expr(); this.expect(')');
          return { k: 'for', init: init, c: cond, step: step, body: this.stmt() };
        }
        case 'while': { this.i++; this.expect('('); var wc = this.expr(); this.expect(')'); return { k: 'while', c: wc, body: this.stmt() }; }
        case 'do': { this.i++; var db = this.stmt(); this.expect('while'); this.expect('('); var dc = this.expr(); this.expect(')'); this.expect(';'); return { k: 'do', c: dc, body: db }; }
        case 'return': { this.i++; var re = this.is(';') ? null : this.expr(); this.expect(';'); return { k: 'ret', e: re }; }
        case 'break': this.i++; this.expect(';'); return { k: 'break' };
        case 'continue': this.i++; this.expect(';'); return { k: 'cont' };
        case 'discard': this.i++; this.expect(';'); return { k: 'discard' };
        case 'switch': {
          this.i++; this.expect('('); var se = this.expr(); this.expect(')'); this.expect('{');
          var cases = [], cur = null;
          while (!this.eat('}')) {
            if (this.eat('case')) { var cv = this.expr(); this.expect(':'); cur = { v: cv, body: [] }; cases.push(cur); continue; }
            if (this.eat('default')) { this.expect(':'); cur = { v: null, body: [] }; cases.push(cur); continue; }
            var st = this.stmt(); if (st && cur) cur.body.push(st);
          }
          return { k: 'switch', e: se, cases: cases };
        }
      }
      if (this.isDecl()) {
        var q2 = this.quals();
        var t2 = this.typeSpec();
        if (this.eat(';')) return null;
        return { k: 'decl', vars: this.varList(q2, t2) };
      }
    }
    var e = this.expr(); this.expect(';');
    return { k: 'expr', e: e };
  };

  /* expressoes */
  P.expr = function () {
    var e = this.assign();
    while (this.is(',')) { this.i++; e = { k: 'seq', l: e, r: this.assign() }; }
    return e;
  };
  var ASG = { '=': 1, '+=': 1, '-=': 1, '*=': 1, '/=': 1, '%=': 1, '<<=': 1, '>>=': 1, '&=': 1, '|=': 1, '^=': 1 };
  P.assign = function () {
    var l = this.cond();
    var k = this.peek();
    if (k.t === 'op' && ASG[k.v]) { this.i++; return { k: 'asg', op: k.v, l: l, r: this.assign() }; }
    return l;
  };
  P.cond = function () {
    var c = this.bin(0);
    if (this.is('?')) { this.i++; var t = this.assign(); this.expect(':'); var f = this.assign(); return { k: 'cond', c: c, t: t, f: f }; }
    return c;
  };
  var PREC = [['||'], ['^^'], ['&&'], ['|'], ['^'], ['&'], ['==', '!='], ['<', '>', '<=', '>='], ['<<', '>>'], ['+', '-'], ['*', '/', '%']];
  P.bin = function (lv) {
    if (lv >= PREC.length) return this.unary();
    var l = this.bin(lv + 1);
    for (;;) {
      var k = this.peek();
      if (k.t !== 'op' || PREC[lv].indexOf(k.v) < 0) return l;
      this.i++;
      l = { k: 'bin', op: k.v, l: l, r: this.bin(lv + 1) };
    }
  };
  P.unary = function () {
    var k = this.peek();
    if (k.t === 'op') {
      if (k.v === '++' || k.v === '--') { this.i++; return { k: 'pre', op: k.v, e: this.unary() }; }
      if (k.v === '-' || k.v === '+' || k.v === '!' || k.v === '~') { this.i++; return { k: 'un', op: k.v, e: this.unary() }; }
    }
    return this.postfix(this.primary());
  };
  P.primary = function () {
    var k = this.next();
    if (k.t === 'num') return { k: 'num', v: k.v, f: k.f };
    if (k.t === 'id') {
      if (k.v === 'true' || k.v === 'false') return { k: 'bool', v: k.v === 'true' };
      if ((BASIC[k.v] || this.structs[k.v]) && (this.is('(') || this.is('['))) {
        var t = normT(k.v);
        if (this.is('[')) { this.i++; if (this.eat(']')) t += '[]'; else { var e = this.expr(); this.expect(']'); t += '[' + this.constInt(e) + ']'; } }
        return { k: 'call', ctor: true, f: t, args: this.args() };
      }
      if (this.is('(')) return { k: 'call', f: k.v, args: this.args() };
      return { k: 'id', n: k.v };
    }
    if (k.v === '(') { var e2 = this.expr(); this.expect(')'); return e2; }
    throw new Error('linha ' + k.l + ': simbolo inesperado "' + k.v + '"');
  };
  P.args = function () {
    this.expect('(');
    var a = [];
    if (this.is('void') && this.is(')', 1)) this.i++;
    while (!this.is(')')) { a.push(this.assign()); if (!this.eat(',')) break; }
    this.expect(')');
    return a;
  };
  P.postfix = function (e) {
    for (;;) {
      if (this.is('[')) { this.i++; var ix = this.expr(); this.expect(']'); e = { k: 'idx', o: e, i: ix }; continue; }
      if (this.is('.')) {
        this.i++; var f = this.ident();
        if (f === 'length' && this.is('(')) { this.args(); e = { k: 'len', o: e }; continue; }
        e = { k: 'mem', o: e, f: f }; continue;
      }
      if (this.is('++') || this.is('--')) { e = { k: 'post', op: this.next().v, e: e }; continue; }
      return e;
    }
  };

  /* avaliacao de expressoes constantes (tamanhos de array) */
  function constEval(e, consts) {
    if (!e) return undefined;
    switch (e.k) {
      case 'num': return e.v;
      case 'bool': return e.v ? 1 : 0;
      case 'id': return consts[e.n];
      case 'un': { var v = constEval(e.e, consts); if (typeof v !== 'number') return undefined; return e.op === '-' ? -v : e.op === '!' ? (v ? 0 : 1) : e.op === '~' ? ~v : v; }
      case 'bin': {
        var a = constEval(e.l, consts), b = constEval(e.r, consts);
        if (typeof a !== 'number' || typeof b !== 'number') return undefined;
        switch (e.op) { case '+': return a + b; case '-': return a - b; case '*': return a * b; case '/': return b ? (e.l.f || e.r.f ? a / b : (a / b) | 0) : 0; case '%': return a % b; case '<<': return a << b; case '>>': return a >> b; case '&': return a & b; case '|': return a | b; case '<': return +(a < b); case '>': return +(a > b); case '==': return +(a === b); }
        return undefined;
      }
      case 'call': if (e.ctor && e.args.length === 1 && isScal(e.f)) { var c = constEval(e.args[0], consts); return typeof c === 'number' ? (e.f === 'int' ? c | 0 : c) : undefined; } return undefined;
    }
    return undefined;
  }

  /* ======================= analise ======================= */
  function parseShader(src, stage) {
    var errs = [];
    var pp = preprocess(src, errs);
    if (errs.length) throw new Error(errs.join('\n'));
    var structs = Object.create(null);
    var p = new Parser(tokenize(pp.src), structs);
    var decls = p.program();
    var v3 = pp.version >= 300;
    var info = { stage: stage, version: pp.version, decls: decls, structs: structs, blocks: p.blocks, uniforms: [], attributes: [], varyings: [], outs: [], funcs: {}, usesDiscard: false, usesPointCoord: /\bgl_PointCoord\b/.test(pp.src), usesFragCoord: /\bgl_FragCoord\b/.test(pp.src), usesFragData: /\bgl_FragData\b/.test(pp.src) };
    decls.forEach(function (d) {
      if (d.k === 'var') {
        var q = d.q;
        if (q.uniform) { d.kind = 'uniform'; info.uniforms.push(d); }
        else if (q.attribute || (stage === 'v' && q['in'])) { d.kind = 'attribute'; info.attributes.push(d); }
        else if (q.varying || (stage === 'v' && q.out) || (stage === 'f' && q['in'])) { d.kind = 'varying'; info.varyings.push(d); }
        else if (stage === 'f' && q.out) { d.kind = 'fragout'; info.outs.push(d); }
        else if (q['const']) d.kind = 'const';
        else d.kind = 'global';
      } else if (d.k === 'func' || d.k === 'proto') {
        (info.funcs[d.n] = info.funcs[d.n] || []);
        if (d.k === 'func') info.funcs[d.n].push(d);
      }
    });
    if (!info.funcs.main) throw new Error('shader sem funcao main()');
    info.src = pp.src;
    info.usesDiscard = /\bdiscard\b/.test(pp.src);
    return info;
  }

  /* ======================= gerador de JS ======================= */
  var SWZ = { x: 0, y: 1, z: 2, w: 3, r: 0, g: 1, b: 2, a: 3, s: 0, t: 1, p: 2, q: 3 };
  function swIdx(f) { var o = []; for (var i = 0; i < f.length; i++) { var v = SWZ[f.charAt(i)]; if (v === undefined) return null; o.push(v); } return o; }
  var MATH1 = { sin: 'Math.sin', cos: 'Math.cos', tan: 'Math.tan', asin: 'Math.asin', acos: 'Math.acos', exp: 'Math.exp', log: 'Math.log', sqrt: 'Math.sqrt', abs: 'Math.abs', floor: 'Math.floor', ceil: 'Math.ceil', sign: 'Math.sign', trunc: 'Math.trunc', sinh: 'Math.sinh', cosh: 'Math.cosh', tanh: 'Math.tanh', asinh: 'Math.asinh', acosh: 'Math.acosh', atanh: 'Math.atanh', exp2: '__exp2', log2: 'Math.log2', inversesqrt: '__isqrt', fract: '__fract', radians: '__rad', degrees: '__deg', round: 'Math.round', roundEven: 'Math.round', isnan: 'isNaN', isinf: '__isinf' };

  function Gen(info, opts) {
    this.info = info; this.opts = opts || {};
    this.structs = info.structs;
    this.scopes = [Object.create(null)];
    this.hoist = []; this.nh = 0; this.ntmp = 0;
    this.funcs = Object.create(null); /* nome -> [{params, ret, js, outScalars}] */
  }
  var Gp = Gen.prototype;
  Gp.err = function (m) { throw new Error(m); };
  Gp.push = function () { this.scopes.push(Object.create(null)); };
  Gp.pop = function () { this.scopes.pop(); };
  Gp.decl = function (n, sym) { this.scopes[this.scopes.length - 1][n] = sym; };
  Gp.lookup = function (n) { for (var i = this.scopes.length - 1; i >= 0; i--) { var s = this.scopes[i][n]; if (s) return s; } return null; };
  Gp.zero = function (t) {
    if (isArrT(t)) { var et = elemT(t), n = arrN(t); var z = this.zero(et); if (/^[\d.]+$|^false$/.test(z)) return '__fill(' + n + ',' + z + ')'; return '__arr(' + n + ',function(){return ' + z + ';})'; }
    if (t === 'bool') return 'false';
    if (isScal(t) || isSamp(t)) return '0';
    var nc = ncomp(t);
    if (nc) { var a = []; for (var i = 0; i < nc; i++) a.push(compT(t) === 'bool' ? 'false' : '0'); return '[' + a.join(',') + ']'; }
    var fs = this.structs[t];
    if (fs) { var self = this; return '{' + fs.map(function (f) { return '$' + f.n + ':' + self.zero(f.t); }).join(',') + '}'; }
    return '0';
  };
  /* resultado: {c: codigo, t: tipo, inv: invariante (so uniforms/constantes), lv: e referencia (copiar ao atribuir), simple, cost} */
  function R(c, t, o) { var r = { c: c, t: t, inv: false, lv: false, simple: false, cost: false }; if (o) for (var k in o) r[k] = o[k]; return r; }
  /* usa um operando: se for invariante e caro, calcula uma vez por desenho (prep) */
  Gp.use = function (r) {
    if (r.inv && r.cost && !this.noHoist) {
      var name = '__h' + (this.nh++);
      this.hoist.push(name + '=' + r.c + ';');
      return R(name, r.t, { inv: true, lv: true, simple: true });
    }
    return r;
  };
  Gp.cp = function (r) {
    if (r.lv && !isScal(r.t) && !isSamp(r.t)) {
      if (isVec(r.t) && r.simple) { var e = []; for (var i = 0; i < vdim(r.t); i++) e.push(r.c + '[' + i + ']'); return '[' + e.join(',') + ']'; }
      return '__cp(' + r.c + ')';
    }
    return r.c;
  };
  function par(r) { return r.simple ? r.c : '(' + r.c + ')'; }
  /* ---- expansao por componente (evita alocacoes e chamadas genericas no interpretador) ---- */
  Gp.newTmp = function () { var t = '__o' + (this.ntmp++); this.tmps.push(t); return t; };
  /* devolve n expressoes de componente de r; pre recebe atribuicoes a temporarios. multi = cada componente sera usado varias vezes */
  Gp.comps = function (r, n, pre, multi) {
    var out = [], i, t;
    if (isScal(r.t)) {
      var v = r.c;
      if (!(r.simple || r.num)) { t = this.newTmp(); pre.push(t + '=' + r.c); v = t; }
      for (i = 0; i < n; i++) out.push(v);
      return out;
    }
    if (r.el && !(multi && r.elCost)) { if (r.pre) for (i = 0; i < r.pre.length; i++) pre.push(r.pre[i]); return r.el.slice(0, n); }
    var b = r.c;
    if (!r.simple) { t = this.newTmp(); pre.push(t + '=' + r.c); b = t; }
    for (i = 0; i < n; i++) out.push(b + '[' + i + ']');
    return out;
  };
  /* monta um vetor a partir de componentes */
  function VR(pre, el, t, o, cost) {
    var lit = '[' + el.join(',') + ']';
    var r = R(pre.length ? '(' + pre.join(',') + ',' + lit + ')' : lit, t, o);
    r.el = el; r.pre = pre; r.elCost = !!cost; r.cost = true;
    return r;
  }

  Gp.expr = function (e) {
    var self = this;
    switch (e.k) {
      case 'num': return R(e.f ? String(e.v) : String(e.v | 0), e.f ? 'float' : 'int', { inv: true, simple: true, num: true });
      case 'bool': return R(e.v ? 'true' : 'false', 'bool', { inv: true, simple: true });
      case 'id': {
        var s = this.lookup(e.n);
        if (!s) this.err('variavel desconhecida: ' + e.n);
        return R(s.js, s.t, { inv: !!s.inv, lv: true, simple: true });
      }
      case 'seq': { var a = this.use(this.expr(e.l)), b = this.use(this.expr(e.r)); return R(a.c + ',' + b.c, b.t); }
      case 'cond': {
        var c = this.use(this.expr(e.c)), t = this.use(this.expr(e.t)), f = this.use(this.expr(e.f));
        return R('(' + c.c + '?' + this.cp(t) + ':' + this.cp(f) + ')', t.t);
      }
      case 'len': { var lo = this.expr(e.o); return R(isArrT(lo.t) ? String(arrN(lo.t)) : isVec(lo.t) ? String(vdim(lo.t)) : '0', 'int', { inv: true, simple: true }); }
      case 'mem': return this.member(e);
      case 'idx': return this.index(e);
      case 'un': {
        var u = this.expr(e.e);
        if (e.op === '+') return u;
        if (e.op === '!') { u = this.use(u); return R('!' + par(u), 'bool', { inv: u.inv }); }
        if (e.op === '~') { u = this.use(u); return R('~' + par(u), u.t, { inv: u.inv }); }
        if (isScal(u.t)) { if (u.num) return R('-' + u.c, u.t, { inv: true, simple: true, num: true }); return R('(-' + par(u) + ')', u.t, { inv: u.inv }); }
        return R('__neg(' + u.c + ')', u.t, { inv: u.inv, cost: true });
      }
      case 'pre': case 'post': {
        var tg = this.expr(e.e);
        var d = e.op === '++' ? '+' : '-';
        if (isScal(tg.t)) {
          return R(e.k === 'pre' ? e.op + tg.c : tg.c + e.op, tg.t);
        }
        var lv2 = this.lvalue(e.e);
        return R(lv2.set('__' + (d === '+' ? 'add' : 'sub') + '(' + lv2.get + ',1)'), tg.t);
      }
      case 'bin': return this.binary(e);
      case 'asg': return this.assignE(e);
      case 'call': return this.call(e);
    }
    this.err('expressao nao suportada: ' + e.k);
  };

  Gp.member = function (e) {
    var o = this.expr(e.o);
    var fs = this.structs[o.t];
    if (fs) {
      for (var i = 0; i < fs.length; i++) if (fs[i].n === e.f) return R(par(o) + '.$' + e.f, fs[i].t, { inv: o.inv, lv: true, simple: o.simple });
      this.err('campo desconhecido: ' + e.f);
    }
    var idx = swIdx(e.f);
    if (!idx) this.err('membro invalido: .' + e.f);
    if (isScal(o.t)) { /* escalar.xxx */
      o = this.use(o);
      if (idx.length === 1) return o;
      return R('__splat(' + o.c + ',' + idx.length + ')', vecOf(o.t, idx.length), { inv: o.inv, cost: true });
    }
    var ct = compT(o.t);
    if (idx.length === 1) { if (!o.simple) o = this.use(o); return R(par(o) + '[' + idx[0] + ']', ct, { inv: o.inv, lv: true, simple: o.simple }); }
    o = this.use(o);
    if (o.simple) return VR([], idx.map(function (k) { return o.c + '[' + k + ']'; }), vecOf(ct, idx.length), { inv: o.inv }, false);
    if (o.el && !o.inv) {
      var dup = idx.some(function (k, j) { return idx.indexOf(k) !== j; });
      var preS = [], eo = this.comps(o, vdim(o.t), preS, dup);
      return VR(preS, idx.map(function (k) { return eo[k]; }), vecOf(ct, idx.length), { inv: o.inv }, o.elCost && !dup);
    }
    return R('__sw(' + o.c + ',[' + idx.join(',') + '])', vecOf(ct, idx.length), { inv: o.inv, cost: true });
  };
  Gp.index = function (e) {
    var o = this.expr(e.o), i = this.use(this.expr(e.i));
    if (!o.simple) o = this.use(o);
    var inv = o.inv && i.inv;
    if (isArrT(o.t)) return R(par(o) + '[' + i.c + ']', elemT(o.t), { inv: inv, lv: true, simple: o.simple && i.simple });
    if (isVec(o.t)) return R(par(o) + '[' + i.c + ']', compT(o.t), { inv: inv, lv: true, simple: o.simple && i.simple });
    var cr = matCR(o.t);
    if (cr) return R('__col(' + o.c + ',' + i.c + ',' + cr[1] + ')', vecOf('float', cr[1]), { inv: inv, cost: true, matcol: { m: o.c, i: i.c, R: cr[1] } });
    this.err('indice em tipo invalido: ' + o.t);
  };

  Gp.binary = function (e) {
    var op = e.op;
    var a = this.expr(e.l), b = this.expr(e.r);
    var inv = a.inv && b.inv;
    if (op === '&&' || op === '||') { a = this.use(a); b = this.use(b); return R('(' + a.c + op + b.c + ')', 'bool', { inv: inv }); }
    if (op === '^^') { a = this.use(a); b = this.use(b); return R('(!' + par(a) + '!==!' + par(b) + ')', 'bool', { inv: inv }); }
    if (op === '==' || op === '!=') {
      if (!inv) { a = this.use(a); b = this.use(b); }
      if (isScal(a.t) && isScal(b.t)) return R('(' + a.c + (op === '==' ? '==' : '!=') + b.c + ')', 'bool', { inv: inv });
      return R((op === '!=' ? '!' : '') + '__eq(' + a.c + ',' + b.c + ')', 'bool', { inv: inv, cost: true });
    }
    if (!inv) { a = this.use(a); b = this.use(b); }
    if (op === '<' || op === '>' || op === '<=' || op === '>=') return R('(' + a.c + op + b.c + ')', 'bool', { inv: inv });
    if (op === '<<' || op === '>>' || op === '&' || op === '|' || op === '^') {
      if (isScal(a.t) && isScal(b.t)) return R('(' + a.c + op + b.c + ')', 'int', { inv: inv });
      return R('__bit(' + a.c + ',' + b.c + ',"' + op + '")', isScal(a.t) ? b.t : a.t, { inv: inv, cost: true });
    }
    return this.arith(op, a, b, inv);
  };
  var OPNAME = { '+': '__add', '-': '__sub', '*': '__mul', '/': '__div', '%': '__mod' };
  Gp.arith = function (op, a, b, inv) {
    var sa = isScal(a.t), sb = isScal(b.t);
    if (sa && sb) {
      var it = a.t === 'int' && b.t === 'int';
      if (op === '/' && it) return R('((' + a.c + '/' + b.c + ')|0)', 'int', { inv: inv });
      if (op === '%') return R(it ? '(' + a.c + '%' + b.c + ')' : '__fmod(' + a.c + ',' + b.c + ')', it ? 'int' : 'float', { inv: inv });
      if (a.num && b.num) return R('(' + a.c + op + b.c + ')', it ? 'int' : 'float', { inv: true, simple: false });
      return R('(' + a.c + op + b.c + ')', it ? 'int' : 'float', { inv: inv });
    }
    var ma = matCR(a.t), mb = matCR(b.t);
    if (op === '*' && ma && mb) return R('__mm(' + a.c + ',' + b.c + ',' + ma[0] + ',' + ma[1] + ',' + mb[0] + ')', matName(mb[0], ma[1]), { inv: inv, cost: true });
    if (op === '*' && ma && isVec(b.t)) {
      if (!inv && ma[0] <= 4 && ma[1] <= 4) {
        var pre2 = [], m = a.c;
        if (!a.simple) { m = this.newTmp(); pre2.push(m + '=' + a.c); }
        var ev = this.comps(b, ma[0], pre2, true), rows = [];
        for (var r2 = 0; r2 < ma[1]; r2++) { var terms = []; for (var c2 = 0; c2 < ma[0]; c2++) terms.push(m + '[' + (c2 * ma[1] + r2) + ']*' + ev[c2]); rows.push('(' + terms.join('+') + ')'); }
        return VR(pre2, rows, vecOf('float', ma[1]), { inv: inv }, true);
      }
      if (ma[0] === 4 && ma[1] === 4) return R('__mv4(' + a.c + ',' + b.c + ')', 'vec4', { inv: inv, cost: true });
      return R('__mv(' + a.c + ',' + b.c + ',' + ma[0] + ',' + ma[1] + ')', vecOf('float', ma[1]), { inv: inv, cost: true });
    }
    if (op === '*' && mb && isVec(a.t)) return R('__vm(' + a.c + ',' + b.c + ',' + mb[0] + ',' + mb[1] + ')', vecOf('float', mb[0]), { inv: inv, cost: true });
    var rt = sa ? b.t : a.t;
    if (compT(rt) === 'int' && (a.t === 'float' || b.t === 'float')) rt = vecOf('float', vdim(rt));
    var n = ncomp(rt);
    /* inline por componente para vetores pequenos */
    if (!ma && !mb && n <= 4 && op !== '%' && !(op === '/' && compT(rt) === 'int')) {
      var pre = [], ea = this.comps(a, n, pre, false), eb = this.comps(b, n, pre, false), parts = [];
      for (var i = 0; i < n; i++) parts.push('(' + ea[i] + op + eb[i] + ')');
      return VR(pre, parts, rt, { inv: inv }, true);
    }
    return R(OPNAME[op] + '(' + a.c + ',' + b.c + ')', rt, { inv: inv, cost: true });
  };

  /* lvalue: {get, set(v) -> codigo que atribui e devolve o valor} */
  Gp.lvalue = function (e) {
    var self = this;
    if (e.k === 'id') {
      var s = this.lookup(e.n);
      if (!s) this.err('variavel desconhecida: ' + e.n);
      if (s.ro) this.err('nao pode atribuir a ' + e.n);
      if (s.byRef && !isScal(s.t)) return { get: s.js, t: s.t, set: function (v) { return '__set(' + s.js + ',' + v + ')'; } };
      return { get: s.js, t: s.t, set: function (v) { return '(' + s.js + '=' + v + ')'; } };
    }
    if (e.k === 'mem') {
      var o = this.expr(e.o);
      if (this.structs[o.t]) { var m = this.member(e); return { get: m.c, t: m.t, set: function (v) { return '(' + m.c + '=' + v + ')'; } }; }
      var idx = swIdx(e.f);
      if (!idx) this.err('membro invalido: .' + e.f);
      var ct = compT(o.t);
      if (o.matcol) {
        if (idx.length === 1) { var cell = o.matcol.m + '[(' + o.matcol.i + ')*' + o.matcol.R + '+' + idx[0] + ']'; return { get: cell, t: ct, set: function (v) { return '(' + cell + '=' + v + ')'; } }; }
      }
      if (idx.length === 1) { var g = par(o) + '[' + idx[0] + ']'; return { get: g, t: ct, set: function (v) { return '(' + g + '=' + v + ')'; } }; }
      return { get: '__sw(' + o.c + ',[' + idx.join(',') + '])', t: vecOf(ct, idx.length), set: function (v) { return '__sws(' + o.c + ',[' + idx.join(',') + '],' + v + ')'; } };
    }
    if (e.k === 'idx') {
      var ob = this.expr(e.o), ix = this.use(this.expr(e.i));
      var cr = matCR(ob.t);
      if (cr) return { get: '__col(' + ob.c + ',' + ix.c + ',' + cr[1] + ')', t: vecOf('float', cr[1]), set: function (v) { return '__setcol(' + ob.c + ',' + ix.c + ',' + v + ',' + cr[1] + ')'; } };
      if (ob.matcol) { var cell2 = ob.matcol.m + '[(' + ob.matcol.i + ')*' + ob.matcol.R + '+(' + ix.c + ')]'; return { get: cell2, t: 'float', set: function (v) { return '(' + cell2 + '=' + v + ')'; } }; }
      var g2 = par(ob) + '[' + ix.c + ']', t2 = isArrT(ob.t) ? elemT(ob.t) : compT(ob.t);
      return { get: g2, t: t2, set: function (v) { return '(' + g2 + '=' + v + ')'; } };
    }
    this.err('atribuicao invalida');
  };
  Gp.assignE = function (e) {
    var lv = this.lvalue(e.l);
    var r = this.use(this.expr(e.r));
    if (e.op === '=') return R(lv.set(this.cp(r)), lv.t);
    var op = e.op.slice(0, -1);
    var cur = R(lv.get, lv.t, { simple: /^[\w$.\[\]]+$/.test(lv.get) });
    var res;
    if (op === '<<' || op === '>>' || op === '&' || op === '|' || op === '^') res = R('(' + cur.c + op + r.c + ')', lv.t);
    else res = this.arith(op, cur, r, false);
    if (isScal(lv.t) && lv.t === 'float' && /^[\w$.\[\]]+$/.test(lv.get) && op !== '%') return R('(' + lv.get + e.op + r.c + ')', lv.t);
    return R(lv.set(res.c), lv.t);
  };

  var GEN1 = ['sin', 'cos', 'tan', 'asin', 'acos', 'exp', 'log', 'sqrt', 'abs', 'floor', 'ceil', 'sign', 'trunc', 'sinh', 'cosh', 'tanh', 'asinh', 'acosh', 'atanh', 'exp2', 'log2', 'inversesqrt', 'fract', 'radians', 'degrees', 'round', 'roundEven'];
  Gp.call = function (e) {
    var self = this, f = e.f;
    if (e.ctor) return this.ctor(e);
    var user = this.funcs[f];
    if (user) return this.userCall(e, user);
    var args = e.args.map(function (a) { return self.expr(a); });
    var inv = args.every(function (a) { return a.inv; });
    if (!inv) args = args.map(function (a) { return self.use(a); });
    var A = args.map(function (a) { return a.c; }), T = args.map(function (a) { return a.t; });
    var o = { inv: inv, cost: true };
    if (GEN1.indexOf(f) >= 0 || f === 'isnan' || f === 'isinf') {
      var fn = MATH1[f];
      var rt = f === 'isnan' || f === 'isinf' ? vecOf('bool', vdim(T[0])) : T[0];
      if (isScal(T[0])) return R(fn + '(' + A[0] + ')', rt, { inv: inv, cost: !/^Math\.(abs|floor|ceil|sign)$/.test(fn) });
      return R('__map(' + A[0] + ',' + fn + ')', rt, o);
    }
    /* min/max/clamp/mix por componente para vetores (sem alocar intermediarios) */
    if (!inv && (f === 'min' || f === 'max' || f === 'clamp' || (f === 'mix' && !(T[2] === 'bool' || /^bvec/.test(T[2])))) && args.some(function (a) { return isVec(a.t); }) && args.every(function (a) { return isVec(a.t) || isScal(a.t); })) {
      var vt = null; args.forEach(function (a) { if (!vt && isVec(a.t)) vt = a.t; });
      if (f === 'clamp' || f === 'mix') vt = isVec(T[0]) ? T[0] : vt;
      var nn = vdim(vt), preF = [], E = args.map(function (a, ai) { return self.comps(a, nn, preF, f === 'clamp' ? ai === 0 : f === 'mix'); }), el = [];
      for (var q = 0; q < nn; q++) {
        if (f === 'min' || f === 'max') el.push('Math.' + f + '(' + E[0][q] + ',' + E[1][q] + ')');
        else if (f === 'clamp') el.push('Math.min(Math.max(' + E[0][q] + ',' + E[1][q] + '),' + E[2][q] + ')');
        else el.push('(' + E[0][q] + '+(' + E[1][q] + '-' + E[0][q] + ')*' + E[2][q] + ')');
      }
      return VR(preF, el, vt, o, true);
    }
    switch (f) {
      case 'atan':
        if (A.length === 1) return isScal(T[0]) ? R('Math.atan(' + A[0] + ')', 'float', o) : R('__map(' + A[0] + ',Math.atan)', T[0], o);
        return isScal(T[0]) && isScal(T[1]) ? R('Math.atan2(' + A[0] + ',' + A[1] + ')', 'float', o) : R('__map2(' + A[0] + ',' + A[1] + ',Math.atan2)', isScal(T[0]) ? T[1] : T[0], o);
      case 'pow': return isScal(T[0]) && isScal(T[1]) ? R('Math.pow(' + A[0] + ',' + A[1] + ')', 'float', o) : R('__map2(' + A[0] + ',' + A[1] + ',Math.pow)', isScal(T[0]) ? T[1] : T[0], o);
      case 'mod': return isScal(T[0]) && isScal(T[1]) ? R('__fmod(' + A[0] + ',' + A[1] + ')', 'float', o) : R('__map2(' + A[0] + ',' + A[1] + ',__fmod)', isScal(T[0]) ? T[1] : T[0], o);
      case 'min': case 'max': return isScal(T[0]) && isScal(T[1]) ? R('Math.' + f + '(' + A[0] + ',' + A[1] + ')', T[0] === 'int' && T[1] === 'int' ? 'int' : 'float', o) : R('__map2(' + A[0] + ',' + A[1] + ',Math.' + f + ')', isScal(T[0]) ? T[1] : T[0], o);
      case 'step': return isScal(T[0]) && isScal(T[1]) ? R('(' + A[1] + '<' + A[0] + '?0:1)', 'float', o) : R('__map2(' + A[0] + ',' + A[1] + ',__step)', isScal(T[1]) ? T[0] : T[1], o);
      case 'clamp': return isScal(T[0]) ? R('__clamp(' + A.join(',') + ')', T[0], o) : R('__map3(' + A.join(',') + ',__clamp)', T[0], o);
      case 'smoothstep': return isScal(T[0]) && isScal(T[2]) ? R('__smooth(' + A.join(',') + ')', 'float', o) : R('__map3(' + A.join(',') + ',__smooth)', isScal(T[2]) ? T[0] : T[2], o);
      case 'mix':
        if (T[2] === 'bool' || /^bvec/.test(T[2])) return R('__map3(' + A.join(',') + ',__sel)', isScal(T[0]) ? T[1] : T[0], o);
        return isScal(T[0]) && isScal(T[1]) && isScal(T[2]) ? R('__mix(' + A.join(',') + ')', 'float', o) : R('__map3(' + A.join(',') + ',__mix)', isScal(T[0]) ? T[1] : T[0], o);
      case 'fma': return R('__add(__mul(' + A[0] + ',' + A[1] + '),' + A[2] + ')', T[0], o);
      case 'length': return isScal(T[0]) ? R('Math.abs(' + A[0] + ')', 'float', o) : R('__len(' + A[0] + ')', 'float', o);
      case 'distance': return isScal(T[0]) ? R('Math.abs(' + A[0] + '-' + A[1] + ')', 'float', o) : R('__len(__sub(' + A[0] + ',' + A[1] + '))', 'float', o);
      case 'dot':
        if (isScal(T[0])) return R('(' + A[0] + '*' + A[1] + ')', 'float', o);
        if (!inv) { var preD = [], nD = vdim(T[0]), da = this.comps(args[0], nD, preD, false), db = this.comps(args[1], nD, preD, false), pD = []; for (var iD = 0; iD < nD; iD++) pD.push(da[iD] + '*' + db[iD]); return R('(' + preD.concat(['(' + pD.join('+') + ')']).join(',') + ')', 'float', o); }
        if (args[0].simple && args[1].simple) { var n = vdim(T[0]), p = []; for (var i = 0; i < n; i++) p.push(A[0] + '[' + i + ']*' + A[1] + '[' + i + ']'); return R('(' + p.join('+') + ')', 'float', o); }
        return R('__dot(' + A[0] + ',' + A[1] + ')', 'float', o);
      case 'cross': return R('__cross(' + A[0] + ',' + A[1] + ')', 'vec3', o);
      case 'normalize': return isScal(T[0]) ? R('Math.sign(' + A[0] + ')', 'float', o) : R('__norm(' + A[0] + ')', T[0], o);
      case 'faceforward': return R('__faceforward(' + A.join(',') + ')', T[0], o);
      case 'reflect': return R('__reflect(' + A.join(',') + ')', T[0], o);
      case 'refract': return R('__refract(' + A.join(',') + ')', T[0], o);
      case 'matrixCompMult': return R('__mul(' + A[0] + ',' + A[1] + ')', T[0], o);
      case 'outerProduct': return R('__outer(' + A[0] + ',' + A[1] + ')', matName(vdim(T[1]), vdim(T[0])), o);
      case 'transpose': { var cr = matCR(T[0]); return R('__transpose(' + A[0] + ',' + cr[0] + ',' + cr[1] + ')', matName(cr[1], cr[0]), o); }
      case 'determinant': return R('__det(' + A[0] + ',' + matCR(T[0])[0] + ')', 'float', o);
      case 'inverse': return R('__inverse(' + A[0] + ',' + matCR(T[0])[0] + ')', T[0], o);
      case 'lessThan': case 'lessThanEqual': case 'greaterThan': case 'greaterThanEqual': case 'equal': case 'notEqual':
        return R('__map2(' + A[0] + ',' + A[1] + ',__cmp.' + f + ')', vecOf('bool', vdim(T[0])), o);
      case 'any': return R('__any(' + A[0] + ')', 'bool', o);
      case 'all': return R('__all(' + A[0] + ')', 'bool', o);
      case 'not': return R('__map(' + A[0] + ',__not)', T[0], o);
      case 'dFdx': case 'dFdy': case 'fwidth': case 'dFdxFine': case 'dFdyFine': case 'dFdxCoarse': case 'dFdyCoarse':
        return R(this.zero(T[0]), T[0], { inv: true });
      case 'floatBitsToInt': case 'floatBitsToUint': case 'intBitsToFloat': case 'uintBitsToFloat':
        return R(A[0], f.indexOf('ToFloat') > 0 ? vecOf('float', vdim(T[0])) : vecOf('int', vdim(T[0])), o);
      case 'packHalf2x16': case 'packUnorm2x16': case 'packSnorm2x16': return R('0', 'int', { inv: true });
      case 'textureSize': return R('__texSize(' + A[0] + ')', 'ivec2', { inv: false, cost: true });
    }
    /* texturas */
    if (/^(texture|texture2D|texture2DProj|texture2DLod|texture2DLodEXT|texture2DProjLod|texture2DGradEXT|textureLod|textureProj|textureGrad|textureOffset|textureLodOffset|textureProjLod|texelFetch|texelFetchOffset|textureCube|textureCubeLod|textureCubeLodEXT|shadow2D|shadow2DEXT|texture2DRect|textureGather)$/.test(f)) {
      var st = T[0] || 'sampler2D';
      var shadow = /Shadow/.test(st) || /^shadow/.test(f);
      if (shadow) return R('1', 'float', { inv: true });
      if (/Cube|3D|Array/.test(st) || /Cube/.test(f)) return R('[1,1,1,1]', 'vec4', { cost: true });
      if (this.info.stage === 'v') return R('__texV(' + A[0] + ',' + A[1] + ')', 'vec4', { cost: true });
      var uv = A[1];
      if (/Proj/.test(f)) uv = (vdim(T[1]) === 4 ? '__proj4(' : '__proj3(') + A[1] + ')';
      if (/^texelFetch/.test(f)) uv = '__fetchUV(' + A[0] + ',' + A[1] + ')';
      return R('__tex(' + A[0] + ',' + uv + ')', 'vec4', { cost: true });
    }
    this.err('funcao desconhecida: ' + f + '()');
  };
  Gp.ctor = function (e) {
    var self = this, t = e.f;
    var args = e.args.map(function (a) { return self.expr(a); });
    var inv = args.every(function (a) { return a.inv; });
    if (!inv) args = args.map(function (a) { return self.use(a); });
    var o = { inv: inv, cost: true };
    if (isArrT(t)) {
      if (/\[\]$/.test(t)) t = elemT(t) + '[' + args.length + ']';
      return R('[' + args.map(function (a) { return self.cp(a); }).join(',') + ']', t, o);
    }
    var fs = this.structs[t];
    if (fs) return R('{' + fs.map(function (f, i) { return '$' + f.n + ':' + (args[i] ? self.cp(args[i]) : self.zero(f.t)); }).join(',') + '}', t, o);
    if (isScal(t)) {
      var a = args[0], v = isScal(a.t) ? a.c : par(a) + '[0]';
      if (t === 'float') return R(a.t === 'float' ? v : '(+' + v + ')', 'float', { inv: inv, num: a.num, simple: a.simple && a.t === 'float' });
      if (t === 'int') return R(a.t === 'int' ? v : '(' + v + '|0)', 'int', { inv: inv });
      return R('(!!' + v + ')', 'bool', { inv: inv });
    }
    var cr = matCR(t);
    if (cr) {
      if (args.length === 1 && isScal(args[0].t)) return R('__mdiag(' + args[0].c + ',' + cr[0] + ',' + cr[1] + ')', t, o);
      if (args.length === 1 && isMat(args[0].t)) { var c0 = matCR(args[0].t); return R('__mresize(' + args[0].c + ',' + c0[0] + ',' + c0[1] + ',' + cr[0] + ',' + cr[1] + ')', t, o); }
      return R('__ctor(' + (cr[0] * cr[1]) + ',[' + args.map(function (a) { return a.c; }).join(',') + '])', t, o);
    }
    var n = vdim(t), ct = compT(t);
    var conv = function (c, at) { if (ct === 'int' && compT(at) !== 'int') return '(' + c + '|0)'; if (ct === 'bool' && compT(at) !== 'bool') return '(!!' + c + ')'; if (ct === 'float' && compT(at) === 'bool') return '(+' + c + ')'; return c; };
    if (args.length === 1 && isScal(args[0].t)) {
      var s = args[0];
      if (s.simple || s.num) { var p = []; for (var i = 0; i < n; i++) p.push(conv(s.c, s.t)); return R('[' + p.join(',') + ']', t, o); }
      return R('__splat(' + conv(s.c, s.t) + ',' + n + ')', t, o);
    }
    if (args.every(function (a) { return isScal(a.t); }) && args.length === n) return R('[' + args.map(function (a) { return conv(a.c, a.t); }).join(',') + ']', t, o);
    /* mistura de vetores e escalares: expande por componente */
    if (!inv && args.every(function (a) { return isScal(a.t) || isVec(a.t); })) {
      var preC = [], compsC = [], costC = false;
      args.forEach(function (a) {
        if (isScal(a.t)) { compsC.push(conv(a.c, a.t)); if (!(a.simple || a.num)) costC = true; }
        else { var ec = self.comps(a, vdim(a.t), preC, false); if (a.el && a.elCost) costC = true; for (var k = 0; k < ec.length; k++) compsC.push(conv(ec[k], a.t)); }
      });
      if (compsC.length >= n) return VR(preC, compsC.slice(0, n), t, o, costC);
    }
    if (args.every(function (a) { return isScal(a.t) || (isVec(a.t) && a.simple); })) {
      var comps = [];
      args.forEach(function (a) { if (isScal(a.t)) comps.push(conv(a.c, a.t)); else for (var k = 0; k < vdim(a.t); k++) comps.push(conv(a.c + '[' + k + ']', a.t)); });
      if (comps.length >= n) return R('[' + comps.slice(0, n).join(',') + ']', t, o);
    }
    return R('__ctor(' + n + ',[' + args.map(function (a) { return a.c; }).join(',') + '])', t, o);
  };
  Gp.userCall = function (e, list) {
    var self = this;
    var args = e.args.map(function (a) { return self.expr(a); });
    var fn = null;
    for (var i = 0; i < list.length && !fn; i++) {
      var p = list[i].params;
      if (p.length !== args.length) continue;
      var ok = true;
      for (var k = 0; k < p.length; k++) if (normT(p[k].t) !== args[k].t && !(isScal(p[k].t) && isScal(args[k].t))) ok = false;
      if (ok) fn = list[i];
    }
    if (!fn) for (var j = 0; j < list.length && !fn; j++) if (list[j].params.length === args.length) fn = list[j];
    if (!fn) this.err('chamada invalida: ' + e.f + '()');
    var A = args.map(function (a, k) {
      var q = fn.params[k].q;
      if (q !== 'in') return a.c;
      a = self.use(a);
      if (fn.params[k].t === 'float' && a.t === 'int') return a.c;
      return a.c;
    });
    if (!fn.outScalars.length) return R(fn.js + '(' + A.join(',') + ')', fn.ret);
    /* parametros out/inout escalares: a funcao devolve [ret, out1, ...] */
    var tmp = '__o' + (this.ntmp++);
    this.tmps.push(tmp);
    var parts = [tmp + '=' + fn.js + '(' + A.join(',') + ')'];
    fn.outScalars.forEach(function (pi, n) { var lv = self.lvalue(e.args[pi]); parts.push(lv.set(tmp + '[' + (n + 1) + ']')); });
    parts.push(tmp + '[0]');
    return R('(' + parts.join(',') + ')', fn.ret);
  };

  /* ---------- comandos ---------- */
  Gp.stmts = function (list, ind) { var self = this, out = ''; list.forEach(function (s) { out += self.stmt(s, ind); }); return out; };
  Gp.stmt = function (s, ind) {
    var self = this;
    switch (s.k) {
      case 'block': { this.push(); var b = ind + '{\n' + this.stmts(s.body, ind + ' ') + ind + '}\n'; this.pop(); return b; }
      case 'decl': {
        var out = '';
        s.vars.forEach(function (v) {
          var init = v.init ? self.cp(self.use(self.expr(v.init))) : self.zero(v.t);
          var js = '$' + v.n + (self.lookup(v.n) ? '_' + (self.ntmp++) : '');
          out += ind + 'let ' + js + '=' + init + ';\n';
          self.decl(v.n, { t: v.t, js: js });
        });
        return out;
      }
      case 'expr': return ind + this.use(this.expr(s.e)).c + ';\n';
      case 'if': {
        var c = this.use(this.expr(s.c));
        var o = ind + 'if(' + c.c + ')\n' + this.wrap(s.t, ind + ' ');
        if (s.f) o += ind + 'else\n' + this.wrap(s.f, ind + ' ');
        return o;
      }
      case 'for': {
        this.push();
        var init = '';
        if (s.init) {
          if (s.init.k === 'decl') init = 'let ' + s.init.vars.map(function (v) { var js = '$' + v.n + '_' + (self.ntmp++); var r = v.init ? self.cp(self.use(self.expr(v.init))) : self.zero(v.t); self.decl(v.n, { t: v.t, js: js }); return js + '=' + r; }).join(',');
          else init = this.use(this.expr(s.init.e)).c;
        }
        var cond = s.c ? this.use(this.expr(s.c)).c : '';
        var step = s.step ? this.use(this.expr(s.step)).c : '';
        var body = this.wrap(s.body, ind + ' ');
        this.pop();
        return ind + 'for(' + init + ';' + cond + ';' + step + ')\n' + body;
      }
      case 'while': return ind + 'while(' + this.use(this.expr(s.c)).c + ')\n' + this.wrap(s.body, ind + ' ');
      case 'do': return ind + 'do\n' + this.wrap(s.body, ind + ' ') + ind + 'while(' + this.use(this.expr(s.c)).c + ');\n';
      case 'ret': {
        var val = s.e ? this.cp(this.use(this.expr(s.e))) : 'undefined';
        if (this.curOut && this.curOut.length) return ind + 'return [' + val + ',' + this.curOut.join(',') + '];\n';
        return ind + (s.e ? 'return ' + val : 'return') + ';\n';
      }
      case 'break': return ind + 'break;\n';
      case 'cont': return ind + 'continue;\n';
      case 'discard': return ind + '{__D.d=1;' + (this.curOut && this.curOut.length ? 'return [undefined,' + this.curOut.join(',') + '];' : 'return;') + '}\n';
      case 'switch': {
        var e = this.use(this.expr(s.e));
        var o2 = ind + 'switch(' + e.c + '){\n';
        s.cases.forEach(function (c) {
          o2 += ind + (c.v ? 'case ' + self.use(self.expr(c.v)).c + ':' : 'default:') + '{\n';
          self.push(); o2 += self.stmts(c.body, ind + ' '); self.pop();
          o2 += ind + '}\n';
        });
        return o2 + ind + '}\n';
      }
    }
    this.err('comando nao suportado: ' + s.k);
  };
  Gp.wrap = function (s, ind) {
    if (s.k === 'block') return this.stmt(s, ind);
    this.push(); var o = ind + '{\n' + this.stmt(s, ind + ' ') + ind + '}\n'; this.pop(); return o;
  };

  function writesTo(node, name) {
    var found = false;
    (function walk(n) {
      if (!n || found || typeof n !== 'object') return;
      if (Array.isArray(n)) { n.forEach(walk); return; }
      if ((n.k === 'asg' || n.k === 'pre' || n.k === 'post') && n.k) {
        var t = n.k === 'asg' ? n.l : n.e;
        while (t && (t.k === 'mem' || t.k === 'idx')) t = t.o;
        if (t && t.k === 'id' && t.n === name) { found = true; return; }
      }
      for (var k in n) if (k !== 'k' && n[k] && typeof n[k] === 'object') walk(n[k]);
    })(node);
    return found;
  }

  /* gera o modulo JS de um shader. vary = layout dos varyings [{n, t, off, nc}] */
  Gp.module = function (vary, attribs) {
    var self = this, info = this.info, st = info.stage;
    var G0 = this.scopes[0];
    var lines = [], uniNames = [], decl = [];
    this.tmps = [];
    /* variaveis embutidas */
    var bi = st === 'v' ? [['gl_Position', 'vec4', '[0,0,0,1]'], ['gl_PointSize', 'float', '1'], ['gl_VertexID', 'int', '0'], ['gl_InstanceID', 'int', '0']]
      : [['gl_FragColor', 'vec4', '[0,0,0,1]'], ['gl_FragCoord', 'vec4', '[0,0,0,1]'], ['gl_FrontFacing', 'bool', 'true'], ['gl_PointCoord', 'vec2', '[0.5,0.5]'], ['gl_FragDepth', 'float', '0'], ['gl_FragData', 'vec4[4]', '[[0,0,0,1],[0,0,0,1],[0,0,0,1],[0,0,0,1]]']];
    bi.forEach(function (b) { G0[b[0]] = { t: b[1], js: '$' + b[0] }; decl.push('$' + b[0] + '=' + b[2]); });
    [['gl_MaxVertexAttribs', 16], ['gl_MaxVertexUniformVectors', 256], ['gl_MaxVaryingVectors', 8], ['gl_MaxVertexTextureImageUnits', 4], ['gl_MaxCombinedTextureImageUnits', 8], ['gl_MaxTextureImageUnits', 8], ['gl_MaxFragmentUniformVectors', 256], ['gl_MaxDrawBuffers', 1]].forEach(function (b) { G0[b[0]] = { t: 'int', js: String(b[1]), inv: true, ro: true }; });
    var inits = [];
    info.decls.forEach(function (d) {
      if (d.k !== 'var') return;
      var js = '$' + d.n;
      var sym = { t: d.t, js: js, kind: d.kind };
      if (d.kind === 'uniform') { sym.inv = true; sym.ro = true; uniNames.push(d); }
      if (d.kind === 'const') { sym.ro = true; }
      if (d.kind === 'attribute') sym.ro = true;
      G0[d.n] = sym;
      decl.push(js + '=' + self.zero(d.t));
      if (d.init) {
        self.noHoist = true;
        var r = self.expr(d.init);
        self.noHoist = false;
        if (d.kind === 'const') sym.inv = r.inv;
        inits.push(js + '=' + self.cp(r) + ';');
      }
    });
    /* funcoes: assinaturas primeiro */
    var fdefs = [];
    Object.keys(info.funcs).forEach(function (n) {
      var list = info.funcs[n];
      list.forEach(function (fd, i) {
        var js = n === 'main' ? '$main' : '$' + n + (list.length > 1 ? '_' + i : '');
        var outScalars = [];
        fd.params.forEach(function (p, k) { if (p.q !== 'in' && (isScal(p.t) || isSamp(p.t))) outScalars.push(k); });
        var sig = { params: fd.params, ret: fd.ret, js: js, outScalars: outScalars, def: fd };
        (self.funcs[n] = self.funcs[n] || []).push(sig);
        fdefs.push(sig);
      });
    });
    var body = '';
    fdefs.forEach(function (sig) {
      var fd = sig.def;
      self.push();
      var pre = '';
      var outs = [];
      fd.params.forEach(function (p, k) {
        var js = '$' + p.n;
        var byRef = p.q !== 'in';
        self.decl(p.n, { t: p.t, js: js, byRef: byRef && !isScal(p.t) });
        if (p.q === 'in' && !isScal(p.t) && !isSamp(p.t) && writesTo(fd.body, p.n)) pre += ' ' + js + '=__cp(' + js + ');\n';
        if (p.q === 'out' && (isScal(p.t) || isSamp(p.t))) pre += ' ' + js + '=0;\n';
        if (p.q !== 'in' && (isScal(p.t) || isSamp(p.t))) outs.push(js);
      });
      self.curOut = outs;
      var b = self.stmts(fd.body.body, ' ');
      if (outs.length) b += ' return [undefined,' + outs.join(',') + '];\n';
      self.curOut = null;
      self.pop();
      body += 'function ' + sig.js + '(' + fd.params.map(function (p) { return '$' + p.n; }).join(',') + '){\n' + pre + b + '}\n';
    });
    var src = '"use strict";\nvar ' + decl.join(',\n ') + ';\n';
    if (this.nh) src += 'var ' + this.hoist.map(function (h) { return h.split('=')[0]; }).join(',') + ';\n';
    if (this.tmps.length) src += 'var ' + this.tmps.join(',') + ';\n';
    src += inits.join('\n') + '\n' + body;
    src += 'function __prep(){\n' + this.hoist.join('\n') + '\n}\n';
    /* acesso aos uniforms */
    src += 'function __getU(n){switch(n){' + uniNames.map(function (u) { return 'case ' + JSON.stringify(u.n) + ':return $' + u.n + ';'; }).join('') + '}}\n';
    src += 'function __setU(n,v){switch(n){' + uniNames.map(function (u) { return 'case ' + JSON.stringify(u.n) + ':$' + u.n + '=v;return;'; }).join('') + '}}\n';
    if (st === 'v') {
      /* run(a0..an): atributos -> main -> escreve posicao/pointsize/varyings em o[off..] */
      var an = attribs.map(function (a, i) { return 'a' + i; });
      src += 'function __run(' + an.concat(['o', 'off', 'vid', 'iid']).join(',') + '){\n';
      attribs.forEach(function (a, i) { src += ' $' + a.n + '=a' + i + ';\n'; });
      src += ' $gl_VertexID=vid;$gl_InstanceID=iid;\n $main();\n var p=$gl_Position;o[off]=p[0];o[off+1]=p[1];o[off+2]=p[2];o[off+3]=p[3];o[off+4]=$gl_PointSize;\n';
      vary.forEach(function (v) { src += ' ' + self.writeV('$' + v.n, v.t, 'o', 'off+' + v.off) + '\n'; });
      src += '}\n';
    } else {
      /* run(i, off, fx, fy, fz, fw) le varyings, executa main e devolve a cor (array) */
      src += 'function __run(o,off,fx,fy,fz,fw,ff){\n';
      vary.forEach(function (v) { if (G0[v.n]) src += ' ' + self.readV('$' + v.n, v.t, 'o', 'off+' + v.off) + '\n'; });
      src += ' var fc=$gl_FragCoord;fc[0]=fx;fc[1]=fy;fc[2]=fz;fc[3]=fw;$gl_FrontFacing=ff;\n';
      var outVar = info.outs.length ? '$' + (info.outs.filter(function (o) { return !o.q.location || +o.q.location === 0; })[0] || info.outs[0]).n : info.usesFragData ? '$gl_FragData[0]' : '$gl_FragColor';
      src += ' __D.d=0;\n $main();\n return ' + outVar + ';\n}\n';
    }
    src += 'return {prep:__prep,getU:__getU,setU:__setU,run:__run};\n';
    return src;
  };
  Gp.writeV = function (js, t, o, off) {
    if (isScal(t)) return o + '[' + off + ']=+' + js + ';';
    var n = ncomp(t);
    if (n) { var p = []; for (var i = 0; i < n; i++) p.push(o + '[' + off + '+' + i + ']=' + js + '[' + i + '];'); return p.join(''); }
    if (isArrT(t)) { var et = elemT(t), ec = ncomp(et) || 1, an = arrN(t), q = []; for (var k = 0; k < an; k++) q.push(this.writeV(js + '[' + k + ']', et, o, off + '+' + (k * ec))); return q.join(''); }
    return '';
  };
  Gp.readV = function (js, t, o, off) {
    if (isScal(t)) return js + '=' + o + '[' + off + '];';
    var n = ncomp(t);
    if (n) { var p = []; for (var i = 0; i < n; i++) p.push(o + '[' + off + '+' + i + ']'); return js + '=[' + p.join(',') + '];'; }
    if (isArrT(t)) { var et = elemT(t), ec = ncomp(et) || 1, an = arrN(t), q = []; for (var k = 0; k < an; k++) q.push(this.readV(js + '[' + k + ']', et, o, off + '+' + (k * ec))); return q.join(''); }
    return '';
  };

  /* ======================= runtime das funcoes ======================= */
  var RT = (function () {
    function isN(x) { return typeof x !== 'object'; }
    function op2(f) {
      return function (a, b) {
        var o, i, n;
        if (isN(a)) { if (isN(b)) return f(a, b); n = b.length; o = new Array(n); for (i = 0; i < n; i++) o[i] = f(a, b[i]); return o; }
        n = a.length; o = new Array(n);
        if (isN(b)) for (i = 0; i < n; i++) o[i] = f(a[i], b);
        else for (i = 0; i < n; i++) o[i] = f(a[i], b[i]);
        return o;
      };
    }
    var rt = {};
    rt.__add = function (a, b) { var o, i, n; if (isN(a)) { if (isN(b)) return a + b; n = b.length; o = new Array(n); for (i = 0; i < n; i++) o[i] = a + b[i]; return o; } n = a.length; o = new Array(n); if (isN(b)) for (i = 0; i < n; i++) o[i] = a[i] + b; else for (i = 0; i < n; i++) o[i] = a[i] + b[i]; return o; };
    rt.__sub = function (a, b) { var o, i, n; if (isN(a)) { if (isN(b)) return a - b; n = b.length; o = new Array(n); for (i = 0; i < n; i++) o[i] = a - b[i]; return o; } n = a.length; o = new Array(n); if (isN(b)) for (i = 0; i < n; i++) o[i] = a[i] - b; else for (i = 0; i < n; i++) o[i] = a[i] - b[i]; return o; };
    rt.__mul = function (a, b) { var o, i, n; if (isN(a)) { if (isN(b)) return a * b; n = b.length; o = new Array(n); for (i = 0; i < n; i++) o[i] = a * b[i]; return o; } n = a.length; o = new Array(n); if (isN(b)) for (i = 0; i < n; i++) o[i] = a[i] * b; else for (i = 0; i < n; i++) o[i] = a[i] * b[i]; return o; };
    rt.__div = function (a, b) { var o, i, n; if (isN(a)) { if (isN(b)) return a / b; n = b.length; o = new Array(n); for (i = 0; i < n; i++) o[i] = a / b[i]; return o; } n = a.length; o = new Array(n); if (isN(b)) for (i = 0; i < n; i++) o[i] = a[i] / b; else for (i = 0; i < n; i++) o[i] = a[i] / b[i]; return o; };
    rt.__fmod = function (a, b) { return a - b * Math.floor(a / b); };
    rt.__mod = op2(rt.__fmod);
    rt.__bit = function (a, b, op) { return op2(function (x, y) { switch (op) { case '<<': return x << y; case '>>': return x >> y; case '&': return x & y; case '|': return x | y; } return x ^ y; })(a, b); };
    rt.__neg = function (a) { var n = a.length, o = new Array(n); for (var i = 0; i < n; i++) o[i] = -a[i]; return o; };
    rt.__map = function (a, f) { var n = a.length, o = new Array(n); for (var i = 0; i < n; i++) o[i] = f(a[i]); return o; };
    rt.__map2 = function (a, b, f) { return op2(f)(a, b); };
    rt.__map3 = function (a, b, c, f) {
      var n = !isN(a) ? a.length : !isN(b) ? b.length : c.length, o = new Array(n);
      for (var i = 0; i < n; i++) o[i] = f(isN(a) ? a : a[i], isN(b) ? b : b[i], isN(c) ? c : c[i]);
      return o;
    };
    rt.__exp2 = function (x) { return Math.pow(2, x); };
    rt.__isqrt = function (x) { return 1 / Math.sqrt(x); };
    rt.__fract = function (x) { return x - Math.floor(x); };
    rt.__rad = function (x) { return x * 0.017453292519943295; };
    rt.__deg = function (x) { return x * 57.29577951308232; };
    rt.__isinf = function (x) { return x === Infinity || x === -Infinity; };
    rt.__step = function (e, x) { return x < e ? 0 : 1; };
    rt.__clamp = function (x, a, b) { return x < a ? a : x > b ? b : x; };
    rt.__smooth = function (e0, e1, x) { var t = (x - e0) / (e1 - e0); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
    rt.__mix = function (a, b, t) { return a + (b - a) * t; };
    rt.__sel = function (a, b, t) { return t ? b : a; };
    rt.__not = function (x) { return !x; };
    rt.__cmp = { lessThan: function (a, b) { return a < b; }, lessThanEqual: function (a, b) { return a <= b; }, greaterThan: function (a, b) { return a > b; }, greaterThanEqual: function (a, b) { return a >= b; }, equal: function (a, b) { return a === b; }, notEqual: function (a, b) { return a !== b; } };
    rt.__any = function (v) { for (var i = 0; i < v.length; i++) if (v[i]) return true; return false; };
    rt.__all = function (v) { for (var i = 0; i < v.length; i++) if (!v[i]) return false; return true; };
    rt.__dot = function (a, b) { var s = 0; for (var i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
    rt.__len = function (a) { var s = 0; for (var i = 0; i < a.length; i++) s += a[i] * a[i]; return Math.sqrt(s); };
    rt.__norm = function (a) { var s = 0, i, n = a.length; for (i = 0; i < n; i++) s += a[i] * a[i]; s = s > 0 ? 1 / Math.sqrt(s) : 0; var o = new Array(n); for (i = 0; i < n; i++) o[i] = a[i] * s; return o; };
    rt.__cross = function (a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; };
    rt.__reflect = function (I, N) { var d = 2 * rt.__dot(N, I); return rt.__sub(I, rt.__mul(N, d)); };
    rt.__refract = function (I, N, eta) { var d = rt.__dot(N, I), k = 1 - eta * eta * (1 - d * d); if (k < 0) return rt.__mul(I, 0); return rt.__sub(rt.__mul(I, eta), rt.__mul(N, eta * d + Math.sqrt(k))); };
    rt.__faceforward = function (N, I, Nr) { return rt.__dot(Nr, I) < 0 ? N.slice() : rt.__neg(N); };
    rt.__splat = function (x, n) { var o = new Array(n); for (var i = 0; i < n; i++) o[i] = x; return o; };
    rt.__fill = function (n, v) { var o = new Array(n); for (var i = 0; i < n; i++) o[i] = v; return o; };
    rt.__arr = function (n, f) { var o = new Array(n); for (var i = 0; i < n; i++) o[i] = f(); return o; };
    rt.__ctor = function (n, args) {
      var o = [];
      if (args.length === 1 && isN(args[0])) { for (var j = 0; j < n; j++) o.push(+args[0]); return o; }
      for (var i = 0; i < args.length && o.length < n; i++) { var a = args[i]; if (isN(a)) o.push(+a); else for (var k = 0; k < a.length && o.length < n; k++) o.push(+a[k]); }
      while (o.length < n) o.push(0);
      return o;
    };
    rt.__mdiag = function (s, C, R) { var o = new Array(C * R); for (var c = 0; c < C; c++) for (var r = 0; r < R; r++) o[c * R + r] = c === r ? s : 0; return o; };
    rt.__mresize = function (m, C0, R0, C, R) { var o = new Array(C * R); for (var c = 0; c < C; c++) for (var r = 0; r < R; r++) o[c * R + r] = (c < C0 && r < R0) ? m[c * R0 + r] : (c === r ? 1 : 0); return o; };
    rt.__col = function (m, i, R) { return m.slice(i * R, i * R + R); };
    rt.__setcol = function (m, i, v, R) { for (var r = 0; r < R; r++) m[i * R + r] = v[r]; return v; };
    rt.__sw = function (v, idx) { var o = new Array(idx.length); for (var i = 0; i < idx.length; i++) o[i] = v[idx[i]]; return o; };
    rt.__sws = function (v, idx, r) { for (var i = 0; i < idx.length; i++) v[idx[i]] = isN(r) ? r : r[i]; return r; };
    rt.__cp = function cp(v) {
      if (isN(v) || v === null) return v;
      if (Array.isArray(v)) { var n = v.length, o = new Array(n); for (var i = 0; i < n; i++) o[i] = isN(v[i]) ? v[i] : cp(v[i]); return o; }
      var r = {}; for (var k in v) r[k] = cp(v[k]); return r;
    };
    rt.__set = function (d, s) { if (Array.isArray(d)) { for (var i = 0; i < s.length; i++) d[i] = rt.__cp(s[i]); } else for (var k in s) d[k] = rt.__cp(s[k]); return d; };
    rt.__eq = function eq(a, b) { if (isN(a) || isN(b)) return a == b; if (Array.isArray(a)) { for (var i = 0; i < a.length; i++) if (!eq(a[i], b[i])) return false; return true; } for (var k in a) if (!eq(a[k], b[k])) return false; return true; };
    rt.__mv4 = function (m, v) {
      var x = v[0], y = v[1], z = v[2], w = v[3];
      return [m[0] * x + m[4] * y + m[8] * z + m[12] * w, m[1] * x + m[5] * y + m[9] * z + m[13] * w, m[2] * x + m[6] * y + m[10] * z + m[14] * w, m[3] * x + m[7] * y + m[11] * z + m[15] * w];
    };
    rt.__mv = function (m, v, C, R) { var o = new Array(R); for (var r = 0; r < R; r++) { var s = 0; for (var c = 0; c < C; c++) s += m[c * R + r] * v[c]; o[r] = s; } return o; };
    rt.__vm = function (v, m, C, R) { var o = new Array(C); for (var c = 0; c < C; c++) { var s = 0; for (var r = 0; r < R; r++) s += v[r] * m[c * R + r]; o[c] = s; } return o; };
    rt.__mm = function (a, b, Ca, Ra, Cb) { var o = new Array(Cb * Ra); for (var c = 0; c < Cb; c++) for (var r = 0; r < Ra; r++) { var s = 0; for (var k = 0; k < Ca; k++) s += a[k * Ra + r] * b[c * Ca + k]; o[c * Ra + r] = s; } return o; };
    rt.__outer = function (c, r) { var C = r.length, R = c.length, o = new Array(C * R); for (var j = 0; j < C; j++) for (var i = 0; i < R; i++) o[j * R + i] = c[i] * r[j]; return o; };
    rt.__transpose = function (m, C, R) { var o = new Array(C * R); for (var c = 0; c < C; c++) for (var r = 0; r < R; r++) o[r * C + c] = m[c * R + r]; return o; };
    rt.__det = function (m, n) {
      if (n === 2) return m[0] * m[3] - m[2] * m[1];
      if (n === 3) return m[0] * (m[4] * m[8] - m[7] * m[5]) - m[3] * (m[1] * m[8] - m[7] * m[2]) + m[6] * (m[1] * m[5] - m[4] * m[2]);
      var inv = rt.__inverse(m, 4, true); return inv;
    };
    rt.__inverse = function (m, n, detOnly) {
      var a = m.slice(), o = rt.__mdiag(1, n, n), det = 1;
      for (var c = 0; c < n; c++) {
        var p = c; for (var r = c + 1; r < n; r++) if (Math.abs(a[c * n + r]) > Math.abs(a[c * n + p])) p = r;
        var pv = a[c * n + p]; if (pv === 0) return detOnly ? 0 : o;
        if (p !== c) { det = -det; for (var k = 0; k < n; k++) { var t = a[k * n + c]; a[k * n + c] = a[k * n + p]; a[k * n + p] = t; t = o[k * n + c]; o[k * n + c] = o[k * n + p]; o[k * n + p] = t; } }
        det *= pv;
        for (var k2 = 0; k2 < n; k2++) { a[k2 * n + c] /= pv; o[k2 * n + c] /= pv; }
        for (var r2 = 0; r2 < n; r2++) if (r2 !== c) { var f = a[c * n + r2]; if (f) for (var k3 = 0; k3 < n; k3++) { a[k3 * n + r2] -= f * a[k3 * n + c]; o[k3 * n + r2] -= f * o[k3 * n + c]; } }
      }
      return detOnly ? det : o;
    };
    /* texturas (fragment por vertice): registra a primeira amostra */
    var T = rt.__T = { u: -1, s: 0, t: 0, size: null };
    rt.__D = { d: 0 };
    /* T.zero: segunda passada (textura = 0) para saber se a cor depende mesmo da textura */
    rt.__tex = function (unit, uv) { if (T.zero) return [0, 0, 0, 0]; if (T.u < 0) { T.u = unit; T.s = uv[0]; T.t = uv[1]; } return [1, 1, 1, 1]; };
    rt.__texV = function () { return [0, 0, 0, 1]; };
    rt.__proj3 = function (v) { return [v[0] / v[2], v[1] / v[2]]; };
    rt.__proj4 = function (v) { return [v[0] / v[3], v[1] / v[3]]; };
    rt.__texSize = function (unit) { var s = T.size ? T.size(unit) : null; return s || [1, 1]; };
    rt.__fetchUV = function (unit, c) { var s = rt.__texSize(unit); return [(c[0] + 0.5) / s[0], (c[1] + 0.5) / s[1]]; };
    return rt;
  })();
  var RT_NAMES = Object.keys(RT);
  var RT_VALS = RT_NAMES.map(function (k) { return RT[k]; });

  /* compila (fase 1: so analisa - para compileShader informar erros) */
  function compile(src, stage) {
    return parseShader(src, stage);
  }
  /* liga VS + FS: gera os modulos JS. Devolve {vs, fs, attribs, uniforms, vary, stride} */
  function link(vsInfo, fsInfo, bound) {
    /* atributos usados */
    var attribs = vsInfo.attributes.map(function (a) { return { n: a.n, t: a.t, loc: a.q.location !== undefined ? +a.q.location : (bound && bound[a.n] !== undefined ? bound[a.n] : -1) }; });
    var used = {}; attribs.forEach(function (a) { if (a.loc >= 0) used[a.loc] = 1; });
    var nextLoc = 0;
    attribs.forEach(function (a) { if (a.loc < 0) { while (used[nextLoc]) nextLoc++; a.loc = nextLoc; used[nextLoc] = 1; } });
    /* varyings: os que o FS le e o VS escreve */
    var vsV = {}; vsInfo.varyings.forEach(function (v) { vsV[v.n] = v; });
    var vary = [], off = 5;
    fsInfo.varyings.forEach(function (v) {
      if (!vsV[v.n]) return;
      var t = v.t, nc = isArrT(t) ? arrN(t) * (ncomp(elemT(t)) || 1) : ncomp(t);
      if (!nc) return;
      vary.push({ n: v.n, t: t, off: off, nc: nc }); off += nc;
    });
    var gv = new Gen(vsInfo), gf = new Gen(fsInfo);
    var vsSrc = gv.module(vary, attribs), fsSrc = gf.module(vary, null);
    var mk = function (src, name) {
      try { return Function.apply(null, RT_NAMES.concat([src])).apply(null, RT_VALS); }
      catch (e) { throw new Error('erro interno ao gerar ' + name + ': ' + e.message); }
    };
    /* uniforms (uniao dos dois) */
    var uni = {}, ulist = [];
    vsInfo.uniforms.concat(fsInfo.uniforms).forEach(function (u) { if (!uni[u.n]) { uni[u.n] = u; ulist.push(u); } });
    return {
      vs: mk(vsSrc, 'vertex shader'), fs: mk(fsSrc, 'fragment shader'), vsSrc: vsSrc, fsSrc: fsSrc,
      attribs: attribs, uniforms: ulist, vsU: vsInfo.uniforms.map(function (u) { return u.n; }), fsU: fsInfo.uniforms.map(function (u) { return u.n; }),
      vary: vary, stride: off, structs: Object.assign({}, vsInfo.structs, fsInfo.structs), fsInfo: fsInfo, vsInfo: vsInfo
    };
  }
  return { compile: compile, link: link, RT: RT, isArrT: isArrT, elemT: elemT, arrN: arrN, matCR: matCR, ncomp: ncomp, isScal: isScal, isSamp: isSamp, vdim: vdim, compT: compT };
})();
