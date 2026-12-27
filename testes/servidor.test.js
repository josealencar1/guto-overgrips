// Testa o servidor de verdade (Worker + banco local). Rode com: npm test
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { runInNewContext } from 'node:vm';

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
after(async () => {
  // No Windows não existe grupo de processos: taskkill encerra o servidor e os filhos dele
  if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(proc.pid), '/T', '/F']);
  else process.kill(-proc.pid);
  // O Windows demora um instante para soltar os arquivos; só a versão assíncrona espera e tenta de novo
  await rm(pasta, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
});

let dev, dono;

test('a loja abre com os produtos dentro da página', async () => {
  const p = await pedir('/');
  assert.equal(p.s, 200);
  assert.match(p.texto, /id="dados">\{.*Wilson Profile/);
  assert.ok(!p.texto.includes('josealencar1.github.io'));
});

test('só o endereço antigo leva para a loja nova, na mesma parte da página', () => {
  const codigo = readFileSync('js/endereco.js', 'utf8');
  const abrir = endereco => {
    const u = new URL(endereco); let foi = null;
    runInNewContext(codigo, { document: { documentElement: {} }, location: { hostname: u.hostname, pathname: u.pathname, search: u.search, hash: u.hash, replace: d => { foi = d; } } });
    return foi;
  };
  const antigo = 'https://josealencar1.github.io/guto-overgrips', novo = 'https://guto-overgrips.josecruzjvnq.workers.dev';
  assert.equal(abrir(antigo + '/'), novo + '/');
  assert.equal(abrir(antigo + '/index.html?a=1#produtos'), novo + '/?a=1#produtos');
  assert.equal(abrir(antigo + '/painel/#conta'), novo + '/painel/#conta');
  for (const e of [novo + '/', novo + '/painel/#conta', BASE + '/', 'https://josealencar1.github.io.exemplo.com/']) assert.equal(abrir(e), null, e);
});

test('arquivos internos não vão para o ar', async () => {
  for (const c of ['/src/worker.js', '/wrangler.jsonc', '/README.md', '/.dev.vars', '/.git/config', '/package.json', '/testes/servidor.test.js', '/_headers', '/CLAUDE.md', '/vault/In%C3%ADcio.md', '/img/banner-guto.jpg']) assert.equal((await pedir(c)).s, 404, c);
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

/* ---------- Site personalizável ---------- */
const site = async () => (await pedir('/api/catalogo')).j.site;
const mudarSite = (cookie, s) => publicar(cookie, { tipo: 'site', site: s });

test('só quem tem conta muda o site ou manda foto', async () => {
  assert.equal((await mudarSite(null, { rodape: { texto: 'x' } })).s, 401);
  const form = new FormData();
  form.append('logo', new File([readFileSync('img/site/logo.webp')], 'l'));
  assert.equal((await pedir('/api/painel/foto', { form })).s, 401);
});

test('texto, cor e ordem mudam a página e só o que foi enviado', async () => {
  const antes = await site();
  const r = await mudarSite(dono, {
    abertura: { ...antes.abertura, titulo: 'Título <b>novo</b>', grifo: 'novo' },
    aparencia: { ...antes.aparencia, destaque: '#123456', animacao: 'suave' },
    ordem: [{ id: 'perguntas', ver: true }, { id: 'sobre', ver: false }]
  });
  assert.equal(r.s, 200, r.texto);
  const p = (await pedir('/')).texto, css = /\/tema\.css\?v=[a-f0-9]+/.exec(p)[0], tema = await pedir(css);
  assert.ok(p.includes('&#60;b&#62;'));
  assert.ok(!p.includes('<b>novo</b>'));
  assert.match(p, /<html lang="pt-BR" data-anima="suave">/);
  assert.ok(!p.includes('id="sobre"'));
  assert.ok(p.indexOf('id="perguntas"') < p.indexOf('id="overgrips"'));
  assert.match(tema.texto, /--rosa:#123456/);
  assert.match(tema.r.headers.get('content-type'), /^text\/css/);
  assert.match(tema.r.headers.get('cache-control'), /immutable/);
  assert.deepEqual((await site()).rodape, antes.rodape);
});

test('valor malicioso no site vira o padrão', async () => {
  const r = await mudarSite(dono, {
    aparencia: { destaque: 'red;}body{display:none', titulos: 'constructor', tamanho: 9999 },
    topo: { menu: [{ nome: 'A', destino: 'javascript:alert(1)' }, { nome: 'B', destino: 'https://exemplo.com/x' }], botao: '</script><script>alert(1)</script>' },
    marca: { simbolo: '../../etc/passwd', escrita: 'https://golpe.com/a.png' },
    sobre: { foto: { foto: '"><svg onload=alert(1)>', x: 'NaN', y: 500 }, texto: '**<img src=x onerror=alert(1)>**' },
    abertura: { titulo: 'Fim', foto: { foto: 'areia', x: 1e9, y: '9}*{color:red', alt: '" onerror="alert(1)' } },
    __proto__: { admin: true }
  });
  assert.equal(r.s, 200, r.texto);
  const s = r.j.site, p = (await pedir('/')).texto, tema = (await pedir('/tema.css')).texto;
  assert.equal(s.aparencia.destaque, '#c9125f');
  assert.equal(s.aparencia.titulos, 'saira');
  assert.equal(s.aparencia.tamanho, 130);
  assert.equal(s.topo.menu[0].destino, '#overgrips');
  assert.equal(s.marca.simbolo, 'logo-raquete');
  assert.equal(s.sobre.foto.foto, 'quadra');
  assert.deepEqual([s.abertura.foto.x, s.abertura.foto.y], [100, 50]);
  for (const ruim of ['javascript:alert', '<script>alert', '<img src=x', '" onerror="', '<svg onload']) assert.ok(!p.includes(ruim), ruim);
  assert.ok(!/display:none|color:red/.test(tema));
  assert.equal((await mudarSite(dono, { constructor: {}, inventado: {} })).s, 400);
  assert.equal((await mudarSite(dono, { contato: { whatsapp: '123' } })).s, 400);
});

test('categoria nova recebe produto e não some com produto dentro', async () => {
  const cats = (await site()).categorias;
  assert.equal((await mudarSite(dono, { categorias: [...cats, { id: 'c-1', nome: 'Raqueteiras' }] })).s, 200);
  assert.ok(!(await pedir('/')).texto.includes('id="c-1"'));
  assert.equal((await publicar(dono, { tipo: 'produto', produto: { secao: 'c-1', nome: 'Mochila', selo: 'Novo', pacotes: [{ unidades: 1, preco: 80, antes: 100, foto: 'chaveiro' }] } })).s, 200);
  const p = (await pedir('/')).texto;
  assert.match(p, /id="c-1"[\s\S]*Mochila/);
  assert.match(p, /-20%/);
  assert.equal((await mudarSite(dono, { categorias: cats })).s, 409);
  assert.equal((await mudarSite(dono, { categorias: [] })).s, 400);
  assert.equal((await publicar(dono, { tipo: 'esgotar', id: 'mochila', esgotado: true })).j.produtos.find(x => x.id === 'mochila').pacotes[0].esgotado, true);
});

test('foto e logo do site: guarda, entrega e recusa o que não é imagem', async () => {
  const mandar = partes => { const f = new FormData(); for (const [k, v] of Object.entries(partes)) f.append(k, new File([v], k)); return pedir('/api/painel/foto', { cookie: dono, form: f }); };
  const f = await mandar({ 'foto-800': readFileSync('img/site/areia-800.webp'), 'foto-1600': readFileSync('img/site/areia-1600.webp') });
  assert.match(f.j.foto, /^s-[a-f0-9]{16}$/);
  for (const l of [800, 1600]) assert.equal((await pedir(`/fotos/${f.j.foto}-${l}.webp`)).r.headers.get('content-type'), 'image/webp');
  const l = await mandar({ logo: readFileSync('img/site/favicon.png') });
  assert.match(l.j.foto, /^l-[a-f0-9]{16}\.png$/);
  assert.equal((await pedir(`/fotos/${l.j.foto}`)).r.headers.get('content-type'), 'image/png');
  assert.equal((await mandar({ logo: '<svg onload=alert(1)>' })).s, 415);
  assert.equal((await mandar({ 'foto-800': 'x', 'foto-1600': 'y' })).s, 415);
  assert.equal((await mandar({ logo: Buffer.alloc(2e6) })).s, 413);
  const s = await site();
  await mudarSite(dono, { marca: { ...s.marca, simbolo: l.j.foto }, sobre: { ...s.sobre, foto: { foto: f.j.foto, x: 10, y: 20, alt: 'Areia' } }, ordem: s.ordem.map(o => ({ ...o, ver: true })) });
  const p = (await pedir('/')).texto;
  assert.ok(p.includes(`fotos/${l.j.foto}"`) && p.includes(`fotos/${f.j.foto}-1600.webp`));
  assert.match((await pedir('/tema.css')).texto, /\.sobre-foto img\{object-position:10% 20%\}/);
});

test('frete entra no total e a pausa recusa pedido', async () => {
  const l = await publicar(dono, { tipo: 'loja', cidades: ['', 'Itupiranga', 'Marabá'], fretes: [5, 8.5, null], pagamentos: ['Pix'] });
  assert.deepEqual([l.j.cidades, l.j.fretes], [['Itupiranga', 'Marabá'], [8.5, null]]);
  const dado = c => ({ codigo: c, itens: [{ id: 'wilson-profile-3', q: 1 }], nome: 'Bia', cidade: 'Itupiranga' });
  assert.equal((await pedir('/api/pedidos/', { dado: dado('FRE33') })).s, 201);
  const p = (await pedir('/api/painel/pedidos', { cookie: dono })).j.find(x => x.codigo === 'FRE33');
  assert.deepEqual([p.frete, p.total], [850, 5849]);
  const s = (await site()).pedido;
  await mudarSite(dono, { pedido: { ...s, pausado: true } });
  assert.equal((await pedir('/api/pedidos/', { dado: dado('FRE34') })).s, 409);
  await mudarSite(dono, { pedido: { ...s, pausado: false } });
  assert.equal((await pedir('/api/painel/pedidos', { cookie: dono, dado: { codigo: 'FRE33', apagar: true } })).s, 200);
  assert.ok(!(await pedir('/api/painel/pedidos', { cookie: dono })).j.some(x => x.codigo === 'FRE33'));
});

test('o histórico devolve também textos e cores', async () => {
  const [h] = (await pedir('/api/painel/historico', { cookie: dono })).j, s = await site();
  await mudarSite(dono, { rodape: { ...s.rodape, texto: 'Outro texto' } });
  assert.equal((await site()).rodape.texto, 'Outro texto');
  assert.equal((await publicar(dono, { tipo: 'restaurar', versao: h.versao })).j.site.rodape.texto, s.rodape.texto);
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
