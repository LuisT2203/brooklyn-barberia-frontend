# Brooklyn Barbería 2.0 — App Angular (Tajadas 1–6 + bloque de cierre de demo)

App Angular de **reservas + fidelidad** para **Brooklyn Barbería 2.0** (Jr. Castilla 893, Magdalena del Mar, Lima). Incluye la reserva pública, la gestión de citas por token, la tarjeta de fidelidad web, el escáner de tarjetas (dueño y barbero), el panel del dueño, la agenda del barbero y la **pantalla TV real** conectados al backend real.

- **Real contra el backend Spring Boot:** login/logout/sesión para dueño y barberos; servicios y barberos; acceso del equipo; horarios, bloqueos y reglas de agenda; **agenda real del dueño** (`/admin/agenda`) con modal de reseña al finalizar; **clientes con fidelidad** (`/admin/clientes`), **fidelidad, listas y link de reseña** (`/admin/fidelidad`), **escanear tarjeta** (`/admin/escanear`), **agenda real del barbero** (`/barbero/agenda`) con confirmación de citas `PENDIENTE` propias y modal de reseña al finalizar, **escanear tarjeta del barbero** (`/barbero/escanear`), **configuración de Pantalla TV** (`/admin/pantallas`), **pantalla TV real** (`/tv/:token` con polling, YouTube y QR) y `/tv` sin token, **landing pública** (`/b/:slug`), **wizard de reserva** (`/b/:slug/reservar`), **gestión de mi cita por token** (`/b/:slug/cita/:token`), **Quiero mi tarjeta** (`/b/:slug/tarjeta`) y **Mi tarjeta** (`/b/:slug/tarjeta/:token`) con QR real, modo mostrador, código corto, próxima cita y acciones de accesibilidad.
- **Mock:** `BarberiaStore` (`core/barberia.service.ts`) quedó **sin uso** en las pantallas reales (la TV ya es real y se quitó el botón “Reiniciar TV” del panel). `mock-data.ts` solo conserva `NEGOCIO` como encabezado de Servicios y el store legado; ninguna pantalla real usa ya el estado mock.

## Stack

- **Angular 22** (standalone components, signals, routing lazy, zoneless, sin SSR).
- **Tailwind CSS v4** (`tailwindcss` + `@tailwindcss/postcss`) con tokens propios vía `@theme` y componentes en `@layer components`.
- **Fuentes locales** con `@fontsource`: Anton (display), Inter Variable (texto), JetBrains Mono Variable (labels/código). No se llama a Google Fonts.
- **QR real** con `qrcode` (PNG generado en el navegador) y **escáner QR real** con `@zxing/browser` + `@zxing/library` (cámara del dispositivo; requiere contexto seguro: `localhost`/`127.0.0.1` o HTTPS; siempre hay campo de código corto como respaldo).
- Sin imágenes externas ni stock: skyline, luna, sello circular, íconos y mapa son SVG/CSS propios.

## Requisitos

- **Node.js `^22.22.3`, `^24.15.0` o superior** y npm. (Verificado con Node 22.24.0 portable.)
- Para la landing, el wizard y la gestión de citas (`/b/:slug`, `/b/:slug/reservar`, `/b/:slug/cita/:token`), el login, `/admin/**` y `/barbero/agenda` tiene que estar corriendo el backend en `http://127.0.0.1:8080` (ver `../backend/README.md`).

## Comandos

```bash
npm install        # dependencias
npm start          # servidor de desarrollo → http://localhost:4200
npm run build      # build de producción → dist/frontend/browser
npm run watch      # build en modo desarrollo con watch
```

`npm start` usa `proxy.conf.json` (`/api` → `http://127.0.0.1:8080`) para que cookie y CSRF funcionen como mismo origen. El servidor de desarrollo usa `http://localhost:4200`; las rutas son del lado del cliente (al desplegar `dist/` en hosting estático hay que redirigir todo a `index.html`).

## Credenciales demo (perfil `dev` del backend)

| Rol | Correo | Contraseña | Destino al entrar |
|---|---|---|---|
| Dueño | `admin@brooklyn.pe` | `Brooklyn2026!` | `/admin/agenda` (o `returnUrl` seguro) |
| Barbero (Leo) | `leo@brooklyn.pe` | `Barbero2026!` | `/barbero/agenda` |
| Barbero (Dani) | `dani@brooklyn.pe` | `Barbero2026!` | `/barbero/agenda` |
| Barbero (Santi) | `santi@brooklyn.pe` | `Barbero2026!` | `/barbero/agenda` |

Las credenciales demo **no** se muestran en la UI; viven en `../backend/README.md` y en el seed de desarrollo.

## Datos seed demo que verás en la UI

- **Clientes (7):** Juan P. (`+51 900 000 001`), Mario S. (`…002`), Diego M. (`…003`), Bruno C. (`…004`), Esteban R. (`…005`), Carlos V. (`…006`), Sofía L. (`…007`).
- **Citas de hoy (8)** en hora de Lima, sin solapes:
  - Leo: 10:00 Corte clásico · Juan P. (`COMPLETADA`); 10:30 Corte + barba · Mario S. (`CONFIRMADA`, **Aún no llega** 10:25); 12:00 Corte fade · Diego M. (`CONFIRMADA`).
  - Dani: 10:30 Corte clásico · Bruno C. (`COMPLETADA`); 11:30 Corte fade · Esteban R. (**`EN_ATENCION`**); 13:00 Corte niño · Carlos V. (`CONFIRMADA`).
  - Santi: 11:00 Corte + barba · Sofía L. (`CONFIRMADA`); 12:30 Barba · Juan P. (`CONFIRMADA`).
- La agenda del dueño muestra el resumen real (8 citas, 1 en atención, 1 con aviso, 2 completadas), el banner **En atención ahora** con botón directo **Finalizar** y la lista/calendario según pantalla. Leo ve solo sus 3 citas, Dani sus 3 y Santi sus 2.

## Rutas y roles

| Ruta | Acceso | Pantalla |
|---|---|---|
| `/` | Público | Redirige a `/b/brooklyn`. |
| `/b/:slug` | Público | **Landing real** del negocio (catálogo público): marca, servicios activos con precio/duración y CTA `?servicio=ID`, equipo real con iniciales/fotos, horario semanal real, ubicación/Mapa, Instagram, WhatsApp `wa.me` real y sección de fidelidad con `fidelidad` del catálogo (sellos, premio y **Quiero mi tarjeta**; en pausa muestra “Tarjeta en pausa”). Si `agendaPublicaActiva=false` muestra “Reservas en línea pausadas” y deshabilita los CTA de reserva. |
| `/b/:slug/reservar` | Público | **Wizard real en 5 pasos**: servicio → barbero habilitado → fecha (hoy..hoy+horizonte) y horas reales → datos + consentimiento → resumen y confirmar. Crea la cita `PENDIENTE` y muestra éxito con “Gestionar mi cita”, retención, `.ics` y **Ver mi tarjeta** (directo con `tarjetaToken` si el cliente fue nuevo; si no, a `/b/:slug/tarjeta`). |
| `/b/:slug/cita/:token` | Público | **Gestionar mi cita** por token: estado, detalle, retención, reprogramar con horas reales del token, cancelar con motivo opcional, `.ics`, WhatsApp y “Reservar otra cita”. Token inválido → “Enlace no válido”. |
| `/b/:slug/tarjeta` | Público | **Quiero mi tarjeta** (Tajada 6): si el dispositivo recuerda una tarjeta del slug la valida y redirige; si no, formulario nombre + celular + consentimiento. Teléfono nuevo → 201, guarda token y navega a Mi tarjeta; existente/bloqueado → mensaje genérico + WhatsApp; fidelidad inactiva → aviso de pausa. |
| `/b/:slug/tarjeta/:token` | Público | **Mi tarjeta** real por token: tarjeta de marca con sellos, premio, QR real (solo URL personal) y código corto; próxima cita con “Gestionar cita” o “Reservar otra cita”; Mostrar en mostrador (QR ≥ 280 px), Compartir, Olvidar dispositivo; token inválido/rotado → “Enlace no válido” + “¿Perdiste tu tarjeta?”. |
| `/tv` | Público | **Pantalla TV sin token**: página simple “Pantalla no vinculada” con la instrucción de pedirle al dueño el enlace desde el panel. No usa mock ni llama a la API. |
| `/tv/:token` | Público | **Pantalla TV real** (solo lectura): polling a `GET /api/publico/tv/{token}` cada 10 s; marco de marca; **layout Opción A** con YouTube configurado (video protagonista a la izquierda ~⅔ + riel de agenda compacto a la derecha ~⅓) y agenda a todo el ancho en columnas por barbero si no hay YouTube; `EN ATENCIÓN` priorizado y destacado; **iframe embebido nativo de YouTube** (`youtube-nocookie`, `controls=1`, sin IFrame Player API ni botones propios; el iframe no se recrea en cada poll) con autoplay silenciado; pie “Reservá tu cita en …” + QR real a `/b/{slug}/reservar`; estados vacío, no vinculada/404, reconectando y activa=false. La versión con IFrame Player API + controles propios quedó archivada en `barberia/archivo/tv-controles-propios-2026-12-21/`. |
| `/admin/login` | Público solo sin sesión | Acceso del equipo: correo + contraseña contra la API, cookie HttpOnly + CSRF. Con sesión `DUENO` redirige a `returnUrl` seguro o `/admin/agenda`; con `BARBERO` a `/barbero/agenda`. |
| `/admin` | `DUENO` | Redirige a `/admin/agenda`. |
| `/admin/agenda` | `DUENO` | **Agenda real del dueño** (ver abajo): vista celular dedicada (<1024 px) y calendario de columnas por barbero (≥1024 px), detalle en bottom sheet/drawer, nueva cita y reprogramar con disponibilidad real. Al **Finalizar** (acción rápida, banner o detalle) consulta el link de reseña: si existe abre el **modal de reseña con QR real y Copiar link** (sin toast duplicado); si no, mantiene el toast. |
| `/admin/clientes` | `DUENO` | **Clientes real** (mobile-first): buscador por nombre/teléfono, alta, ficha con notas, historial de citas, bloqueo y **Tarjeta de fidelidad**: saldo, premio, canje, ajuste de sellos, registrar visita, ver tarjeta, copiar link, WhatsApp, vincular celular (QR real), rotar acceso e **historial de sellos con actor (usuario y rol) y fecha/hora**. Acepta `?cliente=ID` para abrir la ficha directo desde Fidelidad. |
| `/admin/fidelidad` | `DUENO` | Configuración de la tarjeta (nombre, sellos 2–20, premio, activa) con **vista previa en vivo** de la marca actual y listas con contadores **Premio listo / A un sello / Inactivos / Todos**; cada fila abre la ficha del cliente. Incluye la sección **Reseña post-atención** para configurar el link (Google Maps u otra URL http/https) con vista previa de QR real, guardar/quitar y aviso de que es manual (WhatsApp automático es fase 2). |
| `/admin/pantallas` | `DUENO` | **Pantalla TV**: nombre, interruptor “Pantalla activa”, URL de YouTube (video o playlist, validada/canonicalizada por el backend), vista previa del embed guardado; **Generar enlace de TV** / **Rotar enlace** (con confirmación): muestra el `urlTv` completo una sola vez con **Copiar enlace** y **Abrir TV**; tras recargar indica “Enlace activo (no se muestra por seguridad)”. Mobile-first y accesible. |
| `/admin/escanear` | `DUENO` | Escáner QR con cámara (`@zxing/browser`) + código corto siempre visible; ficha resumida, servicio/barbero opcionales, **Registrar visita (+1)** idempotente y **Cliente nuevo exprés** (nombre + celular + consentimiento) cuando la tarjeta no existe. |
| `/admin/servicios` | `DUENO` | Servicios y equipo reales (CRUD, acceso del barbero) + CTA a Horarios. |
| `/admin/horarios` | `DUENO` | Horario del negocio, horario por barbero, bloqueos y 9 reglas de agenda (granularidad 15/30/60). |
| `/barbero` | `BARBERO` | Redirige a `/barbero/agenda`. |
| `/barbero/agenda` | `BARBERO` | **Mi agenda real** (mobile-first + responsive): solo sus citas, navegación de fecha + tira de 7 días, resumen, timeline y acciones propias (Aún no llega, Atender, Finalizar, No asistió) + **Confirmar** en sus citas `PENDIENTE` (botón ≥44 px con estado de carga, auditoría y toast). Al **Finalizar** abre el modal de reseña con QR si el negocio tiene `urlResena`; si no, toast. Incluye acceso visible **Escanear** (cabecera y CTA) a `/barbero/escanear`. |
| `/barbero/escanear` | `BARBERO` | Escáner acotado del barbero: QR o código corto, ficha **sin teléfono/token/código/historial**, servicio opcional de sus servicios y **Registrar visita (+1)** con su barbero de sesión; si no existe tarjeta indica pedir al dueño o que el cliente escanee el QR del local. Sin crear clientes ni listar clientes. |
| `*` | Público | Página 404 con marca y accesos al inicio y al panel. |

**Guardas y redirecciones por rol**

- `adminAuthGuard` (todas las rutas hijas de `/admin`, incluidas `/admin/agenda`, `/admin/clientes`, `/admin/fidelidad` y `/admin/escanear`): sin sesión → `/admin/login?returnUrl=...`; sesión `BARBERO` → `/barbero/agenda`; sesión `DUENO` → permite.
- `barberoAuthGuard` (`/barbero/agenda` y `/barbero/escanear`): sin sesión → `/admin/login?returnUrl=...`; sesión `DUENO` → `/admin/agenda`; sesión `BARBERO` → permite.
- `adminLoginGuard` (`/admin/login`): sin sesión → muestra login; sesión `DUENO` → `destinoTrasLogin(returnUrl)`; sesión `BARBERO` → `/barbero/agenda`.
- La sesión se consulta con `GET /api/admin/auth/me`; **no** se guarda sesión ni tokens en `localStorage`.

**Navegación del dueño:** sidebar en escritorio y topbar con scroll horizontal de pills en móvil/tablet. **Clientes**, **Fidelidad** (`/admin/fidelidad`), **Escanear tarjeta** (`/admin/escanear`) y **Pantalla TV** (`/admin/pantallas`) son enlaces activos; el link viejo “Pantalla TV” a `/tv` y el botón “Reiniciar demo TV” se quitaron. El pie del sidebar dice “Agenda, clientes, fidelidad, pantalla TV y equipo reales”. Las citas públicas `PENDIENTE` aparecen en la agenda del dueño y del barbero como “Por confirmar”; las confirma tanto el dueño (acción existente **Confirmar**) como el barbero de la cita desde su agenda. El detalle del dueño muestra además “Retención hasta hh:mm” cuando aplica.

## Reserva pública — landing, wizard y gestión (Tajada 5)

### Landing `/b/:slug` — datos reales del catálogo

- Carga `GET /api/publico/b/{slug}/catalogo` (servicios y barberos activos, ajustes públicos de agenda y `horario` real). Funciona para cualquier slug; `/b/brooklyn` es el caso demo.
- Mantiene el diseño Brooklyn existente: header con wordmark/logo real, hero con nombre y dirección reales, marquesina con los servicios reales, tarjetas de servicios con icono según nombre, precio, duración y CTA `[routerLink]="['/b', slug, 'reservar']" [queryParams]="{ servicio: id }"`, equipo con iniciales o `fotoUrl` y chips de servicios que realiza cada barbero, horario semanal real (tramos por día; “Cerrado” si no hay tramo; chip “Hoy”), mapa/“Cómo llegar” con la dirección real, Instagram y WhatsApp (`wa.me`) con el teléfono real, tarjeta de fidelidad informativa (sin store mock) y footer dinámico.
- Usa `colorMarca` como acento (`--marca`) y `logoUrl` si existe. La sección de fidelidad usa `catalogo.fidelidad` (`activa`, `nombre`, `sellosRequeridos`, `premio`): muestra el premio y la cantidad reales, la grilla de muestra según los sellos requeridos y el CTA **Quiero mi tarjeta** a `/b/:slug/tarjeta`; si `fidelidad.activa=false` muestra “Tarjeta en pausa” y oculta el CTA. “Reservar otra cita”/links se ocultan o deshabilitan si la agenda está pausada.
- **Agenda pausada (`agendaPublicaActiva=false`):** banner ámbar “Reservas en línea pausadas” con WhatsApp, y todos los CTA de reserva quedan deshabilitados (`aria-disabled`, sin `href` a `/reservar`).
- Estados de **carga** (`role="status"`) y **error** con botón **Reintentar** (404 → mensaje de barbería no encontrada). Responsive 390/1440 sin scroll horizontal.

### Wizard `/b/:slug/reservar` — 5 pasos reales

1. **Servicio:** servicios activos del catálogo; preselecciona `?servicio=ID` si es válido (enlace desde la landing).
2. **Barbero:** solo los barberos activos habilitados para el servicio (`servicio.barberosIds`); sin opción “cualquiera”.
3. **Fecha y hora:** tira horizontal con los días desde **hoy** hasta **hoy + `horizonteDias`** (fechas calendario en `America/Lima`, sin `toISOString().slice(0,10)`); al entrar o cambiar fecha/servicio/barbero consulta `GET /api/publico/b/{slug}/disponibilidad` (chips solo con horas realmente disponibles, estados de carga, error con Reintentar y vacío “No hay horas disponibles para este día”). Muestra ayuda de antelación mínima/granularidad del negocio.
4. **Tus datos:** nombre (2–120), celular peruano de 9 dígitos que empieza con 9 (+51), consentimiento obligatorio; validación accesible (`aria-invalid`, `role="alert"`, foco al primer error). No promete WhatsApp: el negocio confirma desde su panel.
5. **Resumen y confirmar:** `POST /api/publico/b/{slug}/citas` con `{ servicioId, barberoId, inicio: "YYYY-MM-DDTHH:mm", nombre, telefono, aceptaDatos: true }`. Mientras envía, el botón se deshabilita (“Confirmando reserva…”).
   - **Manejo de errores:** muestra el `mensaje` del backend en `role="alert"` sin perder los datos. Si el código es `HORARIO_NO_DISPONIBLE` (hora ocupada por otra reserva) refresca las horas y ofrece **Elegir otra hora** (vuelve al paso 3 con la grilla recargada y sin la hora ocupada). `LIMITE_CITAS_ACTIVAS`, `CLIENTE_NO_HABILITADO`, `AGENDA_INACTIVA` (recarga el catálogo y pasa a la vista pausada) y `429` muestran su mensaje.
   - **Éxito:** pantalla “Reserva recibida — Pendiente de confirmación” con el resumen real (servicio, barbero, fecha/hora, cliente, dirección, precio), aviso de retención hasta `retencionHasta` (“Si el negocio no confirma a tiempo, la hora se libera automáticamente”), botón primario **Gestionar mi cita** a `/b/{slug}/cita/{token}`, **Descargar .ics** (`/api/publico/citas/{token}/calendario.ics`) y **Ver mi tarjeta**: si la respuesta 201 trae `tarjetaToken` (cliente nuevo) lo guarda como recordado y enlaza directo a `/b/{slug}/tarjeta/{token}`; si no, enlaza a `/b/{slug}/tarjeta`. Incluye “Reservar otra cita” y “Volver al inicio”.
- Si la agenda está pausada, el wizard muestra “Reservas en línea pausadas” con WhatsApp y volver al inicio. Estados de carga/error del catálogo con Reintentar.

### Gestionar mi cita `/b/:slug/cita/:token`

- Carga `GET /api/publico/citas/{token}`. **404** → página “Enlace no válido” con CTA “Reservar una cita” (`/b/{slug}/reservar`) y “Volver al inicio”; error de red/servidor → reintento.
- Muestra pill de estado (`Pendiente de confirmación`, `Cita confirmada`, `En atención`, etc.), titular y texto según estado, detalle (servicio/duración, barbero, fecha, horario, cliente, precio, dirección + “Cómo llegar”) y, si `PENDIENTE`, aviso de retención con fecha/hora local. En estados cerrados (`CANCELADA`, `EXPIRADA`, `COMPLETADA`, `NO_ASISTIO`) explica el estado y ofrece “Reservar de nuevo”.
- **Acciones según flags del backend:** `puedeReprogramar` → botón **Reprogramar cita**; `puedeCancelar` → botón **Cancelar cita**. Si la cita está activa pero fuera de ventana, muestra “Ya no puedes reprogramar ni cancelar esta cita en línea” + **WhatsApp** al negocio. Siempre incluye **Descargar .ics**, **WhatsApp del negocio**, **Reservar otra cita** y volver al inicio.
- **Reprogramar** (`<dialog class="modal-cita">`, pantalla completa en móvil / centrado en escritorio): selector de fecha (`input type="date"`, mínimo hoy Lima) + horas reales de `GET /api/publico/citas/{token}/disponibilidad` (excluye la propia cita) con carga/vacío/error/Reintentar; `POST .../reprogramar` con `{ inicio }`. Error `HORARIO_NO_DISPONIBLE` refresca horas y conserva el mensaje; `FUERA_DE_VENTANA`/`ESTADO_NO_PERMITIDO`/`AGENDA_INACTIVA` muestran el mensaje y recargan la cita (el diálogo pasa a “contacta al negocio” + WhatsApp); 404 recarga y muestra “Enlace no válido”. Al éxito cierra, actualiza la cita y muestra banner de confirmación.
- **Cancelar:** diálogo de confirmación con resumen, aviso de que libera el horario y motivo opcional (máx. 150 caracteres); `POST .../cancelar` (`{}` o `{ motivo }`). Al éxito actualiza a `CANCELADA` y muestra banner; errores del backend visibles (`role="alert"`), recargando la cita si cambió el estado/ventana.
- Descarga `.ics` directa por `href` relativo (el backend envía `Content-Disposition: attachment`). Los tokens nunca se registran en consola ni se muestran en el texto de la página.
- Mobile-first y responsive 390/1440; sin scroll horizontal; diálogos nativos con foco inicial en el título, Escape/backdrop, `aria-pressed`, `role="alert"`/`role="status"` y `prefers-reduced-motion` respetado por los estilos globales.

## Fidelidad y tarjeta web (Tajada 6)

### Público
- **`/b/:slug/tarjeta` — Quiero mi tarjeta** (`pages/quiero-tarjeta/`): carga el catálogo (marca, `fidelidad`) y, si `localStorage` tiene un token recordado para el slug (`barberia.tarjeta.{slug}`), lo valida con `GET /api/publico/tarjetas/{token}`: 200 → redirige a Mi tarjeta; 404 → olvida el token y muestra el formulario. Formulario nombre + celular (9 dígitos) + consentimiento obligatorio (Ley 29733) con validación accesible (`aria-invalid`, `role="alert"`, foco al primer error, `role="status"` durante el envío). 201 guarda el token y navega a `/b/:slug/tarjeta/{token}`; teléfono existente/bloqueado (200 sin token) muestra el mensaje genérico del backend + WhatsApp y “Probar con otro número”, sin revelar datos; 400/409/429 visibles. Programa inactivo → aviso de pausa. Vista previa de la tarjeta con la marca actual en escritorio.
- **`/b/:slug/tarjeta/:token` — Mi tarjeta** (`pages/tarjeta/` + `shared/tarjeta-fidelidad.ts`): tarjeta vertical de marca (máx. ~420 px), cabecera con logo o monograma + nombre, nombre corto seguro (`María G.`), grilla de sellos 5 columnas según `sellosRequeridos` (2–20), contador, premio, estado **Premio listo** con brillo/pulso, QR real (`qrcode`) con la URL personal `/b/{slug}/tarjeta/{token}` y código corto debajo. Paleta derivada de `colorMarca` con contraste AA calculado (`paletaMarca` en `tarjeta-util.ts`: elige tinta/hueso, ajusta tonos medios y verifica ≥ 4.5:1 contra todas las paradas del gradiente; verificado por muestreo de 4096 colores). Animación sutil del último sello y `prefers-reduced-motion` respetado. Guarda el token al validar (200); 404 → “Enlace no válido” + “¿Perdiste tu tarjeta?” (Quiero mi tarjeta y WhatsApp; limpia el token recordado si coincide); error de red con reintento. Próxima cita (`PENDIENTE`/`CONFIRMADA`) con chip y **Gestionar cita** a `/b/{slug}/cita/{gestionToken}`; si no hay, CTA **Reservar otra cita**. Programa inactivo: aviso y saldo conservado, sin QR. **Mostrar en mostrador**: `<dialog>` a pantalla completa con tarjeta modo mostrador, QR ≥ 280 px (304 px de caja en 390), código grande, botón Salir con foco inicial, Escape/backdrop y Wake Lock opcional (`navigator.wakeLock`, liberado al cerrar). **Compartir**: `navigator.share` si existe; si no o falla, copia el link con aviso de que es personal. **Olvidar este dispositivo**: limpia `localStorage` y vuelve a `/b/:slug/tarjeta`.
- **Landing**: sección de fidelidad con datos reales del catálogo y acceso visible a **Quiero mi tarjeta** (`/b/:slug/tarjeta`) y **Mi tarjeta** en nav/footer.
- **Wizard**: éxito con **Ver mi tarjeta** (directo con `tarjetaToken` de cliente nuevo y guardado como recordado; si el cliente ya existía, enlace a `/b/:slug/tarjeta`).
- **`BarberiaStore`/`mock-data.ts`:** ya **no** los usa la TV (pasó a ser real en `/tv/:token`); `BarberiaStore` quedó sin referencias en pantallas reales y `mock-data.ts` solo lo referencia `NEGOCIO` en el encabezado de Servicios.

### Panel del dueño
- **Navegación**: sidebar y topbar móvil con **Fidelidad** (`/admin/fidelidad`) y **Escanear** (`/admin/escanear`).
- **`/admin/fidelidad`** (`admin/fidelidad/`): formulario de configuración (nombre, sellos requeridos 2–20, premio, interruptor `role="switch"` activo) con **vista previa en vivo** usando la marca actual (`GET /api/admin/negocio`: color, logo, nombre) y el modo `preview` de `app-tarjeta-fidelidad`; validación cliente/servidor, feedback y toast; aviso de que cambiar el umbral no recalcula saldos. Listas con chips y contadores **Premio listo / A un sello / Inactivos / Todos**; cada fila (nombre, teléfono, código, saldo/requeridos, chips Premio listo/Inactivo/Bloqueado) enlaza a `/admin/clientes?cliente=ID`; estados de carga/error/vacío con textos por filtro. Nota visible del criterio de inactivo (60 días desde alta o última actividad). Sin editor de color/logo en esta tajada (se usa la marca actual).
- **`/admin/clientes`**: la ficha suma la sección **Tarjeta de fidelidad**: saldo grande, grilla de sellos, premio, badge Premio listo / Programa en pausa, código corto, y acciones **Canjear premio** (confirmación con nota opcional; deshabilitado si no alcanza; errores 409 visibles; muestra remanente), **Ajustar sellos** (+/−, cantidad 1–100, motivo obligatorio 3–200; error 409 de saldo negativo inline), **Registrar visita** (servicio y barbero opcionales; `claveIdempotencia` con `crypto.randomUUID()` por intento, se conserva si falla y se renueva tras éxito; botón deshabilitado mientras envía), **Ver tarjeta** (abre `/b/{slug}/tarjeta/{token}`), **Copiar link**, **Enviar por WhatsApp** (`wa.me` con mensaje + link), **Vincular celular** (diálogo modal con QR real 640 px del link personal + código + copiar/WhatsApp), **Rotar acceso** (confirmación; muestra link y código nuevos y avisa que los anteriores quedan inválidos), y **Historial de sellos** descendente con fecha/hora local, tipo legible, delta (+/−), motivo, contexto (servicio/barbero/cita) y **“Registrado por: Nombre (ROL)”** o **“Sistema (migración)”** para eventos con `registradoPor=null` (incluye correo). Todo se recarga tras cada acción (`refrescarTarjeta`); el deep link `?cliente=ID` abre la ficha y se limpia al cerrar.
- **`/admin/escanear`** (`admin/escanear/`): mobile-first con cámara (`@zxing/browser`, `BrowserQRCodeReader.decodeFromConstraints`) que extrae el token del QR (`extraerTokenDeQr` acepta URL `/b/{slug}/tarjeta/{token}` o token crudo) y campo de **código corto siempre visible** (se normaliza a mayúsculas, 6 chars). Si la cámara falla o el permiso se deniega muestra un mensaje claro y el fallback sigue operativo; también contempla contexto no seguro. Al resolver muestra ficha resumida (nombre, teléfono, código, saldo, premio, programa), selector opcional de servicio y barbero activos, **Registrar visita (+1 sello)** con idempotencia, mensaje de éxito con nuevo saldo y toast. 404 → **Cliente nuevo exprés** (nombre + celular + consentimiento obligatorio → `POST /api/admin/clientes` con `aceptaDatos: true` → ficha lista para registrar la visita). Botones **Abrir ficha completa** y **Escanear otra tarjeta**.

### Acceso del barbero
- **`/barbero/agenda`**: acceso visible a **Escanear** en la cabecera y CTA “Escanear tarjeta · Registrar visita” (sin romper 390/1440).
- **`/barbero/escanear`** (`barbero/escanear/`): mismo flujo acotado con la API del barbero: QR/código corto, ficha **sin teléfono, token, código ni historial**, servicio opcional solo de sus servicios (`GET /api/barbero/servicios`), sin selector de barbero (se usa el de la sesión) y **Registrar visita (+1)** con `claveIdempotencia`. Si no existe tarjeta muestra un mensaje para que la cree el dueño o el cliente escanee el QR del local (“Quiero mi tarjeta”); no lista clientes, no crea tarjetas, no ajusta, no canjea ni rota. Tema oscuro coherente con la agenda del barbero.
- **Cámara y contexto seguro:** `getUserMedia`/ZXing funcionan en `http://localhost`, `http://127.0.0.1` y HTTPS; en un origen HTTP remoto el navegador bloquea la cámara y la UI muestra el aviso correspondiente. En la verificación de esta tajada se validó el QR generado con decodificación ZXing real (`BrowserQRCodeReader.decodeFromImageElement`) y el camino de error/fallback de cámara simulando permiso denegado; la captura con webcam física no se ejercitó en el entorno automatizado.

### Servicios y utilidades nuevos
- `core/publico-api.service.ts`: `fidelidad` en el catálogo, `tarjetaToken?` en la reserva creada, `obtenerTarjeta(token)`, `quieroMiTarjeta(slug, payload)` y tipos `TarjetaPublica`, `QuieroMiTarjetaRespuesta`.
- `core/fidelidad-admin.service.ts`: configuración, listas, historial, visitas, ajustes, canje, rotación, búsqueda admin y negocio; reintenta una vez ante CSRF vencido.
- `core/barbero-fidelidad.service.ts`: búsqueda acotada, servicios propios y registro de visita del barbero.
- `core/tarjeta-util.ts`: token recordado por slug (`leer/guardar/olvidarTokenTarjeta`), `extraerTokenDeQr`, `urlTarjeta`, `urlQuieroMiTarjeta`, `nuevaClaveIdempotencia`, `paletaMarca` con contraste AA.
- `core/escaner-qr.ts`: wrapper de `@zxing/browser` con liberación de tracks y mensajes claros de error de cámara.
- `shared/tarjeta-fidelidad.ts` reescrito como componente presentacional (marca, logo/monograma, sellos, premio, QR, pausa, modos normal/mostrador/preview) usado por Mi tarjeta, Quiero mi tarjeta y el panel.
- `core/clientes-admin.service.ts`: `ClienteDetalle` ampliado con campos de tarjeta y `aceptaDatos?` en el alta; `core/catalogo-admin.service.ts` exporta `estadoHttpError` y `codigoErrorApi`.
- Dependencias agregadas: `@zxing/browser` y `@zxing/library` (el generador `qrcode` ya existía).

### Pruebas y verificación (Tajada 6, 20/12/2026)

| Qué | Resultado |
|---|---|
| `npm run build` (Node portable 22.24.0) | OK; bundle inicial 368.04 kB crudos / 90.98 kB gzip; chunks lazy nuevos: `quiero-tarjeta` 19.11 kB, `tarjeta` 20.33 kB, `fidelidad` 24.05 kB, `escanear` 27.26 kB, `barbero-escanear` 22.98 kB, `clientes` 66.77 kB; chunk compartido de escaneo/QR 485.65 kB solo bajo demanda |
| Backend relacionado | `.\mvnw.cmd test` → **180 pruebas, 0 fallas**; `.\mvnw.cmd -q -DskipTests package` OK; V6 aplicada sobre la base dev existente sin perder datos (8 clientes y 9 citas previas conservados, 8 tarjetas completadas, 2 `SELLO_CITA` históricos) y luego seed demo limpio restaurado |
| Público (390 y 1440) | Landing con fidelidad real y CTA; Quiero mi tarjeta sin localStorage → formulario con validaciones (`role=alert`, foco), 201 → Mi tarjeta con marca, “María G.”, 0/10, “Suma tu primer sello”, QR real y código; QR decodificado con ZXing apunta exactamente a `http://127.0.0.1:4200/b/brooklyn/tarjeta/{token}` y no contiene teléfono/nombre; recargar `/b/brooklyn/tarjeta` redirige a la tarjeta recordada; link directo sin localStorage funciona y vuelve a guardar; “Olvidar este dispositivo” limpia y vuelve al formulario; teléfono existente → mensaje genérico sin datos + WhatsApp; token inválido/rotado → “Enlace no válido” + “¿Perdiste tu tarjeta?”; Mostrar en mostrador con QR 280 px dentro de caja 304 px, código y Salir (Escape cierra); Compartir usa `navigator.share` y fallback copiar verificado con toast de enlace personal; próxima cita `PENDIENTE` con “Gestionar cita” funcional; sin scroll horizontal 390/1440 |
| Wizard | Cliente nuevo: reserva 201 con `tarjetaToken` en respuesta, guardado local y “Ver mi tarjeta” directo a la tarjeta con próxima cita; cliente existente: “Ver mi tarjeta” enlaza a `/b/brooklyn/tarjeta`, sin token en respuesta ni en localStorage |
| Dueño (390 y 1440) | Login → nav con Fidelidad/Escanear; `/admin/fidelidad`: preview en vivo al editar nombre/sellos/premio, validación 400 de sellos, guardar con feedback y actualización de listas; filtros con contadores y estados vacíos; fila abre `/admin/clientes?cliente=ID`; ficha: ajuste +9 (+ error de motivo corto y 409 de saldo negativo), +1 → Premio listo, canje con nota → −10 y saldo 0, visita con servicio/barbero → +1, historial con “Registrado por: Administrador Brooklyn (DUENO)”, backfill “Sistema (migración)”, Vincular celular con QR 640 px decodificado al link personal, WhatsApp `wa.me` correcto, rotar acceso → link/código nuevos y link anterior 404, historial con actor correcto; finalizar cita desde agenda → `SELLO_CITA` actor dueño |
| Escanear dueño y barbero (390 y 1440) | Cámara simulando permiso denegado → mensaje claro y campo de código corto siempre disponible; código inválido → error inline; búsqueda por código (minúsculas → mayúsculas) → ficha; registrar visita → saldo actualizado, toast e historial; 404 → “Tarjeta no encontrada” + “Cliente nuevo exprés” con consentimiento obligatorio → cliente creado con tarjeta 0/10 → visita → 1/10; doble POST real con la misma clave → 201 evento único y 200 replay con el mismo `eventoId`; barbero: DTO acotado sin teléfono/código/token, visita con su barbero de sesión visible en admin como “Leo (BARBERO)”, finalizar su cita deja `SELLO_CITA` actor Leo, `/admin/fidelidad` redirige a `/barbero/agenda` y `/api/admin/**` responde 403; `/barbero/escanear` 404 sin formulario exprés |
| Accesibilidad y responsive | Sin scroll horizontal en 390/1440 en landing, Quiero mi tarjeta, Mi tarjeta, mostrador, fidelidad, clientes, escanear (dueño y barbero), agenda y barbero; contraste de la tarjeta medido en navegador (13–17:1 texto y 7.9–10:1 texto suave) y paleta verificada por muestreo en 4096 colores (mínimo 4.5:1); botones de acción ≥ 44–56 px, labels asociados, `role=alert`/`role=status`, foco al primer error y foco inicial en Salir/Cerrar de diálogos; `/tv` mock de entonces (reemplazado luego por la TV real) |
| Estado final | Base dev restaurada al seed demo limpio: 7 clientes (todos con token 43 y código 6 únicos), 8 citas de hoy (2 `COMPLETADA`, 5 `CONFIRMADA`, 1 `EN_ATENCION`, 1 con aviso), 0 bloqueos, 0 auditorías, 1 `tarjeta_fidelidad` por defecto y 2 `SELLO_CITA` de sistema; puertos 8080/4200 libres |

## `/admin/agenda` — agenda real (dueño)

### Vista celular (<1024 px), mobile-first

- **Cabecera de fecha:** flecha anterior / título largo (“Domingo 20 de Diciembre”) / flecha siguiente + chip **Hoy** (o botón “Volver a hoy” si la fecha no es hoy) + hora de Lima y rango de atención del día devuelto por la API (p. ej. “Atención 10:00 – 15:00” en domingo).
- **Tira de 7 días** centrada en la fecha seleccionada (día de semana corto + número + “Hoy” en el día actual): 7 botones en grilla, el activo en **lima** con sombra; tocar un día recarga la agenda desde `GET /api/admin/agenda?fecha=...`. Sin scroll horizontal de página.
- **Filtro por barbero:** chips horizontales **Todos (n)** + cada barbero con su cantidad; el activo en lima; filtra la lista, el resumen, el banner y las columnas del calendario. Los chips caben en 390 px y tienen su propio contenedor con scroll horizontal si creciera la lista.
- **Resumen del día:** 4 mini-stat cards (Citas del día con confirmadas/por confirmar, En atención en lima, Aún no llega en naranja si hay aviso, Completadas con no asistió/canceladas).
- **Banner “En atención ahora”:** tarjeta lima por cada cita `EN_ATENCION` con cliente, servicio, barbero, hora y botón directo **Finalizar**; tocar el cuerpo abre el detalle.
- **Lista cronológica de tarjetas táctiles:** hora grande + duración/hasta; avatar con inicial + cliente; servicio · barbero · precio; **pill de estado con ícono y texto** (no solo color); cita `EN_ATENCION` destacada en lima; cita con `avisoNoLlegaEn` con etiqueta naranja “Aún no llega · hh:mm”; **acción rápida contextual** ≥44 px (`Por confirmar` → Confirmar, `Confirmada` → Atender, `En atención` → Finalizar) deshabilitada mientras procesa; tocar el cuerpo abre el detalle. Las cerradas (`COMPLETADA`, `NO_ASISTIO`, `CANCELADA`, `EXPIRADA`) se ven atenuadas con borde punteado.
- **Botón “Nueva cita” en la cabecera:** en <1024 px está en la fila superior de la cabecera, a la derecha de “Panel · Agenda del día” (`btn-tinta`, ícono `mas`, ≥44 px, visible sin depender del scroll); en escritorio (≥1024 px) se mantiene en la fila de acciones junto al selector de fecha, “Hoy” y “Pantalla TV”. No hay botón flotante fijo, para que nunca tape acciones de las tarjetas ni el botón “Finalizar” del banner.
- **Estado vacío cuidado:** “No hay citas para este día” con texto según haya filtro de barbero, botones “Nueva cita”, “Ver todos los barberos” (si hay filtro) e “Ir a hoy” (si no es hoy). Estados de carga y error con “Reintentar”.

### Escritorio (≥1024 px)

- Calendario de **columnas por barbero** con el eje horario coherente con el día: usa `horaInicio`/`horaFin` del negocio para esa fecha (domingo 10:00–15:00; si hay citas fuera de rango amplía el eje). La columna del barbero muestra monograma, nombre, cantidad de citas y chip “En atención” si corresponde.
- Bloques posicionados por `inicio`/`fin` (`pxHora = 104`) con estilos por estado (confirmada blanca, por confirmar ámbar, en atención lima con anillo, completada/no asistió/cancelada rayada y atenuada, aviso con sombra naranja) y etiquetas con ícono/texto.
- **Solapes en carriles lado a lado:** si dos o más citas del mismo barbero se superponen (p. ej. tras forzar un cruce con aviso “aún no llega”), `calcularCarriles()` las agrupa en racimos y las reparte en carriles con ancho proporcional; ninguna queda oculta.
- **Línea “ahora”** solo si la fecha seleccionada es hoy y la hora actual cae dentro del eje; se actualiza cada 30 s. Al cargar, el scroll interno del calendario se ubica cerca de la hora actual (hoy) o de la primera cita (otra fecha).
- Click en un bloque abre el **drawer lateral** de detalle (mismo componente que el bottom sheet móvil). El calendario tiene su propio scroll vertical/horizontal interno; la página no scrollea horizontalmente.

### Detalle de cita (bottom sheet en móvil / drawer en escritorio)

- `<dialog>` nativo (focus trap, Escape, backdrop y retorno de foco). En <1024 px es una hoja inferior con `max-height: 90dvh`; en ≥1024 px es un drawer fijo a la derecha de 28 rem. Cabecera fija, cuerpo con scroll interno y pie fijo con acciones (todos los botones quedan siempre visibles en 390×844).
- Muestra chip de estado + `Cita #id`, cliente con inicial, **teléfono con enlace `tel:`** y **WhatsApp** (`wa.me`, solo dueño), servicio/duración, barbero, fecha, horario, precio, origen (manual/reserva en línea), creada y marcas de tiempo (aviso, inicio de atención, completada, no asistió, cancelada, motivo).
- Nota contextual por estado (en atención, confirmada, con aviso, por confirmar, completada, no asistió, cancelada, expirada).
- **Acciones según estado:**
  - `PENDIENTE`: **Confirmar cita** (primaria), Reprogramar, Cancelar cita.
  - `CONFIRMADA`: **Atender** (primaria), **Aún no llega / Actualizar “aún no llega”**, Reprogramar, No asistió, Cancelar cita.
  - `EN_ATENCION`: **Finalizar** (primaria), **Volver a espera** (corrección admin con confirmación).
  - Cerradas: sin acciones (“Cita cerrada · sin acciones disponibles”).
- **Confirmaciones** dentro del mismo panel para acciones destructivas: Cancelar (con motivo opcional ≤200), No asistió (avisa que suma inasistencia) y Volver a espera. Mientras procesa, los botones se deshabilitan. Si el backend responde 409/404, se muestra el mensaje y se recarga la agenda para sincronizar el estado real; los errores nunca cierran el diálogo.

### Nueva cita (diálogo / hoja de pantalla completa)

- `<dialog class="modal-cita">`: **pantalla completa en móvil** (<640 px), con cabecera y pie fijos y cuerpo con scroll; **diálogo centrado de 40 rem** en escritorio con sombra lima.
- Flujo: **servicio** (solo activos de `/api/admin/servicios`) → **barbero** (activos habilitados para el servicio según `serviciosIds` de `/api/admin/barberos`; se autoajusta si el actual no aplica) → **fecha** (`input type="date"`, mínimo hoy Lima; por defecto la fecha de la agenda si es ≥ hoy) → **horas disponibles** (`GET /api/admin/disponibilidad?fecha=&servicioId=&barberoId=`) como chips ≥44 px con estados de carga/vacío/error y “Reintentar”; la hora elegida se limpia si cambia servicio/barbero/fecha.
- **Cliente:** buscador con debounce por nombre o teléfono (`GET /api/admin/clientes?buscar=`), lista de resultados en tarjetas; los clientes **bloqueados** aparecen deshabilitados con etiqueta “Bloqueado”. Botón **Nuevo cliente** abre un formulario inline (nombre + celular) con validación de celular peruano; crea con `POST /api/admin/clientes`, lo selecciona y muestra 409/400 inline (si el 409 es por teléfono existente ofrece “Buscar ese número”).
- Al confirmar: `POST /api/admin/citas`. **Cruce con aviso:** si el backend responde 409 con `codigo = CRUCE_AUN_NO_LLEGA`, muestra un panel naranja con los `cruces` (cliente, rango y `#cita`) y botón **Continuar igual** que reenvía con `forzarCruce: true`; “Elegir otra hora” limpia la hora y recarga disponibilidad. Con `CRUCE_NO_PERMITIDO` (o cualquier 409/400) muestra el mensaje, no ofrece “Continuar igual”, refresca la disponibilidad y mantiene el diálogo abierto.
- Al crear: cierra el diálogo, toast “Cita creada…”, cambia la agenda a la fecha de la cita (limpia el filtro de barbero si no coincide) y recarga. `aria-invalid`, `role="alert"` y foco en el primer campo con problema.

### Reprogramar cita

- Se abre desde el detalle de una cita `PENDIENTE` o `CONFIRMADA` (diálogo apilado sobre el drawer/sheet). Muestra la cita actual, fecha mínima hoy Lima, chips de horas reales con el servicio y barbero de la cita y el mismo manejo de `CRUCE_AUN_NO_LLEGA` / `CRUCE_NO_PERMITIDO` y `forzarCruce`. Al reprogramar con éxito actualiza el detalle y la agenda; si la cita se movió a otro día, cambia la fecha de la agenda y cierra el detalle. Un 409 de estado (cita ya en atención o cerrada) muestra el mensaje y recarga la agenda/detalle.

## `/admin/clientes` — clientes reales

- Mobile-first: buscador (nombre o teléfono) con debounce de 280 ms, botón **Nuevo cliente** y lista de tarjetas (inicial, nombre, teléfono formateado `+51 9XX XXX XXX`, chips de bloqueado / no-shows / cantidad de citas). En escritorio ≥1280 px la lista va en 2 columnas.
- **Nueva ficha:** `<dialog>` centrado con nombre y celular; valida en cliente y muestra 400/409 del backend inline sin cerrar; si el teléfono ya existe ofrece buscarlo en la lista. Al crear recarga la lista y abre la ficha.
- **Ficha (bottom sheet en móvil / drawer en escritorio):** identidad y contacto (`tel:` + WhatsApp), chips de estado, citas y no-shows, último no-show y fecha de bloqueo; **nombre y notas editables** con “Guardar cambios” (deshabilitado si no hay cambios; `PUT /api/admin/clientes/{id}`), mensaje de éxito inline y toast; **Tarjeta de fidelidad** (saldo, grilla, premio, badge Premio listo/pausa, código, canjear, ajustar sellos, registrar visita, ver tarjeta, copiar link, WhatsApp, vincular celular con QR, rotar acceso e **historial de sellos con “Registrado por: Nombre (ROL)” y fecha/hora**, “Sistema (migración)” para backfill); **historial de citas** más recientes primero (fecha, hora, servicio, barbero, precio y chip de estado); **Bloquear / Desbloquear** con confirmación (el cliente bloqueado queda marcado en la lista y no se puede seleccionar al crear citas).
- Deep link `/admin/clientes?cliente=ID` (desde las filas de `/admin/fidelidad`): abre la ficha automáticamente y limpia el query param al cerrar.
- Estados de carga, error con reintento y vacío (“Aún no hay clientes” / “Sin resultados” con “Ver todos los clientes”).

## `/barbero/agenda` — agenda real del barbero

- Reemplaza las citas mock por `GET /api/barbero/agenda?fecha=YYYY-MM-DD` (el backend toma el `barbero_id` de la sesión; la UI nunca envía un `barberoId`). Default: hoy en `America/Lima`.
- Mantiene el diseño oscuro y el **responsive** de la Tajada 3: <768 px una columna (contenedor 31 rem), ≥768 px saludo/navegación + resumen en fila y timeline en 2 columnas, ≥1200 px lateral sticky + agenda en 2 columnas a la derecha. Sin cambios de estructura que rompan 390/768/1440.
- **Navegación de fecha** dentro de la columna de saludo: flechas anterior/siguiente, fecha corta con chip “Hoy”, tira de 7 días en chips oscuros (activo lima) y “Volver a hoy”.
- Cabecera con marca, acceso **Escanear** (`/barbero/escanear`) y **Salir** (cerrar sesión); CTA “Escanear tarjeta · Registrar visita” sobre el resumen; “Hola, {nombre real}” desde la sesión; resumen real (citas, completadas, próxima cita con hora local o “Sin más citas por atender”, barra de progreso); banner “En atención ahora” si hay una cita `EN_ATENCION`.
- Timeline de tarjetas con estados reales: hora, duración/rango, chip con ícono/texto, cliente, servicio, precio, nota naranja de “Aún no llega (hh:mm)” y “Próxima/Tu siguiente cliente” para la siguiente cita confirmada/por confirmar cuya hora no pasó.
- **Acciones sobre sus propias citas:** `PENDIENTE` → **Confirmar** (nuevo: el barbero confirma su reserva pública pendiente sin esperar al dueño; botón ≥44 px con estado de carga/disabled, toast de éxito/error y refresco); `CONFIRMADA` → **Atender**, **Aún no llega / Actualizar aviso**, **No asistió** (con diálogo de confirmación); `EN_ATENCION` → **Finalizar** (abre el modal de reseña con QR si el negocio tiene `urlResena`; si no, toast); cerradas sin acciones. Botones ≥44 px, se deshabilitan mientras procesa, toast de éxito/error y actualización de la tarjeta con la respuesta (recarga en error). Sin links al panel del dueño ni “Nueva cita”.
- Estados de carga, error con “Reintentar” y vacío (“No tienes citas para este día” + “Volver a hoy” si no es hoy).

## Estado y servicios Angular

- `src/app/core/admin-auth.service.ts`: sesión real del equipo (cookie + CSRF).
- `src/app/core/catalogo-admin.service.ts`: servicios y barberos reales (`/api/admin/servicios`, `/api/admin/barberos`) + `mensajeErrorApi()`.
- `src/app/core/horarios-admin.service.ts`: configuración, horarios y bloqueos reales.
- `src/app/core/citas-admin.service.ts` (`CitasAdminService`, root): signals de la agenda del dueño (`agenda`, `cargando`, `error`) y métodos `cargarAgenda(fecha, barberoId?)`, `disponibilidad(fecha, servicioId, barberoId)`, `crearCita`, `reprogramarCita`, `accionCita`, `actualizarCitaLocal`. Incluye tipos `CitaAdmin`, `AgendaAdminRespuesta`, `DisponibilidadRespuesta`, `ConflictoCruce` y `comoConflictoCruce(error)` para reconocer el 409 `CRUCE_*`. Reintenta una vez si venció el CSRF.
- `src/app/core/agenda-barbero.service.ts` (`AgendaBarberoService`, root): `cargarAgenda(fecha)` (`/api/barbero/agenda`) y `accion(citaId, 'aviso-no-llega' | 'atender' | 'finalizar' | 'no-asistio')`.
- `src/app/core/clientes-admin.service.ts` (`ClientesAdminService`, root): signals `clientes`, `buscando`, `error`; métodos `buscar`, `crear`, `detalle`, `actualizar`, `bloquear`, `desbloquear`, `actualizarClienteLocal`; ignora respuestas viejas si se encadenan búsquedas.
- `src/app/core/publico-api.service.ts` (`PublicoApiService`, root): cliente HTTP de `/api/publico/**` (`catalogo`, `disponibilidad`, `crearReserva`, `obtenerCita`, `disponibilidadGestion`, `reprogramar`, `cancelar`, `urlCalendario`, `obtenerTarjeta`, `quieroMiTarjeta`) + tipos (`CatalogoPublico` con `fidelidad`, `NegocioPublico`, `ServicioPublico`, `BarberoPublico`, `CitaPublicaCreada` con `tarjetaToken?`, `CitaPublicaDetalle`, `TarjetaPublica`, `QuieroMiTarjetaRespuesta`) y helpers de error (`mensajeErrorPublico`, `codigoErrorPublico`, `estadoHttpError`) que priorizan el `mensaje` del backend. No registra tokens en consola.
- `src/app/core/fidelidad-admin.service.ts`: configuración y listas de fidelidad, historial, visitas, ajustes, canje, rotación, búsqueda de tarjeta admin y negocio actual.
- `src/app/core/barbero-fidelidad.service.ts`: búsqueda acotada de tarjeta, servicios propios y registro de visita del barbero.
- `src/app/core/tarjeta-util.ts`: token recordado por slug en `localStorage` (`barberia.tarjeta.{slug}`), extracción del token desde QR, URLs de tarjeta, `nuevaClaveIdempotencia` y `paletaMarca` con contraste AA.
- `src/app/core/escaner-qr.ts`: escáner QR con `@zxing/browser` y mensajes de error de cámara; `src/app/shared/tarjeta-fidelidad.ts` es ahora presentacional (sin `BarberiaStore`).
- `src/app/core/publico-util.ts`: helpers puros para la UI pública (partir marca/dirección, resumen y filas de horario semanal, icono por nombre de servicio, tono de barbero, etiqueta accesible de día, `wa.me`, Google Maps, usuario de Instagram, precio mínimo).
- `src/app/core/tiempo-lima.ts`: helpers de fecha/hora con zona `America/Lima` (`fechaEnLima`, `horaEnLima`, `ahoraLocalLima`, `horaDeLocal`, `fechaDeLocal`, `minutosDeHora`) usando `Intl.DateTimeFormat`; nunca `toISOString().slice(0,10)` para “hoy”.
- `src/app/core/agenda-util.ts`: `tiraDeSieteDias`, `resumirCitas`, `calcularCarriles` (carriles para solapes), `formatearTelefono`, `telefonoDigitos`, `normalizarCelularPeru`.
- `src/app/core/estados-cita.ts`: etiquetas, íconos, chips, acción rápida y mensajes de éxito por estado/acción (compartidos entre dueño y barbero).
- `src/app/core/formatos.ts`, `modelos.ts`, `mock-data.ts`, `barberia.service.ts`: helpers y estado mock **legado**; `BarberiaStore` quedó sin uso en las pantallas reales tras la TV real (que ya consume `PublicoApiService.obtenerTv`) y se quitó “Reiniciar demo TV” del panel. `mock-data.ts` solo conserva `NEGOCIO` para el encabezado de Servicios. La landing, el wizard, la gestión, la tarjeta, la TV y el panel no usan `BarberiaStore`.
- Pantallas: `pages/landing/` (catálogo real), `pages/reserva/` (wizard real), `pages/gestion-cita/` (gestión por token), `pages/quiero-tarjeta/` (Quiero mi tarjeta), `pages/tarjeta/` (Mi tarjeta real), `admin/agenda/`, `admin/clientes/` (con tarjeta de fidelidad e historial de actor), `admin/fidelidad/` (config + preview + listas), `admin/escanear/` (escáner dueño + cliente nuevo exprés), `barbero/agenda/`, `barbero/escanear/` (escáner acotado), `admin/servicios/`, `admin/horarios/` (+ `EditorSemanal`).
- `src/app/shared/icono.ts`: set SVG propio; se agregaron `buscar` y `candado`.
- `src/styles.css`: se agregaron estilos globales reutilizables: `.estado-chip*`, `.hora-chip*`, `.alerta-caja*`, `.cargando-spinner` y el shell `.modal-cita*` (pantalla completa en móvil / diálogo centrado en escritorio).

## Bloque de cierre de demo (TV real, reseña QR y confirmación del barbero)

### A. Confirmación de citas por el barbero (`/barbero/agenda`)
- `AccionCitaBarbero` suma `'confirmar'`; `AgendaBarberoService.accion` llama `POST /api/barbero/citas/{id}/confirmar` (reintenta CSRF una vez y no envía `barberoId`).
- En la tarjeta `PENDIENTE` se muestra el texto “Reserva pública pendiente · podés confirmarla para asegurar tu horario” y un botón **Confirmar** (≥44 px, `aria-label` con cliente y hora, deshabilitado mientras procesa, texto “Procesando…”).
- Al confirmar: toast “Cita de {cliente} confirmada.”, la tarjeta pasa a `Confirmada` con acciones Atender/Aún no llega/No asistió, se actualiza la próxima cita/resumen y ante error se muestra toast y se recarga la agenda. Se quitó el viejo texto “Pendiente de confirmación del negocio”. El dueño conserva Confirmar en su agenda.

### B. Pantalla TV real (`/tv/:token` y `/tv`)
- `/tv/:token` (`pages/tv/` reescrito, sin `BarberiaStore`/`mock-data`): lee el token de la ruta, consulta `GET /api/publico/tv/{token}` (vía `PublicoApiService.obtenerTv(token)`) inmediatamente y cada **10 s** con `setTimeout` recursivo (sin requests solapados; limpia el timer en destroy; reinicia si cambia el parámetro).
- Estados: carga inicial “Conectando con la pantalla…”; 404 (token inválido, pantalla inactiva o enlace rotado) → “Pantalla no vinculada o enlace vencido” sin agenda (sigue sondeando por si se reactiva); error de red tras cargar → mantiene la última agenda y muestra “Reconectando…” (cabecera/pie) sin borrar datos; error antes de la primera carga → pantalla “Reconectando…” con reintento automático cada 10 s; la TV se recupera sola al volver la red o reactivar la pantalla.
- `/tv` sin token: página simple “Pantalla no vinculada” con “Pedile al dueño el enlace de TV desde el panel: Pantalla TV → Generar enlace de TV”; no llama a la API ni usa mocks.
- Marco de marca full-screen (1920×1080 y 1440×900 sin scroll; 390 apilada sin scroll horizontal): cabecera con logo (`logoUrl`) o monograma + nombre del negocio, chip “Agenda de hoy · Solo lectura”, fecha larga y reloj de Lima; cada barbero activo (`barberos`) con monograma, nombre, cantidad de citas y badge “En atención”; tarjetas con rango horario (`inicio–fin`), cliente corto, servicio y estado; `EN_ATENCION` se ordena primero dentro de cada barbero y destaca con tarjeta en color de marca (`colorMarca` con texto de alto contraste calculado) y badge “EN ATENCIÓN”; las `CONFIRMADA` se muestran como “Próxima”. Nunca se pintan teléfonos ni IDs de cliente (el backend no los manda).
- **Layout Opción A (actualizado 21/12/2026):** con `youtube != null` el video es protagonista a la izquierda (`minmax(0, 1fr)`, ~66–67 % del ancho útil, marco 16:9 centrado verticalmente con borde/glow de marca, iframe nativo de YouTube con controles oficiales dentro y pie con la etiqueta del video) y la agenda es un **riel lateral compacto** a la derecha (`clamp(19rem, 31vw, 38rem)`, ~32–33 %): encabezado “Agenda de hoy” + total de citas y un bloque vertical por barbero activo (cabecera compacta + tarjetas sin la línea “Barbero:” porque ya está agrupada; todos los bloques presentes aunque digan “Sin citas próximas”). Si hay muchas citas, el riel tiene scroll interno discreto (scrollbar fina) y la página nunca scrollea. **Sin YouTube** (`youtube == null`) la agenda ocupa todo el ancho con las columnas por barbero de siempre (tarjetas con “Barbero: X”). En anchos ≤1100 px el layout se apila: video arriba (16:9 con alto acotado) y agenda debajo.
- Sin citas: sin YouTube se mantiene `.tv-vacio-total` a todo el ancho con logo/monograma, nombre, “No hay citas para hoy”, **QR real grande** a `origin/b/{slug}/reservar` y link visible; con YouTube el video sigue protagonista y el riel muestra `.tv-vacio-riel` (logo/monograma, nombre, “No hay citas para hoy”, texto y **QR real pequeño** + “Escaneá para reservar”). El pie siempre lleva “Reservá tu cita en {host}/b/{slug}/reservar” + QR real compacto (mismo destino) + estado “En vivo · Solo lectura” o “Reconectando…”.
- **YouTube con iframe embebido nativo (actualizado 21/12/2026)** si `youtube != null`: la TV muestra un `<iframe>` nativo (sin IFrame Player API, sin `iframe_api`, sin `YT.Player` ni botones propios) construido por `urlEmbedTv(tipo, id)` en `core/youtube-util.ts`:
  * Base `https://www.youtube-nocookie.com/embed/`; video: `/{id}?autoplay=1&mute=1&controls=1&playsinline=1&rel=0&loop=1&playlist={id}`; playlist: `/videoseries?list={id}&autoplay=1&mute=1&controls=1&playsinline=1&rel=0`.
  * `controls=1` muestra la barra nativa de YouTube (play/pausa, volumen, pantalla completa y anterior/siguiente en playlists); el autoplay es silenciado (`autoplay=1&mute=1`) y el sonido se activa desde el control de volumen de YouTube.
  * Atributos del iframe: `title` (“Reproductor de YouTube — video|playlist”), `allow="autoplay; encrypted-media; picture-in-picture"`, `allowfullscreen`, `referrerpolicy="strict-origin-when-cross-origin"`; `youtube-util.ts` valida `tipo`/`id` (`[A-Za-z0-9_-]{1,64}`) antes de construir la URL y la TV la marca como `SafeResourceUrl` (`DomSanitizer.bypassSecurityTrustResourceUrl`).
  * **Interactivo:** el iframe llena el marco 16:9 (`.tv-yt-iframe`, `position:absolute; inset:0; width/height:100%`) con `pointer-events: auto` y sin overlay ni elemento que lo tape, así que los controles nativos se usan con mouse, táctil o teclado (el iframe mantiene su foco natural, sin `tabindex="-1"` ni `aria-hidden`). Debajo del marco queda solo el pie con la etiqueta `YouTube · Video|Playlist` y la leyenda “Controles nativos en el reproductor”.
  * **Polling sin recrear:** `tv.ts` guarda `ytTipo`/`ytId` y calcula `iframeSrc` (computed). Si el poll (10 s) trae los mismos `tipo`/`id`, el computed no cambia y el iframe no se recarga ni se recrea. Si cambian, se actualiza `[src]` (nuevo video/playlist); si `youtube` pasa a `null`, llega 404 o se sale de la ruta, `@if (iframeSrc())` quita el iframe y el layout pasa a agenda a todo el ancho. Se eliminó `core/youtube-iframe.ts` y con él la carga del script de la IFrame API.
  * **Errores:** no hay overlay ni botón “Reintentar” propios; si un video/playlist no existe, es privado o no permite embed, YouTube muestra su propio mensaje dentro del iframe y la agenda/riel sigue visible y operable. Si falla la red, el iframe queda vacío/negro sin afectar la agenda ni el polling.
- Al cambiar `activa=false`, `youtube` o rotar el enlace, el próximo poll (≤10 s) refleja el cambio: pantalla no vinculada, nuevo video/playlist en el iframe o agenda a todo el ancho; el enlace rotado viejo responde 404.
- **Límites YouTube:** la reproducción depende de la red del local y de la política del navegador (autoplay silenciado, anuncios, restricciones regionales, videos/playlists no embebibles o privadas: en ese caso se ve el mensaje propio de YouTube dentro del iframe, sin romper la agenda). **Gotcha del host:** YouTube marca muchos videos musicales como `UNPLAYABLE` cuando el `Referer`/`Origin` es `http://127.0.0.1:...` o una IP literal (p. ej. `192.168.x.x`), aunque el video sí permita embed; con `http://localhost:4200` o un dominio real (HTTPS en producción) reproducen normal. Para la demo, abrir el panel y la TV desde `http://localhost:4200`, no desde `127.0.0.1`; para una TV en otro dispositivo usar el dominio desplegado, no la IP de la LAN. El enlace `/tv/{token}` es el mismo: solo cambia el host.
- **Versión anterior archivada:** la TV Opción A con IFrame Player API y controles propios (Play/Pausa, Anterior/Siguiente, Sonido, overlay de error con Reintentar) quedó respaldada byte a byte en `barberia/archivo/tv-controles-propios-2026-12-21/` (y su ZIP `barberia/archivo/tv-controles-propios-2026-12-21.zip`), con un `README.md` de restauración paso a paso. No se usa en la app actual.

### C. Panel `/admin/pantallas`
- Nueva ruta hija `admin/pantallas` (guard `adminAuthGuard`, título “Pantalla TV · Panel”) y entrada **Pantalla TV** en sidebar y topbar móvil (`/admin/pantallas`, reemplaza el link mock a `/tv`); se quitó el botón “Reiniciar TV” del sidebar y del topbar.
- `core/pantalla-admin.service.ts`: `obtener()`, `actualizar(payload)`, `generarEnlace()` (`/api/admin/pantalla`, `/enlace`), reintenta una vez si venció el CSRF y calcula la URL absoluta con `location.origin`.
- Formulario: nombre de pantalla (opcional, 1–80), interruptor “Pantalla activa” (`role="switch"`), URL de YouTube (input con ayuda de formatos; `aria-invalid`, error del backend visible), botón Guardar con estado/feedback y toast; vista previa del embed guardado con iframe `youtube-nocookie` (`rel=0&mute=1`) + link “Abrir en YouTube”, o estado “Sin video configurado”.
- Enlace de TV: si `tieneEnlace=false` → **Generar enlace de TV**; si `true` → **Rotar enlace** con `<dialog>` de confirmación (el anterior deja de funcionar). Al generar/rotar muestra el panel lima con la URL completa (`http://host/tv/{token}`), **Copiar enlace** (con estado “Enlace copiado” o error), **Abrir TV** (`target="_blank" rel="noopener"`) y aviso de que se muestra una sola vez por seguridad. Tras recargar: “Enlace activo (no se muestra por seguridad)” y nunca aparece el token ni el hash en el DOM. Mobile-first (sin scroll horizontal a 390) y con foco inicial en el botón de confirmar del diálogo.

### D. Reseña post-atención (config + modal)
- `/admin/fidelidad`: sección **Reseña post-atención** con input “URL de reseña” (Google Maps u otra http/https, máx. 500), vista previa de QR real si la URL es válida, **Guardar reseña** y **Quitar**, mensajes de error/éxito y aclaración de que es manual (el envío automático por WhatsApp es fase 2). Consume `GET/PUT /api/admin/negocio/resena` (en `FidelidadAdminService`), con validación cliente y del backend y persistencia al recargar.
- `shared/resena-dialog.ts` (reutilizado por `/admin/agenda` y `/barbero/agenda`): `<dialog>` nativo con panel, título “Atención finalizada — pedile una reseña a {cliente}”, QR real (`app-qr` 560 px) de `urlResena`, link visible/abrible, **Copiar link**, **Cerrar**, `role="status"`/`role="alert"` y foco inicial en Cerrar; Escape/backdrop cierran y el foco vuelve solo.
- **Al Finalizar** (dueño: acción rápida de la lista, botón Finalizar del banner o detalle; barbero: botón Finalizar de su tarjeta) se consulta el link (dueño `GET /api/admin/negocio/resena`; barbero `GET /api/barbero/negocio/resena`): si hay URL se abre el modal y **no se duplica el toast** de finalizar; si no hay URL o falla la consulta se mantiene el toast “Cita de X finalizada.”. En el dueño, si venía del detalle, este se cierra antes de abrir el modal. No se toca el diálogo de “No asistió” ni se abre el modal en otras acciones.
- La reseña es solo UI: no modifica la cita, ni sellos, ni auditoría (el backend ya auditó `cita.finalizar` y `sello.otorgar_cita`). No se muestra tras “Registrar visita (+1)” en escáner (opcional no implementado).

### Archivos nuevos/actualizados del bloque
- `core/youtube-util.ts` (validación de id, URLs de embed TV/panel y URL pública), `core/pantalla-admin.service.ts`, `shared/resena-dialog.ts`.
- `pages/tv/tv.{ts,html,css}` reescritos (sin `BarberiaStore`/`mock-data`), `admin/pantallas/pantallas.{ts,html,css}`.
- `admin/admin-layout.{ts,html}`: nav “Pantalla TV” → `/admin/pantallas`, sin botón Reiniciar TV; `app.routes.ts`: `/tv/:token`, `/admin/pantallas`; `admin/agenda/agenda.ts|cita-detalle.ts|agenda.html` y `barbero/agenda/barbero-agenda.ts|html`: confirmación, modal de reseña y textos.
- `admin/fidelidad/fidelidad.{ts,html}` + `core/fidelidad-admin.service.ts`: sección de reseña (`obtenerResena`/`actualizarResena`, `NegocioAdmin.urlResena`); `core/agenda-barbero.service.ts`: `AccionCitaBarbero` con `'confirmar'` + `obtenerResena()`; `core/publico-api.service.ts`: `obtenerTv(token)` y tipos `TvPublica`/`TvCita`/`TvYoutube`/`TvNegocio`/`TvBarbero`.

### Verificación del bloque (20/12/2026)

| Qué | Resultado |
|---|---|
| `npm run build` (Node portable 22.24.0) | OK sin warnings; bundle inicial 376.99 kB crudos / 93.58 kB gzip; chunks lazy `tv` 30.25 kB, `pantallas` 23.12 kB, `fidelidad` 31.70 kB, `barbero-agenda` 35.03 kB, `agenda` 110.11 kB |
| Backend | `.\mvnw.cmd test` → **198 pruebas, 0 fallas**; `.\mvnw.cmd -q -DskipTests package` OK; V7 aplicada sobre dev conservando 7 clientes (mismos tokens), 8 citas, 1 auditoría y 2 eventos; luego seed limpio restaurado |
| `/admin/pantallas` (1440 y 390) | Default “TV local”/activa; guardar video `https://youtu.be/dQw4w9WgXcQ` → canónico + preview `youtube-nocookie`; URL inválida (Vimeo) → 400 visible sin cambiar lo guardado; enlace generado de 43 chars mostrado una vez, `Abrir TV` correcto, copiar verificado con gesto de usuario; recarga muestra “Enlace activo” sin token/hash; playlist de `music.youtube.com` canonicalizada y preview a `videoseries`; limpiar URL oculta preview; rotar con confirmación invalida el anterior (público 404); 390 sin scroll horizontal |
| TV real 1920×1080 / 1440×900 | Sin scroll horizontal ni vertical (`sw=iw`, `sh=ih`), agenda y video laterales sin solaparse; 3 columnas Leo/Dani/Santi con 6 citas de hoy solo `CONFIRMADA`/`EN_ATENCION` (excluye completadas y pendientes); nombres cortos sin teléfonos; `EN ATENCIÓN` destacado en color de marca y badge; QR del pie decodificado con ZXing → `http://127.0.0.1:4200/b/brooklyn/reservar`; iframe video con `youtube-nocookie.com/embed/dQw4w9WgXcQ?...&controls=0...`, `allow` y `referrerpolicy` correctos; en el entorno el reproductor mostró “Este video no está disponible” (red/región) pero la agenda siguió visible; playlist → `videoseries?list=...`; sin video → iframe ausente y agenda a todo el ancho (`1836/1836 px`) |
| Polling / YouTube / sonido | Tras 11 s de poll el mismo nodo iframe (`sameIframe=true`), 0 recargas del iframe y +1 request a `/api/publico/tv/`; botón “Activar sonido” cambia a `mute=0` y vuelve a `mute=1` con `aria-pressed`; cambio de video/playlist/limpiar se refleja en el siguiente poll sin recargar la página |
| En vivo / estados TV | “Atender” en admin sobre Sofía L. actualizó la TV abierta (sin reload, `marker` vivo) a tarjeta `EN ATENCIÓN`; finalizar Mario S. desde el banner móvil la quitó de la TV en 9.1 s (≤10 s); tras finalizar Sofía quedaron 3 citas `CONFIRMADA`; bloqueo de red CDP → conserva agenda e iframe y muestra “Reconectando…” y se recupera al desbloquear; `activa=false` → “Pantalla no vinculada o enlace vencido” sin datos y al reactivar vuelve; rotar enlace → la TV con el token viejo muestra no vinculada y el nuevo token carga la agenda; `/tv` sin token y `/tv/token-invalido` no llaman a la API y muestran la página simple; 390 sin scroll horizontal y tarjetas legibles |
| Estado vacío | Forzando 0 citas visibles hoy: marca + “No hay citas para hoy” + QR grande decodificado → `.../b/brooklyn/reservar` + link; con YouTube activo sigue lateral; 1920×1080 y 1440×900 sin scroll, sin teléfonos |
| Flujo demo completo (390) | Reserva pública con celular nuevo `987654321` (Valeria Prueba): Corte clásico → Leo → lunes 21 15:00 → datos/consentimiento → 201 “Reserva recibida” con retención, link de gestión y `tarjetaToken`; Leo en `/barbero/agenda` ve la tarjeta `POR CONFIRMAR` con botón **Confirmar** (alto 44 px), confirma sin ser dueño → toast “Cita de Valeria Prueba confirmada.” + botón Atender; Atender → EN ATENCIÓN; Finalizar → modal con título “Atención finalizada — pedile una reseña a Valeria Prueba”, QR real decodificado con ZXing = `https://maps.app.goo.gl/BrooklynDemo7x`, link visible, **Copiar link** (con gesto real muestra “Link de reseña copiado”), Cerrar; sin toast duplicado de finalizar; la tarjeta queda COMPLETADA; en admin la ficha de Valeria muestra `1 / 10` sellos, “Sello por cita” y “Registrado por: Leo (BARBERO) leo@brooklyn.pe” |
| Reseña | `/admin/fidelidad`: preview QR decodificado = URL guardada; guardar/recargar persiste; `javascript:alert(1)` rechazado con error inline sin pisar la guardada; Quitar → `urlResena: null`, sin QR y aviso “Sin URL configurada”; finalizar sin URL (admin banner, Sofía L.) muestra solo toast y ningún modal; finalizar desde detalle admin (Esteban R.) cierra el detalle y abre el modal con QR decodificado correcto; modal 1440 centrado (544 px) y 390 dentro del viewport (360 px, bottom 769/844) sin scroll horizontal; Escape/backdrop/foco nativo |
| Confirmación barbero (UI) | Texto “Reserva pública pendiente · podés confirmarla…” y botón Confirmar con `aria-label` “Confirmar la cita pendiente de Valeria Prueba a las 15:00”; sin el texto viejo “Pendiente de confirmación del negocio”; error/recarga y estado deshabilitado implementados |
| Scroll horizontal (390 / 1440) | `scrollWidth <= innerWidth` en `/admin/agenda`, `/admin/clientes`, `/admin/fidelidad`, `/admin/escanear`, `/admin/pantallas`, `/barbero/agenda`, `/barbero/escanear`, `/b/brooklyn`, `/b/brooklyn/tarjeta` (formulario) y `/b/brooklyn/tarjeta/{token}` (tarjeta real de Valeria), en 390 y 1440; TV 390 sin scroll horizontal; guard barbero `/admin/pantallas` → `/barbero/agenda` |
| Estado final | V7 aplicada; base dev restaurada al seed demo limpio: 7 clientes con token/código únicos, 8 citas de hoy (2 COMPLETADA, 5 CONFIRMADA, 1 EN_ATENCION, 1 con aviso), 0 auditorías, 0 bloqueos, 1 tarjeta_fidelidad por defecto, 2 SELLO_CITA de sistema, 0 filas `pantalla`, `negocio.url_resena = NULL`, `agenda_publica_activa = 1`; servidores 8080/4200 detenidos y puertos libres |

### Actualización 21/12/2026 — TV con iframe nativo de YouTube (sin botones propios)

**Qué cambió**
- La TV volvió a un **iframe embebido nativo de YouTube** (`youtube-nocookie`, `controls=1`, `autoplay=1&mute=1`, `playsinline=1`, `rel=0`; video con `loop=1&playlist={id}`; playlist con `videoseries?list={id}`), interactivo (`pointer-events: auto`, sin overlays que lo tapen), con `referrerpolicy="strict-origin-when-cross-origin"`, `allow="autoplay; encrypted-media; picture-in-picture"` y `allowfullscreen`. Se mantiene el **layout Opción A** ya aprobado (video ~⅔ a la izquierda + riel de agenda a la derecha; sin YouTube, agenda a todo el ancho; ≤1100 px apilado), los estados vacíos, `EN_ATENCION` priorizado/destacado, el polling de 10 s y los fallbacks de no vinculada/404/reconectando. El iframe conserva su `src` mientras no cambien `tipo`/`id` y se quita al quedarse sin YouTube, recibir 404 o salir de la ruta.
- Se eliminaron `core/youtube-iframe.ts` (IFrame Player API, `YT.Player`, `onYouTubeIframeAPIReady`), los botones propios (Play/Pausa, Anterior/Siguiente, Activar sonido/Silenciar), el overlay de error con “Reintentar”, el spinner de video y los estilos asociados en `tv.css`; en `shared/icono.ts` se quitaron los íconos `pausa`, `sonido` y `silencio` (solo los usaba la TV; `play` queda).
- `core/youtube-util.ts` vuelve a exponer `urlEmbedTv(tipo, id)` (embed nativo con `controls=1`); mantiene `urlEmbedPanel` (vista previa del panel) y `urlPublicaYoutube`, con la validación `[A-Za-z0-9_-]{1,64}`.
- `pages/tv/tv.ts` quedó simplificado: `ytTipo`/`ytId`, `iframeSrc` (computed con `DomSanitizer.bypassSecurityTrustResourceUrl`), `esPlaylist` y `tituloIframe`; sin estado de player, controles, errores ni timers de video. `tv.html`: iframe nativo dentro de `.tv-video-marco` (16:9) y pie con etiqueta + leyenda “Controles nativos en el reproductor”. `tv.css`: sin overlays/controles/errores; `.tv-yt-iframe` absoluto llenando el marco con `pointer-events: auto`.
- `frontend/angular.json`: `anyComponentStyle` quedó en **20 kB / 28 kB** (aviso/error). El presupuesto original 14/28 kB no alcanza porque `tv.css` compilado pesa **18.35 kB** (antes ~20.5 kB con botones), así que se subió solo el aviso al mínimo redondeado y se restauró el error original de 28 kB.
- **Versión con botones archivada:** copia exacta de la TV Opción A + IFrame Player API + controles propios (`tv.ts/html/css`, `youtube-iframe.ts`, `youtube-util.ts`, `icono.ts`, `angular.json`, `README.md` de restauración y `SHA256SUMS.txt`) en `barberia/archivo/tv-controles-propios-2026-12-21/` y `barberia/archivo/tv-controles-propios-2026-12-21.zip`. No se tocaron backend, dependencias npm ni la base de datos.

**Verificación (21/12/2026, Node 22.24.0, Chrome real)**

| Qué | Resultado |
|---|---|
| `npm run build` | OK sin warnings ni errores; bundle inicial 376.99 kB crudos / 93.56 kB gzip; chunk lazy `tv` 37.05 kB (7.95 kB estimado) |
| Referencias eliminadas | grep en `frontend/src`: sin `youtube-iframe`, `YT.Player`, `onYouTubeIframeAPIReady`, `iframe_api`, botones/estados propios (`tv-controles`, `tv-btn-control`, overlays, `anuncioVideo`, etc.); `core/youtube-iframe.ts` eliminado; `pausa`/`sonido`/`silencio` ya no están en `icono.ts` |
| Embed nativo en `http://localhost` | Página temporal fuera del repo con las URLs de `urlEmbedTv`: playlist del dueño (`RDEMZYwlUwlvmWRDhd-y80gzig`) y video `aYYXU0EAksU` cargaron en `youtube-nocookie.com/embed/...` con `controls=1`; árbol ARIA con controles nativos (Play/Pausa, activar sonido, anterior/siguiente, pantalla completa, slider de búsqueda); clic real en Play del iframe reprodujo el video (0:11/3:03); `getComputedStyle(iframe).pointerEvents === 'auto'`, `elementFromPoint` en el centro devuelve el iframe (nada lo tapa), marco 16:9 (1.778) |
| Layout/estados (código y build) | `tv.html` conserva `.tv-layout--con-video`, `.tv-riel`, `.tv-vacio-riel`, `.tv-vacio-total`, `EN ATENCION` y estados de no vinculada/reconectando; `tv.css` conserva Opción A, riel con scroll interno, responsive ≤1100 px, sin scroll de página y sin overlays sobre el iframe; template compila en build AOT |
| App en `http://localhost:4200/tv` | El dev server recompuso solo (chunk con `tv-yt-iframe` y sin código viejo); `/tv` renderiza “Pantalla no vinculada” sin errores; pestaña de prueba cerrada |
| Respaldo | Carpeta y ZIP con 7 archivos + README + `SHA256SUMS.txt`; hashes SHA-256 de las copias idénticos a los originales tomados antes de editar; ZIP extraído y verificado |
| Alcance | Sin cambios en backend, dependencias npm, DB ni fila `pantalla`; sin git init/commits; servidores 8080/4200 siguen corriendo (mismos PIDs) |

### Histórico — Actualización 21/12/2026 — Pantalla TV Opción A + controles propios de YouTube (IFrame Player API) — versión archivada

> **Versión archivada (no activa).** Esta implementación fue reemplazada por la TV con iframe nativo descrita arriba; está preservada en `barberia/archivo/tv-controles-propios-2026-12-21/` (copia exacta + instrucciones de restauración en su `README.md`). Se conserva este registro como historial de verificación.

**Qué cambió**
- `pages/tv/tv.{ts,html,css}`: layout Opción A (video protagonista a la izquierda ~66–67 % del ancho útil + riel de agenda a la derecha ~32–33 % con `clamp(19rem, 31vw, 38rem)`; sin YouTube, agenda a todo el ancho en columnas como antes; ≤1100 px apilado). El riel agrupa por barbero en una sola columna con scroll interno discreto si hay muchas citas; `EN_ATENCION` se ordena primero dentro de cada barbero (también en las columnas sin video) y se destaca; sin teléfonos. Estados vacíos: `.tv-vacio-total` (sin YouTube, QR grande) y `.tv-vacio-riel` (con YouTube, QR pequeño en el riel).
- Reproductor con **IFrame Player API**: `core/youtube-iframe.ts` (nuevo) carga una sola vez el script oficial y expone tipos mínimos de `YT.Player`; `core/youtube-util.ts` queda para validación de tipo/id, vista previa del panel y URL pública (se quitó el `iframe` manual de la TV y `urlEmbedTv`). Controles propios Pausar/Reproducir, Anterior/Siguiente (solo playlist), Activar sonido/Silenciar (`aria-pressed`), contador `Playlist · n/total`, `aria-label`/ícono/estado (`data-estado` en el botón de Play/Pausa y `data-estado-video` en el aside), anuncios `role="status"`, foco visible y targets de 44 px. Íconos nuevos en `shared/icono.ts`: `pausa`, `sonido`, `silencio`.
- Player estable: no se recrea ni reinicia con el poll si `tipo/id` no cambian; si cambian se usa `loadVideoById`/`loadPlaylist` sobre el mismo iframe (con reintento a los 2 s si el widget ignora la primera carga de playlist cuando el player nació como video en loop). Al quitar YouTube, recibir 404 o salir de la ruta se destruye (`player.destroy()` + limpieza de listeners/timers). Fallback “Video de YouTube no disponible” con **Reintentar** y watchdog de 9 s; la agenda sigue visible.
- `angular.json`: presupuesto `anyComponentStyle` ajustado de 14 kB/28 kB a 24 kB/40 kB (aviso/error) porque `tv.css` pasó a ~20.5 kB compilado; sin dependencias npm nuevas.

**Verificación (21/12/2026, Chrome real con `http://localhost:4200`, Node 22.24.0)**

| Qué | Resultado |
|---|---|
| `npm run build` | OK sin warnings; bundle inicial 377.65 kB crudos / 93.73 kB gzip; chunk lazy `tv` 53.11 kB (11.42 kB estimado) |
| Layout Opción A 1920×1080 | `sw=iw=1920`, `sh=ih=1080`; layout 1836 px → video 1220 px (66.4 %) / riel 595 px (32.4 %); marco 16:9 1192×671; 3 barberos y 6 citas visibles sin scroll en el riel (`clientH=scrollH=806`); `EN ATENCIÓN` (Esteban R., Dani) primera tarjeta y destacada; sin teléfonos; pie con QR a `http://localhost:4200/b/brooklyn/reservar` (config verificada con decodificación ZXing) |
| Layout Opción A 1440×900 | `sw=iw=1440`, `sh=ih=900`; layout 1377 px → video 913 px (66.3 %) / riel 446 px (32.4 %); marco 889×500; 3 bloques y 6 citas 100 % visibles (`clientH=scrollH=662`); sin solapamientos |
| Lista larga (15 citas / 3 barberos) | 1440×900 y 1920×1080 sin scroll de página; riel con scroll interno (`662/1333` y `806/1582`); scrollbar fina de marca; bloques Leo/Dani/Santi presentes; scroll hasta Santi OK; `window.scrollY=0` |
| 390×844 (con YouTube, 15 citas) | Apilado en 1 columna: video arriba (marco 340×191) y agenda debajo; `scrollWidth=390=innerWidth`; sin elementos fuera del viewport; botones de 44 px |
| Sin YouTube | Sin aside/iframe; agenda a todo el ancho (layout 1377 px, 3 columnas de 449 px) con tarjetas y “Barbero: X” como antes; 1440×900 sin scroll; al quitarlo por poll el iframe se destruye y al volver se crea de nuevo |
| Estados vacíos | Con YouTube + 0 citas: video a la izquierda + riel con “No hay citas para hoy”, marca y QR de 130 px, pie con QR; sin YouTube + 0 citas: `.tv-vacio-total` a todo el ancho con QR grande de 226 px y link; ambos 1440×900 sin scroll |
| Video real en `localhost` | `aYYXU0EAksU` reproduce en `youtube-nocookie.com/embed/aYYXU0EAksU?...autoplay=1&mute=1&controls=0&playsinline=1&rel=0&enablejsapi=1&origin=http%3A%2F%2Flocalhost%3A4200&loop=1&playlist=aYYXU0EAksU`; `data-estado-video="listo"`, botón “Pausar video” |
| Pausar / Reproducir / sonido | Pausar → `aria-label` y texto “Reproducir video”, `data-estado="pausado"`, status “Video pausado.” y frame idéntico 2 s después (`changedPixels=0`); Reproducir → `reproduciendo`, “Pausar video” y el frame cambia (`changedPixels=59021/252000`); sonido: `aria-pressed` false→true→false con “Activar sonido”/“Silenciar”, `aria-label` y status |
| Playlist | `PLFgquLnL59alCl_2TQvOiD5Vgm1hCaGSI` (182 videos) carga en fresco (`1/182`), Siguiente → 2/182 → 3/182, Anterior → 2/182 → 1/182 (títulos cambian; Anterior deshabilitado en el índice 0); `PLMC9KNkIncKtPzgY-5rmhvj7fax8fdxoj` (200) también; la playlist mixta guardada por el dueño (`RDEM…`, 1 video) muestra `1/1` con Anterior/Siguiente deshabilitados |
| Polling y cambios de contenido | 12.5 s con el mismo video: mismo nodo iframe (atributo marcado intacto), 0 mutaciones de DOM, 1 request a `/api/publico/tv/`, sigue reproduciendo; cambios por poll video→playlist, playlist→playlist, playlist→video y video→null/`null`→video: mismo nodo iframe, etiqueta/controles actualizados y reproduciendo (o iframe eliminado y layout full width al quedar sin YouTube) |
| Error / fallback | Video inexistente (`zzzzzzzzzzz`) por poll → `onError` 150: overlay “Video de YouTube no disponible” + detalle + **Reintentar**, controles deshabilitados, agenda/riel intactos (6 citas, 3 barberos), sin scroll; Reintentar recrea el player y vuelve al fallback; al corregir el video, el siguiente poll se recupera sobre el mismo iframe; el watchdog (9 s) mostró “El video no respondió a tiempo…” cuando una playlist no respondió |
| Restauración de datos | Se hizo backup de la fila `pantalla` y de la base antes de tocar nada; durante las pruebas solo se modificaron `pantalla` (token temporal y `youtube_url`) y citas de prueba (ids 24–37), más el estado temporal de las citas de hoy. Al terminar se restauró la fila `pantalla` exactamente al backup (nombre `TV local`, `activa=1`, `youtube_url` = playlist `RDEMZYwlUwlvmWRDhd-y80gzig` guardada por el dueño a las 18:14, `token_hash` original `6c4aba…` y timestamps), se borraron las citas 24–37, se restauró el estado de la cita 23 (`CONFIRMADA`) y el `AUTO_INCREMENT` de `cita` a 24; quedan 8 clientes, 10 citas, 2 `evento_sello` y 59 auditorías (sin filas nuevas). El token temporal de prueba quedó en 404 |
| Limitación de verificación | La caída total de la IFrame API (script bloqueado por red) no se pudo simular con bloqueo selectivo en este navegador; el camino está implementado (`script.onerror`/timeout de 9 s → fallback + **Reintentar**) y se verificó el fallback por `onError`, por watchdog y la recreación con **Reintentar** |

## Verificación (20/12/2026)

| Qué | Resultado |
|---|---|
| `npm run build` (Node portable 22.24.0) | OK; bundle inicial ~361 kB crudos (~90 kB gzip); chunks lazy `agenda` ~108 kB, `clientes` ~34 kB, `barbero-agenda` ~33 kB |
| Navegador (dueño, 390×844 / 768 / 1440) | Login → `/admin/agenda` con seed real (8 citas, Leo 3 / Dani 3 / Santi 2). Vista móvil: tira de 7 días, flechas, filtro por barbero (Dani → 3 citas y solo sus tarjetas), navegación a otro día (estado vacío + “Volver a hoy”), banner “En atención ahora” con Finalizar (resumen y tarjeta se actualizan), quick actions Confirmar → Atender en cita `PENDIENTE` de prueba, Aún no llega desde el detalle, bottom sheet con todos los botones visibles, crear cliente nuevo desde el diálogo y crear cita, reprogramar (19:00), No asistió, Cancelar con motivo, Volver a espera y Finalizar. Escritorio: calendario por barbero, eje 10–15 del domingo, scroll interno, línea ahora y **carriles lado a lado** con dos citas cruzadas a las 18:00 |
| Cruces en UI | Cita creada fuera del diálogo con aviso “aún no llega” → `CRUCE_AUN_NO_LLEGA` con cruces + “Continuar igual” → cita creada (201) y luego visible en carriles. Conflicto sin aviso → `CRUCE_NO_PERMITIDO` sin “Continuar igual”, solo “Elegir otra hora” (limpia hora y refresca disponibilidad) |
| `/admin/clientes` | Buscar “Test”, abrir ficha, editar notas y guardar, bloquear (badge + confirmación) → cliente deshabilitado en Nueva cita; desbloquear; alta con validaciones (nombre vacío, celular inválido, 409 de teléfono duplicado con “Buscar ese número”, alta exitosa con apertura de ficha) |
| Navegador (barbero Leo) | `leo@brooklyn.pe` → `/barbero/agenda` con sus 3 citas reales; Aún no llega → Atender → Finalizar con toast y actualización de resumen; diálogo de confirmación de No asistió (cancelado); `/admin/agenda` y `/admin/clientes` redirigen a `/barbero/agenda` |
| Responsive y scroll horizontal | Sin scroll horizontal (`scrollWidth <= innerWidth`) en `/admin/agenda` (390, 768, 1440), `/admin/clientes` (390, 768, 1440) y `/barbero/agenda` (390, 768, 1440); capturas revisadas en 390 y 1440 (y 768 en barbero/clientes) |
| Backend relacionado | `.\mvnw.cmd test` → **108 pruebas, 0 fallas**; `.\mvnw.cmd -q -DskipTests package` OK; V4 aplicada sobre `barberia` sin perder datos y seed demo de 7 clientes + 8 citas de hoy verificado |
| Limpieza | Datos de prueba del navegador borrados; `barberia` quedó con el seed demo limpio (7 clientes, 8 citas de hoy, 0 auditorías) y servidores detenidos |

### Verificación Tajada 5 (20/12/2026)

| Qué | Resultado |
|---|---|
| `npm run build` (Node portable 22.24.0) | OK; bundle inicial ~362 kB crudos (~90 kB gzip); chunks lazy nuevos `landing` ~44 kB, `reserva` ~48 kB, `gestion-cita` ~33 kB |
| Landing `/b/brooklyn` (390 y 1440) | Datos reales del catálogo: 6 servicios activos, Leo/Dani/Santi con sus servicios, horario Lun–Sáb 10–21 y Dom 10–15, teléfono/WhatsApp/Instagram reales; sin scroll horizontal; `title` dinámico; estado pausado probado con `agendaPublicaActiva=0` (banner “Reservas en línea pausadas”, 0 enlaces a `/reservar` y CTA `aria-disabled`) |
| Wizard `/b/brooklyn/reservar` | `?servicio=1` preselecciona Corte clásico; solo Leo y Dani para ese servicio; domingo 20 sin horas → vacío “No hay horas disponibles para este día”; lunes 21 con 22 horas reales (10:00–20:30); validaciones de paso 4 con foco en nombre; reserva creada 201 (Ana Pérez, lunes 21 16:00, Leo) con retención 10:25, link de gestión y `.ics`; token de 43 chars; cita en base `PENDIENTE`/`PUBLICA` con snapshots UTC y `acepta_datos_en`; auditoría `cita.crear_publica` usuario NULL |
| Gestión `/b/brooklyn/cita/{token}` | PENDIENTE con retención y aviso; tras confirmar en `/admin/agenda` (dueño ve “Por confirmar” → Confirmar) la página muestra CONFIRMADA sin retención y habilita acciones; reprogramar a martes 22 15:00 con 22 horas del token (incluye 16:00, excluye la propia cita) → CONFIRMADA conservada; cancelar con motivo → CANCELADA, banner y “Reservar de nuevo”; bases/auditorías verificadas (`cita.reprogramar_publica`, `cita.cancelar_publica` con usuario NULL); `.ics` 200 `text/calendar; charset=utf-8` con DTSTART/DTEND UTC |
| Errores y límites en UI/API real | Mismo celular con cita activa → 409 `LIMITE_CITAS_ACTIVAS` visible en paso 5 sin perder datos; doble reserva del mismo horario (carrera real navegador vs API) → una 201 y una 409; conflicto tras cargar horas → mensaje “El horario seleccionado no está disponible…”, botón “Elegir otra hora” que vuelve al paso 3 con la grilla recargada sin la hora ocupada y “Continuar” deshabilitado |
| Token inválido | `/b/brooklyn/cita/token-que-no-existe` → “Enlace no válido” con “Reservar una cita” y “Volver al inicio”; 404 en API |
| Mock y panel | `/b/brooklyn/tarjeta` y `/tv` seguían con el store mock en la Tajada 5 (la TV pasó a ser real en el bloque de cierre de demo); `/admin/agenda` y `/admin/clientes` funcionan (cliente público “Ana Pérez” aparece en clientes); sin errores de aplicación en las pantallas verificadas |
| Responsive | Sin scroll horizontal en landing (390/1440), wizard (390), gestión (390/1440); capturas revisadas en 390 y 1440 |
| Backend relacionado | `.\mvnw.cmd test` → **146 pruebas, 0 fallas**; `.\mvnw.cmd -q -DskipTests package` OK; V5 aplicada sobre `barberia` sin perder datos; seed limpio restaurado (7 clientes, 8 citas, 0 auditorías, 0 bloqueos, tokens NULL) y servidores detenidos |

## Decisiones y limitaciones (Tajadas 1–6)

- **Fidelidad real y sin mock (Tajada 6, D-36/D-37):** `BarberiaStore`/`mock-data.ts` quedaron luego sin uso en la TV (hoy TV real); landing, wizard, gestión, Quiero mi tarjeta, Mi tarjeta, panel, escáner y barbero consumen la API real. Rutas nuevas: `/b/:slug/tarjeta`, `/b/:slug/tarjeta/:token`, `/admin/fidelidad`, `/admin/escanear`, `/barbero/escanear`, y en el bloque de cierre `/admin/pantallas` y `/tv/:token`. Los títulos se actualizan con `Title`.
- **Tarjeta de marca con contraste AA:** `paletaMarca(colorMarca)` elige tinta o hueso según contraste y ajusta el fondo de la tarjeta lo mínimo necesario para garantizar ≥ 4.5:1 en todas las paradas del gradiente; el texto suave usa el mismo color si el intermedio no alcanza AA. No hay editor de color/logo en esta tajada: la tarjeta usa `colorMarca` y `logoUrl` actuales del negocio (la landing/panel no los editan aquí).
- **Token y privacidad:** el token de tarjeta vive en la URL y en `localStorage` por slug (`barberia.tarjeta.{slug}`) solo tras validarlo contra la API; nunca se imprime en consola. Mi tarjeta y Quiero mi tarjeta no muestran teléfono del cliente, IDs internos ni datos de otros clientes; el nombre público es corto (`María G.`). “Quiero mi tarjeta” con teléfono existente/bloqueado muestra el mensaje genérico del backend. El QR contiene solo la URL personal `/b/{slug}/tarjeta/{token}`.
- **Cámara/escáner:** `@zxing/browser` + `@zxing/library` se cargan en chunks bajo demanda; el escáner requiere contexto seguro (`localhost`/`127.0.0.1`/HTTPS) y permiso de cámara. El campo de código corto está siempre visible y los errores de permiso/dispositivo/contexto se explican en pantalla. El botón “Registrar visita” se deshabilita mientras envía y usa una `claveIdempotencia` por intento (UUID), conservada si falla y renovada tras éxito, para que el doble toque o un reintento no dupliquen el sello. En el barbero el DTO y la UI no muestran teléfono, token, código ni historial; no hay listado ni alta de clientes.
- **Historial con actor:** cada evento del historial muestra fecha/hora local, tipo legible, delta (+/−), motivo, contexto y “Registrado por: Nombre (ROL)” con correo; si `registradoPor` es `null` (backfill) muestra “Sistema (migración)”. Los ajustes/canje solo existen en el panel del dueño; el barbero solo escanea y registra visitas.
- **Deuda/limitaciones:** sin WhatsApp automático ni recuperación por código (fase 2); si el cliente pierde el link, el staff comparte link/QR o rota el acceso; no hay “Mis citas” con login de cliente; la cámara física no se probó en el entorno automatizado (sí el QR real decodificado con ZXing y el fallback por código/error de permiso); sin editor de marca en el panel; la TV simple real ya está implementada (el emparejamiento por código/SSE/multipantalla sigue pendiente); la reseña es manual con QR (sin WhatsApp/cooldown) y solo se muestra al Finalizar.

## Decisiones y limitaciones (Tajadas 1–5)

- **Reserva pública sin mock (Tajada 5):** landing, wizard y gestión consumen `/api/publico/**`; desde el bloque de cierre de demo `BarberiaStore`/`mock-data.ts` quedaron sin uso en la TV (real) y sin referencias en pantallas reales.
- **Rutas por slug:** `/b/:slug`, `/b/:slug/reservar`, `/b/:slug/cita/:token`, `/b/:slug/tarjeta` y `/b/:slug/tarjeta/:token`. Los títulos se actualizan con `Title` al cargar cada pantalla.
- **Fechas y disponibilidad:** la UI nunca calcula disponibilidad por su cuenta: siempre consulta la API (`disponibilidad` pública o del token). El selector de días del wizard usa `hoy` en `America/Lima` y `horizonteDias` del catálogo; en gestión se usa `input type="date"` con mínimo hoy Lima y el backend devuelve `[]` fuera de horizonte. La reprogramación conserva el estado y el backend renueva la retención solo si la cita sigue `PENDIENTE`.
- **Errores y tokens:** los servicios públicos muestran el `mensaje` del backend y usan `codigo` (`HORARIO_NO_DISPONIBLE`, `LIMITE_CITAS_ACTIVAS`, `AGENDA_INACTIVA`, `FUERA_DE_VENTANA`, etc.) para decisiones de UI. El `gestionToken` solo vive en la URL de gestión y en el enlace de éxito; no se imprime en consola ni se muestra como texto.
- **Sin WhatsApp de confirmación ni auto-confirmación:** la copia del wizard y de la gestión dice que el negocio confirma desde su panel; desde la Tajada 6 el éxito muestra **Ver mi tarjeta** (directo si el cliente es nuevo). Los botones de WhatsApp son enlaces `wa.me` al teléfono real del negocio.
- **Pendiente / próximas tajadas (actualizado tras el bloque de cierre de demo):** WhatsApp/recordatorios, recuperación de tarjeta por código y reseña automática (fase 2 / Tajada 7); TV completa con emparejamiento por código, SSE/heartbeat y múltiples pantallas (la TV simple real ya funciona con enlace privado).

## Decisiones y limitaciones (Tajada 4)

- **Mobile primero en la agenda del dueño:** en <1024 px se usa lista/timeline con navegación de fecha, tira de 7 días, filtro, resumen, banner y botón “Nueva cita” en la cabecera; el calendario de columnas por barbero queda para ≥1024 px. El layout se resuelve con CSS/Tailwind (sin `BreakpointObserver`).
- **Fechas:** se trabaja con strings locales del negocio (`YYYY-MM-DD` y `YYYY-MM-DDTHH:mm`) sin convertirlos con `new Date()`; “hoy” y “ahora” en Lima se calculan con `Intl.DateTimeFormat` y zona `America/Lima`. La hora actual se refresca cada 30 s (línea “ahora”, próxima cita y chip Hoy).
- **Disponibilidad en “Nueva cita” y “Reprogramar”:** siempre viene de `GET /api/admin/disponibilidad` (sin antelación mínima ni horizonte para el dueño, con granularidad del negocio, bloqueos y citas activas reales). Como las citas con aviso “aún no llega” siguen ocupando, el cruce se dispara cuando la disponibilidad quedó desactualizada respecto de otra cita creada mientras el diálogo estaba abierto (p. ej. otra pestaña/equipo); el backend valida siempre y la UI ofrece “Continuar igual” solo si el código es `CRUCE_AUN_NO_LLEGA`.
- **Solapes en escritorio:** `calcularCarriles()` asigna carriles por racimos de solape transitivo; los bloques usan `left`/`width` porcentuales con separación de 6 px. En la lista móvil simplemente aparecen como tarjetas consecutivas ordenadas por hora.
- **Detalle y ficha:** `<dialog>` nativo para focus trap/Escape/backdrop; bottom sheet en móvil y drawer en escritorio con `.detalle-dialog` / `.cliente-dialog` y cuerpo con scroll interno (los pies de acciones quedan siempre visibles). Las confirmaciones de acciones destructivas se muestran dentro del panel y el foco va al botón de confirmar.
- **Accesibilidad:** un `h1` por pantalla, landmarks (`header`, `nav`, `main`, `section` con `aria-label`/`aria-labelledby`), botones nativos con nombre accesible, `aria-pressed` en filtros/días/horas, `aria-current` en navegación, `role="alert"`/`aria-live` en errores y estados, estados con ícono + texto (no solo color), targets ≥44 px en acciones/tarjetas/chips (los chips de filtro/aviso/día son ≥42–44 px; enlaces de teléfono/WhatsApp ≥36–40 px), foco visible, `prefers-reduced-motion` respetado en animaciones y transiciones.
- **Privacidad:** la agenda y acciones del barbero no reciben `cliente.telefono`; el teléfono y WhatsApp solo se muestran en el panel del dueño. La sesión sigue en cookie HttpOnly + CSRF; los servicios nuevos reintentan una vez si el CSRF venció.
- **“Reiniciar demo” (histórico):** se quitó del layout en el bloque de cierre de demo junto con la TV mock; ninguna pantalla real depende ya de `BarberiaStore`. El estado real vive en el backend y el botón “Reiniciar demo TV” ya no existe.
- **Copy:** español neutro peruano (tú/imperativo) en las pantallas del panel; artefactos de código en inglés/español según el estilo existente.
- **Pendiente / próximas tajadas (histórico, superado en Tajadas 5 y 6):** en Tajada 4 quedaban reserva pública, fidelidad/tarjeta y TV; desde la Tajada 6 “Fidelidad” y “Escanear” son enlaces activos del sidebar y la tarjeta es real. El bloque de cierre de demo sumó la TV simple real, la confirmación del barbero y la reseña por QR. Queda WhatsApp (Tajada 7) y la TV completa con emparejamiento/SSE. El botón “Imprimir”/descargas o filtros por estado no se incluyeron en esa tajada.
- **Rendimiento:** componentes de ruta lazy; los chunks de `agenda`, `clientes` y `barbero-agenda` se cargan solo al entrar a cada ruta.

## Estructura

```text
frontend/
├─ public/favicon.svg
├─ src/
│  ├─ index.html
│  ├─ styles.css                 # Tailwind v4 + tokens (@theme) + componentes (@layer components)
│  └─ app/
│     ├─ app.ts / app.config.ts / app.routes.ts
│     ├─ core/
│     │  ├─ modelos.ts               # Entidades mock legadas en español
│     │  ├─ mock-data.ts             # Datos mock legados (solo NEGOCIO en Servicios)
│     │  ├─ formatos.ts              # Fechas/horas/soles, helpers de calendario puro
│     │  ├─ tiempo-lima.ts           # Helpers de fecha/hora en America/Lima
│     │  ├─ agenda-util.ts           # Tira de 7 días, resumen, carriles, teléfonos
│     │  ├─ estados-cita.ts          # Etiquetas/íconos/chips/acciones por estado
│     │  ├─ publico-api.service.ts   # API pública: catálogo, disponibilidad, reserva, gestión, .ics, tarjeta, TV
│     │  ├─ publico-util.ts          # Helpers puros de landing/wizard/gestión (horario, marca, wa.me)
│     │  ├─ youtube-util.ts          # Validación de tipo/id y URLs de YouTube (embed nativo TV, preview panel y URL pública)
│     │  ├─ pantalla-admin.service.ts# API dueño de pantalla TV (config + enlace)
│     │  ├─ barberia.service.ts      # Estado mock legado SIN USO en pantallas reales
│     │  ├─ admin-auth.service.ts    # Sesión real del equipo (rol, barberoId, barberoNombre)
│     │  ├─ catalogo-admin.service.ts# Servicios y barberos reales (API admin + acceso)
│     │  ├─ horarios-admin.service.ts# Configuración, horarios y bloqueos reales
│     │  ├─ citas-admin.service.ts   # Agenda, disponibilidad y citas reales del dueño
│     │  ├─ agenda-barbero.service.ts# Agenda y acciones reales del barbero (incl. confirmar y reseña)
│     │  ├─ clientes-admin.service.ts# Clientes reales (búsqueda, ficha, bloqueo)
│     │  ├─ fidelidad-admin.service.ts# Fidelidad, tarjetas, sellos, canje, búsqueda y reseña del negocio
│     │  ├─ barbero-fidelidad.service.ts# Búsqueda acotada, servicios propios y visita del barbero
│     │  ├─ tarjeta-util.ts / escaner-qr.ts# Token/QR, paleta AA y wrapper ZXing
│     │  ├─ horario-editor.ts        # Tipos, validación y resumen del editor semanal
│     │  └─ toast.service.ts
│     ├─ shared/
│     │  ├─ icono.ts                 # Set de íconos SVG propio (incluye buscar, candado y play)
│     │  ├─ badge-marca.ts / skyline.ts / qr-code.ts / tarjeta-fidelidad.ts / toasts.ts
│     │  └─ resena-dialog.ts         # Modal reutilizable de reseña (QR + copiar link)
│     ├─ pages/
│     │  ├─ landing/                 # /b/:slug real (catálogo público)
│     │  ├─ reserva/                 # /b/:slug/reservar real (wizard 5 pasos)
│     │  ├─ gestion-cita/            # /b/:slug/cita/:token real (reprogramar/cancelar/.ics)
│     │  ├─ quiero-tarjeta/          # /b/:slug/tarjeta real
│     │  ├─ tarjeta/                 # /b/:slug/tarjeta/:token real (Mi tarjeta)
│     │  ├─ tv/                      # /tv y /tv/:token REALES (polling, layout Opción A, iframe nativo de YouTube, QR)
│     │  └─ no-encontrado/           # 404
│     ├─ admin/
│     │  ├─ admin-auth.guard.ts      # adminAuthGuard, barberoAuthGuard, adminLoginGuard
│     │  ├─ admin-layout.*           # Shell del dueño con sidebar / topbar móvil (sin Reiniciar TV)
│     │  ├─ login/                   # /admin/login (acceso del equipo)
│     │  ├─ agenda/                  # /admin/agenda real (dueño) + modal reseña al finalizar
│     │  │  ├─ agenda.ts/.html/.css
│     │  │  ├─ cita-detalle.ts/.html/.css
│     │  │  ├─ nueva-cita.ts/.html/.css
│     │  │  └─ reprogramar-cita.ts/.html/.css
│     │  ├─ clientes/                # /admin/clientes real
│     │  ├─ fidelidad/               # /admin/fidelidad real + sección Reseña post-atención
│     │  ├─ escanear/                # /admin/escanear real
│     │  ├─ pantallas/               # /admin/pantallas real (config TV + enlace)
│     │  ├─ servicios/               # /admin/servicios (servicios y equipo reales)
│     │  └─ horarios/                # /admin/horarios (horarios, bloqueos y reglas reales)
│     │     ├─ horarios.ts/.html/.css
│     │     └─ editor-semanal.ts/.html/.css
│     └─ barbero/
│        ├─ agenda/                  # /barbero/agenda real (confirmar, atender, finalizar + reseña)
│        └─ escanear/                # /barbero/escanear real (acotado)
```

## Datos ficticios del demo (solo legado sin uso)

- **`BarberiaStore` / `mock-data.ts`:** quedaron como código legado; la TV ya es real (`/tv/:token` con API pública) y se quitó el botón “Reiniciar TV” del panel. `mock-data.ts` solo aporta `NEGOCIO` al encabezado de Servicios; ninguna pantalla real usa el store mock.
- **Landing, wizard, gestión, tarjeta, TV, panel del dueño, escáner y agenda del barbero:** consumen la API real y el seed demo del backend (6 servicios, 3 barberos, horario real, 7 clientes con tarjeta/token/código, 8 citas de hoy y 2 `SELLO_CITA` históricos de sistema descritos arriba). La landing muestra la fidelidad real del catálogo y el CTA “Quiero mi tarjeta”.

## Avisos internos de reservas y compartir link de gesti?n (21/12/2026)

- **`shared/aviso-reservas.ts`** (`<app-aviso-reservas rol="admin|barbero" />`): componente flotante montado en `admin-layout` (due?o) y en `barbero/agenda` + `barbero/escanear`. Hace polling cada **15 s** a `/api/admin/citas/pendientes` o `/api/barbero/citas/pendientes`; en la primera carga toma la lista como base sin sonar; cuando aparece una reserva nueva muestra toast + sonido (Web Audio; puede requerir primer toque en la p?gina por pol?tica del navegador) + notificaci?n del navegador si el permiso est? concedido (bot?n para activarlo; requiere HTTPS o `localhost`), abre el panel y lista las pendientes con **Confirmar** (POST al endpoint existente) y **Ver agenda** (navega con `?fecha=YYYY-MM-DD`; `Agenda` y `BarberoAgenda` leen ese query param). No es push: requiere la pesta?a abierta y el polling activo mientras la pantalla est? montada. No hay auto-confirmaci?n ni WhatsApp.
- **`core/reserva-pendiente.service.ts`**: cliente HTTP y tipos `ReservaPendiente` / rol del aviso.
- **Compartir/copiar link de gesti?n:** `core/compartir.ts` (Clipboard API + fallback `execCommand` en HTTP/LAN; `navigator.share` con fallback a copiar; en HTTP de LAN el share nativo puede no existir y se copia). Botones **Copiar link de gesti?n** y **Compartir cita** en la confirmaci?n de `/b/:slug/reservar` y en `/b/:slug/cita/:token`, con aviso de que el link es personal. El `.ics` ahora incluye el link de gesti?n (lo genera el backend con la URL base del request).
- **Verificaci?n:** `npm run build` OK; probado en navegador localhost: panel de due?o con reserva pendiente temporal, FAB/panel, Confirmar desde el panel (desaparece y toast), sin dejar datos de prueba; backend `mvnw test` 201 verdes. No se toc? la base para los tests de ICS; tests de backend cubren URL y descripci?n.

