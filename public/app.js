// Corrida contra golpes — cliente (apresentador/TV e jogador/celular)

const socket = io();
const $ = (id) => document.getElementById(id);
const TOTAL_STEPS = 7;

let role = null; // 'host' | 'player'
let roomCode = null;
let myPlayerId = null;
let myName = '';
let myAvatar = null;
let players = [];
let displayedPositions = new Map(); // playerId -> posição exibida (animação)
let timerInterval = null;
let actionCallback = null;
let answeredThisRound = false;
let myRoundDetail = null; // detalhe individual da rodada (ex.: força da senha)

const params = new URLSearchParams(location.search);
const salaParam = (params.get('sala') || '').trim().toUpperCase();

function showScreen(id) {
  ['screen-home', 'screen-host', 'screen-join', 'screen-profile', 'screen-player']
    .forEach((s) => $(s).classList.toggle('hidden', s !== id));
}

function makeQR(el, text) {
  el.innerHTML = '';
  if (window.QRCode) {
    new QRCode(el, { text, width: 512, height: 512, correctLevel: QRCode.CorrectLevel.M });
  } else {
    el.textContent = text;
  }
}

// QR Code ampliado do apresentador: clicar no QR pequeno abre ele grande
// no centro da tela, com o código da sala, para ler de longe. Clicar de
// novo em qualquer lugar da sobreposição (ou apertar Esc) fecha.
let homeQrText = '';
let hostQrText = '';
let qrOverlayReturnFocus = null;

function openQrOverlay(text, code) {
  if (!text) return;
  makeQR($('qr-overlay-box'), text);
  $('qr-overlay-code-wrap').classList.toggle('hidden', !code);
  if (code) $('qr-overlay-code').textContent = code;
  qrOverlayReturnFocus = document.activeElement;
  $('qr-overlay').classList.remove('hidden');
  $('qr-overlay').focus();
}

function closeQrOverlay() {
  if ($('qr-overlay').classList.contains('hidden')) return;
  $('qr-overlay').classList.add('hidden');
  if (qrOverlayReturnFocus && qrOverlayReturnFocus.focus) qrOverlayReturnFocus.focus();
  qrOverlayReturnFocus = null;
}

function wireQrZoom(el, getText, getCode) {
  const open = () => openQrOverlay(getText(), getCode ? getCode() : null);
  el.addEventListener('click', open);
  el.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      open();
    }
  });
}

$('qr-overlay').tabIndex = -1;
$('qr-overlay').addEventListener('click', closeQrOverlay);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeQrOverlay();
});
wireQrZoom($('home-qr'), () => homeQrText);
wireQrZoom($('host-qr'), () => hostQrText, () => roomCode);

// Tela cheia: botão discreto na tela inicial, no apresentador e no jogador.
// Clicar de novo (ou Esc, que o navegador já trata) sai. Se o navegador não
// suportar, o botão some; se recusar, não acontece nada, sem erro na tela.
const fullscreenButtons = document.querySelectorAll('.btn-fullscreen');
function fullscreenElement() {
  return document.fullscreenElement || document.webkitFullscreenElement || null;
}
function updateFullscreenButtons() {
  const active = !!fullscreenElement();
  fullscreenButtons.forEach((btn) => {
    btn.textContent = active ? '✕ Sair da tela cheia' : '⛶ Tela cheia';
    btn.setAttribute('aria-label', active ? 'Sair da tela cheia' : 'Expandir para tela cheia');
  });
}
(function wireFullscreen() {
  const root = document.documentElement;
  const request = root.requestFullscreen || root.webkitRequestFullscreen;
  if (!request) {
    fullscreenButtons.forEach((btn) => btn.classList.add('hidden'));
    return;
  }
  fullscreenButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      try {
        if (fullscreenElement()) {
          const exit = document.exitFullscreen || document.webkitExitFullscreen;
          const result = exit && exit.call(document);
          if (result && result.catch) result.catch(() => {});
        } else {
          const result = request.call(root);
          if (result && result.catch) result.catch(() => {});
        }
      } catch (e) {
        // Navegador recusou: segue o jogo sem tela cheia, sem aviso feio.
      }
    });
  });
  document.addEventListener('fullscreenchange', updateFullscreenButtons);
  document.addEventListener('webkitfullscreenchange', updateFullscreenButtons);
  updateFullscreenButtons();
})();

// ---------------------------------------------------------------------------
// Tela inicial / entrada
// ---------------------------------------------------------------------------

if (salaParam) {
  roomCode = salaParam;
  showScreen('screen-join');
} else {
  showScreen('screen-home');
  homeQrText = location.origin + location.pathname;
  makeQR($('home-qr'), homeQrText);
}

$('btn-host-start').addEventListener('click', () => {
  socket.emit('createRoom', (res) => {
    if (!res.ok) return;
    role = 'host';
    roomCode = res.code;
    $('host-code').textContent = res.code;
    hostQrText = `${location.origin}${location.pathname}?sala=${res.code}`;
    makeQR($('host-qr'), hostQrText);
    showScreen('screen-host');
  });
});

$('btn-join-code').addEventListener('click', () => {
  $('form-code').classList.toggle('hidden');
  $('input-code').focus();
});
$('form-code').addEventListener('submit', (e) => {
  e.preventDefault();
  const code = $('input-code').value.trim().toUpperCase();
  if (code.length !== 4) return;
  roomCode = code;
  showScreen('screen-join');
});

$('btn-player-start').addEventListener('click', () => showScreen('screen-profile'));

// Escolha de avatar
const picker = $('avatar-picker');
AVATARS.forEach((avatar) => {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'avatar-option';
  btn.innerHTML = avatarSVG(avatar.id);
  btn.title = avatar.name;
  btn.addEventListener('click', () => {
    myAvatar = avatar.id;
    picker.querySelectorAll('.avatar-option').forEach((b) => b.classList.remove('selected'));
    btn.classList.add('selected');
    validateProfile();
  });
  picker.appendChild(btn);
});
$('input-name').addEventListener('input', validateProfile);
function validateProfile() {
  $('btn-join').disabled = !($('input-name').value.trim() && myAvatar);
}

$('btn-join').addEventListener('click', () => {
  myName = $('input-name').value.trim();
  socket.emit('joinRoom', { code: roomCode, name: myName, avatar: myAvatar }, (res) => {
    if (!res.ok) {
      const err = $('join-error');
      err.textContent = res.error || 'Não foi possível entrar.';
      err.classList.remove('hidden');
      return;
    }
    role = 'player';
    myPlayerId = res.playerId;
    $('player-me').innerHTML = `<span class="p-avatar">${avatarSVG(myAvatar)}</span> ${escapeHtml(myName)}`;
    $('player-score').textContent = '0 pts';
    showScreen('screen-player');
    showPlayerSection('player-waiting');
    renderMyLane($('player-lane-waiting'), 0);
  });
});

function escapeHtml(text) {
  return text.replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

function showPlayerSection(id) {
  ['player-waiting', 'player-challenge', 'player-result', 'player-final']
    .forEach((s) => $(s).classList.toggle('hidden', s !== id));
}

// ---------------------------------------------------------------------------
// Tabuleiro circular (TV): uma fileira por participante, dinâmica.
// 10 participantes = 10 fileiras; funciona para qualquer quantidade.
// ---------------------------------------------------------------------------

function laneAngle(index, total) {
  return (-90 + (360 / Math.max(total, 1)) * index) * (Math.PI / 180);
}
function polar(cx, cy, r, angle) {
  return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
}

function renderBoard() {
  const svg = $('board');
  const cx = 400, cy = 400;
  const rOuter = 322, rInner = 78;
  const n = players.length;
  $('board-empty').style.display = n === 0 ? 'block' : 'none';

  let html = `
    <circle cx="${cx}" cy="${cy}" r="386" fill="rgba(255,255,255,0.07)"/>
    <circle cx="${cx}" cy="${cy}" r="352" fill="none" stroke="rgba(255,255,255,0.25)" stroke-width="3"/>
    <circle cx="${cx}" cy="${cy}" r="${rInner}" fill="#ffb703"/>
    <text x="${cx}" y="${cy + 16}" text-anchor="middle" font-size="52">🏆</text>`;

  players.forEach((player, i) => {
    const angle = laneAngle(i, n);
    const [x1, y1] = polar(cx, cy, rOuter + 14, angle);
    const [x2, y2] = polar(cx, cy, rInner, angle);
    html += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${player.color}" stroke-width="26" stroke-linecap="round" opacity="0.85"/>`;
    for (let step = 0; step < TOTAL_STEPS; step++) {
      const r = rOuter - (step * (rOuter - rInner)) / TOTAL_STEPS;
      const [x, y] = polar(cx, cy, r, angle);
      html += `<circle cx="${x}" cy="${y}" r="11" fill="#ffffff" opacity="0.9"/>`;
    }
    const [nx, ny] = polar(cx, cy, rOuter + 44, angle);
    const nameFont = n > 12 ? 17 : n > 8 ? 20 : 23;
    html += `<text class="board-name" x="${nx}" y="${ny}" text-anchor="middle" dominant-baseline="middle" font-size="${nameFont}">${escapeHtml(player.name)}</text>`;
  });

  players.forEach((player, i) => {
    const angle = laneAngle(i, n);
    const pos = displayedPositions.get(player.id) ?? player.position;
    const r = rOuter - (pos * (rOuter - rInner)) / TOTAL_STEPS;
    const [x, y] = polar(cx, cy, r, angle);
    const size = n > 12 ? 46 : 56;
    const avatar = avatarSVG(player.avatar).replace(
      '<svg ',
      `<svg x="${-size / 2}" y="${-size / 2}" width="${size}" height="${size}" `
    );
    html += `
      <g class="board-avatar" data-player="${player.id}" transform="translate(${x},${y})" opacity="${player.connected ? 1 : 0.4}">
        <circle r="${size / 2 + 4}" fill="#ffffff" stroke="${player.color}" stroke-width="5"/>
        ${avatar}
      </g>`;
  });

  svg.innerHTML = html;
}

function animateBoardTo(newPlayers) {
  const from = new Map(displayedPositions);
  players = newPlayers;
  const start = performance.now();
  const duration = 1100;
  function frame(now) {
    const t = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - t, 3);
    players.forEach((p) => {
      const startPos = from.get(p.id) ?? p.position;
      displayedPositions.set(p.id, startPos + (p.position - startPos) * eased);
    });
    renderBoard();
    if (t < 1) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

function renderHostPlayers() {
  const list = $('host-players');
  const sorted = [...players].sort((a, b) => b.position - a.position || b.score - a.score);
  list.innerHTML = sorted.map((p) => `
    <li class="${p.connected ? '' : 'p-off'}">
      <span class="p-dot" style="background:${p.color}"></span>
      <span class="p-avatar">${avatarSVG(p.avatar)}</span>
      <span class="p-name">${escapeHtml(p.name)}</span>
      <span>casa ${p.position}/${TOTAL_STEPS}</span>
      <strong>${p.score} pts</strong>
    </li>`).join('');
  $('btn-start-game').disabled = players.filter((p) => p.connected).length === 0;
}

// Linha individual do jogador (celular): vertical, da largada ao centro.
function renderMyLane(container, position) {
  const me = players.find((p) => p.id === myPlayerId);
  const color = me ? me.color : '#ffb703';
  const height = 520, top = 56, bottom = height - 56;
  let html = `<svg class="lane-svg" viewBox="0 0 160 ${height}" role="img" aria-label="Sua linha na corrida">
    <line x1="80" y1="${bottom}" x2="80" y2="${top}" stroke="${color}" stroke-width="30" stroke-linecap="round" opacity="0.9"/>
    <circle cx="80" cy="${top}" r="42" fill="#ffb703"/>
    <text x="80" y="${top + 13}" text-anchor="middle" font-size="38">🏆</text>`;
  for (let step = 0; step < TOTAL_STEPS; step++) {
    const y = bottom - (step * (bottom - top)) / TOTAL_STEPS;
    html += `<circle cx="80" cy="${y}" r="12" fill="#ffffff"/>`;
  }
  const y = bottom - (position * (bottom - top)) / TOTAL_STEPS;
  const avatar = avatarSVG(myAvatar || 'pinguim').replace(
    '<svg ', '<svg x="-30" y="-30" width="60" height="60" '
  );
  html += `<g transform="translate(80,${y})">
    <circle r="34" fill="#ffffff" stroke="${color}" stroke-width="5"/>${avatar}</g></svg>`;
  container.innerHTML = html;
}

// ---------------------------------------------------------------------------
// Cronômetro e contagem regressiva
// ---------------------------------------------------------------------------

function startTimerBar(fillEl, durationSec) {
  stopTimerBar();
  const end = Date.now() + durationSec * 1000;
  const tick = () => {
    const remaining = Math.max(0, end - Date.now());
    fillEl.style.width = `${(remaining / (durationSec * 1000)) * 100}%`;
    if (remaining <= 0) stopTimerBar();
  };
  tick();
  timerInterval = setInterval(tick, 100);
}
function stopTimerBar() {
  if (timerInterval) clearInterval(timerInterval);
  timerInterval = null;
}

function showCountdown(seconds) {
  const overlay = $('countdown');
  const number = $('countdown-number');
  overlay.classList.remove('hidden');
  let current = seconds;
  number.textContent = current;
  const interval = setInterval(() => {
    current -= 1;
    if (current <= 0) {
      clearInterval(interval);
      overlay.classList.add('hidden');
    } else {
      number.textContent = current;
    }
  }, 1000);
}

// ---------------------------------------------------------------------------
// Eventos do jogo
// ---------------------------------------------------------------------------

socket.on('lobbyUpdate', (data) => {
  players = data.players;
  players.forEach((p) => {
    if (!displayedPositions.has(p.id)) displayedPositions.set(p.id, p.position);
  });
  if (role === 'host') {
    renderBoard();
    renderHostPlayers();
    if (data.state === 'lobby') {
      $('host-status').textContent = players.length === 0
        ? 'Sala aberta. Aguardando a turma entrar.'
        : `${players.length} participante(s) na sala. Quando todos entrarem, aperte Começar o jogo.`;
      $('host-podium').classList.add('hidden');
      $('btn-start-game').classList.remove('hidden');
      $('btn-next-round').classList.add('hidden');
      $('btn-restart').classList.add('hidden');
      $('host-explanation').classList.add('hidden');
      $('host-challenge').classList.add('hidden');
    }
  }
});

$('btn-start-game').addEventListener('click', () => socket.emit('startGame'));
$('btn-next-round').addEventListener('click', () => socket.emit('nextRound'));
$('btn-restart').addEventListener('click', () => socket.emit('restartGame'));

socket.on('gameStarting', (data) => {
  showCountdown(data.countdown || 3);
  if (role === 'host') {
    $('btn-start-game').classList.add('hidden');
    $('btn-next-round').classList.add('hidden');
    $('host-explanation').classList.add('hidden');
    $('host-status').textContent = 'Preparar…';
  }
});

socket.on('roundStart', (data) => {
  answeredThisRound = false;
  myRoundDetail = null;
  if (role === 'host') {
    $('host-status').textContent = `Desafio ${data.roundIndex + 1} de ${data.totalRounds}`;
    $('host-challenge').classList.remove('hidden');
    $('host-challenge-title').textContent = data.title;
    $('host-challenge-instruction').textContent = data.instruction;
    $('host-answered').textContent = 'Respostas: 0';
    startTimerBar($('host-timer-fill'), data.duration);
  }
  if (role === 'player') {
    showPlayerSection('player-challenge');
    $('challenge-title').textContent = data.title;
    $('challenge-instruction').textContent = data.instruction;
    const feedback = $('challenge-feedback');
    feedback.textContent = '';
    feedback.className = 'feedback';
    const area = $('challenge-area');
    area.style.pointerEvents = 'auto';
    area.style.opacity = '1';
    const scene = CHALLENGE_SCENES[data.challengeId];
    if (scene) {
      scene(area, (value, cb) => {
        if (answeredThisRound) return;
        actionCallback = cb || null;
        socket.emit('action', value);
      });
    }
    startTimerBar($('player-timer-fill'), data.duration);
  }
});

socket.on('myRoundResult', (detail) => {
  // Detalhe só meu (ex.: força da minha senha), recebido no fim da rodada.
  myRoundDetail = detail;
});

socket.on('actionResult', (res) => {
  const feedback = $('challenge-feedback');
  if (res.silent) {
    // Rascunho silencioso (Desafio 4): nenhum retorno visual.
    if (actionCallback) {
      const cb = actionCallback;
      actionCallback = null;
      cb(res);
    }
    return;
  }
  if (res.done) {
    answeredThisRound = true;
    $('challenge-area').style.pointerEvents = 'none';
    $('challenge-area').style.opacity = '0.75';
    if (res.hideOutcome) {
      // Desafio 4: entregou no escuro, resultado só no fim da rodada.
      feedback.textContent = 'Senha entregue! Aguarde o resultado da rodada…';
      feedback.className = 'feedback';
    } else {
      feedback.textContent = res.correct
        ? '✅ Você acertou! Aguarde o resultado da rodada…'
        : '❌ Não foi dessa vez. Aguarde o resultado da rodada…';
      feedback.className = `feedback ${res.correct ? 'good' : 'bad'}`;
    }
  } else if (res.message) {
    feedback.textContent = res.message;
    feedback.className = 'feedback bad';
  } else if (res.ok) {
    feedback.textContent = 'Isso! Continue…';
    feedback.className = 'feedback good';
  } else {
    feedback.textContent = 'Não é aí. Tente de novo.';
    feedback.className = 'feedback bad';
  }
  if (actionCallback) {
    const cb = actionCallback;
    actionCallback = null;
    cb(res);
  }
});

socket.on('answeredCount', (data) => {
  if (role === 'host') {
    $('host-answered').textContent = `Respostas: ${data.answered} de ${data.total}`;
  }
});

socket.on('roundEnd', (data) => {
  stopTimerBar();
  if (role === 'host') {
    animateBoardTo(data.players);
    renderHostPlayers();
    const correctCount = data.results.filter((r) => r.correct).length;
    $('host-status').textContent =
      `Fim do desafio ${data.roundIndex + 1}: ${correctCount} de ${data.results.length} acertaram e andaram um passo.`;
    $('host-challenge').classList.add('hidden');
    const explanation = $('host-explanation');
    explanation.textContent = data.explanation;
    explanation.classList.remove('hidden');
    const nextBtn = $('btn-next-round');
    nextBtn.textContent = data.isLast ? 'Ver o pódio 🏆' : 'Próximo desafio';
    nextBtn.classList.remove('hidden');
  }
  if (role === 'player') {
    players = data.players;
    const mine = data.results.find((r) => r.playerId === myPlayerId);
    showPlayerSection('player-result');
    const banner = $('result-banner');
    if (mine && myRoundDetail && myRoundDetail.forca) {
      // Desafio 4: força da própria senha, revelada só agora, sem repetir a senha.
      banner.textContent = mine.correct
        ? `✅ Sua senha: ${myRoundDetail.forca}! +${mine.points} pontos e um passo rumo ao centro`
        : `❌ Sua senha: ${myRoundDetail.forca}. ${mine.points > 0 ? `+${mine.points}` : '0'} pontos e fica onde está`;
      banner.className = mine.correct ? 'good' : 'bad';
    } else if (mine && mine.correct) {
      banner.textContent = `✅ Acertou! +${mine.points} pontos e um passo rumo ao centro`;
      banner.className = 'good';
    } else if (mine && mine.points > 0) {
      banner.textContent = `❌ Não andou desta vez. +${mine.points} pontos e fica onde está`;
      banner.className = 'bad';
    } else {
      banner.textContent = `❌ Errou. ${mine ? mine.points : -50} pontos e fica onde está`;
      banner.className = 'bad';
    }
    $('result-explanation').textContent = data.explanation;
    $('result-waiting').textContent = data.isLast
      ? 'Aguardando o pódio na TV…'
      : 'Aguardando o próximo desafio…';
    if (mine) {
      $('player-score').textContent = `${mine.score} pts`;
      renderMyLane($('player-lane-result'), mine.position);
    }
  }
});

// Pódio estilo Kahoot: os blocos entram um por vez, do último para o
// primeiro (3º, depois 2º, por último o 1º com confete). Ordem visual
// na tela: 2º à esquerda, 1º no centro mais alto, 3º à direita. Com
// menos de 3 jogadores, mostra só os lugares que existem, mantendo a
// entrada do último para o primeiro.
const PODIUM_STEP_SECONDS = 0.9;
function podiumHtml(ranking, compact) {
  const top = ranking.slice(0, 3);
  const order = [top[1], top[0], top[2]].filter(Boolean);
  // Atraso de entrada de cada lugar: o pior lugar entra primeiro e o
  // 1º entra por último (ex.: 3 jogadores -> 3º em 0s, 2º em 0,9s, 1º em 1,8s).
  const delayOf = (place) => (top.length - 1 - place) * PODIUM_STEP_SECONDS;
  const firstDelay = delayOf(0);
  const columns = order.map((p) => {
    const place = ranking.indexOf(p);
    return `<div class="podium-column place-${place + 1}${place === 0 ? ' first' : ''}"
        style="animation-delay:${delayOf(place).toFixed(2)}s">
      <div class="p-name">${escapeHtml(p.name)}</div>
      <div class="p-avatar">${avatarSVG(p.avatar)}</div>
      <div class="podium-block">
        <div class="podium-badge">${place + 1}</div>
        <div class="podium-points">${p.score}</div>
        <div class="podium-house">casa ${p.position}/${TOTAL_STEPS}</div>
      </div>
    </div>`;
  }).join('');
  // Confete só quando o 1º lugar entra.
  const confettiColors = ['#ffb703', '#e63946', '#2a9d4a', '#1d7fd1', '#ff7b00', '#ffffff'];
  let confetti = '';
  for (let i = 0; i < 90; i++) {
    const left = Math.random() * 100;
    const drift = (Math.random() * 160 - 80).toFixed(0);
    const spin = (Math.random() * 720 - 360).toFixed(0);
    const delay = firstDelay + Math.random() * 0.5;
    const duration = 1.8 + Math.random() * 1.2;
    confetti += `<span class="confetti-piece" style="left:${left.toFixed(1)}%;
      background:${confettiColors[i % confettiColors.length]};
      --drift:${drift}px; --spin:${spin}deg;
      animation-delay:${delay.toFixed(2)}s; animation-duration:${duration.toFixed(2)}s"></span>`;
  }
  return `<div class="podium-stage${compact ? ' podium-compact' : ''}"
      style="--first-delay:${firstDelay.toFixed(2)}s">
    <div class="podium-confetti" aria-hidden="true">${confetti}</div>
    <div class="podium-top">${columns}</div>
  </div>`;
}

socket.on('podium', (data) => {
  stopTimerBar();
  players = data.ranking;
  if (role === 'host') {
    animateBoardTo(data.ranking);
    $('host-status').textContent = 'Fim da corrida!';
    $('host-explanation').classList.add('hidden');
    $('btn-next-round').classList.add('hidden');
    $('btn-restart').classList.remove('hidden');
    const tableHtml = data.ranking.map((p, i) => `
      <tr><td>${i + 1}º</td>
      <td><span class="p-avatar">${avatarSVG(p.avatar)}</span> ${escapeHtml(p.name)}</td>
      <td>casa ${p.position}/${TOTAL_STEPS}</td><td><strong>${p.score} pts</strong></td></tr>`).join('');
    const tableDelay = (Math.min(3, data.ranking.length) * PODIUM_STEP_SECONDS).toFixed(2);
    const podium = $('host-podium');
    podium.innerHTML = `${podiumHtml(data.ranking, false)}
      <table class="ranking-table podium-table-in" style="animation-delay:${tableDelay}s">${tableHtml}</table>`;
    podium.classList.remove('hidden');
    podium.scrollIntoView({ behavior: 'smooth' });
  }
  if (role === 'player') {
    const place = data.ranking.findIndex((p) => p.id === myPlayerId);
    const me = data.ranking[place];
    showPlayerSection('player-final');
    $('final-summary').innerHTML = me
      ? `Você terminou em <strong>${place + 1}º lugar</strong><br />casa ${me.position}/${TOTAL_STEPS} · ${me.score} pontos`
      : '';
    $('player-podium').innerHTML = podiumHtml(data.ranking, true);
    if (me) {
      $('player-score').textContent = `${me.score} pts`;
      renderMyLane($('player-lane-final'), me.position);
    }
  }
});
