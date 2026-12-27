/*
  Tudo o que dá para mudar no site, num lugar só. A loja mostra, o servidor confere e o painel
  monta os formulários a partir desta lista. Para criar um campo novo, basta acrescentar aqui
  e usar em js/pagina.js.
*/
globalThis.Site = (() => {
  'use strict';

  /* ---------- Limpeza de valores ---------- */
  const RUIM = /[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]+/g;
  const texto = (v, max) => typeof v === 'string' ? v.replace(/[\t\n]+/g, ' ').replace(RUIM, ' ').trim().slice(0, max) : '';
  const longo = (v, max) => typeof v === 'string' ? v.replace(/\r\n?/g, '\n').replace(RUIM, ' ').trim().slice(0, max) : '';
  const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
  const id = v => typeof v === 'string' && v.length <= 60 && ID.test(v) ? v : '';
  const COR = /^#[0-9a-f]{6}$/;
  const FOTO = /^[a-z0-9]+(-[a-z0-9]+)*(\.(jpg|png))?$/;
  const ehFoto = v => typeof v === 'string' && v.length <= 90 && FOTO.test(v);
  const limite = (v, a, b) => Math.min(b, Math.max(a, v));

  // Para onde um botão leva: uma parte da página, o WhatsApp, o Instagram ou um site https
  function destino(v) {
    v = texto(v, 300);
    if (['', 'wa', 'ig'].includes(v)) return v;
    if (/^#[a-z0-9]+(-[a-z0-9]+)*$/.test(v)) return v;
    try { const u = new URL(v); if (u.protocol === 'https:' && !u.username) return u.href; } catch { /* não é endereço */ }
    return null;
  }

  /* ---------- Jeitos de escrever um campo ---------- */
  const campo = tipo => (k, nome, padrao, mais) => ({ k, tipo, nome, padrao, ...mais });
  const T = campo('texto'), L = campo('longo'), B = campo('liga'), C = campo('cor'), E = campo('escolha'), N = campo('numero'),
    F = campo('foto'), G = campo('logo'), D = campo('destino'), I = campo('icone');
  const LISTA = (k, nome, itens, padrao, mais) => ({ k, tipo: 'lista', nome, itens, padrao, max: 8, ...mais });

  const FONTES = {
    saira: { nome: 'Saira', css: "Saira,'Arial Black',Arial,sans-serif", peso: 800, estilo: 'italic', escala: 1, aperto: '-.01em', linha: 1, largura: [.58, .71] },
    barlow: { nome: 'Barlow', css: "'Barlow Condensada','Arial Narrow',sans-serif", peso: 800, estilo: 'italic', escala: 1.28, aperto: '-.01em', linha: .92, largura: [.42, .46] },
    archivo: { nome: 'Archivo', css: "Archivo,'Arial Black',sans-serif", peso: 850, estilo: 'normal', escala: .92, aperto: '-.03em', linha: 1, largura: [.72, .91] },
    anton: { nome: 'Anton', css: "Anton,Impact,sans-serif", peso: 400, estilo: 'normal', escala: 1.16, aperto: '0', linha: 1.04, largura: [.48, .49] },
    unbounded: { nome: 'Unbounded', css: "Unbounded,'Arial Black',sans-serif", peso: 750, estilo: 'normal', escala: .8, aperto: '-.04em', linha: 1.06, largura: [.73, .87] },
    bricolage: { nome: 'Bricolage', css: "Bricolage,Arial,sans-serif", peso: 800, estilo: 'normal', escala: 1.06, aperto: '-.035em', linha: .98, largura: [.51, .59] }
  };
  const TEXTOS = {
    figtree: { nome: 'Figtree', css: 'Figtree,system-ui,sans-serif' },
    outfit: { nome: 'Outfit', css: 'Outfit,system-ui,sans-serif' },
    instrument: { nome: 'Instrument Sans', css: "'Instrument Sans',system-ui,sans-serif" },
    atkinson: { nome: 'Atkinson (mais legível)', css: 'Atkinson,system-ui,sans-serif' }
  };
  const nomes = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.nome]));

  // Combinações prontas de cores. O dono escolhe uma e ajusta o que quiser.
  const CORES = ['destaque', 'principal', 'escuro', 'faixa1', 'faixa2', 'faixa3', 'faixa4', 'letras', 'fundo', 'cartao'];
  const TEMAS = {
    original: ['Cores da marca', '#c9125f', '#006c9f', '#05324c', '#00a0d8', '#a3d04c', '#f58a34', '#d81870', '#06222f', '#ffffff', '#ffffff'],
    noite: ['Jogo noturno', '#dc2267', '#0a6d9c', '#03141d', '#19b3ea', '#b6e25a', '#ff9a45', '#ec2f80', '#eaf4f8', '#071d29', '#0d2b3b'],
    areia: ['Areia', '#b8471b', '#0b6478', '#16333b', '#38b2c4', '#e5c56a', '#ee8a4a', '#c64a2a', '#1d2b2e', '#fbf6ec', '#ffffff'],
    arena: ['Arena azul', '#0052cc', '#0a3d91', '#071f4a', '#36a2ff', '#d6ee4a', '#ffb02e', '#0052cc', '#0a1a33', '#ffffff', '#ffffff'],
    verao: ['Fim de tarde', '#d1380f', '#8a2a5b', '#3b1031', '#ff7a59', '#ffd166', '#ff9e3d', '#d6336c', '#2b1024', '#fffaf6', '#ffffff']
  };

  const ESTILOS = { claro: 'Clara', suave: 'Azul suave', escuro: 'Escura', cor: 'Colorida' };
  const FAIXAS = { faixa1: '1ª cor da faixa', faixa2: '2ª cor da faixa', faixa3: '3ª cor da faixa', faixa4: '4ª cor da faixa', escuro: 'Escuro', principal: 'Principal' };

  /* ---------- Os tópicos do painel ---------- */
  const TOPICOS = [
    { id: 'aparencia', grupo: 'Visual', nome: 'Cores e letras', icone: 'palette', ajuda: 'Escolha uma combinação pronta ou mude cor por cor. O texto em cima de cada cor se ajusta sozinho para continuar legível.', campos: [
      C('destaque', 'Botões de compra', '#c9125f', { bloco: 'Cores' }), C('principal', 'Abertura e títulos pequenos', '#006c9f'), C('escuro', 'Seções escuras', '#05324c'),
      C('faixa1', '1ª cor da faixa', '#00a0d8'), C('faixa2', '2ª cor da faixa', '#a3d04c'), C('faixa3', '3ª cor da faixa', '#f58a34'), C('faixa4', '4ª cor da faixa', '#d81870'),
      C('letras', 'Letras', '#06222f'), C('fundo', 'Fundo da página', '#ffffff'), C('cartao', 'Fundo dos cartões', '#ffffff'),
      E('titulos', 'Letra dos títulos', 'saira', { opcoes: nomes(FONTES), bloco: 'Letras' }),
      E('textos', 'Letra dos textos', 'figtree', { opcoes: nomes(TEXTOS) }),
      N('tamanho', 'Tamanho dos títulos', 100, { min: 75, max: 130, passo: 5, sufixo: '%' }),
      B('maiusculas', 'Títulos em maiúsculas', false),
      E('cantos', 'Cantos dos botões e cartões', 'suave', { opcoes: { reto: 'Retos', suave: 'Suaves', redondo: 'Redondos' }, bloco: 'Formas e movimento' }),
      E('animacao', 'Animações', 'completa', { opcoes: { completa: 'Completas', suave: 'Discretas', nenhuma: 'Sem animação' }, ajuda: 'Quem pede menos movimento no próprio celular vê o site parado, seja qual for a escolha.' })
    ] },
    { id: 'marca', grupo: 'Visual', nome: 'Nome e logo', icone: 'flag-banner', alvo: '.topo', ajuda: 'Use logo com fundo transparente (PNG ou WebP).', campos: [
      T('nome', 'Nome da loja', 'Guto Overgrips', { max: 40, obrigatorio: true }),
      G('simbolo', 'Símbolo do topo', 'logo-raquete', { vazio: 'Sem símbolo' }),
      G('escrita', 'Nome desenhado do topo', 'logo-nome', { vazio: 'Usar o nome da loja em texto' }),
      N('altura', 'Tamanho do logo no topo', 38, { min: 24, max: 56, passo: 1, sufixo: ' px' }),
      G('completo', 'Logo do rodapé', 'logo', { vazio: 'Sem logo no rodapé' })
    ] },
    { id: 'ordem', grupo: 'Visual', nome: 'Ordem da página', icone: 'rows', especial: 'ordem', ajuda: 'Suba, desça ou esconda qualquer parte da página. A abertura fica sempre no começo e o rodapé no fim.' },

    { id: 'aviso', grupo: 'Partes da página', nome: 'Faixa de aviso', icone: 'megaphone', alvo: '.faixa-aviso', ajuda: 'Uma linha no alto do site, boa para promoção, feriado ou novidade. Com mais de um aviso, eles se revezam.', campos: [
      B('ligado', 'Mostrar a faixa', false),
      LISTA('itens', 'Avisos', [T('texto', 'Aviso', '', { max: 90 })], [], { max: 5, novo: 'Outro aviso', titulo: 'texto' }),
      D('destino', 'Ao tocar, leva para', ''),
      E('cor', 'Cor', 'faixa2', { opcoes: FAIXAS })
    ] },
    { id: 'topo', grupo: 'Partes da página', nome: 'Menu do topo', icone: 'list', alvo: '.topo', campos: [
      LISTA('menu', 'Atalhos do menu', [T('nome', 'Nome', '', { max: 20 }), D('destino', 'Leva para', '#overgrips')],
        [['Wilson', '#wilson'], ['Head', '#head'], ['Premium', '#premium'], ['Acessórios', '#acessorios'], ['Sobre', '#sobre']].map(([nome, destino]) => ({ nome, destino })), { max: 7, novo: 'Outro atalho', titulo: 'nome' }),
      T('botao', 'Botão do pedido', 'Pedido', { max: 16, obrigatorio: true })
    ] },
    { id: 'abertura', grupo: 'Partes da página', nome: 'Abertura', icone: 'layout', alvo: '.hero', ajuda: 'A primeira coisa que o cliente vê.', campos: [
      T('titulo', 'Título', 'Performance e conforto extremo', { max: 70 }),
      T('grifo', 'Palavras com a fita colorida', 'conforto extremo', { max: 40, ajuda: 'Escreva um pedaço do título, igual ao que está em cima. Deixe vazio para não usar.' }),
      L('texto', 'Texto', 'Overgrips e acessórios para Beach Tennis, com entrega em Itupiranga e Marabá. Monte o pedido aqui e só confirme no WhatsApp.', { max: 240 }),
      T('botao1', 'Botão principal', 'Ver produtos', { max: 30, bloco: 'Botões' }), D('destino1', 'Leva para', '#overgrips'),
      T('botao2', 'Segundo botão', 'Falar no Zap', { max: 30 }), D('destino2', 'Leva para', 'wa'),
      LISTA('selos', 'Frases curtas', [I('icone', 'Ícone', 'shield-check'), T('texto', 'Texto', '', { max: 40 })],
        [{ icone: 'shield-check', texto: 'Produtos originais' }, { icone: 'map-pin', texto: 'Envio rápido' }], { max: 4, novo: 'Outra frase', titulo: 'texto', bloco: 'Frases curtas' }),
      E('modelo', 'Modelo', 'faixas', { opcoes: { faixas: 'Foto com faixas', cheia: 'Foto na tela toda', centro: 'Texto no centro' }, bloco: 'Foto' }),
      F('foto', 'Foto', { foto: 'areia', x: 12, y: 100, alt: 'Bolinha de Beach Tennis na areia' }),
      N('escurecer', 'Escurecer a foto', 45, { min: 0, max: 80, passo: 5, sufixo: '%', se: ['modelo', ['cheia', 'centro']] })
    ] },
    { id: 'atalhos', grupo: 'Partes da página', nome: 'Atalhos coloridos', icone: 'cursor-click', alvo: '.atalhos', bloco: 'Atalhos coloridos', ajuda: 'Ajudam quem não sabe qual escolher.', campos: [
      LISTA('itens', 'Atalhos', [I('icone', 'Ícone', 'star'), T('titulo', 'O que o cliente quer', '', { max: 36 }), T('texto', 'O que indicar', '', { max: 36 }), D('destino', 'Leva para', '#overgrips')],
        [['piggy-bank', 'Quero economizar', 'Wilson Profile', '#wilson'], ['drop', 'Minha mão sua muito', 'Head Perfurado', '#head'], ['crown', 'Quero o melhor', 'Linha Premium', '#premium'], ['hand', 'Cabo mais confortável', 'Spidergrip', '#acessorios']]
          .map(([icone, titulo, texto, destino]) => ({ icone, titulo, texto, destino })), { novo: 'Outro atalho', titulo: 'titulo' })
    ] },
    { id: 'categorias', grupo: 'Partes da página', nome: 'Categorias', icone: 'stack', especial: 'categorias', ajuda: 'Cada categoria é uma parte da página com seus produtos. Crie quantas precisar.' },
    { id: 'grip', grupo: 'Partes da página', nome: 'Animação do grip', icone: 'racquet', alvo: '#grip', bloco: 'Animação do grip', ajuda: 'A fita enrola no cabo da raquete conforme o cliente desce a página.', campos: [
      T('titulo', 'Título', 'Grip novo, mão firme', { max: 60 }),
      L('texto', 'Texto', 'O overgrip gasta, perde a aderência e começa a escorregar. Trocar leva poucos minutos e muda a sua pegada.', { max: 260 }),
      LISTA('itens', 'Vantagens', [T('titulo', 'Título', '', { max: 30 }), T('texto', 'Texto', '', { max: 110 })],
        [['Aderência', 'A raquete não gira na mão na hora do golpe.'], ['Mão seca', 'O material absorve o suor durante o jogo.'], ['Conforto', 'Pegada mais macia do primeiro ao último ponto.']].map(([titulo, texto]) => ({ titulo, texto })), { max: 4, novo: 'Outra vantagem', titulo: 'titulo' }),
      E('estilo', 'Fundo', 'claro', { opcoes: ESTILOS })
    ] },
    { id: 'passos', grupo: 'Partes da página', nome: 'Como pedir', icone: 'footprints', alvo: '#passos', bloco: 'Como pedir', campos: [
      T('titulo', 'Título', 'Pedir por aqui é mais rápido', { max: 60 }),
      LISTA('itens', 'Passos', [T('titulo', 'Título', '', { max: 40 }), T('texto', 'Texto', '', { max: 160 })],
        [['Monte o pedido', 'Preços, pacotes e total na tela, sem esperar resposta.'], ['Diga onde entregar', 'Nome, cidade e pagamento ficam salvos neste aparelho para a próxima compra.'], ['Envie no WhatsApp', 'A mensagem abre pronta. Você aperta enviar e a gente confirma frete e prazo.']].map(([titulo, texto]) => ({ titulo, texto })), { max: 5, novo: 'Outro passo', titulo: 'titulo' }),
      E('estilo', 'Fundo', 'suave', { opcoes: ESTILOS })
    ] },
    { id: 'sobre', grupo: 'Partes da página', nome: 'Sobre a loja', icone: 'storefront', alvo: '#sobre', bloco: 'Sobre a loja', campos: [
      T('titulo', 'Título', 'A Guto Overgrips', { max: 60 }),
      L('texto', 'Texto', 'Nosso objetivo é facilitar o seu acesso a produtos originais e de alta qualidade, para que você nunca fique na mão na hora de ir para a quadra. Todos os itens são **testados e aprovados** antes de chegarem até você.\n\nPaixão pelo esporte, entregando qualidade para a galera de Itupiranga e Marabá.', { max: 900, linhas: 7, ajuda: 'Pule uma linha para separar parágrafos. Use **duas estrelas** para negrito.' }),
      LISTA('itens', 'Destaques', [I('icone', 'Ícone', 'star'), T('texto', 'Texto', '', { max: 40 })],
        [['shield-check', 'Material durável'], ['hand', 'Conforto superior'], ['drop', 'Absorção de suor'], ['tennis-ball', 'Melhor desempenho']].map(([icone, texto]) => ({ icone, texto })), { max: 6, novo: 'Outro destaque', titulo: 'texto' }),
      F('foto', 'Foto', { foto: 'quadra', x: 62, y: 50, alt: 'Jogadora de Beach Tennis preparando o saque na quadra' }),
      E('lado', 'Lado da foto', 'esquerda', { opcoes: { esquerda: 'Esquerda', direita: 'Direita' }, ajuda: 'No celular a foto fica sempre em cima.' })
    ] },
    { id: 'depoimentos', grupo: 'Partes da página', nome: 'Depoimentos', icone: 'quotes', alvo: '#depoimentos', bloco: 'Depoimentos', ajuda: 'Coloque só o que clientes de verdade escreveram, com a permissão deles. Sem nenhum depoimento, esta parte não aparece.', campos: [
      T('titulo', 'Título', 'Quem joga, aprova', { max: 60 }),
      LISTA('itens', 'Depoimentos', [L('texto', 'O que a pessoa disse', '', { max: 280 }), T('nome', 'Nome', '', { max: 40 }), T('detalhe', 'Detalhe', '', { max: 40, dica: 'Ex.: Marabá' })], [], { max: 9, novo: 'Outro depoimento', titulo: 'nome' })
    ] },
    { id: 'perguntas', grupo: 'Partes da página', nome: 'Perguntas', icone: 'question', alvo: '#perguntas', bloco: 'Perguntas', campos: [
      T('titulo', 'Título', 'Perguntas de quem compra', { max: 60 }),
      LISTA('itens', 'Perguntas', [T('p', 'Pergunta', '', { max: 100 }), L('r', 'Resposta', '', { max: 500 })], [
        ['Como eu faço o pedido?', 'Escolha os produtos, abra o pedido, preencha seu nome e a cidade e toque em enviar. O WhatsApp abre com tudo escrito e a gente confirma.'],
        ['Onde vocês entregam?', 'Em Itupiranga e Marabá. Se você é de outra cidade, marque **Outra cidade** no pedido e a gente vê se consegue enviar.'],
        ['Quanto custa o frete?', 'O frete e o prazo são confirmados na conversa do WhatsApp, de acordo com o seu endereço.'],
        ['Como posso pagar?', 'Com Pix ou dinheiro. Se preferir de outro jeito, marque **Combinar no WhatsApp**.']
      ].map(([p, r]) => ({ p, r })), { max: 12, novo: 'Outra pergunta', titulo: 'p' })
    ] },
    { id: 'chamada', grupo: 'Partes da página', nome: 'Chamada final', icone: 'lightning', alvo: '#chamada', bloco: 'Chamada final', campos: [
      T('titulo', 'Título', 'Pronto para melhorar seu jogo?', { max: 60 }),
      L('texto', 'Texto', 'Não deixe o suor atrapalhar seu ponto decisivo. Garanta já seu grip novo e sinta a diferença na próxima partida.', { max: 240 }),
      T('botao1', 'Botão principal', 'Montar meu pedido', { max: 30, bloco: 'Botões' }), D('destino1', 'Leva para', '#overgrips'),
      T('botao2', 'Segundo botão', 'Pedir ajuda no Zap', { max: 30 }), D('destino2', 'Leva para', 'wa'),
      T('mensagem', 'Mensagem que já vem escrita no WhatsApp', 'Olá! Quero melhorar meu jogo, poderia me mostrar as opções de overgrips?', { max: 160 }),
      E('cor', 'Cor do fundo', 'faixa2', { opcoes: FAIXAS, bloco: 'Cor' })
    ] },
    { id: 'livres', grupo: 'Partes da página', nome: 'Blocos extras', icone: 'plus', ajuda: 'Crie partes novas do seu jeito: torneio, parceria, promoção, evento. Depois escolha a posição em Ordem da página.', campos: [
      LISTA('itens', 'Blocos', [T('titulo', 'Título', '', { max: 70 }), L('texto', 'Texto', '', { max: 700, linhas: 5, ajuda: 'Pule uma linha para separar parágrafos. Use **duas estrelas** para negrito.' }),
        F('foto', 'Foto', { foto: '', x: 50, y: 50, alt: '' }, { opcional: true }), E('estilo', 'Fundo', 'claro', { opcoes: ESTILOS }),
        T('botao', 'Botão', '', { max: 30 }), D('destino', 'Leva para', 'wa')], [], { max: 8, novo: 'Novo bloco', titulo: 'titulo', comId: 'l' })
    ] },
    { id: 'rodape', grupo: 'Partes da página', nome: 'Rodapé', icone: 'arrow-down', alvo: '.rodape', campos: [
      T('texto', 'Frase', 'Performance e conforto para jogadores de todos os níveis.', { max: 140 }),
      LISTA('links', 'Atalhos', [T('nome', 'Nome', '', { max: 30 }), D('destino', 'Leva para', '#overgrips')],
        [['Linha Wilson', '#wilson'], ['Linha Head', '#head'], ['Linha Premium', '#premium'], ['Acessórios', '#acessorios'], ['Sobre', '#sobre']].map(([nome, destino]) => ({ nome, destino })), { novo: 'Outro atalho', titulo: 'nome' }),
      T('entregas', 'Onde entrega', 'Entregas em Itupiranga e Marabá, Pará', { max: 80 }),
      T('horario', 'Horário de atendimento', '', { max: 80, dica: 'Ex.: Segunda a sábado, das 8h às 18h' }),
      T('direitos', 'Última linha', 'Todos os direitos reservados.', { max: 100 })
    ] },

    { id: 'contato', grupo: 'Loja', nome: 'WhatsApp e redes', icone: 'whatsapp-logo', alvo: '.rodape-contato', campos: [
      { k: 'whatsapp', tipo: 'telefone', nome: 'WhatsApp que recebe os pedidos', padrao: '5594988129311', ajuda: 'Com DDD. Todos os botões do site mudam juntos.' },
      T('instagram', 'Instagram', 'guto_overgrips', { max: 30, arroba: true, dica: 'guto_overgrips' }),
      B('ligado', 'Mostrar o botão flutuante de dúvidas', true, { bloco: 'Botão flutuante de dúvidas' }),
      T('titulo', 'Título', 'Dúvidas?', { max: 40 }), T('texto', 'Texto', 'Toque numa pergunta ou chame a gente direto.', { max: 100 }),
      LISTA('itens', 'Perguntas prontas', [T('texto', 'O que aparece', '', { max: 50 }), T('mensagem', 'O que vai escrito no WhatsApp', '', { max: 160 })],
        [{ texto: 'Qual overgrip escolher?', mensagem: 'Olá! Qual overgrip você me indica?' }, { texto: 'Como funciona a entrega?', mensagem: 'Olá! Como funciona a entrega na minha cidade?' }], { max: 5, novo: 'Outra pergunta', titulo: 'texto' }),
      T('botao', 'Botão', 'Iniciar conversa', { max: 30 })
    ] },
    { id: 'pedido', grupo: 'Loja', nome: 'Tela do pedido', icone: 'receipt', alvo: 'pedido', campos: [
      B('pausado', 'Pausar os pedidos', false, { ajuda: 'O site continua aberto, mas ninguém consegue enviar pedido. Bom para férias ou falta de estoque.' }),
      T('pausadoTexto', 'Recado durante a pausa', 'Estamos em pausa e voltamos logo. Se for urgente, chame no WhatsApp.', { max: 140, se: ['pausado', [true]] }),
      T('titulo', 'Título', 'Seu pedido', { max: 30, bloco: 'Textos' }),
      T('enviar', 'Botão de enviar', 'Enviar pedido no WhatsApp', { max: 36, obrigatorio: true }),
      T('rodape', 'Frase embaixo do botão', 'Frete e prazo a gente confirma na conversa.', { max: 90 }),
      T('saudacao', 'Começo da mensagem no WhatsApp', 'Olá! Montei este pedido no site', { max: 90, obrigatorio: true }),
      T('final', 'Fim da mensagem no WhatsApp', 'Pode me confirmar o frete e o prazo?', { max: 140 }),
      B('exigirEndereco', 'Endereço obrigatório', false, { bloco: 'Opções' }),
      B('direto', 'Mostrar "Pedir só este no WhatsApp" nos produtos', true, { ajuda: 'Esse atalho pula a tela do pedido, então a compra não aparece em Pedidos.' })
    ] },
    { id: 'google', grupo: 'Loja', nome: 'Google e compartilhamento', icone: 'globe', ajuda: 'Como o site aparece na busca e quando alguém manda o link no WhatsApp.', campos: [
      T('titulo', 'Título', 'Guto Overgrips | Overgrips e acessórios para Beach Tennis', { max: 70, obrigatorio: true }),
      L('descricao', 'Descrição', 'Overgrips Wilson, Head e Yonex e acessórios para Beach Tennis, com entrega em Itupiranga e Marabá. Monte seu pedido no site e confirme pelo WhatsApp.', { max: 180 }),
      G('imagem', 'Imagem do link', 'compartilhar.jpg', { capa: true, ajuda: 'Melhor deitada, com 1200 x 630.' })
    ] }
  ];
  const porId = Object.fromEntries(TOPICOS.map(t => [t.id, t]));

  /* ---------- Categorias ---------- */
  const CATEGORIA = [
    T('nome', 'Nome', '', { max: 40, obrigatorio: true }), L('texto', 'Texto', '', { max: 220 }),
    E('estilo', 'Fundo', 'claro', { opcoes: ESTILOS }), E('colunas', 'Produtos por linha no computador', '3', { opcoes: { 2: '2 grandes', 3: '3', 4: '4 pequenos' } }),
    B('breve', 'Mostrar um cartão de novidades no fim', false),
    ...[T('breveTitulo', 'Título do cartão', 'Novidades em breve', { max: 40 }), T('breveTexto', 'Texto do cartão', '', { max: 160 }), T('breveBotao', 'Botão do cartão', 'Perguntar', { max: 24 }),
      D('breveDestino', 'Leva para', 'wa'), T('breveMensagem', 'Mensagem que já vem escrita no WhatsApp', '', { max: 160 })].map(c => ({ ...c, se: ['breve', [true]] }))
  ];
  const CATEGORIAS = [
    { id: 'overgrips', nome: 'Overgrips', texto: 'Escolha a marca e o tamanho do pacote. Quanto maior o pacote, menos você paga por unidade.', estilo: 'claro', colunas: '2' },
    { id: 'premium', nome: 'Linha Premium', texto: 'O máximo em aderência, sensibilidade e durabilidade. Usado pelos profissionais.', estilo: 'escuro', colunas: '3', breve: true, breveTitulo: 'Novidades em breve', breveTexto: 'Estamos buscando novos modelos premium para trazer para você. Procura algum específico?', breveBotao: 'Perguntar', breveDestino: 'wa', breveMensagem: 'Olá! Estou procurando um modelo de overgrip que não vi no site.' },
    { id: 'acessorios', nome: 'Acessórios', texto: 'Pequenos detalhes que fazem grande diferença na sua rotina no Beach Tennis.', estilo: 'claro', colunas: '3', breve: true, breveTitulo: 'Mais acessórios em breve', breveTexto: 'As novidades aparecem primeiro no nosso Instagram.', breveBotao: 'Seguir', breveDestino: 'ig' }
  ];
  const ORDEM = ['atalhos', 'overgrips', 'grip', 'premium', 'acessorios', 'passos', 'depoimentos', 'sobre', 'perguntas', 'chamada'];
  const FIXOS = TOPICOS.filter(t => t.bloco).map(t => t.id);

  /* ---------- Conferência ---------- */
  const clonar = v => JSON.parse(JSON.stringify(v));
  function valor(c, v) {
    const padrao = () => clonar(c.padrao);
    if (v === undefined || v === null) return padrao();
    switch (c.tipo) {
      case 'texto': { const t = texto(c.arroba ? String(v).replace(/^.*instagram\.com\//i, '').replace(/[@/\s]|\?.*$/g, '') : v, c.max || 80); return c.arroba && !/^[\w.]*$/.test(t) ? padrao() : t || (c.obrigatorio ? padrao() : ''); }
      case 'longo': return longo(v, c.max || 400);
      case 'liga': return v === true;
      case 'cor': { const h = String(v).toLowerCase(); return COR.test(h) ? h : padrao(); }
      case 'escolha': return Object.hasOwn(c.opcoes, String(v)) ? String(v) : padrao();
      case 'numero': { const n = Number(v); return Number.isFinite(n) ? limite(Math.round(n * 100) / 100, c.min, c.max) : padrao(); }
      case 'icone': return Object.hasOwn(Icones.D, String(v)) ? String(v) : padrao();
      case 'destino': { const d = destino(v); return d === null ? padrao() : d; }
      case 'logo': return v === '' || ehFoto(v) ? v : padrao();
      case 'telefone': { let n = String(v).replace(/\D/g, ''); if (n.length === 10 || n.length === 11) n = '55' + n; return /^\d{12,15}$/.test(n) ? n : padrao(); }
      case 'foto': {
        if (typeof v !== 'object' || (v.foto !== '' && !ehFoto(v.foto))) return padrao();
        const p = n => Number.isFinite(Number(n)) ? limite(Math.round(Number(n)), 0, 100) : 50;
        return { foto: v.foto, x: p(v.x), y: p(v.y), alt: texto(v.alt, 120) };
      }
      case 'lista': {
        if (!Array.isArray(v)) return padrao();
        const vistos = new Set();
        return v.filter(x => x && typeof x === 'object').slice(0, c.max).map((x, i) => {
          const r = objeto(c.itens, x, true);
          if (c.comId) { let d = id(x.id).startsWith(c.comId + '-') ? x.id : `${c.comId}-${i + 1}`; while (vistos.has(d)) d += '-2'; vistos.add(d); r.id = d; }
          return r;
        });
      }
    }
  }

  const objeto = (campos, v) => Object.fromEntries(campos.map(c => [c.k, valor(c, v?.[c.k])]));

  function categorias(v) {
    const vistos = new Set(FIXOS);
    const lista = (Array.isArray(v) ? v : CATEGORIAS).slice(0, 12).map(x => {
      const d = id(x?.id);
      if (!d || vistos.has(d) || !texto(x.nome, 40)) return null;
      vistos.add(d);
      return { id: d, ...objeto(CATEGORIA, x) };
    }).filter(Boolean);
    return lista.length ? lista : categorias(CATEGORIAS);
  }

  // Toda parte da página aparece uma vez. O que é novo entra perto dos parecidos.
  function ordem(v, cats, livres) {
    const existe = new Set([...FIXOS, ...cats.map(c => c.id), ...livres.map(l => l.id)]);
    const r = [];
    for (const o of Array.isArray(v) ? v : ORDEM.map(d => ({ id: d, ver: true }))) if (o && existe.delete(o.id)) r.push({ id: o.id, ver: o.ver !== false });
    const ehCat = d => cats.some(c => c.id === d);
    for (const d of existe) {
      let onde = r.length;
      if (ehCat(d)) onde = r.findLastIndex(o => ehCat(o.id)) + 1 || r.length;
      else if (r.at(-1)?.id === 'chamada') onde--;
      r.splice(onde, 0, { id: d, ver: true });
    }
    return r;
  }

  function normalizar(s) {
    const r = {};
    for (const t of TOPICOS) if (t.campos) r[t.id] = objeto(t.campos, s?.[t.id]);
    r.categorias = categorias(s?.categorias);
    r.ordem = ordem(s?.ordem, r.categorias, r.livres.itens);
    return r;
  }

  /* ---------- Cores que sempre dão leitura ---------- */
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const hex = c => '#' + c.map(x => Math.round(limite(x, 0, 255)).toString(16).padStart(2, '0')).join('');
  const brilho = h => { const [r, g, b] = rgb(h).map(x => (x /= 255) <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
  const contraste = (a, b) => { const [x, y] = [brilho(a), brilho(b)].sort((m, n) => n - m); return (x + .05) / (y + .05); };
  const misturar = (a, b, q) => hex(rgb(a).map((x, i) => x + (rgb(b)[i] - x) * q));
  // Texto em cima de uma cor: branco, a tinta da marca ou, nos tons médios, preto
  const sobre = (fundo, escuro = '#06222f') => ['#ffffff', escuro].find(c => contraste(fundo, c) >= 4.5) || '#000000';
  const extremo = fundo => contraste(fundo, '#000000') >= contraste(fundo, '#ffffff') ? '#000000' : '#ffffff';
  // Puxa a cor para o claro ou o escuro até dar para ler em todos os fundos pedidos
  function legivel(cor, ...fundos) {
    const alvo = extremo(fundos[0]);
    let c = cor;
    for (let q = .05; q < 1.01 && fundos.some(f => contraste(c, f) < 4.5); q += .05) c = misturar(cor, alvo, Math.min(q, 1));
    return c;
  }
  // Variação de um fundo que ainda deixa ler o texto do fundo original
  function tom(fundo, cor, q) {
    const texto = extremo(fundo);
    let c = misturar(fundo, cor, q);
    while (contraste(c, texto) < 4.5 && q > .004) c = misturar(fundo, cor, q /= 2);
    return contraste(c, texto) < 4.5 ? fundo : c;
  }

  // Variáveis de CSS a partir das escolhas de aparência
  function variaveis(site) {
    const a = site.aparencia, f = FONTES[a.titulos], letras = legivel(a.letras, a.fundo), claro = brilho(a.fundo) > .3;
    const letrasCartao = legivel(a.letras, a.cartao), toque = tom(a.cartao, letrasCartao, .06), marcado = tom(a.cartao, a.faixa1, .14), [rBotao, rCampo, rCartao] = { reto: [0, 0, 0], suave: [10, 10, 16], redondo: [99, 18, 28] }[a.cantos];
    // Largura da palavra mais comprida da abertura, para o título nunca passar da tela
    const largo = Math.max(1, ...site.abertura.titulo.split(/\s+/).map(p => p.length)) * f.largura[a.maiusculas ? 1 : 0] + .4;
    const suave = misturar(a.fundo, a.faixa1, claro ? .13 : .16);
    const v = {
      '--tinta': letras, '--papel': a.fundo, '--cartao': a.cartao, '--tinta-cartao': legivel(letrasCartao, a.cartao, toque, marcado),
      '--tinta-2': legivel(misturar(letras, a.fundo, .3), a.fundo), '--tinta-cartao-2': legivel(misturar(letrasCartao, a.cartao, .3), a.cartao, toque, marcado),
      '--linha': misturar(a.fundo, letras, .15), '--linha-cartao': misturar(a.cartao, letrasCartao, .15), '--borda': misturar(a.cartao, letrasCartao, .4),
      '--suave': suave, '--sobre-suave': legivel(letras, suave), '--toque': toque, '--marcado': marcado,
      '--mar': a.principal, '--mar-texto': legivel(a.principal, a.fundo), '--mar-cartao': legivel(a.principal, a.cartao), '--mar-suave': legivel(a.principal, suave),
      '--destaque-cartao': legivel(a.destaque, a.cartao),
      '--rosa': a.destaque, '--rosa-2': misturar(a.destaque, '#000000', .16), '--fundo': a.escuro,
      '--azul': a.faixa1, '--lima': a.faixa2, '--laranja': a.faixa3, '--pink': a.faixa4,
      '--sobre-mar': sobre(a.principal), '--sobre-rosa': sobre(a.destaque), '--sobre-fundo': sobre(a.escuro), '--sobre-azul': sobre(a.faixa1), '--sobre-lima': sobre(a.faixa2), '--sobre-laranja': sobre(a.faixa3), '--sobre-pink': sobre(a.faixa4),
      '--titulo': f.css, '--titulo-peso': f.peso, '--titulo-estilo': f.estilo, '--titulo-aperto': f.aperto, '--titulo-linha': f.linha,
      '--escala': Math.round(f.escala * a.tamanho) / 100, '--largo': largo.toFixed(2), '--caixa': a.maiusculas ? 'uppercase' : 'none', '--corpo': TEXTOS[a.textos].css,
      '--r-bt': `${rBotao}px`, '--r': `${rCampo}px`, '--r-c': `${rCartao}px`, '--logo': `${site.marca.altura}px`
    };
    return v;
  }
  const foco = (alvo, f) => f.foto ? `${alvo} img{object-position:${f.x}% ${f.y}%}` : '';
  const css = site => `:root{color-scheme:${brilho(site.aparencia.fundo) > .3 ? 'light' : 'dark'};--escurecer:${site.abertura.escurecer / 100};${Object.entries(variaveis(site)).map(([k, v]) => `${k}:${v}`).join(';')}}` +
    foco('.hero-foto', site.abertura.foto) + foco('.sobre-foto', site.sobre.foto) + site.livres.itens.map(l => foco(`#${l.id} .livre-foto`, l.foto)).join('');

  // Tudo que tem endereço próprio na página, para os campos "leva para"
  function lugares(c) {
    const s = c.site, nomesCat = Object.fromEntries(s.categorias.map(x => [x.id, x.nome]));
    const livres = Object.fromEntries(s.livres.itens.map(x => [x.id, x.titulo || 'Bloco extra']));
    return [
      { grupo: 'Partes da página', itens: [['#inicio', 'Começo da página'], ...s.ordem.map(o => [`#${o.id}`, nomesCat[o.id] || livres[o.id] || porId[o.id].bloco])] },
      { grupo: 'Produtos', itens: c.produtos.map(p => [`#${p.ancora || 'produto-' + p.id}`, p.nome]) },
      { grupo: 'Fora do site', itens: [['wa', 'WhatsApp da loja'], ['ig', 'Instagram da loja'], ['https', 'Outro endereço']] }
    ];
  }
  const nomeBloco = (site, d) => site.categorias.find(c => c.id === d)?.nome || (site.livres.itens.find(l => l.id === d) ? site.livres.itens.find(l => l.id === d).titulo || 'Bloco extra' : porId[d]?.bloco);

  return { TOPICOS, porId, CATEGORIA, FONTES, TEXTOS, TEMAS, CORES, FIXOS, texto, longo, id, ehFoto, valor, objeto, normalizar, variaveis, css, brilho, contraste, sobre, lugares, nomeBloco, clonar };
})();
