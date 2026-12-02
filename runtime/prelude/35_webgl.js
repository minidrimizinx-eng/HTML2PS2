/* 35_webgl.js - WebGL 1 / WebGL 2 sobre o GS do PS2.
 * Vertex shader roda em JS (compilado de GLSL); a rasterizacao, o Z-buffer, a mistura (blend) e a
 * textura perspectiva-correta sao feitos pelo hardware do GS.
 */
/* __glFrame e __glOn ficam em 33_webgl_base.js (fora do pedaco sob demanda) */

var __GLENUM = {};
('DEPTH_BUFFER_BIT=100 STENCIL_BUFFER_BIT=400 COLOR_BUFFER_BIT=4000 POINTS=0 LINES=1 LINE_LOOP=2 LINE_STRIP=3 TRIANGLES=4 ' +
  'TRIANGLE_STRIP=5 TRIANGLE_FAN=6 ZERO=0 ONE=1 SRC_COLOR=300 ONE_MINUS_SRC_COLOR=301 SRC_ALPHA=302 ONE_MINUS_SRC_ALPHA=303 ' +
  'DST_ALPHA=304 ONE_MINUS_DST_ALPHA=305 DST_COLOR=306 ONE_MINUS_DST_COLOR=307 SRC_ALPHA_SATURATE=308 FUNC_ADD=8006 ' +
  'BLEND_EQUATION=8009 BLEND_EQUATION_RGB=8009 BLEND_EQUATION_ALPHA=883D FUNC_SUBTRACT=800A FUNC_REVERSE_SUBTRACT=800B ' +
  'BLEND_DST_RGB=80C8 BLEND_SRC_RGB=80C9 BLEND_DST_ALPHA=80CA BLEND_SRC_ALPHA=80CB CONSTANT_COLOR=8001 ' +
  'ONE_MINUS_CONSTANT_COLOR=8002 CONSTANT_ALPHA=8003 ONE_MINUS_CONSTANT_ALPHA=8004 BLEND_COLOR=8005 ARRAY_BUFFER=8892 ' +
  'ELEMENT_ARRAY_BUFFER=8893 ARRAY_BUFFER_BINDING=8894 ELEMENT_ARRAY_BUFFER_BINDING=8895 STREAM_DRAW=88E0 STATIC_DRAW=88E4 ' +
  'DYNAMIC_DRAW=88E8 BUFFER_SIZE=8764 BUFFER_USAGE=8765 CURRENT_VERTEX_ATTRIB=8626 FRONT=404 BACK=405 FRONT_AND_BACK=408 ' +
  'CULL_FACE=B44 BLEND=BE2 DITHER=BD0 STENCIL_TEST=B90 DEPTH_TEST=B71 SCISSOR_TEST=C11 POLYGON_OFFSET_FILL=8037 ' +
  'SAMPLE_ALPHA_TO_COVERAGE=809E SAMPLE_COVERAGE=80A0 NO_ERROR=0 INVALID_ENUM=500 INVALID_VALUE=501 INVALID_OPERATION=502 ' +
  'OUT_OF_MEMORY=505 CW=900 CCW=901 LINE_WIDTH=B21 ALIASED_POINT_SIZE_RANGE=846D ALIASED_LINE_WIDTH_RANGE=846E ' +
  'CULL_FACE_MODE=B45 FRONT_FACE=B46 DEPTH_RANGE=B70 DEPTH_WRITEMASK=B72 DEPTH_CLEAR_VALUE=B73 DEPTH_FUNC=B74 ' +
  'STENCIL_CLEAR_VALUE=B91 STENCIL_FUNC=B92 STENCIL_FAIL=B94 STENCIL_PASS_DEPTH_FAIL=B95 STENCIL_PASS_DEPTH_PASS=B96 ' +
  'STENCIL_REF=B97 STENCIL_VALUE_MASK=B93 STENCIL_WRITEMASK=B98 STENCIL_BACK_FUNC=8800 STENCIL_BACK_FAIL=8801 ' +
  'STENCIL_BACK_PASS_DEPTH_FAIL=8802 STENCIL_BACK_PASS_DEPTH_PASS=8803 STENCIL_BACK_REF=8CA3 STENCIL_BACK_VALUE_MASK=8CA4 ' +
  'STENCIL_BACK_WRITEMASK=8CA5 VIEWPORT=BA2 SCISSOR_BOX=C10 COLOR_CLEAR_VALUE=C22 COLOR_WRITEMASK=C23 UNPACK_ALIGNMENT=CF5 ' +
  'PACK_ALIGNMENT=D05 MAX_TEXTURE_SIZE=D33 MAX_VIEWPORT_DIMS=D3A SUBPIXEL_BITS=D50 RED_BITS=D52 GREEN_BITS=D53 BLUE_BITS=D54 ' +
  'ALPHA_BITS=D55 DEPTH_BITS=D56 STENCIL_BITS=D57 POLYGON_OFFSET_UNITS=2A00 POLYGON_OFFSET_FACTOR=8038 TEXTURE_BINDING_2D=8069 ' +
  'SAMPLE_BUFFERS=80A8 SAMPLES=80A9 SAMPLE_COVERAGE_VALUE=80AA SAMPLE_COVERAGE_INVERT=80AB COMPRESSED_TEXTURE_FORMATS=86A3 ' +
  'DONT_CARE=1100 FASTEST=1101 NICEST=1102 GENERATE_MIPMAP_HINT=8192 BYTE=1400 UNSIGNED_BYTE=1401 SHORT=1402 UNSIGNED_SHORT=1403 ' +
  'INT=1404 UNSIGNED_INT=1405 FLOAT=1406 DEPTH_COMPONENT=1902 ALPHA=1906 RGB=1907 RGBA=1908 LUMINANCE=1909 LUMINANCE_ALPHA=190A ' +
  'UNSIGNED_SHORT_4_4_4_4=8033 UNSIGNED_SHORT_5_5_5_1=8034 UNSIGNED_SHORT_5_6_5=8363 FRAGMENT_SHADER=8B30 VERTEX_SHADER=8B31 ' +
  'MAX_VERTEX_ATTRIBS=8869 MAX_VERTEX_UNIFORM_VECTORS=8DFB MAX_VARYING_VECTORS=8DFC MAX_COMBINED_TEXTURE_IMAGE_UNITS=8B4D ' +
  'MAX_VERTEX_TEXTURE_IMAGE_UNITS=8B4C MAX_TEXTURE_IMAGE_UNITS=8872 MAX_FRAGMENT_UNIFORM_VECTORS=8DFD SHADER_TYPE=8B4F ' +
  'DELETE_STATUS=8B80 LINK_STATUS=8B82 VALIDATE_STATUS=8B83 ATTACHED_SHADERS=8B85 ACTIVE_UNIFORMS=8B86 ACTIVE_ATTRIBUTES=8B89 ' +
  'SHADING_LANGUAGE_VERSION=8B8C CURRENT_PROGRAM=8B8D NEVER=200 LESS=201 EQUAL=202 LEQUAL=203 GREATER=204 NOTEQUAL=205 ' +
  'GEQUAL=206 ALWAYS=207 KEEP=1E00 REPLACE=1E01 INCR=1E02 DECR=1E03 INVERT=150A INCR_WRAP=8507 DECR_WRAP=8508 VENDOR=1F00 ' +
  'RENDERER=1F01 VERSION=1F02 NEAREST=2600 LINEAR=2601 NEAREST_MIPMAP_NEAREST=2700 LINEAR_MIPMAP_NEAREST=2701 ' +
  'NEAREST_MIPMAP_LINEAR=2702 LINEAR_MIPMAP_LINEAR=2703 TEXTURE_MAG_FILTER=2800 TEXTURE_MIN_FILTER=2801 TEXTURE_WRAP_S=2802 ' +
  'TEXTURE_WRAP_T=2803 TEXTURE_2D=DE1 TEXTURE=1702 TEXTURE_CUBE_MAP=8513 TEXTURE_BINDING_CUBE_MAP=8514 ' +
  'TEXTURE_CUBE_MAP_POSITIVE_X=8515 TEXTURE_CUBE_MAP_NEGATIVE_X=8516 TEXTURE_CUBE_MAP_POSITIVE_Y=8517 ' +
  'TEXTURE_CUBE_MAP_NEGATIVE_Y=8518 TEXTURE_CUBE_MAP_POSITIVE_Z=8519 TEXTURE_CUBE_MAP_NEGATIVE_Z=851A ' +
  'MAX_CUBE_MAP_TEXTURE_SIZE=851C TEXTURE0=84C0 ACTIVE_TEXTURE=84E0 REPEAT=2901 CLAMP_TO_EDGE=812F MIRRORED_REPEAT=8370 ' +
  'FLOAT_VEC2=8B50 FLOAT_VEC3=8B51 FLOAT_VEC4=8B52 INT_VEC2=8B53 INT_VEC3=8B54 INT_VEC4=8B55 BOOL=8B56 BOOL_VEC2=8B57 ' +
  'BOOL_VEC3=8B58 BOOL_VEC4=8B59 FLOAT_MAT2=8B5A FLOAT_MAT3=8B5B FLOAT_MAT4=8B5C SAMPLER_2D=8B5E SAMPLER_CUBE=8B60 ' +
  'VERTEX_ATTRIB_ARRAY_ENABLED=8622 VERTEX_ATTRIB_ARRAY_SIZE=8623 VERTEX_ATTRIB_ARRAY_STRIDE=8624 VERTEX_ATTRIB_ARRAY_TYPE=8625 ' +
  'VERTEX_ATTRIB_ARRAY_NORMALIZED=886A VERTEX_ATTRIB_ARRAY_POINTER=8645 VERTEX_ATTRIB_ARRAY_BUFFER_BINDING=889F ' +
  'IMPLEMENTATION_COLOR_READ_TYPE=8B9A IMPLEMENTATION_COLOR_READ_FORMAT=8B9B COMPILE_STATUS=8B81 LOW_FLOAT=8DF0 ' +
  'MEDIUM_FLOAT=8DF1 HIGH_FLOAT=8DF2 LOW_INT=8DF3 MEDIUM_INT=8DF4 HIGH_INT=8DF5 FRAMEBUFFER=8D40 RENDERBUFFER=8D41 RGBA4=8056 ' +
  'RGB5_A1=8057 RGB565=8D62 DEPTH_COMPONENT16=81A5 STENCIL_INDEX8=8D48 DEPTH_STENCIL=84F9 RENDERBUFFER_WIDTH=8D42 ' +
  'RENDERBUFFER_HEIGHT=8D43 RENDERBUFFER_INTERNAL_FORMAT=8D44 FRAMEBUFFER_ATTACHMENT_OBJECT_TYPE=8CD0 ' +
  'FRAMEBUFFER_ATTACHMENT_OBJECT_NAME=8CD1 COLOR_ATTACHMENT0=8CE0 DEPTH_ATTACHMENT=8D00 STENCIL_ATTACHMENT=8D20 ' +
  'DEPTH_STENCIL_ATTACHMENT=821A NONE=0 FRAMEBUFFER_COMPLETE=8CD5 FRAMEBUFFER_INCOMPLETE_ATTACHMENT=8CD6 ' +
  'FRAMEBUFFER_UNSUPPORTED=8CDD FRAMEBUFFER_BINDING=8CA6 RENDERBUFFER_BINDING=8CA7 MAX_RENDERBUFFER_SIZE=84E8 ' +
  'INVALID_FRAMEBUFFER_OPERATION=506 UNPACK_FLIP_Y_WEBGL=9240 UNPACK_PREMULTIPLY_ALPHA_WEBGL=9241 CONTEXT_LOST_WEBGL=9242 ' +
  'UNPACK_COLORSPACE_CONVERSION_WEBGL=9243 BROWSER_DEFAULT_WEBGL=9244 ' +
  /* WebGL 2 */
  'READ_BUFFER=C02 UNPACK_ROW_LENGTH=CF2 UNPACK_SKIP_ROWS=CF3 UNPACK_SKIP_PIXELS=CF4 PACK_ROW_LENGTH=D02 TEXTURE_BINDING_3D=806A ' +
  'TEXTURE_3D=806F TEXTURE_2D_ARRAY=8C1A TEXTURE_WRAP_R=8072 MAX_3D_TEXTURE_SIZE=8073 UNSIGNED_INT_2_10_10_10_REV=8368 ' +
  'MAX_ELEMENTS_VERTICES=80E8 MAX_ELEMENTS_INDICES=80E9 TEXTURE_MIN_LOD=813A TEXTURE_MAX_LOD=813B TEXTURE_BASE_LEVEL=813C ' +
  'TEXTURE_MAX_LEVEL=813D MIN=8007 MAX=8008 DEPTH_COMPONENT24=81A6 MAX_TEXTURE_LOD_BIAS=84FD TEXTURE_COMPARE_MODE=884C ' +
  'TEXTURE_COMPARE_FUNC=884D CURRENT_QUERY=8865 QUERY_RESULT=8866 QUERY_RESULT_AVAILABLE=8867 STREAM_READ=88E1 STREAM_COPY=88E2 ' +
  'STATIC_READ=88E5 STATIC_COPY=88E6 DYNAMIC_READ=88E9 DYNAMIC_COPY=88EA MAX_DRAW_BUFFERS=8824 DRAW_BUFFER0=8825 ' +
  'MAX_FRAGMENT_UNIFORM_COMPONENTS=8B49 MAX_VERTEX_UNIFORM_COMPONENTS=8B4A SAMPLER_3D=8B5F SAMPLER_2D_SHADOW=8B62 ' +
  'FRAGMENT_SHADER_DERIVATIVE_HINT=8B8B PIXEL_PACK_BUFFER=88EB PIXEL_UNPACK_BUFFER=88EC FLOAT_MAT2x3=8B65 FLOAT_MAT2x4=8B66 ' +
  'FLOAT_MAT3x2=8B67 FLOAT_MAT3x4=8B68 FLOAT_MAT4x2=8B69 FLOAT_MAT4x3=8B6A SRGB=8C40 SRGB8=8C41 SRGB8_ALPHA8=8C43 ' +
  'COMPARE_REF_TO_TEXTURE=884E RGBA32F=8814 RGB32F=8815 RGBA16F=881A RGB16F=881B VERTEX_ATTRIB_ARRAY_INTEGER=88FD ' +
  'MAX_ARRAY_TEXTURE_LAYERS=88FF MIN_PROGRAM_TEXEL_OFFSET=8904 MAX_PROGRAM_TEXEL_OFFSET=8905 MAX_VARYING_COMPONENTS=8B4B ' +
  'TEXTURE_BINDING_2D_ARRAY=8C1D R11F_G11F_B10F=8C3A UNSIGNED_INT_10F_11F_11F_REV=8C3B RGB9_E5=8C3D ' +
  'UNSIGNED_INT_5_9_9_9_REV=8C3E TRANSFORM_FEEDBACK_BUFFER_MODE=8C7F INTERLEAVED_ATTRIBS=8C8C SEPARATE_ATTRIBS=8C8D ' +
  'TRANSFORM_FEEDBACK_BUFFER=8C8E RASTERIZER_DISCARD=8C89 RGBA32UI=8D70 RGB32UI=8D71 RGBA16UI=8D76 RGB16UI=8D77 RGBA8UI=8D7C ' +
  'RGB8UI=8D7D RGBA32I=8D82 RGB32I=8D83 RGBA16I=8D88 RGB16I=8D89 RGBA8I=8D8E RGB8I=8D8F RED_INTEGER=8D94 RGB_INTEGER=8D98 ' +
  'RGBA_INTEGER=8D99 SAMPLER_2D_ARRAY=8DC1 SAMPLER_2D_ARRAY_SHADOW=8DC4 SAMPLER_CUBE_SHADOW=8DC5 UNSIGNED_INT_VEC2=8DC6 ' +
  'UNSIGNED_INT_VEC3=8DC7 UNSIGNED_INT_VEC4=8DC8 INT_SAMPLER_2D=8DCA UNSIGNED_INT_SAMPLER_2D=8DD2 DEPTH_COMPONENT32F=8CAC ' +
  'DEPTH32F_STENCIL8=8CAD FLOAT_32_UNSIGNED_INT_24_8_REV=8DAD FRAMEBUFFER_ATTACHMENT_COLOR_ENCODING=8210 ' +
  'FRAMEBUFFER_ATTACHMENT_COMPONENT_TYPE=8211 FRAMEBUFFER_DEFAULT=8218 UNSIGNED_INT_24_8=84FA DEPTH24_STENCIL8=88F0 ' +
  'UNSIGNED_NORMALIZED=8C17 DRAW_FRAMEBUFFER_BINDING=8CA6 READ_FRAMEBUFFER=8CA8 DRAW_FRAMEBUFFER=8CA9 ' +
  'READ_FRAMEBUFFER_BINDING=8CAA RENDERBUFFER_SAMPLES=8CAB MAX_COLOR_ATTACHMENTS=8CDF COLOR_ATTACHMENT1=8CE1 ' +
  'FRAMEBUFFER_INCOMPLETE_MULTISAMPLE=8D56 MAX_SAMPLES=8D57 HALF_FLOAT=140B RG=8227 RG_INTEGER=8228 R8=8229 RG8=822B ' +
  'R16F=822D R32F=822E RG16F=822F RG32F=8230 R8I=8231 R8UI=8232 R16I=8233 R16UI=8234 R32I=8235 R32UI=8236 RG8I=8237 RG8UI=8238 ' +
  'VERTEX_ARRAY_BINDING=85B5 R8_SNORM=8F94 RG8_SNORM=8F95 RGB8_SNORM=8F96 RGBA8_SNORM=8F97 SIGNED_NORMALIZED=8F9C ' +
  'COPY_READ_BUFFER=8F36 COPY_WRITE_BUFFER=8F37 UNIFORM_BUFFER=8A11 UNIFORM_BUFFER_BINDING=8A28 ' +
  'MAX_UNIFORM_BUFFER_BINDINGS=8A2F MAX_UNIFORM_BLOCK_SIZE=8A30 UNIFORM_BUFFER_OFFSET_ALIGNMENT=8A34 ACTIVE_UNIFORM_BLOCKS=8A36 ' +
  'UNIFORM_TYPE=8A37 UNIFORM_SIZE=8A38 UNIFORM_BLOCK_INDEX=8A3A UNIFORM_OFFSET=8A3B INVALID_INDEX=FFFFFFFF ' +
  'MAX_VERTEX_OUTPUT_COMPONENTS=9122 MAX_FRAGMENT_INPUT_COMPONENTS=9125 MAX_SERVER_WAIT_TIMEOUT=9111 OBJECT_TYPE=9112 ' +
  'SYNC_CONDITION=9113 SYNC_STATUS=9114 SYNC_FLAGS=9115 SYNC_FENCE=9116 SYNC_GPU_COMMANDS_COMPLETE=9117 UNSIGNALED=9118 ' +
  'SIGNALED=9119 ALREADY_SIGNALED=911A TIMEOUT_EXPIRED=911B CONDITION_SATISFIED=911C WAIT_FAILED=911D ' +
  'SYNC_FLUSH_COMMANDS_BIT=1 VERTEX_ATTRIB_ARRAY_DIVISOR=88FE ANY_SAMPLES_PASSED=8C2F ANY_SAMPLES_PASSED_CONSERVATIVE=8D6A ' +
  'SAMPLER_BINDING=8919 RGB10_A2UI=906F INT_2_10_10_10_REV=8D9F TRANSFORM_FEEDBACK=8E22 TRANSFORM_FEEDBACK_BINDING=8E25 ' +
  'TEXTURE_IMMUTABLE_FORMAT=912F MAX_ELEMENT_INDEX=8D6B TEXTURE_IMMUTABLE_LEVELS=82DF RED=1903 RGB8=8051 RGBA8=8058 RGB10_A2=8059 ' +
  'TIMEOUT_IGNORED=-1 MAX_CLIENT_WAIT_TIMEOUT_WEBGL=9247').split(' ').forEach(function (kv) {
  var p = kv.split('='); __GLENUM[p[0]] = p[1] === '-1' ? -1 : parseInt(p[1], 16);
});

function __glTypeEnum(t) {
  var M = { 'float': 0x1406, vec2: 0x8B50, vec3: 0x8B51, vec4: 0x8B52, 'int': 0x1404, ivec2: 0x8B53, ivec3: 0x8B54, ivec4: 0x8B55, bool: 0x8B56, bvec2: 0x8B57, bvec3: 0x8B58, bvec4: 0x8B59, mat2: 0x8B5A, mat3: 0x8B5B, mat4: 0x8B5C, sampler2D: 0x8B5E, samplerCube: 0x8B60, sampler3D: 0x8B5F, sampler2DShadow: 0x8B62, sampler2DArray: 0x8DC1, samplerCubeShadow: 0x8DC5, sampler2DArrayShadow: 0x8DC4, mat2x3: 0x8B65, mat2x4: 0x8B66, mat3x2: 0x8B67, mat3x4: 0x8B68, mat4x2: 0x8B69, mat4x3: 0x8B6A };
  return M[t] || 0x1406;
}

/* objetos */
G.WebGLObject = function () {};
['WebGLBuffer', 'WebGLTexture', 'WebGLProgram', 'WebGLShader', 'WebGLFramebuffer', 'WebGLRenderbuffer', 'WebGLVertexArrayObject', 'WebGLQuery', 'WebGLSampler', 'WebGLSync', 'WebGLTransformFeedback'].forEach(function (n) {
  G[n] = function () {}; G[n].prototype = Object.create(G.WebGLObject.prototype); G[n].prototype.constructor = G[n];
});
G.WebGLUniformLocation = function () {};
G.WebGLActiveInfo = function (name, size, type) { this.name = name; this.size = size; this.type = type; };
G.WebGLShaderPrecisionFormat = function () { this.rangeMin = 127; this.rangeMax = 127; this.precision = 23; };
G.WebGLContextEvent = function (type, init) { Event.call(this, type, init); this.statusMessage = (init && init.statusMessage) || ''; };

function __glNewVao() {
  var a = [];
  for (var i = 0; i < 16; i++) a.push({ en: false, buf: null, size: 4, type: 0x1406, norm: false, stride: 0, off: 0, div: 0 });
  var v = new WebGLVertexArrayObject(); v._a = a; v._elem = null;
  return v;
}

/* buffers: copia dos bytes + visoes tipadas sob demanda */
function __glBufView(b, kind) {
  var c = b._views[kind];
  if (c) return c;
  var d = b._data, n;
  switch (kind) {
    case 'f32': n = d.byteLength >> 2; c = new Float32Array(d.buffer, 0, n); break;
    case 'u16': c = new Uint16Array(d.buffer, 0, d.byteLength >> 1); break;
    case 'u32': c = new Uint32Array(d.buffer, 0, d.byteLength >> 2); break;
    case 'dv': c = new DataView(d.buffer, 0, d.byteLength); break;
  }
  b._views[kind] = c;
  return c;
}
function __glBytes(src) {
  if (src instanceof ArrayBuffer) return new Uint8Array(src);
  if (src && src.buffer instanceof ArrayBuffer) return new Uint8Array(src.buffer, src.byteOffset || 0, src.byteLength);
  if (Array.isArray(src)) return new Uint8Array(new Float32Array(src).buffer);
  return new Uint8Array(0);
}

/* ---------------- contexto ---------------- */
function WebGLRenderingContext() { throw new TypeError('Illegal constructor'); }
function WebGL2RenderingContext() { throw new TypeError('Illegal constructor'); }
G.WebGLRenderingContext = WebGLRenderingContext;
G.WebGL2RenderingContext = WebGL2RenderingContext;
var GLP = WebGLRenderingContext.prototype;
WebGL2RenderingContext.prototype = Object.create(GLP);
WebGL2RenderingContext.prototype.constructor = WebGL2RenderingContext;
for (var __k in __GLENUM) { GLP[__k] = __GLENUM[__k]; WebGLRenderingContext[__k] = __GLENUM[__k]; WebGL2RenderingContext[__k] = __GLENUM[__k]; }

function __glCreate(canvas, attrs, v2) {
  var gl = Object.create(v2 ? WebGL2RenderingContext.prototype : GLP);
  attrs = attrs || {};
  gl.canvas = canvas;
  gl._v2 = !!v2;
  gl._attrs = { alpha: attrs.alpha !== false, depth: attrs.depth !== false, stencil: !!attrs.stencil, antialias: false, premultipliedAlpha: attrs.premultipliedAlpha !== false, preserveDrawingBuffer: !!attrs.preserveDrawingBuffer, powerPreference: 'default', failIfMajorPerformanceCaveat: false, desynchronized: false, xrCompatible: false };
  gl._err = 0;
  gl._clearColor = [0, 0, 0, 0]; gl._clearDepth = 1; gl._clearStencil = 0;
  gl._caps = {}; gl._caps[0x0BD0] = true;
  gl._bsrc = 1; gl._bdst = 0; gl._bsrcA = 1; gl._bdstA = 0; gl._beq = 0x8006; gl._blendColor = [0, 0, 0, 0];
  gl._depthFunc = 0x201; gl._depthMask = true; gl._colorMask = [true, true, true, true];
  gl._cullMode = 0x405; gl._frontFace = 0x901;
  gl._vp = [0, 0, canvas.width, canvas.height]; gl._sc = [0, 0, canvas.width, canvas.height]; gl._dr = [0, 1];
  gl._prog = null; gl._abuf = null;
  gl._defVao = __glNewVao(); gl._vao = gl._defVao;
  gl._cattr = []; for (var i = 0; i < 16; i++) gl._cattr.push([0, 0, 0, 1]);
  gl._units = []; for (var u = 0; u < 16; u++) gl._units.push({ t: null, c: null });
  gl._active = 0;
  gl._fb = null; gl._rb = null;
  gl._flipY = false; gl._premul = false; gl._align = 4;
  gl._lineW = 1; gl._lastFrame = -1; gl._clipKey = null;
  gl._ubufs = {};
  gl.drawingBufferColorSpace = 'srgb'; gl.unpackColorSpace = 'srgb';
  return gl;
}
Object.defineProperty(GLP, 'drawingBufferWidth', { get: function () { return this.canvas.width; } });
Object.defineProperty(GLP, 'drawingBufferHeight', { get: function () { return this.canvas.height; } });

GLP._seterr = function (e) { if (!this._err) this._err = e; };
GLP.getError = function () { var e = this._err; this._err = 0; return e; };
GLP.isContextLost = function () { return false; };
GLP.getContextAttributes = function () { return Object.assign({}, this._attrs); };
GLP.makeXRCompatible = function () { return Promise.resolve(); };
GLP.flush = GLP.finish = function () {};
GLP.hint = function () {};
GLP.commit = function () {};

var __GL_EXT = {
  OES_vertex_array_object: function (gl) { return { VERTEX_ARRAY_BINDING_OES: 0x85B5, createVertexArrayOES: function () { return GLP.createVertexArray.call(gl); }, bindVertexArrayOES: function (v) { GLP.bindVertexArray.call(gl, v); }, deleteVertexArrayOES: function (v) { if (GLP.deleteVertexArray) GLP.deleteVertexArray.call(gl, v); }, isVertexArrayOES: function (v) { return v instanceof WebGLVertexArrayObject; } }; },
  ANGLE_instanced_arrays: function (gl) { return { VERTEX_ATTRIB_ARRAY_DIVISOR_ANGLE: 0x88FE, drawArraysInstancedANGLE: function (m, f, c, n) { GLP.drawArraysInstanced.call(gl, m, f, c, n); }, drawElementsInstancedANGLE: function (m, c, t, o, n) { GLP.drawElementsInstanced.call(gl, m, c, t, o, n); }, vertexAttribDivisorANGLE: function (i, d) { GLP.vertexAttribDivisor.call(gl, i, d); } }; },
  OES_element_index_uint: function () { return {}; },
  OES_standard_derivatives: function () { return { FRAGMENT_SHADER_DERIVATIVE_HINT_OES: 0x8B8B }; },
  OES_texture_float: function () { return {}; },
  OES_texture_float_linear: function () { return {}; },
  OES_texture_half_float: function () { return { HALF_FLOAT_OES: 0x8D61 }; },
  OES_texture_half_float_linear: function () { return {}; },
  EXT_shader_texture_lod: function () { return {}; },
  EXT_frag_depth: function () { return {}; },
  EXT_blend_minmax: function () { return { MIN_EXT: 0x8007, MAX_EXT: 0x8008 }; },
  EXT_color_buffer_float: function () { return {}; },
  EXT_color_buffer_half_float: function () { return {}; },
  EXT_float_blend: function () { return {}; },
  WEBGL_depth_texture: function () { return { UNSIGNED_INT_24_8_WEBGL: 0x84FA }; },
  WEBGL_lose_context: function () { return { loseContext: function () {}, restoreContext: function () {} }; },
  WEBGL_debug_renderer_info: function () { return { UNMASKED_VENDOR_WEBGL: 0x9245, UNMASKED_RENDERER_WEBGL: 0x9246 }; },
  EXT_texture_filter_anisotropic: function () { return { TEXTURE_MAX_ANISOTROPY_EXT: 0x84FE, MAX_TEXTURE_MAX_ANISOTROPY_EXT: 0x84FF }; },
  WEBGL_draw_buffers: function () { return { COLOR_ATTACHMENT0_WEBGL: 0x8CE0, MAX_DRAW_BUFFERS_WEBGL: 0x8824, MAX_COLOR_ATTACHMENTS_WEBGL: 0x8CDF, drawBuffersWEBGL: function () {} }; }
};
GLP.getSupportedExtensions = function () { return Object.keys(__GL_EXT); };
GLP.getExtension = function (name) {
  var n = String(name).replace(/^(MOZ_|WEBKIT_)/, '');
  if (!__GL_EXT[n]) return null;
  this._ext = this._ext || {};
  return this._ext[n] || (this._ext[n] = __GL_EXT[n](this));
};
GLP.getShaderPrecisionFormat = function () { return new WebGLShaderPrecisionFormat(); };
GLP.getParameter = function (p) {
  var E = __GLENUM;
  switch (p) {
    case E.VENDOR: case 0x9245: return 'html2ps2';
    case E.RENDERER: case 0x9246: return 'PlayStation 2 Graphics Synthesizer';
    case E.VERSION: return this._v2 ? 'WebGL 2.0 (html2ps2)' : 'WebGL 1.0 (html2ps2)';
    case E.SHADING_LANGUAGE_VERSION: return this._v2 ? 'WebGL GLSL ES 3.00 (html2ps2)' : 'WebGL GLSL ES 1.0 (html2ps2)';
    case E.MAX_TEXTURE_SIZE: case E.MAX_RENDERBUFFER_SIZE: case E.MAX_CUBE_MAP_TEXTURE_SIZE: return 1024;
    case E.MAX_VIEWPORT_DIMS: return new Int32Array([1024, 1024]);
    case E.MAX_VERTEX_ATTRIBS: return 16;
    case E.MAX_TEXTURE_IMAGE_UNITS: case E.MAX_COMBINED_TEXTURE_IMAGE_UNITS: return 16;
    case E.MAX_VERTEX_TEXTURE_IMAGE_UNITS: return 4;
    case E.MAX_VERTEX_UNIFORM_VECTORS: case E.MAX_FRAGMENT_UNIFORM_VECTORS: return 1024;
    case E.MAX_VARYING_VECTORS: return 16;
    case E.MAX_VERTEX_UNIFORM_COMPONENTS: case E.MAX_FRAGMENT_UNIFORM_COMPONENTS: return 4096;
    case E.MAX_VARYING_COMPONENTS: case E.MAX_VERTEX_OUTPUT_COMPONENTS: case E.MAX_FRAGMENT_INPUT_COMPONENTS: return 64;
    case E.MAX_DRAW_BUFFERS: case E.MAX_COLOR_ATTACHMENTS: return 1;
    case E.MAX_SAMPLES: case E.SAMPLES: case E.SAMPLE_BUFFERS: return 0;
    case E.MAX_3D_TEXTURE_SIZE: case E.MAX_ARRAY_TEXTURE_LAYERS: return 256;
    case E.MAX_ELEMENT_INDEX: return 4294967295;
    case E.MAX_ELEMENTS_VERTICES: case E.MAX_ELEMENTS_INDICES: return 65536;
    case E.MAX_UNIFORM_BUFFER_BINDINGS: return 24;
    case E.MAX_UNIFORM_BLOCK_SIZE: return 16384;
    case E.UNIFORM_BUFFER_OFFSET_ALIGNMENT: return 256;
    case E.MAX_TEXTURE_LOD_BIAS: return 2;
    case 0x84FF: return 1;
    case E.ALIASED_LINE_WIDTH_RANGE: return new Float32Array([1, 1]);
    case E.ALIASED_POINT_SIZE_RANGE: return new Float32Array([1, 64]);
    case E.RED_BITS: case E.GREEN_BITS: case E.BLUE_BITS: case E.ALPHA_BITS: return 8;
    case E.DEPTH_BITS: return 16;
    case E.STENCIL_BITS: return 0;
    case E.SUBPIXEL_BITS: return 4;
    case E.VIEWPORT: return new Int32Array(this._vp);
    case E.SCISSOR_BOX: return new Int32Array(this._sc);
    case E.COLOR_CLEAR_VALUE: return new Float32Array(this._clearColor);
    case E.DEPTH_CLEAR_VALUE: return this._clearDepth;
    case E.DEPTH_RANGE: return new Float32Array(this._dr);
    case E.DEPTH_FUNC: return this._depthFunc;
    case E.DEPTH_WRITEMASK: return this._depthMask;
    case E.COLOR_WRITEMASK: return this._colorMask.slice();
    case E.CULL_FACE_MODE: return this._cullMode;
    case E.FRONT_FACE: return this._frontFace;
    case E.BLEND_SRC_RGB: return this._bsrc; case E.BLEND_DST_RGB: return this._bdst;
    case E.BLEND_SRC_ALPHA: return this._bsrcA; case E.BLEND_DST_ALPHA: return this._bdstA;
    case E.BLEND_EQUATION_RGB: case E.BLEND_EQUATION_ALPHA: return this._beq;
    case E.BLEND_COLOR: return new Float32Array(this._blendColor);
    case E.LINE_WIDTH: return this._lineW;
    case E.CURRENT_PROGRAM: return this._prog;
    case E.ARRAY_BUFFER_BINDING: return this._abuf;
    case E.ELEMENT_ARRAY_BUFFER_BINDING: return this._vao._elem;
    case E.VERTEX_ARRAY_BINDING: return this._vao === this._defVao ? null : this._vao;
    case E.FRAMEBUFFER_BINDING: case E.READ_FRAMEBUFFER_BINDING: return this._fb;
    case E.RENDERBUFFER_BINDING: return this._rb;
    case E.ACTIVE_TEXTURE: return 0x84C0 + this._active;
    case E.TEXTURE_BINDING_2D: return this._units[this._active].t;
    case E.TEXTURE_BINDING_CUBE_MAP: return this._units[this._active].c;
    case E.UNPACK_FLIP_Y_WEBGL: return this._flipY;
    case E.UNPACK_PREMULTIPLY_ALPHA_WEBGL: return this._premul;
    case E.UNPACK_ALIGNMENT: case E.PACK_ALIGNMENT: return this._align;
    case E.UNPACK_COLORSPACE_CONVERSION_WEBGL: return 0x9244;
    case E.IMPLEMENTATION_COLOR_READ_FORMAT: return E.RGBA;
    case E.IMPLEMENTATION_COLOR_READ_TYPE: return E.UNSIGNED_BYTE;
    case E.COMPRESSED_TEXTURE_FORMATS: return new Uint32Array(0);
    case E.STENCIL_WRITEMASK: case E.STENCIL_VALUE_MASK: case E.STENCIL_BACK_WRITEMASK: case E.STENCIL_BACK_VALUE_MASK: return 0xFF;
    case E.STENCIL_FUNC: case E.STENCIL_BACK_FUNC: return E.ALWAYS;
    case E.STENCIL_FAIL: case E.STENCIL_PASS_DEPTH_FAIL: case E.STENCIL_PASS_DEPTH_PASS: return E.KEEP;
    case E.STENCIL_REF: case E.STENCIL_CLEAR_VALUE: return 0;
    case E.GENERATE_MIPMAP_HINT: return E.DONT_CARE;
    case E.POLYGON_OFFSET_FACTOR: case E.POLYGON_OFFSET_UNITS: return 0;
  }
  if (this._caps[p] !== undefined) return !!this._caps[p];
  return null;
};

/* estado simples */
GLP.enable = function (c) { this._caps[c] = true; };
GLP.disable = function (c) { this._caps[c] = false; };
GLP.isEnabled = function (c) { return !!this._caps[c]; };
GLP.viewport = function (x, y, w, h) { this._vp = [x | 0, y | 0, w | 0, h | 0]; };
GLP.scissor = function (x, y, w, h) { this._sc = [x | 0, y | 0, w | 0, h | 0]; };
GLP.depthRange = function (n, f) { this._dr = [+n, +f]; };
GLP.clearColor = function (r, g, b, a) { this._clearColor = [+r, +g, +b, +a]; };
GLP.clearDepth = function (d) { this._clearDepth = +d; };
GLP.clearStencil = function (s) { this._clearStencil = s; };
GLP.blendFunc = function (s, d) { this._bsrc = this._bsrcA = s; this._bdst = this._bdstA = d; };
GLP.blendFuncSeparate = function (s, d, sa, da) { this._bsrc = s; this._bdst = d; this._bsrcA = sa; this._bdstA = da; };
GLP.blendEquation = GLP.blendEquationSeparate = function (e) { this._beq = e; };
GLP.blendColor = function (r, g, b, a) { this._blendColor = [r, g, b, a]; };
GLP.depthFunc = function (f) { this._depthFunc = f; };
GLP.depthMask = function (m) { this._depthMask = !!m; };
GLP.colorMask = function (r, g, b, a) { this._colorMask = [!!r, !!g, !!b, !!a]; };
GLP.cullFace = function (m) { this._cullMode = m; };
GLP.frontFace = function (m) { this._frontFace = m; };
GLP.lineWidth = function (w) { this._lineW = +w || 1; };
GLP.polygonOffset = GLP.sampleCoverage = function () {};
GLP.stencilFunc = GLP.stencilFuncSeparate = GLP.stencilOp = GLP.stencilOpSeparate = GLP.stencilMask = GLP.stencilMaskSeparate = function () {};
GLP.pixelStorei = function (p, v) {
  if (p === 0x9240) this._flipY = !!v;
  else if (p === 0x9241) this._premul = !!v;
  else if (p === 0x0CF5) this._align = v;
};

/* ---------- buffers ---------- */
GLP.createBuffer = function () { var b = new WebGLBuffer(); b._data = new Uint8Array(0); b._size = 0; b._views = {}; b._usage = 0x88E4; return b; };
GLP.deleteBuffer = function (b) { if (b) { b._data = new Uint8Array(0); b._size = 0; b._views = {}; } };
/* buffers crescem sob demanda: bufferData(tamanho) ou dados zerados nao alocam nada ate o jogo escrever.
   (Phaser cria ~10 buffers de 688 KB quase vazios - no PS2 isso esgotava a memoria) */
function __glBufGrow(b, need) {
  if (need <= b._data.length) return;
  var n = Math.min(b._size, Math.max(need, b._data.length * 2, 4096));
  var d = new Uint8Array(n); d.set(b._data); b._data = d; b._views = {};
}
GLP.isBuffer = function (b) { return b instanceof WebGLBuffer; };
GLP._bufFor = function (t) { return t === 0x8893 ? this._vao._elem : t === 0x8892 ? this._abuf : (this._ubufs[t] || null); };
GLP.bindBuffer = function (t, b) {
  if (t === 0x8893) this._vao._elem = b;
  else if (t === 0x8892) this._abuf = b;
  else this._ubufs[t] = b;
};
GLP.bindBufferBase = function (t, i, b) { this.bindBuffer(t, b); if (t === 0x8A11) (this._ubo || (this._ubo = []))[i] = b ? { b: b, off: 0 } : null; };
GLP.bindBufferRange = function (t, i, b, off) { this.bindBuffer(t, b); if (t === 0x8A11) (this._ubo || (this._ubo = []))[i] = b ? { b: b, off: off | 0 } : null; };
GLP.bufferData = function (t, src, usage, srcOff, len) {
  var b = this._bufFor(t); if (!b) { this._seterr(0x502); return; }
  if (typeof src === 'number') { b._size = Math.max(0, src | 0); b._data = new Uint8Array(0); }
  else {
    var by = __glBytes(src);
    if (srcOff !== undefined && src && src.BYTES_PER_ELEMENT) { var bpe = src.BYTES_PER_ELEMENT; by = by.subarray(srcOff * bpe, len ? (srcOff + len) * bpe : by.length); }
    b._size = by.length;
    if (by.length > 65536 && N.allZero && N.allZero(by)) b._data = new Uint8Array(0);
    else { b._data = new Uint8Array(by.length); b._data.set(by); }
    b._ver = (b._ver | 0) + 1;
  }
  b._views = {}; b._usage = usage;
};
GLP.bufferSubData = function (t, off, src, srcOff, len) {
  var b = this._bufFor(t); if (!b) { this._seterr(0x502); return; }
  var by = __glBytes(src);
  if (srcOff !== undefined && src && src.BYTES_PER_ELEMENT) { var bpe = src.BYTES_PER_ELEMENT; by = by.subarray(srcOff * bpe, len ? (srcOff + len) * bpe : by.length); }
  if (off + by.length > b._size) { this._seterr(0x501); return; }
  __glBufGrow(b, off + by.length);
  b._data.set(by, off); b._ver = (b._ver | 0) + 1;
};
GLP.getBufferParameter = function (t, p) { var b = this._bufFor(t); if (!b) return null; return p === 0x8764 ? b._size : b._usage; };
GLP.getBufferSubData = function (t, off, dst, dstOff, len) { var b = this._bufFor(t); if (!b) return; var by = __glBytes(dst); __glBufGrow(b, Math.min(b._size, off + by.length)); by.set(b._data.subarray(off, off + by.length)); };
GLP.copyBufferSubData = function (rt, wt, ro, wo, size) { var r = this._bufFor(rt), w = this._bufFor(wt); if (r && w) { __glBufGrow(r, Math.min(r._size, ro + size)); __glBufGrow(w, Math.min(w._size, wo + size)); w._data.set(r._data.subarray(ro, ro + size), wo); } };

/* ---------- atributos ---------- */
GLP.enableVertexAttribArray = function (i) { if (i >= 0 && i < 16) this._vao._a[i].en = true; };
GLP.disableVertexAttribArray = function (i) { if (i >= 0 && i < 16) this._vao._a[i].en = false; };
GLP.vertexAttribPointer = function (i, size, type, norm, stride, off) {
  if (i < 0 || i >= 16) { this._seterr(0x501); return; }
  var a = this._vao._a[i];
  a.buf = this._abuf; a.size = size; a.type = type; a.norm = !!norm; a.stride = stride; a.off = off;
};
GLP.vertexAttribIPointer = function (i, size, type, stride, off) { this.vertexAttribPointer(i, size, type, false, stride, off); };
GLP.vertexAttribDivisor = function (i, d) { if (i >= 0 && i < 16) this._vao._a[i].div = d; };
GLP.vertexAttrib1f = function (i, x) { this._cattr[i] = [x, 0, 0, 1]; };
GLP.vertexAttrib2f = function (i, x, y) { this._cattr[i] = [x, y, 0, 1]; };
GLP.vertexAttrib3f = function (i, x, y, z) { this._cattr[i] = [x, y, z, 1]; };
GLP.vertexAttrib4f = GLP.vertexAttribI4i = GLP.vertexAttribI4ui = function (i, x, y, z, w) { this._cattr[i] = [x, y, z, w]; };
GLP.vertexAttrib1fv = function (i, v) { this._cattr[i] = [v[0], 0, 0, 1]; };
GLP.vertexAttrib2fv = function (i, v) { this._cattr[i] = [v[0], v[1], 0, 1]; };
GLP.vertexAttrib3fv = function (i, v) { this._cattr[i] = [v[0], v[1], v[2], 1]; };
GLP.vertexAttrib4fv = GLP.vertexAttribI4iv = GLP.vertexAttribI4uiv = function (i, v) { this._cattr[i] = [v[0], v[1], v[2], v[3]]; };
GLP.getVertexAttrib = function (i, p) {
  var a = this._vao._a[i];
  switch (p) { case 0x8622: return a.en; case 0x8623: return a.size; case 0x8624: return a.stride; case 0x8625: return a.type; case 0x886A: return a.norm; case 0x889F: return a.buf; case 0x88FE: return a.div; case 0x8626: return new Float32Array(this._cattr[i]); }
  return null;
};
GLP.getVertexAttribOffset = function (i) { return this._vao._a[i].off; };
GLP.createVertexArray = function () { return __glNewVao(); };
GLP.bindVertexArray = function (v) { this._vao = v || this._defVao; };
GLP.deleteVertexArray = function (v) { if (this._vao === v) this._vao = this._defVao; };
GLP.isVertexArray = function (v) { return v instanceof WebGLVertexArrayObject; };

/* ---------- shaders e programas ---------- */
GLP.createShader = function (type) { var s = new WebGLShader(); s._type = type; s._src = ''; s._info = null; s._ok = false; s._log = ''; return s; };
GLP.deleteShader = GLP.detachShader = function () {};
GLP.isShader = function (s) { return s instanceof WebGLShader; };
GLP.shaderSource = function (s, src) { s._src = String(src); };
GLP.getShaderSource = function (s) { return s._src; };
GLP.compileShader = function (s) {
  try { s._info = __GLSL.compile(s._src, s._type === 0x8B31 ? 'v' : 'f'); s._ok = true; s._log = ''; }
  catch (e) { s._info = null; s._ok = false; s._log = 'ERROR: 0:' + (e && e.message || e); console.warn('[WebGL] erro no shader: ' + s._log); }
};
GLP.getShaderParameter = function (s, p) { if (p === 0x8B81) return s._ok; if (p === 0x8B4F) return s._type; if (p === 0x8B80) return false; return null; };
GLP.getShaderInfoLog = function (s) { return s._log; };
GLP.getTranslatedShaderSource = function (s) { return s._src; };
GLP.createProgram = function () { var p = new WebGLProgram(); p._sh = []; p._bound = {}; p._L = null; p._ok = false; p._log = ''; p._ulist = []; return p; };
GLP.deleteProgram = function (p) { if (this._prog === p) this._prog = null; if (p && p._nat >= 0) { N.glProgFree(p._nat); p._nat = -1; } };
var __glWarnJS = {};
GLP.isProgram = function (p) { return p instanceof WebGLProgram; };
GLP.attachShader = function (p, s) { if (p._sh.indexOf(s) < 0) p._sh.push(s); };
GLP.detachShader = function (p, s) { var i = p._sh.indexOf(s); if (i >= 0) p._sh.splice(i, 1); };
GLP.getAttachedShaders = function (p) { return p._sh.slice(); };
GLP.bindAttribLocation = function (p, i, n) { p._bound[n] = i; };
GLP.linkProgram = function (p) {
  var vs = null, fs = null;
  p._sh.forEach(function (s) { if (s._type === 0x8B31) vs = s; else fs = s; });
  p._ok = false; p._L = null;
  if (!vs || !fs) { p._log = 'faltando vertex ou fragment shader'; return; }
  if (!vs._ok || !fs._ok) { p._log = 'shader com erro de compilacao'; return; }
  try {
    var L = __GLSL.link(vs._info, fs._info, p._bound);
    p._lgen = (p._lgen || 0) + 1; p._locc = {};
    p._L = L; p._ok = true; p._log = ''; p._dirty = true;
    /* lista plana de uniforms (para getActiveUniform) */
    var list = [];
    var expand = function (name, t) {
      if (__GLSL.isArrT(t)) {
        var et = __GLSL.elemT(t), n = __GLSL.arrN(t);
        if (L.structs[et]) { for (var k = 0; k < n; k++) expand(name + '[' + k + ']', et); }
        else list.push({ name: name + '[0]', size: n, type: __glTypeEnum(et) });
        return;
      }
      if (L.structs[t]) { L.structs[t].forEach(function (f) { expand(name + '.' + f.n, f.t); }); return; }
      list.push({ name: name, size: 1, type: __glTypeEnum(t) });
    };
    L.uniforms.forEach(function (u) { expand(u.n, u.t); });
    p._ulist = list;
    p._umap = {}; L.uniforms.forEach(function (u) { p._umap[u.n] = u.t; });
    p._inVs = {}; L.vsU.forEach(function (n) { p._inVs[n] = 1; });
    p._inFs = {}; L.fsU.forEach(function (n) { p._inFs[n] = 1; });
    p._alpha = L.fsInfo.usesDiscard;
    /* versao nativa (bytecode executado em C) */
    if (p._nat >= 0 && N.glProgFree) N.glProgFree(p._nat);
    p._nat = -1; p._svm = null;
    if (N.glProg && typeof __SVM !== 'undefined') {
      var info = __SVM.compile(L);
      if (info && !info.fail) {
        var hdr = new Int32Array([info.nreg, info.prepN, info.vsN, info.fsN, info.ubase, info.un, info.pos, info.psz, info.col, info.fc, info.ff, info.vid, info.iid]);
        p._nat = N.glProg(info.code, info.init, hdr);
        if (p._nat >= 0) {
          p._uoffs = {}; info.ulayout.forEach(function (u) { p._uoffs[u.n] = u.off; });
          p._ugen = (p._ugen || 0) + 1; p._jsStale = false;
          p._svm = info; p._U = new Float32Array(Math.max(1, info.un));
          if (info.un) p._U.set(info.init.subarray(info.ubase, info.ubase + info.un)); p._ad = new Int32Array(12 * info.attribs.length); p._defs = new Float32Array(4 * info.attribs.length); p._bufs = new Array(info.attribs.length); }
      } else if (info && !__glWarnJS[info.fail]) { __glWarnJS[info.fail] = 1; console.warn('[WebGL] shader rodando em JS (mais lento): ' + info.fail); }
    }
  } catch (e) { p._log = String(e && e.message || e); console.warn('[WebGL] erro ao ligar o programa: ' + p._log); }
};
GLP.validateProgram = function () {};
GLP.getProgramParameter = function (p, n) {
  switch (n) {
    case 0x8B82: return p._ok;
    case 0x8B83: return p._ok;
    case 0x8B80: return false;
    case 0x8B85: return p._sh.length;
    case 0x8B86: return p._ok ? p._ulist.length : 0;
    case 0x8B89: return p._ok ? p._L.attribs.length : 0;
    case 0x8A36: return p._ok ? this._blocksOf(p).length : 0;
    case 0x8C7F: return 0x8C8C;
    case 0x8C83: return 0;
  }
  return null;
};
GLP.getProgramInfoLog = function (p) { return p._log; };
GLP.useProgram = function (p) { this._prog = p; };
GLP.getAttribLocation = function (p, n) {
  if (!p._ok) return -1;
  var a = p._L.attribs; for (var i = 0; i < a.length; i++) if (a[i].n === n) return a[i].loc;
  return -1;
};
GLP.getActiveAttrib = function (p, i) { var a = p._ok && p._L.attribs[i]; return a ? new WebGLActiveInfo(a.n, 1, __glTypeEnum(a.t)) : null; };
GLP.getActiveUniform = function (p, i) { var u = p._ok && p._ulist[i]; return u ? new WebGLActiveInfo(u.name, u.size, u.type) : null; };
/* v2.1.1: uniform blocks (UBO, WebGL2 - Babylon.js e outros). Os campos do bloco viram uniforms comuns no
   shader; a cada draw os dados do buffer ligado (layout std140) sao copiados para esses uniforms. */
function __glStd140(fields, structs, pre, base, out) {
  var al = function (t) {
    if (__GLSL.isArrT(t) || structs[t]) return 16;
    var n = __GLSL.ncomp(t) || 1, cr = __GLSL.matCR ? __GLSL.matCR(t) : null;
    if (cr && /^mat/.test(t)) return 16;
    return n === 1 ? 4 : n === 2 ? 8 : 16;
  };
  var sz = function (t) {
    if (__GLSL.isArrT(t)) { var et = __GLSL.elemT(t); return __GLSL.arrN(t) * Math.ceil(sz(et) / 16) * 16; }
    if (structs[t]) { var o = 0; structs[t].forEach(function (f) { o = Math.ceil(o / al(f.t)) * al(f.t) + sz(f.t); }); return Math.ceil(o / 16) * 16; }
    if (/^mat/.test(t)) return __GLSL.matCR(t)[0] * 16;
    return (__GLSL.ncomp(t) || 1) * 4;
  };
  var off = base;
  fields.forEach(function (f) {
    var t = f.t, a = al(t); off = Math.ceil(off / a) * a;
    var et = __GLSL.isArrT(t) ? __GLSL.elemT(t) : t, cnt = __GLSL.isArrT(t) ? __GLSL.arrN(t) : 0;
    if (structs[et]) {
      var es = Math.ceil(sz(et) / 16) * 16;
      for (var e = 0; e < Math.max(1, cnt); e++) __glStd140(structs[et], structs, pre + f.n + (cnt ? '[' + e + ']' : '') + '.', off + e * es, out);
    } else {
      var mat = /^mat/.test(et), cr = mat ? __GLSL.matCR(et) : [1, __GLSL.ncomp(et) || 1];
      out.push({ n: pre + f.n, t: et, off: off, cnt: Math.max(1, cnt), stride: cnt ? Math.ceil(sz(et) / 16) * 16 : 0, C: cr[0], R: cr[1], cs: mat ? 16 : 0,
        int: /^(int|uint|bool|ivec|uvec|bvec)/.test(et) });
    }
    off += sz(t);
  });
  return Math.ceil(off / 16) * 16;
}
GLP._blocksOf = function (p) {
  if (!p._ok) return [];
  if (p._blocks && p._blocksGen === p._lgen) return p._blocks;
  var L = p._L, list = [], seen = {};
  p._sh.forEach(function (s) { ((s._info && s._info.blocks) || []).forEach(function (b) {
    if (seen[b.n]) return; seen[b.n] = 1;
    var lay = []; var size = __glStd140(b.fields, L.structs, b.inst ? b.inst + '.' : '', 0, lay);
    list.push({ n: b.n, inst: b.inst, lay: lay, size: size, bind: 0, key: null });
  }); });
  p._blocks = list; p._blocksGen = p._lgen;
  return list;
};
GLP._syncUBO = function (p) {
  var bl = this._blocksOf(p), U = this._ubo; if (!bl.length || !U) return;
  for (var i = 0; i < bl.length; i++) {
    var B = bl[i], bb = U[B.bind]; if (!bb || !bb.b) continue;
    var buf = bb.b, d = buf._data, ver = buf._ver | 0;
    if (B.key === buf && B.ver === ver && B.off === bb.off) continue;
    B.key = buf; B.ver = ver; B.off = bb.off;
    var dv = new DataView(d.buffer, d.byteOffset, d.byteLength), lim = d.byteLength;
    for (var k = 0; k < B.lay.length; k++) {
      var f = B.lay[k];
      if (!f.loc || f.lgen !== p._lgen) { f.loc = this.getUniformLocation(p, f.n + (f.cnt > 1 || f.stride ? '[0]' : '')) || this.getUniformLocation(p, f.n); f.lgen = p._lgen; }
      if (!f.loc) continue;
      var vals = new Array(f.cnt * f.C * f.R), q = 0;
      for (var e = 0; e < f.cnt; e++) for (var c = 0; c < f.C; c++) for (var r = 0; r < f.R; r++) {
        var o = bb.off + f.off + e * f.stride + c * f.cs + r * 4;
        vals[q++] = o + 4 <= lim ? (f.int ? dv.getInt32(o, true) : dv.getFloat32(o, true)) : 0;
      }
      this._setU(f.loc, vals);
    }
  }
};
GLP.getUniformBlockIndex = function (p, name) { var bl = this._blocksOf(p); for (var i = 0; i < bl.length; i++) if (bl[i].n === name) return i; return 0xFFFFFFFF; };
GLP.uniformBlockBinding = function (p, i, b) { var B = this._blocksOf(p)[i]; if (B) { B.bind = b | 0; B.key = null; } };
GLP.getActiveUniformBlockName = function (p, i) { var B = this._blocksOf(p)[i]; return B ? B.n : null; };
GLP.getActiveUniformBlockParameter = function (p, i, pn) {
  var B = this._blocksOf(p)[i]; if (!B) { this._seterr(0x501); return null; }
  switch (pn) {
    case 0x8A3F: return B.bind;
    case 0x8A40: return B.size;
    case 0x8A42: return B.lay.length;
    case 0x8A43: var self = this; return new Uint32Array(B.lay.map(function (f) { return self._uindex(p, f.n); }));
    case 0x8A44: case 0x8A46: return true;
  }
  return null;
};
GLP._uindex = function (p, n) { var l = p._ulist || []; for (var i = 0; i < l.length; i++) if (l[i].name === n || l[i].name === n + '[0]') return i; return 0xFFFFFFFF; };
GLP.getUniformIndices = function (p, names) { var self = this; return names.map(function (n) { return self._uindex(p, n); }); };
GLP.getActiveUniforms = function (p, idx, pname) {
  var self = this, bl = this._blocksOf(p);
  var where = function (u) { var nm = u.name.replace(/\[0\]$/, ''); for (var b = 0; b < bl.length; b++) for (var k = 0; k < bl[b].lay.length; k++) if (bl[b].lay[k].n === nm) return [b, bl[b].lay[k]]; return null; };
  return idx.map(function (i) { var u = p._ulist[i]; if (!u) return 0;
    if (pname === 0x8A37) return u.type; if (pname === 0x8A38) return u.size;
    var w = where(u);
    if (pname === 0x8A3A) return w ? w[0] : -1;
    if (pname === 0x8A3B) return w ? w[1].off : -1;
    if (pname === 0x8A3C) return w && w[1].stride ? w[1].stride : (w ? 0 : -1);
    if (pname === 0x8A3D) return w && w[1].cs ? 16 : (w ? 0 : -1);
    if (pname === 0x8A3E) return false;
    return 0; });
};
GLP.getFragDataLocation = function () { return 0; };
GLP.getUniformLocation = function (p, name) {
  if (!p || !p._ok) return null;
  var lc = p._locc || (p._locc = {}), hit = lc[name];
  if (hit !== undefined && hit !== null && hit._lgen === p._lgen) return hit;
  var r = this._getUL(p, name);
  if (r) r._lgen = p._lgen;
  lc[name] = r;
  return r;
};
GLP._getUL = function (p, name) {
  var m = /^([A-Za-z_]\w*)((?:\[\d+\]|\.[A-Za-z_]\w*)*)$/.exec(String(name));
  if (!m) return null;
  var t = p._umap[m[1]];
  if (!t) return null;
  var steps = [], re = /\[(\d+)\]|\.([A-Za-z_]\w*)/g, s;
  var structs = p._L.structs;
  while ((s = re.exec(m[2]))) {
    if (s[1] !== undefined) { if (!__GLSL.isArrT(t)) return null; var ix = +s[1]; if (ix >= __GLSL.arrN(t)) return null; steps.push(ix); t = __GLSL.elemT(t); }
    else { var fs = structs[t]; if (!fs) return null; var f = null; for (var i = 0; i < fs.length; i++) if (fs[i].n === s[2]) f = fs[i]; if (!f) return null; steps.push('$' + s[2]); t = f.t; }
  }
  var arrLen = 0;
  if (__GLSL.isArrT(t)) { arrLen = __GLSL.arrN(t); t = __GLSL.elemT(t); steps.push(0); }
  else if (steps.length && typeof steps[steps.length - 1] === 'number') {
    /* nome[i]: descobre o tamanho do array pai */
    var pt = p._umap[m[1]];
    for (var k = 0; k < steps.length - 1; k++) pt = typeof steps[k] === 'number' ? __GLSL.elemT(pt) : (function (tt, fn) { var ff = structs[tt]; for (var q = 0; q < ff.length; q++) if ('$' + ff[q].n === fn) return ff[q].t; })(pt, steps[k]);
    arrLen = __GLSL.arrN(pt);
  }
  var loc = new WebGLUniformLocation();
  loc._p = p; loc._root = m[1]; loc._steps = steps; loc._t = t; loc._arr = arrLen; loc._name = name;
  return loc;
};
/* converte dados planos para o valor GLSL do tipo t */
function __glUval(t, d, off, transpose) {
  if (__GLSL.isScal(t) || __GLSL.isSamp(t)) return t === 'bool' ? !!d[off] : +d[off];
  var cr = __GLSL.matCR(t);
  var n = __GLSL.ncomp(t), o = new Array(n);
  if (cr && transpose) { var C = cr[0], R = cr[1]; for (var c = 0; c < C; c++) for (var r = 0; r < R; r++) o[c * R + r] = +d[off + r * C + c]; return o; }
  var bt = /^bvec/.test(t);
  for (var i = 0; i < n; i++) o[i] = bt ? !!d[off + i] : +d[off + i];
  return o;
}
function __glUSize(t, structs) {
  if (__GLSL.isArrT(t)) return __GLSL.arrN(t) * __glUSize(__GLSL.elemT(t), structs);
  var fs = structs[t];
  if (fs) { var s = 0; for (var i = 0; i < fs.length; i++) s += __glUSize(fs[i].t, structs); return s; }
  if (__GLSL.isSamp(t)) return 1;
  return __GLSL.ncomp(t) || 1;
}
/* deslocamento do uniform (com indices/campos) no buffer nativo */
function __glUOff(p, loc) {
  if (loc._ugen === p._ugen) return loc._uoff;
  var off = p._uoffs[loc._root], t = p._umap[loc._root], structs = p._L.structs, steps = loc._steps;
  if (off === undefined) off = -1;
  for (var k = 0; k < steps.length && off >= 0; k++) {
    var st = steps[k];
    if (typeof st === 'number') { var et = __GLSL.elemT(t); off += st * __glUSize(et, structs); t = et; }
    else { var fs = structs[t], fn = st.slice(1); for (var i = 0; i < fs.length; i++) { if (fs[i].n === fn) { t = fs[i].t; break; } off += __glUSize(fs[i].t, structs); } }
  }
  loc._ugen = p._ugen; loc._uoff = off;
  return off;
}
/* aplica nos estagios JS os uniforms que so foram gravados no buffer nativo */
function __glUnflat(U, o, t, structs, box) {
  if (__GLSL.isArrT(t)) { var et = __GLSL.elemT(t), n = __GLSL.arrN(t), a = new Array(n); for (var i = 0; i < n; i++) a[i] = __glUnflat(U, o + i * __glUSize(et, structs), et, structs); return a; }
  var fs = structs[t];
  if (fs) { var r = {}, q = o; for (var k = 0; k < fs.length; k++) { r['$' + fs[k].n] = __glUnflat(U, q, fs[k].t, structs); q += __glUSize(fs[k].t, structs); } return r; }
  if (__GLSL.isScal(t) || __GLSL.isSamp(t)) return t === 'bool' ? U[o] !== 0 : U[o];
  var n2 = __GLSL.ncomp(t), v = new Array(n2), bt = /^bvec/.test(t);
  for (var j = 0; j < n2; j++) v[j] = bt ? U[o + j] !== 0 : U[o + j];
  return v;
}
function __glReplayU(p) {
  if (!p._jsStale) return;
  p._jsStale = false;
  var L = p._L, ul = p._svm.ulayout;
  for (var i = 0; i < ul.length; i++) {
    var v = __glUnflat(p._U, ul[i].off, ul[i].t, L.structs);
    if (p._inVs[ul[i].n]) L.vs.setU(ul[i].n, v);
    if (p._inFs[ul[i].n]) L.fs.setU(ul[i].n, v);
  }
  p._dirty = true;
}
GLP._setU = function (loc, d, transpose) {
  if (!loc) return;
  var p = loc._p;
  if (!p || !p._ok) return;
  if (typeof d === 'number' || typeof d === 'boolean') d = [d];
  if (p._nat >= 0) {
    var off = __glUOff(p, loc);
    if (off >= 0) {
      var U = p._U, t = loc._t, nc = __GLSL.ncomp(t) || 1, cr = transpose ? __GLSL.matCR(t) : null;
      var count = Math.max(1, Math.floor(d.length / nc));
      if (loc._arr) { var last = loc._steps[loc._steps.length - 1]; if (count > loc._arr - last) count = loc._arr - last; }
      else count = 1;
      var n = count * nc;
      if (off + n > U.length) n = U.length - off;
      if (cr) { var C = cr[0], R = cr[1]; for (var e = 0; e < count; e++) for (var c = 0; c < C; c++) for (var r = 0; r < R; r++) U[off + e * nc + c * R + r] = +d[e * nc + r * C + c]; }
      else for (var i = 0; i < n; i++) U[off + i] = +d[i];
      p._jsStale = true;
      return;
    }
  }
  this._setUJS(loc, d, transpose);
};
GLP._setUJS = function (loc, d, transpose) {
  var p = loc._p;
  var t = loc._t, nc = __GLSL.ncomp(t) || 1, steps = loc._steps;
  var count = Math.max(1, Math.floor(d.length / nc));
  var stages = [];
  if (p._inVs[loc._root]) stages.push(p._L.vs);
  if (p._inFs[loc._root]) stages.push(p._L.fs);
  for (var s = 0; s < stages.length; s++) {
    var st = stages[s];
    if (!steps.length) { st.setU(loc._root, __glUval(t, d, 0, transpose)); continue; }
    var c = st.getU(loc._root);
    for (var k = 0; k < steps.length - 1; k++) c = c[steps[k]];
    var last = steps[steps.length - 1];
    if (typeof last === 'number') {
      var max = loc._arr || c.length;
      for (var e = 0; e < count && last + e < max; e++) c[last + e] = __glUval(t, d, e * nc, transpose);
    } else c[last] = __glUval(t, d, 0, transpose);
  }
  p._dirty = true;
};
(function () {
  /* caminho rapido: uniform simples de programa nativo vai direto ao buffer */
  var fast = function (loc, n) {
    var p = loc && loc._p;
    if (!p || p._nat < 0 || !p._ok || loc._arrN === undefined && (loc._arrN = __GLSL.ncomp(loc._t) || 1) === 0) return -1;
    if (loc._arrN !== n) return -1;
    var off = __glUOff(p, loc);
    if (off < 0 || off + n > p._U.length) return -1;
    p._jsStale = true;
    return off;
  };
  GLP.uniform1f = GLP.uniform1i = GLP.uniform1ui = function (loc, x) { var o = fast(loc, 1); if (o >= 0) { loc._p._U[o] = +x; } else this._setU(loc, [x]); };
  GLP.uniform2f = GLP.uniform2i = GLP.uniform2ui = function (loc, x, y) { var o = fast(loc, 2); if (o >= 0) { var U = loc._p._U; U[o] = +x; U[o + 1] = +y; } else this._setU(loc, [x, y]); };
  GLP.uniform3f = GLP.uniform3i = GLP.uniform3ui = function (loc, x, y, z) { var o = fast(loc, 3); if (o >= 0) { var U = loc._p._U; U[o] = +x; U[o + 1] = +y; U[o + 2] = +z; } else this._setU(loc, [x, y, z]); };
  GLP.uniform4f = GLP.uniform4i = GLP.uniform4ui = function (loc, x, y, z, w) { var o = fast(loc, 4); if (o >= 0) { var U = loc._p._U; U[o] = +x; U[o + 1] = +y; U[o + 2] = +z; U[o + 3] = +w; } else this._setU(loc, [x, y, z, w]); };
  var mv = function (loc, v, so, sl) { if (so !== undefined && v && v.subarray) v = v.subarray(so, sl ? so + sl : v.length); this._setU(loc, v); };
  ['1', '2', '3', '4'].forEach(function (n) { GLP['uniform' + n + 'fv'] = GLP['uniform' + n + 'iv'] = GLP['uniform' + n + 'uiv'] = mv; });
  var mm = function (loc, tr, v, so, sl) {
    if (so !== undefined && v && v.subarray) v = v.subarray(so, sl ? so + sl : v.length);
    if (!tr && v && v.length === 16 && loc && loc._t === 'mat4') { var o = fast(loc, 16); if (o >= 0) { var U = loc._p._U; for (var i = 0; i < 16; i++) U[o + i] = +v[i]; return; } }
    this._setU(loc, v, tr);
  };
  ['2', '3', '4', '2x3', '2x4', '3x2', '3x4', '4x2', '4x3'].forEach(function (n) { GLP['uniformMatrix' + n + 'fv'] = mm; });
})();
GLP.getUniform = function (p, loc) {
  if (!loc || !p._ok) return null;
  __glReplayU(p);
  var st = p._inVs[loc._root] ? p._L.vs : p._L.fs;
  var c = st.getU(loc._root);
  for (var k = 0; k < loc._steps.length; k++) c = c[loc._steps[k]];
  return Array.isArray(c) ? new Float32Array(c) : c;
};

/* ---------- texturas ---------- */
GLP.createTexture = function () {
  var t = new WebGLTexture();
  t._id = -1; t._w = 0; t._h = 0; t._flip = false; t._sub = -1; t._sw = 0; t._sh = 0; t._own = false; t._pix = null;
  t._wrapS = 0x2901; t._wrapT = 0x2901; t._mag = 0x2601; t._min = 0x2702;
  return t;
};
GLP.deleteTexture = function (t) { if (t && t._own && t._id >= 0) { N.texFree(t._id); t._id = -1; t._own = false; } };
GLP.isTexture = function (t) { return t instanceof WebGLTexture; };
GLP.activeTexture = function (u) { this._active = Math.max(0, Math.min(15, u - 0x84C0)); };
GLP.bindTexture = function (target, t) { var u = this._units[this._active]; if (target === 0x8513) u.c = t; else u.t = t; if (t && this._active >= (this._umax || 0)) this._umax = this._active + 1; };
GLP._texFor = function (target) { var u = this._units[this._active]; return target === 0x8513 || (target >= 0x8515 && target <= 0x851A) ? u.c : u.t; };
GLP.texParameteri = GLP.texParameterf = function (target, p, v) {
  var t = this._texFor(target); if (!t) return;
  if (p === 0x2802) t._wrapS = v; else if (p === 0x2803) t._wrapT = v; else if (p === 0x2800) t._mag = v; else if (p === 0x2801) t._min = v;
};
GLP.getTexParameter = function (target, p) { var t = this._texFor(target); if (!t) return null; return p === 0x2802 ? t._wrapS : p === 0x2803 ? t._wrapT : p === 0x2800 ? t._mag : p === 0x2801 ? t._min : null; };
GLP.generateMipmap = function () {};
/* converte pixels para RGBA8 */
function __glToRGBA(w, h, fmt, type, data, align) {
  var n = w * h, out = new Uint8Array(n * 4), i;
  if (!data) return out;
  var E = __GLENUM;
  var ch = fmt === E.RGBA || fmt === E.RGBA_INTEGER ? 4 : fmt === E.RGB || fmt === E.RGB_INTEGER ? 3 : fmt === E.LUMINANCE_ALPHA || fmt === E.RG || fmt === E.RG_INTEGER ? 2 : 1;
  if (type === E.FLOAT || type === E.HALF_FLOAT || type === 0x8D61) {
    var f = type === E.FLOAT ? new Float32Array(data.buffer, data.byteOffset, Math.floor(data.byteLength / 4)) : null;
    for (i = 0; i < n; i++) {
      var v = [0, 0, 0, 1];
      for (var c = 0; c < ch; c++) v[c] = f ? f[i * ch + c] : 0;
      __glPut(out, i, fmt, v[0] * 255, v[1] * 255, v[2] * 255, v[3] * 255, ch);
    }
    return out;
  }
  if (type === E.UNSIGNED_SHORT_5_6_5 || type === E.UNSIGNED_SHORT_4_4_4_4 || type === E.UNSIGNED_SHORT_5_5_5_1) {
    var u16 = new Uint16Array(data.buffer, data.byteOffset, Math.floor(data.byteLength / 2));
    for (i = 0; i < n; i++) {
      var p = u16[i], o = i * 4;
      if (type === E.UNSIGNED_SHORT_5_6_5) { out[o] = (p >> 11) * 255 / 31; out[o + 1] = ((p >> 5) & 63) * 255 / 63; out[o + 2] = (p & 31) * 255 / 31; out[o + 3] = 255; }
      else if (type === E.UNSIGNED_SHORT_4_4_4_4) { out[o] = (p >> 12) * 17; out[o + 1] = ((p >> 8) & 15) * 17; out[o + 2] = ((p >> 4) & 15) * 17; out[o + 3] = (p & 15) * 17; }
      else { out[o] = (p >> 11) * 255 / 31; out[o + 1] = ((p >> 6) & 31) * 255 / 31; out[o + 2] = ((p >> 1) & 31) * 255 / 31; out[o + 3] = (p & 1) * 255; }
    }
    return out;
  }
  var b = data instanceof Uint8Array || data instanceof Uint8ClampedArray ? data : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  var row = w * ch; var stride = Math.ceil(row / align) * align;
  if (ch === 4 && stride === row) { out.set(b.subarray(0, n * 4)); return out; }
  for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
    var s = y * stride + x * ch;
    __glPut(out, y * w + x, fmt, b[s], b[s + 1], b[s + 2], b[s + 3], ch);
  }
  return out;
}
function __glPut(out, i, fmt, a, b, c, d, ch) {
  var o = i * 4, E = __GLENUM;
  if (ch === 4) { out[o] = a; out[o + 1] = b; out[o + 2] = c; out[o + 3] = d; }
  else if (ch === 3) { out[o] = a; out[o + 1] = b; out[o + 2] = c; out[o + 3] = 255; }
  else if (fmt === E.LUMINANCE_ALPHA) { out[o] = out[o + 1] = out[o + 2] = a; out[o + 3] = b; }
  else if (ch === 2) { out[o] = a; out[o + 1] = b; out[o + 2] = 0; out[o + 3] = 255; }
  else if (fmt === E.ALPHA) { out[o] = out[o + 1] = out[o + 2] = 255; out[o + 3] = a; }
  else if (fmt === E.LUMINANCE) { out[o] = out[o + 1] = out[o + 2] = a; out[o + 3] = 255; }
  else { out[o] = a; out[o + 1] = 0; out[o + 2] = 0; out[o + 3] = 255; }
}
/* textura vazia (texImage2D sem dados, ex.: render targets): nao gasta memoria ate ser usada.
   Engines como o Phaser criam dezenas delas - no PS2 isso esgotava os 32 MB */
var __glEmptyId = -2;
function __glEmptyTex() { if (__glEmptyId === -2) __glEmptyId = N.texNew(1, 1, new Uint8Array(4)); return __glEmptyId; }
GLP._empty = function (t, w, h) {
  if (t._own && t._id >= 0) N.texFree(t._id);
  t._id = __glEmptyTex(); t._own = false; t._w = w; t._h = h; t._flip = false; t._sub = -1; t._pix = null; t._empty = true;
};
/* envia RGBA8 para o GS (limitado para caber na VRAM) */
GLP._upload = function (t, w, h, rgba, flip) {
  t._empty = false;
  if (flip) {
    var row = w * 4, tmp = new Uint8Array(row);
    for (var y = 0; y < (h >> 1); y++) { var a = y * row, b = (h - 1 - y) * row; tmp.set(rgba.subarray(a, a + row)); rgba.copyWithin(a, b, b + row); rgba.set(tmp, b); }
  }
  var uw = w, uh = h, up = rgba;
  while (uw * uh > 256 * 256) { uw = Math.max(1, uw >> 1); uh = Math.max(1, uh >> 1); }
  if (uw !== w || uh !== h) {
    up = new Uint8Array(uw * uh * 4);
    for (var yy = 0; yy < uh; yy++) for (var xx = 0; xx < uw; xx++) { var s = ((yy * h / uh | 0) * w + (xx * w / uw | 0)) * 4, d = (yy * uw + xx) * 4; up[d] = rgba[s]; up[d + 1] = rgba[s + 1]; up[d + 2] = rgba[s + 2]; up[d + 3] = rgba[s + 3]; }
  }
  if (t._own && t._id >= 0) N.texFree(t._id);
  t._id = N.texNew(uw, uh, up); t._own = t._id >= 0; t._w = w; t._h = h; t._flip = false; t._sub = -1; t._pix = rgba;
};
GLP._texSource = function (t, src) {
  if (!src) return false;
  if (src._bitmapOf) src = src._bitmapOf;
  if (src._tex !== undefined && src._nw !== undefined) {   /* <img> */
    if (t._own && t._id >= 0) N.texFree(t._id);
    t._own = false; t._pix = null; t._sub = -1;
    t._id = src._loaded ? src._tex : -1; t._w = src._nw || 1; t._h = src._nh || 1; t._flip = this._flipY;
    return true;
  }
  if (src._cid !== undefined) {                            /* <canvas>: copia o conteudo atual */
    if (t._own && t._id >= 0) N.texFree(t._id);
    __triFlush(); __triCFlush();
    var cw = Math.max(1, src.width), ch = Math.max(1, src.height);
    t._id = N.canvasTex(src._cid, 0, 0, cw, ch); t._own = t._id >= 0; t._pix = null; t._sub = -1;
    t._w = cw; t._h = ch; t._flip = this._flipY;
    return true;
  }
  if (src.data && src.width) {                              /* ImageData */
    this._upload(t, src.width, src.height, __glToRGBA(src.width, src.height, 0x1908, 0x1401, src.data, 1), this._flipY);
    return true;
  }
  return false;
};
GLP.texImage2D = function (target, level, ifmt, a, b, c, d, e, f) {
  if (level) return;
  var t = this._texFor(target); if (!t || target !== 0x0DE1 && target !== 0x8C1A) { return; }
  if (arguments.length <= 6 || (typeof a === 'number' && typeof b === 'number' && typeof c !== 'number' && arguments.length === 6)) {
    /* (target, level, ifmt, format, type, source) */
    var src = arguments.length === 6 ? c : null;
    if (!this._texSource(t, src)) { t._id = -1; t._sub = -1; }
    return;
  }
  /* (target, level, ifmt, w, h, border, format, type, pixels[, offset]) */
  var w = a | 0, h = b | 0, fmt = d, type = e, px = f;
  if (px && typeof px === 'object' && !(px.buffer instanceof ArrayBuffer) && !(px instanceof ArrayBuffer)) { if (this._texSource(t, px)) return; px = null; }
  if (typeof px === 'number') px = null;
  if (px instanceof ArrayBuffer) px = new Uint8Array(px);
  if (px && arguments.length > 9 && arguments[9]) px = px.subarray(arguments[9]);
  if (w <= 0 || h <= 0) { t._id = -1; return; }
  if (!px) { this._empty(t, w, h); return; }
  this._upload(t, w, h, __glToRGBA(w, h, fmt, type, px, this._align), this._flipY && !!px);
};
GLP.texSubImage2D = function (target, level, x, y, a, b, c, d, e) {
  if (level) return;
  var t = this._texFor(target); if (!t) return;
  var w, h, rgba;
  if (arguments.length <= 7) {
    var src = c; if (src && src._bitmapOf) src = src._bitmapOf;
    if (src && src.data && src.width) { w = src.width; h = src.height; rgba = __glToRGBA(w, h, 0x1908, 0x1401, src.data, 1); }
    else { if (x === 0 && y === 0) this._texSource(t, src); return; }
  } else { w = a | 0; h = b | 0; rgba = __glToRGBA(w, h, c, d, e, this._align); }
  if (!t._pix && t._empty && !(x === 0 && y === 0 && w >= t._w && h >= t._h)) t._pix = new Uint8Array(t._w * t._h * 4);
  if (!t._pix) { if (x === 0 && y === 0) this._upload(t, w, h, rgba, this._flipY); return; }
  if (this._flipY) { var row = w * 4, tmp = new Uint8Array(row); for (var r = 0; r < (h >> 1); r++) { var p0 = r * row, p1 = (h - 1 - r) * row; tmp.set(rgba.subarray(p0, p0 + row)); rgba.copyWithin(p0, p1, p1 + row); rgba.set(tmp, p1); } }
  var W = t._w, H = t._h, pix = t._pix;
  for (var yy = 0; yy < h; yy++) { var ty = y + yy; if (ty < 0 || ty >= H) continue; for (var xx = 0; xx < w; xx++) { var tx = x + xx; if (tx < 0 || tx >= W) continue; var s = (yy * w + xx) * 4, o = (ty * W + tx) * 4; pix[o] = rgba[s]; pix[o + 1] = rgba[s + 1]; pix[o + 2] = rgba[s + 2]; pix[o + 3] = rgba[s + 3]; } }
  this._upload(t, W, H, pix, false);
};
GLP.texStorage2D = function (target, levels, ifmt, w, h) { var t = this._texFor(target); if (t && !t._pix && t._sub < 0) this._empty(t, w, h); };
GLP.texImage3D = GLP.texSubImage3D = GLP.texStorage3D = GLP.compressedTexImage2D = GLP.compressedTexSubImage2D = GLP.compressedTexImage3D = GLP.copyTexImage2D = GLP.copyTexSubImage2D = GLP.copyTexSubImage3D = function () {};
GLP.createSampler = function () { return new WebGLSampler(); };
GLP.bindSampler = GLP.deleteSampler = GLP.samplerParameteri = GLP.samplerParameterf = function () {};

/* ---------- framebuffers ---------- */
GLP.createFramebuffer = function () { var f = new WebGLFramebuffer(); f._cid = N.canvasNew(); f._tex = null; f._w = 1; f._h = 1; return f; };
GLP.deleteFramebuffer = function (f) { if (f && f._cid >= 0) { N.canvasFree(f._cid); f._cid = -1; } if (this._fb === f) this._fb = null; };
GLP.isFramebuffer = function (f) { return f instanceof WebGLFramebuffer; };
GLP.bindFramebuffer = function (target, f) { if (target === 0x8CA8) return; this._fb = f || null; };
GLP.framebufferTexture2D = function (target, att, textarget, tex) {
  var f = this._fb; if (!f || att !== 0x8CE0) return;
  f._tex = tex;
  if (tex) { f._w = tex._w || 1; f._h = tex._h || 1; tex._fbo = f; tex._ver = -1; tex._pix = null; }
};
GLP.framebufferTextureLayer = function () {};
GLP.framebufferRenderbuffer = function () {};
GLP.checkFramebufferStatus = function () { return 0x8CD5; };
GLP.getFramebufferAttachmentParameter = function (t, a, p) { return p === 0x8CD0 ? (this._fb && this._fb._tex ? 0x1702 : 0) : null; };
GLP.createRenderbuffer = function () { return new WebGLRenderbuffer(); };
GLP.bindRenderbuffer = function (t, r) { this._rb = r; };
GLP.deleteRenderbuffer = GLP.renderbufferStorage = GLP.renderbufferStorageMultisample = function () {};
GLP.isRenderbuffer = function (r) { return r instanceof WebGLRenderbuffer; };
GLP.getRenderbufferParameter = function () { return 0; };
GLP.blitFramebuffer = GLP.invalidateFramebuffer = GLP.invalidateSubFramebuffer = GLP.readBuffer = GLP.drawBuffers = function () {};
GLP.readPixels = function (x, y, w, h, fmt, type, px) { if (px && px.fill) px.fill(0); };
GLP.getInternalformatParameter = function () { return new Int32Array([0]); };
GLP.getIndexedParameter = function () { return null; };
/* consultas / sincronizacao (sem efeito) */
GLP.createQuery = function () { return new WebGLQuery(); };
GLP.deleteQuery = GLP.beginQuery = GLP.endQuery = function () {};
GLP.getQuery = function () { return null; };
GLP.getQueryParameter = function (q, p) { return p === 0x8867 ? true : 0; };
GLP.fenceSync = function () { return new WebGLSync(); };
GLP.clientWaitSync = function () { return 0x911A; };
GLP.waitSync = GLP.deleteSync = function () {};
GLP.getSyncParameter = function () { return 0x9119; };
GLP.createTransformFeedback = function () { return new WebGLTransformFeedback(); };
GLP.bindTransformFeedback = GLP.deleteTransformFeedback = GLP.beginTransformFeedback = GLP.endTransformFeedback = GLP.pauseTransformFeedback = GLP.resumeTransformFeedback = GLP.transformFeedbackVaryings = function () {};
GLP.getTransformFeedbackVarying = function () { return null; };

/* ---------- alvo / limpeza ---------- */
GLP._dst = function () { return this._fb ? this._fb._cid : this.canvas._cid; };
GLP._dstH = function () { return this._fb ? this._fb._h : this.canvas.height; };
GLP._begin = function () {
  if (this._fb) this._fb._ver = (this._fb._ver || 0) + 1;
  /* o navegador apaga o canvas depois de mostrar (preserveDrawingBuffer: false) */
  if (this._lastFrame !== __glFrame) {
    this._lastFrame = __glFrame;
    if (!this._attrs.preserveDrawingBuffer) { N.canvasReset(this.canvas._cid); if (!this._fb) this._clipKey = null; }
  }
  var cid = this._dst();
  if (cid < 0) return false;
  __target(cid);
  /* recorte (scissor) */
  var key = this._caps[0x0C11] ? this._sc.join(',') + '|' + cid : 'none|' + cid;
  if (key !== this._clipKey) {
    this._clipKey = key;
    if (this._caps[0x0C11]) { var H = this._dstH(), s = this._sc; N.clip(s[0], H - s[1] - s[3], s[0] + s[2], H - s[1]); }
    else N.noClip();
  }
  return true;
};
GLP.clear = function (mask) {
  if (!this._begin()) return;
  var cid = this._dst(), W = this._fb ? this._fb._w : this.canvas.width, H = this._dstH();
  var x0 = 0, y0 = 0, x1 = W, y1 = H;
  var sc = this._caps[0x0C11];
  if (sc) { var s = this._sc; x0 = Math.max(0, s[0]); x1 = Math.min(W, s[0] + s[2]); y0 = Math.max(0, H - s[1] - s[3]); y1 = Math.min(H, H - s[1]); if (x1 <= x0 || y1 <= y0) return; }
  if (mask & 0x4000) {
    var full = !sc || (x0 <= 0 && y0 <= 0 && x1 >= W && y1 >= H);
    if (full) { N.canvasReset(cid); this._clipKey = null; this._begin(); }
    var c = this._clearColor, a = this._attrs.alpha || this._fb ? c[3] : 1;
    if (a > 0 && (this._colorMask[0] || this._colorMask[1] || this._colorMask[2])) {
      var cl = function (v) { return Math.max(0, Math.min(255, Math.round(v * 255))); };
      N.quad(x0, y0, x1, y0, x1, y1, x0, y1, cl(c[0]), cl(c[1]), cl(c[2]), cl(a));
    }
  }
  if (mask & 0x100) N.zclear(x0, y0, x1, y1);
};
GLP.clearBufferfv = function (buf, i, v) { if (buf === 0x1800) { var o = this._clearColor; this._clearColor = [v[0], v[1], v[2], v[3]]; this.clear(0x4000); this._clearColor = o; } else if (buf === 0x1801) this.clear(0x100); };
GLP.clearBufferiv = GLP.clearBufferuiv = GLP.clearBufferfv;
GLP.clearBufferfi = function () { this.clear(0x100); };

/* ---------- desenho ---------- */
var __glPV = new Float64Array(13 * 4096);         /* vertices processados: x,y,z,w, r,g,b,a, s,t, unidade, tamanho, descarte */
var __glVO = new Float64Array(256);               /* saida do vertex shader */
var __glStamp = new Int32Array(65536), __glSlot = new Int32Array(65536), __glDrawId = 0;
var __glOut = new Float32Array(30 * 512), __glOutN = 0, __glOutTex = -2, __glOutFlags = 0;
var __GL_G = 3;                                   /* banda de guarda do recorte (em unidades de w) */

function __glFlush() {
  if (__glOutN) { N.gl3d(__glOut, __glOutN, __glOutTex, __glOutFlags); __glOutN = 0; }
}
/* emite um triangulo ja projetado: tres vertices [x,y,z,q,r,g,b,a,s,t] */
function __glAlloc(tex, flags) {
  var id = tex && tex._id >= 0 ? tex._id : -1;
  if (id !== __glOutTex || flags !== __glOutFlags || __glOutN === 512) { if (__glOutN) __glFlush(); __glOutTex = id; __glOutFlags = flags; }
  return (__glOutN++) * 30;
}
function __glEmit(a, b, c, tex, flags) {
  var o = __glAlloc(tex, flags), O = __glOut;
  for (var k = 0; k < 10; k++) { O[o + k] = a[k]; O[o + 10 + k] = b[k]; O[o + 20 + k] = c[k]; }
}
/* escreve um vertice processado (PV) ja projetado em O[o..o+9] */
function __glPutV(O, o, PV, p, sx, sy, dr0, drs, flip) {
  var iw = 1 / PV[p + 3];
  O[o] = sx; O[o + 1] = sy; O[o + 2] = dr0 + (PV[p + 2] * iw + 1) * 0.5 * drs; O[o + 3] = iw;
  O[o + 4] = PV[p + 4]; O[o + 5] = PV[p + 5]; O[o + 6] = PV[p + 6]; O[o + 7] = PV[p + 7];
  O[o + 8] = PV[p + 8]; O[o + 9] = flip ? 1 - PV[p + 9] : PV[p + 9];
}

GLP._fetchers = function (L, iid) {
  var vao = this._vao, out = [];
  for (var i = 0; i < L.attribs.length; i++) {
    var at = L.attribs[i], nc = __GLSL.ncomp(at.t) || 1, st = vao._a[at.loc] || { en: false };
    if (!st.en || !st.buf) {
      var cv = this._cattr[at.loc] || [0, 0, 0, 1];
      var val = nc === 1 ? cv[0] : cv.slice(0, nc);
      out.push((function (v) { return function () { return v; }; })(val));
      continue;
    }
    out.push(this._fetcher(st, nc, iid));
  }
  return out;
};
GLP._fetcher = function (st, nc, iid) {
  var b = st.buf, size = st.size, type = st.type;
  var bpe = type === 0x1406 || type === 0x1404 || type === 0x1405 ? 4 : type === 0x1402 || type === 0x1403 || type === 0x140B ? 2 : 1;
  var stride = st.stride || size * bpe, off = st.off;
  var fixed = st.div > 0 ? Math.floor(iid / st.div) : -1;
  var def = [0, 0, 0, 1];
  if (type === 0x1406 && (off & 3) === 0 && (stride & 3) === 0) {
    var f = __glBufView(b, 'f32'), s4 = stride >> 2, o4 = off >> 2;
    var get, A = [0, 0, 0, 1].slice(0, nc), fl = f.length;
    /* um array reaproveitado por atributo (o shader so le os atributos) */
    if (nc === 1) get = function (i) { return f[o4 + i * s4]; };
    else if (nc === 2) get = size >= 2 ? function (i) { var p = o4 + i * s4; A[0] = f[p]; A[1] = f[p + 1]; return A; } : function (i) { A[0] = f[o4 + i * s4]; A[1] = 0; return A; };
    else if (nc === 3) get = size >= 3 ? function (i) { var p = o4 + i * s4; A[0] = f[p]; A[1] = f[p + 1]; A[2] = f[p + 2]; return A; } : function (i) { var p = o4 + i * s4; A[0] = f[p]; A[1] = size > 1 ? f[p + 1] : 0; A[2] = 0; return A; };
    else get = size >= 4 ? function (i) { var p = o4 + i * s4; A[0] = f[p]; A[1] = f[p + 1]; A[2] = f[p + 2]; A[3] = f[p + 3]; return A; }
      : size === 3 ? function (i) { var p = o4 + i * s4; A[0] = f[p]; A[1] = f[p + 1]; A[2] = f[p + 2]; A[3] = 1; return A; }
      : function (i) { var p = o4 + i * s4; A[0] = f[p]; A[1] = size > 1 ? f[p + 1] : 0; A[2] = 0; A[3] = 1; return A; };
    if (fixed >= 0) { var fv0 = get(fixed); fv0 = Array.isArray(fv0) ? fv0.slice() : fv0; return function () { return fv0; }; }
    return get;
  }
  /* caminho generico (bytes, shorts, normalizacao) */
  var dv = __glBufView(b, 'dv'), norm = st.norm;
  var rd = function (p) {
    switch (type) {
      case 0x1400: { var v = dv.getInt8(p); return norm ? Math.max(-1, v / 127) : v; }
      case 0x1401: { var u = dv.getUint8(p); return norm ? u / 255 : u; }
      case 0x1402: { var s = dv.getInt16(p, true); return norm ? Math.max(-1, s / 32767) : s; }
      case 0x1403: { var us = dv.getUint16(p, true); return norm ? us / 65535 : us; }
      case 0x1404: return dv.getInt32(p, true);
      case 0x1405: return dv.getUint32(p, true);
      case 0x1406: return dv.getFloat32(p, true);
    }
    return 0;
  };
  var len = dv.byteLength;
  var get2 = function (i) {
    var p = off + i * stride;
    if (nc === 1) return p + bpe <= len ? rd(p) : 0;
    var o = new Array(nc);
    for (var k = 0; k < nc; k++) o[k] = k < size && p + (k + 1) * bpe <= len ? rd(p + k * bpe) : def[k];
    return o;
  };
  if (fixed >= 0) { var fv2 = get2(fixed); return function () { return fv2; }; }
  return get2;
};

var __glBM = [{ bm: 0, pre: false }, { bm: 1, pre: false }, { bm: 2, pre: false }, { bm: 3, pre: false }, { bm: 0, pre: true }];
GLP._blendMode = function () {
  if (!this._caps[0x0BE2]) return __glBM[1];
  var s = this._bsrc, d = this._bdst;
  if (s === 0x302 && d === 0x303) return __glBM[0];
  if (s === 1 && d === 0x303) return __glBM[4];
  if (s === 0x302 && d === 1) return __glBM[2];
  if (s === 1 && d === 1) return __glBM[3];
  if (s === 1 && d === 0) return __glBM[1];
  if (s === 0 && d === 1) return null;
  return __glBM[0];
};

GLP.drawArrays = function (mode, first, count) { this._draw(mode, first, count, null, 1); };
GLP.drawElements = function (mode, count, type, offset) { this._drawEl(mode, count, type, offset, 1); };
GLP.drawRangeElements = function (mode, s, e, count, type, offset) { this._drawEl(mode, count, type, offset, 1); };
GLP.drawArraysInstanced = function (mode, first, count, n) { this._draw(mode, first, count, null, n); };
GLP.drawElementsInstanced = function (mode, count, type, offset, n) { this._drawEl(mode, count, type, offset, n); };
GLP._drawEl = function (mode, count, type, offset, n) {
  var eb = this._vao._elem; if (!eb) { this._seterr(0x502); return; }
  var bpe = type === 0x1403 ? 2 : type === 0x1405 ? 4 : 1;
  offset = offset | 0;
  if (offset % bpe || offset < 0) return;
  var avail = (eb._data.length - offset) / bpe | 0;
  if (count > avail) count = avail;
  this._draw(mode, 0, count, null, n, eb, bpe, offset);
};
GLP._draw = function (mode, first, count, idx, instances, eb, ibpe, ioff) {
  var p = this._prog;
  if (!p || !p._ok || count <= 0) return;
  if (this._ubo) this._syncUBO(p);
  var cm = this._colorMask; if (!cm[0] && !cm[1] && !cm[2]) return;
  if (this._caps[0x0B71] && this._depthFunc === 0x200) return;
  var blend = this._blendMode(); if (!blend) return;
  if (!this._begin()) return;
  var L = p._L;
  var self = this, units = this._units;
  var natOK = p._nat >= 0 && (mode === 4 || mode === 5 || mode === 6);
  for (var ui = 0, um = this._umax || 0; ui < um; ui++) {
    var ut = units[ui].t;
    if (ut && ut._fbo && ut._fbo !== this._fb && ut._ver !== ut._fbo._ver && ut._fbo._cid >= 0) {
      __glFlush();
      if (ut._own && ut._id >= 0) N.texFree(ut._id);
      ut._id = N.canvasTex(ut._fbo._cid, 0, 0, ut._fbo._w, ut._fbo._h); ut._own = ut._id >= 0;
      ut._flip = true; ut._ver = ut._fbo._ver;
    }
  }
  if (natOK && this._drawNative(p, mode, first, count, eb, ibpe, ioff, instances, blend)) return;
  if (eb) idx = ibpe === 2 ? __glBufView(eb, 'u16').subarray(ioff >> 1, (ioff >> 1) + count) : ibpe === 4 ? __glBufView(eb, 'u32').subarray(ioff >> 2, (ioff >> 2) + count) : eb._data.subarray(ioff, ioff + count);
  if (p._nat >= 0) __glReplayU(p);
  if (p._dirty) { L.vs.prep(); L.fs.prep(); p._dirty = false; }
  __GLSL.RT.__T.size = function (u) { var t = units[u] && units[u].t; return t ? [t._w || 1, t._h || 1] : [1, 1]; };
  var depthT = !!this._caps[0x0B71] && this._depthFunc !== 0x207;
  var depthW = !!this._caps[0x0B71] && this._depthMask;
  var baseFlags = (depthT ? 4 : 0) | (depthW ? 8 : 0) | (blend.bm << 4) | (p._alpha ? 128 : 0);
  var pre = blend.pre, opaque = blend.bm === 1;
  var vp = this._vp, H = this._dstH(), dr = this._dr;
  var vx = vp[0], vy = vp[1], vw = vp[2], vh = vp[3];
  var cull = this._caps[0x0B44] ? this._cullMode : 0, ccw = this._frontFace === 0x901;
  var S = L.stride, VO = __glVO.length >= S ? __glVO : (__glVO = new Float64Array(S + 16));
  var na = L.attribs.length, vs = L.vs, fs = L.fs, T = __GLSL.RT.__T, D = __GLSL.RT.__D;
  var pointUV = L.fsInfo.usesPointCoord;
  var needFC = !!L.fsInfo.usesFragCoord;
  for (var inst = 0; inst < instances; inst++) {
    var F = this._fetchers(L, inst);
    var f0 = F[0], f1 = F[1], f2 = F[2], f3 = F[3], f4 = F[4], f5 = F[5];
    __glDrawId++;
    if (__glDrawId > 0x3FFFFFFF) { __glDrawId = 1; __glStamp.fill(0); }
    var did = __glDrawId, npv = 0;
    var PV = __glPV;
    /* processa (ou reaproveita) o vertice v; devolve o deslocamento em PV */
    var vert = function (v) {
      if (v >= __glStamp.length) { var ns = new Int32Array(Math.max(v + 1, __glStamp.length * 2)); ns.set(__glStamp); __glStamp = ns; var nl = new Int32Array(ns.length); nl.set(__glSlot); __glSlot = nl; }
      if (__glStamp[v] === did) return __glSlot[v];
      switch (na) {
        case 0: vs.run(VO, 0, v, inst); break;
        case 1: vs.run(f0(v), VO, 0, v, inst); break;
        case 2: vs.run(f0(v), f1(v), VO, 0, v, inst); break;
        case 3: vs.run(f0(v), f1(v), f2(v), VO, 0, v, inst); break;
        case 4: vs.run(f0(v), f1(v), f2(v), f3(v), VO, 0, v, inst); break;
        case 5: vs.run(f0(v), f1(v), f2(v), f3(v), f4(v), VO, 0, v, inst); break;
        case 6: vs.run(f0(v), f1(v), f2(v), f3(v), f4(v), f5(v), VO, 0, v, inst); break;
        default: vs.run.apply(null, F.map(function (f) { return f(v); }).concat([VO, 0, v, inst]));
      }
      var x = VO[0], y = VO[1], z = VO[2], w = VO[3];
      var fx = 0, fy = 0, fz = 0, fw = 1;
      if (needFC && w > 1e-6) { var iw = 1 / w; fx = vx + (x * iw + 1) * 0.5 * vw; fy = vy + (y * iw + 1) * 0.5 * vh; fz = dr[0] + (z * iw + 1) * 0.5 * (dr[1] - dr[0]); fw = iw; }
      T.u = -1;
      var col = fs.run(VO, 0, fx, fy, fz, fw, true);
      if (T.u >= 0) {
        /* a cor depende da textura? (ex.: Phaser ignora a textura nos preenchimentos) */
        var c0 = col[0], c1 = col[1], c2 = col[2], c3 = col[3], dd = D.d, tu = T.u, tsv = T.s, ttv = T.t;
        T.zero = true;
        var colz = fs.run(VO, 0, fx, fy, fz, fw, true);
        T.zero = false;
        D.d = dd; T.u = tu; T.s = tsv; T.t = ttv;
        if (Math.abs(colz[0] - c0) < 1e-5 && Math.abs(colz[1] - c1) < 1e-5 && Math.abs(colz[2] - c2) < 1e-5 && Math.abs(colz[3] - c3) < 1e-5) T.u = -1;
        col = [c0, c1, c2, c3];
      }
      if (npv * 13 + 13 > PV.length) { var np = new Float64Array(PV.length * 2); np.set(PV); PV = __glPV = np; }
      var o = npv * 13;
      PV[o] = x; PV[o + 1] = y; PV[o + 2] = z; PV[o + 3] = w;
      var r = col[0], g = col[1], b = col[2], a = col[3];
      r = r > 1 ? 1 : r < 0 ? 0 : r; g = g > 1 ? 1 : g < 0 ? 0 : g; b = b > 1 ? 1 : b < 0 ? 0 : b; a = a > 1 ? 1 : a < 0 ? 0 : (a || 0);
      if (pre && a > 0.004) { r = Math.min(1, r / a); g = Math.min(1, g / a); b = Math.min(1, b / a); }
      if (opaque) a = 1;
      PV[o + 4] = r * 255; PV[o + 5] = g * 255; PV[o + 6] = b * 255; PV[o + 7] = a * 255;
      PV[o + 8] = T.s; PV[o + 9] = T.t; PV[o + 10] = T.u; PV[o + 11] = VO[4]; PV[o + 12] = D.d;
      __glStamp[v] = did; __glSlot[v] = o; npv++;
      return o;
    };
    var at = function (k) { return vert(idx ? idx[k] : first + k); };
    var texOf = function (o) { var u = PV[o + 10]; if (u < 0) return null; var un = units[u | 0]; return un ? un.t : null; };
    var flagsOf = function (t) {
      if (!t) return baseFlags;
      return baseFlags | ((t._mag === 0x2601) ? 1 : 0) | ((t._wrapS !== 0x812F || t._wrapT !== 0x812F) ? 2 : 0);
    };
    var tri = function (o0, o1, o2) {
      if (PV[o0 + 12] && PV[o1 + 12] && PV[o2 + 12]) return;
      var t = texOf(o0);
      self._tri(PV, o0, o1, o2, t, flagsOf(t), vx, vy, vw, vh, H, dr, cull, ccw);
    };
    var k;
    switch (mode) {
      case 4: for (k = 0; k + 2 < count; k += 3) tri(at(k), at(k + 1), at(k + 2)); break;
      case 5: for (k = 0; k + 2 < count; k++) { if (k & 1) tri(at(k + 1), at(k), at(k + 2)); else tri(at(k), at(k + 1), at(k + 2)); } break;
      case 6: { var c0 = at(0); for (k = 1; k + 1 < count; k++) tri(c0, at(k), at(k + 1)); break; }
      case 1: for (k = 0; k + 1 < count; k += 2) this._line(PV, at(k), at(k + 1), vx, vy, vw, vh, H, dr, baseFlags & ~128); break;
      case 3: case 2: { var prev = at(0), f00 = prev; for (k = 1; k < count; k++) { var cur = at(k); this._line(PV, prev, cur, vx, vy, vw, vh, H, dr, baseFlags & ~128); prev = cur; } if (mode === 2 && count > 2) this._line(PV, prev, f00, vx, vy, vw, vh, H, dr, baseFlags & ~128); break; }
      case 0: for (k = 0; k < count; k++) { var po = at(k), pt = texOf(po); this._point(PV, po, pt, flagsOf(pt), vx, vy, vw, vh, H, dr, pointUV); } break;
    }
  }
  __glFlush();
};
var __glState = new Float32Array(15), __glUnits = new Int32Array(48).fill(-1);
GLP._drawNative = function (p, mode, first, count, eb, ibpe, ioff, instances, blend) {
  var info = p._svm, L = p._L, U = p._U;
  var vao = this._vao, ad = p._ad, defs = p._defs, bufs = p._bufs, A = info.attribs;
  for (var a = 0; a < A.length; a++) {
    var st = vao._a[A[a].loc] || {}, o = a * 12, en = !!(st.en && st.buf);
    ad[o] = A[a].reg; ad[o + 1] = A[a].nc; ad[o + 2] = en ? 1 : 0;
    ad[o + 3] = st.type || 0x1406; ad[o + 4] = st.norm ? 1 : 0; ad[o + 5] = st.size || 4; ad[o + 6] = st.stride || 0; ad[o + 7] = st.off || 0; ad[o + 8] = st.div || 0;
    bufs[a] = en ? st.buf._data : null;
    var cv = this._cattr[A[a].loc] || [0, 0, 0, 1];
    defs[a * 4] = cv[0]; defs[a * 4 + 1] = cv[1]; defs[a * 4 + 2] = cv[2]; defs[a * 4 + 3] = cv[3];
  }
  var S = __glState, vp = this._vp;
  var depthT = !!this._caps[0x0B71] && this._depthFunc !== 0x207, depthW = !!this._caps[0x0B71] && this._depthMask;
  S[0] = vp[0]; S[1] = vp[1]; S[2] = vp[2]; S[3] = vp[3]; S[4] = this._dstH(); S[5] = this._dr[0]; S[6] = this._dr[1];
  S[7] = this._caps[0x0B44] ? this._cullMode : 0; S[8] = this._frontFace === 0x901 ? 1 : 0;
  S[9] = (depthT ? 4 : 0) | (depthW ? 8 : 0) | (blend.bm << 4) | (p._alpha ? 128 : 0);
  S[10] = blend.pre ? 1 : 0; S[11] = blend.bm === 1 ? 1 : 0; S[12] = L.fsInfo.usesFragCoord ? 1 : 0;
  S[13] = eb ? ibpe : 0; S[14] = eb ? ioff : 0;
  var UN = __glUnits, units = this._units, um = this._umax || 0;
  for (var k = 0; k < 16; k++) {
    if (k >= um) { if (UN[k * 3] === -1) break; UN[k * 3] = -1; continue; }
    var t = units[k].t;
    if (t && t._id >= 0) { UN[k * 3] = t._id; UN[k * 3 + 1] = (t._mag === 0x2601 ? 1 : 0) | ((t._wrapS !== 0x812F || t._wrapT !== 0x812F) ? 2 : 0); UN[k * 3 + 2] = t._flip ? 1 : 0; }
    else { UN[k * 3] = -1; UN[k * 3 + 1] = 0; UN[k * 3 + 2] = 0; }
  }
  __glFlush();
  return N.glDraw(p._nat, U, ad, bufs, defs, mode, first, count, eb ? eb._data : null, instances, S, UN);
};
/* projeta um vertice de recorte [x,y,z,w,r,g,b,a,s,t] para a tela */
function __glProj(c, vx, vy, vw, vh, H, dr, flip) {
  var iw = 1 / c[3];
  return [vx + (c[0] * iw + 1) * 0.5 * vw, H - (vy + (c[1] * iw + 1) * 0.5 * vh), dr[0] + (c[2] * iw + 1) * 0.5 * (dr[1] - dr[0]), iw, c[4], c[5], c[6], c[7], c[8], flip ? 1 - c[9] : c[9]];
}
function __glOutcode(x, y, z, w) {
  var c = 0, g = __GL_G * w;
  if (z < -w || w <= 1e-5) c |= 1;
  if (x > g) c |= 2; if (x < -g) c |= 4; if (y > g) c |= 8; if (y < -g) c |= 16;
  return c;
}
var __GL_PLANES = [
  function (v) { return v[2] + v[3] - 1e-5; },
  function (v) { return __GL_G * v[3] - v[0]; }, function (v) { return __GL_G * v[3] + v[0]; },
  function (v) { return __GL_G * v[3] - v[1]; }, function (v) { return __GL_G * v[3] + v[1]; }
];
function __glClipPoly(poly, mask) {
  for (var pl = 0; pl < 5; pl++) {
    if (!(mask & (1 << pl))) continue;
    var d = __GL_PLANES[pl], out = [];
    for (var i = 0; i < poly.length; i++) {
      var a = poly[i], b = poly[(i + 1) % poly.length], da = d(a), db = d(b);
      if (da >= 0) out.push(a);
      if ((da >= 0) !== (db >= 0)) { var t = da / (da - db), v = new Array(10); for (var k = 0; k < 10; k++) v[k] = a[k] + (b[k] - a[k]) * t; out.push(v); }
    }
    poly = out;
    if (poly.length < 3) return poly;
  }
  return poly;
}
GLP._tri = function (PV, o0, o1, o2, tex, flags, vx, vy, vw, vh, H, dr, cull, ccw) {
  var c0 = __glOutcode(PV[o0], PV[o0 + 1], PV[o0 + 2], PV[o0 + 3]);
  var c1 = __glOutcode(PV[o1], PV[o1 + 1], PV[o1 + 2], PV[o1 + 3]);
  var c2 = __glOutcode(PV[o2], PV[o2 + 1], PV[o2 + 2], PV[o2 + 3]);
  if (c0 & c1 & c2) return;
  var flip = tex ? tex._flip : false;
  if (!(c0 | c1 | c2)) {
    /* caminho rapido: nada a recortar */
    var hw = 0.5 * vw, hh = 0.5 * vh, w0 = 1 / PV[o0 + 3], w1 = 1 / PV[o1 + 3], w2 = 1 / PV[o2 + 3];
    var X0 = vx + (PV[o0] * w0 + 1) * hw, Y0 = H - (vy + (PV[o0 + 1] * w0 + 1) * hh);
    var X1 = vx + (PV[o1] * w1 + 1) * hw, Y1 = H - (vy + (PV[o1 + 1] * w1 + 1) * hh);
    var X2 = vx + (PV[o2] * w2 + 1) * hw, Y2 = H - (vy + (PV[o2 + 1] * w2 + 1) * hh);
    if (cull) {
      var ar = (X1 - X0) * (Y2 - Y0) - (X2 - X0) * (Y1 - Y0);
      var fr = ccw ? ar < 0 : ar > 0;
      if (cull === 0x408 || (cull === 0x405 && !fr) || (cull === 0x404 && fr)) return;
    }
    var o = __glAlloc(tex, flags), O = __glOut, d0 = dr[0], ds = dr[1] - dr[0];
    __glPutV(O, o, PV, o0, X0, Y0, d0, ds, flip); __glPutV(O, o + 10, PV, o1, X1, Y1, d0, ds, flip); __glPutV(O, o + 20, PV, o2, X2, Y2, d0, ds, flip);
    return;
  }
  var get = function (o) { return [PV[o], PV[o + 1], PV[o + 2], PV[o + 3], PV[o + 4], PV[o + 5], PV[o + 6], PV[o + 7], PV[o + 8], PV[o + 9]]; };
  var poly = [get(o0), get(o1), get(o2)];
  var m = c0 | c1 | c2;
  if (m) { poly = __glClipPoly(poly, m); if (poly.length < 3) return; }
  var P = poly.map(function (c) { return __glProj(c, vx, vy, vw, vh, H, dr, flip); });
  if (cull) {
    var area = (P[1][0] - P[0][0]) * (P[2][1] - P[0][1]) - (P[2][0] - P[0][0]) * (P[1][1] - P[0][1]);
    var front = ccw ? area < 0 : area > 0;
    if (cull === 0x408 || (cull === 0x405 && !front) || (cull === 0x404 && front)) return;
  }
  for (var i = 1; i + 1 < P.length; i++) __glEmit(P[0], P[i], P[i + 1], tex, flags);
};
GLP._line = function (PV, o0, o1, vx, vy, vw, vh, H, dr, flags) {
  var a = [PV[o0], PV[o0 + 1], PV[o0 + 2], PV[o0 + 3], PV[o0 + 4], PV[o0 + 5], PV[o0 + 6], PV[o0 + 7], 0, 0];
  var b = [PV[o1], PV[o1 + 1], PV[o1 + 2], PV[o1 + 3], PV[o1 + 4], PV[o1 + 5], PV[o1 + 6], PV[o1 + 7], 0, 0];
  var da = a[2] + a[3] - 1e-5, db = b[2] + b[3] - 1e-5;
  if (da < 0 && db < 0) return;
  if (da < 0 || db < 0) { var t = da / (da - db), v = new Array(10); for (var k = 0; k < 10; k++) v[k] = a[k] + (b[k] - a[k]) * t; if (da < 0) a = v; else b = v; }
  var A = __glProj(a, vx, vy, vw, vh, H, dr), B = __glProj(b, vx, vy, vw, vh, H, dr);
  var dx = B[0] - A[0], dy = B[1] - A[1], l = Math.sqrt(dx * dx + dy * dy) || 1, hw = Math.max(0.5, this._lineW * 0.5);
  var nx = -dy / l * hw, ny = dx / l * hw;
  var A0 = A.slice(), A1 = A.slice(), B0 = B.slice(), B1 = B.slice();
  A0[0] += nx; A0[1] += ny; A1[0] -= nx; A1[1] -= ny; B0[0] += nx; B0[1] += ny; B1[0] -= nx; B1[1] -= ny;
  __glEmit(A0, B0, B1, null, flags); __glEmit(A0, B1, A1, null, flags);
};
GLP._point = function (PV, o, tex, flags, vx, vy, vw, vh, H, dr, pointUV) {
  if (__glOutcode(PV[o], PV[o + 1], PV[o + 2], PV[o + 3]) & 1) return;
  if (PV[o + 12]) return;
  var c = __glProj([PV[o], PV[o + 1], PV[o + 2], PV[o + 3], PV[o + 4], PV[o + 5], PV[o + 6], PV[o + 7], PV[o + 8], PV[o + 9]], vx, vy, vw, vh, H, dr, tex ? tex._flip : false);
  var hs = Math.max(0.5, (PV[o + 11] || 1) * 0.5);
  var q = function (dx, dy, u, v) { var r = c.slice(); r[0] += dx; r[1] += dy; if (pointUV) { r[8] = u; r[9] = v; } return r; };
  var p0 = q(-hs, -hs, 0, 0), p1 = q(hs, -hs, 1, 0), p2 = q(hs, hs, 1, 1), p3 = q(-hs, hs, 0, 1);
  __glEmit(p0, p1, p2, tex, flags); __glEmit(p0, p2, p3, tex, flags);
};

function __glGetContext(canvas, type, attrs) {
  if (!__glOn) {
    if (!canvas._glWarn) { canvas._glWarn = true; console.warn('WebGL desligado (ps2.json: "webgl": false)'); }
    return null;
  }
  var v2 = type === 'webgl2';
  if (canvas._gl) return canvas._gl._v2 === v2 || !v2 ? canvas._gl : null;
  canvas._gl = __glCreate(canvas, attrs, v2);
  return canvas._gl;
}
