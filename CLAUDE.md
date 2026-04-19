# Predator-Prey Simulator

A Lotka-Volterra predator-prey simulation for teaching math to middle school students. Students adjust population parameters and watch the ecosystem evolve, with individual animals moving on a canvas and a dual-axis population chart updating in real time.

## Educational purpose

The primary use cases are:
- **Cyclic patterns** — students observe that predator and prey populations oscillate and learn to describe that cycle (period, amplitude, phase offset)
- **Dual-axis graphs** — students read a chart with two Y-axes and learn to track two related quantities over time
- **Basic differential equations** — students see that a population's *rate of change* depends on current population sizes, as an intuitive introduction to the concept before any formal notation

Students adjust sliders (birth rate, predation rate, death rate, starting populations) and predict what will happen before running the simulation.

Future educational uses are TBD.

## Running the project

No build step. Push to git and Vercel serves it. To test locally, open `index.html` directly in a browser or use any static file server (e.g. `npx live-server`).

## Tech stack

Plain HTML/CSS/JS — no framework, no bundler, no npm. Chart.js loaded via CDN for the population graph.

## Architecture

| File | Responsibility |
|---|---|
| `index.html` | DOM structure |
| `style.css` | All styles |
| `simulation.js` | Agent-based animal update step (movement, hunting, reproduction) — no DOM, no rendering |
| `ode.js` | Pure Lotka-Volterra ODE solver — produces the smooth ideal curve for chart overlay |
| `renderer.js` | Canvas drawing (animals, terrain) — no DOM queries, takes explicit arguments |
| `chart-manager.js` | Chart.js wrapper for the dual-axis population chart |
| `app.js` | Wires everything together: event listeners, animation loop, state |

## Simulation approach

The canvas uses an **agent-based simulation** — individual animals move, hunt, and reproduce — not a pure ODE. This means the population counts are real emergent numbers, not a formula output. The chart shows both:
- A faint smooth curve computed from the Lotka-Volterra ODE (the "ideal" prediction)
- The actual agent counts plotted on top

Students can watch how closely the real sim tracks the equations, and discuss why they diverge (discrete populations, randomness, edge effects). This is the core educational tension of the tool.

## UI details

**Formula display** — the Lotka-Volterra equations are shown in the bottom panel. Variable names and terms are color-coded: prey quantities in one color, predator quantities in another, rate constants in a neutral color. The same colors apply to the matching graph lines and slider labels, so the visual vocabulary is consistent across the whole page. Hovering a term also shows a tooltip explanation and highlights the corresponding slider.

**Simulation controls** — Start/Pause, Reset (returns to t=0 with sliders unchanged), and an Accelerate toggle that triples simulation speed.

**Chart** — dual Y-axes (prey left, predators right). Each population has two datasets: a solid line for the live agent count and a lighter dashed line for the ODE ideal — same hue, so students read them as "real vs. predicted" without needing a separate legend explanation.

## Key conventions

- **renderer.js is pure**: drawing functions take explicit arguments, never touch the DOM or global state.
- **simulation.js is pure**: no rendering or DOM side effects. Exports `createInitialState` and `updateAgents`.
- **ode.js is pure**: takes parameters and current state, returns next state. No side effects.
- **app.js owns state**: `simState` is the single source of truth; all other modules read from it.
- The layout uses draggable dividers (a vertical one splitting the simulation canvas from the chart, a horizontal one separating the top panels from the bottom controls). Implemented in `app.js` via a `makeDraggable` helper — no library needed.
