// UI line icons (24px grid, stroke = currentColor) and multi-colour app icon artwork (100px grid).
// C++ port: export these SVGs once to an icon atlas (signed-distance-field texture) — see docs/PORTING.md.

const P = {
  back: '<path d="M15 5l-7 7 7 7"/>',
  home: '<circle cx="12" cy="12" r="7.5"/>',
  recents: '<rect x="5" y="5" width="14" height="14" rx="3"/>',
  apps: '<circle cx="6" cy="6" r="1.6"/><circle cx="12" cy="6" r="1.6"/><circle cx="18" cy="6" r="1.6"/><circle cx="6" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="18" cy="12" r="1.6"/><circle cx="6" cy="18" r="1.6"/><circle cx="12" cy="18" r="1.6"/><circle cx="18" cy="18" r="1.6"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  right: '<path d="M9 5l7 7-7 7"/>',
  left: '<path d="M15 5l-7 7 7 7"/>',
  down: '<path d="M5 9l7 7 7-7"/>',
  up: '<path d="M5 15l7-7 7 7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  more: '<circle cx="12" cy="5.5" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="12" cy="18.5" r="1.4"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M21.2 12h-2.4M5.2 12H2.8M18.5 5.5l-1.7 1.7M7.2 16.8l-1.7 1.7M18.5 18.5l-1.7-1.7M7.2 7.2L5.5 5.5"/><circle cx="12" cy="12" r="6.5"/>',
  wifi: '<path d="M2.5 9a14 14 0 0119 0M5.5 12.3a9.5 9.5 0 0113 0M8.6 15.6a5 5 0 016.8 0"/><circle cx="12" cy="19" r="1.2" fill="currentColor"/>',
  bluetooth: '<path d="M7 7l10 10-5 4V3l5 4L7 17"/>',
  signal: '<path d="M4 20v-3M9 20v-6M14 20v-9M19 20V5"/>',
  battery: '<rect x="2.5" y="7" width="17" height="10" rx="2.5"/><path d="M22 10.5v3"/><rect x="5" y="9.5" width="10" height="5" rx="1" fill="currentColor" stroke="none"/>',
  bell: '<path d="M6 16V11a6 6 0 0112 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 004 0"/>',
  belloff: '<path d="M6 16V11a6 6 0 019.5-4.9M18 11v5l1.5 2H8"/><path d="M10 20.5a2 2 0 004 0M3 3l18 18"/>',
  moon: '<path d="M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0013 0M12 17.5V21"/>',
  micoff: '<path d="M15 10V6a3 3 0 00-5.6-1.5M9 9v2a3 3 0 004.5 2.6M5.5 11a6.5 6.5 0 0010.4 5.2M18.5 11a6.4 6.4 0 01-.6 2.7M12 17.5V21M3 3l18 18"/>',
  headset: '<path d="M4 15v-3a8 8 0 0116 0v3"/><rect x="3" y="14" width="4" height="6" rx="1.5"/><rect x="17" y="14" width="4" height="6" rx="1.5"/><path d="M19 20c0 1.5-2 2-5 2"/>',
  volume: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 010 6M18 6.5a8 8 0 010 11"/>',
  mute: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>',
  play: '<path d="M7 4.5v15l12-7.5z" fill="currentColor"/>',
  pause: '<path d="M7 5v14M17 5v14" stroke-width="3.2"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/>',
  heart: '<path d="M12 20s-7.5-4.6-7.5-10.1A4.3 4.3 0 0112 7.4a4.3 4.3 0 017.5 2.5C19.5 15.4 12 20 12 20z"/>',
  comment: '<path d="M4 5h16v11H9l-5 4z"/>',
  share: '<circle cx="18" cy="5.5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="18.5" r="2.5"/><path d="M8.2 10.8l7.6-4M8.2 13.2l7.6 4"/>',
  bookmark: '<path d="M6 3.5h12v17l-6-4.5-6 4.5z"/>',
  star: '<path d="M12 3.5l2.6 5.5 6 .7-4.5 4.1 1.2 5.9L12 16.8l-5.3 2.9 1.2-5.9-4.5-4.1 6-.7z"/>',
  download: '<path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/>',
  trash: '<path d="M4.5 6.5h15M9.5 6.5V4h5v2.5M6.5 6.5l1 13.5h9l1-13.5M10 10.5v6M14 10.5v6"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 018 0v2.5"/>',
  unlock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 017.6-1.7"/>',
  car: '<path d="M4 15.5V12l2-5h12l2 5v3.5"/><path d="M3 15.5h18v2.5H3z"/><circle cx="7" cy="18" r="1.6"/><circle cx="17" cy="18" r="1.6"/><path d="M6.5 11.5h11"/>',
  pin: '<path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0113 0c0 4.8-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/>',
  navarrow: '<path d="M12 2.5l7.5 18.5L12 16.5 4.5 21z" fill="currentColor" stroke-linejoin="round"/>',
  fuel: '<path d="M5 20.5V5a1.5 1.5 0 011.5-1.5h7A1.5 1.5 0 0115 5v15.5M3.5 20.5h13M15 9h2a1.5 1.5 0 011.5 1.5v6a1.5 1.5 0 003 0V8l-3-3M7.5 7h5"/>',
  bolt: '<path d="M13 2.5L5 13.5h6l-1 8 8-11h-6z"/>',
  parking: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M10 17V7.5h3.2a2.8 2.8 0 010 5.6H10"/>',
  food: '<path d="M7 3v8a2 2 0 002 2v8M5 3v5a2 2 0 002 2M9 3v5a2 2 0 01-2 2M17 21V3c-2.5 1.5-3.5 4-3.5 8h3.5"/>',
  coin: '<circle cx="12" cy="12" r="8.5"/><path d="M14.6 9.2a3.2 3.2 0 100 5.6M9 10.5h4M9 13.5h4"/>',
  flag: '<path d="M5 21V4M5 4h12l-2.5 4L17 12H5"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 01-8 0zM8 6H4.5c0 3 1.5 4.5 3.7 4.8M16 6h3.5c0 3-1.5 4.5-3.7 4.8M12 13v4M8.5 20.5h7M10 17h4v3.5h-4z"/>',
  cards: '<rect x="3" y="5" width="11" height="15" rx="2" transform="rotate(-10 8.5 12.5)"/><rect x="9" y="4" width="11" height="15" rx="2"/><path d="M14.5 9.2c-.9-1-2.6-.4-2.6 1 0 1.5 2.6 3 2.6 3s2.6-1.5 2.6-3c0-1.4-1.7-2-2.6-1z" fill="currentColor" stroke="none"/>',
  gamepad: '<path d="M6.5 7.5h11a4 4 0 014 4.2l-.6 5a2.6 2.6 0 01-4.6 1.3l-1.8-2.4H9.5l-1.8 2.4a2.6 2.6 0 01-4.6-1.3l-.6-5a4 4 0 014-4.2z"/><path d="M8 10.5v3.5M6.25 12.25h3.5"/><circle cx="16" cy="11" r=".9" fill="currentColor"/><circle cx="17.6" cy="13.4" r=".9" fill="currentColor"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0116 0"/>',
  users: '<circle cx="9" cy="8.5" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0113 0M16 5.2a3.5 3.5 0 010 6.6M18 14a6.5 6.5 0 013.5 6"/>',
  send: '<path d="M21 3L10 14M21 3l-6.5 18-4.5-7-7-4.5z"/>',
  image: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="M20.5 16l-5-5-9 8.5"/>',
  brush: '<path d="M19.5 3.5c-3 1.5-8 6.5-9.5 9l2 2c2.5-1.5 7.5-6.5 9-9.5z"/><path d="M9.5 13.5c-2.5 0-4 1.8-4 3.8 0 1.4-.8 2.2-2 2.7 4.5 1.3 8.5-.5 8-4.5z"/>',
  eraser: '<path d="M8.5 20.5h11M4.8 15.2l9.4-9.4a2 2 0 012.8 0l2.2 2.2a2 2 0 010 2.8l-8.7 8.7a3 3 0 01-4.2 0l-1.5-1.5a2 2 0 010-2.8z"/><path d="M9 11l5 5"/>',
  undo: '<path d="M9 7L4.5 11.5 9 16"/><path d="M5 11.5h9.5a5 5 0 010 10H11"/>',
  redo: '<path d="M15 7l4.5 4.5L15 16"/><path d="M19 11.5H9.5a5 5 0 000 10H13"/>',
  bucket: '<path d="M5 11l7-7 7.5 7.5-6 6a3 3 0 01-4.2 0L5 13.2a1.5 1.5 0 010-2.2z"/><path d="M5 11.5h14M20 15.5s1.5 2 1.5 3a1.5 1.5 0 01-3 0c0-1 1.5-3 1.5-3z"/>',
  palette: '<path d="M12 3a9 9 0 100 18c1.3 0 2-1 1.6-2.1-.5-1.5.5-2.9 2-2.9H18a3 3 0 003-3C21 7 17 3 12 3z"/><circle cx="7.5" cy="11" r="1.3" fill="currentColor"/><circle cx="10" cy="7" r="1.3" fill="currentColor"/><circle cx="15" cy="7" r="1.3" fill="currentColor"/>',
  save: '<path d="M5 3.5h11l3.5 3.5v13.5h-15z"/><path d="M8 3.5v5h7v-5M7.5 20.5v-6.5h9v6.5"/>',
  folder: '<path d="M3.5 6.5a2 2 0 012-2h4l2 2.5h7a2 2 0 012 2v9a2 2 0 01-2 2h-13a2 2 0 01-2-2z"/>',
  refresh: '<path d="M20 11a8 8 0 00-14.3-4.3L4 9M4 4.5V9h4.5M4 13a8 8 0 0014.3 4.3L20 15M20 19.5V15h-4.5"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  sliders: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2.2"/><circle cx="10" cy="17" r="2.2"/>',
  gauge: '<path d="M4.2 17.5a8.5 8.5 0 1115.6 0"/><path d="M12 13.5l4.5-5"/><circle cx="12" cy="14" r="1.5" fill="currentColor"/>',
  engine: '<path d="M4 9.5h2.5V7h4V5.5h4V7h2l2 2.5h1.5v6H18l-2 2.5H8.5l-2-2.5H4z"/><path d="M2 11v4M10.5 11l-1.5 2.5h3L10.5 16"/>',
  tire: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="M12 3v5M12 16v5M3 12h5M16 12h5"/>',
  spring: '<path d="M8 3h8M8 21h8M7.5 5.5l9 2-9 2.5 9 2.5-9 2.5 9 2.5"/>',
  gear: '<circle cx="6" cy="6" r="2"/><circle cx="12" cy="6" r="2"/><circle cx="18" cy="6" r="2"/><circle cx="6" cy="18" r="2"/><circle cx="12" cy="18" r="2"/><path d="M6 8v10M12 8v10M18 8v4H6"/>',
  wind: '<path d="M3 9h11a3 3 0 10-3-3M3 15h15a3 3 0 11-3 3M3 12h7"/>',
  thermo: '<path d="M10 14.5V5a2 2 0 014 0v9.5a4 4 0 11-4 0z"/><path d="M12 9v8"/>',
  fan: '<circle cx="12" cy="12" r="1.8"/><path d="M12 10.2C10 7 10.5 3.5 13 3.5c2.6 0 2.5 4-1 6.7M13.8 12c3.2-2 6.7-1.5 6.7 1 0 2.6-4 2.5-6.7-1M12 13.8c2 3.2 1.5 6.7-1 6.7-2.6 0-2.5-4 1-6.7M10.2 12c-3.2 2-6.7 1.5-6.7-1 0-2.6 4-2.5 6.7 1"/>',
  seat: '<path d="M7 3.5c1.5 0 2.3 1 2.5 2.5l1.3 8.5h6.7a2 2 0 012 2v1H9L6 6.5c-.4-1.7.4-3 1-3z"/><path d="M9 17.5v3M17.5 17.5v3"/>',
  layers: '<path d="M12 3.5l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
  crosshair: '<circle cx="12" cy="12" r="7.5"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>',
  route: '<circle cx="6" cy="18.5" r="2.5"/><circle cx="18" cy="5.5" r="2.5"/><path d="M8.5 18.5H16a3 3 0 000-6H8a3 3 0 010-6h7.5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  timer: '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.5 1.5M9.5 2.5h5M12 2.5V6"/>',
  shield: '<path d="M12 3l7.5 3v5.5c0 4.6-3.2 8.3-7.5 9.5-4.3-1.2-7.5-4.9-7.5-9.5V6z"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9c-2.5-2.5-3.5-5.5-3.5-9s1-6.5 3.5-9z"/>',
  text: '<path d="M5 6.5V4.5h14v2M12 4.5v15M9 19.5h6"/>',
  grid: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>',
  chip: '<rect x="6.5" y="6.5" width="11" height="11" rx="2"/><path d="M9.5 3v3.5M14.5 3v3.5M9.5 17.5V21M14.5 17.5V21M3 9.5h3.5M3 14.5h3.5M17.5 9.5H21M17.5 14.5H21"/>',
  storage: '<ellipse cx="12" cy="6" rx="7.5" ry="2.8"/><path d="M4.5 6v12c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8V6M4.5 12c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8"/>',
  code: '<path d="M8.5 7L3.5 12l5 5M15.5 7l5 5-5 5M13.5 4.5l-3 15"/>',
  power: '<path d="M12 3v8M7 5.8a7.5 7.5 0 1010 0"/>',
  hash: '<path d="M5 9h15M4 15h15M10 4l-2 16M16 4l-2 16"/>',
  door: '<path d="M5 20.5V4.5a1 1 0 011-1h9l4 4v13M3 20.5h18M14 12.5h1.5"/>',
  light: '<path d="M9 18h6M10 21h4M12 3a6 6 0 00-3.5 10.9V16h7v-2.1A6 6 0 0012 3z"/>',
  horn: '<path d="M3 10v4h3l9 5V5L6 10z"/><path d="M18 9.5c1 1.3 1 3.7 0 5"/>',
  wave: '<path d="M2 12h2l2-6 3 12 3-9 3 6 2-3h5"/>',
  steering: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/><path d="M3.5 10.5l6 1M14.5 11.5l6-1M12 14.5V21"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V5.5A1.5 1.5 0 0014.5 4h-9A1.5 1.5 0 004 5.5v9A1.5 1.5 0 005.5 16H8"/>',
  zoomin: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5M8.5 11h5M11 8.5v5"/>',
  zoomout: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5M8.5 11h5"/>',
  threeD: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/>',
  traffic: '<rect x="8" y="3" width="8" height="18" rx="3"/><circle cx="12" cy="7.5" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><circle cx="12" cy="16.5" r="1.4" fill="currentColor"/>',
  home2: '<path d="M4 11l8-7 8 7v9.5h-5.5v-6h-5v6H4z"/>',
  work: '<rect x="3.5" y="7.5" width="17" height="12" rx="2"/><path d="M9 7.5V5h6v2.5M3.5 12.5h17"/>',
  arena: '<ellipse cx="12" cy="12" rx="9" ry="5.5"/><ellipse cx="12" cy="12" rx="4.5" ry="2.5"/><path d="M12 6.5v-3l3 1.5-3 1.5"/>',
  turnL: '<path d="M16 21v-8a4 4 0 00-4-4H5M9 5L5 9l4 4"/>',
  turnR: '<path d="M8 21v-8a4 4 0 014-4h7M15 5l4 4-4 4"/>',
  straight: '<path d="M12 21V4M7 9l5-5 5 5"/>',
  uturn: '<path d="M8 21V9a4 4 0 018 0v4M12 9.5l4 4 4-4"/>',
  finish: '<path d="M5 21V4M5 4h14v9H5"/><path d="M5 4h3.5v4.5H5zM12 4h3.5v4.5H12zM8.5 8.5H12V13H8.5zM15.5 8.5H19V13h-3.5z" fill="currentColor" stroke="none"/>',
};

export function icon(name, cls = '') {
  return `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${P[name] || P.info}</svg>`;
}
export const iconNames = Object.keys(P);

/* ---------------------------------------------------------------------------
   App icon artwork (multi-colour, 100x100). Modelled on the "car theme icon" set.
   --------------------------------------------------------------------------- */
const ART = {
  settings: `<circle cx="50" cy="50" r="30" fill="url(#gS)"/><circle cx="50" cy="50" r="13" fill="#fff" stroke="#c7ccd4" stroke-width="2"/><path d="M50 50 L58 36" stroke="#9aa1ac" stroke-width="5" stroke-linecap="round"/>
    ${[...Array(9)].map((_, i) => { const a = (-210 + i * 30) * Math.PI / 180; return `<circle cx="${50 + Math.cos(a) * 38}" cy="${50 + Math.sin(a) * 38}" r="2.6" fill="${i < 6 ? '#35d07f' : '#3b3f47'}"/>`; }).join('')}`,
  store: `<path d="M24 34h52l-4 44a6 6 0 01-6 5H34a6 6 0 01-6-5z" fill="#fff" opacity=".96"/><path d="M38 34v-6a12 12 0 0124 0v6" fill="none" stroke="#fff" stroke-width="5"/><path d="M38 52c4 8 20 8 24 0" fill="none" stroke="#e5283a" stroke-width="5" stroke-linecap="round"/>`,
  feed: `<rect x="22" y="20" width="56" height="18" rx="6" fill="#fff" opacity=".45"/><rect x="18" y="32" width="64" height="50" rx="9" fill="#fff"/><rect x="26" y="40" width="22" height="18" rx="4" fill="#6d5dfc"/><rect x="53" y="41" width="22" height="5" rx="2.5" fill="#c9cbe0"/><rect x="53" y="51" width="16" height="5" rx="2.5" fill="#c9cbe0"/><path d="M38 76s-9-5.5-9-11.5a4.8 4.8 0 019-2.4 4.8 4.8 0 019 2.4c0 6-9 11.5-9 11.5z" fill="#ff4d6d"/><rect x="53" y="64" width="22" height="5" rx="2.5" fill="#e3e4ef"/>`,
  navigation: `<circle cx="50" cy="50" r="31" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="2"/>${[...Array(24)].map((_, i) => { const a = i * 15 * Math.PI / 180; return `<line x1="${50 + Math.cos(a) * 27}" y1="${50 + Math.sin(a) * 27}" x2="${50 + Math.cos(a) * 31}" y2="${50 + Math.sin(a) * 31}" stroke="#fff" stroke-opacity=".5" stroke-width="1.5"/>`; }).join('')}<path d="M62 30 L54 54 L38 70 L46 46 Z" fill="#fff"/><path d="M62 30 L46 46 L54 54 Z" fill="#cfe3ff"/>`,
  gamecenter: `<path d="M41 20h18v21h21v18H59v21H41V59H20V41h21z" fill="#2f3542" stroke="#4a5263" stroke-width="2" stroke-linejoin="round"/><path d="M50 25l5 7H45z" fill="#ffb800"/><path d="M50 75l5-7H45z" fill="#ff4757"/><path d="M25 50l7-5v10z" fill="#2ed573"/><path d="M75 50l-7-5v10z" fill="#1e90ff"/><circle cx="50" cy="50" r="6" fill="#1b1f27"/>`,
  configurator: `<circle cx="58" cy="60" r="20" fill="#1b1e24" stroke="#ff7a1a" stroke-width="4"/><circle cx="58" cy="60" r="8" fill="none" stroke="#ff7a1a" stroke-width="3"/>${[0, 72, 144, 216, 288].map((d) => { const a = d * Math.PI / 180; return `<line x1="${58 + Math.cos(a) * 8}" y1="${60 + Math.sin(a) * 8}" x2="${58 + Math.cos(a) * 17}" y2="${60 + Math.sin(a) * 17}" stroke="#ff7a1a" stroke-width="2.5"/>`; }).join('')}
    <path d="M30 18v6M24 24h12M24 30l12 4-12 4 12 4-12 4 12 4-12 4" fill="none" stroke="#3ee6d6" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M30 58v8" stroke="#3ee6d6" stroke-width="3.5" stroke-linecap="round"/>`,
  paint: `<rect x="22" y="22" width="48" height="20" rx="7" fill="url(#gP)"/><path d="M70 30h6a4 4 0 014 4v8a4 4 0 01-4 4H50v8" fill="none" stroke="#7a7f8a" stroke-width="4.5" stroke-linejoin="round"/><rect x="45" y="54" width="10" height="26" rx="4" fill="#3b3f47"/><path d="M28 50c0 0-5 7-5 10a5 5 0 0010 0c0-3-5-10-5-10z" fill="#ff5a36"/>`,
  audio: `<path d="M50 78a30 30 0 1130-30" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="5" stroke-linecap="round"/><path d="M20 48a30 30 0 0150-22" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/><path d="M28 56h6l4-12 6 22 6-30 6 26 4-10 4 4h8" fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>`,
  radio: `<rect x="18" y="20" width="64" height="24" rx="6" fill="#2d3038"/>${[...Array(13)].map((_, i) => `<line x1="${25 + i * 4.2}" y1="${i % 3 ? 36 : 32}" x2="${25 + i * 4.2}" y2="40" stroke="#8a909c" stroke-width="1.4"/>`).join('')}<line x1="60" y1="24" x2="60" y2="41" stroke="#ff3b4e" stroke-width="2.5"/>
    ${[...Array(6)].map((_, i) => `<line x1="${27 + i * 5}" y1="${66 - [6, 11, 15, 9, 13, 6][i]}" x2="${27 + i * 5}" y2="${66 + [6, 11, 15, 9, 13, 6][i]}" stroke="#5b6170" stroke-width="2.8" stroke-linecap="round"/>`).join('')}<circle cx="66" cy="66" r="13" fill="#fff" stroke="#d6d9df" stroke-width="2"/><circle cx="66" cy="66" r="13" fill="url(#gK)"/>`,
  vehicle: `<rect x="34" y="14" width="32" height="72" rx="14" fill="none" stroke="#3ee6d6" stroke-width="2.5"/><path d="M38 34h24l-3 12H41z M40 66h20l2-8H38z" fill="#3ee6d6" fill-opacity=".25" stroke="#3ee6d6" stroke-width="1.8"/><path d="M50 16v68" stroke="#3ee6d6" stroke-opacity=".4" stroke-width="1.2"/>
    <rect x="26" y="24" width="7" height="14" rx="3" fill="#ff8a1a"/><rect x="67" y="24" width="7" height="14" rx="3" fill="#ff8a1a"/><rect x="26" y="62" width="7" height="14" rx="3" fill="#ff8a1a"/><rect x="67" y="62" width="7" height="14" rx="3" fill="#ff8a1a"/>`,
  calculator: `<rect x="22" y="22" width="25" height="25" rx="5" fill="#5a5f6a"/><rect x="53" y="22" width="25" height="25" rx="5" fill="#5a5f6a"/><rect x="22" y="53" width="25" height="25" rx="5" fill="#5a5f6a"/><rect x="53" y="53" width="25" height="25" rx="5" fill="#ff9a1a"/>
    <path d="M34.5 28v13M28 34.5h13M59 34.5h13M29.5 60.5l10 10M39.5 60.5l-10 10M59 62h13M59 69h13" stroke="#fff" stroke-width="3.2" stroke-linecap="round"/>`,
  exchange: `<circle cx="38" cy="30" r="13" fill="url(#gX)"/><text x="38" y="35.5" text-anchor="middle" font-family="Inter,sans-serif" font-weight="700" font-size="14" fill="#fff">P</text>
    <circle cx="60" cy="26" r="11" fill="#ffb020"/><text x="60" y="30.5" text-anchor="middle" font-family="Inter,sans-serif" font-weight="700" font-size="12" fill="#fff">¢</text>
    <rect x="18" y="36" width="64" height="46" rx="12" fill="#fff"/><rect x="18" y="36" width="64" height="12" rx="6" fill="#e6e6ea"/>
    <rect x="56" y="54" width="26" height="16" rx="8" fill="#111"/><circle cx="64" cy="62" r="3.2" fill="#fff"/>`,
  missions: `<path d="M30 20h40v14a20 20 0 01-40 0z" fill="#fff"/><path d="M30 24H20a10 10 0 0010 14M70 24h10a10 10 0 01-10 14" fill="none" stroke="#fff" stroke-width="4"/><rect x="45" y="52" width="10" height="14" fill="#fff" opacity=".85"/><rect x="34" y="66" width="32" height="10" rx="3" fill="#7a3e00"/><path d="M50 26l3 6 6.5 1-4.7 4.5 1.1 6.5L50 41l-5.9 3 1.1-6.5L40.5 33l6.5-1z" fill="#f08c00"/>`,
  pitcrew: `<circle cx="44" cy="54" r="26" fill="#1d1f24"/><circle cx="44" cy="54" r="26" fill="none" stroke="#3a3d45" stroke-width="6" stroke-dasharray="4 4"/><circle cx="44" cy="54" r="12" fill="#c9ced6"/><circle cx="44" cy="54" r="4" fill="#5a5f6a"/><path d="M60 30l16-16 8 8-16 16" fill="#fff"/><path d="M58 32l10 10-6 6-10-10z" fill="#ffd2d6"/><circle cx="80" cy="18" r="6" fill="none" stroke="#fff" stroke-width="4"/>`,
  laptimer: `<circle cx="50" cy="52" r="29" fill="#fff" stroke="#d9dce2" stroke-width="3"/><rect x="45" y="14" width="10" height="8" rx="2" fill="#3b3f47"/>${[...Array(12)].map((_, i) => { const a = i * 30 * Math.PI / 180; return `<line x1="${50 + Math.cos(a) * 22}" y1="${52 + Math.sin(a) * 22}" x2="${50 + Math.cos(a) * 25}" y2="${52 + Math.sin(a) * 25}" stroke="#9aa0aa" stroke-width="2"/>`; }).join('')}<path d="M50 52V34" stroke="#2d3038" stroke-width="4" stroke-linecap="round"/><path d="M50 52l14 9" stroke="#ff5a1a" stroke-width="3" stroke-linecap="round"/><circle cx="50" cy="52" r="4" fill="#ff5a1a"/>`,
  notes: `<rect x="22" y="16" width="56" height="68" rx="6" fill="#fff6c9"/><rect x="22" y="16" width="56" height="14" rx="6" fill="#ffd23f"/><rect x="22" y="24" width="56" height="6" fill="#ffd23f"/>${[40, 50, 60, 70].map((y) => `<line x1="30" y1="${y}" x2="70" y2="${y}" stroke="#e2d38c" stroke-width="2"/>`).join('')}<line x1="34" y1="30" x2="34" y2="84" stroke="#ff8a8a" stroke-width="1.6"/>`,
  telemetry: `<path d="M18 74h64" stroke="#fff" stroke-opacity=".3" stroke-width="2"/><path d="M18 64l12-8 10 6 12-22 10 10 10-18 10 6" fill="none" stroke="#3dffa8" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M18 64l12-8 10 6 12-22 10 10 10-18 10 6V74H18z" fill="url(#gT)" opacity=".5"/><circle cx="72" cy="32" r="4.5" fill="#fff"/>`,
  messaging: `<path d="M50 18c-18.8 0-33 13.2-33 30.4 0 9.4 4.3 17.6 11.3 23.2V84l11-6.1c3.4.9 7 1.4 10.7 1.4 18.8 0 33-13.2 33-30.4S68.8 18 50 18z" fill="#fff"/><path d="m30 57 13-14 7 7 13-7-13 14-7-7z" fill="#0a6cff"/><circle cx="76" cy="24" r="10" fill="#ff375f" stroke="#fff" stroke-width="3"/><path d="M76 19v10M71 24h10" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`,
  lobbies: `<circle cx="50" cy="50" r="30" fill="none" stroke="#fff" stroke-width="4"/><ellipse cx="50" cy="50" rx="13" ry="30" fill="none" stroke="#fff" stroke-width="3.5"/><path d="M20 50h60M24 35h52M24 65h52" stroke="#fff" stroke-width="3" opacity=".8"/><circle cx="72" cy="72" r="13" fill="#3dffa8" stroke="#0b3d2c" stroke-width="3"/><path d="M66 72l4 4 8-8" stroke="#0b3d2c" stroke-width="3.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
  lighting: `<ellipse cx="50" cy="50" rx="40" ry="30" fill="url(#gLt)"/><path d="M18 46c10-11 44-15 66-10 2 1 3 3 2 5-3 12-10 20-21 22l-32 2c-9 0-15-6-16-13-.4-2 0-4 1-6z" fill="#141517" stroke="#5c6068" stroke-width="2"/><path d="M24 47c16-8 40-10 58-7" fill="none" stroke="#fff6e8" stroke-width="3.2" stroke-linecap="round"/><circle cx="36" cy="55" r="8" fill="#fff3d6"/><circle cx="36" cy="55" r="3.5" fill="#fff"/><rect x="50" y="51" width="22" height="8" rx="3" fill="#2a2c31"/><path d="M53 55h16" stroke="#fff3d6" stroke-width="3" stroke-linecap="round" stroke-dasharray="3 2.5"/>`,
  magazines: `<rect x="30" y="18" width="46" height="62" rx="5" fill="#ff3b4e" transform="rotate(8 53 49)"/><rect x="22" y="20" width="48" height="64" rx="5" fill="#fff"/><rect x="22" y="20" width="48" height="16" rx="5" fill="#111"/><text x="46" y="32.5" text-anchor="middle" font-family="Inter,sans-serif" font-weight="800" font-size="10" fill="#fff" letter-spacing="1">APEX</text>
    <path d="M28 66l8-8h20l8 8v6H28z" fill="#ff6a1a"/><circle cx="35" cy="72" r="4" fill="#111"/><circle cx="57" cy="72" r="4" fill="#111"/><rect x="28" y="42" width="26" height="3" rx="1.5" fill="#bbb"/><rect x="28" y="48" width="18" height="3" rx="1.5" fill="#ddd"/>`,
  clusters: `<path d="M24 74A30 30 0 1 1 76 74" fill="none" stroke="#2a2d34" stroke-width="7" stroke-linecap="round"/><path d="M24 74A30 30 0 0 1 72 34" fill="none" stroke="#ff5236" stroke-width="7" stroke-linecap="round"/><line x1="24.0" y1="71.0" x2="29.2" y2="68.0" stroke="#fff" stroke-width="3" stroke-linecap="round"/><line x1="20.0" y1="56.0" x2="26.0" y2="56.0" stroke="#fff" stroke-width="3" stroke-linecap="round"/><line x1="24.0" y1="41.0" x2="29.2" y2="44.0" stroke="#fff" stroke-width="3" stroke-linecap="round"/><line x1="35.0" y1="30.0" x2="38.0" y2="35.2" stroke="#fff" stroke-width="3" stroke-linecap="round"/><line x1="50.0" y1="26.0" x2="50.0" y2="32.0" stroke="#fff" stroke-width="3" stroke-linecap="round"/><line x1="65.0" y1="30.0" x2="62.0" y2="35.2" stroke="#fff" stroke-width="3" stroke-linecap="round"/><line x1="76.0" y1="41.0" x2="70.8" y2="44.0" stroke="#fff" stroke-width="3" stroke-linecap="round"/><line x1="80.0" y1="56.0" x2="74.0" y2="56.0" stroke="#ff3b2e" stroke-width="3" stroke-linecap="round"/><line x1="76.0" y1="71.0" x2="70.8" y2="68.0" stroke="#ff3b2e" stroke-width="3" stroke-linecap="round"/><path d="M50 56L70 37" stroke="#fff" stroke-width="4" stroke-linecap="round"/><circle cx="50" cy="56" r="6" fill="#fff"/><text x="50" y="84" text-anchor="middle" font-family="Orbitron,sans-serif" font-weight="700" font-size="10" fill="#ff8a6a">RPM</text>`,
  climate: `<path d="M24 66c4-6 12-6 16 0s12 6 16 0 12-6 16 0" fill="none" stroke="#ff8a3d" stroke-width="4.5" stroke-linecap="round"/><path d="M24 78c4-6 12-6 16 0s12 6 16 0 12-6 16 0" fill="none" stroke="#4aa8ff" stroke-width="4.5" stroke-linecap="round"/><rect x="42" y="14" width="16" height="40" rx="8" fill="none" stroke="#fff" stroke-width="4"/><circle cx="50" cy="50" r="10" fill="#fff"/><path d="M50 26v20" stroke="#ff8a3d" stroke-width="5" stroke-linecap="round"/><path d="M64 22h8M64 30h6M64 38h8" stroke="#fff" stroke-opacity=".55" stroke-width="3" stroke-linecap="round"/>`,
  sensors: `<path d="M27 26a34 34 0 0 1 46 0" fill="none" stroke="#ff8a1a" stroke-width="4.5" stroke-linecap="round"/><path d="M33 33a24 24 0 0 1 34 0" fill="none" stroke="#ff8a1a" stroke-opacity=".6" stroke-width="4" stroke-linecap="round"/><path d="M27 74a34 34 0 0 0 46 0" fill="none" stroke="#5a5f6a" stroke-width="4.5" stroke-linecap="round"/><path d="M33 67a24 24 0 0 0 34 0" fill="none" stroke="#5a5f6a" stroke-width="4" stroke-linecap="round"/><rect x="40" y="35" width="20" height="30" rx="8" fill="none" stroke="#fff" stroke-width="3"/><path d="M43 43h14M43 57h14" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/><path d="M20 50h8M72 50h8" stroke="#2ee6d6" stroke-width="4" stroke-linecap="round"/>`,
  _default: `<circle cx="50" cy="50" r="22" fill="#fff" opacity=".9"/>`,
};

/** Shared gradients — injected once into the document (never inside display:none subtrees). */
export const ICON_DEFS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
  <radialGradient id="gS" cx="40%" cy="35%"><stop offset="0" stop-color="#b9bec8"/><stop offset="1" stop-color="#7d838f"/></radialGradient>
  <linearGradient id="gP" x1="0" x2="1"><stop offset="0" stop-color="#ff3d6e"/><stop offset=".35" stop-color="#ffb02e"/><stop offset=".65" stop-color="#2ec4ff"/><stop offset="1" stop-color="#8b5cf6"/></linearGradient>
  <radialGradient id="gK" cx="35%" cy="30%"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#cfd3da"/></radialGradient>
  <linearGradient id="gX" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#c4b5fd"/><stop offset="1" stop-color="#7c3aed"/></linearGradient>
  <linearGradient id="gT" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3dffa8"/><stop offset="1" stop-color="#3dffa8" stop-opacity="0"/></linearGradient>
  <radialGradient id="gLt" cx="45%" cy="55%"><stop offset="0" stop-color="#ffe2a8" stop-opacity=".75"/><stop offset="1" stop-color="#ffe2a8" stop-opacity="0"/></radialGradient>
</defs></svg>`;

/** App icon HTML. Shape & style come from CSS classes on #device (data-icon-shape / data-icon-style). */
export function appIcon(app, size = 96) {
  const ic = app.icon || {};
  const [c1, c2] = ic.bg || ['#444', '#222'];
  const art = ART[ic.art || app.id] || ART._default;
  return `<div class="appicon" style="--s:${size}px;--c1:${c1};--c2:${c2};--mono:${ic.mono || c1}">
    <div class="appicon-bg"></div>
    <svg class="appicon-art" viewBox="0 0 100 100">${art}</svg>
    <i class="appicon-gloss"></i>
  </div>`;
}
