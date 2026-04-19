// Pure canvas drawing. Takes explicit arguments — no DOM queries, no global state.

const PREY_COLOR = '#4caf93';
const PRED_COLOR = '#e05c5c';
const PREY_RADIUS = 4;
const PRED_RADIUS = 6;

function drawFrame(ctx, width, height, state) {
  // Background
  ctx.clearRect(0, 0, width, height);

  // Subtle grass texture
  ctx.fillStyle = '#1a2a1a';
  ctx.fillRect(0, 0, width, height);

  drawPrey(ctx, state.prey);
  drawPredators(ctx, state.predators);
}

function drawPrey(ctx, prey) {
  ctx.fillStyle = PREY_COLOR;
  for (const p of prey) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, PREY_RADIUS, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPredators(ctx, predators) {
  ctx.fillStyle = PRED_COLOR;
  for (const p of predators) {
    // Draw predators as slightly larger triangles for visual distinction
    ctx.beginPath();
    const r = PRED_RADIUS;
    const angle = Math.atan2(p.vy, p.vx);
    ctx.moveTo(p.x + r * Math.cos(angle), p.y + r * Math.sin(angle));
    ctx.lineTo(p.x + r * Math.cos(angle + 2.4), p.y + r * Math.sin(angle + 2.4));
    ctx.lineTo(p.x + r * Math.cos(angle - 2.4), p.y + r * Math.sin(angle - 2.4));
    ctx.closePath();
    ctx.fill();
  }
}
