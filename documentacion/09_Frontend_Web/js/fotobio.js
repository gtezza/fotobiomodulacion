/**
 * fotobio.js — Controlador de Fotobiomodulación (ESP32)
 * Osciloscopio de salida única + Palancas de aceleración tipo avión con PointerEvents
 * Compatible: Chrome, Firefox, Brave, Edge — Responsive hasta tablet
 */

const FotobioController = (() => {
  // Configuración y puntos fijos
  const FRECUENCIAS = [5, 10, 20, 50, 100, 142]; // Puntos exactos sin intermedios
  const TIEMPO_MIN = 1;
  const TIEMPO_MAX = 300; // 5 minutos (300 s)

  // Estado local
  let estado = {
    activo: false,
    frecuencia: 20,
    tiempo_total_s: 60,
    tiempo_restante_s: 60,
    color_led: "Rojo",
    modo: "simulacion",
    esp32_ip: "192.168.1.150",
    esp32_conectado: false
  };

  let animacionScopeId = null;
  let timerInterval = null;
  let listenersConfigurados = false;

  let arrastrandoFreq = false;
  let arrastrandoTiempo = false;

  // Web Audio API para feedback sonoro discreto de cabina
  let audioCtx = null;
  function beep(frecuencia = 880, duracionMs = 120, tipo = "sine") {
    try {
      if (!audioCtx) {
        const AudioClass = window.AudioContext || window.webkitAudioContext;
        if (AudioClass) audioCtx = new AudioClass();
      }
      if (!audioCtx) return;
      if (audioCtx.state === "suspended") {
        audioCtx.resume();
      }
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = tipo;
      osc.frequency.setValueAtTime(frecuencia, audioCtx.currentTime);
      gain.gain.setValueAtTime(0.08, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + (duracionMs / 1000));
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + (duracionMs / 1000));
    } catch (e) {
      // Sin audio si el navegador bloquea autoplay
    }
  }

  /* ============================================================
     1. INICIALIZACIÓN DEL MÓDULO
     ============================================================ */
  async function init() {
    renderizarEscalaFrecuencia();
    if (!listenersConfigurados) {
      configurarEventosPalancas();
      configurarEventosColores();
      configurarBotonMaestro();
      configurarRedESP32();
      listenersConfigurados = true;
    }
    iniciarOsciloscopio();
    actualizarUICompleta();

    // Sincronizar estado inicial con backend si está disponible
    try {
      if (window.API && window.API.Fotobio) {
        const res = await API.Fotobio.obtenerEstado();
        if (res) {
          if (typeof res.frecuencia === "number") estado.frecuencia = res.frecuencia;
          if (typeof res.tiempo_total_s === "number") estado.tiempo_total_s = res.tiempo_total_s;
          estado.tiempo_restante_s = res.activo ? res.tiempo_restante_s : estado.tiempo_total_s;
          if (res.color_led) estado.color_led = res.color_led;
          estado.activo = !!res.activo;
          if (res.esp32_ip) estado.esp32_ip = res.esp32_ip;
          if (res.modo) estado.modo = res.modo;
          actualizarUICompleta();
        }
      }
    } catch (e) {
      console.warn("Fotobio: usando estado local predeterminado:", e);
      actualizarUICompleta();
    }
  }

  /* ============================================================
     2. PALANCA DE FRECUENCIA (5, 10, 20, 50, 100, 142 c/s)
     ============================================================ */
  function renderizarEscalaFrecuencia() {
    const contenedor = document.getElementById("scale-frecuencia");
    if (!contenedor) return;

    // Con flex-direction: column-reverse, el primero de la lista queda abajo (5 c/s) y el último arriba (142 c/s)
    contenedor.innerHTML = FRECUENCIAS.map((f, idx) => `
      <div class="scale-mark ${f === estado.frecuencia ? 'active' : ''}" data-freq="${f}" data-idx="${idx}" onclick="FotobioController.setFrecuencia(${f})">
        <div class="notch-line"></div>
        <div class="scale-label">
          <span>${f}</span>
          <span class="scale-unit">c/s</span>
        </div>
      </div>
    `).join("");
  }

  function posicionarGripFreq() {
    const grip = document.getElementById("grip-frecuencia");
    if (!grip) return;

    const idx = FRECUENCIAS.indexOf(estado.frecuencia);
    const ratio = idx >= 0 ? (idx / (FRECUENCIAS.length - 1)) : 0;
    const track = document.getElementById("track-frecuencia");
    const h = (track && track.clientHeight > 0) ? track.clientHeight : 240;
    const padding = 22; // Tope físico del pomo
    const yPx = padding + ratio * (h - 2 * padding);
    grip.style.bottom = `${yPx}px`;

    // Resaltar marca activa
    document.querySelectorAll("#scale-frecuencia .scale-mark").forEach(el => {
      const f = parseInt(el.dataset.freq, 10);
      el.classList.toggle("active", f === estado.frecuencia);
    });

    const displayFreq = document.getElementById("display-freq-readout");
    if (displayFreq) displayFreq.textContent = `${estado.frecuencia} c/s`;
  }

  function setFrecuencia(freq, syncBackend = true) {
    if (!FRECUENCIAS.includes(freq)) return;
    estado.frecuencia = freq;
    posicionarGripFreq();
    beep(500 + (FRECUENCIAS.indexOf(freq) * 80), 50, "triangle");

    if (syncBackend && window.API && window.API.Fotobio) {
      API.Fotobio.configurar({ frecuencia: freq }).catch(() => { });
    }
  }

  function cambiarPasoFrecuencia(delta) {
    const idxActual = FRECUENCIAS.indexOf(estado.frecuencia);
    const nuevoIdx = Math.max(0, Math.min(FRECUENCIAS.length - 1, idxActual + delta));
    setFrecuencia(FRECUENCIAS[nuevoIdx]);
  }

  /* ============================================================
     3. PALANCA DE TIEMPO (1 seg a 300 seg / 5 min)
     ============================================================ */
  function posicionarGripTiempo() {
    const grip = document.getElementById("grip-tiempo");
    if (!grip) return;

    const ratio = (estado.tiempo_total_s - TIEMPO_MIN) / (TIEMPO_MAX - TIEMPO_MIN);
    const porcentaje = Math.min(100, Math.max(0, ratio * 100));
    // La palanca se mueve de 0% (abajo) a 100% (arriba)
    grip.style.bottom = `${porcentaje}%`;

    // Resaltar la marca de tiempo más próxima
    document.querySelectorAll("#scale-tiempo .scale-mark").forEach(el => {
      const s = parseInt(el.dataset.seg, 10);
      el.classList.toggle("active", Math.abs(s - estado.tiempo_total_s) <= 25);
    });

    actualizarDisplayTiempo();
  }

  function setTiempoSegundos(segundos, syncBackend = true) {
    const s = Math.max(TIEMPO_MIN, Math.min(TIEMPO_MAX, Math.round(segundos)));
    estado.tiempo_total_s = s;
    if (!estado.activo) {
      estado.tiempo_restante_s = s;
    }
    posicionarGripTiempo();

    if (syncBackend && window.API && window.API.Fotobio) {
      API.Fotobio.configurar({ tiempo_total_s: s }).catch(() => { });
    }
  }

  function cambiarPasoTiempo(deltaSegundos) {
    setTiempoSegundos(estado.tiempo_total_s + deltaSegundos);
  }

  function formatearTiempo(segundos) {
    const min = Math.floor(segundos / 60);
    const seg = segundos % 60;
    return `${String(min).padStart(2, "0")}:${String(seg).padStart(2, "0")}`;
  }

  function actualizarDisplayTiempo() {
    const digitalReadout = document.getElementById("display-tiempo-digital");
    const subReadout = document.getElementById("display-tiempo-seg");
    const tMostrar = estado.activo ? estado.tiempo_restante_s : estado.tiempo_total_s;

    if (digitalReadout) digitalReadout.textContent = formatearTiempo(tMostrar);
    if (subReadout) subReadout.textContent = `${tMostrar} seg totales`;
  }

  /* ============================================================
     4. EVENTOS DE ARRASTRE DE PALANCAS TIPO AVIÓN (POINTER EVENTS)
     Soporte universal: Mouse, Touch y Rueda (Chrome, Firefox, Brave, Edge)
     ============================================================ */
  function configurarEventosPalancas() {
    // --- PALANCA DE FRECUENCIA ---
    const trackFreq = document.getElementById("track-frecuencia");
    if (trackFreq) {
      const resolverFreqPorY = (clientY) => {
        const rect = trackFreq.getBoundingClientRect();
        if (rect.height <= 0) return;
        // 0% abajo (rect.bottom), 100% arriba (rect.top)
        const yRelativo = Math.max(0, Math.min(rect.height, rect.bottom - clientY));
        const ratio = yRelativo / rect.height;
        const indexCloser = Math.round(ratio * (FRECUENCIAS.length - 1));
        const indexValido = Math.max(0, Math.min(FRECUENCIAS.length - 1, indexCloser));
        if (FRECUENCIAS[indexValido] !== estado.frecuencia) {
          setFrecuencia(FRECUENCIAS[indexValido], false);
        }
      };

      trackFreq.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        arrastrandoFreq = true;
        trackFreq.classList.add("dragging");
        try {
          trackFreq.setPointerCapture(e.pointerId);
        } catch (err) { }
        resolverFreqPorY(e.clientY);
      });

      trackFreq.addEventListener("pointermove", (e) => {
        if (!arrastrandoFreq) return;
        e.preventDefault();
        resolverFreqPorY(e.clientY);
      });

      const soltarFreq = (e) => {
        if (!arrastrandoFreq) return;
        arrastrandoFreq = false;
        trackFreq.classList.remove("dragging");
        try {
          trackFreq.releasePointerCapture(e.pointerId);
        } catch (err) { }
        if (window.API && window.API.Fotobio) {
          API.Fotobio.configurar({ frecuencia: estado.frecuencia }).catch(() => { });
        }
      };

      trackFreq.addEventListener("pointerup", soltarFreq);
      trackFreq.addEventListener("pointercancel", soltarFreq);

      // Soporte para rueda del ratón
      trackFreq.addEventListener("wheel", (e) => {
        e.preventDefault();
        if (e.deltaY < 0) {
          cambiarPasoFrecuencia(1); // Rueda arriba -> aumenta frecuencia
        } else if (e.deltaY > 0) {
          cambiarPasoFrecuencia(-1); // Rueda abajo -> disminuye frecuencia
        }
      }, { passive: false });
    }

    // --- PALANCA DE TIEMPO ---
    const trackTiempo = document.getElementById("track-tiempo");
    if (trackTiempo) {
      const resolverTiempoPorY = (clientY) => {
        const rect = trackTiempo.getBoundingClientRect();
        if (rect.height <= 0) return;
        // 0% abajo (rect.bottom), 100% arriba (rect.top)
        const yRelativo = Math.max(0, Math.min(rect.height, rect.bottom - clientY));
        const ratio = yRelativo / rect.height;
        const segundos = TIEMPO_MIN + ratio * (TIEMPO_MAX - TIEMPO_MIN);
        setTiempoSegundos(segundos, false);
      };

      trackTiempo.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        arrastrandoTiempo = true;
        trackTiempo.classList.add("dragging");
        try {
          trackTiempo.setPointerCapture(e.pointerId);
        } catch (err) { }
        resolverTiempoPorY(e.clientY);
      });

      trackTiempo.addEventListener("pointermove", (e) => {
        if (!arrastrandoTiempo) return;
        e.preventDefault();
        resolverTiempoPorY(e.clientY);
      });

      const soltarTiempo = (e) => {
        if (!arrastrandoTiempo) return;
        arrastrandoTiempo = false;
        trackTiempo.classList.remove("dragging");
        try {
          trackTiempo.releasePointerCapture(e.pointerId);
        } catch (err) { }
        if (window.API && window.API.Fotobio) {
          API.Fotobio.configurar({ tiempo_total_s: estado.tiempo_total_s }).catch(() => { });
        }
      };

      trackTiempo.addEventListener("pointerup", soltarTiempo);
      trackTiempo.addEventListener("pointercancel", soltarTiempo);

      // Soporte para rueda del ratón
      trackTiempo.addEventListener("wheel", (e) => {
        e.preventDefault();
        const delta = e.deltaY < 0 ? 5 : -5;
        cambiarPasoTiempo(delta);
      }, { passive: false });
    }

    // Fallback de seguridad global por si se libera fuera del elemento sin captura
    window.addEventListener("pointerup", () => {
      if (arrastrandoFreq || arrastrandoTiempo) {
        if (trackFreq) trackFreq.classList.remove("dragging");
        if (trackTiempo) trackTiempo.classList.remove("dragging");
        arrastrandoFreq = false;
        arrastrandoTiempo = false;
        if (window.API && window.API.Fotobio) {
          API.Fotobio.configurar({
            frecuencia: estado.frecuencia,
            tiempo_total_s: estado.tiempo_total_s
          }).catch(() => { });
        }
      }
    });
  }

  /* ============================================================
     5. SELECTOR DE COLORES DE LEDS (UNO POR VEZ)
     ============================================================ */
  function configurarEventosColores() {
    document.querySelectorAll(".led-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        const color = btn.dataset.color;
        if (color) setColorLed(color);
      });
    });
  }

  function setColorLed(color) {
    if (!["IR", "Azul", "Rojo", "Verde"].includes(color)) return;
    estado.color_led = color;

    document.querySelectorAll(".led-btn").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.color === color);
    });

    // Actualizar el nodo/conector de salida única del osciloscopio
    const mapCanal = {
      "IR": { tag: "A", sub: "IR", cls: "color-ir" },
      "Azul": { tag: "B", sub: "AZUL", cls: "color-azul" },
      "Rojo": { tag: "C", sub: "ROJO", cls: "color-rojo" },
      "Verde": { tag: "D", sub: "VERDE", cls: "color-verde" }
    };
    const info = mapCanal[color] || mapCanal["Rojo"];
    const singleNode = document.getElementById("scope-single-node");
    if (singleNode) {
      singleNode.className = "scope-single-input-node " + info.cls;
      const tagEl = document.getElementById("scope-single-ch-tag");
      const subEl = document.getElementById("scope-single-ch-sub");
      if (tagEl) tagEl.textContent = info.tag;
      if (subEl) subEl.textContent = info.sub;
    }

    const badgeColor = document.getElementById("scope-color-badge");
    if (badgeColor) badgeColor.textContent = color;

    beep(440, 60, "sine");

    if (window.API && window.API.Fotobio) {
      API.Fotobio.configurar({ color_led: color }).catch(() => { });
    }
  }

  /* ============================================================
     6. BOTÓN MAESTRO DE INICIO / PARADA
     ============================================================ */
  function configurarBotonMaestro() {
    const btn = document.getElementById("master-start-btn");
    if (!btn) return;

    btn.addEventListener("click", () => {
      toggleTratamiento();
    });
  }

  function toggleTratamiento() {
    if (estado.activo) {
      detenerTratamiento(true);
    } else {
      iniciarTratamiento();
    }
  }

  async function iniciarTratamiento() {
    estado.activo = true;
    estado.tiempo_restante_s = estado.tiempo_total_s;
    actualizarBotonMaestroUI();
    beep(880, 250, "sine");

    // Temporizador regresivo en frontend
    clearInterval(timerInterval);
    timerInterval = setInterval(() => {
      if (estado.tiempo_restante_s > 0) {
        estado.tiempo_restante_s--;
        actualizarDisplayTiempo();
        if (estado.tiempo_restante_s <= 3 && estado.tiempo_restante_s > 0) {
          beep(1000, 80, "square"); // Beep de advertencia previo al corte
        }
      } else {
        finalizarPorTiempo();
      }
    }, 1000);

    if (window.UI && UI.toast) {
      UI.toast(`Emisión iniciada: ${estado.color_led} @ ${estado.frecuencia} c/s`, "success");
    }

    try {
      if (window.API && window.API.Fotobio) {
        await API.Fotobio.iniciar({
          frecuencia: estado.frecuencia,
          tiempo_total_s: estado.tiempo_total_s,
          color_led: estado.color_led
        });
      }
    } catch (e) {
      console.warn("Emisión local (offline):", e);
    }
  }

  async function detenerTratamiento(manual = true) {
    estado.activo = false;
    clearInterval(timerInterval);
    estado.tiempo_restante_s = estado.tiempo_total_s;
    actualizarBotonMaestroUI();
    actualizarDisplayTiempo();
    beep(330, 200, "sawtooth");

    if (manual && window.UI && UI.toast) {
      UI.toast("Emisión detenida por el operador", "info");
    }

    try {
      if (window.API && window.API.Fotobio) {
        await API.Fotobio.detener();
      }
    } catch (e) {
      console.warn("Detención local (offline):", e);
    }
  }

  function finalizarPorTiempo() {
    estado.activo = false;
    clearInterval(timerInterval);
    estado.tiempo_restante_s = estado.tiempo_total_s;
    actualizarBotonMaestroUI();
    actualizarDisplayTiempo();

    // Tono de completado armónico
    beep(523, 150, "sine");
    setTimeout(() => beep(659, 150, "sine"), 160);
    setTimeout(() => beep(784, 300, "sine"), 320);

    if (window.UI && UI.toast) {
      UI.toast("¡Sesión completada con éxito! Señal de parada enviada al ESP32.", "success");
    }

    if (window.API && window.API.Fotobio) {
      API.Fotobio.detener().catch(() => { });
    }
  }

  function actualizarBotonMaestroUI() {
    const btn = document.getElementById("master-start-btn");
    const ring = document.getElementById("status-pulse-indicator");
    const txtHeadline = document.getElementById("status-headline-text");
    const streamInd = document.getElementById("scope-stream-indicator");

    if (!btn) return;

    if (estado.activo) {
      btn.className = "master-push-btn running";
      btn.innerHTML = `<span>⏹</span> DETENER EMISIÓN`;
      if (ring) ring.className = "status-pulse-ring active";
      if (txtHeadline) txtHeadline.textContent = `EMITIENDO — ${estado.color_led} @ ${estado.frecuencia} c/s`;
      if (streamInd) streamInd.textContent = `SALIDA PWM ACTIVA · ${estado.frecuencia} c/s`;
    } else {
      btn.className = "master-push-btn ready";
      btn.innerHTML = `<span>▶</span> INICIAR TRATAMIENTO`;
      if (ring) ring.className = "status-pulse-ring";
      if (txtHeadline) txtHeadline.textContent = "SISTEMA LISTO EN ESPERA";
      if (streamInd) streamInd.textContent = "SALIDA PWM EN REPOSO";
    }
  }

  function actualizarUICompleta() {
    posicionarGripFreq();
    posicionarGripTiempo();
    setColorLed(estado.color_led);
    actualizarBotonMaestroUI();
  }

  /* ============================================================
     7. OSCILOSCOPIO DIGITAL EN CANVAS (LÍNEA ÚNICA CENTRADA)
     ============================================================ */
  function iniciarOsciloscopio() {
    const canvas = document.getElementById("scope-canvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");

    function redimensionarCanvas() {
      const parent = canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      canvas.width = rect.width || 600;
      canvas.height = rect.height || 124;
    }
    redimensionarCanvas();
    window.addEventListener("resize", redimensionarCanvas);

    let faseGlobal = 0;

    const PALETA_COLORES = {
      "IR": { stroke: "#eab308", glow: "#facc15", dim: "rgba(234, 179, 8, 0.45)" },
      "Azul": { stroke: "#3b82f6", glow: "#60a5fa", dim: "rgba(59, 130, 246, 0.45)" },
      "Rojo": { stroke: "#ef4444", glow: "#f87171", dim: "rgba(239, 68, 68, 0.45)" },
      "Verde": { stroke: "#22c55e", glow: "#4ade80", dim: "rgba(34, 197, 94, 0.45)" }
    };

    function renderFrame() {
      const W = canvas.width;
      const H = canvas.height;

      // 1. Fondo oscuro
      ctx.fillStyle = "#08100a";
      ctx.fillRect(0, 0, W, H);

      // 2. Retícula verde
      ctx.strokeStyle = "rgba(34, 197, 94, 0.12)";
      ctx.lineWidth = 1;

      const divisionesX = 16;
      const divisionesY = 4;
      const stepX = W / divisionesX;
      const stepY = H / divisionesY;

      ctx.beginPath();
      for (let x = 0; x <= W; x += stepX) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, H);
      }
      for (let y = 0; y <= H; y += stepY) {
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
      }
      ctx.stroke();

      // Línea horizontal central reforzada
      ctx.strokeStyle = "rgba(34, 197, 94, 0.25)";
      ctx.beginPath();
      ctx.moveTo(0, H / 2);
      ctx.lineTo(W, H / 2);
      ctx.stroke();

      // 3. Trazado de LÍNEA ÚNICA centrada
      const colorActual = estado.color_led || "Rojo";
      const configColor = PALETA_COLORES[colorActual] || PALETA_COLORES["Rojo"];
      const yCentro = H / 2;

      const velocidadFase = estado.activo ? (estado.frecuencia * 0.035) : 0.004;
      faseGlobal += velocidadFase;

      const estaActivo = estado.activo;
      const amplitud = estaActivo ? (H * 0.35) : 2.5;

      ctx.strokeStyle = estaActivo ? configColor.stroke : configColor.dim;
      ctx.lineWidth = estaActivo ? 2.8 : 1.8;
      ctx.shadowColor = estaActivo ? configColor.glow : "transparent";
      ctx.shadowBlur = estaActivo ? 12 : 0;

      ctx.beginPath();
      for (let x = 0; x < W; x += 2) {
        const t = (x / W) * (estado.frecuencia / 4.0) + faseGlobal;
        let yOffset = 0;

        if (!estaActivo) {
          yOffset = (Math.sin(x * 0.15 + faseGlobal) * 1.5) + ((Math.random() - 0.5) * 1.2);
        } else {
          const sinVal = Math.sin(t * Math.PI * 2);
          yOffset = Math.tanh(sinVal * 14) * amplitud;
        }

        const yFinal = yCentro + yOffset;
        if (x === 0) ctx.moveTo(x, yFinal);
        else ctx.lineTo(x, yFinal);
      }
      ctx.stroke();
      ctx.shadowBlur = 0;

      animacionScopeId = requestAnimationFrame(renderFrame);
    }

    if (animacionScopeId) cancelAnimationFrame(animacionScopeId);
    animacionScopeId = requestAnimationFrame(renderFrame);
  }

  /* ============================================================
     8. CONFIGURACIÓN DE RED / ENLACE ESP32
     ============================================================ */
  function configurarRedESP32() {
    const btnModo = document.getElementById("btn-toggle-modo-esp32");
    const inputIp = document.getElementById("input-esp32-ip");

    if (btnModo) {
      btnModo.addEventListener("click", () => {
        const nuevoModo = estado.modo === "simulacion" ? "esp32_real" : "simulacion";
        estado.modo = nuevoModo;
        btnModo.textContent = nuevoModo === "esp32_real" ? "Modo: ESP32 Hardware Real" : "Modo: Simulación / Mockup";
        if (window.UI && UI.toast) UI.toast(`Modo cambiado a: ${nuevoModo}`, "info");
        if (window.API && window.API.Fotobio) {
          API.Fotobio.configurar({ modo: nuevoModo }).catch(() => { });
        }
      });
    }

    if (inputIp) {
      inputIp.value = estado.esp32_ip;
      inputIp.addEventListener("change", () => {
        estado.esp32_ip = inputIp.value.trim();
        if (window.API && window.API.Fotobio) {
          API.Fotobio.configurar({ esp32_ip: estado.esp32_ip }).catch(() => { });
        }
        if (window.UI && UI.toast) UI.toast(`IP de ESP32 guardada: ${estado.esp32_ip}`, "success");
      });
    }
  }

  // Auto-inicialización al cargar el DOM o si ya está listo
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      init();
    });
  } else {
    setTimeout(init, 50);
  }

  return {
    init,
    setFrecuencia,
    setTiempoSegundos,
    cambiarPasoFrecuencia,
    cambiarPasoTiempo,
    setColorLed,
    toggleTratamiento,
    iniciarTratamiento,
    detenerTratamiento,
    destruir: () => {
      if (animacionScopeId) cancelAnimationFrame(animacionScopeId);
      clearInterval(timerInterval);
    }
  };
})();

window.FotobioController = FotobioController;
