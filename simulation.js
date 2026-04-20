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
const PREY_SLOW_REACTION_CHANCE = 0.14;

const SPECIES_CONFIG = {
  rabbit: {
    label: 'Meadow rabbit',
    role: 'prey',
    speed: 30,
    fleeSpeed: 59,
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
    speed: 34,
    fleeSpeed: 66,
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
    speed: 26,
    fleeSpeed: 54,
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
    huntSpeed: 78,
    maxAge: [31, 53],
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
    huntSpeed: 84,
    maxAge: [34, 57],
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
    huntSpeed: 90,
    maxAge: [38, 64],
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
    stats: {
      preyBirths: 0,
      preyDeathsToPredation: 0,
      predatorBirths: 0,
      predatorDeaths: 0,
      preyTime: 0,
      predatorTime: 0,
      predationTime: 0,
    },
    selectedId: null,
    selectedSnapshot: null,
    t: 0,
    width,
    height,
    preyGrid: null,
  };
}

function ensureStats(state) {
  if (!state.stats) {
    state.stats = {
      preyBirths: 0,
      preyDeathsToPredation: 0,
      predatorBirths: 0,
      predatorDeaths: 0,
      preyTime: 0,
      predatorTime: 0,
      predationTime: 0,
    };
  }
  return state.stats;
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

function slowPreyReactionChance(prey, state) {
  const nearbyPrey = nearbySameSpeciesCount(prey, state.prey, state, 70);
  return clamp(PREY_SLOW_REACTION_CHANCE + nearbyPrey * 0.08, PREY_SLOW_REACTION_CHANCE, 0.54);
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

function predatorCompetitionFactor(predator, state) {
  return clamp(1.18 - Math.max(0, state.predators.length - 1) * 0.025, 0.46, 1.18);
}

function predatorOpportunityFactor(state) {
  const preyPerPredator = state.prey.length / Math.max(1, state.predators.length);
  const abundance = state.prey.length / 180;
  const imbalance = preyPerPredator / 18;
  return clamp(0.62 + abundance * 0.45 + imbalance * 0.65, 0.55, 2.25);
}

function predatorAggressionFactor(predator, state) {
  return clamp(predatorCompetitionFactor(predator, state) * predatorOpportunityFactor(state), 0.45, 2.35);
}

function predatorHuntRange(predator, state) {
  return PRED_DETECT_RADIUS * predatorAggressionFactor(predator, state);
}

function predatorHuntThreshold(predator, cfg, state) {
  const preyAvailability = clamp(state.prey.length / 160, 0, 1);
  const abundantPreyThreshold = cfg.huntEnergy + (96 - cfg.huntEnergy) * preyAvailability;
  return clamp(abundantPreyThreshold * predatorAggressionFactor(predator, state), cfg.huntEnergy * 0.45, 98);
}

function predatorCatchChance(predator, state, params, dt) {
  return clamp(params.predationRate * 26 * predatorAggressionFactor(predator, state) * dt, 0.01, 0.92);
}

function predatorReproductionChance(predator, cfg, params, dt) {
  const surplus = clamp((predator.energy - cfg.birthEnergy) / Math.max(1, 100 - cfg.birthEnergy), 0, 1);
  const mealBonus = clamp(predator.meals / 4, 0.25, 1);
  return params.conversionEfficiency * dt * (0.55 + 3.2 * surplus * surplus) * mealBonus;
}

function predatorOffspringCount(predator, cfg) {
  const surplus = clamp((predator.energy - cfg.birthEnergy) / Math.max(1, 100 - cfg.birthEnergy), 0, 1);
  let count = 1;
  if (predator.meals >= 2 && Math.random() < surplus * 0.75) count++;
  if (predator.meals >= 4 && Math.random() < surplus * 0.45) count++;
  return count;
}

function predatorBirthCost(cfg, offspringCount) {
  return cfg.birthCost * (0.75 + 0.35 * (offspringCount - 1));
}

function predatorReproductionCooldown(predator, cfg) {
  const surplus = clamp((predator.energy - cfg.birthEnergy) / Math.max(1, 100 - cfg.birthEnergy), 0, 1);
  return rand(cfg.reproduceCooldown[0], cfg.reproduceCooldown[1]) * (1 - 0.78 * surplus);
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

  if (prey.state === 'reproduce') {
    prey.vx *= 0.86;
    prey.vy *= 0.86;
    if (prey.stateTime >= REPRODUCE_SECONDS) setState(prey, 'wander', 'calm');
  } else if (state.prey.length + births.length < MAX_PREY && prey.cooldown <= 0 && prey.energy >= cfg.restStartEnergy && Math.random() < params.birthRate * dt * 9) {
    prey.energy -= cfg.birthCost;
    prey.cooldown = rand(cfg.reproduceCooldown[0], cfg.reproduceCooldown[1]);
    prey.offspring++;
    births.push(makeCreature(prey.species, 'prey', wrap(prey.x + rand(-14, 14), state.width), wrap(prey.y + rand(-14, 14), state.height)));
    setState(prey, 'reproduce', 'joy');
  } else if (threat) {
    const dx = wrappedDelta(threat.x, prey.x, state.width);
    const dy = wrappedDelta(threat.y, prey.y, state.height);
    const reactionSpeed = Math.random() < slowPreyReactionChance(prey, state) ? cfg.fleeSpeed * 0.38 : cfg.fleeSpeed;
    const reactionAgility = reactionSpeed < cfg.fleeSpeed ? 2.8 : 7;
    steer(prey, dx, dy, reactionSpeed, dt, reactionAgility);
    setState(prey, 'flee', 'fear');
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
  const huntRange = predatorHuntRange(predator, state);
  const huntThreshold = predatorHuntThreshold(predator, cfg, state);
  const aggression = predatorAggressionFactor(predator, state);
  const target = nearestPrey(state, predator, huntRange, eatenPrey);

  if (predator.state === 'eat') {
    predator.vx *= 0.8;
    predator.vy *= 0.8;
    if (predator.stateTime >= EAT_SECONDS) setState(predator, 'wander', 'calm');
  } else if (state.predators.length + births.length < MAX_PREDATORS && predator.cooldown <= 0 && predator.energy >= cfg.birthEnergy && predator.meals > 0 && Math.random() < predatorReproductionChance(predator, cfg, params, dt)) {
    const offspringCount = Math.min(predatorOffspringCount(predator, cfg), MAX_PREDATORS - state.predators.length - births.length);
    predator.energy -= predatorBirthCost(cfg, offspringCount);
    predator.cooldown = predatorReproductionCooldown(predator, cfg);
    predator.offspring += offspringCount;
    for (let i = 0; i < offspringCount; i++) {
      births.push(makeCreature(predator.species, 'predator', wrap(predator.x + rand(-18, 18), state.width), wrap(predator.y + rand(-18, 18), state.height)));
    }
    setState(predator, 'reproduce', 'joy');
  } else if (target && predator.energy < huntThreshold) {
    const dx = wrappedDelta(predator.x, target.prey.x, state.width);
    const dy = wrappedDelta(predator.y, target.prey.y, state.height);
    steer(predator, dx, dy, cfg.huntSpeed * clamp(0.85 + aggression * 0.15, 0.9, 1.15), dt, 4.8 + aggression);
    setState(predator, 'hunt', 'focused');

    if (target.distSq < EAT_RADIUS * EAT_RADIUS) {
      eatenPrey[target.index] = true;
      predator.energy = clamp(predator.energy + cfg.mealEnergy, 0, 100);
      predator.meals++;
      setState(predator, 'eat', 'sated');
    }
  } else {
    wander(predator, cfg, dt);
    setState(predator, predator.energy < huntThreshold ? 'hunt' : 'wander', predator.energy < huntThreshold ? 'hungry' : 'calm');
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
  const stats = ensureStats(state);
  const preyCount = state.prey.length;
  const predatorCount = state.predators.length;
  stats.preyTime += preyCount * dt;
  stats.predatorTime += predatorCount * dt;
  stats.predationTime += preyCount * predatorCount * dt;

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
  stats.preyBirths += newPrey.length;
  stats.predatorBirths += newPredators.length;

  let writePrey = 0;
  for (let i = 0; i < state.prey.length; i++) {
    const prey = state.prey[i];
    if (eatenPrey[i]) {
      stats.preyDeathsToPredation++;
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
      stats.predatorDeaths++;
      rememberDeath(state, pred, 'old age');
    } else if (pred.energy <= 0) {
      stats.predatorDeaths++;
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
