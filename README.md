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
* **WebGL 1 e 2 (3D), novo na v1.2:**
  * Os shaders GLSL são compilados para um bytecode que roda em C nativo, 16 vértices por vez, usando a
    unidade vetorial **VU0** do PS2. Os triângulos são desenhados pelo GS com Z-buffer, texturas, blend e culling.
  * Também funcionam `drawArrays`/`drawElements`, instancing, VAOs, framebuffers e texturas de imagem, de canvas ou de pixels.
  * O WebGL é ligado automaticamente quando o jogo usa `getContext("webgl")`.
    Para forçar, use `"webgl": true` (ou `false`) no `ps2.json`.
  * O `getImageData` do canvas 2D devolve os pixels reais.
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
  "controles": { "cross": "Space", "circle": ["KeyX", "Backspace"], "r1": "mouse" },
  "webgl": "auto"
}
```

`fps`: use `true` para mostrar o FPS, ou `"detalhe"` para ver também quanto tempo cada parte leva
(entrada, jogo, dom, desenho, gpu e webgl, em ms), a memória usada e as últimas mensagens do
`console` na parte de baixo da tela. Isso ajuda a achar o que deixa o jogo lento ou o que deu errado.

`tela` aceita `auto`, `original`, `canvas` ou `preencher`.

`teclado`: com `"auto"` (o padrão), se o jogo ler o controle sozinho pela Gamepad API,
os botões do PS2 deixam de simular o teclado, para nenhum comando sair duplicado.
Use `true` para sempre simular o teclado, ou `false` para nunca simular.

## Se algo der errado (v1.2.1)

O PS2 nunca mais fica com a tela preta sem explicação:

* **Ao ligar**, uma tela de texto mostra o progresso (lendo o GAME.PAK, iniciando o JavaScript...).
* **Erro fatal**: aparece a mensagem e as últimas linhas do log.
* **Travamento da CPU** (ponteiro inválido etc.): tela azul com o endereço e as últimas mensagens.
* **Jogo parado** (laço infinito, 20 s sem desenhar): tela avisando em que etapa parou.

Tire uma foto dessa tela para reportar o problema.

## Novidades da v1.2.1

* Corrigida a **tela preta** em jogos feitos com PixiJS, Phaser e outros engines:
  * o QuickJS era compilado de um jeito que quebrava `for...of`, `[...texto]` e `Array.from(texto)` no PS2;
  * a pilha do JavaScript estourava em silêncio.
* Muito menos memória gasta em WebGL: texturas vazias e buffers grandes só ocupam RAM quando o jogo os usa.
* Imagens `data:image/...;base64` e as texturas internas do Phaser agora funcionam (PNG, JPEG, GIF e BMP, decodificados no PS2).
* `Intl` básico (NumberFormat, DateTimeFormat, Collator, PluralRules), que o PixiJS exige.
* Testado no PS2 (emulador Play!): **three.js, PixiJS 7 e Phaser 3.80** rodando.

## Limites

* A tela tem 640×448, e o PS2 tem 32 MB de RAM: jogos leves rodam melhor.
* **Ainda não há som:** arquivos de áudio são ignorados.
* As imagens são reduzidas para no máximo 512×512 pixels de área (1024 px por lado).
* O jogo pode ter até 20 MB no total.
* Fontes da internet (Google Fonts) são trocadas pela fonte padrão.
* Não há rede (`fetch` só lê arquivos do próprio jogo) nem fontes personalizadas.
* **Limites do WebGL:**
  * A cor do fragment shader é calculada por vértice e interpolada (o GS faz Gouraud), não por pixel.
  * Por isso, efeitos por pixel (normal map, sombras, pós-processamento) ficam simplificados.
  * Cada triângulo usa uma textura: a primeira que o shader lê.
  * Não há stencil. Cube maps e texturas 3D ficam brancos.
  * Shaders com laços de tamanho variável rodam em JS, mais devagar (aparece um aviso no log).
  * Use poucos milhares de triângulos por quadro.

## Estrutura

* `compiler/` — o compilador, em Go. Gera o GAME.PAK e a ISO 9660, com o `runtime.elf` embutido.
* `runtime/` — o programa que roda no PS2:
  * `main.c` e o QuickJS;
  * `prelude/`, a implementação do DOM, do CSS e do Canvas em JS;
  * `be_ps2.c`, com gsKit e libpad.
* `runtime/be_sim.c` — um simulador para PC usado nos testes (`tools/build_sim.sh`).
* `exemplos/` — jogos de exemplo:
  * `estrelas` (canvas);
  * `menu-dom` (DOM/CSS);
  * `webgl-cubo` (3D com textura feita em canvas);
  * `webgl-terreno` (2048 triângulos, 3 luzes e névoa).
* O GitHub Actions recompila tudo a cada push e gera o `.exe` e as ISOs de exemplo.
