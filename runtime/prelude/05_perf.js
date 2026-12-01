/* ==== HTML2PS2 NEXT: opcoes de desempenho (vem do ps2.json / perfil escolhido no conversor) ==== */
var __fxSimple = CFG.efeitos === 'simples';
(function () {
  /* quadros por segundo alvo: 30 ou 20 deixa o jogo estavel quando ele nao aguenta 60 */
  var f = +CFG.fps_alvo; if (f === 30 || f === 20) N.setFps(f);
  /* coletor de lixo: menos pausas (usa mais RAM) ou menos memoria (mais coletas) */
  var gc = { menos_pausas: 4096, normal: 2048, menos_memoria: 1024 }[CFG.gc];
  if (gc) N.setGC(gc);
  /* console desligado: console.log/info/debug viram nada (jogos que escrevem todo quadro ficam mais rapidos) */
  if (CFG.console === false) {
    var nop = function () {};
    ['log', 'info', 'debug', 'table', 'dir', 'time', 'timeEnd', 'count', 'trace'].forEach(function (k) { G.console[k] = nop; });
  }
})();
