// Control panel (lil-gui) for sequence, fallout, environment and render.

import GUI from 'lil-gui';
import { state, setState } from '../state.js';

export function createGUI(handlers) {
  const gui = new GUI({ title: 'City Forge Controls', width: 310 });
  gui.domElement.classList.add('gui-lift');
  gui.close();

  /* ---- sequence ---- */
  const seq = gui.addFolder('① Construction Sequence');
  const seqCtrl = { stage: state.stage, play: false, view: 'complete' };
  seq.add(seqCtrl, 'stage', 0, 1, 0.001).name('progress').listen()
    .onFinishChange((v) => { seqCtrl.play = false; handlers.onStage(v); });
  const seqBtns = {
    excavation: () => handlers.onStage(0.11),
    foundations: () => handlers.onStage(0.24),
    structure: () => handlers.onStage(0.5),
    envelope: () => handlers.onStage(0.74),
    complete: () => handlers.onStage(1),
  };
  seq.add({ run: () => handlers.onPlay('stage') }, 'run').name('▶ simulate sequence');
  seq.add(seqBtns, 'excavation').name('site · excavation');
  seq.add(seqBtns, 'foundations').name('foundations · rebar');
  seq.add(seqBtns, 'structure').name('structure rising');
  seq.add(seqBtns, 'envelope').name('facade going up');
  seq.add(seqBtns, 'complete').name('complete');
  seq.open();

  /* ---- fallout ---- */
  const dmg = gui.addFolder('② Post-Nuclear Fallout');
  const dmgCtrl = { damage: state.damage };
  dmg.add(dmgCtrl, 'damage', 0, 1, 0.001).name('severity').listen()
    .onFinishChange((v) => handlers.onDamage(v));
  dmg.add({ run: () => handlers.onPlay('damage') }, 'run').name('▶ simulate blast');
  dmg.add({ p: () => handlers.onDamage(0.25) }, 'p').name('scorched');
  dmg.add({ p: () => handlers.onDamage(0.55) }, 'p').name('blown out');
  dmg.add({ p: () => handlers.onDamage(0.8) }, 'p').name('devastated');
  dmg.add({ p: () => handlers.onDamage(1) }, 'p').name('ground zero');

  /* ---- environment ---- */
  const env = gui.addFolder('③ Environment');
  const envCtrl = { time: state.time };
  env.add(envCtrl, 'time', 0, 1, 0.001).name('time of day').listen()
    .onFinishChange((v) => handlers.onTime(v));
  env.add({ p: () => handlers.onTime(0.3) }, 'p').name('morning');
  env.add({ p: () => handlers.onTime(0.5) }, 'p').name('noon');
  env.add({ p: () => handlers.onTime(0.72) }, 'p').name('golden hour');
  env.add({ p: () => handlers.onTime(0.9) }, 'p').name('night');

  /* ---- view ---- */
  const view = gui.addFolder('④ View');
  view.add({ p: () => handlers.onPreset('hero') }, 'p').name('hero shot');
  view.add({ p: () => handlers.onPreset('overview') }, 'p').name('city overview');
  view.add({ p: () => handlers.onPreset('street') }, 'p').name('street level');
  view.add({ p: () => handlers.onPreset('lobby') }, 'p').name('lobby entrance');
  view.add({ p: () => handlers.onPreset('rooftop') }, 'p').name('rooftop');
  view.add({ p: () => handlers.onPreset('groundZero') }, 'p').name('ground zero');
  const xr = { on: state.xray };
  view.add(xr, 'on').name('rebar x-ray (F)').listen()
    .onChange((v) => handlers.onXray(v));

  /* ---- city ---- */
  const city = gui.addFolder('⑤ City');
  const cityCtrl = { seed: String(state.seed) };
  city.add(cityCtrl, 'seed').name('seed');
  city.add({ p: () => handlers.onSeed(parseInt(cityCtrl.seed, 10) || 1) }, 'p').name('apply seed');
  city.add({ p: () => handlers.onSeed((Math.random() * 1e9) | 0) }, 'p').name('🎲 new city');

  /* ---- render ---- */
  const rend = gui.addFolder('⑥ Render');
  const rCtrl = { quality: state.quality, post: state.post };
  rend.add(rCtrl, 'quality', ['high', 'medium', 'low']).name('quality')
    .onChange((v) => handlers.onQuality(v));
  rend.add(rCtrl, 'post').name('post-processing')
    .onChange((v) => handlers.onPost(v));

  return {
    gui,
    sync(stage, damage, time, xray) {
      seqCtrl.stage = stage;
      dmgCtrl.damage = damage;
      envCtrl.time = time;
      xr.on = xray;
    },
  };
}
