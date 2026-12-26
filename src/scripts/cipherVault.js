import { syncSpoilerDisclosures } from '../lib/spoilerInteraction.mjs';
import { caesarShift, decodeCipherText, encodeCipherText, mapMusicCipher, normalizePassphrase } from '../lib/cipherVault.mjs';

const images = new Map();
const initializedVaults = new WeakSet();
const imageTypes = new Set(['image/png', 'image/jpeg', 'image/webp']);

function loadArchiveImage(url) {
  if (!images.has(url)) {
    const image = new Image();
    image.src = url;
    images.set(url, image.decode().then(() => image, () => null));
  }
  return images.get(url);
}

function initializeStages(root) {
  const all = root.querySelector('[data-cipher-all]');
  if (!all) return;
  for (const stage of root.querySelectorAll('[data-cipher-stage]')) {
    const chain = [...stage.querySelectorAll('details')];
    const form = stage.querySelector('form');
    const feedback = form.querySelector('output');
    let matched = false;

    function unlock() {
      syncSpoilerDisclosures(chain, { revealAll:all.checked, canRevealLast:matched });
    }

    for (const detail of chain) detail.addEventListener('toggle', unlock);
    form.addEventListener('submit', event => {
      event.preventDefault();
      matched = normalizePassphrase(form.elements.phrase.value) === normalizePassphrase(stage.dataset.phrase);
      feedback.textContent = matched ? '' : root.dataset.incorrect;
      unlock();
      if (matched) {
        chain.at(-1).open = true;
        chain.at(-1).querySelector('summary').focus();
      }
    });
    all.addEventListener('change', () => {
      for (const detail of chain) detail.open = all.checked;
      if (!all.checked) matched = false;
      unlock();
    });
    unlock();
  }
}

function visibleLayers(sources, controls) {
  return sources.flatMap((source, index) => {
    const { enabled, opacity } = controls[index];
    const alpha = Number(opacity.value) / 100;
    return enabled.checked && alpha > 0 ? [{ source, alpha }] : [];
  });
}

function paintLayers(canvas, visible, blend) {
  const context = canvas.getContext('2d');
  if (!context) return;
  context.clearRect(0, 0, canvas.width, canvas.height);
  if (!visible.length) return;

  const layers = visible.map(({ source, alpha }) => {
    const matrix = Array.isArray(source);
    const width = matrix ? Math.max(...source.map(row => row.length)) : source.naturalWidth ?? source.width;
    const height = matrix ? source.length : source.naturalHeight ?? source.height;
    const scale = Math.min(canvas.width / width, canvas.height / height);
    return { source, matrix, alpha, scale, width:width * scale, height:height * scale };
  });
  const width = Math.max(...layers.map(layer => layer.width));
  const height = Math.max(...layers.map(layer => layer.height));

  context.save();
  context.fillStyle = layers[0].alpha < 1 || blend === 'multiply' || blend === 'darken' ? '#fff' : '#000';
  context.fillRect((canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
  for (const [index, { source, matrix, alpha, scale, width, height }] of layers.entries()) {
    context.globalAlpha = alpha;
    context.globalCompositeOperation = index === 0 ? 'source-over' : blend;
    const x0 = (canvas.width - width) / 2;
    const y0 = (canvas.height - height) / 2;
    if (matrix) {
      source.forEach((row, y) => [...row].forEach((pixel, x) => {
        context.fillStyle = pixel === '1' ? '#fff' : '#000';
        context.fillRect(x0 + x * scale, y0 + y * scale, scale, scale);
      }));
    } else {
      context.drawImage(source, x0, y0, width, height);
    }
  }
  context.restore();
}

function initializeArchiveLayers(tool, canvas, controls, blend, status, invalid) {
  const sources = JSON.parse(tool.dataset.config);
  let renderVersion = 0;
  async function render() {
    const version = ++renderVersion;
    const mode = blend.value;
    const layers = await Promise.all(visibleLayers(sources, controls).map(async ({ source, alpha }) => ({
      source:typeof source === 'string' ? await loadArchiveImage(source) : source,
      alpha,
    })));
    if (version !== renderVersion || !tool.isConnected) return;
    const ready = layers.filter(layer => layer.source);
    status.textContent = ready.length === layers.length ? '' : invalid;
    paintLayers(canvas, ready, mode);
  }
  tool.addEventListener('input', render);
  render();
}

function initializeLocalLayers(tool, canvas, controls, blend, status, picker) {
  const reset = tool.querySelector('[data-cipher-layer-reset]');
  const lifetime = new AbortController();
  let bitmaps = [];
  let selectionVersion = 0;

  const render = () => paintLayers(canvas, visibleLayers(bitmaps, controls), blend.value);

  function clearImages() {
    selectionVersion++;
    bitmaps.forEach(bitmap => bitmap.close());
    bitmaps = [];
    for (const { group, enabled, opacity, filename } of controls) {
      group.hidden = true;
      enabled.checked = true;
      opacity.value = opacity.defaultValue;
      filename.textContent = '';
    }
    reset.disabled = true;
    status.textContent = '';
    render();
  }

  function resetLayers() {
    picker.value = '';
    blend.selectedIndex = 0;
    clearImages();
  }

  async function selectImages() {
    const files = [...picker.files];
    clearImages();
    if (!files.length) return;
    if (files.length < 2 || files.length > controls.length || files.some(file => !imageTypes.has(file.type))) {
      picker.value = '';
      status.textContent = status.dataset.invalidFiles;
      return;
    }

    reset.disabled = false;
    status.textContent = status.dataset.reading;
    const version = selectionVersion;
    const decoded = await Promise.all(files.map(async file => {
      try { return await createImageBitmap(file); }
      catch { return null; }
    }));
    const current = version === selectionVersion && tool.isConnected;
    if (!current || decoded.some(bitmap => !bitmap)) {
      decoded.forEach(bitmap => bitmap?.close());
      if (current) {
        picker.value = '';
        reset.disabled = true;
        status.textContent = status.dataset.invalidFiles;
      }
      return;
    }

    bitmaps = decoded;
    files.forEach((file, index) => {
      controls[index].filename.textContent = file.name;
      controls[index].group.hidden = false;
    });
    status.textContent = status.dataset.ready.replace('{count}', String(files.length));
    render();
  }

  picker.addEventListener('change', selectImages);
  reset.addEventListener('click', resetLayers);
  tool.addEventListener('input', event => {
    if (event.target !== picker) render();
  });
  window.addEventListener('pagehide', resetLayers, { signal:lifetime.signal });
  document.addEventListener('astro:before-swap', () => {
    resetLayers();
    lifetime.abort();
  }, { once:true });
}

function initializeTool(tool, invalid) {
  const field = name => tool.querySelector('[name="' + name + '"]');
  const canvas = tool.querySelector('canvas');
  if (canvas) {
    const controls = [...tool.querySelectorAll('[data-cipher-layer]')].map(group => ({
      group, enabled:group.querySelector('input[type="checkbox"]'), opacity:group.querySelector('input[type="range"]'),
      filename:group.querySelector('[data-cipher-file-name]'),
    }));
    const status = tool.querySelector('[data-cipher-layer-status]');
    const blend = field('blend');
    const picker = field('images');
    if (picker) initializeLocalLayers(tool, canvas, controls, blend, status, picker);
    else initializeArchiveLayers(tool, canvas, controls, blend, status, invalid);
    return;
  }

  const result = tool.querySelector('output');
  const value = name => field(name)?.value || '';
  function render() {
    try {
      switch (tool.dataset.cipherTool) {
        case 'caesar': {
          const shift = value('shift');
          tool.querySelector('[data-shift-value]').textContent = shift;
          result.textContent = caesarShift(value('text'), Number(shift));
          break;
        }
        case 'encoding': {
          const transform = value('direction') === 'encode' ? encodeCipherText : decodeCipherText;
          result.textContent = transform(value('text'), value('encoding'));
          break;
        }
        case 'music': {
          const bpm = value('bpm');
          const tonic = value('tonic');
          if (!bpm || !tonic) {
            result.textContent = '';
            break;
          }
          const { position, sum, letter } = mapMusicCipher(Number(bpm), tonic);
          result.textContent = bpm + ' + ' + position + ' = ' + sum + ' → ' + letter;
          break;
        }
      }
    } catch {
      result.textContent = invalid;
    }
  }
  tool.addEventListener('input', render);
  render();
}

function initializeCipherVaults() {
  for (const root of document.querySelectorAll('[data-cipher-vault]')) {
    if (initializedVaults.has(root)) continue;
    initializedVaults.add(root);
    initializeStages(root);
    for (const tool of root.querySelectorAll('[data-cipher-tool]')) initializeTool(tool, root.dataset.invalid);
  }
}

initializeCipherVaults();
document.addEventListener('astro:page-load', initializeCipherVaults);
