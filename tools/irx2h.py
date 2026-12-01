#!/usr/bin/env python3
"""Embute modulos IRX do IOP (audsrv, freesd) em build/ps2/audsrv_irx.h"""
import os, sys
irx = sys.argv[1]
with open('build/ps2/audsrv_irx.h', 'w') as o:
    for n in ('audsrv', 'freesd'):
        d = open(os.path.join(irx, n + '.irx'), 'rb').read()
        o.write('static const unsigned char %s_irx[] __attribute__((aligned(16))) = {\n' % n)
        for i in range(0, len(d), 32):
            o.write(','.join(str(b) for b in d[i:i + 32]) + ',\n')
        o.write('};\n')
