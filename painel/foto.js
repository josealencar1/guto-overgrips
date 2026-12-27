/* Editor de foto: enquadramento e luz, tudo feito no aparelho. */
window.Foto = (() => {
  'use strict';
  const LADO = 960;
  const AJUSTES = { brilho: 0, contraste: 0, sombras: 0, claros: 0, cor: 0, calor: 0, nitidez: 0, borda: 0 };
  const PADRAO = { zoom: 1, x: 0, y: 0, giro: 0, espelho: false, fundo: 'desfocado', ...AJUSTES };
  const limitar = (v, a, b) => Math.min(b, Math.max(a, v));

  function tela(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }

  // Redesenhar num canvas também apaga o local e os dados da câmera que vêm escondidos na foto
  async function abrir(origem) {
    const daqui = typeof origem === 'string';
    if (!daqui && origem.size > 30 * 1024 * 1024) throw new Error('Foto muito pesada. O limite é 30 MB.');
    const url = daqui ? origem : URL.createObjectURL(origem);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      let w = img.naturalWidth, h = img.naturalHeight;
      if (!w || !h) throw 0;
      const f = Math.min(1, 2200 / Math.max(w, h));
      w = Math.round(w * f); h = Math.round(h * f);
      const c = tela(w, h);
      c.getContext('2d').drawImage(img, 0, 0, w, h);
      return c;
    } catch { throw new Error('Não deu para abrir essa foto. Use JPG, PNG ou WebP.'); }
    finally { if (!daqui) URL.revokeObjectURL(url); }
  }

  // zoom 1 = foto preenche o quadro; x e y = deslocamento do centro, em fração do quadro
  function desenhar(alvo, fonte, e) {
    const L = alvo.width, c = alvo.getContext('2d', { willReadFrequently: true });
    const base = L / Math.min(fonte.width, fonte.height), s = base * e.zoom;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = 'high';
    if (e.fundo === 'desfocado') {
      // Desfoque por miniatura: funciona também no iPhone, que não tem filtro de canvas
      const p = tela(14, 14), pc = p.getContext('2d'), k = 14 / Math.min(fonte.width, fonte.height);
      pc.imageSmoothingQuality = 'high';
      pc.drawImage(fonte, 7 - fonte.width * k / 2, 7 - fonte.height * k / 2, fonte.width * k, fonte.height * k);
      c.drawImage(p, -L * .1, -L * .1, L * 1.2, L * 1.2);
    } else {
      c.fillStyle = e.fundo;
      c.fillRect(0, 0, L, L);
    }
    c.translate(L / 2 + e.x * L, L / 2 + e.y * L);
    c.rotate(e.giro * Math.PI / 180);
    c.scale(e.espelho ? -s : s, s);
    c.drawImage(fonte, -fonte.width / 2, -fonte.height / 2);
    c.setTransform(1, 0, 0, 1, 0, 0);
    if (Object.keys(AJUSTES).some(a => e[a])) luz(c, L, e);
  }

  function curva(e) {
    const t = new Float32Array(256);
    const [b, k, s, h] = [e.brilho, e.contraste, e.sombras, e.claros].map(v => v / 100);
    for (let i = 0; i < 256; i++) {
      let v = Math.pow(i / 255, Math.pow(2, -b * 1.1));
      v += s * (s > 0 ? 1.6 : .9) * v * (1 - v) ** 3;
      v += h * (h > 0 ? .9 : 1.6) * (1 - v) * v ** 3;
      v += k > 0 ? (v * v * (3 - 2 * v) - v) * k * 1.3 : (.5 - v) * -k * .5;
      t[i] = limitar(v, 0, 1) * 255;
    }
    return t;
  }

  function luz(c, L, e) {
    const im = c.getImageData(0, 0, L, L), d = im.data, t = curva(e);
    const cor = 1 + e.cor / 100, r = 1 + e.calor / 100 * .14, b = 1 - e.calor / 100 * .14, borda = e.borda / 100 * .75;
    for (let y = 0, i = 0; y < L; y++) {
      const dy = (y / L - .5) ** 2;
      for (let x = 0; x < L; x++, i += 4) {
        let R = t[d[i]] * r, G = t[d[i + 1]], B = t[d[i + 2]] * b;
        if (cor !== 1) {
          const m = R * .299 + G * .587 + B * .114;
          R = m + (R - m) * cor; G = m + (G - m) * cor; B = m + (B - m) * cor;
        }
        if (borda) {
          const q = 1 - borda * limitar(((x / L - .5) ** 2 + dy - .1) * 2.6, 0, 1);
          R *= q; G *= q; B *= q;
        }
        d[i] = R; d[i + 1] = G; d[i + 2] = B; // o próprio array limita entre 0 e 255
      }
    }
    if (e.nitidez) {
      const o = new Uint8ClampedArray(d), n = e.nitidez / 100 * .45, w = L * 4;
      for (let y = 1; y < L - 1; y++) for (let x = 1; x < L - 1; x++) {
        const i = y * w + x * 4;
        for (let k = i; k < i + 3; k++) d[k] = o[k] + n * (4 * o[k] - o[k - 4] - o[k + 4] - o[k - w] - o[k + w]);
      }
    }
    c.putImageData(im, 0, 0);
  }

  // Sugestão de luz a partir da própria foto
  function automatico(fonte, e) {
    const c = tela(160, 160);
    desenhar(c, fonte, { ...e, ...AJUSTES });
    const d = c.getContext('2d').getImageData(0, 0, 160, 160).data, h = new Uint32Array(256);
    let R = 0, B = 0;
    for (let i = 0; i < d.length; i += 4) {
      h[Math.round(d[i] * .299 + d[i + 1] * .587 + d[i + 2] * .114)]++;
      R += d[i]; B += d[i + 2];
    }
    const n = 160 * 160, em = q => { let s = 0; for (let i = 0; i < 256; i++) if ((s += h[i]) >= n * q) return i / 255; return 1; };
    const meio = limitar(em(.5), .04, .96), faixa = em(.98) - em(.02);
    const brilho = limitar(-Math.log2(Math.log(.54) / Math.log(meio)) / 1.1 * 65, -35, 60);
    return {
      ...AJUSTES,
      brilho: Math.round(brilho),
      contraste: Math.round(limitar((.92 - faixa) * 90, 6, 40)),
      sombras: Math.round(limitar((.16 - em(.1)) * 160, 0, 28)),
      claros: em(.98) > .97 ? -12 : 0,
      cor: 8,
      calor: Math.round(limitar((B - R) / (R + B) * 40, -14, 14)),
      nitidez: 22
    };
  }

  const blob = (c, tipo, q) => new Promise((ok, erro) => c.toBlob(b => b ? ok(b) : erro(new Error('Não deu para gerar a foto.')), tipo, q));

  // Gera as duas versões que o site usa. Safari não grava WebP: cai para JPG.
  async function exportar(fonte, e) {
    const g = tela(LADO, LADO), p = tela(480, 480);
    desenhar(g, fonte, e);
    const pc = p.getContext('2d');
    pc.imageSmoothingQuality = 'high';
    pc.drawImage(g, 0, 0, 480, 480);
    let tipo = 'image/webp', grande = await blob(g, tipo, .84);
    if (grande.type !== tipo) grande = await blob(g, tipo = 'image/jpeg', .86);
    return { 960: grande, 480: await blob(p, tipo, .82), jpg: tipo === 'image/jpeg' };
  }

  const menor = (fonte, L, A = Math.round(L * fonte.height / fonte.width)) => {
    const c = tela(L, A), x = c.getContext('2d');
    x.imageSmoothingQuality = 'high';
    // Preenche sem esticar, cortando o que sobra
    const k = Math.max(L / fonte.width, A / fonte.height);
    x.drawImage(fonte, (L - fonte.width * k) / 2, (A - fonte.height * k) / 2, fonte.width * k, fonte.height * k);
    return c;
  };
  // Foto grande do site, nas duas larguras que a página usa
  async function exportarSite(fonte) {
    const L = Math.min(1600, fonte.width), g = menor(fonte, L), p = menor(fonte, Math.min(800, L));
    let tipo = 'image/webp', grande = await blob(g, tipo, .82);
    if (grande.type !== tipo) grande = await blob(g, tipo = 'image/jpeg', .82);
    return { 1600: grande, 800: await blob(p, tipo, .8) };
  }
  // Logo mantém o fundo transparente. A imagem de compartilhar sai em JPG, que todo aplicativo entende.
  async function exportarLogo(fonte, capa) {
    if (capa) return blob(menor(fonte, 1200, 630), 'image/jpeg', .85);
    const c = menor(fonte, Math.min(700, fonte.width)), w = await blob(c, 'image/webp', .92);
    return w.type === 'image/webp' ? w : blob(c, 'image/png');
  }

  return { AJUSTES, PADRAO, LADO, abrir, desenhar, automatico, exportar, exportarSite, exportarLogo };
})();
