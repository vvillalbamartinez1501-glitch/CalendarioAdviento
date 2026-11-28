/*
 * Efectos puramente visuales del calendario.
 * No toca el progreso, el desbloqueo ni la navegación: solo dibuja y anima.
 */
(() => {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const DPR = Math.min(window.devicePixelRatio || 1, 2);
  const root = document.documentElement;
  root.classList.add("fx");

  const rand = (min, max) => min + Math.random() * (max - min);
  const pick = list => list[Math.floor(Math.random() * list.length)];

  /* ---------- Cielo de estrellas en tres capas ---------- */
  const starfield = document.querySelector(".starfield");
  const STAR_COLORS = ["#ffffff", "#ffffff", "#e6efff", "#cfe0ff", "#a9c6ff", "#fff3dd", "#ffe2b8", "#ffd0a0"];
  const spriteCache = new Map();

  function getSprite(color) {
    if (spriteCache.has(color)) return spriteCache.get(color);
    const size = 64;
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

  if (starfield) {
    const canvas = document.createElement("canvas");
    canvas.className = "starfield__canvas";
    starfield.append(canvas);
    const ctx = canvas.getContext("2d");
    const LAYERS = [
      { share: 0.6, size: [0.35, 0.8], alpha: [0.25, 0.6], depth: 0.02, mouse: 6, twinkle: 0.2 },
      { share: 0.28, size: [0.7, 1.25], alpha: [0.45, 0.85], depth: 0.06, mouse: 14, twinkle: 0.35 },
      { share: 0.12, size: [1.1, 1.9], alpha: [0.7, 1], depth: 0.13, mouse: 26, twinkle: 0.45 }
    ];
    let width = 0;
    let height = 0;
    let stars = [];
    let shootingStars = [];
    let nextShootingStar = performance.now() + rand(2500, 6000);
    let pointerX = 0;
    let pointerY = 0;
    let easedX = 0;
    let easedY = 0;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * DPR);
      canvas.height = Math.round(height * DPR);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      const total = Math.min(950, Math.round((width * height) / 2100));
      stars = [];
      LAYERS.forEach(layer => {
        const count = Math.round(total * layer.share);
        for (let index = 0; index < count; index += 1) {
          stars.push({
            layer,
            x: Math.random(),
            y: Math.random(),
            size: rand(...layer.size),
            alpha: rand(...layer.alpha),
            color: pick(STAR_COLORS),
            speed: rand(0.6, 2.2),
            phase: rand(0, Math.PI * 2)
          });
        }
      });
      if (reducedMotion) draw(performance.now());
    };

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

    const draw = now => {
      ctx.clearRect(0, 0, width, height);
      const scroll = window.scrollY;
      easedX += (pointerX - easedX) * 0.04;
      easedY += (pointerY - easedY) * 0.04;
      const time = now / 1000;

      for (const star of stars) {
        const { layer } = star;
        let x = star.x * width + easedX * layer.mouse;
        let y = star.y * height - (reducedMotion ? 0 : scroll * layer.depth) + easedY * layer.mouse;
        x = ((x % width) + width) % width;
        y = ((y % height) + height) % height;
        const twinkle = reducedMotion ? 1 : 1 - layer.twinkle + layer.twinkle * Math.sin(time * star.speed + star.phase);
        const drawSize = star.size * 7;
        ctx.globalAlpha = star.alpha * twinkle;
        ctx.drawImage(getSprite(star.color), x - drawSize / 2, y - drawSize / 2, drawSize, drawSize);
      }

      if (!reducedMotion) {
        if (now > nextShootingStar) spawnShootingStar(now);
        shootingStars = shootingStars.filter(shot => now - shot.born < shot.life);
        for (const shot of shootingStars) {
          const progress = (now - shot.born) / shot.life;
          const travelled = (shot.speed * (now - shot.born)) / 1000;
          const headX = shot.x + shot.dx * travelled;
          const headY = shot.y + shot.dy * travelled;
          const tailX = headX - shot.dx * shot.length;
          const tailY = headY - shot.dy * shot.length;
          const fade = Math.sin(progress * Math.PI);
          const gradient = ctx.createLinearGradient(headX, headY, tailX, tailY);
          gradient.addColorStop(0, `rgba(255,255,255,${0.95 * fade})`);
          gradient.addColorStop(0.25, `rgba(190,225,255,${0.5 * fade})`);
          gradient.addColorStop(1, "rgba(160,200,255,0)");
          ctx.globalAlpha = 1;
          ctx.strokeStyle = gradient;
          ctx.lineWidth = 1.4;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(headX, headY);
          ctx.lineTo(tailX, tailY);
          ctx.stroke();
          ctx.globalAlpha = fade;
          ctx.drawImage(getSprite("#dff0ff"), headX - 9, headY - 9, 18, 18);
        }
      }
      ctx.globalAlpha = 1;
    };

    const loop = now => {
      draw(now);
      window.requestAnimationFrame(loop);
    };

    window.addEventListener("resize", resize);
    resize();
    if (reducedMotion) {
      window.addEventListener("scroll", () => draw(performance.now()), { passive: true });
    } else {
      if (finePointer) {
        window.addEventListener("pointermove", event => {
          pointerX = event.clientX / window.innerWidth - 0.5;
          pointerY = event.clientY / window.innerHeight - 0.5;
        }, { passive: true });
      }
      let scrollQueued = false;
      window.addEventListener("scroll", () => {
        if (scrollQueued) return;
        scrollQueued = true;
        window.requestAnimationFrame(() => {
          starfield.style.setProperty("--parallax-y", `${(-window.scrollY * 0.05).toFixed(1)}px`);
          scrollQueued = false;
        });
      }, { passive: true });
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
    const asteroids = Array.from({ length: 320 }, () => {
      const spread = (Math.random() + Math.random() + Math.random()) / 3 - 0.5;
      return {
        angle: rand(0, Math.PI * 2),
        radius: 1 + spread * 0.085,
        size: Math.random() < 0.08 ? rand(1.3, 2) : rand(0.45, 1.15),
        alpha: rand(0.25, 0.85),
        color: pick(["#b9a894", "#8f8579", "#cdbfae", "#a3927f", "#7d7671"]),
        speed: (Math.PI * 2) / rand(95, 125)
      };
    });
    let beltWidth = 0;
    let beltHeight = 0;
    let solarVisible = false;
    let lastTime = performance.now();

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
      for (const rock of asteroids) {
        rock.angle += rock.speed * delta;
        const x = cx + Math.cos(rock.angle) * rx * rock.radius;
        const y = cy + Math.sin(rock.angle) * ry * rock.radius;
        beltCtx.globalAlpha = rock.alpha;
        beltCtx.fillStyle = rock.color;
        beltCtx.beginPath();
        beltCtx.arc(x, y, rock.size / 2, 0, Math.PI * 2);
        beltCtx.fill();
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
      const angles = planets.map(planet => {
        const rect = planet.getBoundingClientRect();
        return Math.atan2(sunY - (rect.top + rect.height / 2), sunX - (rect.left + rect.width / 2)) * (180 / Math.PI);
      });
      planets.forEach((planet, index) => planet.style.setProperty("--light", `${angles[index].toFixed(1)}deg`));
    };

    const solarLoop = now => {
      if (!solarVisible) return;
      const delta = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;
      drawBelt(delta);
      updateLighting();
      window.requestAnimationFrame(solarLoop);
    };

    resizeBelt();
    drawBelt();
    window.addEventListener("resize", () => {
      resizeBelt();
      drawBelt();
      updateLighting();
    });
    window.addEventListener("load", updateLighting, { once: true });
    updateLighting();

    if (!reducedMotion && "IntersectionObserver" in window) {
      new IntersectionObserver(entries => {
        const wasVisible = solarVisible;
        solarVisible = entries[0].isIntersecting;
        if (solarVisible && !wasVisible) {
          lastTime = performance.now();
          window.requestAnimationFrame(solarLoop);
        }
      }, { rootMargin: "120px" }).observe(solarSystem);
    } else {
      window.setTimeout(updateLighting, 300);
    }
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
  const map = document.querySelector("#celestial-map");
  if (map && finePointer && !reducedMotion) {
    let lastSpark = 0;
    map.addEventListener("pointermove", event => {
      const now = performance.now();
      if (now - lastSpark < 38) return;
      lastSpark = now;
      const rect = map.getBoundingClientRect();
      const spark = document.createElement("span");
      spark.className = "trail-spark";
      spark.setAttribute("aria-hidden", "true");
      spark.style.left = `${event.clientX - rect.left}px`;
      spark.style.top = `${event.clientY - rect.top}px`;
      spark.style.setProperty("--spark-size", `${rand(2, 4.5).toFixed(1)}px`);
      spark.style.setProperty("--spark-drift", `${rand(-14, 14).toFixed(0)}px`);
      spark.addEventListener("animationend", () => spark.remove(), { once: true });
      map.append(spark);
    }, { passive: true });
  }
})();
