/* Catálogo, fotos e pedidos. */
import { sql } from './banco.js';
import { exigir, frear } from './contas.js';
import { Erro, corpo, hex, json, lerAte } from './util.js';

const { cent, normalizar, texto } = Catalogo;
const FOTO = /^(p-[a-f0-9]{16}-(480|960)\.(webp|jpg)|s-[a-f0-9]{16}-(800|1600)\.(webp|jpg)|l-[a-f0-9]{16}\.(webp|jpg|png))$/;
const MIME = { webp: 'image/webp', jpg: 'image/jpeg', png: 'image/png' };
const SITUACOES = ['novo', 'confirmado', 'entregue', 'cancelado'];

/* ---------- Catálogo ---------- */
async function linha(env) {
  const achar = () => env.DB.prepare('SELECT versao, json FROM catalogo WHERE id = 1').first();
  let l = await achar();
  if (!l) {
    // Primeira vez: começa com o arquivo que acompanha o site
    const r = await env.ASSETS.fetch('https://loja/dados/produtos.json');
    const c = normalizar(await r.json());
    if (!c.produtos.length) throw new Error('Catálogo inicial vazio');
    await sql(env, 'INSERT OR IGNORE INTO catalogo VALUES (1, ?, ?)', c.versao, JSON.stringify(c)).run();
    l = await achar();
  }
  return l;
}
export const catalogo = async env => normalizar(JSON.parse((await linha(env)).json));
export async function publico(env) {
  const c = await catalogo(env);
  return { ...c, produtos: c.produtos.filter(p => !p.oculto) };
}

// Aplica a mudança sobre a versão mais nova. Se alguém publicou no meio, refaz por cima.
async function mudar(env, quem, resumo, fazer) {
  for (let i = 0; i < 5; i++) {
    const l = await linha(env), c = normalizar(JSON.parse(l.json));
    const depois = normalizar(await fazer(c) || c);
    depois.versao = Math.max(Date.now(), l.versao + 1);
    const dado = JSON.stringify(depois);
    const [r] = await env.DB.batch([
      sql(env, 'UPDATE catalogo SET versao = ?, json = ? WHERE id = 1 AND versao = ?', depois.versao, dado, l.versao),
      sql(env, 'INSERT INTO publicacoes SELECT ?, ?, ?, ?, ? WHERE changes() = 1', depois.versao, Date.now(), quem, resumo, dado)
    ]);
    if (r.meta.changes) {
      await env.DB.prepare('DELETE FROM publicacoes WHERE versao NOT IN (SELECT versao FROM publicacoes ORDER BY versao DESC LIMIT 100)').run();
      return depois;
    }
  }
  throw new Erro(409, 'Outra pessoa está publicando agora. Tente de novo.');
}

const apelido = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '') || 'produto';
function livre(base, usados) {
  let id = base, n = 2;
  while (usados.has(id)) id = `${base}-${n++}`;
  usados.add(id);
  return id;
}

/* ---------- Fotos ---------- */
async function tipoDaImagem(b) {
  const t = String.fromCharCode(...b.slice(0, 12));
  if (t.startsWith('RIFF') && t.slice(8) === 'WEBP') return 'webp';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (b[0] === 0x89 && t.slice(1, 4) === 'PNG') return 'png';
  throw new Erro(415, 'A foto precisa ser WebP, JPG ou PNG.');
}
async function lerFoto(f, limite) {
  if (!(f instanceof File) || f.size > limite) throw new Erro(413, 'Foto grande demais.');
  const dado = new Uint8Array(await f.arrayBuffer());
  return { dado, tipo: await tipoDaImagem(dado) };
}
const novoNome = letra => `${letra}-${hex(crypto.getRandomValues(new Uint8Array(8)))}`;
const gravarFoto = (env, nome, { tipo, dado }) => sql(env, 'INSERT INTO fotos VALUES (?, ?, ?, ?)', `${nome}.${tipo}`, MIME[tipo], dado, Date.now());
async function lerForm(req, limite) {
  const tipo = req.headers.get('content-type') || '';
  if (!tipo.startsWith('multipart/form-data')) throw new Erro(415, 'Formato inválido.');
  try { return await new Response(await lerAte(req, limite), { headers: { 'Content-Type': tipo } }).formData(); } catch (e) { throw e instanceof Erro ? e : new Erro(400, 'Dados inválidos.'); }
}

// Fotos grandes e logos do site. Só entram na página quando a mudança é publicada.
async function fotoDoSite(env, req) {
  const form = await lerForm(req, 5e6);
  if (form.has('logo')) {
    const l = await lerFoto(form.get('logo'), 1.5e6), nome = novoNome('l');
    await gravarFoto(env, nome, l).run();
    return { foto: l.tipo === 'webp' ? nome : `${nome}.${l.tipo}` };
  }
  const [p, g] = await Promise.all([800, 1600].map(l => lerFoto(form.get(`foto-${l}`), 1.8e6)));
  if (p.tipo !== g.tipo || p.tipo === 'png') throw new Erro(415, 'A foto precisa ser WebP ou JPG.');
  const nome = novoNome('s');
  await env.DB.batch([gravarFoto(env, `${nome}-800`, p), gravarFoto(env, `${nome}-1600`, g)]);
  return { foto: p.tipo === 'jpg' ? `${nome}.jpg` : nome };
}

async function guardarFotos(env, form) {
  const nomes = [], comandos = [];
  for (let i = 0; i < 6 && form.has(`foto${i}-960`); i++) {
    const partes = await Promise.all([480, 960].map(async l => {
      return { l, ...await lerFoto(form.get(`foto${i}-${l}`), 1.5e6) };
    }));
    if (partes[0].tipo !== partes[1].tipo || partes[0].tipo === 'png') throw new Erro(415, 'A foto precisa ser WebP ou JPG.');
    const id = novoNome('p'), { tipo } = partes[0];
    nomes.push(tipo === 'jpg' ? `${id}.jpg` : id);
    for (const p of partes) comandos.push(gravarFoto(env, `${id}-${p.l}`, p));
  }
  if (comandos.length) await env.DB.batch(comandos);
  return nomes;
}

export async function foto(env, req, nome, ctx) {
  if (!FOTO.test(nome)) return new Response('Não encontrada', { status: 404 });
  const guardada = await caches.default.match(req.url);
  if (guardada) return guardada;
  const f = await sql(env, 'SELECT tipo, dado FROM fotos WHERE nome = ?', nome).first();
  if (!f) return new Response('Não encontrada', { status: 404 });
  const r = new Response(new Uint8Array(f.dado), {
    headers: { 'Content-Type': f.tipo, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'" }
  });
  ctx.waitUntil(caches.default.put(req.url, r.clone()));
  return r;
}

/* ---------- Publicar ---------- */
async function publicar(env, req, eu) {
  const tipo = req.headers.get('content-type') || '';
  let d, form;
  if (tipo.startsWith('multipart/form-data')) {
    form = await lerForm(req, 10e6);
    try { d = JSON.parse(form.get('mudanca')); } catch { throw new Erro(400, 'Dados inválidos.'); }
  } else d = await corpo(req, 250000);
  const quem = eu.nome || eu.email;
  const achar = (c, id) => {
    const p = c.produtos.find(x => x.id === id);
    if (!p) throw new Erro(404, 'Este produto não existe mais. Atualize a página.');
    return p;
  };

  switch (d?.tipo) {
    case 'produto': {
      const p = d.produto || {}, nome = texto(p.nome, 60);
      if (!nome) throw new Erro(400, 'Dê um nome ao produto.');
      if (!(await catalogo(env)).site.categorias.some(s => s.id === p.secao)) throw new Erro(400, 'Escolha a categoria.');
      if (!Array.isArray(p.pacotes) || !p.pacotes.length || p.pacotes.length > 6) throw new Erro(400, 'Coloque de 1 a 6 opções de compra.');
      const novas = form ? await guardarFotos(env, form) : [];
      return mudar(env, quem, `${d.id ? 'Editou' : 'Adicionou'} ${nome}`, c => {
        const antes = d.id ? achar(c, d.id) : null;
        const usados = new Set(c.produtos.flatMap(x => [x.id, ...x.pacotes.map(k => k.id)]));
        const id = antes?.id || livre(apelido(nome), usados);
        const pacotes = p.pacotes.map(k => {
          const velho = antes?.pacotes.find(x => x.id === k.id);
          const nova = /^nova:(\d)$/.exec(k.foto || '');
          const r = { ...k, id: velho?.id || livre(`${apelido(nome)}-${Number(k.unidades) || 1}`, usados), foto: nova ? novas[nova[1]] : k.foto };
          delete r.frase;
          if (velho?.frase && antes.nome === nome && (velho.rotulo || '') === texto(k.rotulo, 30)) r.frase = velho.frase;
          return r;
        });
        const produto = normalizar({ site: c.site, produtos: [{ ...p, id, nome, pacotes, ancora: antes?.ancora, padrao: pacotes[Number(d.padrao) || 0]?.id }] }).produtos[0];
        if (!produto || produto.pacotes.length !== pacotes.length) throw new Erro(400, 'Confira o preço e a foto de cada opção.');
        const resto = c.produtos.filter(x => x.id !== id);
        const daqui = resto.filter(x => x.secao === produto.secao);
        const pos = Number.isInteger(d.posicao) && d.posicao >= 0 ? d.posicao : daqui.length;
        const depois = daqui[pos];
        resto.splice(depois ? resto.indexOf(depois) : resto.length, 0, produto);
        c.produtos = resto;
      });
    }
    case 'mover': return mudar(env, quem, 'Mudou a ordem dos produtos', c => {
      const p = achar(c, d.id), daqui = c.produtos.filter(x => x.secao === p.secao), outro = daqui[daqui.indexOf(p) + (d.para < 0 ? -1 : 1)];
      if (!outro) return;
      const a = c.produtos.indexOf(p), b = c.produtos.indexOf(outro);
      [c.produtos[a], c.produtos[b]] = [outro, p];
    });
    case 'esconder': {
      const nome = achar(await catalogo(env), d.id).nome;
      return mudar(env, quem, `${d.oculto ? 'Escondeu' : 'Mostrou'} ${nome}`, c => { achar(c, d.id).oculto = d.oculto === true; });
    }
    case 'remover': {
      const nome = achar(await catalogo(env), d.id).nome;
      return mudar(env, quem, `Excluiu ${nome}`, c => { achar(c, d.id); c.produtos = c.produtos.filter(x => x.id !== d.id); });
    }
    case 'loja': {
      const n = normalizar({ ...d, produtos: [] });
      if (!n.cidades.length || !n.pagamentos.length) throw new Erro(400, 'Deixe pelo menos uma cidade e uma forma de pagamento.');
      return mudar(env, quem, 'Mudou entrega e pagamento', c => {
        Object.assign(c, { cidades: n.cidades, fretes: n.fretes, pagamentos: n.pagamentos });
        if ('sugestao' in d) c.sugestao = c.produtos.some(p => p.id === d.sugestao) ? d.sugestao : '';
      });
    }
    case 'esgotar': {
      const nome = achar(await catalogo(env), d.id).nome;
      return mudar(env, quem, `${d.esgotado ? 'Marcou como esgotado' : 'Voltou a vender'}: ${nome}`, c => { achar(c, d.id).pacotes.forEach(k => { k.esgotado = d.esgotado === true; }); });
    }
    // Chega só o que mudou. O resto do site fica como estava, mesmo que outra pessoa tenha mexido.
    case 'site': {
      const partes = Object.keys(d.site && typeof d.site === 'object' ? d.site : {}).filter(k => Object.hasOwn(Site.porId, k) && d.site[k] && typeof d.site[k] === 'object');
      if (!partes.length) throw new Erro(400, 'Nada para publicar.');
      if (partes.includes('categorias') && (!Array.isArray(d.site.categorias) || !d.site.categorias.length)) throw new Erro(400, 'Deixe pelo menos uma categoria.');
      // Número errado faria os pedidos irem para outra pessoa
      if (partes.includes('contato') && !/^\d{10,15}$/.test(String(d.site.contato.whatsapp ?? '').replace(/\D/g, ''))) throw new Erro(400, 'Confira o número do WhatsApp.');
      const nomes = partes.map(k => Site.porId[k].nome);
      return mudar(env, quem, `Mudou ${nomes.slice(0, 3).join(', ')}${nomes.length > 3 ? ` e mais ${nomes.length - 3}` : ''}`, c => {
        const site = Site.normalizar({ ...c.site, ...Object.fromEntries(partes.map(k => [k, d.site[k]])) });
        const orfao = c.produtos.find(p => !site.categorias.some(s => s.id === p.secao));
        if (orfao) throw new Erro(409, `A categoria de ${orfao.nome} foi excluída. Mude os produtos de categoria antes.`);
        c.site = site;
      });
    }
    case 'restaurar': {
      const h = await sql(env, 'SELECT quando, json FROM publicacoes WHERE versao = ?', Number(d.versao) || 0).first();
      if (!h) throw new Erro(404, 'Essa versão não existe mais.');
      return mudar(env, quem, 'Voltou para uma versão anterior', () => JSON.parse(h.json));
    }
  }
  throw new Erro(400, 'Ação desconhecida.');
}

/* ---------- Pedidos ---------- */
export async function novoPedido(env, req) {
  const d = await corpo(req, 12000);
  if (!/^[A-Z0-9]{5}$/.test(d.codigo)) throw new Erro(400, 'Código inválido.');
  const ip = req.headers.get('cf-connecting-ip') || 'local';
  await frear(env, [[`pedido:${ip}`, 12, 60], ['pedidos', 300, 60]]);
  const c = await publico(env);
  if (c.site.pedido.pausado) throw new Erro(409, 'Os pedidos estão em pausa.');
  const pacotes = new Map(c.produtos.flatMap(p => p.pacotes.filter(k => !k.esgotado).map(k => [k.id, { p, k }])));
  // Nome e preço vêm do catálogo, nunca do que o navegador mandou
  const itens = (Array.isArray(d.itens) ? d.itens : []).slice(0, 60).flatMap(i => {
    const x = pacotes.get(i?.id), q = Number(i?.q);
    if (!x || !Number.isInteger(q) || q < 1 || q > 99) return [];
    return [{ nome: x.p.nome, rotulo: x.k.rotulo || '', cor: x.p.cores?.includes(i.cor) ? i.cor : '', q, valor: cent(x.k.preco) * q }];
  });
  if (!itens.length) throw new Erro(400, 'Pedido vazio.');
  const frete = c.fretes[c.cidades.indexOf(texto(d.cidade, 60))] ?? null;
  const total = itens.reduce((s, i) => s + i.valor, 0) + (frete ? cent(frete) : 0);
  const cliente = { nome: texto(d.nome, 80), cidade: texto(d.cidade, 60), endereco: texto(d.endereco, 160), pagamento: texto(d.pagamento, 40), obs: texto(d.obs, 300) };
  await env.DB.batch([
    sql(env, 'INSERT OR IGNORE INTO pedidos (codigo, quando, total, json) VALUES (?, ?, ?, ?)', d.codigo, Date.now(), total, JSON.stringify({ itens, ...(frete === null ? {} : { frete: cent(frete) }), ...cliente })),
    sql(env, 'DELETE FROM pedidos WHERE quando < ?', Date.now() - 365 * 86400e3)
  ]);
  return json({ ok: true }, 201);
}

/* ---------- Rotas do painel ---------- */
export async function painel(env, req, rota) {
  const eu = await exigir(env, req);
  switch (rota) {
    case 'GET catalogo': return json(await catalogo(env));
    case 'POST publicar': return json(await publicar(env, req, eu));
    case 'POST foto': return json(await fotoDoSite(env, req), 201);
    case 'GET historico': {
      const { results } = await env.DB.prepare('SELECT versao, quando, quem, resumo FROM publicacoes ORDER BY versao DESC LIMIT 50').all();
      return json(results);
    }
    case 'GET pedidos': {
      const { results } = await env.DB.prepare('SELECT * FROM pedidos ORDER BY quando DESC LIMIT 1000').all();
      return json(results.map(({ json: j, ...p }) => ({ ...p, ...JSON.parse(j) })));
    }
    case 'POST pedidos': {
      const d = await corpo(req);
      if (d.apagar === true) {
        await sql(env, 'DELETE FROM pedidos WHERE codigo = ?', String(d.codigo)).run();
        return json({ ok: true });
      }
      if (!SITUACOES.includes(d.situacao)) throw new Erro(400, 'Situação inválida.');
      await sql(env, 'UPDATE pedidos SET situacao = ? WHERE codigo = ?', d.situacao, String(d.codigo)).run();
      return json({ ok: true });
    }
  }
  throw new Erro(404, 'Não encontrado.');
}
