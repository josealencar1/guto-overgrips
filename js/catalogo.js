/* Regras do catálogo, usadas pelo site, pelo painel e pelo servidor: todos leem os dados do mesmo jeito. */
globalThis.Catalogo = (() => {
  'use strict';

  const SECOES = { overgrips: 'Overgrips', premium: 'Linha Premium', acessorios: 'Acessórios' };
  const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
  const FOTO = /^[a-z0-9]+(-[a-z0-9]+)*(\.jpg)?$/;

  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const cent = v => Math.round(v * 100);
  const real = c => 'R$\u00a0' + (c / 100).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const texto = (v, max) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]+/g, ' ').trim().slice(0, max) : '';
  const lista = (v, max, qtd) => (Array.isArray(v) ? v : []).map(x => texto(x, max)).filter(Boolean).slice(0, qtd);
  const id = v => typeof v === 'string' && v.length <= 60 && ID.test(v) ? v : '';

  // "nome" usa .webp; "nome.jpg" usa .jpg (iPhone não grava webp). As que começam com p- vieram do painel.
  const fotoUrl = (foto, lado, raiz = '') => {
    if (foto.startsWith('blob:')) return foto;
    const jpg = foto.endsWith('.jpg');
    return `${raiz}${foto.startsWith('p-') ? 'fotos' : 'img/site'}/${jpg ? foto.slice(0, -4) : foto}-${lado}.${jpg ? 'jpg' : 'webp'}`;
  };

  const foto = (v, previa) => typeof v === 'string' && ((v.length <= 90 && FOTO.test(v)) || (previa && v.startsWith('blob:'))) ? v : '';

  function pacote(k, previa) {
    const preco = Number(k?.preco), unidades = Number(k?.unidades);
    if (!id(k?.id) || !(preco > 0 && preco < 100000)) return null;
    const r = { id: k.id, unidades: Number.isInteger(unidades) && unidades > 0 && unidades < 1000 ? unidades : 1, preco: cent(preco) / 100, foto: foto(k.foto, previa) };
    const rotulo = texto(k.rotulo, 30), brinde = texto(k.brinde, 30), frase = texto(k.frase, 120);
    if (rotulo) r.rotulo = rotulo;
    if (brinde) r.brinde = brinde;
    if (frase) r.frase = frase;
    if (k.esgotado === true) r.esgotado = true;
    return r;
  }

  function produto(p, previa) {
    if (!id(p?.id) || !Object.hasOwn(SECOES, p.secao) || !texto(p.nome, 60)) return null;
    const pacotes = (Array.isArray(p.pacotes) ? p.pacotes : []).map(k => pacote(k, previa)).filter(Boolean).slice(0, 6);
    // Pacote sem foto própria usa a primeira que existir
    const capa = pacotes.find(k => k.foto)?.foto;
    if (!capa) return null;
    pacotes.forEach(k => { k.foto ||= capa; });
    const r = { id: p.id, secao: p.secao, nome: texto(p.nome, 60), chamada: texto(p.chamada, 60), texto: texto(p.texto, 300) };
    if (id(p.ancora)) r.ancora = p.ancora;
    if (pacotes.some(k => k.id === p.padrao)) r.padrao = p.padrao;
    const cores = lista(p.cores, 24, 8);
    if (cores.length) r.cores = cores;
    if (p.oculto === true) r.oculto = true;
    r.pacotes = pacotes;
    return r;
  }

  // Um produto com defeito fica de fora; os outros continuam no ar
  function normalizar(c, previa = false) {
    const vistos = new Set();
    const novo = v => !vistos.has(v) && vistos.add(v);
    return {
      versao: Number.isInteger(c?.versao) ? c.versao : 0,
      whatsapp: /^\d{10,15}$/.test(c?.whatsapp) ? String(c.whatsapp) : '5594988129311',
      cidades: lista(c?.cidades, 40, 20),
      pagamentos: lista(c?.pagamentos, 40, 8),
      sugestao: id(c?.sugestao),
      produtos: (Array.isArray(c?.produtos) ? c.produtos : []).map(p => produto(p, previa))
        .filter(p => p && novo(p.id) && p.pacotes.every(k => novo('k:' + k.id)))
    };
  }

  return { SECOES, esc, cent, real, texto, fotoUrl, normalizar };
})();
