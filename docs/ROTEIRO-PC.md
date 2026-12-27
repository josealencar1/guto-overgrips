# Roteiro para o Claude no computador

Montar o vault com a memória do projeto e terminar a configuração da loja da Guto Overgrips no Cloudflare.

**Situação (27/12/2026):** segundo o usuário, a loja já foi publicada no Cloudflare a partir deste computador, que é Windows. Confira o que já está feito e continue dali. Não crie outro projeto nem outro banco.

- Repositório: https://github.com/josealencar1/guto-overgrips (branch `main`)
- Este roteiro: https://github.com/josealencar1/guto-overgrips/blob/main/docs/ROTEIRO-PC.md
- Loja: https://guto-overgrips.josecruzjvnq.workers.dev/
- Endereço antigo, no GitHub Pages, que leva para a loja: https://josealencar1.github.io/guto-overgrips/

## Regras

- O repositório é **público**. Emails, senhas, chaves, dados de clientes e o conteúdo do vault nunca vão para ele.
- Não peça, não leia e não anote o valor da `CHAVE_INSTALACAO`. O dono do computador digita.
- Não sobrescreva nada que já exista na pasta. Se houver um arquivo com o mesmo nome, mostre e pergunte.
- Mexa no Cloudflare só no projeto `guto-overgrips` e no banco dele. Se já existir um projeto com esse nome que não seja esta loja, pare e pergunte.
- Só diga que algo funciona depois de testar. Se falhar, mostre o erro.

## 1. Pastas

Trabalhe na pasta em que a sessão foi aberta. É a que o usuário já criou. Ela fica assim:

```
pasta-do-usuario/
├── CLAUDE.md   instruções lidas no começo de toda sessão
├── vault/      memória do projeto, aberta no Obsidian
└── codigo/     clone do repositório
```

O código fica fora do vault para o Obsidian não indexar `node_modules`.

Se o repositório já foi clonado em outro lugar deste computador, use esse clone: rode `git status`, preserve o que não foi enviado, rode `git pull` e anote o caminho em `Arquitetura.md`. Só clone se não existir:

```
git clone https://github.com/josealencar1/guto-overgrips codigo
```

## 2. Vault

Tudo em Markdown comum, com links `[[Nome da nota]]` e propriedades YAML no topo (`tipo`, `atualizado`, `tags`). Crie:

| Nota | O que guarda |
| --- | --- |
| `Início.md` | Resumo do projeto, situação atual, links para as outras notas |
| `Loja.md` | Como a loja funciona para o cliente |
| `Painel.md` | O que o painel faz e como usar |
| `Arquitetura.md` | Arquivos, servidor, banco e como publicar |
| `Segurança.md` | Contas, convites, sessão, limites. Nunca segredos |
| `Decisões.md` | Data, o que foi decidido e por quê |
| `Pendências.md` | Lista com `- [ ]` |
| `Pedidos do usuário.md` | O que ele pediu e as preferências dele |
| `Diário/AAAA-MM-DD.md` | O que foi feito em cada sessão |

Preencha com o que está em "Memória inicial", no `README.md` e no código. Confira no código antes de afirmar algo.

Depois crie o `CLAUDE.md` da pasta, curto, com:

- `@vault/Início.md` para carregar o resumo sozinho;
- no começo da sessão, ler `Pendências` e o último `Diário`, e abrir as outras notas conforme o assunto;
- no fim de cada tarefa, atualizar as notas afetadas, registrar decisões novas e escrever no `Diário`;
- corrigir a nota errada em vez de criar outra repetida;
- as regras do começo deste roteiro.

Diga ao usuário para abrir a pasta `vault` no Obsidian em **Abrir pasta como cofre**.

## 3. Cloudflare

Dentro da pasta do código. Pule o que já estiver pronto:

1. `npm install` e `npm test`. Os 15 testes precisam passar. O Node precisa ser 22 ou mais novo.
2. `npx wrangler whoami`. Sem login, rode `npx wrangler login` e espere o usuário autorizar no navegador. Se houver mais de uma conta, pergunte qual usar.
3. `npx wrangler deployments list` e `npx wrangler d1 list` mostram o que já existe. Depois do `git pull`, rode `npx wrangler deploy` para atualizar o mesmo projeto. O banco D1 só é criado se ainda não houver um. Se o wrangler gravar o ID do banco no `wrangler.jsonc`, faça commit e push só disso.
4. `npx wrangler secret list` mostra só os nomes. Se `CHAVE_INSTALACAO` não estiver lá, peça ao usuário para abrir um terminal na pasta do código e rodar `npx wrangler secret put CHAVE_INSTALACAO`, com uma senha aleatória de 16 caracteres ou mais, guardada num gerenciador de senhas. Espere ele confirmar.

## 4. Conferir no endereço publicado

- `/` abre com os 6 produtos e as fotos.
- `/painel/` mostra a tela de entrar.
- `/api/painel/catalogo` e `/api/pessoas/` respondem 401.
- No PowerShell, use `curl.exe` (e não `curl`) para ver os códigos de resposta.
- `/.dev.vars`, `/wrangler.jsonc`, `/src/worker.js` e `/docs/ROTEIRO-PC.md` respondem 404.

Não envie pedido de teste pela loja sem avisar: ele aparece no painel.

## 5. Contas (o usuário faz, você orienta)

Pergunte antes o que ele já fez.

1. Em `/painel/`, tocar em **Tenho um convite ou esqueci a senha** e criar a conta de desenvolvedor com o email dele. O código do convite é a `CHAVE_INSTALACAO`.
2. Em **Conta**, ligar a verificação em duas etapas.
3. Em **Pessoas**, liberar o email do dono da loja e mandar o link do convite só para ele.
4. Fazer um teste real: publicar um produto escondido, com foto, conferir a prévia e depois excluir.

## 6. Levar o endereço antigo para o novo

**Feito em 27/12/2026**, em `js/endereco.js`.

Só depois que o passo 4 passar e o usuário confirmar que o painel funciona:

1. No começo de `js/loja.js`, quando `location.hostname` for `josealencar1.github.io`, redirecione com `location.replace` para o endereço do Cloudflare, mantendo o `#` do link. A mesma página roda nos dois lugares, então a condição é obrigatória.
2. Teste, faça commit e push no `main`, rode `npx wrangler deploy` e confira os dois endereços.

Opcional: no Cloudflare, em **Settings → Builds** do projeto, o usuário pode conectar o repositório para que todo push no `main` publique sozinho. Sem isso, publicar é `npx wrangler deploy`.

## 7. Fechar

Atualize o vault com o endereço novo, a data e o que ficou pendente. Entregue ao usuário: link da loja, link do painel, o que foi testado e o que falta ele fazer.

---

## Memória inicial

**O projeto.** Loja de overgrips e acessórios para Beach Tennis, com entrega em Itupiranga e Marabá (PA). O cliente monta o pedido no site e envia pelo WhatsApp. O objetivo é que ele prefira pedir pelo site a chamar direto no WhatsApp.

**O que o usuário pediu**

- Melhorar o site inteiro, inclusive o visual, mantendo todas as funções e usando as fotos do repositório.
- Ver prévias antes de publicar mudanças visuais.
- Painel para adicionar produto e foto na seção certa, com posição, zoom, brilho, sombra e outros ajustes, legenda, título e prévia igual ao site, publicando na hora.
- Acesso só para ele (desenvolvedor) e para o dono, o mais seguro possível.
- Login que não sai sozinho e criação de conta para emails liberados por ele.
- Tudo no Cloudflare, sem se limitar a HTML.
- Sempre testar. Respostas em português, simples e diretas.

**Decisões**

- *Cloudflare Workers com D1:* o plano grátis do Supabase dele já estava no limite de projetos ativos e pausa por inatividade.
- *Fotos no D1:* dispensa ativar outro serviço.
- *Convite de uso único:* prova quem é a pessoa sem precisar de serviço de email.
- *`CHAVE_INSTALACAO`:* só cria ou recupera a conta de desenvolvedor. Sem ela, qualquer um que soubesse o email poderia criar a conta antes.
- *Senha:* o navegador deriva uma prova com PBKDF2 e o servidor guarda só o hash dela com sal.
- *Sessão:* cookie de 400 dias, renovado com o uso.
- *Pasta `dist/`:* só vai para o ar o que `src/montar.js` lista.
- *`dados/produtos.json`:* vale só na primeira vez e no GitHub Pages. Depois, o catálogo vive no banco.

**A confirmar com o usuário**

- Wilson Pro Comfort e Yonex têm branco e preto em estoque? As cores foram tiradas das fotos.
- A loja aceita cartão? Hoje aparecem Pix, Dinheiro e "Combinar no WhatsApp".

**Ainda não testado:** o site e o painel no Cloudflare real, em iPhone e o envio de uma mensagem pelo WhatsApp.
