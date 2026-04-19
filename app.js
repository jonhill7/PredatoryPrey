// ── State ──────────────────────────────────────────────────────────────────────
let simState = null;
let odeState = { x: 0, y: 0 };
let running = false;
let accelerate = false;
let chart = null;
let animFrameId = null;
let lastChartTick = -1;
let simTickAccumulator = 0;
const BASE_TICKS_PER_FRAME = 0.5;
const CHART_INTERVAL = 5; // push a point every N sim ticks

// ── DOM refs ───────────────────────────────────────────────────────────────────
const canvas = document.getElementById('sim-canvas');
const ctx = canvas.getContext('2d');
const chartCanvas = document.getElementById('pop-chart');

const btnStart = document.getElementById('btn-start');
const btnReset = document.getElementById('btn-reset');
const btnAccel = document.getElementById('btn-accel');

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
  return {
    birthRate:          parseFloat(sliders.birthRate.value),
    predationRate:      parseFloat(sliders.predationRate.value),
    predatorDeathRate:  parseFloat(sliders.predatorDeathRate.value),
    conversionEfficiency: 0.1,
    initialPrey:        parseInt(sliders.initialPrey.value),
    initialPredators:   parseInt(sliders.initialPredators.value),
  };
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
    agent.x = clamp(agent.x * scaleX, 0, canvas.width);
    agent.y = clamp(agent.y * scaleY, 0, canvas.height);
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
function tick() {
  if (!running) return;

  try {
    const params = getParams();
    simTickAccumulator += accelerate ? BASE_TICKS_PER_FRAME * 3 : BASE_TICKS_PER_FRAME;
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
  if (running) tick();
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
  btnAccel.textContent = accelerate ? 'Speed: 3×' : 'Speed: 1×';
});

// Slider labels
for (const [key, el] of Object.entries(sliders)) {
  el.addEventListener('input', () => {
    valueDisplays[key].textContent = parseFloat(el.value).toFixed(
      ['initialPrey', 'initialPredators'].includes(key) ? 0 : 3
    );
  });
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
    document.getElementById(sliderId)?.closest('.slider-row')?.classList.add('highlighted');
  });
  term.addEventListener('mouseleave', () => {
    document.getElementById(sliderId)?.closest('.slider-row')?.classList.remove('highlighted');
  });
});

// ── Init ───────────────────────────────────────────────────────────────────────
chart = createChart(chartCanvas);
// Defer so browser has laid out the grid before we read dimensions
requestAnimationFrame(() => initSim());

window.addEventListener('resize', () => {
  resizeCanvas();
  if (simState) drawFrame(ctx, canvas.width, canvas.height, simState);
});
