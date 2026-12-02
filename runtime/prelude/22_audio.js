/* ==== AUDIO (HTML2PS2 NEXT): <audio>, new Audio(), Web Audio API ====
   Os sons do jogo sao convertidos pelo compilador (mp3/ogg/wav -> IMA ADPCM) e tocados pelo
   mixer nativo (N.vPlay...). Ganho/pan/velocidade sao recalculados uma vez por quadro e o mixer
   suaviza as mudancas. */
var __AUQ = { desligado: 0, baixa: 11025, normal: 22050, alta: 32000 };
var __auRate = (function () {
  var q = CFG.audio; if (q === false) q = 'desligado'; if (q === true || q === undefined || q === null) q = 'normal';
  var r = __AUQ[String(q)]; return r === undefined ? 22050 : r;
})();
var __auOn = false, __auTried = false, __auWarned = {};
function __auEnsure() { if (!__auTried) { __auTried = true; __auOn = __auRate > 0 && N.auStart ? N.auStart(__auRate) : false; if (!__auOn && __auRate > 0) console.warn('som nao iniciou: ' + (N.auErr ? N.auErr() : '?')); } return __auOn; }
function __auWarn(k, msg) { if (!__auWarned[k]) { __auWarned[k] = 1; console.warn(msg); } }
var __sndCache = {};
var __AUEXT = ['.mp3', '.ogg', '.wav', '.oga', '.m4a', '.aac', '.opus', '.webm', '.flac', '.weba'];
function __b64str(s) { try { return atob(s); } catch (e) { return ''; } }
/* procura o som de uma URL -> id nativo (ou -1) */
function __sndFor(src) {
  src = String(src || ''); if (!src) return -1;
  if (__sndCache[src] !== undefined) return __sndCache[src];
  var id = -1;
  if (/^data:audio\/x-h2p;base64,/i.test(src)) {
    var mk = __b64str(src.slice(src.indexOf(',') + 1));
    if (mk.slice(0, 6) === 'H2PSND') id = N.sndLoad(mk.slice(6));
  } else if (/^data:audio\/(wav|wave|x-wav|vnd\.wave)/i.test(src)) {
    id = N.sndWav(src);
  } else if (/^data:/i.test(src)) {
    __auWarn('data', 'som em data: URI que nao e WAV (criado durante o jogo) nao toca no PS2');
  } else if (/^blob:/i.test(src)) {
    var b = __blobs[src]; if (b) id = __sndFromBytes(b._bytes());
  } else {
    var p = resolvePath(src.replace(/[?#].*$/, ''), __docBase);
    id = N.sndLoad(p);
    if (id < 0) {
      /* tenta o mesmo nome com outra extensao (ex.: pediu .m4a, existe .mp3) */
      var base = p.replace(/\.[A-Za-z0-9]+$/, '');
      for (var i = 0; i < __AUEXT.length && id < 0; i++) id = N.sndLoad(base + __AUEXT[i]);
    }
    if (id < 0) __auWarn('nf:' + p, 'som nao encontrado no jogo: ' + p);
  }
  if (src.length < 4096) __sndCache[src] = id;
  return id;
}
function __sndFromBytes(u8) {
  if (!u8 || u8.length < 6) return -1;
  var head = String.fromCharCode(u8[0], u8[1], u8[2], u8[3], u8[4], u8[5]);
  if (head === 'H2PSND') { var s = ''; for (var i = 6; i < u8.length; i++) s += String.fromCharCode(u8[i]); return N.sndLoad(s); }
  if (head.slice(0, 4) === 'RIFF') return N.sndWav(u8);
  return -1;
}

/* ---------- <audio> / new Audio() ---------- */
var __auEls = [];          /* elementos tocando */
function __auElGain(el) {
  if (el._muted) return 0;
  var g = el._volume;
  if (el._mes) { var pg = __auPath(el._mes); g *= pg[0]; el._pan = pg[1]; }
  return g * __auMasterGain;
}
function __auElStart(el, off) {
  if (el._v >= 0) { N.vStop(el._v); el._v = -1; }
  if (!__auEnsure()) return false;
  if (el._snd < 0) el._snd = __sndFor(el.src);
  if (el._snd < 0) return false;
  var d = el.duration; if (!(off >= 0) || off >= d) off = 0;
  el._v = N.vPlay(el._snd, __auElGain(el), el._pan || 0, el._rate, el._loop ? 1 : 0, off, 0, 0, 0);
  el._sg = -1;
  if (__auEls.indexOf(el) < 0) __auEls.push(el);
  return el._v >= 0;
}
function __auFire(el, t) { try { el.dispatchEvent(new Event(t)); } catch (e) { __reportError(e); } }
var HTMLAudioElement = __defElem('HTMLAudioElement', ['audio'], {
  _initAudio: function () {
    if (this._auInit) return; this._auInit = true;
    this._v = -1; this._snd = -1; this._off = 0; this._paused = true; this._ended = false; this._volume = 1; this._muted = false;
    this._loop = this.hasAttribute ? this.hasAttribute('loop') : false; this._rate = 1; this._pan = 0; this._tu = 0;
  },
  _attrChanged: function (n, v) {
    this._initAudio();
    if (n === 'src') this._setSrc(v || '');
    else if (n === 'loop') this.loop = v !== null;
    else if (n === 'muted') this.muted = v !== null;
  },
  _setSrc: function (v) {
    this._initAudio();
    if (this._v >= 0) { N.vStop(this._v); this._v = -1; }
    this._srcv = String(v); this._snd = -1; this._off = 0; this._ended = false; this._paused = true;
    var s = this;
    if (!this._srcv) return;
    setTimeout(function () {
      s._snd = __sndFor(s._srcv);
      if (s._snd < 0) { if (__auRate > 0) __auFire(s, 'error'); return; }
      ['loadstart', 'durationchange', 'loadedmetadata', 'loadeddata', 'progress', 'canplay', 'canplaythrough'].forEach(function (t) { __auFire(s, t); });
      if (s.hasAttribute('autoplay') && s._paused) s.play();
    }, 0);
  },
  get src() { this._initAudio(); if (this._srcv) return this._srcv; var so = this.querySelector ? this.querySelector('source') : null; return so ? (so.getAttribute('src') || '') : ''; },
  set src(v) { this._attrs.src = String(v); this._setSrc(v); },
  get currentSrc() { return this.src; },
  play: function () {
    this._initAudio();
    if (!this._srcv && this.src) this._srcv = this.src;
    if (this._paused || this._ended) {
      var off = this._ended ? 0 : this._off;
      this._paused = false; this._ended = false;
      __auElStart(this, off);
      var s = this; setTimeout(function () { __auFire(s, 'play'); __auFire(s, 'playing'); }, 0);
    }
    return Promise.resolve();
  },
  pause: function () {
    this._initAudio();
    if (this._paused) return;
    if (this._v >= 0) { var p = N.vPos(this._v); if (p >= 0) this._off = p; N.vStop(this._v); this._v = -1; }
    this._paused = true;
    var s = this; setTimeout(function () { __auFire(s, 'pause'); }, 0);
  },
  load: function () { this._initAudio(); this._setSrc(this.src); },
  canPlayType: function (t) { t = String(t).toLowerCase(); if (/webm|opus|aac|mp4|m4a|flac|x-caf/.test(t)) return ''; return /mpeg|mp3|ogg|vorbis|wav|wave/.test(t) ? 'probably' : ''; },
  get paused() { this._initAudio(); return this._paused; },
  get ended() { this._initAudio(); return this._ended; },
  get duration() { this._initAudio(); if (this._snd < 0 && this.src) this._snd = __sndFor(this.src); var i = this._snd >= 0 ? N.sndInfo(this._snd) : null; return i ? i[0] / i[1] : NaN; },
  get currentTime() { this._initAudio(); if (this._v >= 0) { var p = N.vPos(this._v); if (p >= 0) return p; } return this._ended ? (this.duration || 0) : this._off; },
  set currentTime(t) { this._initAudio(); t = +t || 0; this._off = t; this._ended = false; if (!this._paused) __auElStart(this, t); var s = this; setTimeout(function () { __auFire(s, 'seeked'); __auFire(s, 'timeupdate'); }, 0); },
  get volume() { this._initAudio(); return this._volume; },
  set volume(v) { this._initAudio(); v = +v; if (!(v >= 0)) v = 0; if (v > 1) v = 1; this._volume = v; __auFire(this, 'volumechange'); },
  get muted() { this._initAudio(); return this._muted; },
  set muted(v) { this._initAudio(); this._muted = !!v; },
  get loop() { this._initAudio(); return this._loop; },
  set loop(v) { this._initAudio(); this._loop = !!v; if (this._v >= 0) N.vLoop(this._v, this._loop ? 1 : 0); },
  get playbackRate() { this._initAudio(); return this._rate; },
  set playbackRate(v) { this._initAudio(); v = +v; this._rate = v > 0 ? v : 1; },
  defaultPlaybackRate: 1, preservesPitch: true,
  get readyState() { this._initAudio(); return this._snd >= 0 ? 4 : 0; },
  networkState: 1, autoplay: false, preload: 'auto', controls: false, crossOrigin: null,
  get seeking() { return false; },
  get buffered() { var d = this.duration || 0; return { length: 1, start: function () { return 0; }, end: function () { return d; } }; },
  get seekable() { return this.buffered; },
  cloneNode: function () { var a = new Audio(this.src); a.volume = this.volume; a.loop = this.loop; a.muted = this.muted; a.playbackRate = this.playbackRate; return a; },
  fastSeek: function (t) { this.currentTime = t; },
  setSinkId: function () { return Promise.resolve(); },
  captureStream: function () { return {}; },
  /* <video> vira uma caixa vazia */
  videoWidth: 0, videoHeight: 0
});
G.Audio = function (src) { var a = document.createElement('audio'); a._initAudio(); a.preload = 'auto'; if (src !== undefined) a.src = src; return a; };
G.Audio.prototype = HTMLAudioElement.prototype;
G.HTMLMediaElement = HTMLAudioElement;

/* ---------- Web Audio ---------- */
var __auMasterGain = 1;
function __AudioParam(ctx, v, min, max) {
  this._ctx = ctx; this._base = v; this._ev = []; this.defaultValue = v;
  this.minValue = min === undefined ? -3.4e38 : min; this.maxValue = max === undefined ? 3.4e38 : max; this.automationRate = 'a-rate';
}
__AudioParam.prototype = {
  get value() { return this._at(this._ctx.currentTime); },
  set value(v) { v = +v; if (v !== v) return; if (!this._ev.length) { this._base = v; return; } var t = this._ctx.currentTime; this._ev = this._ev.filter(function (e) { return e.t < t; }); if (!this._ev.length) this._base = v; else this._ev.push({ k: 'set', v: v, t: t }); },
  _add: function (e) {
    var ev = this._ev;
    if ((e.k === 'lin' || e.k === 'exp') && !ev.some(function (x) { return x.t <= e.t; })) {
      /* rampa sem evento anterior: comeca agora, do valor atual (como no Chrome) */
      var now = this._ctx.currentTime; ev.push({ k: 'set', v: this._at(now), t: Math.min(now, e.t) });
    }
    var i = ev.length; while (i > 0 && ev[i - 1].t > e.t) i--; ev.splice(i, 0, e);
    /* descarta eventos que ja passaram faz tempo */
    var t0 = this._ctx.currentTime - 2;
    while (ev.length > 2 && ev[1].t < t0 && ev[0].k !== 'target' && ev[1].k !== 'lin' && ev[1].k !== 'exp') { this._base = this._at(ev[1].t); ev.shift(); }
    if (ev.length > 64) ev.splice(0, ev.length - 64);
    return this;
  },
  setValueAtTime: function (v, t) { return this._add({ k: 'set', v: +v, t: +t || 0 }); },
  linearRampToValueAtTime: function (v, t) { return this._add({ k: 'lin', v: +v, t: +t || 0 }); },
  exponentialRampToValueAtTime: function (v, t) { return this._add({ k: 'exp', v: +v, t: +t || 0 }); },
  setTargetAtTime: function (v, t, tc) { return this._add({ k: 'target', v: +v, t: +t || 0, tc: Math.max(1e-4, +tc || 0.01) }); },
  setValueCurveAtTime: function (c, t, d) { return this._add({ k: 'curve', c: Array.prototype.slice.call(c), t: +t || 0, d: Math.max(1e-4, +d || 0), v: c.length ? +c[c.length - 1] : 0 }); },
  cancelScheduledValues: function (t) { t = +t || 0; var cur = this._at(t); this._ev = this._ev.filter(function (e) { return e.t < t; }); if (!this._ev.length) this._base = cur; return this; },
  cancelAndHoldAtTime: function (t) { var v = this._at(t); this.cancelScheduledValues(t); return this.setValueAtTime(v, t); },
  _at: function (t) {
    var v = this._base, pt = 0, ev = this._ev;
    for (var i = 0; i < ev.length; i++) {
      var e = ev[i];
      if (e.k === 'lin' || e.k === 'exp') {
        if (t >= e.t) { v = e.v; pt = e.t; continue; }
        if (t <= pt) return v;
        var f = (t - pt) / (e.t - pt);
        if (e.k === 'lin') return v + (e.v - v) * f;
        if (v > 0 && e.v > 0) return v * Math.pow(e.v / v, f);
        return f < 1 ? v : e.v;
      }
      if (e.t > t) return v;
      if (e.k === 'set') { v = e.v; pt = e.t; }
      else if (e.k === 'target') {
        var end = i + 1 < ev.length ? Math.min(t, ev[i + 1].t) : t;
        v = e.v + (v - e.v) * Math.exp(-(end - e.t) / e.tc); pt = end;
      } else if (e.k === 'curve') {
        var c = e.c; if (!c.length) continue;
        if (t >= e.t + e.d) { v = c[c.length - 1]; pt = e.t + e.d; continue; }
        var x = (t - e.t) / e.d * (c.length - 1), k = Math.floor(x); return c[k] + ((c[k + 1] !== undefined ? c[k + 1] : c[k]) - c[k]) * (x - k);
      }
    }
    return v;
  }
};
G.AudioParam = __AudioParam;

function __ANode(ctx) { this.context = ctx; this._out = []; this.numberOfInputs = 1; this.numberOfOutputs = 1; this.channelCount = 2; this.channelCountMode = 'max'; this.channelInterpretation = 'speakers'; this._lst = {}; }
__ANode.prototype = {
  connect: function (d) { if (d && d instanceof __ANode && this._out.indexOf(d) < 0) this._out.push(d); return d; },
  disconnect: function (d) { if (d === undefined || typeof d === 'number') this._out = []; else { var i = this._out.indexOf(d); if (i >= 0) this._out.splice(i, 1); } },
  addEventListener: function (t, f) { (this._lst[t] = this._lst[t] || []).push(f); },
  removeEventListener: function (t, f) { var l = this._lst[t]; if (l) { var i = l.indexOf(f); if (i >= 0) l.splice(i, 1); } },
  dispatchEvent: function (e) { var l = (this._lst[e.type] || []).slice(); e.target = e.currentTarget = this; for (var i = 0; i < l.length; i++) { try { l[i].call(this, e); } catch (er) { __reportError(er); } } var h = this['on' + e.type]; if (typeof h === 'function') { try { h.call(this, e); } catch (er2) { __reportError(er2); } } return true; },
  _gain: function () { return 1; }, _panv: function () { return 0; }
};
G.AudioNode = __ANode;
function __anode(C, extra) { C.prototype = Object.create(__ANode.prototype); C.prototype.constructor = C; if (extra) for (var k in extra) { var d = Object.getOwnPropertyDescriptor(extra, k); Object.defineProperty(C.prototype, k, d); } return C; }
/* ganho e pan do caminho ate o destino (o caminho mais alto) */
function __auPath(node) {
  var best = [0, 0];
  (function walk(n, g, p, depth) {
    if (depth > 24) return;
    g *= n._gain(); p += n._panv();
    if (n === n.context.destination) { if (g > best[0]) { best[0] = g; best[1] = p; } return; }
    for (var i = 0; i < n._out.length; i++) walk(n._out[i], g, p, depth + 1);
  })(node, 1, 0, 0);
  if (best[1] > 1) best[1] = 1; if (best[1] < -1) best[1] = -1;
  return best;
}
var GainNode = __anode(function GainNode(ctx, o) { __ANode.call(this, ctx); this.gain = new __AudioParam(ctx, o && o.gain !== undefined ? o.gain : 1); }, { _gain: function () { var g = this.gain.value; return g > 0 ? g : 0; } });
var StereoPannerNode = __anode(function StereoPannerNode(ctx, o) { __ANode.call(this, ctx); this.pan = new __AudioParam(ctx, o && o.pan || 0, -1, 1); }, { _panv: function () { return this.pan.value; } });
var PannerNode = __anode(function PannerNode(ctx) {
  __ANode.call(this, ctx); this.panningModel = 'equalpower'; this.distanceModel = 'inverse'; this.refDistance = 1; this.maxDistance = 10000; this.rolloffFactor = 1; this.coneInnerAngle = 360; this.coneOuterAngle = 360; this.coneOuterGain = 0;
  this.positionX = new __AudioParam(ctx, 0); this.positionY = new __AudioParam(ctx, 0); this.positionZ = new __AudioParam(ctx, 0);
  this.orientationX = new __AudioParam(ctx, 1); this.orientationY = new __AudioParam(ctx, 0); this.orientationZ = new __AudioParam(ctx, 0);
}, {
  setPosition: function (x, y, z) { this.positionX.value = x; this.positionY.value = y; this.positionZ.value = z; }, setOrientation: function () {},
  _rel: function () { var L = this.context.listener; return [this.positionX.value - L.positionX.value, this.positionY.value - L.positionY.value, this.positionZ.value - L.positionZ.value]; },
  _gain: function () { var r = this._rel(), d = Math.sqrt(r[0] * r[0] + r[1] * r[1] + r[2] * r[2]), rd = this.refDistance || 1; if (d <= rd) return 1; if (this.distanceModel === 'linear') return Math.max(0, 1 - this.rolloffFactor * (Math.min(d, this.maxDistance) - rd) / Math.max(1e-6, this.maxDistance - rd)); if (this.distanceModel === 'exponential') return Math.pow(d / rd, -this.rolloffFactor); return rd / (rd + this.rolloffFactor * (d - rd)); },
  _panv: function () { var r = this._rel(), d = Math.sqrt(r[0] * r[0] + r[2] * r[2]); return d > 1e-6 ? r[0] / d : 0; }
});
function __passNode(name, init) { var C = __anode(function (ctx, o) { __ANode.call(this, ctx); if (init) init.call(this, ctx, o); }); Object.defineProperty(C, 'name', { value: name }); return C; }
var BiquadFilterNode = __passNode('BiquadFilterNode', function (ctx) { this.type = 'lowpass'; this.frequency = new __AudioParam(ctx, 350); this.Q = new __AudioParam(ctx, 1); this.gain = new __AudioParam(ctx, 0); this.detune = new __AudioParam(ctx, 0); this.getFrequencyResponse = function () {}; });
var DynamicsCompressorNode = __passNode('DynamicsCompressorNode', function (ctx) { this.threshold = new __AudioParam(ctx, -24); this.knee = new __AudioParam(ctx, 30); this.ratio = new __AudioParam(ctx, 12); this.attack = new __AudioParam(ctx, 0.003); this.release = new __AudioParam(ctx, 0.25); this.reduction = 0; });
var DelayNode = __passNode('DelayNode', function (ctx) { this.delayTime = new __AudioParam(ctx, 0); });
var ConvolverNode = __passNode('ConvolverNode', function () { this.buffer = null; this.normalize = true; });
var WaveShaperNode = __passNode('WaveShaperNode', function () { this.curve = null; this.oversample = 'none'; });
var AnalyserNode = __passNode('AnalyserNode', function () {
  this.fftSize = 2048; this.frequencyBinCount = 1024; this.minDecibels = -100; this.maxDecibels = -30; this.smoothingTimeConstant = 0.8;
  this.getByteFrequencyData = function (a) { a.fill && a.fill(0); }; this.getFloatFrequencyData = function (a) { a.fill && a.fill(-100); };
  this.getByteTimeDomainData = function (a) { a.fill && a.fill(128); }; this.getFloatTimeDomainData = function (a) { a.fill && a.fill(0); };
});
var ChannelSplitterNode = __passNode('ChannelSplitterNode'), ChannelMergerNode = __passNode('ChannelMergerNode');
var MediaElementAudioSourceNode = __passNode('MediaElementAudioSourceNode', function (ctx, o) { this.mediaElement = o && o.mediaElement; if (this.mediaElement) { this.mediaElement._initAudio(); this.mediaElement._mes = this; } this.numberOfInputs = 0; });
var MediaStreamAudioSourceNode = __passNode('MediaStreamAudioSourceNode');

/* AudioBuffer: som nativo (decodificado) ou dados Float32 criados pelo jogo */
function AudioBuffer(o) {
  o = o || {};
  this.numberOfChannels = Math.max(1, Math.min(32, o.numberOfChannels | 0 || 1));
  this.length = Math.max(1, o.length | 0); this.sampleRate = +o.sampleRate || 44100;
  this._snd = -1; this._data = null; this._dirty = false;
}
AudioBuffer.prototype = {
  get duration() { return this.length / this.sampleRate; },
  getChannelData: function (c) {
    c = c | 0; if (c < 0 || c >= this.numberOfChannels) throw new RangeError('canal invalido');
    if (!this._data) {
      this._data = [];
      for (var i = 0; i < this.numberOfChannels; i++) {
        var r = this._snd >= 0 && N.sndRead ? N.sndRead(this._snd, i) : null;
        this._data.push(r ? new Float32Array(r) : new Float32Array(Math.min(this.length, 1 << 21)));
      }
    }
    this._dirty = true;
    return this._data[c];
  },
  copyToChannel: function (src, c, off) { var d = this.getChannelData(c); d.set(off ? src.subarray(0, Math.max(0, d.length - off)) : src.subarray(0, d.length), off | 0); },
  copyFromChannel: function (dst, c, off) { var d = this.getChannelData(c); this._dirty = false; dst.set(d.subarray(off | 0, (off | 0) + dst.length)); },
  _native: function () {
    if (this._snd >= 0 && !this._dirty) return this._snd;
    if (!this._data) return this._snd;
    var ch = Math.min(2, this.numberOfChannels), n = this._data[0].length, f = new Float32Array(n * ch);
    if (ch === 1) f.set(this._data[0]); else { var L = this._data[0], R = this._data[1]; for (var i = 0; i < n; i++) { f[i * 2] = L[i]; f[i * 2 + 1] = R[i]; } }
    if (this._own >= 0 && this._own !== undefined) N.sndFree(this._own);
    this._snd = this._own = N.sndF32(f, ch, Math.round(this.sampleRate));
    this._dirty = false;
    return this._snd;
  }
};
G.AudioBuffer = AudioBuffer;
function __bufFromSnd(id) { var i = N.sndInfo(id); var b = new AudioBuffer({ numberOfChannels: i[2], length: i[0], sampleRate: i[1] }); b._snd = id; return b; }

/* fontes que tocam: buffer e oscilador */
var __auSrcs = [];
function __AScheduled(ctx) { __ANode.call(this, ctx); this.numberOfInputs = 0; this._v = -1; this._state = 0; this._startAt = 0; this._stopAt = -1; this.onended = null; }
__AScheduled.prototype = Object.create(__ANode.prototype);
__AScheduled.prototype.start = function (when, off, dur) {
  if (this._state) throw new Error("InvalidStateError: start() ja foi chamado");
  this._state = 1; this._startAt = +when || 0; this._off = +off || 0; this._dur = dur === undefined ? 0 : Math.max(0, +dur);
  __auSrcs.push(this); __auEnsure(); __auSrcTick(this, this.context.currentTime);
};
__AScheduled.prototype.noteOn = __AScheduled.prototype.start;
__AScheduled.prototype.stop = function (when) { if (!this._state) return; this._stopAt = +when || 0; __auSrcTick(this, this.context.currentTime); };
__AScheduled.prototype.noteOff = __AScheduled.prototype.stop;
var AudioBufferSourceNode = function AudioBufferSourceNode(ctx, o) {
  __AScheduled.call(this, ctx); o = o || {};
  this.buffer = o.buffer || null; this.loop = !!o.loop; this.loopStart = o.loopStart || 0; this.loopEnd = o.loopEnd || 0;
  this.playbackRate = new __AudioParam(ctx, o.playbackRate || 1); this.detune = new __AudioParam(ctx, o.detune || 0);
};
AudioBufferSourceNode.prototype = Object.create(__AScheduled.prototype); AudioBufferSourceNode.prototype.constructor = AudioBufferSourceNode;
AudioBufferSourceNode.prototype._rate = function () { return this.playbackRate.value * Math.pow(2, this.detune.value / 1200); };
AudioBufferSourceNode.prototype._begin = function (late) {
  var b = this.buffer; if (!b) return -1;
  var id = b._native(); if (id < 0) return -1;
  var p = __auPath(this);
  var off = this._off + (late > 0.02 ? late * this._rate() : 0);
  return N.vPlay(id, p[0] * __auMasterGain, p[1], this._rate(), this.loop ? 1 : 0, off, this.loop ? this.loopStart : 0, this.loop ? this.loopEnd : 0, this._dur);
};
var __WAVES = { sine: 0, square: 1, sawtooth: 2, triangle: 3, custom: 0 };
var OscillatorNode = function OscillatorNode(ctx, o) {
  __AScheduled.call(this, ctx); o = o || {};
  this.type = o.type || 'sine'; this.frequency = new __AudioParam(ctx, o.frequency || 440); this.detune = new __AudioParam(ctx, o.detune || 0);
};
OscillatorNode.prototype = Object.create(__AScheduled.prototype); OscillatorNode.prototype.constructor = OscillatorNode;
OscillatorNode.prototype.setPeriodicWave = function () { this.type = 'custom'; };
OscillatorNode.prototype._rate = function () { return this.frequency.value * Math.pow(2, this.detune.value / 1200); };
OscillatorNode.prototype._begin = function () { var p = __auPath(this); return N.vOsc(__WAVES[this.type] | 0, this._rate(), p[0] * __auMasterGain, p[1]); };
var ConstantSourceNode = function ConstantSourceNode(ctx, o) { __AScheduled.call(this, ctx); this.offset = new __AudioParam(ctx, o && o.offset !== undefined ? o.offset : 1); };
ConstantSourceNode.prototype = Object.create(__AScheduled.prototype); ConstantSourceNode.prototype._begin = function () { return -1; }; ConstantSourceNode.prototype._rate = function () { return 1; };

function __auEnd(s) {
  s._state = 3; if (s._v >= 0) { N.vStop(s._v); s._v = -1; }
  var i = __auSrcs.indexOf(s); if (i >= 0) __auSrcs.splice(i, 1);
  s.dispatchEvent(new Event('ended'));
}
function __auSrcTick(s, t) {
  if (s.context._susp) { if (s._v >= 0 && !s._pz) { N.vPause(s._v, 1); s._pz = 1; } return; }
  if (s._pz && s._v >= 0) { N.vPause(s._v, 0); s._pz = 0; }
  if (s._state === 1 && t >= s._startAt - 0.008) {
    s._state = 2; s._v = __auOn ? s._begin(t - s._startAt) : -1; s._sg = -1;
    if (s._v < 0 && !(s instanceof ConstantSourceNode)) {
      /* sem som: termina na hora certa mesmo assim (jogos esperam o onended) */
      var d = s.buffer ? s.buffer.duration : 0; s._fakeEnd = s.loop || s instanceof OscillatorNode ? Infinity : t + (s._dur || d);
    }
  }
  if (s._state === 2) {
    if (s._stopAt >= 0 && t >= s._stopAt - 0.008) { __auEnd(s); return; }
    if (s._v >= 0) {
      if (N.vPos(s._v) < 0) { s._v = -1; __auEnd(s); return; }
      var p = __auPath(s), g = p[0] * __auMasterGain, r = s._rate();
      if (Math.abs(g - s._sg) > 1e-4 || p[1] !== s._sp || Math.abs(r - s._sr) > 1e-4) { N.vSet(s._v, g, p[1], r); s._sg = g; s._sp = p[1]; s._sr = r; }
      if (s.loop !== undefined && s._sl !== s.loop) { N.vLoop(s._v, s.loop ? 1 : 0); s._sl = s.loop; }
    } else if (s._fakeEnd !== undefined && t >= s._fakeEnd) __auEnd(s);
  }
}

var __auCtxs = [];
function AudioContext(opts) {
  this._t0 = N.now(); this._susp = false; this.sampleRate = __auRate || 44100; this.baseLatency = 0.07; this.outputLatency = 0.07;
  this.state = 'running'; this.onstatechange = null; this._lst = {};
  this.destination = new __ANode(this); this.destination.maxChannelCount = 2; this.destination.numberOfOutputs = 0;
  var self = this;
  /* v2.1.1: como no Chrome, o contexto avisa 'statechange' logo depois de comecar a rodar (Tone.js /
     standardized-audio-context esperam esse evento; sem ele Tone.start() nunca terminava) */
  setTimeout(function () { if (self.state === 'running') self.dispatchEvent(new Event('statechange')); }, 0);
  this.listener = { positionX: new __AudioParam(this, 0), positionY: new __AudioParam(this, 0), positionZ: new __AudioParam(this, 0),
    forwardX: new __AudioParam(this, 0), forwardY: new __AudioParam(this, 0), forwardZ: new __AudioParam(this, -1),
    upX: new __AudioParam(this, 0), upY: new __AudioParam(this, 1), upZ: new __AudioParam(this, 0),
    setPosition: function (x, y, z) { this.positionX.value = x; this.positionY.value = y; this.positionZ.value = z; }, setOrientation: function () {} };
  __auCtxs.push(this); __auEnsure();
}
AudioContext.prototype = {
  get currentTime() { return this._susp ? this._held : (N.now() - this._t0) / 1000; },
  createGain: function () { return new GainNode(this); },
  createOscillator: function () { return new OscillatorNode(this); },
  createBufferSource: function () { return new AudioBufferSourceNode(this); },
  createConstantSource: function () { return new ConstantSourceNode(this); },
  createBiquadFilter: function () { return new BiquadFilterNode(this); },
  createDynamicsCompressor: function () { return new DynamicsCompressorNode(this); },
  createStereoPanner: function () { return new StereoPannerNode(this); },
  createPanner: function () { return new PannerNode(this); },
  createDelay: function () { return new DelayNode(this); },
  createConvolver: function () { return new ConvolverNode(this); },
  createWaveShaper: function () { return new WaveShaperNode(this); },
  createAnalyser: function () { return new AnalyserNode(this); },
  createChannelSplitter: function () { return new ChannelSplitterNode(this); },
  createChannelMerger: function () { return new ChannelMergerNode(this); },
  createMediaElementSource: function (el) { return new MediaElementAudioSourceNode(this, { mediaElement: el }); },
  createMediaStreamSource: function () { return new MediaStreamAudioSourceNode(this); },
  createMediaStreamDestination: function () { var n = new __ANode(this); n.stream = {}; return n; },
  createScriptProcessor: function () { var n = new __ANode(this); n.onaudioprocess = null; return n; },
  createPeriodicWave: function () { return {}; },
  createIIRFilter: function () { return new BiquadFilterNode(this); },
  createBuffer: function (ch, len, rate) { return new AudioBuffer({ numberOfChannels: ch, length: len, sampleRate: rate }); },
  decodeAudioData: function (data, ok, bad) {
    var u8 = data instanceof ArrayBuffer ? new Uint8Array(data) : (data && data.buffer ? new Uint8Array(data.buffer, data.byteOffset || 0, data.byteLength) : null);
    var id = __sndFromBytes(u8), buf;
    if (id >= 0) buf = __bufFromSnd(id);
    else {
      __auWarn('dec', 'decodeAudioData: formato nao reconhecido (so arquivos do jogo e WAV) - som mudo');
      buf = new AudioBuffer({ numberOfChannels: 1, length: 1, sampleRate: this.sampleRate });
    }
    return new Promise(function (res) { setTimeout(function () { if (ok) { try { ok(buf); } catch (e) { __reportError(e); } } res(buf); }, 0); });
  },
  resume: function () { if (this._susp) { this._t0 = N.now() - this._held * 1000; this._susp = false; } this._setState('running'); return Promise.resolve(); },
  suspend: function () { if (!this._susp) { this._held = this.currentTime; this._susp = true; } this._setState('suspended'); return Promise.resolve(); },
  close: function () { this.suspend(); this._setState('closed'); return Promise.resolve(); },
  _setState: function (s) { if (this.state !== s) { this.state = s; this.dispatchEvent(new Event('statechange')); } },
  getOutputTimestamp: function () { return { contextTime: this.currentTime, performanceTime: performance.now() }; },
  addEventListener: __ANode.prototype.addEventListener, removeEventListener: __ANode.prototype.removeEventListener, dispatchEvent: __ANode.prototype.dispatchEvent
};
G.AudioContext = G.webkitAudioContext = AudioContext; G.BaseAudioContext = AudioContext;
G.OfflineAudioContext = G.webkitOfflineAudioContext = function (ch, len, rate) {
  var c = new AudioContext(); if (typeof ch === 'object') { len = ch.length; rate = ch.sampleRate; ch = ch.numberOfChannels; }
  c.length = len; c.startRendering = function () { var b = c.createBuffer(ch || 2, len || 1, rate || 44100); if (c.oncomplete) setTimeout(function () { c.oncomplete({ renderedBuffer: b }); }, 0); return Promise.resolve(b); };
  return c;
};
[['GainNode', GainNode], ['StereoPannerNode', StereoPannerNode], ['PannerNode', PannerNode], ['BiquadFilterNode', BiquadFilterNode], ['DynamicsCompressorNode', DynamicsCompressorNode],
 ['DelayNode', DelayNode], ['ConvolverNode', ConvolverNode], ['WaveShaperNode', WaveShaperNode], ['AnalyserNode', AnalyserNode], ['AudioBufferSourceNode', AudioBufferSourceNode],
 ['OscillatorNode', OscillatorNode], ['ConstantSourceNode', ConstantSourceNode], ['ChannelSplitterNode', ChannelSplitterNode], ['ChannelMergerNode', ChannelMergerNode],
 ['MediaElementAudioSourceNode', MediaElementAudioSourceNode], ['AudioScheduledSourceNode', __AScheduled]].forEach(function (p) { G[p[0]] = p[1]; });

/* chamado todo quadro pelo laco principal */
var __auTU = 0;
function __auTick(now) {
  if (!__auEls.length && !__auSrcs.length) return;
  for (var i = __auEls.length - 1; i >= 0; i--) {
    var el = __auEls[i];
    if (el._v < 0 || el._paused) { if (el._v < 0) __auEls.splice(i, 1); continue; }
    var pos = N.vPos(el._v);
    if (pos < 0) {
      el._v = -1; el._paused = true; el._ended = true; el._off = 0; __auEls.splice(i, 1);
      __auFire(el, 'timeupdate'); __auFire(el, 'pause'); __auFire(el, 'ended');
      continue;
    }
    var g = __auElGain(el);
    if (Math.abs(g - el._sg) > 1e-4 || el._rate !== el._sr || el._pan !== el._sp) { N.vSet(el._v, g, el._pan || 0, el._rate); el._sg = g; el._sr = el._rate; el._sp = el._pan; }
    if (now - el._tu > 250) { el._tu = now; __auFire(el, 'timeupdate'); }
  }
  var list = __auSrcs.slice();
  for (var j = 0; j < list.length; j++) { var s = list[j]; __auSrcTick(s, s.context.currentTime); }
}
