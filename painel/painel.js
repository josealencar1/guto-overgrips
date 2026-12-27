/* Entrada, início, produtos, pedidos, entrega, histórico, pessoas e conta. */
(() => {
  'use strict';
  const { $, $$, icone, quando, estado, api, avisar, recado, perguntar, ocupado, tentar, telas, ir } = P;
  const { esc, cent, real } = Catalogo;
  const DIA = 86400e3;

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
      estado.eu = await api('conta/entrar', { email, prova: await provar(email, $('#e-senha').value), codigo });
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
    estado.eu = await api('conta/criar', { email, nome: $('#c-nome').value, codigo: $('#c-codigo').value, prova: await provar(email, senha) });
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
    estado.cat = await api('painel/catalogo').then(c => Catalogo.normalizar(c));
    $('#porta').hidden = true;
    $('#painel').hidden = false;
    $('#aba-pessoas').hidden = estado.eu.papel !== 'dev';
    await P.abrir();
    verPedidos().catch(() => {});
  }
  P.aoSair = () => mostrarPorta('entrar');

  // "Mais" só existe no celular; no computador o menu fica todo à vista
  $('#mais').addEventListener('click', e => {
    const m = $('#menu-mais');
    m.hidden = !m.hidden;
    e.currentTarget.setAttribute('aria-expanded', !m.hidden);
  });
  document.addEventListener('click', e => { if (!e.target.closest('.abas')) $('#menu-mais').hidden = true; });

  /* ---------- Início ---------- */
  let pedidos = [];
  async function verPedidos() {
    pedidos = await api('painel/pedidos');
    const n = pedidos.filter(p => p.situacao === 'novo').length;
    $('#novos').hidden = !n;
    $('#novos').textContent = n;
    document.title = (n ? `(${n}) ` : '') + 'Painel da Guto Overgrips';
  }
  // Pedido novo aparece sozinho enquanto o painel está aberto
  setInterval(async () => {
    if (!estado.eu || document.hidden) return;
    const antes = pedidos.length;
    try { await verPedidos(); } catch { return; }
    if (pedidos.length <= antes) return;
    avisar('Chegou pedido novo');
    if (P.rota === 'pedidos') desenharPedidos();
    if (P.rota === 'inicio') desenharInicio();
  }, 45000);

  function desenharInicio() {
    const { cat, eu } = estado, { site } = cat, h = new Date().getHours();
    $('#ola').textContent = `${h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'}, ${eu.nome.split(' ')[0] || 'tudo certo'}`;
    const validos = pedidos.filter(p => p.situacao !== 'cancelado'), novos = pedidos.filter(p => p.situacao === 'novo');
    const hoje = new Date().setHours(0, 0, 0, 0);
    const linha = (nome, desde) => {
      const l = validos.filter(p => p.quando >= desde), t = l.reduce((s, p) => s + p.total, 0);
      return `<tr><th scope="row">${nome}</th><td>${l.length}</td><td>${real(t)}</td><td>${l.length ? real(Math.round(t / l.length)) : '-'}</td></tr>`;
    };
    const vendidos = new Map();
    validos.filter(p => p.quando >= Date.now() - 90 * DIA).forEach(p => p.itens.forEach(i => vendidos.set(i.nome, (vendidos.get(i.nome) || 0) + i.q)));
    const top = [...vendidos].sort((a, b) => b[1] - a[1]).slice(0, 5);
    const esgotados = cat.produtos.filter(p => p.pacotes.every(k => k.esgotado)), escondidos = cat.produtos.filter(p => p.oculto);
    const nomes = l => l.slice(0, 3).map(p => p.nome).join(', ') + (l.length > 3 ? ` e mais ${l.length - 3}` : '');
    const cuidar = [
      novos.length && ['pedidos', 'receipt', `${novos.length} ${novos.length > 1 ? 'pedidos esperando' : 'pedido esperando'} resposta`, 'Confirme com o cliente e mude a situação'],
      P.rascunhos() && ['site', 'pencil-simple', 'Mudanças do site não publicadas', P.rascunhos()],
      site.pedido.pausado && ['site/pedido', 'pause', 'Os pedidos estão em pausa', 'Ninguém consegue enviar pedido agora'],
      esgotados.length && ['produtos', 'package', 'Produtos esgotados', nomes(esgotados)],
      escondidos.length && ['produtos', 'eye-slash', 'Produtos escondidos', nomes(escondidos)],
      !eu.duasEtapas && ['conta', 'lock-key', 'Ligue a verificação em duas etapas', 'Protege o painel mesmo se descobrirem sua senha']
    ].filter(Boolean);
    const lig = (k, nome, texto, on) => `<label class="cartao liga"><span><b>${nome}</b>${texto}</span><input type="checkbox" role="switch" data-liga="${k}" ${on ? 'checked' : ''}></label>`;
    $('#resumo').innerHTML = `<div class="inicio"><div>
      <h2>Para cuidar agora</h2>
      <div class="linhas">${cuidar.map(([r, i, t, d]) => `<a href="#${r}">${icone(i)}<span><b>${esc(t)}</b>${esc(d)}</span>${icone('caret-right')}</a>`).join('') || `<p class="tudo-certo">${icone('check-circle')} Tudo em dia.</p>`}</div>
      <h2>Vendas pelo site</h2>
      <table class="cartao vendas"><thead><tr><td></td><th scope="col">Pedidos</th><th scope="col">Total</th><th scope="col">Média</th></tr></thead><tbody>${linha('Hoje', hoje)}${linha('7 dias', Date.now() - 7 * DIA)}${linha('30 dias', Date.now() - 30 * DIA)}</tbody></table>
      <p class="ajuda">Conta os pedidos enviados pelo site, menos os cancelados.</p>
      ${top.length ? `<h2>Mais pedidos em 90 dias</h2><ol class="cartao ranking">${top.map(([n, q]) => `<li><span>${esc(n)}</span><b>${q}</b></li>`).join('')}</ol>` : ''}
    </div><div>
      <h2>Fazer rápido</h2>
      <div class="linhas">${[['produto/novo', 'plus', 'Adicionar produto'], ['site/abertura', 'image', 'Trocar foto e texto da abertura'], ['site/aparencia', 'palette', 'Mudar cores e letras'], ['site/ordem', 'rows', 'Reorganizar a página'], ['entrega', 'truck', 'Ajustar frete e pagamento']].map(([r, i, t]) => `<a href="#${r}">${icone(i)}<span><b>${t}</b></span>${icone('caret-right')}</a>`).join('')}</div>
      <h2>Ligar e desligar</h2>
      ${lig('pedido', 'Receber pedidos', site.pedido.pausado ? 'Em pausa: o cliente vê seu recado' : 'O cliente consegue enviar pedido', !site.pedido.pausado)}
      ${lig('aviso', 'Faixa de aviso', site.aviso.itens.length ? esc(site.aviso.itens[0].texto) : 'Escreva o primeiro aviso para usar', site.aviso.ligado && site.aviso.itens.length > 0)}
    </div></div>`;
  }
  telas.inicio = { tela: 'inicio', aba: 'inicio', async abrir() { desenharInicio(); await verPedidos(); if (P.rota === 'inicio' || !P.rota) desenharInicio(); } };
  $('#resumo').addEventListener('change', e => {
    const k = e.target.dataset.liga, { site } = estado.cat, on = e.target.checked;
    if (!k) return;
    if (k === 'aviso' && on && !site.aviso.itens.length) return ir('site/aviso');
    tentar(e.target, async () => {
      try { await P.publicar({ tipo: 'site', site: k === 'pedido' ? { pedido: { ...site.pedido, pausado: !on } } : { aviso: { ...site.aviso, ligado: on } } }); } finally { desenharInicio(); }
      avisar(k === 'pedido' ? (on ? 'Pedidos abertos' : 'Pedidos em pausa') : on ? 'Aviso no ar' : 'Aviso desligado');
    });
  });

  /* ---------- Produtos ---------- */
  const semAcento = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  function listarProdutos() {
    const { cat } = estado, busca = semAcento($('#busca-produto').value.trim());
    $('#busca-produto-campo').hidden = cat.produtos.length < 8;
    $('#lista').innerHTML = cat.site.categorias.map(s => {
      const todos = cat.produtos.filter(p => p.secao === s.id), daqui = busca ? todos.filter(p => semAcento(p.nome).includes(busca)) : todos;
      if (busca && !daqui.length) return '';
      return `<div class="sec-topo"><h2>${esc(s.nome)}</h2><a class="bt bt-linha" href="#produto/novo/${s.id}">${icone('plus')} Adicionar</a></div>` +
        (daqui.map(p => {
          const i = todos.indexOf(p), precos = p.pacotes.map(k => cent(k.preco)), menor = Math.min(...precos), fora = p.pacotes.every(k => k.esgotado);
          const selos = [p.oculto && '<span class="selo selo-alerta">Escondido</span>', fora ? '<span class="selo selo-alerta">Esgotado</span>' : p.pacotes.some(k => k.esgotado) && '<span class="selo">Parte esgotada</span>', p.selo && `<span class="selo">${esc(p.selo)}</span>`].filter(Boolean).join(' ');
          const b = (acao, rotulo, ic, off) => `<button type="button" data-acao="${acao}" data-id="${p.id}" ${off ? 'disabled' : ''}>${icone(ic)} ${rotulo}</button>`;
          return `<div class="cartao item ${p.oculto ? 'some' : ''}"><a class="item-abre" href="#produto/${p.id}"><img src="${P.foto(p.pacotes[0].foto, 480)}" alt="" loading="lazy">
            <span class="item-info"><b>${esc(p.nome)}</b><span>${precos.length > 1 ? `${precos.length} opções, a partir de ` : ''}${real(menor)}</span> ${selos}</span></a>
            <a class="icone" href="#produto/${p.id}" aria-label="Editar ${esc(p.nome)}">${icone('pencil-simple')}</a>
            <details class="acoes" name="acoes"><summary class="icone" aria-label="Mais ações: ${esc(p.nome)}">${icone('dots-three-outline')}</summary><div>
              ${b('esgotar', fora ? 'Voltar a vender' : 'Marcar como esgotado', 'package')}${b('esconder', p.oculto ? 'Mostrar no site' : 'Esconder do site', p.oculto ? 'eye' : 'eye-slash')}
              ${b('subir', 'Subir', 'arrow-up', !i)}${b('descer', 'Descer', 'arrow-down', i === todos.length - 1)}${b('copiar', 'Duplicar', 'copy')}${b('remover', 'Excluir', 'trash')}</div></details></div>`;
        }).join('') || '<p class="ajuda">Nenhum produto nesta categoria. Ela não aparece no site enquanto estiver vazia.</p>');
    }).join('') || '<p class="ajuda">Nenhum produto com esse nome.</p>';
  }
  telas.produtos = { tela: 'produtos', aba: 'produtos', abrir: listarProdutos };
  $('#busca-produto').addEventListener('input', listarProdutos);
  document.addEventListener('click', e => $$('details.acoes[open]').forEach(d => { if (!d.contains(e.target)) d.open = false; }));
  $('#lista').addEventListener('click', e => {
    const b = e.target.closest('[data-acao]');
    if (!b) return;
    const p = estado.cat.produtos.find(x => x.id === b.dataset.id), acao = b.dataset.acao;
    if (acao === 'copiar') return ir(`produto/copiar/${p.id}`);
    const mudar = async (m, aviso) => { await P.publicar(m); listarProdutos(); avisar(aviso); };
    tentar(b, async () => {
      switch (acao) {
        case 'subir': return mudar({ tipo: 'mover', id: p.id, para: -1 }, 'Ordem publicada');
        case 'descer': return mudar({ tipo: 'mover', id: p.id, para: 1 }, 'Ordem publicada');
        case 'esconder': return mudar({ tipo: 'esconder', id: p.id, oculto: !p.oculto }, p.oculto ? 'Está no site de novo' : 'Escondido do site');
        case 'esgotar': { const fora = p.pacotes.every(k => k.esgotado); return mudar({ tipo: 'esgotar', id: p.id, esgotado: !fora }, fora ? 'De volta às vendas' : 'Marcado como esgotado'); }
        case 'remover':
          if (await perguntar({ titulo: `Excluir ${p.nome}?`, texto: 'Ele sai do site agora. Se mudar de ideia, dá para voltar pelo Histórico.', sim: 'Excluir' })) return mudar({ tipo: 'remover', id: p.id }, 'Produto excluído');
      }
    });
  });

  /* ---------- Pedidos ---------- */
  const SITUACAO = { novo: 'Novo', confirmado: 'Confirmado', entregue: 'Entregue', cancelado: 'Cancelado' };
  let filtro = '';
  const nomeItem = i => `${i.q}x ${i.nome}${i.rotulo ? ` (${i.rotulo})` : ''}${i.cor ? `, cor ${i.cor.toLowerCase()}` : ''}`;
  function achados() {
    const b = semAcento($('#busca-pedido').value.trim());
    return pedidos.filter(p => (!filtro || p.situacao === filtro) && (!b || semAcento(`${p.codigo} ${p.nome} ${p.cidade}`).includes(b)));
  }
  function desenharPedidos() {
    const conta = k => pedidos.filter(p => p.situacao === k).length;
    $('#filtro-pedidos').innerHTML = `<button type="button" data-filtro="" aria-pressed="${!filtro}">Todos ${pedidos.length}</button>` + Object.entries(SITUACAO).map(([k, v]) => `<button type="button" data-filtro="${k}" aria-pressed="${filtro === k}">${v} ${conta(k)}</button>`).join('');
    $('#pedidos').innerHTML = achados().map(p => `<article class="cartao pedido-c s-${p.situacao}">
      <div class="pedido-l"><b>nº ${esc(p.codigo)}</b><time>${quando(p.quando)}</time><strong>${real(p.total)}</strong></div>
      <ul>${p.itens.map(i => `<li>${esc(nomeItem(i))}</li>`).join('')}${p.frete !== undefined ? `<li>Frete: ${p.frete ? real(p.frete) : 'grátis'}</li>` : ''}</ul>
      <p><b>${esc(p.nome) || 'Sem nome'}</b>, ${esc(p.cidade)}${p.endereco ? `. ${esc(p.endereco)}` : ''}</p><p>${p.pagamento ? `Pagamento: ${esc(p.pagamento)}. ` : ''}${p.obs ? `Obs.: ${esc(p.obs)}` : ''}</p>
      <div class="pedido-pe"><div class="opcoes" role="group" aria-label="Situação">${Object.entries(SITUACAO).map(([k, v]) => `<button type="button" data-codigo="${esc(p.codigo)}" data-situacao="${k}" aria-pressed="${p.situacao === k}">${v}</button>`).join('')}</div>
        <button class="icone" type="button" data-apagar="${esc(p.codigo)}" aria-label="Apagar pedido ${esc(p.codigo)}">${icone('trash')}</button></div></article>`).join('')
      || `<p class="cartao">${pedidos.length ? 'Nenhum pedido com esse filtro.' : 'Nenhum pedido ainda. Quando alguém pedir pelo site, aparece aqui.'}</p>`;
  }
  telas.pedidos = { tela: 'pedidos', aba: 'pedidos', async abrir() { await verPedidos(); desenharPedidos(); } };
  $('#busca-pedido').addEventListener('input', desenharPedidos);
  $('#filtro-pedidos').addEventListener('click', e => { const b = e.target.closest('[data-filtro]'); if (b) { filtro = b.dataset.filtro; desenharPedidos(); } });
  $('#pedidos').addEventListener('click', e => {
    const b = e.target.closest('[data-situacao]'), a = e.target.closest('[data-apagar]');
    if (b) tentar(b, async () => { await api('painel/pedidos', { codigo: b.dataset.codigo, situacao: b.dataset.situacao }); await verPedidos(); desenharPedidos(); });
    if (a) tentar(a, async () => {
      if (!await perguntar({ titulo: `Apagar o pedido ${a.dataset.apagar}?`, texto: 'Ele some da lista e da conta de vendas. Não dá para desfazer. Se o cliente desistiu, prefira Cancelado.', sim: 'Apagar' })) return;
      await api('painel/pedidos', { codigo: a.dataset.apagar, apagar: true });
      await verPedidos();
      desenharPedidos();
      avisar('Pedido apagado');
    });
  });
  $('#baixar').addEventListener('click', () => {
    // Texto do cliente que começa com sinal viraria fórmula na planilha: ganha um apóstrofo na frente
    const c = v => `"${String(v ?? '').replace(/^(?=[=+\-@\t\r])/, "'").replace(/"/g, '""')}"`, n = v => (v / 100).toFixed(2).replace('.', ',');
    const linhas = [['Número', 'Data', 'Situação', 'Cliente', 'Cidade', 'Endereço', 'Itens', 'Frete', 'Total', 'Pagamento', 'Observação'].map(c).join(';'),
      ...achados().map(p => [c(p.codigo), c(quando(p.quando)), c(SITUACAO[p.situacao]), c(p.nome), c(p.cidade), c(p.endereco), c(p.itens.map(nomeItem).join(' | ')), p.frete === undefined ? '' : n(p.frete), n(p.total), c(p.pagamento), c(p.obs)].join(';'))];
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + linhas.join('\r\n')], { type: 'text/csv' }));
    a.download = `pedidos-${new Date().toLocaleDateString('sv')}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  });

  /* ---------- Entrega e pagamento ---------- */
  let loja;
  const lerFrete = t => { const s = String(t).trim().replace(/[^\d.,]/g, ''); if (!s) return null; const n = Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s); return n >= 0 && n < 10000 ? cent(n) / 100 : null; };
  function mostrarEntrega() {
    const { cat } = estado;
    loja = { cidades: cat.cidades.map((nome, i) => ({ nome, frete: cat.fretes[i] === null ? '' : cat.fretes[i].toFixed(2).replace('.', ',') })), pagamentos: [...cat.pagamentos], sugestao: cat.sugestao };
    desenharEntrega();
  }
  function desenharEntrega() {
    const tirar = (q, i, n) => `<button class="icone" type="button" data-tirar="${q}" data-n="${i}" aria-label="Tirar ${esc(n || 'linha')}">${icone('trash')}</button>`;
    $('#f-loja').innerHTML = `<fieldset class="bloco"><legend>Cidades</legend><p class="ajuda">Frete vazio: combina no WhatsApp. Zero: grátis. "Outra cidade" aparece sempre no fim. Se colocar frete, confira também a resposta sobre frete em <a href="#site/perguntas">Perguntas</a>.</p>
        ${loja.cidades.map((c, i) => `<div class="linha-e"><input data-q="cidades" data-c="nome" data-n="${i}" maxlength="40" value="${esc(c.nome)}" aria-label="Cidade" placeholder="Cidade"><label class="reais">R$ <input data-q="cidades" data-c="frete" data-n="${i}" inputmode="decimal" value="${esc(c.frete)}" aria-label="Frete" placeholder="combinar"></label>${tirar('cidades', i, c.nome)}</div>`).join('')}
        <button class="bt bt-linha" type="button" data-mais="cidades">${icone('plus')} Outra cidade de entrega</button></fieldset>
      <fieldset class="bloco"><legend>Formas de pagamento</legend><p class="ajuda">A primeira já vem marcada para o cliente.</p>
        ${loja.pagamentos.map((c, i) => `<div class="linha-e"><input data-q="pagamentos" data-n="${i}" maxlength="40" value="${esc(c)}" aria-label="Forma de pagamento" placeholder="Ex.: Pix">${tirar('pagamentos', i, c)}</div>`).join('')}
        <button class="bt bt-linha" type="button" data-mais="pagamentos">${icone('plus')} Outra forma</button></fieldset>
      <fieldset class="bloco"><legend>Sugestão no pedido</legend><label class="campo" for="l-sugestao">Oferecer junto <select id="l-sugestao"><option value="">Não oferecer nada</option>${estado.cat.produtos.map(p => `<option value="${p.id}" ${p.id === loja.sugestao ? 'selected' : ''}>${esc(p.nome)}</option>`).join('')}</select><small>Aparece com um botão Adicionar quando o cliente abre o pedido.</small></label></fieldset>
      <button class="bt bt-principal" type="submit">Publicar no site</button>`;
  }
  telas.entrega = { tela: 'entrega', aba: 'entrega', abrir: mostrarEntrega };
  $('#f-loja').addEventListener('input', e => {
    const { q, c, n } = e.target.dataset;
    if (e.target.id === 'l-sugestao') loja.sugestao = e.target.value;
    else if (q) { if (c) loja[q][n][c] = e.target.value; else loja[q][n] = e.target.value; }
  });
  $('#f-loja').addEventListener('click', e => {
    const m = e.target.closest('[data-mais]'), t = e.target.closest('[data-tirar]');
    if (m) { loja[m.dataset.mais].push(m.dataset.mais === 'cidades' ? { nome: '', frete: '' } : ''); desenharEntrega(); $$(`[data-q="${m.dataset.mais}"]:not([data-c=frete])`).at(-1).focus(); }
    if (t) { loja[t.dataset.tirar].splice(+t.dataset.n, 1); desenharEntrega(); }
  });
  $('#f-loja').addEventListener('submit', e => {
    e.preventDefault();
    tentar(e.submitter, async () => {
      const cidades = loja.cidades.filter(c => c.nome.trim());
      await P.publicar({ tipo: 'loja', cidades: cidades.map(c => c.nome), fretes: cidades.map(c => lerFrete(c.frete)), pagamentos: loja.pagamentos.filter(x => x.trim()), sugestao: loja.sugestao });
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
      if (!await perguntar({ titulo: 'Voltar para esta versão?', texto: 'Produtos, preços, textos, cores e entrega ficam como estavam naquele momento.', sim: 'Voltar' })) return;
      await P.publicar({ tipo: 'restaurar', versao: +b.dataset.versao });
      await listarHistorico();
      avisar('Pronto, o site voltou para aquela versão');
    });
  });

  telas.historico = { tela: 'historico', aba: 'historico', abrir: listarHistorico };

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

  telas.pessoas = { tela: 'pessoas', aba: 'pessoas', abrir: listarPessoas };

  /* ---------- Conta ---------- */
  async function mostrarConta() {
    const sessoes = await api('conta/sessoes');
    const senha = id => `<label class="campo" for="${id}">Senha atual <input id="${id}" type="password" autocomplete="current-password" required></label>`;
    $('#conta').innerHTML = `
      <div class="cartao conta-bloco linha-p"><div><b>${esc(estado.eu.nome)}</b><span>${esc(estado.eu.email)} · ${estado.eu.papel === 'dev' ? 'Desenvolvedor' : 'Dono da loja'}</span></div><button class="bt bt-linha" type="button" id="sair">${icone('sign-out')} Sair</button></div>
      <form class="cartao conta-bloco" id="f-etapas"><h2>Verificação em duas etapas</h2>
        <p class="ajuda">${estado.eu.duasEtapas ? 'Ligada. Ao entrar em um aparelho novo, além da senha é pedido o código do aplicativo.' : 'Recomendado. Mesmo que descubram sua senha, ninguém entra sem o código do seu celular. Só é pedido ao entrar em um aparelho novo.'}</p>
        ${senha('d-atual')}<p class="recado" role="alert" hidden></p><div id="etapas-qr"></div><button class="bt ${estado.eu.duasEtapas ? 'bt-linha' : 'bt-principal'}" type="submit">${estado.eu.duasEtapas ? 'Desligar' : 'Ligar'}</button></form>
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
      conferirSenha($('#s-nova').value, $('#s-nova2').value, estado.eu.email);
      await api('conta/senha', { atual: await provar(estado.eu.email, $('#s-atual').value), nova: await provar(estado.eu.email, $('#s-nova').value) });
      await mostrarConta();
      avisar('Senha trocada. Os outros aparelhos foram desconectados.');
    });
    let ligando = false;
    formulario('#f-etapas', async () => {
      if (ligando) {
        await api('conta/duas-etapas', { acao: 'ligar', codigo: $('#d-codigo').value });
        estado.eu.duasEtapas = true;
      } else {
        const atual = await provar(estado.eu.email, $('#d-atual').value);
        if (!estado.eu.duasEtapas) {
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
        estado.eu.duasEtapas = false;
      }
      await mostrarConta();
      avisar(estado.eu.duasEtapas ? 'Duas etapas ligadas' : 'Duas etapas desligadas');
    });
    $$('[data-encerrar]').forEach(b => b.addEventListener('click', () => tentar(b, async () => { await api('conta/encerrar', { id: b.dataset.encerrar }); await mostrarConta(); })));
  }
  telas.conta = { tela: 'conta', aba: 'conta', abrir: mostrarConta };

  /* ---------- Abrir o painel ---------- */
  (async () => {
    const convite = lerConvite();
    try { estado.eu = await api('conta/eu'); } catch (e) {
      mostrarPorta(convite ? 'criar' : 'entrar');
      if (e.status !== 401) recado($('#f-entrar .recado'), e.message);
      return;
    }
    await abrirPainel();
  })().catch(e => { mostrarPorta('entrar'); recado($('#f-entrar .recado'), e.message); });
})();
