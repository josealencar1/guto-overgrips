import '../js/icones.js';
import '../js/site.js';
import '../js/catalogo.js';
import '../js/pagina.js';
import { preparar } from './banco.js';
import { contas, pessoas } from './contas.js';
import { catalogo, foto, novoPedido, painel, publico } from './loja.js';
import { Erro, json, sha } from './util.js';

const NOSNIFF = { 'X-Content-Type-Options': 'nosniff', 'Strict-Transport-Security': 'max-age=31536000' };
const FONTES = { saira: 'saira-expandida-800-italico', barlow: 'barlow-condensada-800-italico', archivo: 'archivo-variavel', anton: 'anton-400', unbounded: 'unbounded-variavel', bricolage: 'bricolage-variavel', figtree: 'figtree-variavel', outfit: 'outfit-variavel', instrument: 'instrument-sans-variavel', atkinson: 'atkinson-400' };
const trecho = (html, nome, novo) => html.replace(new RegExp(`<!--${nome}-->[\\s\\S]*?<!--/${nome}-->`), () => novo);

// Cores, letras e formas escolhidas no painel
async function tema(env, url) {
  const css = Site.css((await catalogo(env)).site), versao = (await sha(css)).slice(0, 12);
  // Só guarda para sempre quando o endereço é o desta versão
  const guarda = url.searchParams.get('v') === versao ? 'public, max-age=31536000, immutable' : 'no-cache';
  return new Response(css, { headers: { 'Content-Type': 'text/css; charset=utf-8', 'Cache-Control': guarda, ...NOSNIFF } });
}

// A página inicial já sai desenhada, com produtos, textos e cores do painel
async function inicio(env, req, url) {
  const r = await env.ASSETS.fetch(new URL('/', url));
  let html = await r.text();
  try {
    await preparar(env);
    const c = await publico(env), a = c.site.aparencia;
    const dados = JSON.stringify(c).replace(/</g, '\\u003c'), versao = (await sha(Site.css(c.site))).slice(0, 12);
    html = html.replaceAll('5594988129311', c.whatsapp).replaceAll('(94) 98812-9311', Catalogo.telefone(c.whatsapp))
      .replace('data-anima="completa"', `data-anima="${a.animacao}"`)
      .replace(/<link rel="preload"[^>]*as="font"[^>]*>\n?/g, '')
      .replace('<!--tema-->', `<link rel="stylesheet" href="/tema.css?v=${versao}">\n` + [a.titulos, a.textos].map(f => `<link rel="preload" href="/fonts/${FONTES[f]}.woff2" as="font" type="font/woff2" crossorigin>`).join('\n'))
      .replace('<script src="js/icones.js">', () => `<script type="application/json" id="dados">${dados}</script>\n<script src="js/icones.js">`);
    html = trecho(html, 'cabeca', Pagina.cabeca(c, url.origin + '/'));
    html = trecho(html, 'topo', Pagina.topo(c));
    html = trecho(html, 'miolo', Pagina.miolo(c));
    html = trecho(html, 'rodape', Pagina.rodape(c));
    html = trecho(html, 'duvidas', Pagina.duvidas(c));
  } catch (e) {
    console.error('catálogo indisponível', e); // a página cai para o arquivo do site
  }
  return new Response(req.method === 'HEAD' ? null : html, {
    status: r.status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin', 'Strict-Transport-Security': 'max-age=31536000',
      'Content-Security-Policy': "frame-ancestors 'self'"
    }
  });
}

async function api(env, req, url) {
  // Só aceita alteração vinda do próprio site
  if (req.method !== 'GET' && req.headers.get('origin') !== url.origin) throw new Erro(403, 'Origem não permitida.');
  await preparar(env);
  const [, , area, acao = ''] = url.pathname.split('/');
  const rota = `${req.method} ${acao}`;
  if (area === 'conta') return contas(env, req, rota);
  if (area === 'pessoas') return pessoas(env, req, rota);
  if (area === 'painel') return painel(env, req, rota);
  if (area === 'pedidos' && rota === 'POST ') return novoPedido(env, req);
  if (area === 'catalogo' && rota === 'GET ') return json(await publico(env));
  throw new Erro(404, 'Não encontrado.');
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    try {
      if (url.pathname.startsWith('/api/')) return await api(env, req, url);
      if (!['GET', 'HEAD'].includes(req.method)) return new Response('Método não permitido', { status: 405 });
      if (url.pathname.startsWith('/fotos/')) {
        await preparar(env);
        return await foto(env, req, url.pathname.slice(7), ctx);
      }
      if (url.pathname === '/tema.css') {
        await preparar(env);
        return await tema(env, url);
      }
      if (url.pathname === '/index.html') return Response.redirect(url.origin + '/', 301);
      if (url.pathname === '/') return await inicio(env, req, url);
      return new Response('<!DOCTYPE html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Página não encontrada</title><link rel="stylesheet" href="/css/estilo.css"><link rel="stylesheet" href="/tema.css"><main class="faixa"><h1>Essa bola foi fora</h1><p>A página que você procurou não existe.</p><p><a class="bt bt-principal" href="/">Ir para a loja</a></p></main></html>',
        { status: 404, headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Content-Type-Options': 'nosniff' } });
    } catch (e) {
      if (e instanceof Erro) return json({ erro: e.message, ...e.extra }, e.status);
      console.error(e);
      return json({ erro: 'Algo deu errado aqui. Tente de novo em instantes.' }, 500);
    }
  }
};
