# HTML2PS2 NEXT (v2.2)

Turns a game made with **HTML, CSS and JavaScript** into a **PlayStation 2 .iso** that runs on **PCSX2** and on a **real PS2 through OPL**.

Transforma um jogo feito em **HTML, CSS e JavaScript** em uma **.iso de PlayStation 2**,
que roda no **PCSX2** e no **PS2 de verdade pelo OPL**.

## ⚠️ READ THIS BEFORE CREATING YOUR GAME — [RULES_EN-US.txt](RULES_EN-US.txt)

## ⚠️ LEIA ISTO ANTES DE CRIAR O SEU JOGO — [REGRAS_PT-BR.txt](REGRAS_PT-BR.txt)

> The PS2 has 32 MB of RAM and a 294 MHz CPU: games **must be highly optimized**. These files list
> what is **not supported**, which **libraries work and how stable they are**, the **limits** (budgets) and
> the **rules for optimized code**.
>
> O PS2 tem 32 MB de RAM e um processador de 294 MHz: o jogo **precisa ser muito otimizado**. Esses
> arquivos mostram o que **não é suportado**, quais **bibliotecas funcionam e o quão estáveis são**, os
> **limites** e as **regras de código otimizado**.

## Quick start (English)

1. Download `html2ps2.exe` from **Releases**.
2. Put your game in a folder with an `index.html` and its `.css`, `.js` and image files.
3. **Double-click** `html2ps2.exe` (or **drag the game folder** onto it).
4. A colorful menu opens **in English** (press **L** to switch to Portuguese). Pick the game, change the
   options you want and press **Enter** to convert.

Command line: `html2ps2 my_folder [-o game.iso] [-title "My Game"] [-profile light] [-audio normal] [-lang en|pt] [-direct]`.
The `ps2.json` file accepts English names (`"profile": "light"`, `"target_fps": 30`, …) — see `RULES_EN-US.txt`.

## Novidades da v2.2 — Inglês e português 🌐

* O programa (`html2ps2.exe`) agora abre **em inglês por padrão** e pode ser trocado para **português**:
  tecla **[L] Language / Idioma** no menu (a escolha fica salva), ou `-lang pt` na linha de comando
  (ou a variável `H2P_LANG=pt`).
* Opções da linha de comando também em inglês: `-title`, `-profile`, `-folder`, `-direct`, `-no-color`, `-lang`
  (as antigas `-titulo`, `-perfil`, `-pasta`, `-direto`, `-sem-cor` continuam funcionando).
* O `ps2.json` aceita nomes em inglês (`title`, `profile`, `target_fps`, `minify_js`, `effects`, `textures`,
  `screen`, `background`… e valores como `light`, `less_pauses`, `detail`). O resultado é idêntico.
* Novos arquivos **`RULES_EN-US.txt`** e **`REGRAS_PT-BR.txt`**: regras e limitações antes de criar o jogo.
* Corrigido o aviso errado "áudio ainda não é suportado" para formatos como `.m4a`: agora diz para converter
  para `.mp3`, `.ogg` ou `.wav`.
* O jogo gerado é **idêntico** ao da v2.1.1 (o runtime do PS2 não mudou; as mensagens dentro do PS2 continuam
  em português).

## Como usar (Windows)

1. Baixe o `html2ps2.exe` em **Releases**.
2. Coloque o seu jogo numa pasta, com um `index.html` e os arquivos `.css`, `.js` e imagens dele.
3. **Dê dois cliques** no `html2ps2.exe` (ou **arraste a pasta** do jogo para cima dele).
4. Abre um **menu colorido** (em inglês; aperte **L** para mudar para português — fica salvo):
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
| **Mostrar FPS** | não, sim, detalhe ou gráfico (no jogo, **L3 + R3** troca a qualquer hora) |
| **Ajuste da tela** | automático, original, canvas ou preencher |
| **WebGL / 3D** | automático, sim ou não |
| **Perfil** (NEXT) | Qualidade máxima, Equilibrado, Leve ou Ultra leve |
| **Opções secundárias** (NEXT) | som, qualidade das imagens, imagens em 16 bits, compactar o JS, quadros por segundo, console, efeitos e coleta de lixo; cada uma pode ser mudada à mão |
| **Language / Idioma** (v2.2) | English (padrão) ou Português (Brasil) |
| **Cores do programa** | Azul PS2, Verde, Roxo, Laranja, Rosa, Arco-íris ou Clássico (sem cores) |
| **Abrir a pasta no fim** | abre o Explorer com a ISO selecionada |
| **Gravar no ps2.json** | guarda as opções do jogo na pasta dele |

Se já existir uma ISO com o mesmo nome, o programa pergunta se quer substituir ou salvar como `Nome (2).iso`.
As escolhas do programa (idioma, onde salvar, nome, cores, recentes) ficam guardadas em
`%APPDATA%\HTML2PS2\preferencias.json`.

Também funciona pela linha de comando (sem menu):

```
html2ps2 minha_pasta [-o jogo.iso] [-titulo "Meu Jogo"] [-perfil leve] [-audio normal] [-pasta pasta_usb] [-lang pt] [-sem-cor] [-menu] [-direto]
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

## Novidades da v2.1.1 — Correções 🔧

Corrige os problemas que apareceram em ports depois da v2.1:

- **Mais memória livre no PS2:** WebGL, IndexedDB, Streams, Web Workers, Intl, Animations e outras APIs
  pouco usadas agora só são carregadas quando o jogo usa (carregamento sob demanda). Teste no emulador:
  **22,5 MB livres** para o jogo (v2.1: 19,75 MB; v2.0: 21,25 MB). O executável ficou com 1,8 MB (antes 2,4 MB).
- **Fontes da web (`FontFace`/`@font-face`)** não geram mais erro: a fonte é trocada pela fonte embutida
  do PS2 e só aparece um aviso `[info]` (afetava Hextris, Pac-Man e outros).
- **Peças/elementos com `position:absolute` dentro de outro absoluto** ficavam deslocados (posição em dobro)
  ou em 0,0 no primeiro quadro — ex.: as peças do 2048 saíam fora do tabuleiro.
- **Travamento (crash) do runtime** quando o jogo chamava `WeakMap.has/get/delete` com um valor que não é
  objeto (ex.: `null`) — afetava Tone.js e outras bibliotecas.
- **Tone.js:** `Tone.start()` agora termina (o AudioContext avisa `statechange`).
- **WebGL2:** suporte a *uniform blocks* (UBO, `layout(std140) uniform`) — Babylon.js agora desenha a cena
  (no simulador; a biblioteca tem 5 MB e é grande demais para os 32 MB do PS2).
- **PixiJS 8:** extensões WebGL não entram mais em recursão infinita.
- **PixiJS 7:** `video.canPlayType()` e `structuredClone()` de imagens.
- **Excalibur:** global `Window` existe.
- `<script>` inline criado pelo jogo roda na hora (como no navegador); atributo `style` aparece em
  `getAttribute('style')` e é copiado por `cloneNode`.

Testado com 26 bibliotecas/engines (Phaser 2/3, PixiJS 6/7/8, three.js, Babylon.js, Kaboom, Kaplay, p5,
Matter, Planck, Howler, Tone, GSAP, jQuery, Vue, React, Excalibur, LittleJS, CreateJS, localForage, Dexie,
core-js…) e jogos reais (2048, Hextris, Pac-Man, Tetris, Pong, Clumsy Bird, exports de Construct 2/3 e
GDevelop): **todos passam** no simulador.

## Novidades da v2.1 — Mais compatibilidade com o navegador 🌐

O "navegador" que roda dentro do PS2 ganhou **mais de 150 recursos novos**. Agora, quando um jogo usa uma função que antes
não existia (ou existia "de mentira"), ela funciona de verdade ou é imitada da forma mais próxima possível do PC.
Testado com mais de 400 verificações automáticas (existência e comportamento): **antes 98 recursos faltando e 19 quebrados, agora 0 e 0**.

| Área | O que passou a funcionar |
|---|---|
| **Salvamento** | `indexedDB` completo (bancos, object stores, índices, cursores, transações, versões) salvo no **Memory Card**; `caches` (Cache API); `navigator.storage` |
| **Rede local / arquivos** | `fetch` e `XMLHttpRequest` reescritos (`Request`, `Response`, `Headers`, `FormData`, `AbortController`, timeouts, `blob:`/`data:`), `Blob`, `File`, `FileReader`, `URL`/`URLSearchParams` completos |
| **Streams e compressão** | `ReadableStream`, `WritableStream`, `TransformStream`, `TextEncoderStream`, `CompressionStream`/`DecompressionStream` (gzip, deflate) |
| **Workers e mensagens** | `Worker` e `SharedWorker` (rodam no mesmo processador, sem travar), `importScripts`, `MessageChannel`, `BroadcastChannel`, `structuredClone` (Map, Set, Date, typed arrays...) |
| **DOM** | Custom Elements (`customElements.define`, ciclo de vida), Shadow DOM com `<slot>`, `<template>`, `MutationObserver` de verdade, `Range`, `Selection`, `TreeWalker`, `NodeIterator`, `document.evaluate` (XPath simples), `DOMParser` que cria um documento separado, `XMLSerializer`, `<dialog>`, tabelas (`insertRow`...), `Option`, `attachInternals` |
| **CSS** | `CSSStyleSheet` construível + `adoptedStyleSheets`, `insertRule`, `CSS.supports` de verdade, `CSS.escape`, `computedStyleMap`, `@font-face` → `document.fonts` |
| **Animações** | Web Animations completa: `el.animate()` com `finished`, `pause`, `reverse`, `playbackRate`, `fill`, `iterations`, `direction`, `getAnimations()`, `Animation`, `KeyframeEffect`, `document.timeline` |
| **Navegação** | `history.pushState`/`replaceState`/`back` mudam `location`, eventos `popstate` e `hashchange`; `location.hash = '...'` funciona |
| **Canvas** | `toDataURL()` e `toBlob()` geram PNG de verdade, `isPointInPath` (regras nonzero/evenodd), `isPointInStroke`, `createImageBitmap(blob)`, `OffscreenCanvas`, `bitmaprenderer`, `DOMMatrix`/`DOMPoint`/`DOMRect`/`DOMQuad` completos, `VideoFrame` |
| **Fontes** | `FontFace`, `document.fonts.load()/check()/ready` |
| **Outros** | `crypto.subtle` (digest SHA-1/256/384/512, HMAC, PBKDF2), `performance.mark/measure` + `PerformanceObserver`, `Intl.Segmenter`, `RelativeTimeFormat`, `ListFormat`, `DisplayNames`, `Notification` (aparece como aviso na tela), `speechSynthesis` (o texto vai para o console), `navigator.clipboard`, `permissions`, `wakeLock`, `getBattery`, `scheduler`, evento `unhandledrejection`, `reportError`, `WeakRef` |

Os polyfills se apresentam como nativos (`[native code]`), então bibliotecas como core-js não os trocam por versões mais
pesadas. Funções que não podem existir no PS2 (internet, câmera, microfone, `WebAssembly`) **dão um erro claro em
português** em vez de travar o jogo.

**Limites que continuam:** sem internet (`fetch` para `http://` falha com aviso), sem `WebAssembly` (Unity/Godot web não
rodam), Workers não rodam em paralelo (mesma CPU), `fetch` de uma **imagem** devolve um `Blob` que serve para
`URL.createObjectURL`/`createImageBitmap`/`<img>`, mas não dá para ler os bytes originais (o compilador converte a imagem).

## Novidades da v2.0 — HTML2PS2 NEXT

### Som 🔊
* `mp3`, `ogg` e `wav` (arquivos ou `data:audio/...;base64` dentro do código) são convertidos pelo programa para
  IMA ADPCM, 4× menor que o original sem compressão, e tocados por um mixer próprio no PS2 (32 vozes, saída pelo `audsrv`).
* Funcionam `new Audio()`, `<audio>` (`play`, `pause`, `loop`, `volume`, `currentTime`, `playbackRate`, eventos)
  e a **Web Audio API**: `AudioContext`, `decodeAudioData`, `AudioBufferSourceNode`, `OscillatorNode` (seno, quadrada,
  dente-de-serra, triângulo), `GainNode`, `StereoPannerNode`/`PannerNode` e automação (`setValueAtTime`, `linearRampToValueAtTime`...).
  Filtros, delay e compressores passam o som sem efeito.
* `fetch('som.mp3')` + `decodeAudioData`, `URL.createObjectURL(blob)` e WAVs criados pelo jogo também funcionam.
* Arquivos repetidos (o mesmo som ou imagem com dois nomes) ficam uma vez só no pacote.

### Perfis de desempenho ⚡
| Perfil | Som | Imagens | 16 bits | JS compacto | FPS | Console | Efeitos |
|---|---|---|---|---|---|---|---|
| **Qualidade máxima** | 32 kHz estéreo | até 512×512 | não | não | 60 | ligado | completos |
| **Equilibrado** (padrão) | 22 kHz mono | até 512×512 | não | não | 60 | ligado | completos |
| **Leve** | 22 kHz mono | até 320×320 | automático | sim | 60 | desligado | sem sombras |
| **Ultra leve** | 11 kHz mono | até 192×192 | sempre | sim | 30 fixos | desligado | sem sombras |

* **Imagens em 16 bits**: metade da RAM e da memória de vídeo, e o GS desenha mais rápido.
  No modo automático só vão para 16 bits as imagens sem meia-transparência (sprites recortados), que ficam idênticas.
* **Compactar o JavaScript**: tira espaços, comentários e encurta nomes internos. O jogo ocupa menos RAM e
  o QuickJS carrega mais rápido. Se algum trecho não puder ser compactado, ele fica como era.
* **Quadros por segundo fixos (30 ou 20)**: para jogos que não alcançam 60, o movimento fica liso, sem trancos
  (Caça Estrelas: de 34–47 fps oscilando para 30 cravados).
* **Console desligado**: `console.log` vira nada (jogos que escrevem no console a cada quadro ficam bem mais rápidos).
* **Efeitos simples**: `shadowBlur`/`shadowColor` do canvas são ignorados.
* **Coleta de lixo**: “menos pausas” (usa mais RAM) ou “menos memória” (coleta mais vezes).

### Diagnóstico 📊
* `"fps": "detalhe"` mostra média, **1% low**, pior quadro, tempo de cada etapa, RAM, triângulos e sprites
  desenhados, texturas na memória e vozes de som tocando.
* `"fps": "grafico"` mostra também um **gráfico do tempo de cada quadro** (verde = 60 fps, amarelo = 30, vermelho = mais lento).
* **L3 + R3 juntos** no controle trocam o painel a qualquer momento (desligado → FPS → detalhe → gráfico), mesmo
  com `"fps": false`. Para bloquear, use `"diagnostico": false`.
* O modo detalhe ficou mais leve: antes, a medição de memória causava um tranco a cada meio segundo.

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
  "webgl": "auto",

  "perfil": "equilibrado",
  "audio": "normal",
  "texturas": "alta",
  "texturas_16bit": "auto",
  "minificar_js": false,
  "fps_alvo": 60,
  "console": true,
  "efeitos": "completos",
  "gc": "normal"
}
```

As opções do NEXT são todas opcionais: o que não estiver no arquivo vem do `perfil`.

| Chave | Valores |
|---|---|
| `perfil` | `qualidade`, `equilibrado`, `leve`, `ultraleve` |
| `audio` | `desligado`, `baixa` (11 kHz mono), `normal` (22 kHz mono), `alta` (32 kHz estéreo) |
| `texturas` | `alta` (512×512), `media` (320×320), `baixa` (192×192) |
| `texturas_16bit` | `false`, `"auto"`, `true` |
| `minificar_js` | `true` / `false` |
| `fps_alvo` | `60`, `30`, `20` |
| `console` | `true` / `false` |
| `efeitos` | `completos`, `simples` |
| `gc` | `normal`, `menos_pausas`, `menos_memoria` |

`fps`: use `true` para mostrar o FPS, `"grafico"` para o gráfico de quadros, ou `"detalhe"` para ver também quanto tempo cada parte leva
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
* Som: `mp3`, `ogg` e `wav` (PCM). `m4a`, `aac`, `opus`, `flac` e MIDI ainda não (converta para mp3/ogg).
  Sons criados durante o jogo só tocam se forem WAV ou Web Audio (osciladores e buffers).
* As imagens são reduzidas para no máximo 512×512 pixels de área (1024 px por lado), ou menos nos perfis leves.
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
