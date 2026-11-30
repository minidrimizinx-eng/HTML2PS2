/* Rasterizador de software que imita o GS do PS2 (modulacao 0x80, blend (Cs-Cd)*As+Cd, STQ) */
#include "inc/mock.h"
#include <stdio.h>
#include <math.h>
#define W 640
#define H 448
static float fb[H][W][3];
static GSGLOBAL G = {640,448,2,0,1,1,0,0x01};
static int fno = 0;
GSGLOBAL *gsKit_init_global(void){ return &G; }

/* Blend do GS: Cor = (A - B) * C / 128 + D, decodificado do registrador ALPHA */
static void blend(int x,int y,float r,float g,float b,float a){
    if(x<0||x>=W||y<0||y>=H) return;
    if(a>255) a=255;
    float *d=fb[y][x], src[3]={r,g,b};
    if(!G.PrimAlphaEnable){ d[0]=fminf(255,r); d[1]=fminf(255,g); d[2]=fminf(255,b); return; }
    u64 R=G.PrimAlpha; int A=R&3, B=(R>>2)&3, C=(R>>4)&3, D=(R>>6)&3; float FIX=(float)((R>>32)&0xFF);
    float k = (C==0? a : C==1? 128.0f : FIX)/128.0f;   /* Ad: framebuffer sem alpha -> 1.0 */
    for(int i=0;i<3;i++){
        float va = A==0?src[i]:A==1?d[i]:0, vb = B==0?src[i]:B==1?d[i]:0, vd = D==0?src[i]:D==1?d[i]:0;
        float o=(va-vb)*k+vd; d[i]=fminf(255,fmaxf(0,o));
    }
}
static void texel(GSTEXTURE*t,int x,int y,float*o){
    x=((x%t->Width)+t->Width)%t->Width; y=((y%t->Height)+t->Height)%t->Height;
    u32 c=t->Mem[y*t->Width+x]; o[0]=c&255; o[1]=(c>>8)&255; o[2]=(c>>16)&255; o[3]=(c>>24)&255;
}
static void sample(GSTEXTURE*t,float u,float v,float*o){ /* u,v em texels */
    if(t->Filter==GS_FILTER_NEAREST){ texel(t,(int)floorf(u),(int)floorf(v),o); return; }
    u-=0.5f; v-=0.5f; int x=(int)floorf(u), y=(int)floorf(v); float fx=u-x, fy=v-y; float a[4],b[4],c[4],d[4];
    texel(t,x,y,a); texel(t,x+1,y,b); texel(t,x,y+1,c); texel(t,x+1,y+1,d);
    for(int i=0;i<4;i++) o[i]=(a[i]*(1-fx)+b[i]*fx)*(1-fy)+(c[i]*(1-fx)+d[i]*fx)*fy;
}
void gsKit_clear(GSGLOBAL*g,u64 c){ for(int y=0;y<H;y++)for(int x=0;x<W;x++) blend(x,y,c&255,(c>>8)&255,(c>>16)&255,(c>>24)&255); }
void gsKit_prim_sprite(GSGLOBAL*g,float x1,float y1,float x2,float y2,int z,u64 c){
    for(int y=(int)ceilf(y1);y<(int)ceilf(y2);y++)for(int x=(int)ceilf(x1);x<(int)ceilf(x2);x++)
        blend(x,y,c&255,(c>>8)&255,(c>>16)&255,(c>>24)&255);
}
void gsKit_prim_sprite_texture(GSGLOBAL*g,GSTEXTURE*t,float x1,float y1,float u1,float v1,float x2,float y2,float u2,float v2,int z,u64 c){
    float cr=c&255,cg=(c>>8)&255,cb=(c>>16)&255,ca=(c>>24)&255;
    for(int y=(int)ceilf(y1);y<(int)ceilf(y2);y++){ if(y<0||y>=H) continue;
      for(int x=(int)ceilf(x1);x<(int)ceilf(x2);x++){ if(x<0||x>=W) continue;
        float u=u1+(u2-u1)*((x+0.5f-x1)/(x2-x1)), v=v1+(v2-v1)*((y+0.5f-y1)/(y2-y1)); float tc[4];
        if(u>=t->Width) u=t->Width-0.01f; if(v>=t->Height) v=t->Height-0.01f;
        sample(t,u,v,tc);
        blend(x,y,fminf(255,tc[0]*cr/128),fminf(255,tc[1]*cg/128),fminf(255,tc[2]*cb/128),tc[3]*ca/128);
      }}
}
static int gs_range_err=0;
void gsKit_prim_list_triangle_goraud_texture_stq_3d(GSGLOBAL*g,GSTEXTURE*t,int count,const GSPRIMSTQPOINT*v){
    for(int i=0;i+2<count;i+=3){
        const GSPRIMSTQPOINT *A=&v[i],*B=&v[i+1],*C=&v[i+2];
        float x0=A->xyz2.x,y0=A->xyz2.y,x1=B->xyz2.x,y1=B->xyz2.y,x2=C->xyz2.x,y2=C->xyz2.y;
        for(int k=0;k<3;k++){ float xx=v[i+k].xyz2.x, yy=v[i+k].xyz2.y; if(xx<-2000||xx>2600||yy<-2000||yy>2400) gs_range_err++; }
        float area=(x1-x0)*(y2-y0)-(x2-x0)*(y1-y0); if(fabsf(area)<1e-6f) continue;
        int minx=(int)fmaxf(0,floorf(fminf(x0,fminf(x1,x2)))), maxx=(int)fminf(W-1,ceilf(fmaxf(x0,fmaxf(x1,x2))));
        int miny=(int)fmaxf(0,floorf(fminf(y0,fminf(y1,y2)))), maxy=(int)fminf(H-1,ceilf(fmaxf(y0,fmaxf(y1,y2))));
        for(int y=miny;y<=maxy;y++)for(int x=minx;x<=maxx;x++){
            float px=x+0.5f,py=y+0.5f;
            float w0=((x1-px)*(y2-py)-(x2-px)*(y1-py))/area, w1=((x2-px)*(y0-py)-(x0-px)*(y2-py))/area, w2=1-w0-w1;
            if(w0<0||w1<0||w2<0) continue;
            float S=w0*A->stq.s+w1*B->stq.s+w2*C->stq.s, T=w0*A->stq.t+w1*B->stq.t+w2*C->stq.t, Q=w0*A->rgbaq.q+w1*B->rgbaq.q+w2*C->rgbaq.q;
            float r=w0*A->rgbaq.r+w1*B->rgbaq.r+w2*C->rgbaq.r, gg=w0*A->rgbaq.g+w1*B->rgbaq.g+w2*C->rgbaq.g;
            float b=w0*A->rgbaq.b+w1*B->rgbaq.b+w2*C->rgbaq.b, a=w0*A->rgbaq.a+w1*B->rgbaq.a+w2*C->rgbaq.a;
            float tc[4]; sample(t,S/Q*t->Width,T/Q*t->Height,tc);
            blend(x,y,fminf(255,tc[0]*r/128),fminf(255,tc[1]*gg/128),fminf(255,tc[2]*b/128),tc[3]*a/128);
        }
    }
}
void gsKit_queue_exec(GSGLOBAL*g){}
static int want(int f){ const char*s=getenv("SAVE"); char buf[512]; if(!s) return 0; strncpy(buf,s,511); buf[511]=0;
    for(char*p=strtok(buf,",");p;p=strtok(0,",")) if(atoi(p)==f) return 1; return 0; }
void gsKit_sync_flip(GSGLOBAL*g){
    if(want(fno)){ char n[64]; sprintf(n,"out/f%04d.ppm",fno); FILE*f=fopen(n,"wb"); fprintf(f,"P6 %d %d 255\n",W,H);
        for(int y=0;y<H;y++)for(int x=0;x<W;x++){ unsigned char c[3]={fb[y][x][0],fb[y][x][1],fb[y][x][2]}; fwrite(c,1,3,f);} fclose(f); }
    fno++;
    int maxf=atoi(getenv("MAXF")?getenv("MAXF"):"200");
    if(fno>maxf){ fprintf(stderr,"frames=%d gs_range_err=%d\n",fno,gs_range_err); exit(0); }
}
/* roteiro de controle */
unsigned char padRead(int p,int s,struct padButtonStatus*d){
    int f=fno; unsigned short b=0; int lx=128,ly=128,rx=128,ry=128;
    const char*sc=getenv("SCN"); int scn=sc?atoi(sc):0;
    if(scn==0){
        if(f>=60&&f<130){ ly=0; rx=170; }            /* anda pra frente girando */
        if(f==140) b|=PAD_CROSS;                     /* soco direito */
        if(f==170) b|=PAD_SQUARE;                    /* soco esquerdo */
        if(f>=190&&f<215) ry=20;                     /* olha pra cima */
        if(f>=230&&f<300){ ly=0; b|=PAD_TRIANGLE; }  /* corre */
    } else if(scn==1){ /* vira ate encontrar pedra perto e anda/soca */
        if(f>=45&&f<75) ly=0;
        if(f==80) b|=PAD_CROSS;
        if(f==100) b|=PAD_SQUARE;
    }
    d->ok=0; d->mode=0x73; d->btns=0xFFFF^b; d->ljoy_h=lx; d->ljoy_v=ly; d->rjoy_h=rx; d->rjoy_v=ry;
    return 1;
}
