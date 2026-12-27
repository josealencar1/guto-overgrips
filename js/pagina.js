/*
  Desenha a página a partir do catálogo. O servidor usa para entregar tudo pronto, o painel para a
  prévia e o próprio site quando está fora do Cloudflare. Nada aqui depende do navegador.
  data-c="tópico.campo" diz ao painel qual campo abrir quando alguém toca naquele pedaço na prévia.
*/
globalThis.Pagina = (() => {
  'use strict';
  const { esc, cent, real, fotoUrl, nomeItem, linkZap, telefone } = Catalogo;
  const { svg } = Icones;

  const rico = t => esc(t).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  const paragrafos = (t, c) => t.split(/\n\s*\n/).filter(x => x.trim()).map(p => `<p data-c="${c}">${rico(p).replace(/\n/g, '<br>')}</p>`).join('');
  const se = (v, f) => v ? f(v) : '';
  const instagram = c => c.site.contato.instagram ? `https://www.instagram.com/${encodeURIComponent(c.site.contato.instagram)}/` : '';

  function link(c, destino, mensagem) {
    if (destino === 'wa') return { href: linkZap(c.whatsapp, mensagem), fora: true };
    if (destino === 'ig') return instagram(c) ? { href: instagram(c), fora: true } : null;
    if (destino.startsWith('#')) return { href: destino };
    return destino ? { href: destino, fora: true } : null;
  }
  const attrs = l => `href="${esc(l.href)}"${l.fora ? ' target="_blank" rel="noopener"' : ''}`;
  // Botão some se não tiver nome ou destino
  function botao(c, nome, destino, classe, campo, mensagem) {
    const l = nome && link(c, destino, mensagem);
    if (!l) return '';
    return `<a class="bt ${classe}" data-c="${campo}" ${attrs(l)}>${destino === 'wa' ? svg('whatsapp-logo') : destino === 'ig' ? svg('instagram-logo') : ''}<span>${esc(nome)}</span></a>`;
  }
  const h2 = (t, c) => t ? `<h2 class="entra" data-c="${c}">${esc(t)}</h2>` : '';

  // Foto do site: a do painel tem dois tamanhos, como as que já vieram
  function imagem(f, tamanhos, mais = '') {
    return `<img src="${fotoUrl(f.foto, 1600)}" srcset="${fotoUrl(f.foto, 800)} 800w, ${fotoUrl(f.foto, 1600)} 1600w" sizes="${tamanhos}" alt="${esc(f.alt)}" ${mais}>`;
  }

  /* ---------- Topo ---------- */
  function aviso(c) {
    const a = c.site.aviso, itens = a.itens.filter(i => i.texto);
    if (!a.ligado || !itens.length) return '';
    const l = link(c, a.destino, ''), tag = l ? 'a' : 'div';
    return `<${tag} class="faixa-aviso cor-${a.cor}" data-c="aviso.itens" ${l ? attrs(l) : ''}>${itens.map((i, n) => `<span${n ? ' hidden' : ''}>${esc(i.texto)}</span>`).join('')}</${tag}>`;
  }
  function topo(c) {
    const { marca, topo: t } = c.site;
    return `${aviso(c)}<header class="topo" id="topo"><div class="topo-linha">
      <a class="marca" href="#inicio" aria-label="${esc(marca.nome)}, início" data-c="marca.simbolo">${se(marca.simbolo, f => `<img src="${fotoUrl(f)}" alt="">`)}${marca.escrita ? `<img src="${fotoUrl(marca.escrita)}" alt="">` : `<b>${esc(marca.nome)}</b>`}</a>
      <nav class="menu" aria-label="Seções" data-c="topo.menu">${t.menu.map(m => { const l = m.nome && link(c, m.destino, ''); return l ? `<a ${attrs(l)}>${esc(m.nome)}</a>` : ''; }).join('')}</nav>
      <button class="abre-pedido" type="button" data-abrir-pedido>${svg('shopping-cart-simple')} <span data-c="topo.botao">${esc(t.botao)}</span> <b data-contador hidden></b></button>
    </div></header>`;
  }

  /* ---------- Abertura ---------- */
  // Cada palavra sobe na sua vez. A parte grifada ganha uma fita, como o overgrip no cabo.
  function titulo(t, grifo) {
    const i = grifo ? t.toLowerCase().indexOf(grifo.toLowerCase()) : -1;
    let n = 0;
    const palavras = s => s.split(/\s+/).filter(Boolean).map(p => `<span class="pal n${Math.min(n++, 9)}"><span>${esc(p)}</span></span>`).join(' ');
    if (i < 0) return palavras(t);
    return [palavras(t.slice(0, i)), `<mark>${palavras(t.slice(i, i + grifo.length))}</mark>`, palavras(t.slice(i + grifo.length))].filter(Boolean).join(' ');
  }
  function abertura(c) {
    const a = c.site.abertura, m = a.foto.foto ? a.modelo : 'sem-foto';
    return `<section class="hero hero-${m}">
      ${m === 'faixas' ? '<div class="riscas" aria-hidden="true"><i></i><i></i><i></i><i></i></div>' : ''}
      ${a.foto.foto ? `<div class="hero-foto" data-c="abertura.foto">${imagem(a.foto, m === 'faixas' ? '(max-width:800px) 100vw, 60vw' : '100vw', 'fetchpriority="high"')}</div>` : ''}
      <div class="hero-texto">
        ${se(a.titulo, t => `<h1 data-c="abertura.titulo">${titulo(t, a.grifo)}</h1>`)}
        ${se(a.texto, t => `<p class="hero-p" data-c="abertura.texto">${rico(t).replace(/\n/g, '<br>')}</p>`)}
        <div class="hero-acoes">${botao(c, a.botao1, a.destino1, 'bt-claro', 'abertura.botao1')}${botao(c, a.botao2, a.destino2, 'bt-contorno', 'abertura.botao2')}</div>
        ${a.selos.length ? `<ul class="hero-selos" data-c="abertura.selos">${a.selos.filter(s => s.texto).map(s => `<li>${svg(s.icone)} ${esc(s.texto)}</li>`).join('')}</ul>` : ''}
      </div></section>`;
  }

  /* ---------- Produtos ---------- */
  const inicial = p => p.pacotes.find(k => k.id === p.padrao && !k.esgotado) || p.pacotes.find(k => !k.esgotado) || p.pacotes[0];
  const SEM_COR = 'Tanto faz';
  const desconto = k => k.antes ? Math.round((1 - k.preco / k.antes) * 100) : 0;
  const selos = (p, k) => [p.selo && `<span class="selo-p">${esc(p.selo)}</span>`, desconto(k) > 0 && `<span class="selo-p selo-off">-${desconto(k)}%</span>`, k.brinde && `<span class="selo-p selo-b">${svg('gift')} + ${esc(k.brinde)}</span>`].filter(Boolean).join('');
  const preco = k => `<b data-valor="${cent(k.preco)}">${real(cent(k.preco))}</b>${k.antes ? `<s>${real(cent(k.antes))}</s>` : ''}<small>${k.unidades > 1 ? `${real(Math.round(cent(k.preco) / k.unidades))} por unidade` : ''}</small>`;
  const frase = (p, k, cor) => `Olá, gostaria de comprar ${k.frase || nomeItem(p, k)} (${real(cent(k.preco))})${cor ? `, cor: ${cor.toLowerCase()}` : ''}`;

  function cartao(c, p) {
    const ini = inicial(p), base = p.pacotes[0];
    const opcoes = p.pacotes.length < 2 ? '' : `
      <fieldset class="pacotes q${Math.min(p.pacotes.length, 6)}"><legend class="so-leitor">Tamanho do pacote</legend>
        ${p.pacotes.map((k, i) => {
          const eco = cent(base.preco) * k.unidades / base.unidades - cent(k.preco);
          return `<label><input type="radio" name="pct-${p.id}" value="${k.id}" ${k === ini ? 'checked' : ''} ${k.esgotado ? 'disabled' : ''}>
            <span><b>${esc(k.rotulo || `${k.unidades} un.`)}</b>${real(cent(k.preco))}<small>${k.esgotado ? 'Esgotado' : eco > 0 ? `Economize ${real(eco)}` : i ? '' : 'Para testar'}</small></span></label>`;
        }).join('')}
      </fieldset>`;
    const cores = !p.cores ? '' : `
      <fieldset class="cores"><legend>Cor preferida</legend>
        ${[SEM_COR, ...p.cores].map((x, i) => `<label><input type="radio" name="cor-${p.id}" value="${i ? esc(x) : ''}" ${i ? '' : 'checked'}><span>${esc(x)}</span></label>`).join('')}
      </fieldset>`;
    return `<article class="produto entra" data-produto="${p.id}" id="${p.ancora || 'produto-' + p.id}">
      <button class="foto" type="button" data-zoom aria-label="Ampliar foto de ${esc(p.nome)}">
        <img width="960" height="960" loading="lazy" sizes="(max-width:800px) 100vw, 600px" src="${fotoUrl(ini.foto, 960)}" srcset="${ini.foto.startsWith('blob:') ? '' : `${fotoUrl(ini.foto, 480)} 480w, ${fotoUrl(ini.foto, 960)} 960w`}" data-foto="${ini.foto}" alt="${esc(nomeItem(p, ini))}">
        <span class="selos-p">${selos(p, ini)}</span><span class="lupa">${svg('magnifying-glass-plus')}</span>
      </button>
      <div class="info">
        <h3>${esc(p.nome)}</h3>${p.chamada ? `<p class="chamada-p">${esc(p.chamada)}</p>` : ''}
        ${p.texto ? `<p class="texto">${esc(p.texto)}</p>` : ''}
        ${opcoes}${cores}
        <div class="compra"><p class="preco">${preco(ini)}</p>
          <div class="acao">${ini.esgotado ? '<button class="bt" type="button" disabled>Esgotado</button>' : `<button class="bt bt-principal" type="button" data-f="c-add" data-add>${svg('plus')} Adicionar</button>`}</div></div>
        ${c.site.pedido.direto ? `<a class="direto" target="_blank" rel="noopener" href="${esc(linkZap(c.whatsapp, frase(p, ini)))}">${svg('whatsapp-logo')} Pedir só este no WhatsApp</a>` : ''}
      </div></article>`;
  }

  function categoria(c, s, primeira, previa) {
    const daqui = c.produtos.filter(p => p.secao === s.id && !p.oculto), d = `categorias.${s.id}`;
    // Categoria vazia só aparece na prévia, para o dono ver onde ela fica
    if (!daqui.length && !s.breve && !previa) return '';
    const total = daqui.length + (s.breve ? 1 : 0), cols = Math.min(+s.colunas, Math.max(total, 2));
    return `${primeira ? '<span id="produtos"></span>' : ''}<section class="faixa fundo-${s.estilo}" id="${s.id}" data-c="${d}">
      <div class="titulo">${h2(s.nome, d)}${s.texto ? `<p class="entra" data-c="${d}">${rico(s.texto)}</p>` : ''}</div>
      <div class="grade grade-${cols}">${daqui.map(p => cartao(c, p)).join('')}${s.breve ? `<div class="breve entra${daqui.length % cols === 0 ? ' inteiro' : ''}" data-c="${d}">
        <h3>${esc(s.breveTitulo)}</h3>${s.breveTexto ? `<p>${rico(s.breveTexto)}</p>` : ''}${botao(c, s.breveBotao, s.breveDestino, 'bt-contorno', d, s.breveMensagem)}</div>` : ''}${total ? '' : '<p>Ainda sem produtos. Esta categoria só aparece no site depois do primeiro.</p>'}</div>
    </section>`;
  }

  /* ---------- Outras partes ---------- */
  const PARTES = {
    atalhos: c => { const l = c.site.atalhos.itens.filter(i => i.titulo); return l.length ? `<nav class="atalhos q${l.length}" aria-label="Encontre pelo que você precisa" id="atalhos" data-c="atalhos.itens">${l.map((i, n) => { const x = link(c, i.destino, '') || { href: '#produtos' }; return `<a class="cor-faixa${n % 4 + 1}" ${attrs(x)}>${svg(i.icone)}<span><b>${esc(i.titulo)}</b>${esc(i.texto)}</span>${svg('arrow-right', 'i seta')}</a>`; }).join('')}</nav>` : ''; },
    grip: c => { const g = c.site.grip; return `<section class="grip fundo-${g.estilo}" id="grip">
      <div class="faixa grip-topo">${h2(g.titulo, 'grip.titulo')}${se(g.texto, t => `<p class="entra" data-c="grip.texto">${rico(t)}</p>`)}</div>
      <canvas class="cabo" aria-hidden="true"></canvas>
      ${g.itens.length ? `<ul class="faixa vantagens" data-c="grip.itens">${g.itens.filter(i => i.titulo).map(i => `<li class="entra"><b>${esc(i.titulo)}</b>${esc(i.texto)}</li>`).join('')}</ul>` : ''}</section>`; },
    passos: c => { const p = c.site.passos; return p.itens.length ? `<section class="faixa passos fundo-${p.estilo}" id="passos">${h2(p.titulo, 'passos.titulo')}
      <ol data-c="passos.itens">${p.itens.filter(i => i.titulo).map(i => `<li class="entra"><b>${esc(i.titulo)}</b>${esc(i.texto)}</li>`).join('')}</ol></section>` : ''; },
    sobre: c => { const s = c.site.sobre; return `<section class="sobre lado-${s.lado}${s.foto.foto ? '' : ' sem-foto'}" id="sobre">${s.foto.foto ? `<div class="sobre-foto" data-c="sobre.foto">${imagem(s.foto, '(max-width:800px) 100vw, 50vw', 'loading="lazy"')}</div>` : ''}
      <div class="sobre-texto">${h2(s.titulo, 'sobre.titulo')}${paragrafos(s.texto, 'sobre.texto')}
        ${s.itens.length ? `<ul data-c="sobre.itens">${s.itens.filter(i => i.texto).map(i => `<li class="entra">${svg(i.icone)} ${esc(i.texto)}</li>`).join('')}</ul>` : ''}</div></section>`; },
    depoimentos: c => { const d = c.site.depoimentos, l = d.itens.filter(i => i.texto); return l.length ? `<section class="faixa depoimentos" id="depoimentos">${h2(d.titulo, 'depoimentos.titulo')}
      <div class="falas" data-c="depoimentos.itens">${l.map(i => `<figure class="entra">${svg('quotes')}<blockquote>${rico(i.texto)}</blockquote>${i.nome ? `<figcaption><b>${esc(i.nome)}</b>${i.detalhe ? `, ${esc(i.detalhe)}` : ''}</figcaption>` : ''}</figure>`).join('')}</div></section>` : ''; },
    perguntas: c => { const q = c.site.perguntas, l = q.itens.filter(i => i.p && i.r); return l.length ? `<section class="faixa perguntas" id="perguntas">${h2(q.titulo, 'perguntas.titulo')}
      <div data-c="perguntas.itens">${l.map(i => `<details class="entra" name="perguntas"><summary>${esc(i.p)}${svg('plus')}</summary><div>${paragrafos(i.r, 'perguntas.itens')}</div></details>`).join('')}</div></section>` : ''; },
    chamada: c => { const x = c.site.chamada; return `<section class="faixa chamada cor-${x.cor}" id="chamada"><div>${h2(x.titulo, 'chamada.titulo')}${se(x.texto, t => `<p class="entra" data-c="chamada.texto">${rico(t)}</p>`)}</div>
      <div class="chamada-acoes entra">${botao(c, x.botao1, x.destino1, 'bt-escuro', 'chamada.botao1', x.mensagem)}${botao(c, x.botao2, x.destino2, 'bt-contorno', 'chamada.botao2', x.mensagem)}</div></section>`; }
  };
  const livre = (c, l) => `<section class="faixa livre fundo-${l.estilo}${l.foto.foto ? ' com-foto' : ''}" id="${l.id}" data-c="livres.${l.id}"><div>${h2(l.titulo, `livres.${l.id}`)}${paragrafos(l.texto, `livres.${l.id}`)}${botao(c, l.botao, l.destino, l.estilo === 'claro' || l.estilo === 'suave' ? 'bt-principal' : 'bt-claro', `livres.${l.id}`)}</div>${l.foto.foto ? `<div class="livre-foto entra">${imagem(l.foto, '(max-width:800px) 100vw, 50vw', 'loading="lazy"')}</div>` : ''}</section>`;

  function miolo(c, previa) {
    const s = c.site;
    let primeira = true;
    return abertura(c) + `<div class="repetir faixa" id="repetir" hidden><p><b>Quer o mesmo de sempre?</b> <span id="repetir-itens"></span></p>
      <button class="bt bt-escuro" type="button" data-repetir>${svg('arrow-counter-clockwise')} Repetir último pedido</button></div>` +
      s.ordem.filter(o => o.ver).map(o => {
        const cat = s.categorias.find(x => x.id === o.id);
        if (cat) { const h = categoria(c, cat, primeira, previa); if (h) primeira = false; return h; }
        const l = s.livres.itens.find(x => x.id === o.id);
        return l ? livre(c, l) : PARTES[o.id](c);
      }).join('');
  }

  /* ---------- Rodapé, dúvidas e textos do pedido ---------- */
  function rodape(c) {
    const { rodape: r, marca, contato } = c.site;
    return `<div class="rodape-marca">${se(marca.completo, f => `<img src="${fotoUrl(f)}" loading="lazy" alt="${esc(marca.nome)}" data-c="marca.completo">`)}${se(r.texto, t => `<p data-c="rodape.texto">${esc(t)}</p>`)}</div>
      <nav aria-label="Rodapé" data-c="rodape.links">${r.links.map(m => { const l = m.nome && link(c, m.destino, ''); return l ? `<a ${attrs(l)}>${esc(m.nome)}</a>` : ''; }).join('')}</nav>
      <div class="rodape-contato"><a data-c="contato.whatsapp" ${attrs(link(c, 'wa', ''))}>${svg('whatsapp-logo')} ${telefone(c.whatsapp)}</a>
        ${contato.instagram ? `<a data-c="contato.instagram" ${attrs(link(c, 'ig'))}>${svg('instagram-logo')} @${esc(contato.instagram)}</a>` : ''}
        ${se(r.entregas, t => `<p data-c="rodape.entregas">${svg('map-pin')} ${esc(t)}</p>`)}${se(r.horario, t => `<p data-c="rodape.horario">${svg('clock')} ${esc(t)}</p>`)}</div>
      <p class="direitos">&copy; <span id="ano">${new Date().getFullYear()}</span> ${esc(marca.nome)}. <span data-c="rodape.direitos">${esc(r.direitos)}</span></p>`;
  }
  function duvidas(c) {
    const d = c.site.contato;
    if (!d.ligado) return '';
    return `<div class="zap-balao" id="zap-balao" hidden data-c="contato.itens">${se(d.titulo, t => `<b>${esc(t)}</b>`)}${se(d.texto, t => `<p>${esc(t)}</p>`)}
      ${d.itens.filter(i => i.texto).map(i => `<a ${attrs(link(c, 'wa', i.mensagem))}>${esc(i.texto)}</a>`).join('')}${botao(c, d.botao, 'wa', 'bt-zap', 'contato.botao')}</div>
      <button type="button" id="zap-bt" aria-expanded="false" aria-controls="zap-balao" aria-label="${esc(d.titulo || 'Dúvidas?')} Falar no WhatsApp">${svg('whatsapp-logo')}</button>`;
  }

  // Título, descrição e cartão de compartilhamento
  function cabeca(c, origem) {
    const g = c.site.google, img = g.imagem ? origem + fotoUrl(g.imagem) : '', nome = c.site.marca.nome;
    const m = (k, v, tipo = 'property') => v ? `<meta ${tipo}="${k}" content="${esc(v)}">\n` : '';
    const ld = { '@context': 'https://schema.org', '@type': 'SportingGoodsStore', name: nome, url: origem, ...(img && { image: img }), telephone: `+${c.whatsapp}`, areaServed: c.cidades, ...(instagram(c) && { sameAs: [instagram(c)] }) };
    return `<title>${esc(g.titulo)}</title>\n${m('description', g.descricao, 'name')}${m('theme-color', c.site.aparencia.principal, 'name')}<link rel="canonical" href="${esc(origem)}">\n${m('og:type', 'website')}${m('og:locale', 'pt_BR')}${m('og:title', g.titulo)}${m('og:description', g.descricao)}${m('og:url', origem)}${m('og:image', img)}${m('twitter:card', 'summary_large_image', 'name')}<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`;
  }

  return { cabeca, topo, miolo, rodape, duvidas, inicial, selos, preco, frase, desconto, SEM_COR };
})();
