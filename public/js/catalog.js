import { db, BUSINESS_CONFIG, escapeHtml } from "./firebase-config.js";
import { DEFAULT_SERVICES } from "./default-services.js";
import { collection, getDocs, query, where } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const grid = document.getElementById("services-grid");
const filterButtons = document.querySelectorAll(".filter-pill");
const waDirectBtn = document.getElementById("btn-wa-direct");
const igDirectBtn = document.getElementById("btn-ig-direct");

let allServices = [];
let currentFilter = "todos";

if (waDirectBtn) {
  const msg = encodeURIComponent("Hola Laylita Glow Up ✨ Quisiera hacer una consulta sobre sus servicios de cejas y pestañas.");
  waDirectBtn.href = `https://wa.me/${BUSINESS_CONFIG.whatsappNumber}?text=${msg}`;
}

if (igDirectBtn && BUSINESS_CONFIG.instagramUrl) {
  igDirectBtn.href = BUSINESS_CONFIG.instagramUrl;
}

function inferCategory(service) {
  if (service.categoria) {
    const cat = service.categoria.toLowerCase();
    if (cat === "combos") return "ambos";
    return cat;
  }
  const text = `${service.nombre} ${service.descripcion}`.toLowerCase();
  if (text.includes("combo") || (text.includes("ceja") && text.includes("pestaña"))) return "ambos";
  if (text.includes("ceja") || text.includes("laminado") || text.includes("perfilado")) return "cejas";
  return "pestanas";
}

function getCategoryLabel(cat) {
  if (cat === "cejas") return "Cejas";
  if (cat === "ambos") return "Ambos • Combo";
  return "Pestañas";
}

function renderServices(filter = "todos") {
  currentFilter = filter;
  const filtered = allServices.filter(s => {
    if (filter === "todos") return true;
    return inferCategory(s) === filter;
  });

  if (filtered.length === 0) {
    grid.innerHTML = `<div class="state-box">No hay servicios activos en esta categoría por el momento.</div>`;
    return;
  }

  grid.innerHTML = filtered.map(service => {
    const cat = inferCategory(service);
    const catLabel = getCategoryLabel(cat);
    const imgPath = `assets/servicios/${encodeURIComponent(service.id)}.jpg`;

    return `
      <article class="card">
        <div class="card-img-wrap">
          <img
            src="${imgPath}"
            alt="${escapeHtml(service.nombre)}"
            class="card-img"
            loading="lazy"
            onerror="this.parentElement.style.display='none'"
          />
        </div>
        <div>
          <span class="card-tag">${escapeHtml(catLabel)}</span>
          <h3>${escapeHtml(service.nombre)}</h3>
          <p class="card-desc">${escapeHtml(service.descripcion)}</p>
        </div>
        <div>
          <div class="card-meta">
            <span class="meta-duration">⏱ ${escapeHtml(service.duracionMin)} min</span>
            <span class="meta-price">$${Number(service.precio).toFixed(2)}</span>
          </div>
          <a href="agendar.html?servicio=${encodeURIComponent(service.id)}&direct=1" class="btn btn-primary" style="width: 100%;">
            Agendar este servicio
          </a>
        </div>
      </article>
    `;
  }).join("");
}

async function loadCatalog() {
  allServices = [...DEFAULT_SERVICES].sort((a, b) => Number(a.precio) - Number(b.precio));
  renderServices(currentFilter);

  try {
    const q = query(collection(db, "servicios"), where("activo", "==", true));
    const snapshot = await getDocs(q);

    if (!snapshot.empty) {
      allServices = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      allServices.sort((a, b) => Number(a.precio) - Number(b.precio));
      renderServices(currentFilter);
    }
  } catch (error) {
    console.warn("Mostrando catálogo base local:", error);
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