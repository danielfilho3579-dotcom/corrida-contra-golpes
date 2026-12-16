// Cenas interativas dos 7 desafios (lado do jogador, no celular).
// Cada cena chama act(valor, callback): o servidor valida e devolve
// { ok, done, correct, progress, misses, message }.

function makeDraggable(item, zones, onDrop, shared) {
  // Arrastar com o dedo/mouse + alternativa: tocar no item para selecionar
  // e depois tocar no destino. Com vários itens (Desafio 2), "shared" garante
  // que só um item fica selecionado por vez.
  const selection = shared || { selectedItem: null };
  let startX = 0, startY = 0, dx = 0, dy = 0, dragging = false, moved = false;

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
      if (hit) {
        if (selection.selectedItem === item) selection.selectedItem = null;
        item.classList.remove('selected');
        onDrop(hit.value);
      }
    } else if (selection.selectedItem === item) {
      selection.selectedItem = null;
      item.classList.remove('selected');
    } else {
      if (selection.selectedItem) selection.selectedItem.classList.remove('selected');
      selection.selectedItem = item;
      item.classList.add('selected');
    }
  });
  zones.forEach((z) => {
    z.el.addEventListener('click', () => {
      if (selection.selectedItem === item) {
        selection.selectedItem = null;
        item.classList.remove('selected');
        onDrop(z.value);
      }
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
      <div class="scene email-scene">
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

  'onde-guardar'(area, act) {
    // Caixas à esquerda (OneDrive x SharePoint), 8 itens curtos à direita,
    // embaralhados. Arrastar ou tocar no item e depois tocar na caixa.
    const items = [
      ['planilha-compartilhada', 'Planilha compartilhada'],
      ['rascunho', 'Rascunho'],
      ['ata-da-equipe', 'Ata da equipe'],
      ['tutorial-pessoal', 'Tutorial pessoal'],
      ['modelo-oficial', 'Modelo oficial'],
      ['anotacoes', 'Anotações'],
      ['album-do-evento', 'Álbum do evento'],
      ['arquivo-em-edicao', 'Arquivo em edição'],
    ];
    area.innerHTML = `
      <div class="storage-layout">
        <div class="storage-boxes">
          <div class="storage-box" data-zone="onedrive">
            <div class="storage-box-head"><span class="dz-icon">☁️</span>OneDrive</div>
            <div class="storage-box-sub">seu espaço</div>
            <div class="storage-placed" data-placed="onedrive"></div>
          </div>
          <div class="storage-box" data-zone="sharepoint">
            <div class="storage-box-head"><span class="dz-icon">👥</span>SharePoint</div>
            <div class="storage-box-sub">espaço da equipe</div>
            <div class="storage-placed" data-placed="sharepoint"></div>
          </div>
        </div>
        <div class="storage-items">
          ${items.map(([id, label]) =>
            `<div class="drag-item storage-item" data-item="${id}">${label}</div>`).join('')}
        </div>
      </div>
      <p class="feedback" data-progress>Guardados: 0 de 8 · 0 pontos neste desafio</p>
      <button class="btn-confirm" data-concluir type="button">Concluir</button>`;
    const progressEl = area.querySelector('[data-progress]');
    const update = (res) => {
      const points = typeof res.roundPoints === 'number' ? res.roundPoints : 0;
      progressEl.textContent =
        `Guardados: ${res.progress} de 8 · ${points} pontos neste desafio`;
    };
    const zones = [...area.querySelectorAll('[data-zone]')].map((el) => ({ el, value: el.dataset.zone }));
    const selection = { selectedItem: null };
    area.querySelectorAll('[data-item]').forEach((item) => {
      makeDraggable(item, zones, (box) => {
        if (item.dataset.placed) return;
        item.dataset.placed = box;
        act({ item: item.dataset.item, box }, (res) => {
          item.classList.add('placed', res.ok ? 'found' : 'missed');
          if (!res.ok) shake(item);
          area.querySelector(`[data-placed="${box}"]`).appendChild(item);
          update(res);
        });
      }, selection);
    });
    area.querySelector('[data-concluir]').addEventListener('click', () => {
      act('concluir', update);
    });
  },

  'arrume-a-mesa'(area, act) {
    // Mesa de escritório: arrastar papéis e crachá para a gaveta, trancar a
    // gaveta e bloquear computador e celular. Sem pen drive neste desafio.
    area.innerHTML = `
      <div class="scene desk-scene">
        <div class="desk-computer">
          <div class="desk-monitor" data-monitor>
            <div class="desk-screen">
              <div class="desk-screen-bar"><span></span><span></span><span></span></div>
              <div>📊 Planilha do setor aberta</div>
              <div class="desk-screen-sub">Folha de pagamento — maio</div>
              <div class="desk-screen-grid" aria-hidden="true">
                <span></span><span></span><span></span><span></span>
                <span></span><span></span><span></span><span></span>
                <span></span><span></span><span></span><span></span>
              </div>
            </div>
            <div class="desk-locked-overlay hidden" data-monitor-locked>🔒<span>Tela bloqueada</span></div>
            <button class="desk-lock-btn" data-lock-computer type="button" aria-label="Bloquear o computador">🔓 <span>- bloquear</span></button>
          </div>
          <div class="desk-monitor-stand" aria-hidden="true"></div>
          <div class="desk-monitor-base" aria-hidden="true"></div>
        </div>
        <div class="desk-printer">🖨️<span>Impressora</span></div>
        <div class="desk-item desk-postit" data-drag="postit-gaveta" data-chip="Post-it">senha:<br />Empresa@2026</div>
        <div class="desk-item desk-paper desk-printer-paper" data-drag="papel-impressora-gaveta" data-chip="Papel da impressora">📄 Papel esquecido</div>
        <div class="desk-item desk-paper desk-document" data-drag="documento-gaveta" data-chip="Documento">📄 Documento sigiloso</div>
        <div class="desk-item desk-badge" data-drag="cracha-gaveta" data-chip="Crachá">
          <div class="desk-badge-photo">🪪</div>
          <div>CRACHÁ</div>
        </div>
        <button class="desk-phone" data-lock-phone type="button" aria-label="Bloquear o celular">
          <span class="desk-phone-speaker" aria-hidden="true"></span>
          <span class="desk-phone-chat">💬 Conversa aberta</span>
          <span class="desk-phone-bubble desk-phone-bubble-in" aria-hidden="true"></span>
          <span class="desk-phone-bubble desk-phone-bubble-out" aria-hidden="true"></span>
          <span class="desk-phone-lock" data-phone-lock>🔓 <span>- bloquear</span></span>
          <span class="desk-phone-home" aria-hidden="true"></span>
          <span class="desk-locked-overlay hidden" data-phone-locked>🔒</span>
        </button>
        <div class="desk-distractor desk-mug" data-distractor="caneca" title="Caneca">☕</div>
        <div class="desk-distractor desk-plant" data-distractor="planta" title="Planta">🪴</div>
        <div class="desk-distractor desk-keyboard" data-distractor="teclado" title="Teclado">⌨️ Teclado</div>
        <div class="desk-distractor desk-mouse" data-distractor="mouse" title="Mouse">🖱️</div>
        <div class="desk-distractor desk-photo" data-distractor="foto-familia" title="Foto de família">🖼️</div>
        <div class="desk-drawer" data-drawer>
          <div class="desk-drawer-main">
            <span class="desk-drawer-label">🗄️ Gaveta</span>
            <span class="desk-drawer-items" data-drawer-items></span>
          </div>
          <button class="desk-drawer-lock" data-lock-drawer type="button" aria-label="Trancar a gaveta">🔓</button>
        </div>
      </div>
      <p class="feedback" data-progress>Corrigidos: 0 de 7 · 0 pontos neste desafio</p>
      <button class="btn-confirm" data-concluir type="button">Concluir</button>`;
    const progressEl = area.querySelector('[data-progress]');
    const update = (res) => {
      const points = typeof res.roundPoints === 'number' ? res.roundPoints : 0;
      progressEl.textContent =
        `Corrigidos: ${res.progress} de 7 · ${points} pontos neste desafio`;
    };
    const drawer = area.querySelector('[data-drawer]');
    const drawerItems = area.querySelector('[data-drawer-items]');
    const selection = { selectedItem: null };

    // Papéis e crachá: arrastar para a gaveta (ou tocar no item e na gaveta).
    area.querySelectorAll('[data-drag]').forEach((item) => {
      makeDraggable(item, [{ el: drawer, value: item.dataset.drag }], (value) => {
        if (item.dataset.stored) return;
        act(value, (res) => {
          if (res.ok) {
            item.dataset.stored = '1';
            item.style.display = 'none';
            const chip = document.createElement('span');
            chip.className = 'desk-drawer-chip';
            chip.textContent = `✓ ${item.dataset.chip}`;
            drawerItems.appendChild(chip);
          }
          update(res);
        });
      }, selection);
    });

    // Trancar a gaveta: o servidor só aceita depois que os 4 itens entrarem.
    const drawerLockBtn = area.querySelector('[data-lock-drawer]');
    drawerLockBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (drawer.classList.contains('locked')) return;
      act('trancar-gaveta', (res) => {
        if (res.ok) {
          drawer.classList.add('locked');
          drawerLockBtn.textContent = '🔒';
          area.querySelector('.desk-drawer-label').textContent = '🗄️ Gaveta trancada';
        } else {
          shake(drawer);
        }
        update(res);
      });
    });

    // Bloquear o computador.
    const monitor = area.querySelector('[data-monitor]');
    area.querySelector('[data-lock-computer]').addEventListener('click', (e) => {
      if (monitor.classList.contains('locked')) return;
      act('bloquear-computador', (res) => {
        if (res.ok) {
          monitor.classList.add('locked');
          area.querySelector('[data-monitor-locked]').classList.remove('hidden');
          e.currentTarget.innerHTML = '🔒 <span>- bloquear</span>';
        }
        update(res);
      });
    });

    // Bloquear o celular.
    const phone = area.querySelector('[data-lock-phone]');
    phone.addEventListener('click', () => {
      if (phone.classList.contains('locked')) return;
      act('bloquear-celular', (res) => {
        if (res.ok) {
          phone.classList.add('locked');
          area.querySelector('[data-phone-lock]').innerHTML = '🔒 <span>- bloquear</span>';
          area.querySelector('[data-phone-locked]').classList.remove('hidden');
        }
        update(res);
      });
    });

    // Distratores neutros: toque errado tira ponto uma vez por elemento.
    area.querySelectorAll('[data-distractor]').forEach((el) => {
      el.addEventListener('click', () => {
        if (el.classList.contains('missed')) return;
        act(el.dataset.distractor, (res) => {
          el.classList.add('missed');
          shake(el);
          update(res);
        });
      });
    });

    area.querySelector('[data-concluir]').addEventListener('click', () => {
      act('concluir', update);
    });
  },

  'senha-forte'(area, act) {
    // Digitar a própria senha com o teclado do celular. Sem medidor, sem
    // dicas e sem pontos enquanto digita: o resultado só vem no fim.
    area.innerHTML = `
      <div class="password-scene">
        <div class="password-field-wrap">
          <input class="password-input" data-password type="password"
            placeholder="Digite sua senha" maxlength="64"
            autocomplete="off" autocorrect="off" autocapitalize="none"
            spellcheck="false" enterkeyhint="done" aria-label="Sua senha" />
          <button class="password-eye" data-eye type="button"
            aria-label="Mostrar ou esconder a senha">👁️</button>
        </div>
        <button class="btn-confirm" data-concluir type="button">Concluir</button>
      </div>`;
    const input = area.querySelector('[data-password]');
    const eyeBtn = area.querySelector('[data-eye]');
    const concluirBtn = area.querySelector('[data-concluir]');
    let submitted = false;
    let draftTimer = null;

    eyeBtn.addEventListener('click', () => {
      const showing = input.type === 'text';
      input.type = showing ? 'password' : 'text';
      eyeBtn.textContent = showing ? '👁️' : '🙈';
      input.focus();
    });

    // Rascunho silencioso: se o tempo acabar, vale o que estiver no campo.
    input.addEventListener('input', () => {
      clearTimeout(draftTimer);
      draftTimer = setTimeout(() => {
        if (!submitted) act({ rascunho: input.value });
      }, 400);
    });

    const concluir = () => {
      if (submitted) return;
      if (input.value.length === 0) {
        shake(input);
        input.focus();
        return;
      }
      submitted = true;
      clearTimeout(draftTimer);
      input.disabled = true;
      eyeBtn.disabled = true;
      concluirBtn.disabled = true;
      act({ senha: input.value });
    };
    concluirBtn.addEventListener('click', concluir);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') concluir();
    });
    setTimeout(() => input.focus(), 60);
  },

  'ameaca-ataque-vulnerabilidade'(area, act) {
    // Três caixas de classificação em cima (Ameaça, Ataque, Vulnerabilidade)
    // e 9 cartões curtos embaralhados embaixo para arrastar para a caixa
    // certa. Arrastar ou tocar no cartão e depois tocar na caixa.
    const items = [
      ['senha-fraca', 'Senha fraca'],
      ['golpista', 'Golpista'],
      ['phishing-enviado', 'Phishing enviado'],
      ['tela-desbloqueada', 'Tela desbloqueada'],
      ['malware', 'Malware'],
      ['tentativa-invasao', 'Tentativa de invasão'],
      ['hacker', 'Hacker'],
      ['sistema-sem-atualizacao', 'Sistema sem atualização'],
      ['virus-executado', 'Vírus executado'],
    ];
    area.innerHTML = `
      <div class="classify-boxes">
        <div class="classify-box classify-ameaca" data-zone="ameaca">
          <div class="classify-box-head">⚠️ Ameaça</div>
          <div class="classify-placed" data-placed="ameaca"></div>
        </div>
        <div class="classify-box classify-ataque" data-zone="ataque">
          <div class="classify-box-head">💥 Ataque</div>
          <div class="classify-placed" data-placed="ataque"></div>
        </div>
        <div class="classify-box classify-vulnerabilidade" data-zone="vulnerabilidade">
          <div class="classify-box-head">🕳️ Vulnerabilidade</div>
          <div class="classify-placed" data-placed="vulnerabilidade"></div>
        </div>
      </div>
      <div class="classify-items">
        ${items.map(([id, label]) =>
          `<div class="drag-item classify-item" data-item="${id}">${label}</div>`).join('')}
      </div>
      <p class="feedback" data-progress>Classificados: 0 de 9 · 0 pontos neste desafio</p>
      <button class="btn-confirm" data-concluir type="button">Concluir</button>`;
    const progressEl = area.querySelector('[data-progress]');
    const update = (res) => {
      const points = typeof res.roundPoints === 'number' ? res.roundPoints : 0;
      progressEl.textContent =
        `Classificados: ${res.progress} de 9 · ${points} pontos neste desafio`;
    };
    const zones = [...area.querySelectorAll('[data-zone]')].map((el) => ({ el, value: el.dataset.zone }));
    const selection = { selectedItem: null };
    area.querySelectorAll('[data-item]').forEach((item) => {
      makeDraggable(item, zones, (box) => {
        if (item.dataset.placed) return;
        item.dataset.placed = box;
        act({ item: item.dataset.item, box }, (res) => {
          item.classList.add('placed', res.ok ? 'found' : 'missed');
          if (!res.ok) shake(item);
          area.querySelector(`[data-placed="${box}"]`).appendChild(item);
          update(res);
        });
      }, selection);
    });
    area.querySelector('[data-concluir]').addEventListener('click', () => {
      act('concluir', update);
    });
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
