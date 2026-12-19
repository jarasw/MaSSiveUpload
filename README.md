# MaSSive Upload

**Publica en nueve redes desde un solo sitio.** App gratuita para Windows para quien lleva varias marcas en
Instagram, TikTok, X, YouTube, LinkedIn, Bluesky, Threads, Facebook y Pinterest.

[**Descargar para Windows**](https://github.com/jarasw/MaSSiveUpload/releases/latest/download/MaSSive-Upload-Setup.exe)
· [Página web](https://jarasw.github.io/MaSSiveUpload/) · [Todas las versiones](https://github.com/jarasw/MaSSiveUpload/releases)

![El editor de MaSSive Upload con la vista previa de Instagram](docs/img/editor-1600.jpg)

- **Varias marcas sin mezclar cuentas:** cada proyecto tiene sus propias sesiones de cada red.
- **Un texto, adaptado a cada red,** con vista previa fiel e indicador SEO del 0 al 100 por red.
- **Calendario, listas automáticas y objetivos** con previsión.
- **Resultados, competencia y menciones** (noticias, YouTube, Bluesky, X, Mastodon) sin APIs de pago.
- **Bandeja de entrada** con mensajes y comentarios de las nueve redes.
- **Tu IA con tu plan:** Claude, ChatGPT, Gemini o un modelo local.
- **Agencias:** propuestas en PDF, aprobación del cliente y notas internas.
- **Se actualiza sola** desde las versiones publicadas aquí.

Tus datos se quedan en tu ordenador. Las contraseñas las escribes en la web oficial de cada red: la app nunca las ve.

> **Aviso de Windows al instalar:** la app aún no tiene firma digital, así que SmartScreen puede decir que «protegió su PC».
> Pulsa *Más información* → *Ejecutar de todas formas*. Cada instalador se compila en GitHub Actions a partir de este código.

¿Algo no funciona o tienes una idea? [Abre una incidencia](https://github.com/jarasw/MaSSiveUpload/issues/new/choose).

---

Todo es gratuito: no usa servicios de pago ni la API de pago de Claude. El asistente usa **Claude Code** instalado
en el equipo con la sesión de tu plan (la app borra cualquier `ANTHROPIC_API_KEY` del entorno antes de llamarlo).

## Desarrollo

```powershell
npm install
npm run dev      # app de escritorio en modo desarrollo
npm run dist     # instalador .exe en la carpeta release/
npm test         # pruebas de los publicadores contra API simuladas
npx vite docs --config scripts/site-preview.mjs   # ver la página web (docs/) en local
npm run selftest # arranca la app y comprueba interfaz, Claude, cuentas y PDF
```

Primera vez con el asistente: abre PowerShell, ejecuta `claude` e inicia sesión con tu cuenta de Claude (suscripción).

## Estructura

| Carpeta | Contenido |
|---|---|
| `electron/` | Proceso principal: ventana, bandeja, datos locales (JSON), archivos locales (`media://`), puente con Claude Code |
| `electron/publishers/` | Publicadores por red (YouTube, LinkedIn) + OAuth y secretos cifrados |
| `src/data/platforms.ts` | Base de datos de formatos, medidas, límites y consejos de cada red |
| `src/lib/validate.ts` | Validación por red (texto, hashtags, proporciones, duración, miniatura…) |
| `src/previews/` | Réplicas visuales de cada red (feed, reels, shorts, perfil, distribuciones de LinkedIn…) |
| `src/views/` | Pantallas: Crear, Calendario, Publicaciones, Asistente, Formatos, Perfil, Ajustes |

Los datos se guardan en `%APPDATA%\massive-upload\massive-upload-data.json`.

## Hoja de ruta

- **Fase 1 (hecha):** editor, validación, vistas previas, formatos, calendario, asistente Claude.
- **Fase 2a (hecha, opcional):** publicación automática por API en YouTube y LinkedIn (Ajustes → Avanzado).
- **Fase 2b (hecha):** cambio de enfoque, sin API.
  - **Subida guiada:** abre la red en una ventana con la sesión guardada y entra directo en su página de subida. Los archivos se adjuntan solos y el texto se precarga o se copia, con una barra para copiar cada campo.
  - **Proyectos con memoria:** marca, público, tono, pilares, palabras clave, objetivos y notas. Se envían a Claude en cada consulta.
  - **Planificar:** plan editorial con Claude que pasa al calendario como borradores, y un banco de ideas.
  - **Inicio:** hoy, pendientes, objetivo semanal, equilibrio de pilares, idea y consejo del día, y fechas clave.
  - **Calendario:** colores por pilar, objetivo semanal y fechas clave. En el compositor, "Sugerir hora".
- **Fase 3 (hecha):** estadísticas, agencia con varios proyectos, aprobación con cliente, plantillas, copias de seguridad, cola de subida, SEO 0/100 y competencia.
- **Fase 4 (hecha):** funciones al estilo de Brand24 y Metricool, sin pagar nada.
  - **Menciones** (Análisis): escucha social en Google Noticias, YouTube, Bluesky, Hacker News, Mastodon (hashtags) y X (con la sesión del proyecto). Incluye sentimiento, impacto, cuota de voz frente a la competencia, avisos de picos y resumen con Claude.
  - **Bandeja de entrada** (Contenido): mensajes y comentarios de cada red con la cuenta del proyecto, respuestas propuestas por Claude y respuestas guardadas.
  - **Listas automáticas** (Calendario): publicaciones de fondo que se reprograman solas por turnos.
  - **Idioma de la interfaz** (Ajustes): español e inglés incluidos. Otros idiomas los traduce Claude una vez. Para actualizar el inglés tras añadir textos:
    `node scripts/i18n-extract.mjs` y `node scripts/i18n-translate.mjs en "English"`.
- **Fase 5 (hecha, beta 0.1.0-beta.3):**
  - **Elegir la IA** (Ajustes → Inteligencia artificial, `electron/ai.cjs`): Claude (Claude Code con tu plan), ChatGPT (Codex CLI con «Iniciar sesión con ChatGPT»), Gemini (clave gratuita de Google AI Studio) o una IA compatible con OpenAI (Ollama o LM Studio en local; OpenRouter o Groq). Las claves se guardan cifradas con Windows. En pantalla, «Claude» se muestra con el nombre de la IA elegida.
  - **Bienvenida** la primera vez que se abre la app: idioma, IA y primer proyecto (nombre, logo, color, nicho, tono y redes). Después, la IA puede completar la estrategia.
  - **Objetivos** (Inicio): seguidores, publicaciones, visualizaciones, interacción o menciones con fecha límite. Muestran el progreso real, la previsión con tu ritmo y lo que falta por semana.
  - **Mediciones más exactas:**
    - «Este mes» se compara con los mismos días del mes anterior.
    - Mejores horas y rankings usan medias ajustadas al número de publicaciones, y medianas de visualizaciones.
    - Avisa de las cifras apuntadas en las primeras 48 h.
    - Indica desde cuándo se mide la variación de seguidores.
    - En Menciones, las comparaciones solo se hacen con periodos vigilados enteros, y los días del gráfico tienen en cuenta el cambio de hora.
  - Prueba de la app con datos aparte: `MSU_USERDATA=<carpeta> npm start`.
- **Fase 6 (hecha, beta 0.1.0-beta.4):**
  - **Apariencia y accesibilidad** (Ajustes, `src/lib/appearance.ts`):
    - Tema, color de acento (8 colores, el del proyecto o uno libre), tamaño de la interfaz del 90 al 150 %, densidad, letra muy legible, animaciones y más contraste. Incluye vista previa.
    - El color se ajusta solo para cumplir el contraste WCAG: 4,5:1, o 7:1 con «más contraste».
    - Respeta el modo claro/oscuro, el contraste y las animaciones de Windows.
  - **Accesibilidad** (`src/lib/a11y.ts`):
    - Foco visible con teclado y enlace «Saltar al contenido».
    - Etiquetas unidas a cada campo y encabezados en orden.
    - Las ventanas son diálogos reales: Esc cierra, el foco queda dentro y luego vuelve a donde estaba.
    - Revisado con axe-core en todas las pantallas, en tema claro y oscuro: sin fallos.
  - **Más rápida:**
    - El editor y la bienvenida se cargan al abrirlos, y el paquete inicial baja de 641 a 463 kB.
    - Al cerrar la app se guarda lo pendiente.
  - **Pulido visual:** luz ambiental del color de acento, tarjetas con relieve, indicador de pantalla activa, transiciones suaves y nueva animación de carga.
- **Fase 7 (beta 0.1.0-beta.5):**
  - **Logotipos oficiales** de las redes, las IAs (Claude, OpenAI, Gemini, Ollama, LM Studio, OpenRouter, Groq), las fuentes de menciones, WhatsApp y Google.
    - Salen de simple-icons (CC0) y LobeHub Icons (MIT).
    - `node scripts/brand-icons.mjs` genera `src/data/brandIcons.ts` solo con los que se usan.
    - LinkedIn no permite su logo en colecciones de iconos: se dibuja su «in» con su color oficial.
  - **Actualizaciones automáticas** (`electron/updater.cjs`, electron-updater + GitHub Releases):
    - Al abrir la app (y cada 6 h) busca una versión nueva y la descarga en segundo plano.
    - Avisa con «Reiniciar y actualizar». Si no reinicias, se instala sola al cerrar.
    - Antes de instalar hace una copia de seguridad de tus datos.
    - Se puede desactivar en Ajustes → Actualizaciones.
  - **Publicar una versión:**
    - Sube `version` en package.json, haz commit y ejecuta `npm run release`.
    - Crea la etiqueta `v<versión>` y la sube.
    - GitHub Actions (`.github/workflows/release.yml`) compila el instalador en Windows y lo publica en las Releases de `jarasw/MaSSiveUpload`.
    - No hace falta ninguna clave en el equipo.
  - Prueba sin GitHub: `MSU_UPDATE_URL=<servidor con latest.yml>`.
