# Guía de Identidad Visual — Chocho

## 1. Archivos de Marca (`assets/brand/`)

| Archivo | Uso |
| :--- | :--- |
| `chocho-logo-positivo.png` | Logotipo principal sobre fondos claros (`#FFFFFF`, `#FAF7FC`, `#F7ECF5`). |
| `chocho-logo-negativo.png` | Logotipo adaptado sobre fondos oscuros (`#2B1038`, `#652385`). |
| `chocho-isotipo-positivo.png` | Monograma **`Ch!`** (`Ch` manuscrita + pincel `!` + trazo de esmalte) sobre fondos claros. |
| `chocho-isotipo-negativo.png` | Monograma **`Ch!`** (`Ch` manuscrita + pincel `!` + trazo luminoso) sobre fondos oscuros. |
| `icon-192.png` / `icon-512.png` | Iconos de aplicación PWA (`manifest.json`). |
| `apple-touch-icon.png` | Icono `180×180` con fondo sólido `#652385` para pantalla de inicio en iOS Safari. |
| `favicon.png` | Favicon `64×64` para pestaña del navegador. |

## 2. Cuándo usar Logotipo Completo vs. Isotipo

* **Logotipo completo (`Chocho!` + trazo):**
  * Portada / hero de `index.html` (clientas).
  * Pantalla de confirmación de reserva y comprobantes.
  * Cabeceras con ancho disponible `≥ 120 px`.
  * Piezas publicitarias en Meta Ads (banners, portadas).
* **Isotipo (`Ch!` + pincel y onda malva):**
  * Favicon del navegador, icono PWA (`manifest.json` / `apple-touch-icon`).
  * Avatar cuadrado/circular (WhatsApp Business, Instagram, Meta Business).
  * Barra superior compacta de `admin.html` en celulares (`< 48 px` de alto).
  * Sello de esquina / marca de agua discreta en fotografías de servicios.

## 3. Paleta Cromática Oficial

| Rol | Nombre | Hex | Uso |
| :--- | :--- | :--- | :--- |
| **Primario** | Morado Chocho | `#652385` | Botones principales, encabezados activos, iconos PWA |
| **Primario Hover** | Morado Profundo | `#4F1A69` | Estados `:hover` / `:active` |
| **Secundario** | Malva Brush | `#CD83BE` | Acentos gráficos, tags suaves, detalles de pincel |
| **Secundario Negativo** | Malva Luminoso | `#E5A8D8` | Acento sobre fondos oscuros (`#652385`, `#2B1038`) |
| **Secundario Suave** | Lila Talco | `#F7ECF5` | Fondos de chips/pills y tarjetas seleccionadas |
| **Fondo Base** | Marfil Lila | `#FAF7FC` | Fondo general de la Web App |
| **Superficie** | Blanco Puro | `#FFFFFF` | Cards de servicios, formularios y modales |
| **Fondo Oscuro** | Ciruela Noche | `#2B1038` | Footer, splash oscuro, bloques en negativo |
| **Texto Principal** | Carbón Ciruela | `#24142C` | Títulos, precios y lectura principal |
| **Texto Secundario** | Gris Malva | `#6B5B73` | Subtítulos, duraciones y notas (`bordes: #E8DFEE`) |
| **Estado Confirmada** | Verde Éxito | `#1F8A5B` | Citas confirmadas y slots disponibles (`fondo: #E8F6EF`) |
| **Estado Pendiente** | Ámbar Anticipo | `#B76E00` | Esperando comprobante de 50% (`fondo: #FFF4E0`) |
| **Estado Cancelada** | Carmín Alerta | `#C0364D` | Cancelada, expirada o bloqueo (`fondo: #FCECEF`) |

## 4. Tipografía y Fallback PWA

* **Display / Títulos:** `Outfit` (pesos `600`, `700`).
* **Cuerpo / UI / Precios:** `Plus Jakarta Sans` (pesos `400`, `500`, `600`, `700` con `font-variant-numeric: tabular-nums`).
* **Fallback web seguro (offline / iOS / Android):** `-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif`.

## 5. Márgenes de Seguridad y Tono Visual

* **Área de respeto:** Mínimo `0.25×` la altura del logotipo libre en los cuatro lados.
* **Tamaño mínimo digital:** `120 px` de ancho para el logotipo completo; `28 px` para el isotipo.
* **Tono visual:** Cercano, boutique, pulcro y luminoso; tarjetas con esquinas de `16 px`, pills de horario redondeadas y comunicación clara sobre el anticipo del 50%.
