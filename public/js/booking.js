import { db, BUSINESS_CONFIG, escapeHtml, resolveServiceImage } from "./firebase-config.js";
import { DEFAULT_SERVICES } from "./default-services.js";
import {
  collection,
  getDocs,
  query,
  where,
  doc,
  runTransaction,
  Timestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const state = {
  servicios: [],
  selectedService: null,
  selectedDate: "",
  selectedStartMin: null,
  notaTest: ""
};

let latestSlotRequestId = 0;
let currentStep = 1;

const errorBox = document.getElementById("global-error");
const selectServicio = document.getElementById("select-servicio");
const servicioPreview = document.getElementById("servicio-preview");
const preselectBanner = document.getElementById("preselect-banner");
const inputFecha = document.getElementById("input-fecha");
const slotsContainer = document.getElementById("slots-container");

function showError(msg) {
  errorBox.textContent = msg;
  errorBox.style.display = "block";
  errorBox.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function clearError() {
  errorBox.style.display = "none";
}

function goToStep(stepNumber) {
  currentStep = stepNumber;
  clearError();
  for (let i = 1; i <= 4; i++) {
    document.getElementById(`step-${i}`).style.display = i === stepNumber ? "block" : "none";
    const ind = document.getElementById(`ind-${i}`);
    ind.classList.remove("active", "done");
    if (i === stepNumber) ind.classList.add("active");
    if (i < stepNumber) ind.classList.add("done");
  }
}

function pad2(n) {
  return n < 10 ? `0${n}` : `${n}`;
}

function minutesToHHMM(totalMin) {
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${pad2(h)}${pad2(m)}`;
}

function minutesToReadable(totalMin) {
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${pad2(h)}:${pad2(m)}`;
}

function buildBlockId(fechaStr, minuteOfDay) {
  return `${fechaStr}_${minutesToHHMM(minuteOfDay)}`;
}

function buildDateFromLocal(fechaStr, minuteOfDay) {
  const hours = Math.floor(minuteOfDay / 60);
  const mins = minuteOfDay % 60;
  // Zona horaria fija de Guayaquil, Ecuador (UTC-5, sin horario de verano)
  return new Date(`${fechaStr}T${pad2(hours)}:${pad2(mins)}:00-05:00`);
}

function getTodayLocalStr() {
  const gyeNow = new Date(Date.now() - 5 * 60 * 60 * 1000);
  return `${gyeNow.getUTCFullYear()}-${pad2(gyeNow.getUTCMonth() + 1)}-${pad2(gyeNow.getUTCDate())}`;
}

function formatGyeExpiry(dateObj) {
  const gye = new Date(dateObj.getTime() - 5 * 60 * 60 * 1000);
  return `${pad2(gye.getUTCHours())}:${pad2(gye.getUTCMinutes())} del ${pad2(gye.getUTCDate())}/${pad2(gye.getUTCMonth() + 1)}`;
}

function generateBookingCode() {
  const randomNum = Math.floor(100 + Math.random() * 900);
  const letter = String.fromCharCode(65 + Math.floor(Math.random() * 26));
  return `LGU-${randomNum}${letter}`;
}

function populateServiceSelect() {
  const previousValue = selectServicio.value;
  selectServicio.innerHTML = `<option value="">-- Selecciona un servicio --</option>` +
    state.servicios.map(s =>
      `<option value="${escapeHtml(s.id)}">${escapeHtml(s.nombre)} (${escapeHtml(s.duracionMin)} min — $${Number(s.precio).toFixed(2)})</option>`
    ).join("");
  if (previousValue && state.servicios.some(s => s.id === previousValue)) {
    selectServicio.value = previousValue;
  }
}

function handleServiceChange() {
  const id = selectServicio.value;
  state.selectedService = state.servicios.find(s => s.id === id) || null;
  state.selectedStartMin = null;

  if (!state.selectedService) {
    servicioPreview.style.display = "none";
    return;
  }

  const s = state.selectedService;
  const numBloques = Math.round(s.duracionMin / 15);
  const imgUrl = resolveServiceImage(s, DEFAULT_SERVICES);
  servicioPreview.innerHTML = `
    <div class="service-preview-flex">
      <img class="service-thumb" src="${escapeHtml(imgUrl)}" alt="${escapeHtml(s.nombre)}" loading="lazy" decoding="async" />
      <div>
        <strong>${escapeHtml(s.nombre)}</strong><br/>
        <span style="color: var(--text-muted);">${escapeHtml(s.descripcion)}</span><br/>
        <span style="color: var(--accent-pink); font-weight: 700;">
          Duración: ${escapeHtml(s.duracionMin)} min (${numBloques} bloques) • Tarifa: $${Number(s.precio).toFixed(2)} USD
        </span>
      </div>
    </div>
  `;
  servicioPreview.style.display = "block";
}

function renderSummaryStep2() {
  const s = state.selectedService;
  if (!s) return;
  const imgUrl = resolveServiceImage(s, DEFAULT_SERVICES);
  document.getElementById("summary-step2").innerHTML = `
    <div class="service-preview-flex">
      <img class="service-thumb-sm" src="${escapeHtml(imgUrl)}" alt="${escapeHtml(s.nombre)}" loading="lazy" decoding="async" />
      <div>
        Tratamiento: <strong>${escapeHtml(s.nombre)}</strong> (${escapeHtml(s.duracionMin)} min • $${Number(s.precio).toFixed(2)})
        ${state.notaTest ? `<br/><span style="font-size:0.84rem; color:var(--accent-pink);">✨ ${escapeHtml(state.notaTest)}</span>` : ""}
      </div>
    </div>
  `;
}

function findServiceFromParams(paramId, paramSug) {
  if (paramId) {
    return state.servicios.find(s => s.id === paramId) || null;
  }
  if (paramSug) {
    const q = paramSug.toLowerCase();
    return state.servicios.find(s =>
      String(s.nombre || "").toLowerCase().includes(q) ||
      String(s.descripcion || "").toLowerCase().includes(q)
    ) || null;
  }
  return null;
}

async function initBooking() {
  inputFecha.min = getTodayLocalStr();

  // 1. Llenar de inmediato el desplegable con el catálogo base
  state.servicios = [...DEFAULT_SERVICES].sort((a, b) => Number(a.precio) - Number(b.precio));
  populateServiceSelect();

  // 2. Resolver preselección desde URL (?servicio=ID o ?sugerencia=...&direct=1)
  const params = new URLSearchParams(window.location.search);
  const paramId = params.get("servicio");
  const paramSug = params.get("sugerencia");
  const paramNota = params.get("nota");
  const isDirect = params.get("direct") === "1";

  if (paramNota) {
    state.notaTest = paramNota.slice(0, 240);
    preselectBanner.innerHTML = `✨ Diseño sugerido en tu test: <strong>${escapeHtml(state.notaTest)}</strong>`;
    preselectBanner.style.display = "block";
  }

  const matchedService = findServiceFromParams(paramId, paramSug);

  if (matchedService) {
    selectServicio.value = matchedService.id;
    handleServiceChange();
    if (!paramNota && paramSug) {
      preselectBanner.innerHTML = `✨ Preseleccionamos <strong>${escapeHtml(matchedService.nombre)}</strong> según el resultado de tu test.`;
      preselectBanner.style.display = "block";
    }
    if (isDirect && state.selectedService) {
      renderSummaryStep2();
      goToStep(2);
    }
  }

  // 3. Sincronizar en segundo plano con Cloud Firestore
  try {
    const q = query(collection(db, "servicios"), where("activo", "==", true));
    const snap = await getDocs(q);
    if (!snap.empty) {
      const prevSelectedId = state.selectedService?.id || null;
      const prevStartMin = state.selectedStartMin;
      const prevDuration = state.selectedService?.duracionMin ?? null;

      state.servicios = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      state.servicios.sort((a, b) => Number(a.precio) - Number(b.precio));
      populateServiceSelect();

      if (prevSelectedId) {
        const refreshed = state.servicios.find(s => s.id === prevSelectedId) || null;
        if (refreshed) {
          selectServicio.value = refreshed.id;
          handleServiceChange();
          renderSummaryStep2();
          if (Number(refreshed.duracionMin) === Number(prevDuration) && prevStartMin !== null) {
            state.selectedStartMin = prevStartMin;
          } else if (currentStep >= 2 && state.selectedDate) {
            loadAvailableSlots(state.selectedDate);
          }
        } else {
          state.selectedService = null;
          state.selectedStartMin = null;
          servicioPreview.style.display = "none";
          if (currentStep >= 2 && currentStep < 4) {
            goToStep(1);
            showError("El servicio seleccionado ya no está disponible. Por favor elige otro tratamiento.");
          }
        }
      } else if (paramId || paramSug) {
        const cloudMatch = findServiceFromParams(paramId, paramSug);
        if (cloudMatch) {
          selectServicio.value = cloudMatch.id;
          handleServiceChange();
          if (!paramNota && paramSug) {
            preselectBanner.innerHTML = `✨ Preseleccionamos <strong>${escapeHtml(cloudMatch.nombre)}</strong> según el resultado de tu test.`;
            preselectBanner.style.display = "block";
          }
          if (isDirect && currentStep === 1) {
            renderSummaryStep2();
            goToStep(2);
          }
        }
      }
    }
  } catch (err) {
    console.warn("Usando catálogo base en agenda:", err);
  }
}

selectServicio.addEventListener("change", handleServiceChange);

document.getElementById("btn-to-step2").addEventListener("click", () => {
  if (!state.selectedService) {
    showError("Por favor elige un servicio antes de continuar.");
    return;
  }
  renderSummaryStep2();
  goToStep(2);
  if (inputFecha.value) {
    loadAvailableSlots(inputFecha.value);
  }
});

async function loadAvailableSlots(fechaStr) {
  const reqId = ++latestSlotRequestId;
  state.selectedDate = fechaStr;
  state.selectedStartMin = null;
  clearError();

  if (!fechaStr || !state.selectedService) return;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fechaStr) || fechaStr < getTodayLocalStr()) {
    slotsContainer.innerHTML = `<p style="color: #B91C1C; grid-column: 1/-1;">Selecciona una fecha válida (hoy o posterior).</p>`;
    return;
  }

  slotsContainer.innerHTML = `<p style="color: var(--text-muted); grid-column: 1/-1;">Consultando horarios libres...</p>`;

  try {
    const q = query(collection(db, "bloques_ocupados"), where("fecha", "==", fechaStr));
    const snap = await getDocs(q);
    if (reqId !== latestSlotRequestId) return;

    const nowMs = Date.now();
    const occupiedIds = new Set();

    snap.forEach(docSnap => {
      const data = docSnap.data();
      if (data.estado === "confirmada" || data.estado === "bloqueo_admin") {
        occupiedIds.add(docSnap.id);
      } else if (data.estado === "pendiente" && data.expiresAt) {
        if (data.expiresAt.toMillis() > nowMs) {
          occupiedIds.add(docSnap.id);
        }
      }
    });

    const numBlocksNeeded = Math.round(state.selectedService.duracionMin / 15);
    const minAnticipacionMs = nowMs + BUSINESS_CONFIG.anticipacionMinHoras * 60 * 60 * 1000;
    const buttonsHtml = [];

    for (
      let startMin = BUSINESS_CONFIG.horaAperturaMin;
      startMin + state.selectedService.duracionMin <= BUSINESS_CONFIG.horaCierreMin;
      startMin += 15
    ) {
      const startDateObj = buildDateFromLocal(fechaStr, startMin);
      const meetsLeadTime = startDateObj.getTime() >= minAnticipacionMs;

      let allBlocksFree = true;
      for (let i = 0; i < numBlocksNeeded; i++) {
        const blockId = buildBlockId(fechaStr, startMin + i * 15);
        if (occupiedIds.has(blockId)) {
          allBlocksFree = false;
          break;
        }
      }

      const isAvailable = meetsLeadTime && allBlocksFree;
      const label = minutesToReadable(startMin);
      buttonsHtml.push(`
        <button
          type="button"
          class="slot-btn"
          data-min="${startMin}"
          ${isAvailable ? "" : "disabled"}
          title="${isAvailable ? "Horario disponible" : "No disponible"}"
        >
          ${label}
        </button>
      `);
    }

    slotsContainer.innerHTML = buttonsHtml.join("");

    slotsContainer.querySelectorAll(".slot-btn:not(:disabled)").forEach(btn => {
      btn.addEventListener("click", () => {
        slotsContainer.querySelectorAll(".slot-btn").forEach(b => b.classList.remove("selected"));
        btn.classList.add("selected");
        state.selectedStartMin = Number(btn.dataset.min);
        clearError();
      });
    });
  } catch (err) {
    console.error("Error consultando bloques:", err);
    slotsContainer.innerHTML = `<p style="color: #B91C1C; grid-column: 1/-1;">Error al cargar horarios. Intenta de nuevo.</p>`;
  }
}

inputFecha.addEventListener("change", e => loadAvailableSlots(e.target.value));

document.getElementById("btn-back-1").addEventListener("click", () => goToStep(1));

document.getElementById("btn-to-step3").addEventListener("click", () => {
  if (!state.selectedDate || state.selectedStartMin === null) {
    showError("Selecciona una fecha y una franja horaria disponible para continuar.");
    return;
  }

  const s = state.selectedService;
  const horaInicioStr = minutesToReadable(state.selectedStartMin);
  const horaFinStr = minutesToReadable(state.selectedStartMin + s.duracionMin);

  const imgUrl = resolveServiceImage(s, DEFAULT_SERVICES);
  document.getElementById("summary-step3").innerHTML = `
    <div class="service-preview-flex">
      <img class="service-thumb-sm" src="${escapeHtml(imgUrl)}" alt="${escapeHtml(s.nombre)}" loading="lazy" decoding="async" />
      <div>
        <strong>${escapeHtml(s.nombre)}</strong> ($${Number(s.precio).toFixed(2)})<br/>
        Fecha: <strong>${escapeHtml(state.selectedDate)}</strong> • Horario: <strong>${horaInicioStr} – ${horaFinStr}</strong>
        ${state.notaTest ? `<br/><span style="font-size:0.84rem; color:var(--accent-pink);">✨ ${escapeHtml(state.notaTest)}</span>` : ""}
      </div>
    </div>
  `;
  goToStep(3);
});

document.getElementById("btn-back-2").addEventListener("click", () => goToStep(2));

document.getElementById("booking-form").addEventListener("submit", async e => {
  e.preventDefault();
  clearError();

  const nombre = document.getElementById("input-nombre").value.trim();
  const telefono = document.getElementById("input-telefono").value.trim();
  const correo = document.getElementById("input-correo").value.trim();

  if (nombre.length < 3 || telefono.length < 9 || correo.length < 5) {
    showError("Completa todos tus datos de contacto con información válida.");
    return;
  }

  if (!state.selectedService || !/^\d{4}-\d{2}-\d{2}$/.test(state.selectedDate) || state.selectedStartMin === null) {
    showError("Selecciona un servicio, fecha y horario válido antes de confirmar.");
    return;
  }

  const submitBtn = document.getElementById("btn-submit-booking");
  submitBtn.disabled = true;
  submitBtn.textContent = "Verificando disponibilidad y guardando...";

  try {
    const s = state.selectedService;
    const numBloques = Math.round(Number(s.duracionMin) / 15);
    const fechaStr = state.selectedDate;
    const inicioMin = state.selectedStartMin;
    const startDateObj = buildDateFromLocal(fechaStr, inicioMin);

    if (Number.isNaN(startDateObj.getTime())) {
      throw new Error("INVALID_DATE");
    }

    const now = new Date();
    if (startDateObj.getTime() < now.getTime() + BUSINESS_CONFIG.anticipacionMinHoras * 3600 * 1000) {
      throw new Error("LEAD_TIME");
    }

    const exp12h = now.getTime() + 12 * 3600 * 1000;
    const expMinus2h = startDateObj.getTime() - 2 * 3600 * 1000;
    const expiresAtDate = new Date(Math.min(exp12h, expMinus2h));
    const expiresAtTs = Timestamp.fromDate(expiresAtDate);
    const inicioTs = Timestamp.fromDate(startDateObj);

    const blockIds = [];
    for (let i = 0; i < numBloques; i++) {
      blockIds.push(buildBlockId(fechaStr, inicioMin + i * 15));
    }
    const blockRefs = blockIds.map(id => doc(db, "bloques_ocupados", id));

    let codigoCita = "";
    let saved = false;

    for (let attempt = 0; attempt < 3 && !saved; attempt++) {
      codigoCita = generateBookingCode();
      const reservaRef = doc(db, "reservas", codigoCita);

      try {
        await runTransaction(db, async transaction => {
          const existingReserva = await transaction.get(reservaRef);
          if (existingReserva.exists()) {
            throw new Error("CODE_COLLISION");
          }

          const blockSnaps = [];
          for (const ref of blockRefs) {
            blockSnaps.push(await transaction.get(ref));
          }

          const txNowMs = Date.now();
          for (const snap of blockSnaps) {
            if (snap.exists()) {
              const bData = snap.data();
              const isExpiredPending =
                bData.estado === "pendiente" &&
                bData.expiresAt &&
                bData.expiresAt.toMillis() <= txNowMs;

              if (!isExpiredPending) {
                throw new Error("SLOT_TAKEN");
              }
            }
          }

          blockRefs.forEach((ref, idx) => {
            transaction.set(ref, {
              fecha: fechaStr,
              minuto: inicioMin + idx * 15,
              indice: idx,
              estado: "pendiente",
              expiresAt: expiresAtTs,
              codigoCita: codigoCita
            });
          });

          transaction.set(reservaRef, {
            codigo: codigoCita,
            servicioId: s.id,
            servicioNombre: s.nombre,
            precio: Number(s.precio),
            duracionMin: Number(s.duracionMin),
            fecha: fechaStr,
            inicio: inicioTs,
            inicioMin: inicioMin,
            bloques: blockIds,
            nombre: nombre,
            telefono: telefono,
            correo: correo,
            estado: "pendiente",
            expiresAt: expiresAtTs,
            createdAt: Timestamp.fromDate(now)
          });
        });
        saved = true;
      } catch (innerErr) {
        if (innerErr.message === "CODE_COLLISION" && attempt < 2) {
          continue;
        }
        throw innerErr;
      }
    }

    const horaInicioStr = minutesToReadable(inicioMin);
    const expStr = formatGyeExpiry(expiresAtDate);

    const receiptImgUrl = resolveServiceImage(s, DEFAULT_SERVICES);
    document.getElementById("receipt-codigo").textContent = codigoCita;
    document.getElementById("receipt-details").innerHTML = `
      <img class="receipt-hero-img" src="${escapeHtml(receiptImgUrl)}" alt="${escapeHtml(s.nombre)}" loading="lazy" decoding="async" />
      <p><strong>Clienta:</strong> ${escapeHtml(nombre)}</p>
      <p><strong>Servicio:</strong> ${escapeHtml(s.nombre)} ($${Number(s.precio).toFixed(2)})</p>
      <p><strong>Fecha y hora:</strong> ${escapeHtml(fechaStr)} a las ${horaInicioStr}</p>
      ${state.notaTest ? `<p><strong>Nota de diseño:</strong> ${escapeHtml(state.notaTest)}</p>` : ""}
      <p style="color: var(--accent-pink); margin-top: 8px; font-size: 0.85rem;">
        ⏳ Tu solicitud queda retenida hasta las <strong>${expStr}</strong> (hora de Ecuador) mientras la especialista confirma tu turno.
      </p>
    `;

    const waText = encodeURIComponent(
      `¡Hola Laylita Glow Up! ✨ Acabo de agendar una solicitud en la web:\n` +
      `• Código: *${codigoCita}*\n` +
      `• Servicio: ${s.nombre}\n` +
      `• Fecha: ${fechaStr}\n` +
      `• Hora: ${horaInicioStr}\n` +
      `• Nombre: ${nombre}` +
      (state.notaTest ? `\n• Sugerencia Test: ${state.notaTest}` : "")
    );
    document.getElementById("btn-whatsapp-confirm").href =
      `https://wa.me/${BUSINESS_CONFIG.whatsappNumber}?text=${waText}`;

    goToStep(4);
  } catch (err) {
    console.error("Error en transacción de reserva:", err);
    if (err.message === "SLOT_TAKEN") {
      showError("¡Ups! Alguien acaba de apartar ese horario hace unos segundos. Por favor regresa al Paso 2 y elige otra franja libre.");
      await loadAvailableSlots(state.selectedDate);
    } else if (err.message === "LEAD_TIME") {
      showError("La cita debe solicitarse con al menos 4 horas de anticipación.");
    } else if (err.message === "INVALID_DATE") {
      showError("La fecha seleccionada no es válida.");
    } else if (err.message === "CODE_COLLISION") {
      showError("No se pudo generar un código único en este intento. Intenta nuevamente.");
    } else {
      showError("No se pudo registrar la cita. Verifica que hayas cargado los servicios base en el panel Admin e intenta nuevamente.");
    }
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = "Confirmar solicitud de cita";
  }
});

initBooking();