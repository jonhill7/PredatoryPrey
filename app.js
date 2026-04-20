// ── State ──────────────────────────────────────────────────────────────────────
let simState = null;
let running = false;
let speedIndex = 0;
let chart = null;
let animFrameId = null;
let lastChartTick = -1;
let simStepAccumulator = 0;
let lastFrameTime = 0;
let populationHistory = [];
const SIM_STEP_SECONDS = 1 / 16;
const TIME_SCALES = [0.84, 1.68, 4.2];
const SPEED_LABELS = ['Speed: 1×', 'Speed: 2×', 'Speed: 5×'];
const CHART_INTERVAL = 1; // push a point every N sim ticks
const CHART_HISTORY_TICKS = 100;
const CHART_FORECAST_TICKS = 100;

// ── DOM refs ───────────────────────────────────────────────────────────────────
const canvas = document.getElementById('sim-canvas');
const ctx = canvas.getContext('2d');
const chartCanvas = document.getElementById('pop-chart');

const btnStart = document.getElementById('btn-start');
const btnReset = document.getElementById('btn-reset');
const btnAccel = document.getElementById('btn-accel');
const trackerPanel = document.getElementById('tracker-panel');
const trackerTitle = document.getElementById('tracker-title');
const trackerState = document.getElementById('tracker-state');
const trackerAge = document.getElementById('tracker-age');
const trackerEnergy = document.getElementById('tracker-energy');
const trackerMeals = document.getElementById('tracker-meals');
const trackerOffspring = document.getElementById('tracker-offspring');
const odeEstimateEls = {
  alpha: document.getElementById('est-alpha'),
  beta: document.getElementById('est-beta'),
  delta: document.getElementById('est-delta'),
  gamma: document.getElementById('est-gamma'),
  sample: document.getElementById('est-sample'),
};

const preyProfiles = {
  rabbit: {
    name: 'Meadow rabbit',
    icon: '🐇',
    traits: 'Fast breeder',
    birthRate: 0.038,
  },
  mouse: {
    name: 'Field mouse',
    icon: '🐁',
    traits: 'Very fast breeder',
    birthRate: 0.055,
  },
  deer: {
    name: 'Forest deer',
    icon: '🦌',
    traits: 'Slow breeder',
    birthRate: 0.020,
  },
};

const predatorProfiles = {
  fox: {
    name: 'Red fox',
    icon: '🦊',
    traits: 'Balanced hunter',
    predationRate: 0.011,
    predatorDeathRate: 0.125,
    conversionEfficiency: 0.075,
  },
  lynx: {
    name: 'Snow lynx',
    icon: '🐈',
    traits: 'Efficient stalker',
    predationRate: 0.016,
    predatorDeathRate: 0.150,
    conversionEfficiency: 0.09,
  },
  wolf: {
    name: 'Gray wolf',
    icon: '🐺',
    traits: 'Strong but costly',
    predationRate: 0.022,
    predatorDeathRate: 0.195,
    conversionEfficiency: 0.105,
  },
};

const profileSelects = {
  prey: document.getElementById('sel-prey-profile'),
  predator: document.getElementById('sel-predator-profile'),
};

const profileDisplays = {
  prey: {
    icon: document.getElementById('prey-profile-icon'),
    name: document.getElementById('prey-profile-name'),
    traits: document.getElementById('prey-profile-traits'),
    stats: document.getElementById('prey-profile-stats'),
  },
  predator: {
    icon: document.getElementById('predator-profile-icon'),
    name: document.getElementById('predator-profile-name'),
    traits: document.getElementById('predator-profile-traits'),
    stats: document.getElementById('predator-profile-stats'),
  },
};

const sliders = {
  birthRate:       document.getElementById('sl-birth-rate'),
  predationRate:   document.getElementById('sl-predation-rate'),
  predatorDeathRate: document.getElementById('sl-pred-death'),
  initialPrey:     document.getElementById('sl-init-prey'),
  initialPredators: document.getElementById('sl-init-pred'),
};

const valueDisplays = {
  birthRate:       document.getElementById('val-birth-rate'),
  predationRate:   document.getElementById('val-predation-rate'),
  predatorDeathRate: document.getElementById('val-pred-death'),
  initialPrey:     document.getElementById('val-init-prey'),
  initialPredators: document.getElementById('val-init-pred'),
};

// ── Helpers ────────────────────────────────────────────────────────────────────
function getParams() {
  const preyProfile = preyProfiles[profileSelects.prey.value];
  const predatorProfile = predatorProfiles[profileSelects.predator.value];

  return {
    birthRate:          parseFloat(sliders.birthRate.value),
    predationRate:      parseFloat(sliders.predationRate.value),
    predatorDeathRate:  parseFloat(sliders.predatorDeathRate.value),
    conversionEfficiency: predatorProfile.conversionEfficiency,
    preySpecies:        profileSelects.prey.value,
    predatorSpecies:    profileSelects.predator.value,
    initialPrey:        parseInt(sliders.initialPrey.value),
    initialPredators:   parseInt(sliders.initialPredators.value),
  };
}

function updateProfileDisplay(kind) {
  const profiles = kind === 'prey' ? preyProfiles : predatorProfiles;
  const profile = profiles[profileSelects[kind].value];
  const display = profileDisplays[kind];

  display.icon.textContent = profile.icon;
  display.name.textContent = profile.name;
  display.traits.textContent = profile.traits;
  display.stats.innerHTML = profileStatsMarkup(kind, profileSelects[kind].value);
}

function profileStatsMarkup(kind, species) {
  const cfg = SPECIES_CONFIG[species];
  const life = `${Math.round(cfg.maxAge[0])}-${Math.round(cfg.maxAge[1])}s`;
  const cooldown = `${Math.round(cfg.reproduceCooldown[0])}-${Math.round(cfg.reproduceCooldown[1])}s`;
  const pct = value => `${Math.round(value * 100)}%`;
  const stats = kind === 'prey'
    ? [
        ['Births', cooldown],
        ['Escape', cfg.fleeSpeed],
        ['Hesitates', `${pct(PREY_SLOW_REACTION_CHANCE)}-${pct(0.54)}`],
        ['Life', life],
      ]
    : [
        ['Chase', cfg.huntSpeed],
        ['Search', `${Math.round(PRED_DETECT_RADIUS * 0.45)}-${Math.round(PRED_DETECT_RADIUS * 2.35)}`],
        ['Meal', cfg.mealEnergy],
        ['Births', `energy ${cfg.birthEnergy}+`],
        ['Drain', `${cfg.energyDrain}/s`],
        ['Life', life],
      ];

  return stats.map(([label, value]) => (
    `<span class="profile-stat"><span>${label}</span><strong>${value}</strong></span>`
  )).join('');
}

function estimateOdeParams(stats) {
  return {
    alpha: stats.preyTime > 0 ? stats.preyBirths / stats.preyTime : NaN,
    beta: stats.predationTime > 0 ? stats.preyDeathsToPredation / stats.predationTime : NaN,
    delta: stats.preyDeathsToPredation > 0 ? stats.predatorBirths / stats.preyDeathsToPredation : NaN,
    gamma: stats.predatorTime > 0 ? stats.predatorDeaths / stats.predatorTime : NaN,
  };
}

function estimatedForecastParams() {
  const estimates = estimateOdeParams(simState.stats);
  return {
    birthRate: Number.isFinite(estimates.alpha) ? estimates.alpha : 0,
    predationRate: Number.isFinite(estimates.beta) ? estimates.beta : 0,
    conversionEfficiency: Number.isFinite(estimates.delta) ? estimates.delta : 0,
    predatorDeathRate: Number.isFinite(estimates.gamma) ? estimates.gamma : 0,
  };
}

function forecastPopulation(points) {
  if (!points.length) return [];

  const params = estimatedForecastParams();
  const last = points[points.length - 1];
  let x = last.prey;
  let y = last.predators;
  const forecast = [{ t: last.t, prey: x, predators: y }];

  for (let i = 1; i <= CHART_FORECAST_TICKS; i++) {
    const next = odeStep(x, y, params, CHART_INTERVAL);
    x = Math.min(MAX_PREY, Math.max(0, next.x));
    y = Math.min(MAX_PREDATORS, Math.max(0, next.y));
    forecast.push({ t: last.t + i * CHART_INTERVAL, prey: Math.round(x), predators: Math.round(y) });
  }

  return forecast;
}

function recordPopulationPoint(force = false) {
  if (!simState) return;

  const tick = Math.floor(simState.t);
  if (!force && tick - lastChartTick < CHART_INTERVAL) return;

  populationHistory.push({
    t: tick,
    prey: simState.prey.length,
    predators: simState.predators.length,
  });
  lastChartTick = tick;

  const minTick = tick - CHART_HISTORY_TICKS;
  populationHistory = populationHistory.filter(point => point.t >= minTick);
  setForecastChart(chart, populationHistory, forecastPopulation(populationHistory));
}

function formatEstimate(value) {
  if (!Number.isFinite(value)) return '--';
  if (value === 0) return '0';
  if (Math.abs(value) < 0.001) return value.toExponential(1);
  return value.toFixed(3);
}

function updateOdeEstimates() {
  if (!simState?.stats) return;
  const estimates = estimateOdeParams(simState.stats);
  odeEstimateEls.alpha.textContent = formatEstimate(estimates.alpha);
  odeEstimateEls.beta.textContent = formatEstimate(estimates.beta);
  odeEstimateEls.delta.textContent = formatEstimate(estimates.delta);
  odeEstimateEls.gamma.textContent = formatEstimate(estimates.gamma);
  odeEstimateEls.sample.textContent = `${simState.t.toFixed(0)}s sampled`;
}

function resizeCanvas() {
  const rect = canvas.parentElement.getBoundingClientRect();
  const oldWidth = canvas.width || rect.width;
  const oldHeight = canvas.height || rect.height;
  canvas.width = rect.width;
  canvas.height = rect.height;

  if (!simState) return;

  const scaleX = oldWidth ? canvas.width / oldWidth : 1;
  const scaleY = oldHeight ? canvas.height / oldHeight : 1;
  for (const agent of simState.prey.concat(simState.predators)) {
    agent.x = wrap(agent.x * scaleX, canvas.width);
    agent.y = wrap(agent.y * scaleY, canvas.height);
  }
  simState.width = canvas.width;
  simState.height = canvas.height;
}

function initSim() {
  resizeCanvas();
  const params = getParams();
  simState = createInitialState(params, canvas.width, canvas.height);
  lastChartTick = -1;
  populationHistory = [];
  simStepAccumulator = 0;
  lastFrameTime = 0;
  resetChart(chart);
  drawFrame(ctx, canvas.width, canvas.height, simState, null);
  recordPopulationPoint(true);
  updateCounters();
  updateTracker();
}

function updateCounters() {
  document.getElementById('count-prey').textContent = simState.prey.length;
  document.getElementById('count-pred').textContent = simState.predators.length;
  document.getElementById('count-time').textContent = simState.t.toFixed(1);
  updateOdeEstimates();
}

// ── Animation loop ─────────────────────────────────────────────────────────────
function tick(timestamp) {
  if (!running) return;

  try {
    const elapsedMs = Math.min(80, lastFrameTime ? timestamp - lastFrameTime : 16.67);
    lastFrameTime = timestamp;
    const params = getParams();
    const timeScale = TIME_SCALES[speedIndex];
    simStepAccumulator += elapsedMs / 1000 * timeScale;
    let steps = Math.min(2, Math.floor(simStepAccumulator / SIM_STEP_SECONDS));
    simStepAccumulator -= steps * SIM_STEP_SECONDS;

    for (let s = 0; s < steps; s++) {
      updateAgents(simState, params, SIM_STEP_SECONDS);
      recordPopulationPoint();
    }

    const selected = simState.selectedId ? findCreatureById(simState, simState.selectedId) : null;
    drawFrame(ctx, canvas.width, canvas.height, simState, selected, timestamp);
    updateCounters();
    updateTracker();
  } catch (e) {
    console.error('Simulation error:', e);
    running = false;
    btnStart.textContent = 'Start';
    return;
  }

  animFrameId = requestAnimationFrame(tick);
}

// ── Controls ───────────────────────────────────────────────────────────────────
btnStart.addEventListener('click', () => {
  running = !running;
  btnStart.textContent = running ? 'Pause' : 'Start';
  lastFrameTime = 0;
  if (running) animFrameId = requestAnimationFrame(tick);
});

btnReset.addEventListener('click', () => {
  running = false;
  btnStart.textContent = 'Start';
  cancelAnimationFrame(animFrameId);
  initSim();
});

btnAccel.addEventListener('click', () => {
  speedIndex = (speedIndex + 1) % TIME_SCALES.length;
  btnAccel.classList.toggle('active', speedIndex > 0);
  btnAccel.textContent = SPEED_LABELS[speedIndex];
});

canvas.addEventListener('click', e => {
  if (!simState) return;
  const rect = canvas.getBoundingClientRect();
  const x = (e.clientX - rect.left) * canvas.width / rect.width;
  const y = (e.clientY - rect.top) * canvas.height / rect.height;
  const creature = findCreatureAt(simState, x, y, 18);
  simState.selectedId = creature ? creature.id : null;
  simState.selectedSnapshot = null;
  drawFrame(ctx, canvas.width, canvas.height, simState, creature);
  updateTracker();
});

function updateTracker() {
  if (!simState) return;
  const selected = simState.selectedId ? findCreatureById(simState, simState.selectedId) : null;
  const snapshot = selected ? null : simState.selectedSnapshot;

  if (!selected && !snapshot) {
    trackerPanel.classList.add('empty');
    trackerTitle.textContent = 'Click a creature';
    trackerState.textContent = 'Follow one life at 60fps';
    trackerAge.textContent = '--';
    trackerEnergy.textContent = '--';
    trackerMeals.textContent = '--';
    trackerOffspring.textContent = '--';
    return;
  }

  const creature = selected || snapshot;
  const cfg = SPECIES_CONFIG[creature.species];
  trackerPanel.classList.remove('empty');
  trackerTitle.textContent = `#${creature.id} ${cfg.label}`;
  trackerState.textContent = selected ? `${creature.state} / ${creature.mood}` : `died: ${creature.deathReason}`;
  trackerAge.textContent = `${creature.age.toFixed(1)}s`;
  trackerEnergy.textContent = selected ? `${Math.round(creature.energy)}%` : '--';
  trackerMeals.textContent = creature.meals ?? 0;
  trackerOffspring.textContent = creature.offspring ?? 0;
}

// Slider labels
for (const [key, el] of Object.entries(sliders)) {
  el.addEventListener('input', () => {
    valueDisplays[key].textContent = parseFloat(el.value).toFixed(
      ['initialPrey', 'initialPredators'].includes(key) ? 0 : 3
    );
  });
}

for (const kind of Object.keys(profileSelects)) {
  profileSelects[kind].addEventListener('change', () => {
    updateProfileDisplay(kind);
    if (!running) initSim();
  });
  updateProfileDisplay(kind);
}

// ── Draggable dividers ─────────────────────────────────────────────────────────
function makeDraggable(divider, containerSelector, direction) {
  let dragging = false;
  const container = document.querySelector(containerSelector);

  divider.addEventListener('mousedown', e => {
    dragging = true;
    e.preventDefault();
  });

  document.addEventListener('mousemove', e => {
    if (!dragging) return;
    const rect = container.getBoundingClientRect();

    if (direction === 'vertical') {
      const ratio = (e.clientX - rect.left) / rect.width;
      const pct = Math.min(80, Math.max(20, ratio * 100));
      container.style.gridTemplateColumns = `${pct}fr 8px ${100 - pct}fr`;
    } else {
      const ratio = (e.clientY - rect.top) / rect.height;
      const pct = Math.min(85, Math.max(25, ratio * 100));
      container.style.gridTemplateRows = `${pct}fr 8px ${100 - pct}fr`;
    }
    resizeCanvas();
    if (simState) drawFrame(ctx, canvas.width, canvas.height, simState, simState.selectedId ? findCreatureById(simState, simState.selectedId) : null);
  });

  document.addEventListener('mouseup', () => { dragging = false; });
}

makeDraggable(document.getElementById('divider-v'), '#main-layout', 'vertical');
makeDraggable(document.getElementById('divider-h'), '#app', 'horizontal');

// ── Tooltip / highlight logic ──────────────────────────────────────────────────
document.querySelectorAll('[data-slider]').forEach(term => {
  const sliderId = term.dataset.slider;
  term.addEventListener('mouseenter', () => {
    getControlForFormulaTerm(sliderId)?.classList.add('highlighted');
  });
  term.addEventListener('mouseleave', () => {
    getControlForFormulaTerm(sliderId)?.classList.remove('highlighted');
  });
});

function getControlForFormulaTerm(id) {
  if (id === 'sl-birth-rate') return document.getElementById('prey-profile-control');
  if (id === 'sl-predation-rate' || id === 'sl-pred-death') return document.getElementById('predator-profile-control');
  return document.getElementById(id)?.closest('.control-row, .slider-row');
}

// ── Init ───────────────────────────────────────────────────────────────────────
chart = createChart(chartCanvas);
// Defer so browser has laid out the grid before we read dimensions
requestAnimationFrame(() => initSim());

window.addEventListener('resize', () => {
  resizeCanvas();
  if (simState) drawFrame(ctx, canvas.width, canvas.height, simState, simState.selectedId ? findCreatureById(simState, simState.selectedId) : null);
});
