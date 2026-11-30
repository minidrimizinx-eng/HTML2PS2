# Makefile - PS2 RPG (ps2sdk + gsKit)
# Build: PATH=... make
# O alvo e um ELF EE (mips64r5900el-ps2-elf) que roda no PCSX2 e no OPL.

PS2DEV  ?= /usr/local/ps2dev
PS2SDK  ?= $(PS2DEV)/ps2sdk
GSKIT   ?= $(PS2DEV)/gsKit

EE_BIN   = ps2rpg.elf
EE_OBJS  = main.o
EE_LIBS  = -lgskit -ldmakit -lpad -lpatches -lkernel -ldma -lgraph -lmath3d -lcglue -lerl -lc -lm

# Includes/libs extras (gsKit). O ps2sdk faz "EE_INCS := <default> $(EE_INCS)"
EE_INCS    = -I$(GSKIT)/include
EE_LDFLAGS = -L$(GSKIT)/lib

all: $(EE_BIN)

include $(PS2SDK)/samples/Makefile.pref
include $(PS2SDK)/samples/Makefile.eeglobal

clean:
	rm -f $(EE_BIN) $(EE_OBJS)

.PHONY: all clean
