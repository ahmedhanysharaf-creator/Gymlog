/* GymLog add-on: Plyometrics + Hold mode + RIR scale. Load AFTER app.js */
(() => {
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
    label: `${v <= 4 ? '🟢' : v <= 6 ? '🟡' : v <= 8 ? '⚡' : '🔥'} ${rirText(v)}`
  });
  const tidy = original => function () {
    or
