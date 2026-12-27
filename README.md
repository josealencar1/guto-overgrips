# Guto Overgrips

Loja de overgrips e acessórios para Beach Tennis. O cliente monta o pedido no site e envia pronto pelo WhatsApp. É um site estático, sem instalação: basta publicar os arquivos (GitHub Pages).

## Mudar preço, produto ou telefone

Tudo fica em `js/produtos.js`:

- **Preço:** altere `preco` (use ponto: `19.99`).
- **Esgotado:** coloque `esgotado: true` dentro do pacote.
- **Cores, cidades de entrega e formas de pagamento:** listas `cores`, `cidades` e `pagamentos`.
- **WhatsApp:** `whatsapp`, com 55 + DDD + número. O número também aparece escrito no `index.html` (contato do rodapé).

## Fotos

As fotos originais estão em `img/`. O site usa as versões leves de `img/site/`, quadradas e em dois tamanhos: `nome-480.webp` e `nome-960.webp`.

## Arquivos

- `index.html`: textos e estrutura
- `css/estilo.css`: visual
- `js/produtos.js`: catálogo
- `js/loja.js`: carrinho, formulário e mensagem do WhatsApp

Ícones: Phosphor Icons (MIT). Fontes: Saira e Figtree (OFL, licenças em `fonts/`).
