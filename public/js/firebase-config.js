// Configuración modular de Firebase SDK v10+ para Laylita Glow Up
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

// Configuración del proyecto Firebase (laylita-glow-up)
const firebaseConfig = {
  apiKey: "AIzaSyD_xkqsyhQNNzafYUkqu5S6_FEXat05ZGU",
  authDomain: "laylita-glow-up.firebaseapp.com",
  projectId: "laylita-glow-up",
  storageBucket: "laylita-glow-up.firebasestorage.app",
  messagingSenderId: "1028323234363",
  appId: "1:1028323234363:web:a616764685ee6d57b1821e"
};

// UID autorizado para administración (sincronizado con firestore.rules)
export const ADMIN_UID = "uwYv8JBqkkNO4IFGPG1UyLJNOKl2";

// Helper compartido para prevenir XSS al insertar texto dinámico en innerHTML
export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Imagen genérica de respaldo para servicios sin foto asignada
export const DEFAULT_SERVICE_IMAGE = "images/servicio-pelo-a-pelo.svg";

// Valida que una URL de imagen sea segura antes de usarla en src=""
export function isSafeImageUrl(rawUrl) {
  const value = String(rawUrl ?? "").trim();
  if (!value) return "";
  if (/^https?:\/\//i.test(value)) return value;
  if (/^images\/[a-zA-Z0-9._\-/]+$/.test(value) && !value.includes("..")) return value;
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value)) return value;
  return "";
}

// Resuelve la imagen de un servicio (propia en Firestore → respaldo del catálogo base → genérica)
export function resolveServiceImage(service, fallbackCatalog = []) {
  const direct = isSafeImageUrl(service?.imagenUrl);
  if (direct) return direct;
  if (service?.id && Array.isArray(fallbackCatalog)) {
    const match = fallbackCatalog.find(item => item.id === service.id);
    const matchedUrl = isSafeImageUrl(match?.imagenUrl);
    if (matchedUrl) return matchedUrl;
  }
  return DEFAULT_SERVICE_IMAGE;
}

// Configuración global del emprendimiento (Guayaquil, Ecuador)
export const BUSINESS_CONFIG = {
  nombre: "Laylita Glow Up",
  whatsappNumber: "593995860733",
  instagramHandle: "@laylita.glowup",
  instagramUrl: "https://instagram.com/laylita.glowup",
  horaAperturaMin: 9 * 60,  // 09:00 AM (540 min)
  horaCierreMin: 19 * 60,   // 07:00 PM (1140 min)
  anticipacionMinHoras: 4
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);