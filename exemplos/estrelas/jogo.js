// Caca Estrelas - exemplo de jogo em <canvas> para o html2ps2
// Setas/WASD (direcional ou analogico) movem, Espaco (X) da impulso, Enter (Start) comeca/pausa.
const tela = document.getElementById('tela');
const ctx = tela.getContext('2d');
const W = tela.width, H = tela.height;

// Som (HTML2PS2 NEXT): efeitos gerados pela Web Audio API, sem arquivos
let ac = null;
function bip(freq, dur, tipo, vol, desce) {
  try {
    if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
    o.type = tipo || 'square'; o.frequency.setValueAtTime(freq, t);
    if (desce) o.frequency.linearRampToValueAtTime(freq * desce, t + dur);
    g.gain.setValueAtTime(vol || 0.15, t); g.gain.linearRampToValueAtTime(0, t + dur);
    o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + dur);
  } catch (e) { /* sem som: o jogo continua */ }
}

const teclas = {};
addEventListener('keydown', e => {
  teclas[e.code] = true;
  if (e.code === 'Enter' && !e.repeat) {
    if (estado === 'menu' || estado === 'fim') iniciar();
    else if (estado === 'jogo') estado = 'pausa';
    else if (estado === 'pausa') estado = 'jogo';
  }
});
addEventListener('keyup', e => { teclas[e.code] = false; });

let estado = 'menu', recorde = +(localStorage.getItem('recorde') || 0);
let jogador, estrelas, inimigos, particulas, pontos, vidas, tempo, invencivel;
const fundo = Array.from({ length: 80 }, () => ({ x: Math.random() * W, y: Math.random() * H, v: 0.3 + Math.random() * 1.5 }));

function iniciar() {
  jogador = { x: W / 2, y: H / 2, vx: 0, vy: 0, r: 14 };
  estrelas = []; inimigos = []; particulas = [];
  pontos = 0; vidas = 3; tempo = 0; invencivel = 90;
  for (let i = 0; i < 4; i++) novaEstrela();
  estado = 'jogo';
  bip(440, 0.12, 'square', 0.12, 2);
}
function novaEstrela() { estrelas.push({ x: 30 + Math.random() * (W - 60), y: 50 + Math.random() * (H - 80), a: Math.random() * 6 }); }
function novoInimigo() {
  const lado = Math.floor(Math.random() * 4), v = 1.5 + Math.min(3, tempo / 1800);
  const e = { x: 0, y: 0, vx: 0, vy: 0, r: 12 };
  if (lado === 0) { e.x = -20; e.y = Math.random() * H; e.vx = v; }
  if (lado === 1) { e.x = W + 20; e.y = Math.random() * H; e.vx = -v; }
  if (lado === 2) { e.y = -20; e.x = Math.random() * W; e.vy = v; }
  if (lado === 3) { e.y = H + 20; e.x = Math.random() * W; e.vy = -v; }
  inimigos.push(e);
}
function explodir(x, y, cor, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, s = 1 + Math.random() * 3;
    particulas.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vida: 30 + Math.random() * 20, cor });
  }
}

function atualizar() {
  for (const s of fundo) { s.y += s.v; if (s.y > H) { s.y = 0; s.x = Math.random() * W; } }
  if (estado !== 'jogo') return;
  tempo++;
  const ac = teclas.Space ? 0.9 : 0.5;
  if (teclas.ArrowLeft || teclas.KeyA) jogador.vx -= ac;
  if (teclas.ArrowRight || teclas.KeyD) jogador.vx += ac;
  if (teclas.ArrowUp || teclas.KeyW) jogador.vy -= ac;
  if (teclas.ArrowDown || teclas.KeyS) jogador.vy += ac;
  jogador.vx *= 0.9; jogador.vy *= 0.9;
  jogador.x = Math.max(jogador.r, Math.min(W - jogador.r, jogador.x + jogador.vx));
  jogador.y = Math.max(40 + jogador.r, Math.min(H - jogador.r, jogador.y + jogador.vy));
  if (invencivel > 0) invencivel--;

  for (let i = estrelas.length - 1; i >= 0; i--) {
    const s = estrelas[i]; s.a += 0.05;
    if (Math.hypot(s.x - jogador.x, s.y - jogador.y) < jogador.r + 12) {
      estrelas.splice(i, 1); pontos += 10; explodir(s.x, s.y, '#ffd84a', 14); bip(880, 0.1, 'triangle', 0.2, 1.5); novaEstrela();
    }
  }
  if (tempo % Math.max(25, 90 - Math.floor(tempo / 120)) === 0) novoInimigo();
  for (let i = inimigos.length - 1; i >= 0; i--) {
    const e = inimigos[i]; e.x += e.vx; e.y += e.vy;
    if (e.x < -40 || e.x > W + 40 || e.y < -40 || e.y > H + 40) { inimigos.splice(i, 1); continue; }
    if (!invencivel && Math.hypot(e.x - jogador.x, e.y - jogador.y) < jogador.r + e.r) {
      inimigos.splice(i, 1); vidas--; invencivel = 90; explodir(jogador.x, jogador.y, '#ff4d6d', 30); bip(160, 0.35, 'sawtooth', 0.2, 0.3);
      if (vidas <= 0) {
        estado = 'fim';
        if (pontos > recorde) { recorde = pontos; localStorage.setItem('recorde', recorde); }
      }
    }
  }
  for (let i = particulas.length - 1; i >= 0; i--) {
    const p = particulas[i]; p.x += p.vx; p.y += p.vy; p.vx *= 0.96; p.vy *= 0.96;
    if (--p.vida <= 0) particulas.splice(i, 1);
  }
}

function estrela(x, y, r, a) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 ? r * 0.45 : r, an = a + i * Math.PI / 5;
    ctx.lineTo(x + Math.cos(an) * rr, y + Math.sin(an) * rr);
  }
  ctx.closePath();
}
function texto(t, x, y, tam, cor, alinhar) {
  ctx.font = 'bold ' + tam + 'px sans-serif'; ctx.textAlign = alinhar || 'center';
  ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillText(t, x + 2, y + 2);
  ctx.fillStyle = cor; ctx.fillText(t, x, y);
}

function desenhar() {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#0b1030'); g.addColorStop(1, '#2a0b3a');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#fff';
  for (const s of fundo) { ctx.globalAlpha = s.v / 1.8; ctx.fillRect(s.x, s.y, 2, 2); }
  ctx.globalAlpha = 1;

  if (estado === 'menu') {
    estrela(W / 2, 150, 50, performance.now() / 800); ctx.fillStyle = '#ffd84a'; ctx.fill();
    texto('CAÇA ESTRELAS', W / 2, 260, 44, '#ffd84a');
    texto('Pegue as estrelas e fuja dos meteoros!', W / 2, 300, 18, '#fff');
    if (Math.floor(performance.now() / 500) % 2) texto('Aperte START para jogar', W / 2, 360, 22, '#8cf');
    texto('Recorde: ' + recorde, W / 2, 420, 16, '#aaa');
    return;
  }
  for (const s of estrelas) {
    estrela(s.x, s.y, 12, s.a); ctx.fillStyle = '#ffd84a'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = '#fff6b0'; ctx.stroke();
  }
  for (const e of inimigos) {
    const rg = ctx.createRadialGradient(e.x - 4, e.y - 4, 2, e.x, e.y, e.r);
    rg.addColorStop(0, '#ffb199'); rg.addColorStop(1, '#a3261b');
    ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2); ctx.fill();
  }
  for (const p of particulas) { ctx.globalAlpha = p.vida / 50; ctx.fillStyle = p.cor; ctx.fillRect(p.x - 2, p.y - 2, 4, 4); }
  ctx.globalAlpha = 1;
  if (!(invencivel && Math.floor(invencivel / 5) % 2)) {
    ctx.save(); ctx.translate(jogador.x, jogador.y); ctx.rotate(Math.atan2(jogador.vy, jogador.vx));
    ctx.fillStyle = '#4de1ff'; ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-12, -11); ctx.lineTo(-6, 0); ctx.lineTo(-12, 11); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
  }
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(0, 0, W, 34);
  texto('Pontos: ' + pontos, 12, 24, 20, '#fff', 'left');
  texto('♥'.repeat(Math.max(0, vidas)), W - 12, 24, 20, '#ff4d6d', 'right');
  if (estado === 'pausa') texto('PAUSA', W / 2, H / 2, 48, '#fff');
  if (estado === 'fim') {
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(0, 0, W, H);
    texto('FIM DE JOGO', W / 2, 190, 48, '#ff4d6d');
    texto('Pontos: ' + pontos + '   Recorde: ' + recorde, W / 2, 240, 22, '#fff');
    texto('Aperte START para jogar de novo', W / 2, 300, 20, '#8cf');
  }
}

function loop() { atualizar(); desenhar(); requestAnimationFrame(loop); }
requestAnimationFrame(loop);
