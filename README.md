# PS2 RPG — primeira pessoa estilo DOOM para PlayStation 2

Homebrew para PS2 (PCSX2 e OPL em console real): mundo 3D em primeira pessoa com sprites 2D, no estilo DOOM.

![preview](docs/preview_soco.png)

## Baixar e jogar

- **ISO pronta:** [`dist/PS2RPG.iso`](dist/PS2RPG.iso)
- **PCSX2:** Sistema → Iniciar ISO → `PS2RPG.iso`
- **OPL:** copie a ISO para a pasta `CD/` do pendrive ou HD (no OPL 0.9.x, renomeie para `SLUS_999.99.PS2RPG.iso`)

Toda alteração enviada ao GitHub ([minidrimizinx-eng/ps2rpg](https://github.com/minidrimizinx-eng/ps2rpg)) também gera a ISO automaticamente: aba **Actions** → última execução → artefato **PS2RPG-iso**.

## Controles (DualShock 2)

| Ação | Botão |
|---|---|
| Andar | Analógico esquerdo / D-pad ↑↓ |
| Andar de lado | Analógico esquerdo ←→ / L1 R1 |
| Girar e olhar | Analógico direito / D-pad ←→ |
| Soco direito | X ou R2 |
| Soco esquerdo | Quadrado ou L2 |
| Correr | Triângulo (segurar) |
| Centralizar olhar | Círculo |

## O que já tem

- Mãos em primeira pessoa (pixel-art), soco esquerdo e direito, balanço ao andar
- Mundo plano infinito com grama texturizada (perspectiva correta) e neblina
- Céu azul com nuvens e montanhas, que gira com a câmera
- Pedras em sprite billboard geradas por região, com colisão; o soco faz a pedra tremer e soltar poeira
- Todas as texturas são geradas pelo código

## Montar a ISO

**Windows:** dê dois cliques em `MONTAR_ISO.bat`. A ISO vai para `dist\PS2RPG.iso` (usa o PowerShell, não precisa instalar nada).

**Linux/WSL** (com [ps2dev](https://github.com/ps2dev/ps2dev) instalado):
```bash
pip install pycdlib
./build.sh
```

## Estrutura

```
ps2/main.c          código do jogo (ps2sdk + gsKit)
ps2/Makefile        build do ELF
build.sh            compila e gera a ISO (Linux / GitHub Actions)
MONTAR_ISO.bat      gera a ISO no Windows
tools/mkiso.py      gerador de ISO9660 de PS2 (Python + pycdlib)
tools/mkiso.ps1     gerador de ISO9660 de PS2 (PowerShell, sem dependências)
tools/sim/          simulador de PC que renderiza os quadros do jogo para conferir
web/index.html      protótipo WebGL inicial
dist/               ISO e ELF prontos
```
