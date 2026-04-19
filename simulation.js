// Agent-based Lotka-Volterra simulation. No DOM, no rendering.

const PREY_SPEED = 1.2;
const PRED_SPEED = 1.6;
const HUNT_RADIUS = 12;
const DETECT_RADIUS = 120; // predators steer toward prey within this range
const HUNT_RADIUS_SQ = HUNT_RADIUS * HUNT_RADIUS;
const DETECT_RADIUS_SQ = DETECT_RADIUS * DETECT_RADIUS;
const PREY_GRID_CELL_SIZE = DETECT_RADIUS;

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

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function preyCellKey(cx, cy) {
  return `${cx},${cy}`;
}

function buildPreyGrid(prey) {
  const grid = new Map();

  for (let i = 0; i < prey.length; i++) {
    const p = prey[i];
    const cx = Math.floor(p.x / PREY_GRID_CELL_SIZE);
    const cy = Math.floor(p.y / PREY_GRID_CELL_SIZE);
    const key = preyCellKey(cx, cy);
    let cell = grid.get(key);

    if (!cell) {
      cell = [];
      grid.set(key, cell);
    }

    cell.push({ prey: p, index: i });
  }

  return grid;
}

function findNearestPrey(grid, pred, radius) {
  const minX = Math.floor((pred.x - radius) / PREY_GRID_CELL_SIZE);
  const maxX = Math.floor((pred.x + radius) / PREY_GRID_CELL_SIZE);
  const minY = Math.floor((pred.y - radius) / PREY_GRID_CELL_SIZE);
  const maxY = Math.floor((pred.y + radius) / PREY_GRID_CELL_SIZE);
  const radiusSq = radius * radius;
  let nearestDistSq = Infinity;
  let nearestPrey = null;

  for (let cy = minY; cy <= maxY; cy++) {
    for (let cx = minX; cx <= maxX; cx++) {
      const cell = grid.get(preyCellKey(cx, cy));
      if (!cell) continue;

      for (const { prey: p } of cell) {
        const d2 = distSq(pred, p);
        if (d2 < radiusSq && d2 < nearestDistSq) {
          nearestDistSq = d2;
          nearestPrey = p;
        }
      }
    }
  }

  return nearestPrey;
}

function findHuntTarget(grid, pred, eatenSet) {
  const minX = Math.floor((pred.x - HUNT_RADIUS) / PREY_GRID_CELL_SIZE);
  const maxX = Math.floor((pred.x + HUNT_RADIUS) / PREY_GRID_CELL_SIZE);
  const minY = Math.floor((pred.y - HUNT_RADIUS) / PREY_GRID_CELL_SIZE);
  const maxY = Math.floor((pred.y + HUNT_RADIUS) / PREY_GRID_CELL_SIZE);

  for (let cy = minY; cy <= maxY; cy++) {
    for (let cx = minX; cx <= maxX; cx++) {
      const cell = grid.get(preyCellKey(cx, cy));
      if (!cell) continue;

      for (const entry of cell) {
        if (eatenSet.has(entry.index)) continue;
        if (distSq(pred, entry.prey) < HUNT_RADIUS_SQ) return entry;
      }
    }
  }

  return null;
}

function createInitialState(params, width, height) {
  const prey = [];
  const predators = [];

  for (let i = 0; i < params.initialPrey; i++) {
    prey.push({ x: rand(0, width), y: rand(0, height), vx: rand(-1, 1), vy: rand(-1, 1), age: rand(0, 60) });
  }
  for (let i = 0; i < params.initialPredators; i++) {
    predators.push({ x: rand(0, width), y: rand(0, height), vx: rand(-1, 1), vy: rand(-1, 1), energy: 80, age: rand(0, 60) });
  }

  return { prey, predators, t: 0, width, height };
}

function movePrey(a, width, height) {
  a.vx += rand(-0.3, 0.3);
  a.vy += rand(-0.3, 0.3);
  const mag = Math.sqrt(a.vx * a.vx + a.vy * a.vy) || 1;
  a.vx = (a.vx / mag) * PREY_SPEED;
  a.vy = (a.vy / mag) * PREY_SPEED;
  a.x = clamp(a.x + a.vx, 0, width);
  a.y = clamp(a.y + a.vy, 0, height);
  if (a.x === 0 || a.x === width) a.vx *= -1;
  if (a.y === 0 || a.y === height) a.vy *= -1;
  a.age++;
}

function movePredator(pred, nearestPrey, width, height) {
  // Steer toward nearest visible prey; wander otherwise
  if (nearestPrey) {
    // Steer toward prey
    const dx = nearestPrey.x - pred.x;
    const dy = nearestPrey.y - pred.y;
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
  pred.x = clamp(pred.x + pred.vx, 0, width);
  pred.y = clamp(pred.y + pred.vy, 0, height);
  if (pred.x === 0 || pred.x === width) pred.vx *= -1;
  if (pred.y === 0 || pred.y === height) pred.vy *= -1;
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
        x: clamp(p.x + rand(-8, 8), 0, width),
        y: clamp(p.y + rand(-8, 8), 0, height),
        vx: rand(-1, 1), vy: rand(-1, 1), age: 0,
      });
    }
  }

  // Move predators and hunt
  const preyGrid = buildPreyGrid(prey);
  const eatenSet = new Set();
  const newPredators = []; // collect offspring separately to avoid mutating during iteration

  for (const pred of predators) {
    movePredator(pred, findNearestPrey(preyGrid, pred, DETECT_RADIUS), width, height);

    // Energy drain
    pred.energy -= params.predatorDeathRate * dt * 15;

    // Try to eat a nearby prey
    const hunted = findHuntTarget(preyGrid, pred, eatenSet);
    if (hunted) {
      eatenSet.add(hunted.index);
      pred.energy = Math.min(pred.energy + 60, 150);

      // Reproduce if well-fed
      if (pred.energy > 100 && Math.random() < 0.35) {
        pred.energy -= 40;
        newPredators.push({
          x: clamp(pred.x + rand(-10, 10), 0, width),
          y: clamp(pred.y + rand(-10, 10), 0, height),
          vx: rand(-1, 1), vy: rand(-1, 1),
          energy: 60, age: 0,
        });
      }
    }
  }

  // Rebuild arrays
  state.prey = prey.filter((_, i) => !eatenSet.has(i)).concat(newPrey);
  state.predators = predators.filter(p => p.energy > 0).concat(newPredators);

  state.t += dt;
  return state;
}
