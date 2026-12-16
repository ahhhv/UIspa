// Se ejecuta en document_start: activa el tema antes de que se pinte la web
// para evitar el "parpadeo" del diseño antiguo.
(() => {
  // Si hay otra copia de UIspa instalada (p. ej. una versión antigua), solo
  // trabaja la primera que llegó a la página; las demás se apartan.
  {
    const ext = typeof browser !== "undefined" ? browser : (typeof chrome !== "undefined" ? chrome : null);
    const me = ext?.runtime?.id || "uispa";
    const owner = document.documentElement.dataset.uispaOwner;
    if (owner && owner !== me) return;
    document.documentElement.dataset.uispaOwner = me;
  }
  // Al actualizar UIspa, Firefox vuelve a meter la extensión en las pestañas
  // abiertas, que ya tienen el diseño de la versión anterior (con sus scripts
  // parados). Montarlo encima no se puede y la web original ya no está: antes
  // se quedaba la pantalla en negro. Se recarga la página, y en las pestañas de
  // fondo, al volver a ellas (para no recargarlas todas de golpe).
  if (document.getElementById("hcm-root")) {
    let again = false;
    try { again = Date.now() - Number(sessionStorage.getItem("uispa-reload") || 0) < 10000; } catch (_) {}
    if (again) return;   // por si acaso: nunca en bucle
    const go = () => {
      try { sessionStorage.setItem("uispa-reload", String(Date.now())); } catch (_) {}
      location.reload();
    };
    if (document.visibilityState === "visible") go();
    else document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") go(); });
    return;
  }
  let off = false;
  try { off = localStorage.getItem("hcm-off") === "1"; } catch (_) {}
  if (off) return;
  document.documentElement.classList.add("hcm", "hcm-loading");
  // Tema y tamaño de carátulas guardados (copia en localStorage para que no parpadee)
  try {
    const look = JSON.parse(localStorage.getItem("uispa-look") || "{}");
    const light = look.theme === "light" || (look.theme === "auto" && matchMedia("(prefers-color-scheme: light)").matches);
    if (light) document.documentElement.classList.add("hcm-light");
    document.documentElement.dataset.hcmLayout = look.layout || "grid";
    if (look.size) document.documentElement.dataset.hcmSize = look.size;
    if (look.titleSize) document.documentElement.dataset.hcmTitleSize = look.titleSize;
  } catch (_) {}
  // Red de seguridad: si el rediseño falla, se vuelve a mostrar la web original.
  // Los 5 segundos cuentan desde que la página ha terminado de llegar: con la web
  // lenta, antes se perdía el diseño aunque no hubiera fallado nada.
  const net = () => setTimeout(() => {
    if (!document.getElementById("hcm-root")) document.documentElement.classList.remove("hcm", "hcm-loading");
  }, 5000);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", net, { once: true });
  else net();
})();
