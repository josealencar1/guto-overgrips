(() => {
  'use strict';

  const { esc, cent, real, fotoUrl, normalizar, linkZap } = Catalogo;
  const nomeItem = (k, cor) => Catalogo.nomeItem(k.produto, k, cor);
  const icone = Icones.svg;
  // Dentro do painel a página recebe o catálogo em edição, sem mexer no pedido salvo do aparelho
  const PREVIA = parent !== window && new URLSearchParams(location.search).has('previa');

  let cat, site, whatsapp, cidades = [], fretes = [], pagamentos = [], sugestao = '', produtos = [];
  const OUTRA = 'Outra cidade';
  const MAX = 99;

  const $ = (s, raiz = document) => raiz.querySelector(s);
  const $$ = (s, raiz = document) => [...raiz.querySelectorAll(s)];
  const raiz = document.documentElement;
  $$('[data-i]').forEach(i => { i.outerHTML = icone(i.dataset.i); });
  const quieto = matchMedia('(prefers-reduced-motion:reduce)');
  const anima = () => !quieto.matches && raiz.dataset.anima === 'completa';

  const pacotes = new Map();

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
    if (n > 0) $$('[data-contador]').forEach(b => { b.classList.remove('pulo'); void b.offsetWidth; b.classList.add('pulo'); });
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

  // O preço corre até o valor novo quando troca o pacote
  function correr(el, de, para) {
    if (!anima() || de === para) return;
    const t0 = performance.now();
    const passo = t => {
      const q = Math.min(1, (t - t0) / 420), s = 1 - (1 - q) ** 4;
      if (!el.isConnected) return;
      el.textContent = real(Math.round(de + (para - de) * s));
      if (q < 1) requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
  }

  function atualizarCartao(p) {
    const el = $(`[data-produto="${p.id}"]`);
    if (!el) return;
    const { pacote, cor } = escolha[p.id];
    const k = pacotes.get(pacote);
    const img = $('.foto img:not(.troca-foto)', el);
    if (img.dataset.foto !== k.foto) {
      if (anima()) {
        const velha = img.cloneNode();
        velha.className = 'troca-foto';
        velha.alt = '';
        img.after(velha);
        velha.addEventListener('animationend', () => velha.remove());
        setTimeout(() => velha.remove(), 900);
      }
      img.dataset.foto = k.foto;
      img.srcset = k.foto.startsWith('blob:') ? '' : `${fotoUrl(k.foto, 480)} 480w, ${fotoUrl(k.foto, 960)} 960w`;
      img.src = fotoUrl(k.foto, 960);
      img.alt = nomeItem(k);
    }
    trocar($('.selos-p', el), Pagina.selos(p, k));
    const preco = $('.preco', el), de = Number($('b', preco).dataset.valor);
    trocar(preco, Pagina.preco(k));
    correr($('b', preco), de, k.cent);
    const direto = $('.direto', el);
    if (direto) {
      direto.href = linkZap(whatsapp, Pagina.frase(p, k, cor));
      direto.hidden = !!k.esgotado;
    }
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
  const feito = new WeakMap();
  function trocar(el, html) {
    if (feito.get(el) === html) return;
    const foco = el.contains(document.activeElement) && document.activeElement.dataset.f;
    feito.set(el, html);
    el.innerHTML = html;
    if (foco) ($$('[data-f]', el).find(b => b.dataset.f === foco && !b.disabled) || $('[data-n="1"], button', el))?.focus({ preventScroll: true });
  }

  // A foto do produto voa até o pedido
  function voar(foto) {
    const alvo = [$('#barra'), $('.abre-pedido')].find(e => e && !e.hidden && e.getClientRects().length && e.getBoundingClientRect().bottom > 0);
    if (!anima() || !foto || !alvo) return;
    const a = foto.getBoundingClientRect(), b = alvo.getBoundingClientRect(), v = foto.cloneNode(), t = 64;
    v.className = 'voa'; v.removeAttribute('loading'); v.alt = '';
    Object.assign(v.style, { left: '0', top: '0', width: `${t}px`, height: `${t}px`, borderRadius: '50%', aspectRatio: '1' });
    document.body.append(v);
    const x0 = a.left + a.width / 2 - t / 2, y0 = Math.max(a.top + a.height / 2, 80) - t / 2, x1 = b.left + Math.min(b.width / 2, 60) - t / 2, y1 = b.top + b.height / 2 - t / 2;
    const q = (x, y, s, r) => `translate(${x}px,${y}px) scale(${s}) rotate(${r}deg)`;
    const pontos = Array.from({ length: 13 }, (_, i) => {
      const k = i / 12, alto = Math.min(150, Math.abs(y1 - y0) * .3 + 60) * 4 * k * (1 - k);
      return { transform: q(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k - alto, 2 - 1.65 * k, 300 * k), opacity: i > 10 ? .5 : 1 };
    });
    v.animate(pontos, { duration: 620, easing: 'cubic-bezier(.4,.1,.6,1)' }).finished.finally(() => v.remove());
  }

  /* ---------- Tela do pedido ---------- */
  const dlg = $('#pedido');
  let enviado = false;
  const freteDe = cidade => { const i = cidades.indexOf(cidade); return i < 0 ? null : fretes[i]; };

  function atualizar() {
    produtos.forEach(atualizarCartao);
    const n = contar(itens), t = total(itens), ultimo = limpar(ler('ultimo', []));

    $$('[data-contador]').forEach(b => { b.hidden = !n; b.textContent = n; });
    $('.abre-pedido')?.setAttribute('aria-label', n ? `Ver pedido: ${n} ${n > 1 ? 'itens' : 'item'}, ${real(t)}` : 'Ver pedido, vazio');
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
    $('#pedido-t').textContent = enviado ? 'Pedido pronto' : site.pedido.titulo || 'Seu pedido';
    somaFrete();

    trocar($('#itens'), itens.map(l => {
      const k = pacotes.get(l.id);
      return `<li><img src="${fotoUrl(k.foto, 480)}" width="76" height="76" alt="">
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
      (ks && !temSug && !ks.esgotado ? `<div class="dica"><img src="${fotoUrl(ks.foto, 480)}" width="48" height="48" alt=""><p>Levar também: ${esc(sug.nome)}? <b>${real(ks.cent)}</b></p>
        <button type="button" data-id="${ks.id}" data-cor="" data-n="1" data-f="sugestao">Adicionar</button></div>` : ''));
  }

  function somaFrete() {
    const f = freteDe(valor('cidade')), t = total(itens);
    $('#linha-frete').hidden = f === null;
    $('#frete').textContent = f ? real(cent(f)) : 'Grátis';
    $('#total-nome').textContent = f === null ? 'Total dos produtos' : 'Total com frete';
    $('#total').textContent = real(t + (f ? cent(f) : 0));
    $('#pedido-rodape').textContent = semFrete('rodape', 'O prazo a gente confirma na conversa.', f);
  }

  // Com o frete já na tela, os textos de fábrica que prometem confirmar o frete mudam sozinhos
  function semFrete(campo, outro, f) {
    const t = site.pedido[campo];
    return f !== null && t === Site.porId.pedido.campos.find(c => c.k === campo).padrao ? outro : t;
  }

  function abrirPedido() {
    fecharBalao();
    enviado = false;
    atualizar();
    dlg.style.transform = '';
    if (!dlg.open) dlg.showModal();
    $('#tela-pedido .pedido-corpo').scrollTop = 0;
  }

  // No celular, puxar a parte de cima para baixo fecha o pedido
  const alca = $('#pedido-topo');
  let puxa = null;
  alca.addEventListener('pointerdown', e => {
    if (innerWidth > 800 || e.target.closest('button')) return;
    puxa = { y: e.clientY, t: e.timeStamp };
    alca.setPointerCapture(e.pointerId);
    dlg.style.transition = 'none';
  });
  alca.addEventListener('pointermove', e => { if (puxa) dlg.style.transform = `translateY(${Math.max(0, e.clientY - puxa.y)}px)`; });
  const soltar = e => {
    if (!puxa) return;
    const d = e.clientY - puxa.y, v = d / Math.max(1, e.timeStamp - puxa.t);
    puxa = null;
    dlg.style.transition = '';
    dlg.style.transform = '';
    if (e.type === 'pointerup' && (d > 140 || (d > 30 && v > .6))) dlg.close();
  };
  alca.addEventListener('pointerup', soltar);
  alca.addEventListener('pointercancel', soltar);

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
  const radios = (nome, lista, mais = () => '') => lista.map((v, i) =>
    `<label><input type="radio" name="${nome}" id="${nome}-${i}" value="${esc(v)}"><span>${esc(v)}${mais(v)}</span></label>`).join('');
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
    somaFrete();
    salvarDados();
  });

  // Código curto, sem letras que se confundem, para achar o pedido no painel
  const novoCodigo = () => [...crypto.getRandomValues(new Uint8Array(5))].map(b => 'ACDEFGHJKLMNPQRTUVWXY34679'[b % 26]).join('');
  const cidadeEscrita = () => valor('cidade') === OUTRA ? valor('outra') : valor('cidade');

  // Registra na loja sem atrasar a abertura do WhatsApp. Se falhar, a mensagem basta.
  function registrar(codigo) {
    if (!embutido || PREVIA) return;
    fetch('/api/pedidos', {
      method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ codigo, itens, nome: valor('nome'), cidade: cidadeEscrita(), endereco: valor('endereco'), pagamento: valor('pagamento'), obs: valor('obs') })
    }).catch(() => {});
  }

  function montarMensagem(codigo) {
    const p = site.pedido, f = freteDe(valor('cidade')), t = total(itens);
    const linhas = itens.map(l => {
      const k = pacotes.get(l.id);
      return `• ${l.q}x ${nomeItem(k, l.cor)}${k.brinde ? ' + brinde' : ''}: ${real(k.cent * l.q)}`;
    });
    return [
      `${p.saudacao}${embutido ? ` (nº ${codigo})` : ''}:`, '',
      ...linhas, '',
      ...(f === null ? [`*Total dos produtos: ${real(t)}*`] : [`Frete: ${f ? real(cent(f)) : 'grátis'}`, `*Total com frete: ${real(t + cent(f))}*`]), '',
      `Nome: ${valor('nome')}`,
      `Cidade: ${cidadeEscrita()}`,
      ...(valor('endereco') ? [`Endereço: ${valor('endereco')}`] : []),
      ...(valor('pagamento') ? [`Pagamento: ${valor('pagamento')}`] : []),
      ...(valor('obs') ? [`Obs.: ${valor('obs')}`] : []),
      ...(p.final ? ['', semFrete('final', 'Pode me confirmar o prazo?', f)] : [])
    ].join('\n').replace(/\u00a0/g, ' ');
  }

  form.addEventListener('submit', e => {
    e.preventDefault();
    if (!itens.length || site.pedido.pausado) return;
    const faltas = [
      ['nome', !valor('nome')],
      ['cidade', !valor('cidade')],
      ['outra', valor('cidade') === OUTRA && !valor('outra')],
      ['endereco', site.pedido.exigirEndereco && !valor('endereco')]
    ];
    faltas.forEach(([c, tem]) => erro(c, tem));
    const falta = faltas.find(([, tem]) => tem);
    if (falta) {
      const el = $(`[name="${falta[0]}"]`, form), campo = el.closest('.campo');
      el.focus({ preventScroll: true });
      campo.scrollIntoView({ block: 'center' });
      campo.classList.remove('treme'); void campo.offsetWidth; campo.classList.add('treme');
      return;
    }
    if (PREVIA) return avisar('Na prévia o pedido não é enviado');
    salvarDados();
    const codigo = novoCodigo();
    const texto = montarMensagem(codigo);
    gravar('ultimo', itens);
    window.open(linkZap(whatsapp, texto), '_blank', 'noopener');
    registrar(codigo);
    $('#mensagem').textContent = texto;
    $('#reabrir').href = linkZap(whatsapp, texto);
    $('#copiar span').textContent = 'Copiar pedido';
    $('#festa').innerHTML = '<i></i><i></i><i></i><i></i>';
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

  /* ---------- Montagem ---------- */
  const folha = new CSSStyleSheet();
  document.adoptedStyleSheets = [folha];
  const pronto = {};
  function regiao(sel, html) {
    if (pronto[sel] === html) return;
    pronto[sel] = html;
    $(sel).innerHTML = html;
  }

  // "desenhar" é falso quando o servidor já mandou a página pronta
  function aplicar(catalogo, desenhar) {
    cat = normalizar(catalogo, PREVIA);
    ({ whatsapp, cidades, fretes, pagamentos, sugestao, produtos, site } = cat);
    produtos = produtos.filter(p => !p.oculto);
    pacotes.clear();
    produtos.forEach(p => p.pacotes.forEach(k => pacotes.set(k.id, { ...k, cent: cent(k.preco), produto: p })));
    if (desenhar) {
      const css = Site.css(site);
      if (pronto.css !== css) folha.replaceSync(pronto.css = css);
      raiz.dataset.anima = site.aparencia.animacao;
      regiao('#regiao-topo', Pagina.topo(cat));
      regiao('#inicio', Pagina.miolo(cat, PREVIA));
      regiao('#rodape', Pagina.rodape(cat));
      regiao('#zap', Pagina.duvidas(cat));
    }
    produtos.forEach(p => {
      const antes = escolha[p.id];
      if (!desenhar || !antes || !p.pacotes.some(k => k.id === antes.pacote)) escolha[p.id] = { pacote: Pagina.inicial(p).id, cor: '' };
      // O navegador pode devolver a escolha antiga ao voltar para a página: vale o que está marcado
      const el = $(`[data-produto="${p.id}"]`), m = el && $(':checked[name^="pct-"]', el), cor = el && $(':checked[name^="cor-"]', el);
      if (m && pacotes.has(m.value)) escolha[p.id].pacote = m.value;
      if (cor) escolha[p.id].cor = cor.value;
    });

    const s = site.pedido;
    $('#enviar-t').textContent = s.enviar;
    $('#enviar').disabled = s.pausado;
    $('#pausa').hidden = !s.pausado;
    $('#pausa').textContent = s.pausadoTexto;
    $('#endereco-opcional').hidden = s.exigirEndereco;
    const cidade = valor('cidade') || salvos?.cidade, pagamento = valor('pagamento') || salvos?.pagamento;
    $('#cidades').innerHTML = radios('cidade', [...cidades, OUTRA], v => { const f = freteDe(v); return f === null ? '' : `<small>${f ? real(cent(f)) : 'grátis'}</small>`; });
    $('#pagamentos').innerHTML = radios('pagamento', pagamentos);
    marcar('cidade', cidade);
    marcar('pagamento', pagamentos.includes(pagamento) ? pagamento : pagamentos[0]);
    mostrarOutra();

    itens = limpar(ler('pedido', PREVIA ? itens : []));
    atualizar();
    ligarMovimento();
  }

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
      const art = b.closest('.produto'), { pacote, cor } = escolha[art.dataset.produto], primeiro = !itens.length;
      somar(pacote, cor, 1);
      voar($('.foto img', art));
      if (primeiro || !anima()) avisar(`${nomeItem(pacotes.get(pacote), cor)} no pedido`);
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
    else if (alvo('#zap-bt')) abrirBalao($('#zap-balao').hidden);
    if (!alvo('#zap')) fecharBalao();
  });

  // Tocar fora fecha
  [dlg, zoom].forEach(d => d.addEventListener('click', e => { if (e.target === d) d.close(); }));

  /* ---------- Balão de dúvidas ---------- */
  function abrirBalao(abre) {
    const b = $('#zap-balao');
    if (!b) return;
    b.hidden = !abre;
    $('#zap-bt').setAttribute('aria-expanded', abre);
  }
  function fecharBalao() { abrirBalao(false); }
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && $('#zap-balao')?.hidden === false) { fecharBalao(); $('#zap-bt').focus(); }
  });

  /* ---------- Movimento ---------- */
  let olho, giraAviso, links = [], quadro, ultimoY = 0, baixando = false;
  function ligarMovimento() {
    olho?.disconnect();
    clearInterval(giraAviso);
    links = $$('.menu a[href^="#"]');
    // Some do menu o atalho de algo que saiu da página
    $$('.menu a[href^="#"], .rodape nav a[href^="#"], .atalhos a[href^="#"]').forEach(a => { a.hidden = !document.getElementById(a.getAttribute('href').slice(1)); });
    const modo = quieto.matches ? 'nenhuma' : raiz.dataset.anima;
    raiz.classList.toggle('mexe', modo !== 'nenhuma' && !PREVIA);
    if (modo !== 'nenhuma' && !PREVIA) {
      olho = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('viu'); olho.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
      const irmaos = new Map();
      $$('.entra:not(.viu)').forEach(el => {
        const n = irmaos.get(el.parentNode) || 0;
        irmaos.set(el.parentNode, n + 1);
        el.style.setProperty('--n', n % 4);
        // O que já ficou para trás ou está na tela não precisa entrar de novo
        if (el.getBoundingClientRect().top < innerHeight * .9) el.classList.add('viu'); else olho.observe(el);
      });
    }
    Cabo.ligar($('.cabo'), modo === 'nenhuma');
    const avisos = $$('.faixa-aviso span');
    if (avisos.length > 1) {
      let n = 0;
      giraAviso = setInterval(() => { avisos[n].hidden = true; avisos[n = (n + 1) % avisos.length].hidden = false; }, 4500);
    }
    marcarMenu();
  }

  function marcarMenu() {
    quadro = 0;
    const linha = innerHeight * .4, y = scrollY;
    let atual = -1;
    const alvos = links.map(a => document.getElementById(a.getAttribute('href').slice(1)));
    alvos.forEach((el, i) => {
      if (!el) return;
      const r = el.getBoundingClientRect();
      // Wilson e Head ficam lado a lado no computador: vale o primeiro
      if (r.top <= linha && r.bottom > 0 && (atual < 0 || r.top > alvos[atual].getBoundingClientRect().top + 1)) atual = i;
    });
    links.forEach((a, i) => {
      if ((i === atual) === a.hasAttribute('aria-current')) return;
      a.toggleAttribute('aria-current', i === atual);
      if (i === atual) {
        a.setAttribute('aria-current', 'true');
        const m = a.parentNode;
        if (m.scrollWidth > m.clientWidth) m.scrollTo({ left: a.offsetLeft - (m.clientWidth - a.offsetWidth) / 2, behavior: 'smooth' });
      }
    });
    // No celular, descer recolhe o logo e o botão de dúvidas; subir traz de volta
    if (Math.abs(y - ultimoY) > 8) {
      const desce = y > ultimoY && y > 160, celular = innerWidth <= 800;
      $('.topo')?.classList.toggle('curto', celular && desce);
      baixando = desce;
      ultimoY = y;
    }
    // Na abertura já existe botão de WhatsApp: o flutuante só entra depois
    const some = y < 160 || (innerWidth <= 800 && baixando && y + innerHeight < raiz.scrollHeight - 200);
    $('#zap').classList.toggle('guardado', some && !PREVIA && $('#zap-balao')?.hidden !== false);
  }
  addEventListener('scroll', () => { quadro ||= requestAnimationFrame(marcarMenu); }, { passive: true });

  // Pedido aberto em duas abas continua igual nas duas
  addEventListener('storage', e => {
    if (!PREVIA && cat && e.key === 'guto.pedido') { itens = limpar(ler('pedido', [])); atualizar(); }
  });

  /* ---------- Início ---------- */
  if (PREVIA) {
    raiz.classList.add('previa');
    addEventListener('message', e => {
      if (e.origin !== location.origin || e.source !== parent || e.data?.tipo !== 'previa') return;
      const y = scrollY;
      aplicar(e.data.catalogo, true);
      if (e.data.pedido !== dlg.open) {
        if (e.data.pedido) { if (!itens.length && produtos[0]) itens = limpar([{ id: Pagina.inicial(produtos[0]).id, cor: '', q: 1 }]); abrirPedido(); } else dlg.close();
      }
      scrollTo({ top: y, behavior: 'instant' });
      const el = e.data.alvo && $(e.data.alvo);
      if (!el || e.data.pedido) return;
      const r = el.getBoundingClientRect();
      // Acompanha o que está em edição sempre que sair da tela
      if (e.data.rolar || r.top > innerHeight * .7 || r.bottom < innerHeight * .2) {
        // scrollIntoView rolaria também o painel em volta
        const folga = r.height > innerHeight * .7 ? $('.topo').offsetHeight + 8 : (innerHeight - r.height) / 2;
        scrollTo({ top: scrollY + r.top - folga, behavior: 'instant' });
      }
    });
    // Tocar num pedaço da página abre o campo dele no painel
    document.addEventListener('click', e => {
      const a = e.target.closest('a[href]'), c = e.target.closest('[data-c], [data-produto]');
      if (a) e.preventDefault();
      if (!c || e.target.closest('dialog, #zap-bt, .pacotes, .cores')) return;
      e.preventDefault(); e.stopImmediatePropagation();
      parent.postMessage({ tipo: 'editar', campo: c.dataset.c, produto: c.dataset.produto }, location.origin);
    }, true);
    parent.postMessage({ tipo: 'previa-pronta' }, location.origin);
    return;
  }

  // O servidor já manda a página pronta e o catálogo junto. Sem ele, lê o arquivo e desenha aqui.
  const embutido = $('#dados');
  (embutido ? Promise.resolve(JSON.parse(embutido.textContent))
    : fetch('dados/produtos.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : Promise.reject(new Error(r.status))))
    .then(c => {
      aplicar(c, !embutido);
      if (!embutido && location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView();
    })
    .catch(e => { console.error(e); $('#falha').hidden = false; });
})();
