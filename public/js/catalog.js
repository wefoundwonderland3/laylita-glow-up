import { db, BUSINESS_CONFIG } from "./firebase-config.js";
import { collection, getDocs, query, where } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const grid = document.getElementById("services-grid");
const filterButtons = document.querySelectorAll(".filter-pill");
const waDirectBtn = document.getElementById("btn-wa-direct");

let allServices = [];

// Configurar enlace directo de WhatsApp (RF-08)
if (waDirectBtn) {
  const msg = encodeURIComponent("Hola Laylita Glow Up ✨ Quisiera hacer una consulta sobre sus servicios de cejas y pestañas.");
  waDirectBtn.href = `https://wa.me/${BUSINESS_CONFIG.whatsappNumber}?text=${msg}`;
}

function inferCategory(service) {
  if (service.categoria) return service.categoria.toLowerCase();
  const text = `${service.nombre} ${service.descripcion}`.toLowerCase();
  if (text.includes("ceja") || text.includes("laminado") || text.includes("perfilado")) return "cejas";
  return "pestanas";
}

function renderServices(filter = "todos") {
  const filtered = allServices.filter(s => {
    if (filter === "todos") return true;
    return inferCategory(s) === filter;
  });

  if (filtered.length === 0) {
    grid.innerHTML = `<div class="state-box">No hay servicios activos en esta categoría por el momento.</div>`;
    return;
  }

  grid.innerHTML = filtered.map(service => {
    const catLabel = inferCategory(service) === "cejas" ? "Cejas" : "Pestañas";
    return `
      <article class="card">
        <div>
          <span class="card-tag">${catLabel}</span>
          <h3>${service.nombre}</h3>
          <p class="card-desc">${service.descripcion}</p>
        </div>
        <div>
          <div class="card-meta">
            <span class="meta-duration">⏱ ${service.duracionMin} min</span>
            <span class="meta-price">$${Number(service.precio).toFixed(2)}</span>
          </div>
          <a href="agendar.html?servicio=${encodeURIComponent(service.id)}" class="btn btn-primary" style="width: 100%;">
            Agendar este servicio
          </a>
        </div>
      </article>
    `;
  }).join("");
}

async function loadCatalog() {
  try {
    const q = query(collection(db, "servicios"), where("activo", "==", true));
    const snapshot = await getDocs(q);

    allServices = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));

    // Ordenar por precio ascendente para lectura clara
    allServices.sort((a, b) => Number(a.precio) - Number(b.precio));
    renderServices("todos");
  } catch (error) {
    console.error("Error cargando catálogo:", error);
    grid.innerHTML = `
      <div class="state-box">
        No se pudo conectar con el catálogo. Verifica tu configuración de Firebase en <code>js/firebase-config.js</code>.
      </div>
    `;
  }
}

filterButtons.forEach(btn => {
  btn.addEventListener("click", () => {
    filterButtons.forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    renderServices(btn.dataset.filter);
  });
});

loadCatalog();