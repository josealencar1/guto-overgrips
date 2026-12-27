export class Erro extends Error {
  constructor(status, mensagem, extra) { super(mensagem); this.status = status; this.extra = extra; }
}

export const json = (dado, status = 200, cabecalhos = {}) => new Response(JSON.stringify(dado), {
  status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...cabecalhos }
});

export async function corpo(req, limite = 20000) {
  if (!(req.headers.get('content-type') || '').startsWith('application/json')) throw new Erro(415, 'Formato inválido.');
  const t = await lerAte(req, limite);
  try {
    const d = JSON.parse(new TextDecoder().decode(t));
    if (d && typeof d === 'object' && !Array.isArray(d)) return d;
  } catch { /* cai no erro abaixo */ }
  throw new Erro(400, 'Dados inválidos.');
}

// Lê o corpo sem confiar no tamanho que o cliente declara
export async function lerAte(req, limite) {
  const partes = [];
  let n = 0;
  for await (const p of req.body || []) {
    if ((n += p.byteLength) > limite) throw new Erro(413, 'Arquivo grande demais.');
    partes.push(p);
  }
  const tudo = new Uint8Array(n);
  let i = 0;
  for (const p of partes) { tudo.set(p, i); i += p.byteLength; }
  return tudo;
}

const bin = t => new TextEncoder().encode(t);
export const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
export const sha = async t => hex(await crypto.subtle.digest('SHA-256', bin(t)));
export const sorteio = n => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(n)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');

// Compara sem revelar, pelo tempo, onde está a diferença
export async function iguais(a, b) {
  const [x, y] = await Promise.all([sha(String(a)), sha(String(b))]);
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return d === 0;
}
