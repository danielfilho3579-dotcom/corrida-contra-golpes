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

// ---------------------------------------------------------------------------
// Tela inicial / entrada
// ---------------------------------------------------------------------------

if (salaParam) {
  roomCode = salaParam;
  showScreen('screen-join');
} else {
  showScreen('screen-home');
  makeQR($('home-qr'), location.origin + location.pathname);
}

$('btn-host-start').addEventListener('click', () => {
  socket.emit('createRoom', (res) => {
    if (!res.ok) return;
    role = 'host';
    roomCode = res.code;
    $('host-code').textContent = res.code;
    makeQR($('host-qr'), `${location.origin}${location.pathname}?sala=${res.code}`);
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

socket.on('podium', (data) => {
  stopTimerBar();
  players = data.ranking;
  if (role === 'host') {
    animateBoardTo(data.ranking);
    $('host-status').textContent = 'Fim da corrida!';
    $('host-explanation').classList.add('hidden');
    $('btn-next-round').classList.add('hidden');
    $('btn-restart').classList.remove('hidden');
    const medals = ['🥇', '🥈', '🥉'];
    const top = data.ranking.slice(0, 3);
    // Ordem visual do pódio: 2º, 1º, 3º
    const order = [top[1], top[0], top[2]].filter(Boolean);
    const podiumHtml = order.map((p) => {
      const place = data.ranking.indexOf(p);
      return `<div class="podium-place ${place === 0 ? 'first' : ''}">
        <div class="medal">${medals[place]}</div>
        <div class="p-avatar">${avatarSVG(p.avatar)}</div>
        <div class="p-name">${escapeHtml(p.name)}</div>
        <div>casa ${p.position}/${TOTAL_STEPS} · ${p.score} pts</div>
      </div>`;
    }).join('');
    const tableHtml = data.ranking.map((p, i) => `
      <tr><td>${i + 1}º</td>
      <td><span class="p-avatar">${avatarSVG(p.avatar)}</span> ${escapeHtml(p.name)}</td>
      <td>casa ${p.position}/${TOTAL_STEPS}</td><td><strong>${p.score} pts</strong></td></tr>`).join('');
    const podium = $('host-podium');
    podium.innerHTML = `<div class="podium-top">${podiumHtml}</div>
      <table class="ranking-table">${tableHtml}</table>`;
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
    if (me) {
      $('player-score').textContent = `${me.score} pts`;
      renderMyLane($('player-lane-final'), me.position);
    }
  }
});
