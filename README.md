# HTML2PS2

Transforma um jogo feito em **HTML, CSS e JavaScript** em uma **.iso de PlayStation 2**,
que roda no **PCSX2** e no **PS2 de verdade pelo OPL**.

## Como usar (Windows)

1. Baixe o `html2ps2.exe` em **Releases**.
2. Coloque o seu jogo numa pasta, com um `index.html` e os arquivos `.css`, `.js` e imagens dele.
3. **Arraste a pasta** (ou o `index.html`) para cima do `html2ps2.exe`.
4. A ISO aparece ao lado da pasta, com um nome como `SLUS_912.34.MeuJogo.iso`.

Também funciona pela linha de comando:

```
html2ps2 minha_pasta [-o jogo.iso] [-titulo "Meu Jogo"]
```

* **PCSX2:** Sistema > Iniciar ISO.
* **OPL:** copie a ISO para a pasta `CD` do pendrive ou HD, sem mudar o nome.

## O que funciona

* **`<canvas>` 2D completo:**
  * formas, caminhos, arcos e curvas;
  * gradientes, padrões e imagens;
  * texto e transformações (`save`/`restore`, `globalAlpha`, `setLineDash`, recortes).
* **DOM e CSS:**
  * `div`s e `img`s posicionadas (`absolute`, `relative`, `fixed`) e movidas por `style.left/top/transform`;
  * flexbox básico, bordas arredondadas e sombras;
  * gradientes de fundo e `:hover`;
  * `classList`, `textContent` e `innerHTML`.
* **JavaScript moderno (ES2023)** com o motor QuickJS:
  * `requestAnimationFrame`, `setTimeout` e `setInterval`;
  * `Promise`/`async` e módulos;
  * `localStorage`, salvo no Memory Card em `mc0:/HTML2PS2`.
* **Controles:**
  * O controle do PS2 vira teclado.
  * O analógico direito controla um cursor de mouse, e X clica.
  * A Gamepad API também funciona (`navigator.getGamepads()`).

| Controle PS2 | Vira no navegador |
|---|---|
| Direcional / analógico esquerdo | Setas e WASD |
| X | Espaço + clique do mouse |
| O / Quadrado / Triângulo | X / Z / C |
| L1 / R1 / L2 / R2 | Q / E / Shift / F |
| Start / Select | Enter / Esc |
| Analógico direito | Cursor do mouse (R3 = botão direito) |

## `ps2.json` (opcional, na pasta do jogo)

```json
{
  "titulo": "Meu Jogo",
  "id": "SLUS_912.34",
  "fps": false,
  "fundo": "#000000",
  "tela": "auto",
  "teclado": "auto",
  "controles": { "cross": "Space", "circle": ["KeyX", "Backspace"], "r1": "mouse" }
}
```

`tela` aceita `auto`, `original`, `canvas` ou `preencher`.

`teclado`: com `"auto"` (o padrão), se o jogo ler o controle sozinho pela Gamepad API,
os botões do PS2 deixam de simular o teclado, para nenhum comando sair duplicado.
Use `true` para sempre simular o teclado, ou `false` para nunca simular.

## Limites

* A tela tem 640×448, e o PS2 tem 32 MB de RAM: jogos leves rodam melhor.
* **Ainda não há som:** arquivos de áudio são ignorados.
* As imagens são reduzidas para no máximo 512×512 pixels de área (1024 px por lado).
* O jogo pode ter até 20 MB no total.
* Fontes da internet (Google Fonts) são trocadas pela fonte padrão.
* Não há rede (`fetch` só lê arquivos do próprio jogo), WebGL nem fontes personalizadas.

## Estrutura

* `compiler/` — o compilador, em Go. Gera o GAME.PAK e a ISO 9660, com o `runtime.elf` embutido.
* `runtime/` — o programa que roda no PS2:
  * `main.c` e o QuickJS;
  * `prelude/`, a implementação do DOM, do CSS e do Canvas em JS;
  * `be_ps2.c`, com gsKit e libpad.
* `runtime/be_sim.c` — um simulador para PC usado nos testes (`tools/build_sim.sh`).
* `exemplos/` — dois jogos de exemplo: `estrelas` (canvas) e `menu-dom` (DOM/CSS).
* O GitHub Actions recompila tudo a cada push e gera o `.exe` e as ISOs de exemplo.
