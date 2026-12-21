// Teste do adaptador Supabase sem conta real: sobe um "Supabase falso"
// (Auth + PostgREST mínimos, em memória) e o servidor do jogo apontando
// para ele pelas variáveis SUPABASE_*. Verifica cadastro, login, jogo
// semeado gravado nas tabelas, CRUD e isolamento — pelo mesmo caminho que
// produção vai usar. Uso: node test/supabase-adapter.js (roda no npm test).

const { spawn } = require('child_process');
const http = require('http');
const path = require('path');
const crypto = require('crypto');

const STUB_PORT = 3458;
const PORT = 3459;
const BASE = `http://localhost:${PORT}`;

let failures = 0;
const check = (name, ok) => {
  console.log(`${ok ? '✓' : '✗ FALHOU'} ${name}`);
  if (!ok) failures += 1;
};

// --- Supabase falso ----------------------------------------------------------
function makeStub() {
  const users = new Map();      // email -> {id,email,password,name}
  const tokens = new Map();     // token -> userId
  const tables = { profiles: [], games: [], challenges: [] };
  const seenKeys = [];

  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://stub');
    seenKeys.push({ path: url.pathname, apikey: req.headers.apikey });
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      const body = raw ? JSON.parse(raw) : null;
      const send = (status, data) => {
        res.writeHead(status, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(data));
      };
      const authUser = () => {
        const token = String(req.headers.authorization || '').replace('Bearer ', '');
        const id = tokens.get(token);
        return [...users.values()].find((u) => u.id === id) || null;
      };
      const pub = (u) => ({ id: u.id, email: u.email, user_metadata: { name: u.name } });

      // Auth
      if (url.pathname === '/auth/v1/signup') {
        if (users.has(body.email)) return send(400, { msg: 'User already registered' });
        const user = { id: crypto.randomUUID(), email: body.email, password: body.password, name: body.data?.name };
        users.set(body.email, user);
        const token = crypto.randomUUID();
        tokens.set(token, user.id);
        return send(200, { access_token: token, user: pub(user) });
      }
      if (url.pathname === '/auth/v1/token') {
        const user = users.get(body.email);
        if (!user || user.password !== body.password) return send(400, { error: 'invalid_grant' });
        const token = crypto.randomUUID();
        tokens.set(token, user.id);
        return send(200, { access_token: token, user: pub(user) });
      }
      if (url.pathname === '/auth/v1/user') {
        const user = authUser();
        return user ? send(200, pub(user)) : send(401, { msg: 'invalid token' });
      }
      if (url.pathname === '/auth/v1/logout') return send(204, {});

      // PostgREST mínimo: filtros eq., select com count embutido, CRUD.
      const match = url.pathname.match(/^\/rest\/v1\/(\w+)$/);
      if (match) {
        const table = tables[match[1]];
        if (!table) return send(404, { message: 'tabela inexistente' });
        const filters = [...url.searchParams.entries()]
          .filter(([k, v]) => v.startsWith('eq.'))
          .map(([k, v]) => [k, v.slice(3)]);
        const matches = (row) => filters.every(([k, v]) => String(row[k]) === v);
        if (req.method === 'GET') {
          let rows = table.filter(matches);
          if ((url.searchParams.get('select') || '').includes('challenges(count)')) {
            rows = rows.map((g) => ({
              ...g,
              challenges: [{ count: tables.challenges.filter((c) => c.game_id === g.id).length }],
            }));
          }
          return send(200, rows);
        }
        if (req.method === 'POST') {
          const rows = Array.isArray(body) ? body : [body];
          for (const row of rows) {
            const i = table.findIndex((r) => r.id === row.id);
            const full = { created_at: new Date().toISOString(), ...row };
            if (i >= 0) table[i] = { ...table[i], ...full };
            else table.push(full);
          }
          return send(201, rows);
        }
        if (req.method === 'PATCH') {
          table.filter(matches).forEach((row) => Object.assign(row, body));
          return send(200, []);
        }
        if (req.method === 'DELETE') {
          tables[match[1]] = table.filter((row) => !matches(row));
          if (match[1] === 'games') { // ON DELETE CASCADE
            const alive = new Set(tables.games.map((g) => g.id));
            tables.challenges = tables.challenges.filter((c) => alive.has(c.game_id));
          }
          return send(200, []);
        }
      }
      return send(404, { message: 'rota desconhecida no stub' });
    });
  });
  return { server, tables, seenKeys };
}

function client() {
  let cookie = '';
  return async (method, urlPath, body) => {
    const res = await fetch(BASE + urlPath, {
      method,
      headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) cookie = setCookie.split(';')[0];
    return { status: res.status, data: await res.json().catch(() => ({})) };
  };
}

async function waitServer() {
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(`${BASE}/api/auth/me`)).ok) return; } catch { /* subindo */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('servidor não subiu');
}

async function main() {
  const stub = makeStub();
  await new Promise((r) => stub.server.listen(STUB_PORT, r));
  const server = spawn('node', ['server.js'], {
    cwd: path.join(__dirname, '..'),
    env: {
      ...process.env,
      PORT: String(PORT),
      SUPABASE_URL: `http://localhost:${STUB_PORT}`,
      SUPABASE_ANON_KEY: 'anon-de-teste',
      SUPABASE_SERVICE_ROLE_KEY: 'service-de-teste',
    },
    stdio: 'ignore',
  });
  try {
    await waitServer();
    const ana = client();
    let r = await ana('GET', '/api/auth/me');
    check('modo supabase detectado e Google liberado',
      r.data.mode === 'supabase' && r.data.google === true);

    r = await ana('POST', '/api/auth/register',
      { name: 'Ana', email: 'ana@exemplo.com', password: 'segredo1' });
    check('cadastro via Supabase Auth', r.status === 201);
    check('perfil espelhado em profiles', stub.tables.profiles.length === 1);
    check('jogo semeado gravado em games + challenges (7)',
      stub.tables.games.length === 1 && stub.tables.challenges.length === 7);
    check('dados acessados com service role, auth com anon',
      stub.seenKeys.filter((k) => k.path.startsWith('/rest/')).every((k) => k.apikey === 'service-de-teste') &&
      stub.seenKeys.filter((k) => k.path.startsWith('/auth/')).every((k) => k.apikey === 'anon-de-teste'));

    r = await ana('GET', '/api/games');
    check('listar jogos com contagem de desafios',
      r.data.games.length === 1 && r.data.games[0].challengeCount === 7);
    const gameId = r.data.games[0].id;
    r = await ana('GET', `/api/games/${gameId}`);
    check('abrir jogo monta os desafios na ordem',
      r.data.game.challenges.length === 7 &&
      r.data.game.challenges[0].type === 'tap-errors');

    r = await ana('POST', `/api/games/${gameId}/challenges`, { type: 'quiz' });
    check('adicionar desafio grava linha nova', r.status === 201 && stub.tables.challenges.length === 8);
    r = await ana('PUT', `/api/games/${gameId}`, { title: 'Editado no Supabase' });
    check('editar jogo faz PATCH', stub.tables.games[0].title === 'Editado no Supabase');

    const bia = client();
    await bia('POST', '/api/auth/register',
      { name: 'Bia', email: 'bia@exemplo.com', password: 'segredo2' });
    r = await bia('GET', `/api/games/${gameId}`);
    check('isolamento entre usuários também no Supabase (404)', r.status === 404);

    r = await ana('DELETE', `/api/games/${gameId}`);
    check('apagar jogo remove desafios junto (cascade)',
      r.status === 200 && stub.tables.challenges.length === 7); // sobram os 7 da Bia

    const ana2 = client();
    r = await ana2('POST', '/api/auth/login',
      { email: 'ana@exemplo.com', password: 'segredo1' });
    check('login via Supabase Auth', r.status === 200);
  } finally {
    server.kill();
    stub.server.close();
  }
  console.log(failures === 0 ? '\nSUPABASE (stub): TODOS OS TESTES PASSARAM'
    : `\nSUPABASE (stub): ${failures} VERIFICAÇÃO(ÕES) FALHARAM`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error('Erro no teste do adaptador Supabase:', err.message);
  process.exit(1);
});
