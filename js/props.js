/* ════════════════════════════════════════════════════════════════════
   FRONTIER — SVG prop library
   Every prop is drawn top-down in a 100×100 box (centre 50,50).
   Cartoonish-realistic: layered gradients, facet highlights and a soft
   offset shadow (top-down light falls down-right).
   `uid` makes gradient IDs unique per placed instance.
   ════════════════════════════════════════════════════════════════════ */

const shadow = (rx = 30, ry = 22, dx = 9, dy = 12, op = 0.22) =>
  `<ellipse cx="${50 + dx}" cy="${50 + dy}" rx="${rx}" ry="${ry}" fill="#0a1f0a" opacity="${op}"/>` +
  `<ellipse cx="${50 + dx}" cy="${50 + dy}" rx="${rx * 0.78}" ry="${ry * 0.78}" fill="#0a1f0a" opacity="${op}"/>`;

const grad = (uid, id, stops, x1 = 0, y1 = 0, x2 = 0, y2 = 1) =>
  `<radialGradient id="${id}${uid}" cx="${x1}" cy="${y1}" r="1" gradientUnits="objectBoundingBox">` +
  stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join("") + `</radialGradient>`;

const linGrad = (uid, id, stops, x1 = 0, y1 = 0, x2 = 1, y2 = 0) =>
  `<linearGradient id="${id}${uid}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">` +
  stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join("") + `</linearGradient>`;

export const PROP_CATEGORIES = ["Trees", "Rocks", "Plants", "Water", "Structures", "Vehicles", "Markers"];

export const PROPS = [
  /* ─────────────────────────── TREES ─────────────────────────── */
  {
    id: "pine", name: "Pine Tree", cat: "Trees", size: 120, anim: "sway",
    svg: (u) => `<defs>${grad(u, "pn", [[0, "#3f8f5f"], [0.55, "#2c6e46"], [1, "#1b4d2e"]])}</defs>
      ${shadow(30, 24)}
      <g class="anim-sway">
        <path d="M50 8 L78 44 Q50 56 22 44 Z" fill="url(#pnu)" opacity=".95"/>
        <path d="M50 20 L84 58 Q50 72 16 58 Z" fill="url(#pnu)"/>
        <path d="M50 34 L88 74 Q50 88 12 74 Z" fill="url(#pnu)"/>
        <path d="M50 34 L88 74 Q50 88 12 74 Z" fill="#ffffff" opacity=".07"/>
        <circle cx="50" cy="50" r="7" fill="#5b3a1e"/><circle cx="50" cy="50" r="4" fill="#7a4f28"/>
        <path d="M38 60 Q50 66 62 60" stroke="#9be15d" stroke-width="2.5" fill="none" opacity=".5" stroke-linecap="round"/>
      </g>`,
  },
  {
    id: "round-tree", name: "Round Tree", cat: "Trees", size: 130, anim: "sway2",
    svg: (u) => `<defs>${grad(u, "rt", [[0, "#5cb85c"], [0.6, "#3d8b40"], [1, "#256b2e"]])}</defs>
      ${shadow(34, 26)}
      <g class="anim-sway2">
        <circle cx="50" cy="50" r="36" fill="url(#rtu)"/>
        <circle cx="50" cy="50" r="36" fill="none" stroke="#1e5626" stroke-width="2" opacity=".6"/>
        <circle cx="38" cy="38" r="13" fill="#7ed957" opacity=".55"/>
        <circle cx="62" cy="44" r="10" fill="#8ee06a" opacity=".4"/>
        <circle cx="46" cy="62" r="12" fill="#2e7d32" opacity=".55"/>
        <circle cx="64" cy="60" r="7" fill="#a5e88a" opacity=".45"/>
        <circle cx="34" cy="56" r="6" fill="#a5e88a" opacity=".35"/>
        <circle cx="50" cy="50" r="5" fill="#5b3a1e"/>
      </g>`,
  },
  {
    id: "blossom", name: "Blossom Tree", cat: "Trees", size: 130, anim: "sway",
    svg: (u) => `<defs>${grad(u, "bl", [[0, "#ffb3c6"], [0.55, "#ff7aa2"], [1, "#e0527d"]])}</defs>
      ${shadow(34, 26)}
      <g class="anim-sway">
        <circle cx="50" cy="50" r="37" fill="url(#blu)"/>
        <circle cx="36" cy="36" r="14" fill="#ffc2d4" opacity=".8"/>
        <circle cx="64" cy="40" r="12" fill="#ff9ebb" opacity=".7"/>
        <circle cx="44" cy="64" r="13" fill="#e0527d" opacity=".55"/>
        <circle cx="66" cy="62" r="8" fill="#ffd6e0" opacity=".7"/>
        <circle cx="30" cy="54" r="8" fill="#ff8fab" opacity=".6"/>
        <circle cx="50" cy="50" r="5" fill="#6b2d3f"/>
        <circle cx="40" cy="44" r="2.2" fill="#fff" opacity=".8"/><circle cx="58" cy="52" r="2" fill="#fff" opacity=".7"/><circle cx="48" cy="60" r="1.8" fill="#fff" opacity=".6"/>
      </g>`,
  },
  {
    id: "dead-tree", name: "Dead Tree", cat: "Trees", size: 110,
    svg: (u) => `${shadow(26, 20)}
      <circle cx="50" cy="50" r="10" fill="#6b4a2f"/><circle cx="50" cy="50" r="6" fill="#8a6238"/>
      <path d="M50 50 L50 12 M50 50 L78 24 M50 50 L24 30 M50 50 L80 58 M50 50 L22 66 M50 50 L62 84 M50 50 L36 82" stroke="#7a5a36" stroke-width="5" stroke-linecap="round"/>
      <path d="M50 50 L50 12 M50 50 L78 24 M50 50 L24 30 M50 50 L80 58 M50 50 L22 66 M50 50 L62 84 M50 50 L36 82" stroke="#a07a4a" stroke-width="2" stroke-linecap="round"/>
      <circle cx="50" cy="12" r="3" fill="#8a6238"/><circle cx="78" cy="24" r="2.5" fill="#8a6238"/>`,
  },
  {
    id: "palm", name: "Palm Tree", cat: "Trees", size: 120, anim: "sway2",
    svg: (u) => `<defs>${grad(u, "pl", [[0, "#7bc96f"], [1, "#2f7d32"]])}</defs>
      ${shadow(30, 24)}
      <g class="anim-sway2">
        <path d="M50 50 Q50 10 30 8 Q44 26 46 48 Z" fill="url(#plu)"/>
        <path d="M50 50 Q70 12 88 16 Q66 30 54 48 Z" fill="url(#plu)"/>
        <path d="M50 50 Q86 44 92 58 Q68 58 54 54 Z" fill="url(#plu)"/>
        <path d="M50 50 Q84 66 78 86 Q62 66 54 54 Z" fill="url(#plu)"/>
        <path d="M50 50 Q60 88 44 94 Q40 68 46 54 Z" fill="url(#plu)"/>
        <path d="M50 50 Q26 80 10 76 Q30 60 46 52 Z" fill="url(#plu)"/>
        <path d="M50 50 Q14 56 8 42 Q30 42 46 46 Z" fill="url(#plu)"/>
        <path d="M50 50 Q16 34 22 16 Q38 30 46 44 Z" fill="url(#plu)"/>
        <circle cx="50" cy="50" r="8" fill="#8a6238"/><circle cx="50" cy="50" r="5" fill="#a97c50"/>
        <circle cx="44" cy="44" r="3" fill="#6d4c2f"/><circle cx="57" cy="45" r="3" fill="#6d4c2f"/>
      </g>`,
  },

  /* ─────────────────────────── ROCKS ─────────────────────────── */
  {
    id: "boulder", name: "Big Boulder", cat: "Rocks", size: 110,
    svg: (u) => `<defs>${grad(u, "bd", [[0, "#c9ccd2"], [0.55, "#9a9ea6"], [1, "#6e7278"]])}</defs>
      ${shadow(32, 24)}
      <path d="M18 62 L26 34 L48 20 L72 26 L84 48 L76 70 L46 78 L24 72 Z" fill="url(#bdu)"/>
      <path d="M26 34 L48 20 L50 50 L30 52 Z" fill="#e8eaee" opacity=".65"/>
      <path d="M50 50 L72 26 L84 48 L64 62 Z" fill="#7d8189" opacity=".7"/>
      <path d="M30 52 L50 50 L46 78 L24 72 Z" fill="#5f636b" opacity=".55"/>
      <path d="M18 62 L30 52 L50 50 L46 78 L24 72 Z" fill="none" stroke="#4c4f55" stroke-width="1.5" opacity=".5"/>
      <circle cx="40" cy="38" r="4" fill="#fff" opacity=".5"/>`,
  },
  {
    id: "rock", name: "Rock", cat: "Rocks", size: 70,
    svg: (u) => `<defs>${grad(u, "rk", [[0, "#c9ccd2"], [1, "#7d8189"]])}</defs>
      ${shadow(20, 15)}
      <path d="M24 58 L32 36 L54 28 L72 40 L70 60 L48 70 L30 66 Z" fill="url(#rku)"/>
      <path d="M32 36 L54 28 L52 48 L36 50 Z" fill="#eef0f3" opacity=".6"/>
      <circle cx="44" cy="42" r="3" fill="#fff" opacity=".5"/>`,
  },
  {
    id: "stone-cluster", name: "Stone Cluster", cat: "Rocks", size: 100,
    svg: (u) => `<defs>${grad(u, "sc", [[0, "#c9ccd2"], [1, "#82868e"]])}</defs>
      ${shadow(32, 24)}
      <path d="M14 60 L22 40 L40 32 L52 44 L46 62 L26 68 Z" fill="url(#scu)"/>
      <path d="M48 66 L56 44 L74 36 L88 50 L82 68 L62 74 Z" fill="url(#scu)"/>
      <path d="M36 78 L44 62 L60 60 L68 76 L52 84 Z" fill="url(#scu)"/>
      <path d="M22 40 L40 32 L42 48 L28 50 Z" fill="#eef0f3" opacity=".55"/>
      <path d="M56 44 L74 36 L76 52 L62 56 Z" fill="#eef0f3" opacity=".5"/>`,
  },
  {
    id: "pebbles", name: "Pebbles", cat: "Rocks", size: 60,
    svg: (u) => `${shadow(20, 14)}
      <ellipse cx="34" cy="46" rx="12" ry="9" fill="#9a9ea6"/><ellipse cx="34" cy="44" rx="12" ry="9" fill="#b9bdc4"/>
      <ellipse cx="62" cy="58" rx="14" ry="10" fill="#8a8e96"/><ellipse cx="62" cy="56" rx="14" ry="10" fill="#aab0b8"/>
      <ellipse cx="56" cy="34" rx="9" ry="7" fill="#9a9ea6"/><ellipse cx="56" cy="32" rx="9" ry="7" fill="#c4c8cf"/>
      <ellipse cx="40" cy="66" rx="8" ry="6" fill="#82868e"/><ellipse cx="40" cy="64" rx="8" ry="6" fill="#b0b5bd"/>`,
  },

  /* ─────────────────────────── PLANTS ─────────────────────────── */
  {
    id: "bush", name: "Bush", cat: "Plants", size: 80, anim: "sway2",
    svg: (u) => `<defs>${grad(u, "bu", [[0, "#6fbf5a"], [1, "#2e7d32"]])}</defs>
      ${shadow(24, 18)}
      <g class="anim-sway2">
        <circle cx="50" cy="52" r="24" fill="url(#buu)"/>
        <circle cx="34" cy="42" r="13" fill="#5cb85c"/><circle cx="66" cy="44" r="12" fill="#4caf50"/>
        <circle cx="50" cy="64" r="12" fill="#388e3c"/><circle cx="40" cy="56" r="5" fill="#a5e88a" opacity=".7"/>
        <circle cx="58" cy="48" r="4" fill="#c5f0a8" opacity=".8"/>
      </g>`,
  },
  {
    id: "fern", name: "Fern", cat: "Plants", size: 70, anim: "sway",
    svg: (u) => `${shadow(20, 15)}
      <g class="anim-sway" stroke="#2e7d32" stroke-width="3" stroke-linecap="round" fill="none">
        <path d="M50 50 Q50 20 34 14"/><path d="M50 50 Q62 22 78 20"/><path d="M50 50 Q78 44 84 54"/>
        <path d="M50 50 Q74 62 72 80"/><path d="M50 50 Q56 78 42 86"/><path d="M50 50 Q30 72 16 68"/>
        <path d="M50 50 Q20 58 14 44"/><path d="M50 50 Q28 34 30 18"/>
      </g>
      <g stroke="#66bb6a" stroke-width="1.6" stroke-linecap="round" fill="none">
        <path d="M50 50 Q50 20 34 14"/><path d="M50 50 Q62 22 78 20"/><path d="M50 50 Q78 44 84 54"/>
        <path d="M50 50 Q74 62 72 80"/><path d="M50 50 Q56 78 42 86"/><path d="M50 50 Q30 72 16 68"/>
        <path d="M50 50 Q20 58 14 44"/><path d="M50 50 Q28 34 30 18"/>
      </g>`,
  },
  {
    id: "grass-tuft", name: "Grass Tuft", cat: "Plants", size: 50, anim: "sway",
    svg: (u) => `${shadow(13, 9, 4, 5, 0.18)}
      <g class="anim-sway" stroke="#43a047" stroke-width="3" stroke-linecap="round" fill="none">
        <path d="M50 62 Q46 44 38 38"/><path d="M50 62 Q50 40 50 30"/><path d="M50 62 Q54 44 62 38"/>
        <path d="M50 62 Q42 50 32 48"/><path d="M50 62 Q58 50 68 48"/>
      </g>
      <g stroke="#8ee06a" stroke-width="1.5" stroke-linecap="round" fill="none">
        <path d="M50 62 Q46 44 38 38"/><path d="M50 62 Q50 40 50 30"/><path d="M50 62 Q54 44 62 38"/>
      </g>`,
  },
  {
    id: "flowers-red", name: "Red Flowers", cat: "Plants", size: 60,
    svg: (u) => `${shadow(18, 13, 5, 6, 0.18)}
      <g>
        <circle cx="34" cy="40" r="7" fill="#e05252"/><circle cx="34" cy="40" r="3" fill="#ffd166"/>
        <circle cx="60" cy="34" r="6" fill="#ef6a6a"/><circle cx="60" cy="34" r="2.5" fill="#ffd166"/>
        <circle cx="52" cy="58" r="7" fill="#d64545"/><circle cx="52" cy="58" r="3" fill="#fff3b0"/>
        <circle cx="30" cy="60" r="5" fill="#ef6a6a"/><circle cx="30" cy="60" r="2" fill="#ffd166"/>
        <circle cx="68" cy="56" r="5" fill="#e05252"/><circle cx="68" cy="56" r="2" fill="#ffd166"/>
        <circle cx="46" cy="48" r="4" fill="#f4a261"/><circle cx="46" cy="48" r="1.6" fill="#fff"/>
      </g>`,
  },
  {
    id: "flowers-purple", name: "Purple Flowers", cat: "Plants", size: 60,
    svg: (u) => `${shadow(18, 13, 5, 6, 0.18)}
      <g>
        <circle cx="36" cy="38" r="7" fill="#9b5de5"/><circle cx="36" cy="38" r="3" fill="#f1fa8c"/>
        <circle cx="62" cy="36" r="6" fill="#b388eb"/><circle cx="62" cy="36" r="2.5" fill="#f1fa8c"/>
        <circle cx="50" cy="58" r="7" fill="#7b2cbf"/><circle cx="50" cy="58" r="3" fill="#f1fa8c"/>
        <circle cx="30" cy="58" r="5" fill="#b388eb"/><circle cx="30" cy="58" r="2" fill="#fff"/>
        <circle cx="68" cy="56" r="5" fill="#9b5de5"/><circle cx="68" cy="56" r="2" fill="#f1fa8c"/>
      </g>`,
  },
  {
    id: "flowers-yellow", name: "Yellow Flowers", cat: "Plants", size: 60,
    svg: (u) => `${shadow(18, 13, 5, 6, 0.18)}
      <g>
        <circle cx="34" cy="40" r="7" fill="#ffd60a"/><circle cx="34" cy="40" r="3" fill="#ff9e00"/>
        <circle cx="60" cy="34" r="6" fill="#ffe45e"/><circle cx="60" cy="34" r="2.5" fill="#ff9e00"/>
        <circle cx="52" cy="58" r="7" fill="#ffc300"/><circle cx="52" cy="58" r="3" fill="#fff"/>
        <circle cx="30" cy="60" r="5" fill="#ffe45e"/><circle cx="30" cy="60" r="2" fill="#ff9e00"/>
        <circle cx="68" cy="56" r="5" fill="#ffd60a"/><circle cx="68" cy="56" r="2" fill="#ff9e00"/>
      </g>`,
  },
  {
    id: "mushroom", name: "Mushroom", cat: "Plants", size: 50,
    svg: (u) => `${shadow(14, 10, 4, 5, 0.2)}
      <circle cx="50" cy="52" r="16" fill="#e05252"/>
      <circle cx="50" cy="52" r="16" fill="none" stroke="#b03a3a" stroke-width="1.5"/>
      <circle cx="42" cy="46" r="3.5" fill="#fff" opacity=".9"/><circle cx="58" cy="50" r="3" fill="#fff" opacity=".85"/>
      <circle cx="50" cy="60" r="2.5" fill="#fff" opacity=".8"/><circle cx="44" cy="58" r="2" fill="#fff" opacity=".7"/>
      <circle cx="50" cy="52" r="4" fill="#f5e6c8"/>`,
  },
  {
    id: "reeds", name: "Reeds", cat: "Plants", size: 70, anim: "sway2",
    svg: (u) => `${shadow(16, 12, 5, 6, 0.18)}
      <g class="anim-sway2" stroke="#558b2f" stroke-width="3" stroke-linecap="round">
        <path d="M38 78 Q36 44 34 22"/><path d="M46 78 Q46 40 48 16"/><path d="M54 78 Q56 42 60 20"/>
        <path d="M62 78 Q64 48 68 30"/><path d="M30 78 Q28 52 26 36"/>
      </g>
      <g fill="#8d6e63"><ellipse cx="34" cy="20" rx="4" ry="8"/><ellipse cx="48" cy="14" rx="4" ry="8"/><ellipse cx="60" cy="18" rx="4" ry="8"/></g>`,
  },
  {
    id: "lily", name: "Lily Pad", cat: "Plants", size: 60,
    svg: (u) => `${shadow(18, 13, 4, 5, 0.15)}
      <path d="M50 30 A20 20 0 1 0 50 70 A20 20 0 1 0 50 30 L50 50 Z" fill="#43a047"/>
      <path d="M50 30 A20 20 0 1 0 50 70" fill="none" stroke="#2e7d32" stroke-width="2"/>
      <circle cx="40" cy="44" r="5" fill="#f8bbd0"/><circle cx="40" cy="44" r="2" fill="#f48fb1"/>
      <circle cx="60" cy="56" r="4" fill="#f8bbd0"/><circle cx="60" cy="56" r="1.6" fill="#f48fb1"/>`,
  },

  /* ─────────────────────────── WATER ─────────────────────────── */
  {
    id: "pond", name: "Pond", cat: "Water", size: 160,
    svg: (u) => `<defs>${grad(u, "pd", [[0, "#4cc9f0"], [0.6, "#2ea3d8"], [1, "#1b7fbf"]])}</defs>
      <path d="M50 14 Q78 12 86 34 Q94 58 76 74 Q56 90 32 80 Q10 70 12 46 Q14 20 50 14 Z" fill="url(#pdu)"/>
      <path d="M50 14 Q78 12 86 34 Q94 58 76 74 Q56 90 32 80 Q10 70 12 46 Q14 20 50 14 Z" fill="none" stroke="#155e8a" stroke-width="2" opacity=".5"/>
      <path class="anim-shimmer" d="M28 44 Q40 36 54 40" stroke="#caf0f8" stroke-width="4" fill="none" stroke-linecap="round" opacity=".7"/>
      <path class="anim-shimmer" d="M40 62 Q54 56 66 60" stroke="#caf0f8" stroke-width="3" fill="none" stroke-linecap="round" opacity=".5"/>
      <path d="M22 52 Q26 66 38 72" stroke="#8ecae6" stroke-width="3" fill="none" stroke-linecap="round" opacity=".6"/>`,
  },
  {
    id: "puddle", name: "Puddle", cat: "Water", size: 80,
    svg: (u) => `<defs>${grad(u, "pu", [[0, "#4cc9f0"], [1, "#2ea3d8"]])}</defs>
      <ellipse cx="50" cy="50" rx="34" ry="22" fill="url(#puu)"/>
      <ellipse cx="50" cy="50" rx="34" ry="22" fill="none" stroke="#155e8a" stroke-width="1.5" opacity=".4"/>
      <ellipse class="anim-shimmer" cx="42" cy="44" rx="12" ry="5" fill="#caf0f8" opacity=".6"/>`,
  },

  /* ─────────────────────────── STRUCTURES ─────────────────────────── */
  {
    id: "bridge-wood", name: "Wooden Bridge", cat: "Structures", size: 140,
    svg: (u) => `<defs>${linGrad(u, "bw", [[0, "#b07a45"], [0.5, "#96602f"], [1, "#7a4a22"]])}</defs>
      ${shadow(44, 16, 6, 10, 0.25)}
      <rect x="8" y="34" width="84" height="32" rx="4" fill="url(#bwu)"/>
      <g stroke="#5d3a1a" stroke-width="1.5" opacity=".6">
        <path d="M14 34v32M24 34v32M34 34v32M44 34v32M54 34v32M64 34v32M74 34v32M84 34v32"/>
      </g>
      <rect x="8" y="32" width="84" height="5" rx="2" fill="#6b4423"/>
      <rect x="8" y="63" width="84" height="5" rx="2" fill="#6b4423"/>
      <circle cx="14" cy="34" r="3" fill="#4a2e12"/><circle cx="86" cy="34" r="3" fill="#4a2e12"/>
      <circle cx="14" cy="66" r="3" fill="#4a2e12"/><circle cx="86" cy="66" r="3" fill="#4a2e12"/>`,
  },
  {
    id: "bridge-stone", name: "Stone Bridge", cat: "Structures", size: 150,
    svg: (u) => `<defs>${linGrad(u, "bs", [[0, "#c9ccd2"], [0.5, "#9a9ea6"], [1, "#7d8189"]])}</defs>
      ${shadow(46, 17, 6, 10, 0.25)}
      <rect x="6" y="32" width="88" height="36" rx="6" fill="url(#bsu)"/>
      <g stroke="#5f636b" stroke-width="1.5" opacity=".55">
        <path d="M6 44h88M6 56h88M20 32v12M38 32v12M56 32v12M74 32v12M28 44v12M48 44v12M68 44v12M20 56v12M38 56v12M56 56v12M74 56v12"/>
      </g>
      <rect x="6" y="30" width="88" height="5" rx="2" fill="#6e7278"/>
      <rect x="6" y="65" width="88" height="5" rx="2" fill="#6e7278"/>`,
  },
  {
    id: "campfire", name: "Campfire", cat: "Structures", size: 80,
    svg: (u) => `${shadow(20, 15)}
      <circle cx="50" cy="50" r="22" fill="#8a8d93"/><circle cx="50" cy="50" r="18" fill="#6e7278"/>
      <circle cx="50" cy="50" r="13" fill="#3d2b1f"/>
      <path d="M38 56 L62 44 M38 44 L62 56" stroke="#8a6238" stroke-width="5" stroke-linecap="round"/>
      <g class="anim-shimmer">
        <path d="M50 30 Q58 42 54 52 Q50 58 46 52 Q42 42 50 30 Z" fill="#ff9e00"/>
        <path d="M50 38 Q55 46 52 52 Q50 55 48 52 Q45 46 50 38 Z" fill="#ffd60a"/>
      </g>`,
  },
  {
    id: "tent", name: "Tent", cat: "Structures", size: 110,
    svg: (u) => `<defs>${grad(u, "tn", [[0, "#e8b04b"], [1, "#c47f17"]])}</defs>
      ${shadow(32, 24)}
      <path d="M50 14 L86 78 L14 78 Z" fill="url(#tnu)"/>
      <path d="M50 14 L86 78 L14 78 Z" fill="none" stroke="#8a5a0a" stroke-width="2"/>
      <path d="M50 14 L50 78" stroke="#8a5a0a" stroke-width="2" opacity=".6"/>
      <path d="M50 44 L36 78 L64 78 Z" fill="#6b4423"/>
      <path d="M50 44 L44 78 L56 78 Z" fill="#3d2b1f"/>`,
  },
  {
    id: "barrel", name: "Barrel", cat: "Structures", size: 60,
    svg: (u) => `<defs>${grad(u, "br", [[0, "#c98d4b"], [1, "#8a5a2a"]])}</defs>
      ${shadow(17, 13)}
      <circle cx="50" cy="50" r="24" fill="url(#bru)"/>
      <circle cx="50" cy="50" r="24" fill="none" stroke="#5d3a1a" stroke-width="2"/>
      <circle cx="50" cy="50" r="17" fill="none" stroke="#5d3a1a" stroke-width="2.5" opacity=".7"/>
      <circle cx="50" cy="50" r="10" fill="none" stroke="#5d3a1a" stroke-width="2" opacity=".5"/>
      <circle cx="42" cy="42" r="5" fill="#e8b04b" opacity=".5"/>`,
  },
  {
    id: "crate", name: "Crate", cat: "Structures", size: 65,
    svg: (u) => `<defs>${linGrad(u, "cr", [[0, "#d9a05b"], [1, "#a9742f"]])}</defs>
      ${shadow(20, 15)}
      <rect x="22" y="22" width="56" height="56" rx="4" fill="url(#cru)"/>
      <rect x="22" y="22" width="56" height="56" rx="4" fill="none" stroke="#6b4423" stroke-width="2.5"/>
      <path d="M22 22 L78 78 M78 22 L22 78" stroke="#6b4423" stroke-width="3" opacity=".7"/>
      <rect x="22" y="22" width="56" height="56" rx="4" fill="none" stroke="#8a5a2a" stroke-width="1.5" opacity=".5"/>`,
  },
  {
    id: "fence", name: "Fence", cat: "Structures", size: 110,
    svg: (u) => `${shadow(40, 10, 4, 8, 0.2)}
      <rect x="6" y="40" width="88" height="6" rx="3" fill="#8a6238"/>
      <rect x="6" y="56" width="88" height="6" rx="3" fill="#8a6238"/>
      <g fill="#a97c50" stroke="#6b4423" stroke-width="1.5">
        <rect x="12" y="34" width="8" height="34" rx="2"/><rect x="30" y="34" width="8" height="34" rx="2"/>
        <rect x="48" y="34" width="8" height="34" rx="2"/><rect x="66" y="34" width="8" height="34" rx="2"/>
        <rect x="82" y="34" width="8" height="34" rx="2"/>
      </g>`,
  },
  {
    id: "signpost", name: "Signpost", cat: "Structures", size: 70,
    svg: (u) => `${shadow(16, 12)}
      <circle cx="50" cy="50" r="7" fill="#6b4423"/><circle cx="50" cy="50" r="4" fill="#8a6238"/>
      <path d="M50 50 L78 34 L86 44 L58 60 Z" fill="#a97c50" stroke="#6b4423" stroke-width="1.5"/>
      <path d="M50 50 L24 66 L16 56 L42 40 Z" fill="#a97c50" stroke="#6b4423" stroke-width="1.5"/>
      <circle cx="50" cy="50" r="3" fill="#4a2e12"/>`,
  },
  {
    id: "lamppost", name: "Lamp Post", cat: "Structures", size: 70,
    svg: (u) => `<defs>${grad(u, "lp", [[0, "#fff3b0"], [1, "#ffb703"]])}</defs>
      ${shadow(15, 11)}
      <circle cx="50" cy="50" r="20" fill="#ffd60a" opacity=".18"/>
      <circle cx="50" cy="50" r="12" fill="url(#lpu)"/>
      <circle cx="50" cy="50" r="12" fill="none" stroke="#6e7278" stroke-width="2"/>
      <circle cx="50" cy="50" r="5" fill="#fff8d6"/>
      <circle cx="50" cy="50" r="2.5" fill="#fff"/>`,
  },
  {
    id: "well", name: "Well", cat: "Structures", size: 90,
    svg: (u) => `<defs>${grad(u, "wl", [[0, "#c9ccd2"], [1, "#82868e"]])}</defs>
      ${shadow(26, 19)}
      <circle cx="50" cy="50" r="30" fill="url(#wlu)"/>
      <circle cx="50" cy="50" r="30" fill="none" stroke="#5f636b" stroke-width="2"/>
      <circle cx="50" cy="50" r="20" fill="#1b3a4b"/>
      <circle cx="50" cy="50" r="20" fill="none" stroke="#5f636b" stroke-width="2"/>
      <ellipse cx="44" cy="44" rx="7" ry="4" fill="#4cc9f0" opacity=".5"/>`,
  },
  {
    id: "stone-wall", name: "Stone Wall", cat: "Structures", size: 130,
    svg: (u) => `<defs>${linGrad(u, "sw", [[0, "#b9bdc4"], [1, "#82868e"]])}</defs>
      ${shadow(44, 12, 4, 8, 0.22)}
      <rect x="6" y="38" width="88" height="24" rx="6" fill="url(#swu)"/>
      <g stroke="#5f636b" stroke-width="1.5" opacity=".55">
        <path d="M6 50h88M22 38v12M40 38v12M58 38v12M76 38v12M30 50v12M50 50v12M68 50v12"/>
      </g>
      <rect x="6" y="38" width="88" height="24" rx="6" fill="none" stroke="#5f636b" stroke-width="1.5" opacity=".6"/>`,
  },

  /* ─────────────────────────── VEHICLES ─────────────────────────── */
  {
    id: "car-sport", name: "Sports Car", cat: "Vehicles", size: 110,
    svg: (u) => `<defs>${linGrad(u, "cs", [[0, "#ff5a5a"], [0.5, "#e03131"], [1, "#a61e1e"]])}</defs>
      ${shadow(40, 15, 8, 10, 0.3)}
      <g>
        <rect x="14" y="32" width="72" height="36" rx="14" fill="url(#csu)"/>
        <rect x="14" y="32" width="72" height="36" rx="14" fill="none" stroke="#7f1d1d" stroke-width="1.5" opacity=".6"/>
        <rect x="34" y="36" width="30" height="28" rx="8" fill="#1b2a3a"/>
        <rect x="38" y="39" width="22" height="22" rx="5" fill="#2e4a66"/>
        <rect x="40" y="41" width="18" height="18" rx="4" fill="#4cc9f0" opacity=".55"/>
        <rect x="16" y="44" width="10" height="12" rx="3" fill="#7f1d1d"/>
        <rect x="74" y="44" width="10" height="12" rx="3" fill="#7f1d1d"/>
        <rect x="46" y="32" width="8" height="36" fill="#fff" opacity=".85"/>
        <circle cx="22" cy="36" r="3" fill="#fff8d6"/><circle cx="22" cy="64" r="3" fill="#fff8d6"/>
        <circle cx="78" cy="36" r="3" fill="#ff6b6b"/><circle cx="78" cy="64" r="3" fill="#ff6b6b"/>
        <rect x="24" y="28" width="9" height="7" rx="2" fill="#1b2a3a"/><rect x="67" y="28" width="9" height="7" rx="2" fill="#1b2a3a"/>
        <rect x="24" y="65" width="9" height="7" rx="2" fill="#1b2a3a"/><rect x="67" y="65" width="9" height="7" rx="2" fill="#1b2a3a"/>
        <rect x="8" y="30" width="8" height="40" rx="3" fill="#1b2a3a"/>
      </g>`,
  },
  {
    id: "car-truck", name: "Truck", cat: "Vehicles", size: 130,
    svg: (u) => `<defs>${linGrad(u, "ct", [[0, "#60a5fa"], [1, "#2563eb"]])}</defs>
      ${shadow(46, 16, 8, 10, 0.3)}
      <g>
        <rect x="8" y="30" width="84" height="40" rx="6" fill="url(#ctu)"/>
        <rect x="8" y="30" width="84" height="40" rx="6" fill="none" stroke="#1e3a8a" stroke-width="1.5" opacity=".6"/>
        <rect x="12" y="34" width="52" height="32" rx="3" fill="#dbeafe" opacity=".9"/>
        <path d="M12 34h52M12 50h52M12 66h52M28 34v32M44 34v32" stroke="#93c5fd" stroke-width="2" opacity=".8"/>
        <rect x="68" y="34" width="20" height="32" rx="5" fill="#1e40af"/>
        <rect x="72" y="38" width="12" height="24" rx="3" fill="#2e4a66"/>
        <rect x="74" y="40" width="8" height="20" rx="2" fill="#4cc9f0" opacity=".6"/>
        <circle cx="14" cy="34" r="3" fill="#fff8d6"/><circle cx="14" cy="66" r="3" fill="#fff8d6"/>
        <rect x="18" y="26" width="10" height="7" rx="2" fill="#1b2a3a"/><rect x="18" y="67" width="10" height="7" rx="2" fill="#1b2a3a"/>
        <rect x="72" y="26" width="10" height="7" rx="2" fill="#1b2a3a"/><rect x="72" y="67" width="10" height="7" rx="2" fill="#1b2a3a"/>
      </g>`,
  },
  {
    id: "car-buggy", name: "Buggy", cat: "Vehicles", size: 100,
    svg: (u) => `<defs>${linGrad(u, "cb", [[0, "#fbbf24"], [1, "#d97706"]])}</defs>
      ${shadow(36, 14, 7, 9, 0.3)}
      <g>
        <rect x="16" y="34" width="68" height="32" rx="12" fill="url(#cbu)"/>
        <rect x="16" y="34" width="68" height="32" rx="12" fill="none" stroke="#92400e" stroke-width="1.5" opacity=".6"/>
        <rect x="36" y="38" width="26" height="24" rx="6" fill="#1b2a3a"/>
        <rect x="40" y="41" width="18" height="18" rx="4" fill="#4cc9f0" opacity=".5"/>
        <rect x="20" y="42" width="12" height="16" rx="4" fill="#92400e"/>
        <circle cx="24" cy="38" r="3" fill="#fff8d6"/><circle cx="24" cy="62" r="3" fill="#fff8d6"/>
        <rect x="26" y="30" width="10" height="7" rx="2" fill="#1b2a3a"/><rect x="26" y="63" width="10" height="7" rx="2" fill="#1b2a3a"/>
        <rect x="64" y="30" width="10" height="7" rx="2" fill="#1b2a3a"/><rect x="64" y="63" width="10" height="7" rx="2" fill="#1b2a3a"/>
        <rect x="10" y="36" width="7" height="28" rx="3" fill="#1b2a3a"/>
      </g>`,
  },

  /* ─────────────────────────── MARKERS ─────────────────────────── */
  {
    id: "spawn", name: "Vehicle Spawn", cat: "Markers", size: 90,
    svg: (u) => `<circle cx="50" cy="50" r="34" fill="#a3e635" opacity=".18"/>
      <circle class="anim-pulse" cx="50" cy="50" r="34" fill="none" stroke="#a3e635" stroke-width="3"/>
      <circle cx="50" cy="50" r="26" fill="none" stroke="#a3e635" stroke-width="3" stroke-dasharray="8 6"/>
      <path d="M50 34 L62 56 L50 50 L38 56 Z" fill="#a3e635"/>
      <circle cx="50" cy="50" r="4" fill="#1a2e05"/>`,
  },
  {
    id: "checkpoint", name: "Checkpoint", cat: "Markers", size: 80,
    svg: (u) => `${shadow(16, 12)}
      <rect x="46" y="14" width="8" height="60" rx="3" fill="#6b4423"/>
      <g><rect x="50" y="14" width="34" height="22" rx="3" fill="#fff"/>
        <path d="M50 14h8.5v5.5H50zM67 14h8.5v5.5H67zM58.5 19.5H67V25h-8.5zM50 25h8.5v5.5H50zM67 25h8.5v5.5H67zM58.5 30.5H67V36H58.5z" fill="#1b2a3a"/>
        <rect x="50" y="14" width="34" height="22" rx="3" fill="none" stroke="#1b2a3a" stroke-width="1.5"/>
      </g>`,
  },
  {
    id: "cone", name: "Traffic Cone", cat: "Markers", size: 55,
    svg: (u) => `${shadow(13, 10)}
      <circle cx="50" cy="50" r="18" fill="#f97316"/>
      <circle cx="50" cy="50" r="18" fill="none" stroke="#c2410c" stroke-width="2"/>
      <circle cx="50" cy="50" r="11" fill="#fff" opacity=".9"/>
      <circle cx="50" cy="50" r="6" fill="#f97316"/>
      <circle cx="44" cy="44" r="3" fill="#fdba74" opacity=".8"/>`,
  },
  {
    id: "tire-marks", name: "Tire Marks", cat: "Markers", size: 110,
    svg: (u) => `<g fill="none" stroke="#2b2b2b" stroke-width="5" stroke-linecap="round" opacity=".55">
        <path d="M18 70 Q40 40 62 38 Q78 37 86 48"/>
        <path d="M18 80 Q40 52 62 50 Q78 49 86 58"/>
      </g>
      <g fill="none" stroke="#4a4a4a" stroke-width="2" stroke-linecap="round" opacity=".4">
        <path d="M18 70 Q40 40 62 38 Q78 37 86 48"/>
        <path d="M18 80 Q40 52 62 50 Q78 49 86 58"/>
      </g>`,
  },
];

/** Ground-paint types (terrain brush). */
export const TERRAIN_TYPES = [
  { id: "dirt", name: "Dirt", color: "#b08968", dark: "#8a6a4a" },
  { id: "sand", name: "Sand", color: "#e6d29a", dark: "#c9b478" },
  { id: "mud", name: "Mud", color: "#7a5c3e", dark: "#5d452c" },
  { id: "stone", name: "Stone", color: "#9a9ea6", dark: "#7d8189" },
  { id: "grass-dark", name: "Dark Grass", color: "#4c9a2a", dark: "#3a7d1e" },
  { id: "grass-light", name: "Light Grass", color: "#9be15d", dark: "#7bc96f" },
  { id: "water", name: "Water", color: "#2ea3d8", dark: "#1b7fbf" },
  { id: "snow", name: "Snow", color: "#eef4f8", dark: "#c9d8e2" },
  { id: "ash", name: "Ash / Burnt", color: "#4a4a4a", dark: "#333" },
];

/** Spline styles. */
export const SPLINE_STYLES = [
  { id: "dirt-road", name: "Dirt Road", color: "#b08968", edge: "#8a6a4a", center: null, flow: false },
  { id: "stone-path", name: "Stone Path", color: "#c9ccd2", edge: "#82868e", center: null, flow: false },
  { id: "river", name: "River", color: "#2ea3d8", edge: "#1b7fbf", center: "#caf0f8", flow: true },
  { id: "track", name: "Race Track", color: "#6b7280", edge: "#374151", center: "#f9fafb", flow: false },
  { id: "tire-track", name: "Tire Track", color: "#5b4a38", edge: "#3d2f22", center: null, flow: false },
  { id: "wood-walk", name: "Boardwalk", color: "#a97c50", edge: "#6b4423", center: null, flow: false },
];

export const propById = (id) => PROPS.find((p) => p.id === id);
export const terrainById = (id) => TERRAIN_TYPES.find((t) => t.id === id);
export const splineStyleById = (id) => SPLINE_STYLES.find((s) => s.id === id);
