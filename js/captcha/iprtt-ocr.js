(() => {
  "use strict";
  const origin = "https://iprttcell.vit.ac.in";
  let busy = false;
  const opening = (binary, width, height) => {
    const clean = new Uint8Array(binary.length);
    for (let y = 0; y < height - 1; y++)
      for (let x = 0; x < width - 1; x++) {
        const i = y * width + x;
        if (
          binary[i] &&
          binary[i + 1] &&
          binary[i + width] &&
          binary[i + width + 1]
        )
          clean[i] = clean[i + 1] = clean[i + width] = clean[i + width + 1] = 1;
      }
    return clean;
  };
  const normalize = (mask, width, left, top, right, bottom) => {
    const output = new Uint8Array(24 * 32);
    for (let y = 0; y < 32; y++)
      for (let x = 0; x < 24; x++) {
        output[y * 24 + x] =
          mask[
            (top +
              Math.min(
                bottom - top,
                Math.floor((y * (bottom - top + 1)) / 32),
              )) *
              width +
              left +
              Math.min(right - left, Math.floor((x * (right - left + 1)) / 24))
          ];
      }
    return output;
  };
  let templates;
  const readGlyphs = (mask, width, height) => {
    const spans = [];
    for (let x = 0; x < width; x++) {
      let count = 0;
      for (let y = 0; y < height; y++) count += mask[y * width + x];
      if (count >= 2) {
        if (!spans.length || x > spans[spans.length - 1].right + 2)
          spans.push({ left: x, right: x });
        else spans[spans.length - 1].right = x;
      }
    }
    const glyphs = spans
      .filter((s) => s.right - s.left >= 2)
      .map((s) => {
        let top = height,
          bottom = 0;
        for (let x = s.left; x <= s.right; x++)
          for (let y = 0; y < height; y++)
            if (mask[y * width + x]) {
              top = Math.min(top, y);
              bottom = Math.max(bottom, y);
            }
        return { ...s, top, bottom };
      })
      .filter((s) => s.bottom - s.top >= 10);
    if (glyphs.length !== 6) return null;
    if (!templates) {
      templates = [];
      const canvas = document.createElement("canvas");
      canvas.width = 90;
      canvas.height = 90;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      for (const font of ["Arial", "Verdana", "Tahoma", "Trebuchet MS"])
        for (const char of "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789") {
          for (let angle = -20; angle <= 20; angle += 5) {
            ctx.resetTransform();
            ctx.fillStyle = "white";
            ctx.fillRect(0, 0, 90, 90);
            ctx.translate(45, 45);
            ctx.rotate((angle * Math.PI) / 180);
            ctx.fillStyle = "black";
            ctx.font = '30px "' + font + '"';
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(char, 0, 0);
            const rgba = ctx.getImageData(0, 0, 90, 90).data;
            const bits = opening(
              Uint8Array.from({ length: 8100 }, (_, i) =>
                rgba[i * 4] < 150 ? 1 : 0,
              ),
              90,
              90,
            );
            let left = 90,
              right = 0,
              top = 90,
              bottom = 0;
            bits.forEach((v, i) => {
              if (v) {
                left = Math.min(left, i % 90);
                right = Math.max(right, i % 90);
                top = Math.min(top, Math.floor(i / 90));
                bottom = Math.max(bottom, Math.floor(i / 90));
              }
            });
            templates.push({
              char,
              bits: normalize(bits, 90, left, top, right, bottom),
            });
          }
        }
    }
    let text = "",
      confidence = 1;
    for (const g of glyphs) {
      const bits = normalize(mask, width, g.left, g.top, g.right, g.bottom),
        scores = new Map();
      for (const template of templates) {
        let intersection = 0,
          total = 0;
        for (let i = 0; i < bits.length; i++) {
          intersection += bits[i] & template.bits[i];
          total += bits[i] + template.bits[i];
        }
        const score = (2 * intersection) / total;
        scores.set(
          template.char,
          Math.max(scores.get(template.char) || 0, score),
        );
      }
      const ranked = [...scores].sort((a, b) => b[1] - a[1]);
      if (ranked[0][1] < 0.72 || ranked[0][1] - ranked[1][1] < 0.015)
        return null;
      text += ranked[0][0];
      confidence = Math.min(confidence, ranked[0][1]);
    }
    return { text, confidence: confidence * 100 };
  };
  const recognize = async ({ width, height, pixels }) => {
    if (
      width !== 200 ||
      height !== 60 ||
      !(pixels instanceof ArrayBuffer) ||
      pixels.byteLength !== width * height * 4
    )
      throw new Error("Unsupported image");
    const base = chrome.runtime.getURL("js/vendor/tesseract/");
    let worker;
    try {
      const prepared = [];
      const source = new Uint8ClampedArray(pixels);
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      const scaled = document.createElement("canvas");
      const scale = scaled.getContext("2d");
      const candidates = new Map();
      const glyphCandidates = new Map();
      const consider = (result) => {
        const text = result.text.replace(/\s/g, "");
        if (!/^[A-Z0-9]{6}$/.test(text)) return;
        const candidate = candidates.get(text) || {
          text,
          votes: 0,
          confidence: 0,
        };
        candidate.votes++;
        candidate.confidence = Math.max(
          candidate.confidence,
          result.confidence,
        );
        candidates.set(text, candidate);
      };
      // A 2×2 opening removes thin crossing lines while retaining the wider
      // character strokes. Different thresholds preserve antialiased edges.
      for (const threshold of [110, 150, 190, 220]) {
        const binary = new Uint8Array(width * height);
        for (let i = 0; i < binary.length; i++) {
          binary[i] =
            (source[i * 4] + source[i * 4 + 1] + source[i * 4 + 2]) / 3 <
            threshold
              ? 1
              : 0;
        }
        const clean = opening(binary, width, height);
        // Isolated specks and short fragments are not character strokes.
        const seen = new Uint8Array(clean.length);
        let left = width,
          top = height,
          right = 0,
          bottom = 0;
        for (let start = 0; start < clean.length; start++) {
          if (!clean[start] || seen[start]) continue;
          const component = [start];
          seen[start] = 1;
          let minX = width,
            maxX = 0,
            minY = height,
            maxY = 0;
          for (let j = 0; j < component.length; j++) {
            const i = component[j],
              x = i % width,
              y = Math.floor(i / width);
            minX = Math.min(minX, x);
            maxX = Math.max(maxX, x);
            minY = Math.min(minY, y);
            maxY = Math.max(maxY, y);
            for (const [dx, dy] of [
              [1, 0],
              [-1, 0],
              [0, 1],
              [0, -1],
            ]) {
              const nx = x + dx,
                ny = y + dy,
                n = ny * width + nx;
              if (
                nx >= 0 &&
                nx < width &&
                ny >= 0 &&
                ny < height &&
                clean[n] &&
                !seen[n]
              ) {
                seen[n] = 1;
                component.push(n);
              }
            }
          }
          if (component.length < 12 || maxY - minY < 6) {
            component.forEach((i) => {
              clean[i] = 0;
            });
          } else {
            left = Math.min(left, minX);
            right = Math.max(right, maxX);
            top = Math.min(top, minY);
            bottom = Math.max(bottom, maxY);
          }
        }
        if (right <= left || bottom <= top) continue;
        const glyphResult = readGlyphs(clean, width, height);
        if (glyphResult) {
          consider(glyphResult);
          const previous = glyphCandidates.get(glyphResult.text) || {
            ...glyphResult,
            votes: 0,
          };
          previous.votes++;
          previous.confidence = Math.min(
            previous.confidence,
            glyphResult.confidence,
          );
          glyphCandidates.set(previous.text, previous);
        }
        const data = ctx.createImageData(width, height);
        for (let i = 0; i < clean.length; i++) {
          data.data.fill(clean[i] ? 0 : 255, i * 4, i * 4 + 3);
          data.data[i * 4 + 3] = 255;
        }
        ctx.putImageData(data, 0, 0);
        scaled.width = (right - left + 1) * 4 + 40;
        scaled.height = (bottom - top + 1) * 4 + 40;
        scale.fillStyle = "white";
        scale.fillRect(0, 0, scaled.width, scaled.height);
        scale.drawImage(
          canvas,
          left,
          top,
          right - left + 1,
          bottom - top + 1,
          20,
          20,
          scaled.width - 40,
          scaled.height - 40,
        );
        prepared.push(scaled.toDataURL("image/png"));
      }
      const glyphBest = [...glyphCandidates.values()].sort(
        (a, b) => b.votes - a.votes || b.confidence - a.confidence,
      )[0];
      if (glyphBest?.votes >= 2 && glyphBest.confidence >= 80)
        return glyphBest.text;
      // Start the heavier OCR engine only if character matching is uncertain.
      worker = await Tesseract.createWorker("eng", 1, {
        workerPath: base + "worker.min.js",
        corePath: base,
        langPath: base,
        workerBlobURL: false,
        cacheMethod: "none",
      });
      await worker.setParameters({
        tessedit_char_whitelist: "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789",
        user_defined_dpi: "300",
      });
      for (const image of prepared)
        for (const mode of ["7", "8", "13"]) {
          await worker.setParameters({ tessedit_pageseg_mode: mode });
          consider((await worker.recognize(image)).data);
        }
      const best = [...candidates.values()].sort(
        (a, b) => b.votes - a.votes || b.confidence - a.confidence,
      )[0];
      return best && (best.votes >= 2 || best.confidence >= 50)
        ? best.text
        : "";
    } finally {
      await worker?.terminate();
    }
  };
  window.addEventListener("message", (event) => {
    // Chromium can hide the source window for a message from an isolated
    // extension world. The exact HTTPS origin and transferred port are required.
    if (
      event.origin !== origin ||
      (event.source && event.source !== parent) ||
      event.data !== "vtop-iprtt-read" ||
      busy
    )
      return;
    const port = event.ports[0];
    if (!port) return;
    busy = true;
    port.onmessage = async ({ data }) => {
      port.onmessage = null;
      try {
        port.postMessage({ text: await recognize(data) });
      } catch (_) {
        port.postMessage({ error: true });
      } finally {
        port.close();
        busy = false;
      }
    };
    port.start();
  });
})();
