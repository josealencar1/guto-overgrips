import '../js/catalogo.js';
import { preparar } from './banco.js';
import { contas, pessoas } from './contas.js';
import { foto, novoPedido, painel, publico } from './loja.js';
import { Erro, json } from './util.js';

const ENDERECO_ANTIGO = 'https://josealencar1.github.io/guto-overgrips/';

// A página inicial já sai com os produtos dentro e com o endereço certo para compartilhar
async function inicio(env, req, url) {
  const r = await env.ASSETS.fetch(new URL('/', url));
  let html = await r.text();
  html = html.replaceAll(ENDERECO_ANTIGO, url.origin + '/');
  try {
    await preparar(env);
    const dados = JSON.stringify(await publico(env)).replace(/</g, '\\u003c');
    html = html.replace('<script src="js/catalogo.js">', () => `<script type="application/json" id="dados">${dados}</script>\n<script src="js/catalogo.js">`);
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
      if (url.pathname === '/index.html') return Response.redirect(url.origin + '/', 301);
      if (url.pathname === '/') return await inicio(env, req, url);
      return new Response('<!DOCTYPE html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Página não encontrada</title><h1>Página não encontrada</h1><p><a href="/">Ir para a loja</a></p></html>',
        { status: 404, headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Content-Type-Options': 'nosniff' } });
    } catch (e) {
      if (e instanceof Erro) return json({ erro: e.message, ...e.extra }, e.status);
      console.error(e);
      return json({ erro: 'Algo deu errado aqui. Tente de novo em instantes.' }, 500);
    }
  }
};
