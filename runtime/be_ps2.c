/* be_ps2.c - backend do PlayStation 2 (gsKit + libpad + libcdvd) */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <malloc.h>
#include <kernel.h>
#include <sifrpc.h>
#include <loadfile.h>
#include <libpad.h>
#include <libcdvd.h>
#include <sys/stat.h>
#include <gsKit.h>
#include <gsInline.h>
#include <dmaKit.h>
#include "backend.h"

static GSGLOBAL *gs;
#define BLEND_NORMAL GS_SETREG_ALPHA(0, 1, 0, 1, 0)
static int skip_draw = 0;

/* ---------------- video ---------------- */
static int video_on = 0, zbuf_on = 0;
/* inicializa o GS. zbuf = 1 aloca o Z-buffer (16 bits) usado pelo WebGL */
void be_video(int zbuf){
    if(video_on) return;
    video_on = 1; zbuf_on = zbuf ? 1 : 0;
    gs = gsKit_init_global();
    gs->Mode = GS_MODE_NTSC;
    gs->Interlace = GS_INTERLACED;
    gs->Field = GS_FIELD;
    gs->Width = 640;
    gs->Height = 448;
    gs->PSM = GS_PSM_CT32;
    gs->PSMZ = GS_PSMZ_16S;
    gs->ZBuffering = zbuf_on ? GS_SETTING_ON : GS_SETTING_OFF;
    gs->DoubleBuffering = GS_SETTING_ON;
    gs->PrimAlphaEnable = GS_SETTING_ON;
    gs->Dithering = GS_SETTING_OFF;
    dmaKit_init(D_CTRL_RELE_OFF, D_CTRL_MFD_OFF, D_CTRL_STS_UNSPEC, D_CTRL_STD_OFF, D_CTRL_RCYC_8, 1 << DMA_CHANNEL_GIF);
    dmaKit_chan_init(DMA_CHANNEL_GIF);
    gsKit_init_screen(gs);
    gsKit_TexManager_init(gs);
    gsKit_mode_switch(gs, GS_ONESHOT);
    gsKit_set_test(gs, GS_ZTEST_OFF);
    gsKit_set_test(gs, GS_ATEST_OFF);
    gsKit_set_primalpha(gs, BLEND_NORMAL, 0);
    gsKit_set_clamp(gs, GS_CMODE_CLAMP);
}
void be_init(int *w, int *h){
    SifInitRpc(0);
    *w = 640; *h = 448;

    /* controles */
    SifLoadModule("rom0:SIO2MAN", 0, NULL);
    SifLoadModule("rom0:PADMAN", 0, NULL);
    SifLoadModule("rom0:MCMAN", 0, NULL);
    SifLoadModule("rom0:MCSERV", 0, NULL);
    padInit(0);
}

void be_begin(int r, int g, int b){
    if(!video_on) be_video(0);
    gsKit_set_primalpha(gs, BLEND_NORMAL, 0);
    gsKit_set_scissor(gs, GS_SCISSOR_RESET);
    skip_draw = 0;
    gsKit_clear(gs, GS_SETREG_RGBAQ(r, g, b, 0x80, 0x00));
    gsKit_set_primalpha(gs, BLEND_NORMAL, 0);
}
void be_end(void){
    gsKit_queue_exec(gs);
    gsKit_sync_flip(gs);
    gsKit_TexManager_nextFrame(gs);
}
void be_scissor(int x0, int y0, int x1, int y1){
    if(x1 < x0 || y1 < y0){ skip_draw = 1; return; }
    skip_draw = 0;
    if(x0 < 0) x0 = 0;
    if(y0 < 0) y0 = 0;
    if(x1 > 639) x1 = 639;
    if(y1 > 447) y1 = 447;
    if(x1 < x0 || y1 < y0){ skip_draw = 1; return; }
    gsKit_set_scissor(gs, GS_SETREG_SCISSOR(x0, x1, y0, y1));
}
static inline int bad(float v){ return !(v > -1500.0f && v < 2100.0f); }
static inline u64 col(const unsigned char *c){ return GS_SETREG_RGBAQ(c[0], c[1], c[2], (c[3] + 1) >> 1, 0x00); }
void be_tri(const float *xy, const unsigned char *c){
    if(skip_draw) return;
    if(bad(xy[0])||bad(xy[1])||bad(xy[2])||bad(xy[3])||bad(xy[4])||bad(xy[5])) return;
    gsKit_prim_triangle_gouraud_3d(gs, xy[0], xy[1], 0, xy[2], xy[3], 0, xy[4], xy[5], 0, col(c), col(c+4), col(c+8));
}

/* ---------------- texturas ---------------- */
typedef struct { GSTEXTURE t; int used, w, h; } PTex;
#define MAXT 4096
static PTex tex[MAXT];
int be_tex_new(int w, int h, int stride, void *pixels){
    for(int i=0;i<MAXT;i++) if(!tex[i].used){
        memset(&tex[i], 0, sizeof(PTex));
        tex[i].used = 1; tex[i].w = w; tex[i].h = h;
        tex[i].t.Width = stride; tex[i].t.Height = h;
        tex[i].t.PSM = GS_PSM_CT32;
        tex[i].t.Mem = (u32*)pixels;
        tex[i].t.Filter = GS_FILTER_NEAREST;
        tex[i].t.Vram = 0;
        return i;
    }
    return -1;
}
void be_tex_free(int id){
    if(id < 0 || id >= MAXT || !tex[id].used) return;
    gsKit_TexManager_free(gs, &tex[id].t);
    tex[id].used = 0;
}
static void clamp_region(int w, int h){
    u64 *p = gsKit_heap_alloc(gs, 1, 16, GIF_AD);
    p[0] = GIF_TAG_AD(1);
    p[1] = GIF_AD;
    p[2] = GS_SETREG_CLAMP(2, 2, 0, w - 1, 0, h - 1);   /* REGION_CLAMP: nunca le fora da imagem */
    p[3] = GS_CLAMP_1 + gs->PrimContext;
}
void be_texquad(int id, const float *xy, const float *uv, const unsigned char *rgba, int flags){
    if(skip_draw || id < 0 || id >= MAXT || !tex[id].used) return;
    for(int i=0;i<8;i++) if(bad(xy[i])) return;
    PTex *t = &tex[id];
    t->t.Filter = (flags & 1) ? GS_FILTER_LINEAR : GS_FILTER_NEAREST;
    gsKit_TexManager_bind(gs, &t->t);
    clamp_region(t->w, t->h);
    u64 c = GS_SETREG_RGBAQ((rgba[0] + 1) >> 1, (rgba[1] + 1) >> 1, (rgba[2] + 1) >> 1, (rgba[3] + 1) >> 1, 0x00);
    /* gsKit quad: ordem em "Z" (TL, TR, BL, BR) */
    gsKit_prim_quad_texture_3d(gs, &t->t,
        xy[0], xy[1], 0, uv[0], uv[1],
        xy[2], xy[3], 0, uv[2], uv[1],
        xy[6], xy[7], 0, uv[0], uv[3],
        xy[4], xy[5], 0, uv[2], uv[3], c);
}

/* ---------------- 3D (WebGL) ---------------- */
static void gs_reg(u64 val, u64 reg){
    u64 *p = gsKit_heap_alloc(gs, 1, 16, GIF_AD);
    p[0] = GIF_TAG_AD(1);
    p[1] = GIF_AD;
    p[2] = val;
    p[3] = reg + gs->PrimContext;
}
static void set_test3d(int ztest, int atest){
    /* ZTE sempre 1 (bug de revisao do GS); ZTST 1 = sempre, 2 = maior-ou-igual. ATST 5 = maior-ou-igual a AREF */
    gs_reg(GS_SETREG_TEST(atest ? 1 : 0, 5, 0x40, 0, 0, 0, 1, (ztest && zbuf_on) ? 2 : 1), GS_TEST_1);
}
static void set_zmask(int mask){
    if(!zbuf_on) return;
    gs_reg(GS_SETREG_ZBUF(gs->ZBuffer / 8192, gs->PSMZ & 0xF, mask ? 1 : 0), GS_ZBUF_1);
}
static u64 blend_of(int bm){
    switch(bm){
    case 1: return GS_SETREG_ALPHA(0, 2, 2, 2, 0x80);   /* opaco: Cs */
    case 2: return GS_SETREG_ALPHA(0, 2, 0, 1, 0);      /* aditivo: Cs*As + Cd */
    case 3: return GS_SETREG_ALPHA(0, 2, 2, 1, 0x80);   /* aditivo: Cs + Cd */
    default: return BLEND_NORMAL;
    }
}
static inline u32 zint(float z){
    if(!(z > 0.0f)) z = 0.0f; if(z > 1.0f) z = 1.0f;
    return 1u + (u32)((1.0f - z) * 65533.0f);           /* perto = maior (teste GEQUAL) */
}
static inline int pow2ceil(int v){ int p = 1; while(p < v) p <<= 1; return p; }
#define T3D_CHUNK 96
static GSPRIMSTQPOINT stq_buf[T3D_CHUNK] __attribute__((aligned(16)));
static GSPRIMPOINT pt_buf[T3D_CHUNK] __attribute__((aligned(16)));
void be_zclear(int x0, int y0, int x1, int y1){
    if(!zbuf_on || skip_draw) return;
    if(x0 < 0) x0 = 0; if(y0 < 0) y0 = 0; if(x1 > 639) x1 = 639; if(y1 > 447) y1 = 447;
    if(x1 < x0 || y1 < y0) return;
    /* sprite com alpha 0 e z 0: a cor fica igual (blend normal) e o z volta ao fundo */
    set_test3d(0, 0);
    gsKit_set_primalpha(gs, BLEND_NORMAL, 0);
    gsKit_prim_sprite(gs, x0, y0, x1 + 1, y1 + 1, 0, GS_SETREG_RGBAQ(0, 0, 0, 0, 0));
}
void be_tris3d(const float *v, int n, int id, int flags){
    if(skip_draw || n <= 0) return;
    PTex *t = (id >= 0 && id < MAXT && tex[id].used) ? &tex[id] : NULL;
    set_test3d(flags & 4, flags & 128);
    set_zmask(!(flags & 8));
    gsKit_set_primalpha(gs, blend_of((flags >> 4) & 7), 0);
    int nv = n * 3;
    if(t){
        t->t.Filter = (flags & 1) ? GS_FILTER_LINEAR : GS_FILTER_NEAREST;
        gsKit_TexManager_bind(gs, &t->t);
        if(flags & 2) gs_reg(GS_SETREG_CLAMP(0, 0, 0, 0, 0, 0), GS_CLAMP_1);
        else gs_reg(GS_SETREG_CLAMP(2, 2, 0, t->w - 1, 0, t->h - 1), GS_CLAMP_1);
        float fs = (float)t->w / (float)pow2ceil(t->t.Width), ft = (float)t->h / (float)pow2ceil(t->t.Height);
        for(int base = 0; base < nv; base += T3D_CHUNK){
            int cnt = nv - base; if(cnt > T3D_CHUNK) cnt = T3D_CHUNK;
            int bad_tri = 0;
            for(int k=0;k<cnt;k++){
                const float *s = v + (base + k) * 10;
                if(bad(s[0]) || bad(s[1])) bad_tri = 1;
                float q = s[3];
                int r = (int)s[4], g = (int)s[5], b = (int)s[6], a = (int)s[7];
                stq_buf[k].rgbaq = color_to_RGBAQ((r + 1) >> 1, (g + 1) >> 1, (b + 1) >> 1, (a + 1) >> 1, q);
                stq_buf[k].stq = vertex_to_STQ(s[8] * fs * q, s[9] * ft * q);
                stq_buf[k].xyz2 = vertex_to_XYZ2(gs, s[0], s[1], zint(s[2]));
            }
            if(!bad_tri) gsKit_prim_list_triangle_goraud_texture_stq_3d(gs, &t->t, cnt, stq_buf);
        }
    } else {
        for(int base = 0; base < nv; base += T3D_CHUNK){
            int cnt = nv - base; if(cnt > T3D_CHUNK) cnt = T3D_CHUNK;
            int bad_tri = 0;
            for(int k=0;k<cnt;k++){
                const float *s = v + (base + k) * 10;
                if(bad(s[0]) || bad(s[1])) bad_tri = 1;
                pt_buf[k].rgbaq = color_to_RGBAQ((u8)s[4], (u8)s[5], (u8)s[6], ((int)s[7] + 1) >> 1, 0.0f);
                pt_buf[k].xyz2 = vertex_to_XYZ2(gs, s[0], s[1], zint(s[2]));
            }
            if(!bad_tri) gsKit_prim_list_triangle_gouraud_3d(gs, cnt, pt_buf);
        }
    }
    /* volta ao estado 2D */
    set_test3d(0, 0);
    set_zmask(0);
    gsKit_set_primalpha(gs, BLEND_NORMAL, 0);
}

/* ---------------- controle ---------------- */
static char padBuf[2][256] __attribute__((aligned(64)));
static int padOpen[2] = {0, 0}, padAnalogTried[2] = {0, 0};
int be_pad(int port, int *b, int *lx, int *ly, int *rx, int *ry){
    *b = 0; *lx = *ly = *rx = *ry = 128;
    if(port > 1) return 0;
    if(!padOpen[port]){ if(padPortOpen(port, 0, padBuf[port]) == 0) return 0; padOpen[port] = 1; }
    int st = padGetState(port, 0);
    if(st != PAD_STATE_STABLE && st != PAD_STATE_FINDCTP1) return 0;
    if(!padAnalogTried[port] && st == PAD_STATE_STABLE){
        padAnalogTried[port] = 1;
        if(padInfoMode(port, 0, PAD_MODETABLE, -1) > 1) padSetMainMode(port, 0, PAD_MMODE_DUALSHOCK, PAD_MMODE_LOCK);
    }
    struct padButtonStatus s;
    if(padRead(port, 0, &s) == 0) return 1;
    *b = (s.btns ^ 0xffff) & 0xffff;
    if(padInfoMode(port, 0, PAD_MODECURID, 0) == PAD_TYPE_DUALSHOCK){
        *lx = s.ljoy_h; *ly = s.ljoy_v; *rx = s.rjoy_h; *ry = s.rjoy_v;
    }
    return 1;
}

/* relogio de alta resolucao: registrador COUNT do EE (294.912 MHz, da a volta a cada ~14,5 s) */
static unsigned long long clk_total = 0; static unsigned int clk_last = 0; static int clk_init = 0;
double be_now_ms(void){
    unsigned int c; __asm__ volatile("mfc0 %0, $9" : "=r"(c));
    if(!clk_init){ clk_init = 1; clk_last = c; }
    clk_total += (unsigned int)(c - clk_last); clk_last = c;
    return (double)(clk_total / 294912ULL) + (double)(clk_total % 294912ULL) / 294912.0;
}
void be_log(const char *s){ printf("%s", s); }

/* ---------------- GAME.PAK ---------------- */
static unsigned char *read_cd(size_t *size){
    sceCdInit(SCECdINoD);
    sceCdDiskReady(0);
    sceCdlFILE f;
    if(!sceCdSearchFile(&f, "\\GAME.PAK;1")) return NULL;
    size_t n = f.size, secs = (n + 2047) / 2048;
    unsigned char *p = (unsigned char*)memalign(128, secs * 2048);
    if(!p) return NULL;
    sceCdRMode mode; mode.trycount = 0; mode.spindlctrl = SCECdSpinNom; mode.datapattern = SCECdSecS2048;
    size_t done = 0;
    while(done < secs){
        size_t c = secs - done; if(c > 256) c = 256;
        int ok = 0;
        for(int tries = 0; tries < 5 && !ok; tries++){
            if(sceCdRead(f.lsn + done, c, p + done * 2048, &mode)){ sceCdSync(0); ok = sceCdGetError() == SCECdErNO; }
        }
        if(!ok){ free(p); return NULL; }
        done += c;
    }
    *size = n;
    return p;
}
static unsigned char *read_file(const char *fn, size_t *size){
    FILE *f = fopen(fn, "rb"); if(!f) return NULL;
    fseek(f, 0, SEEK_END); long n = ftell(f); fseek(f, 0, SEEK_SET);
    if(n <= 0){ fclose(f); return NULL; }
    unsigned char *p = (unsigned char*)memalign(128, (n + 127) & ~127);
    if(!p || fread(p, 1, n, f) != (size_t)n){ fclose(f); free(p); return NULL; }
    fclose(f); *size = n; return p;
}
unsigned char *be_load_pak(size_t *size, int argc, char **argv){
    unsigned char *p = NULL;
    const char *self = argc > 0 && argv[0] ? argv[0] : "";
    if(strncmp(self, "cdrom", 5) == 0 || !*self){ p = read_cd(size); if(p) return p; }
    /* rodando de outro lugar (USB/HD/host): GAME.PAK na mesma pasta do ELF */
    char path[512];
    strncpy(path, self, sizeof(path) - 16); path[sizeof(path) - 16] = 0;
    char *slash = strrchr(path, '/'); char *bs = strrchr(path, '\\'); char *colon = strrchr(path, ':');
    if(bs > slash) slash = bs;
    if(!slash) slash = colon;
    if(slash){ strcpy(slash + 1, "GAME.PAK"); p = read_file(path, size); if(p) return p; }
    p = read_file("cdrom0:\\GAME.PAK;1", size); if(p) return p;
    return read_cd(size);
}

/* ---------------- cartao de memoria ---------------- */
static void mc_path(char *out, size_t n, const char *key){
    snprintf(out, n, "mc0:/HTML2PS2/%.24s.JSN", key);
}
int be_save(const char *key, const char *data, size_t len){
    char p[128];
    mkdir("mc0:/HTML2PS2", 0777);
    mc_path(p, sizeof(p), key);
    FILE *f = fopen(p, "wb"); if(!f) return 0;
    size_t w = fwrite(data, 1, len, f); fclose(f);
    return w == len;
}
char *be_load(const char *key, size_t *len){
    char p[128]; mc_path(p, sizeof(p), key);
    FILE *f = fopen(p, "rb"); if(!f) return NULL;
    fseek(f, 0, SEEK_END); long n = ftell(f); fseek(f, 0, SEEK_SET);
    if(n < 0 || n > 4 * 1024 * 1024){ fclose(f); return NULL; }
    char *d = (char*)malloc(n + 1); if(!d){ fclose(f); return NULL; }
    if(fread(d, 1, n, f) != (size_t)n){ fclose(f); free(d); return NULL; }
    fclose(f); d[n] = 0; *len = n; return d;
}
