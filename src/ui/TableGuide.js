// Clip the arena in table coordinates. This lets the overview show the
// actual trapezoid in sight, even when all four screen edges cut the board.
export function visibleArea(m,bounds={width:1.5,height:1}) {
  const w=bounds.width/2,h=bounds.height/2;
  let poly=[[-w,-h],[w,-h],[w,h],[-w,h]];
  for (const [row, sign] of [
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [2, 1],
    [2, -1],
  ]) {
    const depth = ([x, z]) =>
      x * (m[3] + sign * m[row]) + z * (m[11] + sign * m[row + 8]) + m[15] + sign * m[row + 12];
    const next = [];
    poly.forEach((p, i) => {
      const q = poly[(i + 1) % poly.length],
        a = depth(p),
        b = depth(q);
      if (a >= 0) next.push(p);
      if (a < 0 !== b < 0) next.push(p.map((v, j) => v + ((q[j] - v) * a) / (a - b)));
    });
    poly = next;
  }
  return poly;
}
export function inFrame(p, returning = false) {
  const margin = returning ? 0.06 : 0;
  return p.x >= margin && p.x <= 1 - margin && p.y >= margin && p.y <= 1 - margin;
}
export class TableGuide {
  constructor(game) {
    this.game = game;
    this.canvas = document.getElementById('overview');
    this.ctx = this.canvas.getContext('2d');
    this.status = document.getElementById('lock-status');
    this.arrow = document.getElementById('castle-direction');
    this.enabled = true;
    this.lastDraw = -Infinity;
  }
  update(now) {
    const { trackingCenter: p, points, trackedCamera } = this.game.surfaceTracker;
    if (!p) return;
    const outside = this.game.gameState === 'framing';
    const cropped = points.some((q) => !inFrame(q));
    const label = cropped ? 'Masa izleniyor · Yakın' : 'Masa izleniyor';
    if (this.status.textContent !== label) this.status.textContent = label;
    if (outside) {
      const angle = Math.atan2((p.y - 0.5) * innerHeight, (p.x - 0.5) * innerWidth);
      this.arrow.style.transform = 'rotate(' + angle + 'rad)';
    }
    this.canvas.hidden = !cropped || !this.enabled;
    if (this.canvas.hidden || now - this.lastDraw < 65) return;
    this.lastDraw = now;
    const bounds=this.game.surfaceTracker.tableBounds;
    const poly = visibleArea(trackedCamera.projectionMatrix.elements,bounds);
    const scale=Math.min(222/bounds.width,148/bounds.height),w=bounds.width*scale/2,h=bounds.height*scale/2;
    const c = this.ctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, 240, 166);
    c.translate(120, 83);
    c.lineWidth = 3;
    c.strokeStyle = '#8bafbc';
    c.fillStyle = '#18344a';
    c.fillRect(-w,-h,w*2,h*2);
    c.strokeRect(-w,-h,w*2,h*2);
    c.fillStyle = '#338e86';
    c.strokeStyle = '#a3ffec';
    c.beginPath();
    for (const [x, z] of poly) c.lineTo(x * scale, z * scale);
    c.closePath();
    c.fill();
    c.stroke();
    c.fillStyle = '#ffd079';
    c.strokeStyle = '#402e28';
    c.beginPath();
    for (const [x, y] of [
      [-16, 13],
      [-16, -14],
      [-9, -14],
      [-9, -6],
      [-4, -6],
      [-4, -14],
      [4, -14],
      [4, -6],
      [9, -6],
      [9, -14],
      [16, -14],
      [16, 13],
    ])
      c.lineTo(x, y);
    c.closePath();
    c.fill();
    c.stroke();
    for (const enemy of this.game.enemyManager.enemies) {
      if (enemy.isDead) continue;
      const { x, z } = enemy.position;
      c.beginPath();
      c.arc(x * scale, z * scale, enemy.kind === 'boss' ? 10 : 6, 0, Math.PI * 2);
      c.fillStyle = enemy.kind === 'boss' ? '#ffa8ff' : '#ff7066';
      c.fill();
      c.stroke();
    }
  }
}
