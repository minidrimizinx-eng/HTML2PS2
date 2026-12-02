/* backend.h - interface entre o runtime e o "hardware" (PS2 real ou simulador de PC) */
#ifndef H2P_BACKEND_H
#define H2P_BACKEND_H
#include <stddef.h>

/* inicializa video/controle; devolve o tamanho da tela */
void   be_init(int *w, int *h);
/* liga o video; zbuf = 1 reserva o Z-buffer do GS (jogos WebGL). Chamado uma vez, depois de be_init */
void   be_video(int zbuf);
/* comeca um quadro limpando a tela com a cor (0..255) */
void   be_begin(int r, int g, int b);
/* termina o quadro: envia tudo para a GPU e espera o vsync */
void   be_end(void);

/* triangulo com cor por vertice. xy[6], rgba[12] (0..255) */
void   be_tri(const float *xy, const unsigned char *rgba);
/* quad texturizado: xy[8] = TL,TR,BR,BL ; uv[4] = u0,v0,u1,v1 em pixels da textura
   flags: 1 = filtro suave (linear), 2 = repetir (pattern) */
void   be_texquad(int tex, const float *xy, const float *uv, const unsigned char *rgba, int flags);
/* triangulos 3D (WebGL): v = [x, y, z(0..1, 0 = perto), q(1/w), r, g, b, a (0..255), s, t (0..1)] * 3 * n
   tex = -1 sem textura. flags: 1 linear, 2 repetir, 4 teste de Z, 8 grava Z,
   bits 4-6 = mistura (0 normal, 1 opaco, 2 aditivo com alpha, 3 aditivo), 128 = teste de alpha (>= 0.5) */
void   be_tris3d(const float *v, int n, int tex, int flags);
/* limpa o Z-buffer num retangulo (pixels de tela, inclusivo) */
void   be_zclear(int x0, int y0, int x1, int y1);
/* recorte (scissor) em pixels de tela, inclusivo */
void   be_scissor(int x0, int y0, int x1, int y1);

/* textura RGBA (alpha 0..128, padrao do GS). pixels alinhados em 128 bytes, stride em pixels.
   O backend NAO copia: o buffer precisa continuar vivo. */
int    be_tex_new(int w, int h, int stride, void *pixels);
void   be_tex_free(int id);
/* textura 16 bits (RGBA 5551: bit 15 = opaca), mesmo contrato da be_tex_new */
int    be_tex_new16(int w, int h, int stride, void *pixels);

/* controle: devolve 1 se conectado. botoes = mascara ativa-alta (bits do libpad do PS2) */
int    be_pad(int port, int *buttons, int *lx, int *ly, int *rx, int *ry);
double be_now_ms(void);
void   be_log(const char *s);
#define H2P_VERSION "v2.1.1 NEXT"
void   be_fatal(const char *msg);      /* mostra o erro na tela e para */
void   be_stage(const char *s);        /* etapa atual (aparece na tela de travamento) */
void   be_busy(int on);                /* 1 = trabalho longo esperado (pausa o watchdog) */

/* carrega o GAME.PAK inteiro (buffer alinhado em 128). NULL se nao achar */
unsigned char *be_load_pak(size_t *size, int argc, char **argv);

/* audio: liga a saida estereo 16 bits na taxa pedida; render(out, quadros) e chamado pela
   thread de audio (com a trava). Devolve 0 se nao houver audio. */
int    be_audio_start(int rate, void (*render)(short *out, int frames));
void   be_audio_lock(void);
void   be_audio_unlock(void);
int    be_audio_underruns(void);
/* quadros por segundo alvo: 60, 30 ou 20 (espera vblanks extras no be_end) */
const char *be_audio_error(void);
void   be_set_fps(int fps);

/* salvamento (localStorage) */
int    be_save(const char *key, const char *data, size_t len);
char  *be_load(const char *key, size_t *len);   /* malloc; NULL se nao existir */
#endif
