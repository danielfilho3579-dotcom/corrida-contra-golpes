// Teste da plataforma fase 1: cadastro, login, sessão, CRUD de jogo e de
// desafio, duplicar, reordenar e isolamento entre usuários.
// Sobe o servidor numa porta própria com DATA_DIR temporário (não toca nos
// dados reais). Uso: node test/platform.js (também roda no npm test).

const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const PORT = 3457;
const BASE = `http://localhost:${PORT}`;

let failures = 0;
function check(name, ok) {
  console.log(`${ok ? '✓' : '✗ FALHOU'} ${name}`);
  if (!ok) failures += 1;
}

// Cliente HTTP simples com pote de cookies por usuário.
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
    try {
      const res = await fetch(`${BASE}/api/auth/me`);
      if (res.ok) return;
    } catch { /* ainda subindo */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('servidor não subiu');
}

async function main() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ccg-test-'));
  const server = spawn('node', ['server.js'], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir },
    stdio: 'ignore',
  });
  try {
    await waitServer();
    const ana = client();
    const bia = client();

    // Sem login, nada de jogos.
    let r = await ana('GET', '/api/games');
    check('sem login, /api/games responde 401', r.status === 401);
    r = await ana('GET', '/api/auth/me');
    check('sem login, /api/auth/me vem vazio', r.data.user === null);

    // Cadastro + validações.
    r = await ana('POST', '/api/auth/register',
      { name: 'Ana', email: 'ana@exemplo.com', password: '123' });
    check('senha curta é recusada', r.status === 400);
    r = await ana('POST', '/api/auth/register',
      { name: 'Ana', email: 'ana@exemplo.com', password: 'segredo1' });
    check('cadastro cria conta e já entra (cookie de sessão)',
      r.status === 201 && r.data.user.email === 'ana@exemplo.com');
    r = await client()('POST', '/api/auth/register',
      { name: 'Outra Ana', email: 'ana@exemplo.com', password: 'segredo1' });
    check('e-mail repetido é recusado', r.status === 409);

    // Jogo padrão semeado com os 7 desafios.
    r = await ana('GET', '/api/games');
    check('conta nova nasce com o jogo original (7 desafios)',
      r.data.games.length === 1 && r.data.games[0].challengeCount === 7);
    const seedId = r.data.games[0].id;
    r = await ana('GET', `/api/games/${seedId}`);
    const types = r.data.game.challenges.map((c) => c.type);
    check('jogo semeado cobre os templates (tap-errors, drag-box, actions, type-answer, classify, quiz)',
      ['tap-errors', 'drag-box', 'actions', 'type-answer', 'classify', 'quiz']
        .every((t) => types.includes(t)));

    // Senha nunca em texto no arquivo de dados.
    const dbRaw = fs.readFileSync(path.join(dataDir, 'db.json'), 'utf8');
    check('senha guardada só como hash scrypt', dbRaw.includes('scrypt:') && !dbRaw.includes('segredo1'));

    // Login errado / certo / logout.
    r = await client()('POST', '/api/auth/login',
      { email: 'ana@exemplo.com', password: 'errada' });
    check('login com senha errada responde 401', r.status === 401);
    const ana2 = client();
    r = await ana2('POST', '/api/auth/login',
      { email: 'ana@exemplo.com', password: 'segredo1' });
    check('login correto entra', r.status === 200 && r.data.user.name === 'Ana');
    r = await ana2('POST', '/api/auth/logout');
    r = await ana2('GET', '/api/games');
    check('depois de sair, volta a pedir login', r.status === 401);

    // CRUD de jogo.
    r = await ana('POST', '/api/games', { title: 'Meu quiz', description: 'Teste' });
    check('criar jogo', r.status === 201 && r.data.game.challenges.length === 0);
    const gameId = r.data.game.id;
    r = await ana('PUT', `/api/games/${gameId}`, { title: 'Meu quiz editado' });
    check('editar título do jogo', r.data.game.title === 'Meu quiz editado');

    // Adicionar desafios pelos templates e editar.
    r = await ana('POST', `/api/games/${gameId}/challenges`, { type: 'quiz' });
    check('adicionar quiz pelo template', r.status === 201 && r.data.challenge.type === 'quiz');
    const quizId = r.data.challenge.id;
    r = await ana('POST', `/api/games/${gameId}/challenges`, { type: 'truefalse' });
    const tfId = r.data.challenge.id;
    r = await ana('PUT', `/api/games/${gameId}/challenges/${quizId}`, {
      challenge: {
        type: 'quiz', title: 'Pergunta 1', instruction: 'Escolha uma',
        duration: 30, points: 150, explanation: 'Porque sim.',
        config: { question: '2 + 2?', options: ['3', '4'], correctIndex: 1 },
      },
    });
    check('editar desafio (texto, gabarito, tempo, pontos, explicação)',
      r.data.challenge.title === 'Pergunta 1' &&
      r.data.challenge.config.correctIndex === 1 &&
      r.data.challenge.duration === 30 && r.data.challenge.points === 150);
    r = await ana('PUT', `/api/games/${gameId}/challenges/${quizId}`, {
      challenge: { type: 'quiz', title: 'Quebrado', config: { question: '?', options: ['só uma'], correctIndex: 0 } },
    });
    check('quiz com menos de 2 alternativas é recusado', r.status === 400);

    // Reordenar e apagar desafio.
    r = await ana('PUT', `/api/games/${gameId}/challenges-order`, { order: [tfId, quizId] });
    check('reordenar desafios', r.data.game.challenges[0].id === tfId);
    r = await ana('DELETE', `/api/games/${gameId}/challenges/${tfId}`);
    check('apagar desafio', r.data.game.challenges.length === 1);

    // Duplicar jogo (ids novos).
    r = await ana('POST', `/api/games/${gameId}/duplicate`);
    check('duplicar jogo com "(cópia)" e desafios copiados',
      r.status === 201 && r.data.game.title.includes('(cópia)') &&
      r.data.game.challenges.length === 1 && r.data.game.id !== gameId);
    const copyId = r.data.game.id;

    // Isolamento: Bia não vê nem mexe nos jogos da Ana.
    await bia('POST', '/api/auth/register',
      { name: 'Bia', email: 'bia@exemplo.com', password: 'segredo2' });
    r = await bia('GET', `/api/games/${gameId}`);
    check('outro usuário não acessa o jogo (404)', r.status === 404);
    r = await bia('PUT', `/api/games/${gameId}`, { title: 'Roubado' });
    check('outro usuário não edita o jogo (404)', r.status === 404);
    r = await bia('DELETE', `/api/games/${gameId}`);
    check('outro usuário não apaga o jogo (404)', r.status === 404);
    r = await bia('GET', '/api/games');
    check('lista da Bia só tem o jogo dela',
      r.data.games.length === 1 && r.data.games[0].id !== gameId);

    // Apagar jogo próprio.
    r = await ana('DELETE', `/api/games/${copyId}`);
    check('apagar jogo próprio', r.status === 200);
    r = await ana('GET', `/api/games/${copyId}`);
    check('jogo apagado some', r.status === 404);

    // Templates listados para o editor.
    r = await ana('GET', '/api/templates');
    check('templates incluem quiz, verdadeiro/falso, tocar nos erros, arrastar, classificar e digitar',
      ['quiz', 'truefalse', 'tap-errors', 'drag-box', 'classify', 'type-answer']
        .every((t) => r.data.types.some((x) => x.type === t)));
  } finally {
    server.kill();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
  console.log(failures === 0 ? '\nPLATAFORMA: TODOS OS TESTES PASSARAM'
    : `\nPLATAFORMA: ${failures} VERIFICAÇÃO(ÕES) FALHARAM`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error('Erro no teste da plataforma:', err.message);
  process.exit(1);
});
