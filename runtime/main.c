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
#include <malloc.h>
#include <string.h>
#include <stdint.h>
#include <math.h>
#include <stddef.h>
#include "backend.h"
#include "qjs/quickjs.h"
#include "font.h"
#define STB_IMAGE_IMPLEMENTATION
#define STBI_ONLY_PNG
#define STBI_ONLY_JPEG
#define STBI_ONLY_GIF
#define STBI_ONLY_BMP
#define STBI_NO_STDIO
#define STBI_NO_HDR
#define STBI_NO_LINEAR
#define STBI_ASSERT(x) ((void)0)
#include "stb_image.h"
#include "prelude_js.h"     /* gerado a partir de prelude.js */

/*------------------------------------------------------------------*/
/* GAME.PAK                                                          */
/*------------------------------------------------------------------*/
typedef struct {
    char    *name;
    uint32_t kind;          /* 0 = arquivo, 1 = imagem, 2 = som (IMA ADPCM) */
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
        if(ents[i].kind == 2){   /* som: taxa, canais, quadros, quadros por bloco */
            ents[i].w = rd32(p); ents[i].h = rd32(p+4); ents[i].dw = rd32(p+8); ents[i].dh = rd32(p+12); p += 16;
        }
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
typedef struct { int be; int w, h; float sx, sy; void *own; const unsigned char *px; int dw, dh, stride, b16; } Tex;
#define MAX_TEX 4096
static Tex texs[MAX_TEX];
static int ntex = 0;

static int tex_add2(int be, int w, int h, int dw, int dh, void *own, const unsigned char *px, int stride);
#define tex_add(be,w,h,dw,dh,own) tex_add2(be,w,h,dw,dh,own,NULL,0)
static int tex_add2(int be, int w, int h, int dw, int dh, void *own, const unsigned char *px, int stride){
    int id = -1;
    for(int i=0;i<ntex;i++) if(texs[i].be < 0){ id = i; break; }
    if(id < 0){ if(ntex >= MAX_TEX) return -1; id = ntex++; }
    texs[id].be = be; texs[id].w = w; texs[id].h = h;
    texs[id].sx = (float)dw / (float)w; texs[id].sy = (float)dh / (float)h; texs[id].own = own;
    texs[id].px = px ? px : (const unsigned char*)own; texs[id].dw = dw; texs[id].dh = dh; texs[id].stride = stride ? stride : ((dw + 7) & ~7); texs[id].b16 = 0;
    return id;
}

/*------------------------------------------------------------------*/
/* Canvas = lista de primitivas                                      */
/*------------------------------------------------------------------*/
enum { P_TRI = 1, P_TEX, P_SUB, P_CLIP, P_T3D, P_ZCLR };
typedef struct {
    uint8_t type, flags; int16_t ref;     /* ref = textura ou canvas */
    float a;                              /* alpha do SUB (0..1) */
    float v[12];
    uint8_t c[12];
} Prim;
typedef struct { Prim *p; int n, cap, used; int warned; float *vp; int vn, vcap; } Canvas;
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

/*------------------------------------------------------------------*/
/* Alvo de software: re-desenha um canvas na RAM (getImageData,     */
/* canvas usado como textura WebGL). Mais lento, so sob demanda.    */
/*------------------------------------------------------------------*/
static int sw_on = 0, sw_w = 0, sw_h = 0, sw_sc[4];
static unsigned char *sw_px = NULL;
static inline void sw_blend(int x, int y, float r, float g, float b, float a){
    if(x < sw_sc[0] || x > sw_sc[2] || y < sw_sc[1] || y > sw_sc[3] || x < 0 || y < 0 || x >= sw_w || y >= sw_h) return;
    if(!(a > 0)) return; if(a > 1) a = 1;
    if(r > 255) r = 255; if(g > 255) g = 255; if(b > 255) b = 255;
    unsigned char *d = sw_px + ((size_t)y*sw_w + x)*4;
    float da = d[3] / 255.f, k = da * (1.f - a), oa = a + k;
    if(oa <= 0) return;
    d[0] = (unsigned char)((r*a + d[0]*k) / oa + 0.5f);
    d[1] = (unsigned char)((g*a + d[1]*k) / oa + 0.5f);
    d[2] = (unsigned char)((b*a + d[2]*k) / oa + 0.5f);
    d[3] = (unsigned char)(oa*255.f + 0.5f);
}
static void sw_texel(const Tex *t, int x, int y, int rep, float *o){
    if(rep){ x = ((x % t->dw) + t->dw) % t->dw; y = ((y % t->dh) + t->dh) % t->dh; }
    else { if(x < 0) x = 0; if(y < 0) y = 0; if(x >= t->dw) x = t->dw-1; if(y >= t->dh) y = t->dh-1; }
    if(t->b16){   /* RGBA 5551 */
        const unsigned char *q = t->px + ((size_t)y*t->stride + x)*2; unsigned v = q[0] | (q[1] << 8);
        o[0] = (float)((v & 31) * 255 / 31); o[1] = (float)(((v >> 5) & 31) * 255 / 31); o[2] = (float)(((v >> 10) & 31) * 255 / 31); o[3] = (v & 0x8000) ? 255.f : 0.f;
        return;
    }
    const unsigned char *p = t->px + ((size_t)y*t->stride + x)*4;
    o[0] = p[0]; o[1] = p[1]; o[2] = p[2]; o[3] = p[3];
}
static void sw_sample(const Tex *t, float u, float v, int smooth, int rep, float *o){
    if(!smooth){ sw_texel(t, (int)floorf(u), (int)floorf(v), rep, o); return; }
    u -= 0.5f; v -= 0.5f; int x = (int)floorf(u), y = (int)floorf(v); float fx = u - x, fy = v - y;
    float a[4], b[4], cc[4], d[4];
    sw_texel(t, x, y, rep, a); sw_texel(t, x+1, y, rep, b); sw_texel(t, x, y+1, rep, cc); sw_texel(t, x+1, y+1, rep, d);
    for(int i=0;i<4;i++) o[i] = (a[i]*(1-fx) + b[i]*fx)*(1-fy) + (cc[i]*(1-fx) + d[i]*fx)*fy;
}
/* triangulo com cor por vertice (0..255) e uv opcional (em texels) */
static void sw_raster(const float *xy, const float col[3][4], const float *uv, const Tex *t, int flags){
    float x0=xy[0],y0=xy[1],x1=xy[2],y1=xy[3],x2=xy[4],y2=xy[5];
    float area = (x1-x0)*(y2-y0) - (x2-x0)*(y1-y0);
    if(!(fabsf(area) >= 1e-6f)) return;
    float fx0 = fminf(x0, fminf(x1, x2)), fx1 = fmaxf(x0, fmaxf(x1, x2)), fy0 = fminf(y0, fminf(y1, y2)), fy1 = fmaxf(y0, fmaxf(y1, y2));
    if(!(fx1 > -4096 && fx0 < 8192 && fy1 > -4096 && fy0 < 8192)) return;
    int minx = (int)floorf(fx0), maxx = (int)ceilf(fx1), miny = (int)floorf(fy0), maxy = (int)ceilf(fy1);
    if(minx < sw_sc[0]) minx = sw_sc[0]; if(miny < sw_sc[1]) miny = sw_sc[1];
    if(maxx > sw_sc[2]) maxx = sw_sc[2]; if(maxy > sw_sc[3]) maxy = sw_sc[3];
    if(minx < 0) minx = 0; if(miny < 0) miny = 0; if(maxx >= sw_w) maxx = sw_w-1; if(maxy >= sw_h) maxy = sw_h-1;
    float s = area > 0 ? 1.f : -1.f, ia = 1.f / area;
    for(int y=miny; y<=maxy; y++) for(int x=minx; x<=maxx; x++){
        float px = x + 0.5f, py = y + 0.5f;
        float E0 = s*((x1-px)*(y2-py) - (x2-px)*(y1-py)), E1 = s*((x2-px)*(y0-py) - (x0-px)*(y2-py)), E2 = s*((x0-px)*(y1-py) - (x1-px)*(y0-py));
        if(E0 < 0 || E1 < 0 || E2 < 0) continue;
        if(E0 == 0 && E1 == 0) continue;
        float w0 = E0*s*ia, w1 = E1*s*ia, w2 = 1 - w0 - w1;
        float c4[4]; for(int i=0;i<4;i++) c4[i] = w0*col[0][i] + w1*col[1][i] + w2*col[2][i];
        if(t){
            float tc[4]; sw_sample(t, w0*uv[0] + w1*uv[2] + w2*uv[4], w0*uv[1] + w1*uv[3] + w2*uv[5], flags & 1, flags & 2, tc);
            sw_blend(x, y, tc[0]*c4[0]/255.f, tc[1]*c4[1]/255.f, tc[2]*c4[2]/255.f, (tc[3]/128.f)*(c4[3]/255.f));
        } else sw_blend(x, y, c4[0], c4[1], c4[2], c4[3]/255.f);
    }
}
static int st_tris = 0, st_quads = 0, st_t3d = 0, st_last[3];   /* estatisticas do quadro (diagnostico) */
static void R_tri(const float *xy, const unsigned char *c){
    if(!sw_on){ st_tris++; be_tri(xy, c); return; }
    float col[3][4]; for(int k=0;k<3;k++) for(int i=0;i<4;i++) col[k][i] = c[k*4+i];
    sw_raster(xy, col, NULL, NULL, 0);
}
static void R_texquad(int tid, const float *xy, const float *uv, const unsigned char *rgba, int flags){
    if(!sw_on){ st_quads++; be_texquad(texs[tid].be, xy, uv, rgba, flags); return; }
    const Tex *t = &texs[tid]; if(!t->px) return;
    float col[3][4]; for(int k=0;k<3;k++) for(int i=0;i<4;i++) col[k][i] = rgba[i];
    float u0=uv[0],v0=uv[1],u1=uv[2],v1=uv[3];
    float a[6] = { xy[0],xy[1], xy[2],xy[3], xy[4],xy[5] }, ua[6] = { u0,v0, u1,v0, u1,v1 };
    float b[6] = { xy[0],xy[1], xy[4],xy[5], xy[6],xy[7] }, ub[6] = { u0,v0, u1,v1, u0,v1 };
    sw_raster(a, col, ua, t, flags); sw_raster(b, col, ub, t, flags);
}
static void R_tris3d(const float *v, int n, int tid, int flags){
    if(!sw_on){ st_t3d += n; be_tris3d(v, n, tid >= 0 ? texs[tid].be : -1, flags); return; }
    const Tex *t = tid >= 0 && texs[tid].px ? &texs[tid] : NULL;
    for(int i=0;i<n;i++){
        const float *q = v + i*30; float xy[6], col[3][4], uv[6];
        for(int k=0;k<3;k++){
            const float *p = q + k*10;
            xy[k*2] = p[0]; xy[k*2+1] = p[1];
            col[k][0] = p[4]; col[k][1] = p[5]; col[k][2] = p[6]; col[k][3] = ((flags >> 4) & 7) == 1 ? 255 : p[7];
            if(t){ uv[k*2] = p[8] * t->dw; uv[k*2+1] = p[9] * t->dh; }
        }
        sw_raster(xy, col, t ? uv : NULL, t, flags & 3);
    }
}
static void R_scissor(int x0, int y0, int x1, int y1){
    if(!sw_on){ be_scissor(x0, y0, x1, y1); return; }
    sw_sc[0] = x0; sw_sc[1] = y0; sw_sc[2] = x1; sw_sc[3] = y1;
}
static void R_zclear(int x0, int y0, int x1, int y1){ if(!sw_on) be_zclear(x0, y0, x1, y1); }
static void replay(int id, const float *m, float alpha, const int *outer, int depth);
static void set_scissor(const int *c);
/* desenha o canvas cid (regiao x,y,w,h) em RGBA 8 bits (alpha 0..255, nao pre-multiplicado) */
static unsigned char *sw_render(int cid, int x, int y, int w, int h){
    if(w <= 0 || h <= 0 || (size_t)w*h > 1024*1024) return NULL;
    unsigned char *buf = (unsigned char*)calloc((size_t)w*h, 4);
    if(!buf) return NULL;
    sw_px = buf; sw_w = w; sw_h = h; sw_on = 1;
    float m[6] = { 1, 0, 0, 1, (float)-x, (float)-y };
    int clip[4] = { 0, 0, w-1, h-1 };
    replay(cid, m, 1.0f, clip, 0);
    sw_on = 0; sw_px = NULL;
    set_scissor(scr_clip);
    return buf;
}
static void set_scissor(const int *c){
    if(c[2] < c[0] || c[3] < c[1]) R_scissor(0, 0, -1, -1);   /* vazio */
    else R_scissor(c[0], c[1], c[2], c[3]);
}

static void draw_tex_prim(const Prim *p, const float *xy, float alpha){
    Tex *t = &texs[p->ref];
    if(p->ref < 0 || p->ref >= ntex || t->be < 0) return;
    float uv[4] = { p->v[8]*t->sx, p->v[9]*t->sy, p->v[10]*t->sx, p->v[11]*t->sy };
    unsigned char c[4] = { p->c[0], p->c[1], p->c[2], (unsigned char)(p->c[3]*alpha) };
    R_texquad(p->ref, xy, uv, c, p->flags);
}

/* triangulos 3D com a transformacao 2D do canvas aplicada (x,y) */
static float t3d_tmp[30 * 64];
static void draw_t3d(const float *v, int n, int tid, int flags, const float *m, float alpha){
    if(tid >= 0){ if(tid >= ntex || texs[tid].be < 0) return; }
    int ident = (m[0] == 1 && m[1] == 0 && m[2] == 0 && m[3] == 1 && m[4] == 0 && m[5] == 0);
    if(ident && alpha >= 1.0f){ R_tris3d(v, n, tid, flags); return; }
    for(int base = 0; base < n; base += 64){
        int cnt = n - base; if(cnt > 64) cnt = 64;
        memcpy(t3d_tmp, v + base*30, cnt*30*sizeof(float));
        for(int k=0;k<cnt*3;k++){
            float *s = t3d_tmp + k*10, x = s[0], y = s[1];
            s[0] = m[0]*x + m[2]*y + m[4]; s[1] = m[1]*x + m[3]*y + m[5];
            s[7] *= alpha;
        }
        R_tris3d(t3d_tmp, cnt, tid, flags);
    }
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
            R_tri(xy, c);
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
        case P_T3D: {
            int off = (int)p->v[0], n = (int)p->v[1];
            if(off >= 0 && n > 0 && off + n*30 <= cv->vn) draw_t3d(cv->vp + off, n, p->ref, p->flags, m, alpha);
            break; }
        case P_ZCLR: {
            float xs[4], ys[4];
            mtx_apply(m, p->v[0], p->v[1], &xs[0], &ys[0]); mtx_apply(m, p->v[2], p->v[1], &xs[1], &ys[1]);
            mtx_apply(m, p->v[2], p->v[3], &xs[2], &ys[2]); mtx_apply(m, p->v[0], p->v[3], &xs[3], &ys[3]);
            float x0=xs[0],x1=xs[0],y0=ys[0],y1=ys[0];
            for(int k=1;k<4;k++){ if(xs[k]<x0)x0=xs[k]; if(xs[k]>x1)x1=xs[k]; if(ys[k]<y0)y0=ys[k]; if(ys[k]>y1)y1=ys[k]; }
            int r[4] = { (int)floorf(x0), (int)floorf(y0), (int)ceilf(x1)-1, (int)ceilf(y1)-1 };
            clip_and(r, clip);
            R_zclear(r[0], r[1], r[2], r[3]);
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

static char last_err[512];
static void dump_error(JSContext *c){
    JSValue ex = JS_GetException(c);
    const char *s = JS_ToCString(c, ex);
    char buf[2048];
    if(JS_IsNull(ex) && s){ JS_FreeCString(c, s); s = NULL; }
    snprintf(buf, sizeof(buf), "%s", s ? s : "(sem mensagem - provavelmente faltou memoria)");
    if(s) JS_FreeCString(c, s);
    if(JS_IsObject(ex)){
        JSValue st = JS_GetPropertyStr(c, ex, "stack");
        if(!JS_IsUndefined(st)){
            const char *ss = JS_ToCString(c, st);
            if(ss){ size_t l = strlen(buf); snprintf(buf+l, sizeof(buf)-l, "\n%s", ss); JS_FreeCString(c, ss); }
        }
        JS_FreeValue(c, st);
    }
    snprintf(last_err, sizeof last_err, "%s", buf);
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
/* typed array/ArrayBuffer todo zerado? (buffers WebGL vazios nao gastam memoria) */
FN(n_allZero){
    size_t n = 0; const unsigned char *p = (const unsigned char*)typed_ptr(argv[0], &n);
    if(!p){ JSValue ex = JS_GetException(c); JS_FreeValue(c, ex); size_t sz; p = JS_GetArrayBuffer(c, &sz, argv[0]); n = sz; if(!p){ ex = JS_GetException(c); JS_FreeValue(c, ex); return JS_FALSE; } }
    size_t i = 0;
    while(i < n && ((uintptr_t)(p + i) & 7)) if(p[i++]) return JS_FALSE;
    for(; i + 8 <= n; i += 8) if(*(const uint64_t*)(p + i)) return JS_FALSE;
    for(; i < n; i++) if(p[i]) return JS_FALSE;
    return JS_TRUE;
}
/* memoria: [KB em uso pelo malloc, KB do heap reservado, KB do QuickJS] */
FN(n_mem){
    struct mallinfo mi = mallinfo();
    JSMemoryUsage mu; memset(&mu, 0, sizeof mu);
    if(!(argc > 0 && JS_ToBool(c, argv[0]))) JS_ComputeMemoryUsage(rt, &mu);   /* mem(true) = rapido, sem percorrer o heap do JS */
    JSValue a = JS_NewArray(c);
    JS_SetPropertyUint32(c, a, 0, JS_NewInt32(c, mi.uordblks / 1024));
    JS_SetPropertyUint32(c, a, 1, JS_NewInt32(c, mi.arena / 1024));
    JS_SetPropertyUint32(c, a, 2, JS_NewInt32(c, (int)(mu.malloc_size / 1024)));
    return a;
}
/* v2.1.1: devolve o codigo de um pedaco do prelude carregado sob demanda (ver tools/embed.py) */
FN(n_chunk){
    const char *s = JS_ToCString(c, argv[0]); if(!s) return JS_NULL;
    const PreludeChunk *pc = prelude_chunks;
    while(pc->name && strcmp(pc->name, s)) pc++;
    JS_FreeCString(c, s);
    if(!pc->name) return JS_NULL;
    int n = 0;
    char *d = stbi_zlib_decode_malloc_guesssize((const char*)pc->z, pc->zlen, pc->len + 16, &n);
    if(!d) return JS_ThrowInternalError(c, "out of memory (descomprimindo o runtime)");
    JSValue v = JS_NewStringLen(c, d, (size_t)n);
    free(d);
    return v;
}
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
    if(e && e->kind == 2){   /* som convertido: devolve um marcador que o decodeAudioData reconhece */
        char m[300]; int n = snprintf(m, sizeof m, "H2PSND%s", e->name);
        return JS_NewArrayBufferCopy(c, (const uint8_t*)m, n > 299 ? 299 : n);
    }
    if(!e || e->kind != 0) return JS_NULL;
    return JS_NewArrayBufferCopy(c, pak + e->off, e->size);
}
/* decodifica PNG/JPEG/GIF/BMP (bytes ou URI data:...;base64) e cria a textura -> [tex, w, h, opaco, r, g, b] */
static int b64v(int ch){ if(ch >= 'A' && ch <= 'Z') return ch - 'A'; if(ch >= 'a' && ch <= 'z') return ch - 'a' + 26; if(ch >= '0' && ch <= '9') return ch - '0' + 52; if(ch == '+' || ch == '-') return 62; if(ch == '/' || ch == '_') return 63; return -1; }
FN(n_imageData){
    unsigned char *bytes = NULL; size_t nb = 0; int own = 0;
    if(JS_IsString(argv[0])){
        size_t sl; const char *s = JS_ToCStringLen(c, &sl, argv[0]); if(!s) return JS_NULL;
        const char *comma = memchr(s, ',', sl);
        if(!comma || !strstr(s, ";base64")){ JS_FreeCString(c, s); return JS_NULL; }
        const char *p = comma + 1; size_t left = sl - (size_t)(p - s);
        bytes = (unsigned char*)malloc(left * 3 / 4 + 4); own = 1;
        if(!bytes){ JS_FreeCString(c, s); return JS_NULL; }
        unsigned int acc = 0; int bits = 0;
        for(size_t i = 0; i < left; i++){ int v = b64v((unsigned char)p[i]); if(v < 0) continue; acc = (acc << 6) | v; bits += 6; if(bits >= 8){ bits -= 8; bytes[nb++] = (unsigned char)(acc >> bits); } }
        JS_FreeCString(c, s);
    } else {
        bytes = (unsigned char*)typed_ptr(argv[0], &nb);
        if(!bytes){ JSValue ex = JS_GetException(c); JS_FreeValue(c, ex); size_t sz; bytes = JS_GetArrayBuffer(c, &sz, argv[0]); nb = sz; if(!bytes){ ex = JS_GetException(c); JS_FreeValue(c, ex); return JS_NULL; } }
    }
    int w = 0, h = 0, n = 0;
    unsigned char *img = stbi_load_from_memory(bytes, (int)nb, &w, &h, &n, 4);
    if(own) free(bytes);
    if(!img || w <= 0 || h <= 0){ if(img) stbi_image_free(img); return JS_NULL; }
    /* reduz se passar do limite da VRAM (igual ao compilador) */
    int dw = w, dh = h; double sc = 1.0;
    if(dw > 1024 || dh > 1024) sc = 1024.0 / (dw > dh ? dw : dh);
    if((double)dw*sc*(double)dh*sc > 512.0*512.0) sc = sqrt(512.0*512.0 / ((double)dw*dh));
    if(sc < 1){ dw = (int)(w*sc); dh = (int)(h*sc); if(dw < 1) dw = 1; if(dh < 1) dh = 1; }
    int stride = (dw + 7) & ~7;
    unsigned char *out = (unsigned char*)memalign(128, (size_t)stride*dh*4);
    if(!out){ stbi_image_free(img); return JS_NULL; }
    memset(out, 0, (size_t)stride*dh*4);
    int opaque = 1; unsigned long long sr = 0, sg = 0, sb = 0, cnt = 0;
    for(int y = 0; y < dh; y++){
        int sy = (int)((long long)y * h / dh);
        for(int x = 0; x < dw; x++){
            int sx = (int)((long long)x * w / dw);
            const unsigned char *q = img + ((size_t)sy*w + sx)*4; unsigned char *d = out + ((size_t)y*stride + x)*4;
            d[0] = q[0]; d[1] = q[1]; d[2] = q[2]; d[3] = (unsigned char)((q[3] + 1) >> 1);
            if(q[3] < 255) opaque = 0;
            if(q[3] > 128){ sr += q[0]; sg += q[1]; sb += q[2]; cnt++; }
        }
    }
    stbi_image_free(img);
    int be = be_tex_new(dw, dh, stride, out);
    if(be < 0){ free(out); return JS_NULL; }
    int t = tex_add2(be, w, h, dw, dh, out, out, stride);
    JSValue a = JS_NewArray(c);
    JS_SetPropertyUint32(c,a,0,JS_NewInt32(c,t));
    JS_SetPropertyUint32(c,a,1,JS_NewInt32(c,w));
    JS_SetPropertyUint32(c,a,2,JS_NewInt32(c,h));
    JS_SetPropertyUint32(c,a,3,JS_NewInt32(c,opaque));
    JS_SetPropertyUint32(c,a,4,JS_NewInt32(c,cnt ? (int)(sr/cnt) : 0));
    JS_SetPropertyUint32(c,a,5,JS_NewInt32(c,cnt ? (int)(sg/cnt) : 0));
    JS_SetPropertyUint32(c,a,6,JS_NewInt32(c,cnt ? (int)(sb/cnt) : 0));
    return a;
}
FN(n_image){
    const char *s = JS_ToCString(c, argv[0]); if(!s) return JS_NULL;
    PakEntry *e = pak_find(s); JS_FreeCString(c, s);
    if(!e || e->kind != 1) return JS_NULL;
    if(e->tex < 0){
        int be = (e->flags & 2) ? be_tex_new16(e->dw, e->dh, e->stride, pak + e->off) : be_tex_new(e->dw, e->dh, e->stride, pak + e->off);
        if(be < 0) return JS_NULL;
        e->tex = tex_add2(be, e->w, e->h, e->dw, e->dh, NULL, pak + e->off, e->stride);
        if(e->tex >= 0) texs[e->tex].b16 = (e->flags & 2) ? 1 : 0;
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
/* readPixels(canvas, x, y, w, h) -> ArrayBuffer RGBA (re-desenho em software) */
FN(n_readPixels){
    int cid = argi(argv,0), x = argi(argv,1), y = argi(argv,2), w = argi(argv,3), h = argi(argv,4);
    if(cid < 0 || cid >= MAX_CANVAS || !cvs[cid].used) return JS_NULL;
    unsigned char *buf = sw_render(cid, x, y, w, h);
    if(!buf) return JS_NULL;
    JSValue ab = JS_NewArrayBufferCopy(c, buf, (size_t)w*h*4);
    free(buf);
    return ab;
}
/* canvasTex(canvas, x, y, w, h) -> id de textura com o conteudo atual do canvas */
FN(n_canvasTex){
    int cid = argi(argv,0), x = argi(argv,1), y = argi(argv,2), w = argi(argv,3), h = argi(argv,4);
    if(cid < 0 || cid >= MAX_CANVAS || !cvs[cid].used || w <= 0 || h <= 0) return JS_NewInt32(c, -1);
    int dw = w, dh = h;
    while(dw * dh > 512*512 || dw > 1024 || dh > 1024){ dw = (dw + 1) >> 1; dh = (dh + 1) >> 1; }
    unsigned char *img = sw_render(cid, x, y, w, h);
    if(!img) return JS_NewInt32(c, -1);
    int stride = (dw + 7) & ~7;
    unsigned char *buf = (unsigned char*)aligned_alloc(128, ((size_t)stride*dh*4 + 127) & ~127);
    if(!buf){ free(img); return JS_NewInt32(c, -1); }
    memset(buf, 0, (size_t)stride*dh*4);
    for(int yy=0; yy<dh; yy++){
        int sy = yy * h / dh;
        for(int xx=0; xx<dw; xx++){
            const unsigned char *sp = img + ((size_t)sy*w + xx * w / dw)*4;
            unsigned char *d = buf + ((size_t)yy*stride + xx)*4;
            d[0] = sp[0]; d[1] = sp[1]; d[2] = sp[2]; d[3] = (unsigned char)((sp[3] + 1) >> 1);
        }
    }
    free(img);
    int be = be_tex_new(dw, dh, stride, buf);
    if(be < 0){ free(buf); return JS_NewInt32(c, -1); }
    return JS_NewInt32(c, tex_add2(be, w, h, dw, dh, buf, buf, stride));
}
/* radialTex(r0/r1, Float32Array [off,r,g,b,a]*k, k) - textura 64x64 de um gradiente radial concentrico
   (o centro da textura e o centro do gradiente; a borda e o raio r1) */
FN(n_radialTex){
    double ratio = argf(argv,0);
    size_t len; float *st = (float*)typed_ptr(argv[1], &len);
    int k = argi(argv,2);
    if(!st || k <= 0 || (size_t)k*5*sizeof(float) > len) return JS_NewInt32(c, -1);
    const int W = 64;
    unsigned char *buf = (unsigned char*)aligned_alloc(128, W*W*4);
    if(!buf) return JS_NewInt32(c, -1);
    float r0 = (float)ratio; if(r0 > 0.999f) r0 = 0.999f;
    for(int y=0;y<W;y++) for(int x=0;x<W;x++){
        float u = (x + 0.5f) / (W/2) - 1.0f, v = (y + 0.5f) / (W/2) - 1.0f;
        float d = sqrtf(u*u + v*v), t = (d - r0) / (1.0f - r0);
        float col[4];
        if(t <= st[0]) memcpy(col, st+1, 16);
        else if(t >= st[(k-1)*5]) memcpy(col, st+(k-1)*5+1, 16);
        else {
            int i = 1; while(i < k && t > st[i*5]) i++;
            const float *A = st+(i-1)*5, *B = st+i*5; float f = (t - A[0]) / ((B[0] - A[0]) > 0 ? (B[0] - A[0]) : 1);
            for(int j=0;j<4;j++) col[j] = A[1+j] + (B[1+j] - A[1+j]) * f;
        }
        unsigned char *o = buf + (y*W + x)*4;
        o[0] = (unsigned char)col[0]; o[1] = (unsigned char)col[1]; o[2] = (unsigned char)col[2];
        o[3] = (unsigned char)(col[3] * 128.0f + 0.5f);
    }
    int be = be_tex_new(W, W, W, buf);
    if(be < 0){ free(buf); return JS_NewInt32(c, -1); }
    return JS_NewInt32(c, tex_add2(be, W, W, W, W, buf, buf, W));
}
/* triangulate(Float32Array xy, n, Int32Array out) -> numero de indices (ear clipping em C) */
static int tri_ear(const float *p, int n, int32_t *out, int cap){
    int cnt = 0;
    if(n < 3) return 0;
    /* convexo? leque */
    int sign = 0, convex = 1;
    for(int i=0;i<n && convex;i++){
        const float *a = p + i*2, *b = p + ((i+1)%n)*2, *cc = p + ((i+2)%n)*2;
        float cr = (b[0]-a[0])*(cc[1]-b[1]) - (b[1]-a[1])*(cc[0]-b[0]);
        if(cr != 0){ int sg = cr > 0 ? 1 : -1; if(!sign) sign = sg; else if(sg != sign) convex = 0; }
    }
    if(convex){ for(int i=1;i<n-1 && cnt+3<=cap;i++){ out[cnt++]=0; out[cnt++]=i; out[cnt++]=i+1; } return cnt; }
    int *idx = (int*)malloc(sizeof(int)*n); if(!idx) return 0;
    float area = 0; for(int i=0,j=n-1;i<n;j=i++) area += p[j*2]*p[i*2+1] - p[i*2]*p[j*2+1];
    for(int i=0;i<n;i++) idx[i] = area < 0 ? n-1-i : i;
    int m = n, guard = 0, e = 0;
    while(m > 3 && guard++ < n*n + 16){
        int found = 0;
        for(int tries=0; tries<m; tries++, e = (e+1)%m){
            int i0 = idx[(e+m-1)%m], i1 = idx[e], i2 = idx[(e+1)%m];
            float ax=p[i0*2], ay=p[i0*2+1], bx=p[i1*2], by=p[i1*2+1], cx=p[i2*2], cy=p[i2*2+1];
            float cr = (bx-ax)*(cy-ay) - (by-ay)*(cx-ax);
            if(cr <= 0) continue;
            int inside = 0;
            for(int q=0;q<m;q++){
                int t = idx[q]; if(t==i0||t==i1||t==i2) continue;
                float px=p[t*2], py=p[t*2+1];
                float d1=(bx-ax)*(py-ay)-(by-ay)*(px-ax), d2=(cx-bx)*(py-by)-(cy-by)*(px-bx), d3=(ax-cx)*(py-cy)-(ay-cy)*(px-cx);
                if(d1>=0 && d2>=0 && d3>=0){ inside = 1; break; }
            }
            if(inside) continue;
            if(cnt+3 > cap) break;
            out[cnt++]=i0; out[cnt++]=i1; out[cnt++]=i2;
            memmove(idx+e, idx+e+1, sizeof(int)*(m-e-1)); m--; if(e >= m) e = 0;
            found = 1; break;
        }
        if(!found){ for(int f=1; f<m-1 && cnt+3<=cap; f++){ out[cnt++]=idx[0]; out[cnt++]=idx[f]; out[cnt++]=idx[f+1]; } m = 0; break; }
    }
    if(m == 3 && cnt+3 <= cap){ out[cnt++]=idx[0]; out[cnt++]=idx[1]; out[cnt++]=idx[2]; }
    free(idx);
    return cnt;
}
FN(n_triangulate){
    size_t l1, l2; float *xy = (float*)typed_ptr(argv[0], &l1); int32_t *out = (int32_t*)typed_ptr(argv[2], &l2);
    int n = argi(argv,1);
    if(!xy || !out || n < 3 || (size_t)n*2*sizeof(float) > l1) return JS_NewInt32(c, 0);
    return JS_NewInt32(c, tri_ear(xy, n, out, (int)(l2 / sizeof(int32_t))));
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
        font_tex = tex_add2(be, FONT_TEX_W, FONT_TEX_H, FONT_TEX_W, FONT_TEX_H, buf, buf, stride);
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
FN(n_canvasReset){ int id = argi(argv,0); if(id>=0 && id<MAX_CANVAS){ cvs[id].n = 0; cvs[id].vn = 0; } return JS_UNDEFINED; }
FN(n_canvasFree){
    int id = argi(argv,0);
    if(id>=0 && id<MAX_CANVAS){ free(cvs[id].p); free(cvs[id].vp); memset(&cvs[id], 0, sizeof(Canvas)); if(target == id) target = -1; }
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
/* texQuadsM(tex, Float32Array [x0,y0,x1,y1,x2,y2,x3,y3,u0,v0,u1,v1]*n, n, a,b,c,d,e,f, r,g,b,alpha, flags)
   - texto: todos os glifos em uma chamada so (coordenadas locais, a matriz e aplicada aqui) */
FN(n_texQuadsM){
    size_t len; float *q = (float*)typed_ptr(argv[1], &len);
    int tex = argi(argv,0), n = argi(argv,2);
    if(!q || n <= 0 || (size_t)n*12*sizeof(float) > len) return JS_UNDEFINED;
    if(tex < 0 || tex >= ntex || texs[tex].be < 0) return JS_UNDEFINED;
    float m[6]; for(int i=0;i<6;i++) m[i] = (float)argf(argv,3+i);
    unsigned char cr=argc8(argv,9), cg=argc8(argv,10), cb=argc8(argv,11), ca=argc8(argv,12);
    if(ca == 0) return JS_UNDEFINED;
    int flags = argi(argv,13);
    for(int k=0;k<n;k++){
        const float *s = q + k*12;
        Prim tmp; Prim *p = &tmp;
        if(target >= 0){ p = cv_push(); if(!p) return JS_UNDEFINED; }
        p->type = P_TEX; p->ref = (int16_t)tex; p->flags = (uint8_t)flags;
        for(int i=0;i<4;i++){ float x = s[i*2], y = s[i*2+1]; p->v[i*2] = m[0]*x + m[2]*y + m[4]; p->v[i*2+1] = m[1]*x + m[3]*y + m[5]; }
        p->v[8]=s[8]; p->v[9]=s[9]; p->v[10]=s[10]; p->v[11]=s[11];
        p->c[0]=cr; p->c[1]=cg; p->c[2]=cb; p->c[3]=ca;
        if(target < 0) draw_tex_prim(p, p->v, 1.0f);
    }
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
/* gl3d(Float32Array [x,y,z,q,r,g,b,a,s,t]*3*n, n, tex, flags) - triangulos do WebGL */
#define T3D_POOL_MAX (3 * 1024 * 1024)
static void gl3d_emit(const float *v, int n, int tex, int flags){
    if(n <= 0) return;
    if(target < 0){ static const float I[6] = {1,0,0,1,0,0}; draw_t3d(v, n, tex, flags, I, 1.0f); return; }
    Canvas *cv = &cvs[target];
    int need = n * 30;
    if(cv->vn + need > T3D_POOL_MAX){
        if(!cv->warned){ be_log("[html2ps2] WebGL: triangulos demais sem gl.clear - descartando os antigos\n"); cv->warned = 1; }
        cv->n = 0; cv->vn = 0;
        if(need > T3D_POOL_MAX) return;
    }
    if(cv->vn + need > cv->vcap){
        int nc = cv->vcap ? cv->vcap : 4096; while(nc < cv->vn + need) nc *= 2;
        float *np = (float*)realloc(cv->vp, (size_t)nc * sizeof(float)); if(!np) return;
        cv->vp = np; cv->vcap = nc;
    }
    /* junta com o lote anterior se for igual (menos primitivas no replay) */
    if(cv->n > 0){
        Prim *lp = &cv->p[cv->n - 1];
        if(lp->type == P_T3D && lp->ref == tex && lp->flags == flags && (int)lp->v[0] + (int)lp->v[1]*30 == cv->vn && lp->v[1] + n < 4000){
            memcpy(cv->vp + cv->vn, v, need * sizeof(float)); cv->vn += need; lp->v[1] += (float)n; return;
        }
    }
    int off = cv->vn;
    memcpy(cv->vp + off, v, need * sizeof(float)); cv->vn += need;
    Prim *p = cv_push(); if(!p) return;
    p->type = P_T3D; p->ref = (int16_t)tex; p->flags = (uint8_t)flags; p->v[0] = (float)off; p->v[1] = (float)n;
}
FN(n_gl3d){
    size_t len; float *v = (float*)typed_ptr(argv[0], &len);
    int n = argi(argv,1), tex = argi(argv,2), flags = argi(argv,3);
    if(!v || n <= 0 || (size_t)n*30*sizeof(float) > len) return JS_UNDEFINED;
    gl3d_emit(v, n, tex, flags);
    return JS_UNDEFINED;
}

/*------------------------------------------------------------------*/
/* WebGL nativo: shaders compilados (36_svm.js) para bytecode escalar */
/*------------------------------------------------------------------*/
enum { O_MOV, O_ADD, O_SUB, O_MUL, O_DIV, O_NEG, O_MIN, O_MAX, O_ABS, O_FLR, O_CEIL, O_FRAC, O_SQRT, O_RSQ, O_SIN, O_COS, O_TAN,
       O_ASIN, O_ACOS, O_ATAN, O_ATN2, O_POW, O_EXP, O_LOG, O_EXP2, O_LOG2, O_SIGN, O_MOD, O_IMOD, O_STEP, O_LT, O_LE, O_GT, O_GE,
       O_EQ, O_NE, O_AND, O_OR, O_NOT, O_SEL, O_TRUNC, O_ROUND, O_TEX, O_TEXV, O_DISC, O_LDX, O_STX, O_SINH, O_COSH, O_TANH, O_TPRED, O_MAD };
typedef struct { int used, nreg, ncode, prepN, vsN, fsN, ubase, un, pos, psz, col, fc, ff, vid, iid; int *code; float *S; } GLProg;
#define MAX_GLPROG 256
#define VB 16            /* vertices processados juntos (cada instrucao roda nas 16 faixas) */
static GLProg glp[MAX_GLPROG];
static int vm_tu[VB], vm_tp[VB], vm_disc[VB]; static float vm_ts[VB], vm_tt[VB];
static float vm_texval = 1.0f; static int vm_norec = 0;   /* segunda passada: textura = 0, sem registrar */
#ifdef _EE
/* VU0 (modo macro): 16 faixas = 4 quadwords por instrucao, 4 operacoes independentes intercaladas */
#define VU_LD3 "lqc2 $vf1, 0(%1)\n lqc2 $vf2, 16(%1)\n lqc2 $vf3, 32(%1)\n lqc2 $vf4, 48(%1)\n" \
                     "lqc2 $vf5, 0(%2)\n lqc2 $vf6, 16(%2)\n lqc2 $vf7, 32(%2)\n lqc2 $vf8, 48(%2)\n"
#define VU_ST "sqc2 $vf9, 0(%0)\n sqc2 $vf10, 16(%0)\n sqc2 $vf11, 32(%0)\n sqc2 $vf12, 48(%0)\n"
#define VU_OP2(OP) __asm__ __volatile__(VU_LD3 \
        OP " $vf9, $vf1, $vf5\n " OP " $vf10, $vf2, $vf6\n " OP " $vf11, $vf3, $vf7\n " OP " $vf12, $vf4, $vf8\n" VU_ST \
        :: "r"(d), "r"(a), "r"(b) : "memory")
static inline void vu_mad(float *d, const float *a, const float *b, const float *e){
    __asm__ __volatile__(VU_LD3
        "vmul.xyzw $vf9, $vf1, $vf5\n vmul.xyzw $vf10, $vf2, $vf6\n vmul.xyzw $vf11, $vf3, $vf7\n vmul.xyzw $vf12, $vf4, $vf8\n"
        "lqc2 $vf13, 0(%3)\n lqc2 $vf14, 16(%3)\n lqc2 $vf15, 32(%3)\n lqc2 $vf16, 48(%3)\n"
        "vadd.xyzw $vf9, $vf9, $vf13\n vadd.xyzw $vf10, $vf10, $vf14\n vadd.xyzw $vf11, $vf11, $vf15\n vadd.xyzw $vf12, $vf12, $vf16\n"
        VU_ST :: "r"(d), "r"(a), "r"(b), "r"(e) : "memory");
}
#endif
static void vm_run(float *S, const int *c, int n){
    static const void *J[] = { &&L_MOV, &&L_ADD, &&L_SUB, &&L_MUL, &&L_DIV, &&L_NEG, &&L_MIN, &&L_MAX, &&L_ABS, &&L_FLR, &&L_CEIL, &&L_FRAC, &&L_SQRT, &&L_RSQ,
        &&L_SIN, &&L_COS, &&L_TAN, &&L_ASIN, &&L_ACOS, &&L_ATAN, &&L_ATN2, &&L_POW, &&L_EXP, &&L_LOG, &&L_EXP2, &&L_LOG2, &&L_SIGN, &&L_MOD, &&L_IMOD,
        &&L_STEP, &&L_LT, &&L_LE, &&L_GT, &&L_GE, &&L_EQ, &&L_NE, &&L_AND, &&L_OR, &&L_NOT, &&L_SEL, &&L_TRUNC, &&L_ROUND, &&L_TEX, &&L_TEXV, &&L_DISC,
        &&L_LDX, &&L_STX, &&L_SINH, &&L_COSH, &&L_TANH, &&L_TPRED, &&L_MAD };
    const int *end = c + n*5;
    float *d; const float *a, *b, *e; int j;
    #define NEXT do { c += 5; if(c >= end) return; goto *J[c[0]]; } while(0)
    #define OPS2 d = S + c[1]*VB; a = S + c[2]*VB; b = S + c[3]*VB;
    #define L1(expr) { OPS2 for(j = 0; j < VB; j++){ float x = a[j]; d[j] = (expr); } NEXT; }
    #define L2(expr) { OPS2 for(j = 0; j < VB; j++){ float x = a[j], y = b[j]; d[j] = (expr); } NEXT; }
    if(n <= 0) return;
    goto *J[c[0]];
    L_MOV: L1(x)
#ifdef _EE
    L_ADD: { OPS2 VU_OP2("vadd.xyzw"); NEXT; }
    L_SUB: { OPS2 VU_OP2("vsub.xyzw"); NEXT; }
    L_MUL: { OPS2 VU_OP2("vmul.xyzw"); NEXT; }
    L_MAD: { OPS2 e = S + c[4]*VB; vu_mad(d, a, b, e); NEXT; }
#else
    L_ADD: L2(x + y)
    L_SUB: L2(x - y)
    L_MUL: L2(x * y)
    L_MAD: { OPS2 e = S + c[4]*VB; for(j = 0; j < VB; j++) d[j] = a[j] * b[j] + e[j]; NEXT; }
#endif
    L_DIV: L2(x / y)
    L_NEG: L1(-x)
#ifdef _EE
    L_MIN: { OPS2 VU_OP2("vmini.xyzw"); NEXT; }
    L_MAX: { OPS2 VU_OP2("vmax.xyzw"); NEXT; }
#else
    L_MIN: L2(x < y ? x : y)
    L_MAX: L2(x > y ? x : y)
#endif
    L_ABS: L1(fabsf(x))
    L_FLR: L1(floorf(x))
    L_CEIL: L1(ceilf(x))
    L_FRAC: L1(x - floorf(x))
    L_SQRT: L1(x > 0 ? sqrtf(x) : 0)
    L_RSQ: L1(x > 0 ? 1.0f / sqrtf(x) : 0)
    L_SIN: L1(sinf(x))
    L_COS: L1(cosf(x))
    L_TAN: L1(tanf(x))
    L_ASIN: L1(asinf(x))
    L_ACOS: L1(acosf(x))
    L_ATAN: L1(atanf(x))
    L_ATN2: L2(atan2f(x, y))
    L_POW: L2(powf(x, y))
    L_EXP: L1(expf(x))
    L_LOG: L1(logf(x))
    L_EXP2: L1(powf(2.0f, x))
    L_LOG2: L1(logf(x) * 1.44269504f)
    L_SIGN: L1(x > 0 ? 1.0f : x < 0 ? -1.0f : 0.0f)
    L_MOD: L2(x - y * floorf(x / y))
    L_IMOD: L2(fmodf(x, y))
    L_STEP: L2(y < x ? 0.0f : 1.0f)
    L_LT: L2(x < y)
    L_LE: L2(x <= y)
    L_GT: L2(x > y)
    L_GE: L2(x >= y)
    L_EQ: L2(x == y)
    L_NE: L2(x != y)
    L_AND: L2((x != 0) && (y != 0))
    L_OR: L2((x != 0) || (y != 0))
    L_NOT: L1(x == 0)
    L_SEL: { OPS2 e = S + c[4]*VB; for(j = 0; j < VB; j++) d[j] = a[j] != 0 ? b[j] : e[j]; NEXT; }
    L_TRUNC: L1(truncf(x))
    L_ROUND: L1(floorf(x + 0.5f))
    L_TPRED: { a = S + c[2]*VB; for(j = 0; j < VB; j++) vm_tp[j] = a[j] != 0; NEXT; }
    L_TEX: { OPS2 e = S + c[4]*VB;
        { float tv = vm_texval; int nr = vm_norec;
          for(j = 0; j < VB; j++){ if(!nr && vm_tp[j] && vm_tu[j] < 0){ vm_tu[j] = (int)a[j]; vm_ts[j] = b[j]; vm_tt[j] = e[j]; } d[j] = d[VB+j] = d[2*VB+j] = d[3*VB+j] = tv; } }
        NEXT; }
    L_TEXV: { d = S + c[1]*VB; for(j = 0; j < VB; j++){ d[j] = d[VB+j] = d[2*VB+j] = 0; d[3*VB+j] = 1.0f; } NEXT; }
    L_DISC: { a = S + c[2]*VB; for(j = 0; j < VB; j++) if(a[j] != 0) vm_disc[j] = 1; NEXT; }
    L_LDX: { int nn = c[4] >> 16, st = c[4] & 0xFFFF; d = S + c[1]*VB; b = S + c[3]*VB;
        for(j = 0; j < VB; j++){ int k = (int)b[j]; if(k < 0) k = 0; if(k >= nn) k = nn - 1; d[j] = S[(c[2] + k*st)*VB + j]; } NEXT; }
    L_STX: { int nn = c[4] >> 16, st = c[4] & 0xFFFF; a = S + c[2]*VB; b = S + c[3]*VB;
        for(j = 0; j < VB; j++){ int k = (int)b[j]; if(k < 0) k = 0; if(k >= nn) k = nn - 1; S[(c[1] + k*st)*VB + j] = a[j]; } NEXT; }
    L_SINH: L1(sinhf(x))
    L_COSH: L1(coshf(x))
    L_TANH: L1(tanhf(x))
    #undef L1
    #undef L2
    #undef OPS2
    #undef NEXT
}
/* glProg(code Int32Array, init Float32Array, hdr Int32Array[nreg,prepN,vsN,fsN,ubase,un,pos,psz,col,fc,ff,vid,iid]) -> id */
FN(n_glProg){
    size_t cl, il, hl;
    int *code = (int*)typed_ptr(argv[0], &cl); float *init = (float*)typed_ptr(argv[1], &il); int *h = (int*)typed_ptr(argv[2], &hl);
    if(!code || !init || !h || hl < 13*sizeof(int)) return JS_NewInt32(c, -1);
    int id = -1; for(int i=0;i<MAX_GLPROG;i++) if(!glp[i].used){ id = i; break; }
    if(id < 0) return JS_NewInt32(c, -1);
    GLProg *g = &glp[id];
    int nreg = h[0];
    if((size_t)nreg*sizeof(float) > il) return JS_NewInt32(c, -1);
    int ncode = (int)(cl / sizeof(int));
    if(ncode != (h[1] + h[2] + h[3]) * 5) return JS_NewInt32(c, -1);
    /* valida os indices de registrador (o codigo vem do JS) */
    for(int i=0;i<ncode;i+=5){
        int op = code[i];
        if(op < 0 || op > O_MAD) return JS_NewInt32(c, -1);
        int lim = (op == O_TEX || op == O_TEXV) ? nreg - 3 : nreg;
        if(code[i+1] < 0 || code[i+1] >= lim || code[i+2] < 0 || code[i+2] >= nreg || code[i+3] < 0 || code[i+3] >= nreg) return JS_NewInt32(c, -1);
        if(op == O_LDX || op == O_STX){ int nn = code[i+4] >> 16, st = code[i+4] & 0xFFFF; int base = op == O_LDX ? code[i+2] : code[i+1]; if(nn <= 0 || base + (nn-1)*st >= nreg) return JS_NewInt32(c, -1); }
        else if(code[i+4] < 0 || code[i+4] >= nreg) return JS_NewInt32(c, -1);
    }
    if((size_t)nreg * VB > (size_t)4 * 1024 * 1024 / sizeof(float)) return JS_NewInt32(c, -1);
    g->code = (int*)malloc(cl); g->S = (float*)memalign(64, (size_t)nreg*VB*sizeof(float));
    if(!g->code || !g->S){ free(g->code); free(g->S); g->code = NULL; g->S = NULL; return JS_NewInt32(c, -1); }
    memcpy(g->code, code, cl);
    for(int r = 0; r < nreg; r++) for(int j = 0; j < VB; j++) g->S[r*VB + j] = init[r];
    g->used = 1; g->nreg = nreg; g->ncode = ncode; g->prepN = h[1]; g->vsN = h[2]; g->fsN = h[3]; g->ubase = h[4]; g->un = h[5];
    g->pos = h[6]; g->psz = h[7]; g->col = h[8]; g->fc = h[9]; g->ff = h[10]; g->vid = h[11]; g->iid = h[12];
    if(g->ubase < 0 || g->ubase + g->un > nreg || g->pos < 0 || g->pos + 4 > nreg || g->col < 0 || g->col + 4 > nreg || g->fc < 0 || g->fc + 4 > nreg ||
       g->psz < 0 || g->psz >= nreg || g->vid < 0 || g->vid >= nreg || g->iid < 0 || g->iid >= nreg){ free(g->code); free(g->S); memset(g, 0, sizeof(GLProg)); return JS_NewInt32(c, -1); }
    return JS_NewInt32(c, id);
}
FN(n_glProgFree){
    int id = argi(argv,0);
    if(id >= 0 && id < MAX_GLPROG && glp[id].used){ free(glp[id].code); free(glp[id].S); memset(&glp[id], 0, sizeof(GLProg)); }
    return JS_UNDEFINED;
}
typedef struct { int reg, nc, en, type, norm, size, stride, off, div; const unsigned char *data; size_t len; float def[4]; } GLAttr;
static inline float gl_rd(const unsigned char *p, int type, int norm){
    switch(type){
    case 0x1406: { float f; memcpy(&f, p, 4); return f; }
    case 0x1401: return norm ? p[0] / 255.0f : (float)p[0];
    case 0x1400: { float v = (float)(int8_t)p[0]; return norm ? (v / 127.0f < -1 ? -1 : v / 127.0f) : v; }
    case 0x1403: { uint16_t u; memcpy(&u, p, 2); return norm ? u / 65535.0f : (float)u; }
    case 0x1402: { int16_t v; memcpy(&v, p, 2); return norm ? (v / 32767.0f < -1 ? -1 : v / 32767.0f) : (float)v; }
    case 0x1404: { int32_t v; memcpy(&v, p, 4); return (float)v; }
    case 0x1405: { uint32_t v; memcpy(&v, p, 4); return (float)v; }
    }
    return 0;
}
static inline int gl_bpe(int type){ return (type == 0x1406 || type == 0x1404 || type == 0x1405) ? 4 : (type == 0x1402 || type == 0x1403 || type == 0x140B) ? 2 : 1; }
/* le o atributo do vertice v para a faixa j (j < 0: todas as faixas) */
static void gl_fetch(float *S, const GLAttr *a, int v, int j){
    float val[4];
    if(!a->en || !a->data){ for(int k=0;k<a->nc;k++) val[k] = a->def[k]; }
    else {
        int bpe = gl_bpe(a->type);
        size_t p = (size_t)a->off + (size_t)v * (size_t)a->stride;
        if(a->type == 0x1406 && a->size >= a->nc && p + (size_t)a->nc*4 <= a->len){
            const unsigned char *q = a->data + p;
            for(int k=0;k<a->nc;k++) memcpy(&val[k], q + k*4, 4);
        } else for(int k=0;k<a->nc;k++){
            if(k < a->size && p + (size_t)(k+1)*bpe <= a->len) val[k] = gl_rd(a->data + p + k*bpe, a->type, a->norm);
            else val[k] = (k == 3) ? 1.0f : 0.0f;
        }
    }
    float *d = S + (size_t)a->reg * VB;
    if(j >= 0) for(int k=0;k<a->nc;k++) d[k*VB + j] = val[k];
    else for(int k=0;k<a->nc;k++) for(int q=0;q<VB;q++) d[k*VB + q] = val[k];
}
/* estado do desenho atual */
static float *glPV = NULL; static int glPVcap = 0;     /* 13 floats por vertice processado */
static int *glStamp = NULL, *glSlot = NULL; static int glStampCap = 0, glStampId = 0;
static int *glUL = NULL; static int glULcap = 0;       /* lista de vertices unicos */
static float glOut[30*128]; static int glOutN = 0, glOutTex = -2, glOutFlags = 0;
static float gs_vx, gs_vy, gs_vw, gs_vh, gs_H, gs_d0, gs_d1; static int gs_cull, gs_ccw, gs_base, gs_pre, gs_opq, gs_fc;
static const int *gs_units;
static void gl_flush(void){ if(glOutN){ gl3d_emit(glOut, glOutN, glOutTex, glOutFlags); glOutN = 0; } }
static float *gl_slot(int tex, int flags){
    if(tex != glOutTex || flags != glOutFlags || glOutN == 128){ gl_flush(); glOutTex = tex; glOutFlags = flags; }
    return glOut + (glOutN++) * 30;
}
/* recorte homogeneo: plano proximo e banda de guarda */
#define GL_G 3.0f
static inline int gl_outcode(const float *v){
    int c = 0; float g = GL_G * v[3];
    if(v[2] < -v[3] || v[3] <= 1e-5f) c |= 1;
    if(v[0] > g) c |= 2; if(v[0] < -g) c |= 4; if(v[1] > g) c |= 8; if(v[1] < -g) c |= 16;
    return c;
}
static inline float gl_pdist(const float *v, int pl){
    switch(pl){ case 0: return v[2] + v[3] - 1e-5f; case 1: return GL_G*v[3] - v[0]; case 2: return GL_G*v[3] + v[0]; case 3: return GL_G*v[3] - v[1]; default: return GL_G*v[3] + v[1]; }
}
static void gl_proj(const float *c, float *o, int flip){
    float iw = 1.0f / c[3];
    o[0] = gs_vx + (c[0]*iw + 1.0f) * 0.5f * gs_vw;
    o[1] = gs_H - (gs_vy + (c[1]*iw + 1.0f) * 0.5f * gs_vh);
    o[2] = gs_d0 + (c[2]*iw + 1.0f) * 0.5f * (gs_d1 - gs_d0);
    o[3] = iw;
    o[4] = c[4]; o[5] = c[5]; o[6] = c[6]; o[7] = c[7]; o[8] = c[8]; o[9] = flip ? 1.0f - c[9] : c[9];
}
static void gl_tri(const float *A, const float *B, const float *Cv){
    if(A[12] != 0 && B[12] != 0 && Cv[12] != 0) return;   /* os tres descartados */
    int c0 = gl_outcode(A), c1 = gl_outcode(B), c2 = gl_outcode(Cv);
    if(c0 & c1 & c2) return;
    int u = (int)A[10], tex = -1, flags = gs_base, flip = 0;
    if(u >= 0 && u < 16){ tex = gs_units[u*3]; if(tex >= 0){ flags |= gs_units[u*3+1]; flip = gs_units[u*3+2]; } }
    float poly[9][10], tmp[9][10]; int n = 3;
    for(int k=0;k<10;k++){ poly[0][k] = A[k]; poly[1][k] = B[k]; poly[2][k] = Cv[k]; }
    int m = c0 | c1 | c2;
    if(m){
        for(int pl = 0; pl < 5; pl++){
            if(!(m & (1 << pl))) continue;
            int on = 0;
            for(int i=0;i<n;i++){
                const float *a = poly[i], *b = poly[(i+1)%n];
                float da = gl_pdist(a, pl), db = gl_pdist(b, pl);
                if(da >= 0 && on < 9){ memcpy(tmp[on++], a, 10*sizeof(float)); }
                if((da >= 0) != (db >= 0) && on < 9){ float t = da / (da - db); for(int k=0;k<10;k++) tmp[on][k] = a[k] + (b[k]-a[k])*t; on++; }
            }
            n = on; memcpy(poly, tmp, sizeof(float)*10*n);
            if(n < 3) return;
        }
    }
    float P[9][10];
    for(int i=0;i<n;i++) gl_proj(poly[i], P[i], flip);
    if(gs_cull){
        float ar = (P[1][0]-P[0][0])*(P[2][1]-P[0][1]) - (P[2][0]-P[0][0])*(P[1][1]-P[0][1]);
        int front = gs_ccw ? ar < 0 : ar > 0;
        if(gs_cull == 0x408 || (gs_cull == 0x405 && !front) || (gs_cull == 0x404 && front)) return;
    }
    for(int i=1;i+1<n;i++){
        float *o = gl_slot(tex, flags);
        memcpy(o, P[0], 10*sizeof(float)); memcpy(o+10, P[i], 10*sizeof(float)); memcpy(o+20, P[i+1], 10*sizeof(float));
    }
}
/* roda VS+FS para os vertices glUL[base..base+m) e grava em glPV */
static void gl_batch(GLProg *g, GLAttr *at, int na, int base, int m){
    float *S = g->S;
    for(int j = 0; j < m; j++){
        int v = glUL[base + j];
        for(int i = 0; i < na; i++) if(at[i].div == 0) gl_fetch(S, &at[i], v, j);
        S[g->vid*VB + j] = (float)v;
    }
    vm_run(S, g->code + g->prepN*5, g->vsN);
    const float *PX = S + g->pos*VB, *PY = PX + VB, *PZ = PY + VB, *PW = PZ + VB;
    if(gs_fc){
        float *fc = S + g->fc*VB;
        for(int j = 0; j < VB; j++){
            float w = PW[j];
            if(w > 1e-6f){ float iw = 1.0f / w; fc[j] = gs_vx + (PX[j]*iw + 1)*0.5f*gs_vw; fc[VB+j] = gs_vy + (PY[j]*iw + 1)*0.5f*gs_vh; fc[2*VB+j] = gs_d0 + (PZ[j]*iw + 1)*0.5f*(gs_d1 - gs_d0); fc[3*VB+j] = iw; }
            else { fc[j] = fc[VB+j] = fc[2*VB+j] = 0; fc[3*VB+j] = 1; }
        }
    }
    for(int j = 0; j < VB; j++){ vm_tu[j] = -1; vm_tp[j] = 1; vm_disc[j] = 0; }
    vm_run(S, g->code + (g->prepN + g->vsN)*5, g->fsN);
    const float *CR = S + g->col*VB, *CG = CR + VB, *CB = CG + VB, *CA = CB + VB, *PS = S + g->psz*VB;
    /* a cor depende mesmo da textura? roda de novo com textura = 0 e compara */
    int anyT = 0; for(int j = 0; j < m; j++) if(vm_tu[j] >= 0) anyT = 1;
    if(anyT){
        float c1[4][VB]; int d1[VB];
        memcpy(c1, CR, sizeof(c1)); memcpy(d1, vm_disc, sizeof(d1));
        vm_texval = 0.0f; vm_norec = 1;
        vm_run(S, g->code + (g->prepN + g->vsN)*5, g->fsN);
        vm_texval = 1.0f; vm_norec = 0;
        for(int j = 0; j < m; j++) if(vm_tu[j] >= 0){
            int same = 1;
            for(int k = 0; k < 4; k++){ float df = c1[k][j] - CR[k*VB + j]; if(!(df < 1e-5f && df > -1e-5f)) same = 0; }
            if(same) vm_tu[j] = -1;
        }
        memcpy((float*)CR, c1, sizeof(c1)); memcpy(vm_disc, d1, sizeof(d1));
    }
    for(int j = 0; j < m; j++){
        float *o = glPV + (size_t)(base + j) * 13;
        o[0] = PX[j]; o[1] = PY[j]; o[2] = PZ[j]; o[3] = PW[j];
        float r = CR[j], gg = CG[j], b = CB[j], a = CA[j];
        r = r > 1 ? 1 : (r > 0 ? r : 0); gg = gg > 1 ? 1 : (gg > 0 ? gg : 0); b = b > 1 ? 1 : (b > 0 ? b : 0); a = a > 1 ? 1 : (a > 0 ? a : 0);
        if(gs_pre && a > 0.004f){ r /= a; gg /= a; b /= a; if(r > 1) r = 1; if(gg > 1) gg = 1; if(b > 1) b = 1; }
        if(gs_opq) a = 1;
        o[4] = r*255; o[5] = gg*255; o[6] = b*255; o[7] = a*255;
        int tu = vm_tu[j];
        o[8] = tu >= 0 ? vm_ts[j] : 0; o[9] = tu >= 0 ? vm_tt[j] : 0; o[10] = (float)tu; o[11] = PS[j]; o[12] = (float)vm_disc[j];
    }
}
/* glDraw(prog, U Float32Array, attrs Int32Array[12*n], bufs Array, defs Float32Array[4*n], mode, first, count, idx|null,
          instances, state Float32Array[13], units Int32Array[48]) */
static double gl_tacc = 0;
FN(n_glTime){ double t = gl_tacc; gl_tacc = 0; return JS_NewFloat64(c, t); }
static JSValue n_glDraw2(JSContext *c, JSValueConst this_val, int argc, JSValueConst *argv);
FN(n_glDraw){
    double t0 = be_now_ms();
    JSValue r = n_glDraw2(c, this_val, argc, argv);
    gl_tacc += be_now_ms() - t0;
    return r;
}
static JSValue n_glDraw2(JSContext *c, JSValueConst this_val, int argc, JSValueConst *argv){
    int pid = argi(argv,0);
    if(pid < 0 || pid >= MAX_GLPROG || !glp[pid].used) return JS_FALSE;
    GLProg *g = &glp[pid];
    size_t ul, al, dl, sl, unl;
    float *U = (float*)typed_ptr(argv[1], &ul);
    int *ad = (int*)typed_ptr(argv[2], &al);
    float *defs = (float*)typed_ptr(argv[4], &dl);
    int mode = argi(argv,5), first = argi(argv,6), count = argi(argv,7);
    int inst = argi(argv,9);
    float *st = (float*)typed_ptr(argv[10], &sl);
    const int *units = (const int*)typed_ptr(argv[11], &unl);
    if(!U || !ad || !defs || !st || !units || sl < 15*sizeof(float) || unl < 48*sizeof(int)) return JS_FALSE;
    int na = (int)(al / (12*sizeof(int)));
    if(na > 16) return JS_FALSE;
    GLAttr at[16];
    for(int i=0;i<na;i++){
        const int *q = ad + i*12; GLAttr *a = &at[i];
        a->reg = q[0]; a->nc = q[1]; a->en = q[2]; a->type = q[3]; a->norm = q[4]; a->size = q[5]; a->stride = q[6]; a->off = q[7]; a->div = q[8];
        if(a->reg < 0 || a->nc < 1 || a->nc > 4 || a->reg + a->nc > g->nreg) return JS_FALSE;
        if(a->stride <= 0) a->stride = a->size * gl_bpe(a->type);
        for(int k=0;k<4;k++) a->def[k] = (size_t)(i*4+k)*sizeof(float) < dl ? defs[i*4+k] : (k == 3);
        a->data = NULL; a->len = 0;
        if(a->en){
            JSValue b = JS_GetPropertyUint32(c, argv[3], i);
            if(!JS_IsUndefined(b) && !JS_IsNull(b)){ size_t bl; a->data = (const unsigned char*)typed_ptr(b, &bl); a->len = a->data ? bl : 0; if(!a->data){ JSValue ex = JS_GetException(c); JS_FreeValue(c, ex); } }
            JS_FreeValue(c, b);
            if(a->off < 0) a->en = 0;
        }
    }
    /* indices */
    const unsigned char *ix = NULL; int ixb = 0; size_t ixl = 0;
    ixb = (int)st[13];
    if(ixb){
        size_t len; uint8_t *p = (uint8_t*)typed_ptr(argv[8], &len);
        size_t io = (size_t)st[14];
        if(!p || (ixb != 1 && ixb != 2 && ixb != 4) || io > len || (io % ixb)){ JSValue ex = JS_GetException(c); JS_FreeValue(c, ex); return JS_FALSE; }
        ix = p + io; ixl = len - io;
        if((size_t)count * ixb > ixl) count = (int)(ixl / ixb);
    }
    if(count <= 0) return JS_TRUE;
    /* uniforms (iguais em todas as faixas) e secao "prep" */
    float *S = g->S;
    int un = g->un; if((size_t)un*sizeof(float) > ul) un = (int)(ul / sizeof(float));
    for(int r = 0; r < un; r++){ float v = U[r], *d = S + (size_t)(g->ubase + r)*VB; for(int j = 0; j < VB; j++) d[j] = v; }
    vm_run(S, g->code, g->prepN);
    gs_vx = st[0]; gs_vy = st[1]; gs_vw = st[2]; gs_vh = st[3]; gs_H = st[4]; gs_d0 = st[5]; gs_d1 = st[6];
    gs_cull = (int)st[7]; gs_ccw = (int)st[8]; gs_base = (int)st[9]; gs_pre = (int)st[10]; gs_opq = (int)st[11]; gs_fc = (int)st[12];
    gs_units = units;
    #define VI(k) (ix ? (ixb == 1 ? ix[k] : ixb == 2 ? ((const uint16_t*)ix)[k] : (int)((const uint32_t*)ix)[k]) : first + (k))
    /* lista de vertices unicos */
    int maxv = 0;
    if(ix){ for(int k=0;k<count;k++){ int v = VI(k); if(v + 1 > maxv) maxv = v + 1; } }
    if(maxv > (1 << 22) || count > (1 << 22)) return JS_FALSE;
    if(maxv > glStampCap){
        int nc = glStampCap ? glStampCap : 4096; while(nc < maxv) nc *= 2;
        int *a1 = (int*)realloc(glStamp, (size_t)nc*sizeof(int)); if(!a1) return JS_FALSE; glStamp = a1;
        int *a2 = (int*)realloc(glSlot, (size_t)nc*sizeof(int)); if(!a2) return JS_FALSE; glSlot = a2;
        memset(glStamp + glStampCap, 0, (size_t)(nc - glStampCap)*sizeof(int)); glStampCap = nc;
    }
    if(count + VB > glULcap){ int nc = glULcap ? glULcap : 4096; while(nc < count + VB) nc *= 2; int *nl = (int*)realloc(glUL, (size_t)nc*sizeof(int)); if(!nl) return JS_FALSE; glUL = nl; glULcap = nc; }
    int nu = 0;
    if(ix){
        if(++glStampId > 0x3FFFFFFF){ glStampId = 1; memset(glStamp, 0, (size_t)glStampCap*sizeof(int)); }
        for(int k=0;k<count;k++){ int v = VI(k); if(glStamp[v] != glStampId){ glStamp[v] = glStampId; glSlot[v] = nu; glUL[nu++] = v; } }
    } else { for(int k=0;k<count;k++) glUL[k] = first + k; nu = count; }
    if(nu + VB > glPVcap){ int nc = glPVcap ? glPVcap : 1024; while(nc < nu + VB) nc *= 2; float *np = (float*)realloc(glPV, (size_t)nc*13*sizeof(float)); if(!np) return JS_FALSE; glPV = np; glPVcap = nc; }
    glOutN = 0; glOutTex = -2;
    for(int in = 0; in < inst; in++){
        for(int j = 0; j < VB; j++) S[g->iid*VB + j] = (float)in;
        for(int i=0;i<na;i++) if(at[i].div > 0) gl_fetch(S, &at[i], in / at[i].div, -1);
        for(int b0 = 0; b0 < nu; b0 += VB) gl_batch(g, at, na, b0, nu - b0 < VB ? nu - b0 : VB);
        #define PVK(k) (glPV + (size_t)(ix ? glSlot[VI(k)] : (k)) * 13)
        if(mode == 4){ for(int k=0;k+2<count;k+=3) gl_tri(PVK(k), PVK(k+1), PVK(k+2)); }
        else if(mode == 5){ for(int k=0;k+2<count;k++){ if(k & 1) gl_tri(PVK(k+1), PVK(k), PVK(k+2)); else gl_tri(PVK(k), PVK(k+1), PVK(k+2)); } }
        else if(mode == 6){ for(int k=1;k+1<count;k++) gl_tri(PVK(0), PVK(k), PVK(k+1)); }
        #undef PVK
    }
    #undef VI
    gl_flush();
    return JS_TRUE;
}
/* zclear(x0,y0,x1,y1) - limpa a profundidade (coordenadas do alvo) */
FN(n_zclear){
    float r[4]; for(int i=0;i<4;i++) r[i] = (float)argf(argv,i);
    if(target < 0){ int q[4] = { (int)floorf(r[0]), (int)floorf(r[1]), (int)ceilf(r[2])-1, (int)ceilf(r[3])-1 }; clip_and(q, scr_clip); be_zclear(q[0], q[1], q[2], q[3]); return JS_UNDEFINED; }
    Prim *p = cv_push(); if(!p) return JS_UNDEFINED;
    p->type = P_ZCLR; memcpy(p->v, r, sizeof(r));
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
FN(n_frameEnd){ st_last[0] = st_tris; st_last[1] = st_quads; st_last[2] = st_t3d; st_tris = st_quads = st_t3d = 0; be_end(); return JS_UNDEFINED; }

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
/* stats() -> [triangulos, sprites, triangulos 3D do ultimo quadro, texturas vivas, KB de texturas proprias] */
FN(n_stats){
    int nt = 0; size_t kb = 0;
    for(int i = 0; i < ntex; i++) if(texs[i].be >= 0){ nt++; if(texs[i].own) kb += (size_t)texs[i].stride * texs[i].dh * 4; }
    JSValue a = JS_NewArray(c);
    for(int i = 0; i < 3; i++) JS_SetPropertyUint32(c, a, i, JS_NewInt32(c, st_last[i]));
    JS_SetPropertyUint32(c, a, 3, JS_NewInt32(c, nt));
    JS_SetPropertyUint32(c, a, 4, JS_NewInt32(c, (int)(kb / 1024)));
    return a;
}
FN(n_setFps){ be_set_fps(argi(argv, 0)); return JS_UNDEFINED; }
FN(n_setGC){ int kb = argi(argv, 0); if(kb >= 256) JS_SetGCThreshold(rt, (size_t)kb * 1024); return JS_UNDEFINED; }
static int reload_flag = 0;
FN(n_reload){ reload_flag = 1; return JS_UNDEFINED; }

#include "audio.c"

static const JSCFunctionListEntry n_funcs[] = {
    JS_CFUNC_DEF("screenSize", 0, n_screen),
    JS_CFUNC_DEF("now", 0, n_now),
    JS_CFUNC_DEF("log", 1, n_log),
    JS_CFUNC_DEF("manifest", 0, n_manifest),
    JS_CFUNC_DEF("imageData", 1, n_imageData),
    JS_CFUNC_DEF("mem", 0, n_mem),
    JS_CFUNC_DEF("allZero", 1, n_allZero),
    JS_CFUNC_DEF("exists", 1, n_exists),
    JS_CFUNC_DEF("readText", 1, n_readText),
    JS_CFUNC_DEF("readBin", 1, n_readBin),
    JS_CFUNC_DEF("chunk", 1, n_chunk),
    JS_CFUNC_DEF("image", 1, n_image),
    JS_CFUNC_DEF("texNew", 3, n_texNew),
    JS_CFUNC_DEF("glProg", 3, n_glProg),
    JS_CFUNC_DEF("glProgFree", 1, n_glProgFree),
    JS_CFUNC_DEF("glDraw", 12, n_glDraw),
    JS_CFUNC_DEF("glTime", 0, n_glTime),
    JS_CFUNC_DEF("readPixels", 5, n_readPixels),
    JS_CFUNC_DEF("canvasTex", 5, n_canvasTex),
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
    JS_CFUNC_DEF("texQuadsM", 14, n_texQuadsM),
    JS_CFUNC_DEF("radialTex", 3, n_radialTex),
    JS_CFUNC_DEF("gl3d", 4, n_gl3d),
    JS_CFUNC_DEF("zclear", 4, n_zclear),
    JS_CFUNC_DEF("triangulate", 3, n_triangulate),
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
    JS_CFUNC_DEF("sndLoad", 1, n_sndLoad),
    JS_CFUNC_DEF("sndF32", 3, n_sndF32),
    JS_CFUNC_DEF("sndWav", 1, n_sndWav),
    JS_CFUNC_DEF("sndFree", 1, n_sndFree),
    JS_CFUNC_DEF("sndInfo", 1, n_sndInfo),
    JS_CFUNC_DEF("sndRead", 2, n_sndRead),
    JS_CFUNC_DEF("vPlay", 9, n_vPlay),
    JS_CFUNC_DEF("vOsc", 4, n_vOsc),
    JS_CFUNC_DEF("vSet", 4, n_vSet),
    JS_CFUNC_DEF("vLoop", 2, n_vLoop),
    JS_CFUNC_DEF("vStop", 1, n_vStop),
    JS_CFUNC_DEF("vPause", 2, n_vPause),
    JS_CFUNC_DEF("vPos", 1, n_vPos),
    JS_CFUNC_DEF("auMaster", 1, n_auMaster),
    JS_CFUNC_DEF("auInfo", 0, n_auInfo),
    JS_CFUNC_DEF("auStart", 1, n_auStart),
    JS_CFUNC_DEF("auErr", 0, n_auErr),
    JS_CFUNC_DEF("setFps", 1, n_setFps),
    JS_CFUNC_DEF("setGC", 1, n_setGC),
    JS_CFUNC_DEF("stats", 0, n_stats),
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
static void fatal_screen(const char *msg){ be_fatal(msg); }

static JSValue frame_fn;
/* v2.1: promessas rejeitadas sem tratamento -> evento 'unhandledrejection' (JS: __h2p_rej) */
static void rej_tracker(JSContext *c, JSValueConst promise, JSValueConst reason, JS_BOOL handled, void *op){
    JSValue g = JS_GetGlobalObject(c);
    JSValue f = JS_GetPropertyStr(c, g, "__h2p_rej");
    if(JS_IsFunction(c, f)){
        JSValue args[3] = { JS_DupValue(c, promise), JS_DupValue(c, reason), JS_NewBool(c, handled) };
        JSValue r = JS_Call(c, f, g, 3, args);
        JS_FreeValue(c, r);
        for(int i=0;i<3;i++) JS_FreeValue(c, args[i]);
    }
    JS_FreeValue(c, f); JS_FreeValue(c, g);
}
static void js_init(void){
    rt = JS_NewRuntime();
    /* pilha da thread principal: 6 MB no PS2 (link: _stack_size). O QuickJS gera
       "RangeError: Maximum call stack size exceeded" antes de estourar */
#ifdef _EE
    JS_SetMaxStackSize(rt, 2560 * 1024);
#else
    JS_SetMaxStackSize(rt, 7 * 1024 * 1024);
#endif
    JS_SetGCThreshold(rt, 2 * 1024 * 1024);
    /* nao guarda o codigo-fonte de cada funcao (Function.toString): em bundles grandes
       isso duplicava o .js varias vezes na memoria */
    JS_SetStripInfo(rt, JS_STRIP_SOURCE);
    JS_SetModuleLoaderFunc(rt, NULL, mod_loader, NULL);
    JS_SetHostPromiseRejectionTracker(rt, rej_tracker, NULL);
    ctx = JS_NewContext(rt);
    JSValue g = JS_GetGlobalObject(ctx);
    JSValue n = JS_NewObject(ctx);
    JS_SetPropertyFunctionList(ctx, n, n_funcs, sizeof(n_funcs)/sizeof(n_funcs[0]));
    JS_SetPropertyStr(ctx, g, "__ps2", n);
    /* obs.: JS_STRIP_DEBUG no prelude economizaria ~300 KB, mas trava o QuickJS no EE (testado na v2.1) */
    /* v2.1.1: o prelude fica comprimido no ELF; o texto so existe na RAM durante a compilacao */
    int plen = 0;
    char *psrc = stbi_zlib_decode_malloc_guesssize((const char*)prelude_z, (int)sizeof(prelude_z), PRELUDE_RAW_LEN + 16, &plen);
    if(!psrc || plen != PRELUDE_RAW_LEN) fatal_screen("[html2ps2] prelude corrompido");
    JSValue r = JS_Eval(ctx, psrc, (size_t)plen, "prelude.js", JS_EVAL_TYPE_GLOBAL);
    free(psrc);
    JS_SetStripInfo(rt, JS_STRIP_SOURCE);
    if(JS_IsException(r)){ dump_error(ctx); fatal_screen("[html2ps2] erro no prelude"); }
    JS_FreeValue(ctx, r);
    frame_fn = JS_GetPropertyStr(ctx, g, "__h2p_frame");
    JS_FreeValue(ctx, g);
    if(!JS_IsFunction(ctx, frame_fn)) fatal_screen("[html2ps2] __h2p_frame ausente");
}
static void js_teardown(void){
    JS_FreeValue(ctx, frame_fn);
    for(int i=0;i<MAX_CANVAS;i++){ free(cvs[i].p); free(cvs[i].vp); memset(&cvs[i], 0, sizeof(Canvas)); }
    for(int i=0;i<ntex;i++) if(texs[i].be >= 0 && texs[i].own && i != font_tex){ be_tex_free(texs[i].be); free(texs[i].own); texs[i].be = -1; texs[i].own = NULL; }
    target = -1;
    au_stop_all();
    JS_FreeContext(ctx);
    JS_FreeRuntime(rt);
}

int main(int argc, char **argv){
    be_init(&SW, &SH);
    be_log("[html2ps2] iniciando\n");
    be_stage("lendo GAME.PAK"); be_log("lendo GAME.PAK do disco...\n");

    be_busy(1);
    pak = be_load_pak(&pak_size, argc, argv);
    if(!pak || !pak_parse()) fatal_screen("GAME.PAK nao encontrado ou invalido. Recompile o jogo e grave a ISO de novo.");
    { char b[96]; snprintf(b, sizeof b, "GAME.PAK: %u KB, %d arquivos\n", (unsigned)(pak_size / 1024), nents); be_log(b); }
    {   /* jogos WebGL ganham o Z-buffer do GS */
        PakEntry *e = pak_find("__h2p_manifest.json");
        int z = 0;
        if(e){ char *mt = (char*)malloc(e->size + 1); if(mt){ memcpy(mt, pak + e->off, e->size); mt[e->size] = 0; z = strstr(mt, "\"webgl\":true") != NULL; free(mt); } }
        be_video(z);
    }

    be_stage("iniciando o JavaScript"); be_log("iniciando o JavaScript (pode demorar em jogos grandes)...\n");
    js_init();
    be_busy(0);
    be_stage("rodando o jogo"); be_log("rodando o jogo\n");
    int bad_frames = 0;
    for(;;){
        JSValue g = JS_GetGlobalObject(ctx);
        JSValue fr = JS_Call(ctx, frame_fn, g, 0, NULL);
        JS_FreeValue(ctx, g);
        if(JS_IsException(fr)){
            /* o quadro inteiro falhou (nem o aviso de erro conseguiu ser desenhado) */
            dump_error(ctx);
            if(++bad_frames >= 60){
                char m[700];
                snprintf(m, sizeof m, "O jogo falha em todos os quadros:\n  %.400s", last_err);
                fatal_screen(m);
            }
        }
        else bad_frames = 0;
        JS_FreeValue(ctx, fr);
        /* promessas (then/async/await) */
        for(;;){
            JSContext *c2;
            int e = JS_ExecutePendingJob(rt, &c2);
            if(e <= 0){ if(e < 0) dump_error(c2); break; }
        }
#ifdef H2P_CRASHTEST
        { static int nf = 0; if(++nf == 200){ be_log("teste: provocando excecao\n"); *(volatile int*)(H2P_CRASHTEST) = 0; } }
#endif
#ifdef H2P_HANGTEST
        { static int nf = 0; if(++nf == 200){ be_log("teste: laco infinito\n"); for(volatile int k = 1; k;); } }
#endif
        if(reload_flag){ reload_flag = 0; be_log("[html2ps2] reiniciando o jogo\n"); be_busy(1); js_teardown(); js_init(); be_busy(0); }
    }
    return 0;
}
