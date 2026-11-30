#!/bin/bash
# Compila o jogo e gera dist/PS2RPG.iso (Linux / WSL / GitHub Actions)
set -e
cd "$(dirname "$0")"
if [ -z "$PS2DEV" ]; then
  if [ -d /home/user/ps2dev/ps2dev ]; then PS2DEV=/home/user/ps2dev/ps2dev; else PS2DEV=/usr/local/ps2dev; fi
fi
export PS2DEV PS2SDK=$PS2DEV/ps2sdk
export PATH=$PS2DEV/ee/bin:$PS2DEV/bin:$PATH
make -C ps2 clean all
rm -rf iso_root && mkdir -p iso_root dist
mips64r5900el-ps2-elf-strip -o iso_root/SLUS_999.99 ps2/ps2rpg.elf
cp iso_root/SLUS_999.99 dist/PS2RPG.ELF
printf 'BOOT2 = cdrom0:\\SLUS_999.99;1\r\nVER = 1.00\r\nVMODE = NTSC\r\n' > iso_root/SYSTEM.CNF
python3 tools/mkiso.py dist/PS2RPG.iso iso_root
