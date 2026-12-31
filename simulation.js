(() => {
  const TAU = Math.PI * 2;
  const SCATTER = 90;
  const canvas = document.getElementById("scene");
  const ctx = canvas.getContext("2d");

  const themeBtn = document.getElementById("themeBtn");
  const kSlider = document.getElementById("kSlider");
  const kVal = document.getElementById("kVal");
  const spikeBtn = document.getElementById("spikeBtn");
  const pauseBtn = document.getElementById("pauseBtn");
  const resetBtn = document.getElementById("resetBtn");
  const statLimit = document.getElementById("statLimit");
  const statPeak = document.getElementById("statPeak");
  const statOoc = document.getElementById("statOoc");

  const rng = (seed) => {
    let a = seed | 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  let w = 0, h = 0, px = 0, py = 0, R = 0, g = 12;
  let kSigma = 3.0;
  let paused = false;
  let simTime = 0;
  let lastNow = performance.now();
  const ptr = { x: -1e4, y: -1e4, k: 0, inside: false };
  let spikes = [];
  let manualBursts = [];

  const initSpikes = () => {
    const rand = rng(909);
    spikes = Array.from({ length: 5 }, (_, i) => ({
      ang: (i / 5) * TAU + 0.35 + (rand() - 0.5) * 0.25,
      amp: 0.48 + rand() * 0.24,
      width: 0.14 + rand() * 0.06,
      speed: (i % 2 === 0 ? 1 : -0.65) * (0.14 + rand() * 0.12),
      phase: rand() * TAU,
    }));
    manualBursts = [];
  };

  const getColors = () => {
    const cs = getComputedStyle(document.documentElement);
    return {
      dot: cs.getPropertyValue("--chalk").trim(),
      accent: cs.getPropertyValue("--signal").trim(),
      rule: cs.getPropertyValue("--rule").trim(),
    };
  };

  const pushDot = (arr, x, y, r) => {
    if (ptr.k > 0) {
      const dx = x - ptr.x;
      const dy = y - ptr.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < SCATTER * SCATTER) {
        const d = Math.sqrt(d2) || 1;
        const f = (1 - d / SCATTER) ** 2 * 24 * ptr.k;
        x += (dx / d) * f;
        y += (dy / d) * f;
      }
    }
    arr.push(x, y, r);
  };

  const drawBatch = (color, alpha, arr) => {
    if (!arr.length) return;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < arr.length; i += 3) {
      ctx.moveTo(arr[i] + arr[i + 2], arr[i + 1]);
      ctx.arc(arr[i], arr[i + 1], arr[i + 2], 0, TAU);
    }
    ctx.fill();
    ctx.globalAlpha = 1;
  };

  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    w = rect.width;
    h = rect.height;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const desktop = w >= 720;
    px = desktop ? w * 0.63 : w * 0.5;
    py = desktop ? h * 0.5 : h * 0.4;
    R = Math.min(w, h) * (desktop ? 0.17 : 0.19);
    g = Math.max(10, Math.min(15, Math.min(w, h) / 48));
  };

  const frame = (now) => {
    const dt = Math.min(0.05, (now - lastNow) / 1000);
    lastNow = now;
    if (!paused) simTime += dt;
    ptr.k += ((ptr.inside ? 1 : 0) - ptr.k) * 0.12;

    const col = getColors();
    ctx.clearRect(0, 0, w, h);

    // Lens reticle
    ctx.save();
    ctx.strokeStyle = col.rule;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(px, py, R, 0, TAU);
    ctx.stroke();
    ctx.restore();

    const rMu = R * 1.62;
    const sigmaUnit = R * 0.18;
    const rUcl = rMu + kSigma * sigmaUnit;
    const rLcl = Math.max(R * 1.06, rMu - kSigma * sigmaUnit);

    const ringDots = [];
    for (const [rad, step] of [[rUcl, g * 0.72], [rMu, g * 0.88], [rLcl, g * 0.88]]) {
      const n = Math.max(32, Math.round((TAU * rad) / step));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU;
        pushDot(ringDots, px + Math.cos(a) * rad, py + Math.sin(a) * rad, g * 0.11);
      }
    }
    drawBatch(col.dot, 0.24, ringDots);

    // Waveform
    const normalDots = [];
    const alertDots = [];
    const samples = 148;
    let peakSigma = 0;
    let ooc = 0;

    manualBursts = manualBursts.filter((b) => simTime - b.t0 < 4.5);

    for (let i = 0; i < samples; i++) {
      const a = (i / samples) * TAU;
      let v =
        rMu +
        Math.sin(a * 6 - simTime * 1.35) * R * 0.11 +
        Math.sin(a * 11 + simTime * 2.05) * R * 0.075 +
        Math.cos(a * 3 - simTime * 0.6) * R * 0.055;

      for (const s of spikes) {
        const center = s.ang + simTime * s.speed;
        let d = ((a - center + Math.PI) % TAU) - Math.PI;
        if (d < -Math.PI) d += TAU;
        const pulse = 0.72 + 0.28 * Math.sin(simTime * 2.1 + s.phase);
        v += s.amp * R * pulse * Math.exp(-(d * d) / (2 * s.width * s.width));
      }

      for (const b of manualBursts) {
        const age = simTime - b.t0;
        const env = Math.exp(-age * 0.9);
        let d = ((a - b.ang + Math.PI) % TAU) - Math.PI;
        if (d < -Math.PI) d += TAU;
        v += R * 0.85 * env * Math.exp(-(d * d) / (2 * 0.18 * 0.18));
      }

      const clamped = Math.max(R * 1.03, Math.min(R * 2.7, v));
      const x = px + Math.cos(a) * clamped;
      const y = py + Math.sin(a) * clamped;
      const sigma = (clamped - rMu) / sigmaUnit;
      if (Math.abs(sigma) > Math.abs(peakSigma)) peakSigma = sigma;

      if (clamped > rUcl || clamped < rLcl) {
        ooc++;
        pushDot(alertDots, x, y, g * 0.27);
        const ix = px + Math.cos(a) * (clamped - g * 0.72);
        const iy = py + Math.sin(a) * (clamped - g * 0.72);
        if ((ix - px) ** 2 + (iy - py) ** 2 > (R * 1.03) ** 2) {
          pushDot(alertDots, ix, iy, g * 0.14);
        }
      } else {
        pushDot(normalDots, x, y, g * 0.16);
      }
    }

    // Center dot + sweep tick
    const scanDots = [];
    const scanA = (simTime * 0.55) % TAU;
    for (let d = R * 1.04; d <= rUcl; d += g * 0.55) {
      pushDot(scanDots, px + Math.cos(scanA) * d, py + Math.sin(scanA) * d, g * 0.12);
    }

    drawBatch(col.dot, 0.65, normalDots);
    drawBatch(col.accent, 0.38, scanDots);
    drawBatch(col.accent, 0.92, alertDots);
    drawBatch(col.accent, 1, [px, py, 3.6]);

    statLimit.textContent = `μ ± ${kSigma.toFixed(1)}σ`;
    statPeak.textContent = `${peakSigma >= 0 ? "+" : ""}${peakSigma.toFixed(2)}σ`;
    statOoc.textContent = `${((ooc / samples) * 100).toFixed(1)}%`;

    requestAnimationFrame(frame);
  };

  kSlider.addEventListener("input", () => {
    kSigma = Number(kSlider.value);
    kVal.textContent = `${kSigma.toFixed(1)}σ`;
  });
  spikeBtn.addEventListener("click", () => {
    manualBursts.push({ ang: Math.random() * TAU, t0: simTime });
  });
  pauseBtn.addEventListener("click", () => {
    paused = !paused;
    pauseBtn.textContent = paused ? "Resume" : "Pause";
  });
  resetBtn.addEventListener("click", () => {
    kSigma = 3.0;
    kSlider.value = "3.0";
    kVal.textContent = "3.0σ";
    simTime = 0;
    initSpikes();
  });
  themeBtn.addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "day" ? "night" : "day";
    document.documentElement.dataset.theme = next;
    themeBtn.textContent = next === "day" ? "Night mode" : "Day mode";
  });
  canvas.addEventListener("pointermove", (e) => {
    const r = canvas.getBoundingClientRect();
    ptr.x = e.clientX - r.left;
    ptr.y = e.clientY - r.top;
    ptr.inside = true;
  });
  canvas.addEventListener("pointerleave", () => { ptr.inside = false; });

  window.addEventListener("resize", resize);
  initSpikes();
  resize();
  requestAnimationFrame(frame);
})();
