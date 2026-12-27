/*
  CATÁLOGO DA LOJA: é só este arquivo que você precisa editar.

  - Preço: use ponto no lugar da vírgula (19.99 = R$ 19,99).
  - Produto esgotado: coloque  esgotado: true  dentro do pacote.
  - Fotos: ficam em img/site/, em dois tamanhos (nome-480.webp e nome-960.webp).
    No campo "foto" vai só o nome, sem o tamanho.
  - "id" não pode repetir. Depois de publicado, evite trocar.
*/
window.LOJA = {
  whatsapp: '5594988129311',

  // Opções que aparecem na hora de fechar o pedido
  cidades: ['Itupiranga', 'Marabá'],
  pagamentos: ['Pix', 'Dinheiro', 'Combinar no WhatsApp'],

  // Produto sugerido dentro do pedido quando o cliente ainda não colocou
  sugestao: 'chaveiro',

  produtos: [
    {
      id: 'wilson-profile', secao: 'overgrips', ancora: 'wilson',
      nome: 'Wilson Profile', chamada: 'Melhor custo-benefício',
      texto: 'Aderência em todas as condições e excelente durabilidade. O equilíbrio entre preço e tempo de uso.',
      padrao: 'wilson-profile-3',
      pacotes: [
        { id: 'wilson-profile-1', rotulo: '1 unidade', unidades: 1, preco: 19.99, foto: 'wilson-1', frase: 'o Wilson Profile 1 unidade' },
        { id: 'wilson-profile-3', rotulo: '3 unidades', unidades: 3, preco: 49.99, foto: 'wilson-3', frase: 'o Wilson Profile 3 unidades' },
        { id: 'wilson-profile-12', rotulo: '12 unidades', unidades: 12, preco: 169.99, foto: 'wilson-12', brinde: 'Brinde exclusivo', frase: 'a Caixa Wilson Profile 12 unid' }
      ]
    },
    {
      id: 'head-perfurado', secao: 'overgrips', ancora: 'head',
      nome: 'Head Perfurado', chamada: 'Para mão que sua muito',
      texto: 'As perfurações absorvem mais suor e deixam a mão mais fresca. A raquete fica seca e firme.',
      padrao: 'head-perfurado-3',
      pacotes: [
        { id: 'head-perfurado-1', rotulo: '1 unidade', unidades: 1, preco: 19.99, foto: 'head-1', frase: 'o Head Perfurado 1 unidade' },
        { id: 'head-perfurado-3', rotulo: '3 unidades', unidades: 3, preco: 49.99, foto: 'head-3', frase: 'o Head Perfurado 3 unidades' },
        { id: 'head-perfurado-12', rotulo: '12 unidades', unidades: 12, preco: 169.99, foto: 'head-12', brinde: 'Brinde exclusivo', frase: 'a Caixa Head Perfurado 12 unid' }
      ]
    },
    {
      id: 'wilson-pro-comfort', secao: 'premium',
      nome: 'Wilson Pro Comfort', chamada: 'Embalagem com 3 unidades',
      texto: 'Aderência em todas as condições, absorção de suor e excelente durabilidade.',
      cores: ['Branco', 'Preto'],
      pacotes: [
        { id: 'wilson-pro-comfort-3', rotulo: '3 unidades', unidades: 3, preco: 74.99, foto: 'pro-comfort', frase: 'o Wilson Pro Comfort 3 unid' }
      ]
    },
    {
      id: 'yonex-super-grap', secao: 'premium',
      nome: 'Yonex Super Grap', chamada: 'Embalagem com 3 unidades (AC102)',
      texto: 'Aderência em todas as condições, absorção de suor e excelente durabilidade.',
      cores: ['Branco', 'Preto'],
      pacotes: [
        { id: 'yonex-super-grap-3', rotulo: '3 unidades', unidades: 3, preco: 74.99, foto: 'yonex', frase: 'o Yonex Super Grap 3 unid' }
      ]
    },
    {
      id: 'spidergrip', secao: 'acessorios',
      nome: 'Spidergrip', chamada: 'Kit especial com brinde',
      texto: 'Melhora a ergonomia e dá mais conforto na pegada do cabo da sua raquete.',
      pacotes: [
        { id: 'spidergrip-1', unidades: 1, preco: 79.99, foto: 'spidergrip', brinde: 'Brinde exclusivo', frase: 'o Spidergrip + Brinde' }
      ]
    },
    {
      id: 'chaveiro', secao: 'acessorios',
      nome: 'Chaveiro', chamada: 'Bolinha de Beach Tennis',
      texto: 'Para enfeitar a raqueteira, a mochila ou as chaves do carro.',
      pacotes: [
        { id: 'chaveiro-1', unidades: 1, preco: 14.99, foto: 'chaveiro', frase: 'o Chaveiro' }
      ]
    }
  ]
};
