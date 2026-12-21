// Adaptador SUPABASE da camada de dados (para publicar).
//
// Desenho:
// - Login é do Supabase Auth (e-mail/senha e Google). O servidor fala com
//   /auth/v1 usando a chave anon; o token de acesso vira o cookie httpOnly.
// - Jogos/desafios ficam nas tabelas public.games e public.challenges
//   (ver supabase/schema.sql) e o servidor acessa via PostgREST
//   (/rest/v1) com a SERVICE ROLE KEY, que ignora o RLS — por isso o
//   isolamento por dono é garantido aqui e nas rotas (owner_id sempre
//   conferido). A service role key NUNCA vai para o navegador nem para o
//   código: só variável de ambiente no servidor (Render).
// - Variáveis: SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY.
//
// Mesma interface assíncrona do adaptador local (lib/store-local.js).

const URL_BASE = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
const ANON = process.env.SUPABASE_ANON_KEY || '';
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

const fail = (status, message) => Object.assign(new Error(message), { status });

async function request(pathname, { method = 'GET', key, token, body, prefer } = {}) {
  const res = await fetch(`${URL_BASE}${pathname}`, {
    method,
    headers: {
      apikey: key,
      Authorization: `Bearer ${token || key}`,
      'Content-Type': 'application/json',
      ...(prefer ? { Prefer: prefer } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = (data && (data.msg || data.message || data.error_description || data.error)) || '';
    throw fail(res.status, msg);
  }
  return data;
}

const auth = (pathname, opts = {}) => request(pathname, { key: ANON, ...opts });
const rest = (pathname, opts = {}) => request(pathname, { key: SERVICE, ...opts });

const publicUser = (u) => ({
  id: u.id,
  name: u.user_metadata?.name || u.user_metadata?.full_name || (u.email || '').split('@')[0],
  email: u.email,
});

async function upsertProfile(user) {
  await rest('/rest/v1/profiles', {
    method: 'POST',
    prefer: 'resolution=merge-duplicates',
    body: { id: user.id, name: user.name, email: user.email },
  }).catch(() => {}); // perfil é espelho; não bloqueia o login
}

// --- mapeamento jogo <-> linhas ---------------------------------------------
function gameRow(game) {
  return {
    id: game.id, owner_id: game.ownerId, title: game.title,
    description: game.description || '',
    updated_at: new Date(game.updatedAt || Date.now()).toISOString(),
  };
}
function challengeRows(game) {
  return game.challenges.map((c, i) => ({
    id: c.id, game_id: game.id, position: i, type: c.type, title: c.title,
    instruction: c.instruction || '', duration: c.duration, points: c.points,
    explanation: c.explanation || '', config: c.config,
  }));
}
function toGame(row, challenges) {
  return {
    id: row.id, ownerId: row.owner_id, title: row.title,
    description: row.description || '',
    createdAt: Date.parse(row.created_at) || Date.now(),
    updatedAt: Date.parse(row.updated_at) || Date.now(),
    challenges: (challenges || [])
      .sort((a, b) => a.position - b.position)
      .map((c) => ({
        id: c.id, type: c.type, title: c.title, instruction: c.instruction,
        duration: c.duration, points: c.points, explanation: c.explanation,
        config: c.config,
      })),
  };
}

async function replaceChallenges(game) {
  await rest(`/rest/v1/challenges?game_id=eq.${game.id}`, { method: 'DELETE' });
  if (game.challenges.length) {
    await rest('/rest/v1/challenges', { method: 'POST', body: challengeRows(game) });
  }
}

module.exports = {
  mode: 'supabase',

  // URL de login com Google (Supabase Auth). O retorno cai em
  // /auth-callback.html, que entrega o token ao servidor p/ virar cookie.
  googleLoginUrl(origin) {
    const redirect = encodeURIComponent(`${origin}/auth-callback.html`);
    return `${URL_BASE}/auth/v1/authorize?provider=google&redirect_to=${redirect}`;
  },

  async register({ name, email, password }) {
    let data;
    try {
      data = await auth('/auth/v1/signup', {
        method: 'POST',
        body: { email, password, data: { name } },
      });
    } catch (err) {
      if (/already|registered|exists/i.test(err.message)) {
        throw fail(409, 'Já existe uma conta com esse e-mail. Faça login.');
      }
      throw fail(400, 'Não foi possível criar a conta. Confira os dados.');
    }
    // Com confirmação de e-mail ligada no Supabase, o signup não devolve
    // sessão: avisamos para confirmar e depois entrar. (Dá para desligar a
    // confirmação em Authentication > Providers > Email, se preferir.)
    if (!data.access_token) {
      throw fail(400, 'Conta criada! Confirme o e-mail que o Supabase enviou e depois faça login.');
    }
    const user = publicUser(data.user);
    await upsertProfile(user);
    return { user, token: data.access_token, isNew: true };
  },

  async login({ email, password }) {
    let data;
    try {
      data = await auth('/auth/v1/token?grant_type=password', {
        method: 'POST', body: { email, password },
      });
    } catch {
      throw fail(401, 'E-mail ou senha incorretos.');
    }
    const user = publicUser(data.user);
    await upsertProfile(user);
    return { user, token: data.access_token };
  },

  async userByToken(token) {
    if (!token) return null;
    try {
      const u = await auth('/auth/v1/user', { token });
      const user = publicUser(u);
      await upsertProfile(user); // cobre o primeiro login com Google
      return user;
    } catch {
      return null;
    }
  },

  async logout(token) {
    if (!token) return;
    await auth('/auth/v1/logout', { method: 'POST', token }).catch(() => {});
  },

  async listGames(ownerId) {
    const rows = await rest(
      `/rest/v1/games?owner_id=eq.${ownerId}&select=id,title,description,updated_at,challenges(count)&order=updated_at.desc`);
    return rows.map((r) => ({
      id: r.id, title: r.title, description: r.description || '',
      challengeCount: r.challenges?.[0]?.count ?? 0,
      updatedAt: Date.parse(r.updated_at) || 0,
    }));
  },

  async getGame(id) {
    const rows = await rest(`/rest/v1/games?id=eq.${encodeURIComponent(id)}&select=*`);
    if (!rows.length) return null;
    const challenges = await rest(
      `/rest/v1/challenges?game_id=eq.${rows[0].id}&select=*&order=position.asc`);
    return toGame(rows[0], challenges);
  },

  async insertGame(game) {
    await rest('/rest/v1/games', { method: 'POST', body: gameRow(game) });
    await replaceChallenges(game);
    return game;
  },

  async updateGame(game) {
    game.updatedAt = Date.now();
    await rest(`/rest/v1/games?id=eq.${game.id}`, { method: 'PATCH', body: gameRow(game) });
    await replaceChallenges(game);
    return game;
  },

  async deleteGame(id) {
    // challenges somem junto (ON DELETE CASCADE no schema).
    await rest(`/rest/v1/games?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE' });
  },
};
