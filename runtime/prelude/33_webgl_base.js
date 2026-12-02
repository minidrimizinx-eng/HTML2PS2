/* 33_webgl_base.js (v2.1.1) - parte do WebGL que fica sempre carregada.
 * O WebGL de verdade (34_glsl + 35_webgl + 36_svm, ~200 KB de codigo) e um pedaco sob demanda:
 * so e compilado quando o jogo usa WebGL (ps2.json "webgl" ou deteccao automatica do compilador).
 * Jogos 2D ganham varias centenas de KB de RAM livre no PS2. */
var __glFrame = 0;
var __glOn = MANIFEST.webgl === true;   /* ps2.json "webgl" ou deteccao automatica */
var __glImpl = null;
function __glGetContext(canvas, type, attrs) {
  if (!__glOn) {
    if (!canvas._glWarn) { canvas._glWarn = true; console.warn('WebGL desligado (ps2.json: "webgl": false)'); }
    return null;
  }
  
  if (!__glImpl) __lazyLoad('webgl');
  return __glImpl(canvas, type, attrs);
}
if (__glOn) __lazyLoad('webgl');   /* compila ja no boot, na mesma ordem de antes */
else {
  /* sem WebGL: so as classes (deteccao de recursos das bibliotecas continua igual a v2.0) */
  G.WebGLObject = function WebGLObject() {};
  ['WebGLBuffer', 'WebGLTexture', 'WebGLProgram', 'WebGLShader', 'WebGLFramebuffer', 'WebGLRenderbuffer', 'WebGLVertexArrayObject', 'WebGLQuery', 'WebGLSampler', 'WebGLSync', 'WebGLTransformFeedback'].forEach(function (n) {
    G[n] = function () {}; G[n].prototype = Object.create(G.WebGLObject.prototype); G[n].prototype.constructor = G[n];
  });
  G.WebGLUniformLocation = function WebGLUniformLocation() {};
  G.WebGLActiveInfo = function WebGLActiveInfo(name, size, type) { this.name = name; this.size = size; this.type = type; };
  G.WebGLShaderPrecisionFormat = function WebGLShaderPrecisionFormat() { this.rangeMin = 127; this.rangeMax = 127; this.precision = 23; };
  G.WebGLContextEvent = function WebGLContextEvent(type, init) { Event.call(this, type, init); this.statusMessage = (init && init.statusMessage) || ''; };
  G.WebGLRenderingContext = function WebGLRenderingContext() { throw new TypeError('Illegal constructor'); };
  G.WebGL2RenderingContext = function WebGL2RenderingContext() { throw new TypeError('Illegal constructor'); };
  G.WebGL2RenderingContext.prototype = Object.create(G.WebGLRenderingContext.prototype);
}
