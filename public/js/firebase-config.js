// Configuración modular de Firebase SDK v10+ para Laylita Glow Up
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

// REEMPLAZA ESTOS VALORES CON LOS DE TU PROYECTO EN FIREBASE CONSOLE
const firebaseConfig = {
  apiKey: "TU_API_KEY",
  authDomain: "TU_PROYECTO.firebaseapp.com",
  projectId: "TU_PROYECTO",
  storageBucket: "TU_PROYECTO.appspot.com",
  messagingSenderId: "TU_SENDER_ID",
  appId: "TU_APP_ID"
};

// Configuración global del emprendimiento (Guayaquil, Ecuador)
export const BUSINESS_CONFIG = {
  nombre: "Laylita Glow Up",
  whatsappNumber: "593999999999", // Reemplaza con el número real de Ecuador sin '+'
  instagramHandle: "@laylitaglowup",
  horaAperturaMin: 9 * 60,  // 09:00 AM (540 min)
  horaCierreMin: 19 * 60,   // 07:00 PM (1140 min)
  anticipacionMinHoras: 4
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);