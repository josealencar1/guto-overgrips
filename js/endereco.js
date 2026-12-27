// Quem abre o endereço antigo, no GitHub Pages, vai para a loja nova na mesma parte da página.
// Os mesmos arquivos rodam nos dois lugares, então só vale quando o endereço é o antigo.
(() => {
  'use strict';
  const NOVO = 'https://guto-overgrips.josecruzjvnq.workers.dev';
  if (location.hostname !== 'josealencar1.github.io') return;
  const caminho = location.pathname.replace(/^\/guto-overgrips(?=\/|$)/, '').replace(/index\.html$/, '') || '/';
  document.documentElement.hidden = true; // não deixa a loja antiga piscar na troca
  location.replace(NOVO + caminho + location.search + location.hash);
})();
