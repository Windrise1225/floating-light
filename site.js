const FRAGMENT = "#version 300 es\nprecision highp float;\nuniform sampler2D uTexture;\nuniform vec2 uOrigin, uSize, uScale, uScene, uLight;\nuniform float uPress;\nuniform bool uWhite;\nout vec4 color;\n\nconst vec3 luminance = vec3(.2126, .7152, .0722);\nvec3 linearRGB(vec3 s) {\n  return mix(s / 12.92, pow((s + .055) / 1.055, vec3(2.4)), step(.04045, s));\n}\nvec3 srgb(vec3 l) {\n  return mix(12.92 * l, 1.055 * pow(l, vec3(1. / 2.4)) - .055, step(.0031308, l));\n}\n\nfloat shape(vec2 p) {\n  float r = min(29. + (uSize.y - 58.) * .04, uSize.y * .5);\n  vec2 corner = abs(p - uSize * .5) - uSize * .5 + r;\n  return length(max(corner, 0.)) + min(max(corner.x, corner.y), 0.) - r;\n}\nvec3 scene(vec2 p) { return texture(uTexture, (uOrigin + p) / uScene).rgb; }\n\nfloat smoothFloor(float value, float floorValue, float shoulder) {\n  float blend = max(shoulder - abs(value - floorValue), 0.) / shoulder;\n  return max(value, floorValue) + shoulder * blend * blend * .25;\n}\n\nvec3 matchLuminance(vec3 base, float current, float target) {\n  float peak = max(base.r, max(base.g, base.b));\n  // Raise brightness with the existing hue until a channel reaches the display limit.\n  vec3 scaled = base * min(target / max(current, .0001), 1. / max(peak, .0001));\n  float scaledLuma = dot(scaled, luminance);\n  return mix(scaled, vec3(1.), clamp((target - scaledLuma) / max(1. - scaledLuma, .0001), 0., 1.));\n}\n\nvoid main() {\n  vec2 p = gl_FragCoord.xy / uScale;\n  p.y = uSize.y - p.y;\n  float edge = -shape(p);\n  if (edge \u003c -.75) discard;\n  vec2 normal = normalize(vec2(shape(p + vec2(.5, 0.)) - shape(p - vec2(.5, 0.)),\n                               shape(p + vec2(0., .5)) - shape(p - vec2(0., .5))) + vec2(.00001));\n  float bezel = 12. + uPress * 2.5 + clamp((uSize.y - 58.) * .026, 0., 2.5);\n  float rim = 1. - smoothstep(0., bezel, edge);\n  float bend = rim * rim * (13. + uPress * 4.);\n  vec2 sampleAt = p - normal * bend;\n  vec3 glass = scene(sampleAt);\n  if (rim > 0.) {\n    vec2 axis = vec2(.65, 0.);\n    vec3 softened = .25 * (scene(sampleAt + axis) + scene(sampleAt - axis) +\n                           scene(sampleAt + axis.yx) + scene(sampleAt - axis.yx));\n    glass = mix(glass, softened, rim * .27);\n  }\n  float shine = dot(normal, normalize(uLight));\n  vec3 base = linearRGB(glass);\n  float luma = dot(base, luminance);\n  // The same tone curve applies across the pane so no label-shaped tint is visible.\n  float target = uWhite\n    ? 1. - smoothFloor(1. - luma, 1. - (.133 + .042 * luma), .026)\n    : smoothFloor(luma, .213 + .54 * luma, .08);\n  glass = srgb(matchLuminance(base, luma, target));\n  float opticalEdge = 1. - smoothstep(1., 6., edge);\n  float highlight = (.08 + .53 * pow(max(shine, 0.), 4.)) * exp(-max(edge - .7, 0.) * 1.06) * opticalEdge;\n  float shade = .19 * pow(max(-shine, 0.), 2.) * exp(-max(edge - 1.3, 0.) * .8) * opticalEdge;\n  color = vec4(mix(glass * (1. - shade), vec3(.96, .995, 1.), highlight), smoothstep(-.6, .65, edge));\n}\n";
function createGlassRenderer(surface, scene) {
  const gl = surface.getContext('webgl2', { alpha: true, premultipliedAlpha: false, antialias: false, preserveDrawingBuffer: true });
  if (!gl) return;
  const vertexSource = '#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}';
  const fragmentSource = FRAGMENT;
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const names = ['uOrigin','uSize','uScale','uScene','uLight','uPress','uWhite'];
  const uniforms = names.map(name => gl.getUniformLocation(program, name));
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return {
    upload() { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, scene); },
    draw(x, y, width, height, white, press = 0, lightX = -.68, lightY = -.74) {
      const dpr = Math.min(devicePixelRatio, 2);
      const w = Math.round(width * dpr), h = Math.round(height * dpr);
      if (surface.width !== w || surface.height !== h) { surface.width = w; surface.height = h; }
      gl.viewport(0, 0, w, h);
      gl.uniform2f(uniforms[0], x, y);
      gl.uniform2f(uniforms[1], width, height);
      gl.uniform2f(uniforms[2], w / width, h / height);
      gl.uniform2f(uniforms[3], scene.width, scene.height);
      gl.uniform2f(uniforms[4], lightX, lightY);
      gl.uniform1f(uniforms[5], press);
      gl.uniform1i(uniforms[6], Number(white));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
  };
}


(() => {
  'use strict';
  const bar = document.querySelector('.toolbar');
  const canvas = bar.querySelector('canvas');
  const fixed = [...document.querySelectorAll('.fixed-glass')].map(element => ({
    element, canvas: element.querySelector('canvas'), labels: [...element.querySelectorAll('.glass-label')]
  }));
  const grip = bar.querySelector('.grip');
  const toggle = bar.querySelector('.toggle');
  const menu = bar.querySelector('.menu');
  const caption = bar.querySelector('.caption');
  const scene = document.createElement('canvas');
  const ctx = scene.getContext('2d', { alpha: false, willReadFrequently: true });
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const limit = (v, lo, hi) => Math.min(Math.max(v, lo), Math.max(lo, hi));
  let renderer, cachedPixels, paintItems = [];
  let layoutDirty = true, backgroundDirty = true, pending = 0;
  let x, y, width, height = 58, opened = false, settled = true, velocity = 0;
  let drag, press = 0, lightX = -.68, lightY = -.74, white = true, lastSwitch = -Infinity;
  let vw, vh;
  const update = () => { if (!pending) pending = requestAnimationFrame(frame); };
  const invalidate = () => { layoutDirty = backgroundDirty = true; update(); };


  function textLayout(node, style = getComputedStyle(node)) {
    const range = document.createRange();
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    const lines = [];
    for (let child = walker.nextNode(); child; child = walker.nextNode()) {
      let line;
      for (let j = 0; j < child.length; j++) {
        range.setStart(child, j);
        range.setEnd(child, j + 1);
        const rect = range.getBoundingClientRect();
        if (!rect.width) continue;
        if (!line || Math.abs(rect.top + scrollY - line.top) > 1) {
          line = { text: '', left: rect.left, top: rect.top + scrollY, height: rect.height };
          lines.push(line);
        }
        line.text += child.data[j];
        line.right = rect.right;
      }
    }
    return {
      lines,
      font: [style.fontStyle, style.fontWeight, style.fontSize, style.fontFamily].join(' '),
      letterSpacing: style.letterSpacing === 'normal' ? '0px' : style.letterSpacing
    };
  }

  function paintText(text, color) {
    ctx.font = text.font;
    ctx.letterSpacing = text.letterSpacing;
    ctx.fillStyle = color;
    for (const line of text.lines) {
      const top = line.top - scrollY;
      if (top >= vh || top + line.height <= 0) continue;
      const metrics = ctx.measureText(line.text);
      // The DOM controls wrapping and the text box used to align the mirrored glyphs.
      const baseline = top + (line.height + metrics.fontBoundingBoxAscent - metrics.fontBoundingBoxDescent) / 2;
      ctx.save();
      ctx.translate(line.left, baseline);
      if (metrics.width) ctx.scale((line.right - line.left) / metrics.width, 1);
      ctx.fillText(line.text, 0, 0);
      ctx.restore();
    }
  }

  function rebuildLayout() {
    const nodes = document.querySelectorAll('[data-fill],[data-picture],[data-veil],[data-grid],[data-text],[data-rule],.hero-foot,.board');
    paintItems = [...nodes].map(node => {
      const r = node.getBoundingClientRect();
      const style = getComputedStyle(node);
      return { node, left: r.left, top: r.top + scrollY, w: r.width, h: r.height,
        background: style.backgroundColor, color: style.color, grid: style.getPropertyValue('--grid').trim(),
        borderTop: parseFloat(style.borderTopWidth), borderBottom: parseFloat(style.borderBottomWidth),
        topColor: style.borderTopColor, bottomColor: style.borderBottomColor,
        text: node.hasAttribute('data-text') ? textLayout(node, style) : null };
    });
    for (const pane of fixed) pane.text = pane.labels.map(label => textLayout(label));
    layoutDirty = false;
  }

  function paintBackground() {
    if (scene.width !== vw || scene.height !== vh) { scene.width = vw; scene.height = vh; }
    ctx.fillStyle = '#f3f2e9';
    ctx.fillRect(0, 0, vw, vh);
    for (const item of paintItems) {
      const { node, left, w, h } = item;
      const top = item.top - scrollY;
      if (top >= vh || top + h <= 0 || !w || !h) continue;
      if (node.hasAttribute('data-fill')) {
        ctx.fillStyle = item.background;
        ctx.fillRect(left, top, w, h);
      }
      if (node.hasAttribute('data-picture') && node.complete && node.naturalWidth) {
        const scale = Math.max(w / node.naturalWidth, h / node.naturalHeight);
        const cropW = w / scale, cropH = h / scale;
        ctx.drawImage(node, (node.naturalWidth - cropW) / 2, (node.naturalHeight - cropH) / 2, cropW, cropH, left, top, w, h);
      }
      if (node.hasAttribute('data-veil')) {
        const veil = ctx.createLinearGradient(0, top, 0, top + h);
        veil.addColorStop(0, 'rgba(8,25,23,.69)');
        veil.addColorStop(.63, 'rgba(8,25,23,.12)');
        veil.addColorStop(1, 'rgba(8,25,23,.62)');
        ctx.fillStyle = veil;
        ctx.fillRect(left, top, w, h);
      }
      if (node.hasAttribute('data-grid')) {
        ctx.fillStyle = item.grid;
        for (let s = 0; s < w; s += 26) ctx.fillRect(left + s, top, 1, h);
        for (let s = 0; s < h; s += 26) ctx.fillRect(left, top + s, w, 1);
      }
      ctx.fillStyle = item.topColor;
      if (item.borderTop) ctx.fillRect(left, top, w, item.borderTop);
      ctx.fillStyle = item.bottomColor;
      if (item.borderBottom) ctx.fillRect(left, top + h - item.borderBottom, w, item.borderBottom);
      if (item.text) paintText(item.text, item.color);
    }
    cachedPixels = ctx.getImageData(0, 0, vw, vh).data;
    const visible = [];
    for (const pane of fixed) {
      const rect = pane.element.getBoundingClientRect();
      if (!pane.renderer || rect.bottom <= 0 || rect.top >= vh) continue;
      const coverage = pane.labels.reduce((sum, label) => sum + darkCoverage(label.getBoundingClientRect()), 0) / pane.labels.length;
      const color = coverage >= .42;
      pane.element.style.setProperty('--fg', color ? '#fff' : '#111');
      pane.renderer.upload();
      pane.renderer.draw(rect.left, rect.top, rect.width, rect.height, color);
      visible.push({ pane, rect, ink: color ? '#fff' : '#111' });
    }
    if (renderer) {
      for (const { pane, rect, ink } of visible) {
        ctx.drawImage(pane.canvas, rect.left, rect.top, rect.width, rect.height);
        for (const text of pane.text) paintText(text, ink);
      }
      if (visible.length) cachedPixels = ctx.getImageData(0, 0, vw, vh).data;
      renderer.upload();
    }
    backgroundDirty = false;
  }

  const linear = Array.from({ length: 256 }, (_, v) => {
    const s = v / 255;
    return s <= .04045 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4;
  });
  function darkCoverage(box) {
    let darkSamples = 0;
    for (let row = 1; row <= 5; row++) {
      const py = limit(Math.floor(box.top + box.height * row / 6), 0, vh - 1);
      for (let col = 1; col <= 15; col++) {
        const px = limit(Math.floor(box.left + box.width * col / 16), 0, vw - 1);
        const i = (py * vw + px) * 4;
        const lum = .2126 * linear[cachedPixels[i]] + .7152 * linear[cachedPixels[i+1]] + .0722 * linear[cachedPixels[i+2]];
        if (lum < .23) darkSamples++;
      }
    }
    return darkSamples / 75;
  }

  function chooseText(now) {
    // Favor retaining dark color when the heading crosses a mixed backdrop.
    const next = darkCoverage(caption.getBoundingClientRect()) >= (white ? .31 : .42);
    if (next !== white && now - lastSwitch >= 105) {
      white = next;
      lastSwitch = now;
    } else if (next !== white) {
      update();
    }
    bar.style.setProperty('--fg', white ? '#fff' : '#111');
  }

  function frame(now) {
    pending = 0;
    vw = document.documentElement.clientWidth;
    vh = window.innerHeight;
    const goal = opened ? 153 : 58;
    if (!settled) {
      velocity = (velocity + (goal - height) * .18) * .66;
      height += velocity;
      if (motion.matches || Math.abs(goal - height) + Math.abs(velocity) < .3) {
        height = goal;
        velocity = 0;
        settled = true;
      } else update();
    }
    width = Math.min(318, vw - 24);
    const pad = Math.min(10, Math.floor((vw - width) / 2));
    x = limit(x ?? (vw - width) / 2, pad, vw - width - pad);
    y = limit(y ?? vh - height - 28, pad, vh - height - pad);
    bar.style.width = width + 'px';
    bar.style.height = height + 'px';
    bar.style.borderRadius = Math.min(29 + (height - 58) * .04, height / 2) + 'px';
    bar.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)';
    const show = opened && height >= 148;
    menu.hidden = !show;
    if (!renderer && !fixed.some(pane => pane.renderer)) return;
    if (layoutDirty) rebuildLayout();
    if (backgroundDirty) paintBackground();
    if (renderer) {
      chooseText(now);
      renderer.draw(x, y, width, height, white, press, lightX, lightY);
    }
  }

  function changeMenu(value, restoreFocus = false) {
    opened = value;
    settled = false;
    toggle.setAttribute('aria-expanded', String(opened));
    toggle.setAttribute('aria-label', opened ? 'Close chapter menu' : 'Open chapter menu');
    if (restoreFocus) toggle.focus();
    update();
  }

  grip.addEventListener('pointerdown', event => {
    if (event.button !== 0 || drag) return;
    grip.setPointerCapture(event.pointerId);
    drag = { id: event.pointerId, dx: event.clientX - x, dy: event.clientY - y };
    press = 1;
    update();
  });
  grip.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    x = event.clientX - drag.dx;
    y = event.clientY - drag.dy;
    update();
  });
  grip.addEventListener('lostpointercapture', event => {
    if (drag?.id !== event.pointerId) return;
    drag = undefined;
    press = 0;
    update();
  });
  grip.addEventListener('keydown', event => {
    const direction = {ArrowLeft: [-1,0], ArrowRight: [1,0], ArrowUp: [0,-1], ArrowDown: [0,1]}[event.key];
    if (!direction) return;
    event.preventDefault();
    const step = event.shiftKey ? 36 : 12;
    x += direction[0] * step;
    y += direction[1] * step;
    update();
  });
  bar.addEventListener('pointermove', event => {
    lightX = limit((event.clientX - x) / width * 2 - 1, -.9, .9);
    lightY = limit((event.clientY - y) / height * 1.5 - 1, -1, -.25);
    update();
  });
  bar.addEventListener('pointerleave', () => { lightX = -.68; lightY = -.74; update(); });
  toggle.addEventListener('click', () => changeMenu(!opened));
  menu.addEventListener('click', event => { if (event.target.closest('a')) changeMenu(false, true); });
  bar.addEventListener('keydown', event => { if (event.key === 'Escape' && opened) changeMenu(false, true); });
  window.addEventListener('scroll', () => { backgroundDirty = true; update(); }, { passive: true });
  window.addEventListener('resize', invalidate);
  for (const img of document.images) if (!img.complete) img.addEventListener('load', invalidate, { once: true });
  document.fonts.ready.then(invalidate);
  new ResizeObserver(invalidate).observe(document.querySelector('main'));
  const fallback = () => { renderer = undefined; delete bar.dataset.gpu; bar.style.removeProperty('--fg'); };
  function activate() {
    try {
      renderer = createGlassRenderer(canvas, scene);
      if (renderer) bar.dataset.gpu = '';
    } catch (error) { console.error(error); fallback(); }
    invalidate();
  }
  canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); fallback(); });
  canvas.addEventListener('webglcontextrestored', activate);
  for (const pane of fixed) {
    const activatePane = () => {
      try {
        pane.renderer = createGlassRenderer(pane.canvas, scene);
        if (pane.renderer) pane.element.dataset.gpu = '';
      } catch (error) { console.error(error); }
      invalidate();
    };
    pane.canvas.addEventListener('webglcontextlost', event => {
      event.preventDefault();
      pane.renderer = undefined;
      delete pane.element.dataset.gpu;
      pane.element.style.removeProperty('--fg');
      invalidate();
    });
    pane.canvas.addEventListener('webglcontextrestored', activatePane);
    activatePane();
  }
  activate();
})();



const COPY_CONTENT = {"prompt":"Build an original liquid-glass web component with HTML, CSS and WebGL2. Use a shared background texture that the shader can actually sample, such as a Canvas2D scene or an image. Keep the foreground labels as semantic HTML. For an ordinary DOM backdrop, either render a matching scene into the texture or use a CSS fallback and document what it supports.\n\nKeep the glass center sharp. Use a rounded-rectangle signed distance field to bend the background only near the rim. Add a narrow directional highlight and a subtle dark edge; avoid a uniform white border or a blurry strip behind the label.\n\nChoose white text over dark backgrounds and dark text over light backgrounds. Sample multiple points underneath the label in linear relative luminance and use hysteresis to avoid flicker. Keep one foreground color across a mixed background and apply a smooth luminance curve to the entire pane so all text stays readable. Preserve the original color where it already meets the contrast target. Aim for at least 4.5:1 for ordinary text, including when a line crosses a bright/dark or yellow/blue boundary.\n\nProvide one fixed example and one draggable or movable example. Include a fine grid and high-contrast color boundary so the difference is visible. Support keyboard focus and a high-contrast fallback when WebGL2 is unavailable. Verify background detail, adaptive contrast, and the lack of visible banding in desktop and mobile layouts.\n","starter":"\u003c!doctype html>\n\u003chtml lang=\"en\">\n\u003c!-- Floating Light\nMIT License\n\nCopyright (c) 2026 Windrise1225\n\nPermission is hereby granted, free of charge, to any person obtaining a copy\nof this software and associated documentation files (the \"Software\"), to deal\nin the Software without restriction, including without limitation the rights\nto use, copy, modify, merge, publish, distribute, sublicense, and/or sell\ncopies of the Software, and to permit persons to whom the Software is\nfurnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all\ncopies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED \"AS IS\", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR\nIMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,\nFITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE\nAUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER\nLIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,\nOUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE\nSOFTWARE.\n-->\n\n\u003cmeta charset=\"utf-8\">\n\u003cmeta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n\u003ctitle>Liquid glass starter\u003c/title>\n\u003cstyle>\n  body{margin:0;font:16px/1.5 system-ui,sans-serif;color:#fff;background:#172331}\n  .stage{position:relative;margin:24px auto;width:min(90%,720px);height:330px;overflow:hidden;border-radius:20px}\n  .stage>canvas,.glass canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}\n  .glass{--ink:#111;position:absolute;isolation:isolate;display:grid;place-items:center;width:156px;height:52px;border:0;border-radius:26px;background:none;color:var(--ink);font:700 15px system-ui;box-shadow:0 5px 22px #10151c52}\n  .glass canvas{z-index:-1}\n  .glass:not([data-gpu]){background:#f1f6f3ee;backdrop-filter:blur(12px)}\n  button.glass{cursor:grab;touch-action:none}\n  button.glass:focus-visible{outline:3px solid #fff;outline-offset:3px}\n  header{width:min(90%,720px);margin:36px auto 0}\n  h1,p{margin:0 0 8px}\n\u003c/style>\n\u003cheader>\n  \u003ch1>Liquid glass\u003c/h1>\n  \u003cp>Drag the bottom lens, or focus it and use the arrow keys.\u003c/p>\n\u003c/header>\n\u003cdiv class=\"stage\">\n  \u003ccanvas id=\"scene\" aria-hidden=\"true\">\u003c/canvas>\n  \u003cdiv class=\"glass\" id=\"fixed\">\u003ccanvas aria-hidden=\"true\">\u003c/canvas>\u003cspan>Across the seam\u003c/span>\u003c/div>\n  \u003cbutton class=\"glass\" id=\"moving\" aria-label=\"Move the lens with the arrow keys\">\u003ccanvas aria-hidden=\"true\">\u003c/canvas>\u003cspan>Move me\u003c/span>\u003c/button>\n\u003c/div>\n\u003cscript>\nconst FRAGMENT = \"#version 300 es\\nprecision highp float;\\nuniform sampler2D uTexture;\\nuniform vec2 uOrigin, uSize, uScale, uScene, uLight;\\nuniform float uPress;\\nuniform bool uWhite;\\nout vec4 color;\\n\\nconst vec3 luminance = vec3(.2126, .7152, .0722);\\nvec3 linearRGB(vec3 s) {\\n  return mix(s / 12.92, pow((s + .055) / 1.055, vec3(2.4)), step(.04045, s));\\n}\\nvec3 srgb(vec3 l) {\\n  return mix(12.92 * l, 1.055 * pow(l, vec3(1. / 2.4)) - .055, step(.0031308, l));\\n}\\n\\nfloat shape(vec2 p) {\\n  float r = min(29. + (uSize.y - 58.) * .04, uSize.y * .5);\\n  vec2 corner = abs(p - uSize * .5) - uSize * .5 + r;\\n  return length(max(corner, 0.)) + min(max(corner.x, corner.y), 0.) - r;\\n}\\nvec3 scene(vec2 p) { return texture(uTexture, (uOrigin + p) / uScene).rgb; }\\n\\nfloat smoothFloor(float value, float floorValue, float shoulder) {\\n  float blend = max(shoulder - abs(value - floorValue), 0.) / shoulder;\\n  return max(value, floorValue) + shoulder * blend * blend * .25;\\n}\\n\\nvec3 matchLuminance(vec3 base, float current, float target) {\\n  float peak = max(base.r, max(base.g, base.b));\\n  // Raise brightness with the existing hue until a channel reaches the display limit.\\n  vec3 scaled = base * min(target / max(current, .0001), 1. / max(peak, .0001));\\n  float scaledLuma = dot(scaled, luminance);\\n  return mix(scaled, vec3(1.), clamp((target - scaledLuma) / max(1. - scaledLuma, .0001), 0., 1.));\\n}\\n\\nvoid main() {\\n  vec2 p = gl_FragCoord.xy / uScale;\\n  p.y = uSize.y - p.y;\\n  float edge = -shape(p);\\n  if (edge \\u003c -.75) discard;\\n  vec2 normal = normalize(vec2(shape(p + vec2(.5, 0.)) - shape(p - vec2(.5, 0.)),\\n                               shape(p + vec2(0., .5)) - shape(p - vec2(0., .5))) + vec2(.00001));\\n  float bezel = 12. + uPress * 2.5 + clamp((uSize.y - 58.) * .026, 0., 2.5);\\n  float rim = 1. - smoothstep(0., bezel, edge);\\n  float bend = rim * rim * (13. + uPress * 4.);\\n  vec2 sampleAt = p - normal * bend;\\n  vec3 glass = scene(sampleAt);\\n  if (rim > 0.) {\\n    vec2 axis = vec2(.65, 0.);\\n    vec3 softened = .25 * (scene(sampleAt + axis) + scene(sampleAt - axis) +\\n                           scene(sampleAt + axis.yx) + scene(sampleAt - axis.yx));\\n    glass = mix(glass, softened, rim * .27);\\n  }\\n  float shine = dot(normal, normalize(uLight));\\n  vec3 base = linearRGB(glass);\\n  float luma = dot(base, luminance);\\n  // The same tone curve applies across the pane so no label-shaped tint is visible.\\n  float target = uWhite\\n    ? 1. - smoothFloor(1. - luma, 1. - (.133 + .042 * luma), .026)\\n    : smoothFloor(luma, .213 + .54 * luma, .08);\\n  glass = srgb(matchLuminance(base, luma, target));\\n  float opticalEdge = 1. - smoothstep(1., 6., edge);\\n  float highlight = (.08 + .53 * pow(max(shine, 0.), 4.)) * exp(-max(edge - .7, 0.) * 1.06) * opticalEdge;\\n  float shade = .19 * pow(max(-shine, 0.), 2.) * exp(-max(edge - 1.3, 0.) * .8) * opticalEdge;\\n  color = vec4(mix(glass * (1. - shade), vec3(.96, .995, 1.), highlight), smoothstep(-.6, .65, edge));\\n}\\n\";\nfunction createGlassRenderer(surface, scene) {\n  const gl = surface.getContext('webgl2', { alpha: true, premultipliedAlpha: false, antialias: false, preserveDrawingBuffer: true });\n  if (!gl) return;\n  const vertexSource = '#version 300 es\\nvoid main(){vec2 p=vec2((gl_VertexID\u003c\u003c1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}';\n  const fragmentSource = FRAGMENT;\n  const program = gl.createProgram();\n  for (const [type, source] of [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]]) {\n    const shader = gl.createShader(type);\n    gl.shaderSource(shader, source);\n    gl.compileShader(shader);\n    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));\n    gl.attachShader(program, shader);\n    gl.deleteShader(shader);\n  }\n  gl.linkProgram(program);\n  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));\n  gl.useProgram(program);\n  const names = ['uOrigin','uSize','uScale','uScene','uLight','uPress','uWhite'];\n  const uniforms = names.map(name => gl.getUniformLocation(program, name));\n  const texture = gl.createTexture();\n  gl.bindTexture(gl.TEXTURE_2D, texture);\n  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);\n  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);\n  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);\n  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);\n  return {\n    upload() { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, scene); },\n    draw(x, y, width, height, white, press = 0, lightX = -.68, lightY = -.74) {\n      const dpr = Math.min(devicePixelRatio, 2);\n      const w = Math.round(width * dpr), h = Math.round(height * dpr);\n      if (surface.width !== w || surface.height !== h) { surface.width = w; surface.height = h; }\n      gl.viewport(0, 0, w, h);\n      gl.uniform2f(uniforms[0], x, y);\n      gl.uniform2f(uniforms[1], width, height);\n      gl.uniform2f(uniforms[2], w / width, h / height);\n      gl.uniform2f(uniforms[3], scene.width, scene.height);\n      gl.uniform2f(uniforms[4], lightX, lightY);\n      gl.uniform1f(uniforms[5], press);\n      gl.uniform1i(uniforms[6], Number(white));\n      gl.drawArrays(gl.TRIANGLES, 0, 3);\n    }\n  };\n}\n\r\n\n\nconst scene = document.getElementById('scene');\nconst stage = document.querySelector('.stage');\nconst moving = document.getElementById('moving');\nconst panes = [document.getElementById('fixed'), moving].map(element => {\n  const renderer = createGlassRenderer(element.querySelector('canvas'), scene);\n  if (renderer) element.dataset.gpu = '';\n  return { element, renderer, white: true };\n});\nconst ctx = scene.getContext('2d', { willReadFrequently: true });\nlet x, y = 237, drag, queued = 0;\nconst lumaWeights = [.2126, .7152, .0722];\nconst linear = value => {\n  const s = value / 255;\n  return s \u003c= .04045 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4;\n};\nconst startDraw = () => { if (!queued) queued = requestAnimationFrame(draw); };\n\nfunction draw() {\n  queued = 0;\n  const width = stage.clientWidth, height = stage.clientHeight;\n  if (scene.width !== width || scene.height !== height) {\n    scene.width = width;\n    scene.height = height;\n    ctx.fillStyle = '#efce33';\n    ctx.fillRect(0, 0, width / 2, height);\n    ctx.fillStyle = '#3832d6';\n    ctx.fillRect(width / 2, 0, width / 2, height);\n    ctx.fillStyle = '#ffffff50';\n    for (let col = 0; col \u003c width; col += 22) ctx.fillRect(col, 0, 1, height);\n    for (let row = 0; row \u003c height; row += 22) ctx.fillRect(0, row, width, 1);\n    for (const pane of panes) pane.renderer?.upload();\n  }\n  x = Math.max(8, Math.min(x ?? width / 2 - 78, width - 164));\n  y = Math.max(8, Math.min(y, height - 60));\n  for (const [i, pane] of panes.entries()) {\n    const left = Math.round(i ? x : width / 2 - 78);\n    const top = Math.round(i ? y : 65);\n    pane.element.style.transform = 'translate(' + left + 'px,' + top + 'px)';\n    if (!pane.renderer) continue;\n    const label = pane.element.querySelector('span');\n    const sample = ctx.getImageData(left + label.offsetLeft, top + label.offsetTop, label.offsetWidth, label.offsetHeight);\n    let dark = 0, count = 0;\n    for (let p = 0; p \u003c sample.data.length; p += 16) {\n      const luma = lumaWeights.reduce((sum, weight, c) => sum + weight * linear(sample.data[p + c]), 0);\n      if (luma \u003c .23) dark++;\n      count++;\n    }\n    pane.white = dark / count >= (pane.white ? .31 : .42);\n    pane.element.style.setProperty('--ink', pane.white ? '#fff' : '#111');\n    pane.renderer.draw(left, top, 156, 52, pane.white);\n  }\n}\n\nmoving.addEventListener('pointerdown', event => {\n  if (event.button !== 0) return;\n  moving.setPointerCapture(event.pointerId);\n  drag = { id:event.pointerId, x:event.clientX - x, y:event.clientY - y };\n});\nmoving.addEventListener('pointermove', event => {\n  if (drag?.id !== event.pointerId) return;\n  x = event.clientX - drag.x;\n  y = event.clientY - drag.y;\n  startDraw();\n});\nmoving.addEventListener('lostpointercapture', () => { drag = undefined; });\nmoving.addEventListener('keydown', event => {\n  const directions = { ArrowLeft:[-1,0], ArrowRight:[1,0], ArrowUp:[0,-1], ArrowDown:[0,1] };\n  const direction = directions[event.key];\n  if (!direction) return;\n  event.preventDefault();\n  x += direction[0] * 12;\n  y += direction[1] * 12;\n  startDraw();\n});\nnew ResizeObserver(startDraw).observe(stage);\nstartDraw();\n\u003c/script>\n\u003c/html>\n","component":"\u003cscript>\n/* Floating Light\nMIT License\n\nCopyright (c) 2026 Windrise1225\n\nPermission is hereby granted, free of charge, to any person obtaining a copy\nof this software and associated documentation files (the \"Software\"), to deal\nin the Software without restriction, including without limitation the rights\nto use, copy, modify, merge, publish, distribute, sublicense, and/or sell\ncopies of the Software, and to permit persons to whom the Software is\nfurnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all\ncopies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED \"AS IS\", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR\nIMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,\nFITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE\nAUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER\nLIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,\nOUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE\nSOFTWARE.\n*/\n(() => {\nconst FRAGMENT = \"#version 300 es\\nprecision highp float;\\nuniform sampler2D uTexture;\\nuniform vec2 uOrigin, uSize, uScale, uScene, uLight;\\nuniform float uPress;\\nuniform bool uWhite;\\nout vec4 color;\\n\\nconst vec3 luminance = vec3(.2126, .7152, .0722);\\nvec3 linearRGB(vec3 s) {\\n  return mix(s / 12.92, pow((s + .055) / 1.055, vec3(2.4)), step(.04045, s));\\n}\\nvec3 srgb(vec3 l) {\\n  return mix(12.92 * l, 1.055 * pow(l, vec3(1. / 2.4)) - .055, step(.0031308, l));\\n}\\n\\nfloat shape(vec2 p) {\\n  float r = min(29. + (uSize.y - 58.) * .04, uSize.y * .5);\\n  vec2 corner = abs(p - uSize * .5) - uSize * .5 + r;\\n  return length(max(corner, 0.)) + min(max(corner.x, corner.y), 0.) - r;\\n}\\nvec3 scene(vec2 p) { return texture(uTexture, (uOrigin + p) / uScene).rgb; }\\n\\nfloat smoothFloor(float value, float floorValue, float shoulder) {\\n  float blend = max(shoulder - abs(value - floorValue), 0.) / shoulder;\\n  return max(value, floorValue) + shoulder * blend * blend * .25;\\n}\\n\\nvec3 matchLuminance(vec3 base, float current, float target) {\\n  float peak = max(base.r, max(base.g, base.b));\\n  // Raise brightness with the existing hue until a channel reaches the display limit.\\n  vec3 scaled = base * min(target / max(current, .0001), 1. / max(peak, .0001));\\n  float scaledLuma = dot(scaled, luminance);\\n  return mix(scaled, vec3(1.), clamp((target - scaledLuma) / max(1. - scaledLuma, .0001), 0., 1.));\\n}\\n\\nvoid main() {\\n  vec2 p = gl_FragCoord.xy / uScale;\\n  p.y = uSize.y - p.y;\\n  float edge = -shape(p);\\n  if (edge \\u003c -.75) discard;\\n  vec2 normal = normalize(vec2(shape(p + vec2(.5, 0.)) - shape(p - vec2(.5, 0.)),\\n                               shape(p + vec2(0., .5)) - shape(p - vec2(0., .5))) + vec2(.00001));\\n  float bezel = 12. + uPress * 2.5 + clamp((uSize.y - 58.) * .026, 0., 2.5);\\n  float rim = 1. - smoothstep(0., bezel, edge);\\n  float bend = rim * rim * (13. + uPress * 4.);\\n  vec2 sampleAt = p - normal * bend;\\n  vec3 glass = scene(sampleAt);\\n  if (rim > 0.) {\\n    vec2 axis = vec2(.65, 0.);\\n    vec3 softened = .25 * (scene(sampleAt + axis) + scene(sampleAt - axis) +\\n                           scene(sampleAt + axis.yx) + scene(sampleAt - axis.yx));\\n    glass = mix(glass, softened, rim * .27);\\n  }\\n  float shine = dot(normal, normalize(uLight));\\n  vec3 base = linearRGB(glass);\\n  float luma = dot(base, luminance);\\n  // The same tone curve applies across the pane so no label-shaped tint is visible.\\n  float target = uWhite\\n    ? 1. - smoothFloor(1. - luma, 1. - (.133 + .042 * luma), .026)\\n    : smoothFloor(luma, .213 + .54 * luma, .08);\\n  glass = srgb(matchLuminance(base, luma, target));\\n  float opticalEdge = 1. - smoothstep(1., 6., edge);\\n  float highlight = (.08 + .53 * pow(max(shine, 0.), 4.)) * exp(-max(edge - .7, 0.) * 1.06) * opticalEdge;\\n  float shade = .19 * pow(max(-shine, 0.), 2.) * exp(-max(edge - 1.3, 0.) * .8) * opticalEdge;\\n  color = vec4(mix(glass * (1. - shade), vec3(.96, .995, 1.), highlight), smoothstep(-.6, .65, edge));\\n}\\n\";\nfunction createGlassRenderer(surface, scene) {\n  const gl = surface.getContext('webgl2', { alpha: true, premultipliedAlpha: false, antialias: false, preserveDrawingBuffer: true });\n  if (!gl) return;\n  const vertexSource = '#version 300 es\\nvoid main(){vec2 p=vec2((gl_VertexID\u003c\u003c1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}';\n  const fragmentSource = FRAGMENT;\n  const program = gl.createProgram();\n  for (const [type, source] of [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]]) {\n    const shader = gl.createShader(type);\n    gl.shaderSource(shader, source);\n    gl.compileShader(shader);\n    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));\n    gl.attachShader(program, shader);\n    gl.deleteShader(shader);\n  }\n  gl.linkProgram(program);\n  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));\n  gl.useProgram(program);\n  const names = ['uOrigin','uSize','uScale','uScene','uLight','uPress','uWhite'];\n  const uniforms = names.map(name => gl.getUniformLocation(program, name));\n  const texture = gl.createTexture();\n  gl.bindTexture(gl.TEXTURE_2D, texture);\n  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);\n  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);\n  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);\n  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);\n  return {\n    upload() { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, scene); },\n    draw(x, y, width, height, white, press = 0, lightX = -.68, lightY = -.74) {\n      const dpr = Math.min(devicePixelRatio, 2);\n      const w = Math.round(width * dpr), h = Math.round(height * dpr);\n      if (surface.width !== w || surface.height !== h) { surface.width = w; surface.height = h; }\n      gl.viewport(0, 0, w, h);\n      gl.uniform2f(uniforms[0], x, y);\n      gl.uniform2f(uniforms[1], width, height);\n      gl.uniform2f(uniforms[2], w / width, h / height);\n      gl.uniform2f(uniforms[3], scene.width, scene.height);\n      gl.uniform2f(uniforms[4], lightX, lightY);\n      gl.uniform1f(uniforms[5], press);\n      gl.uniform1i(uniforms[6], Number(white));\n      gl.drawArrays(gl.TRIANGLES, 0, 3);\n    }\n  };\n}\n\r\n\nif (!customElements.get('liquid-glass')) {\n  const styles = document.createElement('template');\n  styles.innerHTML = `\n    \u003cstyle>\n      :host{display:inline-grid;position:relative;isolation:isolate;box-sizing:border-box;place-items:center;\n        padding:.8em 1.25em;border-radius:var(--glass-radius,28px);color:#111;\n        background:#f5f8f4f2;backdrop-filter:blur(12px);box-shadow:0 6px 24px #15262235}\n      :host([data-refraction]){color:var(--glass-ink);background:transparent;backdrop-filter:none}\n      canvas{width:100%;height:100%;position:absolute;inset:0;z-index:-1;pointer-events:none}\n      :host(:not([data-refraction])) canvas{visibility:hidden}\n    \u003c/style>\n    \u003ccanvas aria-hidden=\"true\">\u003c/canvas>\u003cslot>\u003c/slot>\n  `;\n  const linear = Array.from({length:256}, (_, value) => {\n    const s = value / 255;\n    return s \u003c= .04045 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4;\n  });\n\n  class LiquidGlass extends HTMLElement {\n    static observedAttributes = ['backdrop'];\n    #canvas;\n    #scene = document.createElement('canvas');\n    #ctx = this.#scene.getContext('2d', {willReadFrequently:true});\n    #renderer;\n    #source;\n    #observers;\n    #frame = 0;\n    #white = true;\n\n    constructor() {\n      super();\n      this.attachShadow({mode:'open'}).append(styles.content.cloneNode(true));\n      this.#canvas = this.shadowRoot.querySelector('canvas');\n      this.#canvas.addEventListener('webglcontextlost', event => {\n        event.preventDefault();\n        this.#renderer = undefined;\n        this.removeAttribute('data-refraction');\n      });\n      this.#canvas.addEventListener('webglcontextrestored', () => {\n        this.#initialize();\n        this.refresh();\n      });\n    }\n\n    connectedCallback() {\n      this.#connectBackdrop();\n    }\n\n    disconnectedCallback() {\n      this.#observers?.abort();\n      cancelAnimationFrame(this.#frame);\n      this.#frame = 0;\n    }\n\n    attributeChangedCallback() {\n      if (this.isConnected) this.#connectBackdrop();\n    }\n\n    // Call after changing a source canvas or moving the pane with a transform.\n    refresh = () => {\n      if (this.isConnected && !this.#frame) {\n        this.#frame = requestAnimationFrame(() => {\n          this.#frame = 0;\n          this.#draw();\n        });\n      }\n    };\n\n    #connectBackdrop() {\n      this.#observers?.abort();\n      const observers = new AbortController();\n      const {signal} = observers;\n      this.#observers = observers;\n      this.#source = this.ownerDocument.getElementById(this.getAttribute('backdrop') || '');\n      this.#scene.width = 0;\n      if (!(this.#source instanceof HTMLImageElement || this.#source instanceof HTMLCanvasElement)) {\n        this.removeAttribute('data-refraction');\n        return;\n      }\n      this.#initialize();\n      const resize = new ResizeObserver(this.refresh);\n      resize.observe(this);\n      resize.observe(this.#source);\n      signal.addEventListener('abort', () => resize.disconnect());\n      window.addEventListener('scroll', this.refresh, {capture:true, passive:true, signal});\n      window.addEventListener('resize', this.refresh, {passive:true, signal});\n      this.#source.addEventListener('load', this.refresh, {signal});\n      this.refresh();\n    }\n\n    #initialize() {\n      if (this.#renderer) return;\n      try { this.#renderer = createGlassRenderer(this.#canvas, this.#scene); }\n      catch { this.#renderer = undefined; }\n    }\n\n    #draw() {\n      if (!this.#renderer || !this.#ctx || !this.#source) return;\n      const source = this.#source;\n      const box = this.getBoundingClientRect();\n      const background = source.getBoundingClientRect();\n      const intrinsicW = source.naturalWidth ?? source.width;\n      const intrinsicH = source.naturalHeight ?? source.height;\n      const style = getComputedStyle(source);\n      let {width, height, left, top} = background;\n      const validFit = ['fill', 'cover', 'contain'].includes(style.objectFit);\n      if (intrinsicW && intrinsicH && validFit && style.objectFit !== 'fill') {\n        const ratio = Math[style.objectFit === 'cover' ? 'max' : 'min'](width / intrinsicW, height / intrinsicH);\n        const renderedW = intrinsicW * ratio;\n        const renderedH = intrinsicH * ratio;\n        const position = style.objectPosition.split(' ');\n        const offset = (part, space) => part?.endsWith('%') ? space * parseFloat(part) / 100 : parseFloat(part) || 0;\n        left += offset(position[0], width - renderedW);\n        top += offset(position[1], height - renderedH);\n        width = renderedW;\n        height = renderedH;\n      }\n      const covered = box.left >= Math.max(background.left, left) - .1 &&\n        box.top >= Math.max(background.top, top) - .1 &&\n        box.right \u003c= Math.min(background.right, left + width) + .1 &&\n        box.bottom \u003c= Math.min(background.bottom, top + height) + .1;\n      if (!validFit || !covered || !intrinsicW || !intrinsicH || !box.width || !box.height) {\n        this.removeAttribute('data-refraction');\n        return;\n      }\n\n      const w = Math.ceil(box.width), h = Math.ceil(box.height);\n      this.#scene.width = w;\n      this.#scene.height = h;\n      let dark = 0;\n      try {\n        this.#ctx.drawImage(source, left - box.left, top - box.top, width, height);\n        const pixels = this.#ctx.getImageData(0, 0, w, h).data;\n        for (let row = 1; row \u003c= 5; row++) {\n          const py = Math.floor(h * row / 6);\n          for (let col = 1; col \u003c= 15; col++) {\n            const px = Math.floor(w * col / 16);\n            const i = (py * w + px) * 4;\n            if (pixels[i+3] \u003c 255) { this.removeAttribute('data-refraction'); return; }\n            const luma = .2126 * linear[pixels[i]] + .7152 * linear[pixels[i+1]] + .0722 * linear[pixels[i+2]];\n            if (luma \u003c .23) dark++;\n          }\n        }\n        this.#white = dark / 75 >= (this.#white ? .31 : .42);\n        this.#renderer.upload();\n        this.#renderer.draw(0, 0, w, h, this.#white);\n      } catch {\n        this.removeAttribute('data-refraction');\n        return;\n      }\n      this.style.setProperty('--glass-radius', Math.min(29 + (h - 58) * .04, h / 2) + 'px');\n      this.style.setProperty('--glass-ink', this.#white ? '#fff' : '#111');\n      this.setAttribute('data-refraction', '');\n    }\n  }\n\n  customElements.define('liquid-glass', LiquidGlass);\n}\n\n})();\n\u003c/script>\n","example":"\u003c!-- Paste the copied component script once, before this markup. -->\n\u003cdiv style=\"position:relative\">\n  \u003cimg id=\"photo\" src=\"photo.jpg\" alt=\"\"\n       style=\"display:block;width:100%;height:220px;object-fit:cover\">\n  \u003cliquid-glass backdrop=\"photo\" style=\"position:absolute;bottom:16px;left:16px\">\n    Your text here\n  \u003c/liquid-glass>\n\u003c/div>\n"};
(() => {
  const status = document.getElementById('copy-status');
  const messages = {prompt:'Prompt copied.', starter:'HTML example copied.', component:'Component copied.'};
  document.getElementById('component-example').textContent = COPY_CONTENT.example;
  for (const button of document.querySelectorAll('[data-copy]')) {
    const key = button.dataset.copy;
    const preview = document.getElementById('preview-' + key);
    preview.textContent = COPY_CONTENT[key];
    button.addEventListener('click', async () => {
      try {
        if (!navigator.clipboard?.writeText) throw Error('Clipboard API unavailable');
        await navigator.clipboard.writeText(COPY_CONTENT[key]);
      } catch {
        const field = document.createElement('textarea');
        field.value = COPY_CONTENT[key];
        field.style.cssText = 'position:fixed;left:-10000px;top:0';
        document.body.append(field);
        field.select();
        let copied = false;
        try { copied = document.execCommand('copy'); }
        catch { /* The visible source is still selectable. */ }
        field.remove();
        if (!copied) {
          preview.closest('details').open = true;
          preview.focus();
          const range = document.createRange();
          range.selectNodeContents(preview);
          const selection = getSelection();
          selection.removeAllRanges();
          selection.addRange(range);
          status.textContent = 'Source selected. Use your browser’s copy command.';
          return;
        }
        button.focus();
      }
      status.textContent = messages[key];
    });
  }
})();
