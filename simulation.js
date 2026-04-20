// Stateful creature simulation. No DOM, no rendering.

const MAX_PREY = 1000;
const MAX_PREDATORS = 1000;
const PREY_DETECT_RADIUS = 92;
const PRED_DETECT_RADIUS = 150;
const EAT_RADIUS = 17;
const MATE_RADIUS = 56;
const GRID_CELL_SIZE = PRED_DETECT_RADIUS;
const PREY_FLEE_SECONDS = 2.4;
const EAT_SECONDS = 1.2;
const REPRODUCE_SECONDS = 1.4;
const TRACK_HISTORY_LIMIT = 130;

const SPECIES_CONFIG = {
  rabbit: {
    label: 'Meadow rabbit',
    role: 'prey',
    speed: 28,
    fleeSpeed: 56,
    maxAge: [34, 58],
    energyDrain: 1.8,
    birthEnergy: 68,
    birthCost: 22,
    reproduceCooldown: [8, 14],
    restStartEnergy: 36,
    restStopEnergy: 58,
  },
  mouse: {
    label: 'Field mouse',
    role: 'prey',
    speed: 32,
    fleeSpeed: 63,
    maxAge: [24, 42],
    energyDrain: 2.3,
    birthEnergy: 62,
    birthCost: 19,
    reproduceCooldown: [6, 11],
    restStartEnergy: 34,
    restStopEnergy: 56,
  },
  deer: {
    label: 'Forest deer',
    role: 'prey',
    speed: 24,
    fleeSpeed: 51,
    maxAge: [44, 78],
    energyDrain: 1.35,
    birthEnergy: 76,
    birthCost: 27,
    reproduceCooldown: [14, 22],
    restStartEnergy: 40,
    restStopEnergy: 62,
  },
  fox: {
    label: 'Red fox',
    role: 'predator',
    speed: 42,
    huntSpeed: 74,
    maxAge: [44, 76],
    energyDrain: 3.6,
    huntEnergy: 42,
    mealEnergy: 47,
    birthEnergy: 48,
    birthCost: 34,
    reproduceCooldown: [12, 22],
  },
  lynx: {
    label: 'Snow lynx',
    role: 'predator',
    speed: 38,
    huntSpeed: 80,
    maxAge: [48, 82],
    energyDrain: 4.0,
    huntEnergy: 46,
    mealEnergy: 53,
    birthEnergy: 52,
    birthCost: 37,
    reproduceCooldown: [14, 24],
  },
  wolf: {
    label: 'Gray wolf',
    role: 'predator',
    speed: 35,
    huntSpeed: 86,
    maxAge: [54, 92],
    energyDrain: 4.5,
    huntEnergy: 50,
    mealEnergy: 59,
    birthEnergy: 56,
    birthCost: 40,
    reproduceCooldown: [16, 26],
  },
};

let nextCreatureId = 1;

function rand(min, max) {
  return min + Math.random() * (max - min);
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function wrap(v, max) {
  if (max <= 0) return 0;
  return ((v % max) + max) % max;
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

function cellIndex(cx, cy, cols) {
  return cy * cols + cx;
}

function makeCreature(species, role, x, y) {
  const cfg = SPECIES_CONFIG[species];
  const angle = rand(0, Math.PI * 2);
  const speed = cfg.speed * rand(0.55, 0.9);

  return {
    id: nextCreatureId++,
    role,
    species,
    x,
    y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    age: rand(0, cfg.maxAge[0] * 0.35),
    maxAge: rand(cfg.maxAge[0], cfg.maxAge[1]),
    energy: rand(58, 92),
    state: 'wander',
    stateTime: 0,
    mood: 'calm',
    targetId: null,
    cooldown: rand(cfg.reproduceCooldown[0] * 0.3, cfg.reproduceCooldown[1]),
    meals: 0,
    offspring: 0,
    deathReason: '',
    pulse: rand(0, Math.PI * 2),
    history: [],
  };
}

function createInitialState(params, width, height) {
  const prey = [];
  const predators = [];
  nextCreatureId = 1;

  for (let i = 0; i < params.initialPrey; i++) {
    prey.push(makeCreature(params.preySpecies, 'prey', rand(0, width), rand(0, height)));
  }
  for (let i = 0; i < params.initialPredators; i++) {
    predators.push(makeCreature(params.predatorSpecies, 'predator', rand(0, width), rand(0, height)));
  }

  return {
    prey,
    predators,
    dead: [],
    selectedId: null,
    selectedSnapshot: null,
    t: 0,
    width,
    height,
    preyGrid: null,
  };
}

function buildPreyGrid(state) {
  const cols = Math.max(1, Math.ceil(state.width / GRID_CELL_SIZE));
  const rows = Math.max(1, Math.ceil(state.height / GRID_CELL_SIZE));
  let grid = state.preyGrid;

  if (!grid || grid.cols !== cols || grid.rows !== rows) {
    grid = { cols, rows, cells: Array.from({ length: cols * rows }, () => []) };
    state.preyGrid = grid;
  } else {
    for (const cell of grid.cells) cell.length = 0;
  }

  for (let i = 0; i < state.prey.length; i++) {
    const p = state.prey[i];
    const cx = Math.floor(p.x / GRID_CELL_SIZE);
    const cy = Math.floor(p.y / GRID_CELL_SIZE);
    grid.cells[cellIndex(cx, cy, cols)].push(i);
  }

  return grid;
}

function nearestPrey(state, predator, radius, eaten) {
  const grid = state.preyGrid;
  const minX = Math.floor((predator.x - radius) / GRID_CELL_SIZE);
  const maxX = Math.floor((predator.x + radius) / GRID_CELL_SIZE);
  const minY = Math.floor((predator.y - radius) / GRID_CELL_SIZE);
  const maxY = Math.floor((predator.y + radius) / GRID_CELL_SIZE);
  const radiusSq = radius * radius;
  let best = null;
  let bestDistSq = Infinity;

  for (let cy = minY; cy <= maxY; cy++) {
    for (let cx = minX; cx <= maxX; cx++) {
      const cell = grid.cells[cellIndex(wrap(cx, grid.cols), wrap(cy, grid.rows), grid.cols)];
      for (const index of cell) {
        if (eaten[index]) continue;
        const prey = state.prey[index];
        const d2 = wrappedDistSq(predator, prey, state.width, state.height);
        if (d2 < radiusSq && d2 < bestDistSq) {
          best = { prey, index, distSq: d2 };
          bestDistSq = d2;
        }
      }
    }
  }

  return best;
}

function nearestPredator(state, prey, radius) {
  const radiusSq = radius * radius;
  let best = null;
  let bestDistSq = Infinity;

  for (const predator of state.predators) {
    const d2 = wrappedDistSq(prey, predator, state.width, state.height);
    if (d2 < radiusSq && d2 < bestDistSq) {
      best = predator;
      bestDistSq = d2;
    }
  }

  return best;
}

function findMate(creature, group, state) {
  const cfg = SPECIES_CONFIG[creature.species];
  const energyThreshold = cfg.restStartEnergy ?? cfg.birthEnergy;
  if (creature.cooldown > 0 || creature.energy < energyThreshold) return null;

  const radiusSq = MATE_RADIUS * MATE_RADIUS;
  for (const other of group) {
    if (other === creature || other.species !== creature.species) continue;
    if (other.cooldown > 0 || other.energy < energyThreshold) continue;
    if (wrappedDistSq(creature, other, state.width, state.height) < radiusSq) return other;
  }

  return null;
}

function nearbySameSpeciesCount(creature, group, state, radius) {
  const radiusSq = radius * radius;
  let count = 0;

  for (const other of group) {
    if (other === creature || other.species !== creature.species) continue;
    if (wrappedDistSq(creature, other, state.width, state.height) < radiusSq) count++;
    if (count >= 3) return count;
  }

  return count;
}

function steer(creature, dx, dy, desiredSpeed, dt, agility = 4) {
  const mag = Math.sqrt(dx * dx + dy * dy) || 1;
  const desiredVx = dx / mag * desiredSpeed;
  const desiredVy = dy / mag * desiredSpeed;
  const blend = clamp(agility * dt, 0, 1);
  creature.vx += (desiredVx - creature.vx) * blend;
  creature.vy += (desiredVy - creature.vy) * blend;
}

function wander(creature, cfg, dt) {
  creature.vx += rand(-1, 1) * cfg.speed * 0.9 * dt;
  creature.vy += rand(-1, 1) * cfg.speed * 0.9 * dt;
  limitSpeed(creature, cfg.speed * rand(0.72, 1.08));
}

function limitSpeed(creature, maxSpeed) {
  const mag = Math.sqrt(creature.vx * creature.vx + creature.vy * creature.vy) || 1;
  if (mag > maxSpeed) {
    creature.vx = creature.vx / mag * maxSpeed;
    creature.vy = creature.vy / mag * maxSpeed;
  }
}

function updateCreatureBase(creature, cfg, state, dt) {
  creature.age += dt;
  creature.stateTime += dt;
  creature.pulse += dt * 6;
  creature.cooldown = Math.max(0, creature.cooldown - dt);
  creature.energy = clamp(creature.energy - cfg.energyDrain * dt, 0, 100);

  creature.x = wrap(creature.x + creature.vx * dt, state.width);
  creature.y = wrap(creature.y + creature.vy * dt, state.height);

  creature.history.push({ x: creature.x, y: creature.y });
  if (creature.history.length > TRACK_HISTORY_LIMIT) creature.history.shift();
}

function setState(creature, state, mood = creature.mood) {
  if (creature.state !== state) {
    creature.state = state;
    creature.stateTime = 0;
  }
  creature.mood = mood;
}

function updatePrey(prey, state, params, dt, births) {
  const cfg = SPECIES_CONFIG[prey.species];
  const threat = nearestPredator(state, prey, PREY_DETECT_RADIUS);
  const mate = findMate(prey, state.prey, state);
  const herdMates = nearbySameSpeciesCount(prey, state.prey, state, MATE_RADIUS * 1.4);

  if (prey.state === 'reproduce') {
    prey.vx *= 0.86;
    prey.vy *= 0.86;
    if (prey.stateTime >= REPRODUCE_SECONDS) setState(prey, 'wander', 'calm');
  } else if (state.prey.length + births.length < MAX_PREY && prey.cooldown <= 0 && prey.energy >= cfg.restStartEnergy && herdMates > 0 && Math.random() < params.birthRate * dt * 9) {
    prey.energy -= cfg.birthCost;
    prey.cooldown = rand(cfg.reproduceCooldown[0], cfg.reproduceCooldown[1]);
    prey.offspring++;
    births.push(makeCreature(prey.species, 'prey', wrap(prey.x + rand(-14, 14), state.width), wrap(prey.y + rand(-14, 14), state.height)));
    setState(prey, 'reproduce', 'joy');
  } else if (threat) {
    const dx = wrappedDelta(threat.x, prey.x, state.width);
    const dy = wrappedDelta(threat.y, prey.y, state.height);
    steer(prey, dx, dy, cfg.fleeSpeed, dt, 7);
    setState(prey, 'flee', 'fear');
  } else if (mate && state.prey.length + births.length < MAX_PREY && Math.random() < params.birthRate * dt * 7) {
    prey.energy -= cfg.birthCost;
    mate.energy -= cfg.birthCost * 0.5;
    prey.cooldown = rand(cfg.reproduceCooldown[0], cfg.reproduceCooldown[1]);
    mate.cooldown = rand(cfg.reproduceCooldown[0], cfg.reproduceCooldown[1]);
    prey.offspring++;
    mate.offspring++;
    births.push(makeCreature(prey.species, 'prey', wrap(prey.x + rand(-14, 14), state.width), wrap(prey.y + rand(-14, 14), state.height)));
    setState(prey, 'reproduce', 'joy');
    setState(mate, 'reproduce', 'joy');
  } else if (prey.state === 'rest') {
    prey.vx *= 0.88;
    prey.vy *= 0.88;
    prey.energy = clamp(prey.energy + 5 * dt, 0, 100);
    if (prey.energy >= cfg.restStopEnergy) setState(prey, 'wander', 'calm');
    else setState(prey, 'rest', 'tired');
  } else if (prey.energy <= cfg.restStartEnergy) {
    prey.vx *= 0.88;
    prey.vy *= 0.88;
    prey.energy = clamp(prey.energy + 5 * dt, 0, 100);
    setState(prey, 'rest', 'tired');
  } else {
    wander(prey, cfg, dt);
    setState(prey, 'wander', 'calm');
  }

  if (prey.state === 'flee' && prey.stateTime > PREY_FLEE_SECONDS && !threat) setState(prey, 'wander', 'calm');
  updateCreatureBase(prey, cfg, state, dt);
}

function updatePredator(predator, state, params, dt, eatenPrey, births) {
  const cfg = SPECIES_CONFIG[predator.species];
  const target = nearestPrey(state, predator, PRED_DETECT_RADIUS, eatenPrey);
  const mate = findMate(predator, state.predators, state);

  if (predator.state === 'eat') {
    predator.vx *= 0.8;
    predator.vy *= 0.8;
    if (predator.stateTime >= EAT_SECONDS) setState(predator, 'wander', 'calm');
  } else if (target && predator.energy < 98) {
    const dx = wrappedDelta(predator.x, target.prey.x, state.width);
    const dy = wrappedDelta(predator.y, target.prey.y, state.height);
    steer(predator, dx, dy, cfg.huntSpeed, dt, 5.5);
    setState(predator, 'hunt', 'focused');

    if (target.distSq < EAT_RADIUS * EAT_RADIUS && Math.random() < clamp(params.predationRate * 26 * dt, 0.08, 0.82)) {
      eatenPrey[target.index] = true;
      predator.energy = clamp(predator.energy + cfg.mealEnergy, 0, 100);
      predator.meals++;
      setState(predator, 'eat', 'sated');
    }
  } else if (mate && state.predators.length + births.length < MAX_PREDATORS && predator.meals > 0 && Math.random() < params.conversionEfficiency * dt * 0.65) {
    predator.energy -= cfg.birthCost;
    mate.energy -= cfg.birthCost * 0.45;
    predator.cooldown = rand(cfg.reproduceCooldown[0], cfg.reproduceCooldown[1]);
    mate.cooldown = rand(cfg.reproduceCooldown[0], cfg.reproduceCooldown[1]);
    predator.offspring++;
    mate.offspring++;
    births.push(makeCreature(predator.species, 'predator', wrap(predator.x + rand(-18, 18), state.width), wrap(predator.y + rand(-18, 18), state.height)));
    setState(predator, 'reproduce', 'joy');
    setState(mate, 'reproduce', 'joy');
  } else {
    wander(predator, cfg, dt);
    setState(predator, predator.energy < cfg.huntEnergy ? 'hunt' : 'wander', predator.energy < cfg.huntEnergy ? 'hungry' : 'calm');
  }

  updateCreatureBase(predator, cfg, state, dt);
}

function rememberDeath(state, creature, reason) {
  creature.deathReason = reason;
  creature.state = 'dead';
  state.dead.push({
    id: creature.id,
    role: creature.role,
    species: creature.species,
    age: creature.age,
    meals: creature.meals,
    offspring: creature.offspring,
    deathReason: reason,
    t: state.t,
  });
  if (state.dead.length > 40) state.dead.shift();
  if (state.selectedId === creature.id) state.selectedSnapshot = state.dead[state.dead.length - 1];
}

function updateAgents(state, params, dt = 1 / 8) {
  state.t += dt;
  buildPreyGrid(state);
  const eatenPrey = state.eatenPrey || [];
  eatenPrey.length = state.prey.length;
  eatenPrey.fill(false);
  state.eatenPrey = eatenPrey;

  const newPrey = state.newPrey || [];
  const newPredators = state.newPredators || [];
  newPrey.length = 0;
  newPredators.length = 0;
  state.newPrey = newPrey;
  state.newPredators = newPredators;

  for (const prey of state.prey) updatePrey(prey, state, params, dt, newPrey);
  buildPreyGrid(state);
  for (const predator of state.predators) updatePredator(predator, state, params, dt, eatenPrey, newPredators);

  let writePrey = 0;
  for (let i = 0; i < state.prey.length; i++) {
    const prey = state.prey[i];
    if (eatenPrey[i]) {
      rememberDeath(state, prey, 'eaten');
    } else if (prey.age > prey.maxAge) {
      rememberDeath(state, prey, 'old age');
    } else if (prey.energy <= 0) {
      rememberDeath(state, prey, 'exhaustion');
    } else {
      state.prey[writePrey++] = prey;
    }
  }
  state.prey.length = writePrey;

  let writePred = 0;
  for (let i = 0; i < state.predators.length; i++) {
    const pred = state.predators[i];
    if (pred.age > pred.maxAge) {
      rememberDeath(state, pred, 'old age');
    } else if (pred.energy <= 0) {
      rememberDeath(state, pred, 'hunger');
    } else {
      state.predators[writePred++] = pred;
    }
  }
  state.predators.length = writePred;

  for (const p of newPrey) if (state.prey.length < MAX_PREY) state.prey.push(p);
  for (const p of newPredators) if (state.predators.length < MAX_PREDATORS) state.predators.push(p);

  if (state.selectedId && !findCreatureById(state, state.selectedId) && !state.selectedSnapshot) {
    state.selectedId = null;
  }

  return state;
}

function findCreatureById(state, id) {
  return state.prey.find(p => p.id === id) || state.predators.find(p => p.id === id) || null;
}

function findCreatureAt(state, x, y, radius = 14) {
  const radiusSq = radius * radius;
  let best = null;
  let bestDistSq = radiusSq;
  const groups = [state.predators, state.prey];

  for (const group of groups) {
    for (const creature of group) {
      const d2 = wrappedDistSq({ x, y }, creature, state.width, state.height);
      if (d2 < bestDistSq) {
        best = creature;
        bestDistSq = d2;
      }
    }
  }

  return best;
}
