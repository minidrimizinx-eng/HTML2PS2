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
#include <debug.h>
#include <ee_debug.h>
#include <audsrv.h>
#include <sbv_patches.h>
#include "audsrv_irx.h"
#include "backend.h"

static GSGLOBAL *gs;
#define BLEND_NORMAL GS_SETREG_ALPHA(0, 1, 0, 1, 0)
static int skip_draw = 0;

/* ---------------- diagnostico: tela de texto, log, travamentos ---------------- */
extern void *_gp;
static volatile int video_on = 0, text_on = 0, screen_locked = 0;
static int zbuf_on = 0, want_z = 0;
#define LOGN 24
#define LOGW 100
static char logr[LOGN][LOGW]; static int logw = 0, logn = 0;
static char curline[LOGW]; static int curlen = 0;
static const char *volatile stage = "inicio";
static volatile unsigned int wd_frames = 0; static volatile int wd_pause = 0;
void be_stage(const char *s){ stage = s; }
void be_busy(int on){ wd_pause = on; }
void be_log(const char *s){
    printf("%s", s);
    for(const char *p = s; *p; p++){
        if(*p == '\n'){ curline[curlen] = 0; memcpy(logr[logw], curline, curlen + 1); logw = (logw + 1) % LOGN; if(logn < LOGN) logn++; curlen = 0; }
        else if(curlen < LOGW - 4) curline[curlen++] = (*p >= 32 && *p < 127) ? *p : (*p == '\t' ? ' ' : '?');
    }
    if(text_on && !video_on && !screen_locked){   /* tela de inicializacao: mostra as mensagens */
        char b[LOGW]; int n = 0;
        for(const char *p = s; *p && n < LOGW - 2; p++) b[n++] = (*p == '\n' || (*p >= 32 && *p < 127)) ? *p : '?';
        b[n] = 0; scr_printf("%s", b);
    }
}
static void text_screen(u32 bg, const char *title){
    init_scr(); scr_setbgcolor(bg); scr_clear(); scr_setfontcolor(0xffffff);
    scr_printf("\n\n  %s\n\n", title);
}
static void print_log_tail(int max){
    int n = logn < max ? logn : max;
    for(int i = n; i > 0; i--){ int k = (logw - i + LOGN * 2) % LOGN; scr_printf("  %.74s\n", logr[k]); }
    if(curlen){ curline[curlen] = 0; scr_printf("  %.74s\n", curline); }
}
void be_fatal(const char *msg){
    printf("%s\n", msg);
    video_on = 0; text_on = 1; screen_locked = 1;
    text_screen(0x000060, "HTML2PS2 - erro fatal");
    scr_printf("  %.300s\n\n  Ultimas mensagens:\n", msg);
    print_log_tail(16);
    for(;;) SleepThread();
}
/* excecao da CPU (ponteiro invalido, instrucao invalida...): mostra onde foi em vez de tela preta */
static volatile u32 cr_code, cr_epc, cr_bad, cr_ra, cr_sp; static volatile int crashing = 0;
static u128 cr_stack[32768 / 16] __attribute__((aligned(128)));
static void crash_screen(void){
    static const char *nm[14] = {"interrupcao", "TLB mod", "endereco invalido (leitura)", "endereco invalido (escrita)",
        "endereco desalinhado (leitura)", "endereco desalinhado (escrita)", "erro de barramento (instrucao)", "erro de barramento (dados)",
        "syscall", "break", "instrucao invalida", "coprocessador indisponivel", "overflow", "trap"};
    video_on = 0; text_on = 1; screen_locked = 1;
    text_screen(0x400000, "HTML2PS2 - o jogo travou (excecao da CPU)");
    scr_printf("  %s (codigo %d)\n  EPC %08X   endereco %08X\n  RA  %08X   SP %08X\n  etapa: %.60s\n\n  Ultimas mensagens:\n",
        cr_code < 14 ? nm[cr_code] : "?", (int)cr_code, (unsigned)cr_epc, (unsigned)cr_bad, (unsigned)cr_ra, (unsigned)cr_sp, stage ? stage : "?");
    print_log_tail(14);
    scr_printf("\n  Tire uma foto desta tela e envie junto com o jogo.\n");
    for(;;) SleepThread();
}
static int crash_handler(EE_RegFrame *f){
    if(!crashing){
        crashing = 1;
        cr_code = (f->cause >> 2) & 31; cr_epc = f->epc; cr_bad = f->badvaddr; cr_ra = f->ra[0]; cr_sp = f->sp[0];
    }
    /* volta da excecao direto para crash_screen, com uma pilha nova */
    f->epc = (u32)crash_screen;
    f->sp[0] = (u32)&cr_stack[32768 / 16 - 4]; f->sp[1] = 0; f->sp[2] = 0; f->sp[3] = 0;
    return 0;
}
/* watchdog: se nenhum quadro for desenhado por 20 s, mostra o aviso (em vez de congelar) */
static volatile int wd_tid = -1, wd_stall = 0; static volatile unsigned int wd_last = 0;
static unsigned char wd_stack[16384] __attribute__((aligned(16)));
static volatile int au_tid = -1;
static volatile unsigned int vbl_count = 0;
static s32 wd_vblank(s32 cause){
    (void)cause;
    vbl_count++;
    if(au_tid >= 0) iWakeupThread(au_tid);
    if(video_on && !text_on && !wd_pause && !crashing){
        if(wd_frames != wd_last){ wd_last = wd_frames; wd_stall = 0; }
        else if(++wd_stall == 60 * 20 && wd_tid >= 0) iWakeupThread(wd_tid);
    } else wd_stall = 0;
    ExitHandler();
    return 0;
}
static void wd_thread(void *arg){
    (void)arg;
    SleepThread();
    video_on = 0; text_on = 1; screen_locked = 1;
    text_screen(0x004040, "HTML2PS2 - o jogo parou de responder");
    scr_printf("  Nenhum quadro desenhado nos ultimos 20 segundos.\n  (laco infinito no JavaScript ou trabalho pesado demais)\n  etapa: %.60s\n\n  Ultimas mensagens:\n", stage ? stage : "?");
    print_log_tail(14);
    for(;;) SleepThread();
}
static void diag_install(void){
    ee_dbg_install(1);
    for(int i = 1; i <= 13; i++) if(i != 8 && i != 9) ee_dbg_set_level1_handler(i, crash_handler);
    /* o watchdog precisa de prioridade maior (numero menor) que a thread principal */
    ee_thread_status_t st; int me = GetThreadId(), pr = 64;
    if(ReferThreadStatus(me, &st) >= 0) pr = st.current_priority;
    if(pr < 2){ ChangeThreadPriority(me, 2); pr = 2; }
    ee_thread_t t; memset(&t, 0, sizeof(t));
    t.func = (void*)wd_thread; t.stack = wd_stack; t.stack_size = sizeof(wd_stack);
    t.gp_reg = &_gp; t.initial_priority = pr - 1;
    int id = CreateThread(&t);
    if(id >= 0){ StartThread(id, NULL); wd_tid = id; AddIntcHandler(INTC_VBLANK_S, wd_vblank, -1); EnableIntc(INTC_VBLANK_S); }
}

/* ---------------- video ---------------- */
/* zbuf = 1 reserva o Z-buffer (16 bits) usado pelo WebGL. O GS so e ligado no primeiro quadro:
   ate la a tela de texto mostra o progresso da inicializacao */
void be_video(int zbuf){ want_z = zbuf ? 1 : 0; }
static void video_start(void){
    if(video_on) return;
    text_on = 0;
    video_on = 1; zbuf_on = want_z;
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
    text_on = 1;
    init_scr(); scr_setbgcolor(0x201008); scr_clear();
    scr_printf("\n\n  HTML2PS2 " H2P_VERSION "\n\n");
    diag_install();
    *w = 640; *h = 448;

    /* controles */
    SifLoadModule("rom0:SIO2MAN", 0, NULL);
    SifLoadModule("rom0:PADMAN", 0, NULL);
    SifLoadModule("rom0:MCMAN", 0, NULL);
    SifLoadModule("rom0:MCSERV", 0, NULL);
    padInit(0);
}

static void set_test3d(int ztest, int atest);
static void set_zmask(int mask);
void be_begin(int r, int g, int b){
    if(!video_on) video_start();
    gsKit_set_primalpha(gs, BLEND_NORMAL, 0);
    gsKit_set_scissor(gs, GS_SCISSOR_RESET);
    skip_draw = 0;
    gsKit_clear(gs, GS_SETREG_RGBAQ(r, g, b, 0x80, 0x00));
    gsKit_set_primalpha(gs, BLEND_NORMAL, 0);
    {   /* texturas 16 bits: bit A = 0 -> transparente, 1 -> opaca */
        u64 *p = gsKit_heap_alloc(gs, 1, 16, GIF_AD);
        p[0] = GIF_TAG_AD(1); p[1] = GIF_AD;
        p[2] = GS_SETREG_TEXA(0x00, 0, 0x80); p[3] = GS_TEXA;
    }
    if(zbuf_on){
        /* com Z-buffer ligado: Z volta ao fundo todo quadro e o 2D desenha sem teste de Z.
           (sem isto, jogos WebGL 2D que nunca limpam o depth ficavam com a tela preta) */
        be_zclear(0, 0, 639, 447);
        set_test3d(0, 0);
        set_zmask(0);
    }
}
static int fps_div = 1;
static unsigned int last_flip = 0;
void be_set_fps(int fps){ fps_div = fps >= 55 ? 1 : fps >= 28 ? 2 : 3; }
void be_end(void){
    gsKit_queue_exec(gs);
    /* fps fixo: so espera o que falta para completar fps_div quadros de video desde a ultima troca.
       Se o quadro ja passou do tempo, troca no proximo vblank (nao perde mais um quadro inteiro). */
    if(fps_div > 1 && wd_tid >= 0){
        while((int)(vbl_count - last_flip) < fps_div - 1) gsKit_vsync_wait();
    }
    gsKit_sync_flip(gs);
    last_flip = vbl_count;
    wd_frames++;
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
int be_tex_new16(int w, int h, int stride, void *pixels){
    int id = be_tex_new(w, h, stride, pixels);
    if(id >= 0) tex[id].t.PSM = GS_PSM_CT16;
    return id;
}
void be_tex_free(int id){
    if(id < 0 || id >= MAXT || !tex[id].used) return;
    if(gs) gsKit_TexManager_free(gs, &tex[id].t);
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

/* ---------------- audio (audsrv) ---------------- */
static int au_sema = -1, au_under = 0, au_ring = 0, au_target = 0;
static void (*au_fn)(short *, int) = NULL;
static short au_buf[2 * 2048] __attribute__((aligned(64)));
static unsigned char au_stack[16384] __attribute__((aligned(16)));
static void au_thread(void *arg){
    (void)arg;
    for(;;){
        SleepThread();
        if(!au_fn) continue;
        int avail = audsrv_available();
        if(avail <= 0) continue;
        int queued = au_ring - avail;
        if(queued < 64) au_under++;
        int bytes = au_target - queued;
        if(bytes > avail) bytes = avail;
        if(bytes > (int)sizeof(au_buf)) bytes = sizeof(au_buf);
        bytes &= ~3;
        if(bytes < 64) continue;
        WaitSema(au_sema);
        au_fn(au_buf, bytes / 4);
        SignalSema(au_sema);
        audsrv_play_audio((const char*)au_buf, bytes);
    }
}
static char au_err[96] = "";
const char *be_audio_error(void){ return au_err; }
int be_audio_start(int rate, void (*render)(short *out, int frames)){
    int ret = 0;
    if(au_tid >= 0){ au_fn = render; return 1; }
    static int tried = 0;
    if(tried) return 0;
    tried = 1;
    sbv_patch_enable_lmb();               /* LoadModuleBuffer: a LOADFILE da ROM nao tem */
    int id = SifLoadModule("rom0:LIBSD", 0, NULL);
    if(id < 0){
        id = SifExecModuleBuffer((void*)freesd_irx, sizeof(freesd_irx), 0, NULL, &ret);
        if(id < 0 || ret == 1){ snprintf(au_err, sizeof au_err, "LIBSD/freesd nao carregou (%d)", id); be_log("audio: "); be_log(au_err); be_log("\n"); return 0; }
    }
    id = SifExecModuleBuffer((void*)audsrv_irx, sizeof(audsrv_irx), 0, NULL, &ret);
    if(id < 0 || ret == 1){ snprintf(au_err, sizeof au_err, "audsrv.irx nao carregou (%d, %d)", id, ret); be_log("audio: "); be_log(au_err); be_log("\n"); return 0; }
    int e = audsrv_init();
    if(e != 0){ snprintf(au_err, sizeof au_err, "audsrv_init falhou (%d)", e); be_log("audio: "); be_log(au_err); be_log("\n"); return 0; }
    struct audsrv_fmt_t f; f.freq = rate; f.bits = 16; f.channels = 2;
    if(audsrv_set_format(&f) != 0){ snprintf(au_err, sizeof au_err, "formato %d Hz nao suportado", rate); be_log("audio: formato nao suportado\n"); return 0; }
    audsrv_set_volume(MAX_VOLUME);
    int feed = ((512 * rate) / 48000) * 4;
    au_ring = feed * 10;
    au_target = (rate * 4) * 70 / 1000;          /* ~70 ms na fila */
    if(au_target > au_ring - feed) au_target = au_ring - feed;
    ee_sema_t sm; memset(&sm, 0, sizeof sm); sm.init_count = 1; sm.max_count = 1;
    au_sema = CreateSema(&sm);
    if(au_sema < 0) return 0;
    au_fn = render;
    ee_thread_status_t st; int pr = 64;
    if(ReferThreadStatus(GetThreadId(), &st) >= 0) pr = st.current_priority;
    ee_thread_t t; memset(&t, 0, sizeof(t));
    t.func = (void*)au_thread; t.stack = au_stack; t.stack_size = sizeof(au_stack);
    t.gp_reg = &_gp; t.initial_priority = pr - 1;
    int tid = CreateThread(&t);
    if(tid < 0) return 0;
    StartThread(tid, NULL);
    au_tid = tid;
    return 1;
}
void be_audio_lock(void){ if(au_sema >= 0) WaitSema(au_sema); }
void be_audio_unlock(void){ if(au_sema >= 0) SignalSema(au_sema); }
int be_audio_underruns(void){ return au_under; }
