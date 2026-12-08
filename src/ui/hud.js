import { POIS, nearestPoi, WATERLINE } from '../world/terrain.js';

// ---------------------------------------------------------------------------
// Level HUD: points of interest, telemetry, quality + camera modes.
// Kept deliberately quiet — this is a place, not a game menu.
// ---------------------------------------------------------------------------
export class Hud {
  constructor(level) {
    this.level = level;
    this.el = {
      hud: document.getElementById('hud'),
      depth: document.getElementById('tel-depth'),
      boids: document.getElementById('tel-boids'),
      fps: document.getElementById('tel-fps'),
      prompt: document.getElementById('prompt'),
      promptText: document.getElementById('prompt-text'),
      card: document.getElementById('poi-card'),
      eyebrow: document.getElementById('poi-eyebrow'),
      title: document.getElementById('poi-title'),
      body: document.getElementById('poi-body'),
      meta: document.getElementById('poi-meta'),
      camLabel: document.getElementById('cam-label'),
      camBtn: document.getElementById('btn-cam'),
      qLabel: document.getElementById('q-label'),
      hint: document.getElementById('hint'),
      crosshair: document.getElementById('crosshair'),
    };

    this.activePoi = null;
    this.showUntil = 0;
    this.fpsAcc = 0;
    this.fpsFrames = 0;
    this.seen = new Set();
    this.qualityNames = ['Low', 'Medium', 'High', 'Ultra'];

    this._bind();
  }

  _bind() {
    const l = this.level;
    this.el.camBtn?.addEventListener('click', () => l.toggleCamera());
    document.getElementById('btn-quality')?.addEventListener('click', () => l.cycleQuality());
    document.getElementById('btn-help')?.addEventListener('click', () => this.showControls());

    addEventListener('keydown', (e) => {
      if (e.code === 'KeyE') this.examine();
      if (e.code === 'KeyH') this.showControls();
      if (e.code === 'Escape') this.hideCard();
    });
  }

  showPoi(p, hold = 9) {
    if (!p) return;
    this.el.eyebrow.textContent = p.eyebrow;
    this.el.title.textContent = p.title;
    this.el.body.textContent = p.body;
    this.el.meta.textContent = p.meta;
    this.el.card.classList.add('show');
    this.el.hint.classList.add('faded');
    this.showUntil = performance.now() + hold * 1000;
  }

  hideCard() {
    this.el.card.classList.remove('show');
    this.showUntil = 0;
  }

  showControls() {
    this.el.eyebrow.textContent = 'Controls';
    this.el.title.textContent = 'Walking the drained reef';
    this.el.body.innerHTML =
      '<b>WASD</b> walk · <b>Shift</b> run · <b>Space</b> leap · <b>Drag</b> to look<br>' +
      '<b>E</b> examine the nearest landmark · <b>C</b> walk / orbit · <b>Q</b> quality<br>' +
      'Points of interest are marked by a soft glow; walk close and press E.';
    this.el.meta.textContent = '8 points of interest · 1.7 km of reef';
    this.el.card.classList.add('show');
    this.showUntil = performance.now() + 11000;
  }

  examine() {
    const p = this.activePoi;
    if (p) {
      this.showPoi(p, 14);
      this.seen.add(p.id);
    }
  }

  tick(dt, player) {
    const now = performance.now();

    // --- POI proximity ----------------------------------------------------
    this.moved = (this.moved || 0) + player.speed * dt;
    const engaged = this.moved > 6;
    const near = nearestPoi(player.pos.x, player.pos.z, 11);
    this.activePoi = near;
    // arrive → read. Only once the player has actually started walking.
    if (near && engaged && !this.seen.has(near.id) && near !== this._lastAuto) {
      this._lastAuto = near;
      this.showPoi(near, 8.5);
      this.seen.add(near.id);
    }
    this.el.prompt.classList.toggle('show', !!near && engaged && now > this.showUntil - 1000);
    if (near) this.el.promptText.textContent = 'examine ' + near.title;

    if (this.showUntil && now > this.showUntil) this.hideCard();

    // --- telemetry --------------------------------------------------------
    this.fpsAcc += dt;
    this.fpsFrames++;
    if (this.fpsAcc > 0.5) {
      const fps = this.fpsFrames / this.fpsAcc;
      this.el.fps.textContent = fps.toFixed(0);
      this.fpsAcc = 0;
      this.fpsFrames = 0;
    }
    const gy = player.pos.y;
    const depthBelowCeiling = WATERLINE - gy;
    this.el.depth.textContent = gy.toFixed(1) + ' m';
    const life = this.level.life;
    this.el.boids.textContent = life ? String(life.flocks.reduce((a, f) => a + f.n, 0)) : '—';
    this.el.crosshair.classList.toggle('show', this.level.mode === 'walk');
  }

  setCameraMode(mode) {
    this.el.camLabel.textContent = mode === 'walk' ? 'Walk' : 'Orbit';
    this.el.camBtn.classList.toggle('orbit', mode !== 'walk');
  }

  setQuality(name) {
    this.el.qLabel.textContent = name;
  }
}
