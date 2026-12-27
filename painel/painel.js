(() => {
  'use strict';
  const { SECOES, esc, cent, real, fotoUrl, normalizar } = Catalogo;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const icone = n => `<svg class="i" aria-hidden="true"><use href="#i-${n}"/></svg>`;
  const quando = t => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
  const RAIZ = '../';

  let eu = null, cat = null;

  /* ---------- Servidor ---------- */
  async function api(caminho, dado) {
    let r;
    try {
      r = await fetch('/api/' + caminho, dado === undefined ? {} : {
        method: 'POST',
        ...(dado instanceof FormData ? { body: dado } : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dado) })
      });
    } catch { throw new Error('Sem conexão. Confira a internet e tente de novo.'); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      if (r.status === 401 && eu) { eu = null; mostrarPorta('entrar'); }
      throw Object.assign(new Error(j.erro || 'Algo deu errado. Tente de novo.'), { status: r.status }, j);
    }
    return j;
  }

  // A senha não sai do aparelho: vai só uma prova calculada a partir dela
  async function provar(email, senha) {
    const bin = t => new TextEncoder().encode(t);
    const k = await crypto.subtle.importKey('raw', bin(senha.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
    const b = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', iterations: 600000, salt: bin(`guto-overgrips:${email.trim().toLowerCase()}`) }, k, 256);
    return btoa(String.fromCharCode(...new Uint8Array(b)));
  }
  function conferirSenha(s, s2, email) {
    if (s.length < 10) throw new Error('A senha precisa de pelo menos 10 caracteres.');
    if (new Set(s).size < 5 || /^(\d+|senha.*|password.*|qwerty.*)$/i.test(s) || s.toLowerCase().includes(email.split('@')[0].toLowerCase())) throw new Error('Essa senha é fácil de adivinhar. Tente uma frase curta.');
    if (s !== s2) throw new Error('As duas senhas estão diferentes.');
  }

  /* ---------- Pequenas peças ---------- */
  let relogio;
  function avisar(t) {
    const a = $('#aviso');
    a.textContent = t;
    a.classList.add('ver');
    clearTimeout(relogio);
    relogio = setTimeout(() => a.classList.remove('ver'), 3200);
  }
  function recado(el, t) { el.textContent = t || ''; el.hidden = !t; }
  function perguntar({ titulo, texto = '', extra = '', sim, so = false }) {
    const d = $('#caixa');
    $('#caixa-t').textContent = titulo;
    $('#caixa-p').textContent = texto;
    $('#caixa-extra').innerHTML = extra;
    $('#caixa-sim').textContent = sim;
    $('[value=nao]', d).hidden = so;
    d.returnValue = 'nao';
    d.showModal();
    return new Promise(ok => d.addEventListener('close', () => ok(d.returnValue === 'sim'), { once: true }));
  }
  async function ocupado(bt, fazer) {
    if (bt?.disabled) return;
    if (bt) bt.disabled = true;
    try { return await fazer(); } finally { if (bt) bt.disabled = false; }
  }
  // Ações soltas: o erro vira aviso
  const tentar = (bt, fazer) => ocupado(bt, fazer).catch(e => avisar(e.message));

  /* ---------- Entrar e criar conta ---------- */
  function mostrarPorta(qual) {
    $('#porta').hidden = false;
    $('#painel').hidden = true;
    $('#f-entrar').hidden = qual !== 'entrar';
    $('#f-criar').hidden = qual !== 'criar';
    $$('.porta .recado').forEach(r => recado(r));
  }
  $$('[data-porta]').forEach(b => b.addEventListener('click', () => mostrarPorta(b.dataset.porta)));

  function formulario(id, fazer) {
    const f = $(id);
    f.addEventListener('submit', e => {
      e.preventDefault();
      const aviso = $('.recado', f);
      recado(aviso);
      ocupado($('[type=submit]', f), fazer).catch(x => recado(aviso, x.message));
    });
  }
  formulario('#f-entrar', async () => {
    const email = $('#e-email').value, codigo = $('#e-codigo').value;
    try {
      eu = await api('conta/entrar', { email, prova: await provar(email, $('#e-senha').value), codigo });
    } catch (e) {
      if (e.duasEtapas) {
        const primeira = $('#e-codigo-campo').hidden;
        $('#e-codigo-campo').hidden = false;
        $('#e-codigo').focus();
        if (primeira) return;
      }
      throw e;
    }
    $('#f-entrar').reset();
    $('#e-codigo-campo').hidden = true;
    await abrirPainel();
  });
  formulario('#f-criar', async () => {
    const email = $('#c-email').value, senha = $('#c-senha').value;
    conferirSenha(senha, $('#c-senha2').value, email);
    eu = await api('conta/criar', { email, nome: $('#c-nome').value, codigo: $('#c-codigo').value, prova: await provar(email, senha) });
    $('#f-criar').reset();
    history.replaceState(null, '', location.pathname);
    await abrirPainel();
  });

  // O convite vem depois do #, que o navegador não manda para o servidor
  function lerConvite() {
    const p = new URLSearchParams(location.hash.slice(1));
    if (!p.get('convite')) return false;
    $('#c-codigo').value = p.get('convite');
    $('#c-email').value = p.get('email') || '';
    $('#c-codigo-campo').hidden = true;
    $('#c-ajuda').textContent = 'Você recebeu um convite para o painel da loja. Crie sua senha para entrar.';
    return true;
  }

  async function abrirPainel() {
    cat = await api('painel/catalogo');
    $('#porta').hidden = true;
    $('#painel').hidden = false;
    $('#aba-pessoas').hidden = eu.papel !== 'dev';
    // Voltou a entrar no meio de uma edição: continua de onde estava
    if (ed) mostrarTela('editor');
    else abrirAba('produtos');
    contarNovos();
  }

  /* ---------- Abas ---------- */
  const abas = { produtos: listarProdutos, pedidos: listarPedidos, entrega: mostrarEntrega, historico: listarHistorico, pessoas: listarPessoas, conta: mostrarConta };
  function mostrarTela(nome) {
    $$('[data-tela]').forEach(t => { t.hidden = t.dataset.tela !== nome; });
    $$('[data-aba]').forEach(b => b.dataset.aba === nome || (nome === 'editor' && b.dataset.aba === 'produtos') ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
    scrollTo({ top: 0, behavior: 'instant' });
  }
  function abrirAba(nome) { mostrarTela(nome); return tentar(null, abas[nome]); }
  $$('[data-aba]').forEach(b => b.addEventListener('click', async () => {
    if (await sairDoEditor()) abrirAba(b.dataset.aba);
  }));

  /* ---------- Lista de produtos ---------- */
  function listarProdutos() {
    $('#lista').innerHTML = Object.entries(SECOES).map(([s, nome]) => {
      const daqui = cat.produtos.filter(p => p.secao === s);
      return `<div class="sec-topo"><h2>${nome}</h2><button class="bt bt-principal" type="button" data-novo="${s}">${icone('plus')} Adicionar</button></div>` +
        (daqui.map((p, i) => {
          const precos = p.pacotes.map(k => cent(k.preco)), menor = Math.min(...precos);
          const selos = [p.oculto && '<span class="selo selo-alerta">Escondido</span>', p.pacotes.every(k => k.esgotado) ? '<span class="selo selo-alerta">Esgotado</span>' : p.pacotes.some(k => k.esgotado) && '<span class="selo">Parte esgotada</span>'].filter(Boolean).join(' ');
          const b = (acao, rotulo, ic, off) => `<button type="button" data-acao="${acao}" data-id="${p.id}" title="${rotulo}" aria-label="${rotulo}: ${esc(p.nome)}" ${off ? 'disabled' : ''}>${icone(ic)}</button>`;
          return `<div class="cartao item ${p.oculto ? 'some' : ''}"><img src="${fotoUrl(p.pacotes[0].foto, 480, RAIZ)}" alt="" loading="lazy">
            <div class="item-info"><b>${esc(p.nome)}</b><span>${precos.length > 1 ? `${precos.length} opções, a partir de ` : ''}${real(menor)}</span> ${selos}</div>
            <div class="acoes">${b('subir', 'Subir', 'caret-up', !i)}${b('descer', 'Descer', 'caret-down', i === daqui.length - 1)}${b('esconder', p.oculto ? 'Mostrar no site' : 'Esconder do site', p.oculto ? 'eye-slash' : 'eye')}${b('remover', 'Excluir', 'trash')}${b('editar', 'Editar', 'pencil-simple')}</div></div>`;
        }).join('') || '<p class="ajuda">Nenhum produto nesta seção.</p>');
    }).join('');
  }
  $('#lista').addEventListener('click', e => {
    const novo = e.target.closest('[data-novo]'), b = e.target.closest('[data-acao]');
    if (novo) return abrirEditor(null, novo.dataset.novo);
    if (!b) return;
    const p = cat.produtos.find(x => x.id === b.dataset.id);
    const mudar = async (m, aviso) => {
      cat = normalizar(await api('painel/publicar', m));
      listarProdutos();
      $(`[data-id="${m.id}"][data-acao="${b.dataset.acao}"]:not(:disabled)`)?.focus();
      avisar(aviso);
    };
    tentar(b, async () => {
      switch (b.dataset.acao) {
        case 'editar': return abrirEditor(p);
        case 'subir': return mudar({ tipo: 'mover', id: p.id, para: -1 }, 'Ordem publicada');
        case 'descer': return mudar({ tipo: 'mover', id: p.id, para: 1 }, 'Ordem publicada');
        case 'esconder': return mudar({ tipo: 'esconder', id: p.id, oculto: !p.oculto }, p.oculto ? 'Está no site de novo' : 'Escondido do site');
        case 'remover':
          if (await perguntar({ titulo: `Excluir ${p.nome}?`, texto: 'Ele sai do site agora. Se mudar de ideia, dá para voltar pelo Histórico.', sim: 'Excluir' })) return mudar({ tipo: 'remover', id: p.id }, 'Produto excluído');
      }
    });
  });

  /* ---------- Pedidos ---------- */
  const SITUACAO = { novo: 'Novo', confirmado: 'Confirmado', entregue: 'Entregue', cancelado: 'Cancelado' };
  function selarNovos(lista) {
    const n = lista.filter(p => p.situacao === 'novo').length;
    $('#novos').hidden = !n;
    $('#novos').textContent = n;
  }
  const contarNovos = () => api('painel/pedidos').then(selarNovos).catch(() => {});
  async function listarPedidos() {
    const lista = await api('painel/pedidos');
    selarNovos(lista);
    $('#pedidos').innerHTML = lista.map(p => `<article class="cartao pedido-c">
      <div class="pedido-l"><b>nº ${esc(p.codigo)}</b><time>${quando(p.quando)}</time><strong>${real(p.total)}</strong></div>
      <ul>${p.itens.map(i => `<li>${i.q}x ${esc(i.nome)}${i.rotulo ? ` (${esc(i.rotulo)})` : ''}${i.cor ? `, cor ${esc(i.cor.toLowerCase())}` : ''}</li>`).join('')}</ul>
      <p><b>${esc(p.nome) || 'Sem nome'}</b>, ${esc(p.cidade)}${p.endereco ? `. ${esc(p.endereco)}` : ''}</p><p>Pagamento: ${esc(p.pagamento)}${p.obs ? `. Obs.: ${esc(p.obs)}` : ''}</p>
      <div class="opcoes" role="group" aria-label="Situação">${Object.entries(SITUACAO).map(([k, v]) => `<button type="button" data-codigo="${esc(p.codigo)}" data-situacao="${k}" aria-pressed="${p.situacao === k}">${v}</button>`).join('')}</div></article>`).join('')
      || '<p class="cartao">Nenhum pedido ainda. Quando alguém pedir pelo site, aparece aqui.</p>';
  }
  $('#pedidos').addEventListener('click', e => {
    const b = e.target.closest('[data-situacao]');
    if (b) tentar(b, async () => { await api('painel/pedidos', { codigo: b.dataset.codigo, situacao: b.dataset.situacao }); await listarPedidos(); });
  });

  /* ---------- Entrega e pagamento ---------- */
  function mostrarEntrega() {
    $('#l-cidades').value = cat.cidades.join('\n');
    $('#l-pagamentos').value = cat.pagamentos.join('\n');
  }
  $('#f-loja').addEventListener('submit', e => {
    e.preventDefault();
    const linhas = id => $(id).value.split('\n').map(x => x.trim()).filter(Boolean);
    tentar(e.submitter, async () => {
      cat = normalizar(await api('painel/publicar', { tipo: 'loja', cidades: linhas('#l-cidades'), pagamentos: linhas('#l-pagamentos') }));
      mostrarEntrega();
      avisar('Publicado no site');
    });
  });

  /* ---------- Histórico ---------- */
  async function listarHistorico() {
    const lista = await api('painel/historico');
    $('#historico').innerHTML = lista.map((h, i) => `<div class="cartao linha-p"><div><b>${esc(h.resumo)}</b><span>${esc(h.quem)}, ${quando(h.quando)}</span></div>
      ${i ? `<button class="bt bt-linha" type="button" data-versao="${h.versao}">Voltar para esta</button>` : '<span class="selo selo-ok">No ar agora</span>'}</div>`).join('')
      || '<p class="cartao">Nada publicado pelo painel ainda.</p>';
  }
  $('#historico').addEventListener('click', e => {
    const b = e.target.closest('[data-versao]');
    if (b) tentar(b, async () => {
      if (!await perguntar({ titulo: 'Voltar para esta versão?', texto: 'Produtos, textos, preços e opções de entrega ficam como estavam naquele momento.', sim: 'Voltar' })) return;
      cat = normalizar(await api('painel/publicar', { tipo: 'restaurar', versao: +b.dataset.versao }));
      await listarHistorico();
      avisar('Pronto, o site voltou para aquela versão');
    });
  });

  /* ---------- Pessoas ---------- */
  async function listarPessoas() {
    const lista = await api('pessoas/');
    $('#pessoas').innerHTML = lista.map(p => `<div class="cartao linha-p"><div><b>${esc(p.nome || p.email)}${p.voce ? ' (você)' : ''}</b>
      <span>${p.nome ? esc(p.email) + ' · ' : ''}${p.papel === 'dev' ? 'Desenvolvedor' : 'Dono da loja'}${p.vista ? ` · último acesso ${quando(p.vista)}` : ''}</span></div>
      <span class="selo ${p.ativa ? 'selo-ok' : 'selo-alerta'}">${p.ativa ? 'Conta criada' : 'Falta criar a conta'}</span>
      ${p.voce ? '' : `<button class="bt bt-linha" type="button" data-convite="${p.id}">${p.ativa ? 'Link para nova senha' : 'Novo convite'}</button><button class="bt bt-linha" type="button" data-tirar="${p.id}" data-nome="${esc(p.nome || p.email)}">Remover</button>`}</div>`).join('');
  }
  async function mostrarConvite({ email, codigo }) {
    const link = `${location.origin}/painel/#convite=${codigo}&email=${encodeURIComponent(email)}`;
    const copiar = await perguntar({ titulo: 'Convite pronto', texto: `Mande este link só para ${email}. Ele aparece uma única vez, vale 7 dias e serve para um uso.`, extra: `<code class="copiavel">${esc(link)}</code>`, sim: 'Copiar link' });
    if (copiar) await navigator.clipboard.writeText(link).then(() => avisar('Link copiado'), () => avisar('Não deu para copiar. Gere um convite novo e selecione o texto.'));
  }
  $('#f-pessoa').addEventListener('submit', e => {
    e.preventDefault();
    tentar(e.submitter, async () => {
      const c = await api('pessoas/', { email: $('#n-email').value, papel: $('#n-papel').value });
      e.target.reset();
      await listarPessoas();
      await mostrarConvite(c);
    });
  });
  $('#pessoas').addEventListener('click', e => {
    const c = e.target.closest('[data-convite]'), t = e.target.closest('[data-tirar]');
    if (c) tentar(c, async () => mostrarConvite(await api('pessoas/convite', { id: +c.dataset.convite })));
    if (t) tentar(t, async () => {
      if (!await perguntar({ titulo: `Remover ${t.dataset.nome}?`, texto: 'A pessoa sai do painel na hora, em todos os aparelhos.', sim: 'Remover' })) return;
      await api('pessoas/remover', { id: +t.dataset.tirar });
      await listarPessoas();
      avisar('Acesso removido');
    });
  });

  /* ---------- Conta ---------- */
  async function mostrarConta() {
    const sessoes = await api('conta/sessoes');
    const senha = id => `<label class="campo" for="${id}">Senha atual <input id="${id}" type="password" autocomplete="current-password" required></label>`;
    $('#conta').innerHTML = `
      <div class="cartao conta-bloco linha-p"><div><b>${esc(eu.nome)}</b><span>${esc(eu.email)} · ${eu.papel === 'dev' ? 'Desenvolvedor' : 'Dono da loja'}</span></div><button class="bt bt-linha" type="button" id="sair">${icone('sign-out')} Sair</button></div>
      <form class="cartao conta-bloco" id="f-etapas"><h2>Verificação em duas etapas</h2>
        <p class="ajuda">${eu.duasEtapas ? 'Ligada. Ao entrar em um aparelho novo, além da senha é pedido o código do aplicativo.' : 'Recomendado. Mesmo que descubram sua senha, ninguém entra sem o código do seu celular. Só é pedido ao entrar em um aparelho novo.'}</p>
        ${senha('d-atual')}<p class="recado" role="alert" hidden></p><div id="etapas-qr"></div><button class="bt ${eu.duasEtapas ? 'bt-linha' : 'bt-principal'}" type="submit">${eu.duasEtapas ? 'Desligar' : 'Ligar'}</button></form>
      <form class="cartao conta-bloco" id="f-senha"><h2>Trocar senha</h2>${senha('s-atual')}
        <label class="campo" for="s-nova">Senha nova <input id="s-nova" type="password" autocomplete="new-password" required></label>
        <label class="campo" for="s-nova2">Repita a senha nova <input id="s-nova2" type="password" autocomplete="new-password" required></label>
        <p class="recado" role="alert" hidden></p><button class="bt bt-principal" type="submit">Trocar senha</button></form>
      <div class="cartao conta-bloco"><h2>Aparelhos conectados</h2>${sessoes.map(s => `<div class="linha-p"><div><b>${esc(s.aparelho)}</b><span>${s.esta ? 'Este aparelho' : `Usado em ${quando(s.vista)}`}</span></div>${s.esta ? '' : `<button class="bt bt-linha" type="button" data-encerrar="${esc(s.id)}">Desconectar</button>`}</div>`).join('')}</div>`;

    $('#sair').addEventListener('click', e => tentar(e.currentTarget, async () => {
      await api('conta/sair', {});
      location.reload();
    }));
    formulario('#f-senha', async () => {
      conferirSenha($('#s-nova').value, $('#s-nova2').value, eu.email);
      await api('conta/senha', { atual: await provar(eu.email, $('#s-atual').value), nova: await provar(eu.email, $('#s-nova').value) });
      await mostrarConta();
      avisar('Senha trocada. Os outros aparelhos foram desconectados.');
    });
    let ligando = false;
    formulario('#f-etapas', async () => {
      if (ligando) {
        await api('conta/duas-etapas', { acao: 'ligar', codigo: $('#d-codigo').value });
        eu.duasEtapas = true;
      } else {
        const atual = await provar(eu.email, $('#d-atual').value);
        if (!eu.duasEtapas) {
          const { segredo, link } = await api('conta/duas-etapas', { acao: 'iniciar', atual });
          ligando = true;
          $('#d-atual').closest('.campo').hidden = true;
          $('#d-atual').required = false;
          $('#etapas-qr').innerHTML = `<p>1. No Google Authenticator (ou outro parecido), leia este QR code. Se estiver no celular, <a href="${esc(link)}">toque aqui</a> ou digite a chave.</p>
            <canvas class="qr"></canvas><code class="copiavel">${esc(segredo.match(/.{4}/g).join(' '))}</code>
            <label class="campo" for="d-codigo">2. Digite o código que apareceu <input id="d-codigo" inputmode="numeric" autocomplete="one-time-code" maxlength="7" required></label>`;
          const q = qrcode(0, 'M');
          q.addData(link);
          q.make();
          const n = q.getModuleCount(), c = $('.qr'), x = c.getContext('2d');
          c.width = c.height = n + 8;
          x.fillStyle = '#fff'; x.fillRect(0, 0, n + 8, n + 8); x.fillStyle = '#000';
          for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) if (q.isDark(a, b)) x.fillRect(b + 4, a + 4, 1, 1);
          $('#d-codigo').focus();
          return;
        }
        await api('conta/duas-etapas', { acao: 'desligar', atual });
        eu.duasEtapas = false;
      }
      await mostrarConta();
      avisar(eu.duasEtapas ? 'Duas etapas ligadas' : 'Duas etapas desligadas');
    });
    $$('[data-encerrar]').forEach(b => b.addEventListener('click', () => tentar(b, async () => { await api('conta/encerrar', { id: b.dataset.encerrar }); await mostrarConta(); })));
  }

  /* ==================== Editor de produto ==================== */
  let ed = null; // { id, pacotes: [{ id, ..., foto, nova }], atual, sujo }

  // Cada opção pode ter foto própria: "foto" é a que já está no site, "nova" a que está sendo editada
  const pacoteVazio = () => ({ id: null, rotulo: '', unidades: 1, preco: '', brinde: '', esgotado: false, foto: '', nova: null });

  function abrirEditor(p, secao) {
    ed = {
      id: p?.id || null, atual: 0, sujo: false, padrao: Math.max(0, p?.pacotes.findIndex(k => k.id === p.padrao) ?? 0),
      pacotes: p ? p.pacotes.map(k => ({ ...pacoteVazio(), ...k, preco: k.preco.toFixed(2).replace('.', ',') })) : [pacoteVazio()]
    };
    // Mostra "mesma foto" quando a opção repete a primeira
    ed.pacotes.forEach((k, i) => { if (i && k.foto === ed.pacotes[0].foto) k.foto = ''; });
    $('#ed-titulo').textContent = p ? `Editar ${p.nome}` : 'Novo produto';
    $('#p-secao').innerHTML = Object.entries(SECOES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
    $('#p-secao').value = p?.secao || secao;
    $('#p-nome').value = p?.nome || '';
    $('#p-chamada').value = p?.chamada || '';
    $('#p-texto').value = p?.texto || '';
    $('#p-cores').value = (p?.cores || []).join(', ');
    $('#p-oculto').checked = !!p?.oculto;
    listarPosicoes(p ? cat.produtos.filter(x => x.secao === p.secao).indexOf(p) : -1);
    desenharPacotes();
    mostrarFoto();
    recado($('#ed-recado'));
    verParte('editar');
    mostrarTela('editor');
    // A página da prévia é o próprio site, em modo de prévia
    $('#previa').src = '/?previa';
    medirPrevia();
  }

  async function sairDoEditor() {
    if (!ed) return true;
    if (ed.sujo && !await perguntar({ titulo: 'Sair sem publicar?', texto: 'O que você mudou neste produto vai se perder.', sim: 'Sair sem publicar' })) return false;
    fecharEditor();
    return true;
  }
  function fecharEditor() {
    ed.pacotes.forEach(k => k.nova?.url && URL.revokeObjectURL(k.nova.url));
    ed = null;
    $('#previa').removeAttribute('src');
  }
  $('#ed-voltar').addEventListener('click', async () => { if (await sairDoEditor()) abrirAba('produtos'); });
  addEventListener('beforeunload', e => { if (ed?.sujo) e.preventDefault(); });

  function listarPosicoes(escolhida) {
    const s = $('#p-posicao'), outros = cat.produtos.filter(p => p.secao === $('#p-secao').value && p.id !== ed.id);
    s.innerHTML = [...outros.map((p, i) => `<option value="${i}">Antes de ${esc(p.nome)}</option>`), `<option value="${outros.length}">${outros.length ? 'Por último' : 'Primeiro da seção'}</option>`].join('');
    s.value = escolhida >= 0 && escolhida <= outros.length ? escolhida : outros.length;
  }

  function mexeu() {
    if (!ed) return; // o editor pode fechar enquanto a foto é gerada
    ed.sujo = true;
    recado($('#ed-recado'));
    atualizarPrevia();
  }
  $('#f-produto').addEventListener('submit', e => e.preventDefault());
  $('#f-produto').addEventListener('input', e => {
    const t = e.target;
    if (t.dataset.k) {
      const k = ed.pacotes[+t.dataset.i];
      k[t.dataset.k] = t.type === 'checkbox' ? t.checked : t.value;
      if (t.dataset.k === 'rotulo') {
        // "3 unidades" já preenche a quantidade
        const n = /^\s*(\d{1,3})\s*un/i.exec(t.value);
        if (n) { k.unidades = +n[1]; $(`[data-k=unidades][data-i="${t.dataset.i}"]`).value = n[1]; }
        listarFotos();
      }
    } else if (t.id === 'p-secao') { listarPosicoes(-1); marcarCorte(); }
    else if (!t.id.startsWith('p-')) return;
    mexeu();
  });

  function desenharPacotes() {
    const varios = ed.pacotes.length > 1;
    $('#ed-pacotes').innerHTML = ed.pacotes.map((k, i) => {
      const campo = (c, nome, extra, mais = '') => `<label class="campo" for="k-${c}-${i}">${nome} <input id="k-${c}-${i}" data-k="${c}" data-i="${i}" value="${esc(k[c])}" ${extra}>${mais}</label>`;
      return `<div class="pct"><div class="pct-campos">
        ${campo('rotulo', varios ? 'Nome da opção' : 'Nome da opção <i>(opcional)</i>', 'maxlength="30" placeholder="Ex.: 3 unidades"')}
        ${campo('unidades', 'Unidades', 'type="number" min="1" max="999" inputmode="numeric"')}
        ${campo('preco', 'Preço (R$)', 'inputmode="decimal" placeholder="0,00"')}</div>
        ${campo('brinde', '<span>Brinde <i>(opcional)</i></span>', 'maxlength="30" placeholder="Ex.: Brinde exclusivo"')}
        <div class="pct-pe"><label class="lembrar" for="k-esg-${i}"><input type="checkbox" id="k-esg-${i}" data-k="esgotado" data-i="${i}" ${k.esgotado ? 'checked' : ''}> Esgotado</label>
        ${varios ? `<label class="lembrar" for="k-pad-${i}"><input type="radio" name="padrao" id="k-pad-${i}" data-padrao="${i}" ${ed.padrao === i ? 'checked' : ''}> Já vem marcada</label><button class="icone" type="button" data-tirar-pacote="${i}" aria-label="Tirar esta opção">${icone('trash')}</button>` : ''}</div></div>`;
    }).join('');
    $('#mais-pacote').hidden = ed.pacotes.length >= 6;
    listarFotos();
  }
  $('#ed-pacotes').addEventListener('change', e => {
    if (e.target.dataset.padrao) { ed.padrao = +e.target.dataset.padrao; mexeu(); }
  });
  $('#ed-pacotes').addEventListener('click', e => {
    const b = e.target.closest('[data-tirar-pacote]');
    if (!b) return;
    const i = +b.dataset.tirarPacote, [fora] = ed.pacotes.splice(i, 1);
    // A capa passa para a próxima opção se ela não tiver foto própria
    if (!i && !ed.pacotes[0].foto && !ed.pacotes[0].nova) Object.assign(ed.pacotes[0], { foto: fora.foto, nova: fora.nova });
    if (ed.padrao >= i && ed.padrao) ed.padrao--;
    ed.atual = 0;
    desenharPacotes();
    mostrarFoto();
    mexeu();
  });
  $('#mais-pacote').addEventListener('click', () => {
    ed.pacotes.push(pacoteVazio());
    desenharPacotes();
    $(`#k-rotulo-${ed.pacotes.length - 1}`).focus();
    mexeu();
  });

  /* ---------- Fotos ---------- */
  const EIXOS = [['zoom', 'Zoom', .2, 4, .01], ['giro', 'Inclinação', -45, 45, .5]];
  const LUZES = [['brilho', 'Brilho'], ['contraste', 'Contraste'], ['sombras', 'Sombras'], ['claros', 'Partes claras'], ['cor', 'Cor'], ['calor', 'Temperatura'], ['nitidez', 'Nitidez', 0], ['borda', 'Escurecer bordas', 0]];
  const ESTILOS = { original: {}, clarear: { brilho: 28, sombras: 20, claros: -8 }, vivo: { contraste: 24, cor: 28, nitidez: 25, brilho: 6 }, quente: { calor: 38, brilho: 8, cor: 8 } };
  const FUNDOS = [['desfocado', 'Foto desfocada'], ['#ffffff', 'Branco'], ['#dff3fb', 'Azul claro'], ['#06222f', 'Escuro']];
  const deslizante = ([k, nome, min = -100, max = 100, passo = 1]) => `<label for="a-${k}">${nome}<output id="o-${k}"></output><input type="range" id="a-${k}" data-ajuste="${k}" min="${min}" max="${max}" step="${passo}"></label>`;
  $('#ajustes-pos').innerHTML = EIXOS.map(deslizante).join('');
  $('#ajustes-luz').innerHTML = LUZES.map(deslizante).join('');
  $('#fundos').innerHTML = FUNDOS.map(([v, n]) => `<button type="button" data-fundo="${v}">${n}</button>`).join('');

  const nova = () => ed?.pacotes[ed.atual].nova;

  function listarFotos() {
    $('#ed-fotos').innerHTML = ed.pacotes.length < 2 ? '' : ed.pacotes.map((k, i) =>
      `<button type="button" data-qual="${i}" aria-pressed="${i === ed.atual}">${esc(k.rotulo || `Opção ${i + 1}`)}${i && !k.foto && !k.nova ? ' (mesma foto)' : ''}</button>`).join('');
  }
  $('#ed-fotos').addEventListener('click', e => {
    const b = e.target.closest('[data-qual]');
    if (!b) return;
    ed.atual = +b.dataset.qual;
    listarFotos();
    mostrarFoto();
  });

  const marcarCorte = () => $('#corte').classList.toggle('largo', $('#p-secao').value === 'overgrips');
  function mostrarFoto() {
    const n = nova(), k = ed.pacotes[ed.atual];
    $('#estudio').hidden = !n;
    $('#solta').hidden = !!n;
    $('#ajustar-atual').hidden = !(k.foto || (ed.atual && ed.pacotes[0].foto));
    marcarCorte();
    if (n) desenharFoto();
  }

  let quadro = 0, comparando = false;
  function desenharFoto() {
    quadro ||= requestAnimationFrame(() => {
      quadro = 0;
      const n = nova();
      if (!n) return;
      Foto.desenhar($('#tela'), n.fonte, comparando ? { ...n.e, ...Foto.AJUSTES } : n.e);
      $$('[data-ajuste]').forEach(a => {
        const v = n.e[a.dataset.ajuste];
        a.value = v;
        $(`#o-${a.dataset.ajuste}`).textContent = a.dataset.ajuste === 'zoom' ? `${Math.round(v * 100)}%` : a.dataset.ajuste === 'giro' ? `${v}°` : v;
      });
      $$('[data-fundo]').forEach(b => b.setAttribute('aria-pressed', b.dataset.fundo === n.e.fundo));
      $('[data-foto=desfazer]').disabled = !n.antes.length;
    });
  }

  // Gera a foto final (a mesma que será publicada) para a prévia
  let espera;
  function fotoMudou() {
    desenharFoto();
    const n = nova();
    n.vez = (n.vez || 0) + 1;
    n.pronta = null;
    clearTimeout(espera);
    espera = setTimeout(() => gerar(n).then(mexeu, e => recado($('#ed-recado'), e.message)), 220);
    ed.sujo = true;
  }
  async function gerar(n) {
    while (!n.pronta) {
      const vez = n.vez, g = await Foto.exportar(n.fonte, n.e);
      if (vez !== n.vez) continue; // mexeram enquanto gerava
      if (n.url) { const velha = n.url; setTimeout(() => URL.revokeObjectURL(velha), 5000); }
      n.url = URL.createObjectURL(g[960]);
      n.pronta = g;
    }
    return n.pronta;
  }

  // Guarda o estado antes de cada gesto, para o Desfazer
  function lembrar() {
    const n = nova(), ultimo = n.antes.at(-1);
    if (!ultimo || JSON.stringify(ultimo) !== JSON.stringify(n.e)) n.antes.push({ ...n.e });
    if (n.antes.length > 60) n.antes.shift();
  }
  function ajustar(m, guardar = true) {
    const n = nova();
    if (!n) return;
    if (guardar) lembrar();
    Object.assign(n.e, m);
    n.e.zoom = Math.min(4, Math.max(.2, n.e.zoom));
    n.e.x = Math.min(1.5, Math.max(-1.5, n.e.x));
    n.e.y = Math.min(1.5, Math.max(-1.5, n.e.y));
    fotoMudou();
  }

  async function carregar(origem) {
    const k = ed.pacotes[ed.atual], daqui = ed;
    try {
      const fonte = await Foto.abrir(origem);
      if (ed !== daqui) return;
      if (k.nova?.url) URL.revokeObjectURL(k.nova.url);
      k.nova = { fonte, e: { ...Foto.PADRAO }, antes: [], url: '', pronta: null };
      recado($('#ed-recado'));
      listarFotos();
      mostrarFoto();
      if (nova()) fotoMudou();
    } catch (e) { recado($('#ed-recado'), e.message); }
  }
  $$('[data-escolher]').forEach(b => b.addEventListener('click', () => $('#arquivo').click()));
  $('#arquivo').addEventListener('change', e => { if (e.target.files[0]) carregar(e.target.files[0]); e.target.value = ''; });
  $('#ajustar-atual').addEventListener('click', e => tentar(e.currentTarget, () => carregar(fotoUrl(ed.pacotes[ed.atual].foto || ed.pacotes[0].foto, 960, RAIZ))));

  const telaEd = $('[data-tela=editor]');
  addEventListener('dragover', e => { if (ed && e.dataTransfer?.types.includes('Files')) { e.preventDefault(); telaEd.classList.add('arrastando'); } });
  addEventListener('dragleave', e => { if (!e.relatedTarget) telaEd.classList.remove('arrastando'); });
  addEventListener('drop', e => {
    telaEd.classList.remove('arrastando');
    if (!ed || !e.dataTransfer?.files.length) return;
    e.preventDefault();
    carregar(e.dataTransfer.files[0]);
  });
  addEventListener('paste', e => { const f = ed && [...(e.clipboardData?.files || [])].find(x => x.type.startsWith('image/')); if (f) carregar(f); });

  // Arrastar com um dedo, zoom com dois (ou com a roda do mouse)
  const q = $('#quadro'), dedos = new Map();
  let gesto;
  const medir = () => {
    const [a, b] = [...dedos.values()];
    return b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) } : { x: a.x, y: a.y, d: 0 };
  };
  const recomecar = () => { gesto = dedos.size ? { ...medir(), e: { ...nova().e } } : null; };
  q.addEventListener('pointerdown', e => {
    if (!nova()) return;
    if (!dedos.size) lembrar();
    q.setPointerCapture(e.pointerId);
    dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
    recomecar();
  });
  q.addEventListener('pointermove', e => {
    if (!dedos.has(e.pointerId) || !gesto) return;
    dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const m = medir(), r = q.getBoundingClientRect(), f = gesto.d && m.d ? m.d / gesto.d : 1;
    // O ponto entre os dedos fica parado enquanto o zoom muda
    const cx = (gesto.x - r.left) / r.width - .5, cy = (gesto.y - r.top) / r.height - .5;
    const zoom = Math.min(4, Math.max(.2, gesto.e.zoom * f)), k = zoom / gesto.e.zoom;
    ajustar({ zoom, x: cx + (gesto.e.x - cx) * k + (m.x - gesto.x) / r.width, y: cy + (gesto.e.y - cy) * k + (m.y - gesto.y) / r.height }, false);
  });
  ['pointerup', 'pointercancel'].forEach(t => q.addEventListener(t, e => { dedos.delete(e.pointerId); if (nova()) recomecar(); }));
  let roda = 0;
  q.addEventListener('wheel', e => {
    if (!nova()) return;
    e.preventDefault();
    const agora = Date.now(), n = nova().e, r = q.getBoundingClientRect();
    const zoom = Math.min(4, Math.max(.2, n.zoom * Math.exp(-e.deltaY * .0015))), k = zoom / n.zoom;
    const cx = (e.clientX - r.left) / r.width - .5, cy = (e.clientY - r.top) / r.height - .5;
    ajustar({ zoom, x: cx + (n.x - cx) * k, y: cy + (n.y - cy) * k }, agora - roda > 600);
    roda = agora;
  }, { passive: false });
  q.addEventListener('keydown', e => {
    const n = nova()?.e, p = e.shiftKey ? .05 : .01;
    if (!n) return;
    const m = { ArrowLeft: { x: n.x - p }, ArrowRight: { x: n.x + p }, ArrowUp: { y: n.y - p }, ArrowDown: { y: n.y + p }, '+': { zoom: n.zoom * 1.05 }, '=': { zoom: n.zoom * 1.05 }, '-': { zoom: n.zoom / 1.05 } }[e.key];
    if (m && !e.ctrlKey && !e.metaKey) { e.preventDefault(); ajustar(m, !e.repeat); }
  });
  addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && nova() && !e.target.matches('input:not([type=range]),textarea')) { e.preventDefault(); desfazer(); }
  });
  function desfazer() {
    const n = nova(), volta = n?.antes.pop();
    if (volta) { n.e = volta; fotoMudou(); }
  }

  $('#estudio').addEventListener('pointerdown', e => { if (e.target.dataset.ajuste) lembrar(); });
  $('#estudio').addEventListener('keydown', e => { if (e.target.dataset.ajuste && !e.repeat && /^(Arrow|Page|Home|End)/.test(e.key)) lembrar(); });
  $('#estudio').addEventListener('input', e => { if (e.target.dataset.ajuste) ajustar({ [e.target.dataset.ajuste]: +e.target.value }, false); });
  $('#estudio').addEventListener('dblclick', e => { const a = e.target.dataset.ajuste; if (a) ajustar({ [a]: Foto.PADRAO[a] }); });
  $('#estudio').addEventListener('click', e => {
    const b = e.target.closest('button'), n = nova();
    if (!b || !n) return;
    const { fonte } = n, prop = Math.min(fonte.width, fonte.height) / Math.max(fonte.width, fonte.height);
    if (b.dataset.fundo) ajustar({ fundo: b.dataset.fundo });
    else if (b.dataset.estilo) ajustar(b.dataset.estilo === 'auto' ? Foto.automatico(fonte, n.e) : { ...Foto.AJUSTES, ...ESTILOS[b.dataset.estilo] });
    else switch (b.dataset.foto) {
      case 'centro': return ajustar({ x: 0, y: 0 });
      case 'preencher': return ajustar({ x: 0, y: 0, zoom: 1, giro: Math.round(n.e.giro / 90) * 90 || 0 });
      case 'inteira': return ajustar({ x: 0, y: 0, zoom: prop });
      case 'espelhar': return ajustar({ espelho: !n.e.espelho });
      case 'girar': {
        // Gira os pixels, para o controle de inclinação continuar indo de -45° a 45°
        const c = document.createElement('canvas');
        c.width = fonte.height; c.height = fonte.width;
        const x = c.getContext('2d');
        x.translate(c.width, 0);
        x.rotate(Math.PI / 2);
        x.drawImage(fonte, 0, 0);
        n.fonte = c;
        n.antes = [];
        return ajustar({ x: -n.e.y, y: n.e.x }, false);
      }
      case 'desfazer': return desfazer();
    }
  });
  const comparar = v => { comparando = v; if (nova()) desenharFoto(); };
  const bc = $('#comparar');
  bc.addEventListener('pointerdown', () => comparar(true));
  ['pointerup', 'pointerleave', 'pointercancel', 'blur'].forEach(t => bc.addEventListener(t, () => comparar(false)));
  bc.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') comparar(true); });
  bc.addEventListener('keyup', () => comparar(false));
  bc.addEventListener('contextmenu', e => e.preventDefault());

  /* ---------- Prévia ---------- */
  const lerPreco = t => {
    const s = String(t).replace(/[^\d.,]/g, ''), n = Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s);
    return n > 0 && n < 100000 ? cent(n) / 100 : 0;
  };
  const lerTextos = () => ({
    secao: $('#p-secao').value, nome: $('#p-nome').value.trim(), chamada: $('#p-chamada').value.trim(), texto: $('#p-texto').value.trim(),
    cores: $('#p-cores').value.split(',').map(x => x.trim()).filter(Boolean), oculto: $('#p-oculto').checked
  });

  let semFoto;
  function fotoVazia() {
    const c = document.createElement('canvas'), x = c.getContext('2d');
    c.width = c.height = 480;
    x.fillStyle = '#d5dfe4'; x.fillRect(0, 0, 480, 480);
    x.fillStyle = '#48606b'; x.font = '600 30px Figtree,sans-serif'; x.textAlign = 'center';
    x.fillText('Falta a foto', 240, 250);
    c.toBlob(b => { semFoto = URL.createObjectURL(b); });
  }
  fotoVazia();

  let previaPronta = false, rolar = true, esperaPrevia;
  function atualizarPrevia(ja) {
    clearTimeout(esperaPrevia);
    esperaPrevia = setTimeout(() => {
      if (!ed || !previaPronta) return;
      const t = lerTextos(), id = ed.id || 'previa-novo';
      const capa = ed.pacotes[0].nova?.url || ed.pacotes[0].foto || semFoto;
      const pacotes = ed.pacotes.map((k, i) => ({ id: k.id || `previa-${i}`, rotulo: k.rotulo, unidades: +k.unidades || 1, preco: lerPreco(k.preco) || .01, brinde: k.brinde, esgotado: k.esgotado, foto: k.nova?.url || k.foto || capa }));
      const p = { ...t, id, nome: t.nome || 'Título do produto', oculto: false, pacotes, padrao: pacotes[ed.padrao]?.id, ancora: cat.produtos.find(x => x.id === id)?.ancora };
      const outros = cat.produtos.filter(x => x.id !== id), antes = outros.filter(x => x.secao === t.secao)[+$('#p-posicao').value];
      outros.splice(antes ? outros.indexOf(antes) : outros.length, 0, p);
      $('#previa').contentWindow.postMessage({ tipo: 'previa', catalogo: { ...cat, produtos: outros }, produto: id, rolar }, location.origin);
      rolar = false;
    }, ja ? 0 : 160);
  }
  addEventListener('message', e => {
    if (e.origin !== location.origin || e.source !== $('#previa').contentWindow || e.data?.tipo !== 'previa-pronta') return;
    previaPronta = rolar = true;
    atualizarPrevia(true);
  });
  $('#previa').addEventListener('load', () => { rolar = true; });
  ['#p-secao', '#p-posicao'].forEach(s => $(s).addEventListener('change', () => { rolar = true; atualizarPrevia(); }));

  let telaPrevia = 'celular';
  function medirPrevia() {
    const m = $('#moldura'), f = $('#previa'), L = telaPrevia === 'celular' ? 390 : 1280;
    if (!m.clientWidth) return;
    const s = m.clientWidth / L;
    f.style.width = `${L}px`;
    f.style.height = `${m.clientHeight / s}px`;
    f.style.transform = `scale(${s}) translateX(-50%)`;
  }
  new ResizeObserver(medirPrevia).observe($('#moldura'));
  $$('[data-tela-previa]').forEach(b => b.addEventListener('click', () => {
    telaPrevia = b.dataset.telaPrevia;
    $$('[data-tela-previa]').forEach(x => x.setAttribute('aria-pressed', x === b));
    medirPrevia();
    rolar = true;
    atualizarPrevia();
  }));
  function verParte(qual) {
    $('.ed').dataset.ver = qual;
    $$('.ed-troca button').forEach(b => b.setAttribute('aria-pressed', b.dataset.ver === qual));
    if (qual === 'previa') { rolar = true; medirPrevia(); atualizarPrevia(); }
  }
  $$('.ed-troca button').forEach(b => b.addEventListener('click', () => verParte(b.dataset.ver)));

  /* ---------- Publicar ---------- */
  function conferir(t) {
    if (!ed.pacotes[0].nova && !ed.pacotes[0].foto) return ['Escolha a foto do produto.', '[data-escolher]'];
    if (!t.nome) return ['Escreva o título do produto.', '#p-nome'];
    for (const [i, k] of ed.pacotes.entries()) {
      if (!lerPreco(k.preco)) return ['Coloque o preço.', `#k-preco-${i}`];
      if (!(Number.isInteger(+k.unidades) && +k.unidades > 0)) return ['Confira a quantidade de unidades.', `#k-unidades-${i}`];
      if (ed.pacotes.length > 1 && !k.rotulo.trim()) return ['Dê um nome para cada opção, como "3 unidades".', `#k-rotulo-${i}`];
    }
  }
  $('#publicar').addEventListener('click', e => {
    const t = lerTextos(), falta = conferir(t), aviso = $('#ed-recado'), rotulo = $('span', e.currentTarget);
    recado(aviso, falta?.[0]);
    if (falta) {
      verParte('editar');
      const el = $(falta[1]);
      el.scrollIntoView({ block: 'center' });
      return el.focus({ preventScroll: true });
    }
    ocupado(e.currentTarget, async () => {
      rotulo.textContent = 'Publicando...';
      try {
        const form = new FormData();
        let n = 0;
        const pacotes = [];
        for (const k of ed.pacotes) {
          let foto = k.foto;
          if (k.nova) {
            const g = await gerar(k.nova), ext = g.jpg ? 'jpg' : 'webp';
            form.append(`foto${n}-480`, g[480], `480.${ext}`);
            form.append(`foto${n}-960`, g[960], `960.${ext}`);
            foto = `nova:${n++}`;
          }
          pacotes.push({ id: k.id, rotulo: k.rotulo.trim(), unidades: +k.unidades, preco: lerPreco(k.preco), brinde: k.brinde.trim(), esgotado: k.esgotado, foto });
        }
        form.append('mudanca', JSON.stringify({ tipo: 'produto', id: ed.id, posicao: +$('#p-posicao').value, padrao: ed.padrao, produto: { ...t, pacotes } }));
        cat = normalizar(await api('painel/publicar', form));
        fecharEditor();
        abrirAba('produtos');
        avisar(t.oculto ? 'Salvo, mas escondido do site' : 'Publicado! Já está no site');
      } finally { rotulo.textContent = 'Publicar no site'; }
    }).catch(x => recado(aviso, x.message));
  });

  /* ---------- Início ---------- */
  (async () => {
    const convite = lerConvite();
    try { eu = await api('conta/eu'); } catch (e) {
      mostrarPorta(convite ? 'criar' : 'entrar');
      if (e.status !== 401) recado($('#f-entrar .recado'), e.message);
      return;
    }
    await abrirPainel();
  })().catch(e => { mostrarPorta('entrar'); recado($('#f-entrar .recado'), e.message); });
})();
