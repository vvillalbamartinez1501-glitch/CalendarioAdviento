/*
 * Efectos puramente visuales del calendario.
 * No toca el progreso, el desbloqueo ni la navegación: solo dibuja y anima.
 *
 * Rendimiento: las capas de estrellas se dibujan una sola vez y se mueven con
 * transform (GPU); solo un lienzo pequeño de estrellas que titilan y fugaces se
 * repinta, a ~30 fps salvo cuando cruza una estrella fugaz.
 */
(() => {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const DPR = Math.min(window.devicePixelRatio || 1, 1.5);
  const root = document.documentElement;
  root.classList.add("fx");

  const rand = (min, max) => min + Math.random() * (max - min);
  const pick = list => list[Math.floor(Math.random() * list.length)];

  /* ---------- Sprites de estrella (se generan una vez por color) ---------- */
  const STAR_COLORS = ["#ffffff", "#ffffff", "#e6efff", "#cfe0ff", "#a9c6ff", "#fff3dd", "#ffe2b8", "#ffd0a0"];
  const spriteCache = new Map();

  function getSprite(color) {
    if (spriteCache.has(color)) return spriteCache.get(color);
    const size = 48;
    const sprite = document.createElement("canvas");
    sprite.width = sprite.height = size;
    const ctx = sprite.getContext("2d");
    const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    gradient.addColorStop(0, "rgba(255,255,255,1)");
    gradient.addColorStop(0.08, color);
    gradient.addColorStop(0.22, `${color}55`);
    gradient.addColorStop(1, `${color}00`);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
    spriteCache.set(color, sprite);
    return sprite;
  }

  /* ---------- Cielo de estrellas ---------- */
  const starfield = document.querySelector(".starfield");
  if (starfield) {
    const MARGIN = 40;
    const LAYERS = [
      { density: 1 / 3600, size: [0.35, 0.8], alpha: [0.25, 0.6], depth: 0.02, mouse: 6 },
      { density: 1 / 8000, size: [0.7, 1.25], alpha: [0.45, 0.85], depth: 0.06, mouse: 14 },
      { density: 1 / 19000, size: [1.1, 1.9], alpha: [0.7, 1], depth: 0.13, mouse: 26 }
    ];
    const layerEls = LAYERS.map(() => {
      const element = document.createElement("div");
      element.className = "starfield__layer";
      starfield.append(element);
      return element;
    });
    const twinkleCanvas = document.createElement("canvas");
    twinkleCanvas.className = "starfield__canvas";
    starfield.append(twinkleCanvas);
    const tctx = twinkleCanvas.getContext("2d");

    let width = 0;
    let height = 0;
    let twinklers = [];
    let shootingStars = [];
    let nextShootingStar = performance.now() + rand(2500, 6000);
    let pointerX = 0;
    let pointerY = 0;
    let easedX = 0;
    let easedY = 0;
    let lastTransforms = [];
    let lastNebulaY = "";
    let objectUrls = [];

    // Dibuja una baldosa estática por capa y la usa como fondo repetido.
    const buildLayers = () => {
      objectUrls.forEach(url => URL.revokeObjectURL(url));
      objectUrls = [];
      const tileWidth = width + MARGIN * 2;
      LAYERS.forEach((layer, index) => {
        const tile = document.createElement("canvas");
        tile.width = Math.round(tileWidth * DPR);
        tile.height = Math.round(height * DPR);
        const ctx = tile.getContext("2d");
        ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
        const count = Math.min(520, Math.round(tileWidth * height * layer.density));
        for (let star = 0; star < count; star += 1) {
          const x = Math.random() * tileWidth;
          const y = Math.random() * height;
          const drawSize = rand(...layer.size) * 7;
          ctx.globalAlpha = rand(...layer.alpha);
          const sprite = getSprite(pick(STAR_COLORS));
          ctx.drawImage(sprite, x - drawSize / 2, y - drawSize / 2, drawSize, drawSize);
          // Repite en el borde vertical para que la baldosa encaje sin cortes.
          if (y < drawSize) ctx.drawImage(sprite, x - drawSize / 2, y + height - drawSize / 2, drawSize, drawSize);
          if (y > height - drawSize) ctx.drawImage(sprite, x - drawSize / 2, y - height - drawSize / 2, drawSize, drawSize);
        }
        const element = layerEls[index];
        element.style.width = `${tileWidth}px`;
        element.style.height = `${height * 2}px`;
        element.style.left = `${-MARGIN}px`;
        element.style.backgroundSize = `${tileWidth}px ${height}px`;
        tile.toBlob(blob => {
          if (!blob) return;
          const url = URL.createObjectURL(blob);
          objectUrls.push(url);
          element.style.backgroundImage = `url("${url}")`;
        });
      });
      lastTransforms = [];
      applyParallax(true);
    };

    const buildTwinklers = () => {
      const count = Math.min(90, Math.round((width * height) / 22000));
      twinklers = Array.from({ length: count }, () => ({
        x: Math.random(),
        y: Math.random(),
        size: rand(1, 2.1) * 7,
        alpha: rand(0.55, 1),
        color: pick(STAR_COLORS),
        speed: rand(0.8, 2.4),
        phase: rand(0, Math.PI * 2)
      }));
    };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      twinkleCanvas.width = Math.round(width * DPR);
      twinkleCanvas.height = Math.round(height * DPR);
      tctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      buildLayers();
      buildTwinklers();
      drawTwinkle(performance.now());
    };

    function applyParallax(force = false) {
      const scroll = reducedMotion ? 0 : window.scrollY;
      LAYERS.forEach((layer, index) => {
        const total = scroll * layer.depth - easedY * layer.mouse;
        const y = -(((total % height) + height) % height);
        const x = easedX * layer.mouse;
        const key = `${x.toFixed(1)},${y.toFixed(1)}`;
        if (!force && lastTransforms[index] === key) return;
        lastTransforms[index] = key;
        layerEls[index].style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      });
      const nebulaY = `${Math.round(-scroll * 0.05)}px`;
      if (!reducedMotion && nebulaY !== lastNebulaY) {
        lastNebulaY = nebulaY;
        starfield.style.setProperty("--parallax-y", nebulaY);
      }
    }

    const spawnShootingStar = now => {
      const fromLeft = Math.random() < 0.5;
      const angle = rand(0.32, 0.62);
      shootingStars.push({
        x: rand(width * 0.1, width * 0.9),
        y: rand(0, height * 0.45),
        dx: Math.cos(angle) * (fromLeft ? 1 : -1),
        dy: Math.sin(angle),
        speed: rand(700, 1100),
        length: rand(110, 230),
        born: now,
        life: rand(700, 1100)
      });
      nextShootingStar = now + rand(3800, 9500);
    };

    function drawTwinkle(now) {
      tctx.clearRect(0, 0, width, height);
      const time = now / 1000;
      for (const star of twinklers) {
        const twinkle = reducedMotion ? 0.8 : 0.55 + 0.45 * Math.sin(time * star.speed + star.phase);
        tctx.globalAlpha = star.alpha * twinkle;
        tctx.drawImage(getSprite(star.color), star.x * width - star.size / 2, star.y * height - star.size / 2, star.size, star.size);
      }
      for (const shot of shootingStars) {
        const progress = (now - shot.born) / shot.life;
        const travelled = (shot.speed * (now - shot.born)) / 1000;
        const headX = shot.x + shot.dx * travelled;
        const headY = shot.y + shot.dy * travelled;
        const tailX = headX - shot.dx * shot.length;
        const tailY = headY - shot.dy * shot.length;
        const fade = Math.sin(progress * Math.PI);
        const gradient = tctx.createLinearGradient(headX, headY, tailX, tailY);
        gradient.addColorStop(0, `rgba(255,255,255,${0.95 * fade})`);
        gradient.addColorStop(0.25, `rgba(190,225,255,${0.5 * fade})`);
        gradient.addColorStop(1, "rgba(160,200,255,0)");
        tctx.globalAlpha = 1;
        tctx.strokeStyle = gradient;
        tctx.lineWidth = 1.4;
        tctx.lineCap = "round";
        tctx.beginPath();
        tctx.moveTo(headX, headY);
        tctx.lineTo(tailX, tailY);
        tctx.stroke();
        tctx.globalAlpha = fade;
        tctx.drawImage(getSprite("#dff0ff"), headX - 9, headY - 9, 18, 18);
      }
      tctx.globalAlpha = 1;
    }

    let lastTwinkle = 0;
    const loop = now => {
      easedX += (pointerX - easedX) * 0.06;
      easedY += (pointerY - easedY) * 0.06;
      applyParallax();

      if (now > nextShootingStar) spawnShootingStar(now);
      shootingStars = shootingStars.filter(shot => now - shot.born < shot.life);
      // 30 fps para el titileo; 60 fps solo mientras cruza una estrella fugaz.
      if (shootingStars.length || now - lastTwinkle > 33) {
        lastTwinkle = now;
        drawTwinkle(now);
      }
      window.requestAnimationFrame(loop);
    };

    let resizeTimer = 0;
    window.addEventListener("resize", () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(resize, 150);
    });
    resize();

    if (!reducedMotion) {
      if (finePointer) {
        window.addEventListener("pointermove", event => {
          pointerX = event.clientX / window.innerWidth - 0.5;
          pointerY = event.clientY / window.innerHeight - 0.5;
        }, { passive: true });
      }
      window.requestAnimationFrame(loop);
    }
  }

  /* ---------- Sistema solar: cinturón de asteroides e iluminación ---------- */
  const solarSystem = document.querySelector("#solar-system");
  if (solarSystem) {
    const belt = document.createElement("canvas");
    belt.className = "asteroid-belt";
    belt.setAttribute("aria-hidden", "true");
    solarSystem.prepend(belt);
    const beltCtx = belt.getContext("2d");
    const ROCK_COLORS = ["#b9a894", "#8f8579", "#cdbfae", "#a3927f", "#7d7671"];
    // Agrupados por color para cambiar fillStyle solo 5 veces por fotograma.
    const asteroidGroups = ROCK_COLORS.map(color => ({ color, rocks: [] }));
    for (let index = 0; index < 280; index += 1) {
      const spread = (Math.random() + Math.random() + Math.random()) / 3 - 0.5;
      asteroidGroups[index % ROCK_COLORS.length].rocks.push({
        angle: rand(0, Math.PI * 2),
        radius: 1 + spread * 0.085,
        size: Math.random() < 0.08 ? rand(1.4, 2.1) : rand(0.6, 1.2),
        alpha: rand(0.25, 0.85),
        speed: (Math.PI * 2) / rand(95, 125)
      });
    }
    let beltWidth = 0;
    let beltHeight = 0;
    let solarVisible = false;
    let lastBeltTime = performance.now();
    let lastBeltDraw = 0;
    let lastLighting = 0;
    const planetAngles = new WeakMap();

    const resizeBelt = () => {
      beltWidth = solarSystem.clientWidth;
      beltHeight = solarSystem.clientHeight;
      belt.width = Math.round(beltWidth * DPR);
      belt.height = Math.round(beltHeight * DPR);
      beltCtx.setTransform(DPR, 0, 0, DPR, 0, 0);
    };

    const drawBelt = (delta = 0) => {
      beltCtx.clearRect(0, 0, beltWidth, beltHeight);
      const cx = beltWidth / 2;
      const cy = beltHeight / 2;
      const rx = (beltWidth * 0.565) / 2;
      const ry = (beltHeight * 0.55) / 2;
      beltCtx.globalAlpha = 0.07;
      beltCtx.strokeStyle = "#c9b79c";
      beltCtx.lineWidth = Math.max(6, ry * 0.07);
      beltCtx.beginPath();
      beltCtx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      beltCtx.stroke();
      for (const group of asteroidGroups) {
        beltCtx.fillStyle = group.color;
        for (const rock of group.rocks) {
          rock.angle += rock.speed * delta;
          const x = cx + Math.cos(rock.angle) * rx * rock.radius;
          const y = cy + Math.sin(rock.angle) * ry * rock.radius;
          beltCtx.globalAlpha = rock.alpha;
          beltCtx.fillRect(x - rock.size / 2, y - rock.size / 2, rock.size, rock.size);
        }
      }
      beltCtx.globalAlpha = 1;
    };

    const updateLighting = () => {
      const day25Sun = document.querySelector("#day-25-sun");
      const sun = day25Sun && !day25Sun.hidden ? day25Sun : document.querySelector(".solar-sun-decoration");
      if (!sun) return;
      const sunRect = sun.getBoundingClientRect();
      const sunX = sunRect.left + sunRect.width / 2;
      const sunY = sunRect.top + sunRect.height / 2;
      const planets = [...solarSystem.querySelectorAll(".planet")];
      // Primero todas las lecturas, después todas las escrituras (sin layout thrashing).
      const angles = planets.map(planet => {
        const rect = planet.getBoundingClientRect();
        let angle = Math.atan2(sunY - (rect.top + rect.height / 2), sunX - (rect.left + rect.width / 2)) * (180 / Math.PI);
        // Ángulo continuo: evita que la transición dé la vuelta larga al cruzar ±180°.
        const previous = planetAngles.get(planet);
        if (previous !== undefined) angle += Math.round((previous - angle) / 360) * 360;
        planetAngles.set(planet, angle);
        return angle;
      });
      planets.forEach((planet, index) => planet.style.setProperty("--light", `${angles[index].toFixed(1)}deg`));
    };

    const solarLoop = now => {
      if (!solarVisible) return;
      // Cinturón a ~30 fps e iluminación cada ~120 ms (la sombra se suaviza con una transición CSS).
      if (now - lastBeltDraw > 33) {
        const delta = Math.min(0.1, (now - lastBeltTime) / 1000);
        lastBeltTime = now;
        lastBeltDraw = now;
        drawBelt(delta);
      }
      if (now - lastLighting > 120) {
        lastLighting = now;
        updateLighting();
      }
      window.requestAnimationFrame(solarLoop);
    };

    resizeBelt();
    drawBelt();
    let beltResizeTimer = 0;
    window.addEventListener("resize", () => {
      window.clearTimeout(beltResizeTimer);
      beltResizeTimer = window.setTimeout(() => {
        resizeBelt();
        drawBelt();
        updateLighting();
      }, 150);
    });
    window.addEventListener("load", updateLighting, { once: true });
    updateLighting();

    if (!reducedMotion && "IntersectionObserver" in window) {
      new IntersectionObserver(entries => {
        const wasVisible = solarVisible;
        solarVisible = entries[0].isIntersecting;
        solarSystem.classList.toggle("is-offscreen", !solarVisible);
        if (solarVisible && !wasVisible) {
          lastBeltTime = performance.now();
          window.requestAnimationFrame(solarLoop);
        }
      }, { rootMargin: "120px" }).observe(solarSystem);
    } else {
      window.setTimeout(updateLighting, 300);
    }
  }

  /* ---------- Pausa las animaciones del mapa cuando no se ve ---------- */
  const map = document.querySelector("#celestial-map");
  if (map && "IntersectionObserver" in window) {
    new IntersectionObserver(entries => {
      map.classList.toggle("is-offscreen", !entries[0].isIntersecting);
    }, { rootMargin: "100px" }).observe(map);
  }

  /* ---------- Apariciones escalonadas al hacer scroll ---------- */
  const revealGroups = [
    ".intro > *",
    ".section-title",
    ".panorama-scroll:not(.panorama-scroll--solar)",
    ".map-hint",
    ".solar-section__intro",
    ".panorama-scroll--solar",
    ".page-footer"
  ];
  const revealTargets = [];
  revealGroups.forEach(selector => {
    document.querySelectorAll(selector).forEach((element, index) => {
      element.setAttribute("data-reveal", "");
      element.style.setProperty("--reveal-delay", `${Math.min(index, 6) * 0.09}s`);
      revealTargets.push(element);
    });
  });
  if (!reducedMotion && "IntersectionObserver" in window) {
    const revealObserver = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-revealed");
        revealObserver.unobserve(entry.target);
      });
    }, { threshold: 0.08, rootMargin: "0px 0px -40px 0px" });
    revealTargets.forEach(element => revealObserver.observe(element));
  } else {
    revealTargets.forEach(element => element.classList.add("is-revealed"));
  }

  /* ---------- Rastro de luz al recorrer el mapa ---------- */
  if (map && finePointer && !reducedMotion) {
    let lastSpark = 0;
    let liveSparks = 0;
    map.addEventListener("pointermove", event => {
      const now = performance.now();
      if (now - lastSpark < 45 || liveSparks > 18) return;
      lastSpark = now;
      liveSparks += 1;
      const rect = map.getBoundingClientRect();
      const spark = document.createElement("span");
      spark.className = "trail-spark";
      spark.setAttribute("aria-hidden", "true");
      spark.style.left = `${event.clientX - rect.left}px`;
      spark.style.top = `${event.clientY - rect.top}px`;
      spark.style.setProperty("--spark-size", `${rand(2, 4.5).toFixed(1)}px`);
      spark.style.setProperty("--spark-drift", `${rand(-14, 14).toFixed(0)}px`);
      spark.addEventListener("animationend", () => {
        spark.remove();
        liveSparks -= 1;
      }, { once: true });
      map.append(spark);
    }, { passive: true });
  }
})();
