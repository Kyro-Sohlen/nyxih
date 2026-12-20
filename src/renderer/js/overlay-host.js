const bundles = self.__NYXIH_BUNDLES || {};
const surfaces = new Map();
const root = document.getElementById('overlay-root');
self.__NYXIH_ERRORS = [];
window.addEventListener('error', (event) => {
  self.__NYXIH_ERRORS.push({ type: 'error', message: event.message, stack: event.error && event.error.stack });
});
window.addEventListener('unhandledrejection', (event) => {
  const reason = event.reason;
  self.__NYXIH_ERRORS.push({
    type: 'rejection',
    message: reason && reason.message ? reason.message : String(reason),
    stack: reason && reason.stack
  });
});

// One flat DOM. Page scripts get a document facade scoped to their container;
// CSS gets a native @scope block. There is no shadow root and no iframe.
function makeDocument(container, body) {
  const q = (selector) => container.querySelector(selector);
  const qa = (selector) => container.querySelectorAll(selector);
  return {
    get body() {
      return body;
    },
    get documentElement() {
      return body;
    },
    get head() {
      return container;
    },
    get defaultView() {
      return window;
    },
    get activeElement() {
      return container.contains(document.activeElement) ? document.activeElement : body;
    },
    readyState: 'complete',
    visibilityState: 'visible',
    hidden: false,
    title: document.title,
    getElementById: (id) => q(`#${CSS.escape(String(id))}`),
    querySelector: q,
    querySelectorAll: qa,
    createElement: (tag) => document.createElement(tag),
    createTextNode: (text) => document.createTextNode(text),
    addEventListener: (...args) => body.addEventListener(...args),
    removeEventListener: (...args) => body.removeEventListener(...args),
    getElementsByClassName: (name) => body.getElementsByClassName(name),
    getElementsByTagName: (name) => body.getElementsByTagName(name)
  };
}

const resizeStyle = document.createElement('style');
resizeStyle.textContent =
  '.nyxih-resize{display:none!important;position:absolute;z-index:10001;background:transparent;}' +
  '.nyxih-resize[data-edge="r"],.nyxih-resize[data-edge="l"]{width:6px;top:8px;bottom:8px;cursor:ew-resize;}' +
  '.nyxih-resize[data-edge="t"],.nyxih-resize[data-edge="b"]{height:6px;left:8px;right:8px;cursor:ns-resize;}' +
  '.nyxih-resize[data-edge="r"]{right:0}.nyxih-resize[data-edge="l"]{left:0}' +
  '.nyxih-resize[data-edge="t"]{top:0}.nyxih-resize[data-edge="b"]{bottom:0}' +
  '.nyxih-resize[data-edge="br"]{width:16px;height:16px;right:0;bottom:0;cursor:nwse-resize;}' +
  '.nyxih-resize[data-edge="bl"]{width:16px;height:16px;left:0;bottom:0;cursor:nesw-resize;}' +
  '.nyxih-resize[data-edge="tr"]{width:16px;height:16px;right:0;top:0;cursor:nesw-resize;}' +
  '.nyxih-resize[data-edge="tl"]{width:16px;height:16px;left:0;top:0;cursor:nwse-resize;}' +
  '.nyxih-resize[data-edge="br"]:hover,.nyxih-resize[data-edge="bl"]:hover,.nyxih-resize[data-edge="tr"]:hover,.nyxih-resize[data-edge="tl"]:hover{background:rgba(201,169,106,.18);}' +
  // The lens is a game control; keep it above every panel.
  '.nyxih-surface#nyxih-icon{z-index:10000!important}';
document.head.appendChild(resizeStyle);

for (const [name, bundle] of Object.entries(bundles)) {
  const host = document.createElement('div');
  host.className = 'nyxih-surface';
  host.id = `nyxih-${name}`;
  root.appendChild(host);

  const body = document.createElement('div');
  body.className = `nyxih-body ${bundle.bodyClass || ''}`.trim();
  body.innerHTML = bundle.body;
  host.appendChild(body);

  // Materialize SVG symbols in the flat DOM; duplicate symbol IDs are isolated
  // by the per-surface @scope CSS and the scoped document facade.
  const symbols = new Map(
    Array.from(body.querySelectorAll('symbol[id]')).map((symbol) => [symbol.id, symbol])
  );
  for (const use of Array.from(body.querySelectorAll('use'))) {
    const href = use.getAttribute('href') || use.getAttribute('xlink:href') || '';
    if (!href.startsWith('#')) continue;
    const symbol = symbols.get(href.slice(1));
    const svg = use.ownerSVGElement;
    if (!symbol || !svg) continue;
    if (!svg.getAttribute('viewBox')) {
      const box = symbol.getAttribute('viewBox');
      if (box) svg.setAttribute('viewBox', box);
    }
    const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    for (const child of Array.from(symbol.childNodes)) {
      group.appendChild(child.cloneNode(true));
    }
    use.replaceWith(group);
  }

  const style = document.createElement('style');
  style.textContent =
    `#nyxih-${name} {position:absolute;}` +
    `#nyxih-${name} .nyxih-body{position:relative;width:100%;height:100%;box-sizing:border-box;overflow:visible;}` +
    `#nyxih-${name} .nyxih-body .shell{box-shadow:0 18px 52px rgba(0,0,0,.5), 0 0 0 1px rgba(201,169,106,.1);}` +
    `#nyxih-${name} *,#nyxih-${name} *::before,#nyxih-${name} *::after{animation:none !important;transition:none !important;scroll-behavior:auto !important;-webkit-app-region:no-drag !important;}` +
    bundle.css;
  document.head.appendChild(style);

  const doc = makeDocument(host, body);
  try {
    new Function('document', 'window', 'root', bundle.js)(doc, window, body);
  } catch (error) {
    console.error(`[nyxih] ${name} script failed`, error);
    self.__NYXIH_ERRORS.push({ name, message: error && error.message, stack: error && error.stack });
  }

  attachSurfaceControls(host, name, body);
  surfaces.set(name, host);
}

function applyTheme(state) {
  const resolved = state?.theme || null;
  const theme = resolved?.id || document.documentElement.dataset.theme || 'blue';
  const mode = resolved?.mode || document.documentElement.dataset.mode || 'dark';
  for (const host of surfaces.values()) {
    const body = host.querySelector('.nyxih-body');
    if (!body) continue;
    for (const name of [...body.classList]) {
      if (name.startsWith('theme-')) body.classList.remove(name);
    }
    body.classList.add(`theme-${theme}`, `theme-${mode}`);
    body.style.colorScheme = mode;
    if (resolved && resolved.vars) {
      for (const [name, value] of Object.entries(resolved.vars)) body.style.setProperty(name, value);
    }
  }
}

window.nyxih.getState?.().then((state) => setTimeout(() => applyTheme(state), 80)).catch(() => {});
window.nyxih.onState?.((state) => setTimeout(() => applyTheme(state), 80));

window.nyxih.onOverlaySurface((payload) => {
  if (!payload || !payload.name) return;
  const host = surfaces.get(payload.name);
  if (!host) return;
  if (!payload.visible) {
    host.style.display = 'none';
    return;
  }
  const bounds = payload.bounds || {};
  host.style.left = `${Math.round(bounds.x || 0)}px`;
  host.style.top = `${Math.round(bounds.y || 0)}px`;
  host.style.width = `${Math.max(1, Math.round(bounds.width || 1))}px`;
  host.style.height = `${Math.max(1, Math.round(bounds.height || 1))}px`;
  host.style.zIndex = String(payload.z || 1);
  host.style.display = 'block';
});

function attachSurfaceControls(host, name, body) {
  // The lens is driven by the global mouse hook in the main process. It must
  // never get resize handles or a drag strip.
  if (name === 'icon') return;
  const handle =
    name === 'regex'
      ? body
      : body.querySelector('.popup-head, .note-head, .tasks-head, .timer-head, .topbar, .palette-title, .search-top, .market-top, .services-top, .wa-top, .rb-top');

  function beginMove(event) {
    if (event.button !== 0) return;
    if (event.target.closest('button, input, textarea, select, a, [data-no-drag]')) return;
    event.preventDefault();
    event.stopPropagation();
    window.nyxih.setSurfaceDragging(true);
    const startX = event.screenX;
    const startY = event.screenY;
    const left = parseFloat(host.style.left) || 0;
    const top = parseFloat(host.style.top) || 0;
    const move = (moveEvent) => {
      const x = Math.round(left + moveEvent.screenX - startX);
      const y = Math.round(top + moveEvent.screenY - startY);
      host.style.left = `${x}px`;
      host.style.top = `${y}px`;
      window.nyxih.setSurfaceBounds(name, { x, y });
    };
    const up = () => {
      window.nyxih.setSurfaceDragging(false);
      window.removeEventListener('mousemove', move, true);
      window.removeEventListener('mouseup', up, true);
    };
    window.addEventListener('mousemove', move, true);
    window.addEventListener('mouseup', up, true);
  }

  if (handle) {
    handle.style.cursor = 'move';
  }

  for (const edge of ['r', 'l', 't', 'b', 'br', 'bl', 'tr', 'tl']) {
    const grip = document.createElement('div');
    grip.className = 'nyxih-resize';
    grip.dataset.edge = edge;
    // Visual resize grips only; the main process global hook owns the gesture so
    // it cannot be lost when Chromium misses mousedown in the non-activating host.
    grip.addEventListener('mousedown', (event) => {
      if (event.button !== 0) return;
      return;
      event.preventDefault();
      event.stopPropagation();
      window.nyxih.setSurfaceDragging(true);
      const startX = event.screenX;
      const startY = event.screenY;
      const left = parseFloat(host.style.left) || 0;
      const top = parseFloat(host.style.top) || 0;
      const width = parseFloat(host.style.width) || 1;
      const height = parseFloat(host.style.height) || 1;
      const move = (moveEvent) => {
        let x = left;
        let y = top;
        let w = width;
        let h = height;
        const dx = moveEvent.screenX - startX;
        const dy = moveEvent.screenY - startY;
        if (edge.includes('r')) w = Math.max(160, width + dx);
        if (edge.includes('l')) {
          w = Math.max(160, width - dx);
          x = left + (width - w);
        }
        if (edge.includes('b')) h = Math.max(120, height + dy);
        if (edge.includes('t')) {
          h = Math.max(120, height - dy);
          y = top + (height - h);
        }
        host.style.left = `${x}px`;
        host.style.top = `${y}px`;
        host.style.width = `${w}px`;
        host.style.height = `${h}px`;
        window.nyxih.setSurfaceBounds(name, { x, y, width: w, height: h });
      };
      const up = () => {
        window.nyxih.setSurfaceDragging(false);
        window.removeEventListener('mousemove', move, true);
        window.removeEventListener('mouseup', up, true);
      };
      window.addEventListener('mousemove', move, true);
      window.addEventListener('mouseup', up, true);
    });
    host.appendChild(grip);
  }
}

window.nyxih.overlayReady();

window.addEventListener('mousedown', () => {
  window.nyxih.overlayDomMouse?.();
}, true);

// While click-through is on, Chromium forwards mousemove into this document.
// Activate as soon as the pointer is over a Nyxih surface, before the first click.
let hoverSurface = null;
let lastHoverAssert = 0;
let lastHoverProbe = 0;
window.addEventListener(
  'mousemove',
  (event) => {
    const now = performance.now();
    if (now - lastHoverProbe < 20) return;
    lastHoverProbe = now;
    const node = document.elementFromPoint(event.clientX, event.clientY);
    const surface = node && node.closest ? node.closest('.nyxih-surface') : null;
    if (surface) {
      hoverSurface = surface;
      // Re-assert on every move, not only when the surface changes. A focus
      // transition can make the host passive while the pointer is already over
      // the same panel; without this the panel stays click-dead until the
      // pointer leaves and re-enters.
      if (now - lastHoverAssert > 40) {
        lastHoverAssert = now;
        window.nyxih.overlayHover?.();
      }
    } else if (!surface) {
      hoverSurface = null;
    }
  },
  true
);

// Text fields need real OS keyboard focus; every other interaction stays in the
// non-activating host so PoE remains foreground at 120 FPS.
document.addEventListener(
  'mousedown',
  (event) => {
    const target = event.target;
    if (!target || !target.closest || !target.closest('input, textarea')) return;
    window.nyxih.requestTextFocus();
    setTimeout(() => {
      if (target.isConnected) target.focus();
    }, 60);
  },
  true
);
document.addEventListener('focusin', (event) => {
  if (event.target && event.target.closest && event.target.closest('input, textarea')) {
    window.nyxih.requestTextFocus();
  }
});
document.addEventListener('focusout', (event) => {
  if (!event.target || !event.target.closest || !event.target.closest('input, textarea')) return;
  setTimeout(() => {
    const active = document.activeElement;
    if (active && active.closest && active.closest('input, textarea')) return;
    window.nyxih.releaseTextFocus();
  }, 0);
});
