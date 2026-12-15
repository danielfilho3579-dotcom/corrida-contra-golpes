// Teste de simulação: sobe o servidor, conecta 1 apresentador + 10 jogadores,
// joga as 7 rodadas (acertos e erros) e verifica sala, entrada, início
// sincronizado, avanço de rodada, placar, pódio e reinício.
// Uso: npm test

const { spawn } = require('child_process');
const { io } = require('socket.io-client');

const PORT = 3456;
const URL = `http://localhost:${PORT}`;
const AVATARS = ['pinguim', 'urso', 'caveira', 'hamburguer', 'macaco'];

const CORRECT = [
  // Desafio 1: os 8 sinais (encerra sozinho ao encontrar todos)
  ['assunto', 'remetente', 'horario', 'saudacao', 'autoridade', 'prazo', 'link', 'anexo'],
  // Desafio 2: os 8 itens nas caixas certas (encerra sozinho ao guardar todos)
  [
    { item: 'tutorial-pessoal', box: 'onedrive' },
    { item: 'rascunho', box: 'onedrive' },
    { item: 'anotacoes', box: 'onedrive' },
    { item: 'arquivo-em-edicao', box: 'onedrive' },
    { item: 'planilha-compartilhada', box: 'sharepoint' },
    { item: 'ata-da-equipe', box: 'sharepoint' },
    { item: 'album-do-evento', box: 'sharepoint' },
    { item: 'modelo-oficial', box: 'sharepoint' },
  ],
  // Desafio 3: papéis e crachá na gaveta, trancar e bloquear (encerra sozinho)
  [
    'postit-gaveta', 'documento-gaveta', 'papel-impressora-gaveta', 'cracha-gaveta',
    'trancar-gaveta', 'bloquear-computador', 'bloquear-celular',
  ],
  // Desafio 4: senha muito forte entregue rápido (jogador 3 entrega uma
  // forte devagar e o jogador 5 só o rascunho — ver tratamento na rodada 4)
  [{ senha: 'Girassol#47rio!' }],
  // Desafio 5: os 12 cartões nas caixas certas (encerra sozinho ao classificar todos)
  [
    { item: 'golpista', box: 'ameaca' },
    { item: 'hacker', box: 'ameaca' },
    { item: 'malware', box: 'ameaca' },
    { item: 'funcionario-mal-intencionado', box: 'ameaca' },
    { item: 'phishing-enviado', box: 'ataque' },
    { item: 'tentativa-invasao', box: 'ataque' },
    { item: 'virus-executado', box: 'ataque' },
    { item: 'interceptacao-dados', box: 'ataque' },
    { item: 'senha-fraca', box: 'vulnerabilidade' },
    { item: 'sistema-sem-atualizacao', box: 'vulnerabilidade' },
    { item: 'tela-desbloqueada', box: 'vulnerabilidade' },
    { item: 'falta-de-treinamento', box: 'vulnerabilidade' },
  ],
  ['conta'],
  [
    { campo: 'acesso', valor: 'setor' },
    { campo: 'permissao', valor: 'visualizar' },
    { campo: 'externo', valor: false },
    { campo: 'confirmar' },
  ],
];
const WRONG = [
  // Desafio 1: 1 sinal (+20) e 5 toques errados (-50) = -30, sem andar
  ['assunto', 'destinatario', 'setor', 'data', 'corpo-rotina', 'assinatura', 'concluir'],
  // Desafio 2: 2 acertos (+40) e 6 erros (-60) = -20, sem andar
  [
    { item: 'tutorial-pessoal', box: 'onedrive' },
    { item: 'rascunho', box: 'onedrive' },
    { item: 'anotacoes', box: 'sharepoint' },
    { item: 'arquivo-em-edicao', box: 'sharepoint' },
    { item: 'planilha-compartilhada', box: 'onedrive' },
    { item: 'ata-da-equipe', box: 'onedrive' },
    { item: 'album-do-evento', box: 'onedrive' },
    { item: 'modelo-oficial', box: 'onedrive' },
  ],
  // Desafio 3: trancar antes da hora (0), 1 ação certa (+20) e 2 distratores
  // (-20) = 0, sem andar
  ['trancar-gaveta', 'postit-gaveta', 'caneca', 'planta', 'concluir'],
  // Desafio 4: senha fraca clássica, 0 pontos e sem andar
  [{ senha: '123456' }],
  // Desafio 5: 2 acertos (+40) e 10 erros (-100) = -60, sem andar
  [
    { item: 'golpista', box: 'ameaca' },
    { item: 'hacker', box: 'ameaca' },
    { item: 'malware', box: 'ataque' },
    { item: 'funcionario-mal-intencionado', box: 'vulnerabilidade' },
    { item: 'phishing-enviado', box: 'ameaca' },
    { item: 'tentativa-invasao', box: 'vulnerabilidade' },
    { item: 'virus-executado', box: 'ameaca' },
    { item: 'interceptacao-dados', box: 'vulnerabilidade' },
    { item: 'senha-fraca', box: 'ataque' },
    { item: 'sistema-sem-atualizacao', box: 'ameaca' },
    { item: 'tela-desbloqueada', box: 'ataque' },
    { item: 'falta-de-treinamento', box: 'ameaca' },
  ],
  ['cnpj', 'banco'],
  [{ campo: 'confirmar' }, { campo: 'confirmar' }],
];

let failures = 0;
function check(label, condition) {
  console.log(`${condition ? 'OK  ' : 'FALHOU'} ${label}`);
  if (!condition) failures += 1;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function once(socket, event, timeout = 15000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timeout esperando ${event}`)), timeout);
    socket.once(event, (data) => { clearTimeout(timer); resolve(data); });
  });
}
function emitAck(socket, event, payload) {
  return new Promise((resolve) => socket.emit(event, payload, resolve));
}

async function main() {
  const server = spawn('node', ['server.js'], {
    cwd: require('path').join(__dirname, '..'),
    env: { ...process.env, PORT: String(PORT) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  try {
    await new Promise((resolve, reject) => {
      server.stdout.on('data', (d) => { if (String(d).includes('rodando')) resolve(); });
      server.stderr.on('data', (d) => process.stderr.write(d));
      setTimeout(() => reject(new Error('servidor não subiu')), 10000);
    });
    console.log('Servidor de teste no ar.');

    // Apresentador cria a sala
    const host = io(URL);
    await once(host, 'connect');
    const created = await emitAck(host, 'createRoom');
    check('apresentador cria sala com código de 4 caracteres', created.ok && created.code.length === 4);
    const code = created.code;

    // 10 jogadores entram
    const players = [];
    for (let i = 0; i < 10; i++) {
      const socket = io(URL);
      await once(socket, 'connect');
      const joined = await emitAck(socket, 'joinRoom', {
        code, name: `Jogador ${i + 1}`, avatar: AVATARS[i % AVATARS.length],
      });
      check(`jogador ${i + 1} entra na sala`, joined.ok);
      players.push({ socket, id: joined.playerId, roundStartAt: 0 });
    }
    await sleep(300);

    // Jogador 1 acerta tudo; jogador 2 erra tudo; demais alternam.
    const playsCorrect = players.map((_, i) => i === 0 || (i > 1 && i % 2 === 0));

    // Início sincronizado
    const startingPromises = players.map((p) => once(p.socket, 'gameStarting'));
    const roundStartPromises = players.map((p) =>
      once(p.socket, 'roundStart').then((data) => { p.roundStartAt = Date.now(); return data; }));
    host.emit('startGame');
    await Promise.all(startingPromises);
    check('todos os 10 celulares recebem o início (contagem)', true);
    const firstRound = await Promise.all(roundStartPromises);
    const times = players.map((p) => p.roundStartAt);
    check('rodada 1 abre ao mesmo tempo para todos (diferença < 500ms)',
      Math.max(...times) - Math.min(...times) < 500);
    check('rodada 1 é o desafio do e-mail de 8 sinais', firstRound[0].challengeId === 'email-oito-sinais');
    check('rodada 1 dura 60 segundos', firstRound[0].duration === 60);

    // Joga as 7 rodadas
    for (let round = 0; round < 7; round++) {
      let roundData = firstRound[0];
      if (round > 0) {
        const starts = players.map((p) => once(p.socket, 'roundStart'));
        host.emit('nextRound');
        roundData = (await Promise.all(starts))[0];
      }
      if (round === 1) {
        check('rodada 2 é o desafio Onde guardar? (OneDrive x SharePoint)',
          roundData.challengeId === 'onde-guardar');
        check('rodada 2 dura 45 segundos', roundData.duration === 45);
      }
      if (round === 2) {
        check('rodada 3 é o desafio Arrume a mesa',
          roundData.challengeId === 'arrume-a-mesa');
        check('rodada 3 dura 60 segundos', roundData.duration === 60);
      }
      let myResults = null;
      let hiddenOutcome = null;
      if (round === 3) {
        check('rodada 4 é o desafio Monte a senha forte',
          roundData.challengeId === 'senha-forte');
        check('rodada 4 dura 60 segundos', roundData.duration === 60);
        myResults = [0, 1, 2].map((i) => once(players[i].socket, 'myRoundResult'));
        hiddenOutcome = once(players[0].socket, 'actionResult');
      }
      if (round === 4) {
        check('rodada 5 é o desafio Ameaça, ataque ou vulnerabilidade?',
          roundData.challengeId === 'ameaca-ataque-vulnerabilidade');
        check('rodada 5 dura 60 segundos', roundData.duration === 60);
      }
      const roundEndPromise = once(host, 'roundEnd');
      players.forEach((p, i) => {
        if (round === 3 && i === 2) {
          // Senha forte, mas entregue devagar: menos bônus que o jogador 1.
          setTimeout(() => p.socket.emit('action', { senha: 'montanha#rio47' }), 4000);
          return;
        }
        if (round === 3 && i === 4) {
          // Só rascunho + concluir vazio: vale o que estava no campo.
          setTimeout(() => p.socket.emit('action', { rascunho: 'Girassol#47rio!' }), 60);
          setTimeout(() => p.socket.emit('action', { senha: '' }), 160);
          return;
        }
        const actions = playsCorrect[i] ? CORRECT[round] : WRONG[round];
        actions.forEach((action, j) => {
          setTimeout(() => p.socket.emit('action', action), 60 * (j + 1) + i * 10);
        });
      });
      const roundEnd = await roundEndPromise;
      const r0 = roundEnd.results.find((r) => r.playerId === players[0].id);
      const r1 = roundEnd.results.find((r) => r.playerId === players[1].id);
      if (round === 0) {
        check('rodada 1: jogador 1 acha os 8 sinais, ganha 160 + bônus e anda 1 passo',
          r0.correct && r0.position === 1 && r0.points >= 160 && r0.points <= 210);
        check('rodada 1: jogador 2 acha 1 sinal, toca 5 errados, perde 30 pontos e não anda',
          !r1.correct && r1.position === 0 && r1.points === -30);
        check('rodada 1: explicação da TV lista os sinais (rnicrosoft, 23h47, subdomínio, anexo)',
          ['rnicrosoft.com', '23h47', 'login-seguro.net', 'relatorio-acesso.pdf.exe']
            .every((s) => roundEnd.explanation.includes(s)));
      } else if (round === 1) {
        check('rodada 2: jogador 1 guarda os 8 certos, ganha 160 + bônus e anda 1 passo',
          r0.correct && r0.position === 2 && r0.points >= 160 && r0.points <= 210);
        check('rodada 2: jogador 2 acerta 2 e erra 6, perde 20 pontos e não anda',
          !r1.correct && r1.position === 0 && r1.points === -20);
        check('rodada 2: explicação da TV traz o gabarito (OneDrive e SharePoint)',
          ['OneDrive', 'SharePoint', 'Tutorial pessoal', 'Planilha compartilhada', 'Modelo oficial']
            .every((s) => roundEnd.explanation.includes(s)));
      } else if (round === 2) {
        check('rodada 3: jogador 1 faz as 7 ações, ganha 140 + bônus e anda 1 passo',
          r0.correct && r0.position === 3 && r0.points >= 140 && r0.points <= 190);
        check('rodada 3: trancar a gaveta antes da hora não pontua; jogador 2 faz 1 ação, toca 2 distratores, fica com 0 e não anda',
          !r1.correct && r1.position === 0 && r1.points === 0);
        check('rodada 3: explicação da TV fala de gaveta trancada e bloqueios',
          ['gaveta trancada', 'computador e celular bloqueados', 'mesa limpa']
            .every((s) => roundEnd.explanation.toLowerCase().includes(s)));
      } else if (round === 3) {
        const r2 = roundEnd.results.find((r) => r.playerId === players[2].id);
        const r4 = roundEnd.results.find((r) => r.playerId === players[4].id);
        const [mine0, mine1, mine2] = await Promise.all(myResults);
        const hidden = await hiddenOutcome;
        check('rodada 4: senha muito forte rápida ganha mais que senha forte devagar, e ambos andam',
          r0.correct && r0.position === 4 && r2.correct && r2.position === 4 && r0.points > r2.points);
        check('rodada 4: senha fraca 123456 ganha 0 pontos e não anda',
          !r1.correct && r1.position === 0 && r1.points === 0);
        check('rodada 4: rascunho vale quando conclui vazio (jogador 5 anda)',
          r4.correct && r4.position === 4);
        check('rodada 4: força vai só para o próprio jogador (muito forte, fraca, forte)',
          mine0.forca === 'muito forte' && mine1.forca === 'fraca' && mine2.forca === 'forte');
        check('rodada 4: entrega não revela acerto/erro antes do fim da rodada',
          hidden.done === true && hidden.hideOutcome === true && hidden.correct === false);
        check('rodada 4: resultado geral e explicação não expõem senhas nem forças',
          roundEnd.results.every((r) => !('forca' in r) && !('senha' in r)) &&
          !roundEnd.explanation.includes('Girassol') &&
          !roundEnd.explanation.includes('montanha'));
      } else if (round === 4) {
        check('rodada 5: jogador 1 classifica os 12 certos, ganha 240 + bônus e anda 1 passo',
          r0.correct && r0.position === 5 && r0.points >= 240 && r0.points <= 290);
        check('rodada 5: jogador 2 acerta 2 e erra 10, perde 60 pontos e não anda',
          !r1.correct && r1.position === 0 && r1.points === -60);
        check('rodada 5: explicação da TV traz os três conceitos (ameaça, ataque passivo, vulnerabilidade)',
          ['ameaça é quem', 'ataque é a ação', 'ataque passivo', 'vulnerabilidade é a fraqueza']
            .every((s) => roundEnd.explanation.toLowerCase().includes(s)));
      } else {
        check(`rodada ${round + 1}: jogador 1 acerta, anda 1 passo e pontua`,
          r0.correct && r0.position === round + 1 && r0.points >= 100);
        check(`rodada ${round + 1}: jogador 2 erra, fica na casa 0 e perde pontos`,
          !r1.correct && r1.position === 0 && r1.points === -50);
      }
      check(`rodada ${round + 1}: explicação enviada`, typeof roundEnd.explanation === 'string' && roundEnd.explanation.length > 20);
    }

    // Pódio
    const podiumPromise = once(host, 'podium');
    host.emit('nextRound');
    const podium = await podiumPromise;
    check('pódio tem os 10 participantes', podium.ranking.length === 10);
    check('vencedor chegou ao centro (casa 7)', podium.ranking[0].position === 7);
    check('jogador que errou tudo ficou por último na casa 0',
      podium.ranking[podium.ranking.length - 1].position === 0);

    // Reinício na mesma sala
    const lobbyPromise = once(host, 'lobbyUpdate');
    host.emit('restartGame');
    const lobby = await lobbyPromise;
    check('nova partida zera posições e pontos',
      lobby.state === 'lobby' && lobby.players.every((p) => p.position === 0 && p.score === 0));

    players.forEach((p) => p.socket.disconnect());
    host.disconnect();
  } finally {
    server.kill();
  }

  console.log(failures === 0 ? '\nTODOS OS TESTES PASSARAM' : `\n${failures} VERIFICAÇÃO(ÕES) FALHARAM`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error('Erro no teste:', err.message);
  process.exit(1);
});
