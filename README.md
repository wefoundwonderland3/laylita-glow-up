# Laylita Glow Up — Plataforma Web de Servicios, Orientación Estética y Agendamiento

Plataforma web responsiva desarrollada como Proyecto de Grado (Bachillerato Técnico en Informática — Unidad Educativa Particular Bilingüe "Espíritu Santo", Guayaquil, Ecuador) para el emprendimiento de cejas y pestañas **Laylita Glow Up**.

## Características Principales

* **Catálogo Dinámico (`MOD-01`):** Visualización pública de tratamientos activos con filtrado por categoría, duración en múltiplos de 15 minutos, tarifa en USD y sección profesional *About Me*.
* **Tests de Orientación Estética (`MOD-02`):** Dos árboles de decisión determinísticos en JavaScript (Test 1 de selección de servicio y Test 2 de diseño y curvatura de pestañas postizas, con guía visual local y privada para comparar la forma del ojo), aviso de valoración presencial y preselección directa en agenda.
* **Agendamiento Atómico sin Solapamientos (`MOD-03`):** Discretización de la jornada en bloques de 15 minutos con IDs deterministas (`YYYY-MM-DD_HHMM`) y transacciones atómicas (`runTransaction`) en Cloud Firestore que evitan cruces de horario entre servicios de distinta duración.
* **Integración con WhatsApp (`MOD-04`):** Generación de comprobante con código único (`LGU-123A`) y enlace `wa.me` prellenado.
* **Panel Administrativo Protegido (`MOD-05`):** Acceso restringido mediante Firebase Authentication (validación estricta de `UID`), depuración automática de solicitudes expiradas, confirmación/cancelación de citas, bloqueos manuales de horarios y gestión del catálogo.

## Arquitectura y Stack Tecnológico

* **Frontend:** HTML5 semántico, CSS3 (Flexbox & Grid, diseño responsivo móvil `360×800 px` y escritorio `1366×768 px`), JavaScript ES6+ modular.
* **Backend as a Service (Firebase SDK v10+):**
  * **Cloud Firestore:** Separación de colecciones públicas (`servicios`, `bloques_ocupados`) y privadas (`reservas`, `bloqueos_admin`) protegidas mediante *Firestore Security Rules* con validación cruzada `getAfter()` (`V1–V7`).
  * **Firebase Authentication:** Verificación por correo electrónico y contraseña para la especialista.
  * **Firebase Hosting:** Despliegue continuo bajo protocolo HTTPS.

## Estructura del Proyecto

```text
laylita-glow-up/
├── public/
│   ├── index.html          # Página de inicio, catálogo y About Me
│   ├── tests.html          # Tests interactivos de orientación estética
│   ├── agendar.html        # Asistente de reserva en 4 pasos
│   ├── login.html          # Autenticación de administradora
│   ├── admin.html          # Panel privado de gestión
│   ├── css/
│   │   └── styles.css      # Sistema de diseño pastel responsivo
│   └── js/
│       ├── firebase-config.js
│       ├── default-services.js # Catálogo base de respaldo y seed inicial
│       ├── catalog.js
│       ├── tests.js
│       ├── booking.js
│       └── admin.js
├── index.html              # Redirección local/GitHub Pages hacia public/index.html
├── firestore.rules         # Reglas de seguridad con validación V1-V7
├── firebase.json           # Configuración de Hosting, headers y Firestore
└── README.md