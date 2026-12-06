// Game catalogue & library (games live inside Game Center; installed via the Play Store).
import { Emitter, Store } from '../core/store.js';

export const GAMES = [
  { id: 'glimmer', name: 'Glimmer Legends', genre: '2.5D Platformer', dev: 'Frontier Games', rating: 4.9, size: 128, c1: '#7ed957', c2: '#1d3b2a', glyph: 'pip', preinstalled: true, desc: 'A painterly 2.5D platformer: flat, hand-drawn heroes running through deep, layered 3D worlds. Guide Pip, the limbless pit-crew spark, through Jungle Grove, Twilight Ruins and Cloud Peaks. Sprint, wall-jump, helicopter-glide and charge-punch with floating fists. Bubble enemies, grab King Lums for double value, smash the cages to free three Teensies per stage, and earn a gold cup at the trophy.', controls: '← → / A D move · Shift sprint · Space / ↑ jump, wall-jump, hold to glide · X punch (hold to charge)' },
  { id: 'lanerush', name: 'Lane Rush', genre: 'Arcade racer', dev: 'Frontier Games', rating: 4.7, size: 34, c1: '#ff6a1a', c2: '#3a0f2e', glyph: 'car', preinstalled: true, desc: 'Weave through neon traffic at ever-increasing speed. Grab boost cells, chain near-misses for multipliers and survive as long as you can.', controls: '← → / A D / tap left-right halves · Space = boost' },
  { id: 'lightsout', name: 'Lights Out', genre: 'Reaction', dev: 'Frontier Games', rating: 4.5, size: 8, c1: '#ff2d46', c2: '#1a0508', glyph: 'traffic', preinstalled: true, desc: 'The classic race-start reaction test. Five red lights, then lights out — launch as fast as you can. Jump the start and you\'re penalised.', controls: 'Tap / Space when the lights go out' },
  { id: 'solitaire', name: 'Solitaire Royale', genre: 'Card game', dev: 'Frontier Games', rating: 4.8, size: 16, c1: '#f4f4f6', c2: '#0a0a0b', glyph: 'cards', preinstalled: false, price: 99, desc: 'Classic Klondike solitaire, dealt on a pure-black table with crisp white cards and roomy, easy-to-read card fans. Drag stacks or tap a card to auto-move it, undo and hints. Once every card is face up, the game finishes itself.', controls: 'Drag cards or tap to auto-move · D draw · U / Ctrl+Z undo · H hint · A auto-finish' },
  { id: 'fusion', name: 'Fusion 2048', genre: 'Puzzle', dev: 'Gridline Studio', rating: 4.6, size: 12, c1: '#e8b04a', c2: '#3a2306', glyph: 'grid', preinstalled: false, desc: 'Merge power cells to reach the 2048 reactor core. Swipe or use the arrow keys. Perfect for short lobby waits.', controls: 'Swipe / arrow keys' },
  { id: 'breaker', name: 'Barrier Break', genre: 'Arcade', dev: 'Pixel Apex', rating: 4.4, size: 18, c1: '#22d3ee', c2: '#062a3a', glyph: 'shield', preinstalled: false, desc: 'Smash through layered barriers with a plasma puck. Power-ups, multi-ball and 12 handcrafted stages.', controls: 'Drag / ← → to move · Tap / Space to launch' },
];

class GameLib extends Emitter {
  get installed() {
    const l = Store.get('games.installed', GAMES.filter((g) => g.preinstalled).map((g) => g.id));
    // migration: newly preinstalled titles get added once to existing profiles
    const seen = Store.get('games.seenPre', []);
    const fresh = GAMES.filter((g) => g.preinstalled && !seen.includes(g.id));
    if (fresh.length) { fresh.forEach((g) => !l.includes(g.id) && l.unshift(g.id)); Store.set('games.installed', l); Store.set('games.seenPre', GAMES.filter((g) => g.preinstalled).map((g) => g.id)); }
    return l;
  }
  isInstalled(id) { return this.installed.includes(id); }
  install(id) { const l = this.installed; if (!l.includes(id)) { l.push(id); Store.set('games.installed', l); } this.emit('change'); }
  uninstall(id) { Store.set('games.installed', this.installed.filter((x) => x !== id)); this.emit('change'); }
  best(id) { return Store.get('games.best.' + id, 0); }
  setBest(id, v, lowerIsBetter = false) { const b = this.best(id); if (!b || (lowerIsBetter ? v < b : v > b)) { Store.set('games.best.' + id, v); return true; } return false; }
}
export const Games = new GameLib();

export function gameCover(g, w = 360, h = 220) {
  return `<div class="game-cover" style="width:${w}px;height:${h}px;--c1:${g.c1};--c2:${g.c2}">
    <div class="gc-grid"></div><div class="gc-glyph"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">${coverGlyph(g.glyph)}</svg></div>
    <div class="gc-name">${g.name}</div></div>`;
}
function coverGlyph(k) {
  return { cards: '<rect x="3" y="5" width="11" height="15" rx="2" transform="rotate(-10 8.5 12.5)"/><rect x="9" y="4" width="11" height="15" rx="2"/><path d="M14.5 9.2c-.9-1-2.6-.4-2.6 1 0 1.5 2.6 3 2.6 3s2.6-1.5 2.6-3c0-1.4-1.7-2-2.6-1z" fill="currentColor"/>', car: '<path d="M4 15.5V12l2-5h12l2 5v3.5"/><path d="M3 15.5h18v2.5H3z"/><circle cx="7" cy="18" r="1.6"/><circle cx="17" cy="18" r="1.6"/>', traffic: '<circle cx="5" cy="12" r="2.2"/><circle cx="9.5" cy="12" r="2.2"/><circle cx="14" cy="12" r="2.2"/><circle cx="18.5" cy="12" r="2.2"/>', grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>', pip: '<ellipse cx="12" cy="13" rx="5" ry="6"/><path d="M7 11a5 5 0 0 1 10 0"/><circle cx="4.5" cy="13" r="1.5"/><circle cx="19.5" cy="13" r="1.5"/><path d="M9 21h2M13 21h2"/><path d="M7 9 3 7"/>', shield: '<rect x="3" y="4" width="5" height="3" rx="1"/><rect x="9.5" y="4" width="5" height="3" rx="1"/><rect x="16" y="4" width="5" height="3" rx="1"/><rect x="6" y="8.5" width="5" height="3" rx="1"/><rect x="13" y="8.5" width="5" height="3" rx="1"/><circle cx="12" cy="16" r="1.5"/><path d="M8 20.5h8"/>' }[k] || '';
}
