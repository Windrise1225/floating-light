/* Floating Light
MIT License

Copyright (c) 2026 Windrise1225

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
(() => {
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


if (!customElements.get('liquid-glass')) {
  const styles = document.createElement('template');
  styles.innerHTML = `
    <style>
      :host{display:inline-grid;position:relative;isolation:isolate;box-sizing:border-box;place-items:center;
        padding:.8em 1.25em;border-radius:var(--glass-radius,28px);color:#111;
        background:#f5f8f4f2;backdrop-filter:blur(12px);box-shadow:0 6px 24px #15262235}
      :host([data-refraction]){color:var(--glass-ink);background:transparent;backdrop-filter:none}
      canvas{width:100%;height:100%;position:absolute;inset:0;z-index:-1;pointer-events:none}
      :host(:not([data-refraction])) canvas{visibility:hidden}
    </style>
    <canvas aria-hidden="true"></canvas><slot></slot>
  `;
  const linear = Array.from({length:256}, (_, value) => {
    const s = value / 255;
    return s <= .04045 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4;
  });

  class LiquidGlass extends HTMLElement {
    static observedAttributes = ['backdrop'];
    #canvas;
    #scene = document.createElement('canvas');
    #ctx = this.#scene.getContext('2d', {willReadFrequently:true});
    #renderer;
    #source;
    #observers;
    #frame = 0;
    #white = true;

    constructor() {
      super();
      this.attachShadow({mode:'open'}).append(styles.content.cloneNode(true));
      this.#canvas = this.shadowRoot.querySelector('canvas');
      this.#canvas.addEventListener('webglcontextlost', event => {
        event.preventDefault();
        this.#renderer = undefined;
        this.removeAttribute('data-refraction');
      });
      this.#canvas.addEventListener('webglcontextrestored', () => {
        this.#initialize();
        this.refresh();
      });
    }

    connectedCallback() {
      this.#connectBackdrop();
    }

    disconnectedCallback() {
      this.#observers?.abort();
      cancelAnimationFrame(this.#frame);
      this.#frame = 0;
    }

    attributeChangedCallback() {
      if (this.isConnected) this.#connectBackdrop();
    }

    // Call after changing a source canvas or moving the pane with a transform.
    refresh = () => {
      if (this.isConnected && !this.#frame) {
        this.#frame = requestAnimationFrame(() => {
          this.#frame = 0;
          this.#draw();
        });
      }
    };

    #connectBackdrop() {
      this.#observers?.abort();
      const observers = new AbortController();
      const {signal} = observers;
      this.#observers = observers;
      this.#source = this.ownerDocument.getElementById(this.getAttribute('backdrop') || '');
      this.#scene.width = 0;
      if (!(this.#source instanceof HTMLImageElement || this.#source instanceof HTMLCanvasElement)) {
        this.removeAttribute('data-refraction');
        return;
      }
      this.#initialize();
      const resize = new ResizeObserver(this.refresh);
      resize.observe(this);
      resize.observe(this.#source);
      signal.addEventListener('abort', () => resize.disconnect());
      window.addEventListener('scroll', this.refresh, {capture:true, passive:true, signal});
      window.addEventListener('resize', this.refresh, {passive:true, signal});
      this.#source.addEventListener('load', this.refresh, {signal});
      this.refresh();
    }

    #initialize() {
      if (this.#renderer) return;
      try { this.#renderer = createGlassRenderer(this.#canvas, this.#scene); }
      catch { this.#renderer = undefined; }
    }

    #draw() {
      if (!this.#renderer || !this.#ctx || !this.#source) return;
      const source = this.#source;
      const box = this.getBoundingClientRect();
      const background = source.getBoundingClientRect();
      const intrinsicW = source.naturalWidth ?? source.width;
      const intrinsicH = source.naturalHeight ?? source.height;
      const style = getComputedStyle(source);
      let {width, height, left, top} = background;
      const validFit = ['fill', 'cover', 'contain'].includes(style.objectFit);
      if (intrinsicW && intrinsicH && validFit && style.objectFit !== 'fill') {
        const ratio = Math[style.objectFit === 'cover' ? 'max' : 'min'](width / intrinsicW, height / intrinsicH);
        const renderedW = intrinsicW * ratio;
        const renderedH = intrinsicH * ratio;
        const position = style.objectPosition.split(' ');
        const offset = (part, space) => part?.endsWith('%') ? space * parseFloat(part) / 100 : parseFloat(part) || 0;
        left += offset(position[0], width - renderedW);
        top += offset(position[1], height - renderedH);
        width = renderedW;
        height = renderedH;
      }
      const covered = box.left >= Math.max(background.left, left) - .1 &&
        box.top >= Math.max(background.top, top) - .1 &&
        box.right <= Math.min(background.right, left + width) + .1 &&
        box.bottom <= Math.min(background.bottom, top + height) + .1;
      if (!validFit || !covered || !intrinsicW || !intrinsicH || !box.width || !box.height) {
        this.removeAttribute('data-refraction');
        return;
      }

      const w = Math.ceil(box.width), h = Math.ceil(box.height);
      this.#scene.width = w;
      this.#scene.height = h;
      let dark = 0;
      try {
        this.#ctx.drawImage(source, left - box.left, top - box.top, width, height);
        const pixels = this.#ctx.getImageData(0, 0, w, h).data;
        for (let row = 1; row <= 5; row++) {
          const py = Math.floor(h * row / 6);
          for (let col = 1; col <= 15; col++) {
            const px = Math.floor(w * col / 16);
            const i = (py * w + px) * 4;
            if (pixels[i+3] < 255) { this.removeAttribute('data-refraction'); return; }
            const luma = .2126 * linear[pixels[i]] + .7152 * linear[pixels[i+1]] + .0722 * linear[pixels[i+2]];
            if (luma < .23) dark++;
          }
        }
        this.#white = dark / 75 >= (this.#white ? .31 : .42);
        this.#renderer.upload();
        this.#renderer.draw(0, 0, w, h, this.#white);
      } catch {
        this.removeAttribute('data-refraction');
        return;
      }
      this.style.setProperty('--glass-radius', Math.min(29 + (h - 58) * .04, h / 2) + 'px');
      this.style.setProperty('--glass-ink', this.#white ? '#fff' : '#111');
      this.setAttribute('data-refraction', '');
    }
  }

  customElements.define('liquid-glass', LiquidGlass);
}

})();
