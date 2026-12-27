/* Banco D1: as tabelas nascem sozinhas no primeiro uso. */
const TABELAS = [
  `CREATE TABLE IF NOT EXISTS catalogo (id INTEGER PRIMARY KEY CHECK (id = 1), versao INTEGER NOT NULL, json TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS publicacoes (versao INTEGER PRIMARY KEY, quando INTEGER NOT NULL, quem TEXT NOT NULL, resumo TEXT NOT NULL, json TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS fotos (nome TEXT PRIMARY KEY, tipo TEXT NOT NULL, dado BLOB NOT NULL, quando INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS pessoas (id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE, nome TEXT NOT NULL DEFAULT '', papel TEXT NOT NULL CHECK (papel IN ('dev', 'dono')), sal TEXT, hash TEXT, totp TEXT, totp_novo TEXT, totp_passo INTEGER NOT NULL DEFAULT 0, criada INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS convites (hash TEXT PRIMARY KEY, pessoa INTEGER NOT NULL REFERENCES pessoas(id) ON DELETE CASCADE, vence INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS sessoes (hash TEXT PRIMARY KEY, id TEXT NOT NULL UNIQUE, pessoa INTEGER NOT NULL REFERENCES pessoas(id) ON DELETE CASCADE, criada INTEGER NOT NULL, vista INTEGER NOT NULL, aparelho TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS tentativas (chave TEXT NOT NULL, quando INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS tentativas_chave ON tentativas (chave, quando)`,
  `CREATE TABLE IF NOT EXISTS pedidos (codigo TEXT PRIMARY KEY, quando INTEGER NOT NULL, situacao TEXT NOT NULL DEFAULT 'novo', total INTEGER NOT NULL, json TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS pedidos_quando ON pedidos (quando)`
];

let pronto;
export function preparar(env) {
  pronto ||= env.DB.batch(TABELAS.map(t => env.DB.prepare(t))).catch(e => { pronto = null; throw e; });
  return pronto;
}

export const sql = (env, texto, ...valores) => env.DB.prepare(texto).bind(...valores);
