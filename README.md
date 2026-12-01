# Acordes Martelli

App web (mobile first) de acordes y planificación de servicios para el equipo de alabanza.

**App:** https://alopezreale.github.io/acordes-martelli/

## Qué hace
- Cada músico entra con su nombre y contraseña simple.
- Servicios por fecha con su lista de canciones y el tono de cada una.
- Acordes siempre sobre su sílaba, en cualquier ancho de pantalla.
- Transposición por semitono o eligiendo tono, capo, cifrado americano/latino.
- Ver letra y acordes, solo acordes (chart) o solo letra. Tamaño, tema claro/oscuro, 2 columnas en tablet.
- Auto-scroll, botón grande para bajar, pantalla siempre encendida, compatible con pedaleras (PageDown / flechas).
- Versión personal de cada canción (tono, capo, cambios) por músico.
- Importar desde foto, captura, PDF o Word con Claude; o pegar texto con acordes arriba de la letra.
- Funciona sin conexión una vez abierta (PWA, se puede “Agregar a pantalla de inicio”).

## Datos
Todo lo compartido vive en `data/db.json`. Los administradores publican desde la app (Ajustes → token de GitHub).
Las preferencias y versiones personales se guardan en cada dispositivo.

## Formato de canciones (ChordPro)
```
# Coro
[G]Cuan gran[D/F#]de es Él
[C] [D] [G] x2
```

## Links para compartir
Cada servicio y canción tiene un link descriptivo con miniatura (WhatsApp, mail, Telegram):
- `…/servicio/domingo-6-de-diciembre-2026/`
- `…/cancion/nombre-de-la-cancion/`

Se generan solos al publicar desde la app (páginas estáticas + imagen `og-*.jpg`).

## Usarla en la compu (sin internet)
Doble clic en **Abrir app local.bat** (Windows). Abre la app en `http://localhost:8080`.
