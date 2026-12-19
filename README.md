# UIspa

Extensión para **Chrome**, **Firefox** y **Safari** (experimental) que da a [Hispashare](https://www.hispashare.org) un diseño más limpio y moderno, facilita copiar los enlaces ed2k o enviarlos a Synology Download Station, te deja guardar tus favoritos y, si quieres, te dice qué tienes ya en tu servidor Plex, Jellyfin, Emby o Kodi.

> Proyecto no oficial. No tiene relación con Hispashare: solo cambia cómo se ve la web en tu navegador y no aloja ni distribuye ningún contenido.

## Qué hace

**Rediseño**
- Tema oscuro, claro o automático (como el sistema), con una barra superior compacta: buscador, géneros, «Popular» y tu cuenta.
- Portada y búsquedas en cuadrícula de carátulas, con el título, la nota, el año y los géneros sobre la propia carátula. El borde y la etiqueta de cada tarjeta indican el tipo con su color e icono (película, serie, documental o música), y las temporadas salen como etiqueta aparte («Temp. 1 a 4»). Las carátulas y el texto pueden ser pequeños, medianos o grandes.
- Cinco diseños para el listado: **Rejilla** de carátulas, **Streaming** (un título destacado arriba y una fila deslizable por tipo), **Lista** compacta (una línea por título), **Revista** (carátula con la sinopsis al lado) e **Inmersivo** (ver abajo).
- Filtro rápido encima del listado: **Todo · Películas · Series · Documentales · Música**, con cuántos hay de cada tipo.
- Scroll infinito: al llegar al final se cargan más títulos sin cambiar de página (se puede desactivar y volver a la paginación).
- Ficha de cada título con la carátula grande, notas de IMDb y usuarios, ficha técnica, sinopsis (con los premios aparte, si los hay) y reparto, y los comentarios justo debajo.
- Descargas ordenadas: cada versión aparece con un resumen (archivos, tamaño total, calidad, ripeador y fecha) y se puede plegar o desplegar con un clic; al entrar salen desplegadas. En series con varias temporadas, pestañas para ver solo una.
- Los botones de cada versión van en filas: los de la web, 📋 Copiar, ▶ eMule y 📥 NAS. Si la versión tiene muchos capítulos, salen también encima de la lista.
- Diseño adaptable a pantallas pequeñas y texto ampliado.
- Botón ◐ de la barra: tema, diseño, tamaño de carátulas, scroll infinito y volver al diseño original.

**Copiar enlaces**
- Para copiar un solo capítulo: márcalo y pulsa «Seleccionados», o haz Alt+clic en su nombre.
- «Seleccionados» y «Todos» en cada versión de una serie; «Copiar enlace» en las películas.
- Botón «Copiar» en la ventana de enlaces de la propia web.
- Atajos: `Alt+Shift+C` copia todos los enlaces de la página y `Alt+Shift+S` los capítulos marcados. También desde el menú del botón derecho.
- Los atajos se pueden cambiar en `chrome://extensions/shortcuts` (Chrome) o en `about:addons` → rueda dentada ⚙ → **Gestionar atajos de teclado de extensiones** (Firefox).

**Abrir en eMule o aMule (en este ordenador)**
- «Seleccionados» / «Todos» en cada versión («Abrir en eMule» en las películas). Se mandan todos de un solo clic.
- Con aMule, el sistema tiene que saber abrir los enlaces ed2k con él: en las versiones actuales de aMule se activa en **Preferencias → General** (en Mac, imprescindible).
- También funciona en Chrome, Brave, Edge y demás navegadores basados en Chromium, incluido el botón «Ejecutar enlaces» de la propia web, que en ellos no hacía nada.
- Se pueden ocultar en los ajustes (**Descargas → En este ordenador**).

**Descarga remota (opcional)**
- Para aMule en Docker, en un NAS o en otro ordenador, aMuTorrent, Rucio o Mularr: fila 🐳 con «Seleccionados» / «Todos» en cada versión. Se mandan todos de golpe, desde cualquier navegador.
- Se conecta directamente con **aMule 3.1 o posterior** (su interfaz web nueva, amuleapi), a través de **aMuTorrent** o de **Mularr**, o con **Rucio**. Puedes elegir la categoría.

**Enviar a Synology Download Station (opcional)**
- «Seleccionados» / «Todos» en cada versión.
- Marca **«Recordar esta carpeta»** y se guarda para esa serie (también para sus otras temporadas): la próxima vez el recuadro se abre directamente en ella y basta con pulsar Intro. Las carpetas guardadas se ven y se olvidan en Ajustes → Descargas → NAS.
- Las últimas carpetas usadas salen como atajos; cuántas, se elige en Ajustes → Descargas → NAS (0 para ninguna).
- Con **Plex, Jellyfin, Emby o Kodi** conectado, el recuadro se abre en la carpeta del título si ya lo tienes en tu biblioteca. Lo que aún no tienes se abre en la biblioteca que elijas en Ajustes → Descargas → NAS (una para series y otra para películas); para una serie nueva propone una carpeta con su nombre y te pregunta antes de crearla. Todas tus bibliotecas salen como atajos 📺 con su nombre. Si el servidor va en Docker y ve otras rutas (`/tv/…` en vez de `medialibrary/tv/…`), UIspa busca la equivalencia solo; si no la encuentra, se puede escribir en Ajustes → Descargas → NAS.
- Al enviar eliges la carpeta navegando por las carpetas del NAS, o escribiéndola. Se abre en la última que usaste, tienes atajos a la carpeta por defecto y a las recientes, y puedes crear carpetas nuevas.
- **Comprobación tras enviar:** Download Station a veces pasa alguna descarga eD2k a «Error», al azar, nada más crearla o al rato de empezar. Durante los 15 minutos siguientes UIspa vigila las que ha enviado (aunque cierres la pestaña); las que pasen a error las borra y las vuelve a mandar (hasta 3 veces). Abajo a la derecha se ve cómo va («✓ 6 de 6 en marcha en el NAS · 1 reintentada») y, si alguna sigue fallando, cuál es y un botón **↻ Reintentar**. Si has cerrado la pestaña, el icono de UIspa muestra en rojo cuántas han fallado.
- Si mandas algo que ya está en Download Station, no se duplica: si está en «Error» se borra y se vuelve a mandar; si se está bajando o ya ha terminado, UIspa te dice que ya estaba.

**Favoritos**
- Botón **☆ Añadir a favoritos** en cada ficha (pasa a **★ En favoritos**, en dorado) y una estrella ☆ en las carátulas de la portada al pasar el ratón.
- Arriba de la portada, un panel destacado **«Tus favoritos»** con las mismas tarjetas que el listado (siguen el tamaño de carátulas que elijas) y flechas para recorrerlos si hay muchos. Se ordenan por su **última actualización** (la fecha de su enlace más reciente), que sale en cada tarjeta.
- Una vez al día, al abrir la portada, UIspa mira si tus favoritos tienen versiones o capítulos nuevos y los marca como **nuevo** («nueva versión», «+2 archivos») hasta que abres su ficha.
- Tú eliges dónde se guardan: **en tu cuenta del navegador** (Firefox o Google), para verlos en todos tus ordenadores, o **solo en este navegador**. Al cambiar de opción se mueven solos. En los ajustes también puedes verlos, quitarlos, exportarlos e importarlos.

**Plex, Jellyfin, Emby o Kodi (opcional)**
- En cada ficha marca qué episodios o películas tienes ya en tu servidor Plex, Jellyfin, Emby o Kodi, o en varios a la vez (una marca por servidor, en su color).
- Distingue qué versión tienes comparando el tamaño exacto de tus archivos:
  - **✓ En Plex** / **✓ En Jellyfin** / **✓ En Emby** / **✓ En Kodi**: tienes exactamente ese archivo.
  - **≈ En Plex (1080p)**: lo tienes en la misma calidad, en otro archivo.
  - **En Plex en 4K**: lo tienes en otra calidad.
  - **Falta**: no lo tienes.
- Busca cada título por su código de IMDb y, si no, por título y año.
- **Con Kodi**, lo que ya tienes se puede poner a reproducir desde la ficha: **▶ Ver en Kodi** en las películas y **▶** junto a cada episodio. Empieza a sonar en el aparato donde está Kodi.
- **Lo que te falta:** en cada versión de una serie, «Los que faltan (N)», en Copiar y en NAS, copian o envían solo los capítulos que no tienes en ningún servidor. El resumen de cada versión indica si tienes esa misma versión, la misma calidad (misma resolución y códec, x264 / x265), otra calidad o cuántos capítulos te faltan, y las pestañas de temporada marcan con un punto las incompletas.

## Instalación

Descarga la última versión desde **[Releases](https://github.com/ahhhv/UIspa/releases/latest)**.

### Firefox

1. Descarga `UIspa-firefox.xpi`.
2. Arrástralo a una ventana de Firefox, o abre `about:addons` → rueda dentada ⚙ → **Instalar complemento desde archivo** y elígelo.
3. Pulsa **Añadir**.

La extensión está firmada por Mozilla y **se actualiza sola** cuando se publica una versión nueva. Requiere Firefox 140 o posterior.

### Chrome y navegadores basados en Chromium

1. Descarga `UIspa-chrome.zip` y descomprímelo. Obtendrás una carpeta `UIspa`.
2. Abre `chrome://extensions`.
3. Activa el **Modo de desarrollador** (arriba a la derecha).
4. Pulsa **Cargar descomprimida** y elige la carpeta `UIspa`, la que contiene `manifest.json`.

Chrome carga la extensión desde esa carpeta, así que no la borres ni la muevas. Para actualizar, descarga la nueva versión, sustituye el contenido de la carpeta y pulsa ↻ en `chrome://extensions`. Funciona en Chrome 116 o posterior, Edge, Brave, Opera y Vivaldi.

> **¿Tenías la versión 1.x de Chrome?** Antes la extensión estaba en la raíz del repositorio y ahora está en la carpeta `chrome/`. Quita la antigua en `chrome://extensions` y carga la nueva como se indica arriba. Tendrás que volver a configurar tu servidor multimedia.

### Safari (experimental)

Safari solo permite instalar de forma permanente extensiones firmadas con una cuenta de pago de Apple, así que esta versión se compila en tu propio Mac. Necesitas macOS con **Xcode** (gratis en la App Store) y tu Apple ID.

1. Descarga el repositorio (**Code → Download ZIP**) y descomprímelo.
2. En Terminal, dentro de esa carpeta:
   ```
   ./build-safari.sh
   open xcode/UIspa/UIspa.xcodeproj
   ```
3. En Xcode, en **Signing & Capabilities** de los dos targets (**UIspa** y **UIspa Extension**), elige el mismo **Team** (tu Apple ID, *Personal Team*) y el mismo **Signing Certificate**.
4. Elige el esquema **UIspa** y **My Mac**, y pulsa ▶. Se abrirá una ventanita de UIspa: ciérrala.
5. En Safari:
   - **Ajustes → Avanzado** → marca **Mostrar funciones para desarrolladores web**.
   - **Ajustes → Desarrollador** → marca **Permitir extensiones sin firmar**.
   - **Ajustes → Extensiones** → activa **UIspa**.
   - Abre Hispashare, pulsa el icono **UI** de la barra y elige **Permitir siempre en este sitio web**. Recarga la página.

«Permitir extensiones sin firmar» se desactiva cada vez que cierras Safari: si UIspa desaparece, vuelve a marcarlo.

Limitaciones en Safari: los botones de copiar funcionan igual que en los otros navegadores, pero los atajos de teclado y el menú del botón derecho pueden no copiar.

## Apariencia

Pulsa el botón ◐ de la barra superior de Hispashare (o ve a la pestaña **Apariencia** de los ajustes de UIspa) para elegir:

- **Tema:** oscuro, claro o automático (sigue el de tu sistema).
- **Diseño:** Rejilla, Streaming, Lista, Revista o **Inmersivo**. El Inmersivo cambia toda la web:
  - **Portada:** los destacados en un carrusel 3D que tiñe la cabecera con los colores de cada carátula (◀ ▶ o pasa solo), filas de «Novedades», «★ En tu calidad» y «Se parece a lo que ves» (según tu Plex, Jellyfin, Emby o Kodi) y, debajo, todo en rejilla con el filtro y el orden.
  - **Ficha:** la cabecera a todo lo ancho con el color de la carátula, y las secciones de debajo como paneles.
  - **Buscador tipo Spotlight:** se abre con **/** desde cualquier página (o al pulsar en la caja de búsqueda) y da resultados mientras escribes, con si ya lo tienes en Plex y en qué calidad. ↑↓ para moverse, ↵ abre la ficha, Ctrl/⌘+↵ en otra pestaña.
- **Calidad preferida:** marca resolución, origen y códec (o elige un preset: Apple TV, Smart TV, Fire TV, Chromecast, Shield, Kodi, móvil, NAS sin conversión por hardware, ahorrar espacio, equilibrado o máxima calidad) y en cada ficha se resaltan con «★ Tu calidad» las versiones que encajan.
- **Carátulas:** pequeñas, medianas o grandes.
- **Título y datos:** tamaño del texto de las tarjetas (pequeño, mediano o grande).
- **Cargar más títulos al bajar:** scroll infinito en la portada y las búsquedas; si lo desactivas, vuelve la paginación.
Encima del listado tienes el **filtro rápido** para ver solo películas, series, documentales o música. Se mantiene mientras navegas por la web y, si con el filtro quedan pocos títulos, carga más páginas solo.

- **Volver al diseño original:** quita el rediseño; para recuperarlo, pulsa «✨ Vista moderna» abajo a la derecha.

## Conectar con Plex, Jellyfin, Emby o Kodi

Lo más fácil es el **asistente de configuración**: se abre solo al instalar UIspa y, después, desde el botón **Asistente de configuración** al principio de los ajustes. Te guía paso a paso por la apariencia, tu servidor multimedia, el NAS y la descarga remota, y en cada paso puedes probar la conexión u omitirlo.

Si prefieres hacerlo a mano:

1. Abre los ajustes de UIspa de cualquiera de estas formas:
   - En Hispashare, menú **Más → ⚙ Ajustes de la extensión**.
   - Clic en el icono de UIspa en la barra del navegador (Chrome, Firefox y Safari).
   - **Firefox:** `about:addons` → UIspa → pestaña **Opciones**.
2. En la pestaña **Servidor multimedia**, elige el tuyo (puedes configurar varios; un punto verde indica los conectados) y escribe la dirección de tu servidor, por ejemplo `http://192.168.1.50:32400` (Plex), `http://192.168.1.50:8096` (Jellyfin y Emby) o `http://192.168.1.60:8080` (Kodi).
3. Pega la credencial:
   - **Plex:** tu token. En Plex Web abre cualquier película o episodio → **⋯ → Obtener información → Ver XML** y copia lo que va después de `X-Plex-Token=` en la dirección.
   - **Jellyfin:** una clave de API. Con una cuenta de administrador ve a **Panel de control → Claves de API**, pulsa **+** y copia la clave.
   - **Emby:** una clave de API. Con una cuenta de administrador ve a **Ajustes → Avanzado → Claves de API**, pulsa **Nueva clave de API** y copia la clave. Emby está recién añadido y no se ha probado con un servidor real: si algo no va, avisa.
   - **Kodi:** el usuario y la contraseña del control remoto. En Kodi ve a **Ajustes → Servicios → Control**, activa **Permitir control remoto vía HTTP** y copia de ahí el puerto, el usuario y la contraseña. Kodi tiene que estar encendido para que UIspa lo consulte, y cada aparato con Kodi tiene su propia biblioteca (salvo que la compartan con MySQL): conecta el que la tenga más completa. Si guarda las películas en carpetas compartidas del NAS (`smb://NAS/video/…`), UIspa las encuentra en el NAS para proponer la carpeta. Kodi está recién añadido: se ha probado con un Kodi 20 de prueba, no con la biblioteca de un usuario real; si algo no va, avisa.
4. Pulsa **Guardar**. El navegador te pedirá permiso para acceder solo a esa dirección.

En Safari, abre los ajustes desde el menú **Más** de Hispashare o en **Safari → Ajustes → Extensiones → UIspa → Ajustes**.

## Enviar a Synology Download Station

Requiere DSM 7 con Download Station.

1. **En el NAS:**
   - Crea un usuario solo para esto (**Panel de control → Usuario y grupo**). En los permisos de aplicaciones marca **Permitir** solo en **Download Station** y **File Station** (esta última sirve para explorar las carpetas) y **Denegar** en todo lo demás. Sin File Station también funciona, pero tendrás que escribir la carpeta a mano.
   - Dale **lectura/escritura** en las carpetas donde quieras guardar las descargas. Al explorar solo verás esas carpetas.
   - No le actives la verificación en dos pasos.
   - En Download Station, con tu administrador: **⚙ Configuración → General → Habilitar descargas eMule**.
   - **Importante:** inicia sesión en DSM una vez con el usuario que has creado, abre Download Station y elige una carpeta de destino por defecto. Si no lo haces, las descargas pueden quedarse en «Finalizando» o dar error.
2. **En UIspa:** en los ajustes, pestaña **Descargas → NAS Synology**:
   - **Dirección:** por ejemplo `http://192.168.1.10:5000`. Con HTTPS solo funciona si el NAS tiene un certificado válido; el autofirmado de fábrica lo rechaza el navegador.
   - **Usuario y contraseña** del usuario que has creado.
   - **Carpeta por defecto:** opcional, por ejemplo `docker/data`.
3. Pulsa **Guardar** y recarga Hispashare: aparecerán los botones 📥.

## Descarga remota

Para un programa de descargas que no está en el ordenador donde navegas, o que UIspa no puede abrir directamente. En los ajustes, pestaña **Descargas → Descarga remota**, elige cómo conectar:

- **aMule 3.1 o posterior** (directo):
  - **Docker (`ngosang/amule`):** pon una contraseña con `WEBUI_PWD` y publica el puerto `4711`. En UIspa: dirección `http://IP:4711` y esa contraseña.
  - **aMule normal en otro ordenador:** en **Preferencias → Controles remotos**, marca **«Run amuleapi (REST API) on startup»** y pon la interfaz de escucha (no `127.0.0.1` si es desde otro equipo), el puerto (por defecto `4713`) y la contraseña de administrador.
  - Con aMule 2.3.x (la interfaz web antigua, amuleweb) no funciona: actualízalo o usa aMuTorrent.
- **aMuTorrent:** dirección `http://IP:4000` y, si tiene usuarios activados, la **clave de API** de tu usuario (en aMuTorrent, **Ajustes → Gestión de usuarios**).
- **Rucio:** dirección de su panel, por defecto `http://127.0.0.1:3003`. Desde otro equipo o en Docker, su API tiene que escuchar en la red (`RUCIOD_API_LISTEN=0.0.0.0:3003`). Rucio no tiene contraseña propia; si está detrás de un proxy con usuario y contraseña, ponlos.
- **Mularr:** dirección de Mularr, por defecto `http://IP-de-la-máquina:8940`, y su clave de API (la variable `API_KEY` de su configuración). Como Mularr da por bueno cualquier enlace aunque aMule lo rechace, UIspa comprueba después en su lista de descargas que ha entrado de verdad.

Pulsa **Probar conexión** para cargar las categorías, elige una si quieres y pulsa **Guardar**. Recarga Hispashare: aparecerá la fila 🐳 **Descarga remota**.

## Favoritos

1. Marca una película o serie con **☆ Añadir a favoritos** en su ficha, o con la ☆ que aparece al pasar el ratón por su carátula en la portada.
2. En la portada (primera página de Novedades) verás el panel **«Tus favoritos»**, ordenado por la última actualización de cada uno. Para quitar uno, pulsa su ★.
3. En los ajustes, pestaña **Favoritos**, puedes:
   - elegir **dónde se guardan**: en tu cuenta del navegador (sincronizados entre ordenadores) o solo en este navegador. Al cambiar, se mueven solos;
   - activar o desactivar el **aviso de novedades** de la portada (se comprueba una vez al día al abrirla); los capítulos nuevos de las series, listos para mandar, están en [⭐ Novedades](#novedades-de-tus-favoritos);
   - ver la lista, quitar favoritos, **exportarlos** a un archivo o **importarlos**.

En Firefox, para que se sincronicen entre ordenadores tienes que tener activada la sincronización de complementos en tu cuenta de Firefox.

## ¿Qué veo esta noche?

El botón **🎲 ¿Qué veo esta noche?** de la barra de Hispashare te propone películas una a una, como en Tinder:

- Tus gustos salen de tu **Plex, Jellyfin, Emby o Kodi**: géneros, directores y décadas de tus películas. Lo que has visto y lo que has puntuado alto cuenta más. Cada carta te dice a qué películas tuyas se parece («Se parece a Hero (2002) y Tigre y dragón (2000), que has visto»): con clave de TMDB, según sus recomendaciones; sin ella, las de tu biblioteca del mismo director o de los mismos géneros y época. Primero salen las que se parecen a algo tuyo.
- Las cartas salen de todo el catálogo de películas de Hispashare, empezando por los géneros que más te gustan, y nunca te propone lo que ya tienes. Puedes filtrar por género, nota mínima y año (1990+, 2000+, 2010+ o 2020+).
- **←** paso, **↑** favorito, **→** lo quiero (también arrastrando la carta con el ratón o el dedo). «Lo quiero» te deja descargarla ya eligiendo la calidad (NAS, descarga remota, eMule o copiar), guardarla en **📋 Para luego** o abrir la ficha. **↶ Atrás** (o Retroceso) vuelve a la carta anterior deshaciendo lo que hiciste con ella, tantas veces como quieras, aunque recargues la página. Si cierras sin descargar, la película vuelve.
- Dos interruptores: **Según mi Plex** (apagado, las propuestas no se basan en tu biblioteca, solo en la nota y los filtros) e **Incluir las que ya tengo** (también salen películas que ya tienes, marcadas con «Ya la tienes» o «Ya la has visto»).
- Las que pasas no vuelven a salir; en los ajustes (pestaña **🎲 Qué veo esta noche**) puedes verlas y recuperarlas, igual que la lista «Para luego».

## Búsquedas: ¿lo tengo ya?

Con Plex, Jellyfin, Emby o Kodi conectados, cada resultado de una búsqueda dice si ya lo tienes y en qué calidad («● En tu Plex · 1080p x265»), y si en Hispashare hay una versión mejor que la tuya, hasta tu calidad preferida («● En tu Plex en 720p · hay 1080p»). Solo en las búsquedas: en los listados serían demasiadas consultas a tu servidor.

## Tráileres y valoraciones

Cada ficha tiene un botón **▶ Ver tráiler**. Sin configurar nada, busca el tráiler en YouTube. En los ajustes (pestaña **🎬 Tráileres y notas**) puedes poner dos claves gratuitas y opcionales:

- **[TMDB](https://www.themoviedb.org/settings/api):** la cabecera de la ficha usa una imagen horizontal de fondo, el tráiler se ve encima de la página (en español si lo hay; si YouTube bloquea uno en España, salta solo al siguiente) y se añade la nota de TMDB.
- **[OMDb](https://www.omdbapi.com/apikey.aspx)** (1000 consultas al día): la nota de la crítica de **Rotten Tomatoes**, la de **Metacritic**, los votos de IMDb y los premios («🏆 Ganó 2 Óscar · 18 premios y 25 nominaciones»). En las series, un **mapa de calor** con la nota de IMDb de cada capítulo, temporada a temporada, con el mejor de cada una marcado. Las notas se guardan unos días para no gastar consultas.
  - Cada título se identifica por el enlace a IMDb de la ficha. Si la ficha no lo tiene, se busca por el título original o el español, y solo se acepta si el título coincide y los años encajan (en una serie, cualquier año entre su estreno y su final). Si no hay ninguno claro, no se muestra nada.
  - Encima del mapa de calor pone qué serie se ha usado, con sus años y un enlace a IMDb («Serie: Breaking Bad (2008–2013) · IMDb ↗»), y avisa si se encontró por el título. Lo mismo sale al pasar el ratón por Rotten Tomatoes y Metacritic.

## Peticiones de Seerr

Si tú o tu familia pedís películas y series en [Seerr](https://seerr.dev/), UIspa hace de puente entre Seerr, Hispashare y Download Station:

1. En **Ajustes → 🙋 Seerr** pones la dirección de tu Seerr y su clave de API (Seerr → Ajustes → General), y tu **token de Hispashare** (lo tienes en [hispashare.org/token](https://www.hispashare.org/token/)).
2. UIspa lee las peticiones que aún no están disponibles (pendientes o aprobadas) y busca cada una con la **API oficial de Hispashare** por su código de IMDb, sin adivinar por el título. En las series se queda solo con los capítulos de la temporada pedida.
3. Antes, mira tu Plex, Jellyfin, Emby o Kodi: lo que ya tienes no sale, aunque Seerr no se haya enterado; y en las series a medias solo ofrece los capítulos que te faltan («te faltan 3 de 10»).
4. En la barra de arriba sale **🙋 Peticiones** con un contador de las que ya están en Hispashare. Al abrirla ves cada petición (quién la pidió y cuándo) con la versión de tu calidad ya elegida (★); puedes cambiarla en el desplegable.
5. **📥 Mandar al NAS** la envía a Download Station como siempre (con la carpeta, la comprobación y los reintentos). Si además tienes configurada la descarga remota (aMule, aMuTorrent, Rucio, Mularr) o eMule, salen en el menú **▾** de al lado; si no tienes NAS, el botón grande es el primero de ellos. Solo el NAS y la descarga remota la marcan como «Enviada», porque son los que confirman que han recibido los enlaces. Lo que aún no está en Hispashare se queda como «Todavía no está» y se vuelve a mirar cada media hora.

**Sin abrir Hispashare:** con la [búsqueda en segundo plano](#búsqueda-en-segundo-plano), el icono de UIspa enseña cuántas peticiones se pueden bajar ya; al pulsarlo se abre «🙋 Peticiones», ya buscado.

En Seerr no se cambia nada: cuando la descarga llega a tu servidor, Seerr marca la petición como disponible (y avisa a quien la pidió) y desaparece sola de la lista.

El token es personal y se guarda solo en tu navegador.

## Novedades de tus favoritos

Las **series** que tienes en favoritos se vigilan solas: **⭐ Novedades**, en la barra de arriba, enseña los capítulos nuevos que hay en Hispashare y aún no tienes.

- Cuentan la temporada del favorito y las siguientes (si marcaste la temporada 4, no salen la 1, la 2 ni la 3).
- Solo los capítulos que no están en tu Plex, Jellyfin, Emby o Kodi ni has mandado ya, y solo en tu calidad preferida (si la tienes elegida en Apariencia).
- Cada serie sale con la versión ya elegida y los capítulos que trae («4x08, 4x09 y 4x10»): **📥 Mandar al NAS** (o el destino del menú ▾), **📋 Copiar** o **Ahora no**, que la descarta hasta que salga algún capítulo más.
- Las películas no avisan: una película que ya tienes no tiene capítulos nuevos.

Hace falta el token de Hispashare (Ajustes → 🙋 Seerr). Con la búsqueda en segundo plano, el icono de UIspa suma las series con novedades y las peticiones listas; al pulsarlo se abre Novedades (o Peticiones, si solo hay de esas).

## Búsqueda en segundo plano

Peticiones y Novedades se buscan solas cada hora (o cada 3 o 6 horas, o nunca: **Ajustes → 🙋 Seerr → Búsqueda en segundo plano**), aunque no tengas Hispashare abierto, y el icono de UIspa enseña en verde cuánto hay para bajar. Si alguna descarga ha fallado en el NAS, el icono enseña eso primero, en rojo.

Está pensada para gastar lo mínimo de la API de Hispashare, cuyo límite de consultas por hora compartes con cualquier otro programa que use tu token (como [hispashare-torznab](https://github.com/ahhhv/hispashare-torznab)):

1. En cada pasada pide solo el **listado de lo último actualizado** en Hispashare (casi siempre una consulta).
2. Consulta en detalle únicamente lo que coincide con tus peticiones o tus favoritos; lo demás se recalcula con lo ya guardado (qué tienes en el servidor, qué has mandado), sin preguntar.
3. Si la API dice que quedan pocas consultas en esa hora, se salta la pasada.

Nunca lee las páginas de la web: solo usa la API oficial con tu token. Con «Nunca», todo funciona igual, pero solo se busca al abrir Hispashare.

## Envíos

**🕘 Envíos**, en la barra de arriba, es el historial de lo que has mandado al NAS y a la descarga remota en los últimos 30 días: desde la ficha, Peticiones, Novedades o ¿Qué veo esta noche?, con la carpeta o el cliente de destino.

- **Cómo va cada uno**, preguntándoselo a Download Station o a tu descarga remota (aMule, aMuTorrent, Rucio o Mularr): en cola, bajando (con el porcentaje), en pausa, terminado o con fallos. Lo que ya no está en su lista se busca en tu servidor multimedia: «📺 Ya en Plex».
- **↻ Reintentar** lo que ha fallado, con la misma carpeta.
- Filtros (En marcha, Con fallos, Terminado); mientras haya algo bajando, se actualiza solo.
- **✕** quita un envío de la lista y **🗑 Vaciar**, todos (no se toca nada en el NAS ni en el cliente).

## Copia de seguridad

En los ajustes, pestaña **💾 Copia de seguridad**, puedes **exportar** toda la configuración de UIspa a un archivo e **importarla** en otro navegador u ordenador (de Chrome a Firefox, por ejemplo). Va todo: apariencia, calidad preferida, servidores, NAS (con la carpeta de cada serie y las recientes), descarga remota, favoritos y las listas de «¿Qué veo esta noche?».

- Las contraseñas y claves (NAS, descarga remota, Plex, Jellyfin, Emby, Kodi, Seerr, Hispashare, TMDB y OMDb) solo van si marcas **Incluir contraseñas y claves**, y entonces van **cifradas con una contraseña que eliges** (AES-GCM, clave derivada con PBKDF2). Al importar te la pide; sin ella, la copia se importa igual pero sin las claves, y se quedan las que ya tengas en ese navegador. Las copias de versiones anteriores, con las claves sin cifrar, se siguen pudiendo importar.
- Importar **sustituye** la configuración, los favoritos y las listas de ese navegador por los del archivo. Después te pide con un clic los permisos para conectar con tus servidores.

## Privacidad

- UIspa no recoge ni envía datos a ningún servidor propio ni de terceros. En Firefox lo declara así en su instalación (`data_collection_permissions: none`).
- Solo se comunica con Hispashare, para obtener los enlaces que ya ofrece la web, con tu servidor Plex, Jellyfin, Emby o Kodi, tu NAS Synology y tu descarga remota (aMule, aMuTorrent, Rucio o Mularr) si los configuras.
- Los favoritos se guardan donde elijas: en el almacenamiento sincronizado del navegador (viajan con tu cuenta de Firefox o de Google) o solo en tu navegador. Nunca van a ningún servidor de UIspa.
- Las direcciones, credenciales y contraseñas se guardan únicamente en tu navegador; la contraseña del NAS viaja en el cuerpo de la petición, nunca en la dirección. Las consultas salen de la extensión, no de la página, así que la web nunca las ve; los scripts que UIspa mete en Hispashare tampoco leen las claves, y las órdenes de probar conexiones solo se aceptan desde la página de ajustes. Si una dirección va por `http` fuera de tu red de casa (donde la contraseña viajaría sin cifrar), los ajustes lo avisan. Del servidor solo se usan el tamaño y la resolución de los archivos, nunca sus rutas.

## Permisos

| Permiso | Para qué |
|---|---|
| Acceso a `hispashare.org` / `hispashare.com` | Aplicar el rediseño y añadir los botones (y, con tu token, la API de Hispashare) |
| `alarms` | Comprobar los envíos al NAS y la búsqueda en segundo plano aunque cierres la pestaña |
| `clipboardWrite` (y `offscreen` en Chrome) | Copiar enlaces al portapapeles, también desde atajos y menús |
| `contextMenus` | Opciones del menú del botón derecho |
| `storage` | Guardar la configuración, la apariencia y los favoritos (en tu navegador o sincronizados con tu cuenta, según elijas) |
| Acceso opcional a la dirección de tu servidor o NAS | Solo se pide si configuras Plex, Jellyfin, Emby, Kodi, Seerr, Synology o una descarga remota, y únicamente para esa dirección |
| Acceso opcional a `api.themoviedb.org` | Solo si pones una clave de TMDB para los tráileres |
| Acceso opcional a `www.omdbapi.com` | Solo si pones una clave de OMDb para las valoraciones |

En Firefox (desde la 5.0, con Manifest V3) el acceso a Hispashare se puede quitar en los ajustes de complementos; si falta, los ajustes de UIspa lo avisan con un botón para volver a darlo.

## Estructura

```
src/               Código de la extensión (lo único que se edita)
scripts/build.js   Genera chrome/, firefox/ y safari/ a partir de src/
chrome/            Extensión para Chrome (Manifest V3), generada
firefox/           Extensión para Firefox (Manifest V3, firmada por Mozilla), generada
safari/            Extensión para Safari (experimental), generada
build-safari.sh    Genera el proyecto de Xcode de la versión de Safari
tests/             Pruebas con todos los servicios simulados
updates.json       Aviso de actualizaciones para Firefox
```

Las tres versiones salen del mismo código de `src/`; `scripts/build.js` les pone a cada una su manifiesto (a partir de `src/manifest.json`, donde está la versión) y lo suyo: en Chrome y Safari el segundo plano se carga con `sw.js`; en Firefox, desde el manifiesto; Chrome lleva además el documento offscreen para copiar al portapapeles.

| Archivo | Función |
|---|---|
| `manifest.json` | Definición de la extensión |
| `theme-early.js`, `theme.js`, `theme.css` | Rediseño de la web: apariencia, scroll infinito, versiones plegables y temporadas |
| `content.js`, `content.css` | Botones de copiar, eMule, descarga remota y NAS (también «los que faltan») y avisos |
| `media.js` | Marcas de Plex, Jellyfin, Emby o Kodi en las fichas (y ▶ Ver en Kodi) |
| `background.js` | Segundo plano común: atajos, menús, botón de la barra y portapapeles |
| `media-bg.js`, `plex-bg.js`, `jellyfin-bg.js`, `kodi-bg.js` | Consultas al servidor multimedia (`jellyfin-bg.js` sirve para Jellyfin y Emby) |
| `synology-bg.js` | Envío de enlaces a Download Station y exploración de carpetas |
| `amule-bg.js` | Envío de enlaces a la descarga remota (aMule, aMuTorrent, Rucio o Mularr) |
| `favorites.js` | Favoritos: estrellas, fila de la portada y aviso de novedades |
| `discover.js`, `discover.css` | ¿Qué veo esta noche? (cartas tipo Tinder) y estilos del tráiler |
| `trailer.js`, `tmdb-bg.js` | Botón del tráiler en la ficha y conexión opcional con TMDB |
| `ratings.js`, `omdb-bg.js` | Más valoraciones en la ficha (TMDB, Rotten Tomatoes, Metacritic, premios) y mapa de calor de capítulos (OMDb) |
| `peticiones.js`, `seerr-bg.js`, `hispashare-bg.js` | «🙋 Peticiones»: lo pedido en Seerr, buscado en Hispashare y listo para mandar al NAS |
| `novedades.js` | «⭐ Novedades»: capítulos nuevos de las series favoritas |
| `envios.js`, `envios-bg.js` | «🕘 Envíos»: historial de lo mandado y su estado en Download Station o la descarga remota |
| `busqueda-bg.js` | Búsqueda en segundo plano de Peticiones y Novedades (listado de lo actualizado, cupo de la API) y número del icono |
| `core.js` | Funciones comunes a la página y al segundo plano: calidad de cada versión, búsqueda de las peticiones y de las novedades |
| `plex-search.js` | En las búsquedas, si ya lo tienes en tu servidor y en qué calidad |
| `immersive.css`, `spotlight.js` | Diseño Inmersivo y su buscador tipo Spotlight |
| `setup-bg.js` | Asistente al instalar, número del icono y qué está configurado (sin pasar las claves a la página) |
| `offscreen.html`, `offscreen.js`, `offscreen-bg.js` | Solo Chrome: copia al portapapeles desde el segundo plano |
| `options.html`, `options.js`, `options.css` | Página de ajustes y asistente de configuración |

## Limitaciones

- Depende del HTML de Hispashare: si la web cambia su estructura, el rediseño o los botones pueden dejar de funcionar.
- La coincidencia exacta con el servidor se basa en el tamaño que muestra la web, redondeado a dos decimales. Si renombras o recomprimes un archivo, aparecerá como «≈» u «otra calidad».

## Novedades

**5.0.5**
- **🕘 Envíos:** «Vaciar» ahora es «Vaciar terminados» y solo quita los envíos terminados (los terminados, los que ya están en tu servidor y los que ya no aparecen en la descarga). Lo que sigue bajando o ha fallado se queda en la lista. El botón dice cuántos va a quitar y se apaga si no hay ninguno.

**5.0.4**
- Adiós al desplazamiento lateral de la página. La web de Hispashare da al cuerpo de la página el ancho de la ventana *incluida* la barra de desplazamiento vertical, así que con barras siempre visibles (Firefox en Mac con esa opción, Windows) se salía unos píxeles de lado.

**5.0.3**
- **✨ Novedades manda la versión que sigues:** si una serie tiene varias versiones (por ejemplo WEB-DL x264 y WEBRip x265), ahora va primera la que ya tienes en tu servidor, marcada «✓ La tuya»: la de los mismos archivos que tienes; si no, la de tu resolución y códec; si no, la última que mandaste de esa serie. Si el capítulo nuevo aún no ha salido en tu versión, avisa igual pero lo dice.
- Un capítulo ya mandado en una versión no vuelve a salir como nuevo en otra.

**5.0.2**
- **🔥 Popular:** ahora sí salen los títulos enteros. Hispashare los manda recortados («Tulsa King (Temp...») y la 5.0.1 los enseñaba tal cual; ahora se coge el nombre completo que la web guarda aparte.

**5.0.1**
- **🔥 Popular:** ahora es una lista numerada, un título por línea y entero (sin cortar), con la temporada o el año aparte a la derecha. Si no caben todos, se desplaza dentro del menú.
- **Toque navideño:** del 1 de diciembre al 6 de enero, gorro de Navidad en el logo de Hispashare y en el icono de UIspa de la barra del navegador. Pasadas las fiestas se quita solo; si no te gusta, se quita en Ajustes → Apariencia.

**5.0.0**
- **⭐ Novedades** (barra de arriba): los capítulos nuevos de las series de tus favoritos que hay en Hispashare y aún no tienes, en tu calidad, contando desde la temporada actual (la última de la que tienes algo en Plex, Jellyfin, Emby o Kodi; si no tienes nada, la última publicada). Se mandan de un clic, o «Ahora no» hasta que salga algo más.
- **🕘 Envíos** (barra de arriba): historial de 30 días de lo mandado al NAS o a la descarga remota, con cómo va cada uno según Download Station, aMule, aMuTorrent, Rucio o Mularr (bajando con su porcentaje, terminado, con fallos…), «📺 Ya en Plex» cuando ha llegado y **↻ Reintentar** lo que ha fallado.
- **Búsqueda en segundo plano** (Ajustes → 🙋 Seerr): cada hora (o cada 3 o 6, o nunca) busca tus peticiones y las novedades de tus favoritos aunque no tengas Hispashare abierto, y el icono de UIspa enseña en verde cuánto hay para bajar; al pulsarlo se abre. Gasta muy poco cupo de la API: pide solo el listado de lo último actualizado y consulta lo que coincide con lo tuyo; si quedan pocas consultas, se salta la pasada. Nunca lee la web.
- **🙋 Peticiones:** busca con la **API oficial de Hispashare** por el código de IMDb (hace falta tu token, en Ajustes → 🙋 Seerr), ya no salen las que tienes en tu servidor aunque Seerr no se haya enterado, en las series solo ofrece los capítulos que te faltan y encuentra también los conciertos. Además del NAS, la descarga remota y eMule en un menú **▾**.
- **Barra de arriba:** se compacta sola para caber en una fila (con los menús, tu usuario y los botones nuevos); si no cabe, pasa a dos filas ordenadas.
- **Seguridad:** la copia de seguridad con claves va **cifrada con una contraseña**; la web de Hispashare ya no ve tus claves; las órdenes de probar conexiones solo se aceptan desde los ajustes; y los ajustes avisan si una dirección va por `http` fuera de tu red de casa.
- **Firefox** pasa a Manifest V3, como Chrome. Si en algún momento falta el permiso para entrar en Hispashare, los ajustes lo avisan con un botón para darlo.
- Arreglado: cada actualización borraba la clave de TMDB; tras actualizar, la pantalla se quedaba en negro (Firefox) o los botones no hacían nada (Chrome), y ahora la página se recarga sola; la vigilancia del NAS podía perder un envío mandado mientras reintentaba otro; los packs «1x01-02» contaban como tuyos teniendo solo el primero; los favoritos se daban por guardados aunque no cupieran en la cuenta del navegador (ahora avisa); «hace 5 minutos» se leía como 5 meses.

**4.9.0**
- **🙋 Peticiones de Seerr:** si pedís películas y series en Seerr, UIspa busca cada petición en Hispashare (confirmándola por su código de IMDb y, en las series, solo los capítulos de la temporada pedida) y te la deja lista para mandarla al NAS con la versión de tu calidad. Un contador en la barra de arriba te dice cuántas ya están en Hispashare. Se configura en Ajustes → 🙋 Seerr; en Seerr no se toca nada.
- **Notas de los capítulos:** encima del mapa de calor pone de qué serie son («Serie: Breaking Bad (2008–2013) · IMDb ↗») y avisa si se ha encontrado por el título. Cuando la ficha no enlaza a IMDb, solo se acepta una serie cuyo título y años encajen; si no hay ninguna clara, no se muestra nada.
- Arreglado: en Ajustes → Apariencia faltaba el diseño «Inmersivo», y guardar desde ahí borraba algunas opciones del menú ◐.

**4.8.2**
- **La comprobación del NAS vigila 15 minutos:** algunas descargas pasan a «Error» al rato de empezar, no nada más crearlas. Ahora UIspa las vigila durante 15 minutos (aunque cierres la pestaña) y reintenta las que fallen.
- Arreglado: volver a mandar algo que estaba en «Error» en Download Station daba «El NAS respondió con el error 409». Ahora UIspa borra antes la que estaba en error; y si ya se está bajando o ha terminado, no la reenvía y te avisa.
- Pide el permiso «alarms» del navegador, para poder seguir vigilando con la pestaña cerrada (no muestra ningún aviso al actualizar).

**4.8.1**
- **Envíos al NAS más fiables:** Download Station a veces deja alguna descarga eD2k en «Error» nada más crearla, al azar. Ahora UIspa comprueba durante el minuto siguiente cómo han quedado las que has enviado y reintenta solo las que fallan (hasta 3 veces). Abajo a la derecha ves cómo va y, si alguna sigue fallando, cuál es y un botón **↻ Reintentar**; si has cerrado la pestaña, el icono de UIspa lo marca en rojo.

**4.8.0**
- **Diseño Inmersivo** (Ajustes → Apariencia, solo en ordenador): portada con los destacados en un carrusel 3D que tiñe la cabecera con los colores de cada carátula, filas de «Novedades», «★ En tu calidad» y «Se parece a lo que ves», y ficha con la cabecera a todo lo ancho. Incluye un **buscador tipo Spotlight**: pulsa **/** en cualquier página y salen resultados mientras escribes.
- **¿Lo tengo ya?** en las búsquedas: cada resultado dice si está en tu Plex, Jellyfin, Emby o Kodi y en qué calidad («● En tu Plex · 1080p x265»), y avisa si en Hispashare hay una versión mejor que la tuya («● En tu Plex en 720p · hay 1080p»).
- **Más valoraciones en la ficha:** nota de TMDB y, con una clave gratuita de OMDb (opcional), Rotten Tomatoes, Metacritic, votos de IMDb y premios. En las series, **mapa de calor** con la nota de cada capítulo por temporada.
- **¿Qué veo esta noche?:** interruptores «Según mi Plex» (para que no se base en tu biblioteca) e «Incluir las que ya tengo».
- **Emby y Kodi** como servidores, además de Plex y Jellyfin. Con Kodi, lo que ya tienes se pone a reproducir desde la ficha con **▶ Ver en Kodi** (y ▶ en cada episodio). Ninguno de los dos se ha probado aún con la biblioteca de un usuario real: si algo no va, avisa.
- **Copia de seguridad** (Ajustes → 💾 Copia de seguridad): exporta toda la configuración a un archivo e impórtala en otro navegador. Las contraseñas y claves solo van si lo marcas.
- La pestaña de los ajustes «Plex / Jellyfin» pasa a llamarse **Servidor multimedia**.
- Arreglado: los desplegables de bibliotecas en Ajustes → Descargas → NAS podían salir vacíos; ahora se cargan aunque el servidor tarde en leer todo el catálogo y, si no se puede, dicen por qué.

**4.7.1**
- ¿Qué veo esta noche? sin Plex ni Jellyfin: ya no lee una docena de páginas de Hispashare de golpe cada vez que se le acaban las cartas; ahora pide solo las que hacen falta.

**4.7.0**
- **🎲 ¿Qué veo esta noche?** (botón en la barra de arriba): películas una a una, tipo Tinder, según lo que tienes y has visto en Plex o Jellyfin. Cada carta dice a qué películas tuyas se parece y nunca te propone lo que ya tienes. ← paso, ↑ favorito, → lo quiero (descargarla eligiendo la calidad, guardarla en «Para luego» o abrir la ficha) y ↶ Atrás para volver tantas cartas como quieras. Filtros de género, nota y año. Las descartadas y la lista «Para luego» se ven en los ajustes.
- **▶ Ver tráiler** en cada ficha. Con una clave gratuita de TMDB (opcional), cabecera con imagen horizontal de fondo y el tráiler sin salir de la página, en español si lo hay; si YouTube bloquea uno en España, salta solo al siguiente. Sin clave, busca el tráiler en YouTube.

**4.6.0**
- **Mularr** en la descarga remota: con su clave de API y sus categorías. Como Mularr da por bueno cualquier enlace aunque aMule lo rechace, UIspa comprueba después que cada descarga ha entrado de verdad y avisa de cuántas ya estaban y cuántas ha rechazado aMule.

**4.5.1**
- **Presets de calidad preferida:** Apple TV, Smart TV, Fire TV Stick, Fire TV Stick 4K Max, Chromecast con Google TV, Nvidia Shield, Kodi, móvil, NAS sin conversión por hardware, ahorrar espacio, equilibrado y máxima calidad. Cada uno explica por qué; si retocas las casillas pasa a «Personalizado».

**4.5.0**
- **Calidad preferida:** en Ajustes → Apariencia marcas resolución, origen y códec (o pulsas «Recomendado para Apple TV + NAS Synology») y en cada ficha se resaltan con «★ Tu calidad» las versiones que encajan.

**4.4.2**
- **Títulos nuevos en su biblioteca:** lo que aún no está en Plex/Jellyfin se abre en la biblioteca elegida en Ajustes → Descargas → NAS (una para series y otra para películas), en vez de en la última carpeta usada.
- **Serie nueva:** propone una carpeta con su nombre y pregunta antes de crearla («Crear y enviar», «Enviar a la biblioteca» o «Volver»). También se pregunta al enviar a cualquier carpeta que no exista.
- Todas las bibliotecas salen como atajos 📺 con su nombre (antes solo las 4 primeras).

**4.4.0**
- **Carpeta del NAS según Plex / Jellyfin:** si la serie ya está en tu biblioteca, el recuadro de Download Station se abre en su carpeta; las películas, en la carpeta de tu biblioteca de películas. Funciona aunque el servidor vaya en Docker: UIspa averigua la equivalencia de rutas (o se puede escribir en Ajustes → Descargas → NAS).
- «Recordar esta carpeta» sale desmarcada, salvo que la serie ya tuviera una guardada. Enlace «Ver guardadas» en el propio recuadro.
- El número de carpetas recientes que se ofrecen se elige en Ajustes (0 para ninguna).

**4.3.2**
- Arreglado: «Nueva carpeta» en el recuadro del NAS fallaba siempre con «El NAS respondió con el error 101». Ahora crea la carpeta (los nombres no pueden llevar comas).

**4.3.1**
- **Carpeta del NAS por serie:** la carpeta que eliges al enviar a Download Station se recuerda para esa serie (y sus otras temporadas); la próxima vez el recuadro se abre directamente ahí. Se pueden ver y olvidar en Ajustes → Descargas → NAS.
- Si al NAS, a Plex/Jellyfin o a la descarga remota les falta el permiso del navegador, ahora se dice claramente y cómo arreglarlo.
- Arreglado: desconectar un servicio (aMule, Plex, Jellyfin o el NAS) quitaba el permiso a los demás que estuvieran en el mismo equipo.

**4.3.0**
- **Diseños del listado:** además de la rejilla, **Streaming**, **Lista** compacta y **Revista**. Se eligen en el botón ◐ o en Ajustes → Apariencia.
- **Filtro rápido** por tipo encima del listado (películas, series, documentales, música), con contador y carga automática de más páginas si hace falta.
- **Favoritos por última actualización:** cada favorito muestra cuándo se publicó su último enlace y el panel se ordena por eso. Las novedades se detectan mejor, también sin entrar en cada ficha.
- Las tarjetas de favoritos son las mismas que las del listado y siguen el tamaño de carátulas y de texto.
- **Botones también arriba:** en versiones con muchos capítulos, las filas de Copiar, eMule / aMule, descarga remota y NAS (y «Seleccionar todos») salen también encima de la lista, para no tener que bajar hasta el final.
- Se quitan los botones pequeños de cada capítulo (📋 ▶ 🐳 📥): ahora se marcan los capítulos y se usa «Seleccionados». Alt+clic en el nombre sigue copiando su enlace.
- Streaming con tema claro: la cabecera destacada es clara y se lee bien.
- El icono de UIspa en la barra del navegador abre ahora los **ajustes de la extensión** (antes copiaba todos los enlaces de la página; eso sigue en el menú del botón derecho y con `Alt+Shift+C`).
- Arreglado: con algunos diseños el scroll infinito podía quedarse parado.

**4.2.0**
- **Rucio:** la descarga remota (antes «aMule remoto») admite también Rucio, el cliente P2P con acceso a la red Kad de eMule, con usuario y contraseña opcionales si está detrás de un proxy. La fila 🐳 pasa a llamarse **Descarga remota**.
- **Ajustes en pestañas:** Apariencia, Plex / Jellyfin, Descargas (en este ordenador, NAS Synology y descarga remota) y Favoritos, con un punto verde en lo que está conectado.
- Si te equivocas de opción o de puerto (aMule, aMuTorrent o Rucio), los ajustes te dicen cuál elegir.

**4.1.0**
- **aMule remoto:** nueva fila 🐳 para mandar los enlaces a un aMule en Docker, en un NAS o en otro ordenador, todos de golpe. Funciona con aMule 3.1 o posterior directamente (amuleapi) o a través de aMuTorrent, con elección de categoría. Nuevo paso en el asistente.
- La fila ▶ pasa a llamarse **eMule / aMule**: también sirve con aMule en el mismo ordenador.

**4.0.0**
- **Enviar a eMule:** botones ▶ en cada capítulo y «Seleccionados» / «Todos» en cada versión, que mandan todos los enlaces de un clic. Funciona también en Chrome y demás navegadores Chromium, incluido el botón «Ejecutar enlaces» de la web. Se pueden ocultar en los ajustes.
- Los botones de cada versión se ordenan en filas: los de la web, 📋 Copiar, ▶ eMule y 📥 NAS, cada uno con su color.
- En la ficha, los premios salen aparte de la sinopsis, como en la web original.
- Arreglado: en series con una temporada en emisión con un solo capítulo no salían las pestañas de temporada.

**3.6.1**
- Las versiones de la temporada que se muestra salen desplegadas al entrar en la ficha (si pliegas una, se queda plegada).

**3.6.0**
- Al abrir la ficha de una serie con varias temporadas, se muestra directamente la última.
- Las listas de capítulos se ajustan mejor: las columnas extra (por ejemplo, las de administración) ya no separan los botones y casillas del nombre.
- Se quita el calendario de próximos capítulos (TVmaze / TMDb). Al actualizar se borran sus ajustes, incluida la clave de TMDb si la habías puesto.

**3.5.1**
- Arreglado: en Firefox no aparecía la fila de favoritos en la portada.

**3.5.0**
- **Favoritos:** marca películas y series con ☆ en su ficha o en las carátulas; aparecen en un panel destacado arriba de la portada, con aviso de versiones o capítulos nuevos. Eliges si guardarlos en tu cuenta del navegador (sincronizados) o solo en este navegador, y se pueden exportar e importar.

**3.4.0**
- **Calendario de capítulos:** en las fichas de series, los próximos capítulos en gris con su fecha de emisión, y junto al título cuándo sale el siguiente. Usa TVmaze sin configurar nada, o TMDb (con títulos en castellano) si pones tu clave en los ajustes.
- **Asistente de configuración:** se abre al instalar y desde los ajustes; guía paso a paso por la apariencia, Plex o Jellyfin, el NAS y el calendario.

**3.3.0**
- Nuevas tarjetas en la portada, idea y diseño de MrUriosXD: datos sobre la carátula, color e icono por tipo, etiqueta de temporada y géneros en chips. Con el tema claro, el degradado es blanco y el texto oscuro.
- Nuevo ajuste «Título y datos» para el tamaño del texto de las tarjetas.
- Plex y Jellyfin distinguen también el códec (x264 / x265): el resumen de cada versión indica si tienes esa misma versión, la misma calidad u otra calidad.
- Mejor adaptación de la cuadrícula y de los ajustes al móvil.

La versión 3.2.0 no se llegó a publicar: sus cambios están incluidos aquí.

**3.1.0**
- **Lo que te falta:** en cada versión de una serie, «📋 Copiar los que faltan» y «📥 Al NAS (faltan N)» copian o envían solo los capítulos que no tienes en Plex ni en Jellyfin.
- **Descargas ordenadas:** cada versión aparece plegada con un resumen (archivos, tamaño total, calidad, ripeador, fecha y si la tienes entera) y se abre con un clic. En series con varias temporadas, pestañas para ver solo una; las incompletas llevan un punto rojo.
- **Scroll infinito** en la portada y las búsquedas (se puede desactivar).
- **Tema claro y automático**, y carátulas pequeñas, medianas o grandes. Se elige en el nuevo menú ◐ de la barra o en la sección **Apariencia** de los ajustes.
- **Crear carpetas en el NAS** desde el explorador al enviar (＋ Nueva carpeta).
- Instrucciones del NAS: hay que iniciar sesión una vez en DSM con el usuario creado y elegir una carpeta por defecto en Download Station; si no, las descargas pueden quedarse en «Finalizando» o dar error.
- Arreglado el botón «✨ Vista moderna» del diseño original, que se veía transparente.

Las versiones 2.2.2 y 3.0.0 no se llegaron a publicar: sus cambios están incluidos aquí.

**2.2.1**
- Portada más limpia: al pasar el ratón por una carátula ya no aparecen la sinopsis ni las calidades.
- Las notas de cada versión (temporada, montaje, reescalado…) se ven en un recuadro en lugar del globo ovalado.
- En la ficha, los comentarios vuelven a estar justo debajo de la información principal, como en la web original.

**2.2.0**
- Al enviar al NAS puedes explorar sus carpetas y elegir el destino (requiere permiso de File Station para el usuario).

**2.1.0**
- Envío de enlaces a Synology Download Station, eligiendo la carpeta en cada envío.
- Si hay dos copias de UIspa instaladas a la vez, ya no se estorban: solo trabaja una.
- El permiso para acceder a tu servidor se pide sin puerto (necesario en Safari).

**Safari (experimental)**
- Nueva versión para Safari que se compila en tu Mac con Xcode (`build-safari.sh`).

**2.0.0**
- Primera versión pública para Firefox, firmada por Mozilla y con actualizaciones automáticas.
- Chrome y Firefox en el mismo repositorio (`chrome/` y `firefox/`).
- Plex y Jellyfin a la vez, con una marca por servidor.

**1.x** (solo Chrome)
- Rediseño de Hispashare y botones para copiar enlaces ed2k.
- Integración con Plex y Jellyfin, distinguiendo qué versión tienes.
- Soporte para fichas de películas.

## Desarrollo

Para probar cambios sin empaquetar:

- **Chrome:** `chrome://extensions` → **Modo de desarrollador** → **Cargar descomprimida** → carpeta `chrome/`. Tras cada cambio, pulsa ↻.
- **Firefox:** `about:debugging` → **Este Firefox** → **Cargar complemento temporal** → archivo `firefox/manifest.json`. Se quita al cerrar Firefox.

Todo se edita en `src/`. Después, `node scripts/build.js` genera las tres carpetas (con `--check` solo comprueba que estén al día con `src/`). Las carpetas generadas se suben al repositorio, así que instalar y publicar no cambian.

- **Safari:** con Safari 26 o posterior puedes probar sin Xcode en **Ajustes → Desarrollador → Añadir extensión temporal** → carpeta `safari/`. Se quita al cerrar Safari.

### Pruebas

En `tests/` hay pruebas de la extensión de Chrome con todos los servicios simulados (la web y la API de Hispashare, Seerr, Download Station, Plex y aMuTorrent; datos inventados): Peticiones, Novedades, Envíos, la búsqueda en segundo plano (consultas a la API y cupo), los reintentos del NAS, las marcas de la ficha, los ajustes y la copia cifrada, los favoritos y las actualizaciones.

```
cd tests
npm install
npx playwright install chromium
npm test            # las pruebas
npm run check       # carpetas al día con src/ + lint de Firefox + pruebas
```

### Publicar una versión nueva

1. Sube el número de versión en `src/manifest.json`, ejecuta `node scripts/build.js` y pasa `npm run check` en `tests/`.
2. Empaqueta Firefox: comprime el **contenido** de `firefox/` (no la carpeta) en un `.xpi`. Súbelo a firmar en [addons.mozilla.org](https://addons.mozilla.org/developers/) → UIspa → **Upload a New Version**, y descarga el firmado.
3. Empaqueta Chrome: comprime la carpeta `chrome/` renombrada a `UIspa` como `UIspa-chrome.zip`.
4. Crea una Release con la etiqueta `X.Y.Z` (sin «v», por ejemplo `5.0.5`) y adjunta `UIspa-chrome.zip` y el firmado renombrado a `UIspa-firefox.xpi`.
5. Añade la versión a `updates.json`, con el enlace a esa Release. Hasta que no lo hagas, Firefox no la instalará automáticamente.

## Licencia

[MIT](LICENSE): puedes usar, modificar y redistribuir el código citando la autoría.
