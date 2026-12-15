import { DEFAULT_SERVICES } from "./default-services.js";
import { db, BUSINESS_CONFIG } from "./firebase-config.js";
import {
  collection,
  getDocs,
  query,
  where,
  doc,
  runTransaction,
  Timestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

// Estado del asistente de 4 pasos
const state = {
  servicios: [],
  selectedService: null,
  selectedDate: "",
  selectedStartMin: null,
  notaTest: ""
};

// Elementos DOM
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
  clearError();
  for (let i = 1; i <= 4; i++) {
    document.getElementById(`step-${i}`).style.display = i === stepNumber ? "block" : "none";
    const ind = document.getElementById(`ind-${i}`);
    ind.classList.remove("active", "done");
    if (i === stepNumber) ind.classList.add("active");
    if (i < stepNumber) ind.classList.add("done");
  }
}

// Utilidades de tiempo y formato determinista YYYY-MM-DD_HHMM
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
  const [year, month, day] = fechaStr.split("-").map(Number);
  const hours = Math.floor(minuteOfDay / 60);
  const mins = minuteOfDay % 60;
  return new Date(year, month - 1, day, hours, mins, 0, 0);
}

function getTodayLocalStr() {
  const now = new Date();
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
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
      `<option value="${s.id}">${s.nombre} (${s.duracionMin} min — $${Number(s.precio).toFixed(2)})</option>`
    ).join("");
  if (previousValue && state.servicios.some(s => s.id === previousValue)) {
    selectServicio.value = previousValue;
  }
}

async function initBooking() {
  inputFecha.min = getTodayLocalStr();

  // 1. Cargar de inmediato los 5 servicios base en el desplegable para que nunca salga vacío
  state.servicios = [...DEFAULT_SERVICES].sort((a, b) => Number(a.precio) - Number(b.precio));
  populateServiceSelect();

  // 2. Aplicar preselección si viene desde index.html (?servicio=ID) o tests.html
  const params = new URLSearchParams(window.location.search);
  const paramId = params.get("servicio");
  const paramSug = params.get("sugerencia");
  const paramNota = params.get("nota");
  const isDirect = params.get("direct") === "1";

  if (paramNota) {
    state.notaTest = paramNota;
    preselectBanner.innerHTML = `✨ Diseño sugerido en tu test: <strong>${paramNota}</strong>`;
    preselectBanner.style.display = "block";
  }

  let matchedService = null;
  if (paramId) {
    matchedService = state.servicios.find(s => s.id === paramId) || null;
  } else if (paramSug) {
    matchedService = state.servicios.find(s =>
      s.nombre.toLowerCase().includes(paramSug.toLowerCase()) ||
      s.descripcion.toLowerCase().includes(paramSug.toLowerCase())
    ) || null;
  }

  if (matchedService) {
    selectServicio.value = matchedService.id;
    handleServiceChange();
    if (!paramNota && paramSug) {
      preselectBanner.innerHTML = `✨ Preseleccionamos <strong>${matchedService.nombre}</strong> según el resultado de tu test.`;
      preselectBanner.style.display = "block";
    }
    if (isDirect && state.selectedService) {
      const s = state.selectedService;
      document.getElementById("summary-step2").innerHTML =
        `Tratamiento elegido: <strong>${s.nombre}</strong> (${s.duracionMin} min • $${Number(s.precio).toFixed(2)})` +
        (state.notaTest ? `<br/><span style="font-size:0.84rem; color:var(--accent-pink);">✨ ${state.notaTest}</span>` : "");
      goToStep(2);
    }
  }

  // 3. Sincronizar en segundo plano con Cloud Firestore por si creaste o editaste servicios en Admin
  try {
    const q = query(collection(db, "servicios"), where("activo", "==", true));
    const snap = await getDocs(q);
    if (!snap.empty) {
      state.servicios = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      state.servicios.sort((a, b) => Number(a.precio) - Number(b.precio));
      populateServiceSelect();
      if (state.selectedService) {
        selectServicio.value = state.selectedService.id;
        handleServiceChange();
      }
    }
  } catch (err) {
    console.warn("Usando catálogo base en agenda:", err);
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
  const numBloques = s.duracionMin / 15;
  servicioPreview.innerHTML = `
    <strong>${s.nombre}</strong><br/>
    <span style="color: var(--text-muted);">${s.descripcion}</span><br/>
    <span style="color: var(--accent-pink); font-weight: 700;">
      Duración: ${s.duracionMin} min (${numBloques} bloques) • Tarifa: $${Number(s.precio).toFixed(2)} USD
    </span>
  `;
  servicioPreview.style.display = "block";
}

selectServicio.addEventListener("change", handleServiceChange);

// Navegación Paso 1 -> Paso 2
document.getElementById("btn-to-step2").addEventListener("click", () => {
  if (!state.selectedService) {
    showError("Por favor elige un servicio antes de continuar.");
    return;
  }
  const s = state.selectedService;
  document.getElementById("summary-step2").innerHTML =
    `Tratamiento: <strong>${s.nombre}</strong> (${s.duracionMin} min • $${Number(s.precio).toFixed(2)})`;
  goToStep(2);
  if (inputFecha.value) {
    loadAvailableSlots(inputFecha.value);
  }
});

// Consultar disponibilidad anónima en 'bloques_ocupados' (RF-03)
async function loadAvailableSlots(fechaStr) {
  state.selectedDate = fechaStr;
  state.selectedStartMin = null;
  clearError();

  if (!fechaStr || !state.selectedService) return;

  slotsContainer.innerHTML = `<p style="color: var(--text-muted); grid-column: 1/-1;">Consultando horarios libres...</p>`;

  try {
    // Leer únicamente la colección pública anónima 'bloques_ocupados' del día seleccionado
    const q = query(collection(db, "bloques_ocupados"), where("fecha", "==", fechaStr));
    const snap = await getDocs(q);

    const nowMs = Date.now();
    const occupiedIds = new Set();

    snap.forEach(docSnap => {
      const data = docSnap.data();
      // Un bloque está libre si no existe OR si es 'pendiente' con expiresAt <= ahora (RF-03 / RNF-10)
      if (data.estado === "confirmada" || data.estado === "bloqueo_admin") {
        occupiedIds.add(docSnap.id);
      } else if (data.estado === "pendiente" && data.expiresAt) {
        const expMs = data.expiresAt.toMillis();
        if (expMs > nowMs) {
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

// Navegación Paso 2 <-> Paso 3
document.getElementById("btn-back-1").addEventListener("click", () => goToStep(1));

document.getElementById("btn-to-step3").addEventListener("click", () => {
  if (!state.selectedDate || state.selectedStartMin === null) {
    showError("Selecciona una fecha y una franja horaria disponible para continuar.");
    return;
  }

  const s = state.selectedService;
  const horaInicioStr = minutesToReadable(state.selectedStartMin);
  const horaFinStr = minutesToReadable(state.selectedStartMin + s.duracionMin);

  document.getElementById("summary-step3").innerHTML = `
    <strong>${s.nombre}</strong> ($${Number(s.precio).toFixed(2)})<br/>
    Fecha: <strong>${state.selectedDate}</strong> • Horario: <strong>${horaInicioStr} – ${horaFinStr}</strong>
  `;
  goToStep(3);
});

document.getElementById("btn-back-2").addEventListener("click", () => goToStep(2));

// Envío de solicitud con Transacción Atómica (RF-04, RF-05, RNF-05, Reglas V1-V7)
document.getElementById("booking-form").addEventListener("submit", async e => {
  e.preventDefault();
  clearError();

  const nombre = document.getElementById("input-nombre").value.trim();
  const telefono = document.getElementById("input-telefono").value.trim();
  const correo = document.getElementById("input-correo").value.trim();

  if (!nombre || !telefono || !correo) {
    showError("Completa todos tus datos de contacto.");
    return;
  }

  const submitBtn = document.getElementById("btn-submit-booking");
  submitBtn.disabled = true;
  submitBtn.textContent = "Verificando disponibilidad y guardando...";

  try {
    const s = state.selectedService;
    const numBloques = Math.round(s.duracionMin / 15);
    const fechaStr = state.selectedDate;
    const inicioMin = state.selectedStartMin;
    const startDateObj = buildDateFromLocal(fechaStr, inicioMin);

    // Verificar anticipación mínima de 4 horas antes de abrir transacción
    const now = new Date();
    if (startDateObj.getTime() < now.getTime() + BUSINESS_CONFIG.anticipacionMinHoras * 3600 * 1000) {
      throw new Error("LEAD_TIME");
    }

    // Fórmula de vigencia: expiresAt = mín(creación + 12h, inicio - 2h)
    const exp12h = now.getTime() + 12 * 3600 * 1000;
    const expMinus2h = startDateObj.getTime() - 2 * 3600 * 1000;
    const expiresAtDate = new Date(Math.min(exp12h, expMinus2h));
    const expiresAtTs = Timestamp.fromDate(expiresAtDate);
    const inicioTs = Timestamp.fromDate(startDateObj);

    const codigoCita = generateBookingCode();
    const blockIds = [];
    for (let i = 0; i < numBloques; i++) {
      blockIds.push(buildBlockId(fechaStr, inicioMin + i * 15));
    }

    const reservaRef = doc(db, "reservas", codigoCita);
    const blockRefs = blockIds.map(id => doc(db, "bloques_ocupados", id));

    // Transacción atómica sobre las N referencias deterministas + documento de reserva
    await runTransaction(db, async transaction => {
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

      // Escribir los N bloques deterministas (solo campos permitidos por V4)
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

      // Escribir la reserva privada (campos exactos validados por reservaValida en Firestore Rules)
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

    // Mostrar Paso 4: Comprobante + enlace prellenado a WhatsApp (RF-08)
    const horaInicioStr = minutesToReadable(inicioMin);
    const expStr = `${pad2(expiresAtDate.getHours())}:${pad2(expiresAtDate.getMinutes())} del ${pad2(expiresAtDate.getDate())}/${pad2(expiresAtDate.getMonth() + 1)}`;

    document.getElementById("receipt-codigo").textContent = codigoCita;
    document.getElementById("receipt-details").innerHTML = `
      <p><strong>Clienta:</strong> ${nombre}</p>
      <p><strong>Servicio:</strong> ${s.nombre} ($${Number(s.precio).toFixed(2)})</p>
      <p><strong>Fecha y hora:</strong> ${fechaStr} a las ${horaInicioStr}</p>
      ${state.notaTest ? `<p><strong>Nota de diseño:</strong> ${state.notaTest}</p>` : ""}
      <p style="color: var(--accent-pink); margin-top: 8px; font-size: 0.85rem;">
        ⏳ Tu solicitud queda retenida hasta las <strong>${expStr}</strong> mientras la especialista confirma tu turno.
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
    } else {
      showError("No se pudo registrar la cita. Verifica los datos e intenta nuevamente.");
    }
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = "Confirmar solicitud de cita";
  }
});

initBooking();