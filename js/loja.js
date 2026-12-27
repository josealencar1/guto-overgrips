(() => {
  'use strict';

  const { whatsapp, cidades, pagamentos, sugestao, produtos } = window.LOJA;
  const OUTRA = 'Outra cidade';
  const SEM_COR = 'Tanto faz';
  const MAX = 99;

  const $ = (s, raiz = document) => raiz.querySelector(s);
  const $$ = (s, raiz = document) => [...raiz.querySelectorAll(s)];
  const icone = nome => `<svg class="i" aria-hidden="true"><use href="#i-${nome}"/></svg>`;

  // Dinheiro sempre em centavos, para a soma não errar no arredondamento
  const cent = v => Math.round(v * 100);
  const real = c => 'R$\u00a0' + (c / 100).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const linkZap = texto => `https://wa.me/${whatsapp}` + (texto ? `?text=${encodeURIComponent(texto.replace(/\u00a0/g, ' '))}` : '');

  const pacotes = new Map();
  produtos.forEach(p => p.pacotes.forEach(k => pacotes.set(k.id, { ...k, cent: cent(k.preco), produto: p })));
  const nomeItem = (k, cor) => {
    const detalhe = [k.rotulo, cor && `cor: ${cor.toLowerCase()}`].filter(Boolean).join(', ');
    return k.produto.nome + (detalhe ? ` (${detalhe})` : '');
  };

  /* ---------- Memória do aparelho ---------- */
  const ler = (chave, padrao) => {
    try { return JSON.parse(localStorage.getItem('guto.' + chave)) ?? padrao; } catch { return padrao; }
  };
  const gravar = (chave, valor) => {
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

  let itens = limpar(ler('pedido', []));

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
      <fieldset class="pacotes"><legend class="so-leitor">Tamanho do pacote</legend>
        ${p.pacotes.map(k => {
          const eco = cent(base.preco) * k.unidades / base.unidades - cent(k.preco);
          return `<label><input type="radio" name="pct-${p.id}" value="${k.id}" ${k === ini ? 'checked' : ''} ${k.esgotado ? 'disabled' : ''}>
            <span><b>${k.rotulo}</b>${real(cent(k.preco))}<small>${k.esgotado ? 'Esgotado' : eco > 0 ? `Economize ${real(eco)}` : 'Para testar'}</small></span></label>`;
        }).join('')}
      </fieldset>`;
    const cores = !p.cores ? '' : `
      <fieldset class="cores"><legend>Cor preferida</legend>
        ${[SEM_COR, ...p.cores].map((c, i) => `<label><input type="radio" name="cor-${p.id}" value="${i ? c : ''}" ${i ? '' : 'checked'}><span>${c}</span></label>`).join('')}
      </fieldset>`;
    return `<article class="produto" data-produto="${p.id}" ${p.ancora ? `id="${p.ancora}"` : ''}>
      <button class="foto" type="button" data-zoom aria-label="Ampliar foto de ${p.nome}">
        <img width="960" height="960" alt="" loading="lazy" sizes="(max-width:800px) 100vw, 600px"><span class="brinde" hidden></span><span class="lupa">${icone('magnifying-glass-plus')}</span>
      </button>
      <div class="info">
        <h3>${p.nome}</h3><p class="chamada-p">${p.chamada}</p>
        <p class="texto">${p.texto}</p>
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
      img.srcset = `img/site/${k.foto}-480.webp 480w, img/site/${k.foto}-960.webp 960w`;
      img.src = `img/site/${k.foto}-960.webp`;
      img.alt = nomeItem(k);
    }
    const brinde = $('.brinde', el);
    brinde.hidden = !k.brinde;
    brinde.innerHTML = k.brinde ? `${icone('gift')} + ${k.brinde}` : '';
    $('.preco b', el).textContent = real(k.cent);
    $('.preco small', el).textContent = k.unidades > 1 ? `${real(Math.round(k.cent / k.unidades))} por unidade` : '';
    const direto = $('.direto', el);
    direto.href = linkZap(`Olá, gostaria de comprar ${k.frase} (${real(k.cent)})${cor ? `, cor: ${cor.toLowerCase()}` : ''}`);
    direto.hidden = !!k.esgotado;

    const l = achar(pacote, cor);
    trocar($('.acao', el), k.esgotado
      ? '<button class="bt" type="button" disabled>Esgotado</button>'
      : l ? contador(l, 'c') : `<button class="bt bt-principal" type="button" data-f="c-add" data-add>${icone('plus')} Adicionar</button>`);
  }

  function contador(l, lugar) {
    const nome = nomeItem(pacotes.get(l.id), l.cor);
    const d = `data-id="${l.id}" data-cor="${l.cor}"`;
    const f = `${lugar}-${l.id}-${l.cor}`;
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
      return `<li><img src="img/site/${k.foto}-480.webp" width="72" height="72" alt="">
        <div><b>${k.produto.nome}</b><small>${[k.rotulo, l.cor && `Cor: ${l.cor.toLowerCase()}`, k.brinde && '+ brinde'].filter(Boolean).join(' · ')}</small>${contador(l, 'p')}</div>
        <span>${real(k.cent * l.q)}</span></li>`;
    }).join(''));

    const troca = trocaMelhor();
    const sug = produtos.find(p => p.id === sugestao);
    const ks = sug && pacotes.get(sug.pacotes[0].id);
    const temSug = sug && itens.some(l => pacotes.get(l.id).produto === sug);
    trocar($('#dicas'),
      (troca ? `<div class="dica troca">${icone('piggy-bank')}<p>Leve ${troca.n > 1 ? `${troca.n} pacotes` : 'o pacote'} de ${troca.para.rotulo} no lugar e <b>economize ${real(troca.economia)}</b>.</p>
        <button type="button" data-troca data-f="troca">Trocar</button></div>` : '') +
      (ks && !temSug && !ks.esgotado ? `<div class="dica"><img src="img/site/${ks.foto}-480.webp" width="48" height="48" alt=""><p>Levar também um ${sug.nome.toLowerCase()}? <b>${real(ks.cent)}</b></p>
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
    `<label><input type="radio" name="${nome}" id="${nome}-${i}" value="${v}"><span>${v}</span></label>`).join('');
  $('#cidades').innerHTML = radios('cidade', [...cidades, OUTRA]);
  $('#pagamentos').innerHTML = radios('pagamento', pagamentos);

  const CAMPOS = ['nome', 'outra', 'endereco'];
  const marcar = (nome, valor) => $$(`[name="${nome}"]`, form).forEach(r => { r.checked = r.value === valor; });
  const valor = nome => (new FormData(form).get(nome) || '').toString().trim();
  const mostrarOutra = () => { $('#outra-campo').hidden = valor('cidade') !== OUTRA; };

  const salvos = ler('dados', null);
  $('#lembrar').checked = ler('lembrar', true) !== false;
  CAMPOS.forEach(c => { if (typeof salvos?.[c] === 'string') form.elements[c].value = salvos[c]; });
  marcar('cidade', salvos?.cidade);
  marcar('pagamento', pagamentos.includes(salvos?.pagamento) ? salvos.pagamento : pagamentos[0]);
  mostrarOutra();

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

  function montarMensagem() {
    const cidade = valor('cidade') === OUTRA ? valor('outra') : valor('cidade');
    const linhas = itens.map(l => {
      const k = pacotes.get(l.id);
      return `• ${l.q}x ${nomeItem(k, l.cor)}${k.brinde ? ' + brinde' : ''}: ${real(k.cent * l.q)}`;
    });
    return [
      'Olá! Montei este pedido no site:', '',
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
    const texto = montarMensagem();
    gravar('ultimo', itens);
    window.open(linkZap(texto), '_blank', 'noopener');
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
  $$('[data-secao]').forEach(s => {
    s.insertAdjacentHTML('afterbegin', produtos.filter(p => p.secao === s.dataset.secao).map(cartao).join(''));
  });
  $$('[data-wa]').forEach(a => { a.href = linkZap(a.dataset.wa); });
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
      $('#zoom-img').src = `img/site/${img.dataset.foto}-960.webp`;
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
  const alvos = links.map(a => $(a.getAttribute('href')));
  let quadro;
  function marcarMenu() {
    quadro = 0;
    const linha = innerHeight * 0.4;
    let atual = -1;
    alvos.forEach((el, i) => {
      const r = el.getBoundingClientRect();
      // Wilson e Head ficam lado a lado no computador: vale o primeiro
      if (r.top <= linha && r.bottom > 0 && (atual < 0 || r.top > alvos[atual].getBoundingClientRect().top + 1)) atual = i;
    });
    links.forEach((a, i) => i === atual ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'));
  }
  addEventListener('scroll', () => { quadro ||= requestAnimationFrame(marcarMenu); }, { passive: true });

  // Pedido aberto em duas abas continua igual nas duas
  addEventListener('storage', e => {
    if (e.key === 'guto.pedido') { itens = limpar(ler('pedido', [])); atualizar(); }
  });

  atualizar();
  marcarMenu();
  // Os cartões entram depois do HTML: refaz o salto de links como #head
  if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView();
})();
