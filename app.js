// ── State ──────────────────────────────────────────────────────────────────────
let simState = null;
let odeState = { x: 0, y: 0 };
let running = false;
let accelerate = false;
let chart = null;
let animFrameId = null;
let lastChartTick = -1;
let simTickAccumulator = 0;
let lastFrameTime = 0;
const TARGET_FPS = 30;
const FRAME_INTERVAL_MS = 1000 / TARGET_FPS;
const BASE_TICKS_PER_SECOND = 12;
const ACCEL_TICKS_PER_SECOND = 24;
const CHART_INTERVAL = 5; // push a point every N sim ticks

// ── DOM refs ───────────────────────────────────────────────────────────────────
const canvas = document.getElementById('sim-canvas');
const ctx = canvas.getContext('2d');
const chartCanvas = document.getElementById('pop-chart');

const btnStart = document.getElementById('btn-start');
const btnReset = document.getElementById('btn-reset');
const btnAccel = document.getElementById('btn-accel');

const preyProfiles = {
  rabbit: {
    name: 'Meadow rabbit',
    icon: '🐇',
    traits: 'Fast breeder',
    birthRate: 0.026,
  },
  mouse: {
    name: 'Field mouse',
    icon: '🐁',
    traits: 'Very fast breeder',
    birthRate: 0.040,
  },
  deer: {
    name: 'Forest deer',
    icon: '🦌',
    traits: 'Slow breeder',
    birthRate: 0.012,
  },
};

const predatorProfiles = {
  fox: {
    name: 'Red fox',
    icon: '🦊',
    traits: 'Balanced hunter',
    predationRate: 0.014,
    predatorDeathRate: 0.095,
    conversionEfficiency: 0.10,
  },
  lynx: {
    name: 'Snow lynx',
    icon: '🐈',
    traits: 'Efficient stalker',
    predationRate: 0.020,
    predatorDeathRate: 0.120,
    conversionEfficiency: 0.12,
  },
  wolf: {
    name: 'Gray wolf',
    icon: '🐺',
    traits: 'Strong but costly',
    predationRate: 0.027,
    predatorDeathRate: 0.165,
    conversionEfficiency: 0.14,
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
  },
  predator: {
    icon: document.getElementById('predator-profile-icon'),
    name: document.getElementById('predator-profile-name'),
    traits: document.getElementById('predator-profile-traits'),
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
    birthRate:          preyProfile.birthRate,
    predationRate:      predatorProfile.predationRate,
    predatorDeathRate:  predatorProfile.predatorDeathRate,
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
  odeState = { x: params.initialPrey, y: params.initialPredators };
  lastChartTick = -1;
  simTickAccumulator = 0;
  lastFrameTime = 0;
  resetChart(chart);
  drawFrame(ctx, canvas.width, canvas.height, simState);
  updateCounters();
}

function updateCounters() {
  document.getElementById('count-prey').textContent = simState.prey.length;
  document.getElementById('count-pred').textContent = simState.predators.length;
  document.getElementById('count-time').textContent = simState.t;
}

// ── Animation loop ─────────────────────────────────────────────────────────────
function tick(timestamp) {
  if (!running) return;

  if (lastFrameTime && timestamp - lastFrameTime < FRAME_INTERVAL_MS) {
    animFrameId = requestAnimationFrame(tick);
    return;
  }

  try {
    const elapsedMs = lastFrameTime ? timestamp - lastFrameTime : FRAME_INTERVAL_MS;
    lastFrameTime = timestamp;
    const params = getParams();
    const ticksPerSecond = accelerate ? ACCEL_TICKS_PER_SECOND : BASE_TICKS_PER_SECOND;
    simTickAccumulator = Math.min(1, simTickAccumulator + elapsedMs * ticksPerSecond / 1000);
    const steps = Math.floor(simTickAccumulator);
    simTickAccumulator -= steps;

    for (let s = 0; s < steps; s++) {
      updateAgents(simState, params);
      odeState = odeStep(odeState.x, odeState.y, params);

      if (simState.t - lastChartTick >= CHART_INTERVAL) {
        pushDataPoint(chart, simState.t,
          simState.prey.length, simState.predators.length,
          Math.round(odeState.x), Math.round(odeState.y));
        lastChartTick = simState.t;
      }
    }

    drawFrame(ctx, canvas.width, canvas.height, simState);
    updateCounters();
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
  accelerate = !accelerate;
  btnAccel.classList.toggle('active', accelerate);
  btnAccel.textContent = accelerate ? 'Speed: 2×' : 'Speed: 1×';
});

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
    if (simState) drawFrame(ctx, canvas.width, canvas.height, simState);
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
  if (simState) drawFrame(ctx, canvas.width, canvas.height, simState);
});
