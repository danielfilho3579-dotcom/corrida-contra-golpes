// Painel do apresentador (fase 1): login, Meus jogos e editor de desafios
// a partir dos templates. Conversa com as rotas /api (lib/platform.js).

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let user = null;
let templates = [];       // [{ type, label, challenge }]
let currentGame = null;   // jogo aberto no editor
let editingId = null;     // desafio em edição
let authMode = 'login';   // 'login' | 'register'

async function api(path, options = {}) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Algo deu errado. Tente de novo.');
  return data;
}

function show(view) {
  for (const id of ['view-auth', 'view-games', 'view-editor']) {
    $(id).classList.toggle('hidden', id !== view);
  }
  $('painel-user').classList.toggle('hidden', !user);
  if (user) $('painel-user-name').textContent = `Olá, ${user.name}`;
}

// ---------------------------------------------------------------------------
// Login / criar conta
// ---------------------------------------------------------------------------
$('btn-auth-toggle').addEventListener('click', () => {
  authMode = authMode === 'login' ? 'register' : 'login';
  $('auth-title').textContent = authMode === 'login' ? 'Entrar' : 'Criar conta';
  $('btn-auth').textContent = authMode === 'login' ? 'Entrar' : 'Criar conta e entrar';
  $('field-name').classList.toggle('hidden', authMode === 'login');
  $('btn-auth-toggle').textContent = authMode === 'login'
    ? 'Ainda não tenho conta — criar conta'
    : 'Já tenho conta — entrar';
  $('auth-error').classList.add('hidden');
});

$('form-auth').addEventListener('submit', async (e) => {
  e.preventDefault();
  const body = {
    name: $('auth-name').value.trim(),
    email: $('auth-email').value.trim(),
    password: $('auth-password').value,
  };
  try {
    const data = await api(`/api/auth/${authMode}`, { method: 'POST', body });
    user = data.user;
    await enterPanel();
  } catch (err) {
    $('auth-error').textContent = err.message;
    $('auth-error').classList.remove('hidden');
  }
});

$('btn-logout').addEventListener('click', async () => {
  await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
  user = null;
  currentGame = null;
  show('view-auth');
});

// ---------------------------------------------------------------------------
// Meus jogos
// ---------------------------------------------------------------------------
async function enterPanel() {
  const [tpl] = await Promise.all([api('/api/templates')]);
  templates = tpl.types;
  $('template-select').innerHTML = templates
    .map((t) => `<option value="${esc(t.type)}">${esc(t.label)}</option>`).join('');
  await loadGames();
}

async function loadGames() {
  const { games } = await api('/api/games');
  $('games-empty').classList.toggle('hidden', games.length > 0);
  $('games-list').innerHTML = games.map((g) => `
    <section class="card game-card">
      <h3>${esc(g.title)}</h3>
      <p class="muted">${esc(g.description || 'Sem descrição.')}</p>
      <p class="meta">${g.challengeCount} desafio(s)</p>
      <div class="row">
        <button class="btn-action" data-open="${g.id}" type="button">Editar</button>
        <button class="btn-ghost" data-duplicate="${g.id}" type="button">Duplicar</button>
        <button class="btn-ghost danger" data-delete="${g.id}" type="button">Apagar</button>
      </div>
    </section>`).join('');
  $('games-list').querySelectorAll('[data-open]').forEach((b) =>
    b.addEventListener('click', () => openGame(b.dataset.open)));
  $('games-list').querySelectorAll('[data-duplicate]').forEach((b) =>
    b.addEventListener('click', async () => {
      await api(`/api/games/${b.dataset.duplicate}/duplicate`, { method: 'POST' });
      loadGames();
    }));
  $('games-list').querySelectorAll('[data-delete]').forEach((b) =>
    b.addEventListener('click', async () => {
      if (!confirm('Apagar este jogo? Não tem como desfazer.')) return;
      await api(`/api/games/${b.dataset.delete}`, { method: 'DELETE' });
      loadGames();
    }));
  show('view-games');
}

$('btn-new-game').addEventListener('click', async () => {
  const title = prompt('Nome do novo jogo:', 'Novo jogo');
  if (title === null) return;
  const { game } = await api('/api/games', { method: 'POST', body: { title } });
  openGame(game.id);
});

$('btn-back-games').addEventListener('click', loadGames);

// ---------------------------------------------------------------------------
// Editor do jogo
// ---------------------------------------------------------------------------
async function openGame(id) {
  const { game } = await api(`/api/games/${id}`);
  currentGame = game;
  editingId = null;
  $('game-title').value = game.title;
  $('game-description').value = game.description || '';
  $('challenge-editor').classList.add('hidden');
  renderChallenges();
  show('view-editor');
}

$('btn-save-game').addEventListener('click', async () => {
  const { game } = await api(`/api/games/${currentGame.id}`, {
    method: 'PUT',
    body: { title: $('game-title').value, description: $('game-description').value },
  });
  currentGame = game;
  flash('game-saved');
});

function flash(id) {
  $(id).classList.remove('hidden');
  setTimeout(() => $(id).classList.add('hidden'), 2000);
}

const typeLabel = (type) => (templates.find((t) => t.type === type) || {}).label || type;

function renderChallenges() {
  $('challenges-list').innerHTML = currentGame.challenges.map((c, i) => `
    <li class="challenge-row ${c.id === editingId ? 'selected' : ''}">
      <span class="num">${i + 1}</span>
      <div class="info"><strong>${esc(c.title)}</strong>
        <span>${esc(typeLabel(c.type))} · ${c.duration}s · ${c.points} pontos</span></div>
      <button class="btn-ghost" data-up="${i}" type="button" ${i === 0 ? 'disabled' : ''} aria-label="Subir">↑</button>
      <button class="btn-ghost" data-down="${i}" type="button" ${i === currentGame.challenges.length - 1 ? 'disabled' : ''} aria-label="Descer">↓</button>
      <button class="btn-ghost" data-edit="${c.id}" type="button">Editar</button>
      <button class="btn-ghost danger" data-remove="${c.id}" type="button">Apagar</button>
    </li>`).join('') ||
    '<li class="muted">Nenhum desafio ainda. Adicione o primeiro pelo template acima.</li>';

  const list = $('challenges-list');
  list.querySelectorAll('[data-edit]').forEach((b) =>
    b.addEventListener('click', () => editChallenge(b.dataset.edit)));
  list.querySelectorAll('[data-remove]').forEach((b) =>
    b.addEventListener('click', async () => {
      if (!confirm('Apagar este desafio?')) return;
      const { game } = await api(
        `/api/games/${currentGame.id}/challenges/${b.dataset.remove}`, { method: 'DELETE' });
      currentGame = game;
      if (editingId === b.dataset.remove) {
        editingId = null;
        $('challenge-editor').classList.add('hidden');
      }
      renderChallenges();
    }));
  const move = async (index, delta) => {
    const order = currentGame.challenges.map((c) => c.id);
    [order[index], order[index + delta]] = [order[index + delta], order[index]];
    const { game } = await api(`/api/games/${currentGame.id}/challenges-order`,
      { method: 'PUT', body: { order } });
    currentGame = game;
    renderChallenges();
  };
  list.querySelectorAll('[data-up]').forEach((b) =>
    b.addEventListener('click', () => move(Number(b.dataset.up), -1)));
  list.querySelectorAll('[data-down]').forEach((b) =>
    b.addEventListener('click', () => move(Number(b.dataset.down), 1)));
}

$('btn-add-challenge').addEventListener('click', async () => {
  const { game, challenge } = await api(`/api/games/${currentGame.id}/challenges`, {
    method: 'POST', body: { type: $('template-select').value },
  });
  currentGame = game;
  renderChallenges();
  editChallenge(challenge.id);
});

// --- formulário do desafio, um formato por tipo -----------------------------
// Itens vão em linhas de texto simples, fáceis de editar no celular:
//   tap-errors / actions : "texto | erro"  (ou | certo); sem marca = normal
//   drag-box / classify  : "item | 1"      (número da caixa certa)
//   quiz                 : uma alternativa por linha + número da certa
function configFormHtml(c) {
  const cfg = c.config;
  switch (c.type) {
    case 'quiz':
      return `
        <label>Pergunta <textarea id="cfg-question" rows="2" maxlength="500">${esc(cfg.question)}</textarea></label>
        <label>Alternativas (uma por linha, de 2 a 4)
          <textarea id="cfg-options" rows="4">${esc(cfg.options.join('\n'))}</textarea></label>
        <label>Número da alternativa certa (começando em 1)
          <input id="cfg-correct" type="number" min="1" max="4" value="${cfg.correctIndex + 1}" /></label>`;
    case 'truefalse':
      return `
        <label>Afirmação <textarea id="cfg-statement" rows="2" maxlength="500">${esc(cfg.statement)}</textarea></label>
        <label>A afirmação é…
          <select id="cfg-correct">
            <option value="true" ${cfg.correct ? 'selected' : ''}>Verdadeira</option>
            <option value="false" ${!cfg.correct ? 'selected' : ''}>Falsa</option>
          </select></label>`;
    case 'tap-errors':
      return `<label>Trechos tocáveis (um por linha; marque os erros com " | erro")
        <textarea id="cfg-items" rows="8">${esc(cfg.items.map((i) => i.label + (i.isError ? ' | erro' : '')).join('\n'))}</textarea>
        <span class="hint">Exemplo: Assunto: URGENTE, responda já! | erro</span></label>`;
    case 'actions':
      return `<label>Ações (uma por linha; marque as certas com " | certo")
        <textarea id="cfg-items" rows="8">${esc(cfg.items.map((i) => i.label + (i.isCorrect ? ' | certo' : '')).join('\n'))}</textarea>
        <span class="hint">Exemplo: Bloquear o computador | certo</span></label>`;
    case 'drag-box':
    case 'classify':
      return `
        <label>Caixas (uma por linha)
          <textarea id="cfg-boxes" rows="3">${esc(cfg.boxes.join('\n'))}</textarea></label>
        <label>Itens (um por linha, com o número da caixa certa)
          <textarea id="cfg-items" rows="8">${esc(cfg.items.map((i) => `${i.label} | ${i.box + 1}`).join('\n'))}</textarea>
          <span class="hint">Exemplo: ${esc(cfg.items[0]?.label || 'Item')} | 1</span></label>`;
    case 'type-answer':
      return `
        <label>Texto do campo <input id="cfg-prompt" maxlength="200" value="${esc(cfg.prompt)}" /></label>
        <label>Modo
          <select id="cfg-mode">
            <option value="senha-forte" ${cfg.mode === 'senha-forte' ? 'selected' : ''}>Senha forte (avalia a força, sem gabarito)</option>
            <option value="resposta" ${cfg.mode === 'resposta' ? 'selected' : ''}>Resposta certa (texto exato)</option>
          </select></label>
        <label>Resposta certa (só no modo resposta certa)
          <input id="cfg-answer" maxlength="200" value="${esc(cfg.answer)}" /></label>`;
    default:
      return '';
  }
}

function readConfig(type) {
  const lines = (id) => $(id).value.split('\n').map((s) => s.trim()).filter(Boolean);
  switch (type) {
    case 'quiz':
      return {
        question: $('cfg-question').value.trim(),
        options: lines('cfg-options').slice(0, 4),
        correctIndex: Math.max(0, Number($('cfg-correct').value || 1) - 1),
      };
    case 'truefalse':
      return { statement: $('cfg-statement').value.trim(), correct: $('cfg-correct').value === 'true' };
    case 'tap-errors':
      return { items: lines('cfg-items').map((line) => {
        const [label, mark] = line.split('|').map((s) => s.trim());
        return { label, isError: /^erro$/i.test(mark || '') };
      }) };
    case 'actions':
      return { items: lines('cfg-items').map((line) => {
        const [label, mark] = line.split('|').map((s) => s.trim());
        return { label, isCorrect: /^certo$/i.test(mark || '') };
      }) };
    case 'drag-box':
    case 'classify':
      return {
        boxes: lines('cfg-boxes'),
        items: lines('cfg-items').map((line) => {
          const [label, mark] = line.split('|').map((s) => s.trim());
          return { label, box: Math.max(0, Number(mark || 1) - 1) };
        }),
      };
    case 'type-answer':
      return {
        prompt: $('cfg-prompt').value.trim(),
        mode: $('cfg-mode').value,
        answer: $('cfg-answer').value.trim(),
      };
    default:
      return {};
  }
}

function readChallengeForm() {
  const current = currentGame.challenges.find((c) => c.id === editingId);
  return {
    type: current.type,
    title: $('ch-title').value.trim(),
    instruction: $('ch-instruction').value.trim(),
    duration: Number($('ch-duration').value || 45),
    points: Number($('ch-points').value || 100),
    explanation: $('ch-explanation').value.trim(),
    config: readConfig(current.type),
  };
}

function editChallenge(id) {
  const c = currentGame.challenges.find((x) => x.id === id);
  if (!c) return;
  editingId = id;
  $('challenge-editor-title').textContent = `Editar: ${c.title}`;
  $('ch-title').value = c.title;
  $('ch-type').value = typeLabel(c.type);
  $('ch-duration').value = c.duration;
  $('ch-points').value = c.points;
  $('ch-instruction').value = c.instruction || '';
  $('ch-explanation').value = c.explanation || '';
  $('ch-config').innerHTML = configFormHtml(c);
  $('ch-error').classList.add('hidden');
  $('challenge-editor').classList.remove('hidden');
  renderChallenges();
  renderPreview(c);
  $('challenge-editor').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

$('btn-save-challenge').addEventListener('click', async () => {
  try {
    const { game } = await api(
      `/api/games/${currentGame.id}/challenges/${editingId}`,
      { method: 'PUT', body: { challenge: readChallengeForm() } });
    currentGame = game;
    $('ch-error').classList.add('hidden');
    flash('ch-saved');
    renderChallenges();
    renderPreview(currentGame.challenges.find((c) => c.id === editingId));
  } catch (err) {
    $('ch-error').textContent = err.message;
    $('ch-error').classList.remove('hidden');
  }
});

// Atualiza a pré-visualização ao digitar (sem salvar).
$('challenge-editor').addEventListener('input', () => {
  if (!editingId) return;
  try { renderPreview({ ...readChallengeForm(), id: editingId }); } catch { /* formulário incompleto */ }
});

// ---------------------------------------------------------------------------
// Pré-visualização simples (interativa, sem pontuar de verdade)
// ---------------------------------------------------------------------------
function renderPreview(c) {
  if (!c) return;
  const cfg = c.config || {};
  let body = '';
  if (c.type === 'quiz') {
    body = `<p>${esc(cfg.question)}</p><div class="p-options">${
      cfg.options.map((o, i) => `<button class="p-option" data-pick="${i}" type="button">${esc(o)}</button>`).join('')
    }</div>`;
  } else if (c.type === 'truefalse') {
    body = `<p>${esc(cfg.statement)}</p><div class="p-options">
      <button class="p-option" data-pick="true" type="button">Verdadeiro</button>
      <button class="p-option" data-pick="false" type="button">Falso</button></div>`;
  } else if (c.type === 'tap-errors' || c.type === 'actions') {
    const flag = c.type === 'tap-errors' ? 'isError' : 'isCorrect';
    body = `<div class="p-scene">${cfg.items.map((i) =>
      `<span class="p-tap" data-hit="${i[flag] ? '1' : '0'}">${esc(i.label)}</span>`).join('')}</div>`;
  } else if (c.type === 'drag-box' || c.type === 'classify') {
    body = `<div class="p-boxes">${cfg.boxes.map((box, bi) => `
      <div class="p-box"><strong>${esc(box)}</strong>${
        cfg.items.filter((i) => i.box === bi)
          .map((i) => `<span class="p-item">${esc(i.label)}</span>`).join('') || '<span class="muted">vazia</span>'
      }</div>`).join('')}</div>
      <p class="p-instruction">No jogo, os itens vêm embaralhados para arrastar.</p>`;
  } else if (c.type === 'type-answer') {
    body = `<input type="${cfg.mode === 'senha-forte' ? 'password' : 'text'}"
      placeholder="${esc(cfg.prompt)}" autocomplete="off" />`;
  }
  $('ch-preview').innerHTML = `
    <h5>${esc(c.title)}</h5>
    ${c.instruction ? `<p class="p-instruction">${esc(c.instruction)}</p>` : ''}
    ${body}
    <p class="p-feedback" data-feedback></p>
    <p class="p-instruction">${c.duration}s · ${c.points} pontos</p>`;

  const feedback = $('ch-preview').querySelector('[data-feedback]');
  $('ch-preview').querySelectorAll('[data-pick]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const right = c.type === 'quiz'
        ? Number(btn.dataset.pick) === cfg.correctIndex
        : (btn.dataset.pick === 'true') === cfg.correct;
      btn.classList.add(right ? 'right' : 'wrong');
      feedback.textContent = right ? 'Acertou! 🎉' : 'Não foi dessa vez.';
    });
  });
  $('ch-preview').querySelectorAll('[data-hit]').forEach((el) => {
    el.addEventListener('click', () => {
      const hit = el.dataset.hit === '1';
      el.classList.add(hit ? 'found' : 'missed');
      feedback.textContent = hit ? 'Isso aí! +20' : 'Ops, esse não. −10';
    });
  });
}

// ---------------------------------------------------------------------------
(async function init() {
  try {
    const { user: me, google } = await api('/api/auth/me');
    user = me;
    $('btn-google').classList.toggle('hidden', !google);
  } catch { user = null; }
  if (user) await enterPanel();
  else show('view-auth');
})();
