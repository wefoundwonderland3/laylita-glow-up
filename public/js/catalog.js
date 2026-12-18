import { db, BUSINESS_CONFIG, escapeHtml, resolveServiceImage, DEFAULT_SERVICE_IMAGE } from "./firebase-config.js";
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

// Showreel cinematográfico del Hero (auto-avance con Ken Burns + pausa accesible)
function initHeroShowreel() {
  const slides = document.querySelectorAll(".hero-slide");
  const dots = document.querySelectorAll(".hero-dot");
  const toggleBtn = document.getElementById("hero-reel-toggle");
  if (!slides.length) return;

  const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let current = 0;
  let paused = prefersReduced;
  let timer = null;

  function showSlide(index) {
    current = (index + slides.length) % slides.length;
    slides.forEach((slide, idx) => {
      slide.classList.toggle("active", idx === current);
    });
    dots.forEach((dot, idx) => {
      dot.classList.toggle("active", idx === current);
    });
  }

  function startAuto() {
    clearInterval(timer);
    if (paused) return;
    timer = setInterval(() => showSlide(current + 1), 5500);
  }

  if (toggleBtn) {
    toggleBtn.textContent = paused ? "Play" : "Pausa";
    toggleBtn.setAttribute("aria-pressed", String(paused));
    toggleBtn.setAttribute("aria-label", paused ? "Reanudar showreel" : "Pausar showreel");
    toggleBtn.addEventListener("click", () => {
      paused = !paused;
      toggleBtn.textContent = paused ? "Play" : "Pausa";
      toggleBtn.setAttribute("aria-pressed", String(paused));
      toggleBtn.setAttribute("aria-label", paused ? "Reanudar showreel" : "Pausar showreel");
      startAuto();
    });
  }

  dots.forEach(dot => {
    dot.addEventListener("click", () => {
      showSlide(Number(dot.dataset.slide || 0));
      startAuto();
    });
  });

  startAuto();
}

initHeroShowreel();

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
    const imgUrl = resolveServiceImage(service, DEFAULT_SERVICES);
    return `
      <article class="card">
        <div class="card-media">
          <img
            src="${escapeHtml(imgUrl)}"
            alt="${escapeHtml(service.nombre)}"
            loading="lazy"
            decoding="async"
            data-fallback="${escapeHtml(DEFAULT_SERVICE_IMAGE)}"
          />
          <span class="card-tag">${escapeHtml(catLabel)}</span>
        </div>
        <div class="card-body">
          <div>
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
        </div>
      </article>
    `;
  }).join("");

  grid.querySelectorAll(".card-media img").forEach(img => {
    img.addEventListener("error", () => {
      const fallback = img.dataset.fallback;
      if (fallback && img.getAttribute("src") !== fallback) {
        img.src = fallback;
      }
    }, { once: true });
  });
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