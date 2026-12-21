// Templates de desafio da plataforma (fase 1) e o jogo padrão semeado a
// partir dos 7 desafios originais do Corrida contra golpes.
//
// Cada desafio editável tem o mesmo formato:
//   { id, type, title, instruction, duration, points, explanation, config }
// O "config" muda por tipo:
//   quiz       { question, options[2..4], correctIndex }
//   truefalse  { statement, correct }
//   tap-errors { items: [{ label, isError }] }        tocar nos erros
//   drag-box   { boxes[2], items: [{ label, box }] }  arrastar p/ caixa certa
//   classify   { boxes[3], items: [{ label, box }] }  classificar cartões
//   actions    { items: [{ label, isCorrect }] }      fazer as ações certas
//   type-answer{ prompt, mode: 'senha-forte'|'resposta', answer }
// "box" é o índice da caixa certa dentro de boxes.

const crypto = require('crypto');
const id = () => crypto.randomUUID();

const TYPES = {
  quiz: 'Quiz (alternativas)',
  truefalse: 'Verdadeiro ou falso',
  'tap-errors': 'Tocar nos erros',
  'drag-box': 'Arrastar para a caixa certa',
  classify: 'Classificar cartões',
  actions: 'Fazer as ações certas',
  'type-answer': 'Digitar a resposta',
};

function defaultChallenge(type) {
  const base = {
    id: id(), type, title: 'Novo desafio', instruction: '',
    duration: 45, points: 100, explanation: '',
  };
  switch (type) {
    case 'quiz':
      return { ...base, config: { question: 'Qual é a pergunta?', options: ['Alternativa A', 'Alternativa B', 'Alternativa C', 'Alternativa D'], correctIndex: 0 } };
    case 'truefalse':
      return { ...base, config: { statement: 'Escreva a afirmação aqui.', correct: true } };
    case 'tap-errors':
      return { ...base, title: 'Toque nos erros', instruction: 'Toque nos sinais de golpe.', config: { items: [
        { label: 'Assunto: URGENTE, responda já!', isError: true },
        { label: 'Remetente: suporte@empresa.com.br', isError: false },
        { label: 'Anexo: relatorio.pdf.exe', isError: true },
      ] } };
    case 'drag-box':
      return { ...base, title: 'Onde guardar?', instruction: 'Arraste cada item para a caixa certa.', config: {
        boxes: ['Caixa 1', 'Caixa 2'],
        items: [{ label: 'Item 1', box: 0 }, { label: 'Item 2', box: 1 }],
      } };
    case 'classify':
      return { ...base, title: 'Classifique os cartões', instruction: 'Classifique cada cartão.', config: {
        boxes: ['Ameaça', 'Ataque', 'Vulnerabilidade'],
        items: [
          { label: 'Golpista', box: 0 },
          { label: 'Phishing enviado', box: 1 },
          { label: 'Senha fraca', box: 2 },
        ],
      } };
    case 'actions':
      return { ...base, title: 'Deixe o local seguro', instruction: 'Faça só as ações certas.', config: { items: [
        { label: 'Guardar os papéis na gaveta', isCorrect: true },
        { label: 'Deixar a tela desbloqueada', isCorrect: false },
        { label: 'Bloquear o computador', isCorrect: true },
      ] } };
    case 'type-answer':
      return { ...base, title: 'Monte a senha forte', instruction: 'Digite uma senha forte.', config: { prompt: 'Digite sua senha forte', mode: 'senha-forte', answer: '' } };
    default:
      return null;
  }
}

// Jogo padrão: os 7 desafios atuais do Daniel, já no formato editável,
// para ele duplicar e modificar sem partir do zero.
function seedGame(ownerId) {
  const now = Date.now();
  const ch = (type, title, instruction, duration, points, explanation, config) =>
    ({ id: id(), type, title, instruction, duration, points, explanation, config });
  return {
    id: id(),
    ownerId,
    title: 'Corrida contra golpes (original)',
    description: 'Os 7 desafios da palestra de Segurança da Informação. Duplique e edite à vontade.',
    createdAt: now,
    updatedAt: now,
    challenges: [
      ch('tap-errors', 'Desafio 1 — E-mail suspeito',
        'Toque nos sinais de golpe escondidos no e-mail: cada sinal vale +20 e toque errado tira 10.',
        45, 100,
        'Os 5 sinais: urgência no assunto, remetente rnicrosoft.com, prazo de 15 minutos, link microsoft.com.login-seguro.net e anexo .pdf.exe.',
        { items: [
          { label: 'Assunto: URGENTE: sua conta será bloqueada hoje', isError: true },
          { label: 'De: suporte@rnicrosoft.com', isError: true },
          { label: 'Para: equipe@empresa.com.br', isError: false },
          { label: 'responda em até 15 minutos', isError: true },
          { label: 'https://microsoft.com.login-seguro.net/confirmar', isError: true },
          { label: 'Equipe de Suporte de TI · Ramal 4020', isError: false },
          { label: '📎 relatorio-acesso.pdf.exe', isError: true },
        ] }),
      ch('drag-box', 'Desafio 2 — Onde guardar?',
        'Arraste cada item para onde ele deve ser guardado.',
        45, 100,
        'OneDrive é o seu espaço pessoal; SharePoint é o espaço da equipe/setor.',
        { boxes: ['OneDrive', 'SharePoint'], items: [
          { label: 'Tutorial pessoal', box: 0 }, { label: 'Rascunho', box: 0 },
          { label: 'Anotações', box: 0 }, { label: 'Arquivo em edição', box: 0 },
          { label: 'Planilha compartilhada', box: 1 }, { label: 'Ata da equipe', box: 1 },
          { label: 'Álbum do evento', box: 1 }, { label: 'Modelo oficial', box: 1 },
        ] }),
      ch('actions', 'Desafio 3 — Arrume a mesa',
        'Você vai sair da mesa. Deixe a mesa mais segura.',
        60, 100,
        'Papel e crachá na gaveta, gaveta trancada, computador e celular bloqueados.',
        { items: [
          { label: 'Guardar o post-it de senha na gaveta', isCorrect: true },
          { label: 'Guardar o documento sigiloso na gaveta', isCorrect: true },
          { label: 'Guardar o papel da impressora na gaveta', isCorrect: true },
          { label: 'Guardar o crachá na gaveta', isCorrect: true },
          { label: 'Trancar a gaveta', isCorrect: true },
          { label: 'Bloquear o computador', isCorrect: true },
          { label: 'Bloquear o celular', isCorrect: true },
          { label: 'Deixar a caneca sobre a mesa', isCorrect: false },
        ] }),
      ch('type-answer', 'Desafio 4 — Monte a senha forte',
        'Digite uma senha forte. Você só descobre o resultado no fim da rodada.',
        60, 200,
        'Senha forte é longa e misturada: tamanho, maiúsculas, minúsculas, números e símbolos.',
        { prompt: 'Digite sua senha forte', mode: 'senha-forte', answer: '' }),
      ch('classify', 'Desafio 5 — Ameaça, ataque ou vulnerabilidade?',
        'Classifique cada cartão.',
        60, 100,
        'Ameaça é quem pode causar o dano; ataque é a ação acontecendo; vulnerabilidade é a fraqueza aproveitada.',
        { boxes: ['Ameaça', 'Ataque', 'Vulnerabilidade'], items: [
          { label: 'Golpista', box: 0 }, { label: 'Hacker', box: 0 }, { label: 'Malware', box: 0 },
          { label: 'Phishing enviado', box: 1 }, { label: 'Tentativa de invasão', box: 1 }, { label: 'Vírus executado', box: 1 },
          { label: 'Senha fraca', box: 2 }, { label: 'Sistema sem atualização', box: 2 }, { label: 'Tela desbloqueada', box: 2 },
        ] }),
      ch('tap-errors', 'Desafio 6 — Troca de dados bancários',
        'Compare com o cadastro original e toque no dado que mudou.',
        35, 100,
        'Um dígito trocado na conta desvia o pagamento. Confirme ligando no telefone já cadastrado.',
        { items: [
          { label: 'Banco: 001', isError: false },
          { label: 'Agência: 1234-5', isError: false },
          { label: 'Conta original: 48392-7 → nova: 48329-7', isError: true },
          { label: 'Titular: Fornecedor Exemplo LTDA', isError: false },
        ] }),
      ch('quiz', 'Desafio 7 — Compartilhamento',
        'Você precisa enviar um arquivo para alguém da sua equipe, para ela poder ver. Como seria a forma de compartilhar?',
        40, 100,
        'Somente pessoas do setor, sem acesso externo e apenas visualização para quem não precisa alterar.',
        { question: 'Qual compartilhamento é o seguro?', options: [
          'Qualquer pessoa com o link pode editar',
          'Somente pessoas do setor podem visualizar',
          'Qualquer pessoa com o link pode visualizar',
          'Somente pessoas do setor podem editar e compartilhar',
        ], correctIndex: 1 }),
    ],
  };
}

// --- validação / saneamento (nunca confiar no cliente) ----------------------
const str = (v, max) => String(v ?? '').trim().slice(0, max);
const int = (v, min, max, fallback) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

function sanitizeChallenge(input, existingId) {
  if (!input || typeof input !== 'object' || !(input.type in TYPES)) return null;
  const c = input.config && typeof input.config === 'object' ? input.config : {};
  const out = {
    id: existingId || id(),
    type: input.type,
    title: str(input.title, 120) || 'Sem título',
    instruction: str(input.instruction, 500),
    duration: int(input.duration, 5, 300, 45),
    points: int(input.points, 0, 1000, 100),
    explanation: str(input.explanation, 1000),
    config: {},
  };
  const items = (list, flag) => (Array.isArray(list) ? list : [])
    .slice(0, 30)
    .map((it) => ({ label: str(it && it.label, 200), [flag]: Boolean(it && it[flag]) }))
    .filter((it) => it.label);
  const boxItems = (list, boxCount) => (Array.isArray(list) ? list : [])
    .slice(0, 30)
    .map((it) => ({ label: str(it && it.label, 120), box: int(it && it.box, 0, boxCount - 1, 0) }))
    .filter((it) => it.label);

  switch (input.type) {
    case 'quiz': {
      const options = (Array.isArray(c.options) ? c.options : [])
        .slice(0, 4).map((o) => str(o, 200)).filter(Boolean);
      if (options.length < 2) return null;
      out.config = {
        question: str(c.question, 500),
        options,
        correctIndex: int(c.correctIndex, 0, options.length - 1, 0),
      };
      break;
    }
    case 'truefalse':
      out.config = { statement: str(c.statement, 500), correct: Boolean(c.correct) };
      break;
    case 'tap-errors':
      out.config = { items: items(c.items, 'isError') };
      if (!out.config.items.some((i) => i.isError)) return null;
      break;
    case 'actions':
      out.config = { items: items(c.items, 'isCorrect') };
      if (!out.config.items.some((i) => i.isCorrect)) return null;
      break;
    case 'drag-box':
    case 'classify': {
      const want = input.type === 'drag-box' ? 2 : 3;
      const boxes = (Array.isArray(c.boxes) ? c.boxes : []).slice(0, want).map((b) => str(b, 60));
      while (boxes.length < want) boxes.push(`Caixa ${boxes.length + 1}`);
      out.config = { boxes, items: boxItems(c.items, want) };
      if (out.config.items.length === 0) return null;
      break;
    }
    case 'type-answer': {
      const mode = c.mode === 'resposta' ? 'resposta' : 'senha-forte';
      out.config = { prompt: str(c.prompt, 200) || 'Digite sua resposta', mode, answer: str(c.answer, 200) };
      if (mode === 'resposta' && !out.config.answer) return null;
      break;
    }
    default:
      return null;
  }
  return out;
}

module.exports = { TYPES, defaultChallenge, seedGame, sanitizeChallenge, str };
