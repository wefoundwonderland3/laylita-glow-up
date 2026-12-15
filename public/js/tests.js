// Lógica condicional determinística de Orientación Estética (MOD-02 / RF-06 y RF-07)

const tabButtons = document.querySelectorAll(".tab-btn");
const panelTest1 = document.getElementById("panel-test1");
const panelTest2 = document.getElementById("panel-test2");

// Manejo de pestañas y parámetro ?tab=test2 desde index.html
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

// Estado de respuestas seleccionadas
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

// Árbol de decisión Test 1: Orientación de Servicio (Tabla 2, Etapa II)
function evaluateTest1({ zona, acabado, mantenimiento }) {
  if (zona === "cejas") {
    if (acabado === "natural" && mantenimiento === "baja") {
      return {
        titulo: "Diseño y Perfilado de Cejas",
        keyword: "perfilado",
        descripcion: "Ideal para limpiar y armonizar la forma natural de tus cejas con mínimo mantenimiento diario.",
        detalle: "Duración aprox. 45 min • Retoque sugerido cada 4 a 5 semanas."
      };
    }
    return {
      titulo: "Laminado de Cejas con Diseño",
      keyword: "laminado",
      descripcion: "Alinea y fija el vello hacia arriba logrando cejas más pobladas, definidas y peinadas por semanas.",
      detalle: "Duración aprox. 60 min • Ideal para un acabado definido y pulido."
    };
  }

  if (zona === "pestanas") {
    if (acabado === "natural" || mantenimiento === "baja") {
      return {
        titulo: "Lifting de Pestañas + Tinte",
        keyword: "lifting",
        descripcion: "Eleva y curva tus pestañas naturales desde la raíz sin necesidad de extensiones ni retoques quincenales.",
        detalle: "Duración aprox. 60 min • Efecto natural de 5 a 6 semanas."
      };
    }
    if (acabado === "glamuroso" || mantenimiento === "alta") {
      return {
        titulo: "Extensiones de Pestañas Volumen / Híbrido",
        keyword: "volumen",
        descripcion: "Aporta densidad, largo y un efecto de maquillaje listo desde que te despiertas.",
        detalle: "Duración aprox. 90 min • Retoque recomendado cada 2 a 3 semanas."
      };
    }
    return {
      titulo: "Extensiones de Pestañas Pelo a Pelo",
      keyword: "pelo a pelo",
      descripcion: "Extiende una por una tus pestañas naturales para lograr definición elegante y ligera.",
      detalle: "Duración aprox. 90 min • Acabado definido y sofisticado."
    };
  }

  // Zona: Ambas
  if (acabado === "natural" || mantenimiento === "baja") {
    return {
      titulo: "Combo Natural: Lifting de Pestañas + Diseño de Cejas",
      keyword: "lifting",
      descripcion: "La combinación perfecta para resaltar tu mirada de forma fresca y sin mantenimiento complejo.",
      detalle: "Puedes agendar ambos tratamientos o iniciar con tu Lifting."
    };
  }
  return {
    titulo: "Combo Glow Up: Extensiones + Laminado de Cejas",
    keyword: "extensiones",
    descripcion: "Transformación completa para enmarcar tus ojos con máxima definición y volumen.",
    detalle: "Recomendado si buscas un cambio notable y duradero."
  };
}

// Árbol de decisión Test 2: Diseño de Pestañas Postizas (Tabla 2, Etapa II)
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

  const servicioMap = {
    sutil: { nombre: "Extensiones Pelo a Pelo", keyword: "pelo a pelo" },
    medio: { nombre: "Extensiones Híbridas / Efecto Rímel", keyword: "hibrid" },
    intenso: { nombre: "Extensiones Volumen Tecnológico", keyword: "volumen" }
  };

  const tecnica = servicioMap[volumen] || servicioMap.sutil;

  return {
    diseno,
    curvatura,
    tecnicaNombre: tecnica.nombre,
    keyword: tecnica.keyword,
    explicacion
  };
}

document.getElementById("btn-eval-test1").addEventListener("click", () => {
  if (!answersTest1.zona || !answersTest1.acabado || !answersTest1.mantenimiento) {
    alert("Por favor responde las 3 preguntas antes de ver tu recomendación.");
    return;
  }

  const res = evaluateTest1(answersTest1);
  const box = document.getElementById("result-test1");
  box.innerHTML = `
    <span class="card-tag">Recomendación Preliminar</span>
    <h2 style="font-size: 1.9rem; margin: 6px 0 10px;">${res.titulo}</h2>
    <p style="margin-bottom: 8px;">${res.descripcion}</p>
    <p style="font-weight: 600; color: var(--accent-pink); font-size: 0.92rem;">${res.detalle}</p>
    <div class="disclaimer-note">
      <strong>Nota importante:</strong> Esta sugerencia es orientativa y no sustituye una evaluación profesional. Antes de iniciar el procedimiento realizamos una revisión presencial de la salud de tu vello o pestaña natural y prueba de sensibilidad.
    </div>
    <a href="agendar.html?sugerencia=${encodeURIComponent(res.keyword)}" class="btn btn-primary">
      Agendar con esta recomendación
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

  const res = evaluateTest2(answersTest2);
  const box = document.getElementById("result-test2");
  const notaDiseno = encodeURIComponent(`${res.diseno} (${res.curvatura})`);
  box.innerHTML = `
    <span class="card-tag">Tu Diseño Sugerido</span>
    <h2 style="font-size: 1.9rem; margin: 6px 0 8px;">${res.diseno}</h2>
    <p style="font-weight: 600; color: var(--accent-pink); margin-bottom: 8px;">
      Técnica: ${res.tecnicaNombre} • ${res.curvatura}
    </p>
    <p>${res.explicacion}</p>
    <div class="disclaimer-note">
      <strong>Validación presencial:</strong> El largo y peso final de las fibras se ajustan en camilla tras evaluar el grosor y resistencia real de tus pestañas naturales.
    </div>
    <a href="agendar.html?sugerencia=${encodeURIComponent(res.keyword)}&nota=${notaDiseno}" class="btn btn-primary">
      Reservar este diseño ahora
    </a>
  `;
  box.classList.add("visible");
  box.scrollIntoView({ behavior: "smooth", block: "nearest" });
});