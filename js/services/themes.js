// Theme packs sold in the Play Store (Themes tab). A pack bundles a base colour scheme (data-theme on
// #device, defined in css/round5.css), accent, wallpaper (type + id), font and icon style; applying it
// just writes those Settings keys, so shell.applyTheme() does the rest. Ownership = Wallet item
// "theme:<id>".
// C++ port: ThemePack records → ThemeManager::apply(pack) sets the same token table.
import { Settings } from '../core/store.js';
import { Wallet } from './wallet.js';

export const THEME_PACKS = [
  { id: 'ember-gt', name: 'Ember GT', price: 300, dev: 'Frontier Design', theme: 'ember', accent: '#ff5a1f', wall: ['live', 'embers'], font: 'Rajdhani', icons: 'squircle',
    tag: 'Live wallpaper', desc: 'Molten orange on charcoal, with a live wallpaper of rising embers.', pv: { bg: '#120806', s: '#24120c', t: '#ffe9dc' } },
  { id: 'glacier', name: 'Glacier', price: 250, dev: 'Nordlys', theme: 'glacier', accent: '#5ad1ff', wall: ['live', 'aurora'], font: 'Inter', icons: 'circle',
    tag: 'Live wallpaper', desc: 'Ice-blue glass surfaces and a drifting aurora.', pv: { bg: '#06121c', s: '#0f2433', t: '#e6f7ff' } },
  { id: 'synthwave', name: "Synthwave '86", price: 400, dev: 'Neon Arcade', theme: 'synth', accent: '#ff2bd6', wall: ['live', 'horizon'], font: 'Orbitron', icons: 'squircle',
    tag: 'Best seller', desc: 'Magenta neon, chrome type and an endless retro horizon.', pv: { bg: '#12001f', s: '#2a0a40', t: '#ffe6fb' } },
  { id: 'heritage', name: 'BRG Heritage', price: 280, dev: 'Goodwood Studio', theme: 'racing', accent: '#e8b04a', wall: ['static', 'topo'], font: 'Inter', icons: 'rounded',
    tag: 'Classic', desc: 'British racing green with brass accents — vintage motorsport.', pv: { bg: '#04140c', s: '#0c2a1a', t: '#f4efe0' } },
  { id: 'stealth', name: 'Stealth', price: 150, dev: 'Frontier Design', theme: 'oled', accent: '#f2f2f2', wall: ['solid', '#000000'], font: 'Inter', icons: 'circle', iconStyle: 'mono',
    tag: 'OLED', desc: 'Pure black, white accents and monochrome icons. Zero distraction.', pv: { bg: '#000', s: '#111', t: '#fff' } },
  { id: 'dune', name: 'Dune', price: 220, dev: 'Sahara Labs', theme: 'sand', accent: '#e0a458', wall: ['gradient', '#1e130c,#9a8478,160'], font: 'Rajdhani', icons: 'teardrop',
    tag: 'Warm', desc: 'Desert dusk tones, sand surfaces and soft teardrop icons.', pv: { bg: '#1a120c', s: '#2c2018', t: '#f6ead8' } },
  { id: 'hyperdrive', name: 'Hyperdrive', price: 350, dev: 'Orbital', theme: 'midnight', accent: '#22d3ee', wall: ['live', 'warp'], font: 'Orbitron', icons: 'squircle',
    tag: 'Live wallpaper', desc: 'Deep-space navy with a warp-speed star field behind your car.', pv: { bg: '#040814', s: '#0c1426', t: '#e6f0ff' } },
  { id: 'paddock', name: 'Paddock Day', price: 180, dev: 'Pit Wall', theme: 'light', accent: '#ff2d46', wall: ['gradient', '#dfe3ea,#ffffff,180'], font: 'Inter', icons: 'rounded',
    tag: 'Light', desc: 'A bright daylight scheme with signal-red accents for sunny track days.', pv: { bg: '#eef1f5', s: '#ffffff', t: '#12151b' } },
  { id: 'plexus', name: 'Data Plexus', price: 260, dev: 'Apex Data Labs', theme: 'carbon', accent: '#3dffa8', wall: ['live', 'plexus'], font: 'JetBrains Mono', icons: 'rounded',
    tag: 'Live wallpaper', desc: 'Telemetry green, monospace type and a living network graph.', pv: { bg: '#050807', s: '#0f1613', t: '#e6fff4' } },
];

export const Themes = {
  packs: THEME_PACKS,
  get(id) { return THEME_PACKS.find((p) => p.id === id); },
  owns(id) { return Wallet.owns('theme:' + id); },
  buy(id) { const p = this.get(id); return Wallet.purchase('theme:' + id, p.price, p.name + ' theme', 'CR', 'Play Store'); },
  get active() { return Settings.get('display.themePack'); },
  apply(id) {
    const p = this.get(id); if (!p || !this.owns(id)) return false;
    const S = Settings;
    S.set('display.theme', p.theme); S.set('display.accent', p.accent); S.set('display.font', p.font);
    S.set('display.iconShape', p.icons); S.set('display.iconStyle', p.iconStyle || 'gloss');
    const [type, v] = p.wall; S.set('display.wallType', type);
    if (type === 'live') S.set('display.liveWall', v); else if (type === 'static') S.set('display.wallpaper', v); else if (type === 'gradient') S.set('display.wallGrad', v); else S.set('display.wallColor', v);
    S.set('display.themePack', id);
    return true;
  },
  /** Back to the stock look. */
  reset() { const S = Settings; S.set('display.themePack', ''); S.set('display.theme', 'carbon'); S.set('display.accent', '#ff6a1a'); S.set('display.font', 'Rajdhani'); S.set('display.iconShape', 'squircle'); S.set('display.iconStyle', 'gloss'); S.set('display.wallType', 'static'); S.set('display.wallpaper', 'aurora'); },
};
