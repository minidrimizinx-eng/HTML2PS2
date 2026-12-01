#!/bin/sh
# compila o runtime do PS2: build/ps2/runtime.elf (e copia para compiler/runtime.elf)
set -e
cd "$(dirname "$0")/.."
: "${PS2DEV:=$HOME/.cache/ps2dev/ps2dev}"
export PS2DEV PS2SDK=$PS2DEV/ps2sdk GSKIT=$PS2DEV/gsKit
export PATH=$PS2DEV/ee/bin:$PATH
CC=mips64r5900el-ps2-elf-gcc
python3 tools/embed.py
mkdir -p build/ps2
python3 tools/irx2h.py "$PS2SDK/iop/irx"
INC="-I$PS2SDK/ee/include -I$PS2SDK/common/include -I$GSKIT/include -Iruntime"
Q="quickjs dtoa libregexp libunicode cutils"
for f in $Q; do
  if [ ! -f build/ps2/$f.o ] || [ runtime/qjs/$f.c -nt build/ps2/$f.o ]; then
    echo "cc $f.c"
    $CC -D_EE -G0 -O2 -fno-strict-aliasing -w -Wno-incompatible-pointer-types $INC -D_GNU_SOURCE -DNDEBUG -DCONFIG_VERSION=\"2026-06-04\" -c runtime/qjs/$f.c -o build/ps2/$f.o
  fi
done
$CC -D_EE -G0 -O2 -fno-strict-aliasing -Wall -Wno-unused -Wno-misleading-indentation $EXTRA $INC -c runtime/main.c -o build/ps2/main.o
$CC -D_EE -G0 -O2 -fno-strict-aliasing -Wall -Wno-unused -Wno-misleading-indentation $INC -Ibuild/ps2 -c runtime/be_ps2.c -o build/ps2/be_ps2.o
$CC -D_EE -G0 -T$PS2SDK/ee/startup/linkfile -L$PS2SDK/ee/lib -L$GSKIT/lib -Wl,-zmax-page-size=128 -Wl,--defsym,_stack_size=0x300000 -s \
  -o build/ps2/runtime.elf build/ps2/main.o build/ps2/be_ps2.o $(for f in $Q; do echo build/ps2/$f.o; done) \
  -lgskit -ldmakit -laudsrv -lpad -lpatches -lcdvd -lmc -leedebug -ldebug -lm
[ -z "$EXTRA" ] && cp build/ps2/runtime.elf compiler/runtime.elf
ls -l build/ps2/runtime.elf
