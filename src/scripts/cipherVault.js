import { syncSpoilerDisclosures } from '../lib/spoilerInteraction.mjs';
import { caesarShift, decodeCipherText, mapMusicCipher, normalizePassphrase } from '../lib/cipherVault.mjs';

const images = new Map();

function loadLayerImage(url) {
  if (!images.has(url)) {
    const image = new Image();
    image.src = url;
    images.set(url,image.decode().then(()=>image,()=>null));
  }
  return images.get(url);
}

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
    let renderVersion = 0;
    async function drawLayers() {
      const context = canvas.getContext('2d');
      if (!context) return;
      const version = ++renderVersion;
      const blend = value('blend');
      const visible = config.layers.flatMap((layer,index)=>{
        const opacity = Number(value('opacity-'+index))/100;
        return opacity>0 && tool.querySelector('[name="layer-'+index+'"]').checked ? [{layer,opacity}] : [];
      });
      const layers = await Promise.all(visible.map(async ({layer,opacity})=>{
        const image = typeof layer==='string' ? await loadLayerImage(layer) : null;
        if (typeof layer==='string' && !image) return null;
        const width = image ? image.naturalWidth : Math.max(...layer.map(row=>row.length));
        const height = image ? image.naturalHeight : layer.length;
        const scale = Math.min(canvas.width/width,canvas.height/height);
        return {layer,opacity,image,scale,width:width*scale,height:height*scale};
      }));
      if (version!==renderVersion) return;
      const failed = layers.some(layer=>!layer);
      result.hidden = !failed;
      result.textContent = failed ? root.dataset.invalid : '';
      context.clearRect(0,0,canvas.width,canvas.height);
      const ready = layers.filter(Boolean);
      if (!ready.length) return;
      const width = Math.max(...ready.map(layer=>layer.width));
      const height = Math.max(...ready.map(layer=>layer.height));
      context.fillStyle = ready[0].opacity<1 || blend==='multiply' || blend==='darken' ? '#fff' : '#000';
      context.fillRect((canvas.width-width)/2,(canvas.height-height)/2,width,height);
      for (const [index,layer] of ready.entries()) {
        context.globalAlpha = layer.opacity;
        context.globalCompositeOperation = index===0 ? 'source-over' : blend;
        const x0 = (canvas.width-layer.width)/2;
        const y0 = (canvas.height-layer.height)/2;
        if (layer.image) context.drawImage(layer.image,x0,y0,layer.width,layer.height);
        else layer.layer.forEach((row,y)=>[...row].forEach((pixel,x)=>{
          context.fillStyle = pixel==='1' ? '#fff' : '#000';
          context.fillRect(x0+x*layer.scale,y0+y*layer.scale,layer.scale,layer.scale);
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
