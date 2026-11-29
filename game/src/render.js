// CRASHYARD renderer: paints the world on a canvas, in the playfield's own
// 1280x860 coordinates, scaled to fit the window. Browser only: the world and
// the physics never touch the DOM, so the simulation stays Node-safe.

import { CANYON, FIELD, FLAG, SCREEN_PAUSED, SCREEN_TITLE, SCREEN_WIN } from './world.js';

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function resize() {
    const w = canvas.clientWidth || FIELD.width;
    const h = canvas.clientHeight || FIELD.height;
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
  }

  function sky() {
    const grad = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    grad.addColorStop(0, '#1c2a45');
    grad.addColorStop(0.55, '#6b4a63');
    grad.addColorStop(1, '#e8965a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Low sun, upper right.
    ctx.fillStyle = '#ffe9b8';
    ctx.beginPath();
    ctx.arc(1050, 140, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 233, 184, 0.25)';
    ctx.beginPath();
    ctx.arc(1050, 140, 70, 0, Math.PI * 2);
    ctx.fill();
  }

  function hills() {
    ctx.fillStyle = '#2c3e57';
    ctx.beginPath();
    ctx.moveTo(0, FIELD.groundY);
    for (let x = 0; x <= FIELD.width; x += 20) {
      const y = FIELD.groundY - 70 - 42 * Math.sin(x * 0.008) - 22 * Math.sin(x * 0.021 + 1.7);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(FIELD.width, FIELD.groundY);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#35495f';
    ctx.beginPath();
    ctx.moveTo(0, FIELD.groundY);
    for (let x = 0; x <= FIELD.width; x += 20) {
      const y = FIELD.groundY - 26 - 18 * Math.sin(x * 0.013 + 4.2) - 10 * Math.sin(x * 0.031);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(FIELD.width, FIELD.groundY);
    ctx.closePath();
    ctx.fill();
  }

  function ground() {
    // The pit itself, dark, then the two banks with grass on top.
    ctx.fillStyle = '#17110d';
    ctx.fillRect(CANYON.x0, FIELD.groundY, CANYON.x1 - CANYON.x0, FIELD.height - FIELD.groundY);
    const banks = [
      [0, CANYON.x0],
      [CANYON.x1, FIELD.width],
    ];
    for (const [x0, x1] of banks) {
      ctx.fillStyle = '#4a3826';
      ctx.fillRect(x0, FIELD.groundY, x1 - x0, FIELD.height - FIELD.groundY);
      ctx.fillStyle = '#69a84f';
      ctx.fillRect(x0, FIELD.groundY, x1 - x0, 10);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
      for (let x = x0 + 26; x < x1; x += 74) {
        ctx.fillRect(x, FIELD.groundY + 24, 30, 6);
      }
    }
    // Rocky canyon walls: fixed jagged edges, the same every run.
    const jag = [0, 9, -6, 12, -4, 8, -10, 5, -3, 7];
    ctx.fillStyle = '#3a2f2a';
    ctx.beginPath();
    ctx.moveTo(CANYON.x0, FIELD.groundY);
    for (let i = 0; i < jag.length; i += 1) {
      ctx.lineTo(CANYON.x0 + jag[i], FIELD.groundY + 6 + i * 6);
    }
    ctx.lineTo(CANYON.x0, FIELD.height);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(CANYON.x1, FIELD.groundY);
    for (let i = 0; i < jag.length; i += 1) {
      ctx.lineTo(CANYON.x1 - jag[i], FIELD.groundY + 6 + i * 6);
    }
    ctx.lineTo(CANYON.x1, FIELD.height);
    ctx.closePath();
    ctx.fill();
  }

  function flag() {
    ctx.strokeStyle = '#e8e8e8';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(FLAG.x, FLAG.y);
    ctx.lineTo(FLAG.x, FLAG.y - 100);
    ctx.stroke();
    const cols = 4;
    const rows = 3;
    const cw = 11;
    const ch = 10;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#ffffff';
        ctx.fillRect(FLAG.x + c * cw, FLAG.y - 100 + r * ch, cw, ch);
      }
    }
  }

  function starPath(cx, cy, radius) {
    ctx.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const r = i % 2 === 0 ? radius : radius * 0.45;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  function star(state) {
    if (!state.starPos || state.starTaken) return;
    const { x, y, r } = state.starPos;
    ctx.fillStyle = 'rgba(255, 217, 74, 0.25)';
    ctx.beginPath();
    ctx.arc(x, y, r + 16, 0, Math.PI * 2);
    ctx.fill();
    starPath(x, y, r);
    ctx.fillStyle = '#ffd94a';
    ctx.fill();
    ctx.strokeStyle = '#a87608';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  function drawBody(body) {
    ctx.save();
    ctx.translate(body.x, body.y);
    ctx.rotate(body.angle);
    if (body.shape === 'circle') {
      ctx.beginPath();
      ctx.arc(0, 0, body.r, 0, Math.PI * 2);
      ctx.fillStyle = body.color;
      ctx.fill();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.lineWidth = 3;
      ctx.stroke();
      if (body.kind === 'ball') {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(body.r * 0.8, 0);
        ctx.stroke();
      } else if (body.kind === 'wheel') {
        ctx.strokeStyle = '#e8e8e8';
        ctx.lineWidth = 3;
        for (let i = 0; i < 4; i += 1) {
          const a = (i * Math.PI) / 2;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a) * (body.r - 4), Math.sin(a) * (body.r - 4));
          ctx.stroke();
        }
        ctx.fillStyle = '#e8e8e8';
        ctx.beginPath();
        ctx.arc(0, 0, 8, 0, Math.PI * 2);
        ctx.fill();
      } else if (body.kind === 'bomb') {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
        ctx.beginPath();
        ctx.arc(-body.r * 0.3, -body.r * 0.3, body.r * 0.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#8a6d3b';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(0, -body.r + 2);
        ctx.quadraticCurveTo(body.r * 0.4, -body.r - 12, body.r * 0.6, -body.r - 8);
        ctx.stroke();
        if (body.fuse > 0) {
          ctx.fillStyle = Math.floor(body.fuse * 12) % 2 === 0 ? '#ffcf3d' : '#ff5a2a';
          ctx.beginPath();
          ctx.arc(body.r * 0.6, -body.r - 8, 5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (body.kind === 'spring') {
      ctx.fillStyle = body.color;
      ctx.fillRect(-body.w / 2, -body.h / 2, body.w, body.h);
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.lineWidth = 3;
      ctx.strokeRect(-body.w / 2, -body.h / 2, body.w, body.h);
      ctx.strokeStyle = '#e8fff9';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-body.w / 2 + 10, -body.h / 2);
      ctx.lineTo(-body.w / 4, -body.h / 2 - 14);
      ctx.lineTo(0, -body.h / 2);
      ctx.lineTo(body.w / 4, -body.h / 2 - 14);
      ctx.lineTo(body.w / 2 - 10, -body.h / 2);
      ctx.stroke();
    } else if (body.kind === 'target') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-body.w / 2, -body.h / 2, body.w, body.h);
      ctx.fillStyle = body.color;
      ctx.fillRect(-body.w / 2, -body.h / 2, body.w, body.h / 3);
      ctx.fillRect(-body.w / 2, body.h / 6, body.w, body.h / 3);
      ctx.strokeStyle = '#7c1212';
      ctx.lineWidth = 2;
      ctx.strokeRect(-body.w / 2, -body.h / 2, body.w, body.h);
    } else {
      // Crate or plank: wood with a darker edge and grain.
      ctx.fillStyle = body.color;
      ctx.fillRect(-body.w / 2, -body.h / 2, body.w, body.h);
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.4)';
      ctx.lineWidth = 3;
      ctx.strokeRect(-body.w / 2, -body.h / 2, body.w, body.h);
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      if (body.kind === 'crate') {
        ctx.moveTo(-body.w / 2, -body.h / 2);
        ctx.lineTo(body.w / 2, body.h / 2);
        ctx.moveTo(body.w / 2, -body.h / 2);
        ctx.lineTo(-body.w / 2, body.h / 2);
      } else {
        ctx.moveTo(-body.w / 2 + 6, 0);
        ctx.lineTo(body.w / 2 - 6, 0);
      }
      ctx.stroke();
    }
    ctx.restore();
    if (body.pinned) {
      ctx.fillStyle = '#ffd94a';
      ctx.beginPath();
      ctx.arc(body.x, body.y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#7c5a00';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(body.x - 9, body.y);
      ctx.lineTo(body.x + 9, body.y);
      ctx.moveTo(body.x, body.y - 9);
      ctx.lineTo(body.x, body.y + 9);
      ctx.stroke();
    }
  }

  function explosions(state) {
    for (const boom of state.explosions) {
      const t = boom.age;
      const alpha = Math.max(0, 1 - t / 1.5);
      ctx.strokeStyle = `rgba(255, 140, 40, ${alpha})`;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(boom.x, boom.y, 22 + t * 260, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = `rgba(255, 190, 70, ${alpha * 0.8})`;
      ctx.beginPath();
      ctx.arc(boom.x, boom.y, Math.max(4, 34 - t * 18), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(255, 90, 42, ${alpha})`;
      ctx.lineWidth = 3;
      for (let i = 0; i < 8; i += 1) {
        const a = i * 0.785 + 0.4;
        const len = 44 + t * 130;
        ctx.beginPath();
        ctx.moveTo(boom.x + Math.cos(a) * 30, boom.y + Math.sin(a) * 30);
        ctx.lineTo(boom.x + Math.cos(a) * (30 + len), boom.y + Math.sin(a) * (30 + len));
        ctx.stroke();
      }
    }
  }

  function banner(text, subtext) {
    ctx.font = `700 20px ${FONT}`;
    const width = Math.max(ctx.measureText(text).width, subtext ? ctx.measureText(subtext).width : 0) + 48;
    const height = subtext ? 66 : 44;
    const x = (FIELD.width - width) / 2;
    const y = 76;
    ctx.fillStyle = 'rgba(16, 20, 30, 0.82)';
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, 10);
    ctx.fill();
    ctx.fillStyle = '#f2ede4';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, FIELD.width / 2, y + (subtext ? 20 : height / 2));
    if (subtext) {
      ctx.font = `400 15px ${FONT}`;
      ctx.fillStyle = '#c9c2b2';
      ctx.fillText(subtext, FIELD.width / 2, y + 46);
    }
  }

  function overlay(title, lines) {
    ctx.fillStyle = 'rgba(10, 14, 24, 0.62)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f2ede4';
    ctx.font = `800 72px ${FONT}`;
    ctx.fillText(title, FIELD.width / 2, FIELD.height / 2 - 70);
    ctx.font = `400 24px ${FONT}`;
    ctx.fillStyle = '#ffd94a';
    lines.forEach((line, i) => {
      ctx.fillText(line, FIELD.width / 2, FIELD.height / 2 + 10 + i * 36);
    });
  }

  function draw(state, screen, best) {
    resize();
    const scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
    const ox = (canvas.width - FIELD.width * scale) / 2;
    const oy = (canvas.height - FIELD.height * scale) / 2;
    ctx.setTransform(scale, 0, 0, scale, ox, oy);
    sky();
    hills();
    ground();
    flag();
    star(state);
    for (const body of state.bodies) {
      if (body.dead || body.kind === 'ground') continue;
      drawBody(body);
    }
    explosions(state);
    if (state.grab) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(state.grab.body.x, state.grab.body.y);
      ctx.lineTo(state.pointer.x, state.pointer.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (screen === SCREEN_TITLE) {
      overlay('CRASHYARD', [
        'Build towers, bridges and machines — then knock them down.',
        'Click or press Space to play. Best score: ' + best,
      ]);
    } else if (screen === SCREEN_PAUSED) {
      overlay('PAUSED', ['Press P or Space to keep playing.']);
    } else if (screen === SCREEN_WIN || state.won) {
      banner('★ You win! ★  Score ' + state.score, state.message);
    } else if (state.message) {
      banner(state.message, null);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  /** Convert a client (mouse) position into playfield coordinates. */
  function toField(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / FIELD.width, rect.height / FIELD.height);
    const ox = (rect.width - FIELD.width * scale) / 2;
    const oy = (rect.height - FIELD.height * scale) / 2;
    return {
      x: (clientX - rect.left - ox) / scale,
      y: (clientY - rect.top - oy) / scale,
    };
  }

  return { draw, resize, toField };
}
