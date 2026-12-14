/* GymLog add-on v5: Both / Right / Left per set. Load AFTER gymlog-plus.js */
(() => {
  const BULLET = String.fromCharCode(8226);
  const NL = String.fromCharCode(10);
  const NAMES = { both: 'Both', right: 'Right', left: 'Left' };

  document.head.insertAdjacentHTML('beforeend', `<style>
    .side-bar{display:flex;gap:4px;margin:0 0 12px;padding:4px;border-radius:100px;background:#1e1038}
    .side-bar button{flex:1;border:0;border-radius:100px;padding:9px 0;font:inherit;font-size:14px;font-weight:600;color:#c4b5fd;background:transparent;cursor:pointer}
    .side-bar button.active{background:#8b5cf6;color:#fff}
    .side-chip{display:inline-block;margin-left:6px;padding:1px 9px;border-radius:100px;background:#8b5cf6;color:#fff;font-size:11px;font-weight:600}
  </style>`);

  /* ----- The purple 3-way switch on each set ----- */
  const sideBar = i => {
    const bar = document.createElement('div');
    bar.className = 'side-bar';
    Object.keys(NAMES).forEach(v => {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.side = v;
      b.textContent = NAMES[v];
      if (state.sets[i].side === v) b.classList.add('active');
      b.addEventListener('click', () => {
        state.sets[i].side = v;
        bar.querySelectorAll('button').forEach(x => x.classList.toggle('active', x.dataset.side === v));
      });
      bar.appendChild(b);
    });
    return bar;
  };

  const origRenderSets = renderSets;
  renderSets = function () {
    // a new set starts on the same side as the set before it
    state.sets.forEach((s, i) => { if (!s.side) s.side = i > 0 ? state.sets[i - 1].side : 'both'; });
    origRenderSets();
    if (!state.isHold && state.category === 'sprinting') return;   // normal sprints have no sides
    document.querySelectorAll('#sets-list .set-card').forEach((card, i) => {
      card.querySelector('.set-inputs').before(sideBar(i));
    });
  };

  /* ----- Saving: attach the side to each saved set ----- */
  const withSides = w => {
    if (w.bodyPart === 'warmup' || !Array.isArray(w.sets)) return w;
    if (state.category === 'sprinting' && !state.isHold) return w;
    const key = state.isHold ? 'duration' : 'reps';
    const kept = state.sets.filter(s => parseFloat(s[key]) > 0);
    if (kept.length !== w.sets.length) return w;
    return { ...w, sets: w.sets.map((s, i) => ({ ...s, side: kept[i].side || 'both' })) };
  };
  const origSave = saveWorkout, origUpdate = updateWorkout;
  saveWorkout = w => origSave(withSides(w));
  updateWorkout = (id, w) => origUpdate(id, withSides(w));
    /* ----- History: purple Right / Left tag on each set ----- */
  const origDayDetail = initDayDetail;
  initDayDetail = function () {
    origDayDetail();
    document.querySelectorAll('#day-detail-content .workout-entry').forEach(el => {
      const w = getWorkouts().find(x => x.id === el.dataset.id);
      if (!w || !w.sets) return;
      el.querySelectorAll('.workout-entry-sets .set-label').forEach((label, i) => {
        const side = w.sets[i] && w.sets[i].side;
        if (side !== 'right' && side !== 'left') return;
        const chip = document.createElement('span');
        chip.className = 'side-chip';
        chip.textContent = NAMES[side];
        label.appendChild(chip);
      });
    });
  };

  const tag = s => (s && s.side === 'right') ? ' (R)' : (s && s.side === 'left') ? ' (L)' : '';
  const origWeek = Calendar.prototype.attachWeekListeners;
  Calendar.prototype.attachWeekListeners = function () {
    origWeek.call(this);   // the earlier add-on writes the summary line first
    const day = getWorkoutsByDate(this.selectedDate);
    const sep = ' ' + BULLET + ' ';
    this.container.querySelectorAll('.cal-day-workout-card').forEach((card, i) => {
      const w = day[i], line = card.querySelector('.cal-dw-sets');
      if (!w || !w.sets || !line) return;
      const parts = line.textContent.split(sep);
      parts.forEach((p, k) => {
        const t = tag(w.sets[k]);
        if (!t) return;
        const at = p.indexOf(' (+');
        parts[k] = at < 0 ? p + t : p.slice(0, at) + t + p.slice(at);
      });
      line.textContent = parts.join(sep);
    });
  };

  /* ----- AI report ----- */
  const origReport = generateAiTrainingReport;
  generateAiTrainingReport = (workouts, ...rest) => {
    let used = false;
    const tagged = workouts.map(w => {
      const sides = (w.sets || []).map(s => s.side || 'both');
      if (!sides.some(x => x !== 'both')) return w;
      used = true;
      const list = sides.map((x, i) => 'Set ' + (i + 1) + ' ' + NAMES[x]).join(', ');
      return { ...w, exercise: w.exercise + ' [sides: ' + list + ']' };
    });
    const text = origReport(tagged, ...rest);
    if (!used) return text;
    return '> Single-limb note: sets marked Right or Left were done on one side only. Compare right and left sets for strength or volume imbalances. Sets marked Both used both sides together.' + NL + NL + text;
  };
})();
