/* A fita do overgrip enrola no cabo da raquete conforme a pessoa desce a página. */
window.Cabo = (() => {
  'use strict';
  const TAU = Math.PI * 2, limitar = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  let vigia, parar = () => {};

  function ligar(tela, parado) {
    parar();
    if (!tela) return;
    const x = tela.getContext('2d'), estilo = getComputedStyle(document.documentElement);
    const cores = ['--azul', '--lima', '--laranja', '--pink'].map(v => estilo.getPropertyValue(v).trim());
    let L = 0, A = 0, p = parado ? 1 : 0, quadro = 0, visivel = false;

    function medir() {
      const d = Math.min(devicePixelRatio || 1, 2);
      L = tela.clientWidth; A = tela.clientHeight;
      tela.width = L * d; tela.height = A * d;
      x.setTransform(d, 0, 0, d, 0, 0);
      pintar();
    }
    const alvo = () => {
      const r = tela.getBoundingClientRect(), h = innerHeight;
      return parado ? 1 : limitar((h * .96 - r.top) / (h * .62 + r.height * .5));
    };

    function pintar() {
      if (!L) return;
      const R = A * .15, passo = R * 1.42, largura = passo * 1.06, x0 = Math.max(L * .07, R * .9), voltas = Math.ceil((L * 1.04 - x0) / passo), t = p * voltas;
      x.clearRect(0, 0, L, A);
      x.save();
      x.translate(0, A * .7);
      x.rotate(-.035);

      // Ponta solta e rolo, atrás do cabo
      const frente = x0 + t * passo, resta = 1 - p;
      if (p < .995) {
        const Rr = R * (.42 + .62 * Math.sqrt(resta)), cx = frente + R * 1.5, cy = -R * 1.35 - Rr, cor = cores[Math.floor(t) % 4];
        x.fillStyle = cor;
        x.beginPath();
        x.moveTo(frente - largura * .35, -R * .7);
        x.quadraticCurveTo(frente + R * .1, -R * 1.5, cx - Rr * .98, cy);
        x.lineTo(cx - Rr * .3, cy + Rr * .9);
        x.quadraticCurveTo(frente + R * 1.1, -R * 1.2, frente + largura * .65, -R * .7);
        x.fill();
        x.fillStyle = 'rgb(0 0 0/.14)'; x.fill();
        for (let i = 4; i >= 0; i--) {
          x.beginPath(); x.arc(cx, cy, Rr * (.36 + .16 * i), 0, TAU);
          x.fillStyle = cores[(Math.floor(t) + i) % 4]; x.fill();
          x.strokeStyle = 'rgb(0 0 0/.18)'; x.lineWidth = 1; x.stroke();
        }
        x.beginPath(); x.arc(cx, cy, Rr * .3, 0, TAU); x.fillStyle = '#f4efe6'; x.fill();
        x.save(); x.translate(cx, cy); x.rotate(-t * 1.5);
        x.strokeStyle = 'rgb(255 255 255/.75)'; x.lineWidth = Math.max(2, R * .05); x.lineCap = 'round';
        x.beginPath(); x.arc(0, 0, Rr * .8, .2, 1.1); x.stroke(); x.restore();
      }

      // Cabo sem fita
      x.save();
      x.beginPath(); x.roundRect(x0 - R * .5, -R, L * 1.2, R * 2, [R * .34, 0, 0, R * .34]); x.clip();
      x.fillStyle = '#23292d'; x.fillRect(0, -R, L * 1.3, R * 2);
      x.strokeStyle = 'rgb(255 255 255/.07)'; x.lineWidth = 1.5;
      for (let y = -.6; y < 1; y += .4) { x.beginPath(); x.moveTo(0, y * R); x.lineTo(L * 1.3, y * R); x.stroke(); }

      // Cada volta aparece na frente como uma tira inclinada e curva
      const N = 14;
      for (let k = -1; k < Math.ceil(t); k++) {
        const q = k < 0 ? 1 : limitar((t - k) * 2), xk = x0 + k * passo;
        if (q <= 0) continue;
        const px = a => xk + passo * a / TAU, py = a => -R * Math.cos(a), fim = Math.PI * q;
        x.beginPath();
        for (let i = 0; i <= N; i++) x.lineTo(px(fim * i / N), py(fim * i / N));
        for (let i = N; i >= 0; i--) x.lineTo(px(fim * i / N) + largura, py(fim * i / N));
        x.closePath();
        x.fillStyle = cores[(k + 4) % 4]; x.fill();
        // Furinhos do overgrip perfurado
        x.fillStyle = 'rgb(0 0 0/.16)';
        for (let f = 0; f < 3; f++) for (let a = .35 + (f % 2) * .18; a < fim - .1; a += .36) {
          const s = Math.sin(a);
          x.beginPath(); x.ellipse(px(a) + largura * (.25 + f * .25), py(a), R * .028, R * .028 * s + .3, 0, 0, TAU); x.fill();
        }
        // Emenda: a volta de cima faz sombra na de baixo
        x.beginPath();
        for (let i = 0; i <= N; i++) x.lineTo(px(fim * i / N), py(fim * i / N));
        x.strokeStyle = 'rgb(0 0 0/.28)'; x.lineWidth = Math.max(1.5, R * .035); x.stroke();
      }

      // Volume do cilindro
      const g = x.createLinearGradient(0, -R, 0, R);
      [[0, 'rgb(0 0 0/.42)'], [.14, 'rgb(0 0 0/.08)'], [.28, 'rgb(255 255 255/.34)'], [.42, 'rgb(255 255 255/.06)'], [.64, 'rgb(0 0 0/.1)'], [1, 'rgb(0 0 0/.58)']].forEach(([o, c]) => g.addColorStop(o, c));
      x.fillStyle = g; x.fillRect(0, -R, L * 1.3, R * 2);
      x.restore();

      // Tampa do fim do cabo
      x.beginPath(); x.roundRect(x0 - R * .78, -R * 1.14, R * .5, R * 2.28, R * .2);
      const h = x.createLinearGradient(0, -R * 1.14, 0, R * 1.14);
      [[0, '#0c1114'], [.28, '#5a666d'], [.5, '#2b3338'], [1, '#07090b']].forEach(([o, c]) => h.addColorStop(o, c));
      x.fillStyle = h; x.fill();
      x.restore();
    }

    function andar() {
      quadro = 0;
      const a = alvo(), d = a - p;
      p = Math.abs(d) < .0008 ? a : p + d * .14;
      pintar();
      if (visivel && p !== a) quadro = requestAnimationFrame(andar);
    }
    const acordar = () => { if (visivel && !quadro && !parado) quadro = requestAnimationFrame(andar); };
    vigia = new IntersectionObserver(([e]) => { visivel = e.isIntersecting; acordar(); }, { rootMargin: '10%' });
    vigia.observe(tela);
    const tamanho = new ResizeObserver(medir);
    tamanho.observe(tela);
    addEventListener('scroll', acordar, { passive: true });
    parar = () => { vigia.disconnect(); tamanho.disconnect(); removeEventListener('scroll', acordar); cancelAnimationFrame(quadro); };
  }
  return { ligar };
})();
