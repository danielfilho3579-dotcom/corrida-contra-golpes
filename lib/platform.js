// Plataforma fase 1: login do apresentador + "Meus jogos" + editor de
// desafios. Rotas JSON sob /api. O jogo ao vivo (salas/Socket.IO) não muda:
// jogador continua entrando só com nome e avatar, sem login.
//
// A persistência fica atrás de lib/store.js: Supabase quando configurado
// por variáveis de ambiente, JSON local em desenvolvimento/testes.

const crypto = require('crypto');
const express = require('express');
const store = require('./store');
const { TYPES, defaultChallenge, seedGame, sanitizeChallenge, str } = require('./templates');

const SESSION_COOKIE = 'ccg_session';
const SESSION_DAYS = 30;

function parseCookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
const sessionToken = (req) => parseCookies(req)[SESSION_COOKIE] || null;

function setSessionCookie(res, token) {
  res.setHeader('Set-Cookie',
    `${SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}`);
}
function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`);
}

// Envolve handler assíncrono e traduz err.status em resposta JSON.
const wrap = (fn) => (req, res) => fn(req, res).catch((err) => {
  res.status(err.status || 500).json({ error: err.message || 'Algo deu errado.' });
});

async function requireAuth(req, res, next) {
  const user = await store.userByToken(sessionToken(req)).catch(() => null);
  if (!user) return res.status(401).json({ error: 'Faça login para continuar.' });
  req.user = user;
  next();
}

// Jogo do usuário logado ou 404 (isolamento: não revela jogo de outro).
async function ownGame(req, res) {
  const game = await store.getGame(req.params.id);
  if (!game || game.ownerId !== req.user.id) {
    res.status(404).json({ error: 'Jogo não encontrado.' });
    return null;
  }
  return game;
}

// Conta nova (ou primeiro login com Google) nasce com o jogo original.
async function ensureSeedGame(user) {
  const games = await store.listGames(user.id);
  if (games.length === 0) await store.insertGame(seedGame(user.id));
}

const router = express.Router();

// --- autenticação -----------------------------------------------------------
router.post('/auth/register', wrap(async (req, res) => {
  const name = str(req.body?.name, 80);
  const email = str(req.body?.email, 120).toLowerCase();
  const password = String(req.body?.password || '');
  if (!name) return res.status(400).json({ error: 'Informe seu nome.' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: 'Informe um e-mail válido.' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'A senha precisa ter pelo menos 6 caracteres.' });
  }
  const { user, token } = await store.register({ name, email, password });
  await ensureSeedGame(user);
  setSessionCookie(res, token);
  res.status(201).json({ user });
}));

router.post('/auth/login', wrap(async (req, res) => {
  const email = str(req.body?.email, 120).toLowerCase();
  const password = String(req.body?.password || '');
  const { user, token } = await store.login({ email, password });
  setSessionCookie(res, token);
  res.json({ user });
}));

router.post('/auth/logout', wrap(async (req, res) => {
  await store.logout(sessionToken(req));
  clearSessionCookie(res);
  res.json({ ok: true });
}));

router.get('/auth/me', wrap(async (req, res) => {
  const user = await store.userByToken(sessionToken(req)).catch(() => null);
  res.json({ user, mode: store.mode, google: store.mode === 'supabase' });
}));

// Login com Google (só com Supabase): redireciona para o Supabase Auth,
// que volta para /auth-callback.html com o token no fragmento da URL.
router.get('/auth/google', (req, res) => {
  if (store.mode !== 'supabase') {
    return res.status(501).json({ error: 'Login com Google disponível só com o Supabase configurado.' });
  }
  const origin = `${req.protocol}://${req.get('host')}`;
  res.redirect(store.googleLoginUrl(origin));
});

// A página de retorno do Google entrega o token aqui e ele vira o cookie
// httpOnly da sessão (validado no Supabase antes de aceitar).
router.post('/auth/session', wrap(async (req, res) => {
  const token = String(req.body?.accessToken || '');
  const user = token && await store.userByToken(token).catch(() => null);
  if (!user) return res.status(401).json({ error: 'Sessão inválida.' });
  await ensureSeedGame(user);
  setSessionCookie(res, token);
  res.json({ user });
}));

// --- templates --------------------------------------------------------------
router.get('/templates', requireAuth, (req, res) => {
  res.json({
    types: Object.entries(TYPES).map(([type, label]) => ({
      type, label, challenge: defaultChallenge(type),
    })),
  });
});

// --- jogos ------------------------------------------------------------------
router.get('/games', requireAuth, wrap(async (req, res) => {
  res.json({ games: await store.listGames(req.user.id) });
}));

router.post('/games', requireAuth, wrap(async (req, res) => {
  const now = Date.now();
  const game = await store.insertGame({
    id: crypto.randomUUID(),
    ownerId: req.user.id,
    title: str(req.body?.title, 120) || 'Novo jogo',
    description: str(req.body?.description, 500),
    createdAt: now, updatedAt: now,
    challenges: [],
  });
  res.status(201).json({ game });
}));

router.get('/games/:id', requireAuth, wrap(async (req, res) => {
  const game = await ownGame(req, res);
  if (game) res.json({ game });
}));

router.put('/games/:id', requireAuth, wrap(async (req, res) => {
  const game = await ownGame(req, res);
  if (!game) return;
  if (req.body?.title !== undefined) game.title = str(req.body.title, 120) || game.title;
  if (req.body?.description !== undefined) game.description = str(req.body.description, 500);
  await store.updateGame(game);
  res.json({ game });
}));

router.post('/games/:id/duplicate', requireAuth, wrap(async (req, res) => {
  const game = await ownGame(req, res);
  if (!game) return;
  const copy = JSON.parse(JSON.stringify(game));
  const now = Date.now();
  copy.id = crypto.randomUUID();
  copy.title = `${game.title} (cópia)`.slice(0, 120);
  copy.createdAt = now;
  copy.updatedAt = now;
  copy.challenges.forEach((c) => { c.id = crypto.randomUUID(); });
  await store.insertGame(copy);
  res.status(201).json({ game: copy });
}));

router.delete('/games/:id', requireAuth, wrap(async (req, res) => {
  const game = await ownGame(req, res);
  if (!game) return;
  await store.deleteGame(game.id);
  res.json({ ok: true });
}));

// --- desafios dentro do jogo ------------------------------------------------
router.post('/games/:id/challenges', requireAuth, wrap(async (req, res) => {
  const game = await ownGame(req, res);
  if (!game) return;
  // Aceita { type } (cria do template) ou um desafio completo já editado.
  const raw = req.body?.challenge || defaultChallenge(req.body?.type);
  const challenge = raw && sanitizeChallenge(raw);
  if (!challenge) return res.status(400).json({ error: 'Desafio inválido. Confira os campos.' });
  game.challenges.push(challenge);
  await store.updateGame(game);
  res.status(201).json({ challenge, game });
}));

router.put('/games/:id/challenges/:challengeId', requireAuth, wrap(async (req, res) => {
  const game = await ownGame(req, res);
  if (!game) return;
  const index = game.challenges.findIndex((c) => c.id === req.params.challengeId);
  if (index < 0) return res.status(404).json({ error: 'Desafio não encontrado.' });
  const challenge = sanitizeChallenge(req.body?.challenge || req.body, req.params.challengeId);
  if (!challenge) return res.status(400).json({ error: 'Desafio inválido. Confira os campos.' });
  game.challenges[index] = challenge;
  await store.updateGame(game);
  res.json({ challenge, game });
}));

router.delete('/games/:id/challenges/:challengeId', requireAuth, wrap(async (req, res) => {
  const game = await ownGame(req, res);
  if (!game) return;
  const before = game.challenges.length;
  game.challenges = game.challenges.filter((c) => c.id !== req.params.challengeId);
  if (game.challenges.length === before) {
    return res.status(404).json({ error: 'Desafio não encontrado.' });
  }
  await store.updateGame(game);
  res.json({ game });
}));

// Reordenar: recebe { order: [challengeId, ...] } com todos os ids do jogo.
router.put('/games/:id/challenges-order', requireAuth, wrap(async (req, res) => {
  const game = await ownGame(req, res);
  if (!game) return;
  const order = Array.isArray(req.body?.order) ? req.body.order : [];
  const byId = new Map(game.challenges.map((c) => [c.id, c]));
  if (order.length !== game.challenges.length || order.some((cid) => !byId.has(cid))) {
    return res.status(400).json({ error: 'Ordem inválida.' });
  }
  game.challenges = order.map((cid) => byId.get(cid));
  await store.updateGame(game);
  res.json({ game });
}));

module.exports = router;
