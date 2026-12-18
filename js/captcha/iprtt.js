// IPRTT uses a different image format from the VTOP bitmap readers.
(() => {
  "use strict";
  if (
    location.origin !== "https://iprttcell.vit.ac.in" ||
    location.pathname !== "/user-login"
  )
    return;
  const image = document.getElementById("captchaImage");
  const input = document.getElementById("captcha");
  if (!image || !input) return;
  let generation = 0,
    ownedValue = null,
    timer,
    frame,
    cancelRead;
  const status = document.createElement("small");
  status.setAttribute("role", "status");
  status.style.display = "block";
  input.insertAdjacentElement("afterend", status);
  input.addEventListener("input", (event) => {
    if (event.isTrusted) {
      generation++;
      ownedValue = null;
      cancelRead?.();
      frame?.remove();
      status.textContent = "";
    }
  });
  const read = async () => {
    const current = ++generation;
    cancelRead?.();
    frame?.remove();
    if (input.value && input.value !== ownedValue) return;
    if (input.value === ownedValue) input.value = "";
    ownedValue = null;
    if (!image.complete || !image.naturalWidth) return;
    status.textContent = "VTop+ is reading the CAPTCHA…";
    let port, iframe, cancel;
    try {
      // Read the displayed image. Fetching /captcha again would replace the
      // server challenge and invalidate the image the user can see.
      if (image.naturalWidth !== 200 || image.naturalHeight !== 60)
        throw new Error("Image changed");
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(image, 0, 0);
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data
        .buffer;
      iframe = document.createElement("iframe");
      frame = iframe;
      iframe.hidden = true;
      iframe.src = chrome.runtime.getURL("html/iprtt-ocr.html");
      const answer = await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
          iframe.remove();
          reject(new Error("Timed out"));
        }, 60000);
        const settle = (callback, value) => {
          clearTimeout(timeout);
          callback(value);
        };
        cancel = () => settle(resolve, "");
        cancelRead = cancel;
        iframe.onload = () => {
          const channel = new MessageChannel();
          port = channel.port1;
          port.onmessage = ({ data }) =>
            data.error
              ? settle(reject, new Error("Reader unavailable"))
              : settle(resolve, data.text);
          iframe.contentWindow.postMessage(
            "vtop-iprtt-read",
            new URL(iframe.src).origin,
            [channel.port2],
          );
          port.postMessage(
            { width: canvas.width, height: canvas.height, pixels },
            [pixels],
          );
        };
        document.body.appendChild(iframe);
      });
      if (current !== generation || !input.isConnected || input.value) return;
      if (/^[A-Z0-9]{6}$/.test(answer)) {
        input.value = answer;
        ownedValue = answer;
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
        status.textContent = "";
      } else {
        status.textContent =
          "VTop+ could not read this image. Enter the CAPTCHA or refresh it.";
      }
    } catch (error) {
      console.warn("IPRTT reader unavailable", error.message);
      if (current === generation)
        status.textContent =
          "VTop+ could not read this image. Enter the CAPTCHA manually.";
    } finally {
      port?.close();
      iframe?.remove();
      if (cancelRead === cancel) cancelRead = null;
    }
  };
  const schedule = () => {
    generation++;
    clearTimeout(timer);
    timer = setTimeout(read, 80);
  };
  image.addEventListener("load", schedule);
  new MutationObserver(() => {
    generation++;
    cancelRead?.();
    frame?.remove();
    if (input.value === ownedValue) input.value = "";
    ownedValue = null;
    status.textContent = "";
  }).observe(image, { attributes: true, attributeFilter: ["src"] });
  if (image.complete && image.naturalWidth) schedule();
})();
