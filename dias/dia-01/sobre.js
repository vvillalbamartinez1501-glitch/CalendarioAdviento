/* ==========================================================================
   Día 1 · Sobre interactivo
   Máquina de estados en 3 pasos controlada por Pointer Events:
     1. Romper el lacre (arrastre horizontal)
     2. Levantar la solapa (arrastre hacia arriba)
     3. Sacar la carta (arrastre hacia arriba) → index.html
   ========================================================================== */

(() => {
  "use strict";

  const SEAL_DISTANCE = 110;      // px de recorrido horizontal para romper el lacre
  const FLAP_AUTO_OPEN = 0.75;    // a partir de aquí la solapa termina sola
  const LETTER_AUTO_OUT = 0.82;   // a partir de aquí la carta termina de salir sola
  const IDLE_HELP_MS = 12000;     // ayuda reforzada tras inactividad
  const FINALE_MS = 820;          // duración de la expansión final antes de redirigir
  const TARGET_URL = "index.html";

  const body = document.body;
  const envelope = document.getElementById("envelope");
  const seal = document.getElementById("wax-seal");
  const flap = document.getElementById("flap");
  const letter = document.getElementById("letter-preview");
  const hint = document.getElementById("hint");
  const dust = document.getElementById("dust");

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const HINTS = {
    1: "Desliza el sello de lado a lado para romper el lacre",
    2: "Levanta la solapa deslizando hacia arriba",
    3: "Saca la carta deslizándola hacia arriba",
    done: "Para ti…",
  };
  const HINTS_STRONG = {
    1: "Pulsa sobre el lacre rojo y arrástralo con decisión hacia un lado",
    2: "Toca la solapa y arrastra hacia arriba, como si la levantaras",
    3: "Toca la carta y deslízala hacia arriba hasta sacarla",
  };

  const state = {
    step: 1,
    busy: false,
    dragging: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    lastT: 0,
    speed: 0,
    progress: 0,
    tickLevel: 0,
  };

  let idleTimer = 0;

  /* ---------- Utilidades ---------- */

  const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));
  const setVar = (el, name, value) => el.style.setProperty(name, value);
  const envHeight = () => envelope.getBoundingClientRect().height;
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

  function vibrate(pattern) {
    try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (_) { /* sin vibración */ }
  }

  /* ---------- Sonido procedural (Web Audio API, sin archivos) ---------- */

  const audio = {
    ctx: null,
    master: null,
    noise: null,
    rustle: null,
  };

  function ensureAudio() {
    if (audio.ctx) {
      if (audio.ctx.state === "suspended") audio.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      const ctx = new AC();
      const length = Math.floor(ctx.sampleRate * 2);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      // Ruido ligeramente "rosado" para que el papel suene menos áspero
      let last = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        last = 0.82 * last + 0.18 * white;
        data[i] = white * 0.55 + last * 1.4;
      }
      const master = ctx.createGain();
      master.gain.value = 0.75;
      master.connect(ctx.destination);
      Object.assign(audio, { ctx, master, noise: buffer });
    } catch (_) {
      audio.ctx = null;
    }
  }

  function noiseBurst({ at = 0, dur = 0.06, type = "bandpass", freq = 2000, q = 1, gain = 0.3, sweepTo = null }) {
    const { ctx, master, noise } = audio;
    if (!ctx) return;
    const t = ctx.currentTime + at;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(freq, t);
    if (sweepTo) filter.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    filter.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.006, dur / 4));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(g).connect(master);
    src.start(t, Math.random() * 1.4);
    src.stop(t + dur + 0.05);
  }

  function soundTick() {
    noiseBurst({ dur: 0.03, freq: 2400 + Math.random() * 1200, q: 2.5, gain: 0.12 });
  }

  function soundCrack() {
    const { ctx, master } = audio;
    if (!ctx) return;
    noiseBurst({ at: 0, dur: 0.05, freq: 3400, q: 1.4, gain: 0.6 });
    noiseBurst({ at: 0.028, dur: 0.07, type: "highpass", freq: 1600, q: 0.6, gain: 0.45 });
    noiseBurst({ at: 0.07, dur: 0.12, freq: 900, q: 0.9, gain: 0.32 });
    noiseBurst({ at: 0.13, dur: 0.04, freq: 4200, q: 2, gain: 0.18 });
    // Golpe sordo de la cera al soltarse
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(150, t);
    osc.frequency.exponentialRampToValueAtTime(55, t + 0.14);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.35, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    osc.connect(g).connect(master);
    osc.start(t);
    osc.stop(t + 0.2);
  }

  function rustleStart() {
    const { ctx, master, noise } = audio;
    if (!ctx || audio.rustle) return;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = 2400;
    band.Q.value = 0.55;
    const high = ctx.createBiquadFilter();
    high.type = "highpass";
    high.frequency.value = 650;
    const g = ctx.createGain();
    g.gain.value = 0;
    src.connect(band).connect(high).connect(g).connect(master);
    src.start();
    audio.rustle = { src, band, g };
  }

  function rustleUpdate(speed) {
    const { ctx, rustle } = audio;
    if (!ctx || !rustle) return;
    const t = ctx.currentTime;
    const amount = clamp(speed / 1.6);
    rustle.g.gain.setTargetAtTime(amount * 0.16, t, 0.035);
    rustle.band.frequency.setTargetAtTime(1700 + amount * 2600, t, 0.05);
  }

  function rustleStop() {
    const { ctx, rustle } = audio;
    if (!ctx || !rustle) return;
    const t = ctx.currentTime;
    rustle.g.gain.setTargetAtTime(0, t, 0.06);
    rustle.src.stop(t + 0.5);
    audio.rustle = null;
  }

  function soundSwish() {
    noiseBurst({ dur: 0.55, freq: 700, sweepTo: 3600, q: 0.7, gain: 0.16 });
  }

  /* ---------- Ayuda visual ---------- */

  function setHint(text) {
    if (hint.textContent === text) return;
    hint.classList.add("is-swapping");
    setTimeout(() => {
      hint.textContent = text;
      hint.classList.remove("is-swapping");
    }, 260);
  }

  function showStrongHelp() {
    if (state.step === "done" || state.dragging || state.busy) return;
    body.classList.add("help-strong");
    setHint(HINTS_STRONG[state.step]);
  }

  function clearStrongHelp() {
    if (!body.classList.contains("help-strong")) return;
    body.classList.remove("help-strong");
    if (state.step !== "done") setHint(HINTS[state.step]);
  }

  function armIdleTimer() {
    clearTimeout(idleTimer);
    if (state.step === "done") return;
    idleTimer = setTimeout(showStrongHelp, IDLE_HELP_MS);
  }

  /* ---------- Render de cada paso ---------- */

  function renderSeal(dx, progress) {
    const pull = clamp(dx * 0.22, -26, 26);
    const shake = state.dragging ? (Math.random() - 0.5) * (0.6 + progress * 3.2) : 0;
    setVar(seal, "--seal-dx", `${pull}px`);
    setVar(seal, "--seal-shake", `${shake.toFixed(2)}px`);
    setVar(seal, "--seal-tilt", `${(dx * 0.045 + shake * 0.6).toFixed(2)}deg`);
    setVar(seal, "--crack", progress.toFixed(3));
  }

  function renderFlap(progress) {
    const angle = progress * 180;
    const light = 1 - 0.24 * Math.sin((angle * Math.PI) / 180);
    setVar(flap, "--flap-angle", `${angle.toFixed(2)}deg`);
    setVar(flap, "--flap-light", light.toFixed(3));
    flap.classList.toggle("is-behind", angle > 90);
  }

  function renderLetter(progress) {
    const distance = envHeight() * 0.97;
    setVar(letter, "--letter-x", "0px");
    setVar(letter, "--letter-y", `${(-progress * distance).toFixed(1)}px`);
    setVar(letter, "--letter-scale", (1 + progress * 0.06).toFixed(4));
    setVar(letter, "--letter-tilt", `${(-2.4 * progress).toFixed(2)}deg`);
    setVar(letter, "--letter-lift", progress.toFixed(3));
  }

  /* ---------- Transiciones de estado ---------- */

  function goStep(step) {
    state.step = step;
    state.progress = 0;
    state.tickLevel = 0;
    body.dataset.step = String(step);
    body.classList.remove("help-strong");
    setHint(HINTS[step]);
    armIdleTimer();
  }

  async function breakSeal() {
    state.busy = true;
    endDrag(false);
    renderSeal(parseFloat(seal.style.getPropertyValue("--seal-dx")) || 0, 1);
    setVar(seal, "--seal-shake", "0px");
    soundCrack();
    vibrate([18, 30, 12]);
    seal.classList.add("is-broken");

    // La solapa "respira" al quedar libre
    await wait(160);
    flap.classList.add("is-animating");
    renderFlap(0.05);
    await wait(320);
    renderFlap(0);
    await wait(380);
    flap.classList.remove("is-animating");
    seal.classList.add("is-gone");
    state.busy = false;
    goStep(2);
  }

  async function openFlap() {
    state.busy = true;
    endDrag(false);
    flap.classList.add("is-animating");
    renderFlap(1);
    noiseBurst({ dur: 0.28, freq: 1600, sweepTo: 2800, q: 0.6, gain: 0.1 });
    await wait(640);
    flap.classList.remove("is-animating");
    state.busy = false;
    goStep(3);
  }

  async function extractLetter() {
    state.busy = true;
    endDrag(false);
    letter.classList.add("is-animating");
    renderLetter(1);
    soundSwish();
    await wait(reduceMotion ? 200 : 520);
    finale();
  }

  function finale() {
    clearTimeout(idleTimer);
    state.step = "done";
    body.dataset.step = "done";
    body.classList.remove("help-strong");
    letter.classList.remove("is-animating");
    letter.classList.add("is-front");

    // Calcula la transformación que lleva la carta al centro de la pantalla
    const envRect = envelope.getBoundingClientRect();
    const w = letter.offsetWidth;
    const h = letter.offsetHeight;
    const bottomX = envRect.left + letter.offsetLeft + w / 2;
    const bottomY = envRect.top + letter.offsetTop + h;   // transform-origin: 50% 100%
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const scale = Math.min((vw * 0.9) / w, (vh * 0.78) / h, 2.4);

    // Fuerza el reflujo para que la transición parta del estado actual
    void letter.offsetWidth;
    setVar(letter, "--letter-x", `${(vw / 2 - bottomX).toFixed(1)}px`);
    setVar(letter, "--letter-y", `${(vh / 2 - bottomY + (h * scale) / 2).toFixed(1)}px`);
    setVar(letter, "--letter-scale", scale.toFixed(4));
    setVar(letter, "--letter-tilt", "0deg");
    setVar(letter, "--letter-lift", "1");

    setTimeout(() => {
      try {
        sessionStorage.setItem("nuestro-adviento-transicion-llegada", "true");
      } catch (error) {
        console.error("No se pudo preparar la transición de llegada.", error);
      }
      window.location.href = TARGET_URL;
    }, FINALE_MS);
  }

  /* ---------- Gestos con Pointer Events ---------- */

  function onPointerDown(event) {
    if (state.busy || state.dragging || state.step === "done") return;
    if (event.pointerType === "mouse" && event.button !== 0) return;

    ensureAudio();

    // El paso 1 exige empezar sobre el lacre
    if (state.step === 1 && !event.target.closest("#wax-seal")) return;

    event.preventDefault();
    try { envelope.setPointerCapture(event.pointerId); } catch (_) { /* puntero ya liberado */ }

    Object.assign(state, {
      dragging: true,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      lastT: performance.now(),
      speed: 0,
      progress: 0,
      tickLevel: 0,
    });

    clearTimeout(idleTimer);
    body.classList.remove("help-strong");
    body.classList.add("is-dragging");
    seal.classList.remove("is-returning");
    flap.classList.remove("is-animating");
    letter.classList.remove("is-animating");

    if (state.step === 2 || state.step === 3) rustleStart();
  }

  function onPointerMove(event) {
    if (!state.dragging || event.pointerId !== state.pointerId) return;
    event.preventDefault();

    const now = performance.now();
    const dt = Math.max(1, now - state.lastT);
    const dist = Math.hypot(event.clientX - state.lastX, event.clientY - state.lastY);
    state.speed = state.speed * 0.7 + (dist / dt) * 0.3;
    state.lastX = event.clientX;
    state.lastY = event.clientY;
    state.lastT = now;

    const dx = event.clientX - state.startX;
    const up = state.startY - event.clientY;

    if (state.step === 1) {
      const progress = clamp(Math.abs(dx) / SEAL_DISTANCE);
      state.progress = progress;
      renderSeal(dx, progress);

      const level = Math.floor(progress * 4);
      if (level > state.tickLevel && progress < 1) {
        state.tickLevel = level;
        soundTick();
        vibrate(6);
      }
      if (progress >= 1) breakSeal();
      return;
    }

    if (state.step === 2) {
      const progress = clamp(up / (envHeight() * 0.85));
      state.progress = progress;
      renderFlap(progress);
      rustleUpdate(state.speed);
      if (progress >= FLAP_AUTO_OPEN) openFlap();
      return;
    }

    if (state.step === 3) {
      const progress = clamp(up / (envHeight() * 0.97));
      state.progress = progress;
      renderLetter(progress);
      rustleUpdate(state.speed);
      if (progress >= LETTER_AUTO_OUT) extractLetter();
    }
  }

  function onPointerUp(event) {
    if (!state.dragging || event.pointerId !== state.pointerId) return;
    endDrag(true);
  }

  /** Termina el arrastre. Si `springBack`, devuelve el paso actual a su estado inicial. */
  function endDrag(springBack) {
    if (!state.dragging) return;
    state.dragging = false;
    body.classList.remove("is-dragging");
    try { envelope.releasePointerCapture(state.pointerId); } catch (_) { /* nada que liberar */ }
    rustleStop();

    if (!springBack) return;

    if (state.step === 1) {
      seal.classList.add("is-returning");
      renderSeal(0, 0);
      setTimeout(() => seal.classList.remove("is-returning"), 650);
    } else if (state.step === 2) {
      const wasBehind = flap.classList.contains("is-behind");
      flap.classList.add("is-animating");
      setVar(flap, "--flap-angle", "0deg");
      setVar(flap, "--flap-light", "1");
      setTimeout(() => flap.classList.remove("is-behind"), wasBehind ? 180 : 0);
      setTimeout(() => flap.classList.remove("is-animating"), 650);
    } else if (state.step === 3) {
      letter.classList.add("is-animating");
      renderLetter(0);
      setTimeout(() => letter.classList.remove("is-animating"), 720);
    }

    // Un gesto muy corto suele ser un intento: si se repite sin avanzar, ayudamos antes
    if (state.progress < 0.08) state.shortTries = (state.shortTries || 0) + 1;
    if (state.shortTries >= 3) {
      state.shortTries = 0;
      showStrongHelp();
    } else {
      armIdleTimer();
    }
  }

  /* ---------- Teclado (respaldo accesible) ---------- */

  function onKeyDown(event) {
    if (event.key !== "Enter" && event.key !== " ") return;
    if (state.busy || state.dragging || state.step === "done") return;
    event.preventDefault();
    ensureAudio();
    if (state.step === 1) breakSeal();
    else if (state.step === 2) openFlap();
    else if (state.step === 3) extractLetter();
  }

  /* ---------- Polvo dorado ---------- */

  function sprinkleDust() {
    const count = window.innerWidth < 600 ? 22 : 38;
    const frag = document.createDocumentFragment();
    for (let i = 0; i < count; i++) {
      const p = document.createElement("i");
      const size = 1.5 + Math.random() * 3.5;
      p.style.cssText = [
        `--x:${(Math.random() * 100).toFixed(2)}%`,
        `--y:${(20 + Math.random() * 80).toFixed(2)}%`,
        `--s:${size.toFixed(2)}px`,
        `--o:${(0.25 + Math.random() * 0.55).toFixed(2)}`,
        `--d:${(9 + Math.random() * 12).toFixed(2)}s`,
        `--delay:${(-Math.random() * 20).toFixed(2)}s`,
        `--dx:${((Math.random() - 0.5) * 80).toFixed(1)}px`,
      ].join(";");
      frag.appendChild(p);
    }
    dust.appendChild(frag);
  }

  /* ---------- Inicio ---------- */

  function init() {
    // Clona el grabado del lacre en ambas mitades para poder partirlo
    const template = document.getElementById("seal-art-template");
    seal.querySelectorAll(".seal__art").forEach(art => {
      art.appendChild(template.content.cloneNode(true));
    });

    sprinkleDust();

    envelope.addEventListener("pointerdown", onPointerDown);
    envelope.addEventListener("pointermove", onPointerMove);
    envelope.addEventListener("pointerup", onPointerUp);
    envelope.addEventListener("pointercancel", onPointerUp);
    envelope.addEventListener("lostpointercapture", onPointerUp);
    envelope.addEventListener("keydown", onKeyDown);
    envelope.addEventListener("contextmenu", e => e.preventDefault());
    document.addEventListener("dblclick", event => {
      if (event.target.closest(".back-link")) return;
      showStrongHelp();
    });

    // Si se vuelve con el botón "atrás" desde la carta, reinicia la escena
    window.addEventListener("pageshow", event => {
      if (event.persisted) window.location.reload();
    });

    setTimeout(() => body.classList.add("is-ready"), 900);
    goStep(1);
  }

  init();
})();
