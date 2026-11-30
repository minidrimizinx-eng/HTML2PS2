# HTML2PS2

Transforma um jogo feito em **HTML, CSS e JavaScript** em uma **.iso de PlayStation 2**,
que roda no **PCSX2** e no **PS2 de verdade pelo OPL**.

## Como usar (Windows)

1. Baixe o `html2ps2.exe` em **Releases**.
2. Coloque o seu jogo numa pasta, com um `index.html` e os arquivos `.css`, `.js` e imagens dele.
3. **Dê dois cliques** no `html2ps2.exe` (ou **arraste a pasta** do jogo para cima dele).
4. Abre um **menu colorido**:
   * escolha o jogo arrastando a pasta para a janela, apertando Enter para procurar, ou pela lista de **recentes**;
   * mude as opções que quiser e aperte **Enter** para converter;
   * no fim, escolha **converter outro jogo**, **converter o mesmo de novo**, **abrir a pasta da ISO** ou **sair**.

### Opções do menu

| Opção | Escolhas |
|---|---|
| **Salvar em** | ao lado da pasta do jogo, Área de Trabalho, pasta `ISOs PS2` junto do programa, uma pasta que você escolhe, ou dentro da pasta do jogo |
| **Nome da ISO** | automático (`SLUS_9xx.xx.Nome.iso`), **código aleatório**, com data e hora (para guardar versões) ou personalizado (você digita o nome e o código) |
| **Pasta para USB** | também gera `HTML2PS2.ELF` + `GAME.PAK` para rodar pelo uLaunchELF |
| **Título** | o nome do jogo |
| **Cor de fundo** | 8 cores prontas ou qualquer `#RRGGBB` |
| **Mostrar FPS** | não, sim ou detalhe |
| **Ajuste da tela** | automático, original, canvas ou preencher |
| **WebGL / 3D** | automático, sim ou não |
| **Cores do programa** | Azul PS2, Verde, Roxo, Laranja, Rosa, Arco-íris ou Clássico (sem cores) |
| **Abrir a pasta no fim** | abre o Explorer com a ISO selecionada |
| **Gravar no ps2.json** | guarda as opções do jogo na pasta dele |

Se já existir uma ISO com o mesmo nome, o programa pergunta se quer substituir ou salvar como `Nome (2).iso`.
As escolhas do programa (onde salvar, nome, cores, recentes) ficam guardadas em
`%APPDATA%\HTML2PS2\preferencias.json`.

Também funciona pela linha de comando (sem menu):

```
html2ps2 minha_pasta [-o jogo.iso] [-titulo "Meu Jogo"] [-pasta pasta_usb] [-sem-cor] [-menu] [-direto]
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

## Novidades da v1.3

* **Menu interativo colorido**: escolher o jogo (com recentes), onde salvar, nome da ISO (automático, aleatório, com data ou personalizado), cor de fundo, FPS, tela, WebGL, pasta USB e o tema de cores do programa.
* Depois de converter, o programa **não fecha**: dá para converter outro jogo, o mesmo de novo, abrir a pasta da ISO ou sair.
* **Saves separados por jogo** no Memory Card (`mc0:/HTML2PS2/LS_xxxxxxxx.JSN`). Antes, todos os jogos usavam o mesmo arquivo e um apagava o save do outro. Saves antigos são aproveitados na primeira vez.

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
