/**
 * Moonskai Live Studio Inspector (v0.3 — inspired by Babylon.js Inspector & Unity Editor)
 * Press F2 (or click Studio button) to live-tune Exposure, Bloom, Gobo Light, Fog,
 * Reflection Probe rebake, and monitor real-time FPS / Draw Calls / Triangles / ECS Entities.
 */
export function createStudioInspector({
  renderer,
  scene,
  bloomPass = null,
  goboLight = null,
  reflectionProbe = null,
  ecs = null,
  onPreset = null
} = {}) {
  const panel = document.createElement('aside');
  panel.id = 'moonskai-inspector';
  panel.style.cssText = `
    position: fixed; top: 74px; right: 16px; width: 285px; z-index: 35;
    padding: 14px 16px; border-radius: 16px; color: #ebf6ff;
    background: rgba(8, 17, 32, 0.86); backdrop-filter: blur(16px);
    border: 1px solid rgba(142, 245, 255, 0.35);
    box-shadow: 0 18px 48px rgba(0, 0, 0, 0.55);
    font-family: ui-monospace, 'Cascadia Code', monospace; font-size: 12px;
    display: none;
  `;

  panel.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
      <strong style="color:#8ef5ff;letter-spacing:0.06em;">⚙ MOONSKAI STUDIO v0.3</strong>
      <button id="mk-insp-close" style="background:none;border:none;color:#9cc;cursor:pointer;font-size:14px;">✕</button>
    </div>
    <div id="mk-insp-stats" style="padding:8px 10px;border-radius:10px;background:rgba(255,255,255,0.05);margin-bottom:10px;line-height:1.55;">
      FPS: -- | Draws: --<br/>Tris: -- | Entities: --
    </div>
    <label style="display:block;margin-bottom:8px;">
      Exposure: <span id="mk-val-exp">1.15</span>
      <input id="mk-sl-exp" type="range" min="0.5" max="2.0" step="0.05" value="${renderer.toneMappingExposure || 1.15}" style="width:100%;" />
    </label>
    <label style="display:block;margin-bottom:8px;">
      Bloom Strength: <span id="mk-val-bloom">${bloomPass ? bloomPass.strength.toFixed(2) : '0.42'}</span>
      <input id="mk-sl-bloom" type="range" min="0" max="1.4" step="0.02" value="${bloomPass ? bloomPass.strength : 0.42}" style="width:100%;" />
    </label>
    <label style="display:block;margin-bottom:8px;">
      Bloom Threshold: <span id="mk-val-thresh">${bloomPass ? bloomPass.threshold.toFixed(2) : '0.78'}</span>
      <input id="mk-sl-thresh" type="range" min="0.2" max="1.2" step="0.02" value="${bloomPass ? bloomPass.threshold : 0.78}" style="width:100%;" />
    </label>
    <label style="display:block;margin-bottom:10px;">
      Stained-Glass Gobo: <span id="mk-val-gobo">${goboLight ? Math.round(goboLight.intensity) : '160'}</span>
      <input id="mk-sl-gobo" type="range" min="0" max="360" step="5" value="${goboLight ? goboLight.intensity : 160}" style="width:100%;" />
    </label>
    <div style="display:flex;gap:6px;flex-wrap:wrap;">
      <button id="mk-rebake" style="flex:1;padding:6px;border-radius:8px;border:1px solid rgba(142,245,255,0.4);background:rgba(64,196,255,0.18);color:#fff;cursor:pointer;">Rebake IBL</button>
      <button id="mk-export" style="flex:1;padding:6px;border-radius:8px;border:1px solid rgba(255,220,130,0.4);background:rgba(255,200,90,0.15);color:#ffe7a6;cursor:pointer;">Export JSON</button>
    </div>
  `;
  document.body.appendChild(panel);

  let visible = false;
  function toggle(force) {
    visible = typeof force === 'boolean' ? force : !visible;
    panel.style.display = visible ? 'block' : 'none';
  }

  panel.querySelector('#mk-insp-close').onclick = () => toggle(false);
  panel.querySelector('#mk-sl-exp').oninput = (e) => {
    const v = parseFloat(e.target.value);
    renderer.toneMappingExposure = v;
    panel.querySelector('#mk-val-exp').textContent = v.toFixed(2);
  };
  panel.querySelector('#mk-sl-bloom').oninput = (e) => {
    const v = parseFloat(e.target.value);
    if (bloomPass) bloomPass.strength = v;
    panel.querySelector('#mk-val-bloom').textContent = v.toFixed(2);
  };
  panel.querySelector('#mk-sl-thresh').oninput = (e) => {
    const v = parseFloat(e.target.value);
    if (bloomPass) bloomPass.threshold = v;
    panel.querySelector('#mk-val-thresh').textContent = v.toFixed(2);
  };
  panel.querySelector('#mk-sl-gobo').oninput = (e) => {
    const v = parseFloat(e.target.value);
    if (goboLight) goboLight.intensity = v;
    panel.querySelector('#mk-val-gobo').textContent = Math.round(v);
  };
  panel.querySelector('#mk-rebake').onclick = () => {
    if (reflectionProbe) {
      const tex = reflectionProbe.bake(renderer, scene);
      scene.environment = tex;
    }
  };
  panel.querySelector('#mk-export').onclick = () => {
    const payload = {
      engine: 'Moonskai Game Engine Suite v0.3',
      exposure: renderer.toneMappingExposure,
      bloom: bloomPass ? { strength: bloomPass.strength, threshold: bloomPass.threshold } : null,
      entities: ecs ? ecs.serialize() : []
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'moonskai_scene_snapshot.json';
    a.click();
  };

  window.addEventListener('keydown', (e) => {
    if (e.code === 'F2') {
      e.preventDefault();
      toggle();
    }
  });

  let frames = 0;
  let lastT = performance.now();
  const statsEl = panel.querySelector('#mk-insp-stats');

  function tick() {
    frames++;
    const now = performance.now();
    if (now - lastT >= 500) {
      const fps = Math.round((frames * 1000) / (now - lastT));
      frames = 0;
      lastT = now;
      if (visible && statsEl) {
        const info = renderer.info.render;
        const entCount = ecs ? ecs.count : 0;
        statsEl.innerHTML = `FPS: <b style="color:#56f0ff">${fps}</b> | Draws: <b>${info.calls}</b><br/>Tris: <b>${(info.triangles / 1000).toFixed(1)}k</b> | Entities: <b>${entCount}</b>`;
      }
    }
  }

  return { toggle, tick, panel };
}
