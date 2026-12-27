# Guto Overgrips

Loja de overgrips e acessórios para Beach Tennis, com painel para o dono. O cliente monta o pedido no site e envia pronto pelo WhatsApp. Roda no Cloudflare Workers, com banco D1.

## Colocar no ar (uma vez só)

1. No [Cloudflare](https://dash.cloudflare.com), abra **Workers & Pages**, **Create**, **Import a repository** e escolha este repositório. Mantenha o nome `guto-overgrips` e o comando de deploy `npx wrangler deploy`. O banco é criado sozinho.
2. No projeto criado, abra **Settings**, **Variables and Secrets**, **Add**. Tipo **Secret**, nome `CHAVE_INSTALACAO`, e no valor uma senha longa e aleatória (16 caracteres ou mais). Guarde num gerenciador de senhas e não mande para ninguém.
3. Abra `https://SEU-ENDERECO/painel/`, toque em **Tenho um convite ou esqueci a senha** e crie sua conta de desenvolvedor usando essa chave como código do convite.
4. Em **Pessoas**, libere o email do dono e mande para ele o link do convite.

Com o repositório ligado em **Settings**, **Builds**, todo commit no `main` atualiza o site sozinho. Sem isso, publique com `npx wrangler deploy`. O que é publicado pelo painel fica no banco e não é apagado por nenhum dos dois.

O endereço antigo, no GitHub Pages, só leva para a loja nova (`js/endereco.js`).

## Acesso ao painel

- Só cria conta quem tem o email liberado e um convite, que vale 7 dias e uma única vez.
- O login não cai sozinho. Termina quando a pessoa sai, troca a senha em outro aparelho ou é removida.
- Dono esqueceu a senha: em **Pessoas**, gere um **Link para nova senha**.
- Desenvolvedor esqueceu a senha: crie a conta de novo com o mesmo email e a `CHAVE_INSTALACAO`.
- Ligue a **verificação em duas etapas** em **Sua conta**.

## Mexer no código

- `npm install` e `npm run dev` para rodar no computador (crie um arquivo `.dev.vars` com `CHAVE_INSTALACAO="..."`).
- `npm test` testa o servidor.

| Pasta | O que tem |
| --- | --- |
| `index.html`, `css/`, `js/` | A loja |
| `js/site.js` | Tudo o que o painel pode editar no site: textos, cores, letras, ordem. Loja, painel e servidor leem dali |
| `painel/` | O painel, a edição do site e o editor de foto |
| `src/` | O servidor: contas, catálogo, fotos e pedidos |
| `dados/produtos.json` | Catálogo inicial, usado só na primeira vez |
| `img/site/` | Fotos do catálogo inicial |
| `docs/ROTEIRO-PC.md` | Roteiro para publicar pelo computador e montar a memória do projeto |

Ícones: Phosphor Icons (MIT). QR code: qrcode-generator (MIT). Fontes: todas OFL, com as licenças em `fonts/`.
