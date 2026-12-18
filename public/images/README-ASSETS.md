# Recursos visuales — Laylita Glow Up

Actualmente esta carpeta contiene **ilustraciones editoriales temporales en formato SVG** (ligeras y sin enlaces rotos) generadas para que puedas probar de inmediato el Hero y las tarjetas de servicios mientras agregas tus fotos o videos reales de portafolio.

## Reemplazar el video del Hero (opcional)
1. Prepara un video corto en formato **MP4 (H.264)**, relación **16:9**, sin audio, idealmente **< 8 MB**.
2. Guárdalo en `public/videos/portfolio.mp4`.
3. En `public/index.html`, descomenta el bloque `<video class="hero-video" ...>` dentro de `.hero-media`.

## Reemplazar imágenes de servicios
Puedes hacerlo de dos formas:
- **Desde el Panel Admin (recomendado):** edita cualquier servicio y sube una foto real (se optimiza automáticamente) o pega una URL `https://...`.
- **Reemplazando archivos locales:** coloca tus fotos `4:3` (`800×600` o `1200×900` px) en esta carpeta y actualiza el campo `imagenUrl` correspondiente.

Archivos actuales:
- Hero (`16:9`): `hero-1.svg` … `hero-4.svg`
- Servicios (`4:3`): `servicio-perfilado-cejas.svg`, `servicio-laminado-cejas.svg`, `servicio-lifting-pestanas.svg`, `servicio-pelo-a-pelo.svg`, `servicio-cat-eye.svg`, `servicio-doll-eye.svg`, `servicio-curvatura-l.svg`, `servicio-volumen.svg`, `servicio-combo-natural.svg`, `servicio-combo-glow-up.svg`
