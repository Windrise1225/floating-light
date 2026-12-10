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
