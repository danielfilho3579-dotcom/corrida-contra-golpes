// Corrida contra golpes — servidor do jogo
// Express + Socket.IO. Estado das salas em memória (sem banco de dados).
// O servidor valida todas as respostas: pontos e posições nunca vêm do cliente.

const path = require('path');
const http = require('http');
const express = require('express');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, 'public')));

// ---------------------------------------------------------------------------
// Desafios: definição e validação no servidor
// Cada desafio tem uma máquina de estados por jogador:
//   init()        -> estado inicial da tentativa
//   action(state, value) -> { ok, done, correct, progress, message }
// "ok" = a ação foi um acerto parcial; "done" = tentativa encerrada;
// "correct" = acertou o desafio inteiro.
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Desafio 4: avaliação de força da senha (só no servidor, sem log da senha)
// Pontos de força de 0 a 200: tamanho e mistura de tipos somam; sequência,
// repetição, data e palavra comum derrubam. Forte/muito forte anda o passo
// e ganha bônus de velocidade (até +50) no endRound.
// ---------------------------------------------------------------------------

const COMMON_PASSWORD_WORDS = [
  'senha', 'password', 'admin', 'escola', 'empresa', 'deus', 'amor',
  'brasil', 'futebol', 'qwerty', '123456', '12345', 'abc123', 'letmein',
  'welcome', 'monkey', 'dragon', 'master', 'sunshine', 'princess',
  'football', 'baseball', 'superman', 'batman', 'login', 'usuario',
  'diretor', 'trabalho', 'familia', 'jesus', 'maria', 'michael', 'shadow',
  'suporte', 'microsoft', 'google', 'netflix', 'cavalo123',
];

function evaluatePassword(password) {
  const pw = String(password || '').slice(0, 128);
  const len = pw.length;
  if (len === 0) return { points: 0, forca: 'fraca', correct: false };

  const hasLower = /[a-zà-öø-ÿ]/.test(pw);
  const hasUpper = /[A-ZÀ-ÖØ-Þ]/.test(pw);
  const hasDigit = /\d/.test(pw);
  const hasSymbol = /[^A-Za-zÀ-ÖØ-öø-ÿ0-9\s]/.test(pw);
  const classes = [hasLower, hasUpper, hasDigit, hasSymbol].filter(Boolean).length;

  // Tamanho (até 80) + mistura de tipos (até 80) + variedade (até 20).
  let points = Math.min(len, 16) * 5;
  if (hasLower) points += 15;
  if (hasUpper) points += 20;
  if (hasDigit) points += 20;
  if (hasSymbol) points += 25;
  if (classes >= 4) points += 20;
  else if (classes === 3) points += 10;

  // Frase-senha: várias palavras juntas também é força.
  const words = pw.split(/[^A-Za-zÀ-ÖØ-öø-ÿ]+/).filter((w) => w.length >= 3);
  if (words.length >= 3) points += 40;
  else if (words.length === 2) points += 15;

  // Normaliza para caçar palavra comum mesmo disfarçada (S3nh@, 3scola...).
  const normalized = pw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[@4]/g, 'a')
    .replace(/0/g, 'o')
    .replace(/1/g, 'i')
    .replace(/3/g, 'e')
    .replace(/5/g, 's')
    .replace(/7/g, 't')
    .replace(/\$/g, 's');
  const commonHits = COMMON_PASSWORD_WORDS.filter((w) => normalized.includes(w)).length;
  points -= Math.min(commonHits, 2) * 60;

  // Sequências óbvias (abcd, 4321, qwerty, asdf...), 4 ou mais seguidos.
  const lower = pw.toLowerCase();
  const sequenceRows = [
    'abcdefghijklmnopqrstuvwxyz', 'zyxwvutsrqponmlkjihgfedcba',
    '0123456789', '9876543210',
    'qwertyuiop', 'poiuytrewq', 'asdfghjkl', 'lkjhgfdsa', 'zxcvbnm', 'mnbvcxz',
  ];
  let sequenceHits = 0;
  for (const row of sequenceRows) {
    for (let i = 0; i + 4 <= row.length; i++) {
      if (lower.includes(row.slice(i, i + 4))) { sequenceHits += 1; break; }
    }
  }
  points -= Math.min(sequenceHits, 2) * 30;

  // Repetições: mesmo caractere 3+ vezes ou padrão repetido inteiro.
  if (/(.)\1{2,}/.test(pw)) points -= 20;
  if (/^(.{2,})\1+$/.test(pw)) points -= 20;

  // Datas: 8 dígitos em formato de data derrubam mais; ano solto também.
  const eightDigits = pw.match(/\d{8}/);
  let dateLike = false;
  if (eightDigits) {
    const s = eightDigits[0];
    const ddmmyyyy = Number(s.slice(0, 2)) <= 31 && Number(s.slice(2, 4)) <= 12;
    const yyyymmdd = /^(19|20)/.test(s) && Number(s.slice(4, 6)) <= 12 && Number(s.slice(6, 8)) <= 31;
    dateLike = ddmmyyyy || yyyymmdd;
  }
  if (dateLike) points -= 60;
  else if (/(19|20)\d{2}/.test(pw)) points -= 25;
  else if (/\d{6}/.test(pw)) points -= 30;

  // Tetos: senha curta ou de um tipo só não passa de fraca/média.
  if (len < 6) points = Math.min(points, 30);
  else if (len < 8) points = Math.min(points, 50);
  if (/^\d+$/.test(pw)) points = Math.min(points, 40);
  else if (/^[A-Za-zÀ-ÖØ-öø-ÿ]+$/.test(pw) && !(words.length >= 3 && len >= 20)) {
    points = Math.min(points, 90);
  }

  points = Math.max(0, Math.min(200, Math.round(points)));
  const forca = points >= 160 ? 'muito forte'
    : points >= 120 ? 'forte'
    : points >= 70 ? 'média'
    : 'fraca';
  return { points, forca, correct: points >= 120 };
}

const CHALLENGES = [
  {
    id: 'email-oito-sinais',
    title: 'Desafio 1 — E-mail suspeito',
    instruction:
      'Este e-mail chegou na caixa de entrada do setor. Toque nos sinais de golpe escondidos nele: cada sinal vale +20 pontos e toque errado tira 10. Encontre pelo menos 5 de 8 para andar um passo.',
    duration: 60,
    explanation:
      'Os 8 sinais escondidos: 1) urgência e ameaça no assunto ("sua conta será bloqueada em 2 horas"); 2) remetente rnicrosoft.com, com RN no lugar do M; 3) enviado de madrugada, às 23h47; 4) saudação genérica, sem o seu nome; 5) "por determinação da diretoria, sem questionar", pressão de autoridade; 6) prazo curto de 15 minutos para responder; 7) link com subdomínio enganando (microsoft.com.login-seguro.net — o domínio de verdade é o final); 8) anexo com extensão dupla (relatorio-acesso.pdf.exe), um executável disfarçado de PDF. E-mail assim vai direto para a lixeira e o TI é avisado.',
    init: () => ({ found: new Set(), missed: new Set(), misses: 0 }),
    action(state, value) {
      const targets = [
        'assunto', 'remetente', 'horario', 'saudacao',
        'autoridade', 'prazo', 'link', 'anexo',
      ];
      const roundPoints = () => state.found.size * 20 - state.misses * 10;
      if (value === 'concluir') {
        return {
          ok: state.found.size >= 5,
          done: true,
          correct: state.found.size >= 5,
          progress: state.found.size,
          misses: state.misses,
          pointsDelta: 0,
          roundPoints: roundPoints(),
        };
      }
      if (targets.includes(value)) {
        if (state.found.has(value)) {
          return {
            ok: true, done: false, progress: state.found.size,
            misses: state.misses, pointsDelta: 0, roundPoints: roundPoints(),
          };
        }
        state.found.add(value);
        const done = state.found.size === targets.length;
        return {
          ok: true, done, correct: done, progress: state.found.size,
          misses: state.misses, pointsDelta: 20, roundPoints: roundPoints(),
        };
      }
      // Toque errado: -10, uma vez por elemento (repetir o mesmo não pune de novo).
      if (state.missed.has(value)) {
        return {
          ok: false, done: false, progress: state.found.size,
          misses: state.misses, pointsDelta: 0, roundPoints: roundPoints(),
        };
      }
      state.missed.add(value);
      state.misses += 1;
      return {
        ok: false, done: false, progress: state.found.size,
        misses: state.misses, pointsDelta: -10, roundPoints: roundPoints(),
      };
    },
    // Pontuação própria: +20 por sinal, -10 por toque errado e bônus de
    // velocidade (até +50) só para quem encontra pelo menos 5 dos 8 sinais.
    score(state, bonus) {
      const correct = state.found.size >= 5;
      const points = state.found.size * 20 - state.misses * 10 + (correct ? bonus : 0);
      return { correct, points };
    },
  },
  {
    id: 'onde-guardar',
    title: 'Desafio 2 — Onde guardar?',
    instruction:
      'Arraste cada item para onde ele deve ser guardado: +20 por acerto, −10 por erro, e quem guardar pelo menos 5 de 8 anda um passo.',
    duration: 45,
    explanation:
      'Gabarito — OneDrive: Tutorial pessoal, Rascunho, Anotações e Arquivo em edição. SharePoint: Planilha compartilhada, Ata da equipe, Álbum do evento e Modelo oficial. A ideia central: o OneDrive é o seu espaço pessoal de trabalho, para o que ainda é só seu; o SharePoint é o espaço da equipe/setor, para o que é de todos e precisa continuar acessível mesmo quando alguém sai de férias ou muda de função.',
    init: () => ({ placed: new Map(), hits: 0, misses: 0 }),
    action(state, value) {
      const answerKey = {
        'tutorial-pessoal': 'onedrive',
        'rascunho': 'onedrive',
        'anotacoes': 'onedrive',
        'arquivo-em-edicao': 'onedrive',
        'planilha-compartilhada': 'sharepoint',
        'ata-da-equipe': 'sharepoint',
        'album-do-evento': 'sharepoint',
        'modelo-oficial': 'sharepoint',
      };
      const total = Object.keys(answerKey).length;
      const roundPoints = () => state.hits * 20 - state.misses * 10;
      if (value === 'concluir') {
        return {
          ok: state.hits >= 5,
          done: true,
          correct: state.hits >= 5,
          progress: state.placed.size,
          misses: state.misses,
          pointsDelta: 0,
          roundPoints: roundPoints(),
        };
      }
      if (!value || typeof value !== 'object') {
        return {
          ok: false, done: false, progress: state.placed.size,
          misses: state.misses, pointsDelta: 0, roundPoints: roundPoints(),
        };
      }
      const { item, box } = value;
      // Item desconhecido, caixa desconhecida ou item já guardado: sem efeito
      // (não dá para pontuar duas vezes nem corrigir depois de guardar).
      if (!(item in answerKey) || !['onedrive', 'sharepoint'].includes(box) || state.placed.has(item)) {
        return {
          ok: false, done: false, progress: state.placed.size,
          misses: state.misses, pointsDelta: 0, roundPoints: roundPoints(),
        };
      }
      state.placed.set(item, box);
      const hit = answerKey[item] === box;
      if (hit) state.hits += 1;
      else state.misses += 1;
      const done = state.placed.size === total;
      return {
        ok: hit,
        done,
        correct: done && state.hits >= 5,
        progress: state.placed.size,
        misses: state.misses,
        pointsDelta: hit ? 20 : -10,
        roundPoints: roundPoints(),
      };
    },
    // Pontuação própria, mesmo esquema do Desafio 1: +20 por item na caixa
    // certa, -10 por item na caixa errada e bônus de velocidade (até +50)
    // só para quem acerta pelo menos 5 dos 8.
    score(state, bonus) {
      const correct = state.hits >= 5;
      const points = state.hits * 20 - state.misses * 10 + (correct ? bonus : 0);
      return { correct, points };
    },
  },
  {
    id: 'arrume-a-mesa',
    title: 'Desafio 3 — Arrume a mesa',
    instruction:
      'Você vai sair da mesa. Deixe a mesa mais segura.',
    duration: 60,
    explanation:
      'Mesa limpa ao sair: papel e crachá guardados na gaveta e gaveta trancada, computador e celular bloqueados. Post-it com senha, documento sigiloso sobre a mesa, papel esquecido na impressora e crachá largado são convites para quem passa; tela desbloqueada entrega o seu acesso para outra pessoa. Levantou da mesa: guarde, tranque e bloqueie (no computador, Windows + L).',
    init: () => ({ stored: new Set(), doneActions: new Set(), missed: new Set(), misses: 0 }),
    action(state, value) {
      const toDrawer = ['postit-gaveta', 'documento-gaveta', 'papel-impressora-gaveta', 'cracha-gaveta'];
      const targets = [...toDrawer, 'trancar-gaveta', 'bloquear-computador', 'bloquear-celular'];
      const roundPoints = () => state.doneActions.size * 20 - state.misses * 10;
      const base = () => ({
        done: false,
        progress: state.doneActions.size,
        misses: state.misses,
        roundPoints: roundPoints(),
      });
      if (value === 'concluir') {
        return {
          ...base(),
          ok: state.doneActions.size >= 4,
          done: true,
          correct: state.doneActions.size >= 4,
          pointsDelta: 0,
        };
      }
      if (targets.includes(value)) {
        // A gaveta só tranca depois que os papéis e o crachá estiverem
        // dentro: tentar antes não pontua nem pune, só avisa.
        if (value === 'trancar-gaveta' && state.stored.size < toDrawer.length) {
          return {
            ...base(),
            ok: false,
            pointsDelta: 0,
            message: 'Guarde os papéis e o crachá primeiro.',
          };
        }
        if (state.doneActions.has(value)) {
          return { ...base(), ok: true, pointsDelta: 0 };
        }
        state.doneActions.add(value);
        if (toDrawer.includes(value)) state.stored.add(value);
        const done = state.doneActions.size === targets.length;
        return {
          ...base(),
          ok: true,
          done,
          correct: done,
          pointsDelta: 20,
        };
      }
      // Toque em distrator: -10, uma vez por elemento.
      if (state.missed.has(value)) {
        return { ...base(), ok: false, pointsDelta: 0 };
      }
      state.missed.add(value);
      state.misses += 1;
      return { ...base(), ok: false, pointsDelta: -10 };
    },
    // Pontuação própria, mesmo esquema dos Desafios 1 e 2: +20 por ação
    // certa, -10 por toque em distrator e bônus de velocidade (até +50)
    // só para quem faz pelo menos 4 das 7 ações.
    score(state, bonus) {
      const correct = state.doneActions.size >= 4;
      const points = state.doneActions.size * 20 - state.misses * 10 + (correct ? bonus : 0);
      return { correct, points };
    },
  },
  {
    id: 'senha-forte',
    title: 'Desafio 4 — Monte a senha forte',
    instruction:
      'Digite uma senha forte. Você só descobre o resultado no fim da rodada.',
    duration: 60,
    explanation:
      'Senha forte é longa e misturada: tamanho, maiúsculas, minúsculas, números e símbolos juntos. Data de nascimento, sequência tipo 123456 e palavra comum (senha, escola, empresa) são as primeiras tentativas de quem ataca. E senha forte de verdade não se reutiliza em vários lugares nem se compartilha com ninguém — nem com o TI.',
    init: () => ({ draft: '', submitted: null }),
    action(state, value) {
      // Rascunho silencioso: guarda o que está no campo para valer se o
      // tempo acabar antes do Concluir. Sem nenhum retorno de força.
      if (value && typeof value === 'object' && typeof value.rascunho === 'string') {
        state.draft = value.rascunho.slice(0, 128);
        return { ok: true, done: false, progress: 0, silent: true };
      }
      if (value && typeof value === 'object' && typeof value.senha === 'string') {
        state.submitted = (value.senha || state.draft || '').slice(0, 128);
        const evaluation = evaluatePassword(state.submitted);
        // hideOutcome: o jogador entrega no escuro e só descobre a força
        // no fim da rodada, junto com todo mundo.
        return {
          ok: true, done: true, correct: evaluation.correct,
          progress: 0, hideOutcome: true,
        };
      }
      return { ok: false, done: false, progress: 0, silent: true };
    },
    // Pontuação própria: força da senha (0 a 200) + bônus de velocidade
    // (até +50) só para senha forte ou muito forte, que também anda o passo.
    // A força vai só para o próprio jogador (detail), nunca para a TV.
    score(state, bonus) {
      const password = state.submitted ?? state.draft ?? '';
      const evaluation = evaluatePassword(password);
      state.submitted = null;
      state.draft = '';
      const points = evaluation.points + (evaluation.correct ? bonus : 0);
      return {
        correct: evaluation.correct,
        points,
        detail: { forca: evaluation.forca },
      };
    },
  },
  {
    id: 'ameaca-ataque-vulnerabilidade',
    title: 'Desafio 5 — Ameaça, ataque ou vulnerabilidade?',
    instruction: 'Classifique cada cartão.',
    duration: 60,
    explanation:
      'Os três conceitos: ameaça é quem ou o que pode causar o dano (Golpista, Hacker, Malware e Funcionário mal-intencionado); ataque é a ação acontecendo, ativa ou passiva (Phishing enviado, Tentativa de invasão, Vírus executado e Interceptação de dados — a interceptação é o ataque passivo, que só observa sem alterar nada); vulnerabilidade é a fraqueza que o ataque aproveita (Senha fraca, Sistema sem atualização, Tela desbloqueada e Falta de treinamento). Sem vulnerabilidade, a ameaça não consegue transformar o ataque em dano: é por isso que fechar as fraquezas é a defesa do dia a dia.',
    init: () => ({ placed: new Map(), hits: 0, misses: 0 }),
    action(state, value) {
      const answerKey = {
        'golpista': 'ameaca',
        'hacker': 'ameaca',
        'malware': 'ameaca',
        'funcionario-mal-intencionado': 'ameaca',
        'phishing-enviado': 'ataque',
        'tentativa-invasao': 'ataque',
        'virus-executado': 'ataque',
        'interceptacao-dados': 'ataque',
        'senha-fraca': 'vulnerabilidade',
        'sistema-sem-atualizacao': 'vulnerabilidade',
        'tela-desbloqueada': 'vulnerabilidade',
        'falta-de-treinamento': 'vulnerabilidade',
      };
      const total = Object.keys(answerKey).length;
      const roundPoints = () => state.hits * 20 - state.misses * 10;
      if (value === 'concluir') {
        return {
          ok: state.hits >= 7,
          done: true,
          correct: state.hits >= 7,
          progress: state.placed.size,
          misses: state.misses,
          pointsDelta: 0,
          roundPoints: roundPoints(),
        };
      }
      if (!value || typeof value !== 'object') {
        return {
          ok: false, done: false, progress: state.placed.size,
          misses: state.misses, pointsDelta: 0, roundPoints: roundPoints(),
        };
      }
      const { item, box } = value;
      // Cartão desconhecido, caixa desconhecida ou cartão já classificado:
      // sem efeito (não pontua duas vezes nem dá para corrigir depois).
      if (!(item in answerKey) ||
          !['ameaca', 'ataque', 'vulnerabilidade'].includes(box) ||
          state.placed.has(item)) {
        return {
          ok: false, done: false, progress: state.placed.size,
          misses: state.misses, pointsDelta: 0, roundPoints: roundPoints(),
        };
      }
      state.placed.set(item, box);
      const hit = answerKey[item] === box;
      if (hit) state.hits += 1;
      else state.misses += 1;
      const done = state.placed.size === total;
      return {
        ok: hit,
        done,
        correct: done && state.hits >= 7,
        progress: state.placed.size,
        misses: state.misses,
        pointsDelta: hit ? 20 : -10,
        roundPoints: roundPoints(),
      };
    },
    // Pontuação própria, mesmo esquema dos Desafios 1 a 3: +20 por
    // classificação certa, -10 por errada e bônus de velocidade (até +50)
    // só para quem acerta pelo menos 7 dos 12 cartões.
    score(state, bonus) {
      const correct = state.hits >= 7;
      const points = state.hits * 20 - state.misses * 10 + (correct ? bonus : 0);
      return { correct, points };
    },
  },
  {
    id: 'dados-bancarios',
    title: 'Desafio 6 — Troca de dados bancários',
    instruction: 'O fornecedor pediu alteração dos dados bancários. Compare com o cadastro original e toque no dado que mudou.',
    duration: 35,
    explanation:
      'Um único dígito trocado no meio da conta desvia o pagamento inteiro para o golpista. Alteração de dados bancários de fornecedor só se confirma ligando no telefone já cadastrado, nunca pelo contato que veio no próprio pedido.',
    init: () => ({ misses: 0 }),
    action(state, value) {
      if (value === 'conta') return { ok: true, done: true, correct: true, progress: 1 };
      state.misses += 1;
      const done = state.misses >= 2;
      return { ok: false, done, correct: false, progress: 0, misses: state.misses };
    },
  },
  {
    id: 'permissao-link',
    title: 'Desafio 7 — Compartilhamento aberto',
    instruction: 'Esta pasta foi compartilhada de forma insegura. Ajuste as três configurações e confirme: somente pessoas do setor, apenas visualizando.',
    duration: 40,
    explanation:
      '"Qualquer pessoa com o link pode editar" entrega a pasta para o mundo inteiro, inclusive para fora da empresa. O compartilhamento seguro é: somente pessoas do setor, sem acesso externo e apenas visualização para quem não precisa alterar.',
    init: () => ({ acesso: 'qualquer', permissao: 'editar', externo: true, confirmMisses: 0 }),
    action(state, value) {
      // value: { campo: 'acesso'|'permissao'|'externo', valor: ... } ou { campo: 'confirmar' }
      if (!value || typeof value !== 'object') return { ok: false, done: false, progress: 0 };
      if (value.campo === 'acesso') state.acesso = value.valor;
      else if (value.campo === 'permissao') state.permissao = value.valor;
      else if (value.campo === 'externo') state.externo = Boolean(value.valor);
      else if (value.campo === 'confirmar') {
        const correct = state.acesso === 'setor' && state.permissao === 'visualizar' && state.externo === false;
        if (correct) return { ok: true, done: true, correct: true, progress: 3 };
        state.confirmMisses += 1;
        const done = state.confirmMisses >= 2;
        return { ok: false, done, correct: false, progress: 0, misses: state.confirmMisses, message: 'Ainda não está seguro. Revise as três configurações.' };
      } else {
        return { ok: false, done: false, progress: 0 };
      }
      const progress =
        (state.acesso === 'setor' ? 1 : 0) +
        (state.permissao === 'visualizar' ? 1 : 0) +
        (state.externo === false ? 1 : 0);
      return { ok: true, done: false, progress };
    },
  },
];

const TOTAL_STEPS = CHALLENGES.length; // 7 casas até o centro
const LANE_COLORS = [
  '#e63946', '#1d7fd1', '#2a9d4a', '#f4b400', '#7b2fbf',
  '#ff7b00', '#00a6a6', '#d6336c', '#5a6c00', '#3a5ccc',
  '#b5651d', '#00897b',
];

// ---------------------------------------------------------------------------
// Salas
// ---------------------------------------------------------------------------

const rooms = new Map(); // code -> room

function makeCode() {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let code;
  do {
    code = Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  } while (rooms.has(code));
  return code;
}

function publicPlayers(room) {
  return [...room.players.values()].map((p) => ({
    id: p.id,
    name: p.name,
    avatar: p.avatar,
    color: p.color,
    position: p.position,
    score: p.score,
    connected: p.connected,
  }));
}

function broadcastLobby(room) {
  io.to(room.code).emit('lobbyUpdate', {
    code: room.code,
    state: room.state,
    players: publicPlayers(room),
  });
}

function clearRoomTimer(room) {
  if (room.timer) {
    clearTimeout(room.timer);
    room.timer = null;
  }
}

function startRound(room) {
  const challenge = CHALLENGES[room.roundIndex];
  room.state = 'round';
  room.roundStartedAt = Date.now();
  room.attempts = new Map();
  for (const player of room.players.values()) {
    room.attempts.set(player.id, {
      state: challenge.init(),
      done: false,
      correct: false,
      answeredAt: null,
      points: 0,
    });
  }
  io.to(room.code).emit('roundStart', {
    roundIndex: room.roundIndex,
    totalRounds: CHALLENGES.length,
    challengeId: challenge.id,
    title: challenge.title,
    instruction: challenge.instruction,
    duration: challenge.duration,
  });
  clearRoomTimer(room);
  room.timer = setTimeout(() => endRound(room), challenge.duration * 1000);
  // Se ninguém estiver conectado, encerra rápido para não travar a sala.
  checkRoundComplete(room);
}

function checkRoundComplete(room) {
  if (room.state !== 'round') return;
  const connected = [...room.players.values()].filter((p) => p.connected);
  if (connected.length === 0) return;
  const allDone = connected.every((p) => room.attempts.get(p.id)?.done);
  if (allDone) endRound(room);
}

function endRound(room) {
  if (room.state !== 'round') return;
  clearRoomTimer(room);
  room.state = 'reveal';
  const challenge = CHALLENGES[room.roundIndex];
  const results = [];
  for (const player of room.players.values()) {
    const attempt = room.attempts.get(player.id);
    let correct = Boolean(attempt && attempt.done && attempt.correct);
    let points = 0;
    if (typeof challenge.score === 'function' && attempt) {
      // Desafio com pontuação própria (ex.: Desafio 1, pontos por sinal).
      // Vale mesmo se o tempo acabou antes de o jogador concluir.
      const elapsedSec = attempt.answeredAt
        ? (attempt.answeredAt - room.roundStartedAt) / 1000
        : challenge.duration;
      const remaining = Math.max(0, challenge.duration - elapsedSec);
      const bonus = Math.round((50 * remaining) / challenge.duration);
      const scored = challenge.score(attempt.state, bonus);
      ({ correct, points } = scored);
      if (correct) player.position = Math.min(TOTAL_STEPS, player.position + 1);
      // Detalhe individual (ex.: força da senha do Desafio 4) vai só para
      // o próprio jogador, nunca no resultado geral nem para a TV.
      if (scored.detail) {
        const playerSocket = io.sockets.sockets.get(player.id);
        if (playerSocket) playerSocket.emit('myRoundResult', scored.detail);
      }
    } else if (correct) {
      const elapsedSec = (attempt.answeredAt - room.roundStartedAt) / 1000;
      const remaining = Math.max(0, challenge.duration - elapsedSec);
      const bonus = Math.round((50 * remaining) / challenge.duration);
      points = 100 + bonus;
      player.position = Math.min(TOTAL_STEPS, player.position + 1);
    } else {
      points = -50;
    }
    player.score = Math.max(0, player.score + points);
    results.push({ playerId: player.id, correct, points, position: player.position, score: player.score });
  }
  io.to(room.code).emit('roundEnd', {
    roundIndex: room.roundIndex,
    totalRounds: CHALLENGES.length,
    challengeId: challenge.id,
    explanation: challenge.explanation,
    isLast: room.roundIndex === CHALLENGES.length - 1,
    results,
    players: publicPlayers(room),
  });
}

function finishGame(room) {
  room.state = 'podium';
  const ranking = publicPlayers(room).sort(
    (a, b) => b.position - a.position || b.score - a.score
  );
  io.to(room.code).emit('podium', { ranking });
}

function resetGame(room) {
  clearRoomTimer(room);
  room.state = 'lobby';
  room.roundIndex = 0;
  for (const player of room.players.values()) {
    player.position = 0;
    player.score = 0;
  }
  broadcastLobby(room);
}

// ---------------------------------------------------------------------------
// Socket.IO
// ---------------------------------------------------------------------------

io.on('connection', (socket) => {
  socket.on('createRoom', (payload, ack) => {
    if (typeof payload === 'function') ack = payload;
    const code = makeCode();
    const room = {
      code,
      hostId: socket.id,
      players: new Map(),
      state: 'lobby',
      roundIndex: 0,
      attempts: new Map(),
      roundStartedAt: null,
      timer: null,
      hostGoneTimer: null,
    };
    rooms.set(code, room);
    socket.join(code);
    socket.data.roomCode = code;
    socket.data.isHost = true;
    if (typeof ack === 'function') ack({ ok: true, code });
    broadcastLobby(room);
  });

  socket.on('joinRoom', ({ code, name, avatar } = {}, ack) => {
    const room = rooms.get(String(code || '').trim().toUpperCase());
    if (!room) {
      if (typeof ack === 'function') ack({ ok: false, error: 'Sala não encontrada. Confira o código.' });
      return;
    }
    const cleanName = String(name || '').trim().slice(0, 20) || 'Jogador';
    const cleanAvatar = ['pinguim', 'urso', 'caveira', 'hamburguer', 'macaco'].includes(avatar)
      ? avatar
      : 'pinguim';
    const player = {
      id: socket.id,
      name: cleanName,
      avatar: cleanAvatar,
      color: LANE_COLORS[room.players.size % LANE_COLORS.length],
      position: 0,
      score: 0,
      connected: true,
    };
    room.players.set(socket.id, player);
    socket.join(room.code);
    socket.data.roomCode = room.code;
    socket.data.isHost = false;
    if (typeof ack === 'function') {
      ack({ ok: true, code: room.code, playerId: socket.id, state: room.state, totalSteps: TOTAL_STEPS });
    }
    broadcastLobby(room);
  });

  socket.on('startGame', () => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || !socket.data.isHost || room.state !== 'lobby') return;
    if (room.players.size === 0) return;
    room.roundIndex = 0;
    for (const player of room.players.values()) {
      player.position = 0;
      player.score = 0;
    }
    room.state = 'countdown';
    io.to(room.code).emit('gameStarting', { countdown: 3 });
    clearRoomTimer(room);
    room.timer = setTimeout(() => startRound(room), 3000);
  });

  socket.on('action', (value) => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.state !== 'round' || socket.data.isHost) return;
    const attempt = room.attempts.get(socket.id);
    if (!attempt || attempt.done) return;
    const challenge = CHALLENGES[room.roundIndex];
    let result;
    try {
      result = challenge.action(attempt.state, value);
    } catch {
      return;
    }
    if (result.done) {
      attempt.done = true;
      attempt.correct = Boolean(result.correct);
      attempt.answeredAt = Date.now();
    }
    socket.emit('actionResult', {
      ok: Boolean(result.ok),
      done: Boolean(result.done),
      // hideOutcome (Desafio 4): não revela acerto/erro antes do fim da rodada.
      correct: result.hideOutcome ? false : Boolean(result.correct),
      progress: result.progress || 0,
      misses: result.misses || 0,
      pointsDelta: result.pointsDelta || 0,
      roundPoints: typeof result.roundPoints === 'number' ? result.roundPoints : null,
      message: result.message || null,
      silent: Boolean(result.silent),
      hideOutcome: Boolean(result.hideOutcome),
    });
    if (!result.silent) {
      // Avisa a TV quantos já responderam (sem revelar quem acertou).
      const connected = [...room.players.values()].filter((p) => p.connected);
      const answered = connected.filter((p) => room.attempts.get(p.id)?.done).length;
      io.to(room.code).emit('answeredCount', { answered, total: connected.length });
    }
    checkRoundComplete(room);
  });

  socket.on('nextRound', () => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || !socket.data.isHost || room.state !== 'reveal') return;
    if (room.roundIndex >= CHALLENGES.length - 1) {
      finishGame(room);
      return;
    }
    room.roundIndex += 1;
    room.state = 'countdown';
    io.to(room.code).emit('gameStarting', { countdown: 3, roundIndex: room.roundIndex });
    clearRoomTimer(room);
    room.timer = setTimeout(() => startRound(room), 3000);
  });

  socket.on('restartGame', () => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || !socket.data.isHost) return;
    resetGame(room);
  });

  socket.on('disconnect', () => {
    const room = rooms.get(socket.data.roomCode);
    if (!room) return;
    if (socket.data.isHost) {
      // Dá 2 minutos para o apresentador voltar (recarregar a página) antes de apagar a sala.
      room.hostGoneTimer = setTimeout(() => {
        clearRoomTimer(room);
        rooms.delete(room.code);
      }, 120000);
      return;
    }
    const player = room.players.get(socket.id);
    if (player) {
      player.connected = false;
      broadcastLobby(room);
      checkRoundComplete(room);
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Corrida contra golpes rodando na porta ${PORT}`);
});
