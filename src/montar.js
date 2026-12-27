// Junta em dist/ só o que é público. O que não está nesta lista nunca vai para o ar.
import { cpSync, mkdirSync, rmSync } from 'node:fs';

const PUBLICO = ['index.html', 'site.webmanifest', '_headers', 'robots.txt', 'css', 'js', 'fonts', 'dados', 'painel', 'img/site'];

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist');
for (const item of PUBLICO) cpSync(item, `dist/${item}`, { recursive: true });
