/* Peças que todas as telas do painel usam. */
window.P = (() => {
  'use strict';
  const { esc } = Catalogo;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const icone = Icones.svg;
  const RAIZ = '../';
  const quando = t => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
  const estado = { eu: null, cat: null };
  const foto = (f, lado) => Catalogo.fotoUrl(f, lado, RAIZ);
  // A regra de segurança do painel não aceita cor escrita no HTML: ela entra por aqui
  const pintar = r => $$('[data-cor]', r).forEach(e => { e.style.background = e.dataset.cor; });
  $$('[data-i]').forEach(i => { i.outerHTML = icone(i.dataset.i); });

  /* ---------- Servidor ---------- */
  let aoSair = () => {};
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
      if (r.status === 401 && estado.eu) { estado.eu = null; aoSair(); }
      throw Object.assign(new Error(j.erro || 'Algo deu errado. Tente de novo.'), { status: r.status }, j);
    }
    return j;
  }
  async function publicar(mudanca) {
    estado.cat = Catalogo.normalizar(await api('painel/publicar', mudanca));
    return estado.cat;
  }

  /* ---------- Avisos e perguntas ---------- */
  let relogio;
  function avisar(t) {
    const a = $('#aviso');
    a.textContent = t;
    a.classList.add('ver');
    clearTimeout(relogio);
    relogio = setTimeout(() => a.classList.remove('ver'), 3200);
  }
  function recado(el, t) { el.textContent = t || ''; el.hidden = !t; }
  // Devolve true, false ou, quando há escolhas na caixa, o valor tocado
  function perguntar({ titulo, texto = '', extra = '', sim = '', nao = 'Cancelar', larga = false }) {
    const d = $('#caixa');
    $('#caixa-t').textContent = titulo;
    $('#caixa-p').textContent = texto;
    $('#caixa-p').hidden = !texto;
    $('#caixa-extra').innerHTML = extra;
    pintar(d);
    $('#caixa-sim').textContent = sim;
    $('#caixa-sim').hidden = !sim;
    $('[value=nao]', d).textContent = nao;
    d.classList.toggle('larga', larga);
    d.returnValue = 'nao';
    d.showModal();
    return new Promise(ok => d.addEventListener('close', () => ok(d.returnValue === 'sim' ? true : ['nao', ''].includes(d.returnValue) ? false : d.returnValue), { once: true }));
  }
  $('#caixa').addEventListener('click', e => { if (e.target === e.currentTarget) e.currentTarget.close('nao'); });
  async function ocupado(bt, fazer) {
    if (bt?.disabled) return;
    if (bt) bt.disabled = true;
    try { return await fazer(); } finally { if (bt) bt.disabled = false; }
  }
  // Ações soltas: o erro vira aviso
  const tentar = (bt, fazer) => ocupado(bt, fazer).catch(e => avisar(e.message));

  /* ---------- Prévia: o próprio site, em modo de prévia ---------- */
  function previa(caixa, pedir, aoTocar) {
    caixa.innerHTML = `<div class="opcoes" role="group" aria-label="Tamanho da prévia">
      <button type="button" data-t="celular" aria-pressed="true">${icone('device-mobile')} Celular</button>
      <button type="button" data-t="computador" aria-pressed="false">${icone('desktop')} Computador</button></div>
      <div class="moldura"><iframe title="Prévia do site"></iframe></div>`;
    const m = $('.moldura', caixa), f = $('iframe', caixa);
    let tamanho = 'celular', pronta = false, rolar = true, espera;
    function medir() {
      if (!m.clientWidth) return;
      const L = tamanho === 'celular' ? 390 : 1280, s = m.clientWidth / L;
      Object.assign(f.style, { width: `${L}px`, height: `${m.clientHeight / s}px`, transform: `scale(${s}) translateX(-50%)` });
    }
    new ResizeObserver(medir).observe(m);
    function atualizar(ja, ir) {
      if (ir) rolar = true;
      clearTimeout(espera);
      espera = setTimeout(() => {
        const dado = pronta && pedir();
        if (!dado) return;
        f.contentWindow.postMessage({ tipo: 'previa', ...dado, rolar }, location.origin);
        rolar = false;
      }, ja ? 0 : 140);
    }
    addEventListener('message', e => {
      if (e.origin !== location.origin || e.source !== f.contentWindow) return;
      if (e.data?.tipo === 'previa-pronta') { pronta = rolar = true; atualizar(true); }
      if (e.data?.tipo === 'editar') aoTocar?.(e.data);
    });
    caixa.addEventListener('click', e => {
      const b = e.target.closest('[data-t]');
      if (!b) return;
      tamanho = b.dataset.t;
      $$('[data-t]', caixa).forEach(x => x.setAttribute('aria-pressed', x === b));
      medir();
      atualizar(false, true);
    });
    return {
      atualizar,
      abrir() { if (!f.getAttribute('src')) { pronta = false; f.src = '/?previa'; } medir(); atualizar(true, true); },
      fechar() { f.removeAttribute('src'); pronta = false; }
    };
  }
  // No celular a tela mostra uma coisa por vez: formulário ou prévia
  function trocaParte(tela, previaDela) {
    const bts = $$('.ed-troca button', tela), ed = $('.ed', tela);
    const ver = qual => {
      ed.dataset.ver = qual;
      bts.forEach(b => b.setAttribute('aria-pressed', b.dataset.ver === qual));
      if (qual === 'previa') { scrollTo({ top: 0, behavior: 'instant' }); previaDela.atualizar(true, true); }
    };
    bts.forEach(b => b.addEventListener('click', () => ver(b.dataset.ver)));
    return ver;
  }

  /* ---------- Rotas: o botão voltar do aparelho funciona ---------- */
  const telas = {};
  let atual = '', podeSair = async () => true, conferindo = false;
  const ir = r => { if (location.hash === '#' + r) abrir(); else location.hash = r; };
  async function abrir() {
    if (!estado.eu || conferindo) return;
    const r = decodeURIComponent(location.hash.slice(1)) || 'inicio';
    if (r !== atual) {
      conferindo = true;
      const pode = await podeSair(r).finally(() => { conferindo = false; });
      if (!pode) return history.replaceState(null, '', '#' + atual);
    }
    const [nome, ...resto] = r.split('/');
    const t = Object.hasOwn(telas, nome) ? telas[nome] : telas.inicio;
    atual = r;
    $$('[data-tela]').forEach(s => { s.hidden = s.dataset.tela !== t.tela; });
    $$('[data-aba]').forEach(b => b.dataset.aba === t.aba ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
    $('#menu-mais').hidden = true;
    scrollTo({ top: 0, behavior: 'instant' });
    await tentar(null, () => t.abrir(...resto));
  }
  addEventListener('hashchange', abrir);

  /* ---------- Arrastar para ordenar ---------- */
  function arrastavel(lista, aoSoltar) {
    lista.addEventListener('pointerdown', e => {
      const alca = e.target.closest('[data-alca]'), item = alca?.closest('[data-n]');
      if (!item) return;
      e.preventDefault();
      alca.setPointerCapture(e.pointerId);
      item.classList.add('levando');
      const mover = ev => {
        const outros = $$(':scope > [data-n]', lista).filter(x => x !== item);
        const antes = outros.find(x => { const r = x.getBoundingClientRect(); return ev.clientY < r.top + r.height / 2; });
        if (antes ? item.nextElementSibling !== antes : lista.lastElementChild !== item) lista.insertBefore(item, antes || null);
        if (ev.clientY < 90) scrollBy(0, -12); else if (ev.clientY > innerHeight - 130) scrollBy(0, 12);
      };
      const fim = () => {
        alca.removeEventListener('pointermove', mover);
        item.classList.remove('levando');
        aoSoltar($$(':scope > [data-n]', lista).map(x => +x.dataset.n));
      };
      alca.addEventListener('pointermove', mover);
      alca.addEventListener('lostpointercapture', fim, { once: true });
    });
  }

  return { $, $$, icone, quando, estado, foto, pintar, api, publicar, avisar, recado, perguntar, ocupado, tentar, previa, trocaParte, telas, ir, abrir, arrastavel,
    set aoSair(f) { aoSair = f; }, set podeSair(f) { podeSair = f; }, get rota() { return atual; } };
})();
