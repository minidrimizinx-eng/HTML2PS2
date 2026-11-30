#ifndef MOCK_H
#define MOCK_H
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
typedef uint8_t u8; typedef uint16_t u16; typedef uint32_t u32; typedef uint64_t u64;
typedef struct { int Width, Height, Mode, ZBuffering, DoubleBuffering, PrimAlphaEnable, PSM; u64 PrimAlpha; } GSGLOBAL;
typedef struct { int Width, Height, PSM, Filter, TBW; u32 *Mem; u32 Vram; } GSTEXTURE;
typedef struct { struct { int r,g,b,a; float q; } rgbaq; struct { float s,t; } stq; struct { float x,y; } xyz2; } GSPRIMSTQPOINT;
#define GS_PSM_CT32 0
#define GS_FILTER_NEAREST 0
#define GS_FILTER_LINEAR 1
#define GSKIT_ALLOC_USERBUFFER 1
#define GS_SETTING_ON 1
#define GS_SETTING_OFF 0
#define GS_CMODE_REPEAT 0
#define GS_ONESHOT 1
#define D_CTRL_RELE_OFF 0
#define D_CTRL_MFD_OFF 0
#define D_CTRL_STS_UNSPEC 0
#define D_CTRL_STD_OFF 0
#define D_CTRL_RCYC_8 0
#define DMA_CHANNEL_GIF 2
#define GS_SETREG_RGBAQ(r,g,b,a,q) ((u64)((r)&0xff)|((u64)((g)&0xff)<<8)|((u64)((b)&0xff)<<16)|((u64)((a)&0xff)<<24))
static inline int dmaKit_init(u32 a,u32 b,u32 c,u32 d,u32 e,u16 f){return 0;}
static inline int dmaKit_chan_init(u32 c){return 0;}
static inline void *memalign(size_t a,size_t n){ void*p=0; posix_memalign(&p,a,n); return p; }
GSGLOBAL *gsKit_init_global(void);
/* igual ao gsKit real: init_screen grava GS_BLEND_BACK2FRONT (0x01) no registrador ALPHA */
static inline void gsKit_init_screen(GSGLOBAL*g){ g->PrimAlpha = 0x01; }
#define GS_SETREG_ALPHA(A,B,C,D,FIX) ((u64)(A)|((u64)(B)<<2)|((u64)(C)<<4)|((u64)(D)<<6)|((u64)(FIX)<<32))
static inline void gsKit_set_primalpha(GSGLOBAL*g,u64 a,int pabe){ g->PrimAlpha = a; }
static inline void gsKit_set_clamp(GSGLOBAL*g,int m){}
static inline void gsKit_mode_switch(GSGLOBAL*g,int m){}
static inline u32 gsKit_vram_alloc(GSGLOBAL*g,u32 s,int t){ static u32 v=0; u32 r=v; v+=s; return r; }
static inline u32 gsKit_texture_size(int w,int h,int psm){ return w*h*4; }
static inline void gsKit_texture_upload(GSGLOBAL*g,GSTEXTURE*t){}
void gsKit_clear(GSGLOBAL*g,u64 c);
void gsKit_prim_sprite(GSGLOBAL*g,float x1,float y1,float x2,float y2,int z,u64 c);
void gsKit_prim_sprite_texture(GSGLOBAL*g,GSTEXTURE*t,float x1,float y1,float u1,float v1,float x2,float y2,float u2,float v2,int z,u64 c);
void gsKit_prim_list_triangle_goraud_texture_stq_3d(GSGLOBAL*g,GSTEXTURE*t,int count,const GSPRIMSTQPOINT*v);
void gsKit_queue_exec(GSGLOBAL*g);
void gsKit_sync_flip(GSGLOBAL*g);
typedef struct { int r,g,b,a; float q; } RGBAQ_T; typedef struct { float s,t; } STQ_T; typedef struct { float x,y; } XY_T;
#define color_to_RGBAQ(r,g,b,a,q) ((typeof(((GSPRIMSTQPOINT*)0)->rgbaq)){(r),(g),(b),(a),(q)})
#define vertex_to_STQ(s,t) ((typeof(((GSPRIMSTQPOINT*)0)->stq)){(s),(t)})
#define vertex_to_XYZ2(gg,x,y,z) ((typeof(((GSPRIMSTQPOINT*)0)->xyz2)){(x),(y)})
/* sif/pad */
static inline void SifInitRpc(int m){}
static inline int SifLoadModule(const char*p,int a,void*b){return 0;}
#define PAD_LEFT 0x0080
#define PAD_DOWN 0x0040
#define PAD_RIGHT 0x0020
#define PAD_UP 0x0010
#define PAD_SQUARE 0x8000
#define PAD_CROSS 0x4000
#define PAD_CIRCLE 0x2000
#define PAD_TRIANGLE 0x1000
#define PAD_R1 0x0800
#define PAD_L1 0x0400
#define PAD_R2 0x0200
#define PAD_L2 0x0100
#define PAD_STATE_DISCONN 0
#define PAD_STATE_FINDCTP1 2
#define PAD_STATE_STABLE 6
#define PAD_MODETABLE 4
#define PAD_MMODE_DUALSHOCK 1
#define PAD_MMODE_LOCK 3
struct padButtonStatus { unsigned char ok, mode; unsigned short btns; unsigned char rjoy_h,rjoy_v,ljoy_h,ljoy_v; };
static inline int padInit(int m){return 1;}
static inline int padPortOpen(int p,int s,void*b){return 1;}
static inline int padGetState(int p,int s){return PAD_STATE_STABLE;}
static inline int padInfoMode(int p,int s,int a,int b){return 2;}
static inline int padSetMainMode(int p,int s,int a,int b){return 1;}
unsigned char padRead(int p,int s,struct padButtonStatus*d);
#endif
