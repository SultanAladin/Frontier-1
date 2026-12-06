// Clusters service — the catalogue of RPM instrument-cluster designs (rendered by the vendored
// Workbench encoder via gfx/clustergl.js), ownership (Wallet item ids "cluster:<slug>") and the
// cluster the car currently uses (persisted as frontier.cluster.theme).
// C++ port: ClusterCatalogue + the active theme id fed to InstrumentClusterEncoder::EncodeSurface.
import { Store, Emitter } from '../core/store.js';
import { Wallet } from './wallet.js';
import { ClusterPageCatalogue } from '../vendor/cluster/ClusterLayerAnalyzer.js';

// Commercial data layered over the engine catalogue (titles/descriptions come from the engine).
const META = [
  { price: 0, asset: 'CR', accent: '#ff5236', seam: [1.0, 0.42, 0.26], tags: ['Sport dial', 'G-meter', 'Flank bars'], rpm: '0–8.5K', vibe: 'Track day' },
  { price: 540, asset: 'CR', accent: '#ff2840', seam: [1.0, 0.2, 0.28], tags: ['Hockey-stick ramp', 'Octagon gear', 'Shift box'], rpm: '0–8.5K', vibe: 'Time attack' },
  { price: 3.2, asset: 'PXC', accent: '#e8c27a', seam: [1.0, 0.82, 0.5], tags: ['Guilloché', 'Watch-case', 'Ivory numerals'], rpm: '0–8.5K', vibe: 'Grand luxe' },
  { price: 420, asset: 'CR', accent: '#3d8bff', seam: [0.26, 0.6, 1.0], tags: ['Dual dial', 'Radar fans', 'ISO telltales'], rpm: '0–9K', vibe: 'Daily' },
  { price: 24, asset: 'NTR', accent: '#9fe3ff', seam: [0.62, 0.9, 1.0], tags: ['10K tach', 'Quad wings', 'Trip stack'], rpm: '0–10K', vibe: 'Grand tourer' },
];

export const CLUSTERS = ClusterPageCatalogue.map((p, i) => ({ ...p, ...META[i], id: 'cluster:' + p.slug }));

class ClustersImpl extends Emitter {
  get theme() { const t = Store.get('cluster.theme', 0); return CLUSTERS[t] && this.owns(t) ? t : 0; }
  get current() { return CLUSTERS[this.theme]; }
  owns(t) { const c = CLUSTERS[t]; return !!c && (c.price === 0 || Wallet.owns(c.id)); }
  /** Buy design t with its catalogue asset. Returns true when owned afterwards. */
  buy(t) { const c = CLUSTERS[t]; if (!c) return false; if (this.owns(t)) return true; const ok = Wallet.purchase(c.id, c.price, c.title + ' cluster', c.asset, 'Clusters'); if (ok) this.emit('change'); return ok; }
  select(t) { if (!this.owns(t) || t === this.theme) return false; Store.set('cluster.theme', t); this.emit('change'); this.emit('select', t); return true; }
}
export const Clusters = new ClustersImpl();
Wallet.on('change', () => Clusters.emit('owned'));
