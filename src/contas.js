/*
  Contas do painel.
  - Só cria conta quem tem o email liberado E um convite de uso único (ou a chave de instalação, para o desenvolvedor).
  - A senha não chega aqui: o navegador manda uma prova derivada dela (PBKDF2, 600 mil voltas),
    e o banco guarda só o hash dessa prova com sal.
  - A sessão fica num cookie que o JavaScript não lê. Só acaba quando a pessoa sai ou é removida.
*/
import { sql } from './banco.js';
import { Erro, corpo, iguais, json, sha, sorteio } from './util.js';

const COOKIE = '__Host-guto';
const ANO = 400 * 86400; // máximo que os navegadores aceitam; renova a cada uso
const DIA = 86400e3;
const EMAIL = /^[^\s@<>"']{1,64}@[a-z0-9.-]{1,180}\.[a-z]{2,24}$/;
const PROVA = /^[A-Za-z0-9+/]{43}=$/;

const email = v => {
  const e = String(v ?? '').trim().toLowerCase();
  if (!EMAIL.test(e)) throw new Erro(400, 'Escreva um email válido.');
  return e;
};
const prova = v => { if (!PROVA.test(v)) throw new Erro(400, 'Senha inválida.'); return v; };
const publica = p => ({ nome: p.nome, email: p.email, papel: p.papel, duasEtapas: !!p.totp });
const ip = req => req.headers.get('cf-connecting-ip') || 'local';

/* ---------- Freio contra adivinhação ---------- */
export async function frear(env, regras) {
  const agora = Date.now();
  await env.DB.batch([
    sql(env, 'DELETE FROM tentativas WHERE quando < ?', agora - DIA),
    ...regras.map(([chave]) => sql(env, 'INSERT INTO tentativas VALUES (?, ?)', chave, agora))
  ]);
  const contas = await env.DB.batch(regras.map(([chave, , minutos]) =>
    sql(env, 'SELECT COUNT(*) n FROM tentativas WHERE chave = ? AND quando > ?', chave, agora - minutos * 60e3)));
  if (contas.some((c, i) => c.results[0].n > regras[i][1])) throw new Erro(429, 'Muitas tentativas. Espere 15 minutos e tente de novo.');
}
const freioLogin = (env, req, quem) => frear(env, [[`ip:${ip(req)}`, 30, 15], [`conta:${quem}|${ip(req)}`, 6, 15], [`conta:${quem}`, 60, 60]]);
const soltar = (env, req, quem) => sql(env, 'DELETE FROM tentativas WHERE chave IN (?, ?)', `conta:${quem}|${ip(req)}`, `conta:${quem}`).run();

/* ---------- Sessão ---------- */
const cookie = (valor, idade) => `${COOKIE}=${valor}; Path=/; Max-Age=${idade}; HttpOnly; Secure; SameSite=Strict`;
const lerCookie = req => (req.headers.get('cookie') || '').split(/;\s*/).find(c => c.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1);

function aparelho(req) {
  const ua = req.headers.get('user-agent') || '';
  const onde = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'Aparelho';
  const com = /Edg\//.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : 'navegador';
  return `${onde}, ${com}`;
}

async function iniciarSessao(env, req, pessoa) {
  const segredo = sorteio(32), agora = Date.now();
  await sql(env, 'INSERT INTO sessoes VALUES (?, ?, ?, ?, ?, ?)', await sha(segredo), sorteio(9), pessoa.id, agora, agora, aparelho(req)).run();
  return json(publica(pessoa), 200, { 'Set-Cookie': cookie(segredo, ANO) });
}

export async function exigir(env, req, papel) {
  const segredo = lerCookie(req);
  const p = segredo && await sql(env,
    'SELECT p.*, s.hash sessao, s.id sessao_id, s.vista FROM sessoes s JOIN pessoas p ON p.id = s.pessoa WHERE s.hash = ? AND s.vista > ?',
    await sha(segredo), Date.now() - ANO * 1000).first();
  if (!p) throw new Erro(401, 'Entre na sua conta.');
  if (papel && p.papel !== papel) throw new Erro(403, 'Só o desenvolvedor pode fazer isso.');
  // Uma vez por dia renova o prazo, para o login nunca cair sozinho
  if (Date.now() - p.vista > DIA) {
    await sql(env, 'UPDATE sessoes SET vista = ? WHERE hash = ?', Date.now(), p.sessao).run();
    p.renovar = cookie(segredo, ANO);
  }
  return p;
}

/* ---------- Duas etapas (Google Authenticator e parecidos) ---------- */
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const novoTotp = () => [...crypto.getRandomValues(new Uint8Array(32))].map(b => B32[b & 31]).join('');
async function totp(segredo, passo) {
  const bits = [...segredo].map(c => B32.indexOf(c).toString(2).padStart(5, '0')).join('');
  const chave = Uint8Array.from(bits.match(/.{8}/g), b => parseInt(b, 2));
  const m = new DataView(new ArrayBuffer(8));
  m.setUint32(4, passo);
  const h = new DataView(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', chave, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']), m.buffer));
  return String((h.getUint32(h.getUint8(19) & 15) & 0x7fffffff) % 1e6).padStart(6, '0');
}
// Devolve o passo usado, para o mesmo código não valer duas vezes
async function conferirTotp(segredo, codigo, ultimo) {
  const c = String(codigo ?? '').replace(/\s/g, ''), agora = Math.floor(Date.now() / 30e3);
  if (!/^\d{6}$/.test(c)) return 0;
  for (const p of [agora - 1, agora, agora + 1]) if (p > ultimo && await iguais(await totp(segredo, p), c)) return p;
  return 0;
}

/* ---------- Entrar e criar conta ---------- */
const hashSenha = (sal, p) => sha(`${sal}|${p}`);

async function entrar(env, req) {
  const d = await corpo(req), quem = email(d.email), senha = prova(d.prova);
  await freioLogin(env, req, quem);
  const p = await sql(env, 'SELECT * FROM pessoas WHERE email = ?', quem).first();
  const certo = await iguais(p?.hash || 'sem conta', await hashSenha(p?.sal || 'sem sal', senha));
  if (!p?.hash || !certo) throw new Erro(401, 'Email ou senha incorretos.');
  if (p.totp) {
    if (!d.codigo) throw new Erro(401, 'Digite o código do aplicativo.', { duasEtapas: true });
    const passo = await conferirTotp(p.totp, d.codigo, p.totp_passo);
    const usou = passo && (await sql(env, 'UPDATE pessoas SET totp_passo = ? WHERE id = ? AND totp_passo < ?', passo, p.id, passo).run()).meta.changes;
    if (!usou) throw new Erro(401, 'Código incorreto ou vencido.', { duasEtapas: true });
  }
  await soltar(env, req, quem);
  return iniciarSessao(env, req, p);
}

// Serve para criar a conta e também para trocar a senha esquecida: nos dois casos o código prova quem é
async function criar(env, req) {
  const d = await corpo(req), quem = email(d.email), senha = prova(d.prova);
  const nome = Catalogo.texto(d.nome, 40), codigo = String(d.codigo ?? '').trim();
  if (!nome) throw new Erro(400, 'Escreva seu nome.');
  await freioLogin(env, req, quem);
  const recusa = new Erro(403, 'Este código não vale para este email. Confira o email ou peça um convite novo.');
  if (codigo.length < 16) throw recusa;

  let p = await sql(env, 'SELECT * FROM pessoas WHERE email = ?', quem).first();
  const instalacao = env.CHAVE_INSTALACAO || '';
  if (instalacao.length >= 16 && await iguais(instalacao, codigo)) {
    // A chave de instalação cria o primeiro desenvolvedor e recupera a senha dele. Mais nada.
    const temDev = await sql(env, "SELECT 1 FROM pessoas WHERE papel = 'dev' AND hash IS NOT NULL").first();
    if (temDev && p?.papel !== 'dev') throw recusa;
    if (!temDev) await sql(env, "INSERT INTO pessoas (email, papel, criada) VALUES (?, 'dev', ?) ON CONFLICT (email) DO UPDATE SET papel = 'dev'", quem, Date.now()).run();
  } else {
    const h = await sha(codigo);
    // Apagar e conferir no mesmo comando garante o uso único
    const usado = p && await sql(env, 'DELETE FROM convites WHERE hash = ? AND pessoa = ? AND vence > ? RETURNING pessoa', h, p.id, Date.now()).first();
    if (!usado) throw recusa;
  }
  const sal = sorteio(16);
  p = await sql(env, 'UPDATE pessoas SET nome = ?, sal = ?, hash = ?, totp = NULL, totp_novo = NULL WHERE email = ? RETURNING *', nome, sal, await hashSenha(sal, senha), quem).first();
  await env.DB.batch([sql(env, 'DELETE FROM sessoes WHERE pessoa = ?', p.id), sql(env, 'DELETE FROM convites WHERE pessoa = ?', p.id)]);
  await soltar(env, req, quem);
  return iniciarSessao(env, req, p);
}

async function conferirSenha(env, req, eu, valor) {
  await freioLogin(env, req, eu.email);
  if (!await iguais(eu.hash, await hashSenha(eu.sal, prova(valor)))) throw new Erro(403, 'Senha atual incorreta.');
  await soltar(env, req, eu.email);
}

/* ---------- Rotas ---------- */
export async function contas(env, req, rota) {
  switch (rota) {
    case 'POST entrar': return entrar(env, req);
    case 'POST criar': return criar(env, req);
    case 'POST sair': {
      const s = lerCookie(req);
      if (s) await sql(env, 'DELETE FROM sessoes WHERE hash = ?', await sha(s)).run();
      return json({ ok: true }, 200, { 'Set-Cookie': cookie('', 0) });
    }
  }
  const eu = await exigir(env, req);
  switch (rota) {
    case 'GET eu': return json(publica(eu), 200, eu.renovar ? { 'Set-Cookie': eu.renovar } : {});
    case 'POST senha': {
      const d = await corpo(req);
      await conferirSenha(env, req, eu, d.atual);
      const sal = sorteio(16);
      await env.DB.batch([
        sql(env, 'UPDATE pessoas SET sal = ?, hash = ? WHERE id = ?', sal, await hashSenha(sal, prova(d.nova)), eu.id),
        sql(env, 'DELETE FROM sessoes WHERE pessoa = ? AND hash <> ?', eu.id, eu.sessao)
      ]);
      return json({ ok: true });
    }
    case 'POST duas-etapas': {
      const d = await corpo(req);
      if (d.acao === 'iniciar') {
        await conferirSenha(env, req, eu, d.atual);
        const segredo = novoTotp();
        await sql(env, 'UPDATE pessoas SET totp_novo = ? WHERE id = ?', segredo, eu.id).run();
        return json({ segredo, link: `otpauth://totp/Guto%20Overgrips:${encodeURIComponent(eu.email)}?secret=${segredo}&issuer=Guto%20Overgrips` });
      }
      if (d.acao === 'ligar') {
        await freioLogin(env, req, eu.email);
        const passo = eu.totp_novo && await conferirTotp(eu.totp_novo, d.codigo, 0);
        if (!passo) throw new Erro(400, 'Código incorreto. Digite o que está aparecendo agora no aplicativo.');
        await sql(env, 'UPDATE pessoas SET totp = totp_novo, totp_novo = NULL, totp_passo = ? WHERE id = ?', passo, eu.id).run();
        await soltar(env, req, eu.email);
        return json({ ok: true });
      }
      if (d.acao === 'desligar') {
        await conferirSenha(env, req, eu, d.atual);
        await sql(env, 'UPDATE pessoas SET totp = NULL, totp_novo = NULL WHERE id = ?', eu.id).run();
        return json({ ok: true });
      }
      break;
    }
    case 'GET sessoes': {
      const { results } = await sql(env, 'SELECT id, vista, aparelho FROM sessoes WHERE pessoa = ? ORDER BY vista DESC', eu.id).all();
      return json(results.map(s => ({ ...s, esta: s.id === eu.sessao_id })));
    }
    case 'POST encerrar': {
      const d = await corpo(req);
      await sql(env, 'DELETE FROM sessoes WHERE id = ? AND pessoa = ?', String(d.id), eu.id).run();
      return json({ ok: true });
    }
  }
  throw new Erro(404, 'Não encontrado.');
}

/* ---------- Pessoas liberadas (só desenvolvedor) ---------- */
export async function pessoas(env, req, rota) {
  const eu = await exigir(env, req, 'dev');
  const convidar = async id => {
    const codigo = sorteio(24);
    await env.DB.batch([
      sql(env, 'DELETE FROM convites WHERE pessoa = ?', id),
      sql(env, 'INSERT INTO convites VALUES (?, ?, ?)', await sha(codigo), id, Date.now() + 7 * DIA)
    ]);
    return codigo;
  };
  const alvo = async d => {
    const p = await sql(env, 'SELECT * FROM pessoas WHERE id = ?', Number(d.id) || 0).first();
    if (!p) throw new Erro(404, 'Essa pessoa não está mais na lista.');
    return p;
  };
  switch (rota) {
    case 'GET ': {
      const { results } = await sql(env, `SELECT id, email, nome, papel, hash IS NOT NULL ativa, totp IS NOT NULL duasEtapas,
        (SELECT MAX(vista) FROM sessoes WHERE pessoa = pessoas.id) vista FROM pessoas ORDER BY criada`).all();
      return json(results.map(p => ({ ...p, ativa: !!p.ativa, duasEtapas: !!p.duasEtapas, voce: p.id === eu.id })));
    }
    case 'POST ': {
      const d = await corpo(req), quem = email(d.email), papel = d.papel === 'dev' ? 'dev' : 'dono';
      const p = await sql(env, 'INSERT INTO pessoas (email, papel, criada) VALUES (?, ?, ?) ON CONFLICT (email) DO NOTHING RETURNING *', quem, papel, Date.now()).first();
      if (!p) throw new Erro(409, 'Este email já está na lista.');
      return json({ email: quem, codigo: await convidar(p.id) });
    }
    case 'POST convite': {
      const p = await alvo(await corpo(req));
      return json({ email: p.email, codigo: await convidar(p.id) });
    }
    case 'POST remover': {
      const p = await alvo(await corpo(req));
      if (p.id === eu.id) throw new Erro(400, 'Você não pode remover a própria conta.');
      await env.DB.batch(['sessoes', 'convites'].map(t => sql(env, `DELETE FROM ${t} WHERE pessoa = ?`, p.id)).concat(sql(env, 'DELETE FROM pessoas WHERE id = ?', p.id)));
      return json({ ok: true });
    }
  }
  throw new Erro(404, 'Não encontrado.');
}
