#!/bin/sh
# compila o simulador de PC (testes): build/sim/h2p_sim
set -e
cd "$(dirname "$0")/.."
python3 tools/embed.py
mkdir -p build/sim
Q="quickjs dtoa libregexp libunicode cutils"
for f in $Q; do
  if [ ! -f build/sim/$f.o ] || [ runtime/qjs/$f.c -nt build/sim/$f.o ]; then
    gcc -O2 -w -D_GNU_SOURCE -DNDEBUG -DCONFIG_VERSION=\"2026-06-04\" -c runtime/qjs/$f.c -o build/sim/$f.o
  fi
done
gcc -O1 -g -Wall -Wno-unused -Iruntime -c runtime/main.c -o build/sim/main.o
gcc -O2 -Iruntime -c runtime/be_sim.c -o build/sim/be_sim.o
gcc -o build/sim/h2p_sim build/sim/main.o build/sim/be_sim.o $(for f in $Q; do echo build/sim/$f.o; done) -lm -lpthread
echo "ok: build/sim/h2p_sim"
