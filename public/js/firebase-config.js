// Configuración modular de Firebase SDK v10+ para Laylita Glow Up
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

// REEMPLAZA ESTOS VALORES CON LOS DE TU PROYECTO EN FIREBASE CONSOLE
const firebaseConfig = {
  apiKey: "AIzaSyD_xkqsyhQNNzafYUkqu5S6_FEXat05ZGU",
  authDomain: "laylita-glow-up.firebaseapp.com",
  projectId: "laylita-glow-up",
  storageBucket: "laylita-glow-up.firebasestorage.app",
  messagingSenderId: "1028323234363",
  appId: "1:1028323234363:web:a616764685ee6d57b1821e"
};

// Configuración global del emprendimiento (Guayaquil, Ecuador)
export const BUSINESS_CONFIG = {
  nombre: "Laylita Glow Up",
  whatsappNumber: "593995860733",
  instagramHandle: "@laylita.glowup",
  horaAperturaMin: 9 * 60,  // 09:00 AM (540 min)
  horaCierreMin: 19 * 60,   // 07:00 PM (1140 min)
  anticipacionMinHoras: 4
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);