// Adaptador LOCAL da camada de dados: arquivo JSON em data/.
// Usado em desenvolvimento e nos testes quando o Supabase não está
// configurado (sem SUPABASE_URL). NÃO use para publicar: no Render Free o
// disco é efêmero e contas/jogos somem a cada deploy. Para publicar,
// configure o Supabase (ver README e supabase/schema.sql).
//
// Interface (a mesma do adaptador Supabase, sempre assíncrona):
//   register({name,email,password}) -> { user, token }
//   login({email,password})         -> { user, token }
//   userByToken(token)              -> user | null
//   logout(token)
//   listGames(ownerId) / getGame(id) / insertGame(game)
//   updateGame(game) / deleteGame(id)
// Erros de negócio vêm com err.status (400/401/409) e mensagem em pt-BR.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const SESSION_DAYS = 30;

let db = null;
function load() {
  if (db) return db;
  try { db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); }
  catch { db = { users: [], games: [], sessions: [] }; }
  db.users ||= []; db.games ||= []; db.sessions ||= [];
  return db;
}
function save() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, DB_FILE);
}
const fail = (status, message) => Object.assign(new Error(message), { status });
const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email });

// Senha: hash scrypt com sal, nunca em texto.
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  return `scrypt:${salt}:${crypto.scryptSync(password, salt, 64).toString('hex')}`;
}
function verifyPassword(password, stored) {
  const [scheme, salt, hash] = String(stored || '').split(':');
  if (scheme !== 'scrypt' || !salt || !hash) return false;
  const candidate = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, 'hex');
  return candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected);
}

// Sessão: cookie leva o token; no arquivo fica só o hash dele.
const tokenHash = (t) => crypto.createHash('sha256').update(t).digest('hex');
function startSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  load().sessions.push({
    tokenHash: tokenHash(token), userId,
    expiresAt: Date.now() + SESSION_DAYS * 86400000,
  });
  save();
  return token;
}

module.exports = {
  mode: 'local',

  async register({ name, email, password }) {
    if (load().users.some((u) => u.email === email)) {
      throw fail(409, 'Já existe uma conta com esse e-mail. Faça login.');
    }
    const user = {
      id: crypto.randomUUID(), name, email,
      passwordHash: hashPassword(password), createdAt: Date.now(),
    };
    load().users.push(user);
    save();
    return { user: publicUser(user), token: startSession(user.id), isNew: true };
  },

  async login({ email, password }) {
    const user = load().users.find((u) => u.email === email);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      throw fail(401, 'E-mail ou senha incorretos.');
    }
    return { user: publicUser(user), token: startSession(user.id) };
  },

  async userByToken(token) {
    if (!token) return null;
    const session = load().sessions.find(
      (s) => s.tokenHash === tokenHash(token) && s.expiresAt > Date.now());
    if (!session) return null;
    const user = load().users.find((u) => u.id === session.userId);
    return user ? publicUser(user) : null;
  },

  async logout(token) {
    if (!token) return;
    const data = load();
    data.sessions = data.sessions.filter((s) => s.tokenHash !== tokenHash(token));
    save();
  },

  async listGames(ownerId) {
    return load().games
      .filter((g) => g.ownerId === ownerId)
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map((g) => ({
        id: g.id, title: g.title, description: g.description,
        challengeCount: g.challenges.length, updatedAt: g.updatedAt,
      }));
  },
  async getGame(id) {
    return load().games.find((g) => g.id === id) || null;
  },
  async insertGame(game) {
    load().games.push(game);
    save();
    return game;
  },
  async updateGame(game) {
    game.updatedAt = Date.now();
    save();
    return game;
  },
  async deleteGame(id) {
    const data = load();
    data.games = data.games.filter((g) => g.id !== id);
    save();
  },
};
