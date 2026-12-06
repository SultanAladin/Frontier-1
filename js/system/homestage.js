// Home stage — the first home page is just the car, in 3D, with the time and date. A "director"
// camera cuts between slow cinematic shots (dolly, tracking, crane, wheel close-up…) with a short
// fade-through-black, or — if Director camera is off in Settings — a slow turntable.
// Lamps / underglow follow the Lighting app through SolidView.emissiveSource (main.js).
// C++ port: HomeStage = SolidRenderer + CameraDirector (keyframed shots, eased per shot).
import { Settings } from '../core/store.js';
import { h, clamp, smooth } from '../core/util.js';
import { Vehicle } from '../core/vehicle.js';
import { SolidView } from '../gfx/solid.js';
import { CV } from '../gfx/controlvehicle.js';

const T0 = { tx: 0, ty: 0.5, tz: 0, fov: 0.5 };
/** Each shot eases from `a` to `b` over `d` seconds. yaw 0 = looking at the nose (+z). */
export const SHOTS = [
  { name: 'Hero · front three-quarter', d: 10, a: { yaw: 0.5, pitch: 0.09, dist: 7.6 }, b: { yaw: 0.86, pitch: 0.13, dist: 6.7 } },
  { name: 'Profile · tracking', d: 9, a: { yaw: 1.52, pitch: 0.035, dist: 6.4, tz: 1.3 }, b: { yaw: 1.62, pitch: 0.05, dist: 6.4, tz: -1.3 } },
  { name: 'Rear · low dolly', d: 9, a: { yaw: 2.7, pitch: 0.05, dist: 6.6, ty: 0.42 }, b: { yaw: 3.3, pitch: 0.11, dist: 5.7, ty: 0.45 } },
  { name: 'Wheel · close-up', d: 7, a: { yaw: 0.95, pitch: 0.07, dist: 4.9, tx: 0.85, ty: 0.38, tz: 1.35, fov: 0.46 }, b: { yaw: 1.3, pitch: 0.1, dist: 4.3, tx: 0.85, ty: 0.38, tz: 1.35, fov: 0.46 } },
  { name: 'Crane · overhead', d: 10, a: { yaw: 3.9, pitch: 0.85, dist: 8.6 }, b: { yaw: 4.8, pitch: 1.18, dist: 8.0 } },
  { name: 'Nose · ground level', d: 8, a: { yaw: -0.18, pitch: 0.02, dist: 5.6, ty: 0.35 }, b: { yaw: 0.18, pitch: 0.06, dist: 5.0, ty: 0.38 } },
  { name: 'Wide · slow orbit', d: 11, a: { yaw: -1.3, pitch: 0.2, dist: 9.2 }, b: { yaw: -0.5, pitch: 0.12, dist: 8.2 } },
];

export class HomeStage {
  constructor(host) {
    this.el = h('div.home-stage');
    this.cv = h('canvas');
    this.fade = h('div.hs-fade');
    this.el.append(h('div.hs-floor'), this.cv, h('div.hs-vignette'), this.fade);
    host.prepend(this.el);
    this.shot = 0; this.t = 0;
    if (!CV.ready) { this.el.classList.add('nomodel'); return; }
    this.view = new SolidView(this.cv, { paint: Vehicle.paint, yaw: 0.6, pitch: 0.1, dist: 7.4, target: [0, 0.5, 0], interactive: false, fov: 0.5 });
    this.view.lights = 1;
    Vehicle.on('paint', () => this.view.setPaint(Vehicle.paint));
    this.view.onFrame = (dt) => this._direct(dt);
    this.applyMode();
    Settings.on('change', (k) => { if (k === 'display.homeCinematic' || k === '*') this.applyMode(); });
    this._jump(0);
  }
  get cinematic() { return Settings.get('display.homeCinematic'); }
  applyMode() {
    if (!this.view) return;
    this.view.autoRotate = this.cinematic ? 0 : 0.12;
    if (!this.cinematic) { Object.assign(this.view.goal, { pitch: 0.16, dist: 7.6 }); this.view.cam.target = [0, 0.5, 0]; this.view.cam.fov = 0.5; }
    else this._jump(this.shot);
    this.onShot?.(this.label);
  }
  get label() { return this.cinematic ? `CAM ${String(this.shot + 1).padStart(2, '0')} — ${SHOTS[this.shot].name.toUpperCase()}` : 'TURNTABLE'; }
  /** Cut to shot i (fade through black). */
  next() { if (!this.cinematic) return; this.fade.classList.add('on'); setTimeout(() => { this._jump((this.shot + 1) % SHOTS.length); this.fade.classList.remove('on'); }, 380); }
  _jump(i) { this.shot = i; this.t = 0; this._fading = false; this._pose(0, true); this.onShot?.(this.label); }
  _pose(p, snap) {
    const S = SHOTS[this.shot], a = { ...T0, ...S.a }, b = { ...T0, ...S.b }, e = smooth(clamp(p, 0, 1));
    const v = (k) => a[k] + (b[k] - a[k]) * e;
    const c = this.view.cam, g = this.view.goal;
    g.yaw = v('yaw'); g.pitch = v('pitch'); g.dist = v('dist');
    if (snap) { c.yaw = g.yaw; c.pitch = g.pitch; c.dist = g.dist; }
    c.target = [v('tx'), v('ty'), v('tz')]; c.fov = v('fov');
  }
  _direct(dt) {
    if (!this.cinematic) return;
    const S = SHOTS[this.shot];
    this.t += dt;
    this._pose(this.t / S.d, true);
    if (!this._fading && this.t > S.d - 0.4) { this._fading = true; this.fade.classList.add('on'); }
    if (this.t >= S.d) { this._jump((this.shot + 1) % SHOTS.length); setTimeout(() => this.fade.classList.remove('on'), 60); }
  }
  setDim(on) { this.el.classList.toggle('dim', on); }
}
