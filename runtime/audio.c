/* audio.c - mixer de som do HTML2PS2 (comum ao PS2 e ao simulador). Incluido por main.c.
 *
 * Sons do GAME.PAK (kind 2) chegam do compilador em IMA ADPCM 4 bits, blocos de AU_BLK quadros
 * por canal: [pred s16][indice u8][0] + AU_BLK/2 bytes. Sons criados pelo jogo em tempo de
 * execucao (WAV em data: URI, AudioBuffer preenchido pelo JS) ficam em PCM 16 bits.
 * O mixer roda numa thread propria no PS2 (acordada a cada vblank) e entrega PCM estereo
 * 16 bits ao audsrv. Toda alteracao nas vozes passa por be_audio_lock/unlock. */

#define AU_BLK   1024
#define AU_MAXV  32
#define AU_MAXS  1024

typedef struct {
    int used, kind;                 /* kind 1 = IMA do pak, 2 = PCM16 (malloc) */
    int rate, ch, frames;
    const unsigned char *data;      /* IMA */
    short *pcm;                     /* PCM16 intercalado */
    int ent;                        /* entrada do pak (kind 1) */
} Snd;
static Snd snds[AU_MAXS];

typedef struct {
    int used, gen, type;            /* type 0 = buffer, 1 = oscilador */
    int snd, paused;
    unsigned long long pos, step;   /* posicao e passo em quadros, ponto fixo 32.32 */
    int loop; unsigned int lstart, lend, endf;
    float vl, vr, tl, tr;           /* ganho atual e alvo (esq/dir) */
    int wave; unsigned int phase, dphase;
    int cblk; short cache[2][AU_BLK + 1];
} Voice;
static Voice voices[AU_MAXV];
static int au_rate = 0, au_on = 0, au_gen = 1;
static float au_master = 1.0f;
static volatile int au_peak_voices = 0;

static const short ima_step[89] = {7,8,9,10,11,12,13,14,16,17,19,21,23,25,28,31,34,37,41,45,50,55,60,66,73,80,88,97,107,118,
    130,143,157,173,190,209,230,253,279,307,337,371,408,449,494,544,598,658,724,796,876,963,1060,1166,1282,1411,1552,
    1707,1878,2066,2272,2499,2749,3024,3327,3660,4026,4428,4871,5358,5894,6484,7132,7845,8630,9493,10442,11487,12635,
    13899,15289,16818,18500,20350,22385,24623,27086,29794,32767};
static const signed char ima_idx[16] = {-1,-1,-1,-1,2,4,6,8,-1,-1,-1,-1,2,4,6,8};

static void ima_decode(const unsigned char *b, int n, short *out){
    int pred = (short)(b[0] | (b[1] << 8)), idx = b[2];
    if(idx > 88) idx = 88;
    b += 4;
    for(int i = 0; i < n; i++){
        int nib = (i & 1) ? (b[i >> 1] >> 4) : (b[i >> 1] & 15);
        int st = ima_step[idx], diff = st >> 3;
        if(nib & 1) diff += st >> 2;
        if(nib & 2) diff += st >> 1;
        if(nib & 4) diff += st;
        if(nib & 8) pred -= diff; else pred += diff;
        if(pred > 32767) pred = 32767; else if(pred < -32768) pred = -32768;
        idx += ima_idx[nib]; if(idx < 0) idx = 0; else if(idx > 88) idx = 88;
        out[i] = (short)pred;
    }
}

static inline int au_blkbytes(const Snd *s){ return s->ch * (4 + AU_BLK / 2); }
static int au_nblocks(const Snd *s){ return (s->frames + AU_BLK - 1) / AU_BLK; }

static void voice_fill(Voice *v, const Snd *s, int blk){
    int nb = au_nblocks(s), bb = au_blkbytes(s);
    for(int c = 0; c < s->ch && c < 2; c++){
        const unsigned char *b = s->data + (size_t)blk * bb + c * (4 + AU_BLK / 2);
        ima_decode(b, AU_BLK, v->cache[c]);
        if(blk + 1 < nb){ short t; ima_decode(s->data + (size_t)(blk + 1) * bb + c * (4 + AU_BLK / 2), 1, &t); v->cache[c][AU_BLK] = t; }
        else v->cache[c][AU_BLK] = v->cache[c][AU_BLK - 1];
    }
    v->cblk = blk;
}

static short sine_tab[1024];
static void au_tables(void){
    for(int i = 0; i < 1024; i++) sine_tab[i] = (short)(sinf(i * (float)(2 * M_PI / 1024)) * 32767.0f);
}

/* mistura n quadros estereo em out (chamado pela thread de audio, com a trava) */
static int au_acc[2 * 2048];
static void au_render(short *out, int n){
    while(n > 0){
        int m = n > 2048 ? 2048 : n;
        memset(au_acc, 0, sizeof(int) * 2 * m);
        int active = 0;
        for(int vi = 0; vi < AU_MAXV; vi++){
            Voice *v = &voices[vi];
            if(!v->used || v->paused) continue;
            active++;
            float vl = v->vl, vr = v->vr, dl = (v->tl - vl) / m, dr = (v->tr - vr) / m;
            int *acc = au_acc;
            if(v->type == 1){
                unsigned int ph = v->phase, dp = v->dphase;
                for(int i = 0; i < m; i++){
                    int s;
                    switch(v->wave){
                    case 1: s = (ph < 0x80000000u) ? 22000 : -22000; break;                   /* quadrada */
                    case 2: s = (int)(ph >> 16) - 32768; s = s * 3 / 4; break;                /* dente de serra */
                    case 3: { int t = (int)(ph >> 15); s = t < 65536 ? t - 32768 : 98303 - t; break; } /* triangulo */
                    default: s = sine_tab[ph >> 22];
                    }
                    acc[0] += (int)(s * vl); acc[1] += (int)(s * vr); acc += 2;
                    ph += dp; vl += dl; vr += dr;
                }
                v->phase = ph;
            } else {
                Snd *s = &snds[v->snd];
                if(!s->used){ v->used = 0; continue; }
                unsigned int endf = v->endf ? v->endf : (unsigned int)s->frames;
                if(endf > (unsigned int)s->frames) endf = s->frames;
                unsigned int le = v->lend && v->lend <= (unsigned int)s->frames ? v->lend : (unsigned int)s->frames;
                for(int i = 0; i < m; i++){
                    unsigned int f = (unsigned int)(v->pos >> 32);
                    if(v->loop){
                        if(f >= le){ unsigned int len = le > v->lstart ? le - v->lstart : 0; if(!len){ v->used = 0; break; } f = v->lstart + (f - v->lstart) % len; v->pos = ((unsigned long long)f << 32) | (v->pos & 0xffffffffu); }
                    } else if(f >= endf){ v->used = 0; break; }
                    int frac = (int)((v->pos >> 16) & 0xffff), a, b, l, r;
                    if(s->kind == 1){
                        int blk = f / AU_BLK, o = f % AU_BLK;
                        if(blk != v->cblk) voice_fill(v, s, blk);
                        a = v->cache[0][o]; b = v->cache[0][o + 1]; l = a + (((b - a) * frac) >> 16);
                        if(s->ch > 1){ a = v->cache[1][o]; b = v->cache[1][o + 1]; r = a + (((b - a) * frac) >> 16); } else r = l;
                    } else {
                        unsigned int f2 = f + 1 < (unsigned int)s->frames ? f + 1 : f;
                        if(s->ch > 1){
                            a = s->pcm[f * 2]; b = s->pcm[f2 * 2]; l = a + (((b - a) * frac) >> 16);
                            a = s->pcm[f * 2 + 1]; b = s->pcm[f2 * 2 + 1]; r = a + (((b - a) * frac) >> 16);
                        } else { a = s->pcm[f]; b = s->pcm[f2]; l = r = a + (((b - a) * frac) >> 16); }
                    }
                    acc[0] += (int)(l * vl); acc[1] += (int)(r * vr); acc += 2;
                    v->pos += v->step; vl += dl; vr += dr;
                }
            }
            v->vl = v->tl; v->vr = v->tr;
        }
        if(active > au_peak_voices) au_peak_voices = active;
        float mg = au_master;
        for(int i = 0; i < 2 * m; i++){
            int x = (int)(au_acc[i] * mg);
            out[i] = (short)(x > 32767 ? 32767 : x < -32768 ? -32768 : x);
        }
        out += 2 * m; n -= m;
    }
}

static void au_init(int rate){
    au_tables();
    memset(voices, 0, sizeof(voices));
    au_on = be_audio_start(rate, au_render);
    au_rate = au_on ? rate : 0;
    char b[96]; snprintf(b, sizeof b, au_on ? "audio: ligado (%d Hz)\n" : "audio: indisponivel (%d Hz) - jogo sem som\n", rate);
    be_log(b);
}
static void au_stop_all(void){
    be_audio_lock();
    for(int i = 0; i < AU_MAXV; i++) voices[i].used = 0;
    be_audio_unlock();
    for(int i = 0; i < AU_MAXS; i++) if(snds[i].used && snds[i].kind == 2){ free(snds[i].pcm); snds[i].used = 0; }
}
static int snd_alloc(void){
    for(int i = 0; i < AU_MAXS; i++) if(!snds[i].used){ memset(&snds[i], 0, sizeof(Snd)); return i; }
    return -1;
}
static inline void pan_gains(float g, float pan, float *l, float *r){
    if(pan < -1) pan = -1; if(pan > 1) pan = 1;
    *l = g * (pan > 0 ? 1 - pan : 1); *r = g * (pan < 0 ? 1 + pan : 1);
}
static inline int vid_of(int slot){ return slot | (voices[slot].gen << 6); }
static Voice *voice_get(int id){
    int slot = id & 63;
    if(id < 0 || slot >= AU_MAXV) return NULL;
    Voice *v = &voices[slot];
    return (v->used && v->gen == (id >> 6)) ? v : NULL;
}
static int voice_new(void){
    /* livre; senao rouba a voz que nao esta em loop mais antiga */
    for(int i = 0; i < AU_MAXV; i++) if(!voices[i].used) return i;
    for(int i = 0; i < AU_MAXV; i++) if(!voices[i].loop) return i;
    return 0;
}

/* --------- funcoes para o JavaScript --------- */
/* sndLoad(nome) -> id (som do GAME.PAK) */
FN(n_sndLoad){
    const char *s = JS_ToCString(c, argv[0]); if(!s) return JS_NewInt32(c, -1);
    PakEntry *e = pak_find(s); JS_FreeCString(c, s);
    if(!e || e->kind != 2) return JS_NewInt32(c, -1);
    int ei = (int)(e - ents);
    for(int i = 0; i < AU_MAXS; i++) if(snds[i].used && snds[i].kind == 1 && snds[i].ent == ei) return JS_NewInt32(c, i);
    int id = snd_alloc(); if(id < 0) return JS_NewInt32(c, -1);
    Snd *sn = &snds[id];
    sn->used = 1; sn->kind = 1; sn->ent = ei; sn->rate = e->w; sn->ch = e->h; sn->frames = e->dw; sn->data = pak + e->off;
    if(sn->ch < 1 || sn->ch > 2 || sn->rate <= 0){ sn->used = 0; return JS_NewInt32(c, -1); }
    return JS_NewInt32(c, id);
}
static int snd_from_s16(short *pcm, int frames, int ch, int rate){
    int id = snd_alloc(); if(id < 0){ free(pcm); return -1; }
    Snd *sn = &snds[id];
    sn->used = 1; sn->kind = 2; sn->pcm = pcm; sn->frames = frames; sn->ch = ch; sn->rate = rate;
    return id;
}
/* sndF32(Float32Array intercalado, canais, taxa) -> id */
FN(n_sndF32){
    size_t bytes = 0; float *f = (float*)typed_ptr(argv[0], &bytes);
    int ch = argi(argv, 1), rate = argi(argv, 2);
    if(!f || ch < 1 || ch > 2 || rate <= 0) return JS_NewInt32(c, -1);
    int frames = (int)(bytes / sizeof(float) / ch);
    if(frames <= 0) frames = 1;
    short *p = (short*)malloc((size_t)frames * ch * 2); if(!p) return JS_NewInt32(c, -1);
    for(int i = 0; i < frames * ch; i++){
        float x = (size_t)i * sizeof(float) < bytes ? f[i] : 0; if(!(x == x)) x = 0;
        if(x > 1) x = 1; if(x < -1) x = -1; p[i] = (short)(x * 32767.0f);
    }
    return JS_NewInt32(c, snd_from_s16(p, frames, ch, rate));
}
static inline uint32_t rd16(const unsigned char *p){ return p[0] | (p[1] << 8); }
/* sndWav(ArrayBuffer | typed | "data:audio/wav;base64,...") -> id (PCM 8/16/24/32, float 32) */
FN(n_sndWav){
    unsigned char *bytes = NULL; size_t nb = 0; int own = 0;
    if(JS_IsString(argv[0])){
        size_t sl; const char *s = JS_ToCStringLen(c, &sl, argv[0]); if(!s) return JS_NewInt32(c, -1);
        const char *comma = memchr(s, ',', sl);
        if(!comma){ JS_FreeCString(c, s); return JS_NewInt32(c, -1); }
        const char *p = comma + 1; size_t left = sl - (size_t)(p - s);
        bytes = (unsigned char*)malloc(left * 3 / 4 + 4); own = 1;
        if(!bytes){ JS_FreeCString(c, s); return JS_NewInt32(c, -1); }
        unsigned int acc = 0; int bits = 0;
        for(size_t i = 0; i < left; i++){ int v = b64v((unsigned char)p[i]); if(v < 0) continue; acc = (acc << 6) | v; bits += 6; if(bits >= 8){ bits -= 8; bytes[nb++] = (unsigned char)(acc >> bits); } }
        JS_FreeCString(c, s);
    } else {
        bytes = (unsigned char*)typed_ptr(argv[0], &nb);
        if(!bytes){ JSValue ex = JS_GetException(c); JS_FreeValue(c, ex); size_t sz; bytes = JS_GetArrayBuffer(c, &sz, argv[0]); nb = sz; if(!bytes){ ex = JS_GetException(c); JS_FreeValue(c, ex); return JS_NewInt32(c, -1); } }
    }
    int id = -1;
    if(nb >= 44 && !memcmp(bytes, "RIFF", 4) && !memcmp(bytes + 8, "WAVE", 4)){
        int fmt = 0, ch = 0, rate = 0, bps = 0; const unsigned char *data = NULL; size_t dlen = 0;
        size_t p = 12;
        while(p + 8 <= nb){
            uint32_t len = rd32(bytes + p + 4);
            if(!memcmp(bytes + p, "fmt ", 4) && p + 24 <= nb){ fmt = rd16(bytes + p + 8); ch = rd16(bytes + p + 10); rate = rd32(bytes + p + 12); bps = rd16(bytes + p + 22); if(fmt == 0xFFFE && len >= 40 && p + 34 <= nb) fmt = rd16(bytes + p + 32); }
            else if(!memcmp(bytes + p, "data", 4)){ data = bytes + p + 8; dlen = len; if(p + 8 + dlen > nb) dlen = nb - p - 8; break; }
            p += 8 + len + (len & 1);
        }
        int bpsB = bps / 8;
        if(data && ch >= 1 && rate > 0 && bpsB >= 1 && bpsB <= 4 && (fmt == 1 || (fmt == 3 && bps == 32))){
            int frames = (int)(dlen / (bpsB * ch)), oc = ch > 2 ? 2 : ch;
            if(frames > 0){
                short *o = (short*)malloc((size_t)frames * oc * 2);
                if(o){
                    for(int i = 0; i < frames; i++) for(int k = 0; k < oc; k++){
                        const unsigned char *q = data + ((size_t)i * ch + k) * bpsB; int v;
                        if(fmt == 3){ float fv; memcpy(&fv, q, 4); if(!(fv == fv)) fv = 0; if(fv > 1) fv = 1; if(fv < -1) fv = -1; v = (int)(fv * 32767); }
                        else if(bpsB == 1) v = ((int)q[0] - 128) << 8;
                        else if(bpsB == 2) v = (short)rd16(q);
                        else if(bpsB == 3) v = (short)(q[1] | (q[2] << 8));
                        else v = (short)(q[2] | (q[3] << 8));
                        o[i * oc + k] = (short)v;
                    }
                    id = snd_from_s16(o, frames, oc, rate);
                }
            }
        }
    }
    if(own) free(bytes);
    return JS_NewInt32(c, id);
}
FN(n_sndFree){
    int id = argi(argv, 0);
    if(id < 0 || id >= AU_MAXS || !snds[id].used || snds[id].kind != 2) return JS_UNDEFINED;
    be_audio_lock();
    for(int i = 0; i < AU_MAXV; i++) if(voices[i].used && voices[i].type == 0 && voices[i].snd == id) voices[i].used = 0;
    snds[id].used = 0;
    be_audio_unlock();
    free(snds[id].pcm); snds[id].pcm = NULL;
    return JS_UNDEFINED;
}
/* sndInfo(id) -> [quadros, taxa, canais] */
FN(n_sndInfo){
    int id = argi(argv, 0);
    if(id < 0 || id >= AU_MAXS || !snds[id].used) return JS_NULL;
    JSValue a = JS_NewArray(c);
    JS_SetPropertyUint32(c, a, 0, JS_NewInt32(c, snds[id].frames));
    JS_SetPropertyUint32(c, a, 1, JS_NewInt32(c, snds[id].rate));
    JS_SetPropertyUint32(c, a, 2, JS_NewInt32(c, snds[id].ch));
    return a;
}
/* sndRead(id, canal) -> Float32Array (para getChannelData de sons decodificados; ate 1M quadros) */
FN(n_sndRead){
    int id = argi(argv, 0), ch = argi(argv, 1);
    if(id < 0 || id >= AU_MAXS || !snds[id].used) return JS_NULL;
    Snd *s = &snds[id]; if(ch >= s->ch) ch = s->ch - 1; if(ch < 0) ch = 0;
    int n = s->frames; if(n > (1 << 20)) n = 1 << 20;
    float *f = (float*)malloc((size_t)n * 4 + 4); if(!f) return JS_NULL;
    if(s->kind == 2){ for(int i = 0; i < n; i++) f[i] = s->pcm[i * s->ch + ch] / 32768.0f; }
    else {
        short tmp[AU_BLK]; int bb = au_blkbytes(s);
        for(int b = 0; b * AU_BLK < n; b++){
            ima_decode(s->data + (size_t)b * bb + ch * (4 + AU_BLK / 2), AU_BLK, tmp);
            for(int i = 0; i < AU_BLK && b * AU_BLK + i < n; i++) f[b * AU_BLK + i] = tmp[i] / 32768.0f;
        }
    }
    JSValue ab = JS_NewArrayBufferCopy(c, (const uint8_t*)f, (size_t)n * 4);
    free(f);
    return ab;
}
static unsigned long long rate_step(int src, double r){
    if(!au_rate) return 1ull << 32;
    double st = (double)src / au_rate * r;
    if(!(st > 0)) st = 0; if(st > 64) st = 64;
    return (unsigned long long)(st * 4294967296.0);
}
/* vPlay(snd, ganho, pan, velocidade, loop, inicio_s, loopIni_s, loopFim_s, duracao_s) -> voz */
FN(n_vPlay){
    if(!au_on) return JS_NewInt32(c, -1);
    int id = argi(argv, 0);
    if(id < 0 || id >= AU_MAXS || !snds[id].used) return JS_NewInt32(c, -1);
    Snd *s = &snds[id];
    float g = (float)argf(argv, 1), pan = (float)argf(argv, 2), l, r;
    double rt = argf(argv, 3), off = argf(argv, 5), ls = argf(argv, 6), lend = argf(argv, 7), dur = argf(argv, 8);
    pan_gains(g, pan, &l, &r);
    be_audio_lock();
    int slot = voice_new(); Voice *v = &voices[slot];
    v->used = 1; v->gen = (++au_gen) & 0x3ffff; v->type = 0; v->snd = id; v->paused = 0;
    if(off < 0) off = 0;
    v->pos = (unsigned long long)(off * s->rate * 4294967296.0);
    v->step = rate_step(s->rate, rt);
    v->loop = argi(argv, 4) ? 1 : 0;
    v->lstart = ls > 0 ? (unsigned int)(ls * s->rate) : 0;
    v->lend = lend > 0 ? (unsigned int)(lend * s->rate) : 0;
    v->endf = dur > 0 ? (unsigned int)((off + dur) * s->rate) : 0;
    v->vl = l; v->vr = r; v->tl = l; v->tr = r; v->cblk = -1;
    int vid = vid_of(slot);
    be_audio_unlock();
    return JS_NewInt32(c, vid);
}
/* vOsc(onda 0 seno 1 quadrada 2 serra 3 triangulo, freq, ganho, pan) -> voz */
FN(n_vOsc){
    if(!au_on) return JS_NewInt32(c, -1);
    int w = argi(argv, 0); double f = argf(argv, 1);
    float l, r; pan_gains((float)argf(argv, 2), (float)argf(argv, 3), &l, &r);
    be_audio_lock();
    int slot = voice_new(); Voice *v = &voices[slot];
    memset(v, 0, offsetof(Voice, cache));
    v->used = 1; v->gen = (++au_gen) & 0x3ffff; v->type = 1; v->wave = w & 3;
    v->dphase = (unsigned int)(fabs(f) / au_rate * 4294967296.0 > 4e9 ? 4e9 : fabs(f) / au_rate * 4294967296.0);
    v->vl = 0; v->vr = 0; v->tl = l; v->tr = r;     /* entra suave (sem estalo) */
    int vid = vid_of(slot);
    be_audio_unlock();
    return JS_NewInt32(c, vid);
}
/* vSet(voz, ganho, pan, velocidade_ou_freq) */
FN(n_vSet){
    int id = argi(argv, 0);
    float l, r; pan_gains((float)argf(argv, 1), (float)argf(argv, 2), &l, &r);
    double x = argf(argv, 3);
    be_audio_lock();
    Voice *v = voice_get(id);
    if(v){
        v->tl = l; v->tr = r;
        if(v->type == 1){ double d = fabs(x) / au_rate * 4294967296.0; v->dphase = (unsigned int)(d > 4e9 ? 4e9 : d); }
        else v->step = rate_step(snds[v->snd].rate, x);
    }
    be_audio_unlock();
    return JS_UNDEFINED;
}
FN(n_vLoop){
    int id = argi(argv, 0);
    be_audio_lock();
    Voice *v = voice_get(id); if(v) v->loop = argi(argv, 1) ? 1 : 0;
    be_audio_unlock();
    return JS_UNDEFINED;
}
FN(n_vStop){
    be_audio_lock();
    Voice *v = voice_get(argi(argv, 0)); if(v) v->used = 0;
    be_audio_unlock();
    return JS_UNDEFINED;
}
FN(n_vPause){
    be_audio_lock();
    Voice *v = voice_get(argi(argv, 0)); if(v) v->paused = argi(argv, 1) ? 1 : 0;
    be_audio_unlock();
    return JS_UNDEFINED;
}
/* vPos(voz) -> segundos dentro do som, ou -1 se terminou */
FN(n_vPos){
    double t = -1;
    be_audio_lock();
    Voice *v = voice_get(argi(argv, 0));
    if(v){ if(v->type == 0) t = (double)(v->pos >> 16) / 65536.0 / snds[v->snd].rate; else t = 0; }
    be_audio_unlock();
    return JS_NewFloat64(c, t);
}
FN(n_auMaster){ double m = argf(argv, 0); au_master = (float)(m < 0 ? 0 : m > 4 ? 4 : m); return JS_UNDEFINED; }
/* auInfo() -> [ligado, taxa, vozes ativas, pico de vozes, falhas de buffer] */
FN(n_auInfo){
    int act = 0; for(int i = 0; i < AU_MAXV; i++) if(voices[i].used) act++;
    JSValue a = JS_NewArray(c);
    JS_SetPropertyUint32(c, a, 0, JS_NewInt32(c, au_on));
    JS_SetPropertyUint32(c, a, 1, JS_NewInt32(c, au_rate));
    JS_SetPropertyUint32(c, a, 2, JS_NewInt32(c, act));
    JS_SetPropertyUint32(c, a, 3, JS_NewInt32(c, au_peak_voices));
    JS_SetPropertyUint32(c, a, 4, JS_NewInt32(c, be_audio_underruns()));
    au_peak_voices = act;
    return a;
}
FN(n_auErr){ return JS_NewString(c, be_audio_error()); }
FN(n_auStart){
    int r = argi(argv, 0);
    if(!au_on && r > 0) au_init(r);
    return JS_NewBool(c, au_on);
}
