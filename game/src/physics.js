// CRASHYARD's own 2D rigid-body engine. It moves circles and boxes under
// gravity, finds where they touch and shoves them apart with impulses.
// Fixed-step, no randomness, no library: the same inputs always replay the
// same motion, which is what the screenshot scenes rely on.
//
// A body looks like this:
//   { kind: 'circle' | 'box', x, y, vx, vy, angle, av,
//     invMass, invInertia, restitution, friction, r | w, h,
//     color, label, fixed, pinned, id }
// `fixed` bodies never move (floor, walls, pinned parts). Everything about
// what a CRASHYARD yard holds lives in world.js; this file only knows how
// bodies move and touch.

/** Build a body. Circles take { r }, boxes take { w, h }. */
export function makeBody(options) {
  const density = options.density ?? 1;
  const body = {
    kind: options.kind,
    x: options.x,
    y: options.y,
    vx: options.vx ?? 0,
    vy: options.vy ?? 0,
    angle: options.angle ?? 0,
    av: options.av ?? 0,
    restitution: options.restitution ?? 0.25,
    friction: options.friction ?? 0.55,
    color: options.color ?? '#888888',
    label: options.label ?? '',
    fixed: options.fixed ?? false,
    pinned: false,
    id: options.id ?? 0,
  };
  if (body.kind === 'circle') {
    body.r = options.r;
    const mass = density * Math.PI * body.r * body.r;
    body.invMass = body.fixed ? 0 : 1 / mass;
    body.invInertia = body.fixed ? 0 : 1 / (0.5 * mass * body.r * body.r);
  } else {
    body.w = options.w;
    body.h = options.h;
    const mass = density * body.w * body.h;
    body.invMass = body.fixed ? 0 : 1 / mass;
    body.invInertia = body.fixed ? 0 : 12 / (mass * (body.w * body.w + body.h * body.h));
  }
  return body;
}

/** Pin a body in place (it stops moving) or release it again. */
export function setPinned(body, pinned) {
  if (pinned === body.pinned) return;
  body.pinned = pinned;
  if (pinned) {
    body.savedInvMass = body.invMass;
    body.savedInvInertia = body.invInertia;
    body.invMass = 0;
    body.invInertia = 0;
    body.fixed = true;
    body.vx = 0;
    body.vy = 0;
    body.av = 0;
  } else {
    body.invMass = body.savedInvMass ?? body.invMass;
    body.invInertia = body.savedInvInertia ?? body.invInertia;
    body.fixed = false;
  }
}

/** The four corners of a box in world space, clockwise from top-left. */
export function cornersOf(body) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  const hw = body.w / 2;
  const hh = body.h / 2;
  const local = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
  return local.map(([lx, ly]) => ({
    x: body.x + lx * c - ly * s,
    y: body.y + lx * s + ly * c,
  }));
}

/** Is world point (px, py) inside box `body`? */
export function pointInsideBox(body, px, py) {
  const c = Math.cos(-body.angle);
  const s = Math.sin(-body.angle);
  const dx = px - body.x;
  const dy = py - body.y;
  const lx = dx * c - dy * s;
  const ly = dx * s + dy * c;
  return Math.abs(lx) <= body.w / 2 && Math.abs(ly) <= body.h / 2;
}

/** Add a linear + angular impulse to a body at world point (px, py). */
export function addImpulse(body, jx, jy, px, py) {
  if (body.invMass === 0) return;
  body.vx += jx * body.invMass;
  body.vy += jy * body.invMass;
  const rx = px - body.x;
  const ry = py - body.y;
  body.av += body.invInertia * (rx * jy - ry * jx);
}

// ---- narrow phase ----------------------------------------------------------
// Every pair test returns a contact { nx, ny, depth, px, py } or null: the
// push direction from A to B, how deep the overlap runs, and one point the
// push acts on.

function circleVsCircle(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const distSq = dx * dx + dy * dy;
  const radii = a.r + b.r;
  if (distSq >= radii * radii || distSq === 0) return null;
  const dist = Math.sqrt(distSq);
  return {
    nx: dx / dist,
    ny: dy / dist,
    depth: radii - dist,
    px: a.x + (dx / dist) * a.r,
    py: a.y + (dy / dist) * a.r,
  };
}

function circleVsBox(circle, box) {
  // Work in the box's own frame: clamp the circle centre onto the box.
  const c = Math.cos(-box.angle);
  const s = Math.sin(-box.angle);
  const dx = circle.x - box.x;
  const dy = circle.y - box.y;
  const lx = dx * c - dy * s;
  const ly = dx * s + dy * c;
  const cx = Math.max(-box.w / 2, Math.min(box.w / 2, lx));
  const cy = Math.max(-box.h / 2, Math.min(box.h / 2, ly));
  const ox = lx - cx;
  const oy = ly - cy;
  const distSq = ox * ox + oy * oy;
  if (distSq > circle.r * circle.r) return null;
  const wc = Math.cos(box.angle);
  const ws = Math.sin(box.angle);
  if (distSq > 0.000001) {
    const dist = Math.sqrt(distSq);
    return {
      nx: (ox * wc - oy * ws) / dist,
      ny: (ox * ws + oy * wc) / dist,
      depth: circle.r - dist,
      px: box.x + cx * wc - cy * ws,
      py: box.y + cx * ws + cy * wc,
    };
  }
  // The centre is inside the box: escape through the shallowest face.
  const toX = box.w / 2 - Math.abs(lx);
  const toY = box.h / 2 - Math.abs(ly);
  if (toX < toY) {
    const sign = lx >= 0 ? 1 : -1;
    return { nx: sign * wc, ny: sign * ws, depth: toX + circle.r, px: circle.x, py: circle.y };
  }
  const sign = ly >= 0 ? 1 : -1;
  return { nx: -sign * ws, ny: sign * wc, depth: toY + circle.r, px: circle.x, py: circle.y };
}

function spanAlong(body, ax, ay) {
  let min = Infinity;
  let max = -Infinity;
  for (const p of cornersOf(body)) {
    const d = p.x * ax + p.y * ay;
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return { min, max };
}

function boxVsBox(a, b) {
  // Separating-axis test on the four face normals; the shallowest overlap
  // is the push direction.
  const axes = [];
  for (const body of [a, b]) {
    const c = Math.cos(body.angle);
    const s = Math.sin(body.angle);
    axes.push([c, s]);
    axes.push([-s, c]);
  }
  let bestDepth = Infinity;
  let bestAxis = null;
  for (const [ax, ay] of axes) {
    const pa = spanAlong(a, ax, ay);
    const pb = spanAlong(b, ax, ay);
    const overlap = Math.min(pa.max, pb.max) - Math.max(pa.min, pb.min);
    if (overlap <= 0) return null;
    if (overlap < bestDepth) {
      bestDepth = overlap;
      bestAxis = [ax, ay];
    }
  }
  let [nx, ny] = bestAxis;
  if ((b.x - a.x) * nx + (b.y - a.y) * ny < 0) {
    nx = -nx;
    ny = -ny;
  }
  // Contact point: the middle of the corners of each box inside the other.
  let px = 0;
  let py = 0;
  let count = 0;
  for (const p of cornersOf(a)) {
    if (pointInsideBox(b, p.x, p.y)) {
      px += p.x;
      py += p.y;
      count += 1;
    }
  }
  for (const p of cornersOf(b)) {
    if (pointInsideBox(a, p.x, p.y)) {
      px += p.x;
      py += p.y;
      count += 1;
    }
  }
  if (count === 0) {
    px = (a.x + b.x) / 2;
    py = (a.y + b.y) / 2;
  } else {
    px /= count;
    py /= count;
  }
  return { nx, ny, depth: bestDepth, px, py };
}

/** The contact between two bodies, or null when they are not touching. */
export function findContact(a, b) {
  if (a.kind === 'circle' && b.kind === 'circle') return circleVsCircle(a, b);
  if (a.kind === 'circle' && b.kind === 'box') {
    const hit = circleVsBox(a, b);
    if (!hit) return null;
    return { nx: -hit.nx, ny: -hit.ny, depth: hit.depth, px: hit.px, py: hit.py };
  }
  if (a.kind === 'box' && b.kind === 'circle') return circleVsBox(b, a);
  return boxVsBox(a, b);
}

// ---- resolution ------------------------------------------------------------

/** Push two touching bodies apart along one contact, with bounce + friction. */
export function solveContact(a, b, contact) {
  const { nx, ny, depth, px, py } = contact;
  const rax = px - a.x;
  const ray = py - a.y;
  const rbx = px - b.x;
  const rby = py - b.y;
  // Speed of each contact point, then the relative speed along the normal.
  const avx = a.vx - a.av * ray;
  const avy = a.vy + a.av * rax;
  const bvx = b.vx - b.av * rby;
  const bvy = b.vy + b.av * rbx;
  const rvx = bvx - avx;
  const rvy = bvy - avy;
  const vn = rvx * nx + rvy * ny;
  if (vn >= 0) {
    // Already separating: correct the overlap, never add energy.
    pushApart(a, b, nx, ny, depth);
    return;
  }
  // Only a proper smack bounces; gentle rests just sit still.
  const rest = Math.max(a.restitution, b.restitution);
  const bounce = vn < -60 ? rest : 0;
  const raCrossN = rax * ny - ray * nx;
  const rbCrossN = rbx * ny - rby * nx;
  const massSum =
    a.invMass + b.invMass +
    a.invInertia * raCrossN * raCrossN +
    b.invInertia * rbCrossN * rbCrossN;
  if (massSum === 0) return;
  const jn = (-(1 + bounce) * vn) / massSum;
  // Friction: a sideways shove, capped by the normal one.
  const tx = -ny;
  const ty = nx;
  const vt = rvx * tx + rvy * ty;
  const raCrossT = rax * ty - ray * tx;
  const rbCrossT = rbx * ty - rby * tx;
  const massT =
    a.invMass + b.invMass +
    a.invInertia * raCrossT * raCrossT +
    b.invInertia * rbCrossT * rbCrossT;
  const mu = Math.sqrt(a.friction * b.friction);
  let jt = massT === 0 ? 0 : -vt / massT;
  jt = Math.max(-mu * jn, Math.min(mu * jn, jt));
  addImpulse(a, -jn * nx - jt * tx, -jn * ny - jt * ty, px, py);
  addImpulse(b, jn * nx + jt * tx, jn * ny + jt * ty, px, py);
  pushApart(a, b, nx, ny, depth);
}

/** Split the overlap between two bodies by their inverse masses. */
function pushApart(a, b, nx, ny, depth) {
  const total = a.invMass + b.invMass;
  if (total === 0) return;
  const push = depth * 0.85;
  const aShare = (a.invMass / total) * push;
  const bShare = (b.invMass / total) * push;
  a.x -= nx * aShare;
  a.y -= ny * aShare;
  b.x += nx * bShare;
  b.y += ny * bShare;
}

/**
 * Keep a body inside the side walls and the ceiling. Returns true when the
 * body has dropped out of the bottom of the world for good.
 */
export function keepInBounds(body, width, height) {
  const r = body.kind === 'circle' ? body.r : Math.max(body.w, body.h) / 2;
  if (body.x < r) {
    body.x = r;
    if (body.vx < 0) body.vx = -body.vx * body.restitution;
  }
  if (body.x > width - r) {
    body.x = width - r;
    if (body.vx > 0) body.vx = -body.vx * body.restitution;
  }
  if (body.y < r) {
    body.y = r;
    if (body.vy < 0) body.vy = -body.vy * body.restitution;
  }
  return body.y > height + 400;
}
