# Corrida contra golpes

Jogo interativo de Segurança da Informação para palestras, estilo Kahoot:
o apresentador comanda pela TV/computador e cada participante joga no
próprio celular, com **início sincronizado** — quando o apresentador aperta
"Começar o jogo", todos os celulares começam ao mesmo tempo, com contagem
3-2-1.

- Tabuleiro circular estilo Ludo com **uma fileira por participante**
  (10 participantes = 10 fileiras, geradas conforme a turma entra na sala),
  avatares andando até o centro, que é a chegada do vencedor.
- 5 avatares com acessórios: pinguim com coroa de flores, urso polar com
  chupeta azul, caveira com coroa dourada, hambúrguer com corações e
  macaco com fone de ouvido.
- 7 desafios interativos de tocar e arrastar, nível corporativo:
  1. E-mail grande de phishing com 8 sinais escondidos (urgência no assunto,
     remetente `rnicrosoft.com`, envio às 23h47, saudação genérica, pressão
     de autoridade, prazo de 15 minutos, link com subdomínio enganando e
     anexo `relatorio-acesso.pdf.exe`); cada sinal vale +20, toque errado
     tira 10 e quem acha pelo menos 5 de 8 anda o passo (60 segundos);
  2. "Onde guardar?": arrastar 8 itens curtos (Tutorial pessoal, Rascunho,
     Anotações, Arquivo em edição, Planilha compartilhada, Ata da equipe,
     Álbum do evento e Modelo oficial) para a caixa certa, OneDrive (seu
     espaço) ou SharePoint (espaço da equipe); cada acerto vale +20, erro
     tira 10 e quem acerta pelo menos 5 de 8 anda o passo (45 segundos);
  3. "Arrume a mesa": arrastar post-it com senha, documento sigiloso, papel
     da impressora e crachá para dentro da gaveta, trancar a gaveta (só
     depois de guardar tudo) e bloquear computador e celular; cada ação
     certa vale +20, toque em distrator tira 10 e quem faz pelo menos 4
     de 7 anda o passo (60 segundos);
  4. "Monte a senha forte": digitar a própria senha no teclado do celular,
     sem medidor nem dicas durante a digitação; o servidor avalia tamanho,
     mistura de tipos, sequências, datas e palavras comuns, quem faz a
     senha mais forte em menos tempo ganha mais pontos e senha forte ou
     muito forte anda o passo (60 segundos);
  5. "Ameaça, ataque ou vulnerabilidade?": arrastar 12 cartões curtos
     (Golpista, Hacker, Malware, Funcionário mal-intencionado, Phishing
     enviado, Tentativa de invasão, Vírus executado, Interceptação de
     dados, Senha fraca, Sistema sem atualização, Tela desbloqueada e
     Falta de treinamento) para a caixa certa entre Ameaça, Ataque e
     Vulnerabilidade; cada acerto vale +20, erro tira 10 e quem acerta
     pelo menos 7 de 12 anda o passo (60 segundos);
  6. Comparar dados bancários de fornecedor e achar o dígito trocado;
  7. Ajustar permissão de compartilhamento em camadas.
- Acerto: anda 1 passo rumo ao centro e ganha +100 pontos com bônus de
  velocidade (até +50). Erro: fica onde está, perde 50 pontos (sem ficar
  negativo) e continua no jogo. Explicação profissional após cada rodada,
  pódio com os 3 primeiros e placar completo no fim.
- O servidor valida todas as respostas: pontos e posições nunca vêm do celular.

Tecnologia: Node.js + Express + Socket.IO, cliente em HTML/CSS/JS puro,
sem banco de dados (salas em memória).

## Testar no seu computador

Pré-requisito: [Node.js](https://nodejs.org) 18 ou mais novo.

```bash
cd corrida-contra-golpes
npm install
npm start
```

Abra <http://localhost:3000> no computador (apresentador) e o mesmo
endereço no celular conectado na mesma rede Wi-Fi usando o IP do
computador, por exemplo `http://192.168.0.10:3000` — ou simplesmente
escaneie o QR Code que aparece na tela do apresentador.

Teste automático (apresentador + 10 jogadores simulados, 7 rodadas):

```bash
npm test
```

## Hospedar de graça no Render

O Render tem plano gratuito que roda este projeto sem alterações.

1. Crie uma conta gratuita em <https://render.com> (pode entrar com o GitHub).
2. Coloque esta pasta num repositório do GitHub:
   - Crie um repositório novo (pode ser privado) em <https://github.com/new>.
   - Envie os arquivos desta pasta para ele (pelo site do GitHub:
     "uploading an existing file", ou com `git push` se você usa Git).
   - Não envie a pasta `node_modules` (o `.gitignore` já cuida disso).
3. No Render, clique em **New +** → **Web Service**.
4. Conecte sua conta do GitHub e escolha o repositório do jogo.
5. Configure:
   - **Name**: `corrida-contra-golpes` (vira o endereço
     `https://corrida-contra-golpes.onrender.com`)
   - **Runtime**: Node
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
   - **Instance Type**: Free
6. Clique em **Create Web Service** e aguarde o primeiro deploy
   (alguns minutos). A variável `PORT` é definida automaticamente pelo
   Render e o jogo já lê essa variável — não precisa configurar nada.
7. Abra o endereço gerado e teste: aperte **Iniciar**, escaneie o QR Code
   com o celular e jogue uma partida de teste.

> **Atenção ao plano gratuito:** depois de ~15 minutos sem uso, o serviço
> "dorme" e a primeira abertura pode levar até 1 minuto para acordar.
> No dia da palestra, abra o site uns 5 minutos antes para ele já estar
> acordado quando a turma entrar.

Alternativas gratuitas semelhantes: Railway e Fly.io (mesmos comandos
`npm install` / `npm start`, porta pela variável `PORT`).

## Como usar no dia da palestra

1. Abra o endereço do jogo no computador ligado à TV/projetor.
2. Aperte o botão grande **Iniciar**. A tela mostra o tabuleiro, o
   **QR Code** e o **código da sala** (4 letras).
3. A plateia aponta a câmera do celular para o QR Code, toca em
   **Iniciar**, digita o nome, escolhe o avatar e fica na tela de espera
   vendo a própria fileira. Cada pessoa que entra ganha uma fileira no
   tabuleiro circular da TV, em tempo real.
4. Quando todos entrarem, aperte **Começar o jogo**. A contagem 3-2-1
   aparece para todo mundo e o primeiro desafio abre em todos os
   celulares ao mesmo tempo.
5. Ao fim de cada rodada, a TV mostra os avatares andando, quem acertou
   e a explicação do desafio. Comente a explicação e aperte
   **Próximo desafio** quando estiver pronto.
6. Depois do sétimo desafio, aperte **Ver o pódio**: os 3 primeiros em
   destaque e o placar completo na TV; cada celular mostra a colocação
   da pessoa. **Nova partida** reinicia na mesma sala, sem precisar de
   novo QR Code.

Dicas:

- Peça para a turma **não recarregar a página** do celular durante o jogo;
  quem sair pode entrar de novo pelo QR Code, mas volta como novo jogador.
- Se alguém não conseguir ler o QR Code, na tela inicial do site há a
  opção discreta "Entrar com código da sala".
- O jogo funciona bem com 10 participantes e também com mais ou menos
  gente: o tabuleiro se ajusta à quantidade de fileiras.

## Estrutura do projeto

```
corrida-contra-golpes/
├── server.js          Servidor: salas, sincronização, validação e pontos
├── package.json       Dependências e scripts (start/test)
├── render.yaml        Configuração pronta para o Render (opcional)
├── public/
│   ├── index.html     Telas: inicial, apresentador/TV e jogador
│   ├── style.css      Visual do jogo
│   ├── app.js         Cliente: tabuleiro circular dinâmico e fluxo do jogo
│   ├── challenges.js  Cenas interativas dos 7 desafios
│   └── avatars.js     Os 5 avatares desenhados em SVG
└── test/
    └── simulate.js    Teste com apresentador + 10 jogadores simulados
```
