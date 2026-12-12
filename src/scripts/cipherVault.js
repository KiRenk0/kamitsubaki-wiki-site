import { syncSpoilerDisclosures } from '../lib/spoilerInteraction.mjs';
import { caesarShift, decodeCipherText, mapMusicCipher, normalizePassphrase } from '../lib/cipherVault.mjs';

for (const root of document.querySelectorAll('[data-cipher-vault]')) {
  const all = root.querySelector('[data-cipher-all]');
  const stages = [...root.querySelectorAll('[data-cipher-stage]')];
  for (const stage of stages) {
    const chain = [...stage.querySelectorAll('details')];
    const form = stage.querySelector('form');
    const feedback = form.querySelector('output');
    let matched = false;
    function unlock() {
      syncSpoilerDisclosures(chain,{revealAll:all.checked,canRevealLast:matched});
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
    const tool = stage.querySelector('[data-cipher-tool]');
    const config = JSON.parse(tool.dataset.config);
    const value = name => tool.querySelector('[name="' + name + '"]').value;
    const result = tool.querySelector('output');
    const canvas = tool.querySelector('canvas');
    function drawLayers() {
      const context = canvas.getContext('2d');
      if (!context) return;
      context.clearRect(0, 0, canvas.width, canvas.height);
      const layers = config.layers;
      const width = Math.max(...layers.flat().map(row => row.length));
      const height = Math.max(...layers.map(rows => rows.length));
      const size = Math.min(canvas.width / width, canvas.height / height);
      const x0 = (canvas.width - width * size) / 2;
      const y0 = (canvas.height - height * size) / 2;
      let first = true;
      for (const [index, rows] of layers.entries()) {
        if (!tool.querySelector('[name="layer-' + index + '"]').checked) continue;
        context.globalAlpha = Number(value('opacity-' + index)) / 100;
        context.globalCompositeOperation = first ? 'source-over' : value('blend');
        first = false;
        rows.forEach((row, y) => [...row].forEach((pixel, x) => {
          context.fillStyle = pixel === '1' ? '#fff' : '#000';
          context.fillRect(x0 + x * size, y0 + y * size, size, size);
        }));
      }
      context.globalAlpha = 1;
      context.globalCompositeOperation = 'source-over';
    }
    function render() {
      if (canvas) return drawLayers();
      try {
        switch (tool.dataset.cipherTool) {
          case 'caesar':
            tool.querySelector('[data-shift-value]').textContent = value('shift');
            result.textContent = caesarShift(value('text'), Number(value('shift')));
            break;
          case 'encoding':
            result.textContent = decodeCipherText(value('text'), value('encoding'));
            break;
          case 'music': {
            const mapped = mapMusicCipher(Number(value('bpm')), value('tonic'));
            result.textContent = value('bpm') + ' + ' + mapped.position + ' = ' + mapped.sum + ' → ' + mapped.letter;
            break;
          }
        }
      } catch {
        result.textContent = root.dataset.invalid;
      }
    }
    tool.addEventListener('input', render);
    render();
  }
}
