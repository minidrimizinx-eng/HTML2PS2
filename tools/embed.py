#!/usr/bin/env python3
"""Junta runtime/prelude/*.js e gera runtime/prelude_js.h"""
import glob, os, sys
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'runtime')
parts = sorted(glob.glob(os.path.join(root, 'prelude', '*.js')))
src = '(function(){\n' + '\n'.join(open(p, encoding='utf-8').read() for p in parts) + '\n})();\n'
open(os.path.join(root, 'prelude.js'), 'w', encoding='utf-8').write(src)
data = src.encode('utf-8') + b'\0'
with open(os.path.join(root, 'prelude_js.h'), 'w') as o:
    o.write('/* gerado por tools/embed.py */\nstatic const char prelude_js[] = {\n')
    for i in range(0, len(data), 24):
        o.write(','.join(str(b) for b in data[i:i+24]) + ',\n')
    o.write('};\n')
print('prelude:', len(data), 'bytes de', len(parts), 'arquivos')
