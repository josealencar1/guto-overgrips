// Testa o servidor de verdade (Worker + banco local). Rode com: npm test
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';

const PORTA = 8799, BASE = `http://localhost:${PORTA}`, INSTALACAO = 'chave-de-teste-0123456789';
const DEV = 'dev@exemplo.com', DONO = 'dono@exemplo.com';
const prova = s => createHash('sha256').update(s).digest('base64');
let proc, pasta;

async function pedir(caminho, { dado, cookie, origem = BASE, metodo, form } = {}) {
  const r = await fetch(BASE + caminho, {
    method: metodo || (dado || form ? 'POST' : 'GET'), redirect: 'manual',
    headers: { ...(origem ? { origin: origem } : {}), ...(cookie ? { cookie } : {}), ...(dado ? { 'content-type': 'application/json' } : {}) },
    body: form || (dado ? JSON.stringify(dado) : undefined)
  });
  const texto = await r.clone().text();
  let j; try { j = JSON.parse(texto); } catch { /* não é JSON */ }
  return { s: r.status, j, texto, r, cookie: r.headers.get('set-cookie')?.split(';')[0], bruto: r.headers.get('set-cookie') };
}
const publicar = (cookie, dado) => pedir('/api/painel/publicar', { cookie, dado });

before(async () => {
  pasta = mkdtempSync(join(tmpdir(), 'guto-'));
  proc = spawn(process.execPath, ['node_modules/wrangler/bin/wrangler.js', 'dev', '--port', String(PORTA), '--persist-to', pasta, '--var', `CHAVE_INSTALACAO:${INSTALACAO}`], { detached: process.platform !== 'win32', stdio: 'ignore' });
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(BASE + '/api/catalogo')).ok) return; } catch { /* subindo */ }
    await new Promise(r => setTimeout(r, 500));
  }
  throw new Error('servidor não subiu');
});
after(() => {
  // No Windows não existe grupo de processos: taskkill encerra o servidor e os filhos dele
  if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(proc.pid), '/T', '/F']);
  else process.kill(-proc.pid);
  rmSync(pasta, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
});

let dev, dono;

test('a loja abre com os produtos dentro da página', async () => {
  const p = await pedir('/');
  assert.equal(p.s, 200);
  assert.match(p.texto, /id="dados">\{.*Wilson Profile/);
  assert.ok(!p.texto.includes('josealencar1.github.io'));
});

test('arquivos internos não vão para o ar', async () => {
  for (const c of ['/src/worker.js', '/wrangler.jsonc', '/README.md', '/.dev.vars', '/.git/config', '/package.json', '/testes/servidor.test.js', '/_headers', '/img/banner-guto.jpg']) assert.equal((await pedir(c)).s, 404, c);
});

test('sem conta nada do painel responde', async () => {
  for (const c of ['conta/eu', 'conta/sessoes', 'painel/catalogo', 'painel/historico', 'painel/pedidos', 'pessoas/']) assert.equal((await pedir('/api/' + c)).s, 401, c);
  assert.equal((await publicar(null, { tipo: 'remover', id: 'chaveiro' })).s, 401);
  assert.equal((await publicar('__Host-guto=qualquercoisa', { tipo: 'remover', id: 'chaveiro' })).s, 401);
});

test('só a chave de instalação cria o desenvolvedor, uma vez', async () => {
  const c = (email, codigo) => pedir('/api/conta/criar', { dado: { email, nome: 'Dev', prova: prova('a'), codigo } });
  assert.equal((await c(DEV, 'chave-errada-0123456789')).s, 403);
  assert.equal((await c(DEV, '')).s, 403);
  const ok = await c(DEV, INSTALACAO);
  assert.equal(ok.s, 200);
  assert.equal(ok.j.papel, 'dev');
  assert.match(ok.bruto, /^__Host-guto=.*Max-Age=34560000; HttpOnly; Secure; SameSite=Strict$/);
  dev = ok.cookie;
  assert.equal((await c('intruso@exemplo.com', INSTALACAO)).s, 403);
});

test('pedido vindo de outro site é recusado', async () => {
  assert.equal((await pedir('/api/painel/publicar', { cookie: dev, dado: { tipo: 'remover', id: 'chaveiro' }, origem: 'https://golpe.com' })).s, 403);
  assert.equal((await pedir('/api/painel/publicar', { cookie: dev, dado: { tipo: 'remover', id: 'chaveiro' }, origem: null })).s, 403);
});

test('convite: só com o email certo e uma única vez', async () => {
  const lib = await pedir('/api/pessoas/', { cookie: dev, dado: { email: DONO, papel: 'dono' } });
  assert.equal(lib.s, 200);
  const c = email => pedir('/api/conta/criar', { dado: { email, nome: 'Guto', prova: prova('b'), codigo: lib.j.codigo } });
  assert.equal((await c('outro@exemplo.com')).s, 403);
  const ok = await c(DONO);
  assert.equal(ok.j.papel, 'dono');
  dono = ok.cookie;
  assert.equal((await c(DONO)).s, 403);
});

test('o dono publica, mas não mexe em pessoas', async () => {
  assert.equal((await pedir('/api/pessoas/', { cookie: dono })).s, 403);
  assert.equal((await pedir('/api/pessoas/', { cookie: dono, dado: { email: 'x@y.com', papel: 'dev' } })).s, 403);
  assert.equal((await pedir('/api/painel/catalogo', { cookie: dono })).s, 200);
});

test('adiciona produto com foto, na seção e posição pedidas', async () => {
  const foto = l => new File([readFileSync(`img/site/chaveiro-${l}.webp`)], `${l}.webp`);
  const form = new FormData();
  form.append('foto0-480', foto(480)); form.append('foto0-960', foto(960));
  form.append('mudanca', JSON.stringify({ tipo: 'produto', posicao: 1, produto: { secao: 'premium', nome: '<img src=x onerror=alert(1)>', chamada: 'a', texto: '</script><script>alert(1)</script>', ancora: 'topo', pacotes: [{ unidades: 3, rotulo: '3 unidades', preco: 59.9, foto: 'nova:0' }] } }));
  const r = await pedir('/api/painel/publicar', { cookie: dono, form });
  assert.equal(r.s, 200, r.texto);
  const premium = r.j.produtos.filter(p => p.secao === 'premium');
  assert.equal(premium.length, 3);
  assert.equal(premium[1].pacotes[0].preco, 59.9);
  assert.equal(premium[1].ancora, undefined);
  const f = await pedir(`/fotos/${premium[1].pacotes[0].foto}-960.webp`);
  assert.equal(f.s, 200);
  assert.equal(f.r.headers.get('content-type'), 'image/webp');
  assert.ok(!(await pedir('/')).texto.includes('</script><script>alert'));
});

test('recusa arquivo que não é foto e dados ruins', async () => {
  const antes = (await pedir('/api/catalogo')).j.versao;
  const form = new FormData();
  for (const l of [480, 960]) form.append(`foto0-${l}`, new File(['<svg onload=alert(1)>'], 'x.webp', { type: 'image/webp' }));
  const produto = { secao: 'premium', nome: 'Ruim', pacotes: [{ unidades: 1, preco: 10, foto: 'nova:0' }] };
  form.append('mudanca', JSON.stringify({ tipo: 'produto', produto }));
  assert.equal((await pedir('/api/painel/publicar', { cookie: dono, form })).s, 415);
  for (const m of [{ preco: -1 }, { preco: 'abc' }, { foto: '../../x' }, { foto: 'https://golpe.com/a' }]) assert.equal((await publicar(dono, { tipo: 'produto', produto: { ...produto, pacotes: [{ unidades: 1, preco: 10, foto: 'chaveiro', ...m }] } })).s, 400, JSON.stringify(m));
  assert.equal((await publicar(dono, { tipo: 'produto', produto: { ...produto, secao: 'constructor' } })).s, 400);
  assert.equal((await publicar(dono, { tipo: 'nada' })).s, 400);
  assert.equal((await pedir('/api/catalogo')).j.versao, antes);
});

test('esconder, ordenar, excluir e voltar pelo histórico', async () => {
  assert.equal((await publicar(dono, { tipo: 'esconder', id: 'chaveiro', oculto: true })).s, 200);
  assert.ok(!(await pedir('/')).texto.includes('"id":"chaveiro"'));
  const m = await publicar(dono, { tipo: 'mover', id: 'head-perfurado', para: -1 });
  assert.equal(m.j.produtos.filter(p => p.secao === 'overgrips')[0].id, 'head-perfurado');
  const [versao] = (await pedir('/api/painel/historico', { cookie: dono })).j;
  assert.equal((await publicar(dono, { tipo: 'remover', id: 'spidergrip' })).j.produtos.some(p => p.id === 'spidergrip'), false);
  const volta = await publicar(dono, { tipo: 'restaurar', versao: versao.versao });
  assert.ok(volta.j.produtos.some(p => p.id === 'spidergrip'));
});

test('duas publicações juntas não se perdem', async () => {
  const nomes = ['Junto A', 'Junto B', 'Junto C'];
  const r = await Promise.all(nomes.map(nome => publicar(dono, { tipo: 'produto', produto: { secao: 'acessorios', nome, pacotes: [{ unidades: 1, preco: 5, foto: 'chaveiro' }] } })));
  assert.deepEqual(r.map(x => x.s), [200, 200, 200]);
  const c = (await pedir('/api/catalogo')).j.produtos.map(p => p.nome);
  assert.ok(nomes.every(n => c.includes(n)));
});

test('pedido usa o preço da loja, não o do navegador', async () => {
  const dado = { codigo: 'ABC34', itens: [{ id: 'wilson-profile-3', q: 2, preco: .01 }, { id: 'inventado', q: 1 }], nome: 'Ana', cidade: 'Marabá', total: 1 };
  assert.equal((await pedir('/api/pedidos/', { dado })).s, 201);
  const [p] = (await pedir('/api/painel/pedidos', { cookie: dono })).j;
  assert.equal(p.total, 9998);
  assert.equal(p.itens.length, 1);
  assert.equal((await pedir('/api/pedidos/', { dado: { ...dado, codigo: 'ABC35', itens: [] } })).s, 400);
  for (let i = 0; i < 12; i++) await pedir('/api/pedidos/', { dado });
  assert.equal((await pedir('/api/pedidos/', { dado })).s, 429);
});

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function codigo(segredo, desvio = 0) {
  const bits = [...segredo].map(c => B32.indexOf(c).toString(2).padStart(5, '0')).join('');
  const m = Buffer.alloc(8);
  m.writeUInt32BE(Math.floor(Date.now() / 30e3) + desvio, 4);
  const h = createHmac('sha1', Buffer.from(bits.match(/.{8}/g).map(b => parseInt(b, 2)))).update(m).digest();
  return String((h.readUInt32BE(h[19] & 15) & 0x7fffffff) % 1e6).padStart(6, '0');
}

test('duas etapas: exige o código e não aceita repetido', async () => {
  const etapa = (dado) => pedir('/api/conta/duas-etapas', { cookie: dono, dado });
  assert.equal((await etapa({ acao: 'iniciar', atual: prova('errada') })).s, 403);
  const { segredo } = (await etapa({ acao: 'iniciar', atual: prova('b') })).j;
  assert.equal((await etapa({ acao: 'ligar', codigo: '000000' })).s, 400);
  assert.equal((await etapa({ acao: 'ligar', codigo: codigo(segredo, -1) })).s, 200);
  const entrar = c => pedir('/api/conta/entrar', { dado: { email: DONO, prova: prova('b'), codigo: c } });
  assert.equal((await entrar()).j.duasEtapas, true);
  const c = codigo(segredo);
  assert.equal((await entrar(c)).s, 200);
  assert.equal((await entrar(c)).s, 401);
});

test('trava depois de muitas senhas erradas', async () => {
  const errar = () => pedir('/api/conta/entrar', { dado: { email: 'alvo@exemplo.com', prova: prova(randomBytes(4).toString('hex')) } });
  for (let i = 0; i < 6; i++) assert.equal((await errar()).s, 401);
  assert.equal((await errar()).s, 429);
});

test('trocar a senha e remover a pessoa derrubam o acesso', async () => {
  const id = (await pedir('/api/pessoas/', { cookie: dev })).j.find(p => p.email === DONO).id;
  const { codigo: conv } = (await pedir('/api/pessoas/convite', { cookie: dev, dado: { id } })).j;
  const nova = await pedir('/api/conta/criar', { dado: { email: DONO, nome: 'Guto', prova: prova('c'), codigo: conv } });
  assert.equal(nova.s, 200);
  assert.equal((await pedir('/api/conta/eu', { cookie: dono })).s, 401);
  assert.equal((await pedir('/api/pessoas/remover', { cookie: dev, dado: { id } })).s, 200);
  assert.equal((await pedir('/api/conta/eu', { cookie: nova.cookie })).s, 401);
  assert.equal((await pedir('/api/conta/sair', { cookie: dev, dado: {} })).s, 200);
  assert.equal((await pedir('/api/conta/eu', { cookie: dev })).s, 401);
});
