// Cenas interativas dos 7 desafios (lado do jogador, no celular).
// Cada cena chama act(valor, callback): o servidor valida e devolve
// { ok, done, correct, progress, misses, message }.

function makeDraggable(item, zones, onDrop) {
  // Arrastar com o dedo/mouse + alternativa: tocar no item para selecionar
  // e depois tocar no destino.
  let startX = 0, startY = 0, dx = 0, dy = 0, dragging = false, moved = false, selected = false;

  function zoneAt(x, y) {
    return zones.find((z) => {
      const r = z.el.getBoundingClientRect();
      return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    });
  }
  function highlight(x, y) {
    const hit = zoneAt(x, y);
    zones.forEach((z) => z.el.classList.toggle('over', z === hit));
  }
  function clearHighlight() {
    zones.forEach((z) => z.el.classList.remove('over'));
  }

  item.addEventListener('pointerdown', (e) => {
    dragging = true; moved = false;
    startX = e.clientX; startY = e.clientY; dx = 0; dy = 0;
    item.setPointerCapture(e.pointerId);
    item.classList.add('dragging');
  });
  item.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    dx = e.clientX - startX; dy = e.clientY - startY;
    if (Math.abs(dx) + Math.abs(dy) > 8) moved = true;
    if (moved) {
      item.style.transform = `translate(${dx}px, ${dy}px)`;
      highlight(e.clientX, e.clientY);
    }
  });
  item.addEventListener('pointerup', (e) => {
    if (!dragging) return;
    dragging = false;
    item.classList.remove('dragging');
    item.style.transform = '';
    clearHighlight();
    if (moved) {
      const hit = zoneAt(e.clientX, e.clientY);
      if (hit) { selected = false; item.classList.remove('selected'); onDrop(hit.value); }
    } else {
      selected = !selected;
      item.classList.toggle('selected', selected);
    }
  });
  zones.forEach((z) => {
    z.el.addEventListener('click', () => {
      if (selected) { selected = false; item.classList.remove('selected'); onDrop(z.value); }
    });
  });
}

function shake(el) {
  el.classList.remove('shake');
  void el.offsetWidth;
  el.classList.add('shake');
}

const CHALLENGE_SCENES = {
  'email-oito-sinais'(area, act) {
    area.innerHTML = `
      <div class="scene">
        <div class="email-head">
          <div><strong>Assunto:</strong> <span class="tap-zone" data-tap="assunto">URGENTE: sua conta será bloqueada em 2 horas</span></div>
          <div class="from">De: Suporte Microsoft &lt;<span class="tap-zone" data-tap="remetente">suporte@rnicrosoft.com</span>&gt;</div>
          <div><span class="tap-zone" data-tap="destinatario">Para: equipe@empresa.com.br</span></div>
          <div><span class="tap-zone" data-tap="data">Data: terça-feira, 15 de dezembro de 2026</span> · <span class="tap-zone" data-tap="horario">23h47</span></div>
          <div><span class="tap-zone" data-tap="setor">Setor: Tecnologia da Informação</span></div>
        </div>
        <div class="email-body">
          <p><span class="tap-zone" data-tap="saudacao">Prezado colaborador,</span></p>
          <p><span class="tap-zone" data-tap="corpo-manutencao">Informamos que a manutenção programada dos serviços internos foi concluída e os sistemas do setor já estão operando normalmente, incluindo o correio eletrônico, a rede de arquivos e as impressoras do andar.</span></p>
          <p><span class="tap-zone" data-tap="autoridade">Por determinação da diretoria, sem questionar</span>, todos os colaboradores devem revisar as orientações de uso dos sistemas e manter os procedimentos de rotina atualizados.</p>
          <p><span class="tap-zone" data-tap="corpo-rotina">Durante esta semana, a equipe de suporte fará o inventário dos equipamentos dos setores. Os chamados continuam sendo registrados pelo portal interno, e o atendimento presencial acontece no horário comercial, na sala de apoio do segundo andar.</span></p>
          <p>Para concluir a revisão das orientações, <span class="tap-zone" data-tap="prazo">responda em até 15 minutos</span> após o recebimento desta mensagem.</p>
          <p><span class="tap-zone" data-tap="corpo-material">O material de referência com o resumo das orientações está disponível no endereço abaixo, para consulta da equipe:</span></p>
          <p><span class="tap-zone email-link" data-tap="link">https://microsoft.com.login-seguro.net/confirmar</span></p>
          <p><span class="tap-zone" data-tap="corpo-treinamento">Na próxima semana haverá um treinamento rápido sobre organização de arquivos e uso das pastas compartilhadas. O calendário completo será divulgado no mural do setor e na reunião semanal da equipe.</span></p>
          <p><span class="tap-zone" data-tap="assinatura">Equipe de Suporte de TI<br />Ramal 4020 · suporte@empresa.com.br</span></p>
          <div><span class="attachment tap-zone" data-tap="anexo">📎 relatorio-acesso.pdf.exe</span></div>
        </div>
      </div>
      <p class="feedback" data-progress>Sinais encontrados: 0 de 8 · 0 pontos neste desafio</p>
      <button class="btn-confirm" data-concluir type="button">Concluir</button>`;
    const progressEl = area.querySelector('[data-progress]');
    const update = (res) => {
      const points = typeof res.roundPoints === 'number' ? res.roundPoints : 0;
      progressEl.textContent =
        `Sinais encontrados: ${res.progress} de 8 · ${points} pontos neste desafio`;
    };
    area.querySelectorAll('[data-tap]').forEach((el) => {
      el.addEventListener('click', () => {
        if (el.classList.contains('found') || el.classList.contains('missed')) return;
        act(el.dataset.tap, (res) => {
          if (res.ok) el.classList.add('found');
          else { el.classList.add('missed'); shake(el); }
          update(res);
        });
      });
    });
    area.querySelector('[data-concluir]').addEventListener('click', () => {
      act('concluir', update);
    });
  },

  'documento-destino'(area, act) {
    area.innerHTML = `
      <div class="drag-item" id="drag-doc">📄 Folha de pagamento — sigiloso</div>
      <div class="drop-zones">
        <div class="drop-zone" data-zone="sharepoint-setor"><span class="dz-icon">🗂️</span>Pasta do setor no SharePoint</div>
        <div class="drop-zone" data-zone="outro-setor"><span class="dz-icon">🗂️</span>Pasta de outro setor</div>
        <div class="drop-zone" data-zone="link-publico"><span class="dz-icon">🔗</span>Link público de compartilhamento</div>
        <div class="drop-zone" data-zone="whatsapp"><span class="dz-icon">💬</span>WhatsApp pessoal</div>
      </div>`;
    const item = area.querySelector('#drag-doc');
    const zones = [...area.querySelectorAll('[data-zone]')].map((el) => ({ el, value: el.dataset.zone }));
    makeDraggable(item, zones, (value) => act(value));
  },

  'limpar-mesa'(area, act) {
    area.innerHTML = `
      <div class="scene desk-scene" id="desk">
        <div class="monitor" id="monitor">
          <div>📊 Planilha do setor aberta</div>
          <div style="opacity:.75">Folha de pagamento — maio</div>
          <button class="lock-btn" id="btn-lock" type="button" aria-label="Bloquear a tela">🔓</button>
        </div>
        <div class="postit" id="postit">senha:<br />Empresa@2026</div>
        <div class="badge" id="badge">
          <div class="badge-photo">🪪</div>
          <div>CRACHÁ</div>
          <div style="font-size:11px">verso: senha anotada</div>
        </div>
        <div class="trash-zone" id="trash">🗑️</div>
      </div>
      <p class="feedback" data-progress>Problemas resolvidos: 0 de 3</p>`;
    const progressEl = area.querySelector('[data-progress]');
    const update = (res) => { progressEl.textContent = `Problemas resolvidos: ${res.progress} de 3`; };

    const postit = area.querySelector('#postit');
    const trash = area.querySelector('#trash');
    makeDraggable(postit, [{ el: trash, value: 'postit-lixeira' }], (value) =>
      act(value, (res) => { if (res.ok) postit.style.display = 'none'; update(res); })
    );

    const monitor = area.querySelector('#monitor');
    area.querySelector('#btn-lock').addEventListener('click', (e) => {
      act('bloquear-tela', (res) => {
        if (res.ok) { monitor.classList.add('locked'); e.target.textContent = '🔒'; }
        update(res);
      });
    });

    const badge = area.querySelector('#badge');
    badge.addEventListener('click', () => {
      act('guardar-cracha', (res) => {
        if (res.ok) badge.innerHTML = '<div class="badge-photo">✅</div><div>Guardado</div>';
        update(res);
      });
    });
  },

  'whatsapp-diretor'(area, act) {
    area.innerHTML = `
      <div class="scene chat-scene">
        <div class="chat-head">
          <div class="chat-avatar">👤</div>
          <div>
            <div class="chat-name">Diretor</div>
            <div class="chat-number tap-zone" data-tap="numero-desconhecido">+55 98 98765-4321 · número novo</div>
          </div>
        </div>
        <div class="chat-bubble">Oi, sou eu. Troquei de número, salva esse aqui.</div>
        <div class="chat-bubble">Preciso que você faça uma transferência agora para fechar com um fornecedor. É urgente, não comenta com ninguém ainda.</div>
        <div class="chat-bubble chat-audio"><span class="play">▶</span><span class="wave">▂▅▃▇▅▂▆▃▅</span><span>0:12</span></div>
      </div>
      <div class="action-choices">
        <button class="choice-btn" data-choice="transferir" type="button">💸 Fazer a transferência</button>
        <button class="choice-btn" data-choice="ligar-confirmar" type="button">📞 Ligar no número conhecido para confirmar</button>
        <button class="choice-btn" data-choice="responder" type="button">💬 Responder pedindo os dados da conta</button>
      </div>`;
    const numberEl = area.querySelector('[data-tap]');
    numberEl.addEventListener('click', () => {
      act('numero-desconhecido', (res) => { if (res.ok) numberEl.classList.add('found'); });
    });
    area.querySelectorAll('[data-choice]').forEach((btn) => {
      btn.addEventListener('click', () => act(btn.dataset.choice));
    });
  },

  'pendrive-achado'(area, act) {
    area.innerHTML = `
      <div class="drag-item" id="drag-usb">💾 Pen drive<br /><small>“Folha de pagamento 2026”</small></div>
      <div class="drop-zones">
        <div class="drop-zone" data-zone="entregar-ti"><span class="dz-icon">🛡️</span>Entregar ao TI</div>
        <div class="drop-zone" data-zone="computador"><span class="dz-icon">💻</span>Espetar no meu computador</div>
      </div>`;
    const item = area.querySelector('#drag-usb');
    const zones = [...area.querySelectorAll('[data-zone]')].map((el) => ({ el, value: el.dataset.zone }));
    makeDraggable(item, zones, (value) => act(value));
  },

  'dados-bancarios'(area, act) {
    const field = (label, value, tap) => `
      <div class="compare-field ${tap ? 'tap-zone' : ''}" ${tap ? `data-tap="${tap}"` : ''}>
        <span class="cf-label">${label}</span><span class="cf-value">${value}</span>
      </div>`;
    area.innerHTML = `
      <div class="compare-grid">
        <div class="compare-card">
          <h3>📋 Cadastro original</h3>
          ${field('Fornecedor', 'Papelaria Central LTDA')}
          ${field('CNPJ', '12.345.678/0001-90')}
          ${field('Banco', 'Banco do Brasil')}
          ${field('Agência', '1234-5')}
          ${field('Conta', '48392-7')}
          ${field('Chave PIX', 'financeiro@papelariacentral.com.br')}
        </div>
        <div class="compare-card">
          <h3>✉️ Pedido de alteração</h3>
          ${field('Fornecedor', 'Papelaria Central LTDA', 'fornecedor')}
          ${field('CNPJ', '12.345.678/0001-90', 'cnpj')}
          ${field('Banco', 'Banco do Brasil', 'banco')}
          ${field('Agência', '1234-5', 'agencia')}
          ${field('Conta', '48329-7', 'conta')}
          ${field('Chave PIX', 'financeiro@papelariacentral.com.br', 'pix')}
        </div>
      </div>`;
    area.querySelectorAll('[data-tap]').forEach((el) => {
      el.addEventListener('click', () => {
        act(el.dataset.tap, (res) => {
          if (res.ok) el.classList.add('found');
          else shake(el);
        });
      });
    });
  },

  'permissao-link'(area, act) {
    area.innerHTML = `
      <div class="share-dialog">
        <h3>🔗 Compartilhar pasta “Financeiro”</h3>
        <div class="share-row">
          <span class="sr-label">Quem pode acessar</span>
          <select id="share-acesso">
            <option value="qualquer" selected>Qualquer pessoa com o link</option>
            <option value="empresa">Qualquer pessoa da empresa</option>
            <option value="setor">Somente pessoas do setor</option>
          </select>
        </div>
        <div class="share-row">
          <span class="sr-label">Permissão</span>
          <select id="share-permissao">
            <option value="editar" selected>Pode editar</option>
            <option value="comentar">Pode comentar</option>
            <option value="visualizar">Pode visualizar</option>
          </select>
        </div>
        <div class="share-row">
          <span class="sr-label">Permitir acesso externo (fora da empresa)</span>
          <label class="switch">
            <input type="checkbox" id="share-externo" checked />
            <span class="track"></span>
          </label>
        </div>
        <button class="btn-confirm" id="share-confirm" type="button">Confirmar compartilhamento</button>
      </div>`;
    area.querySelector('#share-acesso').addEventListener('change', (e) =>
      act({ campo: 'acesso', valor: e.target.value }));
    area.querySelector('#share-permissao').addEventListener('change', (e) =>
      act({ campo: 'permissao', valor: e.target.value }));
    area.querySelector('#share-externo').addEventListener('change', (e) =>
      act({ campo: 'externo', valor: e.target.checked }));
    area.querySelector('#share-confirm').addEventListener('click', () =>
      act({ campo: 'confirmar' }));
  },
};
