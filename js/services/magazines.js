// Magazines — catalogue of car magazines (titles → issues → articles) + ownership & reading progress.
// Issues are cheap (6–18 CR) and bought through the Wallet (item id 'mag:<issue>'); the Pit Pass
// subscription unlocks every issue. Cover art and spreads are generated (SVG) from issue data.
// C++ port: MagazineService (plain data tables) — same ids, same Wallet item ids.
import { Store, Emitter } from '../core/store.js';
import { Wallet } from './wallet.js';

/** Magazine titles (mastheads). */
export const TITLES = [
  { id: 'apex', name: 'APEX', tag: 'Motorsport, flat out', font: 'mh-wide', ink: '#ffffff', accent: '#ff3b30' },
  { id: 'torque', name: 'Torque & Chrome', tag: 'Classics & restorations', font: 'mh-serif', ink: '#f5e6c8', accent: '#e8b04a' },
  { id: 'volt', name: 'VOLT', tag: 'Electric performance', font: 'mh-mono', ink: '#e8fffb', accent: '#2ee6d6' },
  { id: 'nightrun', name: 'NIGHT RUN', tag: 'Tuning & street culture', font: 'mh-wide', ink: '#ffffff', accent: '#ff2bd6' },
  { id: 'concept', name: 'Concept', tag: 'Automotive design', font: 'mh-thin', ink: '#111111', accent: '#ff6a1a' },
  { id: 'paddock', name: 'PADDOCK', tag: 'Race weekend insider', font: 'mh-wide', ink: '#ffffff', accent: '#ffd400' },
];

/**
 * Issues. bg = cover gradient, paint = car colour, car = silhouette (coupe|hyper|classic|wagon),
 * lines = cover lines, feature = main article, short = second article, specs = spec box.
 */
export const ISSUES = [
  {
    id: 'apex-41', mag: 'apex', no: 41, month: 'December 2026', price: 12, bg: ['#120606', '#3a0b0b'], paint: '#ff3b30', car: 'hyper', hot: true,
    headline: 'The 2:00 Lap', lines: ['Inside the hypercar war for Frontier Ring', 'Brake-by-wire: friend or foe?', 'Tyre science · 18 pages'],
    feature: {
      kicker: 'Cover story', title: 'Chasing the two-minute lap', dek: 'Three manufacturers, one circuit, and a number nobody thought possible on road tyres.',
      body: [
        'At 6:40 in the morning the Frontier Ring is silent except for tyre warmers humming in the pit lane. By nine, three hypercars will have tried to do something the circuit has never seen: lap all 9.4 kilometres in under two minutes on tyres you could legally drive home on.',
        'The secret is not power — all three cars make more than a thousand horsepower — but how gently that power can be fed in. "The fast lap is the calm lap," says test driver Morgan Sato. "If the car feels busy, you are already slow." Traction maps now update every two milliseconds, reading slip angle from the steering rack itself.',
        'Aerodynamics decide the rest. Active rear wings flatten on the 1.2 km back straight and stand up again in under 80 milliseconds for the Eau Rouge-style compression. The result is a car that is both a drag racer and a glider, depending on where you look on the map.',
      ],
      quote: '“The fast lap is the calm lap. If the car feels busy, you are already slow.”',
    },
    short: { kicker: 'Tech', title: 'Why brake-by-wire won', body: 'Blending regenerative and friction braking used to feel like stepping on a sponge. New pedal simulators fake the bite of a race caliper so convincingly that most drivers in our blind test preferred them.' },
    specs: { title: 'Frontier Ring Record Car', rows: [['Power', '1,180 hp'], ['Torque', '1,320 Nm'], ['0–100 km/h', '2.1 s'], ['Top speed', '362 km/h'], ['Weight', '1,390 kg'], ['Lap', '1:59.84']] },
  },
  {
    id: 'apex-40', mag: 'apex', no: 40, month: 'November 2026', price: 10, bg: ['#06080f', '#14213d'], paint: '#2f7bff', car: 'coupe',
    headline: 'Rain Masters', lines: ['How the greats drive in the wet', 'Setup guide: soft & safe', 'Lane Rush champions interviewed'],
    feature: {
      kicker: 'Driving', title: 'Rain masters', dek: 'Wet-weather heroes explain why the dry line is the wrong line when the sky opens.',
      body: [
        'When rain hits the circuit, the rubber laid down on the racing line turns into something close to ice. The fastest drivers move off it — sometimes by a full car width — to find grip on the cleaner, rougher asphalt.',
        'Smoothness is everything. Steering inputs get slower, throttle application becomes a dimmer switch instead of an on-off button, and brake pressure peaks earlier and bleeds away longer.',
        'Setups follow suit: softer springs, more rear wing and a touch less tyre pressure. In the Configurator that means one notch softer on the anti-roll bars and opening the differential so the car rotates without snapping.',
      ],
      quote: '“In the wet you don’t drive the car — you negotiate with it.”',
    },
    short: { kicker: 'Garage', title: 'The 3-click wet setup', body: 'Rear wing +2, anti-roll bars −1 front and rear, tyre pressure −0.1 bar. That is all you need for your first rain race — tune from there.' },
    specs: { title: 'Wet Setup Baseline', rows: [['Springs', '−8 %'], ['Anti-roll', '−1 / −1'], ['Rear wing', '+2'], ['Pressure', '2.0 bar'], ['Diff preload', '40 Nm'], ['Brake bias', '56 % F']] },
  },
  {
    id: 'torque-88', mag: 'torque', no: 88, month: 'Winter 2026', price: 8, bg: ['#1a120a', '#3b2a17'], paint: '#c8102e', car: 'classic', hot: true,
    headline: 'Barn Find of the Decade', lines: ['A 1967 V12, untouched for 40 years', 'Chrome: polish or preserve?', 'Restoration costs, decoded'],
    feature: {
      kicker: 'Discovery', title: 'The barn find of the decade', dek: 'Under forty years of dust and a tarp, a V12 grand tourer waited — complete, original and running after one weekend.',
      body: [
        'The farmer had always called it “the red car”. It arrived in 1984, was parked to wait for a clutch, and never moved again. When the doors finally creaked open, the paint had faded to the colour of old brick, but every panel was the one it left the factory with.',
        'Restorer Rhea Okafor made a choice that divides collectors: she would not restore it. Fluids, brakes, tyres and fuel lines were replaced; the patina stayed. “You can make a car new any time,” she says. “You can only make it old once.”',
        'After eleven hours of careful cranking with fresh plugs and new oil, the twelve cylinders caught on the third attempt. The sound, she says, was like a cathedral clearing its throat.',
      ],
      quote: '“You can make a car new any time. You can only make it old once.”',
    },
    short: { kicker: 'Workshop', title: 'Chrome care 101', body: 'Never use abrasive polish on old chrome — it removes plating that cannot be replaced. Wash, dry, apply a thin wax, and let the tiny imperfections tell the story.' },
    specs: { title: '1967 GT 4.4 V12', rows: [['Engine', '4.4 L V12'], ['Power', '320 hp'], ['Gearbox', '5-speed manual'], ['Weight', '1,280 kg'], ['Built', '1,000 units'], ['Odometer', '61,204 km']] },
  },
  {
    id: 'volt-12', mag: 'volt', no: 12, month: 'December 2026', price: 9, bg: ['#03110f', '#0a3a35'], paint: '#2ee6d6', car: 'coupe',
    headline: '1,000 km on One Charge', lines: ['Solid-state batteries, finally', 'Charging at 600 kW: we tried it', 'The silent sound of speed'],
    feature: {
      kicker: 'Batteries', title: 'Solid state, finally', dek: 'The battery chemistry promised for a decade is arriving — and it changes how cars are shaped.',
      body: [
        'Solid-state cells replace the liquid electrolyte with a ceramic layer. That sounds like a small change; in practice it means more energy per kilogram, no thermal runaway, and charging curves that stay flat almost to the top.',
        'Our test car added 600 kilometres of range in eleven minutes on a 600 kW charger. The cable was water-cooled and heavier than a bag of shopping, but the car itself barely got warm.',
        'Designers are already exploiting the space. Without bulky cooling plates, floors get thinner, roofs come down and the cabin gains room — which is why the next generation of EVs will look lower and leaner.',
      ],
      quote: '“We added 600 km in eleven minutes. The coffee took longer.”',
    },
    short: { kicker: 'Sound', title: 'Designing the sound of silence', body: 'Electric cars still need a voice. Sound designers now layer synthesised harmonics on real motor whine — the Audio app’s “Electric Hum” profile is built exactly this way.' },
    specs: { title: 'SSB Prototype', rows: [['Battery', '118 kWh SSB'], ['Range', '1,040 km'], ['Peak charge', '600 kW'], ['10–80 %', '11 min'], ['Power', '780 hp'], ['Weight', '1,890 kg']] },
  },
  {
    id: 'nightrun-27', mag: 'nightrun', no: 27, month: 'December 2026', price: 7, bg: ['#0c0414', '#2a0a3a'], paint: '#8b5cf6', car: 'coupe', hot: true,
    headline: 'Neon Tokyo', lines: ['Underglow is back — and it’s legal', 'Livery battle: 10 wild wraps', 'Midnight meets, explained'],
    feature: {
      kicker: 'Culture', title: 'Neon is back', dek: 'Underglow, laser headlights and colour-shifting interiors: the night scene has a new glow — and new rules.',
      body: [
        'Ten years ago underglow meant a fine. Today, with homologated lighting modules and app-controlled colour profiles, the glow under the sills is back on the street — as long as it stays off while driving and away from red and blue.',
        'The real revolution is inside. Ambient lighting sets now animate with the music, breathe with the indicators, or ripple from front to back when you unlock the car. Our favourite: a starlight headliner that twinkles slower as you get closer to home.',
        'Owners swap entire looks in seconds. One evening a car can be a calm arctic white; ten minutes later it is a full synth-wave magenta with neon tail lamps, ready for the midnight meet.',
      ],
      quote: '“Ten minutes ago it was arctic white. Now it’s full synthwave.”',
    },
    short: { kicker: 'Wraps', title: 'Livery battle', body: 'We asked ten painters to design a wrap in the Paint app with only three colours. The winner used just one stripe — proof that restraint still stands out on a crowded street.' },
    specs: { title: 'Street Build “Violet Hour”', rows: [['Lights', 'Laser · neon tail'], ['Interior', 'Neo Tokyo set'], ['Wheels', '19" forged'], ['Power', '420 hp'], ['Wrap', 'Satin violet'], ['Exhaust', 'Valved titanium']] },
  },
  {
    id: 'concept-9', mag: 'concept', no: 9, month: 'Autumn 2026', price: 15, bg: ['#efe9e1', '#d9d0c4'], paint: '#ff6a1a', car: 'hyper',
    headline: 'Form Follows Air', lines: ['The wind tunnel as a sculptor', 'Interfaces without screens?', 'Interview: the clay modellers'],
    feature: {
      kicker: 'Design', title: 'Form follows air', dek: 'Why the most beautiful cars of the next decade will be drawn by the wind.',
      body: [
        'Clay models still matter. Designers at the studio we visited carve a full-size model by hand, scan it, and put the digital twin through a virtual wind tunnel overnight. In the morning the airflow has “drawn” on the surface where the clay should go.',
        'The results are surprising: fewer wings, more channels. Air is guided through the body instead of being pushed around it, which is quieter, cleaner and — the designers insist — more honest.',
        'Inside, the same thinking applies. Fewer buttons, but every surface has a purpose: a single wide display, ambient light that tells you where to look, and controls that appear only when you need them.',
      ],
      quote: '“We don’t add wings anymore. We let the air pass through.”',
    },
    short: { kicker: 'Interface', title: 'The quiet cockpit', body: 'The best car interface is the one you don’t notice. Our designers’ panel agreed on one rule: information should come to the driver, never the other way round.' },
    specs: { title: 'Study “Aero One”', rows: [['Drag (Cd)', '0.19'], ['Downforce', '410 kg @ 250'], ['Length', '4.62 m'], ['Height', '1.08 m'], ['Seats', '2'], ['Status', 'Concept']] },
  },
  {
    id: 'paddock-33', mag: 'paddock', no: 33, month: 'Week 49', price: 6, bg: ['#0a0a0a', '#262200'], paint: '#ffd400', car: 'wagon',
    headline: 'Pit Wall Secrets', lines: ['The 2.1-second stop, step by step', 'Strategy calls that won titles', 'Free: season calendar poster'],
    feature: {
      kicker: 'Inside', title: 'Secrets of the pit wall', dek: 'From the 2.1-second stop to the radio call that wins a championship.',
      body: [
        'A modern pit stop involves twenty people and lasts less time than it takes to read this sentence. Every crew member has exactly one job, and they rehearse it hundreds of times a week.',
        'The wheel gunners are the stars, but the race is often won by the person holding the lollipop — or today, the traffic light. Release a car into the path of another and the penalty undoes everything.',
        'Strategy happens on the wall. Engineers watch tyre temperatures and the gaps to cars behind, waiting for the “undercut window”: the lap where fresh tyres will be faster than track position.',
      ],
      quote: '“Box, box. Box this lap. Confirm.” — the four words that win titles.',
    },
    short: { kicker: 'Radio', title: 'Speaking pit-wall', body: 'Short, clear, confirmed. The best team radio sounds almost boring — which is exactly why the Radio app keeps push-to-talk to one button.' },
    specs: { title: 'Pit Stop Anatomy', rows: [['Crew', '20'], ['Jack up', '0.3 s'], ['Wheels off/on', '1.4 s'], ['Release', '0.4 s'], ['Total', '2.1 s'], ['Record', '1.80 s']] },
  },
  {
    id: 'torque-87', mag: 'torque', no: 87, month: 'Autumn 2026', price: 8, bg: ['#0d1410', '#1f3a2a'], paint: '#1f5e3a', car: 'classic',
    headline: 'British Racing Green', lines: ['The colour that won Le Mans', 'Matching period paint today', 'Owners’ club road trip'],
    feature: {
      kicker: 'Heritage', title: 'The colour that won Le Mans', dek: 'How one shade of green became shorthand for speed, class and a little bit of rebellion.',
      body: [
        'In the early days of racing, cars wore national colours: blue for France, red for Italy, white for Germany — and green for Britain. The shade varied from team to team, but the idea stuck for half a century.',
        'Matching period paint is detective work. Restorers hunt for untouched panels behind trim or under seats, where sunlight never reached, and scan them to rebuild the original recipe.',
        'Today you can mix it digitally: in the Paint app, a base of deep green with a slight blue undertone and a satin clear coat gets surprisingly close to the real thing.',
      ],
      quote: '“The best paint sample is the one the sun never saw.”',
    },
    short: { kicker: 'Club', title: 'Six cars, one mountain pass', body: 'Our readers’ club drove six classics over the alpine pass in October. Two needed a push, one needed a new fan belt, and everybody needed a second dessert.' },
    specs: { title: 'Period Paint “BRG”', rows: [['Base', '#1F5E3A'], ['Undertone', 'Blue 6 %'], ['Clear', 'Satin'], ['Flake', 'None'], ['Coats', '3 + 2'], ['Era', '1950–70']] },
  },
];

export const PASS = { id: 'mag:pass', name: 'Pit Pass — all issues', price: 49 };

class MagazineService extends Emitter {
  title(id) { return TITLES.find((t) => t.id === id); }
  issue(id) { return ISSUES.find((i) => i.id === id); }
  get hasPass() { return Wallet.owns(PASS.id); }
  owns(id) { return this.hasPass || Wallet.owns('mag:' + id); }
  buy(id) {
    const is = this.issue(id); if (!is) return false;
    const ok = Wallet.purchase('mag:' + id, is.price, `${this.title(is.mag).name} #${is.no}`, 'CR', 'Magazines');
    if (ok) this.emit('change');
    return ok;
  }
  buyPass() { const ok = Wallet.purchase(PASS.id, PASS.price, PASS.name, 'CR', 'Magazines'); if (ok) this.emit('change'); return ok; }
  /** Reading progress (spread index) per issue. */
  progress(id) { return (Store.get('mag.progress', {}) || {})[id] || 0; }
  setProgress(id, spread) { const p = Store.get('mag.progress', {}) || {}; p[id] = spread; Store.set('mag.progress', p); }
  get library() { return ISSUES.filter((i) => this.owns(i.id)); }
}
export const Magazines = new MagazineService();
