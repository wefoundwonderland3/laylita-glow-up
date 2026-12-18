import { db, escapeHtml, resolveServiceImage } from "./firebase-config.js";
import { DEFAULT_SERVICES } from "./default-services.js";
import { collection, getDocs, query, where } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const tabButtons = document.querySelectorAll(".tab-btn");
const panelTest1 = document.getElementById("panel-test1");
const panelTest2 = document.getElementById("panel-test2");

let liveServices = [...DEFAULT_SERVICES];
// Guarda el servicio previo si la clienta llega desde Test 1 con un Combo (Cejas + Pestañas)
let carriedComboService = null;

async function syncServices() {
  try {
    const q = query(collection(db, "servicios"), where("activo", "==", true));
    const snap = await getDocs(q);
    if (!snap.empty) {
      liveServices = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      if (carriedComboService) {
        const refreshed = liveServices.find(s => s.id === carriedComboService.id);
        if (refreshed) {
          carriedComboService = refreshed;
          renderComboContextBanner();
        }
      }
    }
  } catch (_) {
    // Mantiene respaldo local
  }
}
syncServices();

function findMatchingService(keyword, fallbackId) {
  return (
    liveServices.find(s => s.id === fallbackId) ||
    liveServices.find(s => s.nombre.toLowerCase().includes(keyword.toLowerCase())) ||
    DEFAULT_SERVICES.find(s => s.id === fallbackId) ||
    liveServices[0]
  );
}

function renderComboContextBanner() {
  let banner = document.getElementById("combo-context-banner");
  if (!carriedComboService) {
    if (banner) banner.remove();
    return;
  }

  if (!banner) {
    banner = document.createElement("div");
    banner.id = "combo-context-banner";
    Object.assign(banner.style, {
      background: "var(--bg-blush)",
      border: "1.5px solid var(--border-soft)",
      borderRadius: "14px",
      padding: "12px 16px",
      marginBottom: "18px",
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
      flexWrap: "wrap",
      gap: "10px",
      fontSize: "0.9rem"
    });
    panelTest2.insertBefore(banner, panelTest2.firstChild);
  }

  banner.innerHTML = `
    <span>
      ✨ Manteniendo tu paquete del Test 1: <strong>${escapeHtml(carriedComboService.nombre)}</strong> ($${Number(carriedComboService.precio).toFixed(2)} • ${escapeHtml(carriedComboService.duracionMin)} min). Solo definiremos el estilo de tus pestañas.
    </span>
    <button type="button" id="btn-clear-combo" class="btn btn-soft btn-sm">Quitar combo</button>
  `;

  document.getElementById("btn-clear-combo")?.addEventListener("click", () => {
    carriedComboService = null;
    renderComboContextBanner();
  });
}

function switchTab(tabName) {
  tabButtons.forEach(btn => {
    const isActive = btn.dataset.tab === tabName;
    btn.classList.toggle("active", isActive);
    btn.setAttribute("aria-pressed", String(isActive));
  });
  panelTest1.style.display = tabName === "test1" ? "block" : "none";
  panelTest2.style.display = tabName === "test2" ? "block" : "none";
  if (tabName === "test2") {
    renderComboContextBanner();
  }
  window.scrollTo({ top: 0, behavior: "smooth" });
}

tabButtons.forEach(btn => {
  btn.addEventListener("click", () => switchTab(btn.dataset.tab));
});

const urlParams = new URLSearchParams(window.location.search);
if (urlParams.get("combo")) {
  carriedComboService = findMatchingService("combo glow up", urlParams.get("combo"));
}
if (urlParams.get("tab") === "test2") {
  switchTab("test2");
}

const answersTest1 = { zona: null, acabado: null, mantenimiento: null };
const answersTest2 = { formaOjo: null, efecto: null, volumen: null };

function bindOptionSelection(panelEl, stateObj) {
  const groups = panelEl.querySelectorAll(".options-grid");
  groups.forEach(group => {
    const qKey = group.dataset.q;
    const cards = group.querySelectorAll(".option-card");
    cards.forEach(card => {
      card.setAttribute("aria-pressed", "false");
      card.addEventListener("click", () => {
        cards.forEach(c => {
          c.classList.remove("selected");
          c.setAttribute("aria-pressed", "false");
        });
        card.classList.add("selected");
        card.setAttribute("aria-pressed", "true");
        stateObj[qKey] = card.dataset.val;
      });
    });
  });
}

bindOptionSelection(panelTest1, answersTest1);
bindOptionSelection(panelTest2, answersTest2);

// Árbol de decisión Test 1: Orientación de Servicio
function evaluateTest1({ zona, acabado, mantenimiento }) {
  if (zona === "cejas") {
    if (acabado === "natural" && mantenimiento === "baja") {
      return {
        service: findMatchingService("perfilado", "perfilado-cejas"),
        razon: "Ideal para limpiar y armonizar la forma natural de tus cejas con mínimo mantenimiento diario.",
        includesExtensions: false,
        isCombo: false
      };
    }
    return {
      service: findMatchingService("laminado", "laminado-cejas"),
      razon: "Alinea y fija el vello hacia arriba logrando cejas más pobladas, definidas y peinadas por semanas.",
      includesExtensions: false,
      isCombo: false
    };
  }

  if (zona === "pestanas") {
    if (acabado === "natural" || mantenimiento === "baja") {
      return {
        service: findMatchingService("lifting", "lifting-pestanas"),
        razon: "Eleva y curva tus pestañas naturales desde la raíz sin necesidad de extensiones ni retoques quincenales.",
        includesExtensions: false,
        isCombo: false
      };
    }
    if (acabado === "glamuroso" || mantenimiento === "alta") {
      return {
        service: findMatchingService("volumen", "extensiones-volumen"),
        razon: "Aporta densidad, largo y un efecto de maquillaje listo desde que te despiertas.",
        includesExtensions: true,
        isCombo: false
      };
    }
    return {
      service: findMatchingService("pelo a pelo", "extensiones-pelo-a-pelo"),
      razon: "Extiende una por una tus pestañas naturales para lograr definición elegante y ligera.",
      includesExtensions: true,
      isCombo: false
    };
  }

  // Zona: Ambas (Cejas + Pestañas)
  if (acabado === "natural" || mantenimiento === "baja") {
    return {
      service: findMatchingService("combo natural", "combo-natural"),
      razon: "La combinación perfecta para realzar tu mirada de forma fresca y natural sin retoques frecuentes.",
      includesExtensions: false,
      isCombo: true
    };
  }
  return {
    service: findMatchingService("combo glow up", "combo-glow-up"),
    razon: "Transformación integral para enmarcar tus ojos con máxima definición, volumen y cejas laminadas.",
    includesExtensions: true,
    isCombo: true
  };
}

// Árbol de decisión Test 2: Diseño de Pestañas Postizas
function evaluateTest2({ formaOjo, efecto, volumen }) {
  let diseno = "Diseño Clásico Natural";
  let curvatura = "Curvatura C (largos 8 mm – 11 mm)";
  let explicacion = "Mantiene una transición armónica que acompaña el crecimiento natural de tus pestañas.";
  let standaloneService = volumen === "sutil"
    ? findMatchingService("pelo a pelo", "extensiones-pelo-a-pelo")
    : findMatchingService("volumen", "extensiones-volumen");

  if (formaOjo === "encapotado") {
    diseno = efecto === "alargado" ? "Diseño Cat-Eye Suave en Curvatura L" : "Diseño Open-Eye en Curvatura L / M";
    curvatura = "Curvatura L o M (largos moderados 8 mm – 11 mm)";
    explicacion = "La base plana y elevación angular de la curvatura L evita que las puntas rocen con el pliegue del párpado, abriendo la mirada sin pesar.";
    standaloneService = findMatchingService("curvatura l", "extensiones-curvatura-l");
  } else if (formaOjo === "redondo" && efecto === "alargado") {
    diseno = "Diseño Cat-Eye Estilizado";
    curvatura = "Curvatura C (largos progresivos 8 mm – 12 mm)";
    explicacion = "Al concentrar el mayor largo hacia la comisura externa, estiliza visualmente el ojo redondo creando un efecto rasgado muy favorecedor.";
    standaloneService = findMatchingService("cat-eye", "extensiones-cat-eye");
  } else if (formaOjo === "almendrado" && efecto === "abierto") {
    diseno = "Diseño Doll-Eye (Efecto Muñeca)";
    curvatura = "Curvatura CC (mayor largo central 10 mm – 12 mm)";
    explicacion = "Tus ojos almendrados permiten jugar con el largo en el centro del iris para dar amplitud, luminosidad y dulzura.";
    standaloneService = findMatchingService("doll-eye", "extensiones-doll-eye");
  } else if (formaOjo === "rasgado") {
    diseno = efecto === "abierto" ? "Diseño Doll-Eye Equilibrado" : "Diseño Ardilla (Squirrel)";
    curvatura = "Curvatura CC (pico de largo bajo el arco de la ceja)";
    explicacion = "Eleva el punto más alto justo debajo del arco ciliar para levantar visualmente el extremo del ojo sin alargarlo en exceso.";
    standaloneService = efecto === "abierto"
      ? findMatchingService("doll-eye", "extensiones-doll-eye")
      : findMatchingService("volumen", "extensiones-volumen");
  } else if (efecto === "alargado") {
    diseno = "Diseño Cat-Eye Progresivo";
    curvatura = "Curvatura C / CC (8 mm – 12 mm)";
    explicacion = "Aporta un acabado estilo eyeliner sutil que alarga la mirada con elegancia.";
    standaloneService = findMatchingService("cat-eye", "extensiones-cat-eye");
  }

  // Si la clienta viene con el Combo de Cejas + Pestañas, conservar el Combo completo
  const finalService = carriedComboService || standaloneService;
  const estiloDensidad = volumen === "sutil" ? "acabado sutil" : "acabado con volumen";

  return { diseno, curvatura, explicacion, service: finalService, isCombo: Boolean(carriedComboService), estiloDensidad };
}

document.getElementById("btn-eval-test1").addEventListener("click", () => {
  if (!answersTest1.zona || !answersTest1.acabado || !answersTest1.mantenimiento) {
    alert("Por favor responde las 3 preguntas antes de ver tu recomendación.");
    return;
  }

  const { service, razon, includesExtensions, isCombo } = evaluateTest1(answersTest1);
  const box = document.getElementById("result-test1");

  const actionsHtml = includesExtensions
    ? `
      <div style="background: var(--bg-blush); border: 1px solid var(--border-soft); border-radius: 16px; padding: 16px; margin-bottom: 14px;">
        <p style="font-size: 0.92rem; margin-bottom: 12px;">
          ✨ <strong>Paso siguiente:</strong> Como tu recomendación incluye <strong>extensiones de pestañas</strong>${isCombo ? " junto con tus cejas" : ""}, completa el <strong>Test 2</strong> para elegir el diseño ideal (<em>Cat-Eye</em>, <em>Doll-Eye</em> o <em>Curvatura L</em>) según la forma de tus ojos.
        </p>
        <button type="button" id="btn-jump-test2" class="btn btn-primary" style="width: 100%;">
          Ir al Test 2: Descubrir mi diseño de pestañas →
        </button>
      </div>
      <div style="text-align: center;">
        <a href="agendar.html?servicio=${encodeURIComponent(service.id)}&direct=1" style="font-size: 0.86rem; color: var(--text-muted); text-decoration: underline;">
          O saltar este paso y agendar directamente
        </a>
      </div>
    `
    : `
      <a href="agendar.html?servicio=${encodeURIComponent(service.id)}&direct=1" class="btn btn-primary" style="width: 100%;">
        Elegir fecha y hora para este servicio
      </a>
    `;

  const imgUrl = resolveServiceImage(service, DEFAULT_SERVICES);
  box.innerHTML = `
    <div class="result-service-hero">
      <img class="result-service-img" src="${escapeHtml(imgUrl)}" alt="${escapeHtml(service.nombre)}" loading="lazy" decoding="async" />
      <div>
        <span class="card-tag">Servicio Recomendado</span>
        <h2 style="font-size: 1.9rem; margin: 6px 0 8px;">${escapeHtml(service.nombre)}</h2>
        <p style="font-weight: 700; color: var(--accent-pink); margin-bottom: 10px;">
          ⏱ ${escapeHtml(service.duracionMin)} min • Tarifa: $${Number(service.precio).toFixed(2)} USD
        </p>
        <p>${escapeHtml(razon)}</p>
      </div>
    </div>
    <div class="disclaimer-note">
      <strong>Nota importante:</strong> Esta sugerencia es orientativa y no sustituye una evaluación profesional. Antes de iniciar el procedimiento realizamos una revisión presencial de la salud de tu vello o pestaña natural y prueba de sensibilidad.
    </div>
    ${actionsHtml}
  `;
  box.classList.add("visible");

  if (includesExtensions) {
    document.getElementById("btn-jump-test2")?.addEventListener("click", () => {
      carriedComboService = isCombo ? service : null;
      switchTab("test2");
    });
  }

  box.scrollIntoView({ behavior: "smooth", block: "nearest" });
});

document.getElementById("btn-eval-test2").addEventListener("click", () => {
  if (!answersTest2.formaOjo || !answersTest2.efecto || !answersTest2.volumen) {
    alert("Por favor selecciona una opción en las 3 preguntas para calcular tu diseño.");
    return;
  }

  const { diseno, curvatura, explicacion, service, isCombo, estiloDensidad } = evaluateTest2(answersTest2);
  const box = document.getElementById("result-test2");

  const notaTexto = isCombo
    ? `${service.nombre} (${diseno}, ${curvatura}, ${estiloDensidad})`
    : `${diseno} (${curvatura})`;
  const notaDiseno = encodeURIComponent(notaTexto);

  const imgUrl = resolveServiceImage(service, DEFAULT_SERVICES);
  box.innerHTML = `
    <div class="result-service-hero">
      <img class="result-service-img" src="${escapeHtml(imgUrl)}" alt="${escapeHtml(service.nombre)}" loading="lazy" decoding="async" />
      <div>
        <span class="card-tag">${isCombo ? "Tu Combo Completo + Diseño Sugerido" : "Tu Diseño Sugerido"}</span>
        <h2 style="font-size: 1.9rem; margin: 6px 0 6px;">${escapeHtml(diseno)}</h2>
        <p style="font-weight: 700; color: var(--accent-pink); margin-bottom: 10px;">
          ${escapeHtml(service.nombre)} • ${escapeHtml(curvatura)} • ${escapeHtml(service.duracionMin)} min ($${Number(service.precio).toFixed(2)})
        </p>
        <p>${escapeHtml(explicacion)}</p>
      </div>
    </div>
    ${isCombo ? `
      <p style="margin-top: 8px; font-size: 0.92rem; color: var(--accent-pink); font-weight: 600;">
        ✓ Conservamos tu paquete seleccionado en el Test 1: ${escapeHtml(service.nombre)}.
      </p>
    ` : ""}
    <div class="disclaimer-note">
      <strong>Validación presencial:</strong> El largo y peso final de las fibras se ajustan en camilla tras evaluar el grosor y resistencia real de tus pestañas naturales.
    </div>
    <a href="agendar.html?servicio=${encodeURIComponent(service.id)}&nota=${notaDiseno}&direct=1" class="btn btn-primary" style="width: 100%;">
      ${isCombo ? "Agendar Combo completo con este diseño" : "Elegir fecha y hora con este diseño"}
    </a>
  `;
  box.classList.add("visible");
  box.scrollIntoView({ behavior: "smooth", block: "nearest" });
});

// ==========================================
// ANÁLISIS VISUAL LOCAL CON FOTO (TEST 2)
// ==========================================
const inputEyePhoto = document.getElementById("input-eye-photo");
const photoPreviewArea = document.getElementById("photo-preview-area");
const eyePhotoPreview = document.getElementById("eye-photo-preview");
const btnRemovePhoto = document.getElementById("btn-remove-photo");
const photoMatchConfirm = document.getElementById("photo-match-confirm");

if (inputEyePhoto) {
  inputEyePhoto.addEventListener("change", e => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      alert("Por favor selecciona un archivo de imagen válido (JPG, PNG o WebP).");
      inputEyePhoto.value = "";
      return;
    }

    const maxBytes = 10 * 1024 * 1024;
    if (file.size > maxBytes) {
      alert("La imagen supera los 10 MB. Por favor elige una foto más liviana.");
      inputEyePhoto.value = "";
      return;
    }

    const reader = new FileReader();
    reader.onload = ev => {
      eyePhotoPreview.src = ev.target.result;
      photoPreviewArea.style.display = "block";
      photoMatchConfirm.style.display = "none";
    };
    reader.readAsDataURL(file);
  });
}

if (btnRemovePhoto) {
  btnRemovePhoto.addEventListener("click", () => {
    inputEyePhoto.value = "";
    eyePhotoPreview.src = "";
    photoPreviewArea.style.display = "none";
    photoMatchConfirm.style.display = "none";
  });
}

// Al elegir el tipo de párpado comparando con la foto, se autoselecciona en la Pregunta 1 del Test 2
document.querySelectorAll(".photo-match-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    const forma = btn.dataset.forma;
    answersTest2.formaOjo = forma;

    // Resaltar visualmente la tarjeta correspondiente en la Pregunta 1
    const q1Cards = panelTest2.querySelectorAll('.options-grid[data-q="formaOjo"] .option-card');
    q1Cards.forEach(card => {
      const isSelected = card.dataset.val === forma;
      card.classList.toggle("selected", isSelected);
      card.setAttribute("aria-pressed", String(isSelected));
    });

    // Feedback visual inmediato
    photoMatchConfirm.textContent = `✅ ¡Listo! Seleccionamos "${forma}" en la Pregunta 1. Ahora elige el efecto y volumen abajo.`;
    photoMatchConfirm.style.display = "block";
  });
});
