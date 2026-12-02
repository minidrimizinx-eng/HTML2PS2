/* 36_svm.js - compila GLSL (AST do 34_glsl.js) para bytecode escalar executado em C pelo runtime.
 * O shader inteiro vira codigo em linha reta: vetores/matrizes/structs sao achatados em registradores,
 * if vira predicacao (selecao), lacos com limite constante sao desenrolados, funcoes sao expandidas em linha
 * e calculos que dependem so de uniforms vao para a secao "prep" (uma vez por desenho).
 * Se o shader usa algo fora deste subconjunto, compile() devolve null e o caminho em JS e usado.
 */
var __SVM = (function () {
  var GL = __GLSL;
  var isArrT = GL.isArrT, elemT = GL.elemT, arrN = GL.arrN, matCR = GL.matCR, ncomp = GL.ncomp, isScal = GL.isScal, isSamp = GL.isSamp, vdim = GL.vdim, compT = GL.compT;
  var OPS = 'MOV ADD SUB MUL DIV NEG MIN MAX ABS FLR CEIL FRAC SQRT RSQ SIN COS TAN ASIN ACOS ATAN ATN2 POW EXP LOG EXP2 LOG2 SIGN MOD IMOD STEP LT LE GT GE EQ NE AND OR NOT SEL TRUNC ROUND TEX TEXV DISC LDX STX SINH COSH TANH TPRED MAD'.split(' ');
  var O = {}; OPS.forEach(function (n, i) { O[n] = i; });
  var MAXCODE = 24000, MAXREG = 30000;

  function Unsup(m) { this.message = m; }
  function unsup(m) { throw new Unsup(m); }
  function isVec(t) { return /^[biu]?vec[234]$/.test(t); }
  function isMat(t) { return !!matCR(t); }
  function vecOf(ct, n) { if (n === 1) return ct === 'uint' ? 'uint' : ct; var p = ct === 'int' ? 'i' : ct === 'bool' ? 'b' : ct === 'uint' ? 'u' : ''; return p + 'vec' + n; }
  function matName(C, R) { return C === R ? 'mat' + C : 'mat' + C + 'x' + R; }
  function isIntT(t) { var c = compT(t); return c === 'int' || c === 'uint'; }
  function isBoolT(t) { return compT(t) === 'bool'; }

  /* avaliacao em tempo de compilacao (mesma semantica do C) */
  function fold(op, a, b, c) {
    switch (op) {
      case O.MOV: return a; case O.ADD: return a + b; case O.SUB: return a - b; case O.MUL: return a * b; case O.DIV: return a / b;
      case O.NEG: return -a; case O.MIN: return Math.min(a, b); case O.MAX: return Math.max(a, b); case O.ABS: return Math.abs(a);
      case O.FLR: return Math.floor(a); case O.CEIL: return Math.ceil(a); case O.FRAC: return a - Math.floor(a);
      case O.SQRT: return Math.sqrt(a); case O.RSQ: return a > 0 ? 1 / Math.sqrt(a) : 0;
      case O.SIN: return Math.sin(a); case O.COS: return Math.cos(a); case O.TAN: return Math.tan(a);
      case O.ASIN: return Math.asin(a); case O.ACOS: return Math.acos(a); case O.ATAN: return Math.atan(a); case O.ATN2: return Math.atan2(a, b);
      case O.POW: return Math.pow(a, b); case O.EXP: return Math.exp(a); case O.LOG: return Math.log(a); case O.EXP2: return Math.pow(2, a); case O.LOG2: return Math.log2(a);
      case O.SIGN: return a > 0 ? 1 : a < 0 ? -1 : 0; case O.MOD: return a - b * Math.floor(a / b); case O.IMOD: return a % b;
      case O.STEP: return b < a ? 0 : 1;
      case O.LT: return a < b ? 1 : 0; case O.LE: return a <= b ? 1 : 0; case O.GT: return a > b ? 1 : 0; case O.GE: return a >= b ? 1 : 0;
      case O.EQ: return a === b ? 1 : 0; case O.NE: return a !== b ? 1 : 0;
      case O.AND: return a && b ? 1 : 0; case O.OR: return a || b ? 1 : 0; case O.NOT: return a ? 0 : 1;
      case O.SEL: return a ? b : c; case O.TRUNC: return Math.trunc(a); case O.ROUND: return Math.round(a);
      case O.SINH: return Math.sinh(a); case O.COSH: return Math.cosh(a); case O.TANH: return Math.tanh(a);
    }
    return undefined;
  }
  var PURE_FOLD = {}; OPS.forEach(function (n, i) { if (['TEX', 'TEXV', 'DISC', 'LDX', 'STX', 'TPRED', 'MAD'].indexOf(n) < 0) PURE_FOLD[i] = 1; });

  function C(L, structs) {
    this.L = L; this.structs = structs;
    this.nreg = 0; this.init = []; this.kreg = Object.create(null);
    this.kval = [];   /* valor conhecido do registrador no ponto atual (constante) */
    this.inv = [];    /* registrador invariante (so depende de uniforms/constantes) */
    this.temp = [];   /* registrador temporario (SSA: escrito uma vez) */
    this.prep = []; this.code = null;
    this.pred = -1; this.ret = -1; this.brk = -1; this.cont = -1;
    this.cache = Object.create(null); this.dep = [];
    this.ro = [];     /* registradores somente leitura (uniform, atributo, embutidos) */
    this.scopes = [];
    this.inFS = false;
  }
  var P = C.prototype;
  P.alloc = function (n) { var r = this.nreg; this.nreg += n; if (this.nreg > MAXREG) unsup('registradores demais'); for (var i = 0; i < n; i++) this.init.push(0); return r; };
  P.k = function (v) {
    v = +v; if (v !== v) v = 0;
    var key = Object.is(v, -0) ? '-0' : String(v);
    var r = this.kreg[key];
    if (r === undefined) { r = this.alloc(1); this.init[r] = v; this.kval[r] = v; this.inv[r] = true; this.kreg[key] = r; this.isK = this.isK || []; this.isK[r] = true; }
    return r;
  };
  P.known = function (r) { return this.kval[r]; };
  P.out = function (ins, inv) {
    var list = inv ? this.prep : this.code;
    list.push(ins[0], ins[1], ins[2] | 0, ins[3] | 0, ins[4] | 0);
    if (this.prep.length + this.vsLen + this.code.length > MAXCODE * 5) unsup('shader grande demais');
  };
  /* emite uma operacao pura para um temporario novo, com dobra de constantes e hoisting */
  P.op = function (op, a, b, c) {
    var ka = this.kval[a], kb = b === undefined ? 0 : this.kval[b], kc = c === undefined ? 0 : this.kval[c];
    if (PURE_FOLD[op] && ka !== undefined && kb !== undefined && kc !== undefined) {
      var v = fold(op, ka, kb, kc); if (typeof v === 'number' && isFinite(v)) return this.k(v);
    }
    /* simplificacoes */
    if (op === O.MUL) { if (ka === 1) return b; if (kb === 1) return a; if (ka === 0 || kb === 0) return this.k(0); }
    if (op === O.ADD) { if (ka === 0) return b; if (kb === 0) return a; }
    if (op === O.SUB && kb === 0) return a;
    if (op === O.DIV && kb === 1) return a;
    if (op === O.SEL) { if (ka !== undefined) return ka ? b : c; if (b === c) return b; }
    if (op === O.AND) { if (ka !== undefined) return ka ? (kb !== undefined ? this.k(kb ? 1 : 0) : b) : this.k(0); if (kb !== undefined) return kb ? a : this.k(0); }
    if (op === O.OR) { if (ka !== undefined) return ka ? this.k(1) : b; if (kb !== undefined) return kb ? this.k(1) : a; }
    if (op === O.MOV) return a;
    var key = op + ',' + a + ',' + b + ',' + c;
    var hit = this.cache[key];
    if (hit !== undefined) return hit;
    var self0 = this;
    [a, b, c].forEach(function (r) { if (r !== undefined && !self0.stable(r)) (self0.dep[r] = self0.dep[r] || []).push(key); });
    var inv = this.inv[a] && (b === undefined || this.inv[b]) && (c === undefined || this.inv[c]);
    var d = this.alloc(1); this.temp[d] = true; if (inv) this.inv[d] = true;
    this.out([op, d, a, b, c], inv);
    this.cache[key] = d;
    return d;
  };
  /* escrita num registrador de variavel (respeita predicacao) */
  P.write = function (d, s, sym) {
    var e = this.effPred(sym);
    if (e === -2) return;              /* faixa morta */
    if (e === -1) {
      if (d === s) return;
      this.out([O.MOV, d, s, 0, 0], false);
      if (this.kval[s] !== undefined) this.kval[d] = this.kval[s]; else delete this.kval[d];
    } else {
      this.out([O.SEL, d, e, s, d], false);
      delete this.kval[d];
    }
    this.invalidate(d);
  };
  P.stable = function (r) { return !!(this.temp[r] || this.inv[r] || this.ro[r]); };
  P.invalidate = function (d) {
    var l = this.dep[d]; if (!l) return;
    for (var i = 0; i < l.length; i++) delete this.cache[l[i]];
    this.dep[d] = null;
  };
  P.canAlias = function (regs) { for (var i = 0; i < regs.length; i++) if (!this.stable(regs[i])) return false; return true; };
  /* predicado efetivo para escrever em sym: -1 = sempre, -2 = nunca, senao registrador */
  P.effPred = function (sym) {
    var kill = -1, self = this;
    [this.ret, this.brk, this.cont].forEach(function (m) { if (m >= 0) kill = kill < 0 ? m : self.op(O.OR, kill, m); });
    var pr = this.pred;
    if (sym && sym.pred === pr && sym.ret === this.ret && sym.brk === this.brk && sym.cont === this.cont) return -1;
    var e = pr;
    if (kill >= 0) { var nk = this.op(O.NOT, kill); e = e < 0 ? nk : this.op(O.AND, e, nk); }
    if (e >= 0 && this.kval[e] !== undefined) return this.kval[e] ? -1 : -2;
    return e;
  };

  /* ---------------- tipos ---------------- */
  P.size = function (t) {
    if (isArrT(t)) return arrN(t) * this.size(elemT(t));
    var fs = this.structs[t];
    if (fs) { var s = 0, self = this; fs.forEach(function (f) { s += self.size(f.t); }); return s; }
    if (isSamp(t)) return 1;
    var n = ncomp(t); if (!n) unsup('tipo ' + t);
    return n;
  };
  function V(t, r) { return { t: t, r: r }; }
  P.zeroV = function (t) { var n = this.size(t), r = [], z = this.k(0); for (var i = 0; i < n; i++) r.push(z); return V(t, r); };
  P.scal = function (v) { if (v.r.length !== 1) unsup('esperado escalar'); return v.r[0]; };

  /* ---------------- escopos ---------------- */
  P.push = function () { this.scopes.push(Object.create(null)); };
  P.pop = function () { this.scopes.pop(); };
  P.lookup = function (n) { for (var i = this.scopes.length - 1; i >= 0; i--) { var s = this.scopes[i][n]; if (s) return s; } return null; };
  P.declVar = function (n, t, regs) {
    var sym = { n: n, t: t, r: regs, pred: this.pred, ret: this.ret, brk: this.brk, cont: this.cont };
    this.scopes[this.scopes.length - 1][n] = sym;
    return sym;
  };
  P.newVar = function (n, t) { var sz = this.size(t), b = this.alloc(sz), r = []; for (var i = 0; i < sz; i++) r.push(b + i); return this.declVar(n, t, r); };

  /* ---------------- expressoes ---------------- */
  P.ex = function (e) {
    var self = this;
    switch (e.k) {
      case 'num': {
        var isF = e.f || /[.eE]/.test(e.v) && !/^0[xX]/.test(e.v);
        var v = /^0[xX]/.test(e.v) ? parseInt(e.v, 16) : parseFloat(e.v);
        return V(isF ? 'float' : (/[uU]$/.test(e.v) ? 'uint' : 'int'), [this.k(v)]);
      }
      case 'bool': return V('bool', [this.k(e.v ? 1 : 0)]);
      case 'id': {
        var s = this.lookup(e.n);
        if (!s) unsup('identificador ' + e.n);
        if (s.alias) return s.alias;
        return V(s.t, s.r.slice());
      }
      case 'seq': this.ex(e.l); return this.ex(e.r);
      case 'cond': {
        var c = this.scal(this.ex(e.c));
        if (this.kval[c] !== undefined) return this.ex(this.kval[c] ? e.t : e.f);
        if (hasSide(e.t, this.funcs) || hasSide(e.f, this.funcs)) unsup('?: com efeitos');
        var op0 = this.pred;
        this.pred = op0 < 0 ? c : this.op(O.AND, op0, c);
        var a = this.ex(e.t);
        var nc0 = this.op(O.NOT, c);
        this.pred = op0 < 0 ? nc0 : this.op(O.AND, op0, nc0);
        var b = this.ex(e.f);
        this.pred = op0;
        return V(a.t, a.r.map(function (r, i) { return self.op(O.SEL, c, r, b.r[i]); }));
      }
      case 'un': {
        var o = this.ex(e.e);
        if (e.op === '+') return o;
        if (e.op === '-') return V(o.t, o.r.map(function (r) { return self.op(O.NEG, r); }));
        if (e.op === '!') return V('bool', [this.op(O.NOT, this.scal(o))]);
        unsup('operador ' + e.op);
      }
      case 'bin': return this.binary(e);
      case 'asg': return this.assign(e);
      case 'pre': case 'post': {
        var lv = this.lval(e.e), old = this.readLv(lv), one = this.k(1);
        var nv = V(old.t, old.r.map(function (r) { return self.op(e.op === '++' ? O.ADD : O.SUB, r, one); }));
        this.writeLv(lv, nv);
        return e.k === 'pre' ? nv : old;
      }
      case 'mem': return this.member(e);
      case 'idx': return this.index(e);
      case 'len': { var lo = this.ex(e.o); return V('int', [this.k(isArrT(lo.t) ? arrN(lo.t) : isMat(lo.t) ? matCR(lo.t)[0] : vdim(lo.t))]); }
      case 'call': return this.call(e);
    }
    unsup('expressao ' + e.k);
  };
  function hasSide(e, funcs) {
    if (!e || typeof e !== 'object') return false;
    if (e.k === 'asg' || e.k === 'pre' || e.k === 'post') return true;
    if (e.k === 'call' && !e.ctor && funcs && funcs[e.f]) return true;   /* funcao do usuario: conservador */
    for (var k in e) if (k !== 'k' && e[k] && typeof e[k] === 'object') { if (Array.isArray(e[k])) { for (var i = 0; i < e[k].length; i++) if (hasSide(e[k][i], funcs)) return true; } else if (hasSide(e[k], funcs)) return true; }
    return false;
  }
  P.member = function (e) {
    var o = this.ex(e.o);
    var fs = this.structs[o.t];
    if (fs) {
      var off = 0;
      for (var i = 0; i < fs.length; i++) { var sz = this.size(fs[i].t); if (fs[i].n === e.f) return V(fs[i].t, o.r.slice(off, off + sz)); off += sz; }
      unsup('campo ' + e.f);
    }
    var idx = swIdx(e.f); if (!idx) unsup('membro ' + e.f);
    var ct = compT(o.t) || o.t;
    if (isScal(o.t)) return V(vecOf(o.t, idx.length), idx.map(function () { return o.r[0]; }));
    return V(vecOf(ct, idx.length), idx.map(function (k) { if (k >= o.r.length) unsup('swizzle'); return o.r[k]; }));
  };
  var SWZ = { x: 0, y: 1, z: 2, w: 3, r: 0, g: 1, b: 2, a: 3, s: 0, t: 1, p: 2, q: 3 };
  function swIdx(f) { var o = []; for (var i = 0; i < f.length; i++) { var v = SWZ[f.charAt(i)]; if (v === undefined) return null; o.push(v); } return o; }
  /* layout de indexacao: elemento, tamanho do elemento, quantidade */
  P.idxInfo = function (t) {
    if (isArrT(t)) return { et: elemT(t), st: this.size(elemT(t)), n: arrN(t) };
    var cr = matCR(t); if (cr) return { et: vecOf('float', cr[1]), st: cr[1], n: cr[0] };
    if (isVec(t)) return { et: compT(t), st: 1, n: vdim(t) };
    unsup('indice em ' + t);
  };
  P.index = function (e) {
    var o = this.ex(e.o), ii = this.scal(this.ex(e.i)), inf = this.idxInfo(o.t);
    var kv = this.kval[ii];
    if (kv !== undefined) {
      var k = Math.max(0, Math.min(inf.n - 1, kv | 0));
      return V(inf.et, o.r.slice(k * inf.st, (k + 1) * inf.st));
    }
    /* indice dinamico: os registradores do objeto precisam ser contiguos */
    var base = o.r[0];
    for (var j = 1; j < o.r.length; j++) if (o.r[j] !== base + j) unsup('indice dinamico em valor nao contiguo');
    var out = [], self = this, packed = inf.n * 65536 + inf.st;
    for (var c = 0; c < inf.st; c++) {
      var d = this.alloc(1); this.temp[d] = true;
      var inv = this.inv[base] && this.inv[ii] && o.r.every(function (r) { return self.inv[r]; });
      if (inv) this.inv[d] = true;
      this.out([O.LDX, d, base + c, ii, packed], inv);
      out.push(d);
    }
    return V(inf.et, out);
  };

  P.binary = function (e) {
    var op = e.op, self = this;
    var a = this.ex(e.l), b = this.ex(e.r);
    if (op === '&&' || op === '||') return V('bool', [this.op(op === '&&' ? O.AND : O.OR, this.scal(a), this.scal(b))]);
    if (op === '^^') return V('bool', [this.op(O.NE, this.op(O.NE, this.scal(a), this.k(0)), this.op(O.NE, this.scal(b), this.k(0)))]);
    if (op === '<' || op === '>' || op === '<=' || op === '>=') return V('bool', [this.op({ '<': O.LT, '>': O.GT, '<=': O.LE, '>=': O.GE }[op], this.scal(a), this.scal(b))]);
    if (op === '==' || op === '!=') {
      if (a.r.length !== b.r.length) unsup('== tipos');
      var acc = -1;
      for (var i = 0; i < a.r.length; i++) { var q = this.op(O.EQ, a.r[i], b.r[i]); acc = acc < 0 ? q : this.op(O.AND, acc, q); }
      return V('bool', [op === '==' ? acc : this.op(O.NOT, acc)]);
    }
    if (op === '+' || op === '-' || op === '*' || op === '/' || op === '%') return this.arith(op, a, b);
    unsup('operador ' + op);
  };
  P.arith = function (op, a, b) {
    var self = this, ma = matCR(a.t), mb = matCR(b.t);
    if (op === '*' && ma && mb) {   /* mat * mat */
      var Ca = ma[0], Ra = ma[1], Cb = mb[0], out = [];
      for (var c = 0; c < Cb; c++) for (var r = 0; r < Ra; r++) {
        var s = -1;
        for (var k = 0; k < Ca; k++) { var t = this.op(O.MUL, a.r[k * Ra + r], b.r[c * Ca + k]); s = s < 0 ? t : this.op(O.ADD, s, t); }
        out.push(s);
      }
      return V(matName(Cb, Ra), out);
    }
    if (op === '*' && ma && isVec(b.t)) {   /* mat * vec */
      var o2 = [];
      for (var r2 = 0; r2 < ma[1]; r2++) { var s2 = -1; for (var c2 = 0; c2 < ma[0]; c2++) { var t2 = this.op(O.MUL, a.r[c2 * ma[1] + r2], b.r[c2]); s2 = s2 < 0 ? t2 : this.op(O.ADD, s2, t2); } o2.push(s2); }
      return V(vecOf('float', ma[1]), o2);
    }
    if (op === '*' && mb && isVec(a.t)) {   /* vec * mat */
      var o3 = [];
      for (var c3 = 0; c3 < mb[0]; c3++) { var s3 = -1; for (var r3 = 0; r3 < mb[1]; r3++) { var t3 = this.op(O.MUL, a.r[r3], b.r[c3 * mb[1] + r3]); s3 = s3 < 0 ? t3 : this.op(O.ADD, s3, t3); } o3.push(s3); }
      return V(vecOf('float', mb[0]), o3);
    }
    var sa = a.r.length === 1, sb = b.r.length === 1;
    var rt = sa ? b.t : a.t;
    if (!sa && !sb && a.r.length !== b.r.length) unsup('tamanhos diferentes');
    var n = Math.max(a.r.length, b.r.length), ints = isIntT(a.t) && isIntT(b.t);
    if (!ints && isIntT(rt)) rt = isScal(rt) ? 'float' : vecOf('float', vdim(rt));
    var OPC = { '+': O.ADD, '-': O.SUB, '*': O.MUL, '/': O.DIV, '%': O.IMOD }[op];
    var res = [];
    for (var i = 0; i < n; i++) {
      var x = sa ? a.r[0] : a.r[i], y = sb ? b.r[0] : b.r[i];
      var v = this.op(OPC, x, y);
      if (ints && op === '/') v = this.op(O.TRUNC, v);
      res.push(v);
    }
    return V(rt, res);
  };

  /* ---------------- lvalues ---------------- */
  P.lval = function (e) {
    if (e.k === 'id') {
      var s = this.lookup(e.n); if (!s) unsup('identificador ' + e.n);
      if (s.alias) unsup('escrita em alias');
      if (s.ro) unsup('escrita em ' + e.n);
      return { t: s.t, r: s.r.slice(), sym: s };
    }
    if (e.k === 'mem') {
      var o = this.lval(e.o), fs = this.structs[o.t];
      if (o.dyn) unsup('membro de indice dinamico');
      if (fs) {
        var off = 0;
        for (var i = 0; i < fs.length; i++) { var sz = this.size(fs[i].t); if (fs[i].n === e.f) return { t: fs[i].t, r: o.r.slice(off, off + sz), sym: o.sym }; off += sz; }
        unsup('campo ' + e.f);
      }
      var idx = swIdx(e.f); if (!idx) unsup('membro ' + e.f);
      return { t: vecOf(compT(o.t), idx.length), r: idx.map(function (k) { return o.r[k]; }), sym: o.sym };
    }
    if (e.k === 'idx') {
      var b = this.lval(e.o), ii = this.scal(this.ex(e.i)), inf = this.idxInfo(b.t);
      if (b.dyn) unsup('indice dinamico aninhado');
      var kv = this.kval[ii];
      if (kv !== undefined) { var k = Math.max(0, Math.min(inf.n - 1, kv | 0)); return { t: inf.et, r: b.r.slice(k * inf.st, (k + 1) * inf.st), sym: b.sym }; }
      for (var j = 1; j < b.r.length; j++) if (b.r[j] !== b.r[0] + j) unsup('indice dinamico nao contiguo');
      return { t: inf.et, dyn: { base: b.r[0], idx: ii, n: inf.n, st: inf.st, all: b.r }, sym: b.sym };
    }
    unsup('lvalue ' + e.k);
  };
  P.readLv = function (lv) {
    if (!lv.dyn) return V(lv.t, lv.r.slice());
    var d = lv.dyn, out = [], packed = d.n * 65536 + d.st;
    for (var c = 0; c < d.st; c++) { var t = this.alloc(1); this.temp[t] = true; this.out([O.LDX, t, d.base + c, d.idx, packed], false); out.push(t); }
    return V(lv.t, out);
  };
  P.writeLv = function (lv, v) {
    if (v.r.length !== (lv.dyn ? lv.dyn.st : lv.r.length)) {
      if (v.r.length === 1) { var n = lv.dyn ? lv.dyn.st : lv.r.length, rr = []; for (var q = 0; q < n; q++) rr.push(v.r[0]); v = V(lv.t, rr); }
      else unsup('atribuicao com tamanhos diferentes');
    }
    if (!lv.dyn) {
      /* copia primeiro (v pode ler registradores que vao ser escritos: a.xy = a.yx) */
      var src = v.r, self = this, over = src.some(function (r) { return lv.r.indexOf(r) >= 0; });
      if (over) src = src.map(function (r) { return lv.r.indexOf(r) >= 0 ? self.copyTmp(r) : r; });
      for (var i = 0; i < lv.r.length; i++) this.write(lv.r[i], src[i], lv.sym);
      return;
    }
    var d = lv.dyn, e = this.effPred(lv.sym), packed = d.n * 65536 + d.st;
    if (e === -2) return;
    for (var c = 0; c < d.st; c++) {
      var s = v.r[c];
      if (e >= 0) { var old = this.alloc(1); this.out([O.LDX, old, d.base + c, d.idx, packed], false); s = this.op(O.SEL, e, s, old); }
      this.out([O.STX, d.base + c, s, d.idx, packed], false);
    }
    var self2 = this; d.all.forEach(function (r) { delete self2.kval[r]; self2.invalidate(r); });
  };
  P.copyTmp = function (r) { var d = this.alloc(1); this.out([O.MOV, d, r, 0, 0], false); this.temp[d] = true; if (this.kval[r] !== undefined) this.kval[d] = this.kval[r]; return d; };
  P.assign = function (e) {
    var lv = this.lval(e.l), v;
    if (e.op === '=') v = this.ex(e.r);
    else {
      var cur = this.readLv(lv), r = this.ex(e.r), bop = e.op.slice(0, -1);
      if (bop !== '+' && bop !== '-' && bop !== '*' && bop !== '/' && bop !== '%') unsup('operador ' + e.op);
      v = this.arith(bop, cur, r);
    }
    v = this.convTo(v, lv.t);
    this.writeLv(lv, v);
    return v;
  };
  P.convTo = function (v, t) {
    if (isIntT(t) && !isIntT(v.t) && !isBoolT(v.t) && (isScal(t) || isVec(t))) { var self = this; return V(t, v.r.map(function (r) { return self.op(O.TRUNC, r); })); }
    return v;
  };

  /* ---------------- chamadas ---------------- */
  P.call = function (e) {
    var self = this;
    if (e.ctor) return this.ctor(e.f, e.args.map(function (a) { return self.ex(a); }));
    var user = this.funcs[e.f];
    if (user) return this.userCall(e, user);
    return this.builtin(e.f, e.args);
  };
  P.ctor = function (t, args) {
    var self = this;
    if (isArrT(t) || /\[\]$/.test(t)) { var all = []; args.forEach(function (a) { all = all.concat(a.r); }); var et = t.replace(/\[\d*\]$/, ''); return V(et + '[' + args.length + ']', all); }
    if (this.structs[t]) { var r0 = []; args.forEach(function (a) { r0 = r0.concat(a.r); }); return V(t, r0); }
    var conv = function (r, from) {
      var ct = compT(t) || t;
      if ((ct === 'int' || ct === 'uint') && !isIntT(from) && !isBoolT(from)) return self.op(O.TRUNC, r);
      if (ct === 'bool' && !isBoolT(from)) return self.op(O.NE, r, self.k(0));
      return r;
    };
    if (isScal(t)) return V(t, [conv(args[0].r[0], args[0].t)]);
    var cr = matCR(t);
    if (cr) {
      var C = cr[0], R = cr[1], out = [], z = this.k(0), one = this.k(1);
      if (args.length === 1 && args[0].r.length === 1) { for (var c = 0; c < C; c++) for (var r = 0; r < R; r++) out.push(c === r ? args[0].r[0] : z); return V(t, out); }
      if (args.length === 1 && isMat(args[0].t)) {
        var sc = matCR(args[0].t);
        for (var c1 = 0; c1 < C; c1++) for (var r1 = 0; r1 < R; r1++) out.push(c1 < sc[0] && r1 < sc[1] ? args[0].r[c1 * sc[1] + r1] : (c1 === r1 ? one : z));
        return V(t, out);
      }
      var flat = []; args.forEach(function (a) { flat = flat.concat(a.r); });
      if (flat.length < C * R) unsup('construtor de matriz');
      return V(t, flat.slice(0, C * R));
    }
    var n = vdim(t);
    if (args.length === 1 && args[0].r.length === 1) { var s = conv(args[0].r[0], args[0].t), o = []; for (var i = 0; i < n; i++) o.push(s); return V(t, o); }
    var comps = [];
    args.forEach(function (a) { var at = isMat(a.t) ? 'float' : a.t; a.r.forEach(function (r) { comps.push(conv(r, at)); }); });
    if (comps.length < n) unsup('construtor de vetor');
    return V(t, comps.slice(0, n));
  };
  P.userCall = function (e, list) {
    var self = this;
    var args = e.args.map(function (a) { return (a.k === 'id' || a.k === 'mem' || a.k === 'idx') ? { e: a, v: null } : { e: a, v: self.ex(a) }; });
    /* escolhe a sobrecarga pelo numero de parametros e tipos */
    var cands = list.filter(function (f) { return f.params.length === e.args.length; });
    var fn = null;
    if (cands.length === 1) fn = cands[0];
    else {
      var types = args.map(function (a) { return (a.v || self.ex(a.e)).t; });
      fn = cands.filter(function (f) { return f.params.every(function (p, i) { return p.t === types[i]; }); })[0] ||
        cands.filter(function (f) { return f.params.every(function (p, i) { return p.t === types[i] || (compT(p.t) === 'float' && isIntT(types[i]) && vdim(p.t) === vdim(types[i])); }); })[0];
    }
    if (!fn) unsup('funcao ' + e.f);
    if (this.depth > 24) unsup('recursao');
    this.depth = (this.depth || 0) + 1;
    /* argumentos */
    var binds = [];
    fn.params.forEach(function (p, i) {
      var a = args[i];
      if (p.q === 'in') {
        var v = a.v || self.ex(a.e);
        v = self.convTo(v, p.t);
        binds.push({ p: p, v: v });
      } else {
        var lv = self.lval(a.e);
        binds.push({ p: p, lv: lv, v: p.q === 'inout' ? self.readLv(lv) : null });
      }
    });
    var written = writesIn(fn.body);
    var saved = { ret: this.ret, brk: this.brk, cont: this.cont, scopes: this.scopes };
    this.scopes = [this.scopes[0]];   /* so os globais sao visiveis */
    this.push();
    this.ret = -1; this.brk = -1; this.cont = -1;
    var outs = [];
    binds.forEach(function (b) {
      if (b.p.q === 'in' && !written[b.p.n] && self.canAlias(b.v.r)) { var s = self.declVar(b.p.n, b.p.t, b.v.r.slice()); s.ro = true; return; }
      var sym = self.newVar(b.p.n, b.p.t);
      if (b.v) self.writeLv({ t: b.p.t, r: sym.r, sym: sym }, b.v);
      if (b.p.q !== 'in') outs.push({ sym: sym, lv: b.lv });
    });
    var retSym = null;
    if (fn.ret !== 'void') { retSym = this.newVar('__ret', fn.ret); this.writeLv({ t: fn.ret, r: retSym.r, sym: retSym }, this.zeroV(fn.ret)); }
    var oldRetSym = this.retSym; this.retSym = retSym;
    this.block(fn.body.body);
    this.retSym = oldRetSym;
    this.pop();
    this.scopes = saved.scopes; this.ret = saved.ret; this.brk = saved.brk; this.cont = saved.cont;
    outs.forEach(function (o) { self.writeLv(o.lv, V(o.sym.t, o.sym.r.slice())); });
    this.depth--;
    if (!retSym) return V('void', []);
    /* o valor de retorno precisa ser copiado (o registrador pode ser reutilizado numa proxima chamada) */
    return V(fn.ret, retSym.r.slice());
  };
  function writesIn(body) {
    var w = Object.create(null);
    var root = function (e) { while (e && (e.k === 'mem' || e.k === 'idx')) e = e.o; return e && e.k === 'id' ? e.n : null; };
    var walk = function (e) {
      if (!e || typeof e !== 'object') return;
      if (Array.isArray(e)) { e.forEach(walk); return; }
      if (e.k === 'asg') { var r = root(e.l); if (r) w[r] = 1; }
      if (e.k === 'pre' || e.k === 'post') { var r2 = root(e.e); if (r2) w[r2] = 1; }
      if (e.k === 'call' && !e.ctor && e.args) e.args.forEach(function (a) { var r3 = root(a); if (r3) w[r3] = 1; });   /* conservador */
      for (var k in e) if (k !== 'k' && e[k] && typeof e[k] === 'object') walk(e[k]);
    };
    walk(body);
    return w;
  }

  P.map1 = function (op, v) { var self = this; return V(v.t, v.r.map(function (r) { return self.op(op, r); })); };
  P.map2 = function (op, a, b) {
    var self = this, n = Math.max(a.r.length, b.r.length), t = a.r.length >= b.r.length ? a.t : b.t, o = [];
    for (var i = 0; i < n; i++) o.push(this.op(op, a.r.length === 1 ? a.r[0] : a.r[i], b.r.length === 1 ? b.r[0] : b.r[i]));
    return V(t, o);
  };
  P.dot = function (a, b) { var s = -1; for (var i = 0; i < a.r.length; i++) { var t = this.op(O.MUL, a.r[i], b.r[i]); s = s < 0 ? t : this.op(O.ADD, s, t); } return s; };
  P.builtin = function (f, argE) {
    var self = this, A = argE.map(function (a) { return self.ex(a); }), a = A[0], b = A[1], c = A[2];
    var M1 = { sin: O.SIN, cos: O.COS, tan: O.TAN, asin: O.ASIN, acos: O.ACOS, exp: O.EXP, log: O.LOG, exp2: O.EXP2, log2: O.LOG2, sqrt: O.SQRT, inversesqrt: O.RSQ, abs: O.ABS, sign: O.SIGN, floor: O.FLR, ceil: O.CEIL, fract: O.FRAC, trunc: O.TRUNC, round: O.ROUND, roundEven: O.ROUND, sinh: O.SINH, cosh: O.COSH, tanh: O.TANH };
    if (M1[f] !== undefined) return this.map1(M1[f], a);
    switch (f) {
      case 'radians': return this.map2(O.MUL, a, V('float', [this.k(Math.PI / 180)]));
      case 'degrees': return this.map2(O.MUL, a, V('float', [this.k(180 / Math.PI)]));
      case 'atan': return A.length === 1 ? this.map1(O.ATAN, a) : this.map2(O.ATN2, a, b);
      case 'pow': return this.map2(O.POW, a, b);
      case 'mod': return this.map2(O.MOD, a, b);
      case 'min': return this.map2(O.MIN, a, b);
      case 'max': return this.map2(O.MAX, a, b);
      case 'step': { var n = Math.max(a.r.length, b.r.length), o = []; for (var i = 0; i < n; i++) o.push(this.op(O.STEP, a.r.length === 1 ? a.r[0] : a.r[i], b.r[i] === undefined ? b.r[0] : b.r[i])); return V(b.r.length >= a.r.length ? b.t : a.t, o); }
      case 'clamp': return this.map2(O.MIN, this.map2(O.MAX, a, b), c);
      case 'mix': {
        if (isBoolT(c.t)) { var o1 = []; for (var i1 = 0; i1 < a.r.length; i1++) o1.push(this.op(O.SEL, c.r.length === 1 ? c.r[0] : c.r[i1], b.r[i1], a.r[i1])); return V(a.t, o1); }
        return this.map2(O.ADD, a, this.map2(O.MUL, this.map2(O.SUB, b, a), c));
      }
      case 'smoothstep': {
        var t0 = this.map2(O.DIV, this.map2(O.SUB, c, a), this.map2(O.SUB, b, a));
        t0 = this.map2(O.MIN, this.map2(O.MAX, t0, V('float', [this.k(0)])), V('float', [this.k(1)]));
        return this.map2(O.MUL, this.map2(O.MUL, t0, t0), this.map2(O.SUB, V('float', [this.k(3)]), this.map2(O.MUL, V('float', [this.k(2)]), t0)));
      }
      case 'length': return V('float', [a.r.length === 1 ? this.op(O.ABS, a.r[0]) : this.op(O.SQRT, this.dot(a, a))]);
      case 'distance': { var d = this.map2(O.SUB, a, b); return V('float', [d.r.length === 1 ? this.op(O.ABS, d.r[0]) : this.op(O.SQRT, this.dot(d, d))]); }
      case 'dot': return V('float', [this.dot(a, b)]);
      case 'cross': {
        var x = a.r, y = b.r;
        return V('vec3', [this.op(O.SUB, this.op(O.MUL, x[1], y[2]), this.op(O.MUL, x[2], y[1])), this.op(O.SUB, this.op(O.MUL, x[2], y[0]), this.op(O.MUL, x[0], y[2])), this.op(O.SUB, this.op(O.MUL, x[0], y[1]), this.op(O.MUL, x[1], y[0]))]);
      }
      case 'normalize': { if (a.r.length === 1) return this.map1(O.SIGN, a); var s = this.op(O.RSQ, this.dot(a, a)); return V(a.t, a.r.map(function (r) { return self.op(O.MUL, r, s); })); }
      case 'faceforward': { var cnd = this.op(O.LT, this.dot(c, b), this.k(0)); return V(a.t, a.r.map(function (r) { return self.op(O.SEL, cnd, r, self.op(O.NEG, r)); })); }
      case 'reflect': { var d2 = this.op(O.MUL, this.k(2), this.dot(b, a)); return V(a.t, a.r.map(function (r, i) { return self.op(O.SUB, r, self.op(O.MUL, b.r[i], d2)); })); }
      case 'refract': {
        var eta = c.r[0], dd = this.dot(b, a);
        var kk = this.op(O.SUB, this.k(1), this.op(O.MUL, this.op(O.MUL, eta, eta), this.op(O.SUB, this.k(1), this.op(O.MUL, dd, dd))));
        var neg = this.op(O.LT, kk, this.k(0)), sq = this.op(O.SQRT, this.op(O.MAX, kk, this.k(0))), f2 = this.op(O.ADD, this.op(O.MUL, eta, dd), sq);
        return V(a.t, a.r.map(function (r, i) { return self.op(O.SEL, neg, self.k(0), self.op(O.SUB, self.op(O.MUL, eta, r), self.op(O.MUL, f2, b.r[i]))); }));
      }
      case 'matrixCompMult': return this.map2(O.MUL, a, b);
      case 'transpose': { var cr = matCR(a.t), out = []; for (var cc = 0; cc < cr[1]; cc++) for (var rr = 0; rr < cr[0]; rr++) out.push(a.r[rr * cr[1] + cc]); return V(matName(cr[1], cr[0]), out); }
      case 'determinant': return V('float', [this.det(a)]);
      case 'inverse': return this.inverse(a);
      case 'lessThan': return V(vecOf('bool', a.r.length), this.map2(O.LT, a, b).r);
      case 'lessThanEqual': return V(vecOf('bool', a.r.length), this.map2(O.LE, a, b).r);
      case 'greaterThan': return V(vecOf('bool', a.r.length), this.map2(O.GT, a, b).r);
      case 'greaterThanEqual': return V(vecOf('bool', a.r.length), this.map2(O.GE, a, b).r);
      case 'equal': return V(vecOf('bool', a.r.length), this.map2(O.EQ, a, b).r);
      case 'notEqual': return V(vecOf('bool', a.r.length), this.map2(O.NE, a, b).r);
      case 'any': { var s1 = a.r[0]; for (var j = 1; j < a.r.length; j++) s1 = this.op(O.OR, s1, a.r[j]); return V('bool', [s1]); }
      case 'all': { var s2 = a.r[0]; for (var j2 = 1; j2 < a.r.length; j2++) s2 = this.op(O.AND, s2, a.r[j2]); return V('bool', [s2]); }
      case 'not': return V(a.t, this.map1(O.NOT, a).r);
      case 'dFdx': case 'dFdy': case 'fwidth': case 'dFdxFine': case 'dFdyFine': case 'dFdxCoarse': case 'dFdyCoarse': return this.zeroV(a.t);
      case 'texture2D': case 'texture': case 'texture2DLod': case 'textureLod': case 'texture2DLodEXT': case 'textureGrad': case 'texture2DGradEXT':
      case 'texture2DProj': case 'textureProj': case 'texture2DProjLod': case 'textureProjLod': case 'textureOffset': case 'texelFetch':
        return this.tex(f, A);
      case 'textureCube': case 'textureCubeLod': case 'textureCubeLodEXT': case 'texture3D':
        return V('vec4', [this.k(1), this.k(1), this.k(1), this.k(1)]);
    }
    unsup('funcao ' + f);
  };
  P.tex = function (f, A) {
    var s = A[0], uv = A[1];
    if (s.t === 'samplerCube' || s.t === 'sampler3D' || s.t === 'sampler2DArray' || /Shadow$/.test(s.t)) {
      var one = this.k(1); return V('vec4', [one, one, one, one]);
    }
    if (f === 'texelFetch' || f === 'textureOffset') unsup(f);
    var u = uv.r[0], v = uv.r[1];
    if (/Proj/.test(f)) { var q = uv.r[uv.r.length - 1]; u = this.op(O.DIV, u, q); v = this.op(O.DIV, v, q); }
    var d = this.alloc(4);
    for (var i = 0; i < 4; i++) this.temp[d + i] = true;
    if (this.inFS) {
      var e = this.effPred(null);
      var pr = e === -1 ? this.k(1) : e === -2 ? this.k(0) : e;
      if (pr !== this.lastTP) { this.out([O.TPRED, 0, pr, 0, 0], false); this.lastTP = pr; }
    }
    this.out([this.inFS ? O.TEX : O.TEXV, d, s.r[0], u, v], false);
    return V('vec4', [d, d + 1, d + 2, d + 3]);
  };
  P.det = function (m) {
    var cr = matCR(m.t), r = m.r, self = this; if (!cr || cr[0] !== cr[1]) unsup('determinant');
    var M = function (c, rr) { return r[c * cr[0] + rr]; }, mul = function (x, y) { return self.op(O.MUL, x, y); }, sub = function (x, y) { return self.op(O.SUB, x, y); }, add = function (x, y) { return self.op(O.ADD, x, y); };
    if (cr[0] === 2) return sub(mul(M(0, 0), M(1, 1)), mul(M(1, 0), M(0, 1)));
    if (cr[0] === 3) return add(sub(mul(M(0, 0), sub(mul(M(1, 1), M(2, 2)), mul(M(2, 1), M(1, 2)))), mul(M(1, 0), sub(mul(M(0, 1), M(2, 2)), mul(M(2, 1), M(0, 2))))), mul(M(2, 0), sub(mul(M(0, 1), M(1, 2)), mul(M(1, 1), M(0, 2)))));
    unsup('determinant 4x4');
  };
  P.inverse = function (m) {
    var cr = matCR(m.t), r = m.r, self = this;
    var mul = function (x, y) { return self.op(O.MUL, x, y); }, sub = function (x, y) { return self.op(O.SUB, x, y); };
    if (!cr || cr[0] !== cr[1] || cr[0] === 4) unsup('inverse');
    var id = this.op(O.DIV, this.k(1), this.det(m));
    var M = function (c, rr) { return r[c * cr[0] + rr]; };
    if (cr[0] === 2) return V('mat2', [mul(M(1, 1), id), mul(self.op(O.NEG, M(0, 1)), id), mul(self.op(O.NEG, M(1, 0)), id), mul(M(0, 0), id)]);
    var out = [];
    for (var c = 0; c < 3; c++) for (var rr = 0; rr < 3; rr++) {
      /* inversa = adj / det ; adj[c][r] = cofator(r, c) */
      var c1 = (rr + 1) % 3, c2 = (rr + 2) % 3, r1 = (c + 1) % 3, r2 = (c + 2) % 3;
      out.push(mul(sub(mul(M(c1, r1), M(c2, r2)), mul(M(c2, r1), M(c1, r2))), id));
    }
    return V('mat3', out);
  };

  /* ---------------- comandos ---------------- */
  P.block = function (list) { for (var i = 0; i < list.length; i++) { this.stmt(list[i]); if (this.allDead()) return; } };
  P.allDead = function () {
    var self = this, d = false;
    [this.ret, this.brk, this.cont].forEach(function (m) { if (m >= 0 && self.kval[m] === 1) d = true; });
    return d || (this.pred >= 0 && this.kval[this.pred] === 0);
  };
  P.stmt = function (s) {
    var self = this;
    switch (s.k) {
      case 'block': this.push(); this.block(s.body); this.pop(); return;
      case 'expr': if (s.e) this.ex(s.e); return;
      case 'decl': s.vars.forEach(function (v) { self.localVar(v); }); return;
      case 'var': this.localVar(s); return;
      case 'if': {
        var c = this.scal(this.ex(s.c));
        if (this.kval[c] !== undefined) { if (this.kval[c]) this.stmt(s.t); else if (s.f) this.stmt(s.f); return; }
        var outer = this.pred;
        var pt = outer < 0 ? c : this.op(O.AND, outer, c);
        this.pred = pt; this.push(); this.stmt(s.t); this.pop();
        if (s.f) { var nc = this.op(O.NOT, c); this.pred = outer < 0 ? nc : this.op(O.AND, outer, nc); this.push(); this.stmt(s.f); this.pop(); }
        this.pred = outer;
        return;
      }
      case 'for': return this.loop(s.init, s.c, s.step, s.body, false);
      case 'while': return this.loop(null, s.c, null, s.body, false);
      case 'do': return this.loop(null, s.c, null, s.body, true);
      case 'ret': {
        if (s.e && this.retSym) this.writeLv({ t: this.retSym.t, r: this.retSym.r, sym: this.retSym }, this.convTo(this.ex(s.e), this.retSym.t));
        this.ret = this.killMask(this.ret);
        return;
      }
      case 'break': this.brk = this.killMask(this.brk); return;
      case 'cont': this.cont = this.killMask(this.cont); return;
      case 'discard': {
        if (!this.inFS) return;
        var e = this.effPred(null);
        if (e === -2) return;
        this.out([O.DISC, 0, e === -1 ? this.k(1) : e, 0, 0], false);
        return;
      }
    }
    unsup('comando ' + s.k);
  };
  /* marca as faixas ativas como mortas na mascara m */
  P.killMask = function (m) {
    var e = this.effPred(null);
    if (e === -2) return m;
    if (e === -1) return this.k(1);
    return m < 0 ? e : this.op(O.OR, m, e);
  };
  P.localVar = function (v) {
    var t = v.t;
    if (isArrT(t) && v.init && v.init.k === 'call' && /\[\]$/.test(t)) t = elemT(t) + '[' + v.init.args.length + ']';
    var init = v.init ? this.convTo(this.ex(v.init), t) : null;
    if (init && (v.q && v.q['const'] || !this.curWritten[v.n]) && this.canAlias(init.r)) {
      /* nunca reescrita: usa os registradores do inicializador direto (sem copia) */
      var s = this.declVar(v.n, t, init.r.slice()); s.ro = true;
      return;
    }
    var sym = this.newVar(v.n, t);
    this.writeLv({ t: t, r: sym.r, sym: sym }, init || this.zeroV(t));
  };
  P.loop = function (init, cond, step, body, isDo) {
    var self = this;
    var outerBrk = this.brk, outerCont = this.cont, outerRet = this.ret;
    /* contador do laco: avaliado sem mascaras (as faixas mortas nao importam) */
    var bare = function (fn) {
      var b = self.brk, c = self.cont, r = self.ret; self.brk = -1; self.cont = -1; self.ret = -1;
      try { return fn(); } finally { self.brk = b; self.cont = c; self.ret = r; }
    };
    this.push();
    this.brk = -1; this.cont = -1;
    if (init) bare(function () { if (init.k === 'decl') self.stmt(init); else if (init.k === 'expr') self.ex(init.e); });
    for (var it = 0; ; it++) {
      if (it > 512) unsup('laco longo demais');
      if (!(isDo && it === 0) && cond) {
        var c = bare(function () { return self.scal(self.ex(cond)); });
        var kc = this.kval[c];
        if (kc === undefined) unsup('laco com limite nao constante');
        if (!kc) break;
      }
      this.cont = -1;
      this.push(); this.stmt(body); this.pop();
      this.cont = -1;
      if (this.brk >= 0 && this.kval[this.brk] === 1) break;
      if (this.ret >= 0 && this.kval[this.ret] === 1) break;
      if (step) bare(function () { self.ex(step); });
    }
    this.brk = outerBrk; this.cont = outerCont;
    this.pop();
  };

  /* ---------------- programa ---------------- */
  function compile(L, bound) {
    try { return compileX(L); }
    catch (e) { if (e instanceof Unsup) { return { fail: e.message }; } return { fail: 'erro interno: ' + (e && e.message) }; }
  }
  function compileX(L) {
    var vsI = L.vsInfo, fsI = L.fsInfo;
    var structs = Object.assign({}, vsI.structs, fsI.structs);
    var c = new C(L, structs);
    c.k(0); c.k(1);
    c.vsLen = 0;
    var g = Object.create(null);
    c.scopes = [g];
    var hdr = {};
    var reg = function (n, t, ro) { var sz = c.size(t), b = c.alloc(sz), r = []; for (var i = 0; i < sz; i++) { r.push(b + i); if (ro) c.ro[b + i] = true; } var s = { n: n, t: t, r: r, pred: -1, ret: -1, brk: -1, cont: -1, ro: !!ro }; return s; };
    /* uniforms (registradores contiguos, na ordem de L.uniforms) */
    var ubase = c.nreg, ulayout = [];
    L.uniforms.forEach(function (u) { var s = reg(u.n, u.t, true); s.r.forEach(function (r) { c.inv[r] = true; }); g[u.n] = s; ulayout.push({ n: u.n, t: u.t, off: s.r[0] - ubase, size: s.r.length }); });
    var un = c.nreg - ubase;
    /* atributos */
    var alay = [];
    L.attribs.forEach(function (a) {
      if (isMat(a.t)) unsup('atributo matriz');
      var s = reg(a.n, a.t, true); g[a.n] = s; alay.push({ loc: a.loc, reg: s.r[0], nc: s.r.length });
    });
    /* varyings */
    var vary = Object.create(null);
    vsI.varyings.concat(fsI.varyings).forEach(function (v) { if (!vary[v.n]) { vary[v.n] = reg(v.n, v.t, false); } });
    for (var vn in vary) g[vn] = vary[vn];
    /* variaveis embutidas */
    var gl_Position = reg('gl_Position', 'vec4'), gl_PointSize = reg('gl_PointSize', 'float');
    var gl_FragColor = reg('gl_FragColor', 'vec4'), gl_FragCoord = reg('gl_FragCoord', 'vec4', true), gl_FrontFacing = reg('gl_FrontFacing', 'bool', true);
    var gl_PointCoord = reg('gl_PointCoord', 'vec2', true), gl_VertexID = reg('gl_VertexID', 'int', true), gl_InstanceID = reg('gl_InstanceID', 'int', true), gl_FragDepth = reg('gl_FragDepth', 'float');
    c.init[gl_PointCoord.r[0]] = 0.5; c.init[gl_PointCoord.r[1]] = 0.5; c.init[gl_FrontFacing.r[0]] = 1; c.init[gl_PointSize.r[0]] = 1;
    var gl_FragData = { n: 'gl_FragData', t: 'vec4[4]', r: gl_FragColor.r.concat(reg('x', 'vec4').r, reg('x', 'vec4').r, reg('x', 'vec4').r), pred: -1, ret: -1, brk: -1, cont: -1 };
    var builtinVS = { gl_Position: gl_Position, gl_PointSize: gl_PointSize, gl_VertexID: gl_VertexID, gl_InstanceID: gl_InstanceID };
    var builtinFS = { gl_FragColor: gl_FragColor, gl_FragData: gl_FragData, gl_FragCoord: gl_FragCoord, gl_FrontFacing: gl_FrontFacing, gl_PointCoord: gl_PointCoord, gl_FragDepth: gl_FragDepth };
    /* saida do FS em GLSL 3 */
    var fragOut = fsI.outs.filter(function (o) { return !o.q.location || +o.q.location === 0; })[0] || fsI.outs[0];
    var stage = function (info, isFS) {
      c.code = [];
      c.inFS = isFS;
      var gs = Object.create(null);
      for (var k in g) gs[k] = g[k];
      var bi = isFS ? builtinFS : builtinVS;
      for (var k2 in bi) gs[k2] = bi[k2];
      if (isFS && fragOut) gs[fragOut.n] = gl_FragColor;
      c.scopes = [gs];
      c.pred = -1; c.ret = -1; c.brk = -1; c.cont = -1;
      c.cache = Object.create(null); c.dep = []; c.lastTP = -1;
      c.funcs = Object.create(null);
      for (var fnm in info.funcs) if (fnm !== 'main' && info.funcs[fnm].length) c.funcs[fnm] = info.funcs[fnm];
      /* globais e constantes do estagio */
      info.decls.forEach(function (d) {
        if (d.k !== 'var' || d.kind === 'uniform' || d.kind === 'attribute' || d.kind === 'varying' || d.kind === 'fragout') return;
        var t = d.t;
        if (isArrT(t) && d.init && d.init.k === 'call' && /\[\]$/.test(t)) t = elemT(t) + '[' + d.init.args.length + ']';
        if (d.kind === 'const' && d.init) { var v = c.ex(d.init); var s0 = { n: d.n, t: t, r: v.r.slice(), ro: true, pred: -1, ret: -1, brk: -1, cont: -1 }; gs[d.n] = s0; return; }
        var s = reg(d.n, t, false); gs[d.n] = s;
        c.curWritten = {};
        c.writeLv({ t: t, r: s.r, sym: s }, d.init ? c.convTo(c.ex(d.init), t) : c.zeroV(t));
      });
      var main = info.funcs.main[0];
      c.curWritten = writesIn(main.body);
      /* para funcoes do usuario, curWritten e recalculado na expansao */
      c.push();
      c.block(main.body.body);
      c.pop();
      return c.code;
    };
    /* curWritten precisa valer dentro de funcoes expandidas tambem */
    var origUC = c.userCall;
    c.userCall = function (e, list) {
      var saved = c.curWritten;
      var fn = list.length === 1 ? list[0] : null;
      c.curWritten = fn ? writesIn(fn.body) : new Proxy({}, { get: function () { return 1; } });
      try { return origUC.call(c, e, list); } finally { c.curWritten = saved; }
    };
    var vsCode = stage(vsI, false);
    c.vsLen = vsCode.length;
    var fsCode = stage(fsI, true);
    var prot = [];
    var protR = function (r, n) { for (var i = 0; i < n; i++) prot[r + i] = 1; };
    protR(gl_Position.r[0], 4); protR(gl_PointSize.r[0], 1); protR(gl_FragColor.r[0], 4); protR(gl_FragCoord.r[0], 4);
    protR(gl_FrontFacing.r[0], 1); protR(gl_VertexID.r[0], 1); protR(gl_InstanceID.r[0], 1); protR(ubase, un);
    alay.forEach(function (a) { protR(a.reg, a.nc); });
    var opt = optimize([c.prep, vsCode, fsCode], prot, c.nreg);
    var code = opt.code;
    var info = {
      nreg: c.nreg, init: new Float32Array(c.init), code: new Int32Array(code),
      prepN: opt.n[0], vsN: opt.n[1], fsN: opt.n[2],
      ubase: ubase, un: un, ulayout: ulayout, attribs: alay,
      pos: gl_Position.r[0], psz: gl_PointSize.r[0], col: gl_FragColor.r[0], fc: gl_FragCoord.r[0], ff: gl_FrontFacing.r[0], vid: gl_VertexID.r[0], iid: gl_InstanceID.r[0]
    };
    return info;
  }
  /* ---------- otimizador (codigo linear) ---------- */
  var UNARY = {}; 'MOV NEG ABS FLR CEIL FRAC SQRT RSQ SIN COS TAN ASIN ACOS ATAN EXP LOG EXP2 LOG2 SIGN NOT TRUNC ROUND SINH COSH TANH'.split(' ').forEach(function (n) { UNARY[O[n]] = 1; });
  function rdOps(I, k, f) {   /* chama f(campo) para cada operando lido */
    var op = I[k];
    if (op === O.TPRED || op === O.DISC || UNARY[op]) { f(k + 2); return; }
    if (op === O.SEL || op === O.TEX || op === O.TEXV || op === O.MAD) { f(k + 2); f(k + 3); f(k + 4); return; }
    if (op === O.LDX || op === O.STX) { if (op === O.STX) f(k + 2); f(k + 3); return; }
    f(k + 2); f(k + 3);
  }
  function optimize(secs, prot, nreg) {
    var I = [], sec = [];
    secs.forEach(function (sc, si) { for (var i = 0; i < sc.length; i++) I.push(sc[i]); for (var j = 0; j < sc.length / 5; j++) sec.push(si); });
    var N = sec.length;
    /* registradores de arrays (acesso indexado) ficam fora */
    var arr = [];
    for (var k = 0; k < N; k++) {
      var op = I[k * 5];
      if (op === O.LDX || op === O.STX) { var nn = I[k * 5 + 4] >> 16, st = I[k * 5 + 4] & 65535, b = op === O.LDX ? I[k * 5 + 2] : I[k * 5 + 1]; for (var q = 0; q < nn; q++) arr[b + q * st] = 1; }
      if (op === O.TEX || op === O.TEXV) for (var q2 = 0; q2 < 4; q2++) arr[I[k * 5 + 1] + q2] = 1;
    }
    var dead = new Uint8Array(N);
    for (var pass = 0; pass < 8; pass++) {
      var W = [], R = [];
      for (var i = 0; i < N; i++) {
        if (dead[i]) continue;
        var o = i * 5, opi = I[o];
        rdOps(I, o, function (f) { var r = I[f]; (R[r] || (R[r] = [])).push(i); });
        if (opi !== O.TPRED && opi !== O.DISC && opi !== O.STX) (W[I[o + 1]] || (W[I[o + 1]] = [])).push(i);
      }
      var writtenIn = function (r, lo, hi) { var w = W[r]; if (!w) return false; for (var x = 0; x < w.length; x++) if (w[x] > lo && w[x] < hi) return true; return false; };
      var readIn = function (r, lo, hi) { var w = R[r]; if (!w) return false; for (var x = 0; x < w.length; x++) if (w[x] > lo && w[x] < hi) return true; return false; };
      var touched = [], changed = 0;
      for (var i2 = 0; i2 < N; i2++) {
        if (dead[i2]) continue;
        var o2 = i2 * 5, op2 = I[o2], d = I[o2 + 1];
        if (op2 === O.MOV) {
          var a = I[o2 + 2];
          /* 1) propagacao de copia: usa 'a' no lugar de 'd' */
          if (!prot[d] && !arr[d] && !arr[a] && !touched[d] && !touched[a] && W[d] && W[d].length === 1 && R[d]) {
            var uses = R[d], ok = true, maxU = 0;
            for (var u = 0; u < uses.length; u++) { if (uses[u] <= i2) { ok = false; break; } if (uses[u] > maxU) maxU = uses[u]; }
            if (ok) {
              if (sec[i2] === 0) { if (writtenIn(a, i2, N)) ok = false; }
              else if (writtenIn(a, i2, maxU)) ok = false;
              if (prot[a] && sec[i2] === 0) ok = false;   /* conservador */
              if (prot[a]) for (var u2 = 0; u2 < uses.length; u2++) if (sec[uses[u2]] !== sec[i2]) ok = false;
            }
            if (ok) {
              for (var u3 = 0; u3 < uses.length; u3++) { var uo = uses[u3] * 5; rdOps(I, uo, function (f) { if (I[f] === d) I[f] = a; }); }
              dead[i2] = 1; touched[d] = touched[a] = 1; changed++; continue;
            }
          }
          /* 2) encaminhamento: 'op t <- ...; MOV d <- t'  =>  'op d <- ...' */
          var t = a;
          if (!prot[t] && !arr[t] && !arr[d] && !touched[t] && !touched[d] && W[t] && W[t].length === 1 && R[t] && R[t].length === 1 && R[t][0] === i2) {
            var k2 = W[t][0];
            var opk = I[k2 * 5];
            if (k2 < i2 && sec[k2] === sec[i2] && opk !== O.TEX && opk !== O.TEXV && opk !== O.LDX && !writtenIn(d, k2, i2) && !readIn(d, k2, i2)) {
              I[k2 * 5 + 1] = d; dead[i2] = 1; touched[t] = touched[d] = 1; changed++; continue;
            }
          }
        } else if (op2 === O.ADD) {
          /* 3) MUL + ADD => MAD */
          for (var side = 0; side < 2; side++) {
            var tt = I[o2 + 2 + side], other = I[o2 + 3 - side];
            if (tt === other || prot[tt] || arr[tt] || touched[tt] || !W[tt] || W[tt].length !== 1 || !R[tt] || R[tt].length !== 1) continue;
            var k3 = W[tt][0];
            if (k3 >= i2 || sec[k3] !== sec[i2] || I[k3 * 5] !== O.MUL) continue;
            var ma = I[k3 * 5 + 2], mb = I[k3 * 5 + 3];
            if (touched[ma] || touched[mb] || writtenIn(ma, k3, i2) || writtenIn(mb, k3, i2) || arr[ma] || arr[mb]) continue;
            I[o2] = O.MAD; I[o2 + 2] = ma; I[o2 + 3] = mb; I[o2 + 4] = other;
            dead[k3] = 1; touched[tt] = touched[ma] = touched[mb] = touched[d] = 1; changed++;
            break;
          }
        }
      }
      if (!changed) break;
    }
    var out = [], n = [0, 0, 0];
    for (var i3 = 0; i3 < N; i3++) if (!dead[i3]) { for (var z = 0; z < 5; z++) out.push(I[i3 * 5 + z]); n[sec[i3]]++; }
    return { code: out, n: n };
  }
  return { compile: compile, OPS: OPS };
})();
/* fim do pedaco webgl: exporta o criador de contexto */
__glImpl = __glGetContext;
/*@fimchunk*/
