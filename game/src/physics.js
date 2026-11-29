// CRASHYARD physics: a small 2D rigid-body engine, no dependencies, no browser
// in here, so the same code runs in the page and in Node (for the win-path
// tests). Circles and oriented boxes, SAT contacts, sequential impulses with
// friction and restitution, three solver passes, and a positional correction.
// Everything is deterministic: no Math.random, no Date, fixed steps only.

export const GRAVITY = 1500; // px per second squared, downward
export const STEP = 1 / 60;
export const SOLVER_PASSES = 10; // upper bound; the loop exits early once the impulses converge
export const CORRECTION = 0.2; // Baumgarte beta: fraction of (penetration - slop) removed per step, as a separating velocity — NOT a direct position push (see solveContact)
export const SLOP = 0.5; // penetrations smaller than this are ignored
export const RESTITUTION_SPEED = 250; // bounces only above this approach speed: a resting stack jitters at 60-150 px/s as it settles, and a low threshold turns that jitter into restitution bounce that amplifies every step until the stack walks apart; genuine drops still bounce
export const MAX_SPEED = 2400;

let nextId = 1;

/** Create a body. `shape` is 'circle' or 'box'; `opts` carries size and tuning. */
export function makeBody(kind, shape, x, y, opts = {}) {
  const density = opts.density ?? 0.0012;
  const body = {
    id: nextId,
    kind,
    shape,
    x,
    y,
    vx: opts.vx ?? 0,
    vy: opts.vy ?? 0,
    angle: opts.angle ?? 0,
    va: opts.va ?? 0,
    r: 0,
    w: 0,
    h: 0,
    mass: 1,
    invMass: 1,
    inertia: 1,
    invInertia: 1,
    rest: opts.rest ?? 0.15,
    fric: opts.fric ?? 0.5,
    fixed: opts.fixed ?? false,
    pinned: false,
    savedMass: 0,
    dead: false,
    fuse: opts.fuse ?? 0, // seconds left for a bomb; 0 means no fuse
    springCd: 0, // seconds until this body may be launched by a spring again
    homeX: x, // spawn position, for target displacement checks
    homeY: y,
    color: opts.color ?? '#cccccc',
  };
  if (shape === 'circle') {
    body.r = opts.r ?? 24;
    body.mass = density * Math.PI * body.r * body.r;
    body.inertia = 0.5 * body.mass * body.r * body.r;
  } else {
    body.w = opts.w ?? 60;
    body.h = opts.h ?? 60;
    body.mass = density * body.w * body.h;
    body.inertia = (body.mass * (body.w * body.w + body.h * body.h)) / 12;
  }
  if (opts.mass !== undefined) {
    body.mass = opts.mass;
    body.inertia =
      shape === 'circle'
        ? 0.5 * body.mass * body.r * body.r
        : (body.mass * (body.w * body.w + body.h * body.h)) / 12;
  }
  body.invMass = body.fixed ? 0 : 1 / body.mass;
  body.invInertia = body.fixed ? 0 : 1 / body.inertia;
  return body;
}

/** Freeze a body in place (pin tool), remembering its mass so it can be freed. */
export function pinBody(body) {
  if (body.fixed || body.pinned) return;
  body.pinned = true;
  body.savedMass = body.mass;
  body.invMass = 0;
  body.invInertia = 0;
  body.vx = 0;
  body.vy = 0;
  body.va = 0;
}

/** Release a pinned body. */
export function unpinBody(body) {
  if (!body.pinned) return;
  body.pinned = false;
  body.invMass = 1 / body.savedMass;
  body.invInertia = 1 / body.inertia;
  body.savedMass = 0;
}

function clamp(value, low, high) {
  return value < low ? low : value > high ? high : value;
}

function cross2(ax, ay, bx, by) {
  return ax * by - ay * bx;
}

/** The four corners of a box body, clockwise from the top-left in local space. */
export function boxCorners(body) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  const hw = body.w / 2;
  const hh = body.h / 2;
  const ux = c;
  const uy = s;
  const vx = -s;
  const vy = c;
  return [
    { x: body.x - ux * hw - vx * hh, y: body.y - uy * hw - vy * hh },
    { x: body.x + ux * hw - vx * hh, y: body.y + uy * hw - vy * hh },
    { x: body.x + ux * hw + vx * hh, y: body.y + uy * hw + vy * hh },
    { x: body.x - ux * hw + vx * hh, y: body.y - uy * hw + vy * hh },
  ];
}

function projectOnto(corners, ax, ay) {
  let low = Infinity;
  let high = -Infinity;
  for (const p of corners) {
    const d = p.x * ax + p.y * ay;
    if (d < low) low = d;
    if (d > high) high = d;
  }
  return { low, high };
}

function supportPoint(corners, ax, ay) {
  let best = corners[0];
  let bestD = -Infinity;
  for (const p of corners) {
    const d = p.x * ax + p.y * ay;
    if (d > bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

function collideCircleCircle(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const rr = a.r + b.r;
  const d2 = dx * dx + dy * dy;
  if (d2 >= rr * rr) return null;
  let dist = Math.sqrt(d2);
  let nx = 1;
  let ny = 0;
  if (dist > 1e-6) {
    nx = dx / dist;
    ny = dy / dist;
  } else {
    dist = 0;
  }
  const pen = rr - dist;
  return {
    a,
    b,
    nx,
    ny,
    pen,
    px: a.x + nx * (a.r - pen / 2),
    py: a.y + ny * (a.r - pen / 2),
    vn0: 0,
    jnAcc: 0,
    jtAcc: 0,
  };
}

function collideCircleBox(circle, box) {
  const c = Math.cos(box.angle);
  const s = Math.sin(box.angle);
  // Circle centre in the box's local frame.
  const dx = circle.x - box.x;
  const dy = circle.y - box.y;
  const lx = dx * c + dy * s;
  const ly = -dx * s + dy * c;
  const hw = box.w / 2;
  const hh = box.h / 2;
  const qx = clamp(lx, -hw, hw);
  const qy = clamp(ly, -hh, hh);
  // Closest point on the box, in world space.
  const cx = box.x + qx * c - qy * s;
  const cy = box.y + qx * s + qy * c;
  let ddx = circle.x - cx;
  let ddy = circle.y - cy;
  const d2 = ddx * ddx + ddy * ddy;
  if (d2 > circle.r * circle.r) return null;
  let nx;
  let ny;
  let pen;
  let px = cx;
  let py = cy;
  if (d2 > 1e-9) {
    const dist = Math.sqrt(d2);
    nx = ddx / dist;
    ny = ddy / dist;
    pen = circle.r - dist;
  } else {
    // Centre inside the box: push out along the least-penetration local axis.
    const penX = hw - Math.abs(lx);
    const penY = hh - Math.abs(ly);
    if (penX < penY) {
      const sign = lx >= 0 ? 1 : -1;
      nx = sign * c;
      ny = sign * s;
      pen = penX + circle.r;
    } else {
      const sign = ly >= 0 ? 1 : -1;
      nx = -sign * s;
      ny = sign * c;
      pen = penY + circle.r;
    }
    px = circle.x;
    py = circle.y;
  }
  return { a: box, b: circle, nx, ny, pen, px, py, vn0: 0, jnAcc: 0, jtAcc: 0 };
}

/** The two corners of a box face most in direction (nx, ny), sorted along the tangent. */
function faceCorners(corners, nx, ny) {
  const tx = -ny;
  const ty = nx;
  const scored = corners.map((p) => ({ p, d: p.x * nx + p.y * ny, t: p.x * tx + p.y * ty }));
  scored.sort((u, v) => v.d - u.d || u.t - v.t);
  const top = [scored[0], scored[1]].sort((u, v) => u.t - v.t);
  return [top[0].p, top[1].p];
}

function collideBoxBox(a, b) {
  const ca = boxCorners(a);
  const cb = boxCorners(b);
  const cosA = Math.cos(a.angle);
  const sinA = Math.sin(a.angle);
  const cosB = Math.cos(b.angle);
  const sinB = Math.sin(b.angle);
  const axes = [
    { x: cosA, y: sinA },
    { x: -sinA, y: cosA },
    { x: cosB, y: sinB },
    { x: -sinB, y: cosB },
  ];
  let bestPen = Infinity;
  let bestAxis = null;
  for (const axis of axes) {
    const pa = projectOnto(ca, axis.x, axis.y);
    const pb = projectOnto(cb, axis.x, axis.y);
    const overlap = Math.min(pa.high, pb.high) - Math.max(pa.low, pb.low);
    if (overlap <= 0) return null;
    if (overlap < bestPen) {
      bestPen = overlap;
      bestAxis = axis;
    }
  }
  // Orient the axis from a toward b.
  let nx = bestAxis.x;
  let ny = bestAxis.y;
  if ((b.x - a.x) * nx + (b.y - a.y) * ny < 0) {
    nx = -nx;
    ny = -ny;
  }
  // A resting box needs TWO contact points (both ends of the SHARED face):
  // with one point the normal impulse is spent on rotation, the stack sinks,
  // and the castle walks apart. The shared face is the overlap of the two
  // faces on the tangent axis — pairing each face's own extremes instead
  // puts a contact outside the smaller body's footprint, which levers it
  // over (that is what spun the side targets and the plank). When one side
  // is fixed/pinned, anchor each contact on the free body's own face point,
  // so a crate on the wide ground never inherits the ground's far corner.
  const tx = -ny;
  const ty = nx;
  const fa = faceCorners(ca, nx, ny);
  const fb = faceCorners(cb, -nx, -ny);
  // faceCorners sorts by its own tangent, which for b is the negative of
  // the shared tangent: re-sort b's corners along the shared tangent, or
  // the overlap interval below inverts and collapses to a single contact.
  fb.sort((p, q) => p.x * tx + p.y * ty - (q.x * tx + q.y * ty));
  const ta0 = fa[0].x * tx + fa[0].y * ty;
  const ta1 = fa[1].x * tx + fa[1].y * ty;
  const tb0 = fb[0].x * tx + fb[0].y * ty;
  const tb1 = fb[1].x * tx + fb[1].y * ty;
  const lo = Math.max(ta0, tb0);
  const hi = Math.min(ta1, tb1);
  const lerpFace = (f0, f1, t0, t1, t) => {
    const f = t1 - t0 > 1e-9 ? (t - t0) / (t1 - t0) : 0;
    return { x: f0.x + (f1.x - f0.x) * f, y: f0.y + (f1.y - f0.y) * f };
  };
  const ends = hi - lo < 1 ? [(lo + hi) / 2] : [lo, hi];
  const contacts = [];
  for (const t of ends) {
    const pa = lerpFace(fa[0], fa[1], ta0, ta1, t);
    const pb = lerpFace(fb[0], fb[1], tb0, tb1, t);
    let px;
    let py;
    if ((a.fixed || a.pinned) && !(b.fixed || b.pinned)) {
      px = pb.x;
      py = pb.y;
    } else if ((b.fixed || b.pinned) && !(a.fixed || a.pinned)) {
      px = pa.x;
      py = pa.y;
    } else {
      px = (pa.x + pb.x) / 2;
      py = (pa.y + pb.y) / 2;
    }
    contacts.push({ a, b, nx, ny, pen: bestPen, px, py, vn0: 0, jnAcc: 0, jtAcc: 0 });
  }
  return contacts;
}

/** Collide two bodies: null when apart, otherwise an array of 1-2 contacts. */
export function collide(a, b) {
  if (a.shape === 'circle' && b.shape === 'circle') {
    const hit = collideCircleCircle(a, b);
    return hit ? [hit] : null;
  }
  if (a.shape === 'circle' && b.shape === 'box') {
    const hit = collideCircleBox(a, b);
    if (!hit) return null;
    // collideCircleBox returns {a: box, b: circle}; flip so a/b match the caller.
    return [{ a, b, nx: -hit.nx, ny: -hit.ny, pen: hit.pen, px: hit.px, py: hit.py, vn0: 0, jnAcc: 0, jtAcc: 0 }];
  }
  if (a.shape === 'box' && b.shape === 'circle') {
    const hit = collideCircleBox(b, a);
    return hit ? [hit] : null;
  }
  return collideBoxBox(a, b);
}

function velocityAt(body, px, py) {
  const rx = px - body.x;
  const ry = py - body.y;
  return {
    x: body.vx - body.va * ry,
    y: body.vy + body.va * rx,
  };
}

function applyImpulse(body, jx, jy, px, py) {
  if (body.invMass === 0 && body.invInertia === 0) return;
  body.vx += jx * body.invMass;
  body.vy += jy * body.invMass;
  const rx = px - body.x;
  const ry = py - body.y;
  body.va += body.invInertia * cross2(rx, ry, jx, jy);
}

/** Solve one contact with accumulated impulses: the total normal impulse only
 * grows toward the exact solution and never goes negative, and friction is
 * clamped by the accumulated normal impulse. Without accumulation, solving
 * one corner contact overshoots the other corner's velocity, the next
 * contact overshoots back, and a resting stack gains energy every step
 * until it walks apart. Returns the largest impulse change applied. */
function solveContact(contact, iteration) {
  const { a, b } = contact;
  const rxA = contact.px - a.x;
  const ryA = contact.py - a.y;
  const rxB = contact.px - b.x;
  const ryB = contact.py - b.y;
  const va = velocityAt(a, contact.px, contact.py);
  const vb = velocityAt(b, contact.px, contact.py);
  const rvx = vb.x - va.x;
  const rvy = vb.y - va.y;
  const vn = rvx * contact.nx + rvy * contact.ny;
  // Effective mass along the normal, rotation included.
  const rnA = cross2(rxA, ryA, contact.nx, contact.ny);
  const rnB = cross2(rxB, ryB, contact.nx, contact.ny);
  const kn =
    a.invMass +
    b.invMass +
    a.invInertia * rnA * rnA +
    b.invInertia * rnB * rnB;
  if (kn <= 0) return 0;
  // Restitution as a target separating velocity, from the pre-solve approach
  // speed, and penetration as one too (Baumgarte): a plain (1 + rest)
  // multiplier would be undone by the next pass, which sees the bounce
  // velocity and tries to remove it. Penetration is resolved through
  // velocity, not by shoving positions apart after the solve: a direct
  // position push based on the pre-solve penetration overshoots, opens a
  // gap, and the pair loses contact for a step, free-falls, and slams back
  // harder — the flicker that walked every stack apart.
  const penBias =
    (CORRECTION / STEP) * Math.max(0, contact.pen - SLOP);
  const restBias =
    iteration === 0 && -contact.vn0 > RESTITUTION_SPEED
      ? -Math.max(a.rest, b.rest) * contact.vn0
      : 0;
  const bias = Math.max(penBias, restBias);
  let dJn = (bias - vn) / kn;
  const oldJn = contact.jnAcc;
  contact.jnAcc = Math.max(0, oldJn + dJn);
  dJn = contact.jnAcc - oldJn;
  let delta = Math.abs(dJn);
  if (dJn !== 0) {
    applyImpulse(a, -dJn * contact.nx, -dJn * contact.ny, contact.px, contact.py);
    applyImpulse(b, dJn * contact.nx, dJn * contact.ny, contact.px, contact.py);
  }
  // Friction, clamped by the accumulated normal impulse. Recompute the
  // relative velocity AFTER the normal impulse: the normal impulse at a
  // corner also spins the bodies, so the pre-impulse tangential velocity is
  // stale — using it makes friction fight a phantom velocity and pump energy
  // into resting stacks.
  const mu = Math.sqrt(a.fric * b.fric);
  const tx = -contact.ny;
  const ty = contact.nx;
  const rtA = cross2(rxA, ryA, tx, ty);
  const rtB = cross2(rxB, ryB, tx, ty);
  const kt =
    a.invMass +
    b.invMass +
    a.invInertia * rtA * rtA +
    b.invInertia * rtB * rtB;
  if (kt <= 0) return delta;
  const va2 = velocityAt(a, contact.px, contact.py);
  const vb2 = velocityAt(b, contact.px, contact.py);
  const vt = (vb2.x - va2.x) * tx + (vb2.y - va2.y) * ty;
  const oldJt = contact.jtAcc;
  const maxFriction = mu * contact.jnAcc;
  contact.jtAcc = Math.max(
    -maxFriction,
    Math.min(maxFriction, oldJt + -vt / kt),
  );
  const dJt = contact.jtAcc - oldJt;
  delta = Math.max(delta, Math.abs(dJt));
  if (dJt !== 0) {
    applyImpulse(a, -dJt * tx, -dJt * ty, contact.px, contact.py);
    applyImpulse(b, dJt * tx, dJt * ty, contact.px, contact.py);
  }
  return delta;
}

/**
 * Advance every body one fixed step: gravity, integration, contacts, solving.
 * Dead bodies are skipped (the caller removes them).
 */
export function stepPhysics(bodies, dt) {
  for (const body of bodies) {
    if (body.dead || body.fixed || body.pinned) continue;
    body.vy += GRAVITY * dt;
    const speed = Math.hypot(body.vx, body.vy);
    if (speed > MAX_SPEED) {
      body.vx *= MAX_SPEED / speed;
      body.vy *= MAX_SPEED / speed;
    }
    body.x += body.vx * dt;
    body.y += body.vy * dt;
    body.angle += body.va * dt;
    body.va *= 0.995;
    body.vx *= 0.9995;
    body.vy *= 0.9995;
    if (body.springCd > 0) body.springCd -= dt;
  }
  const contacts = [];
  for (let i = 0; i < bodies.length; i += 1) {
    const a = bodies[i];
    if (a.dead) continue;
    for (let j = i + 1; j < bodies.length; j += 1) {
      const b = bodies[j];
      if (b.dead) continue;
      if ((a.fixed || a.pinned) && (b.fixed || b.pinned)) continue;
      const hits = collide(a, b);
      if (!hits) continue;
      for (const hit of hits) {
        // Approach speed before solving, for the restitution decision.
        const va = velocityAt(a, hit.px, hit.py);
        const vb = velocityAt(b, hit.px, hit.py);
        hit.vn0 = (vb.x - va.x) * hit.nx + (vb.y - va.y) * hit.ny;
        contacts.push(hit);
      }
    }
  }
  for (let pass = 0; pass < SOLVER_PASSES; pass += 1) {
    let maxDelta = 0;
    for (const contact of contacts) maxDelta = Math.max(maxDelta, solveContact(contact, pass));
    if (maxDelta < 0.01) break;
  }
  return contacts;
}

/** Is the point (x, y) inside this body (circles and boxes)? */
export function pointInBody(body, x, y) {
  if (body.shape === 'circle') {
    const dx = x - body.x;
    const dy = y - body.y;
    return dx * dx + dy * dy <= body.r * body.r;
  }
  const c = Math.cos(-body.angle);
  const s = Math.sin(-body.angle);
  const dx = x - body.x;
  const dy = y - body.y;
  const lx = dx * c - dy * s;
  const ly = dx * s + dy * c;
  return Math.abs(lx) <= body.w / 2 && Math.abs(ly) <= body.h / 2;
}

/** The nearest live, non-ground body to (x, y) within `maxDist`, or null. */
export function nearestBody(bodies, x, y, maxDist) {
  let best = null;
  let bestD2 = maxDist * maxDist;
  for (const body of bodies) {
    if (body.dead || body.kind === 'ground') continue;
    const dx = body.x - x;
    const dy = body.y - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = body;
    }
  }
  return best;
}

/** A short deterministic fingerprint of the live bodies, for determinism checks. */
export function hashBodies(bodies) {
  let hash = 0x811c9dc5;
  const mix = (value) => {
    const text = String(value);
    for (let i = 0; i < text.length; i += 1) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193);
    }
  };
  for (const body of bodies) {
    if (body.dead) continue;
    mix(body.kind);
    mix(body.x.toFixed(3));
    mix(body.y.toFixed(3));
    mix(body.angle.toFixed(4));
    mix(body.vx.toFixed(3));
    mix(body.vy.toFixed(3));
    mix(body.va.toFixed(3));
    mix('|');
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}
