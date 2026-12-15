import { db } from "./firebase-config.js";
import { DEFAULT_SERVICES } from "./default-services.js";
import { collection, getDocs, query, where } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const tabButtons = document.querySelectorAll(".tab-btn");
const panelTest1 = document.getElementById("panel-test1");
const panelTest2 = document.getElementById("panel-test2");

let liveServices = [...DEFAULT_SERVICES];

async function syncServices() {
  try {
    const q = query(collection(db, "servicios"), where("activo", "==", true));
    const snap = await getDocs(q);
    if (!snap.empty) {
      liveServices = snap.docs.map(d => ({ id: d.id, ...d.data() }));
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

function switchTab(tabName) {
  tabButtons.forEach(btn => btn.classList.toggle("active", btn.dataset.tab === tabName));
  panelTest1.style.display = tabName === "test1" ? "block" : "none";
  panelTest2.style.display = tabName === "test2" ? "block" : "none";
}

tabButtons.forEach(btn => {
  btn.addEventListener("click", () => switchTab(btn.dataset.tab));
});

const urlParams = new URLSearchParams(window.location.search);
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
      card.addEventListener("click", () => {
        cards.forEach(c => c.classList.remove("selected"));
        card.classList.add("selected");
        stateObj[qKey] = card.dataset.val;
      });
    });
  });
}

bindOptionSelection(panelTest1, answersTest1);
bindOptionSelection(panelTest2, answersTest2);

// Árbol de decisión Test 1: Orientación de Servicio (incluye Combos para Ambas zonas)
function evaluateTest1({ zona, acabado, mantenimiento }) {
  if (zona === "cejas") {
    if (acabado === "natural" && mantenimiento === "baja") {
      return {
        service: findMatchingService("perfilado", "perfilado-cejas"),
        razon: "Ideal para limpiar y armonizar la forma natural de tus cejas con mínimo mantenimiento diario."
      };
    }
    return {
      service: findMatchingService("laminado", "laminado-cejas"),
      razon: "Alinea y fija el vello hacia arriba logrando cejas más pobladas, definidas y peinadas por semanas."
    };
  }

  if (zona === "pestanas") {
    if (acabado === "natural" || mantenimiento === "baja") {
      return {
        service: findMatchingService("lifting", "lifting-pestanas"),
        razon: "Eleva y curva tus pestañas naturales desde la raíz sin necesidad de extensiones ni retoques quincenales."
      };
    }
    if (acabado === "glamuroso" || mantenimiento === "alta") {
      return {
        service: findMatchingService("volumen", "extensiones-volumen"),
        razon: "Aporta densidad, largo y un efecto de maquillaje listo desde que te despiertas."
      };
    }
    return {
      service: findMatchingService("pelo a pelo", "extensiones-pelo-a-pelo"),
      razon: "Extiende una por una tus pestañas naturales para lograr definición elegante y ligera."
    };
  }

  // Zona: Ambas (Cejas + Pestañas)
  if (acabado === "natural" || mantenimiento === "baja") {
    return {
      service: findMatchingService("combo natural", "combo-natural"),
      razon: "La combinación perfecta para realzar tu mirada de forma fresca y natural sin retoques frecuentes."
    };
  }
  return {
    service: findMatchingService("combo glow up", "combo-glow-up"),
    razon: "Transformación integral para enmarcar tus ojos con máxima definición, volumen y cejas laminadas."
  };
}

// Árbol de decisión Test 2: Diseño de Pestañas Postizas
function evaluateTest2({ formaOjo, efecto, volumen }) {
  let diseno = "Diseño Clásico Natural";
  let curvatura = "Curvatura C (largos 8 mm – 11 mm)";
  let explicacion = "Mantiene una transición armónica que acompaña el crecimiento natural de tus pestañas.";

  if (formaOjo === "encapotado") {
    diseno = efecto === "alargado" ? "Diseño Cat-Eye Suave en Curvatura L" : "Diseño Open-Eye en Curvatura L / M";
    curvatura = "Curvatura L o M (largos moderados 8 mm – 11 mm)";
    explicacion = "La base plana y elevación angular de la curvatura L evita que las puntas rocen con el pliegue del párpado, abriendo la mirada sin pesar.";
  } else if (formaOjo === "redondo" && efecto === "alargado") {
    diseno = "Diseño Cat-Eye Estilizado";
    curvatura = "Curvatura C (largos progresivos 8 mm – 12 mm)";
    explicacion = "Al concentrar el mayor largo hacia la comisura externa, estiliza visualmente el ojo redondo creando un efecto rasgado muy favorecedor.";
  } else if (formaOjo === "almendrado" && efecto === "abierto") {
    diseno = "Diseño Doll-Eye (Efecto Muñeca)";
    curvatura = "Curvatura CC (mayor largo central 10 mm – 12 mm)";
    explicacion = "Tus ojos almendrados permiten jugar con el largo en el centro del iris para dar amplitud, luminosidad y dulzura.";
  } else if (formaOjo === "rasgado") {
    diseno = efecto === "abierto" ? "Diseño Doll-Eye Equilibrado" : "Diseño Ardilla (Squirrel)";
    curvatura = "Curvatura CC (pico de largo bajo el arco de la ceja)";
    explicacion = "Eleva el punto más alto justo debajo del arco ciliar para levantar visualmente el extremo del ojo sin alargarlo en exceso.";
  } else if (efecto === "alargado") {
    diseno = "Diseño Cat-Eye Progresivo";
    curvatura = "Curvatura C / CC (8 mm – 12 mm)";
    explicacion = "Aporta un acabado estilo eyeliner sutil que alarga la mirada con elegancia.";
  }

  const service =
    volumen === "sutil"
      ? findMatchingService("pelo a pelo", "extensiones-pelo-a-pelo")
      : findMatchingService("volumen", "extensiones-volumen");

  return { diseno, curvatura, explicacion, service };
}

document.getElementById("btn-eval-test1").addEventListener("click", () => {
  if (!answersTest1.zona || !answersTest1.acabado || !answersTest1.mantenimiento) {
    alert("Por favor responde las 3 preguntas antes de ver tu recomendación.");
    return;
  }

  const { service, razon } = evaluateTest1(answersTest1);
  const box = document.getElementById("result-test1");
  box.innerHTML = `
    <span class="card-tag">Servicio Recomendado</span>
    <h2 style="font-size: 1.9rem; margin: 6px 0 8px;">${service.nombre}</h2>
    <p style="font-weight: 700; color: var(--accent-pink); margin-bottom: 10px;">
      ⏱ ${service.duracionMin} min • Tarifa: $${Number(service.precio).toFixed(2)} USD
    </p>
    <p>${razon}</p>
    <div class="disclaimer-note">
      <strong>Nota importante:</strong> Esta sugerencia es orientativa y no sustituye una evaluación profesional. Antes de iniciar el procedimiento realizamos una revisión presencial de la salud de tu vello o pestaña natural y prueba de sensibilidad.
    </div>
    <a href="agendar.html?servicio=${encodeURIComponent(service.id)}&direct=1" class="btn btn-primary">
      Elegir fecha y hora para este servicio
    </a>
  `;
  box.classList.add("visible");
  box.scrollIntoView({ behavior: "smooth", block: "nearest" });
});

document.getElementById("btn-eval-test2").addEventListener("click", () => {
  if (!answersTest2.formaOjo || !answersTest2.efecto || !answersTest2.volumen) {
    alert("Por favor selecciona una opción en las 3 preguntas para calcular tu diseño.");
    return;
  }

  const { diseno, curvatura, explicacion, service } = evaluateTest2(answersTest2);
  const box = document.getElementById("result-test2");
  const notaDiseno = encodeURIComponent(`${diseno} (${curvatura})`);
  box.innerHTML = `
    <span class="card-tag">Tu Diseño Sugerido</span>
    <h2 style="font-size: 1.9rem; margin: 6px 0 6px;">${diseno}</h2>
    <p style="font-weight: 700; color: var(--accent-pink); margin-bottom: 10px;">
      ${service.nombre} • ${curvatura} • ${service.duracionMin} min ($${Number(service.precio).toFixed(2)})
    </p>
    <p>${explicacion}</p>
    <div class="disclaimer-note">
      <strong>Validación presencial:</strong> El largo y peso final de las fibras se ajustan en camilla tras evaluar el grosor y resistencia real de tus pestañas naturales.
    </div>
    <a href="agendar.html?servicio=${encodeURIComponent(service.id)}&nota=${notaDiseno}&direct=1" class="btn btn-primary">
      Elegir fecha y hora con este diseño
    </a>
  `;
  box.classList.add("visible");
  box.scrollIntoView({ behavior: "smooth", block: "nearest" });
});