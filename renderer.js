// Pure canvas drawing. Takes explicit arguments — no DOM queries, no global state.

const PREY_COLOR = '#4caf93';
const PRED_COLOR = '#e05c5c';
const PREY_RADIUS = 4;
const PRED_RADIUS = 6;
const MOUSE_COLOR = '#8bd4bd';
const DEER_COLOR = '#c6c08a';
const LYNX_COLOR = '#f08f78';
const WOLF_COLOR = '#d67f93';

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
  for (const p of prey) {
    if (p.species === 'mouse') {
      drawDiamond(ctx, p.x, p.y, PREY_RADIUS, MOUSE_COLOR);
    } else if (p.species === 'deer') {
      drawDeerIcon(ctx, p.x, p.y);
    } else {
      drawRabbitIcon(ctx, p.x, p.y);
    }
  }
}

function drawPredators(ctx, predators) {
  for (const p of predators) {
    const angle = Math.atan2(p.vy, p.vx);
    if (p.species === 'lynx') {
      drawPentagon(ctx, p.x, p.y, PRED_RADIUS, angle, LYNX_COLOR);
    } else if (p.species === 'wolf') {
      drawWolfIcon(ctx, p.x, p.y, angle);
    } else {
      drawTriangle(ctx, p.x, p.y, PRED_RADIUS, angle, PRED_COLOR);
    }
  }
}

function drawRabbitIcon(ctx, x, y) {
  ctx.fillStyle = PREY_COLOR;
  ctx.beginPath();
  ctx.ellipse(x, y, PREY_RADIUS + 1, PREY_RADIUS, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(x - 2, y - 5, 1.2, 3, -0.35, 0, Math.PI * 2);
  ctx.ellipse(x + 2, y - 5, 1.2, 3, 0.35, 0, Math.PI * 2);
  ctx.fill();
}

function drawDeerIcon(ctx, x, y) {
  ctx.fillStyle = DEER_COLOR;
  ctx.fillRect(x - 4, y - 3, 8, 6);
  ctx.fillRect(x + 3, y - 6, 3, 3);
  ctx.strokeStyle = DEER_COLOR;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + 5, y - 6);
  ctx.lineTo(x + 7, y - 9);
  ctx.moveTo(x + 5, y - 6);
  ctx.lineTo(x + 3, y - 9);
  ctx.stroke();
}

function drawWolfIcon(ctx, x, y, angle) {
  drawTriangle(ctx, x, y, PRED_RADIUS + 1, angle, WOLF_COLOR);
  ctx.strokeStyle = '#f0a0ad';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - Math.cos(angle) * 2, y - Math.sin(angle) * 2);
  ctx.lineTo(x - Math.cos(angle + 1.9) * 5, y - Math.sin(angle + 1.9) * 5);
  ctx.moveTo(x - Math.cos(angle) * 2, y - Math.sin(angle) * 2);
  ctx.lineTo(x - Math.cos(angle - 1.9) * 5, y - Math.sin(angle - 1.9) * 5);
  ctx.stroke();
}

function drawTriangle(ctx, x, y, r, angle, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x + r * Math.cos(angle), y + r * Math.sin(angle));
  ctx.lineTo(x + r * Math.cos(angle + 2.4), y + r * Math.sin(angle + 2.4));
  ctx.lineTo(x + r * Math.cos(angle - 2.4), y + r * Math.sin(angle - 2.4));
  ctx.closePath();
  ctx.fill();
}

function drawDiamond(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r, y);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r, y);
  ctx.closePath();
  ctx.fill();
}

function drawPentagon(ctx, x, y, r, angle, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = angle + i * Math.PI * 2 / 5;
    const px = x + r * Math.cos(a);
    const py = y + r * Math.sin(a);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}
