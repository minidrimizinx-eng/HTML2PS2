#!/usr/bin/env python3
"""
Gera o ISO do jogo (ISO9660, setores de 2048) no formato que PCSX2 e OPL esperam:
    SYSTEM.CNF   -> BOOT2 = cdrom0:\\SLUS_999.99;1
    SLUS_999.99  -> executavel do jogo (ELF do EE)
Identificador de sistema "PLAYSTATION" como nos discos oficiais de PS2.

uso: python3 mkiso.py saida.iso pasta_raiz
requer: pip install pycdlib
"""
import sys, os, io
import pycdlib

def main():
    if len(sys.argv) != 3:
        print(__doc__); sys.exit(1)
    out, root = sys.argv[1], sys.argv[2]
    iso = pycdlib.PyCdlib()
    iso.new(interchange_level=1, sys_ident='PLAYSTATION', vol_ident='PS2RPG',
            app_ident_str='PS2RPG HOMEBREW')
    # SYSTEM.CNF primeiro, depois o ELF
    names = sorted(os.listdir(root), key=lambda n: (n != 'SYSTEM.CNF', n))
    for name in names:
        path = os.path.join(root, name)
        data = open(path, 'rb').read()
        iso.add_fp(io.BytesIO(data), len(data), '/' + name.upper() + ';1')
        print(f'  + {name} ({len(data)} bytes)')
    iso.write(out)
    iso.close()
    print('ISO escrito:', out, os.path.getsize(out), 'bytes')

if __name__ == '__main__':
    main()
