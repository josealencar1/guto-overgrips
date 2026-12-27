/* Editor de produto: foto, textos, preços e prévia. */
(() => {
  'use strict';
  const { $, $$, icone, estado, avisar, recado, perguntar, ocupado, tentar, ir } = P;
  const { esc, cent } = Catalogo;

  let ed = null; // { id, pacotes: [{ id, ..., foto, nova }], atual, sujo }

  // Cada opção pode ter foto própria: "foto" é a que já está no site, "nova" a que está sendo editada
  const pacoteVazio = () => ({ id: null, rotulo: '', unidades: 1, preco: '', antes: '', brinde: '', esgotado: false, foto: '', nova: null });

  const moeda = v => v.toFixed(2).replace('.', ',');
  // "copia" começa um produto novo a partir de um que já existe
  function abrirEditor(p, secao, copia) {
    const { cat } = estado;
    ed = {
      id: copia ? null : p?.id || null, atual: 0, sujo: false, padrao: Math.max(0, p?.pacotes.findIndex(k => k.id === p.padrao) ?? 0),
      pacotes: p ? p.pacotes.map(k => ({ ...pacoteVazio(), ...k, id: copia ? null : k.id, preco: moeda(k.preco), antes: k.antes ? moeda(k.antes) : '' })) : [pacoteVazio()]
    };
    // Mostra "mesma foto" quando a opção repete a primeira
    ed.pacotes.forEach((k, i) => { if (i && k.foto === ed.pacotes[0].foto) k.foto = ''; });
    $('#ed-titulo').textContent = p && !copia ? p.nome : 'Novo produto';
    $('#p-secao').innerHTML = cat.site.categorias.map(s => `<option value="${s.id}">${esc(s.nome)}</option>`).join('');
    $('#p-secao').value = p?.secao || (cat.site.categorias.some(s => s.id === secao) ? secao : cat.site.categorias[0].id);
    $('#p-nome').value = p ? p.nome + (copia ? ' (cópia)' : '') : '';
    $('#p-selo').value = p?.selo || '';
    $('#p-chamada').value = p?.chamada || '';
    $('#p-texto').value = p?.texto || '';
    $('#p-cores').value = (p?.cores || []).join(', ');
    $('#p-oculto').checked = !!p?.oculto;
    listarPosicoes(p && !copia ? cat.produtos.filter(x => x.secao === p.secao).indexOf(p) : -1);
    desenharPacotes();
    mostrarFoto();
    recado($('#ed-recado'));
    verParte('editar');
    prev.abrir();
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
    prev.fechar();
  }
  $('#ed-voltar').addEventListener('click', () => ir('produtos'));
  addEventListener('beforeunload', e => { if (ed?.sujo) e.preventDefault(); });

  function listarPosicoes(escolhida) {
    const s = $('#p-posicao'), outros = estado.cat.produtos.filter(p => p.secao === $('#p-secao').value && p.id !== ed.id);
    s.innerHTML = [...outros.map((p, i) => `<option value="${i}">Antes de ${esc(p.nome)}</option>`), `<option value="${outros.length}">${outros.length ? 'Por último' : 'Primeiro da seção'}</option>`].join('');
    s.value = escolhida >= 0 && escolhida <= outros.length ? escolhida : outros.length;
  }

  function mexeu() {
    if (!ed) return; // o editor pode fechar enquanto a foto é gerada
    ed.sujo = true;
    recado($('#ed-recado'));
    prev.atualizar();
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
        ${campo('preco', 'Preço (R$)', 'inputmode="decimal" placeholder="0,00"')}
        ${campo('antes', '<span>Preço antigo <i>(opcional)</i></span>', 'inputmode="decimal" placeholder="0,00"')}</div>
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

  const marcarCorte = () => $('#corte').classList.toggle('largo', estado.cat.site.categorias.find(s => s.id === $('#p-secao').value)?.colunas === '2');
  function mostrarFoto() {
    const n = nova(), k = ed.pacotes[ed.atual];
    $('#estudio').hidden = !n;
    $('#solta').hidden = !!n;
    const daqui = k.foto || (ed.atual && ed.pacotes[0].foto) || '';
    $('#ajustar-atual').hidden = $('#foto-atual').hidden = !daqui;
    if (daqui) $('#foto-atual').src = P.foto(daqui, 480);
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
  $('#ajustar-atual').addEventListener('click', e => tentar(e.currentTarget, () => carregar(P.foto(ed.pacotes[ed.atual].foto || ed.pacotes[0].foto, 960))));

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
    secao: $('#p-secao').value, selo: $('#p-selo').value.trim(), nome: $('#p-nome').value.trim(), chamada: $('#p-chamada').value.trim(), texto: $('#p-texto').value.trim(),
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

  const prev = P.previa($('#ed-previa'), () => {
    if (!ed) return null;
    const { cat } = estado, t = lerTextos(), id = ed.id || 'previa-novo';
    const capa = ed.pacotes[0].nova?.url || ed.pacotes[0].foto || semFoto;
    const pacotes = ed.pacotes.map((k, i) => ({ id: k.id || `previa-${i}`, rotulo: k.rotulo, unidades: +k.unidades || 1, preco: lerPreco(k.preco) || .01, antes: lerPreco(k.antes), brinde: k.brinde, esgotado: k.esgotado, foto: k.nova?.url || k.foto || capa }));
    const p = { ...t, id, nome: t.nome || 'Título do produto', oculto: false, pacotes, padrao: pacotes[ed.padrao]?.id, ancora: cat.produtos.find(x => x.id === id)?.ancora };
    const outros = cat.produtos.filter(x => x.id !== id), antes = outros.filter(x => x.secao === t.secao)[+$('#p-posicao').value];
    outros.splice(antes ? outros.indexOf(antes) : outros.length, 0, p);
    return { catalogo: { ...cat, produtos: outros }, alvo: `[data-produto="${id}"]` };
  });
  const verParte = P.trocaParte($('[data-tela=editor]'), prev);
  ['#p-secao', '#p-posicao'].forEach(s => $(s).addEventListener('change', () => prev.atualizar(false, true)));

  /* ---------- Publicar ---------- */
  function conferir(t) {
    if (!ed.pacotes[0].nova && !ed.pacotes[0].foto) return ['Escolha a foto do produto.', '[data-escolher]'];
    if (!t.nome) return ['Escreva o título do produto.', '#p-nome'];
    for (const [i, k] of ed.pacotes.entries()) {
      if (!lerPreco(k.preco)) return ['Coloque o preço.', `#k-preco-${i}`];
      if (k.antes && lerPreco(k.antes) <= lerPreco(k.preco)) return ['O preço antigo precisa ser maior que o atual.', `#k-antes-${i}`];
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
          pacotes.push({ id: k.id, rotulo: k.rotulo.trim(), unidades: +k.unidades, preco: lerPreco(k.preco), antes: lerPreco(k.antes), brinde: k.brinde.trim(), esgotado: k.esgotado, foto });
        }
        form.append('mudanca', JSON.stringify({ tipo: 'produto', id: ed.id, posicao: +$('#p-posicao').value, padrao: ed.padrao, produto: { ...t, pacotes } }));
        await P.publicar(form);
        fecharEditor();
        ir('produtos');
        avisar(t.oculto ? 'Salvo, mas escondido do site' : 'Publicado! Já está no site');
      } finally { rotulo.textContent = 'Publicar no site'; }
    }).catch(x => recado(aviso, x.message));
  });

  P.telas.produto = { tela: 'editor', aba: 'produtos', abrir(id, secao) {
    if (ed) return; // voltou a entrar no meio de uma edição: continua de onde estava
    if (id === 'novo') return abrirEditor(null, secao);
    const p = estado.cat.produtos.find(x => x.id === (id === 'copiar' ? secao : id));
    if (!p) return ir('produtos');
    abrirEditor(p, null, id === 'copiar');
  } };
  P.podeSair = async () => sairDoEditor();
})();
