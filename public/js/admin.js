import { db, auth } from "./firebase-config.js";
import { DEFAULT_SERVICES } from "./default-services.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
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
  document.getElementById("admin-user-label").textContent = `Sesión iniciada: ${user.email} (UID: ${user.uid})`;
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
      await runTransaction(db, async tx => {
        const fresh = await tx.get(bRef);
        if (!fresh.exists()) return;
        const d = fresh.data();
        if (d.estado === "pendiente" && d.expiresAt && d.expiresAt.toMillis() <= Date.now()) {
          tx.delete(bRef);
          deletedBlocks++;
        }
      });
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
    allReservas.sort((a, b) => (b.fecha + b.inicioMin).localeCompare(a.fecha + a.inicioMin));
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

  listEl.innerHTML = items.map(r => {
    const isEffectivelyExpired = r.estado === "pendiente" && r.expiresAt && r.expiresAt.toMillis() <= nowMs;
    const effectiveState = isEffectivelyExpired ? "expirada" : r.estado;
    const horaStr = minutesToReadable(r.inicioMin);

    return `
      <div class="reserva-item">
        <div>
          <span class="badge-estado badge-${effectiveState}">${effectiveState}</span>
          <strong style="margin-left: 8px; color: var(--accent-pink);">${r.codigo}</strong>
          <h3 style="font-size: 1.35rem; margin: 6px 0 4px;">${r.servicioNombre} — $${Number(r.precio).toFixed(2)}</h3>
          <p style="font-size: 0.9rem;">📅 <strong>${r.fecha}</strong> a las <strong>${horaStr}</strong> (${r.duracionMin} min)</p>
          <p style="font-size: 0.88rem; color: var(--text-muted);">
            👤 ${r.nombre} • 📱 ${r.telefono} • ✉️ ${r.correo}
          </p>
        </div>
        <div class="admin-actions">
          ${effectiveState === "pendiente" ? `
            <button class="btn btn-primary btn-sm" onclick="window.confirmarCita('${r.codigo}')">Confirmar</button>
            <button class="btn btn-danger btn-sm" onclick="window.cancelarCita('${r.codigo}')">Cancelar</button>
          ` : ""}
          ${effectiveState === "confirmada" ? `
            <button class="btn btn-danger btn-sm" onclick="window.cancelarCita('${r.codigo}')">Cancelar turno</button>
          ` : ""}
        </div>
      </div>
    `;
  }).join("");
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
    const resSnap = await getDoc(resRef);
    if (!resSnap.exists()) {
      alert("La cita no existe en la base de datos.");
      return;
    }

    const r = resSnap.data();
    const batch = writeBatch(db);

    // 1. Marcar la reserva como cancelada
    batch.update(resRef, { estado: "cancelada" });

    // 2. Eliminar todos los bloques asociados en bloques_ocupados
    const bloquesIds = Array.isArray(r.bloques) ? r.bloques : [];
    for (const bId of bloquesIds) {
      batch.delete(doc(db, "bloques_ocupados", bId));
    }

    // Respaldo: buscar también cualquier bloque que tenga codigoCita == codigo
    const qExtra = query(collection(db, "bloques_ocupados"), where("codigoCita", "==", codigo));
    const extraSnaps = await getDocs(qExtra);
    extraSnaps.forEach(d => batch.delete(d.ref));

    await batch.commit();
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

  if (endMin <= startMin) {
    alert("La hora de fin debe ser posterior a la hora de inicio.");
    return;
  }

  try {
    const blockIds = [];
    for (let m = startMin; m < endMin; m += 15) {
      blockIds.push({ id: buildBlockId(fecha, m), minuto: m });
    }

    const docRef = await addDoc(collection(db, "bloqueos_admin"), {
      fecha,
      horaInicio: inicioStr,
      horaFin: finStr,
      motivo,
      bloques: blockIds.map(b => b.id)
    });

    await runTransaction(db, async tx => {
      blockIds.forEach((b, idx) => {
        tx.set(doc(db, "bloques_ocupados", b.id), {
          fecha,
          minuto: b.minuto,
          indice: idx,
          estado: "bloqueo_admin",
          codigoCita: `ADMIN-${docRef.id.slice(0, 6)}`
        });
      });
    });

    e.target.reset();
    await loadBloqueos();
    alert("Horario bloqueado en la agenda.");
  } catch (err) {
    console.error(err);
    alert("Error al crear el bloqueo.");
  }
});

async function loadBloqueos() {
  const listEl = document.getElementById("bloqueos-list");
  const snap = await getDocs(collection(db, "bloqueos_admin"));
  if (snap.empty) {
    listEl.innerHTML = `<p style="color: var(--text-muted); font-size: 0.9rem;">No hay bloqueos manuales registrados.</p>`;
    return;
  }

  listEl.innerHTML = snap.docs.map(d => {
    const b = d.data();
    return `
      <div class="reserva-item">
        <div>
          <strong>📅 ${b.fecha} • ${b.horaInicio} – ${b.horaFin}</strong>
          <p style="font-size: 0.88rem; color: var(--text-muted);">${b.motivo}</p>
        </div>
        <button class="btn btn-danger btn-sm" onclick="window.eliminarBloqueo('${d.id}')">Eliminar bloqueo</button>
      </div>
    `;
  }).join("");
}

window.eliminarBloqueo = async bloqueoId => {
  if (!confirm("¿Liberar este bloqueo manual y volver a habilitar las horas en la agenda?")) return;
  try {
    const bloqRef = doc(db, "bloqueos_admin", bloqueoId);
    const snap = await getDoc(bloqRef);
    if (!snap.exists()) {
      await loadBloqueos();
      return;
    }

    const data = snap.data();
    const batch = writeBatch(db);

    // 1. Eliminar cada bloque ocupado registrado en el bloqueo
    const bloquesIds = Array.isArray(data.bloques) ? data.bloques : [];
    for (const bId of bloquesIds) {
      batch.delete(doc(db, "bloques_ocupados", bId));
    }

    // Respaldo: buscar por codigoCita == "ADMIN-xxxxxx"
    const adminTag = `ADMIN-${bloqueoId.slice(0, 6)}`;
    const qExtra = query(collection(db, "bloques_ocupados"), where("codigoCita", "==", adminTag));
    const extraSnaps = await getDocs(qExtra);
    extraSnaps.forEach(d => batch.delete(d.ref));

    // 2. Eliminar el registro maestro en bloqueos_admin
    batch.delete(bloqRef);

    await batch.commit();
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
  const payload = {
    nombre,
    categoria: document.getElementById("serv-categoria").value,
    duracionMin: Number(document.getElementById("serv-duracion").value),
    precio: Number(document.getElementById("serv-precio").value),
    descripcion: document.getElementById("serv-desc").value.trim(),
    activo: true
  };

  const btnSave = document.getElementById("btn-save-serv");
  btnSave.disabled = true;
  btnSave.textContent = "Guardando...";

  try {
    const cleanSlug = slugifyServiceName(nombre) || `servicio-${Date.now()}`;
    // Si no había ID previo o si el ID previo era aleatorio de Firestore (20 chars alfanuméricos sin guiones), usa el slug legible
    const isRandomId = existingId && !existingId.includes("-") && existingId.length >= 16;
    const targetId = isRandomId ? cleanSlug : (existingId || cleanSlug);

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

  listEl.innerHTML = servicesToDisplay.map(s => `
    <div class="reserva-item">
      <div>
        <span class="badge-estado ${s.activo ? "badge-confirmada" : "badge-expirada"}">
          ${s.activo ? "Activo" : "Oculto"}
        </span>
        <span style="font-size: 0.78rem; color: var(--text-muted); margin-left: 6px; font-family: monospace;">
          ID: ${s.id}
        </span>
        <div style="margin-top: 6px;">
          <strong>${s.nombre}</strong>
        </div>
        <p style="font-size: 0.88rem; color: var(--text-muted); margin-top: 4px;">
          ${s.descripcion} • <strong>${s.duracionMin} min</strong> • <strong>$${Number(s.precio).toFixed(2)}</strong>
        </p>
      </div>
      <div class="admin-actions">
        <button class="btn btn-soft btn-sm" onclick='window.editarServicio(${JSON.stringify({ id: s.id, nombre: s.nombre, categoria: s.categoria || "pestanas", duracionMin: s.duracionMin, precio: s.precio, descripcion: s.descripcion })})'>Editar</button>
        ${s.inCloud ? `
          <button class="btn btn-soft btn-sm" onclick="window.toggleServicio('${s.id}', ${!s.activo}, '${s.nombre.replace(/'/g, "\\'")}')">
            ${s.activo ? "Desactivar" : "Activar"}
          </button>
          <button class="btn btn-danger btn-sm" onclick="window.eliminarServicio('${s.id}', '${s.nombre.replace(/'/g, "\\'")}')">
            Eliminar
          </button>
        ` : ""}
      </div>
    </div>
  `).join("");
}

window.editarServicio = s => {
  document.getElementById("serv-id").value = s.id;
  document.getElementById("serv-nombre").value = s.nombre;
  document.getElementById("serv-categoria").value = s.categoria || "pestanas";
  document.getElementById("serv-duracion").value = s.duracionMin;
  document.getElementById("serv-precio").value = s.precio;
  document.getElementById("serv-desc").value = s.descripcion;
  document.getElementById("btn-save-serv").textContent = "Actualizar servicio";
  btnCancelEdit.style.display = "inline-flex";
  formServ.scrollIntoView({ behavior: "smooth" });
};

window.toggleServicio = async (id, nuevoEstado, nombre) => {
  await updateDoc(doc(db, "servicios", id), { activo: nuevoEstado });
  await loadAdminServicios();
  showServiceFeedback(`✅ "${nombre}" ahora está ${nuevoEstado ? "Activo" : "Oculto"}.`);
};

window.eliminarServicio = async (id, nombre) => {
  if (!confirm(`¿Eliminar permanentemente "${nombre}" (ID: ${id}) de Firestore?`)) return;
  await deleteDoc(doc(db, "servicios", id));
  await loadAdminServicios();
  showServiceFeedback(`🗑️ Servicio "${nombre}" eliminado de Firestore.`);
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