// UIspa · solo Chrome: copiar al portapapeles desde el service worker, que no
// tiene acceso a él en Manifest V3, mediante un documento offscreen (offscreen.html).
(() => {
  let creating = null;
  globalThis.__uispaOffscreenCopy = async (text) => {
    if (!(await chrome.offscreen.hasDocument())) {
      creating ||= chrome.offscreen.createDocument({ url: "offscreen.html", reasons: ["CLIPBOARD"], justification: "Copiar los enlaces ed2k al portapapeles" })
        .finally(() => { creating = null; });
      await creating;
    }
    const r = await chrome.runtime.sendMessage({ target: "uispa-offscreen", action: "copy", text });
    return !!r?.ok;
  };
})();
