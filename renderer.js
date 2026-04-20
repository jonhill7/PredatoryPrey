// Canvas drawing for the creature simulation.

const PREY_COLOR = '#4caf93';
const PRED_COLOR = '#e05c5c';
const MOUSE_COLOR = '#8bd4bd';
const DEER_COLOR = '#c6c08a';
const LYNX_COLOR = '#f08f78';
const WOLF_COLOR = '#d67f93';

function drawFrame(ctx, width, height, state, selected = null, now = performance.now()) {
  ctx.clearRect(0, 0, width, height);

  ctx.fillStyle = '#172617';
  ctx.fillRect(0, 0, width, height);
  drawTerrain(ctx, width, height);

  if (selected?.history) drawTrail(ctx, selected.history);
  drawPrey(ctx, state.prey, now);
  drawPredators(ctx, state.predators, now);
  if (selected) drawSelection(ctx, selected, now);
}

function drawTerrain(ctx, width, height) {
  ctx.fillStyle = 'rgba(255,255,255,.025)';
  for (let x = 24; x < width; x += 72) {
    for (let y = 18; y < height; y += 68) {
      ctx.fillRect(x, y, 1, 1);
    }
  }
}

function drawPrey(ctx, prey, now) {
  for (const p of prey) {
    const angle = Math.atan2(p.vy, p.vx);
    const bob = Math.sin(now / 140 + p.pulse) * stateBob(p);
    const scale = stateScale(p, now);
    ctx.save();
    ctx.translate(p.x, p.y + bob);
    ctx.rotate(angle * 0.12);
    ctx.scale(scale, scale);

    if (p.species === 'mouse') drawMouse(ctx, p);
    else if (p.species === 'deer') drawDeer(ctx, p);
    else drawRabbit(ctx, p);

    drawMood(ctx, p, now);
    ctx.restore();
  }
}

function drawPredators(ctx, predators, now) {
  for (const p of predators) {
    const angle = Math.atan2(p.vy, p.vx);
    const bob = Math.sin(now / 170 + p.pulse) * stateBob(p);
    const scale = stateScale(p, now);
    ctx.save();
    ctx.translate(p.x, p.y + bob);
    ctx.rotate(angle);
    ctx.scale(scale, scale);

    if (p.species === 'lynx') drawLynx(ctx, p);
    else if (p.species === 'wolf') drawWolf(ctx, p);
    else drawFox(ctx, p);

    drawMood(ctx, p, now);
    ctx.restore();
  }
}

function stateBob(creature) {
  if (creature.state === 'flee' || creature.state === 'hunt') return 2.2;
  if (creature.state === 'eat' || creature.state === 'reproduce') return .7;
  if (creature.state === 'rest') return .25;
  return 1.1;
}

function stateScale(creature, now) {
  if (creature.state === 'eat') return 1 + Math.sin(now / 90) * .09;
  if (creature.state === 'reproduce') return 1 + Math.sin(now / 110) * .13;
  if (creature.mood === 'fear') return 1 + Math.sin(now / 45) * .05;
  if (creature.mood === 'tired' || creature.mood === 'hungry') return .92;
  return 1;
}

function creatureColor(creature) {
  if (creature.species === 'mouse') return MOUSE_COLOR;
  if (creature.species === 'deer') return DEER_COLOR;
  if (creature.species === 'lynx') return LYNX_COLOR;
  if (creature.species === 'wolf') return WOLF_COLOR;
  return creature.role === 'prey' ? PREY_COLOR : PRED_COLOR;
}

function drawRabbit(ctx, p) {
  ctx.fillStyle = PREY_COLOR;
  ctx.beginPath();
  ctx.ellipse(0, 0, 7, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-2.5, -6, 1.4, 4, -0.25, 0, Math.PI * 2);
  ctx.ellipse(2.5, -6, 1.4, 4, 0.25, 0, Math.PI * 2);
  ctx.fill();
}

function drawMouse(ctx, p) {
  ctx.fillStyle = MOUSE_COLOR;
  ctx.beginPath();
  ctx.ellipse(0, 0, 5.5, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = MOUSE_COLOR;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-5, 1);
  ctx.quadraticCurveTo(-9, 5, -13, 2);
  ctx.stroke();
}

function drawDeer(ctx, p) {
  ctx.fillStyle = DEER_COLOR;
  ctx.fillRect(-6, -4, 11, 8);
  ctx.fillRect(3, -7, 4, 4);
  ctx.strokeStyle = DEER_COLOR;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(5, -7);
  ctx.lineTo(8, -11);
  ctx.moveTo(5, -7);
  ctx.lineTo(2, -11);
  ctx.stroke();
}

function drawFox(ctx, p) {
  drawTriangleBody(ctx, PRED_COLOR);
  ctx.fillStyle = '#f18a72';
  ctx.beginPath();
  ctx.moveTo(-4, -3);
  ctx.lineTo(-10, -7);
  ctx.lineTo(-7, 0);
  ctx.closePath();
  ctx.fill();
}

function drawLynx(ctx, p) {
  ctx.fillStyle = LYNX_COLOR;
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 2 / 5;
    const x = 7 * Math.cos(a);
    const y = 7 * Math.sin(a);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(3, -7, 2, 3);
  ctx.fillRect(3, 4, 2, 3);
}

function drawWolf(ctx, p) {
  drawTriangleBody(ctx, WOLF_COLOR, 8);
  ctx.strokeStyle = '#f0a0ad';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-3, 0);
  ctx.lineTo(-8, -6);
  ctx.moveTo(-3, 0);
  ctx.lineTo(-8, 6);
  ctx.stroke();
}

function drawTriangleBody(ctx, color, r = 7) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(r, 0);
  ctx.lineTo(-r * .75, r * .65);
  ctx.lineTo(-r * .75, -r * .65);
  ctx.closePath();
  ctx.fill();
}

function drawMood(ctx, creature, now) {
  if (creature.mood === 'calm') return;
  ctx.save();
  ctx.rotate(-Math.atan2(creature.vy, creature.vx));
  ctx.font = '12px system-ui';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let text = '';
  if (creature.mood === 'fear') text = '!';
  else if (creature.mood === 'joy') text = '+';
  else if (creature.mood === 'sated') text = '*';
  else if (creature.mood === 'hungry') text = '?';
  else if (creature.mood === 'tired') text = '...';
  else if (creature.mood === 'focused') text = '>';

  ctx.fillStyle = creature.mood === 'fear' ? '#ffd166' : '#f4f4f4';
  ctx.globalAlpha = .75 + Math.sin(now / 90) * .2;
  ctx.fillText(text, 0, -18);
  ctx.restore();
}

function drawTrail(ctx, history) {
  if (history.length < 2) return;
  ctx.strokeStyle = 'rgba(255,255,255,.32)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = Math.max(0, history.length - 70); i < history.length; i++) {
    const p = history[i];
    if (i === Math.max(0, history.length - 70)) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
  ctx.stroke();
}

function drawSelection(ctx, creature, now) {
  const radius = creature.role === 'prey' ? 16 : 19;
  ctx.save();
  ctx.translate(creature.x, creature.y);
  ctx.strokeStyle = creatureColor(creature);
  ctx.lineWidth = 2;
  ctx.globalAlpha = .75 + Math.sin(now / 160) * .2;
  ctx.beginPath();
  ctx.arc(0, 0, radius + Math.sin(now / 130) * 2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(10,10,10,.72)';
  ctx.fillRect(-34, -36, 68, 17);
  ctx.fillStyle = '#f0f0f0';
  ctx.font = '10px system-ui';
  ctx.textAlign = 'center';
  ctx.fillText(`#${creature.id} ${creature.state}`, 0, -24);
  ctx.restore();
}
