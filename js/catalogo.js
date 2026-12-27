/* Regras do catálogo, usadas pelo site, pelo painel e pelo servidor: todos leem os dados do mesmo jeito. */
globalThis.Catalogo = (() => {
  'use strict';

  const { texto, id, ehFoto } = Site;

  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const cent = v => Math.round(v * 100);
  const real = c => 'R$\u00a0' + (c / 100).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const lista = (v, max, qtd) => (Array.isArray(v) ? v : []).map(x => texto(x, max)).filter(Boolean).slice(0, qtd);

  // "nome" usa .webp; "nome.jpg" usa .jpg (iPhone não grava webp). As que começam com p-, s- e l- vieram do painel:
  // p = produto (480 e 960), s = foto grande do site (800 e 1600), l = logo (tamanho único).
  const fotoUrl = (foto, lado, raiz = '') => {
    if (foto.startsWith('blob:')) return foto;
    const ext = /\.(jpg|png)$/.exec(foto)?.[1] || 'webp';
    return `${raiz}${/^[psl]-/.test(foto) ? 'fotos' : 'img/site'}/${foto.replace(/\.(jpg|png)$/, '')}${lado ? `-${lado}` : ''}.${ext}`;
  };

  const foto = (v, previa) => ehFoto(v) || (previa && typeof v === 'string' && v.startsWith('blob:')) ? v : '';
  const preco = v => { const n = Number(v); return n > 0 && n < 100000 ? cent(n) / 100 : 0; };

  function pacote(k, previa) {
    const valor = preco(k?.preco), unidades = Number(k?.unidades);
    if (!id(k?.id) || !valor) return null;
    const r = { id: k.id, unidades: Number.isInteger(unidades) && unidades > 0 && unidades < 1000 ? unidades : 1, preco: valor, foto: foto(k.foto, previa) };
    const rotulo = texto(k.rotulo, 30), brinde = texto(k.brinde, 30), frase = texto(k.frase, 120), antes = preco(k.antes);
    if (antes > valor) r.antes = antes;
    if (rotulo) r.rotulo = rotulo;
    if (brinde) r.brinde = brinde;
    if (frase) r.frase = frase;
    if (k.esgotado === true) r.esgotado = true;
    return r;
  }

  function produto(p, previa, categorias) {
    if (!id(p?.id) || !texto(p.nome, 60)) return null;
    const pacotes = (Array.isArray(p.pacotes) ? p.pacotes : []).map(k => pacote(k, previa)).filter(Boolean).slice(0, 6);
    // Pacote sem foto própria usa a primeira que existir
    const capa = pacotes.find(k => k.foto)?.foto;
    if (!capa) return null;
    pacotes.forEach(k => { k.foto ||= capa; });
    // Produto de categoria que não existe mais vai para a primeira, em vez de sumir
    const secao = categorias.some(c => c.id === p.secao) ? p.secao : categorias[0].id;
    const r = { id: p.id, secao, nome: texto(p.nome, 60), chamada: texto(p.chamada, 60), texto: texto(p.texto, 300) };
    const selo = texto(p.selo, 24);
    if (selo) r.selo = selo;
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
    const site = Site.normalizar(c?.site?.contato?.whatsapp ? c.site : { ...c?.site, contato: { ...c?.site?.contato, whatsapp: c?.whatsapp } });
    // Frete por cidade: vazio = combina na conversa, 0 = grátis
    const cidades = (Array.isArray(c?.cidades) ? c.cidades : []).map((nome, i) => {
      const f = c.fretes?.[i];
      return { nome: texto(nome, 40), frete: typeof f === 'number' && f >= 0 && f < 10000 ? cent(f) / 100 : null };
    }).filter(x => x.nome && novo('cidade:' + x.nome)).slice(0, 20);
    return {
      versao: Number.isInteger(c?.versao) ? c.versao : 0,
      whatsapp: site.contato.whatsapp,
      cidades: cidades.map(x => x.nome),
      fretes: cidades.map(x => x.frete),
      pagamentos: lista(c?.pagamentos, 40, 8),
      sugestao: id(c?.sugestao),
      site,
      produtos: (Array.isArray(c?.produtos) ? c.produtos : []).map(p => produto(p, previa, site.categorias))
        .filter(p => p && novo(p.id) && p.pacotes.every(k => novo('k:' + k.id)))
    };
  }

  const nomeItem = (p, k, cor) => {
    const detalhe = [k.rotulo, cor && `cor: ${cor.toLowerCase()}`].filter(Boolean).join(', ');
    return p.nome + (detalhe ? ` (${detalhe})` : '');
  };
  const linkZap = (whatsapp, t) => `https://wa.me/${whatsapp}` + (t ? `?text=${encodeURIComponent(t.replace(/\u00a0/g, ' '))}` : '');
  const telefone = n => { const m = /^55(\d\d)(\d{4,5})(\d{4})$/.exec(n); return m ? `(${m[1]}) ${m[2]}-${m[3]}` : `+${n}`; };

  return { esc, cent, real, texto, fotoUrl, normalizar, nomeItem, linkZap, telefone };
})();
