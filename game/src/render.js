// Drawing CRASHYARD: the sky, the yard, every body, the particles and the
// little extras (wind streaks, the star, the flag, the drag line) that make a
// still frame read as a game. It never changes the world, it only shows it.
import { cornersOf } from './physics.js';
import { YARD_W, YARD_H, FLOOR_Y, GAP_LEFT, GAP_RIGHT, FLAG_X } from './world.js';

// Clouds drift on their own clock, seeded once so a screenshot replays them.
const CLOUDS = [
  { x: 120, y: 90, s: 1.1, v: 6 },
  { x: 480, y: 60, s: 0.8, v: 9 },
  { x: 820, y: 120, s: 1.3, v: 5 },
  { x: 1080, y: 70, s: 0.9, v: 8 },
];

/** Paint one frame of `world` onto `ctx`. `ui` carries the hover/drag hints. */
export function drawWorld(ctx, world, ui) {
  ctx.save();
  if (world.shake > 0) {
    // A deterministic wobble from the clock, never Math.random: a staged
    // screenshot must render the same frame every time for one seed.
    ctx.translate(
      Math.sin(world.time * 127.1) * world.shake,
      Math.sin(world.time * 311.7) * world.shake,
    );
  }
  drawSky(ctx, world);
  drawGround(ctx, world);
  if (world.challenge === 'star') drawStar(ctx, world);
  if (world.challenge === 'bridge') drawFlag(ctx, world);
  for (const rod of world.rods) drawRod(ctx, rod);
  for (const body of world.bodies) drawBody(ctx, body);
  drawParticles(ctx, world);
  if (ui.hover && ui.tool !== 'grab' && ui.tool !== 'erase' && ui.tool !== 'pin') drawGhost(ctx, ui);
  if (ui.dragLine) drawDragLine(ctx, ui.dragLine);
  if (world.wind !== 0) drawWind(ctx, world);
  ctx.restore();
}

function drawSky(ctx, world) {
  const sky = ctx.createLinearGradient(0, 0, 0, YARD_H);
  sky.addColorStop(0, '#7ec8f7');
  sky.addColorStop(0.55, '#bfe6fb');
  sky.addColorStop(1, '#eef9ff');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, YARD_W, YARD_H);
  // Sun with a soft halo.
  ctx.fillStyle = '#ffd93d';
  ctx.beginPath();
  ctx.arc(1120, 90, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 217, 61, 0.25)';
  ctx.beginPath();
  ctx.arc(1120, 90, 62, 0, Math.PI * 2);
  ctx.fill();
  // Clouds.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
  for (const cloud of CLOUDS) {
    const cx = ((cloud.x + world.time * cloud.v) % (YARD_W + 240)) - 120;
    ctx.beginPath();
    ctx.ellipse(cx, cloud.y, 56 * cloud.s, 20 * cloud.s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 34 * cloud.s, cloud.y + 6, 38 * cloud.s, 16 * cloud.s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - 36 * cloud.s, cloud.y + 8, 32 * cloud.s, 14 * cloud.s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Distant hills.
  ctx.fillStyle = '#8fc97e';
  ctx.beginPath();
  ctx.moveTo(0, FLOOR_Y);
  ctx.quadraticCurveTo(220, FLOOR_Y - 90, 480, FLOOR_Y);
  ctx.quadraticCurveTo(760, FLOOR_Y - 70, 1020, FLOOR_Y);
  ctx.quadraticCurveTo(1180, FLOOR_Y - 40, YARD_W, FLOOR_Y);
  ctx.lineTo(YARD_W, FLOOR_Y + 4);
  ctx.lineTo(0, FLOOR_Y + 4);
  ctx.closePath();
  ctx.fill();
}

function drawGround(ctx, world) {
  ctx.fillStyle = '#6aa84f';
  if (world.gap) {
    // Two grassy banks with a dark canyon between them.
    ctx.fillRect(0, FLOOR_Y, GAP_LEFT, YARD_H - FLOOR_Y);
    ctx.fillRect(GAP_RIGHT, FLOOR_Y, YARD_W - GAP_RIGHT, YARD_H - FLOOR_Y);
    ctx.fillStyle = '#3a2a1a';
    ctx.fillRect(GAP_LEFT, FLOOR_Y, GAP_RIGHT - GAP_LEFT, YARD_H - FLOOR_Y);
    ctx.fillStyle = '#5d8a4a';
    ctx.fillRect(0, FLOOR_Y, GAP_LEFT, 8);
    ctx.fillRect(GAP_RIGHT, FLOOR_Y, YARD_W - GAP_RIGHT, 8);
    // Rocky canyon walls.
    ctx.fillStyle = '#7a5c38';
    ctx.fillRect(GAP_LEFT - 4, FLOOR_Y + 8, 8, YARD_H - FLOOR_Y - 8);
    ctx.fillRect(GAP_RIGHT - 4, FLOOR_Y + 8, 8, YARD_H - FLOOR_Y - 8);
  } else {
    ctx.fillRect(0, FLOOR_Y, YARD_W, YARD_H - FLOOR_Y);
    ctx.fillStyle = '#5d8a4a';
    ctx.fillRect(0, FLOOR_Y, YARD_W, 8);
  }
  // Grass tufts, evenly spaced so the strip reads as a lawn, not noise.
  ctx.strokeStyle = '#4e7a3a';
  ctx.lineWidth = 2;
  const tufts = world.gap ? [[14, GAP_LEFT], [GAP_RIGHT + 14, YARD_W]] : [[14, YARD_W]];
  for (const [from, to] of tufts) {
    for (let x = from; x < to; x += 46) {
      ctx.beginPath();
      ctx.moveTo(x, FLOOR_Y + 2);
      ctx.lineTo(x - 4, FLOOR_Y - 8);
      ctx.moveTo(x + 8, FLOOR_Y + 2);
      ctx.lineTo(x + 12, FLOOR_Y - 7);
      ctx.stroke();
    }
  }
  // A faint yard grid, so placing parts precisely has something to aim at.
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1;
  for (let x = 80; x < YARD_W; x += 80) {
    if (world.gap && x > GAP_LEFT - 40 && x < GAP_RIGHT + 40) continue;
    ctx.beginPath();
    ctx.moveTo(x, FLOOR_Y + 10);
    ctx.lineTo(x, YARD_H);
    ctx.stroke();
  }
}

function drawStar(ctx, world) {
  const { x, y, r } = world.star;
  const pulse = 1 + Math.sin(world.time * 3) * 0.08;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = world.starTouched ? '#ffd93d' : '#ffe98a';
  ctx.strokeStyle = '#e0a800';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const angle = (i * Math.PI) / 5 - Math.PI / 2;
    const radius = i % 2 === 0 ? r : r * 0.45;
    const px = Math.cos(angle) * radius;
    const py = Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  if (!world.starTouched) {
    ctx.fillStyle = '#7a5b00';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('TOUCH ME!', x, y + r + 20);
  }
}

function drawFlag(ctx, world) {
  // A checkered flag on the far bank: the finish line of the bridge run.
  const baseY = FLOOR_Y;
  ctx.strokeStyle = '#2c3e50';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(FLAG_X, baseY);
  ctx.lineTo(FLAG_X, baseY - 86);
  ctx.stroke();
  const wave = Math.sin(world.time * 4) * 3;
  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < 4; col += 1) {
      ctx.fillStyle = (row + col) % 2 === 0 ? '#1d2733' : '#ffffff';
      ctx.fillRect(FLAG_X + col * 11, baseY - 86 + row * 11 + (col === 3 ? wave : 0), 11, 11);
    }
  }
  ctx.fillStyle = world.bridgeCrossed ? '#2ecc71' : '#7a5b00';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(world.bridgeCrossed ? 'CROSSED!' : 'FINISH', FLAG_X + 22, baseY + 22);
}

function drawRod(ctx, rod) {
  ctx.strokeStyle = '#2c3e50';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(rod.ax, rod.ay);
  ctx.lineTo(rod.body.x, rod.body.y);
  ctx.stroke();
  // The crane arm the wrecker hangs from.
  ctx.strokeStyle = '#e67e22';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(rod.ax - 46, rod.ay);
  ctx.lineTo(rod.ax + 46, rod.ay);
  ctx.stroke();
  ctx.fillStyle = '#e67e22';
  ctx.fillRect(rod.ax - 6, rod.ay - 26, 12, 26);
}

function drawBody(ctx, body) {
  ctx.save();
  ctx.translate(body.x, body.y);
  ctx.rotate(body.angle);
  if (body.kind === 'circle') drawCircleBody(ctx, body);
  else drawBoxBody(ctx, body);
  ctx.restore();
  if (body.pinned) {
    // A yellow nail head at the body's centre: this piece stays put.
    ctx.save();
    ctx.translate(body.x, body.y);
    ctx.fillStyle = '#ffd93d';
    ctx.strokeStyle = '#7a5b00';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#7a5b00';
    ctx.beginPath();
    ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawCircleBody(ctx, body) {
  const r = body.r;
  const shade = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r);
  shade.addColorStop(0, lighten(body.color, 0.35));
  shade.addColorStop(1, body.color);
  ctx.fillStyle = shade;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.lineWidth = 2;
  ctx.stroke();
  if (body.label === 'wheel') {
    // Spokes and a hub, so a rolling wheel reads as rolling.
    ctx.strokeStyle = '#ecf0f1';
    ctx.lineWidth = 4;
    for (let i = 0; i < 5; i += 1) {
      const a = (i * Math.PI * 2) / 5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * (r - 4), Math.sin(a) * (r - 4));
      ctx.stroke();
    }
    ctx.fillStyle = '#bdc3c7';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2);
    ctx.fill();
  } else if (body.label === 'wrecker') {
    ctx.fillStyle = '#7f8c9b';
    ctx.beginPath();
    ctx.arc(-r * 0.3, -r * 0.3, r * 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2c3e50';
    ctx.font = `bold ${Math.round(r * 0.7)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', 0, r * 0.15);
  } else {
    // A gloss dot, so balls look round and heavy, not flat.
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.beginPath();
    ctx.arc(-r * 0.35, -r * 0.4, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBoxBody(ctx, body) {
  const { w, h } = body;
  if (body.label === 'ground') {
    ctx.fillStyle = body.color;
    ctx.fillRect(-w / 2, -h / 2, w, h);
    return;
  }
  ctx.fillStyle = body.color;
  ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.3)';
  ctx.lineWidth = 2;
  ctx.strokeRect(-w / 2, -h / 2, w, h);
  if (body.label === 'crate') {
    // Cross planks and corner bolts: a crate, not a brown square.
    ctx.strokeStyle = 'rgba(120, 70, 20, 0.8)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-w / 2 + 3, -h / 2 + 3);
    ctx.lineTo(w / 2 - 3, h / 2 - 3);
    ctx.moveTo(w / 2 - 3, -h / 2 + 3);
    ctx.lineTo(-w / 2 + 3, h / 2 - 3);
    ctx.stroke();
    ctx.fillStyle = '#5d4037';
    for (const [cx, cy] of [[-w / 2 + 6, -h / 2 + 6], [w / 2 - 6, -h / 2 + 6], [-w / 2 + 6, h / 2 - 6], [w / 2 - 6, h / 2 - 6]]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (body.label === 'plank') {
    // Wood grain along the length.
    ctx.strokeStyle = 'rgba(90, 50, 10, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-w / 2 + 4, -h * 0.18);
    ctx.lineTo(w / 2 - 4, -h * 0.18);
    ctx.moveTo(-w / 2 + 4, h * 0.22);
    ctx.lineTo(w / 2 - 4, h * 0.22);
    ctx.stroke();
    ctx.fillStyle = '#5d4037';
    for (const cx of [-w / 2 + 7, w / 2 - 7]) {
      ctx.beginPath();
      ctx.arc(cx, 0, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (body.label === 'target') {
    // A red target block with a white star: the thing to knock down.
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    const r = Math.min(w, h) * 0.3;
    for (let i = 0; i < 10; i += 1) {
      const angle = (i * Math.PI) / 5 - Math.PI / 2;
      const radius = i % 2 === 0 ? r : r * 0.45;
      const px = Math.cos(angle) * radius;
      const py = Math.sin(angle) * radius;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }
}

function drawParticles(ctx, world) {
  for (const p of world.particles) {
    ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawGhost(ctx, ui) {
  // A faint outline of the piece about to spawn, at the pointer.
  ctx.save();
  ctx.globalAlpha = 0.45;
  ctx.strokeStyle = '#2c3e50';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);
  const { x, y } = ui.hover;
  if (ui.tool === 'ball') {
    ctx.beginPath();
    ctx.arc(x, y, 22, 0, Math.PI * 2);
    ctx.stroke();
  } else if (ui.tool === 'crate') {
    ctx.strokeRect(x - 21, y - 21, 42, 42);
  } else if (ui.tool === 'plank') {
    ctx.strokeRect(x - 65, y - 7, 130, 14);
  } else if (ui.tool === 'wheel') {
    ctx.beginPath();
    ctx.arc(x, y, 30, 0, Math.PI * 2);
    ctx.stroke();
  } else if (ui.tool === 'wrecker') {
    ctx.beginPath();
    ctx.moveTo(x, 40);
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, 34, 0, Math.PI * 2);
    ctx.stroke();
  } else if (ui.tool === 'bomb') {
    ctx.strokeStyle = '#e74c3c';
    ctx.beginPath();
    ctx.arc(x, y, 26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, 60, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawDragLine(ctx, line) {
  ctx.save();
  ctx.strokeStyle = 'rgba(44, 62, 80, 0.7)';
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(line.fromX, line.fromY);
  ctx.lineTo(line.toX, line.toY);
  ctx.stroke();
  ctx.restore();
}

function drawWind(ctx, world) {
  // Streaks blowing with the wind, so the air itself is visible.
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 2;
  const dir = Math.sign(world.wind);
  for (let i = 0; i < 8; i += 1) {
    const y = 90 + i * 68;
    const span = (world.time * world.wind * 0.6 + i * 173) % (YARD_W + 200);
    const x = dir > 0 ? span - 100 : YARD_W + 100 - span;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + dir * 46, y);
    ctx.stroke();
  }
  ctx.restore();
}

/** Lighten a #rrggbb colour toward white by `amount` (0..1). */
export function lighten(hex, amount) {
  const n = Number.parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) + 255 * amount);
  const g = Math.min(255, ((n >> 8) & 255) + 255 * amount);
  const b = Math.min(255, (n & 255) + 255 * amount);
  return `rgb(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)})`;
}

// Re-exported for the HUD: the corners helper lives in physics.js.
export { cornersOf };
