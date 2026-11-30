/*
 * PS2 RPG - Primeira pessoa estilo DOOM (sprites 2D num mundo 3D)
 * PlayStation 2 (ps2sdk + gsKit)
 *
 *  - Duas maos em 1a pessoa (sprites), soco esquerdo/direito
 *  - Andar, correr, girar e olhar (analogico ou digital)
 *  - Mundo plano "infinito": chao texturizado com perspectiva correta (STQ)
 *  - Ceu azul com nuvens e montanhas ao longe (gira com a camera)
 *  - Pedras como sprites billboard, geradas proceduralmente por regiao
 *    (o mundo nao tem fim), com colisao; socos fazem a pedra tremer e soltar poeira
 *  - Todas as texturas sao geradas em codigo (nenhum arquivo externo)
 *
 * CONTROLES (DualShock 2 / PCSX2):
 *   Analogico esquerdo / D-pad cima-baixo : andar
 *   Analogico esquerdo X / L1 R1          : andar de lado
 *   Analogico direito / D-pad esq-dir     : girar / olhar
 *   X ou R2                               : soco direito
 *   QUADRADO ou L2                        : soco esquerdo
 *   TRIANGULO (segurar)                   : correr
 *   CIRCULO                               : centralizar olhar
 */

#include <kernel.h>
#include <sifrpc.h>
#include <loadfile.h>
#include <libpad.h>
#include <malloc.h>
#include <math.h>
#include <string.h>

#include <gsKit.h>
#include <gsInline.h>
#include <dmaKit.h>

/*---------------------------------------------------------------*/
#define PI      3.14159265f
#define TWO_PI  6.28318531f
#define FOV_V   1.05f           /* campo de visao vertical (rad) */
#define NEAR_Z  0.25f
#define VIEW_R  150.0f          /* raio de desenho */
#define FOG_S   60.0f           /* inicio da neblina */
#define FOG_E   146.0f          /* fim da neblina */
#define CELL    6.0f            /* tamanho de um ladrilho do chao */
#define CHUNK   26.0f           /* regiao de geracao de pedras */
#define EYE_H   2.4f
#define SKY_REP 4.0f            /* repeticoes do ceu em 360 graus */
#define OPAQUE  0x80            /* no GS 0x80 = 1.0 */
/* Blend padrao: Cor = (Cs - Cd) * As + Cd  (As = 0x80 -> opaco, 0 -> invisivel).
 * O gsKit_init_screen grava GS_BLEND_BACK2FRONT (0x01) = (Cd - Cs)*As + Cs, que e
 * o INVERSO (0x80 vira transparente -> tela preta). Por isso regravamos sempre. */
#define BLEND_NORMAL GS_SETREG_ALPHA(0, 1, 0, 1, 0)

/* cor da neblina/horizonte */
#define HZ_R 176
#define HZ_G 212
#define HZ_B 246

static GSGLOBAL *g;
static float SW, SH, FOCAL, KX, KY;

static GSTEXTURE tex_ground, tex_rock, tex_sky, tex_dust;
static GSTEXTURE tex_hand[2];       /* 0 = parado, 1 = soco */

/* camera */
static float cam_x = 0.0f, cam_y = EYE_H, cam_z = 0.0f;
static float cam_yaw = 0.0f, cam_pitch = 0.0f;
static float fwd_x, fwd_y, fwd_z, rgt_x, rgt_z, up_x, up_y, up_z;
static float shake_x = 0, shake_y = 0;
static int   shake_t = 0;

/* animacao */
static float walk_phase = 0.0f, walk_amt = 0.0f;
static int   frame = 0;

typedef struct { float t; int active; int hit_done; } Punch;
static Punch punchL, punchR;

/*---------------------------------------------------------------*/
/* Utilidades                                                    */
/*---------------------------------------------------------------*/
static inline int clampi(int v, int a, int b){ return v<a?a:(v>b?b:v); }
static inline float clampf(float v, float a, float b){ return v<a?a:(v>b?b:v); }
static inline float lerpf(float a, float b, float t){ return a+(b-a)*t; }

/* GS_PSM_CT32: byte0=R byte1=G byte2=B byte3=A (A: 0x80 = opaco) */
static inline u32 PIX(int r, int gg, int b, int a){
    r = clampi(r,0,255); gg = clampi(gg,0,255); b = clampi(b,0,255); a = clampi(a,0,128);
    return ((u32)a<<24) | ((u32)b<<16) | ((u32)gg<<8) | (u32)r;
}
#define PR(c) ((int)((c)&0xFF))
#define PG(c) ((int)(((c)>>8)&0xFF))
#define PB(c) ((int)(((c)>>16)&0xFF))
#define PA(c) ((int)(((c)>>24)&0xFF))

static u32 rng_state = 0x1234567u;
static u32 rnd(void){ rng_state = rng_state*1664525u + 1013904223u; return rng_state >> 8; }
static int  rndi(int a, int b){ return a + (int)(rnd() % (u32)(b-a)); }
static float rndf(float a, float b){ return a + (rnd() & 0xFFFF) * (b-a) / 65535.0f; }

static u32 hash2(int x, int y, u32 seed){
    u32 h = (u32)x*374761393u + (u32)y*668265263u + seed*2246822519u;
    h = (h ^ (h >> 13)) * 1274126177u;
    return h ^ (h >> 16);
}
static float hashf(int x, int y, u32 seed){ return (hash2(x,y,seed) & 0xFFFF) / 65535.0f; }

/* ruido de valor periodico (para texturas que repetem sem emenda) */
static float vnoise(float x, float y, int period, u32 seed){
    int xi = (int)floorf(x), yi = (int)floorf(y);
    float fx = x - xi, fy = y - yi;
    fx = fx*fx*(3-2*fx); fy = fy*fy*(3-2*fy);
    int x0 = ((xi % period) + period) % period, y0 = ((yi % period) + period) % period;
    int x1 = (x0+1) % period, y1 = (y0+1) % period;
    float a = hashf(x0,y0,seed), b = hashf(x1,y0,seed);
    float c = hashf(x0,y1,seed), d = hashf(x1,y1,seed);
    return lerpf(lerpf(a,b,fx), lerpf(c,d,fx), fy);
}

static GSTEXTURE make_tex(int w, int h, int filter){
    GSTEXTURE t; memset(&t, 0, sizeof(t));
    t.Width = w; t.Height = h; t.PSM = GS_PSM_CT32; t.Filter = filter;
    t.Mem = (u32*)memalign(128, w*h*4);
    memset(t.Mem, 0, w*h*4);
    t.Vram = gsKit_vram_alloc(g, gsKit_texture_size(w,h,t.PSM), GSKIT_ALLOC_USERBUFFER);
    return t;
}

static inline void put_wrap(u32 *b, int w, int h, int x, int y, u32 c){
    x = ((x % w) + w) % w; y = ((y % h) + h) % h; b[y*w+x] = c;
}
static inline u32 mix(u32 a, u32 b, float t){
    return PIX((int)lerpf(PR(a),PR(b),t), (int)lerpf(PG(a),PG(b),t),
               (int)lerpf(PB(a),PB(b),t), (int)lerpf(PA(a),PA(b),t));
}

/*---------------------------------------------------------------*/
/* TEXTURA: grama (128x128, repete sem emenda)                    */
/*---------------------------------------------------------------*/
static void gen_ground(void){
    const int W = 128, H = 128;
    tex_ground = make_tex(W, H, GS_FILTER_LINEAR);
    u32 *b = tex_ground.Mem;
    int x, y, i;
    for(y=0; y<H; y++) for(x=0; x<W; x++){
        float n1 = vnoise(x/16.0f, y/16.0f, 8, 11);
        float n2 = vnoise(x/4.0f,  y/4.0f, 32, 23);
        float n3 = vnoise(x/32.0f, y/32.0f, 4, 37);
        float n  = n1*0.55f + n2*0.45f;
        int r = (int)lerpf(52, 98, n), gg = (int)lerpf(104, 156, n), bl = (int)lerpf(36, 62, n);
        u32 c = PIX(r, gg, bl, OPAQUE);
        if(n3 < 0.30f){                 /* manchas de terra */
            float t = clampf((0.30f - n3) / 0.08f, 0, 1);
            int dr = (int)lerpf(112,140,n2), dg = (int)lerpf(86,104,n2), db = (int)lerpf(56,70,n2);
            c = mix(c, PIX(dr, dg, db, OPAQUE), t);
        }
        b[y*W+x] = c;
    }
    /* folhas de grama (tracinhos verticais) */
    for(i=0; i<1100; i++){
        int bx = rndi(0,W), by = rndi(0,H), len = rndi(2,6), k;
        int light = rnd() & 1;
        u32 c = light ? PIX(rndi(110,140), rndi(170,200), rndi(60,80), OPAQUE)
                      : PIX(rndi(30,46),  rndi(74,92),   rndi(24,34), OPAQUE);
        for(k=0; k<len; k++) put_wrap(b, W, H, bx + (k>len/2 ? (light?1:-1) : 0), by-k, c);
    }
    /* pedrinhas */
    for(i=0; i<40; i++){
        int px = rndi(0,W), py = rndi(0,H); int v = rndi(120,170);
        put_wrap(b,W,H,px,py,PIX(v,v-4,v-12,OPAQUE)); put_wrap(b,W,H,px+1,py,PIX(v-30,v-34,v-40,OPAQUE));
    }
    /* florzinhas */
    for(i=0; i<14; i++){
        int px = rndi(0,W), py = rndi(0,H);
        u32 c = (rnd()&1) ? PIX(250,230,90,OPAQUE) : PIX(245,245,250,OPAQUE);
        put_wrap(b,W,H,px,py,c); put_wrap(b,W,H,px+1,py,c); put_wrap(b,W,H,px,py+1,c); put_wrap(b,W,H,px+1,py+1,PIX(200,150,40,OPAQUE));
    }
}

/*---------------------------------------------------------------*/
/* TEXTURA: pedra (128x128 com transparencia)                     */
/*---------------------------------------------------------------*/
static void gen_rock(void){
    const int W = 128, H = 128;
    tex_rock = make_tex(W, H, GS_FILTER_LINEAR);
    u32 *b = tex_rock.Mem;
    int x, y, i;
    float ph = 1.7f;
    for(y=0; y<H; y++) for(x=0; x<W; x++){
        float nx = (x + 0.5f)/W*2 - 1, ny = (y + 0.5f)/H*2 - 1;
        float ang = atan2f(ny, nx);
        float rad = 0.84f + 0.07f*sinf(3*ang + ph) + 0.05f*sinf(7*ang + 0.4f)
                  + 0.06f*(vnoise((ang+PI)*3.0f, 0.5f, 19, 5) - 0.5f);
        float sy = ny * 1.08f;
        float d = sqrtf(nx*nx + sy*sy) / rad;
        if(d > 1.0f || ny > 0.90f){ b[y*W+x] = PIX(0,0,0,0); continue; }
        /* normal aproximada de uma "bola" -> iluminacao vinda de cima/esquerda */
        float nz = sqrtf(clampf(1.0f - d*d, 0, 1));
        float lx = -0.45f, ly = -0.65f, lz = 0.62f;
        float lam = clampf((nx/rad)*lx + (sy/rad)*ly + nz*lz, 0, 1);
        float n = vnoise(x/10.0f, y/10.0f, 13, 71)*0.6f + vnoise(x/3.0f, y/3.0f, 43, 73)*0.4f;
        float shade = 0.38f + 0.75f*lam;
        shade *= 0.80f + 0.40f*n;
        int r = (int)(128*shade), gg = (int)(124*shade), bl = (int)(116*shade);
        /* musgo no topo */
        if(ny < -0.15f && n > 0.52f && lam > 0.45f){
            float t = clampf((n-0.52f)*4.0f, 0, 1) * clampf((-ny-0.15f)*3, 0, 1);
            r = (int)lerpf(r, 70*shade, t); gg = (int)lerpf(gg, 128*shade, t); bl = (int)lerpf(bl, 48*shade, t);
        }
        /* borda escura (contorno estilo pixel-art) */
        if(d > 0.93f || ny > 0.86f){ r = r*55/100; gg = gg*55/100; bl = bl*55/100; }
        b[y*W+x] = PIX(r, gg, bl, OPAQUE);
    }
    /* rachaduras */
    for(i=0; i<6; i++){
        float px = rndf(30,98), py = rndf(30,95), a = rndf(0,TWO_PI);
        int k, len = rndi(10,26);
        for(k=0; k<len; k++){
            int ix = (int)px, iy = (int)py;
            if(ix>=1 && ix<W-1 && iy>=1 && iy<H-1 && PA(b[iy*W+ix])){
                u32 c = b[iy*W+ix];
                b[iy*W+ix] = PIX(PR(c)*45/100, PG(c)*45/100, PB(c)*45/100, OPAQUE);
                u32 c2 = b[(iy-1)*W+ix];
                if(PA(c2)) b[(iy-1)*W+ix] = PIX(PR(c2)*115/100, PG(c2)*115/100, PB(c2)*115/100, OPAQUE);
            }
            a += rndf(-0.6f, 0.6f); px += cosf(a); py += sinf(a);
        }
    }
}

/*---------------------------------------------------------------*/
/* TEXTURA: poeira (particula)                                    */
/*---------------------------------------------------------------*/
static void gen_dust(void){
    const int W = 32, H = 32;
    tex_dust = make_tex(W, H, GS_FILTER_LINEAR);
    u32 *b = tex_dust.Mem; int x, y;
    for(y=0; y<H; y++) for(x=0; x<W; x++){
        float dx = (x-15.5f)/15.5f, dy = (y-15.5f)/15.5f;
        float d = sqrtf(dx*dx + dy*dy);
        float a = clampf(1.0f - d, 0, 1); a = a*a;
        float n = vnoise(x/4.0f, y/4.0f, 8, 99);
        b[y*W+x] = PIX(170+(int)(n*30), 150+(int)(n*25), 120+(int)(n*20), (int)(a*(0.6f+0.4f*n)*128));
    }
}

/*---------------------------------------------------------------*/
/* TEXTURA: ceu (256x256, repete na horizontal)                   */
/*---------------------------------------------------------------*/
static void gen_sky(void){
    const int W = 256, H = 256;
    tex_sky = make_tex(W, H, GS_FILTER_LINEAR);
    u32 *b = tex_sky.Mem; int x, y, i;
    for(y=0; y<H; y++){
        float t = (float)y/(H-1);
        float tt = powf(t, 1.6f);
        int r = (int)lerpf(38, HZ_R, tt), gg = (int)lerpf(98, HZ_G, tt), bl = (int)lerpf(214, HZ_B, tt);
        for(x=0; x<W; x++) b[y*W+x] = PIX(r, gg, bl, OPAQUE);
    }
    /* nuvens fofas: aglomerados de elipses suaves (com wrap horizontal) */
    for(i=0; i<9; i++){
        int cx = rndi(0, W), cy = rndi(30, 150);
        int puffs = rndi(5, 9), p;
        float sc = rndf(0.7f, 1.3f) * (0.6f + cy/200.0f);
        for(p=0; p<puffs; p++){
            int px = cx + (int)(rndf(-34, 34)*sc), py = cy + (int)(rndf(-6, 6)*sc);
            int rx = (int)(rndf(12, 22)*sc), ry = (int)(rndf(7, 12)*sc);
            int xx, yy;
            for(yy=py-ry; yy<=py+ry; yy++) for(xx=px-rx; xx<=px+rx; xx++){
                if(yy<0 || yy>=H) continue;
                float dx = (float)(xx-px)/rx, dy = (float)(yy-py)/ry;
                float d = dx*dx + dy*dy; if(d > 1.0f) continue;
                float a = clampf((1.0f - d)*2.2f, 0, 1);
                float under = clampf((float)(yy-py)/ry, 0, 1);    /* base da nuvem mais cinza */
                int cr = 255 - (int)(under*40), cg = 255 - (int)(under*34), cb = 255 - (int)(under*22);
                int wx = ((xx % W) + W) % W;
                b[yy*W+wx] = mix(b[yy*W+wx], PIX(cr, cg, cb, OPAQUE), a*0.92f);
            }
        }
    }
    /* montanhas distantes no horizonte (dois planos) */
    for(x=0; x<W; x++){
        float h1 = 8 + 7*vnoise(x/22.0f, 0.3f, 12, 301) + 6*vnoise(x/7.0f, 0.7f, 37, 302);
        float h2 = 4  + 4*vnoise(x/12.0f, 0.9f, 22, 303);
        for(y=H-1; y>H-1-(int)h1; y--){
            float t = (float)(H-1-y)/h1;
            b[y*W+x] = mix(b[y*W+x], PIX(132,160,200,OPAQUE), 0.60f - t*0.20f);
        }
        for(y=H-1; y>H-1-(int)h2; y--) b[y*W+x] = mix(b[y*W+x], PIX(118,150,165,OPAQUE), 0.50f);
        /* ultima linha = exatamente a cor da neblina (emenda com o chao) */
        b[(H-1)*W+x] = PIX(HZ_R, HZ_G, HZ_B, OPAQUE);
        b[(H-2)*W+x] = mix(b[(H-2)*W+x], PIX(HZ_R, HZ_G, HZ_B, OPAQUE), 0.6f);
    }
}

/*---------------------------------------------------------------*/
/* TEXTURA: mao direita (128x128). A esquerda e espelhada.        */
/* A mao e montada por "partes" (antebraco, dorso, 4 dedos,       */
/* polegar), cada uma com seu volume/luz e contorno pixel-art.    */
/*---------------------------------------------------------------*/
#define MAXPART 16
typedef struct { int kind; float x0,y0,x1,y1,r,rx,ry; int mat; } HPart;  /* kind 0=elipse 1=capsula */
enum { M_SKIN=0, M_SKIN_D, M_BRACER, M_SLEEVE };
static HPart hp[MAXPART]; static int nhp;
static signed char pid[128*128];

static void hp_ell(float cx,float cy,float rx,float ry,int mat){ HPart *p=&hp[nhp++]; p->kind=0; p->x0=cx; p->y0=cy; p->rx=rx; p->ry=ry; p->mat=mat; }
static void hp_cap(float x0,float y0,float x1,float y1,float r,int mat){ HPart *p=&hp[nhp++]; p->kind=1; p->x0=x0; p->y0=y0; p->x1=x1; p->y1=y1; p->r=r; p->mat=mat; }

/* retorna "profundidade" normalizada 0..1 (1 = centro) ou <0 se fora */
static float hp_inside(const HPart *p, float x, float y, float *nx, float *ny){
    if(p->kind == 0){
        float dx = (x-p->x0)/p->rx, dy = (y-p->y0)/p->ry, d = dx*dx+dy*dy;
        if(d > 1.0f) return -1;
        *nx = dx; *ny = dy; return sqrtf(1.0f - d);
    } else {
        float dx = p->x1-p->x0, dy = p->y1-p->y0, L = dx*dx+dy*dy;
        float t = clampf(((x-p->x0)*dx + (y-p->y0)*dy)/L, 0, 1);
        float px = x - (p->x0+dx*t), py = y - (p->y0+dy*t);
        float d = (px*px+py*py)/(p->r*p->r);
        if(d > 1.0f) return -1;
        *nx = px/p->r; *ny = py/p->r; return sqrtf(1.0f - d);
    }
}

static void gen_hand(int f){
    int x, y, i, k;
    tex_hand[f] = make_tex(128, 128, GS_FILTER_NEAREST);    /* pixel-art nitido estilo DOOM */
    u32 *b = tex_hand[f].Mem;
    nhp = 0;
    if(!f){
        /* parado: punho visto de tras/cima, braco vindo de baixo-direita */
        hp_cap(96,150, 70,92, 23, M_SLEEVE);        /* manga/bracadeira */
        hp_cap(84,118, 64,80, 19, M_SKIN_D);        /* pulso */
        hp_ell(60,66, 31,25, M_SKIN);               /* dorso da mao */
        for(k=0;k<4;k++)                            /* dedos dobrados, juntinhos */
            hp_ell(38 + k*13.5f, 46 + (k==0?3:0) + (k==3?3:0), 9.0f, 10, M_SKIN);
        hp_ell(33,68, 10,16, M_SKIN);               /* polegar */
    } else {
        /* soco: punho esticado, mais redondo e encurtado pela perspectiva */
        hp_cap(84,140, 70,96, 21, M_SLEEVE);
        hp_cap(76,112, 64,82, 18, M_SKIN_D);
        hp_ell(62,62, 34,28, M_SKIN);
        for(k=0;k<4;k++)
            hp_ell(38 + k*15.0f, 43 + (k==0||k==3?3:0), 10.0f, 11, M_SKIN);
        hp_ell(34,68, 11,15, M_SKIN);               /* polegar */
    }

    /* rasteriza as partes (ultima desenhada fica por cima) + sombreamento */
    memset(pid, -1, sizeof(pid));
    for(y=0;y<128;y++) for(x=0;x<128;x++){
        float nx=0, ny=0, dep=-1; int who=-1;
        for(i=0;i<nhp;i++){
            float ax, ay; float d = hp_inside(&hp[i], x+0.5f, y+0.5f, &ax, &ay);
            if(d >= 0){ who=i; nx=ax; ny=ay; dep=d; }
        }
        if(who < 0){ b[y*128+x] = PIX(0,0,0,0); continue; }
        pid[y*128+x] = who;
        /* luz de cima/esquerda */
        float lam = 0.55f + 0.55f*dep - 0.22f*nx - 0.30f*ny;
        lam = clampf(lam, 0.35f, 1.25f);
        float n = 0.93f + 0.14f*hashf(x, y, 500+f);
        int r, gg, bl;
        switch(hp[who].mat){
            case M_SKIN:   r=232; gg=172; bl=124; break;
            case M_SKIN_D: r=208; gg=146; bl=100; break;
            case M_BRACER:
            case M_SLEEVE: r=112; gg=72; bl=40;
                           n *= 0.80f + 0.35f*vnoise(x/3.0f, y/3.0f, 43, 77);
                           if(((x*3 + y*5) % 23) == 0) n *= 0.7f;      /* textura de couro */
                           break;
            default:       r=232; gg=172; bl=124; break;
        }
        float s = lam*n;
        b[y*128+x] = PIX((int)(r*s), (int)(gg*s), (int)(bl*s), OPAQUE);
    }
    /* contornos: externo e entre partes (na parte que fica por baixo) */
    for(y=0;y<128;y++) for(x=0;x<128;x++){
        int me = pid[y*128+x]; if(me < 0) continue;
        int edge = 0, inner = 0, dx, dy;
        static const int ox[4]={-1,1,0,0}, oy[4]={0,0,-1,1};
        for(k=0;k<4;k++){
            int xx = x+ox[k], yy = y+oy[k];
            int o = (xx<0||xx>=128||yy<0||yy>=128) ? -1 : pid[yy*128+xx];
            if(o < 0 && yy < 128) edge = 1;
            else if(o > me && hp[o].mat != M_SKIN_D) inner = 1;
        }
        (void)dx; (void)dy;
        if(edge) b[y*128+x] = PIX(52, 28, 16, OPAQUE);
        else if(inner){ u32 c = b[y*128+x]; b[y*128+x] = PIX(PR(c)*52/100, PG(c)*45/100, PB(c)*42/100, OPAQUE); }
    }
    /* costura da bracadeira */
    for(y=0;y<128;y++) for(x=0;x<128;x++){
        int me = pid[y*128+x]; if(me < 0 || hp[me].mat != M_SLEEVE) continue;
        float ax, ay; float d = hp_inside(&hp[me], x+0.5f, y+0.5f, &ax, &ay);
        if(d > 0 && fabsf(ax) > 0.62f && fabsf(ax) < 0.72f && (y % 3) == 0)
            b[y*128+x] = PIX(214, 188, 130, OPAQUE);
    }
}

/*---------------------------------------------------------------*/
/* Camera e recorte (clipping) no espaco da camera               */
/*---------------------------------------------------------------*/
static void update_camera_basis(void){
    float hz = cosf(cam_pitch);
    fwd_x = sinf(cam_yaw)*hz; fwd_y = sinf(cam_pitch); fwd_z = -cosf(cam_yaw)*hz;
    rgt_x = cosf(cam_yaw); rgt_z = sinf(cam_yaw);
    up_x = -rgt_z*fwd_y; up_y = rgt_z*fwd_x - rgt_x*fwd_z; up_z = rgt_x*fwd_y;
}

typedef struct { float x, y, z, s, t, a; } CV;

static inline void to_cam(float wx, float wy, float wz, CV *o){
    float dx = wx-cam_x, dy = wy-cam_y, dz = wz-cam_z;
    o->x = dx*rgt_x + dz*rgt_z;
    o->y = dx*up_x + dy*up_y + dz*up_z;
    o->z = dx*fwd_x + dy*fwd_y + dz*fwd_z;
}

static inline float plane_d(const CV *v, int p){
    switch(p){
        case 0: return v->z - NEAR_Z;
        case 1: return v->x + v->z*KX;
        case 2: return -v->x + v->z*KX;
        case 3: return -v->y + v->z*KY;
        default:return v->y + v->z*KY;
    }
}

static int clip_poly(CV *v, int n, CV *tmp){
    int p, i;
    CV *in = v, *out = tmp;
    for(p=0; p<5; p++){
        int m = 0;
        for(i=0; i<n; i++){
            CV *a = &in[i], *b = &in[(i+1)%n];
            float da = plane_d(a,p), db = plane_d(b,p);
            if(da >= 0) out[m++] = *a;
            if((da >= 0) != (db >= 0)){
                float t = da / (da - db);
                CV *o = &out[m++];
                o->x = a->x + (b->x-a->x)*t; o->y = a->y + (b->y-a->y)*t; o->z = a->z + (b->z-a->z)*t;
                o->s = a->s + (b->s-a->s)*t; o->t = a->t + (b->t-a->t)*t; o->a = a->a + (b->a-a->a)*t;
            }
        }
        n = m; if(n < 3) return 0;
        CV *sw = in; in = out; out = sw;
    }
    if(in != v) memcpy(v, in, n*sizeof(CV));
    return n;
}

/* buffer de vertices STQ (perspectiva correta) */
#define MAXV 9000
static GSPRIMSTQPOINT vb[MAXV] __attribute__((aligned(16)));
static int vbn = 0;

static inline void push_v(float sx, float sy, float s, float t, float q, int r, int gg, int bl, int a){
    if(vbn >= MAXV) return;
    GSPRIMSTQPOINT *p = &vb[vbn++];
    p->rgbaq = color_to_RGBAQ(r, gg, bl, a, q);
    p->stq   = vertex_to_STQ(s*q, t*q);
    p->xyz2  = vertex_to_XYZ2(g, sx, sy, 0);
}
static void flush(GSTEXTURE *t){
    if(vbn >= 3) gsKit_prim_list_triangle_goraud_texture_stq_3d(g, t, vbn - (vbn%3), vb);
    vbn = 0;
}

/* projeta e emite um poligono ja recortado como leque de triangulos */
static void emit_poly(CV *v, int n, int r, int gg, int bl){
    float qs[12], xs[12], ys[12]; int i;
    for(i=0; i<n; i++){
        float q = 1.0f / v[i].z;
        qs[i] = q;
        xs[i] = SW*0.5f + v[i].x*q*FOCAL + shake_x;
        ys[i] = SH*0.5f - v[i].y*q*FOCAL + shake_y;
    }
    for(i=1; i<n-1; i++){
        push_v(xs[0],ys[0],v[0].s,v[0].t,qs[0],r,gg,bl,(int)v[0].a);
        push_v(xs[i],ys[i],v[i].s,v[i].t,qs[i],r,gg,bl,(int)v[i].a);
        push_v(xs[i+1],ys[i+1],v[i+1].s,v[i+1].t,qs[i+1],r,gg,bl,(int)v[i+1].a);
    }
}

static inline float fog_alpha(float wx, float wz){
    float dx = wx-cam_x, dz = wz-cam_z;
    float d = sqrtf(dx*dx + dz*dz);
    return OPAQUE * clampf(1.0f - (d - FOG_S)/(FOG_E - FOG_S), 0, 1);
}

/*---------------------------------------------------------------*/
/* Pedras procedurais (mundo infinito)                            */
/*---------------------------------------------------------------*/
typedef struct { float x, z, h, w; int tint; u32 key; } Rock;

static int rocks_in_chunk(int cx, int cz, Rock *out){
    u32 h = hash2(cx, cz, 4242);
    int n = 1 + (int)(h % 3);           /* 1..3 pedras por regiao */
    int i;
    if(cx == 0 && cz == 0){             /* regiao inicial: uma pedra bem na frente */
        out[0].x = 13.0f; out[0].z = 4.0f; out[0].h = 3.4f; out[0].w = 3.4f*0.6f;
        out[0].tint = 1; out[0].key = 0xC0FFEEu;
        return 1;
    }
    for(i=0; i<n; i++){
        u32 hh = hash2(cx*7 + i, cz*13 - i, 777);
        out[i].x = (cx + 0.1f + 0.8f*((hh & 0xFF)/255.0f)) * CHUNK;
        out[i].z = (cz + 0.1f + 0.8f*(((hh>>8) & 0xFF)/255.0f)) * CHUNK;
        float sz = ((hh>>16) & 0xFF)/255.0f;
        out[i].h = 1.6f + sz*sz*5.0f;
        if(((hh>>24) & 0x1F) == 0) out[i].h = 8.5f;           /* pedregulho raro */
        out[i].w = out[i].h * 0.60f;
        out[i].tint = (hh>>27) & 3;
        out[i].key = hash2(cx, cz, 9000 + i);
    }
    return n;
}

/* pedras atingidas tremem */
#define MAX_HITS 8
static u32 hit_key[MAX_HITS]; static int hit_t[MAX_HITS];
static int rock_shake(u32 key){
    int i; for(i=0;i<MAX_HITS;i++) if(hit_t[i] > 0 && hit_key[i] == key) return hit_t[i];
    return 0;
}
static void rock_hit(u32 key){
    int i, best = 0;
    for(i=0;i<MAX_HITS;i++){ if(hit_key[i]==key){ best=i; break; } if(hit_t[i] < hit_t[best]) best = i; }
    hit_key[best] = key; hit_t[best] = 22;
}

/* particulas de poeira */
#define MAX_P 64
typedef struct { float x,y,z, vx,vy,vz; int life, max; float size; } Part;
static Part parts[MAX_P];
static void spawn_dust(float x, float y, float z){
    int i, n = 0;
    for(i=0; i<MAX_P && n<14; i++){
        if(parts[i].life > 0) continue;
        Part *p = &parts[i];
        p->x = x; p->y = y; p->z = z;
        p->vx = rndf(-0.12f,0.12f) - fwd_x*0.05f; p->vy = rndf(0.02f,0.16f); p->vz = rndf(-0.12f,0.12f) - fwd_z*0.05f;
        p->max = p->life = rndi(22, 40); p->size = rndf(0.25f, 0.6f);
        n++;
    }
}

/*---------------------------------------------------------------*/
/* Controle                                                       */
/*---------------------------------------------------------------*/
static char padBuf[256] __attribute__((aligned(64)));
static int pad_configured = 0;
static u16 btn = 0, btn_old = 0;
static float lx = 0, ly = 0, rx_ = 0, ry_ = 0;

static void pad_setup(void){
    SifInitRpc(0);
    SifLoadModule("rom0:SIO2MAN", 0, NULL);
    SifLoadModule("rom0:PADMAN", 0, NULL);
    padInit(0);
    padPortOpen(0, 0, padBuf);
}
static float axis(unsigned char v){
    float f = ((int)v - 128) / 127.0f;
    if(fabsf(f) < 0.22f) return 0;
    return (f > 0 ? f - 0.22f : f + 0.22f) / 0.78f;
}
static void pad_update(void){
    struct padButtonStatus st;
    int s = padGetState(0, 0);
    btn_old = btn;
    if(s != PAD_STATE_STABLE && s != PAD_STATE_FINDCTP1){ btn = 0; lx = ly = rx_ = ry_ = 0; if(s == PAD_STATE_DISCONN) pad_configured = 0; return; }
    if(!pad_configured){
        /* tenta ligar o modo analogico (DualShock) e travar */
        if(padInfoMode(0, 0, PAD_MODETABLE, -1) > 0)
            padSetMainMode(0, 0, PAD_MMODE_DUALSHOCK, PAD_MMODE_LOCK);
        pad_configured = 1;
        return;
    }
    if(padRead(0, 0, &st) != 0){
        btn = 0xFFFF ^ st.btns;
        if((st.mode >> 4) == 0x7){
            lx = axis(st.ljoy_h); ly = axis(st.ljoy_v);
            rx_ = axis(st.rjoy_h); ry_ = axis(st.rjoy_v);
        } else { lx = ly = rx_ = ry_ = 0; }
    }
}
#define HELD(b)    (btn & (b))
#define PRESSED(b) ((btn & (b)) && !(btn_old & (b)))

/*---------------------------------------------------------------*/
/* Logica                                                         */
/*---------------------------------------------------------------*/
static void start_punch(Punch *p){ if(!p->active){ p->active = 1; p->t = 0; p->hit_done = 0; } }

static void punch_hit_test(void){
    /* procura a pedra mais proxima a frente */
    int ccx = (int)floorf(cam_x/CHUNK), ccz = (int)floorf(cam_z/CHUNK), i, j, k;
    float fx = sinf(cam_yaw), fz = -cosf(cam_yaw);
    Rock rs[4];
    for(i=-1;i<=1;i++) for(j=-1;j<=1;j++){
        int n = rocks_in_chunk(ccx+i, ccz+j, rs);
        for(k=0;k<n;k++){
            float dx = rs[k].x-cam_x, dz = rs[k].z-cam_z;
            float d = sqrtf(dx*dx+dz*dz); if(d < 0.01f) d = 0.01f;
            float reach = d - rs[k].w*0.75f;
            if(reach < 2.4f && (dx*fx + dz*fz)/d > 0.70f){
                rock_hit(rs[k].key);
                float hx = cam_x + fx*(d - rs[k].w*0.6f), hz = cam_z + fz*(d - rs[k].w*0.6f);
                spawn_dust(hx, 1.6f + cam_pitch*2.0f, hz);
                shake_t = 8;
                cam_x -= fx*0.25f; cam_z -= fz*0.25f;     /* recuo */
                return;
            }
        }
    }
}

static void update_punch(Punch *p){
    if(!p->active) return;
    p->t += 1.0f/18.0f;
    if(!p->hit_done && p->t >= 0.30f){ p->hit_done = 1; punch_hit_test(); }
    if(p->t >= 1.0f){ p->active = 0; p->t = 0; }
}
/* extensao do soco 0..1 (rapido p/ frente, volta devagar) */
static float punch_ext(const Punch *p){
    if(!p->active) return 0;
    if(p->t < 0.25f) return p->t/0.25f;
    if(p->t < 0.45f) return 1.0f;
    return 1.0f - (p->t-0.45f)/0.55f;
}

static void collide_rocks(void){
    int ccx = (int)floorf(cam_x/CHUNK), ccz = (int)floorf(cam_z/CHUNK), i, j, k;
    Rock rs[4];
    for(i=-1;i<=1;i++) for(j=-1;j<=1;j++){
        int n = rocks_in_chunk(ccx+i, ccz+j, rs);
        for(k=0;k<n;k++){
            float dx = cam_x - rs[k].x, dz = cam_z - rs[k].z;
            float rad = rs[k].w*0.62f + 0.7f;
            float d2 = dx*dx + dz*dz;
            if(d2 < rad*rad){
                float d = sqrtf(d2); if(d < 0.001f){ dx = 1; d = 1; }
                cam_x = rs[k].x + dx/d*rad; cam_z = rs[k].z + dz/d*rad;
            }
        }
    }
}

static void update_game(void){
    pad_update();

    float turn = rx_ * 0.045f, look = -ry_ * 0.030f;
    if(HELD(PAD_LEFT))  turn -= 0.040f;
    if(HELD(PAD_RIGHT)) turn += 0.040f;
    cam_yaw += turn;
    if(cam_yaw >= TWO_PI) cam_yaw -= TWO_PI;
    if(cam_yaw < 0) cam_yaw += TWO_PI;
    cam_pitch = clampf(cam_pitch + look, -0.55f, 0.55f);
    if(HELD(PAD_CIRCLE)) cam_pitch *= 0.85f;

    float mv = -ly, st = lx;
    if(HELD(PAD_UP))   mv = 1;
    if(HELD(PAD_DOWN)) mv = -1;
    if(HELD(PAD_L1))   st = -1;
    if(HELD(PAD_R1))   st = 1;
    float len = sqrtf(mv*mv + st*st); if(len > 1){ mv /= len; st /= len; len = 1; }
    float speed = HELD(PAD_TRIANGLE) ? 0.34f : 0.17f;
    float fx = sinf(cam_yaw), fz = -cosf(cam_yaw), rxv = cosf(cam_yaw), rzv = sinf(cam_yaw);
    cam_x += (fx*mv + rxv*st) * speed;
    cam_z += (fz*mv + rzv*st) * speed;
    collide_rocks();

    walk_amt = lerpf(walk_amt, len * (HELD(PAD_TRIANGLE) ? 1.4f : 1.0f), 0.15f);
    walk_phase += 0.16f * walk_amt + 0.0001f;
    cam_y = EYE_H + sinf(walk_phase*2.0f) * 0.07f * walk_amt;

    if(PRESSED(PAD_CROSS) || PRESSED(PAD_R2))   start_punch(&punchR);
    if(PRESSED(PAD_SQUARE) || PRESSED(PAD_L2))  start_punch(&punchL);
    update_punch(&punchL); update_punch(&punchR);

    if(shake_t > 0){ shake_t--; shake_x = rndf(-4,4)*shake_t/8.0f; shake_y = rndf(-3,3)*shake_t/8.0f; }
    else { shake_x = shake_y = 0; }

    int i;
    for(i=0;i<MAX_HITS;i++) if(hit_t[i] > 0) hit_t[i]--;
    for(i=0;i<MAX_P;i++) if(parts[i].life > 0){
        Part *p = &parts[i];
        p->x += p->vx; p->y += p->vy; p->z += p->vz;
        p->vy -= 0.006f; p->vx *= 0.95f; p->vz *= 0.95f; p->size *= 1.015f;
        if(p->y < 0.05f){ p->y = 0.05f; p->vy = 0; }
        p->life--;
    }
}

/*---------------------------------------------------------------*/
/* Desenho                                                        */
/*---------------------------------------------------------------*/
static void draw_sky(void){
    float hfov = 2.0f * atanf((SW*0.5f)/FOCAL);
    float horizon = SH*0.5f + tanf(cam_pitch)*FOCAL + shake_y;
    float top = horizon - FOCAL*1.9f;
    float s0 = (cam_yaw - hfov*0.5f)/TWO_PI * SKY_REP;
    float s1 = (cam_yaw + hfov*0.5f)/TWO_PI * SKY_REP;
    if(top > 0) gsKit_prim_sprite(g, 0, 0, SW, top + 1, 0, GS_SETREG_RGBAQ(38,98,214,0x80,0));
    float x0 = -2 + shake_x, x1 = SW + 2 + shake_x;
    push_v(x0, top,     s0, 0.002f, 1.0f, 128,128,128, OPAQUE);
    push_v(x1, top,     s1, 0.002f, 1.0f, 128,128,128, OPAQUE);
    push_v(x1, horizon, s1, 0.998f, 1.0f, 128,128,128, OPAQUE);
    push_v(x0, top,     s0, 0.002f, 1.0f, 128,128,128, OPAQUE);
    push_v(x1, horizon, s1, 0.998f, 1.0f, 128,128,128, OPAQUE);
    push_v(x0, horizon, s0, 0.998f, 1.0f, 128,128,128, OPAQUE);
    flush(&tex_sky);
}

static void draw_ground(void){
    int R = (int)(VIEW_R / CELL) + 1;
    int bx = (int)floorf(cam_x / CELL), bz = (int)floorf(cam_z / CELL);
    int i, j;
    CV v[12], tmp[12];
    for(j=-R; j<=R; j++) for(i=-R; i<=R; i++){
        float x0 = (bx+i)*CELL, z0 = (bz+j)*CELL, x1 = x0+CELL, z1 = z0+CELL;
        float mx = x0 + CELL*0.5f - cam_x, mz = z0 + CELL*0.5f - cam_z;
        if(mx*mx + mz*mz > VIEW_R*VIEW_R) continue;
        /* descarte rapido: celula inteira atras da camera */
        if(mx*fwd_x + mz*fwd_z < -CELL*1.5f) continue;
        to_cam(x0,0,z0,&v[0]); v[0].s=0; v[0].t=0; v[0].a=fog_alpha(x0,z0);
        to_cam(x1,0,z0,&v[1]); v[1].s=1; v[1].t=0; v[1].a=fog_alpha(x1,z0);
        to_cam(x1,0,z1,&v[2]); v[2].s=1; v[2].t=1; v[2].a=fog_alpha(x1,z1);
        to_cam(x0,0,z1,&v[3]); v[3].s=0; v[3].t=1; v[3].a=fog_alpha(x0,z1);
        if(v[0].a + v[1].a + v[2].a + v[3].a < 1.0f) continue;
        int n = clip_poly(v, 4, tmp);
        if(!n) continue;
        /* leve variacao de tom por ladrilho para quebrar a repeticao */
        u32 h = hash2(bx+i, bz+j, 31);
        int tint = 118 + (int)(h % 20);
        int tg = tint + (int)((h>>8) % 8);
        emit_poly(v, n, tint, tg, tint - 4);
        if(vbn > MAXV - 40) flush(&tex_ground);
    }
    flush(&tex_ground);
}

static void draw_rocks(void){
    static Rock vis[160]; static float vz[160];
    int nv = 0, i, j, k;
    int R = (int)(VIEW_R / CHUNK) + 1;
    int ccx = (int)floorf(cam_x/CHUNK), ccz = (int)floorf(cam_z/CHUNK);
    Rock rs[4];
    for(j=-R;j<=R;j++) for(i=-R;i<=R;i++){
        int n = rocks_in_chunk(ccx+i, ccz+j, rs);
        for(k=0;k<n && nv<160;k++){
            float dx = rs[k].x-cam_x, dz = rs[k].z-cam_z;
            if(dx*dx+dz*dz > VIEW_R*VIEW_R) continue;
            float z = dx*fwd_x + dz*fwd_z;
            if(z < -rs[k].w) continue;
            vis[nv] = rs[k]; vz[nv] = dx*dx+dz*dz; nv++;
        }
    }
    /* ordena do mais longe para o mais perto (insertion sort) */
    for(i=1;i<nv;i++){
        Rock r = vis[i]; float d = vz[i]; j = i-1;
        while(j>=0 && vz[j] < d){ vis[j+1]=vis[j]; vz[j+1]=vz[j]; j--; }
        vis[j+1] = r; vz[j+1] = d;
    }
    static const int tints[4][3] = {{128,128,128},{136,126,112},{112,116,124},{124,128,110}};
    CV v[12], tmp[12];
    for(i=0;i<nv;i++){
        Rock *r = &vis[i];
        float sh = (float)rock_shake(r->key);
        float ox = sinf(sh*1.9f) * 0.012f * sh;
        float cx = r->x + rgt_x*ox, cz = r->z + rgt_z*ox;
        float hw = r->w;
        float lxw = cx - rgt_x*hw, lzw = cz - rgt_z*hw;
        float rxw = cx + rgt_x*hw, rzw = cz + rgt_z*hw;
        float rdx = cx-cam_x, rdz = cz-cam_z;
        float a = OPAQUE * clampf((FOG_E - sqrtf(rdx*rdx+rdz*rdz)) / 14.0f, 0, 1);
        if(a < 1.0f) continue;
        float y0 = -0.15f, y1 = r->h * 1.02f;
        to_cam(lxw,y1,lzw,&v[0]); v[0].s=0; v[0].t=0; v[0].a=a;
        to_cam(rxw,y1,rzw,&v[1]); v[1].s=1; v[1].t=0; v[1].a=a;
        to_cam(rxw,y0,rzw,&v[2]); v[2].s=1; v[2].t=1; v[2].a=a;
        to_cam(lxw,y0,lzw,&v[3]); v[3].s=0; v[3].t=1; v[3].a=a;
        int n = clip_poly(v, 4, tmp);
        if(!n) continue;
        /* pedra atingida pisca mais clara */
        int boost = sh > 16 ? 24 : 0;
        emit_poly(v, n, tints[r->tint][0]+boost, tints[r->tint][1]+boost, tints[r->tint][2]+boost);
    }
    flush(&tex_rock);
}

static void draw_particles(void){
    int i; CV v[12], tmp[12];
    for(i=0;i<MAX_P;i++){
        Part *p = &parts[i]; if(p->life <= 0) continue;
        float a = OPAQUE * ((float)p->life / p->max);
        float s = p->size;
        to_cam(p->x - rgt_x*s, p->y + s, p->z - rgt_z*s, &v[0]); v[0].s=0; v[0].t=0; v[0].a=a;
        to_cam(p->x + rgt_x*s, p->y + s, p->z + rgt_z*s, &v[1]); v[1].s=1; v[1].t=0; v[1].a=a;
        to_cam(p->x + rgt_x*s, p->y - s, p->z + rgt_z*s, &v[2]); v[2].s=1; v[2].t=1; v[2].a=a;
        to_cam(p->x - rgt_x*s, p->y - s, p->z - rgt_z*s, &v[3]); v[3].s=0; v[3].t=1; v[3].a=a;
        int n = clip_poly(v, 4, tmp);
        if(n) emit_poly(v, n, 128,128,128);
    }
    flush(&tex_dust);
}

static void draw_hand(const Punch *p, int left){
    float e = punch_ext(p);
    float intro = clampf(frame / 40.0f, 0, 1);           /* maos sobem no inicio */
    intro = 1.0f - (1.0f-intro)*(1.0f-intro);
    float bobx = sinf(walk_phase + (left ? PI : 0)) * 16.0f * walk_amt;
    float boby = fabsf(cosf(walk_phase)) * 12.0f * walk_amt + sinf(frame*0.05f)*3.0f;

    float size = SH * 0.62f * (1.0f - 0.20f*e);
    float cx = lerpf(SW*0.76f, SW*0.58f, e);
    float cy = lerpf(SH*0.90f, SH*0.60f, e) + boby + (1.0f-intro)*SH*0.6f;
    cx += bobx + shake_x;
    cy += shake_y;
    if(left) cx = SW - cx;

    float x1 = cx - size*0.5f, x2 = cx + size*0.5f;
    float y1 = cy - size*0.5f, y2 = cy + size*0.5f;
    GSTEXTURE *t = &tex_hand[e > 0.35f ? 1 : 0];
    u64 col = GS_SETREG_RGBAQ(0x80,0x80,0x80,0x80,0);
    if(!left){ gsKit_prim_sprite_texture(g, t, x1,y1, 0,0,   x2,y2, 128,128, 0, col); }
    else     { gsKit_prim_sprite_texture(g, t, x1,y1, 128,0, x2,y2, 0,128,   0, col); }
    if(y2 < SH + 8){          /* o braco continua ate a borda de baixo */
        float ye = SH + 8;
        if(!left){ gsKit_prim_sprite_texture(g, t, x1,y2-1, 0,126.5f,   x2,ye, 128,127.5f, 0, col); }
        else     { gsKit_prim_sprite_texture(g, t, x1,y2-1, 128,126.5f, x2,ye, 0,127.5f,   0, col); }
    }
}

static void draw_crosshair(void){
    float cx = SW*0.5f, cy = SH*0.5f;
    u64 c = GS_SETREG_RGBAQ(255,255,255,0x50,0);
    gsKit_prim_sprite(g, cx-1, cy-6, cx+1, cy-2, 0, c);
    gsKit_prim_sprite(g, cx-1, cy+2, cx+1, cy+6, 0, c);
    gsKit_prim_sprite(g, cx-6, cy-1, cx-2, cy+1, 0, c);
    gsKit_prim_sprite(g, cx+2, cy-1, cx+6, cy+1, 0, c);
}

static void render(void){
    update_camera_basis();
    gsKit_set_primalpha(g, BLEND_NORMAL, 0);
    gsKit_clear(g, GS_SETREG_RGBAQ(HZ_R, HZ_G, HZ_B, 0x80, 0));
    draw_sky();
    draw_ground();
    draw_rocks();
    draw_particles();
    draw_crosshair();
    /* a mao que esta socando fica por cima da outra */
    if(punchL.active && !punchR.active){ draw_hand(&punchR, 0); draw_hand(&punchL, 1); }
    else { draw_hand(&punchL, 1); draw_hand(&punchR, 0); }
    gsKit_queue_exec(g);
    gsKit_sync_flip(g);
}

/*---------------------------------------------------------------*/
int main(int argc, char *argv[])
{
    (void)argc; (void)argv;

    pad_setup();

    dmaKit_init(D_CTRL_RELE_OFF, D_CTRL_MFD_OFF, D_CTRL_STS_UNSPEC,
                D_CTRL_STD_OFF, D_CTRL_RCYC_8, 1 << DMA_CHANNEL_GIF);
    dmaKit_chan_init(DMA_CHANNEL_GIF);

    g = gsKit_init_global();            /* NTSC/PAL detectado automaticamente */
    g->ZBuffering = GS_SETTING_OFF;
    g->DoubleBuffering = GS_SETTING_ON;
    g->PrimAlphaEnable = GS_SETTING_ON;
    gsKit_init_screen(g);
    gsKit_set_clamp(g, GS_CMODE_REPEAT);
    gsKit_mode_switch(g, GS_ONESHOT);
    gsKit_set_primalpha(g, BLEND_NORMAL, 0);

    SW = (float)g->Width; SH = (float)g->Height;
    FOCAL = (SH*0.5f) / tanf(FOV_V*0.5f);
    KX = (SW*0.5f)/FOCAL * 1.08f;
    KY = (SH*0.5f)/FOCAL * 1.08f;

    gen_ground(); gen_rock(); gen_sky(); gen_dust(); gen_hand(0); gen_hand(1);
    gsKit_texture_upload(g, &tex_ground);
    gsKit_texture_upload(g, &tex_rock);
    gsKit_texture_upload(g, &tex_sky);
    gsKit_texture_upload(g, &tex_dust);
    gsKit_texture_upload(g, &tex_hand[0]);
    gsKit_texture_upload(g, &tex_hand[1]);

    /* comeca olhando para algumas pedras */
    cam_x = 13.0f; cam_z = 15.0f; cam_yaw = 0.0f;

    while(1){
        update_game();
        render();
        frame++;
    }
    return 0;
}
