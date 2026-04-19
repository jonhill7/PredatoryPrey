// Agent-based Lotka-Volterra simulation. No DOM, no rendering.

const PREY_SPEED = 1.2;
const PRED_SPEED = 1.6;
const HUNT_RADIUS = 12;
const DETECT_RADIUS = 120; // predators steer toward prey within this range
const HUNT_RADIUS_SQ = HUNT_RADIUS * HUNT_RADIUS;
const DETECT_RADIUS_SQ = DETECT_RADIUS * DETECT_RADIUS;
const PREY_GRID_CELL_SIZE = DETECT_RADIUS;
const HUNT_SUCCESS_SCALE = 80;
const MAX_PREY = 1000;
const MAX_PREDATORS = 1000;

function rand(min, max) {
  return min + Math.random() * (max - min);
}

function dist(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

function distSq(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
}

function wrappedDelta(from, to, size) {
  let d = to - from;
  if (d > size / 2) d -= size;
  else if (d < -size / 2) d += size;
  return d;
}

function wrappedDistSq(a, b, width, height) {
  const dx = wrappedDelta(a.x, b.x, width);
  const dy = wrappedDelta(a.y, b.y, height);
  return dx * dx + dy * dy;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function wrap(v, max) {
  if (max <= 0) return 0;
  return ((v % max) + max) % max;
}

function preyCellKey(cx, cy) {
  return `${cx},${cy}`;
}

function buildPreyGrid(prey, width, height) {
  const grid = {
    cells: new Map(),
    cols: Math.max(1, Math.ceil(width / PREY_GRID_CELL_SIZE)),
    rows: Math.max(1, Math.ceil(height / PREY_GRID_CELL_SIZE)),
  };

  for (let i = 0; i < prey.length; i++) {
    const p = prey[i];
    const cx = Math.floor(p.x / PREY_GRID_CELL_SIZE);
    const cy = Math.floor(p.y / PREY_GRID_CELL_SIZE);
    const key = preyCellKey(cx, cy);
    let cell = grid.cells.get(key);

    if (!cell) {
      cell = [];
      grid.cells.set(key, cell);
    }

    cell.push({ prey: p, index: i });
  }

  return grid;
}

function findNearestPrey(grid, pred, radius, width, height) {
  const minX = Math.floor((pred.x - radius) / PREY_GRID_CELL_SIZE);
  const maxX = Math.floor((pred.x + radius) / PREY_GRID_CELL_SIZE);
  const minY = Math.floor((pred.y - radius) / PREY_GRID_CELL_SIZE);
  const maxY = Math.floor((pred.y + radius) / PREY_GRID_CELL_SIZE);
  const radiusSq = radius * radius;
  let nearestDistSq = Infinity;
  let nearestPrey = null;

  for (let cy = minY; cy <= maxY; cy++) {
    for (let cx = minX; cx <= maxX; cx++) {
      const cellX = wrap(cx, grid.cols);
      const cellY = wrap(cy, grid.rows);
      const cell = grid.cells.get(preyCellKey(cellX, cellY));
      if (!cell) continue;

      for (const { prey: p } of cell) {
        const d2 = wrappedDistSq(pred, p, width, height);
        if (d2 < radiusSq && d2 < nearestDistSq) {
          nearestDistSq = d2;
          nearestPrey = p;
        }
      }
    }
  }

  return nearestPrey;
}

function findHuntTarget(grid, pred, eatenSet, width, height) {
  const minX = Math.floor((pred.x - HUNT_RADIUS) / PREY_GRID_CELL_SIZE);
  const maxX = Math.floor((pred.x + HUNT_RADIUS) / PREY_GRID_CELL_SIZE);
  const minY = Math.floor((pred.y - HUNT_RADIUS) / PREY_GRID_CELL_SIZE);
  const maxY = Math.floor((pred.y + HUNT_RADIUS) / PREY_GRID_CELL_SIZE);

  for (let cy = minY; cy <= maxY; cy++) {
    for (let cx = minX; cx <= maxX; cx++) {
      const cellX = wrap(cx, grid.cols);
      const cellY = wrap(cy, grid.rows);
      const cell = grid.cells.get(preyCellKey(cellX, cellY));
      if (!cell) continue;

      for (const entry of cell) {
        if (eatenSet.has(entry.index)) continue;
        if (wrappedDistSq(pred, entry.prey, width, height) < HUNT_RADIUS_SQ) return entry;
      }
    }
  }

  return null;
}

function createInitialState(params, width, height) {
  const prey = [];
  const predators = [];

  for (let i = 0; i < params.initialPrey; i++) {
    prey.push({ x: rand(0, width), y: rand(0, height), vx: rand(-1, 1), vy: rand(-1, 1), age: rand(0, 60), species: params.preySpecies });
  }
  for (let i = 0; i < params.initialPredators; i++) {
    predators.push({ x: rand(0, width), y: rand(0, height), vx: rand(-1, 1), vy: rand(-1, 1), energy: 80, age: rand(0, 60), species: params.predatorSpecies });
  }

  return { prey, predators, t: 0, width, height };
}

function movePrey(a, width, height) {
  a.vx += rand(-0.3, 0.3);
  a.vy += rand(-0.3, 0.3);
  const mag = Math.sqrt(a.vx * a.vx + a.vy * a.vy) || 1;
  a.vx = (a.vx / mag) * PREY_SPEED;
  a.vy = (a.vy / mag) * PREY_SPEED;
  a.x = wrap(a.x + a.vx, width);
  a.y = wrap(a.y + a.vy, height);
  a.age++;
}

function movePredator(pred, nearestPrey, width, height) {
  // Steer toward nearest visible prey; wander otherwise
  if (nearestPrey) {
    // Steer toward prey
    const dx = wrappedDelta(pred.x, nearestPrey.x, width);
    const dy = wrappedDelta(pred.y, nearestPrey.y, height);
    const mag = Math.sqrt(dx * dx + dy * dy) || 1;
    pred.vx = pred.vx * 0.7 + (dx / mag) * PRED_SPEED * 0.3;
    pred.vy = pred.vy * 0.7 + (dy / mag) * PRED_SPEED * 0.3;
  } else {
    pred.vx += rand(-0.3, 0.3);
    pred.vy += rand(-0.3, 0.3);
  }

  const mag = Math.sqrt(pred.vx * pred.vx + pred.vy * pred.vy) || 1;
  pred.vx = (pred.vx / mag) * PRED_SPEED;
  pred.vy = (pred.vy / mag) * PRED_SPEED;
  pred.x = wrap(pred.x + pred.vx, width);
  pred.y = wrap(pred.y + pred.vy, height);
  pred.age++;
}

function updateAgents(state, params, dt = 1) {
  const { width, height } = state;
  const prey = state.prey;
  const predators = state.predators;

  // Move prey
  for (const p of prey) movePrey(p, width, height);

  // Prey spontaneous reproduction
  const newPrey = [];
  for (const p of prey) {
    if (Math.random() < params.birthRate * dt) {
      newPrey.push({
        x: wrap(p.x + rand(-8, 8), width),
        y: wrap(p.y + rand(-8, 8), height),
        vx: rand(-1, 1), vy: rand(-1, 1), age: 0, species: params.preySpecies,
      });
    }
  }

  // Move predators and hunt
  const preyGrid = buildPreyGrid(prey, width, height);
  const eatenSet = new Set();
  const newPredators = []; // collect offspring separately to avoid mutating during iteration

  for (const pred of predators) {
    movePredator(pred, findNearestPrey(preyGrid, pred, DETECT_RADIUS, width, height), width, height);

    // Energy drain
    pred.energy -= params.predatorDeathRate * dt * 15;

    // Try to eat a nearby prey
    const hunted = findHuntTarget(preyGrid, pred, eatenSet, width, height);
    if (hunted) {
      eatenSet.add(hunted.index);
      pred.energy = Math.min(pred.energy + 60, 150);

      // Reproduce if well-fed
      if (pred.energy > 100 && Math.random() < clamp(params.conversionEfficiency * 3.5, 0, 1)) {
        pred.energy -= 40;
        newPredators.push({
          x: wrap(pred.x + rand(-10, 10), width),
          y: wrap(pred.y + rand(-10, 10), height),
          vx: rand(-1, 1), vy: rand(-1, 1),
          energy: 60, age: 0, species: params.predatorSpecies,
        });
      }
    }
  }

  // Rebuild arrays
  state.prey = prey.filter((_, i) => !eatenSet.has(i)).concat(newPrey);
  state.predators = predators.filter(p => p.energy > 0).concat(newPredators);

  if (state.prey.length > MAX_PREY) state.prey.length = MAX_PREY;
  if (state.predators.length > MAX_PREDATORS) state.predators.length = MAX_PREDATORS;

  state.t += dt;
  return state;
}
