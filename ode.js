// Pure Lotka-Volterra ODE solver (Runge-Kutta 4). No side effects.

function lotkaVolterra(x, y, params) {
  const dxdt = params.birthRate * x - params.predationRate * x * y;
  const dydt = params.predationRate * params.conversionEfficiency * x * y - params.predatorDeathRate * y;
  return { dxdt, dydt };
}

function rk4Step(x, y, params, dt) {
  const k1 = lotkaVolterra(x, y, params);
  const k2 = lotkaVolterra(x + 0.5 * dt * k1.dxdt, y + 0.5 * dt * k1.dydt, params);
  const k3 = lotkaVolterra(x + 0.5 * dt * k2.dxdt, y + 0.5 * dt * k2.dydt, params);
  const k4 = lotkaVolterra(x + dt * k3.dxdt, y + dt * k3.dydt, params);

  return {
    x: x + (dt / 6) * (k1.dxdt + 2 * k2.dxdt + 2 * k3.dxdt + k4.dxdt),
    y: y + (dt / 6) * (k1.dydt + 2 * k2.dydt + 2 * k3.dydt + k4.dydt),
  };
}

// Returns arrays of {t, prey, predators} for plotting the ideal ODE curve.
function solveODE(params, steps, dt = 1) {
  const points = [];
  let x = params.initialPrey;
  let y = params.initialPredators;

  for (let i = 0; i <= steps; i++) {
    points.push({ t: i * dt, prey: Math.max(0, x), predators: Math.max(0, y) });
    const next = rk4Step(x, y, params, dt);
    x = Math.max(0, next.x);
    y = Math.max(0, next.y);
  }

  return points;
}

// Advance ODE one step from a given state — used to keep ODE in sync with agent sim.
function odeStep(x, y, params, dt = 1) {
  const next = rk4Step(x, y, params, dt);
  return { x: Math.max(0, next.x), y: Math.max(0, next.y) };
}
