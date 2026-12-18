import { db, auth, ADMIN_UID, escapeHtml, isSafeImageUrl, resolveServiceImage } from "./firebase-config.js";
import { DEFAULT_SERVICES } from "./default-services.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  runTransaction,
  deleteField,
  Timestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const adminContent = document.getElementById("admin-content");
const cleanupStatus = document.getElementById("cleanup-status");

onAuthStateChanged(auth, async user => {
  if (!user) {
    window.location.href = "login.html";
    return;
  }
  if (user.uid !== ADMIN_UID) {
    await signOut(auth);
    window.location.href = "login.html";
    return;
  }
  document.getElementById("admin-user-label").textContent = `Sesión iniciada: ${user.email}`;
  adminContent.style.display = "block";

  await runCleanupProcedure();
  await Promise.all([loadReservas(), loadBloqueos(), loadAdminServicios()]);
});

document.getElementById("btn-logout").addEventListener("click", async () => {
  await signOut(auth);
  window.location.href = "login.html";
});

document.querySelectorAll(".admin-tab").forEach(tab => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".admin-tab").forEach(t => t.classList.remove("active"));
    tab.classList.add("active");
    const target = tab.dataset.panel;
    ["reservas", "bloqueos", "servicios"].forEach(p => {
      document.getElementById(`tab-${p}`).style.display = p === target ? "block" : "none";
    });
  });
});

// ==========================================
// 1. DEPURACIÓN DE SOLICITUDES Y BLOQUES VENCIDOS
// ==========================================
async function runCleanupProcedure() {
  cleanupStatus.innerHTML = `<span>Depurando bloques y reservas expiradas...</span>`;
  let deletedBlocks = 0;
  let expiredBookings = 0;

  try {
    const nowTs = Timestamp.now();

    const qBlocks = query(
      collection(db, "bloques_ocupados"),
      where("estado", "==", "pendiente"),
      where("expiresAt", "<=", nowTs)
    );
    const blockSnaps = await getDocs(qBlocks);

    for (const bSnap of blockSnaps.docs) {
      const bRef = doc(db, "bloques_ocupados", bSnap.id);
      const deleted = await runTransaction(db, async tx => {
        const fresh = await tx.get(bRef);
        if (!fresh.exists()) return false;
        const d = fresh.data();
        if (d.estado === "pendiente" && d.expiresAt && d.expiresAt.toMillis() <= Date.now()) {
          tx.delete(bRef);
          return true;
        }
        return false;
      });
      if (deleted) deletedBlocks++;
    }

    const qRes = query(
      collection(db, "reservas"),
      where("estado", "==", "pendiente"),
      where("expiresAt", "<=", nowTs)
    );
    const resSnaps = await getDocs(qRes);

    for (const rSnap of resSnaps.docs) {
      await updateDoc(doc(db, "reservas", rSnap.id), { estado: "expirada" });
      expiredBookings++;
    }

    cleanupStatus.innerHTML = `
      <span>
        ✅ Depuración al día: <strong>${deletedBlocks}</strong> bloques vencidos liberados y <strong>${expiredBookings}</strong> solicitudes marcadas como expiradas.
      </span>
    `;
  } catch (err) {
    console.error("Error en depuración:", err);
    cleanupStatus.innerHTML = `<span style="color: #B91C1C;">⚠️ No se pudo completar la depuración (verifica tu UID en firestore.rules).</span>`;
  }
}

document.getElementById("btn-run-cleanup").addEventListener("click", async () => {
  await runCleanupProcedure();
  await loadReservas();
});

// ==========================================
// 2. GESTIÓN DE SOLICITUDES DE CITAS
// ==========================================
let allReservas = [];

function minutesToReadable(totalMin) {
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${h < 10 ? "0" + h : h}:${m < 10 ? "0" + m : m}`;
}

async function loadReservas() {
  const listEl = document.getElementById("reservas-list");
  try {
    const snap = await getDocs(collection(db, "reservas"));
    allReservas = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    allReservas.sort((a, b) => {
      const dateCmp = String(b.fecha || "").localeCompare(String(a.fecha || ""));
      if (dateCmp !== 0) return dateCmp;
      return Number(b.inicioMin || 0) - Number(a.inicioMin || 0);
    });
    renderReservas();
  } catch (err) {
    console.error(err);
    listEl.innerHTML = `<p style="color: #B91C1C;">Error al cargar reservas. Revisa que tu UID esté configurado en firestore.rules.</p>`;
  }
}

function renderReservas() {
  const listEl = document.getElementById("reservas-list");
  const filter = document.getElementById("filter-estado-cita").value;
  const nowMs = Date.now();

  const items = allReservas.filter(r => {
    const isEffectivelyExpired = r.estado === "pendiente" && r.expiresAt && r.expiresAt.toMillis() <= nowMs;
    const effectiveState = isEffectivelyExpired ? "expirada" : r.estado;

    if (filter === "todas") return true;
    if (filter === "cancelada") return effectiveState === "cancelada" || effectiveState === "expirada";
    return effectiveState === filter;
  });

  if (items.length === 0) {
    listEl.innerHTML = `<div class="state-box">No hay solicitudes en este filtro.</div>`;
    return;
  }

  const allowedStates = new Set(["pendiente", "confirmada", "cancelada", "expirada"]);

  listEl.innerHTML = items.map(r => {
    const isEffectivelyExpired = r.estado === "pendiente" && r.expiresAt && r.expiresAt.toMillis() <= nowMs;
    const rawState = isEffectivelyExpired ? "expirada" : String(r.estado || "");
    const effectiveState = allowedStates.has(rawState) ? rawState : "expirada";
    const horaStr = minutesToReadable(Number(r.inicioMin || 0));
    const safeCodigo = escapeHtml(r.codigo);

    return `
      <div class="reserva-item">
        <div>
          <span class="badge-estado badge-${effectiveState}">${escapeHtml(effectiveState)}</span>
          <strong style="margin-left: 8px; color: var(--accent-pink);">${safeCodigo}</strong>
          <h3 style="font-size: 1.35rem; margin: 6px 0 4px;">${escapeHtml(r.servicioNombre)} — $${Number(r.precio).toFixed(2)}</h3>
          <p style="font-size: 0.9rem;">📅 <strong>${escapeHtml(r.fecha)}</strong> a las <strong>${horaStr}</strong> (${escapeHtml(r.duracionMin)} min)</p>
          <p style="font-size: 0.88rem; color: var(--text-muted);">
            👤 ${escapeHtml(r.nombre)} • 📱 ${escapeHtml(r.telefono)} • ✉️ ${escapeHtml(r.correo)}
          </p>
        </div>
        <div class="admin-actions">
          ${effectiveState === "pendiente" ? `
            <button type="button" class="btn btn-primary btn-sm" data-action="confirmar" data-codigo="${safeCodigo}">Confirmar</button>
            <button type="button" class="btn btn-danger btn-sm" data-action="cancelar" data-codigo="${safeCodigo}">Cancelar</button>
          ` : ""}
          ${effectiveState === "confirmada" ? `
            <button type="button" class="btn btn-danger btn-sm" data-action="cancelar" data-codigo="${safeCodigo}">Cancelar turno</button>
          ` : ""}
        </div>
      </div>
    `;
  }).join("");

  listEl.querySelectorAll("button[data-action='confirmar']").forEach(btn => {
    btn.addEventListener("click", () => window.confirmarCita(btn.dataset.codigo));
  });
  listEl.querySelectorAll("button[data-action='cancelar']").forEach(btn => {
    btn.addEventListener("click", () => window.cancelarCita(btn.dataset.codigo));
  });
}

document.getElementById("filter-estado-cita").addEventListener("change", renderReservas);

window.confirmarCita = async codigo => {
  try {
    const resRef = doc(db, "reservas", codigo);
    await runTransaction(db, async tx => {
      const resSnap = await tx.get(resRef);
      if (!resSnap.exists()) throw new Error("La solicitud no existe.");
      const r = resSnap.data();

      if (r.estado !== "pendiente") throw new Error("La cita ya no está pendiente.");
      if (r.expiresAt && r.expiresAt.toMillis() <= Date.now()) {
        throw new Error("La solicitud ya expiró. La clienta debe volver a agendar.");
      }

      const blockRefs = r.bloques.map(bId => doc(db, "bloques_ocupados", bId));
      const blockSnaps = [];
      for (const bRef of blockRefs) {
        blockSnaps.push(await tx.get(bRef));
      }

      for (const bSnap of blockSnaps) {
        if (!bSnap.exists() || bSnap.data().codigoCita !== codigo) {
          throw new Error("Uno o más bloques fueron reasignados tras expirar.");
        }
      }

      blockRefs.forEach(bRef => {
        tx.update(bRef, {
          estado: "confirmada",
          expiresAt: deleteField()
        });
      });

      tx.update(resRef, { estado: "confirmada" });
    });

    alert(`Cita ${codigo} confirmada correctamente.`);
    await loadReservas();
  } catch (err) {
    alert(err.message || "Error al confirmar la cita.");
  }
};

window.cancelarCita = async codigo => {
  if (!confirm(`¿Seguro que deseas cancelar la cita ${codigo} y liberar su horario?`)) return;
  try {
    const resRef = doc(db, "reservas", codigo);
    const qExtra = query(collection(db, "bloques_ocupados"), where("codigoCita", "==", codigo));
    const extraSnaps = await getDocs(qExtra);

    await runTransaction(db, async tx => {
      const resSnap = await tx.get(resRef);
      if (!resSnap.exists()) {
        throw new Error("La cita no existe en la base de datos.");
      }

      const r = resSnap.data();
      if (r.estado === "cancelada" || r.estado === "expirada") {
        throw new Error(`La cita ya está en estado "${r.estado}".`);
      }

      const candidateIds = new Set(Array.isArray(r.bloques) ? r.bloques : []);
      extraSnaps.forEach(d => candidateIds.add(d.id));

      const blockSnaps = [];
      for (const bId of candidateIds) {
        const bRef = doc(db, "bloques_ocupados", bId);
        blockSnaps.push({ ref: bRef, snap: await tx.get(bRef) });
      }

      tx.update(resRef, { estado: "cancelada" });

      // Solo elimina los bloques que todavía pertenecen a esta cita (evita borrar turnos reasignados)
      for (const { ref, snap } of blockSnaps) {
        if (snap.exists() && snap.data().codigoCita === codigo) {
          tx.delete(ref);
        }
      }
    });

    await loadReservas();
    alert(`✅ Cita ${codigo} cancelada y horario liberado correctamente.`);
  } catch (err) {
    console.error("Error exacto al cancelar cita:", err);
    alert(`⚠️ Error al cancelar (${err.code || "desconocido"}): ${err.message}`);
  }
};

// ==========================================
// 3. BLOQUEOS MANUALES DE AGENDA
// ==========================================
function timeStrToMin(hhmmStr) {
  const [h, m] = hhmmStr.split(":").map(Number);
  return h * 60 + m;
}

function pad2(n) {
  return n < 10 ? `0${n}` : `${n}`;
}

function buildBlockId(fechaStr, minuteOfDay) {
  const h = Math.floor(minuteOfDay / 60);
  const m = minuteOfDay % 60;
  return `${fechaStr}_${pad2(h)}${pad2(m)}`;
}

document.getElementById("form-bloqueo").addEventListener("submit", async e => {
  e.preventDefault();
  const fecha = document.getElementById("bloq-fecha").value;
  const inicioStr = document.getElementById("bloq-inicio").value;
  const finStr = document.getElementById("bloq-fin").value;
  const motivo = document.getElementById("bloq-motivo").value.trim();

  const startMin = timeStrToMin(inicioStr);
  const endMin = timeStrToMin(finStr);

  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || !motivo) {
    alert("Completa una fecha y motivo válidos.");
    return;
  }

  if (endMin <= startMin) {
    alert("La hora de fin debe ser posterior a la hora de inicio.");
    return;
  }

  if (startMin % 15 !== 0 || endMin % 15 !== 0) {
    alert("Las horas de inicio y fin deben ser múltiplos de 15 minutos (ej. 09:00, 09:15, 09:30).");
    return;
  }

  try {
    const blockIds = [];
    for (let m = startMin; m < endMin; m += 15) {
      blockIds.push({ id: buildBlockId(fecha, m), minuto: m });
    }

    const bloqRef = doc(collection(db, "bloqueos_admin"));
    const adminTag = `ADMIN-${bloqRef.id.slice(0, 6)}`;

    await runTransaction(db, async tx => {
      const txNowMs = Date.now();
      const blockRefs = blockIds.map(b => doc(db, "bloques_ocupados", b.id));
      const existingSnaps = [];
      for (const ref of blockRefs) {
        existingSnaps.push(await tx.get(ref));
      }

      for (const snap of existingSnaps) {
        if (!snap.exists()) continue;
        const data = snap.data();
        const isExpiredPending =
          data.estado === "pendiente" &&
          data.expiresAt &&
          data.expiresAt.toMillis() <= txNowMs;
        if (!isExpiredPending) {
          throw new Error(
            `Ya existe una ocupación (${data.codigoCita || data.estado}) en el bloque ${snap.id}. Libérala antes de crear este bloqueo.`
          );
        }
      }

      tx.set(bloqRef, {
        fecha,
        horaInicio: inicioStr,
        horaFin: finStr,
        motivo,
        bloques: blockIds.map(b => b.id)
      });

      blockIds.forEach((b, idx) => {
        tx.set(blockRefs[idx], {
          fecha,
          minuto: b.minuto,
          indice: idx,
          estado: "bloqueo_admin",
          codigoCita: adminTag
        });
      });
    });

    e.target.reset();
    await loadBloqueos();
    alert("Horario bloqueado en la agenda.");
  } catch (err) {
    console.error(err);
    alert(err.message || "Error al crear el bloqueo.");
  }
});

async function loadBloqueos() {
  const listEl = document.getElementById("bloqueos-list");
  try {
    const snap = await getDocs(collection(db, "bloqueos_admin"));
    if (snap.empty) {
      listEl.innerHTML = `<p style="color: var(--text-muted); font-size: 0.9rem;">No hay bloqueos manuales registrados.</p>`;
      return;
    }

    const docs = snap.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .sort((a, b) => String(b.fecha || "").localeCompare(String(a.fecha || "")));

    listEl.innerHTML = docs.map(b => `
      <div class="reserva-item">
        <div>
          <strong>📅 ${escapeHtml(b.fecha)} • ${escapeHtml(b.horaInicio)} – ${escapeHtml(b.horaFin)}</strong>
          <p style="font-size: 0.88rem; color: var(--text-muted);">${escapeHtml(b.motivo)}</p>
        </div>
        <button type="button" class="btn btn-danger btn-sm" data-bloq-id="${escapeHtml(b.id)}">Eliminar bloqueo</button>
      </div>
    `).join("");

    listEl.querySelectorAll("button[data-bloq-id]").forEach(btn => {
      btn.addEventListener("click", () => window.eliminarBloqueo(btn.dataset.bloqId));
    });
  } catch (err) {
    console.error("Error al cargar bloqueos:", err);
    listEl.innerHTML = `<p style="color: #B91C1C; font-size: 0.9rem;">Error al cargar bloqueos desde Firestore.</p>`;
  }
}

window.eliminarBloqueo = async bloqueoId => {
  if (!confirm("¿Liberar este bloqueo manual y volver a habilitar las horas en la agenda?")) return;
  try {
    const bloqRef = doc(db, "bloqueos_admin", bloqueoId);
    const adminTag = `ADMIN-${bloqueoId.slice(0, 6)}`;
    const qExtra = query(collection(db, "bloques_ocupados"), where("codigoCita", "==", adminTag));
    const extraSnaps = await getDocs(qExtra);

    await runTransaction(db, async tx => {
      const snap = await tx.get(bloqRef);
      if (!snap.exists()) return;

      const data = snap.data();
      const candidateIds = new Set(Array.isArray(data.bloques) ? data.bloques : []);
      extraSnaps.forEach(d => candidateIds.add(d.id));

      const blockSnaps = [];
      for (const bId of candidateIds) {
        const ref = doc(db, "bloques_ocupados", bId);
        blockSnaps.push({ ref, snap: await tx.get(ref) });
      }

      for (const { ref, snap: bSnap } of blockSnaps) {
        if (bSnap.exists() && bSnap.data().codigoCita === adminTag) {
          tx.delete(ref);
        }
      }

      tx.delete(bloqRef);
    });

    await loadBloqueos();
    alert("✅ Bloqueo eliminado y horarios habilitados nuevamente.");
  } catch (err) {
    console.error("Error exacto al eliminar bloqueo:", err);
    alert(`⚠️ Error al eliminar bloqueo (${err.code || "desconocido"}): ${err.message}`);
  }
};

// ==========================================
// 4. CRUD CATÁLOGO DE SERVICIOS
// ==========================================
const formServ = document.getElementById("form-servicio");
const btnCancelEdit = document.getElementById("btn-cancel-edit");
const servFeedback = document.getElementById("serv-feedback");
const btnSeedServices = document.getElementById("btn-seed-services");
const servImagenUrlInput = document.getElementById("serv-imagen-url");
const servImagenFileInput = document.getElementById("serv-imagen-file");
const servImagenPreviewWrap = document.getElementById("serv-imagen-preview-wrap");
const servImagenPreview = document.getElementById("serv-imagen-preview");
const btnClearServImg = document.getElementById("btn-clear-serv-img");

// Guarda un Data URL optimizado si la administradora subió una foto local
let pendingImageDataUrl = "";

function updateServiceImagePreview(src) {
  const safeSrc = isSafeImageUrl(src);
  if (safeSrc) {
    servImagenPreview.src = safeSrc;
    servImagenPreviewWrap.style.display = "block";
    btnClearServImg.style.display = "inline-flex";
  } else {
    servImagenPreview.src = "";
    servImagenPreviewWrap.style.display = "none";
    btnClearServImg.style.display = "none";
  }
}

function compressImageToDataUrl(file, maxWidth = 800, quality = 0.78) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("No se pudo leer el archivo de imagen."));
    reader.onload = ev => {
      const img = new Image();
      img.onerror = () => reject(new Error("El archivo seleccionado no es una imagen válida."));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL("image/jpeg", quality);
        resolve(dataUrl);
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });
}

servImagenUrlInput?.addEventListener("input", () => {
  pendingImageDataUrl = "";
  const val = servImagenUrlInput.value.trim();
  updateServiceImagePreview(val);
});

servImagenFileInput?.addEventListener("change", async e => {
  const file = e.target.files?.[0];
  if (!file) return;
  if (!file.type.startsWith("image/")) {
    showServiceFeedback("⚠️ Selecciona un archivo de imagen válido (JPG, PNG o WebP).", true);
    servImagenFileInput.value = "";
    return;
  }
  try {
    let dataUrl = await compressImageToDataUrl(file, 800, 0.78);
    if (dataUrl.length > 260000) {
      dataUrl = await compressImageToDataUrl(file, 640, 0.65);
    }
    if (dataUrl.length > 350000) {
      showServiceFeedback("⚠️ La imagen sigue siendo muy pesada. Elige una foto más liviana o pega una URL.", true);
      servImagenFileInput.value = "";
      return;
    }
    pendingImageDataUrl = dataUrl;
    servImagenUrlInput.value = "";
    servImagenUrlInput.placeholder = "Foto local lista para guardar (optimizada)";
    updateServiceImagePreview(dataUrl);
    showServiceFeedback("🖼️ Imagen lista y optimizada. Pulsa Guardar/Actualizar servicio para aplicarla.");
  } catch (err) {
    console.error(err);
    showServiceFeedback(`⚠️ ${err.message}`, true);
    servImagenFileInput.value = "";
  }
});

btnClearServImg?.addEventListener("click", () => {
  pendingImageDataUrl = "";
  servImagenUrlInput.value = "";
  servImagenUrlInput.placeholder = "Ej. images/servicio-laminado-cejas.svg o https://...";
  if (servImagenFileInput) servImagenFileInput.value = "";
  updateServiceImagePreview("");
});

function slugifyServiceName(name) {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

// Toast flotante + banner inline para confirmación visual inmediata
let feedbackTimer = null;
function showServiceFeedback(message, isError = false) {
  clearTimeout(feedbackTimer);

  if (servFeedback) {
    servFeedback.textContent = message;
    servFeedback.style.background = isError ? "#FEE2E2" : "#DCFCE7";
    servFeedback.style.color = isError ? "#B91C1C" : "#166534";
    servFeedback.style.borderColor = isError ? "#FCA5A5" : "#4ADE80";
    servFeedback.style.display = "block";
  }

  let toast = document.getElementById("admin-toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "admin-toast";
    Object.assign(toast.style, {
      position: "fixed",
      bottom: "24px",
      right: "24px",
      zIndex: "9999",
      padding: "14px 20px",
      borderRadius: "14px",
      fontWeight: "600",
      fontSize: "0.92rem",
      boxShadow: "0 12px 28px rgba(0,0,0,0.16)",
      maxWidth: "380px",
      transition: "opacity 0.25s ease"
    });
    document.body.appendChild(toast);
  }

  toast.textContent = message;
  toast.style.background = isError ? "#B91C1C" : "#166534";
  toast.style.color = "#FFFFFF";
  toast.style.opacity = "1";
  toast.style.display = "block";

  feedbackTimer = setTimeout(() => {
    if (servFeedback) servFeedback.style.display = "none";
    if (toast) toast.style.opacity = "0";
    setTimeout(() => {
      if (toast) toast.style.display = "none";
    }, 300);
  }, 5500);
}

formServ.addEventListener("submit", async e => {
  e.preventDefault();
  const existingId = document.getElementById("serv-id").value.trim();
  const nombre = document.getElementById("serv-nombre").value.trim();
  const duracionMin = Number(document.getElementById("serv-duracion").value);
  const precio = Number(document.getElementById("serv-precio").value);
  const descripcion = document.getElementById("serv-desc").value.trim();

  if (!nombre || !descripcion) {
    showServiceFeedback("⚠️ Completa el nombre y la descripción del servicio.", true);
    return;
  }
  if (!Number.isInteger(duracionMin) || duracionMin < 15 || duracionMin > 120 || duracionMin % 15 !== 0) {
    showServiceFeedback("⚠️ La duración debe ser múltiplo de 15 minutos entre 15 y 120 min.", true);
    return;
  }
  if (!Number.isFinite(precio) || precio <= 0) {
    showServiceFeedback("⚠️ El precio debe ser un número mayor a 0.", true);
    return;
  }

  const rawImagenUrl = servImagenUrlInput ? servImagenUrlInput.value.trim() : "";
  const chosenImagenUrl = pendingImageDataUrl || rawImagenUrl;
  const safeImagenUrl = chosenImagenUrl ? isSafeImageUrl(chosenImagenUrl) : "";
  if (chosenImagenUrl && !safeImagenUrl) {
    showServiceFeedback("⚠️ La URL de imagen debe iniciar con https://, http:// o images/...", true);
    return;
  }

  const payload = {
    nombre,
    categoria: document.getElementById("serv-categoria").value,
    duracionMin,
    precio,
    descripcion,
    imagenUrl: safeImagenUrl,
    activo: true
  };

  const btnSave = document.getElementById("btn-save-serv");
  btnSave.disabled = true;
  btnSave.textContent = "Guardando...";

  try {
    const cleanSlug = slugifyServiceName(nombre) || `servicio-${Date.now()}`;
    const isRandomId = existingId && !existingId.includes("-") && existingId.length >= 16;
    let targetId = isRandomId ? cleanSlug : (existingId || cleanSlug);

    if (isRandomId && targetId !== existingId) {
      const collisionSnap = await getDoc(doc(db, "servicios", targetId));
      if (collisionSnap.exists()) {
        targetId = existingId;
      }
    }

    await setDoc(doc(db, "servicios", targetId), payload, { merge: true });

    if (isRandomId && existingId !== targetId) {
      await deleteDoc(doc(db, "servicios", existingId));
    }

    resetServiceForm();
    await loadAdminServicios();

    showServiceFeedback(
      existingId
        ? `✅ Servicio "${nombre}" actualizado (ID: ${targetId}).`
        : `✅ Servicio "${nombre}" guardado en Firestore (ID: ${targetId}).`
    );
  } catch (err) {
    console.error(err);
    showServiceFeedback(`⚠️ Error al guardar: ${err.message}`, true);
  } finally {
    btnSave.disabled = false;
    btnSave.textContent = document.getElementById("serv-id").value ? "Actualizar servicio" : "Guardar servicio";
  }
});

function resetServiceForm() {
  formServ.reset();
  document.getElementById("serv-id").value = "";
  document.getElementById("btn-save-serv").textContent = "Guardar servicio";
  btnCancelEdit.style.display = "none";
  pendingImageDataUrl = "";
  if (servImagenUrlInput) {
    servImagenUrlInput.value = "";
    servImagenUrlInput.placeholder = "Ej. images/servicio-laminado-cejas.svg o https://...";
  }
  if (servImagenFileInput) servImagenFileInput.value = "";
  updateServiceImagePreview("");
}

btnCancelEdit.addEventListener("click", resetServiceForm);

async function loadAdminServicios() {
  const listEl = document.getElementById("admin-servicios-list");
  let cloudServices = [];

  try {
    const snap = await getDocs(collection(db, "servicios"));
    cloudServices = snap.docs.map(d => ({ id: d.id, ...d.data(), inCloud: true }));
    cloudServices.sort((a, b) => Number(a.precio) - Number(b.precio));
  } catch (err) {
    console.warn("No se pudo leer servicios desde Firestore:", err);
  }

  // Ocultar el botón de sincronización si Firestore ya tiene servicios cargados
  if (btnSeedServices) {
    btnSeedServices.style.display = cloudServices.length === 0 ? "inline-flex" : "none";
  }

  const servicesToDisplay = cloudServices.length > 0
    ? cloudServices
    : DEFAULT_SERVICES.map(s => ({ ...s, inCloud: false }));

  listEl.innerHTML = servicesToDisplay.map((s, idx) => {
    const thumbUrl = resolveServiceImage(s, DEFAULT_SERVICES);
    return `
    <div class="reserva-item" style="align-items: center;">
      <div style="display: flex; align-items: center; gap: 14px; flex: 1; min-width: 240px;">
        <img class="service-thumb" src="${escapeHtml(thumbUrl)}" alt="${escapeHtml(s.nombre)}" loading="lazy" decoding="async" />
        <div>
          <span class="badge-estado ${s.activo ? "badge-confirmada" : "badge-expirada"}">
            ${s.activo ? "Activo" : "Oculto"}
          </span>
          <span style="font-size: 0.78rem; color: var(--text-muted); margin-left: 6px; font-family: monospace;">
            ID: ${escapeHtml(s.id)}
          </span>
          <div style="margin-top: 6px;">
            <strong>${escapeHtml(s.nombre)}</strong>
          </div>
          <p style="font-size: 0.88rem; color: var(--text-muted); margin-top: 4px;">
            ${escapeHtml(s.descripcion)} • <strong>${escapeHtml(s.duracionMin)} min</strong> • <strong>$${Number(s.precio).toFixed(2)}</strong>
          </p>
        </div>
      </div>
      <div class="admin-actions">
        <button type="button" class="btn btn-soft btn-sm" data-serv-action="edit" data-serv-idx="${idx}">Editar</button>
        ${s.inCloud ? `
          <button type="button" class="btn btn-soft btn-sm" data-serv-action="toggle" data-serv-idx="${idx}">
            ${s.activo ? "Desactivar" : "Activar"}
          </button>
          <button type="button" class="btn btn-danger btn-sm" data-serv-action="delete" data-serv-idx="${idx}">
            Eliminar
          </button>
        ` : ""}
      </div>
    </div>
  `;
  }).join("");

  listEl.querySelectorAll("button[data-serv-action]").forEach(btn => {
    const s = servicesToDisplay[Number(btn.dataset.servIdx)];
    if (!s) return;
    if (btn.dataset.servAction === "edit") {
      btn.addEventListener("click", () => window.editarServicio({
        id: s.id,
        nombre: s.nombre,
        categoria: s.categoria || "pestanas",
        duracionMin: s.duracionMin,
        precio: s.precio,
        descripcion: s.descripcion,
        imagenUrl: s.imagenUrl || ""
      }));
    } else if (btn.dataset.servAction === "toggle") {
      btn.addEventListener("click", () => window.toggleServicio(s.id, !s.activo, s.nombre));
    } else if (btn.dataset.servAction === "delete") {
      btn.addEventListener("click", () => window.eliminarServicio(s.id, s.nombre));
    }
  });
}

window.editarServicio = s => {
  document.getElementById("serv-id").value = s.id;
  document.getElementById("serv-nombre").value = s.nombre;
  document.getElementById("serv-categoria").value = s.categoria || "pestanas";
  document.getElementById("serv-duracion").value = s.duracionMin;
  document.getElementById("serv-precio").value = s.precio;
  document.getElementById("serv-desc").value = s.descripcion;
  pendingImageDataUrl = "";
  if (servImagenFileInput) servImagenFileInput.value = "";
  const existingImg = isSafeImageUrl(s.imagenUrl);
  if (existingImg.startsWith("data:image/")) {
    pendingImageDataUrl = existingImg;
    servImagenUrlInput.value = "";
    servImagenUrlInput.placeholder = "Foto guardada previamente (optimizada)";
    updateServiceImagePreview(existingImg);
  } else {
    servImagenUrlInput.value = existingImg;
    servImagenUrlInput.placeholder = "Ej. images/servicio-laminado-cejas.svg o https://...";
    updateServiceImagePreview(existingImg || resolveServiceImage(s, DEFAULT_SERVICES));
  }
  document.getElementById("btn-save-serv").textContent = "Actualizar servicio";
  btnCancelEdit.style.display = "inline-flex";
  formServ.scrollIntoView({ behavior: "smooth" });
};

window.toggleServicio = async (id, nuevoEstado, nombre) => {
  try {
    await updateDoc(doc(db, "servicios", id), { activo: nuevoEstado });
    await loadAdminServicios();
    showServiceFeedback(`✅ "${nombre}" ahora está ${nuevoEstado ? "Activo" : "Oculto"}.`);
  } catch (err) {
    console.error(err);
    showServiceFeedback(`⚠️ Error al cambiar estado: ${err.message}`, true);
  }
};

window.eliminarServicio = async (id, nombre) => {
  if (!confirm(`¿Eliminar permanentemente "${nombre}" (ID: ${id}) de Firestore?`)) return;
  try {
    await deleteDoc(doc(db, "servicios", id));
    await loadAdminServicios();
    showServiceFeedback(`🗑️ Servicio "${nombre}" eliminado de Firestore.`);
  } catch (err) {
    console.error(err);
    showServiceFeedback(`⚠️ Error al eliminar servicio: ${err.message}`, true);
  }
};

btnSeedServices?.addEventListener("click", async () => {
  btnSeedServices.disabled = true;
  btnSeedServices.textContent = "Sincronizando...";
  try {
    for (const srv of DEFAULT_SERVICES) {
      const { id, ...data } = srv;
      await setDoc(doc(db, "servicios", id), data, { merge: true });
    }
    await loadAdminServicios();
    showServiceFeedback("✅ Los 10 servicios base se cargaron en Cloud Firestore.");
  } catch (err) {
    console.error(err);
    showServiceFeedback("⚠️ Error al sincronizar con Firestore.", true);
  } finally {
    btnSeedServices.disabled = false;
    btnSeedServices.textContent = "✨ Cargar servicios base iniciales";
  }
});