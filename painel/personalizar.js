/* Personalizar o site. Os formulários nascem da lista de tópicos em js/site.js. */
(() => {
  'use strict';
  const { $, $$, icone, estado, api, avisar, perguntar, tentar, ir } = P;
  const { esc } = Catalogo;
  const { TOPICOS, porId, CATEGORIA, FONTES, TEXTOS, TEMAS, CORES, clonar } = Site;
  const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const FORA_DO_SELETOR = new Set('check-circle warning lock-key magic-wand play pause check trash plus minus x magnifying-glass-plus magnifying-glass arrow-right arrow-left arrow-up arrow-down arrow-counter-clockwise arrow-clockwise caret-up caret-down caret-right arrows-in arrows-out flip-horizontal sign-out eye eye-slash dots-three-outline list rows layout text-t cursor-click hand-grabbing download-simple stack crosshair'.split(' '));

  /* ---------- Rascunho: só o que mudou, guardado no aparelho até publicar ---------- */
  const CHAVE = 'guto.painel.rascunho';
  let rascunho = {};
  try { rascunho = JSON.parse(localStorage.getItem(CHAVE)) || {}; } catch { /* começa limpo */ }
  for (const k of Object.keys(rascunho)) if (!Object.hasOwn(porId, k)) delete rascunho[k];

  const topico = k => rascunho[k] ?? estado.cat.site[k];
  const comRascunho = () => ({ ...estado.cat.site, ...rascunho });
  const pronto = () => Site.normalizar(comRascunho());
  const nomes = () => Object.keys(rascunho).map(k => porId[k].nome);
  P.rascunhos = () => nomes().join(', ');
  function guardar() {
    const limpo = pronto();
    for (const k of Object.keys(rascunho)) if (igual(limpo[k], estado.cat.site[k]) && igual(rascunho[k], limpo[k])) delete rascunho[k];
    try { Object.keys(rascunho).length ? localStorage.setItem(CHAVE, JSON.stringify(rascunho)) : localStorage.removeItem(CHAVE); } catch { /* segue sem guardar */ }
    barra();
  }
  function barra() {
    const n = nomes();
    $('#s-pe').hidden = !n.length;
    $('#s-mudou').innerHTML = n.length ? `<b>Ainda não publicado:</b> ${esc(n.join(', '))}` : '';
  }
  // Aplica uma mudança no tópico e atualiza prévia, rascunho e barra
  function mudar(k, fazer, ir) {
    rascunho[k] ??= clonar(estado.cat.site[k]);
    const novo = fazer(rascunho[k]);
    if (novo !== undefined) rascunho[k] = novo;
    guardar();
    prev.atualizar(false, ir);
  }
  const partes = c => c.split('.');
  const ler = (k, c) => partes(c).reduce((o, p) => o?.[p], topico(k));
  const por = (k, c, v, ir) => mudar(k, o => { const p = partes(c), u = p.pop(); p.reduce((x, y) => x[y], o)[u] = v; }, ir);

  /* ---------- Desenho dos campos ---------- */
  let seq = 0;
  const COR_FAIXA = { faixa1: 'faixa1', faixa2: 'faixa2', faixa3: 'faixa3', faixa4: 'faixa4', escuro: 'escuro', principal: 'principal' };
  function campo(t, c, v, caminho) {
    const id = `s-${++seq}`, d = `data-t="${t}" data-p="${caminho}" data-tipo="${c.tipo}"`;
    const ajuda = c.ajuda ? `<small>${esc(c.ajuda)}</small>` : '', max = c.max ? `maxlength="${c.max}"` : '', dica = c.dica ? `placeholder="${esc(c.dica)}"` : '';
    const rot = `<span>${esc(c.nome)}</span>`;
    switch (c.tipo) {
      // Frase comprida ganha um campo que cresce, para aparecer inteira no celular
      case 'texto': if (c.max >= 70) return `<label class="campo" for="${id}">${rot}<textarea id="${id}" class="cresce" ${d} ${max} ${dica} rows="1">${esc(v)}</textarea>${ajuda}</label>`; return `<label class="campo" for="${id}">${rot}<input id="${id}" ${d} ${max} ${dica} value="${esc(v)}">${ajuda}</label>`;
      case 'telefone': return `<label class="campo" for="${id}">${rot}<input id="${id}" ${d} type="tel" inputmode="tel" value="${esc(/^\d+$/.test(v) ? Catalogo.telefone(v) : v)}">${ajuda}<small class="erro" hidden>Coloque o DDD e o número, como (94) 98888-7777.</small></label>`;
      case 'longo': return `<label class="campo" for="${id}">${rot}<textarea id="${id}" ${d} ${max} rows="${c.linhas || 3}">${esc(v)}</textarea>${ajuda}</label>`;
      case 'liga': return `<label class="liga" for="${id}"><span><b>${esc(c.nome)}</b>${esc(c.ajuda || '')}</span><input id="${id}" type="checkbox" role="switch" ${d} ${v ? 'checked' : ''}></label>`;
      case 'cor': return `<div class="campo cor"><label for="${id}">${esc(c.nome)}</label><input class="hex" ${d} value="${v}" maxlength="7" spellcheck="false" aria-label="Código da cor: ${esc(c.nome)}"><input id="${id}" type="color" ${d} value="${v}"></div>`;
      case 'numero': return `<label class="campo faixa-n" for="${id}">${rot}<output>${v}${c.sufixo || ''}</output><input id="${id}" type="range" ${d} data-sufixo="${c.sufixo || ''}" min="${c.min}" max="${c.max}" step="${c.passo}" value="${v}">${ajuda}</label>`;
      case 'escolha': {
        const cores = Object.keys(c.opcoes).every(o => COR_FAIXA[o]);
        return `<fieldset class="campo"><legend>${esc(c.nome)}</legend><div class="opcoes">${Object.entries(c.opcoes).map(([o, n]) =>
          `<label><input type="radio" name="${id}" value="${o}" ${d} ${String(v) === o ? 'checked' : ''}><span class="${c.k === 'titulos' || c.k === 'textos' ? `letra-${o}` : ''}">${cores ? `<i class="bolinha" data-cor="${topico('aparencia')[o]}"></i>` : ''}${esc(n)}</span></label>`).join('')}</div>${ajuda}</fieldset>`;
      }
      case 'icone': return `<div class="campo campo-icone"><span>${esc(c.nome)}</span><button class="icone" type="button" data-icone ${d} aria-label="Trocar ícone">${icone(v)}</button></div>`;
      case 'destino': {
        const grupos = Site.lugares({ ...estado.cat, site: pronto() }), fora = v.startsWith('https:') || v === 'https';
        const conhecidos = grupos.flatMap(g => g.itens.map(i => i[0]));
        return `<div class="campo"><label for="${id}">${esc(c.nome)}</label><select id="${id}" ${d}><option value="">Lugar nenhum</option>${grupos.map(g => `<optgroup label="${g.grupo}">${g.itens.map(([k, n]) => `<option value="${esc(k)}" ${v === k || (fora && k === 'https') ? 'selected' : ''}>${esc(n)}</option>`).join('')}</optgroup>`).join('')}${v && !fora && !conhecidos.includes(v) ? `<option value="${esc(v)}" selected>Algo que saiu da página</option>` : ''}</select>
          <input type="url" ${d} data-url value="${fora && v !== 'https' ? esc(v) : ''}" placeholder="https://..." aria-label="Endereço" ${fora ? '' : 'hidden'}>${ajuda}</div>`;
      }
      case 'logo': return `<div class="campo campo-foto"><span>${esc(c.nome)}</span><div class="mostra ${c.capa ? 'mostra-capa' : 'mostra-logo'}">${v ? `<img src="${P.foto(v)}" alt="">` : `<em>${esc(c.vazio || 'Sem imagem')}</em>`}</div>
        <div class="linha-bt"><button class="bt bt-linha" type="button" data-trocar="${c.capa ? 'capa' : 'logo'}" ${d}>${icone('image')} ${v ? 'Trocar' : 'Escolher'}</button>${v && c.vazio ? `<button class="bt bt-linha" type="button" data-limpar ${d}>${icone('trash')} Tirar</button>` : ''}</div>${ajuda}</div>`;
      case 'foto': return `<div class="campo campo-foto"><span>${esc(c.nome)}</span>${v.foto ? `<div class="mostra foco" data-foco ${d} tabindex="0" role="application" aria-label="Ponto principal da foto. Use as setas para mover."><img src="${P.foto(v.foto, 800)}" alt="" draggable="false"><i></i></div><small>Toque na parte mais importante da foto. Ela fica sempre à vista em qualquer tela.</small>` : '<div class="mostra"><em>Sem foto</em></div>'}
        <div class="linha-bt"><button class="bt bt-linha" type="button" data-trocar="foto" ${d}>${icone('image')} ${v.foto ? 'Trocar foto' : 'Escolher foto'}</button>${v.foto && c.opcional ? `<button class="bt bt-linha" type="button" data-limpar ${d}>${icone('trash')} Tirar</button>` : ''}</div>
        ${v.foto ? `<label class="descreve" for="${id}">O que aparece na foto<input id="${id}" data-t="${t}" data-p="${caminho}.alt" data-tipo="texto" maxlength="120" value="${esc(v.alt)}"><small>Lido em voz alta para quem não enxerga e usado pelo Google.</small></label>` : ''}</div>`;
      case 'lista': return `<div class="campo campo-lista" data-lista ${d}>${c.nome === c.bloco ? '' : `<span>${esc(c.nome)}</span>`}<ul>${v.map((x, i) => itemLista(t, c.itens, x, `${caminho}.${i}`, i, x[c.titulo] || `${c.nome} ${i + 1}`, v.length)).join('')}</ul>
        ${v.length < c.max ? `<button class="bt bt-linha" type="button" data-novo>${icone('plus')} ${esc(c.novo)}</button>` : `<small>Limite de ${c.max}.</small>`}${ajuda}</div>`;
    }
  }
  const setas = (i, total, nome) => `<button class="icone" type="button" data-sobe="${i}" aria-label="Subir ${esc(nome)}" ${i ? '' : 'disabled'}>${icone('caret-up')}</button><button class="icone" type="button" data-desce="${i}" aria-label="Descer ${esc(nome)}" ${i < total - 1 ? '' : 'disabled'}>${icone('caret-down')}</button>`;
  function itemLista(t, campos, x, caminho, i, nome, total) {
    return `<li class="item-l" data-n="${i}"><details ${abertos.has(`${t}:${caminho}`) ? 'open' : ''} data-aberto="${t}:${caminho}"><summary>${x.icone ? icone(x.icone) : ''}<b>${esc(nome)}</b>${icone('caret-down')}</summary><div>${campos.map(c => visivel(c, x) ? campo(t, c, x[c.k], `${caminho}.${c.k}`) : '').join('')}
      <div class="item-pe">${setas(i, total, nome)}<button class="icone" type="button" data-tira="${i}" aria-label="Excluir ${esc(nome)}">${icone('trash')}</button></div></div></details></li>`;
  }
  const visivel = (c, v) => !c.se || c.se[1].includes(v[c.se[0]]);
  const abertos = new Set();

  function campos(t) {
    const v = topico(t.id);
    let html = '', aberto = false;
    for (const c of t.campos) {
      if (c.bloco || !aberto) { html += `${aberto ? '</fieldset>' : ''}<fieldset class="bloco">${c.bloco ? `<legend>${esc(c.bloco)}</legend>` : ''}`; aberto = true; }
      if (visivel(c, v)) html += campo(t.id, c, v[c.k], c.k);
    }
    return html + '</fieldset>';
  }

  /* ---------- Telas especiais ---------- */
  const temas = () => `<fieldset class="bloco"><legend>Combinações prontas</legend><div class="temas">${Object.entries(TEMAS).map(([k, [nome, ...cores]]) => {
    const on = CORES.every((c, i) => topico('aparencia')[c] === cores[i]);
    return `<button type="button" data-tema="${k}" aria-pressed="${on}"><span data-cor="${cores[8]}"><i data-cor="${cores[1]}"></i><i data-cor="${cores[0]}"></i><i data-cor="${cores[3]}"></i><i data-cor="${cores[4]}"></i><i data-cor="${cores[5]}"></i></span>${nome}</button>`;
  }).join('')}</div></fieldset>`;

  function ondeEdita(k) {
    if (estado.cat.site.categorias.concat(topico('categorias')).some(c => c.id === k)) return `site/categorias/${k}`;
    return Object.hasOwn(porId, k) ? `site/${k}` : `site/livres/${k}`;
  }
  function telaOrdem() {
    const s = pronto(), fixo = (n, r) => `<li class="ordem-i fixa">${icone('lock-key')}<b>${n}</b><a class="icone" href="#site/${r}" aria-label="Editar ${n}">${icone('pencil-simple')}</a></li>`;
    return `<fieldset class="bloco"><ul class="ordem">${fixo('Abertura', 'abertura')}</ul><ul class="ordem" id="ordem">${s.ordem.map((o, i) => {
      const nome = Site.nomeBloco(s, o.id);
      return `<li class="ordem-i ${o.ver ? '' : 'some'}" data-n="${i}"><span class="alca" data-alca aria-hidden="true">${icone('rows')}</span><b>${esc(nome)}</b>${setas(i, s.ordem.length, nome)}
        <button class="icone" type="button" data-olho="${i}" aria-pressed="${!o.ver}" aria-label="${o.ver ? 'Esconder' : 'Mostrar'} ${esc(nome)}">${icone(o.ver ? 'eye' : 'eye-slash')}</button><a class="icone" href="#${ondeEdita(o.id)}" aria-label="Editar ${esc(nome)}">${icone('pencil-simple')}</a></li>`;
    }).join('')}</ul><ul class="ordem">${fixo('Rodapé', 'rodape')}</ul>
      <a class="bt bt-linha" href="#site/livres">${icone('plus')} Criar um bloco novo</a></fieldset>`;
  }
  function telaCategorias() {
    const l = topico('categorias');
    return `<fieldset class="bloco"><div class="campo-lista" data-lista data-t="categorias"><ul>${l.map((c, i) => {
      const n = estado.cat.produtos.filter(p => p.secao === c.id).length;
      return itemLista('categorias', CATEGORIA, c, String(i), i, `${c.nome || 'Sem nome'} (${n} ${n === 1 ? 'produto' : 'produtos'})`, 1);
    }).join('')}</ul>${l.length < 12 ? `<button class="bt bt-linha" type="button" data-novo>${icone('plus')} Nova categoria</button>` : ''}
      <p class="ajuda">Para mudar a posição, use <a href="#site/ordem">Ordem da página</a>. Categoria vazia não aparece no site.</p></div></fieldset>`;
  }

  function indice() {
    const s = pronto(), grupos = [...new Set(TOPICOS.map(t => t.grupo))];
    return grupos.map(g => `<h2>${g}</h2><div class="linhas">${TOPICOS.filter(t => t.grupo === g).map(t => {
      const o = s.ordem.find(x => x.id === t.id);
      const fora = (o && !o.ver) || (t.id === 'aviso' && !(s.aviso.ligado && s.aviso.itens.length)) || (t.id === 'depoimentos' && !s.depoimentos.itens.length);
      return `<a href="#site/${t.id}">${icone(t.icone)}<span><b>${t.nome}</b></span>${rascunho[t.id] ? '<em class="selo selo-alerta">Não publicado</em>' : fora ? '<em class="selo">Fora do site</em>' : ''}${icone('caret-right')}</a>`;
    }).join('')}</div>`).join('');
  }

  /* ---------- Abrir ---------- */
  let aberta = null, alvo = '';
  function desenhar() {
    const f = $('#s-form'), t = porId[aberta], y = scrollY;
    seq = 0;
    if (!t) f.innerHTML = indice();
    else if (t.especial === 'ordem') f.innerHTML = telaOrdem();
    else if (t.especial === 'categorias') f.innerHTML = telaCategorias();
    else {
      const o = t.bloco && pronto().ordem.find(x => x.id === t.id);
      f.innerHTML = (o ? `<label class="cartao liga"><span><b>Mostrar no site</b>${o.ver ? 'Esta parte está na página' : 'Esta parte está escondida'}</span><input type="checkbox" role="switch" data-mostrar="${t.id}" ${o.ver ? 'checked' : ''}></label>` : '') + (t.id === 'aparencia' ? temas() : '') + campos(t);
    }
    P.pintar(f);
    $$('[data-foco]', f).forEach(marcarFoco);
    if (aberta === 'ordem') P.arrastavel($('#ordem'), ns => { const l = pronto().ordem; mudar('ordem', () => ns.map(n => l[n])); desenhar(); });
    scrollTo({ top: y, behavior: 'instant' });
    barra();
  }
  P.telas.site = { tela: 'site', aba: 'site', abrir(k, item) {
    const t = Object.hasOwn(porId, k || '') ? porId[k] : null;
    aberta = t?.id || null;
    alvo = t?.alvo || '';
    if (item) {
      const lista = k === 'livres' ? topico('livres').itens : topico('categorias'), i = lista.findIndex(x => x.id === item);
      if (i >= 0) { abertos.add(k === 'livres' ? `livres:itens.${i}` : `categorias:${i}`); alvo = `#${item}`; }
    }
    $('#s-volta').hidden = !t;
    $('#s-titulo').textContent = t ? t.nome : 'Personalizar o site';
    $('#s-ajuda').textContent = t ? t.ajuda || '' : 'Toque num assunto ou direto na prévia, na parte que quer mudar. Nada vai para o ar antes de você publicar.';
    desenhar();
    verParte('editar');
    prev.abrir();
    if (item) $(`[data-aberto="${k === 'livres' ? 'livres:itens.' : 'categorias:'}${(k === 'livres' ? topico('livres').itens : topico('categorias')).findIndex(x => x.id === item)}"]`)?.scrollIntoView({ block: 'center' });
  } };

  const prev = P.previa($('#s-previa'), () => estado.cat && { catalogo: { ...estado.cat, site: comRascunho() }, alvo: alvo === 'pedido' ? '' : alvo, pedido: alvo === 'pedido' }, async ({ campo: c, produto }) => {
    // Tocaram num pedaço da página: abre o campo dele
    if (P.rota.split('/')[0] !== 'site') return;
    if (!c) return ir(`produto/${produto}`);
    const [k, ...resto] = c.split('.'), r = ['categorias', 'livres'].includes(k) ? `site/${k}/${resto[0]}` : `site/${k}`;
    if (P.rota !== r) { history.pushState(null, '', '#' + r); await P.abrir(); } else verParte('editar');
    const el = resto.length && !['categorias', 'livres'].includes(k) && $(`#s-form [data-p="${resto.join('.')}"]`);
    if (!el) return;
    el.scrollIntoView({ block: 'center' });
    (el.matches('input,textarea,select,button') ? el : $('input,textarea,button', el) || el).focus({ preventScroll: true });
    el.closest('.campo')?.animate([{ outline: '3px solid #00a0d8', outlineOffset: '6px' }, { outline: '3px solid transparent', outlineOffset: '6px' }], 1400);
  });
  const verParte = P.trocaParte($('[data-tela=site]'), prev);

  /* ---------- Reações ---------- */
  const form = $('#s-form');
  form.addEventListener('submit', e => e.preventDefault());
  form.addEventListener('toggle', e => { const d = e.target.dataset?.aberto; if (d) abertos[e.target.open ? 'add' : 'delete'](d); }, true);

  form.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('.cresce')) e.preventDefault(); });
  form.addEventListener('input', e => {
    const el = e.target, { t, p, tipo } = el.dataset;
    if (el.dataset.mostrar) {
      const l = pronto().ordem;
      l.find(o => o.id === el.dataset.mostrar).ver = el.checked;
      mudar('ordem', () => l, true);
      return desenhar();
    }
    if (!p) return;
    let v = el.type === 'checkbox' ? el.checked : el.value;
    if (tipo === 'numero') { v = +v; el.closest('.campo').querySelector('output').textContent = v + el.dataset.sufixo; }
    if (tipo === 'cor') {
      if (!v.startsWith('#')) v = '#' + v;
      if (!/^#[0-9a-f]{6}$/i.test(v)) return;
      $$('input', el.closest('.campo')).forEach(x => { if (x !== el) x.value = v; });
    }
    if (tipo === 'telefone') $('.erro', el.closest('.campo')).hidden = telefoneOk(v);
    if (tipo === 'destino') {
      const url = $('[data-url]', el.closest('.campo'));
      if (el !== url) { url.hidden = v !== 'https'; if (v === 'https') { url.focus(); v = url.value; } }
      if (el === url || v) v = destinoCerto(v);
    }
    por(t, p, v);
    if (['liga', 'escolha'].includes(tipo) || el.dataset.tema) desenhar();
    // O nome do item acompanha o que está sendo escrito
    const item = el.closest('.item-l'), lista = el.closest('[data-lista]');
    if (item && lista && lista.dataset.p && tipo === 'texto') {
      const def = porId[t].campos.find(c => c.k === lista.dataset.p);
      if (p.endsWith('.' + def?.titulo)) $('summary b', item).textContent = v || def.nome;
    }
  });
  const destinoCerto = v => { v = v.trim(); if (!v || v.startsWith('#') || ['wa', 'ig'].includes(v)) return v; if (!/^https?:/i.test(v)) v = 'https://' + v; return Site.valor({ tipo: 'destino', padrao: '' }, v.replace(/^http:/i, 'https:')); };
  const telefoneOk = v => /^(\d{10,11}|55\d{10,11})$/.test(String(v).replace(/\D/g, ''));

  // Lista: subir, descer, tirar e acrescentar
  function daLista(el) {
    const l = el.closest('[data-lista]');
    return { t: l.dataset.t, p: l.dataset.p, lista: clonar(l.dataset.p ? ler(l.dataset.t, l.dataset.p) : topico(l.dataset.t)) };
  }
  const gravarLista = ({ t, p, lista }) => { p ? por(t, p, lista) : mudar(t, () => lista); desenhar(); };
  form.addEventListener('click', async e => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    const d = b.dataset;
    if (d.tema) {
      const [, ...cores] = TEMAS[d.tema];
      mudar('aparencia', o => { CORES.forEach((c, i) => { o[c] = cores[i]; }); });
      return desenhar();
    }
    if (d.olho || (b.closest('#ordem') && (d.sobe || d.desce))) {
      const l = pronto().ordem, i = +(d.olho ?? d.sobe ?? d.desce);
      if (d.olho) l[i].ver = !l[i].ver; else { const j = d.sobe ? i - 1 : i + 1; [l[i], l[j]] = [l[j], l[i]]; }
      alvo = `#${l[d.olho ? i : d.sobe ? i - 1 : i + 1].id}`;
      mudar('ordem', () => l, true);
      desenhar();
      const n = d.olho ? i : d.sobe ? i - 1 : i + 1;
      return ($(`#ordem [data-n="${n}"] [data-${d.olho ? 'olho' : d.sobe ? 'sobe' : 'desce'}]:not(:disabled)`) || $(`#ordem [data-n="${n}"] button:not(:disabled)`))?.focus();
    }
    if (d.sobe || d.desce) {
      const x = daLista(b), i = +(d.sobe ?? d.desce), j = d.sobe ? i - 1 : i + 1, base = `${x.t}:${x.p ? x.p + '.' : ''}`;
      [x.lista[i], x.lista[j]] = [x.lista[j], x.lista[i]];
      const [a, c] = [abertos.has(base + i), abertos.has(base + j)];
      abertos[c ? 'add' : 'delete'](base + i); abertos[a ? 'add' : 'delete'](base + j);
      return gravarLista(x);
    }
    if (d.tira) {
      const x = daLista(b), i = +d.tira, it = x.lista[i];
      if (x.t === 'categorias') {
        const n = estado.cat.produtos.filter(p => p.secao === it.id).length;
        if (n) return void perguntar({ titulo: 'Esta categoria tem produtos', texto: `Mude ${n === 1 ? 'o produto' : `os ${n} produtos`} de categoria ou exclua antes. Se quiser só tirar da página, esconda em Ordem da página.`, nao: 'Entendi' });
        if (x.lista.length === 1) return avisar('Deixe pelo menos uma categoria');
      }
      if (!await perguntar({ titulo: `Excluir ${$('summary b', b.closest('.item-l')).textContent}?`, texto: 'Só sai do site quando você publicar.', sim: 'Excluir' })) return;
      x.lista.splice(i, 1);
      abertos.clear();
      return gravarLista(x);
    }
    if ('novo' in d) {
      const x = daLista(b), def = x.p ? porId[x.t].campos.find(c => c.k === x.p) : null, item = Site.objeto(def ? def.itens : CATEGORIA, {});
      if (!def || def.comId) {
        const usados = new Set([...x.lista, ...(def ? [] : estado.cat.site.categorias)].map(i => i.id)), letra = def ? def.comId : 'c';
        let n = 1;
        while (usados.has(`${letra}-${n}`)) n++;
        item.id = `${letra}-${n}`;
        if (!def) item.nome = 'Nova categoria'; else item.titulo = 'Novo bloco';
        alvo = `#${item.id}`;
      }
      x.lista.push(item);
      const chave = `${x.t}:${x.p ? x.p + '.' : ''}${x.lista.length - 1}`;
      abertos.add(chave);
      gravarLista(x);
      prev.atualizar(false, true);
      const novo = $(`[data-aberto="${chave}"]`);
      novo.scrollIntoView({ block: 'nearest' });
      return $('input:not([type=radio]),textarea', novo)?.select();
    }
    if ('icone' in d) {
      const atual = ler(d.t, d.p), nome = await perguntar({ titulo: 'Escolha o ícone', larga: true, extra: `<div class="icones">${Object.keys(Icones.D).filter(n => !FORA_DO_SELETOR.has(n)).map(n => `<button type="submit" value="${n}" aria-label="${n.replace(/-/g, ' ')}" aria-pressed="${n === atual}">${icone(n)}</button>`).join('')}</div>` });
      if (nome) { por(d.t, d.p, nome); desenhar(); }
      return;
    }
    if ('limpar' in d) { por(d.t, d.p, d.tipo === 'foto' ? { ...ler(d.t, d.p), foto: '' } : ''); return desenhar(); }
    if (d.trocar) { escolhendo = { ...d }; $('#s-arquivo').click(); }
  });

  /* ---------- Fotos do site ---------- */
  let escolhendo = null;
  $('#s-arquivo').addEventListener('change', e => {
    const f = e.target.files[0], d = escolhendo;
    e.target.value = '';
    if (!f || !d) return;
    avisar('Preparando a foto...');
    tentar($(`#s-form [data-trocar][data-p="${d.p}"]`), async () => {
      const fonte = await Foto.abrir(f), dado = new FormData();
      if (d.trocar === 'foto') {
        const g = await Foto.exportarSite(fonte);
        dado.append('foto-800', g[800], '800');
        dado.append('foto-1600', g[1600], '1600');
      } else dado.append('logo', await Foto.exportarLogo(fonte, d.trocar === 'capa'), 'logo');
      const { foto } = await api('painel/foto', dado);
      por(d.t, d.p, d.trocar === 'foto' ? { ...ler(d.t, d.p), foto, x: 50, y: 50 } : foto);
      if (P.rota.startsWith('site')) desenhar();
      avisar('Foto pronta. Confira na prévia e publique.');
    });
  });

  function marcarFoco(el) {
    const v = ler(el.dataset.t, el.dataset.p), i = $('i', el);
    i.style.left = `${v.x}%`;
    i.style.top = `${v.y}%`;
  }
  function focar(el, x, y) {
    const q = n => Math.round(Math.min(100, Math.max(0, n)));
    por(el.dataset.t, el.dataset.p, { ...ler(el.dataset.t, el.dataset.p), x: q(x), y: q(y) });
    marcarFoco(el);
  }
  const noDedo = e => { const el = e.target.closest('[data-foco]'); if (!el) return; const r = el.getBoundingClientRect(); focar(el, (e.clientX - r.left) / r.width * 100, (e.clientY - r.top) / r.height * 100); };
  form.addEventListener('pointerdown', e => { const el = e.target.closest('[data-foco]'); if (el) { el.setPointerCapture(e.pointerId); noDedo(e); } });
  form.addEventListener('pointermove', e => { if (e.buttons && e.target.closest('[data-foco]')) noDedo(e); });
  form.addEventListener('keydown', e => {
    const el = e.target.closest('[data-foco]'), m = { ArrowLeft: [-2, 0], ArrowRight: [2, 0], ArrowUp: [0, -2], ArrowDown: [0, 2] }[e.key];
    if (!el || !m) return;
    e.preventDefault();
    const v = ler(el.dataset.t, el.dataset.p);
    focar(el, v.x + m[0], v.y + m[1]);
  });

  /* ---------- Publicar e descartar ---------- */
  $('#s-descartar').addEventListener('click', async () => {
    if (!await perguntar({ titulo: 'Descartar as mudanças?', texto: `Volta ao que está no ar: ${P.rascunhos()}.`, sim: 'Descartar' })) return;
    rascunho = {};
    guardar();
    desenhar();
    prev.atualizar(true);
    avisar('Mudanças descartadas');
  });
  $('#s-publicar').addEventListener('click', e => {
    const bt = e.currentTarget, rotulo = $('span', bt);
    if (rascunho.contato && !telefoneOk(rascunho.contato.whatsapp)) {
      ir('site/contato');
      return avisar('Confira o número do WhatsApp antes de publicar');
    }
    tentar(bt, async () => {
      rotulo.textContent = 'Publicando...';
      try {
        await P.publicar({ tipo: 'site', site: rascunho });
        rascunho = {};
        guardar();
        desenhar();
        prev.atualizar(true);
        avisar('Publicado! Já está no site');
      } finally { rotulo.textContent = 'Publicar'; }
    });
  });
})();
