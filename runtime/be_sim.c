/* be_sim.c - backend de PC para testes: rasteriza em software (imitando o GS do PS2)
 * e grava quadros em PPM. Variaveis de ambiente:
 *   SAVE=10,60,120   quadros a gravar     OUT=pasta      MAXF=200 (quadros e sai)
 *   PADS=arquivo     roteiro do controle: "ini fim botoes lx ly rx ry" por linha
 */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include "backend.h"

#define W 640
#define H 448
static float fb[H][W][3];
static float zb[H][W];
static int sc[4] = {0,0,W-1,H-1};
static int frame = 0;

typedef struct { int w, h, stride; unsigned char *px; int used, b16; } STex;
static STex tx[4096];

void be_init(int *w, int *h){ *w = W; *h = H; }
void be_video(int zbuf){ (void)zbuf; }
void be_log(const char *s){ fputs(s, stderr); }
void be_fatal(const char *msg){ fprintf(stderr, "[FATAL] %s\n", msg); exit(2); }
void be_stage(const char *s){ (void)s; }
void be_busy(int on){ (void)on; }
static int vbl = 0, fps_div = 1;
double be_now_ms(void){ return vbl * (1000.0/59.94); }
const char *be_audio_error(void){ return ""; }
void be_set_fps(int fps){ fps_div = fps >= 55 ? 1 : fps >= 28 ? 2 : 3; }
/* audio: AUDIO_OUT=arquivo grava PCM estereo 16 bits cru */
static void (*au_fn)(short *, int) = NULL; static int au_rate = 0; static double au_frac = 0; static FILE *au_file = NULL;
int be_audio_start(int rate, void (*render)(short *out, int frames)){
    au_fn = render; au_rate = rate;
    if(getenv("AUDIO_OUT")) au_file = fopen(getenv("AUDIO_OUT"), "wb");
    return 1;
}
void be_audio_lock(void){}
void be_audio_unlock(void){}
int be_audio_underruns(void){ return 0; }
static void au_frame(void){
    if(!au_fn) return;
    au_frac += au_rate * fps_div / 59.94;
    int n = (int)au_frac; au_frac -= n;
    static short buf[2 * 4096];
    while(n > 0){ int m = n > 4096 ? 4096 : n; au_fn(buf, m); if(au_file) fwrite(buf, 4, m, au_file); n -= m; }
    if(au_file) fflush(au_file);
}

void be_begin(int r, int g, int b){
    for(int y=0;y<H;y++) for(int x=0;x<W;x++){ fb[y][x][0]=r; fb[y][x][1]=g; fb[y][x][2]=b; zb[y][x]=0; }
    sc[0]=0; sc[1]=0; sc[2]=W-1; sc[3]=H-1;
}
void be_scissor(int x0,int y0,int x1,int y1){ sc[0]=x0; sc[1]=y0; sc[2]=x1; sc[3]=y1; }

static inline void blend(int x, int y, float r, float g, float b, float a){ /* a 0..1 ; (Cs-Cd)*As+Cd */
    if(x<sc[0]||x>sc[2]||y<sc[1]||y>sc[3]||x<0||y<0||x>=W||y>=H) return;
    if(a <= 0) return; if(a > 1) a = 1;
    float *d = fb[y][x];
    d[0] += (fminf(r,255)-d[0])*a; d[1] += (fminf(g,255)-d[1])*a; d[2] += (fminf(b,255)-d[2])*a;
    zb[y][x] = 0;   /* 2D grava z = 0 (como no GS) */
}
static void texel(STex *t, int x, int y, int rep, float *o){
    if(rep){ x = ((x % t->w)+t->w)%t->w; y = ((y % t->h)+t->h)%t->h; }
    else { if(x<0)x=0; if(y<0)y=0; if(x>=t->w)x=t->w-1; if(y>=t->h)y=t->h-1; }
    if(t->b16){ unsigned char *q = t->px + ((size_t)y*t->stride + x)*2; unsigned v = q[0] | (q[1] << 8);
        o[0]=(float)((v&31)*255/31); o[1]=(float)(((v>>5)&31)*255/31); o[2]=(float)(((v>>10)&31)*255/31); o[3]=(v&0x8000)?255.f:0.f; return; }
    unsigned char *p = t->px + ((size_t)y*t->stride + x)*4;
    o[0]=p[0]; o[1]=p[1]; o[2]=p[2]; o[3]=p[3];
}
static void sample(STex *t, float u, float v, int smooth, int rep, float *o){
    if(!smooth){ texel(t, (int)floorf(u), (int)floorf(v), rep, o); return; }
    u -= 0.5f; v -= 0.5f; int x = (int)floorf(u), y = (int)floorf(v); float fx = u-x, fy = v-y;
    float a[4],b[4],c[4],d[4]; texel(t,x,y,rep,a); texel(t,x+1,y,rep,b); texel(t,x,y+1,rep,c); texel(t,x+1,y+1,rep,d);
    for(int i=0;i<4;i++) o[i] = (a[i]*(1-fx)+b[i]*fx)*(1-fy) + (c[i]*(1-fx)+d[i]*fx)*fy;
}

/* rasterizador generico: cor por vertice + uv opcional */
static void raster(const float *xy, const float col[3][4], const float *uv, STex *t, int flags){
    float x0=xy[0],y0=xy[1],x1=xy[2],y1=xy[3],x2=xy[4],y2=xy[5];
    float area = (x1-x0)*(y2-y0)-(x2-x0)*(y1-y0); if(fabsf(area) < 1e-6f) return;
    int minx=(int)fmaxf(sc[0],floorf(fminf(x0,fminf(x1,x2)))), maxx=(int)fminf(sc[2],ceilf(fmaxf(x0,fmaxf(x1,x2))));
    int miny=(int)fmaxf(sc[1],floorf(fminf(y0,fminf(y1,y2)))), maxy=(int)fminf(sc[3],ceilf(fmaxf(y0,fmaxf(y1,y2))));
    /* arestas: e0 = v1->v2 (oposta a v0), e1 = v2->v0, e2 = v0->v1 */
    float s = area > 0 ? 1.f : -1.f;
    #define TL(ax,ay,bx,by) ((s*((by)-(ay)) < 0) || ((by)==(ay) && s*((bx)-(ax)) > 0))
    int tl0 = TL(x1,y1,x2,y2), tl1 = TL(x2,y2,x0,y0), tl2 = TL(x0,y0,x1,y1);
    for(int y=miny;y<=maxy;y++) for(int x=minx;x<=maxx;x++){
        float px=x+0.5f, py=y+0.5f;
        float E0=s*((x1-px)*(y2-py)-(x2-px)*(y1-py)), E1=s*((x2-px)*(y0-py)-(x0-px)*(y2-py)), E2=s*((x0-px)*(y1-py)-(x1-px)*(y0-py));
        if(E0<0||E1<0||E2<0) continue;
        if((E0==0 && !tl0) || (E1==0 && !tl1) || (E2==0 && !tl2)) continue;
        float w0=E0*s/area, w1=E1*s/area, w2=1-w0-w1;
        float c[4]; for(int i=0;i<4;i++) c[i] = w0*col[0][i]+w1*col[1][i]+w2*col[2][i];
        if(t){
            float tc[4]; sample(t, w0*uv[0]+w1*uv[2]+w2*uv[4], w0*uv[1]+w1*uv[3]+w2*uv[5], flags&1, flags&2, tc);
            blend(x,y, tc[0]*c[0]/255.f, tc[1]*c[1]/255.f, tc[2]*c[2]/255.f, (tc[3]/128.f)*(c[3]/255.f));
        } else blend(x,y,c[0],c[1],c[2],c[3]/255.f);
    }
}
void be_tri(const float *xy, const unsigned char *rgba){
    float col[3][4]; for(int k=0;k<3;k++) for(int i=0;i<4;i++) col[k][i] = rgba[k*4+i];
    raster(xy, col, NULL, NULL, 0);
}
void be_texquad(int id, const float *xy, const float *uv, const unsigned char *rgba, int flags){
    if(id < 0 || id >= 4096 || !tx[id].used) return;
    float col[3][4]; for(int k=0;k<3;k++) for(int i=0;i<4;i++) col[k][i] = rgba[i];
    float u0=uv[0],v0=uv[1],u1=uv[2],v1=uv[3];
    float a[6] = { xy[0],xy[1], xy[2],xy[3], xy[4],xy[5] }, ua[6] = { u0,v0, u1,v0, u1,v1 };
    float b[6] = { xy[0],xy[1], xy[4],xy[5], xy[6],xy[7] }, ub[6] = { u0,v0, u1,v1, u0,v1 };
    raster(a, col, ua, &tx[id], flags); raster(b, col, ub, &tx[id], flags);
}
/* ---- 3D ---- */
static inline float zint(float z){ if(!(z > 0)) z = 0; if(z > 1) z = 1; return 1.f + floorf((1.f - z) * 65533.f); }
void be_zclear(int x0, int y0, int x1, int y1){
    for(int y=y0;y<=y1;y++) for(int x=x0;x<=x1;x++)
        if(x>=0&&y>=0&&x<W&&y<H&&x>=sc[0]&&x<=sc[2]&&y>=sc[1]&&y<=sc[3]) zb[y][x] = 0;
}
static void raster3d(const float *v, STex *t, int flags){
    float x0=v[0],y0=v[1],x1=v[10],y1=v[11],x2=v[20],y2=v[21];
    float area = (x1-x0)*(y2-y0)-(x2-x0)*(y1-y0); if(fabsf(area) < 1e-6f) return;
    int minx=(int)fmaxf(fmaxf(sc[0],0),floorf(fminf(x0,fminf(x1,x2)))), maxx=(int)fminf(fminf(sc[2],W-1),ceilf(fmaxf(x0,fmaxf(x1,x2))));
    int miny=(int)fmaxf(fmaxf(sc[1],0),floorf(fminf(y0,fminf(y1,y2)))), maxy=(int)fminf(fminf(sc[3],H-1),ceilf(fmaxf(y0,fmaxf(y1,y2))));
    float s = area > 0 ? 1.f : -1.f;
    int tl0 = TL(x1,y1,x2,y2), tl1 = TL(x2,y2,x0,y0), tl2 = TL(x0,y0,x1,y1);
    int bm = (flags >> 4) & 7;
    float zi[3] = { zint(v[2]), zint(v[12]), zint(v[22]) };
    for(int y=miny;y<=maxy;y++) for(int x=minx;x<=maxx;x++){
        float px=x+0.5f, py=y+0.5f;
        float E0=s*((x1-px)*(y2-py)-(x2-px)*(y1-py)), E1=s*((x2-px)*(y0-py)-(x0-px)*(y2-py)), E2=s*((x0-px)*(y1-py)-(x1-px)*(y0-py));
        if(E0<0||E1<0||E2<0) continue;
        if((E0==0 && !tl0) || (E1==0 && !tl1) || (E2==0 && !tl2)) continue;
        float w0=E0*s/area, w1=E1*s/area, w2=1-w0-w1;
        float z = floorf(w0*zi[0]+w1*zi[1]+w2*zi[2]);
        if((flags & 4) && z < zb[y][x]) continue;
        float c[4]; for(int i=0;i<4;i++) c[i] = w0*v[4+i]+w1*v[14+i]+w2*v[24+i];
        float r=c[0], g=c[1], b=c[2], a=c[3]/255.f;
        if(t){
            float q = w0*v[3]+w1*v[13]+w2*v[23];
            float sq = w0*v[8]*v[3]+w1*v[18]*v[13]+w2*v[28]*v[23], tq = w0*v[9]*v[3]+w1*v[19]*v[13]+w2*v[29]*v[23];
            float tc[4]; sample(t, sq/q*t->w, tq/q*t->h, flags&1, flags&2, tc);
            r = tc[0]*c[0]/255.f; g = tc[1]*c[1]/255.f; b = tc[2]*c[2]/255.f; a = (tc[3]/128.f)*(c[3]/255.f);
        }
        if((flags & 128) && a < 0.5f) continue;
        float *d = fb[y][x];
        if(bm == 1){ d[0]=fminf(r,255); d[1]=fminf(g,255); d[2]=fminf(b,255); }
        else if(bm == 2){ d[0]=fminf(255,d[0]+r*a); d[1]=fminf(255,d[1]+g*a); d[2]=fminf(255,d[2]+b*a); }
        else if(bm == 3){ d[0]=fminf(255,d[0]+r); d[1]=fminf(255,d[1]+g); d[2]=fminf(255,d[2]+b); }
        else { if(a > 1) a = 1; if(a > 0){ d[0] += (fminf(r,255)-d[0])*a; d[1] += (fminf(g,255)-d[1])*a; d[2] += (fminf(b,255)-d[2])*a; } }
        if(flags & 8) zb[y][x] = z;
    }
}
void be_tris3d(const float *v, int n, int id, int flags){
    STex *t = (id >= 0 && id < 4096 && tx[id].used) ? &tx[id] : NULL;
    for(int i=0;i<n;i++) raster3d(v + i*30, t, flags);
}
int be_tex_new(int w, int h, int stride, void *pixels){
    for(int i=0;i<4096;i++) if(!tx[i].used){ tx[i].used=1; tx[i].b16=0; tx[i].w=w; tx[i].h=h; tx[i].stride=stride; tx[i].px=(unsigned char*)pixels; return i; }
    return -1;
}
int be_tex_new16(int w, int h, int stride, void *pixels){ int id = be_tex_new(w, h, stride, pixels); if(id >= 0) tx[id].b16 = 1; return id; }
void be_tex_free(int id){ if(id>=0 && id<4096) tx[id].used = 0; }

static int want(int f){
    const char *s = getenv("SAVE"); if(!s) return 0;
    char buf[1024]; strncpy(buf, s, 1023); buf[1023] = 0;
    for(char *p = strtok(buf, ","); p; p = strtok(NULL, ",")) if(atoi(p) == f) return 1;
    return 0;
}
void be_end(void){
    if(want(frame)){
        char n[512]; snprintf(n, sizeof(n), "%s/f%04d.ppm", getenv("OUT") ? getenv("OUT") : ".", frame);
        FILE *f = fopen(n, "wb");
        if(f){ fprintf(f, "P6 %d %d 255\n", W, H);
            for(int y=0;y<H;y++) for(int x=0;x<W;x++){ unsigned char c[3] = {(unsigned char)fb[y][x][0],(unsigned char)fb[y][x][1],(unsigned char)fb[y][x][2]}; fwrite(c,1,3,f); }
            fclose(f); }
    }
    frame++; vbl += fps_div;
    au_frame();
    int maxf = getenv("MAXF") ? atoi(getenv("MAXF")) : 120;
    if(frame > maxf){ fprintf(stderr, "[sim] %d quadros\n", frame); exit(0); }
}

int be_pad(int port, int *b, int *lx, int *ly, int *rx, int *ry){
    *b = 0; *lx = *ly = *rx = *ry = 128;
    if(port != 0) return 0;
    const char *fn = getenv("PADS"); if(!fn) return 1;
    FILE *f = fopen(fn, "r"); if(!f) return 1;
    int s, e, bb, a1, a2, a3, a4;
    while(fscanf(f, "%d %d %x %d %d %d %d", &s, &e, &bb, &a1, &a2, &a3, &a4) == 7)
        if(frame >= s && frame <= e){ *b |= bb; if(a1!=128)*lx=a1; if(a2!=128)*ly=a2; if(a3!=128)*rx=a3; if(a4!=128)*ry=a4; }
    fclose(f);
    return 1;
}

unsigned char *be_load_pak(size_t *size, int argc, char **argv){
    const char *fn = argc > 1 ? argv[1] : "GAME.PAK";
    FILE *f = fopen(fn, "rb"); if(!f) return NULL;
    fseek(f, 0, SEEK_END); long n = ftell(f); fseek(f, 0, SEEK_SET);
    unsigned char *p = (unsigned char*)aligned_alloc(128, (n + 127) & ~127);
    if(fread(p, 1, n, f) != (size_t)n){ fclose(f); return NULL; }
    fclose(f); *size = n; return p;
}
int be_save(const char *k, const char *d, size_t len){
    char n[512]; snprintf(n, sizeof(n), "/tmp/h2p_save_%s.json", k);
    FILE *f = fopen(n, "wb"); if(!f) return 0; fwrite(d,1,len,f); fclose(f); return 1;
}
char *be_load(const char *k, size_t *len){
    char n[512]; snprintf(n, sizeof(n), "/tmp/h2p_save_%s.json", k);
    FILE *f = fopen(n, "rb"); if(!f) return NULL;
    fseek(f,0,SEEK_END); long s = ftell(f); fseek(f,0,SEEK_SET);
    char *p = (char*)malloc(s+1); fread(p,1,s,f); fclose(f); p[s]=0; *len = s; return p;
}
