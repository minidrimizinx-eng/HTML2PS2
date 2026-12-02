#!/usr/bin/env python3
"""Junta runtime/prelude/*.js e gera runtime/prelude_js.h

v2.1.1: economia de memoria no PS2
  * o prelude vai COMPRIMIDO (zlib) dentro do runtime.elf e e descomprimido so durante o boot
    (antes os ~765 KB de texto ficavam na RAM o tempo todo);
  * trechos marcados com  /*@chunk nome*/ ... /*@fimchunk*/  viram "pedacos sob demanda": saem do
    prelude principal e so sao compilados quando o jogo usa a API (ver __lazyLoad em 00_core.js).
    Assim um jogo 2D nao paga a memoria do WebGL, do indexedDB, das Web Animations etc.
"""
import glob, os, re, zlib
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'runtime')
parts = sorted(glob.glob(os.path.join(root, 'prelude', '*.js')))
src = '(function(){\n' + '\n'.join(open(p, encoding='utf-8').read() for p in parts) + '\n})();\n'

CH = re.compile(r'/\*@chunk ([A-Za-z0-9_]+)\*/(.*?)/\*@fimchunk\*/', re.S)
chunks = []
def take(m):
    name, body = m.group(1), m.group(2)
    if any(n == name for n, _ in chunks): raise SystemExit('chunk repetido: ' + name)
    chunks.append((name, body))
    return '/* [chunk %s: carregado sob demanda] */' % name
main = CH.sub(take, src)
if '/*@chunk' in main or '/*@fimchunk' in main: raise SystemExit('marcador de chunk sem par')

# copia legivel (para depuracao / simulador)
open(os.path.join(root, 'prelude.js'), 'w', encoding='utf-8').write(main)
for n, b in chunks:
    open(os.path.join(root, 'prelude_chunk_%s.js' % n), 'w', encoding='utf-8').write(b)

def carr(name, data):
    out = ['static const unsigned char %s[%d] = {' % (name, len(data))]
    for i in range(0, len(data), 32):
        out.append(','.join(str(b) for b in data[i:i + 32]) + ',')
    out.append('};')
    return '\n'.join(out)

raw = main.encode('utf-8')
z = zlib.compress(raw, 9)
h = ['/* gerado por tools/embed.py - nao edite */',
     '#define PRELUDE_RAW_LEN %d' % len(raw),
     carr('prelude_z', z)]
tot_raw, tot_z = len(raw), len(z)
for i, (n, b) in enumerate(chunks):
    r = b.encode('utf-8'); cz = zlib.compress(r, 9)
    h.append(carr('chunk_z_%d' % i, cz))
    tot_raw += len(r); tot_z += len(cz)
h.append('typedef struct { const char *name; const unsigned char *z; int zlen; int len; } PreludeChunk;')
h.append('static const PreludeChunk prelude_chunks[] = {')
for i, (n, b) in enumerate(chunks):
    h.append('  { "%s", chunk_z_%d, (int)sizeof(chunk_z_%d), %d },' % (n, i, i, len(b.encode('utf-8'))))
h.append('  { 0, 0, 0, 0 }')
h.append('};')
open(os.path.join(root, 'prelude_js.h'), 'w').write('\n'.join(h) + '\n')
print('prelude: %d bytes (%d comprimido) de %d arquivos; %d chunks sob demanda: %s' % (
    len(raw), len(z), len(parts), len(chunks), ', '.join('%s=%dK' % (n, len(b) // 1024) for n, b in chunks)))
print('total no ELF: %d KB (antes: %d KB sem compressao)' % (tot_z // 1024, tot_raw // 1024))
