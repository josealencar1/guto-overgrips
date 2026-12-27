(() => {
  'use strict';

  const { esc, cent, real, fotoUrl, normalizar } = window.Catalogo;
  // Dentro do painel a página recebe o catálogo em edição, sem mexer no pedido salvo do aparelho
  const PREVIA = parent !== window && new URLSearchParams(location.search).has('previa');

  let whatsapp = '5594988129311', cidades = [], pagamentos = [], sugestao = '', produtos = [];
  const OUTRA = 'Outra cidade';
  const SEM_COR = 'Tanto faz';
  const MAX = 99;

  const $ = (s, raiz = document) => raiz.querySelector(s);
  const $$ = (s, raiz = document) => [...raiz.querySelectorAll(s)];
  const icone = nome => `<svg class="i" aria-hidden="true"><use href="#i-${nome}"/></svg>`;

  const linkZap = texto => `https://wa.me/${whatsapp}` + (texto ? `?text=${encodeURIComponent(texto.replace(/\u00a0/g, ' '))}` : '');

  const pacotes = new Map();
  const nomeItem = (k, cor) => {
    const detalhe = [k.rotulo, cor && `cor: ${cor.toLowerCase()}`].filter(Boolean).join(', ');
    return k.produto.nome + (detalhe ? ` (${detalhe})` : '');
  };

  /* ---------- Memória do aparelho ---------- */
  const ler = (chave, padrao) => {
    if (PREVIA) return padrao;
    try { return JSON.parse(localStorage.getItem('guto.' + chave)) ?? padrao; } catch { return padrao; }
  };
  const gravar = (chave, valor) => {
    if (PREVIA) return;
    try {
      if (valor == null) localStorage.removeItem('guto.' + chave);
      else localStorage.setItem('guto.' + chave, JSON.stringify(valor));
    } catch { /* navegação privada: segue sem salvar */ }
  };
  // Descarta itens que saíram do catálogo ou esgotaram
  const limpar = lista => (Array.isArray(lista) ? lista : [])
    .filter(l => l && pacotes.has(l.id) && !pacotes.get(l.id).esgotado && Number.isInteger(l.q) && l.q > 0)
    .map(l => {
      const cores = pacotes.get(l.id).produto.cores || [];
      return { id: l.id, cor: cores.includes(l.cor) ? l.cor : '', q: Math.min(l.q, MAX) };
    });

  let itens = [];

  /* ---------- Pedido ---------- */
  const achar = (id, cor = '') => itens.find(l => l.id === id && l.cor === cor);
  const total = lista => lista.reduce((s, l) => s + pacotes.get(l.id).cent * l.q, 0);
  const contar = lista => lista.reduce((s, l) => s + l.q, 0);

  function somar(id, cor, n) {
    let l = achar(id, cor);
    if (!l) itens.push(l = { id, cor, q: 0 });
    l.q = Math.min(MAX, l.q + n);
    itens = itens.filter(x => x.q > 0);
    mudou();
  }

  function mudou() {
    gravar('pedido', itens);
    atualizar();
  }

  function repetir() {
    itens = limpar(ler('ultimo', []));
    mudou();
    abrirPedido();
  }

  // 3 avulsos custam mais que o pacote de 3: avisa e troca com um toque
  function trocaMelhor() {
    let melhor = null;
    for (const l of itens) {
      const k = pacotes.get(l.id);
      for (const maior of k.produto.pacotes) {
        if (maior.esgotado || maior.unidades <= k.unidades || maior.unidades % k.unidades) continue;
        const usa = maior.unidades / k.unidades;
        const n = Math.floor(l.q / usa);
        const economia = n * (usa * k.cent - cent(maior.preco));
        if (n && economia > 0 && (!melhor || economia > melhor.economia)) {
          melhor = { de: l, para: maior, n, tira: n * usa, economia };
        }
      }
    }
    return melhor;
  }

  /* ---------- Vitrine ---------- */
  const escolha = {}; // produto -> { pacote, cor }

  function cartao(p) {
    const ini = p.pacotes.find(k => k.id === p.padrao && !k.esgotado) || p.pacotes.find(k => !k.esgotado) || p.pacotes[0];
    escolha[p.id] = { pacote: ini.id, cor: '' };
    const base = p.pacotes[0];
    const opcoes = p.pacotes.length < 2 ? '' : `
      <fieldset class="pacotes${p.pacotes.length === 2 ? ' dois' : ''}"><legend class="so-leitor">Tamanho do pacote</legend>
        ${p.pacotes.map((k, i) => {
          const eco = cent(base.preco) * k.unidades / base.unidades - cent(k.preco);
          return `<label><input type="radio" name="pct-${p.id}" value="${k.id}" ${k === ini ? 'checked' : ''} ${k.esgotado ? 'disabled' : ''}>
            <span><b>${esc(k.rotulo || `${k.unidades} un.`)}</b>${real(cent(k.preco))}<small>${k.esgotado ? 'Esgotado' : eco > 0 ? `Economize ${real(eco)}` : i ? '' : 'Para testar'}</small></span></label>`;
        }).join('')}
      </fieldset>`;
    const cores = !p.cores ? '' : `
      <fieldset class="cores"><legend>Cor preferida</legend>
        ${[SEM_COR, ...p.cores].map((c, i) => `<label><input type="radio" name="cor-${p.id}" value="${i ? esc(c) : ''}" ${i ? '' : 'checked'}><span>${esc(c)}</span></label>`).join('')}
      </fieldset>`;
    return `<article class="produto" data-produto="${p.id}" ${p.ancora ? `id="${p.ancora}"` : ''}>
      <button class="foto" type="button" data-zoom aria-label="Ampliar foto de ${esc(p.nome)}">
        <img width="960" height="960" alt="" loading="lazy" sizes="(max-width:800px) 100vw, 600px"><span class="brinde" hidden></span><span class="lupa">${icone('magnifying-glass-plus')}</span>
      </button>
      <div class="info">
        <h3>${esc(p.nome)}</h3>${p.chamada ? `<p class="chamada-p">${esc(p.chamada)}</p>` : ''}
        <p class="texto">${esc(p.texto)}</p>
        ${opcoes}${cores}
        <div class="compra">
          <p class="preco"><b></b><small></small></p>
          <div class="acao"></div>
        </div>
        <a class="direto" target="_blank" rel="noopener">${icone('whatsapp-logo')} Pedir só este no WhatsApp</a>
      </div>
    </article>`;
  }

  function atualizarCartao(p) {
    const el = $(`[data-produto="${p.id}"]`);
    const { pacote, cor } = escolha[p.id];
    const k = pacotes.get(pacote);
    const img = $('.foto img', el);
    if (img.dataset.foto !== k.foto) {
      img.dataset.foto = k.foto;
      img.srcset = k.foto.startsWith('blob:') ? '' : `${fotoUrl(k.foto, 480)} 480w, ${fotoUrl(k.foto, 960)} 960w`;
      img.src = fotoUrl(k.foto, 960);
      img.alt = nomeItem(k);
    }
    const brinde = $('.brinde', el);
    brinde.hidden = !k.brinde;
    brinde.innerHTML = k.brinde ? `${icone('gift')} + ${esc(k.brinde)}` : '';
    $('.preco b', el).textContent = real(k.cent);
    $('.preco small', el).textContent = k.unidades > 1 ? `${real(Math.round(k.cent / k.unidades))} por unidade` : '';
    const direto = $('.direto', el);
    direto.href = linkZap(`Olá, gostaria de comprar ${k.frase || nomeItem(k)} (${real(k.cent)})${cor ? `, cor: ${cor.toLowerCase()}` : ''}`);
    direto.hidden = !!k.esgotado;

    const l = achar(pacote, cor);
    trocar($('.acao', el), k.esgotado
      ? '<button class="bt" type="button" disabled>Esgotado</button>'
      : l ? contador(l, 'c') : `<button class="bt bt-principal" type="button" data-f="c-add" data-add>${icone('plus')} Adicionar</button>`);
  }

  function contador(l, lugar) {
    const nome = esc(nomeItem(pacotes.get(l.id), l.cor));
    const d = `data-id="${l.id}" data-cor="${esc(l.cor)}"`;
    const f = esc(`${lugar}-${l.id}-${l.cor}`);
    return `<div class="contador" role="group" aria-label="Quantidade de ${nome}">
      <button type="button" ${d} data-n="-1" data-f="${f}-menos" aria-label="${l.q > 1 ? 'Diminuir' : 'Remover'}">${icone(l.q > 1 ? 'minus' : 'trash')}</button>
      <output>${l.q}</output>
      <button type="button" ${d} data-n="1" data-f="${f}-mais" aria-label="Aumentar" ${l.q >= MAX ? 'disabled' : ''}>${icone('plus')}</button></div>`;
  }

  // Troca o conteúdo sem perder o foco de quem navega por teclado
  function trocar(el, html) {
    if (el.dataset.html === html) return;
    const foco = el.contains(document.activeElement) && document.activeElement.dataset.f;
    el.dataset.html = html;
    el.innerHTML = html;
    if (foco) ($$('[data-f]', el).find(b => b.dataset.f === foco && !b.disabled) || $('[data-n="1"], button', el))?.focus({ preventScroll: true });
  }

  /* ---------- Tela do pedido ---------- */
  const dlg = $('#pedido');
  let enviado = false;

  function atualizar() {
    produtos.forEach(atualizarCartao);
    const n = contar(itens), t = total(itens), ultimo = limpar(ler('ultimo', []));

    $$('[data-contador]').forEach(b => { b.hidden = !n; b.textContent = n; });
    $('.abre-pedido').setAttribute('aria-label', n ? `Ver pedido: ${n} ${n > 1 ? 'itens' : 'item'}, ${real(t)}` : 'Ver pedido, vazio');
    $('#barra').hidden = !n;
    document.body.classList.toggle('com-barra', !!n);
    $('#barra-itens').textContent = n > 1 ? `${n} itens` : `${n} item`;
    $('#barra-total').textContent = real(t);

    $('#repetir').hidden = !!n || !ultimo.length;
    $('#vazio-repetir').hidden = !ultimo.length;
    $('#repetir-itens').textContent = ultimo.map(l => `${l.q}x ${nomeItem(pacotes.get(l.id), l.cor)}`).join(' + ') + ` = ${real(total(ultimo))}`;

    $('#tela-vazio').hidden = enviado || !!n;
    $('#tela-pedido').hidden = enviado || !n;
    $('#tela-enviado').hidden = !enviado;
    $('#pedido-t').textContent = enviado ? 'Pedido pronto' : 'Seu pedido';
    $('#total').textContent = real(t);

    trocar($('#itens'), itens.map(l => {
      const k = pacotes.get(l.id);
      return `<li><img src="${fotoUrl(k.foto, 480)}" width="72" height="72" alt="">
        <div><b>${esc(k.produto.nome)}</b><small>${esc([k.rotulo, l.cor && `Cor: ${l.cor.toLowerCase()}`, k.brinde && '+ brinde'].filter(Boolean).join(' · '))}</small>${contador(l, 'p')}</div>
        <span>${real(k.cent * l.q)}</span></li>`;
    }).join(''));

    const troca = trocaMelhor();
    const sug = produtos.find(p => p.id === sugestao);
    const ks = sug && pacotes.get(sug.pacotes[0].id);
    const temSug = sug && itens.some(l => pacotes.get(l.id).produto === sug);
    trocar($('#dicas'),
      (troca ? `<div class="dica troca">${icone('piggy-bank')}<p>Leve ${troca.n > 1 ? `${troca.n} pacotes` : 'o pacote'} de ${esc(troca.para.rotulo || `${troca.para.unidades} un.`)} no lugar e <b>economize ${real(troca.economia)}</b>.</p>
        <button type="button" data-troca data-f="troca">Trocar</button></div>` : '') +
      (ks && !temSug && !ks.esgotado ? `<div class="dica"><img src="${fotoUrl(ks.foto, 480)}" width="48" height="48" alt=""><p>Levar também um ${esc(sug.nome.toLowerCase())}? <b>${real(ks.cent)}</b></p>
        <button type="button" data-id="${ks.id}" data-cor="" data-n="1" data-f="sugestao">Adicionar</button></div>` : ''));
  }

  function abrirPedido() {
    fecharBalao();
    enviado = false;
    atualizar();
    if (!dlg.open) dlg.showModal();
    $('#tela-pedido .pedido-corpo').scrollTop = 0;
  }

  let relogio;
  function avisar(texto) {
    const a = $('#aviso');
    a.textContent = texto;
    a.classList.add('ver');
    clearTimeout(relogio);
    relogio = setTimeout(() => a.classList.remove('ver'), 2200);
  }

  /* ---------- Formulário ---------- */
  const form = $('#tela-pedido');
  const radios = (nome, lista) => lista.map((v, i) =>
    `<label><input type="radio" name="${nome}" id="${nome}-${i}" value="${esc(v)}"><span>${esc(v)}</span></label>`).join('');
  const CAMPOS = ['nome', 'outra', 'endereco'];
  const marcar = (nome, valor) => $$(`[name="${nome}"]`, form).forEach(r => { r.checked = r.value === valor; });
  const valor = nome => (new FormData(form).get(nome) || '').toString().trim();
  const mostrarOutra = () => { $('#outra-campo').hidden = valor('cidade') !== OUTRA; };

  const salvos = ler('dados', null);
  $('#lembrar').checked = ler('lembrar', true) !== false;
  CAMPOS.forEach(c => { if (typeof salvos?.[c] === 'string') form.elements[c].value = salvos[c]; });
  function salvarDados() {
    const lembrar = $('#lembrar').checked;
    gravar('lembrar', lembrar);
    gravar('dados', lembrar ? Object.fromEntries([...CAMPOS, 'cidade', 'pagamento'].map(c => [c, valor(c)])) : null);
  }

  function erro(campo, tem) {
    $(`#${campo}-erro`).hidden = !tem;
    $$(`[name="${campo}"]`, form).forEach(el => el.toggleAttribute('aria-invalid', tem));
  }

  form.addEventListener('input', e => {
    if ($(`#${e.target.name}-erro`)) erro(e.target.name, false);
    mostrarOutra();
    salvarDados();
  });

  // Código curto, sem letras que se confundem, para achar o pedido no painel
  const novoCodigo = () => [...crypto.getRandomValues(new Uint8Array(5))].map(b => 'ACDEFGHJKLMNPQRTUVWXY34679'[b % 26]).join('');

  // Registra na loja sem atrasar a abertura do WhatsApp. Se falhar, a mensagem basta.
  function registrar(codigo) {
    if (!embutido || PREVIA) return;
    fetch('/api/pedidos', {
      method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        codigo, itens, nome: valor('nome'), cidade: valor('cidade') === OUTRA ? valor('outra') : valor('cidade'),
        endereco: valor('endereco'), pagamento: valor('pagamento'), obs: valor('obs')
      })
    }).catch(() => {});
  }

  function montarMensagem(codigo) {
    const cidade = valor('cidade') === OUTRA ? valor('outra') : valor('cidade');
    const linhas = itens.map(l => {
      const k = pacotes.get(l.id);
      return `• ${l.q}x ${nomeItem(k, l.cor)}${k.brinde ? ' + brinde' : ''}: ${real(k.cent * l.q)}`;
    });
    return [
      embutido ? `Olá! Montei este pedido no site (nº ${codigo}):` : 'Olá! Montei este pedido no site:', '',
      ...linhas, '',
      `*Total dos produtos: ${real(total(itens))}*`, '',
      `Nome: ${valor('nome')}`,
      `Cidade: ${cidade}`,
      ...(valor('endereco') ? [`Endereço: ${valor('endereco')}`] : []),
      `Pagamento: ${valor('pagamento')}`,
      ...(valor('obs') ? [`Obs.: ${valor('obs')}`] : []), '',
      'Pode me confirmar o frete e o prazo?'
    ].join('\n').replace(/\u00a0/g, ' ');
  }

  form.addEventListener('submit', e => {
    e.preventDefault();
    if (!itens.length) return;
    const faltas = [
      ['nome', !valor('nome')],
      ['cidade', !valor('cidade')],
      ['outra', valor('cidade') === OUTRA && !valor('outra')]
    ];
    faltas.forEach(([c, tem]) => erro(c, tem));
    const falta = faltas.find(([, tem]) => tem);
    if (falta) {
      const el = $(`[name="${falta[0]}"]`, form);
      el.focus({ preventScroll: true });
      el.closest('.campo').scrollIntoView({ block: 'center' });
      return;
    }
    salvarDados();
    const codigo = novoCodigo();
    const texto = montarMensagem(codigo);
    gravar('ultimo', itens);
    window.open(linkZap(texto), '_blank', 'noopener');
    registrar(codigo);
    $('#mensagem').textContent = texto;
    $('#reabrir').href = linkZap(texto);
    $('#copiar span').textContent = 'Copiar pedido';
    enviado = true;
    atualizar();
    $('#tela-enviado').scrollTop = 0;
    $('#enviado-t').focus();
  });

  $('#copiar').addEventListener('click', async () => {
    const rotulo = $('#copiar span');
    try {
      await navigator.clipboard.writeText($('#mensagem').textContent);
      rotulo.textContent = 'Copiado';
    } catch {
      getSelection().selectAllChildren($('#mensagem'));
      rotulo.textContent = 'Texto selecionado, copie';
    }
  });
  $('#concluir').addEventListener('click', () => {
    itens = [];
    form.elements.obs.value = '';
    dlg.close();
    mudou();
    avisar('Obrigado! Já já a gente responde no WhatsApp.');
  });
  $('#voltar').addEventListener('click', () => { enviado = false; atualizar(); });

  /* ---------- Montagem e cliques ---------- */
  function aplicar(catalogo) {
    ({ whatsapp, cidades, pagamentos, sugestao, produtos } = normalizar(catalogo, PREVIA));
    produtos = produtos.filter(p => !p.oculto);
    pacotes.clear();
    produtos.forEach(p => p.pacotes.forEach(k => pacotes.set(k.id, { ...k, cent: cent(k.preco), produto: p })));

    $$('.produto').forEach(el => el.remove());
    $$('[data-secao]').forEach(s => {
      const daqui = produtos.filter(p => p.secao === s.dataset.secao);
      s.insertAdjacentHTML('afterbegin', daqui.map(cartao).join(''));
      s.classList.toggle('fecha-linha', daqui.length % 3 === 0);
    });
    $$('[data-wa]').forEach(a => { a.href = linkZap(a.dataset.wa); });
    // Some do menu o atalho de um produto que saiu do catálogo
    $$('.menu a, .atalhos a, .rodape nav a').forEach(a => { a.hidden = !$(a.getAttribute('href')); });

    const cidade = valor('cidade') || salvos?.cidade, pagamento = valor('pagamento') || salvos?.pagamento;
    $('#cidades').innerHTML = radios('cidade', [...cidades, OUTRA]);
    $('#pagamentos').innerHTML = radios('pagamento', pagamentos);
    marcar('cidade', cidade);
    marcar('pagamento', pagamentos.includes(pagamento) ? pagamento : pagamentos[0]);
    mostrarOutra();

    itens = limpar(ler('pedido', []));
    atualizar();
    marcarMenu();
  }
  $('#ano').textContent = new Date().getFullYear();

  document.addEventListener('change', e => {
    const art = e.target.closest('.produto');
    if (!art) return;
    escolha[art.dataset.produto][e.target.name.startsWith('pct-') ? 'pacote' : 'cor'] = e.target.value;
    atualizarCartao(produtos.find(p => p.id === art.dataset.produto));
  });

  const zoom = $('#zoom');
  document.addEventListener('click', e => {
    const alvo = s => e.target.closest(s);
    let b;
    if (alvo('[data-abrir-pedido]')) abrirPedido();
    else if (alvo('[data-repetir]')) repetir();
    else if ((b = alvo('[data-fechar]'))) b.closest('dialog').close();
    else if ((b = alvo('[data-add]'))) {
      const { pacote, cor } = escolha[b.closest('.produto').dataset.produto];
      somar(pacote, cor, 1);
      avisar(`${nomeItem(pacotes.get(pacote), cor)} no pedido`);
    }
    else if ((b = alvo('[data-n]'))) somar(b.dataset.id, b.dataset.cor, +b.dataset.n);
    else if (alvo('[data-troca]')) {
      const t = trocaMelhor();
      if (t) {
        t.de.q -= t.tira;
        somar(t.para.id, t.de.cor, t.n);
        avisar(`Você economizou ${real(t.economia)}`);
      }
    }
    else if ((b = alvo('[data-zoom]'))) {
      const img = $('img', b);
      $('#zoom-img').src = fotoUrl(img.dataset.foto, 960);
      $('#zoom-img').alt = img.alt;
      zoom.showModal();
    }
  });

  // Tocar fora fecha
  [dlg, zoom].forEach(d => d.addEventListener('click', e => { if (e.target === d) d.close(); }));

  /* ---------- Balão de dúvidas ---------- */
  const balao = $('#zap-balao'), zapBt = $('#zap-bt');
  const abrirBalao = abre => { balao.hidden = !abre; zapBt.setAttribute('aria-expanded', abre); };
  function fecharBalao() { abrirBalao(false); }
  zapBt.addEventListener('click', () => abrirBalao(balao.hidden));
  document.addEventListener('click', e => { if (!e.target.closest('#zap')) fecharBalao(); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !balao.hidden) { fecharBalao(); zapBt.focus(); }
  });

  /* ---------- Menu mostra onde você está ---------- */
  const links = $$('.menu a');
  let quadro;
  function marcarMenu() {
    quadro = 0;
    const linha = innerHeight * 0.4;
    let atual = -1;
    const alvos = links.map(a => $(a.getAttribute('href')));
    alvos.forEach((el, i) => {
      if (!el) return;
      const r = el.getBoundingClientRect();
      // Wilson e Head ficam lado a lado no computador: vale o primeiro
      if (r.top <= linha && r.bottom > 0 && (atual < 0 || r.top > alvos[atual].getBoundingClientRect().top + 1)) atual = i;
    });
    links.forEach((a, i) => i === atual ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'));
  }
  addEventListener('scroll', () => { quadro ||= requestAnimationFrame(marcarMenu); }, { passive: true });

  // Pedido aberto em duas abas continua igual nas duas
  addEventListener('storage', e => {
    if (!PREVIA && e.key === 'guto.pedido') { itens = limpar(ler('pedido', [])); atualizar(); }
  });

  /* ---------- Início ---------- */
  if (PREVIA) {
    addEventListener('message', e => {
      if (e.origin !== location.origin || e.source !== parent || e.data?.tipo !== 'previa') return;
      aplicar(e.data.catalogo);
      const el = $(`[data-produto="${CSS.escape(String(e.data.produto))}"]`);
      const r = el?.getBoundingClientRect();
      // Acompanha o produto em edição sempre que ele sair da tela
      if (r && (e.data.rolar || r.top > innerHeight * .6 || r.bottom < innerHeight * .4)) el.scrollIntoView({ block: r.height > innerHeight * .8 ? 'start' : 'center', behavior: 'instant' });
    });
    parent.postMessage({ tipo: 'previa-pronta' }, location.origin);
    return;
  }

  // O servidor já manda o catálogo dentro da página. Sem ele (GitHub Pages), lê o arquivo.
  const embutido = $('#dados');
  (embutido ? Promise.resolve(JSON.parse(embutido.textContent))
    : fetch('dados/produtos.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : Promise.reject(new Error(r.status))))
    .then(c => {
      aplicar(c);
      // Os cartões entram depois do HTML: refaz o salto de links como #head
      if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView();
    })
    .catch(() => { $('#falha').hidden = false; });
})();
