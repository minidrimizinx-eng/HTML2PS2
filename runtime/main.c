/*
 * HTML2PS2 - runtime
 * Roda jogos feitos em HTML + CSS + JavaScript no PlayStation 2.
 *
 *  - Motor JavaScript: QuickJS (Fabrice Bellard, licenca MIT)
 *  - O "navegador" (DOM, CSS, Canvas 2D, eventos...) fica em prelude.js
 *  - Este arquivo: carrega o GAME.PAK, expoe funcoes nativas (__ps2) e mantem
 *    uma lista de primitivas por <canvas> (o conteudo do canvas persiste entre quadros).
 */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdint.h>
#include <math.h>
#include "backend.h"
#include "qjs/quickjs.h"
#include "font.h"
#include "prelude_js.h"     /* gerado a partir de prelude.js */

/*------------------------------------------------------------------*/
/* GAME.PAK                                                          */
/*------------------------------------------------------------------*/
typedef struct {
    char    *name;
    uint32_t kind;          /* 0 = arquivo, 1 = imagem */
    uint32_t off, size;
    uint32_t w, h, dw, dh, stride;  /* imagem: tamanho logico, tamanho dos dados, stride */
    uint32_t flags, avg;            /* flags&1 = opaca ; avg = cor media 0xRRGGBB */
    int      tex;           /* textura criada (cache), -1 */
} PakEntry;

static unsigned char *pak = NULL;
static size_t pak_size = 0;
static PakEntry *ents = NULL;
static int nents = 0;

static uint32_t rd32(const unsigned char *p){ return p[0] | (p[1]<<8) | (p[2]<<16) | ((uint32_t)p[3]<<24); }

static int pak_parse(void){
    if(!pak || pak_size < 24 || memcmp(pak, "H2PPAK01", 8)) return 0;
    nents = (int)rd32(pak+12);
    uint32_t dir = rd32(pak+16);
    ents = (PakEntry*)calloc(nents, sizeof(PakEntry));
    const unsigned char *p = pak + dir;
    for(int i=0;i<nents;i++){
        uint32_t nl = rd32(p); p += 4;
        ents[i].name = (char*)malloc(nl+1); memcpy(ents[i].name, p, nl); ents[i].name[nl] = 0; p += nl;
        ents[i].kind = rd32(p); ents[i].off = rd32(p+4); ents[i].size = rd32(p+8); p += 12;
        if(ents[i].kind == 1){
            ents[i].w = rd32(p); ents[i].h = rd32(p+4); ents[i].dw = rd32(p+8);
            ents[i].dh = rd32(p+12); ents[i].stride = rd32(p+16);
            ents[i].flags = rd32(p+20); ents[i].avg = rd32(p+24); p += 28;
        }
        ents[i].tex = -1;
    }
    return 1;
}

static int ieq(const char *a, const char *b){
    while(*a && *b){
        int ca = *a, cb = *b;
        if(ca>='A'&&ca<='Z') ca += 32;
        if(cb>='A'&&cb<='Z') cb += 32;
        if(ca != cb) return 0;
        a++; b++;
    }
    return *a == *b;
}
static PakEntry *pak_find(const char *name){
    for(int i=0;i<nents;i++) if(!strcmp(ents[i].name, name)) return &ents[i];
    for(int i=0;i<nents;i++) if(ieq(ents[i].name, name)) return &ents[i];   /* Windows nao diferencia maiusculas */
    return NULL;
}

/*------------------------------------------------------------------*/
/* Texturas                                                          */
/*------------------------------------------------------------------*/
typedef struct { int be; int w, h; float sx, sy; void *own; } Tex;
#define MAX_TEX 4096
static Tex texs[MAX_TEX];
static int ntex = 0;

static int tex_add(int be, int w, int h, int dw, int dh, void *own){
    int id = -1;
    for(int i=0;i<ntex;i++) if(texs[i].be < 0){ id = i; break; }
    if(id < 0){ if(ntex >= MAX_TEX) return -1; id = ntex++; }
    texs[id].be = be; texs[id].w = w; texs[id].h = h;
    texs[id].sx = (float)dw / (float)w; texs[id].sy = (float)dh / (float)h; texs[id].own = own;
    return id;
}

/*------------------------------------------------------------------*/
/* Canvas = lista de primitivas                                      */
/*------------------------------------------------------------------*/
enum { P_TRI = 1, P_TEX, P_SUB, P_CLIP };
typedef struct {
    uint8_t type, flags; int16_t ref;     /* ref = textura ou canvas */
    float a;                              /* alpha do SUB (0..1) */
    float v[12];
    uint8_t c[12];
} Prim;
typedef struct { Prim *p; int n, cap, used; int warned; } Canvas;
#define MAX_CANVAS 512
#define CANVAS_LIMIT 16000
static Canvas cvs[MAX_CANVAS];
static int target = -1;                   /* -1 = tela */

static Prim *cv_push(void){
    Canvas *c = &cvs[target];
    if(c->n >= CANVAS_LIMIT){
        /* o jogo nunca limpa o canvas (ex.: efeito de rastro): descarta a metade mais antiga */
        if(!c->warned){ be_log("[html2ps2] canvas acumulando desenhos demais (o jogo nunca chama clearRect?) - descartando os mais antigos\n"); c->warned = 1; }
        int keep = c->n / 2;
        memmove(c->p, c->p + (c->n - keep), keep * sizeof(Prim));
        c->n = keep;
    }
    if(c->n >= c->cap){
        int nc = c->cap ? c->cap*2 : 256;
        Prim *np = (Prim*)realloc(c->p, nc*sizeof(Prim));
        if(!np) return NULL;
        c->p = np; c->cap = nc;
    }
    return &c->p[c->n++];
}

/* recorte atual na tela (para modo imediato) */
static int SW = 640, SH = 448;
static int scr_clip[4];

static inline void mtx_apply(const float *m, float x, float y, float *ox, float *oy){
    *ox = m[0]*x + m[2]*y + m[4];
    *oy = m[1]*x + m[3]*y + m[5];
}
static void mtx_mul(const float *a, const float *b, float *o){   /* o = a * b */
    float r[6];
    r[0] = a[0]*b[0] + a[2]*b[1];
    r[1] = a[1]*b[0] + a[3]*b[1];
    r[2] = a[0]*b[2] + a[2]*b[3];
    r[3] = a[1]*b[2] + a[3]*b[3];
    r[4] = a[0]*b[4] + a[2]*b[5] + a[4];
    r[5] = a[1]*b[4] + a[3]*b[5] + a[5];
    memcpy(o, r, sizeof(r));
}
static void clip_and(int *c, const int *o){
    if(o[0] > c[0]) c[0] = o[0];
    if(o[1] > c[1]) c[1] = o[1];
    if(o[2] < c[2]) c[2] = o[2];
    if(o[3] < c[3]) c[3] = o[3];
}
static void set_scissor(const int *c){
    if(c[2] < c[0] || c[3] < c[1]) be_scissor(0, 0, -1, -1);   /* vazio */
    else be_scissor(c[0], c[1], c[2], c[3]);
}

static void draw_tex_prim(const Prim *p, const float *xy, float alpha){
    Tex *t = &texs[p->ref];
    if(p->ref < 0 || p->ref >= ntex || t->be < 0) return;
    float uv[4] = { p->v[8]*t->sx, p->v[9]*t->sy, p->v[10]*t->sx, p->v[11]*t->sy };
    unsigned char c[4] = { p->c[0], p->c[1], p->c[2], (unsigned char)(p->c[3]*alpha) };
    be_texquad(t->be, xy, uv, c, p->flags);
}

static void replay(int id, const float *m, float alpha, const int *outer, int depth){
    if(id < 0 || id >= MAX_CANVAS || depth > 6) return;
    Canvas *cv = &cvs[id];
    int clip[4] = { outer[0], outer[1], outer[2], outer[3] };
    set_scissor(clip);
    for(int i=0;i<cv->n;i++){
        Prim *p = &cv->p[i];
        switch(p->type){
        case P_TRI: {
            float xy[6]; unsigned char c[12];
            for(int k=0;k<3;k++) mtx_apply(m, p->v[k*2], p->v[k*2+1], &xy[k*2], &xy[k*2+1]);
            memcpy(c, p->c, 12);
            if(alpha < 1.0f){ c[3] = (unsigned char)(c[3]*alpha); c[7] = (unsigned char)(c[7]*alpha); c[11] = (unsigned char)(c[11]*alpha); }
            be_tri(xy, c);
            break; }
        case P_TEX: {
            float xy[8];
            for(int k=0;k<4;k++) mtx_apply(m, p->v[k*2], p->v[k*2+1], &xy[k*2], &xy[k*2+1]);
            draw_tex_prim(p, xy, alpha);
            break; }
        case P_SUB: {
            float m2[6]; mtx_mul(m, p->v, m2);
            replay(p->ref, m2, alpha * p->a, clip, depth+1);
            set_scissor(clip);
            break; }
        case P_CLIP: {
            if(p->flags){ clip[0]=outer[0]; clip[1]=outer[1]; clip[2]=outer[2]; clip[3]=outer[3]; }
            else {
                float xs[4], ys[4];
                mtx_apply(m, p->v[0], p->v[1], &xs[0], &ys[0]);
                mtx_apply(m, p->v[2], p->v[1], &xs[1], &ys[1]);
                mtx_apply(m, p->v[2], p->v[3], &xs[2], &ys[2]);
                mtx_apply(m, p->v[0], p->v[3], &xs[3], &ys[3]);
                float x0=xs[0],x1=xs[0],y0=ys[0],y1=ys[0];
                for(int k=1;k<4;k++){ if(xs[k]<x0)x0=xs[k]; if(xs[k]>x1)x1=xs[k]; if(ys[k]<y0)y0=ys[k]; if(ys[k]>y1)y1=ys[k]; }
                int r[4] = { (int)floorf(x0), (int)floorf(y0), (int)ceilf(x1)-1, (int)ceilf(y1)-1 };
                clip[0]=outer[0]; clip[1]=outer[1]; clip[2]=outer[2]; clip[3]=outer[3];
                clip_and(clip, r);
            }
            set_scissor(clip);
            break; }
        }
    }
}

/*------------------------------------------------------------------*/
/* QuickJS: utilidades                                               */
/*------------------------------------------------------------------*/
static JSRuntime *rt;
static JSContext *ctx;

static void dump_error(JSContext *c){
    JSValue ex = JS_GetException(c);
    const char *s = JS_ToCString(c, ex);
    char buf[2048];
    snprintf(buf, sizeof(buf), "%s", s ? s : "(erro desconhecido)");
    if(s) JS_FreeCString(c, s);
    if(JS_IsObject(ex)){
        JSValue st = JS_GetPropertyStr(c, ex, "stack");
        if(!JS_IsUndefined(st)){
            const char *ss = JS_ToCString(c, st);
            if(ss){ size_t l = strlen(buf); snprintf(buf+l, sizeof(buf)-l, "\n%s", ss); JS_FreeCString(c, ss); }
        }
        JS_FreeValue(c, st);
    }
    /* entrega o erro para o prelude mostrar na tela */
    JSValue g = JS_GetGlobalObject(c);
    JSValue fn = JS_GetPropertyStr(c, g, "__h2p_error");
    if(JS_IsFunction(c, fn)){
        JSValue arg = JS_NewString(c, buf);
        JSValue r = JS_Call(c, fn, g, 1, &arg);
        JS_FreeValue(c, r); JS_FreeValue(c, arg);
    } else { be_log(buf); be_log("\n"); }
    JS_FreeValue(c, fn); JS_FreeValue(c, g); JS_FreeValue(c, ex);
}

static double argf(JSValueConst *argv, int i){ double d = 0; JS_ToFloat64(ctx, &d, argv[i]); return d; }
static int    argi(JSValueConst *argv, int i){ int32_t v = 0; JS_ToInt32(ctx, &v, argv[i]); return v; }
static unsigned char argc8(JSValueConst *argv, int i){
    double d = argf(argv, i); if(d < 0) d = 0; if(d > 255) d = 255; return (unsigned char)(d + 0.5);
}
static void *typed_ptr(JSValueConst v, size_t *bytes){
    size_t off, len, bpe;
    JSValue ab = JS_GetTypedArrayBuffer(ctx, v, &off, &len, &bpe);
    if(JS_IsException(ab)) return NULL;
    size_t sz; uint8_t *p = JS_GetArrayBuffer(ctx, &sz, ab);
    JS_FreeValue(ctx, ab);
    if(!p) return NULL;
    if(bytes) *bytes = len;
    return p + off;
}
#define FN(name) static JSValue name(JSContext *c, JSValueConst this_val, int argc, JSValueConst *argv)

/*------------------------------------------------------------------*/
/* Funcoes nativas (__ps2.*)                                         */
/*------------------------------------------------------------------*/
FN(n_screen){ JSValue a = JS_NewArray(c); JS_SetPropertyUint32(c,a,0,JS_NewInt32(c,SW)); JS_SetPropertyUint32(c,a,1,JS_NewInt32(c,SH)); return a; }
FN(n_now){ return JS_NewFloat64(c, be_now_ms()); }
FN(n_log){ const char *s = JS_ToCString(c, argv[0]); if(s){ be_log(s); be_log("\n"); JS_FreeCString(c, s); } return JS_UNDEFINED; }

FN(n_manifest){
    PakEntry *e = pak_find("__h2p_manifest.json");
    if(!e) return JS_NewString(c, "{}");
    return JS_NewStringLen(c, (const char*)pak + e->off, e->size);
}
FN(n_exists){
    const char *s = JS_ToCString(c, argv[0]); if(!s) return JS_FALSE;
    PakEntry *e = pak_find(s); JS_FreeCString(c, s);
    return JS_NewBool(c, e != NULL);
}
FN(n_readText){
    const char *s = JS_ToCString(c, argv[0]); if(!s) return JS_NULL;
    PakEntry *e = pak_find(s); JS_FreeCString(c, s);
    if(!e || e->kind != 0) return JS_NULL;
    return JS_NewStringLen(c, (const char*)pak + e->off, e->size);
}
FN(n_readBin){
    const char *s = JS_ToCString(c, argv[0]); if(!s) return JS_NULL;
    PakEntry *e = pak_find(s); JS_FreeCString(c, s);
    if(!e || e->kind != 0) return JS_NULL;
    return JS_NewArrayBufferCopy(c, pak + e->off, e->size);
}
FN(n_image){
    const char *s = JS_ToCString(c, argv[0]); if(!s) return JS_NULL;
    PakEntry *e = pak_find(s); JS_FreeCString(c, s);
    if(!e || e->kind != 1) return JS_NULL;
    if(e->tex < 0){
        int be = be_tex_new(e->dw, e->dh, e->stride, pak + e->off);
        if(be < 0) return JS_NULL;
        e->tex = tex_add(be, e->w, e->h, e->dw, e->dh, NULL);
    }
    JSValue a = JS_NewArray(c);
    JS_SetPropertyUint32(c,a,0,JS_NewInt32(c,e->tex));
    JS_SetPropertyUint32(c,a,1,JS_NewInt32(c,e->w));
    JS_SetPropertyUint32(c,a,2,JS_NewInt32(c,e->h));
    JS_SetPropertyUint32(c,a,3,JS_NewInt32(c,e->flags & 1));
    JS_SetPropertyUint32(c,a,4,JS_NewInt32(c,(e->avg>>16)&255));
    JS_SetPropertyUint32(c,a,5,JS_NewInt32(c,(e->avg>>8)&255));
    JS_SetPropertyUint32(c,a,6,JS_NewInt32(c,e->avg&255));
    return a;
}
/* texNew(w, h, Uint8ClampedArray rgba) -> id */
FN(n_texNew){
    int w = argi(argv,0), h = argi(argv,1);
    size_t len = 0; unsigned char *src = (unsigned char*)typed_ptr(argv[2], &len);
    if(w <= 0 || h <= 0 || !src || len < (size_t)w*h*4) return JS_NewInt32(c, -1);
    int dw = w > 1024 ? 1024 : w, dh = h > 1024 ? 1024 : h;
    int stride = (dw + 7) & ~7;
    unsigned char *buf = (unsigned char*)aligned_alloc(128, ((size_t)stride*dh*4 + 127) & ~127);
    if(!buf) return JS_NewInt32(c, -1);
    memset(buf, 0, (size_t)stride*dh*4);
    for(int y=0;y<dh;y++){
        int sy = y * h / dh;
        for(int x=0;x<dw;x++){
            int sx = x * w / dw;
            const unsigned char *s = src + ((size_t)sy*w + sx)*4;
            unsigned char *d = buf + ((size_t)y*stride + x)*4;
            d[0] = s[0]; d[1] = s[1]; d[2] = s[2]; d[3] = (unsigned char)((s[3] + 1) >> 1);
        }
    }
    int be = be_tex_new(dw, dh, stride, buf);
    if(be < 0){ free(buf); return JS_NewInt32(c, -1); }
    return JS_NewInt32(c, tex_add(be, w, h, dw, dh, buf));
}
FN(n_texFree){
    int id = argi(argv,0);
    if(id >= 0 && id < ntex && texs[id].be >= 0 && texs[id].own){
        be_tex_free(texs[id].be); free(texs[id].own); texs[id].be = -1; texs[id].own = NULL;
    }
    return JS_UNDEFINED;
}

static int font_tex = -1;
FN(n_font){
    if(font_tex < 0){
        int stride = FONT_TEX_W;
        unsigned char *buf = (unsigned char*)aligned_alloc(128, FONT_TEX_W*FONT_TEX_H*4);
        for(int i=0;i<FONT_TEX_W*FONT_TEX_H;i++){
            buf[i*4] = 255; buf[i*4+1] = 255; buf[i*4+2] = 255; buf[i*4+3] = (unsigned char)((font_alpha[i]+1) >> 1);
        }
        int be = be_tex_new(FONT_TEX_W, FONT_TEX_H, stride, buf);
        font_tex = tex_add(be, FONT_TEX_W, FONT_TEX_H, FONT_TEX_W, FONT_TEX_H, buf);
    }
    JSValue o = JS_NewObject(c);
    JS_SetPropertyStr(c, o, "size", JS_NewInt32(c, FONT_SIZE));
    JS_SetPropertyStr(c, o, "ascent", JS_NewInt32(c, FONT_ASCENT));
    JS_SetPropertyStr(c, o, "descent", JS_NewInt32(c, FONT_DESCENT));
    JS_SetPropertyStr(c, o, "tex", JS_NewInt32(c, font_tex));
    JSValue g = JS_NewArray(c);
    for(int i=0;i<FONT_NGLYPHS;i++)
        for(int k=0;k<8;k++) JS_SetPropertyUint32(c, g, i*8+k, JS_NewInt32(c, font_glyphs[i][k]));
    JS_SetPropertyStr(c, o, "glyphs", g);
    return o;
}

FN(n_canvasNew){
    for(int i=0;i<MAX_CANVAS;i++) if(!cvs[i].used){ cvs[i].used = 1; cvs[i].n = 0; cvs[i].warned = 0; return JS_NewInt32(c, i); }
    return JS_NewInt32(c, -1);
}
FN(n_canvasReset){ int id = argi(argv,0); if(id>=0 && id<MAX_CANVAS) cvs[id].n = 0; return JS_UNDEFINED; }
FN(n_canvasFree){
    int id = argi(argv,0);
    if(id>=0 && id<MAX_CANVAS){ free(cvs[id].p); memset(&cvs[id], 0, sizeof(Canvas)); if(target == id) target = -1; }
    return JS_UNDEFINED;
}
FN(n_canvasCount){ int id = argi(argv,0); return JS_NewInt32(c, (id>=0 && id<MAX_CANVAS) ? cvs[id].n : 0); }
FN(n_target){ int id = argi(argv,0); target = (id >= 0 && id < MAX_CANVAS && cvs[id].used) ? id : -1; return JS_UNDEFINED; }

static void emit_tri(const float *xy, const unsigned char *c12){
    if(target < 0){ be_tri(xy, c12); return; }
    Prim *p = cv_push(); if(!p) return;
    p->type = P_TRI; memcpy(p->v, xy, 6*sizeof(float)); memcpy(p->c, c12, 12);
}
/* tris(Float32Array xy, n, r,g,b,a) */
FN(n_tris){
    size_t len; float *xy = (float*)typed_ptr(argv[0], &len);
    int n = argi(argv,1);
    if(!xy || (size_t)n*6*sizeof(float) > len) return JS_UNDEFINED;
    unsigned char col[12];
    col[0]=argc8(argv,2); col[1]=argc8(argv,3); col[2]=argc8(argv,4); col[3]=argc8(argv,5);
    memcpy(col+4, col, 4); memcpy(col+8, col, 4);
    if(col[3] == 0) return JS_UNDEFINED;
    for(int i=0;i<n;i++) emit_tri(xy + i*6, col);
    return JS_UNDEFINED;
}
/* trisC(Float32Array [x,y,r,g,b,a]*3*n, n) */
FN(n_trisC){
    size_t len; float *v = (float*)typed_ptr(argv[0], &len);
    int n = argi(argv,1);
    if(!v || (size_t)n*18*sizeof(float) > len) return JS_UNDEFINED;
    for(int i=0;i<n;i++){
        float xy[6]; unsigned char col[12];
        for(int k=0;k<3;k++){
            const float *s = v + i*18 + k*6;
            xy[k*2] = s[0]; xy[k*2+1] = s[1];
            for(int j=0;j<4;j++){ float f = s[2+j]; col[k*4+j] = (unsigned char)(f < 0 ? 0 : f > 255 ? 255 : f); }
        }
        emit_tri(xy, col);
    }
    return JS_UNDEFINED;
}
/* quad(x0,y0,...,x3,y3, r,g,b,a) */
FN(n_quad){
    float q[8]; for(int i=0;i<8;i++) q[i] = (float)argf(argv,i);
    unsigned char col[12]; col[0]=argc8(argv,8); col[1]=argc8(argv,9); col[2]=argc8(argv,10); col[3]=argc8(argv,11);
    if(col[3] == 0) return JS_UNDEFINED;
    memcpy(col+4, col, 4); memcpy(col+8, col, 4);
    float t1[6] = { q[0],q[1], q[2],q[3], q[4],q[5] };
    float t2[6] = { q[0],q[1], q[4],q[5], q[6],q[7] };
    emit_tri(t1, col); emit_tri(t2, col);
    return JS_UNDEFINED;
}
/* texQuad(tex, x0,y0,x1,y1,x2,y2,x3,y3, u0,v0,u1,v1, r,g,b,a, flags) */
FN(n_texQuad){
    Prim tmp; Prim *p = &tmp;
    int tex = argi(argv,0);
    if(tex < 0 || tex >= ntex || texs[tex].be < 0) return JS_UNDEFINED;
    unsigned char a = argc8(argv,16);
    if(a == 0) return JS_UNDEFINED;
    if(target >= 0){ p = cv_push(); if(!p) return JS_UNDEFINED; }
    p->type = P_TEX; p->ref = (int16_t)tex; p->flags = (uint8_t)argi(argv,17);
    for(int i=0;i<12;i++) p->v[i] = (float)argf(argv, 1+i);
    p->c[0]=argc8(argv,13); p->c[1]=argc8(argv,14); p->c[2]=argc8(argv,15); p->c[3]=a;
    if(target < 0) draw_tex_prim(p, p->v, 1.0f);
    return JS_UNDEFINED;
}
/* sub(canvas, a,b,c,d,e,f, alpha) - desenha um canvas dentro de outro */
FN(n_sub){
    int id = argi(argv,0);
    if(id < 0 || id >= MAX_CANVAS || !cvs[id].used || id == target) return JS_UNDEFINED;
    float m[6]; for(int i=0;i<6;i++) m[i] = (float)argf(argv,1+i);
    float al = (float)argf(argv,7) / 255.0f;
    if(target < 0){ replay(id, m, al, scr_clip, 0); set_scissor(scr_clip); return JS_UNDEFINED; }
    Prim *p = cv_push(); if(!p) return JS_UNDEFINED;
    p->type = P_SUB; p->ref = (int16_t)id; p->a = al; memcpy(p->v, m, sizeof(m));
    return JS_UNDEFINED;
}
/* clip(x0,y0,x1,y1) / noClip() no alvo atual */
FN(n_clip){
    float r[4]; for(int i=0;i<4;i++) r[i] = (float)argf(argv,i);
    if(target < 0){
        int cr[4] = { (int)floorf(r[0]), (int)floorf(r[1]), (int)ceilf(r[2])-1, (int)ceilf(r[3])-1 };
        scr_clip[0]=0; scr_clip[1]=0; scr_clip[2]=SW-1; scr_clip[3]=SH-1;
        clip_and(scr_clip, cr); set_scissor(scr_clip);
        return JS_UNDEFINED;
    }
    Prim *p = cv_push(); if(!p) return JS_UNDEFINED;
    p->type = P_CLIP; p->flags = 0; memcpy(p->v, r, sizeof(r));
    return JS_UNDEFINED;
}
FN(n_noClip){
    if(target < 0){ scr_clip[0]=0; scr_clip[1]=0; scr_clip[2]=SW-1; scr_clip[3]=SH-1; set_scissor(scr_clip); return JS_UNDEFINED; }
    Prim *p = cv_push(); if(!p) return JS_UNDEFINED;
    p->type = P_CLIP; p->flags = 1;
    return JS_UNDEFINED;
}

FN(n_frameBegin){
    target = -1;
    scr_clip[0]=0; scr_clip[1]=0; scr_clip[2]=SW-1; scr_clip[3]=SH-1;
    be_begin(argi(argv,0), argi(argv,1), argi(argv,2));
    set_scissor(scr_clip);
    return JS_UNDEFINED;
}
/* present(canvas, a,b,c,d,e,f, alpha, x0,y0,x1,y1) */
FN(n_present){
    int id = argi(argv,0);
    if(id < 0 || id >= MAX_CANVAS || !cvs[id].used) return JS_UNDEFINED;
    float m[6]; for(int i=0;i<6;i++) m[i] = (float)argf(argv,1+i);
    float al = (float)argf(argv,7)/255.0f;
    int cl[4] = { (int)floorf(argf(argv,8)), (int)floorf(argf(argv,9)), (int)ceilf(argf(argv,10))-1, (int)ceilf(argf(argv,11))-1 };
    int outer[4] = { scr_clip[0], scr_clip[1], scr_clip[2], scr_clip[3] };
    clip_and(cl, outer);
    replay(id, m, al, cl, 0);
    set_scissor(scr_clip);
    return JS_UNDEFINED;
}
FN(n_frameEnd){ be_end(); return JS_UNDEFINED; }

FN(n_pad){
    int b=0,lx=128,ly=128,rx=128,ry=128;
    int ok = be_pad(argi(argv,0), &b, &lx, &ly, &rx, &ry);
    JSValue a = JS_NewArray(c);
    JS_SetPropertyUint32(c,a,0,JS_NewInt32(c,ok));
    JS_SetPropertyUint32(c,a,1,JS_NewInt32(c,b));
    JS_SetPropertyUint32(c,a,2,JS_NewInt32(c,lx));
    JS_SetPropertyUint32(c,a,3,JS_NewInt32(c,ly));
    JS_SetPropertyUint32(c,a,4,JS_NewInt32(c,rx));
    JS_SetPropertyUint32(c,a,5,JS_NewInt32(c,ry));
    return a;
}

FN(n_evalScript){
    size_t len; const char *code = JS_ToCStringLen(c, &len, argv[0]);
    const char *name = JS_ToCString(c, argv[1]);
    if(!code){ if(name) JS_FreeCString(c, name); return JS_FALSE; }
    JSValue r = JS_Eval(c, code, len, name ? name : "script.js", JS_EVAL_TYPE_GLOBAL);
    JS_FreeCString(c, code); if(name) JS_FreeCString(c, name);
    if(JS_IsException(r)){ dump_error(c); return JS_FALSE; }
    JS_FreeValue(c, r);
    return JS_TRUE;
}
/* evalModule(code, name) -> Promise (ou null se erro de sintaxe) */
FN(n_evalModule){
    size_t len; const char *code = JS_ToCStringLen(c, &len, argv[0]);
    const char *name = JS_ToCString(c, argv[1]);
    if(!code){ if(name) JS_FreeCString(c, name); return JS_NULL; }
    JSValue fn = JS_Eval(c, code, len, name ? name : "module.js", JS_EVAL_TYPE_MODULE | JS_EVAL_FLAG_COMPILE_ONLY);
    JS_FreeCString(c, code); if(name) JS_FreeCString(c, name);
    if(JS_IsException(fn)){ dump_error(c); return JS_NULL; }
    JSValue r = JS_EvalFunction(c, fn);
    if(JS_IsException(r)){ dump_error(c); return JS_NULL; }
    return r;
}
FN(n_save){
    const char *k = JS_ToCString(c, argv[0]); size_t len; const char *d = JS_ToCStringLen(c, &len, argv[1]);
    int ok = (k && d) ? be_save(k, d, len) : 0;
    if(k) JS_FreeCString(c, k);
    if(d) JS_FreeCString(c, d);
    return JS_NewBool(c, ok);
}
FN(n_load){
    const char *k = JS_ToCString(c, argv[0]); if(!k) return JS_NULL;
    size_t len; char *d = be_load(k, &len); JS_FreeCString(c, k);
    if(!d) return JS_NULL;
    JSValue s = JS_NewStringLen(c, d, len); free(d); return s;
}
FN(n_gc){ JS_RunGC(rt); return JS_UNDEFINED; }
static int reload_flag = 0;
FN(n_reload){ reload_flag = 1; return JS_UNDEFINED; }

static const JSCFunctionListEntry n_funcs[] = {
    JS_CFUNC_DEF("screenSize", 0, n_screen),
    JS_CFUNC_DEF("now", 0, n_now),
    JS_CFUNC_DEF("log", 1, n_log),
    JS_CFUNC_DEF("manifest", 0, n_manifest),
    JS_CFUNC_DEF("exists", 1, n_exists),
    JS_CFUNC_DEF("readText", 1, n_readText),
    JS_CFUNC_DEF("readBin", 1, n_readBin),
    JS_CFUNC_DEF("image", 1, n_image),
    JS_CFUNC_DEF("texNew", 3, n_texNew),
    JS_CFUNC_DEF("texFree", 1, n_texFree),
    JS_CFUNC_DEF("font", 0, n_font),
    JS_CFUNC_DEF("canvasNew", 0, n_canvasNew),
    JS_CFUNC_DEF("canvasReset", 1, n_canvasReset),
    JS_CFUNC_DEF("canvasFree", 1, n_canvasFree),
    JS_CFUNC_DEF("canvasCount", 1, n_canvasCount),
    JS_CFUNC_DEF("target", 1, n_target),
    JS_CFUNC_DEF("tris", 6, n_tris),
    JS_CFUNC_DEF("trisC", 2, n_trisC),
    JS_CFUNC_DEF("quad", 12, n_quad),
    JS_CFUNC_DEF("texQuad", 18, n_texQuad),
    JS_CFUNC_DEF("sub", 8, n_sub),
    JS_CFUNC_DEF("clip", 4, n_clip),
    JS_CFUNC_DEF("noClip", 0, n_noClip),
    JS_CFUNC_DEF("frameBegin", 3, n_frameBegin),
    JS_CFUNC_DEF("present", 12, n_present),
    JS_CFUNC_DEF("frameEnd", 0, n_frameEnd),
    JS_CFUNC_DEF("pad", 1, n_pad),
    JS_CFUNC_DEF("evalScript", 2, n_evalScript),
    JS_CFUNC_DEF("evalModule", 2, n_evalModule),
    JS_CFUNC_DEF("save", 2, n_save),
    JS_CFUNC_DEF("load", 1, n_load),
    JS_CFUNC_DEF("gc", 0, n_gc),
    JS_CFUNC_DEF("reload", 0, n_reload),
};

/* modulos ES (import ... from './x.js') lidos do GAME.PAK */
static JSModuleDef *mod_loader(JSContext *c, const char *name, void *opaque){
    (void)opaque;
    const char *n = name;
    while(n[0] == '.' && n[1] == '/') n += 2;
    while(n[0] == '/') n++;
    PakEntry *e = pak_find(n);
    if(!e){ JS_ThrowReferenceError(c, "modulo nao encontrado no jogo: %s", name); return NULL; }
    JSValue fn = JS_Eval(c, (const char*)pak + e->off, e->size, name, JS_EVAL_TYPE_MODULE | JS_EVAL_FLAG_COMPILE_ONLY);
    if(JS_IsException(fn)) return NULL;
    JSModuleDef *m = (JSModuleDef*)JS_VALUE_GET_PTR(fn);
    JS_FreeValue(c, fn);
    return m;
}

/*------------------------------------------------------------------*/
/* Tela de erro simples (antes do JS existir)                        */
/*------------------------------------------------------------------*/
static void fatal_screen(const char *msg){
    be_log(msg); be_log("\n");
    for(;;){ be_begin(120, 0, 0); be_end(); }
}

static JSValue frame_fn;
static void js_init(void){
    rt = JS_NewRuntime();
    JS_SetMaxStackSize(rt, 0);
    JS_SetGCThreshold(rt, 2 * 1024 * 1024);
    JS_SetModuleLoaderFunc(rt, NULL, mod_loader, NULL);
    ctx = JS_NewContext(rt);
    JSValue g = JS_GetGlobalObject(ctx);
    JSValue n = JS_NewObject(ctx);
    JS_SetPropertyFunctionList(ctx, n, n_funcs, sizeof(n_funcs)/sizeof(n_funcs[0]));
    JS_SetPropertyStr(ctx, g, "__ps2", n);
    JSValue r = JS_Eval(ctx, prelude_js, strlen(prelude_js), "prelude.js", JS_EVAL_TYPE_GLOBAL);
    if(JS_IsException(r)){ dump_error(ctx); fatal_screen("[html2ps2] erro no prelude"); }
    JS_FreeValue(ctx, r);
    frame_fn = JS_GetPropertyStr(ctx, g, "__h2p_frame");
    JS_FreeValue(ctx, g);
    if(!JS_IsFunction(ctx, frame_fn)) fatal_screen("[html2ps2] __h2p_frame ausente");
}
static void js_teardown(void){
    JS_FreeValue(ctx, frame_fn);
    for(int i=0;i<MAX_CANVAS;i++){ free(cvs[i].p); memset(&cvs[i], 0, sizeof(Canvas)); }
    for(int i=0;i<ntex;i++) if(texs[i].be >= 0 && texs[i].own && i != font_tex){ be_tex_free(texs[i].be); free(texs[i].own); texs[i].be = -1; texs[i].own = NULL; }
    target = -1;
    JS_FreeContext(ctx);
    JS_FreeRuntime(rt);
}

int main(int argc, char **argv){
    be_init(&SW, &SH);
    be_log("[html2ps2] iniciando\n");

    pak = be_load_pak(&pak_size, argc, argv);
    if(!pak || !pak_parse()) fatal_screen("[html2ps2] GAME.PAK nao encontrado ou invalido");

    js_init();
    for(;;){
        JSValue g = JS_GetGlobalObject(ctx);
        JSValue fr = JS_Call(ctx, frame_fn, g, 0, NULL);
        JS_FreeValue(ctx, g);
        if(JS_IsException(fr)) dump_error(ctx);
        JS_FreeValue(ctx, fr);
        /* promessas (then/async/await) */
        for(;;){
            JSContext *c2;
            int e = JS_ExecutePendingJob(rt, &c2);
            if(e <= 0){ if(e < 0) dump_error(c2); break; }
        }
        if(reload_flag){ reload_flag = 0; be_log("[html2ps2] reiniciando o jogo\n"); js_teardown(); js_init(); }
    }
    return 0;
}
