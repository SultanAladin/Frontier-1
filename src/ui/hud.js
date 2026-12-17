// Heads-up display: mode badge, sequence/fallout timelines, stats, hints.

const $ = (id) => document.getElementById(id);

const STAGE_MARKS = [
  { at: 0.1, label: 'Excavation' },
  { at: 0.3, label: 'Foundations' },
  { at: 0.5, label: 'Structure' },
  { at: 0.72, label: 'Envelope' },
  { at: 0.95, label: 'Fit-out' },
];

export class HUD {
  constructor() {
    this.badge = $('modeBadge');
    this.stageTrack = $('stageTrack');
    this.stageFill = $('stageFill');
    this.stageMarks = $('stageMarks');
    this.damageTrack = $('damageTrack');
    this.damageFill = $('damageFill');
    this.damageLbl = $('damageLbl');
    this.stats = $('stats');
    this.help = $('help');
    this.hint = $('hint');
    this._hintTimer = 0;

    for (const m of STAGE_MARKS) {
      const el = document.createElement('div');
      el.className = 'mk';
      el.style.left = `${m.at * 100}%`;
      el.textContent = m.label;
      this.stageMarks.appendChild(el);
    }
    this._markEls = [...this.stageMarks.children];
  }

  setMode(mode) {
    this.badge.textContent = mode.label;
    this.badge.className = `hud ${mode.tone || ''}`;
    this.stageTrack.classList.toggle('on', mode.showStage);
    this.damageTrack.classList.toggle('on', mode.showDamage);
    if (mode.hint) this.showHint(mode.hint);
  }

  setStage(p) {
    this.stageFill.style.width = `${p * 100}%`;
    for (let i = 0; i < this._markEls.length; i++) {
      this._markEls[i].classList.toggle('act', p >= STAGE_MARKS[i].at - 0.02);
    }
  }

  setDamage(d) {
    this.damageFill.style.width = `${d * 100}%`;
    this.damageLbl.textContent = `Fallout Severity ${Math.round(d * 100)}%`;
  }

  showHint(text, ms = 3200) {
    this.hint.textContent = text;
    this.hint.classList.add('on');
    clearTimeout(this._hintTimer);
    this._hintTimer = setTimeout(() => this.hint.classList.remove('on'), ms);
  }

  setStats({ fps, calls, tris, buildings, mode }) {
    this.stats.innerHTML =
      `<b>${mode}</b><br>` +
      `${buildings} structures &middot; <b>${fps}</b> fps<br>` +
      `${calls} draws &middot; <b>${tris}</b> tris`;
  }

  toggleHelp() {
    const hidden = this.help.style.display === 'none';
    this.help.style.display = hidden ? '' : 'none';
    this.stats.style.display = hidden ? '' : 'none';
    return hidden;
  }
}
