/* GymLog add-on v4: Plyometrics + Hold mode + RIR scale. Load AFTER app.js */
(() => {
  const X = String.fromCharCode(215);
  const BULLET = String.fromCharCode(8226);
  const NL = String.fromCharCode(10);
  const E = n => String.fromCodePoint(n);
  /* ----- Plyometrics ----- */
  DEFAULT_EXERCISES.lowerFreeWeight.plyometrics = ['Squat Jumps', 'Box Jumps', 'Jump Lunges', 'Broad Jumps', 'Skater Jumps', 'Pogo Hops'];
  DEFAULT_EXERCISES.lowerMachine.plyometrics = [];

  const origShowView = showView;
  showView = function (name) {
    origShowView(name);
    if (name === 'lower-category') {
      document.getElementById('card-plyometrics').style.display =
        state.equipmentType === 'freeweight' ? '' : 'none';
    }
  };

  const origCatOptions = updateEditModalCategoryOptions;
  updateEditModalCategoryOptions = function () {
    origCatOptions();
    if (document.getElementById('edit-custom-body-select').value === 'lower' &&
        document.getElementById('edit-custom-equip-select').value === 'freeweight') {
      document.getElementById('edit-custom-cat-select')
        .add(new Option('Plyometrics', 'plyometrics'));
    }
  };
  document.getElementById('edit-custom-equip-select')
    .addEventListener('change', () => updateEditModalCategoryOptions());

  /* ----- Remembered Hold choice per exercise ----- */
  let prefs = {};
  const prefsDoc = () => db.collection('users').doc(currentUid).collection('settings').doc('holdPrefs');
  auth.onAuthStateChanged(async user => {
    prefs = {};
    if (!user) return;
    try {
      const doc = await db.collection('users').doc(user.uid).collection('settings').doc('holdPrefs').get();
      if (doc.exists) prefs = doc.data().map || {};
    } catch (e) { console.error('Hold prefs load error:', e); }
  });
  function remember() {
    prefs[state.exercise] = { isHold: state.isHold, unit: state.holdUnit };
    prefsDoc().set({ map: prefs }).catch(e => console.error('Hold prefs save error:', e));
  }

  /* ----- Switch ----- */
  document.head.insertAdjacentHTML('beforeend', `<style>
    .hold-bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-bottom:16px}
    .hold-switch,.hold-unit button{border:0;border-radius:100px;font:600 14px var(--font);cursor:pointer;color:#fff}
    .hold-switch{background:#1e90ff;padding:10px 18px;display:flex;gap:10px;align-items:center}
    .hold-knob{width:34px;height:18px;border-radius:100px;background:#0b5cad;position:relative}
    .hold-knob::after{content:'';position:absolute;top:2px;left:2px;width:14px;height:14px;border-radius:50%;background:#fff;transition:left .2s}
    .hold-switch[aria-checked="true"] .hold-knob::after{left:18px}
    .hold-unit button{background:var(--bg-input);padding:8px 14px}
    .hold-unit button.active{background:#1e90ff}
  </style>`);
  document.getElementById('warmup-section').insertAdjacentHTML('beforebegin', `
    <div class="hold-bar">
      <button type="button" class="hold-switch" id="hold-switch" role="switch">
        <span class="hold-knob"></span><span id="hold-label"></span>
      </button>
      <div class="hold-unit" id="hold-unit">
        <button type="button" data-unit="sec">Seconds</button>
        <button type="button" data-unit="min">Minutes</button>
      </div>
    </div>`);

  function paint() {
    document.getElementById('hold-switch').setAttribute('aria-checked', state.isHold);
    document.getElementById('hold-label').textContent = state.isHold ? 'Hold / Static' : 'Dynamic';
    const unit = document.getElementById('hold-unit');
    unit.style.display = state.isHold ? 'block' : 'none';
    unit.querySelectorAll('button').forEach(b => b.classList.toggle('active', b.dataset.unit === state.holdUnit));
  }
  function refresh() { paint(); renderSets(); if (state.showWarmup) renderWarmupSets(); }

  document.getElementById('hold-switch').addEventListener('click', () => {
    state.isHold = !state.isHold; remember(); refresh();
  });
  document.getElementById('hold-unit').addEventListener('click', e => {
    if (!e.target.dataset.unit) return;
    state.holdUnit = e.target.dataset.unit; remember(); refresh();
  });
    /* ----- Reps become time ----- */
  function holdRender(original, listId, rowSel, getSets) {
    return function () {
      if (!state.isHold) return original();
      const category = state.category;
      state.category = null;            // use the weight + reps layout
      try { original(); } finally { state.category = category; }
      document.querySelectorAll(`#${listId} ${rowSel}`).forEach((row, i) => {
        const old = row.querySelector('.set-reps, .warmup-reps');
        const input = old.cloneNode();  // drops the reps listener
        const set = getSets()[i];
        old.previousElementSibling.textContent = `Time (${state.holdUnit})`;
        input.value = set.duration ?? '';
        input.step = 'any';
        input.inputMode = 'decimal';
        input.addEventListener('input', () => { set.duration = input.value; });
        old.replaceWith(input);
      });
    };
  }
  renderSets = holdRender(renderSets, 'sets-list', '.set-card', () => state.sets);
  renderWarmupSets = holdRender(renderWarmupSets, 'warmup-sets-list', '.warmup-set-row', () => state.warmupSets);

  /* ----- RIR scale (10 = failure) ----- */
  const rirText = v => v >= 10 ? 'Failure (0 reps left)' : v === 9 ? '1 rep left' : v <= 1 ? '9+ reps left' : `${10 - v} reps left`;
  getPainInfo = v => ({
    level: v <= 4 ? 'level-low' : v <= 6 ? 'level-moderate' : v <= 8 ? 'level-optimal' : 'level-high',
    label: `${v <= 4 ? E(0x1F7E2) : v <= 6 ? E(0x1F7E1) : v <= 8 ? E(0x26A1) : E(0x1F525)} ${rirText(v)}`
  });
  const tidy = original => function () {
    original();
    document.querySelectorAll('.set-pain-label').forEach(el => { el.textContent = 'Effort (reps in reserve)'; });
    document.querySelectorAll('#sets-list label, #warmup-sets-list label').forEach(l => {
      if (l.textContent.startsWith('Weight')) l.textContent = 'Weight (kg) - optional';
    });
  };
  renderSets = tidy(renderSets);
  renderWarmupSets = tidy(renderWarmupSets);

  const origInitLog = initLog;
  initLog = function () {
    const saved = state.editingWorkoutId
      ? getWorkouts().find(w => w.id === state.editingWorkoutId)
      : prefs[state.exercise];
    state.isHold = !!saved?.isHold;
    state.holdUnit = saved?.holdUnit || saved?.unit || 'sec';
    origInitLog();
    refresh();
  };

  /* ----- Saving ----- */
  const withMode = w => w.bodyPart === 'warmup' ? w : { ...w, isHold: !!state.isHold, holdUnit: state.holdUnit || 'sec' };
  const origSave = saveWorkout, origUpdate = updateWorkout;
  saveWorkout = w => origSave(withMode(w));
  updateWorkout = (id, w) => origUpdate(id, withMode(w));

  // Weight is optional, so everything except normal sprints is saved here
  document.addEventListener('click', async e => {
    const btn = e.target.closest('#btn-save-workout');
    if (!btn || !(state.isHold || state.category !== 'sprinting')) return;
    e.stopPropagation();
    if (btn.disabled) return;
    const key = state.isHold ? 'duration' : 'reps';
    const clean = (list, working) => list.filter(s => parseFloat(s[key]) > 0).map(s => ({
      weight: parseFloat(s.weight) || 0,
      reps: state.isHold ? 0 : parseInt(s.reps),
      ...(state.isHold && { duration: parseFloat(s.duration) }),
      ...(working && { painLevel: s.painLevel || 7 })
    }));
    const sets = clean(state.sets, true);
    if (!sets.length) return showToast(state.isHold ? 'Enter a time for at least one set' : 'Enter reps for at least one set', 'toast-error');
    state.date = document.getElementById('log-date-input').value || state.date;
    const workout = {
      date: state.date, bodyPart: state.bodyPart, equipmentType: state.equipmentType,
      category: state.category, exercise: state.exercise, attachment: state.attachment || null,
      warmupSets: clean(state.warmupSets, false), sets
    };
    btn.disabled = true;
    const wasEditing = Boolean(state.editingWorkoutId);
    try {
      if (state.editingWorkoutId) {
        await updateWorkout(state.editingWorkoutId, workout);
        state.editingWorkoutId = null;
      } else {
        await saveWorkout(workout);
      }
      showToast(wasEditing ? 'Workout updated!' : 'Workout saved!', 'toast-success');
      showView('day-detail');
    } catch (err) {
      console.error('Workout saving failed:', err);
      showToast('Could not save workout. Please try again.', 'toast-error');
    } finally { btn.disabled = false; }
  }, true);
    /* ----- History ----- */
  const holdText = (s, w) => `${s.weight > 0 ? s.weight + ' kg ' + X + ' ' : ''}${s.duration ?? 0} ${w.holdUnit} hold`;
  const setText = (s, w) => {
    if (w.isHold) return holdText(s, w);
    if (s.distance !== undefined || s.time !== undefined) return null;
    return s.weight > 0 ? null : `${s.reps} reps`;
  };

  const origDayDetail = initDayDetail;
  initDayDetail = function () {
    origDayDetail();
    document.querySelectorAll('#day-detail-content .workout-entry').forEach(el => {
      const w = getWorkouts().find(x => x.id === el.dataset.id);
      if (!w) return;
      const apply = (sel, list) => el.querySelectorAll(sel).forEach((d, i) => {
        const t = list?.[i] && setText(list[i], w);
        if (t) d.textContent = t;
      });
      apply('.warmup-line .set-detail', w.warmupSets);
      apply('.workout-entry-sets .set-detail', w.sets);
    });
  };

  const origWeek = Calendar.prototype.attachWeekListeners;
  Calendar.prototype.attachWeekListeners = function () {
    const day = getWorkoutsByDate(this.selectedDate);
    this.container.querySelectorAll('.cal-day-workout-card').forEach((card, i) => {
      const w = day[i], line = card.querySelector('.cal-dw-sets');
      if (!w?.sets?.length || !line || (w.category === 'sprinting' && !w.isHold)) return;
      line.textContent = w.sets.slice(0, 3).map(s => setText(s, w) ?? `${s.weight}kg ${X} ${s.reps}`).join(' ' + BULLET + ' ')
        + (w.sets.length > 3 ? ` (+${w.sets.length - 3} more)` : '');
    });
    origWeek.call(this);
  };

  const origReport = generateAiTrainingReport;
  generateAiTrainingReport = (workouts, ...rest) => {
    const fixed = workouts.map(w => w.isHold
      ? { ...w, exercise: `${w.exercise} (holds: ${w.sets.map(s => holdText(s, w)).join(', ')})` }
      : w);
    const note = '> Effort scale: RIR style 1-10. 10 = failure (0 reps left), 9 = 1 rep left, 8 = 2 reps left, and so on. Weight 0 means bodyweight / no weight.' + NL + NL;
    return note + origReport(fixed, ...rest)
      .split(X + ' 0 reps').join(X + ' timed hold')
      .split(' 0 kg ' + X + ' ').join(' Bodyweight ' + X + ' ')
      .split('Strain:').join('Effort:');
  };
})();
