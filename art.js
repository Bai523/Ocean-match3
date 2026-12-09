// art.js — 美術負責的檔案：海洋生物造型、棋盤背景、消除特效、浮動文字、道具外觀與發動特效
// 介面約定請見 INTERFACE.md。game.js 只會呼叫 window.Art 上列出的函式。
// 主題：海洋生物。六種生物的顏色與輪廓都不同（橫寬的螃蟹、橫長的魚、星形海星、
// 圓殼加四鰭的海龜、圓頂加細觸手的水母、大頭加粗捲腳的章魚），色弱玩家靠輪廓也能分辨。

window.Art = (() => {
  const COLOR_COUNT = 6;
  const TAU = Math.PI * 2;
  const INK = '#0b2547';     // 統一的深海藍描邊色

  const palette = [
    { name: '紅', animal: 'crab',     base: '#ff5d55', light: '#ffb4a8', dark: '#b32a35' },
    { name: '橙', animal: 'fish',     base: '#ff8c1f', light: '#ffc98a', dark: '#bf5200' },
    { name: '黃', animal: 'star',     base: '#ffd23d', light: '#fff2a6', dark: '#c48f00' },
    { name: '綠', animal: 'turtle',   base: '#3fcf7a', light: '#b0f2c8', dark: '#17803f' },
    { name: '藍', animal: 'jelly',    base: '#59b6ff', light: '#c9e8ff', dark: '#2565c4' },
    { name: '紫', animal: 'octopus',  base: '#b46dff', light: '#e0c6ff', dark: '#6b2fc2' },
  ];
  const RAINBOW = palette.map((p) => p.base);
  const PEARL = ['#ffe3f1', '#d9f3ff', '#e9ffe0', '#fff5d1', '#efe0ff', '#ffe3f1'];

  function starPath(ctx, cx, cy, ro, ri, n, rot) {
    for (let i = 0; i < n * 2; i++) {
      const a = rot + Math.PI / n * i;
      const rr = i % 2 ? ri : ro;
      const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr;
      i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    }
    ctx.closePath();
  }

  // 棋盤背景：深海藍底、淡青色格子
  function drawBoard(ctx, x0, y0, cell, rows, cols) {
    const w = cols * cell, h = rows * cell;
    const g = ctx.createLinearGradient(0, y0, 0, y0 + h);
    g.addColorStop(0, 'rgba(8, 60, 110, 0.62)');
    g.addColorStop(1, 'rgba(4, 28, 66, 0.72)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(x0 - 6, y0 - 6, w + 12, h + 12, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(150, 235, 255, 0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = (r + c) % 2 ? 'rgba(160,230,255,0.08)' : 'rgba(160,230,255,0.16)';
        ctx.beginPath();
        ctx.roundRect(x0 + c * cell + 2, y0 + r * cell + 2, cell - 4, cell - 4, 9);
        ctx.fill();
      }
    }
  }

  // ---- 海洋生物 ----
  // 每種生物都畫在單位座標裡（半徑約 1），再縮放到格子大小
  const LW = 0.09;

  // 受傷外觀（使用者指定：要有「QQ」的可愛感，不要眼皮下垂的疲憊眼）：畫怪物時設定 TIRED（0~1），
  // 共用的 eye() 會畫成水汪汪的淚眼——眼睛下半部積著一汪會晃的淚水、多一顆小亮點、一滴眼淚從眼角滑下來。
  // EYE_USED：這一次畫怪物時有沒有用到共用眼睛（沒有的話由 drawMonster 在頭旁邊加一滴可愛的汗珠）；MTIME：眼淚動畫用的時間。
  let TIRED = 0, EYE_USED = false, MTIME = 0;
  function eye(ctx, x, y, s) {
    EYE_USED = true;
    eyeBase(ctx, x, y, s);
    if (TIRED > 0.01) drawTearyEye(ctx, x, y, s, TIRED);
  }
  function drawTearyEye(ctx, x, y, s, w) {
    ctx.save();
    // 眼睛裡積著的淚水（下半部，水面輕輕晃動）
    ctx.globalAlpha = 1;
    ctx.save();
    ctx.beginPath(); ctx.arc(x, y, s * 0.96, 0, TAU); ctx.clip();
    const lvl = y + s * (0.42 - 0.22 * w) + Math.sin(MTIME * 3.2 + x * 7) * s * 0.06;
    ctx.globalAlpha = 0.55 * w;
    ctx.fillStyle = '#8fd8ff';
    ctx.beginPath();
    ctx.moveTo(x - s, lvl);
    ctx.quadraticCurveTo(x, lvl - s * 0.16 * Math.sin(MTIME * 2.6 + x * 5), x + s, lvl);
    ctx.lineTo(x + s, y + s); ctx.lineTo(x - s, y + s); ctx.closePath(); ctx.fill();
    ctx.restore();
    // 多一顆小亮點，眼睛看起來水汪汪
    ctx.globalAlpha = 0.95 * w;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(x - s * 0.28, y + s * 0.34, s * 0.13, 0, TAU); ctx.fill();
    // 眼淚從眼角滑下來（約 1.6 秒一滴）
    const p = (MTIME * 0.62 + Math.abs(x) * 3.1) % 1;
    const tx = x + s * 0.62, ty = y + s * (0.7 + p * 1.5), tr = s * 0.24 * (1 - p * 0.25);
    ctx.globalAlpha = w * Math.min(1, (1 - p) * 2.5) * Math.min(1, p * 8);
    ctx.fillStyle = '#7fd0ff';
    ctx.strokeStyle = INK;
    ctx.lineWidth = LW * 0.35;
    ctx.beginPath();
    ctx.moveTo(tx, ty - tr * 1.6);
    ctx.quadraticCurveTo(tx + tr, ty - tr * 0.2, tx, ty + tr);
    ctx.quadraticCurveTo(tx - tr, ty - tr * 0.2, tx, ty - tr * 1.6);
    ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  // 自己畫眼睛的怪物（鯊魚、頭目、水母等）受傷時：額頭（左上方輪廓上）冒一滴卡通汗珠，會輕輕上下晃（單位座標，和怪物一起轉）
  function drawSweatDrop(ctx, type, w) {
    const b = monsterBounds(type);
    const k = (MONSTERS[type] || {}).scale || 1;
    const u = 0.62 * k;                         // size 單位 → 怪物座標單位
    const xs = -0.3 * k;                        // 大多數怪物面向左：額頭在中心左上方
    const top = b.colTop?.(xs) ?? b.top;
    const x = xs / u, y = top / u + 0.05 + Math.sin(MTIME * 2.4) * 0.025, r = 0.085;
    ctx.save();
    ctx.globalAlpha = w;
    ctx.fillStyle = '#9fe0ff';
    ctx.strokeStyle = INK;
    ctx.lineWidth = LW * 0.5;
    ctx.beginPath();
    ctx.moveTo(x, y - r * 1.9);
    ctx.quadraticCurveTo(x + r * 1.15, y - r * 0.1, x, y + r);
    ctx.quadraticCurveTo(x - r * 1.15, y - r * 0.1, x, y - r * 1.9);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(x - r * 0.35, y - r * 0.2, r * 0.18, r * 0.32, -0.3, 0, TAU); ctx.fill();
    ctx.restore();
  }
  function eyeBase(ctx, x, y, s) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y, s, 0, TAU);
    ctx.fill();
    ctx.lineWidth = LW * 0.6;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(x + s * 0.12, y + s * 0.12, s * 0.58, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x + s * 0.3, y - s * 0.12, s * 0.22, 0, TAU);
    ctx.fill();
  }

  function smile(ctx, x, y, w) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = LW * 0.7;
    ctx.beginPath();
    ctx.arc(x, y - w * 0.4, w, 0.25 * Math.PI, 0.75 * Math.PI);
    ctx.stroke();
  }

  function blush(ctx, x, y) {
    ctx.fillStyle = 'rgba(255,120,160,0.5)';
    ctx.beginPath();
    ctx.ellipse(x, y, 0.1, 0.06, 0, 0, TAU);
    ctx.fill();
  }

  function bodyGrad(ctx, p, x, y, rad) {
    const g = ctx.createRadialGradient(x - rad * 0.35, y - rad * 0.45, rad * 0.05, x, y, rad * 1.15);
    g.addColorStop(0, p.light);
    g.addColorStop(0.5, p.base);
    g.addColorStop(1, p.dark);
    return g;
  }

  // 粗線條：先畫深色外框，再畫顏色
  function thickStroke(ctx, path, w, color) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = w + LW * 1.4;
    ctx.stroke(path);
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.stroke(path);
  }

  function drawCrab(ctx, p, t) {
    const snap = Math.sin(t * 3) * 0.12;
    // 腳
    ctx.strokeStyle = INK;
    ctx.lineWidth = LW * 1.3;
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(s * 0.5, 0.28 + i * 0.12);
        ctx.lineTo(s * 0.86, 0.3 + i * 0.17);
        ctx.lineTo(s * 0.96, 0.52 + i * 0.14);
        ctx.stroke();
      }
    }
    // 手臂與大螯
    for (const s of [-1, 1]) {
      const arm = new Path2D();
      arm.moveTo(s * 0.42, 0.05);
      arm.quadraticCurveTo(s * 0.78, -0.12, s * 0.72, -0.42);
      thickStroke(ctx, arm, 0.17, p.base);
      ctx.save();
      ctx.translate(s * 0.7, -0.62);
      ctx.rotate(s * (0.25 + snap));
      ctx.beginPath();
      ctx.moveTo(0, -0.02);
      ctx.arc(0, 0, 0.3, -Math.PI / 2 + 0.42, -Math.PI / 2 - 0.42 + TAU);
      ctx.closePath();
      ctx.fillStyle = bodyGrad(ctx, p, 0, 0, 0.3);
      ctx.fill();
      ctx.lineWidth = LW;
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.restore();
    }
    // 眼柄
    ctx.strokeStyle = INK;
    ctx.lineWidth = LW;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(s * 0.18, 0.0);
      ctx.lineTo(s * 0.24, -0.3);
      ctx.stroke();
    }
    // 身體
    ctx.beginPath();
    ctx.ellipse(0, 0.28, 0.72, 0.46, 0, 0, TAU);
    ctx.fillStyle = bodyGrad(ctx, p, 0, 0.28, 0.72);
    ctx.fill();
    ctx.lineWidth = LW;
    ctx.strokeStyle = INK;
    ctx.stroke();
    eye(ctx, -0.24, -0.38, 0.16);
    eye(ctx, 0.24, -0.38, 0.16);
    blush(ctx, -0.38, 0.32);
    blush(ctx, 0.38, 0.32);
    smile(ctx, 0, 0.36, 0.16);
  }

  function drawFish(ctx, p, t) {
    const wag = Math.sin(t * 5) * 0.18;
    ctx.translate(0.1, 0);
    // 尾鰭
    ctx.save();
    ctx.translate(-0.64, 0.04);
    ctx.rotate(wag);
    ctx.beginPath();
    ctx.moveTo(0.08, 0);
    ctx.quadraticCurveTo(-0.15, -0.18, -0.4, -0.5);
    ctx.quadraticCurveTo(-0.26, 0, -0.4, 0.5);
    ctx.quadraticCurveTo(-0.15, 0.18, 0.08, 0);
    ctx.closePath();
    ctx.fillStyle = p.base;
    ctx.fill();
    ctx.lineWidth = LW;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.restore();
    // 背鰭、腹鰭
    for (const fin of [
      [[-0.38, -0.36], [-0.1, -0.88], [0.28, -0.42]],
      [[-0.12, 0.46], [0.02, 0.78], [0.2, 0.46]],
    ]) {
      ctx.beginPath();
      ctx.moveTo(...fin[0]);
      ctx.quadraticCurveTo(...fin[1], ...fin[2]);
      ctx.closePath();
      ctx.fillStyle = p.base;
      ctx.fill();
      ctx.lineWidth = LW;
      ctx.strokeStyle = INK;
      ctx.stroke();
    }
    // 身體
    const body = new Path2D();
    body.ellipse(0, 0.04, 0.72, 0.5, 0, 0, TAU);
    ctx.fillStyle = bodyGrad(ctx, p, 0, 0.04, 0.72);
    ctx.fill(body);
    // 白色條紋
    ctx.save();
    ctx.clip(body);
    for (const [x, w] of [[0.3, 0.11], [-0.25, 0.1], [-0.66, 0.07]]) {
      ctx.beginPath();
      ctx.ellipse(x, 0.04, w, 0.62, 0, 0, TAU);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.lineWidth = LW * 0.7;
      ctx.strokeStyle = INK;
      ctx.stroke();
    }
    ctx.restore();
    ctx.lineWidth = LW;
    ctx.strokeStyle = INK;
    ctx.stroke(body);
    // 胸鰭
    ctx.beginPath();
    ctx.ellipse(0.04, 0.2, 0.14, 0.08, 0.6, 0, TAU);
    ctx.fillStyle = p.light;
    ctx.fill();
    ctx.lineWidth = LW * 0.6;
    ctx.stroke();
    eye(ctx, 0.48, -0.08, 0.15);
    blush(ctx, 0.5, 0.17);
    ctx.strokeStyle = INK;
    ctx.lineWidth = LW * 0.7;
    ctx.beginPath();
    ctx.arc(0.6, 0.12, 0.08, 0.1 * Math.PI, 0.6 * Math.PI);
    ctx.stroke();
  }

  function drawStar(ctx, p, t) {
    ctx.rotate(Math.sin(t * 2) * 0.1);
    ctx.lineJoin = 'round';
    ctx.beginPath();
    starPath(ctx, 0, 0.04, 0.8, 0.4, 5, -Math.PI / 2);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.3 + LW * 2;
    ctx.stroke();
    ctx.strokeStyle = p.base;
    ctx.lineWidth = 0.3;
    ctx.stroke();
    ctx.fillStyle = bodyGrad(ctx, p, 0, 0.04, 0.85);
    ctx.fill();
    // 小斑點
    ctx.fillStyle = p.light;
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + TAU / 5 * i;
      for (const d of [0.5, 0.72]) {
        ctx.beginPath();
        ctx.arc(Math.cos(a) * d, 0.04 + Math.sin(a) * d, d === 0.5 ? 0.06 : 0.045, 0, TAU);
        ctx.fill();
      }
    }
    eye(ctx, -0.15, -0.02, 0.12);
    eye(ctx, 0.15, -0.02, 0.12);
    blush(ctx, -0.26, 0.16);
    blush(ctx, 0.26, 0.16);
    smile(ctx, 0, 0.17, 0.1);
  }

  function drawTurtle(ctx, p, t) {
    const paddle = Math.sin(t * 4) * 0.25;
    ctx.lineWidth = LW;
    ctx.strokeStyle = INK;
    // 四隻鰭
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(s * 0.64, -0.36, 0.34, 0.15, s * (-0.55 + paddle), 0, TAU);
      ctx.fillStyle = p.base;
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(s * 0.52, 0.6, 0.22, 0.12, s * (0.6 - paddle * 0.6), 0, TAU);
      ctx.fill();
      ctx.stroke();
    }
    // 尾巴
    ctx.beginPath();
    ctx.moveTo(-0.08, 0.7);
    ctx.lineTo(0, 0.92);
    ctx.lineTo(0.08, 0.7);
    ctx.closePath();
    ctx.fillStyle = p.base;
    ctx.fill();
    ctx.stroke();
    // 頭
    ctx.beginPath();
    ctx.arc(0, -0.7, 0.27, 0, TAU);
    ctx.fillStyle = bodyGrad(ctx, p, 0, -0.7, 0.3);
    ctx.fill();
    ctx.stroke();
    // 殼
    ctx.beginPath();
    ctx.ellipse(0, 0.08, 0.62, 0.66, 0, 0, TAU);
    const g = ctx.createRadialGradient(-0.2, -0.15, 0.05, 0, 0.08, 0.75);
    g.addColorStop(0, '#9be07a');
    g.addColorStop(0.55, '#3e9a45');
    g.addColorStop(1, '#1f6130');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = LW;
    ctx.stroke();
    // 殼紋：中央六角形加放射線
    const hex = [];
    for (let i = 0; i < 6; i++) {
      const a = Math.PI / 3 * i + Math.PI / 6;
      hex.push([Math.cos(a) * 0.24, 0.08 + Math.sin(a) * 0.26]);
    }
    ctx.strokeStyle = 'rgba(11,37,71,0.7)';
    ctx.lineWidth = LW * 0.6;
    ctx.beginPath();
    hex.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fillStyle = 'rgba(210,255,170,0.35)';
    ctx.fill();
    ctx.stroke();
    for (const [x, y] of hex) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x * 2.45, 0.08 + (y - 0.08) * 2.4);
      ctx.stroke();
    }
    eye(ctx, -0.11, -0.76, 0.085);
    eye(ctx, 0.11, -0.76, 0.085);
    smile(ctx, 0, -0.62, 0.07);
  }

  function drawJelly(ctx, p, t) {
    ctx.translate(0, Math.sin(t * 2.5) * 0.05 - 0.05);
    // 觸手
    for (let i = 0; i < 4; i++) {
      const x0 = -0.45 + i * 0.3;
      const path = new Path2D();
      path.moveTo(x0, 0.12);
      for (let k = 1; k <= 8; k++) {
        const y = 0.12 + k * 0.1;
        path.lineTo(x0 + Math.sin(k * 0.9 + t * 4 + i * 1.3) * 0.07, y);
      }
      thickStroke(ctx, path, 0.09, p.light);
    }
    // 傘
    const bell = new Path2D();
    bell.moveTo(-0.84, 0.16);
    bell.bezierCurveTo(-0.86, -0.85, 0.86, -0.85, 0.84, 0.16);
    const n = 5;
    for (let i = 0; i < n; i++) {
      const xa = 0.84 - (1.68 / n) * i, xb = 0.84 - (1.68 / n) * (i + 1);
      bell.quadraticCurveTo((xa + xb) / 2, 0.34, xb, 0.16);
    }
    bell.closePath();
    ctx.fillStyle = bodyGrad(ctx, p, 0, -0.25, 0.85);
    ctx.fill(bell);
    ctx.lineWidth = LW;
    ctx.strokeStyle = INK;
    ctx.stroke(bell);
    // 傘頂亮光與花紋
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = LW * 0.9;
    ctx.beginPath();
    ctx.arc(0, -0.08, 0.6, 1.15 * Math.PI, 1.45 * Math.PI);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    for (const x of [-0.5, 0.5]) {
      ctx.beginPath();
      ctx.arc(x, -0.05, 0.07, 0, TAU);
      ctx.fill();
    }
    eye(ctx, -0.2, -0.16, 0.12);
    eye(ctx, 0.2, -0.16, 0.12);
    blush(ctx, -0.36, 0.0);
    blush(ctx, 0.36, 0.0);
    smile(ctx, 0, 0.0, 0.09);
  }

  function drawOctopus(ctx, p, t) {
    // 粗捲腳
    const legs = [[-0.5, -0.98, 0.62], [-0.18, -0.42, 0.95], [0.18, 0.42, 0.95], [0.5, 0.98, 0.62]];
    legs.forEach(([bx, ex, ey], i) => {
      const wig = Math.sin(t * 3 + i * 1.7) * 0.06;
      const path = new Path2D();
      path.moveTo(bx, 0.2);
      path.quadraticCurveTo(bx * 1.25, ey, ex + wig, ey - 0.08);
      // 腳尖往內捲
      const s = Math.sign(ex);
      path.quadraticCurveTo(ex + wig + s * 0.02, ey - 0.26, ex + wig - s * 0.14, ey - 0.2);
      thickStroke(ctx, path, 0.17, p.base);
      ctx.fillStyle = p.light;
      ctx.beginPath();
      ctx.arc((bx + ex) / 2 + bx * 0.15, 0.62, 0.04, 0, TAU);
      ctx.fill();
    });
    // 大頭
    ctx.beginPath();
    ctx.ellipse(0, -0.2, 0.68, 0.64, 0, 0, TAU);
    ctx.fillStyle = bodyGrad(ctx, p, 0, -0.2, 0.7);
    ctx.fill();
    ctx.lineWidth = LW;
    ctx.strokeStyle = INK;
    ctx.stroke();
    // 頭上斑點
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    for (const [x, y, r] of [[-0.32, -0.55, 0.08], [-0.12, -0.66, 0.05], [0.36, -0.5, 0.06]]) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
    }
    eye(ctx, -0.25, -0.12, 0.17);
    eye(ctx, 0.25, -0.12, 0.17);
    blush(ctx, -0.42, 0.1);
    blush(ctx, 0.42, 0.1);
    // 小嘴（圓圓的 o）
    ctx.strokeStyle = INK;
    ctx.lineWidth = LW * 0.7;
    ctx.beginPath();
    ctx.ellipse(0, 0.14, 0.06, 0.05, 0, 0, TAU);
    ctx.stroke();
  }

  const ANIMALS = { crab: drawCrab, fish: drawFish, star: drawStar, turtle: drawTurtle, jelly: drawJelly, octopus: drawOctopus };

  // 畫一隻生物。R ≈ 生物半徑；phase 讓每格動作錯開
  function drawCreature(ctx, p, cx, cy, R, time, phase = 0, shadow = true) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(R, R);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    if (shadow) {
      ctx.fillStyle = 'rgba(0,10,40,0.28)';
      ctx.beginPath();
      ctx.ellipse(0, 0.98, 0.66, 0.12, 0, 0, TAU);
      ctx.fill();
    }
    ANIMALS[p.animal](ctx, p, time + phase);
    ctx.restore();
  }

  // 道具外圍的柔光（呼吸）
  function drawAura(ctx, cx, cy, r, color, pulse) {
    const g = ctx.createRadialGradient(cx, cy, r * 0.6, cx, cy, r * 1.45);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.save();
    ctx.globalAlpha *= 0.35 + 0.3 * pulse;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.45, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  // 橫／直消除：生物身上有三條白色水流紋，兩端有會往外推的箭頭
  function drawLine(ctx, p, cx, cy, r, size, horiz, time, pulse, phase) {
    drawAura(ctx, cx, cy, r, p.light, pulse);
    drawCreature(ctx, p, cx, cy, r * 1.05, time, phase);

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.05, 0, TAU);
    ctx.clip();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = r * 0.13;
    ctx.lineCap = 'round';
    for (const k of [-0.45, 0, 0.45]) {
      ctx.beginPath();
      for (let i = 0; i <= 12; i++) {
        const u = -1.1 + i * (2.2 / 12);
        const w = Math.sin(u * 5 + time * 6) * 0.06;
        const a = cx + (horiz ? u : k + w) * r, b = cy + (horiz ? k + w : u) * r;
        i ? ctx.lineTo(a, b) : ctx.moveTo(a, b);
      }
      ctx.stroke();
    }
    ctx.restore();

    // 箭頭
    const push = size * 0.035 * (0.5 + 0.5 * Math.sin(time * 7));
    const d = size * 0.43 + push;
    const ah = size * 0.1, aw = size * 0.08;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1, size * 0.025);
    ctx.lineJoin = 'round';
    for (const s of [-1, 1]) {
      ctx.beginPath();
      if (horiz) {
        const tx = cx + s * d;
        ctx.moveTo(tx, cy);
        ctx.lineTo(tx - s * aw, cy - ah);
        ctx.lineTo(tx - s * aw, cy + ah);
      } else {
        const ty = cy + s * d;
        ctx.moveTo(cx, ty);
        ctx.lineTo(cx - ah, ty - s * aw);
        ctx.lineTo(cx + ah, ty - s * aw);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.fill();
    }
  }

  // 炸彈 → 海底水雷：生物色的刺球，刺尖的燈會閃，中間圓窗裡是生物本身
  function drawBomb(ctx, p, cx, cy, r, size, time, pulse, phase) {
    const R = r * 0.9;
    const blink = Math.sin(time * 8) > 0 ? 1 : 0.35;
    // 刺
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.sin(time * 1.5) * 0.08);
    for (let i = 0; i < 8; i++) {
      const a = TAU / 8 * i + Math.PI / 8;
      const ux = Math.cos(a), uy = Math.sin(a);
      ctx.strokeStyle = INK;
      ctx.lineWidth = R * 0.26;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ux * R * 0.8, uy * R * 0.8);
      ctx.lineTo(ux * R * 1.18, uy * R * 1.18);
      ctx.stroke();
      ctx.strokeStyle = p.dark;
      ctx.lineWidth = R * 0.14;
      ctx.stroke();
      // 刺尖燈
      ctx.save();
      if (blink > 0.5) {
        ctx.shadowColor = '#fff27a';
        ctx.shadowBlur = size * 0.12;
      }
      ctx.fillStyle = blink > 0.5 ? '#fff27a' : '#c9a63a';
      ctx.beginPath();
      ctx.arc(ux * R * 1.2, uy * R * 1.2, R * 0.12, 0, TAU);
      ctx.fill();
      ctx.lineWidth = R * 0.05;
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.restore();
    }
    // 球身
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, TAU);
    const g = ctx.createRadialGradient(-R * 0.4, -R * 0.4, R * 0.1, 0, 0, R * 1.1);
    g.addColorStop(0, p.light);
    g.addColorStop(0.45, p.base);
    g.addColorStop(1, '#1a2550');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = Math.max(1, size * 0.03);
    ctx.strokeStyle = INK;
    ctx.stroke();
    // 圓窗
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.68, 0, TAU);
    ctx.fillStyle = 'rgba(230,250,255,0.9)';
    ctx.fill();
    ctx.lineWidth = Math.max(1, size * 0.025);
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.restore();
    drawCreature(ctx, p, cx, cy, R * 0.55, time, phase, false);
    // 窗玻璃反光
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath();
    ctx.ellipse(cx - R * 0.3, cy - R * 0.38, R * 0.2, R * 0.08, -0.7, 0, TAU);
    ctx.fill();
  }

  // 雷射：生物 + 往四方射出的十字光芒 + 虛線瞄準環
  function drawLaser(ctx, p, cx, cy, r, size, time, pulse, phase) {
    drawAura(ctx, cx, cy, r, p.light, pulse);
    // 瞄準環（轉動的虛線）
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = Math.max(1.5, size * 0.03);
    ctx.setLineDash([size * 0.08, size * 0.06]);
    ctx.lineDashOffset = -time * size * 0.3;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.18, 0, TAU);
    ctx.stroke();
    ctx.restore();
    drawCreature(ctx, p, cx, cy, r * 0.98, time, phase);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const len = size * (0.46 + 0.04 * pulse);
    const w = size * (0.08 + 0.03 * pulse);
    for (const horiz of [true, false]) {
      const g = horiz
        ? ctx.createLinearGradient(cx - len, cy, cx + len, cy)
        : ctx.createLinearGradient(cx, cy - len, cx, cy + len);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.2, p.light);
      g.addColorStop(0.35, 'rgba(255,255,255,0.15)');
      g.addColorStop(0.65, 'rgba(255,255,255,0.15)');
      g.addColorStop(0.8, p.light);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      if (horiz) {
        ctx.moveTo(cx - len, cy);
        ctx.lineTo(cx, cy - w / 2);
        ctx.lineTo(cx + len, cy);
        ctx.lineTo(cx, cy + w / 2);
      } else {
        ctx.moveTo(cx, cy - len);
        ctx.lineTo(cx + w / 2, cy);
        ctx.lineTo(cx, cy + len);
        ctx.lineTo(cx - w / 2, cy);
      }
      ctx.closePath();
      ctx.fill();
    }
    // 四個方向末端的亮點
    ctx.fillStyle = '#ffffff';
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      ctx.beginPath();
      starPath(ctx, cx + dx * size * 0.4, cy + dy * size * 0.4, size * 0.07 * (0.7 + 0.3 * pulse), size * 0.02, 4, 0);
      ctx.fill();
    }
    ctx.restore();
  }

  // 彩虹 → 七彩珍珠：粉色扇貝打開，中間是會流轉七彩光澤的大珍珠
  function drawRainbow(ctx, cx, cy, r, size, time, pulse) {
    const R = r * 0.88;
    drawAura(ctx, cx, cy, R, '#ffffff', pulse);
    const hy = cy + R * 0.7;   // 貝殼鉸鏈位置
    // 上殼（扇形，有放射紋）
    const ribs = 7;
    const a0 = Math.PI + 0.32, a1 = TAU - 0.32;
    const shell = new Path2D();
    shell.moveTo(cx, hy);
    for (let i = 0; i < ribs; i++) {
      const aa = a0 + (a1 - a0) * (i / ribs), ab = a0 + (a1 - a0) * ((i + 1) / ribs);
      const am = (aa + ab) / 2;
      const rr = R * 1.38;
      if (i === 0) shell.lineTo(cx + Math.cos(aa) * rr, hy + Math.sin(aa) * rr);
      shell.quadraticCurveTo(cx + Math.cos(am) * rr * 1.12, hy + Math.sin(am) * rr * 1.12,
        cx + Math.cos(ab) * rr, hy + Math.sin(ab) * rr);
    }
    shell.closePath();
    const sg = ctx.createRadialGradient(cx, hy, R * 0.2, cx, hy, R * 1.6);
    sg.addColorStop(0, '#fff4f8');
    sg.addColorStop(0.6, '#ffc4dc');
    sg.addColorStop(1, '#ff8fbd');
    ctx.fillStyle = sg;
    ctx.fill(shell);
    ctx.lineWidth = Math.max(1, size * 0.03);
    ctx.strokeStyle = INK;
    ctx.stroke(shell);
    ctx.strokeStyle = 'rgba(200,70,130,0.55)';
    ctx.lineWidth = Math.max(1, size * 0.018);
    for (let i = 1; i < ribs; i++) {
      const aa = a0 + (a1 - a0) * (i / ribs);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(aa) * R * 0.3, hy + Math.sin(aa) * R * 0.3);
      ctx.lineTo(cx + Math.cos(aa) * R * 1.4, hy + Math.sin(aa) * R * 1.4);
      ctx.stroke();
    }
    // 下殼
    ctx.beginPath();
    ctx.ellipse(cx, hy - R * 0.02, R * 0.95, R * 0.3, 0, 0, Math.PI);
    ctx.closePath();
    ctx.fillStyle = '#ffb0d0';
    ctx.fill();
    ctx.lineWidth = Math.max(1, size * 0.03);
    ctx.strokeStyle = INK;
    ctx.stroke();

    // 珍珠
    const px = cx, py = cy + R * 0.18, pr = R * 0.62;
    ctx.save();
    ctx.shadowColor = 'rgba(255,255,255,0.9)';
    ctx.shadowBlur = size * (0.1 + 0.1 * pulse);
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, TAU);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();
    const cg = ctx.createConicGradient(time * 1.5, px, py);
    RAINBOW.forEach((c, i) => cg.addColorStop(i / RAINBOW.length, c));
    cg.addColorStop(1, RAINBOW[0]);
    ctx.save();
    ctx.globalAlpha *= 0.55;
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, TAU);
    ctx.fill();
    ctx.restore();
    const wg = ctx.createRadialGradient(px - pr * 0.35, py - pr * 0.4, 0, px, py, pr);
    wg.addColorStop(0, 'rgba(255,255,255,1)');
    wg.addColorStop(0.45, 'rgba(255,255,255,0.45)');
    wg.addColorStop(1, 'rgba(255,255,255,0.05)');
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, TAU);
    ctx.fill();
    ctx.lineWidth = Math.max(1, size * 0.02);
    ctx.strokeStyle = 'rgba(11,37,71,0.6)';
    ctx.stroke();

    // 閃爍星光
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = '#ffffff';
    const tw = 0.5 + 0.5 * Math.sin(time * 5);
    ctx.beginPath();
    starPath(ctx, px + pr * 0.45, py - pr * 0.5, pr * 0.55 * tw, pr * 0.08, 4, 0);
    ctx.fill();
    ctx.restore();
  }

  // ---- 海豚（原創小生物）----
  // 以 (x,y) 為中心、身長 L、面向 angle 畫一隻小海豚；wag = 尾巴擺動角度
  function drawDolphin(ctx, x, y, L, angle, wag, flip, sleepy, slim) { // sleepy = 閉眼；slim = 纖細體型（火箭）
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    if (flip) ctx.scale(1, -1);
    if (slim) ctx.scale(L * 1.12, L * 0.72); // 火箭：身體拉長變細
    else ctx.scale(L, L);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const OUT = '#16477e';
    const lw = 0.03;

    // 尾鰭（繞尾柄擺動）
    ctx.save();
    ctx.translate(-0.38, 0.01);
    ctx.rotate(wag);
    ctx.beginPath();
    ctx.moveTo(0.02, 0);
    ctx.quadraticCurveTo(-0.08, -0.04, -0.17, -0.15);
    ctx.quadraticCurveTo(-0.12, -0.02, -0.12, 0);
    ctx.quadraticCurveTo(-0.12, 0.02, -0.17, 0.15);
    ctx.quadraticCurveTo(-0.08, 0.04, 0.02, 0);
    ctx.closePath();
    ctx.fillStyle = '#2f8fe4';
    ctx.fill();
    ctx.lineWidth = lw; ctx.strokeStyle = OUT; ctx.stroke();
    ctx.restore();

    // 背鰭
    ctx.beginPath();
    ctx.moveTo(0.02, -0.22);
    ctx.quadraticCurveTo(-0.06, -0.36, -0.16, -0.38);
    ctx.quadraticCurveTo(-0.11, -0.28, -0.14, -0.17);
    ctx.closePath();
    ctx.fillStyle = '#2f8fe4';
    ctx.fill();
    ctx.lineWidth = lw; ctx.strokeStyle = OUT; ctx.stroke();

    // 身體
    const body = new Path2D();
    body.moveTo(0.5, 0.05);
    body.quadraticCurveTo(0.44, -0.03, 0.33, -0.07);
    body.bezierCurveTo(0.3, -0.27, 0.02, -0.29, -0.2, -0.15);
    body.quadraticCurveTo(-0.32, -0.07, -0.4, -0.02);
    body.lineTo(-0.4, 0.04);
    body.quadraticCurveTo(-0.3, 0.09, -0.18, 0.15);
    body.bezierCurveTo(0.02, 0.25, 0.27, 0.21, 0.35, 0.09);
    body.quadraticCurveTo(0.43, 0.09, 0.5, 0.05);
    body.closePath();
    const g = ctx.createLinearGradient(0, -0.28, 0, 0.22);
    g.addColorStop(0, '#2f8fe4');
    g.addColorStop(0.6, '#6fd0ff');
    g.addColorStop(1, '#a9e8ff');
    ctx.fillStyle = g;
    ctx.fill(body);

    // 白肚子
    ctx.save();
    ctx.clip(body);
    ctx.fillStyle = '#f2fbff';
    ctx.beginPath();
    ctx.ellipse(0.12, 0.17, 0.36, 0.1, -0.08, 0, TAU);
    ctx.fill();
    // 背部亮光
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.ellipse(0.06, -0.17, 0.16, 0.035, -0.12, 0, TAU);
    ctx.fill();
    ctx.restore();
    ctx.lineWidth = lw; ctx.strokeStyle = OUT; ctx.stroke(body);

    // 胸鰭
    ctx.beginPath();
    ctx.moveTo(0.1, 0.1);
    ctx.quadraticCurveTo(0.02, 0.24, -0.06, 0.27);
    ctx.quadraticCurveTo(-0.03, 0.16, -0.02, 0.1);
    ctx.closePath();
    ctx.fillStyle = '#3d9ff0';
    ctx.fill();
    ctx.lineWidth = lw * 0.8; ctx.strokeStyle = OUT; ctx.stroke();

    // 腮紅
    ctx.fillStyle = 'rgba(255,130,170,0.55)';
    ctx.beginPath();
    ctx.ellipse(0.25, 0.03, 0.05, 0.03, 0, 0, TAU);
    ctx.fill();
    // 眼睛
    if (sleepy) { // 閉眼：向下彎的弧線
      ctx.strokeStyle = '#132a4a';
      ctx.lineWidth = lw * 0.9;
      ctx.beginPath();
      ctx.arc(0.24, -0.1, 0.04, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    } else {
    ctx.fillStyle = '#132a4a';
    ctx.beginPath();
    ctx.ellipse(0.24, -0.08, 0.04, 0.05, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0.252, -0.097, 0.016, 0, TAU);
    ctx.fill();
    }
    // 微笑
    ctx.strokeStyle = OUT;
    ctx.lineWidth = lw * 0.8;
    ctx.beginPath();
    ctx.moveTo(0.36, 0.06);
    ctx.quadraticCurveTo(0.41, 0.1, 0.46, 0.065);
    ctx.stroke();
    ctx.restore();
  }

  // 海豚道具：金色旋轉光芒徽章 + 上下浮動擺尾的海豚 + 泡泡
  function drawDolphinPiece(ctx, cx, cy, size, scale, time) {
    const R = size * 0.44 * scale;
    // 旋轉光芒
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(time * 0.8);
    ctx.fillStyle = 'rgba(255,205,70,0.6)';
    for (let i = 0; i < 12; i++) {
      ctx.rotate(TAU / 12);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(R * 1.15, -R * 0.12);
      ctx.lineTo(R * 1.15, R * 0.12);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // 海水圓徽章 + 金框
    const bg = ctx.createRadialGradient(cx, cy - R * 0.3, R * 0.1, cx, cy, R);
    bg.addColorStop(0, '#c9f4ff');
    bg.addColorStop(0.6, '#56c2f0');
    bg.addColorStop(1, '#1d6fb8');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.9, 0, TAU);
    ctx.fill();
    const ring = ctx.createConicGradient(time * 2, cx, cy);
    ring.addColorStop(0, '#fff3b0');
    ring.addColorStop(0.25, '#ffb800');
    ring.addColorStop(0.5, '#fff3b0');
    ring.addColorStop(0.75, '#ffb800');
    ring.addColorStop(1, '#fff3b0');
    ctx.strokeStyle = ring;
    ctx.lineWidth = Math.max(2, size * 0.06);
    ctx.stroke();

    // 波浪
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.9, 0, TAU);
    ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    const wy = cy + R * 0.45;
    ctx.moveTo(cx - R, wy);
    for (let i = 0; i <= 8; i++) {
      const xx = cx - R + (i / 8) * R * 2;
      ctx.lineTo(xx, wy + Math.sin(i * 1.6 + time * 4) * R * 0.06);
    }
    ctx.lineTo(cx + R, cy + R);
    ctx.lineTo(cx - R, cy + R);
    ctx.closePath();
    ctx.fill();

    // 泡泡
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = Math.max(1, size * 0.015);
    for (let i = 0; i < 3; i++) {
      const ph = (time * 0.6 + i / 3) % 1;
      const bx = cx + R * (0.45 - i * 0.12) + Math.sin(ph * 9 + i) * R * 0.05;
      const by = cy + R * 0.6 - ph * R * 1.4;
      ctx.beginPath();
      ctx.arc(bx, by, R * (0.06 + i * 0.02), 0, TAU);
      ctx.stroke();
    }
    ctx.restore();

    // 海豚（上下浮動、擺尾）
    const bob = Math.sin(time * 3) * size * 0.04;
    drawDolphin(ctx, cx - size * 0.02, cy + bob, size * 0.74 * scale,
      -0.15 + Math.sin(time * 3 + 1) * 0.08, Math.sin(time * 7) * 0.35, false);

    // 金色閃光
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = '#fff6c8';
    for (let i = 0; i < 2; i++) {
      const tw = Math.max(0, Math.sin(time * 4 + i * 2.2));
      const a = i * 2.6 + 0.6;
      ctx.beginPath();
      starPath(ctx, cx + Math.cos(a) * R * 0.95, cy + Math.sin(a) * R * 0.95, size * 0.1 * tw, size * 0.02, 4, 0);
      ctx.fill();
    }
    ctx.restore();
  }

  // 畫一個方塊。x,y 為該格左上角；opts: { scale, alpha, selected, hint, time }
  // kind: 'normal' | 'lineH' | 'lineV' | 'bomb' | 'laser' | 'rainbow'
  function drawPiece(ctx, color, kind = 'normal', x, y, size, opts = {}) {
    const p = palette[color] || palette[0];
    const scale = opts.scale ?? 1;
    if (scale <= 0) return;
    const time = opts.time || 0;
    const cx = x + size / 2, cy = y + size / 2;
    const hintK = opts.hint ? 1 + 0.08 * Math.sin(time * 8) : 1;
    let r = size * 0.36 * scale * hintK;
    const special = kind && kind !== 'normal';
    // 道具會輕微呼吸
    const phase = (cx * 0.013 + cy * 0.029) % TAU;  // 讓每格的小動作錯開
    const pulse = 0.5 + 0.5 * Math.sin(time * 4 + phase);
    if (special) r *= 1 + 0.04 * pulse;

    ctx.save();
    ctx.globalAlpha = opts.alpha ?? 1;

    if (opts.selected) {
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.roundRect(x + 3, y + 3, size - 6, size - 6, 10);
      ctx.fill();
    }

    switch (kind) {
      case 'lineH': drawLine(ctx, p, cx, cy, r, size, true, time, pulse, phase); break;
      case 'lineV': drawLine(ctx, p, cx, cy, r, size, false, time, pulse, phase); break;
      case 'bomb': drawBomb(ctx, p, cx, cy, r, size, time, pulse, phase); break;
      case 'laser': drawLaser(ctx, p, cx, cy, r, size, time, pulse, phase); break;
      case 'rainbow': drawRainbow(ctx, cx, cy, r, size, time, pulse); break;
      case 'dolphin':
        drawDolphinPiece(ctx, cx, cy, size, scale * hintK * (1 + 0.03 * pulse), time);
        break;
      default:
        drawCreature(ctx, p, cx, cy, r * 1.12, time, phase);
    }

    if (opts.hint) {
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(x + 4, y + 4, size - 8, size - 8, 10);
      ctx.stroke();
    }
    ctx.restore();
  }

  // ---- 消除特效（粒子） ----
  const particles = [];

  function addParticle(q) {
    q.t = 0;
    q.grav = q.grav ?? 1;
    particles.push(q);
  }

  // 某格被消除時呼叫。x,y 為該格中心
  function spawnClear(x, y, size, color) {
    const p = palette[color] || palette[0];
    bubbles(x, y, size, 6);
    for (let i = 0; i < 7; i++) {
      const a = Math.random() * TAU;
      const sp = size * (2 + Math.random() * 3);
      addParticle({
        x, y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - size * 2,
        life: 0.45 + Math.random() * 0.25,
        r: size * (0.04 + Math.random() * 0.05),
        color: Math.random() < 0.5 ? p.base : p.light,
      });
    }
  }

  // 往上飄、左右搖的泡泡
  function bubbles(x, y, size, n, spread = 0.5) {
    for (let i = 0; i < n; i++) {
      addParticle({
        x: x + (Math.random() - 0.5) * size * spread,
        y: y + (Math.random() - 0.5) * size * spread,
        vx: (Math.random() - 0.5) * size * 1.5,
        vy: -size * (0.8 + Math.random() * 1.6),
        life: 0.6 + Math.random() * 0.4,
        r: size * (0.05 + Math.random() * 0.08),
        color: '#ffffff', bubble: true, grav: -0.05, wob: Math.random() * TAU,
      });
    }
  }

  // 發光火花：拉長的亮線，往外飛
  // 攻擊特效（道具發動、光點出發與命中）的播放時間 ×FX_SLOW。只影響畫面，不影響傷害結算時間。
  const FX_SLOW = 1.35;
  function sparks(x, y, size, n, colors, speed = 1, opts = {}) {
    for (let i = 0; i < n; i++) {
      const a = opts.angle != null ? opts.angle + (Math.random() - 0.5) * (opts.spread ?? 0.6) : Math.random() * TAU;
      const sp = size * speed * (3 + Math.random() * 5) / Math.sqrt(FX_SLOW);
      addParticle({
        x: x + (opts.jx ? (Math.random() - 0.5) * opts.jx : 0),
        y: y + (opts.jy ? (Math.random() - 0.5) * opts.jy : 0),
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: (0.3 + Math.random() * 0.3) * FX_SLOW,
        r: size * (0.03 + Math.random() * 0.04),
        color: colors[(Math.random() * colors.length) | 0],
        streak: true, grav: 0.3, glow: true,
      });
    }
  }

  // ---- 道具發動特效 ----
  const specials = [];
  const ease = (t) => 1 - (1 - t) * (1 - t);

  // effect: 'lineH' | 'lineV' | 'bomb' | 'bigBomb' | 'laser' | 'rainbow' | 'cross3' | 'boardClear'
  function spawnSpecial(effect, cx, cy, size, board, color) {
    const p = palette[color] || palette[0];
    const b = board || { x: cx - size * 4, y: cy - size * 4, w: size * 8, h: size * 8 };
    const fx = { effect, cx, cy, size, b, p, t: 0, life: 0.5 };
    const W = ['#ffffff', p.light, p.base];
    switch (effect) {
      case 'lineH':
        fx.beams = [{ h: true, pos: cy }];
        sparks(cx, cy, size, 14, W, 1, { angle: 0, spread: 0.3 });
        sparks(cx, cy, size, 14, W, 1, { angle: Math.PI, spread: 0.3 });
        break;
      case 'lineV':
        fx.beams = [{ h: false, pos: cx }];
        sparks(cx, cy, size, 14, W, 1, { angle: -Math.PI / 2, spread: 0.3 });
        sparks(cx, cy, size, 14, W, 1, { angle: Math.PI / 2, spread: 0.3 });
        break;
      case 'laser':
        fx.life = 0.55;
        fx.beams = [{ h: true, pos: cy }, { h: false, pos: cx }];
        fx.flare = 1;
        for (let k = 0; k < 4; k++) sparks(cx, cy, size, 8, W, 1.1, { angle: k * Math.PI / 2, spread: 0.25 });
        break;
      case 'cross3':
        fx.life = 0.6;
        fx.beams = [];
        for (const d of [-1, 0, 1]) {
          fx.beams.push({ h: true, pos: cy + d * size, w: d ? 0.75 : 1 });
          fx.beams.push({ h: false, pos: cx + d * size, w: d ? 0.75 : 1 });
        }
        fx.flare = 1.4;
        for (let k = 0; k < 4; k++) sparks(cx, cy, size, 12, W, 1.2, { angle: k * Math.PI / 2, spread: 0.6 });
        break;
      case 'bomb':
        fx.life = 0.5;
        fx.radius = size * 1.7;
        sparks(cx, cy, size, 22, ['#ffffff', '#bff3ff', p.base, p.light], 0.8);
        bubbles(cx, cy, size, 12, 2.5);
        break;
      case 'bigBomb':
        fx.life = 0.65;
        fx.radius = size * 2.8;
        fx.flash = 0.35;
        sparks(cx, cy, size, 40, ['#ffffff', '#bff3ff', '#7fd8ff', p.base, p.light], 1.2);
        bubbles(cx, cy, size, 24, 4.5);
        break;
      case 'rainbow':
        fx.life = 0.6;
        fx.radius = Math.hypot(b.w, b.h);
        for (let i = 0; i < 30; i++) {
          const a = Math.random() * TAU;
          sparks(cx, cy, size, 1, [RAINBOW[i % 6], '#ffffff'], 1.4, { angle: a, spread: 0 });
        }
        sparks(cx, cy, size, 12, [p.base, p.light, '#ffffff'], 0.6);
        break;
      case 'boardClear':
        fx.life = 0.6;
        fx.radius = Math.hypot(b.w, b.h);
        fx.flash = 0.6;
        for (let i = 0; i < 60; i++) {
          sparks(b.x + Math.random() * b.w, b.y + Math.random() * b.h, size, 1, [RAINBOW[i % 6], '#ffffff'], 0.8);
        }
        break;
      case 'dolphin':
      case 'dolphinTransform':
        specials.push(makeSwim(fx, 0, 1, 0, effect === 'dolphinTransform'));
        return;
      case 'dolphin2':
        specials.push(makeSwim(fx, 0, 1, 0, false));
        specials.push(makeSwim({ ...fx }, 1, -1, 0.5, false));
        return;
      default:
        return;
    }
    fx.life *= FX_SLOW;
    specials.push(fx);
  }

  // 海豚繞第 ring 圈（0 = 最外圈）游一圈。dir = 1 順時針，-1 逆時針；start = 起點在周長上的比例
  function makeSwim(fx, ring, dir, start, transform) {
    const { b, size } = fx;
    const x0 = b.x + (ring + 0.5) * size, y0 = b.y + (ring + 0.5) * size;
    const x1 = b.x + b.w - (ring + 0.5) * size, y1 = b.y + b.h - (ring + 0.5) * size;
    const w = x1 - x0, h = y1 - y0;
    return {
      ...fx, effect: 'swim', life: 0.8 * FX_SLOW, transform,
      path: { x0, y0, w, h, len: 2 * (w + h) }, dir, start, lastS: -1,
    };
  }

  // 依周長位置 s（0~len）取得外圈上的點
  function ringPoint(path, s) {
    const { x0, y0, w, h, len } = path;
    s = ((s % len) + len) % len;
    if (s < w) return [x0 + s, y0];
    s -= w;
    if (s < h) return [x0 + w, y0 + s];
    s -= h;
    if (s < w) return [x0 + w - s, y0 + h];
    s -= w;
    return [x0, y0 + h - s];
  }

  function updateSwim(ctx, fx, k, dt) {
    const { path, size, dir } = fx;
    const sOf = (kk) => (fx.start + dir * kk) * path.len;
    const s = sOf(k);
    const [x, y] = ringPoint(path, s);
    const ahead = ringPoint(path, s + dir * size * 0.6);
    const behind = ringPoint(path, s - dir * size * 0.6);
    const angle = Math.atan2(ahead[1] - behind[1], ahead[0] - behind[0]);

    // 每經過一格：水花或變身閃光
    const cells = Math.round(path.len / size);
    const cellIdx = Math.min(cells - 1, Math.floor(k * cells + 0.5));
    while (fx.lastS < cellIdx) {
      fx.lastS++;
      const [cx, cy] = ringPoint(path, sOf(fx.lastS / cells));
      if (fx.transform) {
        addParticle({ x: cx, y: cy, vx: 0, vy: 0, life: 0.45, r: size * 0.55, color: '#fff3b0', flash: true, grav: 0 });
        sparks(cx, cy, size, 3, ['#fff3b0', '#ffd24a', '#ffffff'], 0.5);
      } else {
        addParticle({ x: cx, y: cy, vx: 0, vy: 0, life: 0.4, r: size * 0.15, color: '#bff0ff', ring: true, grav: 0 });
        splash(cx, cy, size, 6);
      }
    }
    // 沿路不斷濺起的小水滴
    if (Math.random() < dt * 40) splash(x, y, size, 1);

    const pop = Math.min(1, k / 0.08, (1 - k) / 0.08);
    const flip = Math.cos(angle) < -0.1;
    // 尾跡
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.3 * pop;
    const tg = ctx.createRadialGradient(x, y, 0, x, y, size * 0.8);
    tg.addColorStop(0, 'rgba(160,230,255,0.9)');
    tg.addColorStop(1, 'rgba(160,230,255,0)');
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.arc(x, y, size * 0.8, 0, TAU);
    ctx.fill();
    ctx.restore();
    drawDolphin(ctx, x, y, size * 1.5 * pop, angle, Math.sin(fx.t * 30) * 0.4, flip);
  }

  function splash(x, y, size, n) {
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
      const sp = size * (2 + Math.random() * 3);
      addParticle({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: 0.35 + Math.random() * 0.25,
        r: size * (0.04 + Math.random() * 0.05),
        color: Math.random() < 0.5 ? '#ffffff' : '#7fd8ff',
      });
    }
  }

  // 一道橫掃光束：從發動點往兩側延伸，接著變細消失
  function drawBeam(ctx, fx, beam, k) {
    const { b, size, p } = fx;
    const grow = ease(Math.min(1, k / 0.35));
    const fade = k < 0.35 ? 1 : 1 - (k - 0.35) / 0.65;
    const th = size * 0.7 * (beam.w ?? 1) * (0.25 + 0.75 * fade);
    let x0, x1, y0, y1;
    if (beam.h) {
      const reach = grow * b.w;
      x0 = Math.max(b.x, fx.cx - reach); x1 = Math.min(b.x + b.w, fx.cx + reach);
      y0 = beam.pos - th / 2; y1 = beam.pos + th / 2;
    } else {
      const reach = grow * b.h;
      y0 = Math.max(b.y, fx.cy - reach); y1 = Math.min(b.y + b.h, fx.cy + reach);
      x0 = beam.pos - th / 2; x1 = beam.pos + th / 2;
    }
    const g = beam.h ? ctx.createLinearGradient(0, y0, 0, y1) : ctx.createLinearGradient(x0, 0, x1, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.25, p.base);
    g.addColorStop(0.5, '#ffffff');
    g.addColorStop(0.75, p.base);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.globalAlpha = Math.min(1, fade * 1.3);
    ctx.fillStyle = g;
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);

    // 光束前端的亮點
    if (k < 0.45) {
      ctx.fillStyle = '#ffffff';
      const hr = size * 0.18 * fade;
      const heads = beam.h ? [[x0, beam.pos], [x1, beam.pos]] : [[beam.pos, y0], [beam.pos, y1]];
      for (const [hx, hy] of heads) {
        ctx.beginPath();
        ctx.arc(hx, hy, hr, 0, TAU);
        ctx.fill();
      }
    }
  }

  function drawShockwave(ctx, fx, k) {
    const { cx, cy, radius, size, p } = fx;
    const rr = radius * ease(Math.min(1, k / 0.7));
    // 中心閃光
    const fa = Math.max(0, 1 - k / 0.5);
    if (fa > 0) {
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius * 0.9);
      g.addColorStop(0, `rgba(255,255,255,${fa})`);
      g.addColorStop(0.35, `rgba(120,220,255,${fa * 0.8})`);
      g.addColorStop(1, 'rgba(40,120,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 0.9, 0, TAU);
      ctx.fill();
    }
    // 衝擊波環
    ctx.globalAlpha = 1 - k;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = size * 0.35 * (1 - k) + 1;
    ctx.beginPath();
    ctx.arc(cx, cy, rr, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = p.base;
    ctx.lineWidth = size * 0.15 * (1 - k) + 1;
    ctx.beginPath();
    ctx.arc(cx, cy, rr * 0.82, 0, TAU);
    ctx.stroke();
  }

  function drawRainbowWave(ctx, fx, k) {
    const { cx, cy, radius, size } = fx;
    for (let i = 0; i < 3; i++) {
      const kk = k - i * 0.12;
      if (kk <= 0 || kk >= 1) continue;
      const rr = radius * ease(kk);
      const cg = ctx.createConicGradient(k * 6 + i, cx, cy);
      RAINBOW.forEach((c, j) => cg.addColorStop(j / RAINBOW.length, c));
      cg.addColorStop(1, RAINBOW[0]);
      ctx.globalAlpha = (1 - kk) * 0.9;
      ctx.strokeStyle = cg;
      ctx.lineWidth = size * (0.5 - i * 0.12) * (1 - kk) + 2;
      ctx.beginPath();
      ctx.arc(cx, cy, rr, 0, TAU);
      ctx.stroke();
    }
    // 中心彩光
    const fa = Math.max(0, 1 - k / 0.6);
    if (fa > 0) {
      ctx.globalAlpha = fa;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, size * 1.4);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.4, fx.p.light);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, size * 1.4, 0, TAU);
      ctx.fill();
    }
  }

  function drawFlare(ctx, fx, k) {
    const a = Math.max(0, 1 - k / 0.5);
    if (a <= 0) return;
    const R = fx.size * 0.9 * fx.flare;
    ctx.globalAlpha = a;
    const g = ctx.createRadialGradient(fx.cx, fx.cy, 0, fx.cx, fx.cy, R);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.5, fx.p.light);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(fx.cx, fx.cy, R, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    starPath(ctx, fx.cx, fx.cy, R * 1.1, R * 0.12, 4, 0);
    ctx.fill();
  }

  function drawSpecials(ctx, dt) {
    for (let i = specials.length - 1; i >= 0; i--) {
      const fx = specials[i];
      fx.t += dt;
      if (fx.t >= fx.life) { specials.splice(i, 1); continue; }
      const k = fx.t / fx.life;
      if (fx.effect === 'swim') { updateSwim(ctx, fx, k, dt); continue; }
      const { b } = fx;
      ctx.save();
      ctx.beginPath();
      ctx.rect(b.x - 6, b.y - 6, b.w + 12, b.h + 12);
      ctx.clip();
      ctx.globalCompositeOperation = 'lighter';
      if (fx.flash) {
        ctx.globalAlpha = fx.flash * Math.max(0, 1 - k / 0.4);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(b.x - 6, b.y - 6, b.w + 12, b.h + 12);
      }
      if (fx.beams) for (const beam of fx.beams) drawBeam(ctx, fx, beam, k);
      if (fx.flare) drawFlare(ctx, fx, k);
      if (fx.effect === 'bomb' || fx.effect === 'bigBomb') drawShockwave(ctx, fx, k);
      if (fx.effect === 'rainbow' || fx.effect === 'boardClear') drawRainbowWave(ctx, fx, k);
      ctx.restore();
    }
  }

  function updateAndDrawEffects(ctx, dt, size) {
    drawSpecials(ctx, dt);
    for (let i = particles.length - 1; i >= 0; i--) {
      const q = particles[i];
      q.t += dt;
      if (q.t >= q.life) { particles.splice(i, 1); continue; }
      q.vy += size * 12 * q.grav * dt;
      if (q.streak) { q.vx *= 1 - 3 * dt; q.vy *= 1 - 3 * dt; }
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      const a = 1 - q.t / q.life;
      ctx.save();
      ctx.globalAlpha = a;
      if (q.glow) ctx.globalCompositeOperation = 'lighter';
      if (q.bubble) {
        const bx = q.x + Math.sin(q.t * 9 + q.wob) * q.r * 0.8;
        const rr = q.r * (1 + 0.3 * (q.t / q.life));
        ctx.strokeStyle = 'rgba(255,255,255,0.9)';
        ctx.lineWidth = Math.max(1, rr * 0.25);
        ctx.fillStyle = 'rgba(180,240,255,0.18)';
        ctx.beginPath();
        ctx.arc(bx, q.y, rr, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(bx - rr * 0.35, q.y - rr * 0.35, rr * 0.25, 0, TAU);
        ctx.fill();
      } else if (q.ring) {
        ctx.strokeStyle = q.color;
        ctx.lineWidth = q.r * 0.5 * a + 1;
        ctx.beginPath();
        ctx.ellipse(q.x, q.y, q.r * (1 + 3 * (1 - a)), q.r * (0.6 + 1.6 * (1 - a)), 0, 0, TAU);
        ctx.stroke();
      } else if (q.flash) {
        ctx.globalCompositeOperation = 'lighter';
        const g = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, q.r);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.5, q.color);
        g.addColorStop(1, 'rgba(255,220,120,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(q.x, q.y, q.r, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        starPath(ctx, q.x, q.y, q.r * (0.5 + 0.6 * a), q.r * 0.08, 4, q.t * 3);
        ctx.fill();
      } else if (q.streak) {
        ctx.strokeStyle = q.color;
        ctx.lineWidth = q.r * 1.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(q.x, q.y);
        ctx.lineTo(q.x - q.vx * 0.04, q.y - q.vy * 0.04);
        ctx.stroke();
      } else {
        ctx.fillStyle = q.color;
        ctx.beginPath();
        ctx.arc(q.x, q.y, q.r, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  // 浮動文字（得分、"4連!"、"L形!" 等）。t 從 0 到 1
  // Combo 提示：上排「COMBO n」（白到海水藍漸層、深海藍描邊），下排「×1.25」（金色）
  // 動畫：0~15% 從 0.6 倍彈到 1.15 倍 → 15~28% 回到 1 倍 → 最後 35% 稍微上浮並淡出
  function drawComboText(ctx, x, y, n, mult, t, size) {
    let sc;
    if (t < 0.15) sc = 0.6 + 0.55 * (t / 0.15);
    else if (t < 0.28) sc = 1.15 - 0.15 * ((t - 0.15) / 0.13);
    else sc = 1;
    const fade = t < 0.65 ? 1 : Math.max(0, 1 - (t - 0.65) / 0.35);
    const rise = t > 0.65 ? ((t - 0.65) / 0.35) * size * 0.4 : 0;
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    const draw = (text, ty, fs, stops, stroke) => {
      ctx.font = `italic 900 ${fs}px "Segoe UI", "Microsoft JhengHei", sans-serif`;
      ctx.shadowColor = 'rgba(0,20,50,0.6)';
      ctx.shadowBlur = fs * 0.2;
      ctx.lineWidth = fs * 0.2;
      ctx.strokeStyle = stroke;
      ctx.strokeText(text, x, ty);
      ctx.shadowColor = 'transparent';
      const g = ctx.createLinearGradient(0, ty - fs / 2, 0, ty + fs / 2);
      stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
      ctx.fillStyle = g;
      ctx.fillText(text, x, ty);
    };
    const fs1 = size * 0.85 * sc, fs2 = size * 0.6 * sc;
    const y1 = y - rise - size * 0.35, y2 = y - rise + size * 0.45;
    draw(`COMBO ${n}`, y1, fs1, ['#ffffff', '#9ff3ff', '#22b8e8'], '#062a55');
    draw(`×${mult.toFixed(2)}`, y2, fs2, ['#fff7c2', '#ffd23d', '#ff9f1a'], '#4a2a00');
    ctx.restore();
  }

  // 怪物攻擊玩家時，面板中央的大型傷害字。t = 0~1 動畫進度，size = 一格大小
  // kind: 'hit' 紅橘色「-15」| 'evade' 淺藍「閃避！」| 'block' 銀白「格擋！」
  // 動畫：0~12% 快速放大到 1.3 倍 → 12~25% 回到 1 倍 → 之後往上浮、最後 40% 淡出
  function drawPlayerHitText(ctx, text, x, y, t, size, kind = 'hit') {
    let sc;
    if (t < 0.12) sc = 0.4 + (1.3 - 0.4) * (t / 0.12);
    else if (t < 0.25) sc = 1.3 - 0.3 * ((t - 0.12) / 0.13);
    else sc = 1;
    const rise = t > 0.25 ? ((t - 0.25) / 0.75) * size * 0.8 : 0;
    const fs = size * (kind === 'hit' ? 1.25 : kind === 'gold' ? 0.7 : 0.95) * sc;
    const colors = {
      hit: ['#ffd0a0', '#ff5a2a', '#d81e10'],
      evade: ['#ffffff', '#9ff0ff', '#3cb6ff'],
      block: ['#e6f4ff', '#6fb8ff', '#1d5fd1'],   // 深海藍
      skill: ['#ffe8ff', '#d27bff', '#7a1fd6'],   // 頭目招式名稱：紫色
      gold: ['#fffbe0', '#ffd23d', '#c48f00'],    // 金海豚獎勵：金色
    }[kind] || ['#ffd0a0', '#ff5a2a', '#d81e10'];
    ctx.save();
    ctx.globalAlpha = t < 0.6 ? 1 : Math.max(0, 1 - (t - 0.6) / 0.4);
    ctx.font = `italic 900 ${fs}px "Segoe UI", "Microsoft JhengHei", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    const ty = y - rise;
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = fs * 0.15;
    ctx.shadowOffsetY = fs * 0.05;
    ctx.lineWidth = fs * 0.2;
    ctx.strokeStyle = '#2a0603';
    ctx.strokeText(text, x, ty);
    ctx.shadowColor = 'transparent';
    const g = ctx.createLinearGradient(0, ty - fs / 2, 0, ty + fs / 2);
    g.addColorStop(0, colors[0]);
    g.addColorStop(0.45, colors[1]);
    g.addColorStop(1, colors[2]);
    ctx.fillStyle = g;
    ctx.fillText(text, x, ty);
    ctx.restore();
  }

  function drawFloatText(ctx, text, x, y, t, size, big = false) {
    ctx.save();
    ctx.globalAlpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
    const fs = size * (big ? 0.55 : 0.4) * (1 + 0.25 * Math.max(0, 0.2 - t) / 0.2);
    ctx.font = `900 ${fs}px "Segoe UI", "Microsoft JhengHei", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = fs * 0.18;
    ctx.strokeStyle = INK;
    ctx.strokeText(text, x, y - t * size * 0.8);
    ctx.fillStyle = big ? '#ffe45c' : '#ffffff';
    ctx.fillText(text, x, y - t * size * 0.8);
    ctx.restore();
  }

  // =====================================================================
  // 打怪第一階段：怪物、怪物區背景、傷害數字、金幣、飛行光點
  // =====================================================================

  // scale：外觀放大倍率（頭目較大）；hud：頭上資訊離中心的高度（以 size 為單位）
  const MONSTERS = {
    puffer: { name: '刺刺河豚' },
    hermit: { name: '鐵殼寄居蟹' },
    eel:    { name: '電光鰻', scale: 1.2 },
    urchin: { name: '鐵刺海膽' },
    angler: { name: '深海燈籠魚王', scale: 1.3, hud: 0.66 }, // 第 3 章菁英怪（原本的頭目已不再使用，拿掉頭目名牌）
    sharkking: { name: '鯊魚王', boss: true, scale: 1.4, hud: 0.7 },
    // 各章頭目（企畫書頭目提案）
    sharkcaptain: { name: '珊瑚礁鯊魚隊長', boss: true, scale: 1.25, hud: 0.64 },
    kelpeel:      { name: '海藻巨鰻', boss: true, scale: 1.25, hud: 0.6 },
    wreckcrab:    { name: '沉船守衛蟹', boss: true, scale: 1.25, hud: 0.62 },
    megajelly:    { name: '深海巨型水母', boss: true, scale: 1.2, hud: 0.62 },
    iceseal:      { name: '冰海巨型海豹', boss: true, scale: 1.45, hud: 0.66 },
    sharkgeneral: { name: '鯊魚大將軍', boss: true, scale: 1.35, hud: 0.7 },
    // 第 1 章小兵
    armorclam:   { name: '盔甲巨蛤蜊', hud: 0.62 },
    banditfish:  { name: '俠盜蝴蝶魚', hud: 0.58 },
    gemurchin:   { name: '紫鑽海膽', hud: 0.62 },
    nurseshrimp: { name: '護士清潔蝦', hud: 0.58 },
    // 第 2 章小兵
    seahorse:    { name: '海馬騎士', hud: 0.62 },
    eelguard:    { name: '海鰻守衛', scale: 1.15, hud: 0.56 },
    seaslug:     { name: '海蛞蝓', hud: 0.56 },
    gobysniper:  { name: '蝦虎魚狙擊手', scale: 0.9, hud: 0.5 },
    // 第 3 章小怪（鮟鱇魚菁英怪沿用上面的 angler）
    lobster:     { name: '龍蝦重裝戰士', scale: 1.1, hud: 0.6 },
    horseshoe:   { name: '盾牌戰士鱟', hud: 0.56 },
    seasnake:    { name: '海蛇刀疤刺客', hud: 0.5 },
    // 第 4 章螢光水母
    bluejelly:   { name: '藍色水母', scale: 1.05, hud: 0.56 },
    pinkjelly:   { name: '粉紅色水母', hud: 0.5 },
    greenjelly:  { name: '綠色水母', hud: 0.5 },
    orangejelly: { name: '橘色水母', scale: 0.95, hud: 0.48 },
    purplejelly: { name: '紫色水母', scale: 1.15, hud: 0.6 },
    // 第 5 章極地動物
    emperorpenguin: { name: '帝王企鵝', scale: 1.05, hud: 0.62 },
    crabeaterseal:  { name: '食蟹海豹', hud: 0.54 },
    chinstrap:      { name: '帽帶企鵝', scale: 0.95, hud: 0.52 },
    furseal:        { name: '南極毛皮海獅', scale: 1.0, hud: 0.36 },
    // 第 6 章鯊魚軍團
    barracuda:  { name: '梭魚', hud: 0.42 },
    grouper:    { name: '石斑魚', scale: 1.05, hud: 0.58 },
    bullshark:  { name: '公牛鯊', scale: 1.15, hud: 0.74 },
    hammerhead: { name: '雙髻鯊', scale: 1.05, hud: 0.56 },
    // 第 7 章精銳鯊魚
    greatwhite: { name: '大白鯊', scale: 1.2, hud: 0.66 },
    thresher:   { name: '長尾鯊', scale: 1.05, hud: 0.56 },
  };

  // ---- 刺刺河豚：圓滾滾的黃色身體、一圈尖刺、生氣的眉毛、嘟嘴（面向左）----
  function drawPuffer(ctx, t, dead) {
    const puff = 1 + 0.04 * Math.sin(t * 2.4);
    ctx.scale(puff, 1 / puff * 1.02);
    const R = 0.62;
    // 尾鰭（右）
    ctx.save();
    ctx.translate(0.6, 0.02);
    ctx.rotate(Math.sin(t * 5) * 0.2);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(0.22, -0.3, 0.34, -0.22);
    ctx.quadraticCurveTo(0.26, 0, 0.34, 0.22);
    ctx.quadraticCurveTo(0.22, 0.3, 0, 0);
    ctx.fillStyle = '#f0a43a';
    ctx.fill();
    ctx.lineWidth = LW * 0.8;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.restore();
    // 尖刺
    for (let i = 0; i < 16; i++) {
      const a = TAU / 16 * i + 0.1;
      const ux = Math.cos(a), uy = Math.sin(a);
      const px = -uy, py = ux;
      const len = 0.2 + 0.03 * Math.sin(t * 3 + i);
      ctx.beginPath();
      ctx.moveTo(ux * R * 0.92 + px * 0.07, uy * R * 0.92 + py * 0.07);
      ctx.lineTo(ux * (R + len), uy * (R + len));
      ctx.lineTo(ux * R * 0.92 - px * 0.07, uy * R * 0.92 - py * 0.07);
      ctx.closePath();
      ctx.fillStyle = '#f7d77a';
      ctx.fill();
      ctx.lineWidth = LW * 0.45;
      ctx.strokeStyle = INK;
      ctx.stroke();
    }
    // 身體
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, TAU);
    const g = ctx.createRadialGradient(-0.2, -0.25, 0.05, 0, 0, R * 1.1);
    g.addColorStop(0, '#fff1b0');
    g.addColorStop(0.55, '#ffcf4a');
    g.addColorStop(1, '#d98a1c');
    ctx.fillStyle = g;
    ctx.fill();
    // 白肚子
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#fff6dc';
    ctx.beginPath();
    ctx.ellipse(-0.05, 0.42, 0.55, 0.32, 0, 0, TAU);
    ctx.fill();
    // 背上的斑點
    ctx.fillStyle = 'rgba(160,90,20,0.45)';
    for (const [x, y, r] of [[0.1, -0.42, 0.07], [0.32, -0.28, 0.06], [0.38, 0.0, 0.05], [-0.05, -0.5, 0.05], [0.24, -0.5, 0.04]]) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
    ctx.lineWidth = LW;
    ctx.strokeStyle = INK;
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, TAU);
    ctx.stroke();
    // 胸鰭
    ctx.save();
    ctx.translate(0.18, 0.12);
    ctx.rotate(Math.sin(t * 6) * 0.4);
    ctx.beginPath();
    ctx.ellipse(0.1, 0, 0.14, 0.08, 0.3, 0, TAU);
    ctx.fillStyle = '#f0a43a';
    ctx.fill();
    ctx.lineWidth = LW * 0.7;
    ctx.stroke();
    ctx.restore();
    // 臉（面向左）
    if (dead) {
      xEye(ctx, -0.36, -0.12, 0.1);
      xEye(ctx, -0.06, -0.14, 0.1);
    } else {
      eye(ctx, -0.36, -0.1, 0.13);
      eye(ctx, -0.06, -0.12, 0.13);
      // 生氣的眉毛
      ctx.strokeStyle = INK;
      ctx.lineWidth = LW * 1.1;
      ctx.beginPath();
      ctx.moveTo(-0.5, -0.32); ctx.lineTo(-0.27, -0.24);
      ctx.moveTo(0.06, -0.34); ctx.lineTo(-0.16, -0.25);
      ctx.stroke();
    }
    blush(ctx, -0.48, 0.08);
    // 嘟嘴
    ctx.fillStyle = '#ff8a8a';
    ctx.beginPath();
    ctx.ellipse(-0.36, 0.16, 0.08, 0.06, 0, 0, TAU);
    ctx.fill();
    ctx.lineWidth = LW * 0.7;
    ctx.strokeStyle = INK;
    ctx.stroke();
  }

  // =====================================================================
  // 第 1 章小兵（企畫書「第一章：珊瑚礁海域－小兵設計」）：可愛、輕度擬人化，全部面向左
  // =====================================================================
  function strokeInk(ctx, w = 1) { ctx.lineWidth = LW * w; ctx.strokeStyle = INK; ctx.stroke(); }
  function redCross(ctx, x, y, s) {
    ctx.fillStyle = '#ff4a5a';
    ctx.fillRect(x - s * 0.18, y - s * 0.5, s * 0.36, s);
    ctx.fillRect(x - s * 0.5, y - s * 0.18, s, s * 0.36);
  }

  // ---- 盔甲巨蛤蜊：上殼是鋼鐵頭盔（紅羽飾、鉚釘），從殼縫探出眼睛，左手持藍色盾牌的小騎士 ----
  function drawArmorClam(ctx, t, dead) {
    const bob = Math.sin(t * 1.6) * 0.015;
    ctx.translate(0.06, bob);
    // 小腳
    ctx.fillStyle = '#f3b7a6';
    for (const x of [-0.22, 0.22]) {
      ctx.beginPath(); ctx.ellipse(x, 0.5, 0.11, 0.07, 0, 0, TAU); ctx.fill(); strokeInk(ctx, 0.6);
    }
    // 下殼（貝殼本體）
    const lower = new Path2D();
    lower.moveTo(-0.62, 0.02);
    lower.bezierCurveTo(-0.6, 0.42, -0.3, 0.52, 0, 0.52);
    lower.bezierCurveTo(0.3, 0.52, 0.6, 0.42, 0.62, 0.02);
    lower.closePath();
    let g = ctx.createLinearGradient(0, 0, 0, 0.52);
    g.addColorStop(0, '#ffe3d6'); g.addColorStop(1, '#e79a8c');
    ctx.fillStyle = g; ctx.fill(lower);
    ctx.save(); ctx.clip(lower);
    ctx.strokeStyle = 'rgba(160,70,60,0.35)'; ctx.lineWidth = LW * 0.5;
    for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(0, -0.1); ctx.lineTo(i * 0.2, 0.6); ctx.stroke(); }
    ctx.restore();
    ctx.lineWidth = LW; ctx.strokeStyle = INK; ctx.stroke(lower);
    // 殼縫裡的臉（粉紅色的軟體）
    ctx.beginPath(); ctx.ellipse(-0.04, 0.06, 0.52, 0.17, 0, 0, TAU);
    ctx.fillStyle = '#ffc2c9'; ctx.fill(); strokeInk(ctx, 0.6);
    if (dead) { xEye(ctx, -0.34, 0.06, 0.09); xEye(ctx, -0.08, 0.06, 0.09); }
    else { eye(ctx, -0.34, 0.09, 0.1); eye(ctx, -0.08, 0.09, 0.1); }
    blush(ctx, -0.5, 0.15);
    // 上殼＝鋼鐵頭盔
    const helm = new Path2D();
    helm.moveTo(-0.66, -0.02);
    helm.bezierCurveTo(-0.66, -0.5, -0.32, -0.66, 0, -0.66);
    helm.bezierCurveTo(0.32, -0.66, 0.66, -0.5, 0.66, -0.02);
    helm.quadraticCurveTo(0, -0.1, -0.66, -0.02);
    helm.closePath();
    g = ctx.createLinearGradient(-0.3, -0.66, 0.3, 0);
    g.addColorStop(0, '#f2f7fc'); g.addColorStop(0.45, '#a9bccf'); g.addColorStop(1, '#5d7189');
    ctx.fillStyle = g; ctx.fill(helm);
    ctx.save(); ctx.clip(helm);
    ctx.strokeStyle = 'rgba(40,60,90,0.45)'; ctx.lineWidth = LW * 0.6;
    for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(i * 0.06, -0.04); ctx.lineTo(i * 0.3, -0.7); ctx.stroke(); }
    ctx.restore();
    ctx.lineWidth = LW; ctx.strokeStyle = INK; ctx.stroke(helm);
    // 頭盔下緣的鉚釘
    ctx.fillStyle = '#ffd23d';
    for (const i of [-2, 2]) { ctx.beginPath(); ctx.arc(i * 0.26, -0.1, 0.035, 0, TAU); ctx.fill(); strokeInk(ctx, 0.35); }
    // 認真的眉毛（從頭盔下露出）
    if (!dead) {
      ctx.strokeStyle = INK; ctx.lineWidth = LW * 1.1;
      ctx.beginPath(); ctx.moveTo(-0.45, -0.05); ctx.lineTo(-0.26, 0.0); ctx.moveTo(0.02, -0.05); ctx.lineTo(-0.16, 0.0); ctx.stroke();
    }
    // 紅色羽飾
    ctx.save();
    ctx.translate(0.05, -0.64);
    ctx.rotate(Math.sin(t * 3) * 0.08);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(0.05, -0.3, 0.35, -0.32, 0.48, -0.12);
    ctx.bezierCurveTo(0.3, -0.18, 0.15, -0.08, 0, 0);
    ctx.fillStyle = '#ff5a5f'; ctx.fill(); strokeInk(ctx, 0.7);
    ctx.restore();
    // 盾牌（左手）
    ctx.save();
    ctx.translate(-0.66, 0.24);
    ctx.rotate(-0.12 + Math.sin(t * 2) * 0.04);
    ctx.beginPath();
    ctx.moveTo(-0.2, -0.24); ctx.lineTo(0.2, -0.24);
    ctx.quadraticCurveTo(0.22, 0.12, 0, 0.3);
    ctx.quadraticCurveTo(-0.22, 0.12, -0.2, -0.24);
    ctx.closePath();
    g = ctx.createLinearGradient(0, -0.24, 0, 0.3);
    g.addColorStop(0, '#6fc3ff'); g.addColorStop(1, '#2563c4');
    ctx.fillStyle = g; ctx.fill();
    ctx.lineWidth = LW * 0.9; ctx.strokeStyle = '#ffd23d'; ctx.stroke();
    strokeInk(ctx, 0.45);
    // 盾牌上的金色貝殼紋章
    ctx.beginPath();
    ctx.moveTo(-0.09, 0.06); ctx.quadraticCurveTo(0, -0.16, 0.09, 0.06); ctx.closePath();
    ctx.fillStyle = '#ffd23d'; ctx.fill(); strokeInk(ctx, 0.35);
    ctx.restore();
  }

  // ---- 俠盜蝴蝶魚：黃色扁圓身體、白色斜紋、尾巴假眼斑；紅披風、眼罩、羽毛俠盜帽 ----
  function drawBanditFish(ctx, t, dead) {
    const sway = Math.sin(t * 2.2) * 0.03;
    ctx.rotate(sway * 0.5);
    // 紅披風（身後飄動）
    ctx.beginPath();
    ctx.moveTo(-0.1, -0.36);
    ctx.bezierCurveTo(0.3, -0.5, 0.55, -0.2 + Math.sin(t * 4) * 0.06, 0.74, 0.08 + Math.sin(t * 4) * 0.08);
    ctx.bezierCurveTo(0.5, 0.05, 0.3, 0.0, 0.12, -0.1);
    ctx.closePath();
    ctx.fillStyle = '#e8323f'; ctx.fill(); strokeInk(ctx, 0.7);
    // 尾鰭
    ctx.save();
    ctx.translate(0.46, 0.04);
    ctx.rotate(Math.sin(t * 5) * 0.18);
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(0.26, -0.2); ctx.quadraticCurveTo(0.2, 0, 0.26, 0.2); ctx.closePath();
    ctx.fillStyle = '#ffe58a'; ctx.fill(); strokeInk(ctx, 0.7);
    ctx.restore();
    // 背鰭、臀鰭
    ctx.fillStyle = '#ffb52e';
    ctx.beginPath(); ctx.moveTo(-0.15, -0.38); ctx.quadraticCurveTo(0.3, -0.62, 0.5, -0.12); ctx.lineTo(0.3, -0.2); ctx.closePath(); ctx.fill(); strokeInk(ctx, 0.7);
    ctx.beginPath(); ctx.moveTo(-0.05, 0.4); ctx.quadraticCurveTo(0.3, 0.6, 0.48, 0.18); ctx.lineTo(0.3, 0.26); ctx.closePath(); ctx.fill(); strokeInk(ctx, 0.7);
    // 身體
    const body = new Path2D();
    body.ellipse(0.0, 0.0, 0.52, 0.44, 0, 0, TAU);
    const g = ctx.createRadialGradient(-0.2, -0.2, 0.05, 0, 0, 0.6);
    g.addColorStop(0, '#fff6b8'); g.addColorStop(0.6, '#ffd83a'); g.addColorStop(1, '#e8a516');
    ctx.fillStyle = g; ctx.fill(body);
    ctx.save(); ctx.clip(body);
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 0.06;
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(-0.05 + i * 0.16, -0.5); ctx.lineTo(0.15 + i * 0.16, 0.5); ctx.stroke(); }
    // 尾部假眼斑
    ctx.fillStyle = '#1f1f3a'; ctx.beginPath(); ctx.arc(0.33, 0.12, 0.08, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 0.025; ctx.stroke();
    ctx.restore();
    ctx.lineWidth = LW; ctx.strokeStyle = INK; ctx.stroke(body);
    // 尖尖的嘴
    ctx.beginPath(); ctx.moveTo(-0.48, 0.02); ctx.lineTo(-0.68, 0.1); ctx.lineTo(-0.47, 0.16); ctx.closePath();
    ctx.fillStyle = '#ffc93a'; ctx.fill(); strokeInk(ctx, 0.6);
    // 臉：左眼正常、右眼戴眼罩
    if (dead) { xEye(ctx, -0.3, -0.08, 0.1); }
    else {
      eye(ctx, -0.3, -0.07, 0.12);
      ctx.strokeStyle = INK; ctx.lineWidth = LW * 1.1;
      ctx.beginPath(); ctx.moveTo(-0.44, -0.27); ctx.lineTo(-0.22, -0.2); ctx.stroke();
    }
    // 眼罩與綁帶
    ctx.strokeStyle = '#1a1a2e'; ctx.lineWidth = 0.035;
    ctx.beginPath(); ctx.moveTo(-0.45, -0.22); ctx.quadraticCurveTo(-0.1, -0.2, 0.2, -0.32); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(-0.04, -0.12, 0.1, 0.085, -0.2, 0, TAU);
    ctx.fillStyle = '#1a1a2e'; ctx.fill(); strokeInk(ctx, 0.4);
    blush(ctx, -0.36, 0.12);
    // 得意的笑
    ctx.strokeStyle = INK; ctx.lineWidth = LW * 0.7;
    ctx.beginPath(); ctx.moveTo(-0.5, 0.2); ctx.quadraticCurveTo(-0.4, 0.28, -0.3, 0.2); ctx.stroke();
    // 俠盜帽（深紫三角帽＋羽毛）
    ctx.save();
    ctx.translate(-0.1, -0.42);
    ctx.rotate(-0.12);
    ctx.beginPath();
    ctx.moveTo(-0.34, 0.06); ctx.quadraticCurveTo(-0.18, -0.26, 0.0, -0.22);
    ctx.quadraticCurveTo(0.2, -0.26, 0.34, 0.06); ctx.quadraticCurveTo(0, -0.04, -0.34, 0.06);
    ctx.closePath();
    ctx.fillStyle = '#4a2a6e'; ctx.fill(); strokeInk(ctx, 0.8);
    ctx.fillStyle = '#ffd23d'; ctx.fillRect(-0.2, -0.03, 0.4, 0.04);
    ctx.beginPath(); ctx.moveTo(0.12, -0.16); ctx.quadraticCurveTo(0.36, -0.42 + Math.sin(t * 3) * 0.03, 0.48, -0.3); ctx.quadraticCurveTo(0.3, -0.24, 0.14, -0.12); ctx.closePath();
    ctx.fillStyle = '#7fe0ff'; ctx.fill(); strokeInk(ctx, 0.5);
    ctx.restore();
  }

  // ---- 紫鑽海膽：圓圓的深紫身體、一圈紫水晶尖刺（有切面高光）、小閃光 ----
  function drawGemUrchin(ctx, t, dead) {
    const R = 0.4;
    const n = 12;
    for (let i = 0; i < n; i++) {
      const a = (TAU / n) * i + 0.15;
      const ux = Math.cos(a), uy = Math.sin(a), px = -uy, py = ux;
      const len = 0.3 + 0.03 * Math.sin(t * 2 + i), w = 0.1;
      const bx = ux * R * 0.85, by = uy * R * 0.85;
      const mx = ux * (R + len * 0.45), my = uy * (R + len * 0.45);
      const tx = ux * (R + len), ty = uy * (R + len);
      // 水晶：兩個切面（亮面／暗面）
      ctx.beginPath(); ctx.moveTo(bx + px * w * 0.5, by + py * w * 0.5); ctx.lineTo(mx + px * w, my + py * w); ctx.lineTo(tx, ty); ctx.lineTo(mx, my); ctx.closePath();
      ctx.fillStyle = '#e6c8ff'; ctx.fill();
      ctx.beginPath(); ctx.moveTo(bx - px * w * 0.5, by - py * w * 0.5); ctx.lineTo(mx - px * w, my - py * w); ctx.lineTo(tx, ty); ctx.lineTo(mx, my); ctx.closePath();
      ctx.fillStyle = '#a45cf0'; ctx.fill();
      ctx.beginPath(); ctx.moveTo(bx + px * w * 0.5, by + py * w * 0.5); ctx.lineTo(mx + px * w, my + py * w); ctx.lineTo(tx, ty); ctx.lineTo(mx - px * w, my - py * w); ctx.lineTo(bx - px * w * 0.5, by - py * w * 0.5);
      strokeInk(ctx, 0.45);
    }
    // 身體
    ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU);
    const g = ctx.createRadialGradient(-0.12, -0.15, 0.03, 0, 0, R * 1.1);
    g.addColorStop(0, '#c58bff'); g.addColorStop(0.6, '#7a2fd0'); g.addColorStop(1, '#4b1690');
    ctx.fillStyle = g; ctx.fill(); strokeInk(ctx);
    // 寶石光澤
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath(); ctx.ellipse(-0.14, -0.2, 0.1, 0.05, -0.5, 0, TAU); ctx.fill();
    // 臉
    if (dead) { xEye(ctx, -0.17, -0.02, 0.09); xEye(ctx, 0.07, -0.03, 0.09); }
    else { eye(ctx, -0.17, -0.01, 0.1); eye(ctx, 0.07, -0.02, 0.1); }
    blush(ctx, -0.28, 0.14);
    ctx.strokeStyle = INK; ctx.lineWidth = LW * 0.7;
    ctx.beginPath(); ctx.moveTo(-0.14, 0.15); ctx.quadraticCurveTo(-0.06, 0.21, 0.02, 0.15); ctx.stroke();
    // 閃光
    if (!dead) {
      for (let i = 0; i < 3; i++) {
        const k = (t * 0.7 + i / 3) % 1, s = 0.07 * Math.sin(Math.PI * k);
        const a = i * 2.1 + 0.6, r = 0.78;
        const x = Math.cos(a) * r, y = Math.sin(a) * r * 0.85;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.moveTo(x, y - s * 2); ctx.lineTo(x + s * 0.5, y); ctx.lineTo(x, y + s * 2); ctx.lineTo(x - s * 0.5, y); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(x - s * 2, y); ctx.lineTo(x, y + s * 0.5); ctx.lineTo(x + s * 2, y); ctx.lineTo(x, y - s * 0.5); ctx.closePath(); ctx.fill();
      }
    }
  }

  // ---- 護士清潔蝦：紅白條紋彎彎的身體、長長的白觸鬚、護士帽、抱著醫療包 ----
  function drawNurseShrimp(ctx, t, dead) {
    const bob = Math.sin(t * 2.4) * 0.025;
    ctx.translate(0.02, bob);
    // 觸鬚
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 0.03; ctx.lineCap = 'round';
    for (const [k, ph] of [[1, 0], [0.8, 1.3]]) {
      ctx.beginPath(); ctx.moveTo(-0.5, -0.15);
      ctx.bezierCurveTo(-0.75, -0.45 * k, -0.6, -0.75, -0.85 + Math.sin(t * 3 + ph) * 0.06, -0.85 * k);
      ctx.stroke();
    }
    // 身體節（從頭到尾往右下彎）
    const segs = [];
    for (let i = 0; i < 6; i++) {
      const s = i / 5;
      segs.push({ x: -0.12 + s * 0.6, y: -0.05 + s * s * 0.42 + Math.sin(t * 3 - i * 0.6) * 0.01, r: 0.26 - s * 0.12 });
    }
    // 尾扇
    const tl = segs[5];
    ctx.save(); ctx.translate(tl.x + 0.08, tl.y + 0.1); ctx.rotate(0.9 + Math.sin(t * 4) * 0.1);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0.2, -0.13); ctx.quadraticCurveTo(0.26, 0, 0.2, 0.13); ctx.closePath();
    ctx.fillStyle = '#ff7a6a'; ctx.fill(); strokeInk(ctx, 0.6);
    ctx.restore();
    // 小腳
    ctx.strokeStyle = INK; ctx.lineWidth = LW * 0.55;
    for (let i = 1; i < 5; i++) { const sg = segs[i]; ctx.beginPath(); ctx.moveTo(sg.x, sg.y + sg.r * 0.7); ctx.lineTo(sg.x - 0.05, sg.y + sg.r + 0.12 + Math.sin(t * 6 + i) * 0.02); ctx.stroke(); }
    for (let i = 5; i >= 1; i--) {
      const sg = segs[i];
      ctx.beginPath(); ctx.ellipse(sg.x, sg.y, sg.r, sg.r * 0.9, 0.3, 0, TAU);
      ctx.fillStyle = i % 2 ? '#ff5a5f' : '#ffffff'; ctx.fill(); strokeInk(ctx, 0.6);
    }
    // 頭
    ctx.beginPath(); ctx.ellipse(-0.3, -0.06, 0.3, 0.26, -0.1, 0, TAU);
    const g = ctx.createRadialGradient(-0.38, -0.15, 0.03, -0.3, -0.06, 0.34);
    g.addColorStop(0, '#ffb0a8'); g.addColorStop(1, '#ff5a5f');
    ctx.fillStyle = g; ctx.fill(); strokeInk(ctx);
    // 頭上的白色條紋
    ctx.save(); ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fillRect(-0.36, -0.4, 0.08, 0.6);
    ctx.restore();
    if (dead) { xEye(ctx, -0.46, -0.06, 0.08); xEye(ctx, -0.24, -0.08, 0.08); }
    else { eye(ctx, -0.46, -0.05, 0.09); eye(ctx, -0.24, -0.07, 0.09); }
    blush(ctx, -0.5, 0.08);
    ctx.strokeStyle = INK; ctx.lineWidth = LW * 0.6;
    ctx.beginPath(); ctx.moveTo(-0.43, 0.1); ctx.quadraticCurveTo(-0.36, 0.15, -0.29, 0.1); ctx.stroke();
    // 護士帽
    ctx.save();
    ctx.translate(-0.3, -0.33);
    ctx.rotate(-0.12);
    ctx.beginPath(); ctx.moveTo(-0.2, 0.05); ctx.lineTo(-0.15, -0.14); ctx.lineTo(0.15, -0.14); ctx.lineTo(0.2, 0.05); ctx.closePath();
    ctx.fillStyle = '#ffffff'; ctx.fill(); strokeInk(ctx, 0.6);
    redCross(ctx, 0, -0.05, 0.13);
    ctx.restore();
    // 醫療包（抱在身前）
    ctx.save();
    ctx.translate(-0.12, 0.3);
    ctx.rotate(Math.sin(t * 2.4) * 0.05);
    ctx.strokeStyle = INK; ctx.lineWidth = LW * 0.5;
    ctx.beginPath(); ctx.moveTo(-0.07, -0.1); ctx.quadraticCurveTo(0, -0.2, 0.07, -0.1); ctx.stroke();
    ctx.beginPath(); ctx.roundRect(-0.17, -0.11, 0.34, 0.24, 0.05);
    ctx.fillStyle = '#ffffff'; ctx.fill(); strokeInk(ctx, 0.6);
    redCross(ctx, 0, 0.01, 0.14);
    ctx.restore();
  }

  // =====================================================================
  // 第 2 章小兵（企畫書「第二章：海藻森林海域－小兵設計」）：可愛、輕度擬人化，全部面向左
  // =====================================================================
  function kelpLeaf(ctx, x, y, len, ang, t) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang + Math.sin(t * 3 + x * 9) * 0.12);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(len * 0.5, -len * 0.28, len, 0);
    ctx.quadraticCurveTo(len * 0.5, len * 0.22, 0, 0);
    ctx.fillStyle = '#3fae5a'; ctx.fill(); strokeInk(ctx, 0.4);
    ctx.restore();
  }

  // ---- 海馬騎士：橘黃色海馬、捲尾巴，銀色小頭盔＋海藻肩帶，手持小長槍 ----
  function drawSeahorse(ctx, t, dead) {
    const bob = Math.sin(t * 2) * 0.03;
    ctx.translate(0.05, bob);
    // 長槍（身後）
    ctx.save();
    ctx.translate(-0.45, 0.1);
    ctx.rotate(-0.35 + Math.sin(t * 2) * 0.05);
    ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 0.06;
    ctx.beginPath(); ctx.moveTo(0, 0.45); ctx.lineTo(0, -0.55); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-0.07, -0.5); ctx.lineTo(0, -0.75); ctx.lineTo(0.07, -0.5); ctx.closePath();
    ctx.fillStyle = '#dfe8f2'; ctx.fill(); strokeInk(ctx, 0.45);
    ctx.restore();
    // 捲尾巴
    ctx.strokeStyle = INK; ctx.lineWidth = 0.2; ctx.lineCap = 'round';
    const tail = new Path2D();
    tail.moveTo(0.05, 0.25);
    tail.bezierCurveTo(0.2, 0.55, 0.05, 0.75, -0.08, 0.66);
    tail.bezierCurveTo(-0.2, 0.58, -0.08, 0.45, 0.02, 0.52);
    ctx.stroke(tail);
    ctx.strokeStyle = '#ffb43a'; ctx.lineWidth = 0.13; ctx.stroke(tail);
    // 身體（肚子有橫紋）
    const body = new Path2D();
    body.moveTo(-0.08, -0.32);
    body.bezierCurveTo(0.35, -0.3, 0.32, 0.2, 0.08, 0.32);
    body.bezierCurveTo(-0.1, 0.38, -0.25, 0.1, -0.2, -0.1);
    body.closePath();
    let g = ctx.createLinearGradient(-0.2, -0.3, 0.3, 0.3);
    g.addColorStop(0, '#ffd66b'); g.addColorStop(1, '#f08a1c');
    ctx.fillStyle = g; ctx.fill(body);
    ctx.save(); ctx.clip(body);
    ctx.strokeStyle = 'rgba(255,240,200,0.8)'; ctx.lineWidth = 0.025;
    for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(-0.3, -0.12 + i * 0.09); ctx.lineTo(0.0, -0.08 + i * 0.09); ctx.stroke(); }
    ctx.restore();
    ctx.lineWidth = LW; ctx.strokeStyle = INK; ctx.stroke(body);
    // 背鰭
    ctx.save(); ctx.translate(0.27, -0.02); ctx.rotate(Math.sin(t * 8) * 0.2);
    ctx.beginPath(); ctx.ellipse(0.06, 0, 0.09, 0.06, 0.4, 0, TAU);
    ctx.fillStyle = '#ffe39a'; ctx.fill(); strokeInk(ctx, 0.5);
    ctx.restore();
    // 頭＋長嘴
    ctx.beginPath(); ctx.ellipse(-0.08, -0.42, 0.22, 0.19, 0.2, 0, TAU);
    ctx.fillStyle = '#ffc84a'; ctx.fill(); strokeInk(ctx);
    ctx.beginPath(); ctx.moveTo(-0.24, -0.42); ctx.lineTo(-0.5, -0.36); ctx.lineTo(-0.5, -0.27); ctx.lineTo(-0.22, -0.32); ctx.closePath();
    ctx.fillStyle = '#ffc84a'; ctx.fill(); strokeInk(ctx, 0.7);
    if (dead) xEye(ctx, -0.12, -0.42, 0.08); else eye(ctx, -0.12, -0.41, 0.09);
    blush(ctx, -0.2, -0.3);
    // 銀色頭盔（帽沿＋小冠）
    ctx.beginPath();
    ctx.moveTo(-0.3, -0.5); ctx.quadraticCurveTo(-0.1, -0.78, 0.15, -0.55); ctx.lineTo(0.12, -0.48); ctx.quadraticCurveTo(-0.08, -0.58, -0.3, -0.5);
    ctx.closePath();
    g = ctx.createLinearGradient(0, -0.75, 0, -0.48);
    g.addColorStop(0, '#f4f8fc'); g.addColorStop(1, '#8ea3ba');
    ctx.fillStyle = g; ctx.fill(); strokeInk(ctx, 0.7);
    ctx.beginPath(); ctx.moveTo(-0.08, -0.68); ctx.lineTo(-0.02, -0.82); ctx.lineTo(0.04, -0.67); ctx.closePath();
    ctx.fillStyle = '#ffd23d'; ctx.fill(); strokeInk(ctx, 0.45);
    // 海藻肩帶
    ctx.strokeStyle = '#2f9a4c'; ctx.lineWidth = 0.07;
    ctx.beginPath(); ctx.moveTo(-0.18, -0.22); ctx.quadraticCurveTo(0.05, 0.0, 0.22, 0.12); ctx.stroke();
    kelpLeaf(ctx, 0.2, 0.1, 0.2, 0.6, t);
    kelpLeaf(ctx, -0.16, -0.2, 0.16, 2.4, t);
  }

  // ---- 海鰻守衛：粗壯的墨綠色海鰻，戴尖刺守衛頭盔、胸前鐵甲、拿三叉戟，體型大 ----
  function drawEelGuard(ctx, t, dead) {
    const w = Math.sin(t * 2.2) * 0.04;
    // 三叉戟（身後）
    ctx.save();
    ctx.translate(-0.62, 0.0);
    ctx.rotate(-0.15);
    ctx.strokeStyle = '#6b4a2a'; ctx.lineWidth = 0.06;
    ctx.beginPath(); ctx.moveTo(0, 0.6); ctx.lineTo(0, -0.5); ctx.stroke();
    ctx.strokeStyle = '#c9d6e3'; ctx.lineWidth = 0.05;
    ctx.beginPath(); ctx.moveTo(-0.12, -0.45); ctx.lineTo(-0.12, -0.62); ctx.moveTo(0.12, -0.45); ctx.lineTo(0.12, -0.62); ctx.moveTo(-0.12, -0.45); ctx.lineTo(0.12, -0.45); ctx.moveTo(0, -0.5); ctx.lineTo(0, -0.7); ctx.stroke();
    ctx.restore();
    // 粗身體（S 形）
    const body = new Path2D();
    body.moveTo(-0.38, -0.25);
    body.bezierCurveTo(0.0, -0.45, 0.25, -0.1 + w, 0.45, 0.1);
    body.bezierCurveTo(0.6, 0.25, 0.7, 0.45, 0.55, 0.55);
    body.bezierCurveTo(0.42, 0.62, 0.3, 0.4, 0.15, 0.32);
    body.bezierCurveTo(-0.05, 0.22, -0.3, 0.35, -0.45, 0.15);
    body.closePath();
    const g = ctx.createLinearGradient(-0.4, -0.4, 0.5, 0.5);
    g.addColorStop(0, '#7fa85a'); g.addColorStop(1, '#3d6a3a');
    ctx.fillStyle = g; ctx.fill(body);
    ctx.save(); ctx.clip(body);
    ctx.fillStyle = 'rgba(30,60,30,0.35)';
    for (const [x, y, r] of [[0.1, -0.15, 0.05], [0.3, 0.05, 0.04], [0.45, 0.3, 0.05], [-0.05, 0.25, 0.04]]) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }
    ctx.restore();
    ctx.lineWidth = LW; ctx.strokeStyle = INK; ctx.stroke(body);
    // 頭
    ctx.beginPath(); ctx.ellipse(-0.42, -0.05, 0.3, 0.26, -0.15, 0, TAU);
    ctx.fillStyle = '#86b062'; ctx.fill(); strokeInk(ctx);
    // 大嘴與尖牙
    ctx.beginPath(); ctx.moveTo(-0.7, 0.05); ctx.quadraticCurveTo(-0.5, 0.2, -0.3, 0.1);
    ctx.strokeStyle = INK; ctx.lineWidth = LW * 0.8; ctx.stroke();
    ctx.fillStyle = '#ffffff';
    for (const x of [-0.6, -0.5, -0.4]) { ctx.beginPath(); ctx.moveTo(x - 0.03, 0.1 + (x + 0.5) * 0.1); ctx.lineTo(x, 0.17); ctx.lineTo(x + 0.03, 0.11 + (x + 0.5) * 0.1); ctx.closePath(); ctx.fill(); }
    if (dead) xEye(ctx, -0.46, -0.1, 0.09);
    else {
      eye(ctx, -0.46, -0.08, 0.1);
      ctx.strokeStyle = INK; ctx.lineWidth = LW * 1.3;
      ctx.beginPath(); ctx.moveTo(-0.6, -0.24); ctx.lineTo(-0.34, -0.18); ctx.stroke();
    }
    // 守衛頭盔（尖刺）
    ctx.beginPath();
    ctx.moveTo(-0.72, -0.16); ctx.quadraticCurveTo(-0.5, -0.5, -0.16, -0.24); ctx.lineTo(-0.2, -0.17); ctx.quadraticCurveTo(-0.45, -0.3, -0.72, -0.16); ctx.closePath();
    ctx.fillStyle = '#6b7a8c'; ctx.fill(); strokeInk(ctx, 0.7);
    ctx.beginPath(); ctx.moveTo(-0.5, -0.38); ctx.lineTo(-0.44, -0.58); ctx.lineTo(-0.38, -0.36); ctx.closePath();
    ctx.fillStyle = '#c9d6e3'; ctx.fill(); strokeInk(ctx, 0.45);
    // 胸甲
    ctx.save(); ctx.translate(-0.12, 0.08); ctx.rotate(0.2);
    ctx.beginPath(); ctx.roundRect(-0.14, -0.13, 0.28, 0.26, 0.06);
    ctx.fillStyle = '#9aa9ba'; ctx.fill(); strokeInk(ctx, 0.6);
    ctx.fillStyle = '#ffd23d'; ctx.beginPath(); ctx.arc(0, 0, 0.045, 0, TAU); ctx.fill(); strokeInk(ctx, 0.3);
    ctx.restore();
  }

  // ---- 海蛞蝓：圓滾滾的粉藍色身體、橘色觸角與背上的小鬚，眼睛不對焦、嘴巴微張，呆萌無辜 ----
  function drawSeaSlug(ctx, t, dead) {
    const squish = 1 + Math.sin(t * 1.8) * 0.03;
    ctx.scale(squish, 1 / squish);
    // 身體
    const body = new Path2D();
    body.moveTo(-0.62, 0.3);
    body.bezierCurveTo(-0.7, -0.1, -0.45, -0.35, -0.15, -0.32);
    body.bezierCurveTo(0.25, -0.3, 0.55, -0.1, 0.68, 0.22);
    body.bezierCurveTo(0.72, 0.38, 0.55, 0.42, 0.3, 0.4);
    body.lineTo(-0.45, 0.42);
    body.bezierCurveTo(-0.58, 0.42, -0.62, 0.38, -0.62, 0.3);
    body.closePath();
    const g = ctx.createLinearGradient(0, -0.35, 0, 0.42);
    g.addColorStop(0, '#b9d8ff'); g.addColorStop(1, '#8f8cf0');
    ctx.fillStyle = g; ctx.fill(body);
    ctx.save(); ctx.clip(body);
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    for (const [x, y, r] of [[0.05, -0.12, 0.05], [0.3, -0.02, 0.04], [0.45, 0.15, 0.035], [-0.2, 0.05, 0.03]]) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(-0.7, 0.32, 1.5, 0.12);
    ctx.restore();
    ctx.lineWidth = LW; ctx.strokeStyle = INK; ctx.stroke(body);
    // 背上的橘色小鬚
    for (let i = 0; i < 5; i++) {
      const x = 0.0 + i * 0.12, y = -0.28 + i * 0.07, a = -1.3 + i * 0.15 + Math.sin(t * 3 + i) * 0.15;
      ctx.save(); ctx.translate(x, y); ctx.rotate(a);
      ctx.beginPath(); ctx.ellipse(0.1, 0, 0.11, 0.045, 0, 0, TAU);
      ctx.fillStyle = i % 2 ? '#ffb347' : '#ff8a4a'; ctx.fill(); strokeInk(ctx, 0.4);
      ctx.restore();
    }
    // 頭上兩根觸角（軟軟晃）
    for (const [x, ph] of [[-0.42, 0], [-0.24, 1]]) {
      const tx = x - 0.06 + Math.sin(t * 2 + ph) * 0.04, ty = -0.58;
      ctx.strokeStyle = INK; ctx.lineWidth = 0.08;
      ctx.beginPath(); ctx.moveTo(x, -0.26); ctx.quadraticCurveTo(x - 0.02, -0.45, tx, ty); ctx.stroke();
      ctx.strokeStyle = '#ff9d4a'; ctx.lineWidth = 0.05; ctx.stroke();
      ctx.beginPath(); ctx.arc(tx, ty, 0.045, 0, TAU); ctx.fillStyle = '#ffcf6a'; ctx.fill(); strokeInk(ctx, 0.35);
    }
    // 臉：眼睛不對焦（兩顆瞳孔看不同方向）、嘴巴小小張開
    if (dead) { xEye(ctx, -0.46, -0.06, 0.09); xEye(ctx, -0.22, -0.07, 0.09); }
    else {
      for (const [x, dx, dy] of [[-0.46, -0.04, 0.03], [-0.22, 0.04, -0.03]]) {
        ctx.beginPath(); ctx.arc(x, -0.06, 0.1, 0, TAU); ctx.fillStyle = '#ffffff'; ctx.fill(); strokeInk(ctx, 0.6);
        ctx.beginPath(); ctx.arc(x + dx, -0.06 + dy, 0.045, 0, TAU); ctx.fillStyle = INK; ctx.fill();
        ctx.beginPath(); ctx.arc(x + dx + 0.015, -0.075 + dy, 0.015, 0, TAU); ctx.fillStyle = '#ffffff'; ctx.fill();
      }
    }
    blush(ctx, -0.55, 0.1); blush(ctx, -0.12, 0.09);
    ctx.beginPath(); ctx.ellipse(-0.34, 0.12, 0.035, 0.045, 0, 0, TAU);
    ctx.fillStyle = '#7a2c3e'; ctx.fill();
    // 放空的小問號泡泡
    if (!dead) {
      const k = (t * 0.4) % 1;
      ctx.globalAlpha *= Math.sin(Math.PI * k);
      ctx.font = '900 0.2px "Segoe UI", sans-serif';
      ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center';
      ctx.fillText('?', -0.05, -0.5 - k * 0.15);
    }
  }

  // ---- 蝦虎魚狙擊手：小小的沙色蝦虎魚、迷彩海藻頭巾、單眼瞄準鏡、背著小狙擊槍 ----
  function drawGobySniper(ctx, t, dead) {
    const bob = Math.sin(t * 2.6) * 0.02;
    ctx.translate(0.04, bob);
    // 尾鰭
    ctx.save(); ctx.translate(0.48, 0.08); ctx.rotate(Math.sin(t * 6) * 0.2);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(0.2, -0.2, 0.26, -0.02); ctx.quadraticCurveTo(0.22, 0.18, 0, 0.05); ctx.closePath();
    ctx.fillStyle = '#d9b27a'; ctx.fill(); strokeInk(ctx, 0.6);
    ctx.restore();
    // 身體（長圓）
    const body = new Path2D();
    body.ellipse(0.02, 0.08, 0.5, 0.3, 0.05, 0, TAU);
    const g = ctx.createLinearGradient(0, -0.2, 0, 0.38);
    g.addColorStop(0, '#e9c98f'); g.addColorStop(1, '#fff1d6');
    ctx.fillStyle = g; ctx.fill(body);
    ctx.save(); ctx.clip(body);
    ctx.fillStyle = 'rgba(120,80,40,0.45)';
    for (const [x, y, r] of [[0.0, -0.08, 0.05], [0.18, -0.05, 0.045], [0.34, 0.02, 0.04], [0.1, 0.1, 0.035], [0.26, 0.16, 0.03]]) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }
    ctx.restore();
    ctx.lineWidth = LW; ctx.strokeStyle = INK; ctx.stroke(body);
    // 胸鰭（扶著槍托）
    ctx.save(); ctx.translate(0.0, 0.18); ctx.rotate(-0.4 + Math.sin(t * 5) * 0.15);
    ctx.beginPath(); ctx.ellipse(0.08, 0, 0.12, 0.06, 0, 0, TAU);
    ctx.fillStyle = '#d9b27a'; ctx.fill(); strokeInk(ctx, 0.5);
    ctx.restore();
    // 臉：左眼戴單眼瞄準鏡，右眼眨一隻（瞄準中）
    if (dead) { xEye(ctx, -0.3, -0.02, 0.09); }
    else {
      ctx.strokeStyle = INK; ctx.lineWidth = LW * 0.8;
      ctx.beginPath(); ctx.moveTo(-0.14, -0.02); ctx.quadraticCurveTo(-0.08, -0.05, -0.02, -0.02); ctx.stroke(); // 瞇眼
    }
    ctx.beginPath(); ctx.arc(-0.32, -0.02, 0.12, 0, TAU);
    ctx.fillStyle = 'rgba(160,230,255,0.55)'; ctx.fill();
    ctx.lineWidth = 0.045; ctx.strokeStyle = '#2a2a36'; ctx.stroke();
    if (!dead) {
      ctx.beginPath(); ctx.arc(-0.32, -0.02, 0.05, 0, TAU); ctx.fillStyle = INK; ctx.fill();
      ctx.strokeStyle = '#ff3a3a'; ctx.lineWidth = 0.015;
      ctx.beginPath(); ctx.moveTo(-0.42, -0.02); ctx.lineTo(-0.22, -0.02); ctx.moveTo(-0.32, -0.12); ctx.lineTo(-0.32, 0.08); ctx.stroke();
    }
    blush(ctx, -0.38, 0.14);
    ctx.strokeStyle = INK; ctx.lineWidth = LW * 0.6;
    ctx.beginPath(); ctx.moveTo(-0.5, 0.15); ctx.quadraticCurveTo(-0.44, 0.19, -0.38, 0.15); ctx.stroke();
    // 狙擊槍（扛在背上，槍口朝左上）
    ctx.save();
    ctx.translate(0.12, -0.3);
    ctx.rotate(-0.28);
    ctx.beginPath(); ctx.rect(-0.62, -0.035, 0.82, 0.07);
    ctx.fillStyle = '#5a5a6e'; ctx.fill(); strokeInk(ctx, 0.4);
    ctx.beginPath(); ctx.roundRect(0.12, -0.06, 0.3, 0.14, 0.05);
    ctx.fillStyle = '#a86b33'; ctx.fill(); strokeInk(ctx, 0.4);
    ctx.beginPath(); ctx.roundRect(-0.2, -0.15, 0.26, 0.08, 0.035);
    ctx.fillStyle = '#2a2a36'; ctx.fill(); strokeInk(ctx, 0.3);
    ctx.beginPath(); ctx.arc(-0.22, -0.11, 0.035, 0, TAU); ctx.fillStyle = '#7fd8ff'; ctx.fill();
    ctx.restore();
    // 迷彩海藻頭巾
    ctx.beginPath();
    ctx.moveTo(-0.46, -0.16); ctx.quadraticCurveTo(-0.2, -0.36, 0.12, -0.2); ctx.lineTo(0.1, -0.12); ctx.quadraticCurveTo(-0.2, -0.26, -0.44, -0.08); ctx.closePath();
    ctx.fillStyle = '#4f7a3a'; ctx.fill(); strokeInk(ctx, 0.6);
    ctx.fillStyle = '#2f5a2a';
    for (const [x, y] of [[-0.3, -0.2], [-0.1, -0.24], [0.04, -0.18]]) { ctx.beginPath(); ctx.arc(x, y, 0.03, 0, TAU); ctx.fill(); }
    kelpLeaf(ctx, 0.1, -0.18, 0.18, -0.5, t);
  }

  // =====================================================================
  // 第 3 章小怪（企畫書「第三章：沉船遺跡－小怪設定」）：可愛、輕度擬人化，全部面向左
  // =====================================================================

  // ---- 龍蝦重裝戰士：紅色龍蝦、厚重鋼鐵胸甲與頭盔、兩隻大鉗子（一隻舉起），威武又可愛 ----
  function drawLobster(ctx, t, dead) {
    const bob = Math.sin(t * 1.8) * 0.02;
    ctx.translate(0.05, bob);
    // 尾巴（右側，分節）
    for (let i = 3; i >= 0; i--) {
      ctx.beginPath(); ctx.ellipse(0.32 + i * 0.12, 0.22 + i * 0.05, 0.13 - i * 0.015, 0.11 - i * 0.01, 0.3, 0, TAU);
      ctx.fillStyle = i % 2 ? '#e8463c' : '#ff6a55'; ctx.fill(); strokeInk(ctx, 0.6);
    }
    ctx.save(); ctx.translate(0.78, 0.4); ctx.rotate(0.6 + Math.sin(t * 3) * 0.08);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0.16, -0.12); ctx.quadraticCurveTo(0.2, 0.02, 0.14, 0.14); ctx.closePath();
    ctx.fillStyle = '#ff6a55'; ctx.fill(); strokeInk(ctx, 0.5);
    ctx.restore();
    // 小腳
    ctx.strokeStyle = INK; ctx.lineWidth = LW * 0.6;
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-0.05 + i * 0.12, 0.3); ctx.lineTo(-0.1 + i * 0.12, 0.52 + Math.sin(t * 5 + i) * 0.02); ctx.stroke(); }
    // 身體
    ctx.beginPath(); ctx.ellipse(0.05, 0.08, 0.38, 0.3, 0, 0, TAU);
    let g = ctx.createLinearGradient(0, -0.2, 0, 0.38);
    g.addColorStop(0, '#ff7a62'); g.addColorStop(1, '#d6342e');
    ctx.fillStyle = g; ctx.fill(); strokeInk(ctx);
    // 鋼鐵胸甲（鉚釘）
    ctx.beginPath(); ctx.moveTo(-0.22, -0.08); ctx.lineTo(0.3, -0.08); ctx.quadraticCurveTo(0.32, 0.25, 0.04, 0.34); ctx.quadraticCurveTo(-0.24, 0.25, -0.22, -0.08); ctx.closePath();
    g = ctx.createLinearGradient(-0.2, -0.1, 0.3, 0.3);
    g.addColorStop(0, '#eef3f8'); g.addColorStop(1, '#7b8ea6');
    ctx.fillStyle = g; ctx.fill(); strokeInk(ctx, 0.7);
    ctx.fillStyle = '#ffd23d';
    for (const [x, y] of [[-0.14, -0.02], [0.22, -0.02], [0.04, 0.24]]) { ctx.beginPath(); ctx.arc(x, y, 0.03, 0, TAU); ctx.fill(); strokeInk(ctx, 0.3); }
    // 頭
    ctx.beginPath(); ctx.ellipse(-0.32, -0.14, 0.31, 0.27, 0, 0, TAU);
    ctx.fillStyle = '#ff6a55'; ctx.fill(); strokeInk(ctx);
    // 觸鬚
    ctx.strokeStyle = '#d6342e'; ctx.lineWidth = 0.03;
    for (const ph of [0, 1.2]) { ctx.beginPath(); ctx.moveTo(-0.45, -0.3); ctx.bezierCurveTo(-0.6, -0.6, -0.3, -0.75, -0.05 + Math.sin(t * 2 + ph) * 0.05, -0.8 + ph * 0.05); ctx.stroke(); }
    if (dead) { xEye(ctx, -0.45, -0.1, 0.09); xEye(ctx, -0.19, -0.12, 0.09); }
    else {
      eye(ctx, -0.45, -0.09, 0.12); eye(ctx, -0.19, -0.11, 0.12);
      ctx.strokeStyle = INK; ctx.lineWidth = LW * 0.9;
      ctx.beginPath(); ctx.moveTo(-0.56, -0.27); ctx.lineTo(-0.38, -0.23); ctx.moveTo(-0.08, -0.29); ctx.lineTo(-0.26, -0.25); ctx.stroke();
    }
    blush(ctx, -0.52, 0.05);
    // 頭盔
    ctx.beginPath(); ctx.moveTo(-0.6, -0.3); ctx.quadraticCurveTo(-0.34, -0.66, -0.04, -0.32); ctx.lineTo(-0.08, -0.29); ctx.quadraticCurveTo(-0.34, -0.46, -0.58, -0.27); ctx.closePath();
    g = ctx.createLinearGradient(0, -0.6, 0, -0.28);
    g.addColorStop(0, '#f4f8fc'); g.addColorStop(1, '#8ea3ba');
    ctx.fillStyle = g; ctx.fill(); strokeInk(ctx, 0.7);
    // 大鉗子：左下一隻、左上舉起一隻
    const claw = (x, y, a, s) => {
      ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.scale(s, s);
      ctx.beginPath(); ctx.ellipse(0, 0, 0.2, 0.13, 0, 0, TAU);
      ctx.fillStyle = '#ff5a48'; ctx.fill(); strokeInk(ctx, 0.8 / s);
      ctx.beginPath(); ctx.moveTo(-0.16, -0.04); ctx.quadraticCurveTo(-0.32, -0.12, -0.3, 0.0); ctx.quadraticCurveTo(-0.24, -0.02, -0.16, 0.02); ctx.closePath();
      ctx.fillStyle = '#ff7a62'; ctx.fill(); strokeInk(ctx, 0.6 / s);
      ctx.restore();
    };
    claw(-0.62, 0.2, 0.2, 1);
    claw(-0.58, -0.5, -0.6 + Math.sin(t * 2.5) * 0.1, 0.9);
  }

  // ---- 盾牌戰士鱟：馬蹄形的青綠色甲殼、尖尾巴、小小眼睛，舉著大圓盾 ----
  function drawHorseshoe(ctx, t, dead) {
    const bob = Math.sin(t * 1.6) * 0.02;
    ctx.translate(0.08, bob);
    // 尾刺
    ctx.save(); ctx.translate(0.42, 0.12); ctx.rotate(0.15 + Math.sin(t * 2) * 0.1);
    ctx.beginPath(); ctx.moveTo(0, -0.04); ctx.lineTo(0.42, 0.0); ctx.lineTo(0, 0.04); ctx.closePath();
    ctx.fillStyle = '#5c7f6a'; ctx.fill(); strokeInk(ctx, 0.5);
    ctx.restore();
    // 後半殼
    ctx.beginPath(); ctx.moveTo(0.1, -0.12); ctx.lineTo(0.5, -0.02); ctx.lineTo(0.48, 0.28); ctx.lineTo(0.1, 0.34); ctx.closePath();
    ctx.fillStyle = '#5f8c76'; ctx.fill(); strokeInk(ctx, 0.8);
    // 馬蹄形前殼
    const shell = new Path2D();
    shell.moveTo(0.2, 0.36);
    shell.bezierCurveTo(-0.15, 0.45, -0.62, 0.32, -0.6, -0.02);
    shell.bezierCurveTo(-0.58, -0.38, -0.2, -0.46, 0.2, -0.3);
    shell.closePath();
    const g = ctx.createRadialGradient(-0.25, -0.15, 0.05, -0.15, 0.0, 0.6);
    g.addColorStop(0, '#a9d9b8'); g.addColorStop(1, '#4f7d66');
    ctx.fillStyle = g; ctx.fill(shell);
    ctx.save(); ctx.clip(shell);
    ctx.strokeStyle = 'rgba(30,60,45,0.4)'; ctx.lineWidth = 0.03;
    ctx.beginPath(); ctx.moveTo(-0.55, 0.2); ctx.quadraticCurveTo(-0.15, 0.12, 0.25, 0.2); ctx.stroke();
    ctx.restore();
    ctx.lineWidth = LW; ctx.strokeStyle = INK; ctx.stroke(shell);
    // 小眼睛（在殼上方）
    if (dead) { xEye(ctx, -0.38, -0.12, 0.09); xEye(ctx, -0.12, -0.16, 0.09); }
    else { eye(ctx, -0.38, -0.11, 0.12); eye(ctx, -0.12, -0.15, 0.12); }
    blush(ctx, -0.46, 0.08);
    ctx.strokeStyle = INK; ctx.lineWidth = LW * 0.6;
    ctx.beginPath(); ctx.moveTo(-0.32, 0.1); ctx.quadraticCurveTo(-0.24, 0.15, -0.16, 0.1); ctx.stroke();
    // 大圓盾（前方，金邊、鱟形紋章）
    ctx.save();
    ctx.translate(-0.6, 0.18);
    ctx.rotate(Math.sin(t * 2) * 0.05);
    ctx.beginPath(); ctx.arc(0, 0, 0.26, 0, TAU);
    const sg = ctx.createRadialGradient(-0.06, -0.08, 0.02, 0, 0, 0.28);
    sg.addColorStop(0, '#8ad3ff'); sg.addColorStop(1, '#2563c4');
    ctx.fillStyle = sg; ctx.fill();
    ctx.lineWidth = 0.06; ctx.strokeStyle = '#ffd23d'; ctx.stroke();
    strokeInk(ctx, 0.4);
    ctx.beginPath(); ctx.moveTo(-0.1, 0.06); ctx.quadraticCurveTo(0, -0.16, 0.1, 0.06); ctx.closePath();
    ctx.fillStyle = '#ffd23d'; ctx.fill(); strokeInk(ctx, 0.3);
    ctx.restore();
  }

  // ---- 海蛇刀疤刺客：細長的藍黑條紋海蛇、扁尾巴、臉上一道刀疤、紅色蒙面巾、嘴裡叼著小匕首 ----
  function drawSeaSnake(ctx, t, dead) {
    // 波浪身體（從頭到尾）
    const pts = [];
    for (let i = 0; i <= 14; i++) {
      const s = i / 14;
      pts.push([-0.42 + s * 1.15, 0.05 + Math.sin(s * 5 - t * 5) * 0.14 * s + s * 0.1]);
    }
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const pathOf = () => { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (const [x, y] of pts.slice(1)) ctx.lineTo(x, y); };
    pathOf(); ctx.strokeStyle = INK; ctx.lineWidth = 0.3; ctx.stroke();
    pathOf(); ctx.strokeStyle = '#4fa6d8'; ctx.lineWidth = 0.22; ctx.stroke();
    // 黑色環紋
    for (let i = 2; i <= 13; i += 2) {
      const [x, y] = pts[i];
      ctx.beginPath(); ctx.arc(x, y, 0.095, 0, TAU); ctx.fillStyle = '#1f2f4a'; ctx.fill();
    }
    // 扁尾巴
    const [tx, ty] = pts[14];
    ctx.beginPath(); ctx.ellipse(tx + 0.06, ty, 0.1, 0.06, 0.4, 0, TAU);
    ctx.fillStyle = '#4fa6d8'; ctx.fill(); strokeInk(ctx, 0.5);
    // 頭
    ctx.beginPath(); ctx.ellipse(-0.44, -0.02, 0.32, 0.27, -0.1, 0, TAU);
    ctx.fillStyle = '#5bb4e6'; ctx.fill(); strokeInk(ctx);
    // 紅色蒙面巾（下半臉），巾尾在腦後飄
    ctx.beginPath(); ctx.moveTo(-0.74, 0.06); ctx.quadraticCurveTo(-0.45, 0.2, -0.16, 0.06); ctx.lineTo(-0.18, 0.17); ctx.quadraticCurveTo(-0.45, 0.3, -0.7, 0.16); ctx.closePath();
    ctx.fillStyle = '#e8323f'; ctx.fill(); strokeInk(ctx, 0.5);
    ctx.beginPath(); ctx.moveTo(-0.18, 0.09); ctx.quadraticCurveTo(0.0, 0.03 + Math.sin(t * 6) * 0.05, 0.12, 0.13 + Math.sin(t * 6) * 0.06); ctx.lineTo(-0.16, 0.15); ctx.closePath();
    ctx.fillStyle = '#e8323f'; ctx.fill(); strokeInk(ctx, 0.4);
    // 銳利的眼神
    if (dead) { xEye(ctx, -0.56, -0.08, 0.09); xEye(ctx, -0.3, -0.1, 0.09); }
    else {
      eye(ctx, -0.56, -0.07, 0.11); eye(ctx, -0.3, -0.09, 0.11);
      ctx.strokeStyle = INK; ctx.lineWidth = LW * 0.9;
      ctx.beginPath(); ctx.moveTo(-0.68, -0.24); ctx.lineTo(-0.5, -0.19); ctx.moveTo(-0.18, -0.26); ctx.lineTo(-0.36, -0.2); ctx.stroke();
    }
    // 刀疤（從右眉斜劃到臉頰，帶縫線）
    ctx.strokeStyle = '#ffd1d6'; ctx.lineWidth = 0.03;
    ctx.beginPath(); ctx.moveTo(-0.14, -0.22); ctx.lineTo(-0.24, 0.04); ctx.stroke();
    ctx.lineWidth = 0.018;
    for (const k of [0.3, 0.65]) { const x = -0.14 - 0.1 * k, y = -0.22 + 0.26 * k; ctx.beginPath(); ctx.moveTo(x - 0.035, y - 0.012); ctx.lineTo(x + 0.035, y + 0.012); ctx.stroke(); }
    // 小匕首（叼在嘴邊）
    ctx.save(); ctx.translate(-0.74, 0.16); ctx.rotate(-0.3);
    ctx.beginPath(); ctx.moveTo(0, -0.025); ctx.lineTo(-0.22, 0); ctx.lineTo(0, 0.025); ctx.closePath();
    ctx.fillStyle = '#e4ecf4'; ctx.fill(); strokeInk(ctx, 0.35);
    ctx.fillStyle = '#8a5a2b'; ctx.fillRect(0, -0.02, 0.08, 0.04);
    ctx.restore();
  }

  // ---- 鐵殼寄居蟹：背著鉚釘金屬螺旋殼，紅色身體從殼口探出來（面向左）----
  function drawHermit(ctx, t, dead) {
    const bob = Math.sin(t * 2) * 0.02;
    // 腳
    ctx.strokeStyle = INK;
    ctx.lineWidth = LW * 1.4;
    for (let i = 0; i < 3; i++) {
      const k = Math.sin(t * 4 + i) * 0.03;
      ctx.beginPath();
      ctx.moveTo(-0.2 + i * 0.1, 0.3);
      ctx.lineTo(-0.5 + i * 0.12, 0.42 + k);
      ctx.lineTo(-0.56 + i * 0.14, 0.62);
      ctx.stroke();
    }
    // 金屬殼
    ctx.save();
    ctx.translate(0.2, -0.08 + bob);
    const shell = new Path2D();
    shell.ellipse(0, 0, 0.58, 0.52, -0.15, 0, TAU);
    const sg = ctx.createRadialGradient(-0.2, -0.25, 0.05, 0, 0, 0.7);
    sg.addColorStop(0, '#eef4fb');
    sg.addColorStop(0.45, '#9db0c6');
    sg.addColorStop(1, '#4b5d78');
    ctx.fillStyle = sg;
    ctx.fill(shell);
    // 螺旋紋
    ctx.save();
    ctx.clip(shell);
    ctx.strokeStyle = 'rgba(30,45,70,0.6)';
    ctx.lineWidth = LW * 0.8;
    ctx.beginPath();
    for (let i = 0; i <= 60; i++) {
      const a = i / 60 * TAU * 2.2;
      const rr = 0.05 + i / 60 * 0.5;
      const x = 0.08 + Math.cos(a) * rr, y = -0.04 + Math.sin(a) * rr * 0.9;
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.stroke();
    // 鐵板接縫亮線
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = LW * 0.5;
    ctx.beginPath();
    ctx.arc(-0.1, -0.2, 0.32, 3.4, 4.6);
    ctx.stroke();
    ctx.restore();
    ctx.lineWidth = LW;
    ctx.strokeStyle = INK;
    ctx.stroke(shell);
    // 鉚釘
    for (let i = 0; i < 8; i++) {
      const a = TAU / 8 * i + 0.3;
      const x = Math.cos(a) * 0.48, y = Math.sin(a) * 0.42;
      ctx.beginPath();
      ctx.arc(x, y, 0.045, 0, TAU);
      ctx.fillStyle = '#d7e2ee';
      ctx.fill();
      ctx.lineWidth = LW * 0.5;
      ctx.strokeStyle = INK;
      ctx.stroke();
    }
    // 尖頂
    ctx.beginPath();
    ctx.moveTo(0.32, -0.42);
    ctx.lineTo(0.52, -0.66);
    ctx.lineTo(0.52, -0.36);
    ctx.closePath();
    ctx.fillStyle = '#8193ab';
    ctx.fill();
    ctx.lineWidth = LW * 0.8;
    ctx.stroke();
    ctx.restore();

    // 身體（從殼口探出）
    ctx.beginPath();
    ctx.ellipse(-0.3, 0.14 + bob, 0.34, 0.27, 0.15, 0, TAU);
    ctx.fillStyle = bodyGrad(ctx, palette[0], -0.3, 0.18, 0.34);
    ctx.fill();
    ctx.lineWidth = LW;
    ctx.strokeStyle = INK;
    ctx.stroke();
    // 大螯（會開合）
    const snap = Math.sin(t * 3) * 0.12;
    ctx.save();
    ctx.translate(-0.68, 0.36 + bob);
    ctx.rotate(-0.2 + snap);
    ctx.beginPath();
    ctx.moveTo(0.02, 0);
    ctx.arc(0, 0, 0.18, Math.PI + 0.45, Math.PI - 0.45 + TAU);
    ctx.closePath();
    ctx.fillStyle = bodyGrad(ctx, palette[0], 0, 0, 0.18);
    ctx.fill();
    ctx.lineWidth = LW;
    ctx.stroke();
    ctx.restore();
    // 眼柄與眼睛
    ctx.strokeStyle = INK;
    ctx.lineWidth = LW;
    ctx.beginPath();
    ctx.moveTo(-0.38, 0.02 + bob); ctx.lineTo(-0.44, -0.2 + bob);
    ctx.moveTo(-0.22, 0.0 + bob); ctx.lineTo(-0.2, -0.22 + bob);
    ctx.stroke();
    if (dead) {
      xEye(ctx, -0.45, -0.28 + bob, 0.09);
      xEye(ctx, -0.19, -0.3 + bob, 0.09);
    } else {
      eye(ctx, -0.45, -0.28 + bob, 0.11);
      eye(ctx, -0.19, -0.3 + bob, 0.11);
      ctx.strokeStyle = INK;
      ctx.lineWidth = LW;
      ctx.beginPath();
      ctx.moveTo(-0.56, -0.44 + bob); ctx.lineTo(-0.38, -0.4 + bob);
      ctx.moveTo(-0.08, -0.46 + bob); ctx.lineTo(-0.26, -0.41 + bob);
      ctx.stroke();
    }
    // 嘴
    ctx.strokeStyle = INK;
    ctx.lineWidth = LW * 0.7;
    ctx.beginPath();
    ctx.moveTo(-0.42, 0.18 + bob);
    ctx.quadraticCurveTo(-0.34, 0.12 + bob, -0.26, 0.18 + bob);
    ctx.stroke();
  }

  function xEye(ctx, x, y, s) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = LW;
    ctx.beginPath();
    ctx.moveTo(x - s, y - s); ctx.lineTo(x + s, y + s);
    ctx.moveTo(x + s, y - s); ctx.lineTo(x - s, y + s);
    ctx.stroke();
  }

  // ---- 電光鰻：細長、波浪狀的身體，身上有黃色閃電紋；攻擊時全身放電（面向左）----
  function eelSpine(t, n = 14) {
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const x = -0.78 + u * 1.7;
      const y = Math.sin(u * 5.5 - t * 4) * 0.16 * (0.3 + u) + 0.1;
      pts.push([x, y]);
    }
    return pts;
  }
  function drawZap(ctx, pts, jitter, seed) {
    ctx.beginPath();
    pts.forEach(([x, y], i) => {
      const j = Math.sin(seed * 13.7 + i * 7.3) * jitter;
      i ? ctx.lineTo(x, y + j) : ctx.moveTo(x, y + j);
    });
  }
  function drawEel(ctx, t, dead, st = {}) {
    const zapping = (st.attack || 0) > 0;
    const pts = eelSpine(t);
    const body = new Path2D();
    pts.forEach(([x, y], i) => (i ? body.lineTo(x, y) : body.moveTo(x, y)));
    // 尾鰭
    const [tx, ty] = pts[pts.length - 1];
    ctx.beginPath();
    ctx.moveTo(tx - 0.05, ty);
    ctx.lineTo(tx + 0.2, ty - 0.17);
    ctx.lineTo(tx + 0.16, ty + 0.17);
    ctx.closePath();
    ctx.fillStyle = '#2b6a99';
    ctx.fill();
    ctx.lineWidth = LW * 0.8;
    ctx.strokeStyle = INK;
    ctx.stroke();
    // 背鰭（沿身體的薄鰭）
    ctx.strokeStyle = '#5fc4ff';
    ctx.lineWidth = 0.06;
    ctx.beginPath();
    pts.slice(3).forEach(([x, y], i) => (i ? ctx.lineTo(x, y - 0.19) : ctx.moveTo(x, y - 0.19)));
    ctx.stroke();
    // 身體：粗管子，越往尾越細的效果用兩層描邊模擬
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.5;
    ctx.stroke(body);
    ctx.strokeStyle = '#2f86b8';
    ctx.lineWidth = 0.4;
    ctx.stroke(body);
    ctx.strokeStyle = '#7fd3ff';
    ctx.lineWidth = 0.07;
    ctx.save();
    ctx.translate(0, -0.07);
    ctx.stroke(body);
    ctx.restore();
    // 閃電紋
    ctx.save();
    ctx.strokeStyle = '#ffe14a';
    ctx.lineWidth = 0.045;
    ctx.shadowColor = '#fff36a';
    ctx.shadowBlur = 6;
    drawZap(ctx, pts.slice(2), 0.06, 1);
    ctx.stroke();
    ctx.restore();
    // 頭
    const [hx, hy] = pts[0];
    ctx.beginPath();
    ctx.ellipse(hx - 0.04, hy, 0.27, 0.22, -0.1, 0, TAU);
    ctx.fillStyle = bodyGrad(ctx, { light: '#9fe2ff', base: '#3a95c8', dark: '#1d5a88' }, hx - 0.04, hy, 0.27);
    ctx.fill();
    ctx.lineWidth = LW;
    ctx.strokeStyle = INK;
    ctx.stroke();
    if (dead) xEye(ctx, hx - 0.06, hy - 0.06, 0.07);
    else {
      eye(ctx, hx - 0.06, hy - 0.06, 0.09);
      ctx.strokeStyle = INK;
      ctx.lineWidth = LW;
      ctx.beginPath();
      ctx.moveTo(hx - 0.18, hy - 0.2); ctx.lineTo(hx + 0.02, hy - 0.14);
      ctx.stroke();
    }
    // 嘴與小尖牙
    ctx.strokeStyle = INK;
    ctx.lineWidth = LW * 0.7;
    ctx.beginPath();
    ctx.moveTo(hx - 0.3, hy + 0.06);
    ctx.lineTo(hx - 0.1, hy + 0.1);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(hx - 0.25, hy + 0.07); ctx.lineTo(hx - 0.22, hy + 0.13); ctx.lineTo(hx - 0.19, hy + 0.08);
    ctx.fill();
    // 電光：待機時偶爾閃一下，攻擊時全身放電
    const idleSpark = Math.sin(t * 7) > 0.92;
    if (zapping || idleSpark) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = zapping ? '#fffbd0' : 'rgba(255,240,120,0.8)';
      ctx.lineWidth = zapping ? 0.05 : 0.03;
      ctx.shadowColor = '#ffe14a';
      ctx.shadowBlur = 12;
      const n = zapping ? 6 : 2;
      for (let k = 0; k < n; k++) {
        const seed = Math.floor(t * 20) + k * 3.1;
        const a = (k / n) * TAU + Math.sin(seed) * 0.4;
        const [sx, sy] = pts[(k * 3 + 1) % pts.length];
        const len = zapping ? 0.55 : 0.3;
        const arc = [];
        for (let i = 0; i <= 4; i++) arc.push([sx + Math.cos(a) * len * i / 4, sy + Math.sin(a) * len * i / 4]);
        drawZap(ctx, arc, 0.07, seed);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // ---- 鐵刺海膽：深色圓殼，十根粗大的鋼釘，刺根有鐵環；攻擊時尖刺伸長 ----
  function drawUrchin(ctx, t, dead, st = {}) {
    const ext = 1 + 0.35 * Math.sin(Math.PI * Math.min(1, st.attack || 0));
    const R = 0.56;
    for (let i = 0; i < 10; i++) {
      const a = TAU / 10 * i - Math.PI / 2 + Math.sin(t * 1.5 + i) * 0.04;
      const ux = Math.cos(a), uy = Math.sin(a);
      const px = -uy, py = ux;
      const L = (0.88 + (i % 2) * 0.08) * ext;
      const bw = 0.19;
      ctx.beginPath();
      ctx.moveTo(ux * R * 0.8 + px * bw, uy * R * 0.8 + py * bw);
      ctx.lineTo(ux * L, uy * L);
      ctx.lineTo(ux * R * 0.8 - px * bw, uy * R * 0.8 - py * bw);
      ctx.closePath();
      const g = ctx.createLinearGradient(px * bw, py * bw, -px * bw, -py * bw);
      g.addColorStop(0, '#f2f6fb');
      g.addColorStop(0.5, '#a7b4c6');
      g.addColorStop(1, '#5b6a82');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = LW * 0.7;
      ctx.strokeStyle = INK;
      ctx.stroke();
      // 刺根鐵環
      ctx.beginPath();
      ctx.ellipse(ux * R * 0.98, uy * R * 0.98, 0.14, 0.06, a + Math.PI / 2, 0, TAU);
      ctx.fillStyle = '#c9a44a';
      ctx.fill();
      ctx.lineWidth = LW * 0.5;
      ctx.stroke();
    }
    // 殼
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, TAU);
    const g = ctx.createRadialGradient(-0.15, -0.2, 0.05, 0, 0, R * 1.1);
    g.addColorStop(0, '#8f86b8');
    g.addColorStop(0.55, '#4d4777');
    g.addColorStop(1, '#262343');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = LW;
    ctx.strokeStyle = INK;
    ctx.stroke();
    // 鉚釘點
    ctx.fillStyle = 'rgba(220,225,255,0.55)';
    for (let i = 0; i < 8; i++) {
      const a = TAU / 8 * i + 0.2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 0.36, Math.sin(a) * 0.36, 0.028, 0, TAU);
      ctx.fill();
    }
    // 臉
    if (dead) {
      xEye(ctx, -0.15, -0.04, 0.08);
      xEye(ctx, 0.15, -0.04, 0.08);
    } else {
      eye(ctx, -0.15, -0.02, 0.1);
      eye(ctx, 0.15, -0.02, 0.1);
      ctx.strokeStyle = INK;
      ctx.lineWidth = LW * 1.1;
      ctx.beginPath();
      ctx.moveTo(-0.3, -0.2); ctx.lineTo(-0.06, -0.12);
      ctx.moveTo(0.3, -0.2); ctx.lineTo(0.06, -0.12);
      ctx.stroke();
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = LW * 0.8;
    ctx.beginPath();
    ctx.arc(0, 0.24, 0.09, 1.15 * Math.PI, 1.85 * Math.PI);
    ctx.stroke();
    // 殼的反光
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.ellipse(-0.22, -0.3, 0.12, 0.05, -0.6, 0, TAU);
    ctx.fill();
  }

  // ---- 深海燈籠魚王：大嘴尖牙、頭上發光燈籠、金色王冠、身上一排發光斑點（面向左）----
  function drawAngler(ctx, t, dead, st = {}) {
    const glow = 0.7 + 0.3 * Math.sin(t * 3);
    const chomp = Math.sin(Math.PI * Math.min(1, st.attack || 0));
    // 尾鰭
    ctx.save();
    ctx.translate(0.72, 0.05);
    ctx.rotate(Math.sin(t * 2.5) * 0.15);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(0.2, -0.4, 0.34, -0.42);
    ctx.quadraticCurveTo(0.26, 0, 0.34, 0.42);
    ctx.quadraticCurveTo(0.2, 0.4, 0, 0);
    ctx.fillStyle = '#3c2f6e';
    ctx.fill();
    ctx.lineWidth = LW;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.restore();
    // 背鰭尖刺
    ctx.fillStyle = '#3c2f6e';
    for (let i = 0; i < 4; i++) {
      const x = 0.08 + i * 0.15;
      ctx.beginPath();
      ctx.moveTo(x - 0.07, -0.46 + i * 0.05);
      ctx.lineTo(x + 0.02, -0.68 + i * 0.07);
      ctx.lineTo(x + 0.08, -0.42 + i * 0.05);
      ctx.closePath();
      ctx.fill();
      ctx.lineWidth = LW * 0.7;
      ctx.strokeStyle = INK;
      ctx.stroke();
    }
    // 身體
    const body = new Path2D();
    body.moveTo(-0.82, -0.1);
    body.bezierCurveTo(-0.7, -0.62, 0.3, -0.62, 0.74, -0.05);
    body.bezierCurveTo(0.4, 0.55, -0.5, 0.6, -0.84, 0.2 + chomp * 0.08);
    body.closePath();
    const g = ctx.createRadialGradient(-0.2, -0.25, 0.05, 0, 0, 0.9);
    g.addColorStop(0, '#7a64c4');
    g.addColorStop(0.5, '#463686');
    g.addColorStop(1, '#221a48');
    ctx.fillStyle = g;
    ctx.fill(body);
    // 嘴（張開的深色口）+ 尖牙
    ctx.save();
    ctx.clip(body);
    ctx.fillStyle = '#12082a';
    ctx.beginPath();
    ctx.moveTo(-0.9, -0.04);
    ctx.quadraticCurveTo(-0.5, 0.0, -0.32, 0.1);
    ctx.quadraticCurveTo(-0.5, 0.26 + chomp * 0.12, -0.9, 0.24 + chomp * 0.12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 4; i++) {
      const x = -0.82 + i * 0.12;
      ctx.beginPath();
      ctx.moveTo(x, -0.02 + i * 0.03); ctx.lineTo(x + 0.04, 0.1 + i * 0.02); ctx.lineTo(x + 0.08, -0.0 + i * 0.03);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x + 0.02, 0.22 + chomp * 0.11 - i * 0.02); ctx.lineTo(x + 0.06, 0.12 + chomp * 0.08 - i * 0.01); ctx.lineTo(x + 0.1, 0.21 + chomp * 0.11 - i * 0.02);
      ctx.fill();
    }
    // 腹部發光斑點
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 6; i++) {
      const x = -0.15 + i * 0.13, y = 0.28 - i * 0.03;
      const gg = ctx.createRadialGradient(x, y, 0, x, y, 0.06);
      gg.addColorStop(0, `rgba(160,255,240,${0.9 * glow})`);
      gg.addColorStop(1, 'rgba(160,255,240,0)');
      ctx.fillStyle = gg;
      ctx.beginPath();
      ctx.arc(x, y, 0.06, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
    ctx.lineWidth = LW;
    ctx.strokeStyle = INK;
    ctx.stroke(body);
    // 胸鰭
    ctx.beginPath();
    ctx.ellipse(0.12, 0.18, 0.16, 0.08, 0.6 + Math.sin(t * 4) * 0.2, 0, TAU);
    ctx.fillStyle = '#5a47a0';
    ctx.fill();
    ctx.lineWidth = LW * 0.7;
    ctx.stroke();
    // 王冠
    ctx.save();
    ctx.translate(-0.28, -0.45);
    ctx.rotate(-0.15);
    ctx.beginPath();
    ctx.moveTo(-0.17, 0.06);
    ctx.lineTo(-0.19, -0.14);
    ctx.lineTo(-0.09, -0.04);
    ctx.lineTo(0, -0.18);
    ctx.lineTo(0.09, -0.04);
    ctx.lineTo(0.19, -0.14);
    ctx.lineTo(0.17, 0.06);
    ctx.closePath();
    const cg = ctx.createLinearGradient(0, -0.18, 0, 0.06);
    cg.addColorStop(0, '#fff3a0');
    cg.addColorStop(1, '#e0a000');
    ctx.fillStyle = cg;
    ctx.fill();
    ctx.lineWidth = LW * 0.7;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.fillStyle = '#ff4d6d';
    ctx.beginPath();
    ctx.arc(0, -0.01, 0.035, 0, TAU);
    ctx.fill();
    ctx.restore();
    // 眼睛（小而兇，發黃光）
    if (dead) xEye(ctx, -0.48, -0.2, 0.07);
    else {
      ctx.fillStyle = '#fff36a';
      ctx.beginPath();
      ctx.arc(-0.48, -0.2, 0.08, 0, TAU);
      ctx.fill();
      ctx.lineWidth = LW * 0.6;
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.ellipse(-0.5, -0.2, 0.025, 0.06, 0, 0, TAU);
      ctx.fill();
      ctx.lineWidth = LW * 1.1;
      ctx.beginPath();
      ctx.moveTo(-0.62, -0.36); ctx.lineTo(-0.38, -0.28);
      ctx.stroke();
    }
    // 燈籠：從頭頂彎向前方的觸鬚 + 發光燈泡
    const lx = -0.98 + Math.sin(t * 1.7) * 0.03, ly = -0.62 + Math.cos(t * 1.7) * 0.03;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.07;
    ctx.beginPath();
    ctx.moveTo(-0.5, -0.46);
    ctx.quadraticCurveTo(-0.62, -0.92, lx, ly - 0.1);
    ctx.stroke();
    ctx.strokeStyle = '#5a47a0';
    ctx.lineWidth = 0.035;
    ctx.stroke();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const lg = ctx.createRadialGradient(lx, ly, 0, lx, ly, 0.42 * glow);
    lg.addColorStop(0, 'rgba(255,255,220,1)');
    lg.addColorStop(0.3, 'rgba(255,240,120,0.75)');
    lg.addColorStop(1, 'rgba(120,255,220,0)');
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.arc(lx, ly, 0.42 * glow, 0, TAU);
    ctx.fill();
    ctx.restore();
    ctx.beginPath();
    ctx.arc(lx, ly, 0.1, 0, TAU);
    ctx.fillStyle = dead ? '#8a8a6a' : '#fff7b0';
    ctx.fill();
    ctx.lineWidth = LW * 0.7;
    ctx.strokeStyle = INK;
    ctx.stroke();
  }

  // ---- 鯊魚王（第 7 章最終頭目）：藍灰色大鯊魚、白肚子、大王冠、紅色披風、咧嘴尖牙、粗眉毛、臉上一道疤（面向左）----
  function drawSharkKing(ctx, t, dead, st = {}) {
    const chomp = Math.sin(Math.PI * Math.min(1, st.attack || 0));
    const sway = Math.sin(t * 2.2);
    // 披風（在身體後面飄）
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-0.05, -0.36);
    ctx.quadraticCurveTo(0.3, -0.66 + sway * 0.03, 0.78, -0.46 + sway * 0.05);
    ctx.quadraticCurveTo(0.86, 0.0, 0.8 + sway * 0.05, 0.5);
    ctx.quadraticCurveTo(0.62, 0.42, 0.48, 0.58 + sway * 0.03);
    ctx.quadraticCurveTo(0.3, 0.46, 0.12, 0.56 - sway * 0.03);
    ctx.quadraticCurveTo(0.05, 0.1, -0.05, -0.36);
    ctx.closePath();
    const cape = ctx.createLinearGradient(0, -0.4, 0.3, 0.5);
    cape.addColorStop(0, '#e2384f');
    cape.addColorStop(1, '#8e1530');
    ctx.fillStyle = cape;
    ctx.fill();
    ctx.lineWidth = LW * 0.8;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.restore();
    // 尾鰭（新月形）
    ctx.save();
    ctx.translate(0.66, 0.0);
    ctx.rotate(Math.sin(t * 3) * 0.18);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(0.14, -0.2, 0.36, -0.5);
    ctx.quadraticCurveTo(0.22, -0.12, 0.24, 0.0);
    ctx.quadraticCurveTo(0.24, 0.12, 0.32, 0.34);
    ctx.quadraticCurveTo(0.12, 0.18, 0, 0);
    ctx.closePath();
    ctx.fillStyle = '#4d6f96';
    ctx.fill();
    ctx.lineWidth = LW;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.restore();
    // 背鰭
    ctx.beginPath();
    ctx.moveTo(-0.12, -0.4);
    ctx.quadraticCurveTo(0.02, -0.86, 0.14, -0.9);
    ctx.quadraticCurveTo(0.12, -0.6, 0.26, -0.36);
    ctx.closePath();
    ctx.fillStyle = '#4d6f96';
    ctx.fill();
    ctx.lineWidth = LW;
    ctx.strokeStyle = INK;
    ctx.stroke();
    // 身體（魚雷形，鼻子朝左）
    const body = new Path2D();
    body.moveTo(-0.95, -0.02);
    body.bezierCurveTo(-0.85, -0.5, -0.1, -0.52, 0.7, -0.08);
    body.lineTo(0.7, 0.08);
    body.bezierCurveTo(0.1, 0.5, -0.6, 0.5, -0.9, 0.18 + chomp * 0.1);
    body.closePath();
    const g = ctx.createLinearGradient(0, -0.5, 0, 0.45);
    g.addColorStop(0, '#5f86b3');
    g.addColorStop(0.55, '#7ea4cc');
    g.addColorStop(1, '#a9c6e2');
    ctx.fillStyle = g;
    ctx.fill(body);
    ctx.save();
    ctx.clip(body);
    // 白肚子
    ctx.fillStyle = '#f2f7fc';
    ctx.beginPath();
    ctx.moveTo(-0.95, 0.1);
    ctx.quadraticCurveTo(-0.2, 0.06, 0.62, 0.08);
    ctx.lineTo(0.62, 0.6);
    ctx.lineTo(-0.95, 0.6);
    ctx.closePath();
    ctx.fill();
    // 鰓裂
    ctx.strokeStyle = 'rgba(11,37,71,0.55)';
    ctx.lineWidth = LW * 0.6;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(-0.3 + i * 0.08, -0.2);
      ctx.quadraticCurveTo(-0.34 + i * 0.08, -0.06, -0.3 + i * 0.08, 0.06);
      ctx.stroke();
    }
    // 嘴（咧嘴大笑）+ 兩排三角尖牙
    ctx.fillStyle = '#4a0f22';
    ctx.beginPath();
    ctx.moveTo(-0.92, 0.06);
    ctx.quadraticCurveTo(-0.7, 0.12, -0.46, 0.05);
    ctx.quadraticCurveTo(-0.56, 0.3 + chomp * 0.14, -0.92, 0.26 + chomp * 0.12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 5; i++) {
      const x = -0.9 + i * 0.09;
      const yTop = 0.07 + Math.sin((i / 4) * Math.PI) * 0.03;
      ctx.beginPath();
      ctx.moveTo(x, yTop); ctx.lineTo(x + 0.04, yTop + 0.08); ctx.lineTo(x + 0.08, yTop);
      ctx.fill();
      const yBot = 0.25 + chomp * 0.12 - i * 0.012;
      ctx.beginPath();
      ctx.moveTo(x + 0.01, yBot); ctx.lineTo(x + 0.05, yBot - 0.07); ctx.lineTo(x + 0.09, yBot);
      ctx.fill();
    }
    ctx.restore();
    ctx.lineWidth = LW;
    ctx.strokeStyle = INK;
    ctx.stroke(body);
    // 胸鰭
    ctx.beginPath();
    ctx.moveTo(-0.1, 0.18);
    ctx.quadraticCurveTo(-0.02, 0.48 + Math.sin(t * 3) * 0.04, 0.18, 0.5);
    ctx.quadraticCurveTo(0.1, 0.3, 0.12, 0.16);
    ctx.closePath();
    ctx.fillStyle = '#5f86b3';
    ctx.fill();
    ctx.lineWidth = LW * 0.8;
    ctx.stroke();
    // 披風領口的金扣
    ctx.beginPath();
    ctx.arc(-0.02, -0.3, 0.07, 0, TAU);
    ctx.fillStyle = '#ffd34d';
    ctx.fill();
    ctx.lineWidth = LW * 0.6;
    ctx.stroke();
    // 眼睛（兇狠）+ 粗眉 + 疤
    if (dead) xEye(ctx, -0.6, -0.2, 0.07);
    else {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(-0.6, -0.19, 0.085, 0.07, 0, 0, TAU);
      ctx.fill();
      ctx.lineWidth = LW * 0.6;
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(-0.63, -0.18, 0.035, 0, TAU);
      ctx.fill();
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = LW * 1.3;
    ctx.beginPath();
    ctx.moveTo(-0.74, -0.34); ctx.lineTo(-0.48, -0.26);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(160,40,60,0.85)';
    ctx.lineWidth = LW * 0.5;
    ctx.beginPath();
    ctx.moveTo(-0.5, -0.36); ctx.lineTo(-0.42, -0.08);
    ctx.moveTo(-0.5, -0.27); ctx.lineTo(-0.42, -0.25);
    ctx.moveTo(-0.48, -0.18); ctx.lineTo(-0.4, -0.16);
    ctx.stroke();
    // 王冠（大、五個尖、三顆寶石）
    ctx.save();
    ctx.translate(-0.36, -0.5);
    ctx.rotate(-0.12 + Math.sin(t * 2) * 0.03);
    ctx.beginPath();
    ctx.moveTo(-0.24, 0.08);
    ctx.lineTo(-0.27, -0.16);
    ctx.lineTo(-0.15, -0.05);
    ctx.lineTo(-0.08, -0.22);
    ctx.lineTo(0, -0.07);
    ctx.lineTo(0.08, -0.22);
    ctx.lineTo(0.15, -0.05);
    ctx.lineTo(0.27, -0.16);
    ctx.lineTo(0.24, 0.08);
    ctx.closePath();
    const cg = ctx.createLinearGradient(0, -0.22, 0, 0.08);
    cg.addColorStop(0, '#fff3a0');
    cg.addColorStop(1, '#e09a00');
    ctx.fillStyle = cg;
    ctx.fill();
    ctx.lineWidth = LW * 0.7;
    ctx.strokeStyle = INK;
    ctx.stroke();
    [['#ff4d6d', -0.13], ['#4dd2ff', 0], ['#7dffa8', 0.13]].forEach(([c, x]) => {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(x, 0.0, 0.035, 0, TAU);
      ctx.fill();
    });
    ctx.restore();
  }

  // =====================================================================
  // 各章頭目（企畫書第五節的頭目提案）。全部面向左，座標約在 -1～1 之間。
  // =====================================================================

  // 鯊魚共用身體（隊長、大將軍用；鯊魚王另外有自己的畫法）
  // P = { top, mid, bot, fin, patch: 是否戴眼罩 }
  function drawSharkBase(ctx, t, dead, st, P) {
    const chomp = Math.sin(Math.PI * Math.min(1, st.attack || 0));
    // 尾鰭
    ctx.save();
    ctx.translate(0.66, 0.0);
    ctx.rotate(Math.sin(t * 3) * 0.18);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(0.14, -0.2, 0.34, -0.46);
    ctx.quadraticCurveTo(0.22, -0.12, 0.24, 0.0);
    ctx.quadraticCurveTo(0.24, 0.12, 0.3, 0.32);
    ctx.quadraticCurveTo(0.12, 0.18, 0, 0);
    ctx.closePath();
    ctx.fillStyle = P.fin;
    ctx.fill();
    ctx.lineWidth = LW; ctx.strokeStyle = INK; ctx.stroke();
    ctx.restore();
    // 背鰭
    ctx.beginPath();
    ctx.moveTo(-0.1, -0.4);
    ctx.quadraticCurveTo(0.04, -0.8, 0.16, -0.84);
    ctx.quadraticCurveTo(0.13, -0.58, 0.28, -0.34);
    ctx.closePath();
    ctx.fillStyle = P.fin;
    ctx.fill();
    ctx.lineWidth = LW; ctx.strokeStyle = INK; ctx.stroke();
    // 身體
    const body = new Path2D();
    body.moveTo(-0.95, -0.02);
    body.bezierCurveTo(-0.85, -0.48, -0.1, -0.5, 0.7, -0.08);
    body.lineTo(0.7, 0.08);
    body.bezierCurveTo(0.1, 0.48, -0.6, 0.48, -0.9, 0.18 + chomp * 0.1);
    body.closePath();
    const g = ctx.createLinearGradient(0, -0.5, 0, 0.45);
    g.addColorStop(0, P.top); g.addColorStop(0.55, P.mid); g.addColorStop(1, P.bot);
    ctx.fillStyle = g;
    ctx.fill(body);
    ctx.save();
    ctx.clip(body);
    ctx.fillStyle = '#f2f7fc';
    ctx.beginPath();
    ctx.moveTo(-0.95, 0.1);
    ctx.quadraticCurveTo(-0.2, 0.06, 0.62, 0.08);
    ctx.lineTo(0.62, 0.6); ctx.lineTo(-0.95, 0.6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(11,37,71,0.5)';
    ctx.lineWidth = LW * 0.6;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(-0.3 + i * 0.08, -0.2);
      ctx.quadraticCurveTo(-0.34 + i * 0.08, -0.06, -0.3 + i * 0.08, 0.06);
      ctx.stroke();
    }
    ctx.fillStyle = '#4a0f22';
    ctx.beginPath();
    ctx.moveTo(-0.92, 0.06);
    ctx.quadraticCurveTo(-0.7, 0.12, -0.48, 0.05);
    ctx.quadraticCurveTo(-0.58, 0.28 + chomp * 0.14, -0.92, 0.24 + chomp * 0.12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 4; i++) {
      const x = -0.88 + i * 0.1;
      ctx.beginPath(); ctx.moveTo(x, 0.07); ctx.lineTo(x + 0.045, 0.15); ctx.lineTo(x + 0.09, 0.07); ctx.fill();
      const yb = 0.23 + chomp * 0.12 - i * 0.01;
      ctx.beginPath(); ctx.moveTo(x + 0.01, yb); ctx.lineTo(x + 0.055, yb - 0.07); ctx.lineTo(x + 0.1, yb); ctx.fill();
    }
    ctx.restore();
    ctx.lineWidth = LW; ctx.strokeStyle = INK; ctx.stroke(body);
    // 胸鰭
    ctx.beginPath();
    ctx.moveTo(-0.1, 0.18);
    ctx.quadraticCurveTo(-0.02, 0.46 + Math.sin(t * 3) * 0.04, 0.18, 0.48);
    ctx.quadraticCurveTo(0.1, 0.3, 0.12, 0.16);
    ctx.closePath();
    ctx.fillStyle = P.fin;
    ctx.fill();
    ctx.lineWidth = LW * 0.8; ctx.stroke();
    // 眼睛 + 粗眉（或眼罩）
    if (P.patch) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = LW * 0.6;
      ctx.beginPath(); ctx.moveTo(-0.82, -0.36); ctx.lineTo(-0.3, -0.06); ctx.stroke();
      ctx.fillStyle = '#1a1a24';
      ctx.beginPath(); ctx.ellipse(-0.6, -0.19, 0.1, 0.085, 0.3, 0, TAU); ctx.fill();
    } else if (dead) xEye(ctx, -0.6, -0.2, 0.07);
    else {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.ellipse(-0.6, -0.19, 0.085, 0.07, 0, 0, TAU); ctx.fill();
      ctx.lineWidth = LW * 0.6; ctx.strokeStyle = INK; ctx.stroke();
      ctx.fillStyle = INK;
      ctx.beginPath(); ctx.arc(-0.63, -0.18, 0.035, 0, TAU); ctx.fill();
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = LW * 1.3;
    ctx.beginPath(); ctx.moveTo(-0.74, -0.34); ctx.lineTo(-0.48, -0.26); ctx.stroke();
  }

  // ---- 第 1 章：珊瑚礁鯊魚隊長：青灰色鯊魚、白色船長帽（金色船錨徽章）、珊瑚粉紅領巾 ----
  function drawSharkCaptain(ctx, t, dead, st = {}) {
    drawSharkBase(ctx, t, dead, st, { top: '#4f8f9a', mid: '#79b4bb', bot: '#a8d6d8', fin: '#4f8f9a' });
    // 領巾（脖子下的小三角巾＋結）
    const sw = Math.sin(t * 3) * 0.02;
    ctx.beginPath();
    ctx.moveTo(-0.5, 0.17);
    ctx.lineTo(-0.06, 0.21);
    ctx.lineTo(-0.3 + sw, 0.54);
    ctx.closePath();
    ctx.fillStyle = '#ff7f8e';
    ctx.fill();
    ctx.lineWidth = LW * 0.7; ctx.strokeStyle = INK; ctx.stroke();
    ctx.beginPath(); ctx.arc(-0.27, 0.22, 0.05, 0, TAU);
    ctx.fillStyle = '#ff5c70'; ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    [[-0.32, 0.3], [-0.2, 0.3], [-0.27, 0.38]].forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x, y, 0.018, 0, TAU); ctx.fill(); });
    // 船長帽
    ctx.save();
    ctx.translate(-0.4, -0.46);
    ctx.rotate(-0.18 + Math.sin(t * 2) * 0.03);
    ctx.beginPath(); // 帽頂
    ctx.moveTo(-0.24, 0.02);
    ctx.quadraticCurveTo(-0.3, -0.2, 0.0, -0.24);
    ctx.quadraticCurveTo(0.3, -0.22, 0.26, 0.02);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = LW * 0.7; ctx.strokeStyle = INK; ctx.stroke();
    ctx.fillStyle = '#1d3f7a'; // 帽帶
    ctx.fillRect(-0.24, -0.04, 0.5, 0.07);
    ctx.strokeRect(-0.24, -0.04, 0.5, 0.07);
    ctx.beginPath(); // 帽簷
    ctx.ellipse(-0.08, 0.05, 0.22, 0.05, -0.1, 0, TAU);
    ctx.fillStyle = '#16305e';
    ctx.fill(); ctx.stroke();
    // 金色船錨
    ctx.strokeStyle = '#ffcf3d';
    ctx.lineWidth = 0.03;
    ctx.beginPath();
    ctx.moveTo(0.02, -0.19); ctx.lineTo(0.02, -0.07);
    ctx.moveTo(-0.03, -0.16); ctx.lineTo(0.07, -0.16);
    ctx.moveTo(-0.04, -0.1); ctx.quadraticCurveTo(0.02, -0.04, 0.08, -0.1);
    ctx.stroke();
    ctx.restore();
  }

  // ---- 第 6 章：鯊魚大將軍：深鋼藍色鯊魚、眼罩、尖刺頭盔＋紅色羽飾、金色肩章與勳章 ----
  function drawSharkGeneral(ctx, t, dead, st = {}) {
    drawSharkBase(ctx, t, dead, st, { top: '#3a4a63', mid: '#5f7390', bot: '#94a7bf', fin: '#3a4a63', patch: true });
    // 肩章（胸鰭上方）
    ctx.save();
    ctx.translate(0.02, 0.1);
    ctx.fillStyle = '#ffcf3d';
    ctx.strokeStyle = INK;
    ctx.lineWidth = LW * 0.6;
    ctx.beginPath(); ctx.ellipse(0, 0, 0.16, 0.07, -0.1, 0, TAU); ctx.fill(); ctx.stroke();
    for (let i = 0; i < 6; i++) { // 流蘇
      const x = -0.13 + i * 0.052;
      ctx.beginPath(); ctx.moveTo(x, 0.05); ctx.lineTo(x + Math.sin(t * 3 + i) * 0.01, 0.15); ctx.stroke();
    }
    ctx.restore();
    // 勳章
    ctx.fillStyle = '#e2384f';
    ctx.fillRect(-0.3, 0.12, 0.07, 0.1);
    ctx.beginPath(); ctx.arc(-0.265, 0.27, 0.055, 0, TAU);
    ctx.fillStyle = '#ffcf3d'; ctx.fill();
    ctx.lineWidth = LW * 0.5; ctx.strokeStyle = INK; ctx.stroke();
    // 尖刺頭盔＋羽飾
    ctx.save();
    ctx.translate(-0.42, -0.46);
    ctx.rotate(-0.15);
    ctx.scale(1.25, 1.25);
    // 羽飾
    ctx.beginPath();
    ctx.moveTo(0.0, -0.3);
    ctx.quadraticCurveTo(0.25 + Math.sin(t * 3) * 0.04, -0.5, 0.42, -0.3);
    ctx.quadraticCurveTo(0.22, -0.34, 0.04, -0.22);
    ctx.closePath();
    ctx.fillStyle = '#e2384f';
    ctx.fill();
    ctx.lineWidth = LW * 0.6; ctx.strokeStyle = INK; ctx.stroke();
    // 頭盔
    ctx.beginPath();
    ctx.moveTo(-0.26, 0.06);
    ctx.quadraticCurveTo(-0.26, -0.22, 0.0, -0.22);
    ctx.quadraticCurveTo(0.26, -0.22, 0.26, 0.06);
    ctx.closePath();
    const hg = ctx.createLinearGradient(0, -0.22, 0, 0.06);
    hg.addColorStop(0, '#dfe7f0'); hg.addColorStop(1, '#7e8da0');
    ctx.fillStyle = hg;
    ctx.fill();
    ctx.lineWidth = LW * 0.7; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-0.04, -0.22); ctx.lineTo(0.0, -0.36); ctx.lineTo(0.04, -0.22); ctx.closePath();
    ctx.fillStyle = '#ffcf3d'; ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffcf3d';
    ctx.fillRect(-0.27, 0.0, 0.54, 0.06);
    ctx.strokeRect(-0.27, 0.0, 0.54, 0.06);
    ctx.restore();
  }

  // ---- 第 2 章：海藻巨鰻：橄欖綠的粗大鰻魚，身上披著海藻、下顎尖牙、發黃光的眼睛 ----
  function drawKelpEel(ctx, t, dead, st = {}) {
    const chomp = Math.sin(Math.PI * Math.min(1, st.attack || 0));
    const pts = [];
    for (let i = 0; i <= 16; i++) {
      const u = i / 16;
      pts.push([-0.6 + u * 1.55, Math.sin(u * 5 - t * 2.4) * 0.2 * (0.25 + u) + 0.12 - u * 0.05]);
    }
    const body = new Path2D();
    pts.forEach(([x, y], i) => (i ? body.lineTo(x, y) : body.moveTo(x, y)));
    // 尾鰭
    const [tx, ty] = pts[pts.length - 1];
    ctx.beginPath();
    ctx.moveTo(tx - 0.05, ty); ctx.lineTo(tx + 0.24, ty - 0.22); ctx.lineTo(tx + 0.2, ty + 0.2); ctx.closePath();
    ctx.fillStyle = '#4c7a2a'; ctx.fill();
    ctx.lineWidth = LW * 0.8; ctx.strokeStyle = INK; ctx.stroke();
    // 身體（粗管）
    ctx.lineCap = 'round';
    ctx.strokeStyle = INK; ctx.lineWidth = 0.62; ctx.stroke(body);
    ctx.strokeStyle = '#6b9a35'; ctx.lineWidth = 0.52; ctx.stroke(body);
    ctx.save(); ctx.translate(0, 0.1); ctx.strokeStyle = '#c9d98a'; ctx.lineWidth = 0.16; ctx.stroke(body); ctx.restore();
    // 斑點
    ctx.fillStyle = 'rgba(40,70,20,0.55)';
    pts.slice(3, 15).forEach(([x, y], i) => { if (i % 2 === 0) { ctx.beginPath(); ctx.arc(x, y - 0.1, 0.045, 0, TAU); ctx.fill(); } });
    // 背上長出的海藻（隨水流擺動，像躲在海藻裡）
    [3, 7, 11].forEach((k, j) => {
      const [x, y] = pts[k];
      const sw = Math.sin(t * 2 + j) * 0.07;
      ctx.beginPath();
      ctx.moveTo(x - 0.07, y - 0.2);
      ctx.bezierCurveTo(x - 0.16 + sw, y - 0.38, x + 0.06 + sw, y - 0.5, x - 0.04 + sw * 2, y - 0.72);
      ctx.bezierCurveTo(x + 0.14 + sw, y - 0.5, x + 0.08, y - 0.36, x + 0.07, y - 0.2);
      ctx.closePath();
      ctx.fillStyle = j % 2 ? '#2f8a3c' : '#3fa34a';
      ctx.fill();
      ctx.lineWidth = LW * 0.5; ctx.strokeStyle = '#174d22'; ctx.stroke();
    });
    // 頭
    const [hx, hy] = pts[0];
    ctx.beginPath();
    ctx.ellipse(hx - 0.08, hy - 0.02, 0.34, 0.27, -0.12, 0, TAU);
    ctx.fillStyle = bodyGrad(ctx, { light: '#b7d873', base: '#6b9a35', dark: '#3d6a1d' }, hx - 0.08, hy - 0.02, 0.34);
    ctx.fill();
    ctx.lineWidth = LW; ctx.strokeStyle = INK; ctx.stroke();
    // 嘴與下顎尖牙
    ctx.fillStyle = '#2a0f14';
    ctx.beginPath();
    ctx.moveTo(hx - 0.42, hy + 0.04);
    ctx.quadraticCurveTo(hx - 0.2, hy + 0.06, hx - 0.06, hy + 0.08);
    ctx.quadraticCurveTo(hx - 0.2, hy + 0.2 + chomp * 0.1, hx - 0.4, hy + 0.14 + chomp * 0.1);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff';
    for (let i = 0; i < 3; i++) {
      const x = hx - 0.36 + i * 0.1, yb = hy + 0.15 + chomp * 0.1;
      ctx.beginPath(); ctx.moveTo(x, yb); ctx.lineTo(x + 0.03, yb - 0.1); ctx.lineTo(x + 0.06, yb); ctx.fill();
    }
    // 頭上的海藻
    ctx.beginPath();
    ctx.moveTo(hx - 0.1, hy - 0.26);
    ctx.quadraticCurveTo(hx - 0.3, hy - 0.5 + Math.sin(t * 2) * 0.04, hx - 0.18, hy - 0.62);
    ctx.quadraticCurveTo(hx - 0.12, hy - 0.42, hx + 0.04, hy - 0.26);
    ctx.closePath();
    ctx.fillStyle = '#3fa34a'; ctx.fill();
    ctx.lineWidth = LW * 0.5; ctx.strokeStyle = '#174d22'; ctx.stroke();
    // 眼睛（黃光）
    if (dead) xEye(ctx, hx - 0.14, hy - 0.1, 0.07);
    else {
      ctx.fillStyle = '#fff36a';
      ctx.beginPath(); ctx.arc(hx - 0.14, hy - 0.1, 0.085, 0, TAU); ctx.fill();
      ctx.lineWidth = LW * 0.6; ctx.strokeStyle = INK; ctx.stroke();
      ctx.fillStyle = INK;
      ctx.beginPath(); ctx.ellipse(hx - 0.16, hy - 0.1, 0.022, 0.06, 0, 0, TAU); ctx.fill();
      ctx.lineWidth = LW * 1.2;
      ctx.beginPath(); ctx.moveTo(hx - 0.28, hy - 0.26); ctx.lineTo(hx - 0.04, hy - 0.18); ctx.stroke();
    }
  }

  // ---- 第 3 章：沉船守衛蟹：鏽紅色大螃蟹、殼上長滿藤壺、戴生鏽的鐵頭盔，左鉗拿著船舵當盾牌 ----
  function drawWreckCrab(ctx, t, dead, st = {}) {
    const atk = Math.sin(Math.PI * Math.min(1, st.attack || 0));
    // 腳
    ctx.strokeStyle = INK;
    ctx.lineCap = 'round';
    for (let s = -1; s <= 1; s += 2) {
      for (let i = 0; i < 3; i++) {
        const bx = s * (0.38 + i * 0.1), by = 0.2 + i * 0.04;
        const wig = Math.sin(t * 5 + i + s) * 0.03;
        ctx.lineWidth = 0.11;
        ctx.strokeStyle = INK;
        ctx.beginPath(); ctx.moveTo(bx * 0.7, by - 0.05); ctx.lineTo(bx + s * 0.18, by + 0.05 + wig); ctx.lineTo(bx + s * 0.24, by + 0.32); ctx.stroke();
        ctx.lineWidth = 0.06;
        ctx.strokeStyle = '#b5532f';
        ctx.stroke();
      }
    }
    // 右鉗（舉高）
    ctx.save();
    ctx.translate(0.6, -0.25);
    ctx.rotate(-0.4 - atk * 0.3 + Math.sin(t * 2) * 0.05);
    ctx.beginPath();
    ctx.moveTo(0, 0.1);
    ctx.quadraticCurveTo(0.05, -0.32, 0.22, -0.34);
    ctx.lineTo(0.12, -0.16);
    ctx.lineTo(0.3, -0.18);
    ctx.quadraticCurveTo(0.28, 0.08, 0, 0.1);
    ctx.closePath();
    ctx.fillStyle = '#d0623a'; ctx.fill();
    ctx.lineWidth = LW * 0.8; ctx.strokeStyle = INK; ctx.stroke();
    ctx.restore();
    // 殼
    const shell = new Path2D();
    shell.ellipse(0, 0.02, 0.58, 0.36, 0, 0, TAU);
    ctx.fillStyle = bodyGrad(ctx, { light: '#f08a5d', base: '#c8582f', dark: '#8a3418' }, 0, 0.02, 0.58);
    ctx.fill(shell);
    ctx.save();
    ctx.clip(shell);
    // 鏽斑
    ctx.fillStyle = 'rgba(110,60,20,0.35)';
    [[0.2, 0.15, 0.12], [-0.3, 0.2, 0.08], [0.35, -0.1, 0.07]].forEach(([x, y, r]) => { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); });
    ctx.restore();
    ctx.lineWidth = LW; ctx.strokeStyle = INK; ctx.stroke(shell);
    // 藤壺
    [[0.18, -0.22], [0.32, -0.12], [0.08, -0.28], [0.42, 0.06]].forEach(([x, y]) => {
      ctx.beginPath(); ctx.moveTo(x - 0.05, y + 0.03); ctx.lineTo(x - 0.02, y - 0.05); ctx.lineTo(x + 0.02, y - 0.05); ctx.lineTo(x + 0.05, y + 0.03); ctx.closePath();
      ctx.fillStyle = '#d9d2c4'; ctx.fill();
      ctx.lineWidth = LW * 0.4; ctx.strokeStyle = INK; ctx.stroke();
    });
    // 生鏽的鐵頭盔
    ctx.beginPath();
    ctx.moveTo(-0.42, -0.2);
    ctx.quadraticCurveTo(-0.38, -0.56, -0.05, -0.56);
    ctx.quadraticCurveTo(0.24, -0.54, 0.24, -0.24);
    ctx.closePath();
    const hg = ctx.createLinearGradient(0, -0.56, 0, -0.2);
    hg.addColorStop(0, '#a3a7ad'); hg.addColorStop(1, '#5e6168');
    ctx.fillStyle = hg; ctx.fill();
    ctx.lineWidth = LW * 0.8; ctx.strokeStyle = INK; ctx.stroke();
    ctx.fillStyle = 'rgba(170,90,40,0.6)';
    ctx.beginPath(); ctx.arc(0.05, -0.42, 0.05, 0, TAU); ctx.fill();
    ctx.fillStyle = '#3b3d42';
    [-0.32, -0.16, 0.0, 0.14].forEach((x) => { ctx.beginPath(); ctx.arc(x, -0.26, 0.022, 0, TAU); ctx.fill(); });
    // 眼柄＋眼睛（頭盔下探出）
    [[-0.32, -0.22], [-0.12, -0.24]].forEach(([x, y], i) => {
      ctx.strokeStyle = INK; ctx.lineWidth = 0.07;
      ctx.beginPath(); ctx.moveTo(x, y + 0.08); ctx.lineTo(x - 0.04, y - 0.02); ctx.stroke();
      if (dead) xEye(ctx, x - 0.04, y - 0.04, 0.05);
      else eye(ctx, x - 0.04, y - 0.04, 0.07);
    });
    // 嘴（不爽）
    ctx.strokeStyle = INK; ctx.lineWidth = LW * 0.8;
    ctx.beginPath(); ctx.moveTo(-0.34, 0.06); ctx.quadraticCurveTo(-0.24, 0.0, -0.12, 0.06); ctx.stroke();
    // 左鉗＋船舵盾牌（前景）
    ctx.save();
    ctx.translate(-0.62, 0.12);
    ctx.rotate(Math.sin(t * 1.6) * 0.06 - atk * 0.2);
    const R = 0.28;
    ctx.strokeStyle = '#6b3d1c';
    ctx.lineWidth = 0.06;
    for (let i = 0; i < 8; i++) { // 把手
      const a = (i / 8) * TAU + t * 0.2;
      ctx.beginPath(); ctx.moveTo(Math.cos(a) * 0.08, Math.sin(a) * 0.08); ctx.lineTo(Math.cos(a) * (R + 0.09), Math.sin(a) * (R + 0.09)); ctx.stroke();
      ctx.beginPath(); ctx.arc(Math.cos(a) * (R + 0.1), Math.sin(a) * (R + 0.1), 0.035, 0, TAU); ctx.fillStyle = '#8a5428'; ctx.fill();
    }
    ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU);
    ctx.lineWidth = 0.09; ctx.strokeStyle = INK; ctx.stroke();
    ctx.lineWidth = 0.06; ctx.strokeStyle = '#a0662f'; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 0.09, 0, TAU);
    ctx.fillStyle = '#c9a25a'; ctx.fill();
    ctx.lineWidth = LW * 0.6; ctx.strokeStyle = INK; ctx.stroke();
    // 夾著船舵的鉗子
    ctx.beginPath();
    ctx.moveTo(0.1, 0.22); ctx.quadraticCurveTo(0.3, 0.3, 0.36, 0.12); ctx.quadraticCurveTo(0.22, 0.16, 0.16, 0.06); ctx.closePath();
    ctx.fillStyle = '#d0623a'; ctx.fill();
    ctx.lineWidth = LW * 0.7; ctx.strokeStyle = INK; ctx.stroke();
    ctx.restore();
  }

  // ---- 第 4 章：深海巨型水母：紫紅色發光大傘、傘緣花邊、生氣的臉，長長的觸手與口腕 ----
  function drawMegaJelly(ctx, t, dead, st = {}) {
    const pulse = Math.sin(t * 2.2);
    const atk = Math.sin(Math.PI * Math.min(1, st.attack || 0));
    // 觸手（在傘後）
    for (let i = 0; i < 7; i++) {
      const x0 = -0.46 + i * 0.155;
      ctx.beginPath();
      ctx.moveTo(x0, 0.12);
      for (let k = 1; k <= 8; k++) {
        const y = 0.12 + k * 0.11;
        ctx.lineTo(x0 + Math.sin(k * 0.9 + t * 3 + i) * (0.05 + atk * 0.05), y);
      }
      ctx.strokeStyle = INK; ctx.lineWidth = 0.07; ctx.stroke();
      ctx.strokeStyle = i % 2 ? '#d98ef0' : '#f0a6ff'; ctx.lineWidth = 0.04; ctx.stroke();
    }
    // 口腕（寬緞帶）
    [-0.14, 0.12].forEach((x0, j) => {
      const sw = Math.sin(t * 2 + j * 2) * 0.08;
      ctx.beginPath();
      ctx.moveTo(x0 - 0.07, 0.1);
      ctx.bezierCurveTo(x0 - 0.12 + sw, 0.4, x0 + 0.08 + sw, 0.6, x0 + sw * 1.5, 0.9);
      ctx.bezierCurveTo(x0 + 0.14 + sw, 0.6, x0 + 0.08, 0.36, x0 + 0.08, 0.1);
      ctx.closePath();
      ctx.fillStyle = 'rgba(240,150,230,0.85)'; ctx.fill();
      ctx.lineWidth = LW * 0.6; ctx.strokeStyle = INK; ctx.stroke();
    });
    // 傘
    const W = 0.72 + pulse * 0.03, H = 0.66 - pulse * 0.03;
    const bell = new Path2D();
    bell.moveTo(-W, 0.12);
    bell.bezierCurveTo(-W, -H - 0.1, W, -H - 0.1, W, 0.12);
    for (let i = 0; i < 8; i++) { // 傘緣花邊
      const x1 = W - ((i + 0.5) / 8) * 2 * W, x2 = W - ((i + 1) / 8) * 2 * W;
      bell.quadraticCurveTo(x1, 0.24, x2, 0.12);
    }
    bell.closePath();
    const g = ctx.createRadialGradient(-0.15, -0.35, 0.05, 0, -0.1, 0.9);
    g.addColorStop(0, '#ffd6ff'); g.addColorStop(0.45, '#c45bdc'); g.addColorStop(1, '#6a2096');
    ctx.fillStyle = g;
    ctx.fill(bell);
    // 發光斑點
    ctx.save();
    ctx.clip(bell);
    ctx.globalCompositeOperation = 'lighter';
    [[-0.4, -0.25], [0.35, -0.3], [-0.05, -0.5], [0.5, -0.02], [-0.55, -0.02]].forEach(([x, y], i) => {
      const r = 0.1 * (0.8 + 0.2 * Math.sin(t * 3 + i));
      const gg = ctx.createRadialGradient(x, y, 0, x, y, r);
      gg.addColorStop(0, 'rgba(255,240,255,0.95)'); gg.addColorStop(1, 'rgba(255,160,255,0)');
      ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    });
    ctx.restore();
    ctx.lineWidth = LW; ctx.strokeStyle = INK; ctx.stroke(bell);
    // 臉
    if (dead) { xEye(ctx, -0.22, -0.16, 0.07); xEye(ctx, 0.16, -0.16, 0.07); }
    else {
      eye(ctx, -0.22, -0.16, 0.1);
      eye(ctx, 0.16, -0.16, 0.1);
      ctx.strokeStyle = INK; ctx.lineWidth = LW * 1.2;
      ctx.beginPath(); ctx.moveTo(-0.36, -0.34); ctx.lineTo(-0.12, -0.27); ctx.moveTo(0.3, -0.34); ctx.lineTo(0.06, -0.27); ctx.stroke();
    }
    ctx.strokeStyle = INK; ctx.lineWidth = LW * 0.9;
    ctx.beginPath(); ctx.moveTo(-0.14, 0.02 + atk * 0.02); ctx.quadraticCurveTo(-0.03, -0.06 - atk * 0.06, 0.08, 0.02 + atk * 0.02); ctx.stroke();
  }

  // ---- 第 5 章：冰海巨型海豹：胖胖的灰白海豹、深色斑點、頭戴冰塊頭盔、肩上冰甲、長鬍鬚、吐寒氣 ----
  function drawIceSeal(ctx, t, dead, st = {}) {
    const lunge = Math.sin(Math.PI * Math.min(1, st.attack || 0));
    // 後鰭
    ctx.save();
    ctx.translate(0.72, 0.18);
    ctx.rotate(Math.sin(t * 2) * 0.15);
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.quadraticCurveTo(0.2, -0.2, 0.32, -0.16); ctx.quadraticCurveTo(0.22, 0.0, 0.32, 0.16); ctx.quadraticCurveTo(0.2, 0.2, 0, 0);
    ctx.fillStyle = '#8a9cb0'; ctx.fill();
    ctx.lineWidth = LW * 0.8; ctx.strokeStyle = INK; ctx.stroke();
    ctx.restore();
    // 身體
    const body = new Path2D();
    body.moveTo(-0.86, -0.02);
    body.bezierCurveTo(-0.86, -0.5, 0.1, -0.5, 0.5, -0.12);
    body.quadraticCurveTo(0.76, 0.1, 0.74, 0.2);
    body.bezierCurveTo(0.4, 0.5, -0.5, 0.52, -0.78, 0.26);
    body.quadraticCurveTo(-0.88, 0.14, -0.86, -0.02);
    body.closePath();
    ctx.fillStyle = bodyGrad(ctx, { light: '#f2f7fb', base: '#c4d1de', dark: '#8295aa' }, -0.2, -0.1, 0.9);
    ctx.fill(body);
    ctx.save();
    ctx.clip(body);
    ctx.fillStyle = 'rgba(70,90,115,0.45)';
    [[0.1, -0.2, 0.06], [0.3, -0.05, 0.05], [-0.05, -0.32, 0.04], [0.45, 0.1, 0.045], [0.0, 0.0, 0.035]].forEach(([x, y, r]) => { ctx.beginPath(); ctx.ellipse(x, y, r * 1.4, r, 0.3, 0, TAU); ctx.fill(); });
    ctx.fillStyle = '#f7fbff';
    ctx.beginPath(); ctx.ellipse(-0.1, 0.34, 0.6, 0.16, 0, 0, TAU); ctx.fill();
    ctx.restore();
    ctx.lineWidth = LW; ctx.strokeStyle = INK; ctx.stroke(body);
    // 肩上冰甲
    const ice = (pts) => {
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.fillStyle = 'rgba(170,235,255,0.85)'; ctx.fill();
      ctx.lineWidth = LW * 0.6; ctx.strokeStyle = '#2d6c94'; ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 0.025;
      ctx.beginPath(); ctx.moveTo(pts[0][0] + 0.04, pts[0][1] + 0.03); ctx.lineTo(pts[1][0], pts[1][1] + 0.04); ctx.stroke();
    };
    ice([[-0.05, -0.36], [0.12, -0.44], [0.3, -0.36], [0.26, -0.18], [0.02, -0.2]]);
    ice([[0.3, -0.3], [0.44, -0.3], [0.5, -0.14], [0.34, -0.12]]);
    // 前鰭
    ctx.beginPath();
    ctx.moveTo(-0.22, 0.2);
    ctx.quadraticCurveTo(-0.3, 0.46 + lunge * 0.05, -0.08, 0.5);
    ctx.quadraticCurveTo(-0.06, 0.34, 0.0, 0.2);
    ctx.closePath();
    ctx.fillStyle = '#8a9cb0'; ctx.fill();
    ctx.lineWidth = LW * 0.8; ctx.strokeStyle = INK; ctx.stroke();
    // 冰塊頭盔
    ctx.beginPath();
    ctx.moveTo(-0.84, -0.18); ctx.lineTo(-0.78, -0.46); ctx.lineTo(-0.56, -0.56); ctx.lineTo(-0.3, -0.5); ctx.lineTo(-0.24, -0.3); ctx.lineTo(-0.44, -0.3);
    ctx.closePath();
    ctx.fillStyle = 'rgba(170,235,255,0.9)'; ctx.fill();
    ctx.lineWidth = LW * 0.7; ctx.strokeStyle = '#2d6c94'; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 0.03;
    ctx.beginPath(); ctx.moveTo(-0.74, -0.42); ctx.lineTo(-0.58, -0.5); ctx.stroke();
    // 眼睛＋眉
    if (dead) xEye(ctx, -0.56, -0.16, 0.06);
    else {
      ctx.fillStyle = INK;
      ctx.beginPath(); ctx.arc(-0.56, -0.16, 0.06, 0, TAU); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-0.545, -0.18, 0.02, 0, TAU); ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = LW * 1.2;
      ctx.beginPath(); ctx.moveTo(-0.7, -0.28); ctx.lineTo(-0.46, -0.24); ctx.stroke();
    }
    // 鼻子、嘴、鬍鬚
    ctx.fillStyle = '#2b2f3a';
    ctx.beginPath(); ctx.ellipse(-0.84, -0.02, 0.05, 0.035, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = LW * 0.7;
    ctx.beginPath(); ctx.moveTo(-0.84, 0.02); ctx.quadraticCurveTo(-0.8, 0.1, -0.72, 0.08); ctx.stroke();
    ctx.strokeStyle = 'rgba(11,37,71,0.7)'; ctx.lineWidth = 0.018;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath(); ctx.moveTo(-0.76, 0.0 + i * 0.03); ctx.lineTo(-1.0, -0.06 + i * 0.07); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-0.72, 0.02 + i * 0.03); ctx.lineTo(-0.6, 0.04 + i * 0.06); ctx.stroke();
    }
    // 寒氣
    if (!dead) {
      ctx.fillStyle = 'rgba(230,250,255,0.7)';
      for (let i = 0; i < 3; i++) {
        const k = (t * 0.6 + i / 3) % 1;
        ctx.globalAlpha = (1 - k) * 0.8;
        ctx.beginPath(); ctx.arc(-0.95 - k * 0.3, 0.05 - k * 0.15, 0.03 + k * 0.06, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }

  // ---- 第 4 章：五種螢光水母。共用半透明、會發光的圓頂身體；用顏色＋小配件區分定位（面向左）----
  //   藍：重裝防禦（較大、盾牌徽章、傘緣護甲帶、嚴肅眉毛） 粉紅：治療（愛心、腮紅、笑臉）
  //   綠：毒液（半瞇眼、壞笑小尖牙、觸手滴毒液） 橘：敏捷（頭帶、速度線、張嘴大笑） 紫：全能（最大、金色星星徽章、從容微笑）
  const GLOW_JELLY = {
    bluejelly:   { light: '#e4f6ff', base: '#46b4ff', dark: '#1b55c0', glow: '90,190,255',  tent: ['#7fd0ff', '#b6e6ff'], W: 0.64, H: 0.76 },
    pinkjelly:   { light: '#ffe8f4', base: '#ff86c8', dark: '#c2408a', glow: '255,140,210', tent: ['#ffb0dc', '#ffd6ee'], W: 0.56, H: 0.7 },
    greenjelly:  { light: '#efffdc', base: '#6fdc4c', dark: '#2a8a2e', glow: '130,255,110', tent: ['#9af07a', '#ccffb4'], W: 0.56, H: 0.7 },
    orangejelly: { light: '#fff3da', base: '#ffa23a', dark: '#c95a12', glow: '255,170,70',  tent: ['#ffc27a', '#ffdfb0'], W: 0.52, H: 0.68 },
    purplejelly: { light: '#f4e8ff', base: '#a066f2', dark: '#4e2aa0', glow: '180,130,255', tent: ['#c7a2ff', '#e2d0ff'], W: 0.7, H: 0.82 },
  };
  function starPath(ctx, x, y, r) {
    ctx.beginPath();
    for (let k = 0; k < 10; k++) {
      const a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? r * 0.45 : r;
      k ? ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) : ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath();
  }
  function heartPath(ctx, x, y, s) {
    ctx.beginPath();
    ctx.moveTo(x, y + s * 0.35);
    ctx.bezierCurveTo(x - s * 0.9, y - s * 0.25, x - s * 0.35, y - s * 0.85, x, y - s * 0.35);
    ctx.bezierCurveTo(x + s * 0.35, y - s * 0.85, x + s * 0.9, y - s * 0.25, x, y + s * 0.35);
    ctx.closePath();
  }
  function drawGlowJelly(type) {
    return function (ctx, t, dead, st = {}) {
      const P = GLOW_JELLY[type];
      const pulse = Math.sin(t * 2.6 + type.length);
      const atk = Math.sin(Math.PI * Math.min(1, st.attack || 0));
      const W = P.W + pulse * 0.025, H = P.H - pulse * 0.025, rimY = 0.12;
      const peak = 0.75 * (-H - 0.1) + 0.25 * rimY; // 圓頂最高點
      // 外圍螢光
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const gl = ctx.createRadialGradient(0, -0.12, 0.05, 0, -0.1, W * 1.55);
      gl.addColorStop(0, `rgba(${P.glow},${0.42 + 0.12 * pulse})`);
      gl.addColorStop(1, `rgba(${P.glow},0)`);
      ctx.fillStyle = gl;
      ctx.beginPath(); ctx.arc(0, -0.1, W * 1.55, 0, TAU); ctx.fill();
      ctx.restore();
      // 橘色：身後的速度線
      if (type === 'orangejelly') {
        ctx.strokeStyle = 'rgba(255,220,160,0.85)'; ctx.lineWidth = 0.04;
        [-0.3, -0.08, 0.14].forEach((y, k) => {
          const s = (t * 2 + k * 0.33) % 1;
          ctx.globalAlpha = 1 - s;
          ctx.beginPath(); ctx.moveTo(W + 0.08 + s * 0.12, y); ctx.lineTo(W + 0.3 + s * 0.12, y); ctx.stroke();
        });
        ctx.globalAlpha = 1;
      }
      // 觸手（半透明）
      const nT = type === 'purplejelly' ? 6 : 5, len = type === 'bluejelly' ? 6 : 7;
      const thick = type === 'bluejelly' ? 1.3 : 1;
      for (let i = 0; i < nT; i++) {
        const x0 = -W * 0.72 + i * (W * 1.44 / (nT - 1));
        const pts = [[x0, rimY]];
        for (let k = 1; k <= len; k++) pts.push([x0 + Math.sin(k * 0.9 + t * 3.2 + i) * (0.045 + atk * 0.05), rimY + k * 0.1]);
        ctx.beginPath(); pts.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.globalAlpha = 0.85;
        ctx.strokeStyle = INK; ctx.lineWidth = 0.065 * thick; ctx.stroke();
        ctx.strokeStyle = P.tent[i % 2]; ctx.lineWidth = 0.036 * thick; ctx.stroke();
        ctx.globalAlpha = 1;
        if (type === 'greenjelly' && i % 2 === 0 && !dead) { // 毒液滴落
          const ph = (t * 0.7 + i * 0.37) % 1, [ex, ey] = pts[pts.length - 1];
          const dy = ey + 0.04 + ph * 0.22, r = 0.045;
          ctx.globalAlpha = 1 - ph;
          ctx.beginPath(); ctx.moveTo(ex, dy - r * 1.8); ctx.quadraticCurveTo(ex + r * 1.2, dy, ex, dy + r); ctx.quadraticCurveTo(ex - r * 1.2, dy, ex, dy - r * 1.8);
          ctx.fillStyle = '#7dff5a'; ctx.fill(); ctx.lineWidth = LW * 0.4; ctx.strokeStyle = '#1f5a12'; ctx.stroke();
          ctx.globalAlpha = 1;
        }
      }
      // 傘（半透明＋傘緣花邊）
      const bell = new Path2D();
      bell.moveTo(-W, rimY);
      bell.bezierCurveTo(-W, -H - 0.1, W, -H - 0.1, W, rimY);
      for (let i = 0; i < 7; i++) {
        const x1 = W - ((i + 0.5) / 7) * 2 * W, x2 = W - ((i + 1) / 7) * 2 * W;
        bell.quadraticCurveTo(x1, rimY + 0.11, x2, rimY);
      }
      bell.closePath();
      const g = ctx.createRadialGradient(-0.15, peak + 0.2, 0.04, 0, -0.1, W * 1.2);
      g.addColorStop(0, P.light); g.addColorStop(0.5, P.base); g.addColorStop(1, P.dark);
      ctx.save();
      ctx.globalAlpha = 0.86;
      ctx.fillStyle = g; ctx.fill(bell);
      ctx.globalAlpha = 1;
      ctx.clip(bell);
      ctx.globalCompositeOperation = 'lighter'; // 體內的螢光斑點
      [[-0.38, -0.25], [0.34, -0.22], [0.0, peak + 0.12], [0.45, 0.02], [-0.5, 0.0]].forEach(([x, y], i) => {
        const r = 0.09 * (0.8 + 0.25 * Math.sin(t * 3 + i * 1.7));
        const gg = ctx.createRadialGradient(x * W / 0.6, y, 0, x * W / 0.6, y, r);
        gg.addColorStop(0, 'rgba(255,255,255,0.8)'); gg.addColorStop(1, `rgba(${P.glow},0)`);
        ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(x * W / 0.6, y, r, 0, TAU); ctx.fill();
      });
      ctx.globalCompositeOperation = 'source-over';
      if (type === 'bluejelly') { // 傘緣護甲帶
        ctx.fillStyle = 'rgba(20,60,150,0.55)';
        ctx.fillRect(-W, rimY - 0.1, W * 2, 0.1);
        ctx.fillStyle = '#d8ecff';
        for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.arc(k * W * 0.36, rimY - 0.05, 0.022, 0, TAU); ctx.fill(); }
      }
      if (type === 'orangejelly') { // 頭帶
        ctx.fillStyle = '#e8322f';
        ctx.fillRect(-W, peak + 0.1, W * 2, 0.09);
      }
      ctx.restore();
      // 光澤
      ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 0.05;
      ctx.beginPath(); ctx.arc(-W * 0.1, -0.08, W * 0.72, Math.PI * 1.12, Math.PI * 1.38); ctx.stroke();
      ctx.lineWidth = LW; ctx.strokeStyle = INK; ctx.stroke(bell);
      // 頭帶的結（飄在右後方）
      if (type === 'orangejelly') {
        const ky = peak + 0.145, kx = W * 0.92, sw = Math.sin(t * 6) * 0.04;
        ctx.fillStyle = '#e8322f';
        for (const [dx, dy] of [[0.24, -0.06 + sw], [0.22, 0.08 - sw]]) {
          ctx.beginPath(); ctx.moveTo(kx, ky); ctx.lineTo(kx + dx, ky + dy - 0.04); ctx.lineTo(kx + dx - 0.03, ky + dy + 0.04); ctx.closePath();
          ctx.fill(); ctx.lineWidth = LW * 0.6; ctx.strokeStyle = INK; ctx.stroke();
        }
      }
      // 頂部徽章
      const by = peak + 0.17;
      if (type === 'bluejelly') { // 盾牌
        const s = 0.24;
        ctx.save(); ctx.translate(0.02, by + 0.02);
        ctx.beginPath(); ctx.moveTo(0, -s * 0.55); ctx.quadraticCurveTo(s * 0.3, -s * 0.4, s * 0.48, -s * 0.42);
        ctx.quadraticCurveTo(s * 0.5, s * 0.25, 0, s * 0.58); ctx.quadraticCurveTo(-s * 0.5, s * 0.25, -s * 0.48, -s * 0.42);
        ctx.quadraticCurveTo(-s * 0.3, -s * 0.4, 0, -s * 0.55); ctx.closePath();
        const sg = ctx.createLinearGradient(0, -s * 0.5, 0, s * 0.6); sg.addColorStop(0, '#f2f8ff'); sg.addColorStop(1, '#7f9cc4');
        ctx.fillStyle = sg; ctx.fill(); strokeInk(ctx, 0.7);
        ctx.fillStyle = '#2f7bff'; ctx.fillRect(-s * 0.08, -s * 0.32, s * 0.16, s * 0.6);
        ctx.restore();
      } else if (type === 'pinkjelly') { // 發光愛心
        heartPath(ctx, 0.02, by + 0.02, 0.2);
        ctx.fillStyle = '#ffffff'; ctx.fill(); strokeInk(ctx, 0.6);
        ctx.fillStyle = '#ff4a8a'; ctx.fillRect(-0.005, by - 0.07, 0.05, 0.13); ctx.fillRect(-0.045, by - 0.03, 0.13, 0.05);
      } else if (type === 'greenjelly') { // 毒液滴徽章
        const x = 0.02, y = by + 0.02, r = 0.08;
        ctx.beginPath(); ctx.moveTo(x, y - r * 1.9); ctx.quadraticCurveTo(x + r * 1.3, y, x, y + r); ctx.quadraticCurveTo(x - r * 1.3, y, x, y - r * 1.9); ctx.closePath();
        ctx.fillStyle = '#b44bd8'; ctx.fill(); strokeInk(ctx, 0.6);
        ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.arc(x - r * 0.35, y - r * 0.2, r * 0.25, 0, TAU); ctx.fill();
      } else if (type === 'purplejelly') { // 金色星星
        starPath(ctx, 0.02, by + 0.01, 0.13);
        ctx.fillStyle = '#ffd84a'; ctx.fill(); strokeInk(ctx, 0.6);
      }
      // 臉
      const ey = -0.06, ex1 = -0.2, ex2 = 0.14, er = type === 'purplejelly' ? 0.12 : 0.11;
      if (dead) { xEye(ctx, ex1, ey, 0.07); xEye(ctx, ex2, ey, 0.07); }
      else {
        eye(ctx, ex1, ey, er); eye(ctx, ex2, ey, er);
        ctx.strokeStyle = INK; ctx.lineWidth = LW * 1.1;
        if (type === 'greenjelly') { // 半瞇眼：上眼皮
          ctx.fillStyle = P.base;
          for (const x of [ex1, ex2]) { ctx.beginPath(); ctx.arc(x, ey, er + 0.01, Math.PI * 1.02, Math.PI * 1.98); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.moveTo(x - er, ey - 0.01); ctx.lineTo(x + er, ey - 0.01); ctx.stroke(); }
        }
        if (type === 'bluejelly') { ctx.beginPath(); ctx.moveTo(ex1 - 0.12, ey - 0.2); ctx.lineTo(ex1 + 0.08, ey - 0.15); ctx.moveTo(ex2 + 0.12, ey - 0.2); ctx.lineTo(ex2 - 0.08, ey - 0.15); ctx.stroke(); }
        if (type === 'orangejelly') { ctx.beginPath(); ctx.moveTo(ex1 - 0.11, ey - 0.19); ctx.lineTo(ex1 + 0.08, ey - 0.16); ctx.moveTo(ex2 + 0.11, ey - 0.19); ctx.lineTo(ex2 - 0.08, ey - 0.16); ctx.stroke(); }
        if (type === 'pinkjelly' || type === 'purplejelly') { blush(ctx, ex1 - 0.06, ey + 0.13); blush(ctx, ex2 + 0.06, ey + 0.13); }
      }
      // 嘴
      const my = ey + 0.13;
      ctx.strokeStyle = INK; ctx.lineWidth = LW * 0.9;
      if (type === 'orangejelly' || atk > 0.2) { // 張嘴
        ctx.beginPath(); ctx.moveTo(-0.1, my); ctx.quadraticCurveTo(-0.03, my + 0.13 + atk * 0.04, 0.05, my); ctx.closePath();
        ctx.fillStyle = '#7a1f2a'; ctx.fill(); ctx.stroke();
      } else if (type === 'bluejelly') {
        ctx.beginPath(); ctx.moveTo(-0.09, my + 0.02); ctx.lineTo(0.04, my + 0.02); ctx.stroke();
      } else if (type === 'greenjelly') { // 壞笑＋小尖牙
        ctx.beginPath(); ctx.moveTo(-0.11, my); ctx.quadraticCurveTo(-0.02, my + 0.08, 0.07, my - 0.02); ctx.stroke();
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(0.0, my + 0.035); ctx.lineTo(0.035, my + 0.02); ctx.lineTo(0.02, my + 0.08); ctx.closePath(); ctx.fill(); strokeInk(ctx, 0.4);
      } else {
        ctx.beginPath(); ctx.moveTo(-0.09, my); ctx.quadraticCurveTo(-0.025, my + 0.07, 0.04, my); ctx.stroke();
      }
    };
  }

  // ---- 第 5 章：極地冰海的四種南極動物（可愛、輕度擬人化）----
  // 企鵝共用：蛋形身體＋圓頭（同一條外框）、白肚子、橘色腳、會拍動的鰭狀翅膀；kind 決定物種特徵
  function drawPenguin(kind) {
    const EMP = kind === 'emperor';
    return function (ctx, t, dead, st = {}) {
      const atk = Math.sin(Math.PI * Math.min(1, st.attack || 0));
      const sway = Math.sin(t * 2.4) * 0.05;
      ctx.rotate(sway);
      ctx.translate(0, EMP ? -0.02 : 0.04);
      if (!EMP) ctx.scale(0.9, 0.9);
      // 腳
      ctx.fillStyle = '#ff9a2a';
      for (const x of [-0.17, 0.17]) { ctx.beginPath(); ctx.ellipse(x, 0.66, 0.15, 0.06, 0, 0, TAU); ctx.fill(); strokeInk(ctx, 0.7); }
      // 翅膀（在身體後）
      const flap = Math.sin(t * 3) * 0.08 + atk * 0.6;
      for (const sd of [-1, 1]) {
        ctx.save();
        ctx.translate(sd * 0.42, -0.02);
        ctx.rotate(sd * (0.25 + flap));
        ctx.beginPath(); ctx.ellipse(sd * 0.06, 0.24, 0.1, 0.3, 0, 0, TAU);
        ctx.fillStyle = '#26324a'; ctx.fill(); strokeInk(ctx, 0.8);
        ctx.restore();
      }
      // 身體＋頭（同一條外框）
      const body = new Path2D();
      body.ellipse(0, 0.18, 0.46, 0.5, 0, 0, TAU);
      body.ellipse(0, -0.36, 0.36, 0.34, 0, 0, TAU);
      ctx.fillStyle = bodyGrad(ctx, { light: '#56688a', base: '#2c3954', dark: '#151c2c' }, 0, -0.1, 0.7);
      ctx.fill(body);
      ctx.save();
      ctx.clip(body);
      // 白肚子
      ctx.fillStyle = bodyGrad(ctx, { light: '#ffffff', base: '#f4f7fb', dark: '#cdd8e6' }, -0.05, 0.2, 0.5);
      ctx.beginPath(); ctx.ellipse(-0.03, 0.26, 0.33, 0.42, 0, 0, TAU); ctx.fill();
      if (EMP) {
        // 帝王企鵝：胸口上方淡黃色、臉頰兩側橘黃色耳斑
        const yg = ctx.createLinearGradient(0, -0.2, 0, 0.15);
        yg.addColorStop(0, 'rgba(255,214,110,0.95)'); yg.addColorStop(1, 'rgba(255,240,200,0)');
        ctx.fillStyle = yg; ctx.beginPath(); ctx.ellipse(-0.03, -0.02, 0.3, 0.2, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#ffb52e'; // 耳斑：在眼睛後方、頭的兩側往下延伸
        for (const sd of [-1, 1]) { ctx.beginPath(); ctx.ellipse(sd * 0.33, -0.3, 0.07, 0.16, sd * -0.35, 0, TAU); ctx.fill(); }
      } else {
        // 帽帶企鵝：白臉、黑色頭頂、下巴一條細黑帶（帽帶）
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.ellipse(-0.01, -0.28, 0.34, 0.28, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#1b2234';
        ctx.beginPath(); ctx.ellipse(0, -0.66, 0.42, 0.18, 0, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#1b2234'; ctx.lineWidth = 0.032; // 帽帶：從兩側耳後繞過下巴
        ctx.beginPath(); ctx.moveTo(-0.33, -0.36); ctx.quadraticCurveTo(-0.04, -0.02, 0.32, -0.36); ctx.stroke();
      }
      ctx.restore();
      ctx.lineWidth = LW; ctx.strokeStyle = INK; ctx.stroke(body);
      // 眼睛
      const ey = EMP ? -0.38 : -0.33;
      if (dead) { xEye(ctx, -0.16, ey, 0.06); xEye(ctx, 0.1, ey, 0.06); }
      else {
        eye(ctx, -0.16, ey, 0.1); eye(ctx, 0.1, ey, 0.1);
        if (!EMP) { blush(ctx, -0.27, ey + 0.14); blush(ctx, 0.22, ey + 0.14); }
      }
      // 嘴喙（朝左下）
      ctx.beginPath();
      ctx.moveTo(-0.07, ey + 0.09); ctx.lineTo(-0.28 - atk * 0.05, ey + 0.155); ctx.lineTo(-0.05, ey + 0.19); ctx.closePath();
      ctx.fillStyle = EMP ? '#4a4a58' : '#3a3a46'; ctx.fill();
      ctx.lineWidth = LW * 0.5; ctx.strokeStyle = '#8b97ad'; ctx.stroke(); // 淺色描邊：黑頭上也看得到嘴喙
      if (EMP) { // 下喙的橘粉色條紋
        ctx.beginPath(); ctx.moveTo(-0.06, ey + 0.15); ctx.lineTo(-0.23, ey + 0.16); ctx.lineTo(-0.05, ey + 0.19); ctx.closePath();
        ctx.fillStyle = '#ff9a6e'; ctx.fill();
        // 擬人化裝飾：小金冠
        ctx.save(); ctx.translate(0.04, -0.7); ctx.rotate(0.15);
        ctx.beginPath(); ctx.moveTo(-0.14, 0.06); ctx.lineTo(-0.14, -0.06); ctx.lineTo(-0.07, 0.0); ctx.lineTo(0, -0.09); ctx.lineTo(0.07, 0.0); ctx.lineTo(0.14, -0.06); ctx.lineTo(0.14, 0.06); ctx.closePath();
        ctx.fillStyle = '#ffd23d'; ctx.fill(); strokeInk(ctx, 0.6);
        ctx.fillStyle = '#4ab8ff'; ctx.beginPath(); ctx.arc(0, 0.02, 0.025, 0, TAU); ctx.fill();
        ctx.restore();
      } else { // 擬人化裝飾：藍色小圍巾
        ctx.save();
        ctx.beginPath(); ctx.moveTo(-0.34, -0.12); ctx.quadraticCurveTo(-0.02, 0.02, 0.34, -0.12); ctx.lineTo(0.33, -0.03); ctx.quadraticCurveTo(-0.02, 0.11, -0.33, -0.03); ctx.closePath();
        ctx.fillStyle = '#3aa0ff'; ctx.fill(); strokeInk(ctx, 0.6);
        const sw = Math.sin(t * 4) * 0.03;
        ctx.beginPath(); ctx.moveTo(0.22, -0.06); ctx.lineTo(0.34 + sw, 0.2); ctx.lineTo(0.22 + sw, 0.22); ctx.lineTo(0.14, -0.03); ctx.closePath();
        ctx.fill(); strokeInk(ctx, 0.6);
        ctx.restore();
      }
    };
  }

  // ---- 食蟹海豹：圓潤的銀黃色海豹、細長吻部、大眼睛、長鬍鬚；坐起來面向左 ----
  function drawCrabeaterSeal(ctx, t, dead, st = {}) {
    const atk = Math.sin(Math.PI * Math.min(1, st.attack || 0));
    const breathe = 1 + Math.sin(t * 2) * 0.02;
    // 尾鰭
    ctx.save(); ctx.translate(0.62, 0.48); ctx.rotate(Math.sin(t * 2.2) * 0.15);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(0.22, -0.18, 0.3, -0.1); ctx.quadraticCurveTo(0.2, 0.02, 0.3, 0.14); ctx.quadraticCurveTo(0.2, 0.18, 0, 0.04); ctx.closePath();
    ctx.fillStyle = '#b8a98e'; ctx.fill(); strokeInk(ctx, 0.8);
    ctx.restore();
    // 身體（坐姿水滴形）
    ctx.save(); ctx.scale(1, breathe);
    const body = new Path2D();
    body.moveTo(-0.4, -0.5);
    body.bezierCurveTo(-0.05, -0.72, 0.3, -0.35, 0.42, 0.0);
    body.bezierCurveTo(0.55, 0.35, 0.72, 0.5, 0.62, 0.6);
    body.bezierCurveTo(0.3, 0.7, -0.45, 0.72, -0.55, 0.45);
    body.bezierCurveTo(-0.65, 0.1, -0.7, -0.3, -0.4, -0.5);
    body.closePath();
    ctx.fillStyle = bodyGrad(ctx, { light: '#fbf6ea', base: '#e3d7bd', dark: '#a89673' }, -0.1, 0, 0.8);
    ctx.fill(body);
    ctx.save(); ctx.clip(body);
    ctx.fillStyle = 'rgba(150,130,100,0.35)'; // 淡淡的斑紋
    [[0.25, 0.1, 0.06], [0.35, 0.35, 0.05], [0.1, 0.45, 0.04]].forEach(([x, y, r]) => { ctx.beginPath(); ctx.ellipse(x, y, r * 1.5, r, 0.4, 0, TAU); ctx.fill(); });
    ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.ellipse(-0.15, 0.3, 0.25, 0.3, 0, 0, TAU); ctx.fill();
    ctx.restore();
    ctx.lineWidth = LW; ctx.strokeStyle = INK; ctx.stroke(body);
    ctx.restore();
    // 細長吻部
    ctx.beginPath(); ctx.ellipse(-0.6, -0.22, 0.2, 0.12, -0.1, 0, TAU);
    ctx.fillStyle = '#efe4cc'; ctx.fill(); strokeInk(ctx, 0.8);
    ctx.fillStyle = INK; ctx.beginPath(); ctx.ellipse(-0.77, -0.26, 0.045, 0.035, 0, 0, TAU); ctx.fill(); // 鼻頭
    ctx.strokeStyle = INK; ctx.lineWidth = LW * 0.7;
    ctx.beginPath(); ctx.moveTo(-0.7, -0.15 + atk * 0.03); ctx.quadraticCurveTo(-0.62, -0.1 - atk * 0.06, -0.54, -0.14); ctx.stroke();
    // 鬍鬚
    ctx.strokeStyle = 'rgba(40,40,50,0.7)'; ctx.lineWidth = 0.015;
    const tw = Math.sin(t * 3) * 0.02;
    for (const dy of [-0.05, 0, 0.05]) { ctx.beginPath(); ctx.moveTo(-0.66, -0.2 + dy); ctx.lineTo(-0.92, -0.24 + dy * 2.2 + tw); ctx.stroke(); }
    // 眼睛
    if (dead) { xEye(ctx, -0.42, -0.36, 0.06); xEye(ctx, -0.18, -0.38, 0.06); }
    else { eye(ctx, -0.42, -0.36, 0.1); eye(ctx, -0.18, -0.38, 0.1); blush(ctx, -0.36, -0.18); }
    // 前鰭
    ctx.save(); ctx.translate(-0.25, 0.32); ctx.rotate(0.5 + Math.sin(t * 2.5) * 0.1 - atk * 0.5);
    ctx.beginPath(); ctx.ellipse(0, 0.1, 0.08, 0.18, 0, 0, TAU);
    ctx.fillStyle = '#c9b996'; ctx.fill(); strokeInk(ctx, 0.7);
    ctx.restore();
  }

  // ---- 南極毛皮海獅：趴在冰塊上呼呼大睡（閉眼、微張嘴、頭上 Zzz、呼吸起伏、偶爾抖鬍鬚／動鰭／翻身；被打時短暫驚醒）----
  function drawFurSeal(ctx, t, dead, st = {}) {
    const hurt = st.hurt || 0, atk = Math.sin(Math.PI * Math.min(1, st.attack || 0));
    const awake = !dead && (hurt > 0.15 || atk > 0.2); // 被打或攻擊時短暫睜眼
    const breathe = Math.sin(t * 1.4);
    const roll = Math.pow(Math.max(0, Math.sin(t * 0.37)), 12) * 0.08; // 偶爾稍微翻動身體
    // 冰塊
    ctx.beginPath(); ctx.roundRect(-0.86, 0.42, 1.72, 0.24, 0.08);
    const ig = ctx.createLinearGradient(0, 0.42, 0, 0.66); ig.addColorStop(0, '#f2fbff'); ig.addColorStop(1, '#9fd2ee');
    ctx.fillStyle = ig; ctx.fill(); strokeInk(ctx, 0.8);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 0.025;
    ctx.beginPath(); ctx.moveTo(-0.7, 0.47); ctx.lineTo(-0.4, 0.47); ctx.moveTo(0.3, 0.48); ctx.lineTo(0.55, 0.48); ctx.stroke();
    ctx.save();
    ctx.translate(0, 0.42); ctx.rotate(roll); ctx.scale(1, 1 + breathe * 0.035); ctx.translate(0, -0.42); // 呼吸起伏（貼著冰面）
    // 後鰭
    const flick = Math.pow(Math.max(0, Math.sin(t * 0.53 + 1)), 16); // 偶爾動一下鰭
    ctx.save(); ctx.translate(0.66, 0.36); ctx.rotate(-0.2 - flick * 0.5);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(0.18, -0.16, 0.26, -0.08); ctx.quadraticCurveTo(0.18, 0.02, 0.26, 0.1); ctx.quadraticCurveTo(0.16, 0.14, 0, 0.05); ctx.closePath();
    ctx.fillStyle = '#5e4632'; ctx.fill(); strokeInk(ctx, 0.7);
    ctx.restore();
    // 身體（趴著）
    const body = new Path2D();
    body.moveTo(-0.5, 0.42);
    body.bezierCurveTo(-0.6, 0.05, -0.2, -0.08, 0.2, 0.0);
    body.bezierCurveTo(0.5, 0.05, 0.72, 0.2, 0.7, 0.42);
    body.closePath();
    ctx.fillStyle = bodyGrad(ctx, { light: '#b8916c', base: '#8a6748', dark: '#5a412c' }, 0.1, 0.1, 0.7);
    ctx.fill(body);
    ctx.save(); ctx.clip(body);
    ctx.fillStyle = 'rgba(255,230,200,0.35)'; ctx.beginPath(); ctx.ellipse(-0.05, 0.4, 0.4, 0.12, 0, 0, TAU); ctx.fill();
    ctx.restore();
    ctx.lineWidth = LW; ctx.strokeStyle = INK; ctx.stroke(body);
    // 頭（靠在前鰭上）
    ctx.save(); ctx.translate(-0.52, 0.2); ctx.rotate(0.12 + (awake ? -0.15 : 0));
    const head = new Path2D();
    head.ellipse(0, -0.02, 0.32, 0.26, 0, 0, TAU);
    ctx.fillStyle = bodyGrad(ctx, { light: '#e2c19c', base: '#b48d68', dark: '#7a5a3e' }, 0, 0, 0.34);
    ctx.fill(head); ctx.lineWidth = LW; ctx.strokeStyle = INK; ctx.stroke(head);
    ctx.fillStyle = '#6b4e36'; ctx.beginPath(); ctx.ellipse(0.14, -0.24, 0.05, 0.07, 0.4, 0, TAU); ctx.fill(); strokeInk(ctx, 0.5); // 小耳朵
    // 吻部
    ctx.beginPath(); ctx.ellipse(-0.26, 0.06, 0.13, 0.1, 0, 0, TAU); ctx.fillStyle = '#ecd6bc'; ctx.fill(); strokeInk(ctx, 0.6);
    ctx.fillStyle = INK; ctx.beginPath(); ctx.ellipse(-0.33, 0.03, 0.035, 0.028, 0, 0, TAU); ctx.fill();
    // 嘴巴微張（呼吸時開合）
    ctx.beginPath(); ctx.ellipse(-0.24, 0.13, 0.03, 0.018 + Math.max(0, breathe) * 0.012, 0, 0, TAU); ctx.fillStyle = '#5a1f22'; ctx.fill();
    // 鬍鬚（偶爾抖動）
    const tw = Math.pow(Math.max(0, Math.sin(t * 0.8)), 10) * Math.sin(t * 40) * 0.04;
    ctx.strokeStyle = 'rgba(40,30,20,0.75)'; ctx.lineWidth = 0.014;
    for (const dy of [-0.03, 0.02, 0.07]) { ctx.beginPath(); ctx.moveTo(-0.28, 0.06 + dy); ctx.lineTo(-0.5, 0.03 + dy * 2 + tw); ctx.stroke(); }
    // 眼睛：平常閉眼（彎弧），被打時睜開
    if (dead) { xEye(ctx, -0.12, -0.06, 0.05); xEye(ctx, 0.08, -0.06, 0.05); }
    else if (awake) { eye(ctx, -0.12, -0.07, 0.085); eye(ctx, 0.08, -0.07, 0.085); }
    else { ctx.strokeStyle = INK; ctx.lineWidth = LW * 1.1; for (const x of [-0.12, 0.08]) { ctx.beginPath(); ctx.arc(x, -0.08, 0.065, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke(); } } // 兩眼緊閉
    if (!dead) blush(ctx, 0.12, 0.08);
    ctx.restore();
    // 前鰭（頭枕著）
    ctx.save(); ctx.translate(-0.35, 0.38); ctx.rotate(-1.3 + flick * 0.2);
    ctx.beginPath(); ctx.ellipse(0, 0.08, 0.06, 0.16, 0, 0, TAU);
    ctx.fillStyle = '#6b4e36'; ctx.fill(); strokeInk(ctx, 0.6);
    ctx.restore();
    ctx.restore();
    // 驚醒的「！」或睡覺的 Zzz
    if (dead) return;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    if (awake) {
      ctx.font = '900 0.3px "Segoe UI", sans-serif';
      ctx.lineWidth = 0.05; ctx.strokeStyle = INK; ctx.strokeText('!', -0.3, -0.35);
      ctx.fillStyle = '#ffe14a'; ctx.fillText('!', -0.3, -0.35);
    } else {
      for (let k = 0; k < 3; k++) {
        const ph = (t * 0.45 + k / 3) % 1;
        ctx.globalAlpha = Math.sin(Math.PI * ph);
        ctx.font = `900 ${0.18 + ph * 0.14}px "Segoe UI", sans-serif`;
        const x = -0.4 + ph * 0.35 + Math.sin(ph * 6) * 0.04, y = -0.12 - ph * 0.5;
        ctx.lineWidth = 0.035; ctx.strokeStyle = '#1b3a66'; ctx.strokeText('Z', x, y);
        ctx.fillStyle = '#ffffff'; ctx.fillText('Z', x, y);
      }
      ctx.globalAlpha = 1;
    }
  }

  // ---- 第 6 章：鯊魚軍團（梭魚、石斑魚、公牛鯊、雙髻鯊）。共用軍事配件：鋼盔、鉚釘護甲、紅底白鯊鰭的軍團徽章 ----
  //   裝甲由輕到重：雙髻鯊（輕裝：頭帶、護目鏡）＜ 梭魚（簡單鋼盔）＜ 石斑魚（鋼盔＋胸甲）＜ 公牛鯊（面罩重盔＋肩甲＋胸甲）
  function armyBadge(ctx, x, y, r) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
    ctx.fillStyle = '#d8323f'; ctx.fill();
    ctx.lineWidth = r * 0.28; ctx.strokeStyle = '#ffcf3d'; ctx.stroke();
    ctx.lineWidth = LW * 0.45; ctx.strokeStyle = INK; ctx.beginPath(); ctx.arc(x, y, r * 1.14, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - r * 0.5, y + r * 0.42); ctx.quadraticCurveTo(x - r * 0.05, y - r * 0.2, x + r * 0.12, y - r * 0.62); ctx.quadraticCurveTo(x + r * 0.12, y, x + r * 0.5, y + r * 0.42); ctx.closePath();
    ctx.fillStyle = '#ffffff'; ctx.fill();
  }
  function steelGrad(ctx, y0, y1) {
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, '#e6edf4'); g.addColorStop(0.5, '#a9b7c7'); g.addColorStop(1, '#6d7d91');
    return g;
  }
  function rivets(ctx, pts, r = 0.022) {
    ctx.fillStyle = '#eef3f8';
    for (const [x, y] of pts) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.lineWidth = LW * 0.3; ctx.strokeStyle = INK; ctx.stroke(); }
  }
  // 圓頂鋼盔：中心 (x, y) 為帽緣中點，w 半寬、h 高，rot 傾斜
  function helmet(ctx, x, y, w, h, rot, brim = true) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    ctx.beginPath(); ctx.moveTo(-w, 0); ctx.bezierCurveTo(-w, -h * 1.3, w, -h * 1.3, w, 0); ctx.closePath();
    ctx.fillStyle = '#6f7d47'; ctx.fill(); strokeInk(ctx, 0.7);
    ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.beginPath(); ctx.ellipse(-w * 0.35, -h * 0.6, w * 0.25, h * 0.18, -0.4, 0, TAU); ctx.fill();
    if (brim) { ctx.beginPath(); ctx.roundRect(-w * 1.12, -0.02, w * 2.24, 0.06, 0.03); ctx.fillStyle = '#56622f'; ctx.fill(); strokeInk(ctx, 0.6); }
    armyBadge(ctx, -w * 0.15, -h * 0.5, Math.min(w, h) * 0.32);
    ctx.restore();
  }

  // ---- 梭魚：細長流線型的銀色身體、背上深色橫斑、下顎突出露牙；一般軍團士兵，只戴簡單鋼盔（面向左）----
  function drawBarracuda(ctx, t, dead, st = {}) {
    const atk = Math.sin(Math.PI * Math.min(1, st.attack || 0));
    const sw = Math.sin(t * 3) * 0.03;
    // 尾鰭（分叉）
    ctx.save(); ctx.translate(0.72, 0.02); ctx.rotate(Math.sin(t * 3.4) * 0.18);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0.24, -0.24); ctx.quadraticCurveTo(0.14, 0, 0.24, 0.24); ctx.closePath();
    ctx.fillStyle = '#4f6b7c'; ctx.fill(); strokeInk(ctx, 0.8);
    ctx.restore();
    // 背鰭兩片
    for (const [x, h] of [[-0.05, 0.2], [0.42, 0.14]]) {
      ctx.beginPath(); ctx.moveTo(x, -0.15); ctx.lineTo(x + 0.08, -0.15 - h); ctx.lineTo(x + 0.18, -0.12); ctx.closePath();
      ctx.fillStyle = '#4f6b7c'; ctx.fill(); strokeInk(ctx, 0.7);
    }
    // 身體
    const body = new Path2D();
    body.moveTo(-0.95, 0.02 + atk * 0.02);
    body.bezierCurveTo(-0.75, -0.24, -0.2, -0.22, 0.4, -0.14);
    body.quadraticCurveTo(0.7, -0.08, 0.76, 0.02);
    body.quadraticCurveTo(0.7, 0.12, 0.4, 0.16);
    body.bezierCurveTo(-0.2, 0.24, -0.7, 0.22, -0.98, 0.1 + atk * 0.06); // 下顎比上顎長
    body.closePath();
    const g = ctx.createLinearGradient(0, -0.22, 0, 0.22);
    g.addColorStop(0, '#5b7a8c'); g.addColorStop(0.5, '#b9cad4'); g.addColorStop(1, '#f2f7fa');
    ctx.fillStyle = g; ctx.fill(body);
    ctx.save(); ctx.clip(body);
    ctx.fillStyle = 'rgba(30,50,70,0.45)'; // 背上的深色斜斑
    for (let k = 0; k < 6; k++) { const x = -0.3 + k * 0.17; ctx.beginPath(); ctx.moveTo(x, -0.25); ctx.lineTo(x + 0.06, -0.25); ctx.lineTo(x - 0.02, -0.02); ctx.lineTo(x - 0.08, -0.02); ctx.closePath(); ctx.fill(); }
    ctx.restore();
    ctx.lineWidth = LW; ctx.strokeStyle = INK; ctx.stroke(body);
    // 牙齒（下顎）
    ctx.fillStyle = '#ffffff';
    for (let k = 0; k < 4; k++) { const x = -0.92 + k * 0.08; ctx.beginPath(); ctx.moveTo(x, 0.07 + atk * 0.04); ctx.lineTo(x + 0.03, 0.0 + atk * 0.04); ctx.lineTo(x + 0.06, 0.07 + atk * 0.04); ctx.closePath(); ctx.fill(); strokeInk(ctx, 0.3); }
    ctx.strokeStyle = INK; ctx.lineWidth = LW * 0.7;
    ctx.beginPath(); ctx.moveTo(-0.95, 0.05); ctx.lineTo(-0.6, 0.05 + atk * 0.03); ctx.stroke(); // 嘴縫
    // 胸鰭
    ctx.beginPath(); ctx.moveTo(-0.3, 0.08); ctx.quadraticCurveTo(-0.2, 0.26 + sw, -0.08, 0.26); ctx.quadraticCurveTo(-0.14, 0.14, -0.16, 0.06); ctx.closePath();
    ctx.fillStyle = '#7c97a6'; ctx.fill(); strokeInk(ctx, 0.6);
    // 眼睛
    if (dead) xEye(ctx, -0.6, -0.06, 0.06);
    else {
      eye(ctx, -0.6, -0.06, 0.095);
      ctx.strokeStyle = INK; ctx.lineWidth = LW * 1.1; ctx.beginPath(); ctx.moveTo(-0.72, -0.2); ctx.lineTo(-0.5, -0.15); ctx.stroke(); // 認真的眉毛
    }
    // 簡單鋼盔
    helmet(ctx, -0.5, -0.15, 0.25, 0.2, 0.12);
  }

  // ---- 石斑魚：厚實寬大的身體、褐色斑點、厚嘴唇；普通防禦兵：鋼盔＋鉚釘胸甲（面向左）----
  function drawGrouper(ctx, t, dead, st = {}) {
    const atk = Math.sin(Math.PI * Math.min(1, st.attack || 0));
    // 尾鰭（圓）
    ctx.save(); ctx.translate(0.66, 0.02); ctx.rotate(Math.sin(t * 2.4) * 0.14);
    ctx.beginPath(); ctx.moveTo(0, -0.08); ctx.quadraticCurveTo(0.34, -0.36, 0.3, 0.0); ctx.quadraticCurveTo(0.34, 0.36, 0, 0.08); ctx.closePath();
    ctx.fillStyle = '#8a6a44'; ctx.fill(); strokeInk(ctx, 0.8);
    ctx.restore();
    // 背鰭（帶刺）
    ctx.beginPath(); ctx.moveTo(-0.35, -0.38);
    for (let k = 0; k <= 6; k++) ctx.lineTo(-0.3 + k * 0.13, -0.5 + (k % 2) * 0.08 + k * 0.025);
    ctx.lineTo(0.55, -0.2); ctx.closePath();
    ctx.fillStyle = '#7a5c3a'; ctx.fill(); strokeInk(ctx, 0.7);
    // 身體
    const body = new Path2D();
    body.moveTo(-0.82, -0.02);
    body.bezierCurveTo(-0.8, -0.5, 0.1, -0.56, 0.5, -0.24);
    body.quadraticCurveTo(0.72, -0.08, 0.7, 0.04);
    body.quadraticCurveTo(0.7, 0.2, 0.5, 0.3);
    body.bezierCurveTo(0.1, 0.56, -0.8, 0.5, -0.82, -0.02);
    body.closePath();
    ctx.fillStyle = bodyGrad(ctx, { light: '#d8b48a', base: '#a77d52', dark: '#6b4c2e' }, -0.1, -0.05, 0.8);
    ctx.fill(body);
    ctx.save(); ctx.clip(body);
    ctx.fillStyle = 'rgba(80,50,25,0.45)'; // 斑點
    [[0.1, -0.3], [0.32, -0.18], [0.0, -0.12], [0.45, 0.02], [0.22, 0.05], [-0.2, -0.32], [0.5, -0.3]].forEach(([x, y], k) => { ctx.beginPath(); ctx.arc(x, y, 0.05 + (k % 3) * 0.01, 0, TAU); ctx.fill(); });
    ctx.fillStyle = 'rgba(255,240,215,0.6)'; ctx.beginPath(); ctx.ellipse(-0.1, 0.36, 0.55, 0.16, 0, 0, TAU); ctx.fill();
    ctx.restore();
    ctx.lineWidth = LW; ctx.strokeStyle = INK; ctx.stroke(body);
    // 胸甲（鉚釘鋼板，蓋住身體前下半部）
    ctx.save(); ctx.clip(body);
    ctx.beginPath(); ctx.moveTo(-0.55, 0.0); ctx.quadraticCurveTo(-0.15, -0.08, 0.2, 0.0); ctx.lineTo(0.24, 0.6); ctx.lineTo(-0.6, 0.6); ctx.closePath();
    ctx.fillStyle = steelGrad(ctx, -0.05, 0.5); ctx.fill(); strokeInk(ctx, 0.7);
    ctx.restore();
    rivets(ctx, [[-0.46, 0.06], [0.12, 0.06], [-0.46, 0.3], [0.14, 0.3]]);
    armyBadge(ctx, -0.16, 0.2, 0.09);
    // 胸鰭
    ctx.beginPath(); ctx.moveTo(0.22, 0.05); ctx.quadraticCurveTo(0.42, 0.18 + Math.sin(t * 3) * 0.04, 0.4, 0.32); ctx.quadraticCurveTo(0.3, 0.22, 0.24, 0.2); ctx.closePath();
    ctx.fillStyle = '#9a7248'; ctx.fill(); strokeInk(ctx, 0.6);
    // 厚嘴唇
    ctx.beginPath(); ctx.ellipse(-0.84, 0.02 + atk * 0.02, 0.1, 0.07 + atk * 0.05, 0, 0, TAU);
    ctx.fillStyle = '#c98c6a'; ctx.fill(); strokeInk(ctx, 0.7);
    ctx.fillStyle = '#5a1f22'; ctx.beginPath(); ctx.ellipse(-0.88, 0.02 + atk * 0.02, 0.04, 0.02 + atk * 0.04, 0, 0, TAU); ctx.fill();
    // 眼睛
    if (dead) xEye(ctx, -0.48, -0.16, 0.07);
    else {
      eye(ctx, -0.48, -0.16, 0.11);
      ctx.strokeStyle = INK; ctx.lineWidth = LW * 1.1; ctx.beginPath(); ctx.moveTo(-0.62, -0.31); ctx.lineTo(-0.38, -0.27); ctx.stroke();
    }
    // 鋼盔（比梭魚的大）
    helmet(ctx, -0.4, -0.34, 0.27, 0.22, 0.05);
  }

  // ---- 公牛鯊：粗壯厚實的灰褐色鯊魚、鈍吻、小眼睛；重裝兵：面罩重盔、肩甲、鉚釘胸甲帶（面向左）----
  function drawBullShark(ctx, t, dead, st = {}) {
    ctx.save();
    ctx.scale(1, 1.18); // 比一般鯊魚更粗壯
    drawSharkBase(ctx, t * 0.7, dead, st, { top: '#5d6168', mid: '#868a90', bot: '#b9bcc0', fin: '#585c63' });
    // 胸甲帶（橫跨身體的厚鋼板）
    ctx.beginPath(); ctx.moveTo(-0.32, -0.42); ctx.quadraticCurveTo(-0.2, 0.0, -0.3, 0.42); ctx.lineTo(0.12, 0.4); ctx.quadraticCurveTo(0.22, 0.0, 0.1, -0.44); ctx.closePath();
    ctx.fillStyle = steelGrad(ctx, -0.44, 0.42); ctx.fill(); strokeInk(ctx, 0.8);
    rivets(ctx, [[-0.22, -0.3], [0.04, -0.32], [-0.18, 0.0], [0.1, 0.0], [-0.22, 0.28], [0.04, 0.28]], 0.025);
    armyBadge(ctx, -0.06, -0.12, 0.09);
    // 肩甲（胸鰭上方）
    ctx.beginPath(); ctx.ellipse(0.02, 0.2, 0.2, 0.12, -0.15, Math.PI, TAU); ctx.closePath();
    ctx.fillStyle = steelGrad(ctx, 0.08, 0.22); ctx.fill(); strokeInk(ctx, 0.7);
    ctx.restore();
    // 面罩重盔：蓋住頭頂，眼睛從面罩縫看出來
    ctx.save(); ctx.translate(-0.58, -0.44);
    ctx.beginPath(); ctx.moveTo(-0.34, 0.12); ctx.bezierCurveTo(-0.36, -0.34, 0.36, -0.34, 0.36, 0.12); ctx.closePath();
    ctx.fillStyle = steelGrad(ctx, -0.25, 0.12); ctx.fill(); strokeInk(ctx, 0.8);
    ctx.beginPath(); ctx.roundRect(-0.38, 0.06, 0.76, 0.08, 0.03); // 帽緣護眉（厚鋼條）
    ctx.fillStyle = '#5b6878'; ctx.fill(); strokeInk(ctx, 0.7);
    rivets(ctx, [[-0.24, -0.04], [0.24, -0.04], [0.0, -0.12]], 0.022);
    // 頂部冠脊
    ctx.beginPath(); ctx.roundRect(-0.05, -0.34, 0.1, 0.12, 0.03); ctx.fillStyle = '#d8323f'; ctx.fill(); strokeInk(ctx, 0.5);
    ctx.restore();
  }

  // ---- 雙髻鯊：T 字形頭（兩端各一隻眼）、細長身體前傾準備衝刺；高速突擊兵：輕裝，只有紅頭帶、護目鏡與小徽章（面向左）----
  function drawHammerhead(ctx, t, dead, st = {}) {
    const atk = Math.sin(Math.PI * Math.min(1, st.attack || 0));
    ctx.rotate(-0.12 - atk * 0.1); // 身體前傾
    // 速度線
    if (!dead) {
      ctx.strokeStyle = 'rgba(220,240,255,0.8)'; ctx.lineWidth = 0.035;
      [-0.24, 0.0, 0.22].forEach((y, k) => { const s = (t * 2.2 + k * 0.31) % 1; ctx.globalAlpha = 1 - s; ctx.beginPath(); ctx.moveTo(0.95 + s * 0.15, y); ctx.lineTo(1.2 + s * 0.15, y); ctx.stroke(); });
      ctx.globalAlpha = 1;
    }
    // 尾鰭
    ctx.save(); ctx.translate(0.74, 0.0); ctx.rotate(Math.sin(t * 4.5) * 0.2);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(0.14, -0.2, 0.3, -0.42); ctx.quadraticCurveTo(0.2, -0.1, 0.22, 0.0); ctx.quadraticCurveTo(0.22, 0.1, 0.26, 0.24); ctx.quadraticCurveTo(0.1, 0.14, 0, 0); ctx.closePath();
    ctx.fillStyle = '#6a8296'; ctx.fill(); strokeInk(ctx, 0.8);
    ctx.restore();
    // 背鰭（高）
    ctx.beginPath(); ctx.moveTo(-0.05, -0.2); ctx.quadraticCurveTo(0.06, -0.66, 0.16, -0.7); ctx.quadraticCurveTo(0.14, -0.44, 0.3, -0.16); ctx.closePath();
    ctx.fillStyle = '#6a8296'; ctx.fill(); strokeInk(ctx, 0.8);
    // 身體（細長）
    const body = new Path2D();
    body.moveTo(-0.62, -0.08);
    body.bezierCurveTo(-0.4, -0.3, 0.2, -0.26, 0.76, -0.05);
    body.lineTo(0.76, 0.05);
    body.bezierCurveTo(0.2, 0.28, -0.4, 0.3, -0.62, 0.12);
    body.closePath();
    const g = ctx.createLinearGradient(0, -0.28, 0, 0.28);
    g.addColorStop(0, '#6f879b'); g.addColorStop(0.55, '#9fb3c3'); g.addColorStop(1, '#eef3f7');
    ctx.fillStyle = g; ctx.fill(body);
    ctx.lineWidth = LW; ctx.strokeStyle = INK; ctx.stroke(body);
    // 胸鰭
    ctx.beginPath(); ctx.moveTo(-0.2, 0.12); ctx.quadraticCurveTo(-0.1, 0.42, 0.08, 0.42); ctx.quadraticCurveTo(0.0, 0.24, 0.0, 0.12); ctx.closePath();
    ctx.fillStyle = '#7d95a8'; ctx.fill(); strokeInk(ctx, 0.6);
    armyBadge(ctx, 0.2, -0.02, 0.07); // 小徽章（輕裝，沒有護甲）
    // T 字形頭：直立的槌狀頭，兩端各一隻眼睛
    const hx = -0.72;
    const head = new Path2D();
    head.moveTo(hx + 0.12, -0.5);
    head.quadraticCurveTo(hx - 0.04, -0.56, hx - 0.12, -0.44);
    head.quadraticCurveTo(hx - 0.2, 0.0, hx - 0.12, 0.44);
    head.quadraticCurveTo(hx - 0.04, 0.56, hx + 0.12, 0.5);
    head.quadraticCurveTo(hx + 0.2, 0.0, hx + 0.12, -0.5);
    head.closePath();
    const hg = ctx.createLinearGradient(hx - 0.2, 0, hx + 0.2, 0);
    hg.addColorStop(0, '#9fb3c3'); hg.addColorStop(1, '#6f879b');
    ctx.fillStyle = hg; ctx.fill(head);
    ctx.lineWidth = LW; ctx.strokeStyle = INK; ctx.stroke(head);
    // 嘴（在槌頭下方中央）
    ctx.strokeStyle = INK; ctx.lineWidth = LW * 0.8;
    ctx.beginPath(); ctx.moveTo(hx - 0.06, 0.16); ctx.quadraticCurveTo(hx + 0.04, 0.22 + atk * 0.06, hx + 0.12, 0.14); ctx.stroke();
    // 紅頭帶（綁在槌頭上，帶尾往後飄）
    ctx.fillStyle = '#e8322f';
    ctx.beginPath(); ctx.moveTo(hx - 0.17, -0.12); ctx.lineTo(hx + 0.18, -0.16); ctx.lineTo(hx + 0.18, -0.06); ctx.lineTo(hx - 0.18, -0.02); ctx.closePath(); ctx.fill(); strokeInk(ctx, 0.5);
    const fl = Math.sin(t * 8) * 0.04;
    ctx.beginPath(); ctx.moveTo(hx + 0.18, -0.12); ctx.lineTo(hx + 0.46, -0.2 + fl); ctx.lineTo(hx + 0.44, -0.1 + fl); ctx.closePath(); ctx.fill(); strokeInk(ctx, 0.5);
    // 兩端的眼睛（護目鏡框）
    for (const ey of [-0.4, 0.38]) {
      ctx.beginPath(); ctx.arc(hx - 0.04, ey, 0.115, 0, TAU); ctx.fillStyle = '#2b3442'; ctx.fill(); strokeInk(ctx, 0.5);
      if (dead) xEye(ctx, hx - 0.04, ey, 0.055);
      else eye(ctx, hx - 0.04, ey, 0.08);
    }
    ctx.strokeStyle = '#2b3442'; ctx.lineWidth = 0.03; // 護目鏡帶
    ctx.beginPath(); ctx.moveTo(hx - 0.04, -0.29); ctx.lineTo(hx - 0.04, 0.27); ctx.stroke();
  }

  // ---- 第 7 章：大白鯊：粗壯的灰背白腹大鯊魚、威嚴的眉毛；鯊魚王精銳戰士：紅色貝雷帽＋軍團徽章、金邊肩甲、斜背武裝帶（面向左）----
  function drawGreatWhite(ctx, t, dead, st = {}) {
    ctx.save();
    ctx.scale(1.04, 1.1);
    drawSharkBase(ctx, t * 0.85, dead, st, { top: '#69768a', mid: '#8a97aa', bot: '#c9d2dc', fin: '#5e6b7f' });
    // 斜背武裝帶
    ctx.save();
    ctx.beginPath(); ctx.moveTo(0.06, -0.44); ctx.lineTo(0.18, -0.42); ctx.lineTo(-0.12, 0.42); ctx.lineTo(-0.24, 0.4); ctx.closePath();
    ctx.fillStyle = '#4a3a2a'; ctx.fill(); strokeInk(ctx, 0.6);
    ctx.fillStyle = '#ffcf3d'; ctx.beginPath(); ctx.roundRect(-0.07, -0.02, 0.1, 0.09, 0.02); ctx.fill(); strokeInk(ctx, 0.4); // 皮帶扣
    ctx.restore();
    // 金邊肩甲＋徽章
    ctx.beginPath(); ctx.ellipse(0.04, 0.2, 0.22, 0.13, -0.15, Math.PI, TAU); ctx.closePath();
    ctx.fillStyle = steelGrad(ctx, 0.06, 0.22); ctx.fill();
    ctx.lineWidth = 0.03; ctx.strokeStyle = '#ffcf3d'; ctx.stroke(); strokeInk(ctx, 0.5);
    armyBadge(ctx, 0.04, 0.12, 0.065);
    ctx.restore();
    // 紅色貝雷帽（軍官）＋軍團徽章
    ctx.save(); ctx.translate(-0.5, -0.47); ctx.rotate(-0.12);
    ctx.beginPath(); ctx.moveTo(-0.3, 0.06); ctx.bezierCurveTo(-0.34, -0.2, 0.2, -0.26, 0.36, -0.02); ctx.quadraticCurveTo(0.3, 0.08, 0.2, 0.06); ctx.closePath();
    ctx.fillStyle = '#c8303c'; ctx.fill(); strokeInk(ctx, 0.7);
    ctx.beginPath(); ctx.roundRect(-0.31, 0.02, 0.52, 0.07, 0.03); ctx.fillStyle = '#4a3a2a'; ctx.fill(); strokeInk(ctx, 0.5);
    armyBadge(ctx, -0.12, -0.06, 0.07);
    ctx.restore();
  }

  // ---- 長尾鯊：流線型細身、和身體一樣長的上尾葉（最大特徵）、大眼睛；高速突擊兵：輕裝，只有護目鏡、紅領巾與小徽章，身體前傾（面向左）----
  function drawThresher(ctx, t, dead, st = {}) {
    const atk = Math.sin(Math.PI * Math.min(1, st.attack || 0));
    ctx.translate(-0.12, 0.08);
    ctx.rotate(-0.1 - atk * 0.08);
    // 速度線
    if (!dead) {
      ctx.strokeStyle = 'rgba(220,240,255,0.8)'; ctx.lineWidth = 0.035;
      [-0.12, 0.08, 0.26].forEach((y, k) => { const s = (t * 2.4 + k * 0.29) % 1; ctx.globalAlpha = 1 - s; ctx.beginPath(); ctx.moveTo(0.5 + s * 0.15, y); ctx.lineTo(0.75 + s * 0.15, y); ctx.stroke(); });
      ctx.globalAlpha = 1;
    }
    // 超長上尾葉（像鞭子一樣甩動）
    const whip = Math.sin(t * 3.2) * 0.12 + atk * 0.35;
    ctx.save(); ctx.translate(0.42, -0.02); ctx.rotate(-0.45 - whip);
    const tail = new Path2D();
    tail.moveTo(0, -0.06); tail.bezierCurveTo(0.3, -0.1, 0.6, -0.18, 0.9, -0.3);
    tail.quadraticCurveTo(0.7, -0.1, 0.3, 0.04); tail.lineTo(0, 0.06); tail.closePath();
    ctx.fillStyle = '#5a6f9a'; ctx.fill(tail); ctx.lineWidth = LW; ctx.strokeStyle = INK; ctx.stroke(tail);
    ctx.beginPath(); ctx.moveTo(0.02, 0.04); ctx.lineTo(0.16, 0.22); ctx.lineTo(0.18, 0.04); ctx.closePath(); // 小下尾葉
    ctx.fillStyle = '#5a6f9a'; ctx.fill(); strokeInk(ctx, 0.7);
    ctx.restore();
    // 背鰭
    ctx.beginPath(); ctx.moveTo(-0.2, -0.2); ctx.quadraticCurveTo(-0.1, -0.52, 0.0, -0.56); ctx.quadraticCurveTo(-0.01, -0.36, 0.1, -0.16); ctx.closePath();
    ctx.fillStyle = '#5a6f9a'; ctx.fill(); strokeInk(ctx, 0.8);
    // 身體（流線型）
    const body = new Path2D();
    body.moveTo(-0.86, 0.02);
    body.bezierCurveTo(-0.76, -0.3, -0.1, -0.3, 0.46, -0.06);
    body.lineTo(0.46, 0.06);
    body.bezierCurveTo(-0.1, 0.32, -0.72, 0.28, -0.84, 0.12 + atk * 0.06);
    body.closePath();
    const g = ctx.createLinearGradient(0, -0.3, 0, 0.3);
    g.addColorStop(0, '#5a6f9a'); g.addColorStop(0.5, '#8ea2c6'); g.addColorStop(1, '#f0f4fa');
    ctx.fillStyle = g; ctx.fill(body);
    ctx.lineWidth = LW; ctx.strokeStyle = INK; ctx.stroke(body);
    // 嘴
    ctx.strokeStyle = INK; ctx.lineWidth = LW * 0.7;
    ctx.beginPath(); ctx.moveTo(-0.8, 0.1); ctx.quadraticCurveTo(-0.68, 0.16 + atk * 0.05, -0.56, 0.1); ctx.stroke();
    // 長胸鰭
    ctx.beginPath(); ctx.moveTo(-0.3, 0.12); ctx.quadraticCurveTo(-0.22, 0.44, 0.0, 0.46); ctx.quadraticCurveTo(-0.1, 0.26, -0.1, 0.12); ctx.closePath();
    ctx.fillStyle = '#6f84ad'; ctx.fill(); strokeInk(ctx, 0.6);
    // 紅領巾（輕裝）＋小徽章
    ctx.beginPath(); ctx.moveTo(-0.5, -0.2); ctx.quadraticCurveTo(-0.44, 0.0, -0.5, 0.2); ctx.lineTo(-0.4, 0.22); ctx.quadraticCurveTo(-0.34, 0.0, -0.4, -0.22); ctx.closePath();
    ctx.fillStyle = '#e8322f'; ctx.fill(); strokeInk(ctx, 0.5);
    const fl = Math.sin(t * 8) * 0.04;
    ctx.beginPath(); ctx.moveTo(-0.4, 0.12); ctx.lineTo(-0.16, 0.2 + fl); ctx.lineTo(-0.2, 0.28 + fl); ctx.closePath(); ctx.fill(); strokeInk(ctx, 0.5);
    armyBadge(ctx, -0.2, -0.06, 0.06);
    // 大眼睛＋護目鏡
    ctx.beginPath(); ctx.arc(-0.62, -0.08, 0.12, 0, TAU); ctx.fillStyle = '#2b3442'; ctx.fill(); strokeInk(ctx, 0.5);
    if (dead) xEye(ctx, -0.62, -0.08, 0.06); else eye(ctx, -0.62, -0.08, 0.09);
    ctx.strokeStyle = '#2b3442'; ctx.lineWidth = 0.035;
    ctx.beginPath(); ctx.moveTo(-0.5, -0.1); ctx.quadraticCurveTo(-0.4, -0.16, -0.32, -0.2); ctx.stroke(); // 護目鏡帶
  }

  const MONSTER_DRAW = {
    puffer: drawPuffer, hermit: drawHermit, eel: drawEel, urchin: drawUrchin, angler: drawAngler, sharkking: drawSharkKing,
    sharkcaptain: drawSharkCaptain, kelpeel: drawKelpEel, wreckcrab: drawWreckCrab, megajelly: drawMegaJelly, iceseal: drawIceSeal, sharkgeneral: drawSharkGeneral,
    armorclam: drawArmorClam, banditfish: drawBanditFish, gemurchin: drawGemUrchin, nurseshrimp: drawNurseShrimp,
    seahorse: drawSeahorse, eelguard: drawEelGuard, seaslug: drawSeaSlug, gobysniper: drawGobySniper,
    lobster: drawLobster, horseshoe: drawHorseshoe, seasnake: drawSeaSnake,
    bluejelly: drawGlowJelly('bluejelly'), pinkjelly: drawGlowJelly('pinkjelly'), greenjelly: drawGlowJelly('greenjelly'),
    orangejelly: drawGlowJelly('orangejelly'), purplejelly: drawGlowJelly('purplejelly'),
    emperorpenguin: drawPenguin('emperor'), chinstrap: drawPenguin('chinstrap'), crabeaterseal: drawCrabeaterSeal, furseal: drawFurSeal,
    barracuda: drawBarracuda, grouper: drawGrouper, bullshark: drawBullShark, hammerhead: drawHammerhead,
    greatwhite: drawGreatWhite, thresher: drawThresher,
  };

  // ---- 受傷外觀的傷痕（共用，依生物類型換表現）----
  // 畫在怪物自己的座標裡（和 MONSTER_DRAW 相同），用 source-atop 只留在身體上，不會畫到身體外面。
  //   殼／甲類：裂痕；水母類：身上幾道淡淡的白色擦痕；其他：臉頰上一片 OK 繃（不畫紅色擦傷）。
  const WOUND_KIND = {
    armorclam: 'shell', hermit: 'shell', wreckcrab: 'shell', lobster: 'shell', horseshoe: 'shell', urchin: 'shell', gemurchin: 'shell',
    bluejelly: 'jelly', pinkjelly: 'jelly', greenjelly: 'jelly', orangejelly: 'jelly', purplejelly: 'jelly', megajelly: 'jelly', seaslug: 'jelly',
  };
  function drawWoundMarks(g, type, w) {
    const kind = WOUND_KIND[type] || 'skin';
    g.save();
    g.globalCompositeOperation = 'source-atop';
    g.globalAlpha = w;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    if (kind === 'shell') {
      // 裂痕：深色鋸齒線＋分岔
      g.strokeStyle = INK;
      g.lineWidth = LW * 0.55;
      g.beginPath();
      g.moveTo(0.34, -0.22); g.lineTo(0.24, -0.08); g.lineTo(0.32, 0.02); g.lineTo(0.2, 0.18);
      g.moveTo(0.24, -0.08); g.lineTo(0.12, -0.04);
      g.moveTo(-0.3, 0.1); g.lineTo(-0.2, 0.2); g.lineTo(-0.28, 0.3);
      g.stroke();
    } else {
      if (kind === 'jelly') {
        // 水母類：身上幾道淡淡的白色擦痕
        g.strokeStyle = 'rgba(255,255,255,0.55)';
        g.lineWidth = LW * 0.45;
        g.beginPath();
        for (let j = 0; j < 3; j++) { g.moveTo(0.2 + j * 0.08, 0.02 + j * 0.03); g.lineTo(0.3 + j * 0.08, -0.1 + j * 0.03); }
        g.stroke();
      } else {
        // OK 繃：米色圓角長條、中間淺色墊片、小點。
        // 使用者指定：不畫紅色擦傷斜線，OK 繃改貼在原本擦傷的臉頰位置
        g.save();
        g.translate(0.33, -0.02);
        g.rotate(-0.6);
        g.globalAlpha = w;
        g.fillStyle = '#f5d6a8';
        g.strokeStyle = INK;
        g.lineWidth = LW * 0.4;
        roundRect(g, -0.17, -0.06, 0.34, 0.12, 0.06);
        g.fill(); g.stroke();
        g.fillStyle = '#fff1dc';
        g.fillRect(-0.05, -0.045, 0.1, 0.09);
        g.fillStyle = '#c9a576';
        for (const [dx, dy] of [[-0.11, -0.02], [-0.11, 0.02], [0.11, -0.02], [0.11, 0.02]]) { g.beginPath(); g.arc(dx, dy, 0.008, 0, TAU); g.fill(); }
        g.restore();
      }
    }
    g.restore();
  }

  // 受傷閃白要把怪物先畫到暫存畫布，再整隻染白
  const scratch = document.createElement('canvas');
  const sctx = scratch.getContext('2d');

  // 怪物圖的實際顯示範圍（以 size 為單位、相對於中心 cy；負數 = 在中心上方）。
  // 用待機姿勢在幾個動畫時間點實畫一次、掃描不透明像素取聯集，每種怪物只算一次（快取）。
  //   top / bottom：整張圖的上下緣；hudTop：頭上 UI 那一段橫向範圍（中心左右各 0.45 size）內的最上緣
  const boundsCache = {};
  function monsterBounds(type) {
    if (boundsCache[type]) return boundsCache[type];
    const draw = MONSTER_DRAW[type] || drawPuffer;
    const k = (MONSTERS[type] || {}).scale || 1;
    const S = 100, box = Math.ceil(S * 1.9 * k);
    const c = document.createElement('canvas');
    c.width = box; c.height = box;
    const g = c.getContext('2d');
    for (const t of [0, 0.7, 1.4, 2.1, 2.8, 3.5]) {
      g.save();
      g.translate(box / 2, box / 2);
      g.scale(S * 0.62 * k, S * 0.62 * k);
      g.lineJoin = 'round'; g.lineCap = 'round';
      try { draw(g, t, false, { time: t }); } catch (e) { /* 量不到就用預設值 */ }
      g.restore();
    }
    const px = g.getImageData(0, 0, box, box).data;
    let top = box, bottom = -1, hudTop = box;
    const x0 = Math.max(0, Math.floor(box / 2 - S * 0.45)), x1 = Math.min(box - 1, Math.ceil(box / 2 + S * 0.45));
    for (let y = 0; y < box; y++) {
      for (let x = 0; x < box; x++) {
        if (px[(y * box + x) * 4 + 3] < 160) continue; // 只算實心部分：半透明的光暈、泡泡、Zzz 等效果不算本體
        if (y < top) top = y;
        if (y > bottom) bottom = y;
        if (x >= x0 && x <= x1 && y < hudTop) hudTop = y;
      }
    }
    const r = bottom < 0 ? { top: -0.5, bottom: 0.45, hudTop: -0.5 }
      : { top: (top - box / 2) / S, bottom: (bottom - box / 2) / S, hudTop: (Math.min(hudTop, box / 2) - box / 2) / S };
    // 每一直行的上緣（給受傷汗珠找額頭位置用）：colTop(xSize) → 該位置圖案上緣（size 為單位）
    const cols = [];
    for (let x = 0; x < box; x++) {
      let ty = null;
      for (let y = 0; y < box; y++) if (px[(y * box + x) * 4 + 3] >= 160) { ty = y; break; }
      cols.push(ty == null ? null : (ty - box / 2) / S);
    }
    r.colTop = (xs) => cols[Math.max(0, Math.min(box - 1, Math.round(box / 2 + xs * S)))];
    boundsCache[type] = r;
    return r;
  }
  // 頭上 UI（血條上緣）距離怪物中心的高度（以 size 為單位）。
  // 取「原本設定的 hud」與「依實際圖案上緣算出的高度」中較高的那個：小怪原本正常的位置完全不變，
  // 大型怪物如果圖案會高過血條上緣（伸進上方的圖示列），就自動往上留出空間（含上下漂浮 0.03）。
  // UI 畫在怪物身上，所以血條壓在頭頂上沒關係；不允許的是身體高過血條、擋到倒數／防禦／攻擊圖示。
  const HUD_BOB = 0.03;
  function monsterHudOffset(type) {
    const info = MONSTERS[type] || {};
    return Math.max(info.hud || 0.58, -monsterBounds(type).hudTop + HUD_BOB);
  }
  // 頭上 UI 圖示列的上緣在血條上方多少像素（字級 fs = max(11, size × 0.13)；倒數框跳動時放大 1.12 倍）
  const hudRowAbove = (size) => Math.max(11, size * 0.13) * (0.85 + 0.675 * 1.12);

  function drawMonster(ctx, type, cx, cy, size, state = {}) {
    const draw = MONSTER_DRAW[type] || drawPuffer;
    const t = state.time || 0;
    const hurt = state.hurt || 0;
    const atk = state.attack || 0;
    const dead = state.dead || 0;
    if (dead >= 1) return;
    // 死亡分兩段（使用者指定）：先劇烈晃動（dead 0 ~ shakeF），再翻肚往下漂（df 0~1）
    const shakeF = dead > 0 ? Math.min(0.9, Math.max(0, state.deathShake || 0)) : 0;
    const shaking = dead > 0 && dead < shakeF;
    const df = dead > 0 ? Math.max(0, (dead - shakeF) / (1 - shakeF)) : 0;
    const info = MONSTERS[type] || {};
    const k = info.scale || 1;
    // 頭上 UI 與頭目名牌分成第二輪畫（state.ui === 'only'），才不會被右邊的大型怪物圖蓋住
    if (state.ui === 'only') {
      if (dead > 0 || state.portrait) return;
      drawMonsterTopUi(ctx, type, cx, cy, size, state, info, t);
      return;
    }

    // 位移與縮放：待機漂浮、受傷晃動、攻擊往前撲（往下方玩家撲過去並放大）
    const lunge = atk > 0 ? Math.sin(Math.PI * Math.min(1, atk)) : 0;
    // 攻擊預警（蓄力）：往後縮、微微膨脹、越來越抖
    const charge = Math.min(1, state.charge || 0);
    const chE = charge > 0 ? Math.sin(Math.PI / 2 * charge) : 0;
    let ox = Math.sin(t * 60) * hurt * size * 0.05 + Math.sin(t * 75) * size * 0.015 * chE;
    let oy = Math.sin(t * 1.8 + cx * 0.01) * size * 0.03 + lunge * size * 0.12 - chE * size * 0.07;
    let sc = (1 + lunge * 0.22) * (1 - df * 0.12) * (1 + chE * 0.08);
    // 受傷外觀（state.wound 0~1，由 game.js 依「HP 嚴格低於最大 HP 的 50%」切換並短暫漸變）：
    //   姿態稍微無力——身體往下沉、往前低頭微傾、上下漂浮變小、身體稍微被壓扁
    const wound = Math.max(0, Math.min(1, state.wound || 0));
    // 受傷姿態（QQ 可愛感）：不往下沉，改成每隔一下「抽噎」一次——身體輕輕縮一下再彈回來
    const sob = wound > 0 && !dead ? Math.max(0, Math.sin(t * 4.2 + cx * 0.05)) ** 6 : 0;
    oy += -sob * wound * size * 0.025;
    let rot = (df > 0 ? Math.min(1, df / 0.22) * Math.PI : 0) + wound * 0.07;  // 翻肚／受傷微傾
    // 死亡：先被打得往上一彈並翻肚，接著慢慢往下沉、隨機往左或右飄、左右搖擺並慢慢打轉，最後從戰鬥視窗下緣掉出去。
    //   每隻的方向、飄移距離、搖擺頻率與旋轉都由 state.deathSeed（0~1，死亡開始時隨機決定）決定。
    let deathFade = 1;
    if (shaking) {
      // 劇烈晃動：左右上下快速亂抖、歪來歪去，身體一脹一縮；一開始最猛，最後稍微收一點再翻肚
      const sk = dead / shakeF;
      const amp = 1 - 0.35 * sk;
      ox += (Math.sin(t * 83) * 0.6 + Math.sin(t * 131 + 1.3) * 0.4) * size * 0.1 * amp;
      oy += (Math.sin(t * 97 + 0.7) * 0.6 + Math.sin(t * 59) * 0.4) * size * 0.045 * amp;
      rot += (Math.sin(t * 71) * 0.7 + Math.sin(t * 113 + 2) * 0.3) * 0.18 * amp;
      sc *= 1 + Math.sin(t * 47) * 0.05 * amp;
    } else if (dead > 0) {
      const seed = state.deathSeed ?? ((cx * 0.137) % 1);
      const rnd = (n) => { const v = Math.sin((seed + 1) * 12.9898 * (n + 1)) * 43758.5453; return v - Math.floor(v); };
      const dir = rnd(1) < 0.5 ? -1 : 1;
      const u = Math.max(0, (df - 0.12) / 0.88);                 // 下沉階段 0~1
      const fallE = u * u * 0.65 + u * 0.35;                      // 一開始慢、越沉越快
      const viewH = ctx.canvas.height / Math.max(1, Math.abs(ctx.getTransform().d) || 1);
      const fallDist = Math.max(size, viewH - cy) + size * 0.9 * k; // 一路掉到視窗下緣外
      oy += -Math.sin(Math.PI * Math.min(1, df / 0.24)) * size * 0.14 + fallE * fallDist;
      ox += dir * size * (0.25 + rnd(2) * 0.5) * u
        + Math.sin(u * Math.PI * (1.6 + rnd(3) * 1.6) + rnd(4) * 6) * size * (0.06 + rnd(5) * 0.08) * Math.min(1, u * 3);
      rot += dir * (0.35 + rnd(6) * 0.9) * u + Math.sin(u * 9 + rnd(7) * 6) * 0.12 * u;
      deathFade = 1 - Math.max(0, (u - 0.85) / 0.15) * 0.6;
    }

    // 影子（遠方剪影 state.noShadow 不畫）
    ctx.save();
    ctx.globalAlpha = state.noShadow ? 0 : 0.3 * Math.max(0, 1 - df * 4);
    ctx.fillStyle = '#021a38';
    ctx.beginPath();
    ctx.ellipse(cx, cy + size * 0.42, size * 0.32 * k * (1 + lunge * 0.2), size * 0.05, 0, 0, TAU);
    ctx.fill();
    ctx.restore();

    // 畫到暫存畫布
    const dpr = Math.max(1, Math.abs(ctx.getTransform().a) || 1);
    const box = size * 1.9 * k;
    const px = Math.ceil(box * dpr);
    if (scratch.width < px || scratch.height < px) { scratch.width = px; scratch.height = px; }
    sctx.setTransform(1, 0, 0, 1, 0, 0);
    sctx.clearRect(0, 0, px, px);
    sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    sctx.save();
    sctx.translate(box / 2, box / 2);
    sctx.rotate(rot);
    sctx.scale(size * 0.62 * k, size * 0.62 * k);
    sctx.lineJoin = 'round';
    sctx.lineCap = 'round';
    TIRED = dead > 0 ? 0 : wound; // 共用眼睛畫成水汪汪的淚眼（死亡時用原本的叉叉眼）
    EYE_USED = false; MTIME = t;
    try { draw(sctx, t, dead > 0, state); } finally { TIRED = 0; }
    if (wound > 0.01 && !dead) {
      drawWoundMarks(sctx, type, wound);
      if (!EYE_USED) drawSweatDrop(sctx, type, wound);
    }
    sctx.restore();
    if (chE > 0) {
      // 蓄力時身體泛紅閃爍
      sctx.save();
      sctx.setTransform(1, 0, 0, 1, 0, 0);
      sctx.globalCompositeOperation = 'source-atop';
      sctx.globalAlpha = 0.32 * chE * (0.6 + 0.4 * Math.sin(t * 18));
      sctx.fillStyle = '#ff3b2f';
      sctx.fillRect(0, 0, px, px);
      sctx.restore();
    }
    if (shaking) {
      // 死亡晃動時整隻快速閃白（一亮一暗的頻閃），讓玩家注意到這隻被打倒了
      sctx.save();
      sctx.setTransform(1, 0, 0, 1, 0, 0);
      sctx.globalCompositeOperation = 'source-atop';
      sctx.globalAlpha = Math.sin(t * 26) > 0 ? 0.9 : 0.12;
      sctx.fillStyle = '#ffffff';
      sctx.fillRect(0, 0, px, px);
      sctx.restore();
    } else if (hurt > 0) {
      sctx.save();
      sctx.setTransform(1, 0, 0, 1, 0, 0);
      sctx.globalCompositeOperation = 'source-atop';
      sctx.globalAlpha = hurt > 0.77 ? 1 : Math.min(1, hurt * 1.1) * (Math.sin(t * 40) > -0.3 ? 0.85 : 0.4); // 命中後前 0.08 秒整隻全白（第四十五節）
      sctx.fillStyle = '#ffffff';
      sctx.fillRect(0, 0, px, px);
      sctx.restore();
    }
    if (state.targeted) drawTargetMarker(ctx, cx, cy, size * k, t, false);
    if (state.healing != null && !dead) { // 治療中：綠色光暈
      const hk = Math.min(1, state.healing / 0.25);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const R = size * k * (0.5 + 0.06 * Math.sin(t * 10));
      const gh = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
      gh.addColorStop(0, `rgba(120,255,170,${0.4 * hk})`);
      gh.addColorStop(1, 'rgba(120,255,170,0)');
      ctx.fillStyle = gh;
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.fill();
      ctx.restore();
    }
    if (chE > 0) drawChargeAura(ctx, cx + ox, cy + oy, size * k, t, chE, false);
    ctx.save();
    ctx.globalAlpha *= deathFade;
    ctx.translate(cx + ox, cy + oy);
    ctx.scale(sc * (1 + sob * wound * 0.03), sc * (1 - sob * wound * 0.05)); // 受傷：抽噎時身體輕輕縮一下
    ctx.drawImage(scratch, 0, 0, px, px, -box / 2, -box / 2, box, box);
    ctx.restore();
    if (chE > 0) drawChargeAura(ctx, cx + ox, cy + oy, size * k, t, chE, true);

    // 死亡時冒泡泡：從往下沉的身體一路冒出來
    if (dead > 0) {
      ctx.save();
      for (let i = 0; i < 7; i++) {
        if (df <= 0) break; // 晃動時還不冒泡
        const k = (df * 2.2 + i * 0.13) % 1;
        const bx = cx + ox + Math.sin(i * 2.3 + k * 6) * size * 0.25;
        const by = cy + oy - k * size * 0.9;
        const br = size * (0.03 + (i % 3) * 0.015);
        ctx.globalAlpha = (1 - k) * (1 - df * 0.5);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(1, br * 0.3);
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, TAU);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    if (state.targeted) drawTargetMarker(ctx, cx, cy, size * k, t, true);
    if (!state.portrait && state.ui !== 'skip') drawMonsterTopUi(ctx, type, cx, cy, size, state, info, t); // portrait = 對話框頭像，不畫血條等資訊
  }
  // 頭上 UI＋頭目名牌。
  //   位置：state.hudY（呼叫端已依實際圖案上緣、畫面上緣算好）；沒給就用 monsterHudOffset 自動計算。
  //   大小：state.hudSize（怪物圖為了塞進畫面而縮小時，UI 仍維持原本大小）；沒給就跟怪物同大小。
  //   名牌：state.nameY 是呼叫端算好、不超出畫面下緣的中心位置。
  function drawMonsterTopUi(ctx, type, cx, cy, size, state, info, t) {
    const us = state.hudSize ?? size;
    drawMonsterHud(ctx, cx, state.hudY ?? cy - size * monsterHudOffset(type), us, state);
    if (info.boss) drawBossNameplate(ctx, cx, state.nameY ?? cy + size * (info.nameY || 0.62), us, info.name, t, state.peek || 0, state.nameMaxW);
  }
  // 頭目名牌的高度（像素；和 drawBossNameplate 相同算法），給版面計算用
  const nameplateHeight = (size) => Math.max(12, Math.min(16, size * 0.14)) * 1.55;

  // 頭目名牌：本體正下方的紫色名牌，左邊金色「頭目」小標籤（一般怪物不顯示名稱）
  // peek（0~1）：長按查看名稱時，名牌外圈亮起薄荷綠描邊與柔光（DESIGN.md 第五十二節；頭目不另外跳名稱泡泡）
  // maxW：可用寬度（多隻頭目並排、手機窄畫面時由呼叫端給，DESIGN.md 第五十七節）。放不下時依序：
  //   字體縮小（最小 10px）→ 拿掉金色「頭目」小標籤 → 名稱截短加「…」。長按查看（peek）時恢復完整名牌。
  function drawBossNameplate(ctx, cx, cy, size, name, t, peek = 0, maxW = 0) {
    if (!name) return;
    const FONT = '"Segoe UI", "Microsoft JhengHei", sans-serif';
    const plateW = (f, tag, text) => {
      ctx.font = `900 ${f * 0.72}px ${FONT}`;
      const tw = tag ? ctx.measureText('頭目').width + f * 0.7 + f * 0.35 : 0;
      ctx.font = `900 ${f}px ${FONT}`;
      return f * 0.45 + tw + ctx.measureText(text).width + f * 0.45 * 1.4;
    };
    let fs = Math.max(12, Math.min(16, size * 0.14));
    let showTag = true;
    ctx.save();
    if (maxW > 0 && peek <= 0 && plateW(fs, true, name) > maxW) {
      const MIN_FS = 10;
      const fit = (tag) => { for (let f = fs; f >= MIN_FS; f -= 0.5) if (plateW(f, tag, name) <= maxW) return f; return 0; };
      let f = fit(true);
      if (!f) { showTag = false; f = fit(false); }
      if (!f) { // 最小字體、沒有標籤還是放不下：名稱截短
        f = MIN_FS;
        let n = name.length - 1;
        while (n > 1 && plateW(f, false, name.slice(0, n) + '…') > maxW) n--;
        name = name.slice(0, n) + '…';
      }
      fs = f;
    }
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    const tagFont = `900 ${fs * 0.72}px ${FONT}`;
    const nameFont = `900 ${fs}px ${FONT}`;
    ctx.font = tagFont;
    const tagW = showTag ? ctx.measureText('頭目').width + fs * 0.7 : 0;
    ctx.font = nameFont;
    const nameW = ctx.measureText(name).width;
    const h = fs * 1.55, pad = fs * 0.45, gap = showTag ? fs * 0.35 : 0;
    const w = pad + tagW + gap + nameW + pad * 1.4;
    const x = cx - w / 2, y = cy - h / 2;
    // 底板：深紫漸層＋發光外框
    ctx.shadowColor = 'rgba(190,90,255,0.75)';
    ctx.shadowBlur = fs * (0.5 + 0.2 * Math.sin(t * 3));
    roundRect(ctx, x, y, w, h, h / 2);
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, '#7b34c9');
    g.addColorStop(1, '#3d1270');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#e9c4ff';
    ctx.stroke();
    // 金色「頭目」標籤（寬度不夠時省略）
    const th = h - fs * 0.45, tx = showTag ? x + pad * 0.6 : x + pad * 1.2, ty = cy - th / 2;
    if (showTag) {
      roundRect(ctx, tx, ty, tagW, th, th / 2);
      const gt = ctx.createLinearGradient(0, ty, 0, ty + th);
      gt.addColorStop(0, '#fff1a6');
      gt.addColorStop(1, '#f0b424');
      ctx.fillStyle = gt;
      ctx.fill();
      ctx.font = tagFont;
      ctx.fillStyle = '#5a2a00';
      ctx.fillText('頭目', tx + tagW / 2, cy + fs * 0.03);
    }
    // 名稱
    ctx.font = nameFont;
    ctx.lineJoin = 'round';
    ctx.lineWidth = fs * 0.22;
    ctx.strokeStyle = '#250a45';
    const nx = tx + tagW + gap + nameW / 2;
    ctx.strokeText(name, nx, cy + fs * 0.04);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(name, nx, cy + fs * 0.04);
    if (peek > 0) { // 查看中：薄荷綠外框＋呼吸柔光
      const br = 0.8 + 0.2 * Math.sin(t * 5);
      ctx.globalAlpha = peek;
      ctx.shadowColor = 'rgba(141,224,192,0.9)';
      ctx.shadowBlur = fs * 0.9 * br;
      roundRect(ctx, x - 2, y - 2, w + 4, h + 4, (h + 4) / 2);
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#8de0c0';
      ctx.stroke();
    }
    ctx.restore();
  }

  // 玩家指定的單體攻擊目標：腳下金色光圈（behind）＋四角瞄準框（front），緩慢脈動
  function drawTargetMarker(ctx, cx, cy, size, t, front) {
    const pulse = 0.5 + 0.5 * Math.sin(t * 5);
    ctx.save();
    if (!front) {
      const ry = size * 0.08, rx = size * 0.42;
      const g = ctx.createRadialGradient(cx, cy + size * 0.42, 0, cx, cy + size * 0.42, rx);
      g.addColorStop(0, `rgba(255,220,90,${0.35 + 0.2 * pulse})`);
      g.addColorStop(1, 'rgba(255,200,60,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(cx, cy + size * 0.42, rx, ry * 1.6, 0, 0, TAU);
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = `rgba(255,214,70,${0.75 + 0.25 * pulse})`;
      ctx.shadowColor = '#ffd23d';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.ellipse(cx, cy + size * 0.42, rx, ry, 0, 0, TAU);
      ctx.stroke();
    } else {
      const half = size * (0.5 + 0.03 * pulse), len = size * 0.16;
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#ffd23d';
      ctx.shadowColor = 'rgba(255,200,60,0.9)';
      ctx.shadowBlur = 8;
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const x = cx + sx * half, y = cy + sy * half * 0.85;
        ctx.beginPath();
        ctx.moveTo(x, y - sy * len);
        ctx.lineTo(x, y);
        ctx.lineTo(x - sx * len, y);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // 蓄力能量：背後紅橘光暈（behind = false），前方往身體聚集的能量粒子與警告「!」（behind = true）
  function drawChargeAura(ctx, x, y, size, t, k, front) {
    ctx.save();
    if (!front) {
      ctx.globalCompositeOperation = 'lighter';
      const R = size * (0.55 + 0.08 * Math.sin(t * 14));
      const g = ctx.createRadialGradient(x, y, 0, x, y, R);
      g.addColorStop(0, `rgba(255,120,60,${0.45 * k})`);
      g.addColorStop(0.6, `rgba(255,60,40,${0.22 * k})`);
      g.addColorStop(1, 'rgba(255,40,30,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, R, 0, TAU);
      ctx.fill();
    } else {
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 12; i++) {
        const ph = (t * 1.6 + i / 12) % 1;           // 0 = 外圍出現，1 = 吸進身體
        const a = i * 2.39996 + t * 0.8;
        const r = size * (0.95 - 0.75 * ph);
        ctx.globalAlpha = k * Math.sin(Math.PI * ph);
        ctx.fillStyle = i % 2 ? '#ffd23d' : '#ff6a4d';
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.8, size * 0.03 * (1.4 - ph), 0, TAU);
        ctx.fill();
      }
      // 警告「!」
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = Math.min(1, k * 2);
      const bx = x + size * 0.42, by = y - size * 0.38, pop = 1 + 0.12 * Math.sin(t * 12);
      const fs = size * 0.26 * pop;
      ctx.font = `900 ${fs}px "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = fs * 0.22;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#3a0a06';
      ctx.strokeText('!', bx, by);
      ctx.fillStyle = '#ff4a3a';
      ctx.fillText('!', bx, by);
    }
    ctx.restore();
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
  }

  // 頭上的小血條、攻擊倒數、防禦盾牌
  function drawMonsterHud(ctx, cx, y, size, st) {
    // 使用者決定：移除每隻怪物頭上的個別血條（只拿掉畫面，怪物各自的 HP 與畫面上方的總血條都照舊）。
    // 圖示列（倒數、防禦、攻擊）的位置維持原本：仍以 y（原本血條的上緣）為基準。
    ctx.save();
    const fs = Math.max(11, size * 0.13);
    ctx.font = `900 ${fs}px "Segoe UI", "Microsoft JhengHei", sans-serif`;
    ctx.textBaseline = 'middle';
    const rowY = y - fs * 0.85;

    // 資訊列由左到右：攻擊倒數、防禦、攻擊力，整排置中
    const def = Math.max(0, Math.round((st.defense || 0) * 10) / 10);
    const baseDef = Math.round((st.baseDefense ?? def) * 10) / 10;
    const showDef = def > 0 || baseDef > 0;
    const pw = fs * 2.3, sW = fs * 1.4, aW = fs * 1.55, gap = fs * 0.3;
    const items = [];
    if (st.countdown != null) items.push(['cd', pw]);
    if (showDef) items.push(['def', sW]);
    if (st.atk != null) items.push(['atk', aW]);
    const total = items.reduce((s, it) => s + it[1], 0) + gap * Math.max(0, items.length - 1);
    const pos = {};
    let px = cx - total / 2;
    for (const [k, wd] of items) { pos[k] = px + wd / 2; px += wd + gap; }

    // 攻擊倒數（劍 + 數字）；剩 1 步時變紅並跳動。下一次是頭目招式（skillNext）時改成紫色
    if (st.countdown != null) {
      const urgent = st.countdown <= 1, skill = !!st.skillNext;
      const ph = fs * 1.35;
      const bump = urgent ? 1 + 0.12 * Math.max(0, Math.sin((st.time || 0) * 8)) : 1;
      const bx = pos.cd;
      ctx.save();
      ctx.translate(bx, rowY);
      ctx.scale(bump, bump);
      roundRect(ctx, -pw / 2, -ph / 2, pw, ph, ph / 2);
      if (skill) { // 紫色光暈
        ctx.shadowColor = '#d27bff';
        ctx.shadowBlur = fs * (0.5 + 0.3 * Math.sin((st.time || 0) * 5));
      }
      const heal = !!st.heal; // 治療型小兵：綠色倒數、十字代替劍（倒數到 0 是治療，不是攻擊）
      const jelly = !!st.jellify; // 水母化：藍色倒數、水母圖示
      ctx.fillStyle = jelly ? (urgent ? '#2f7bff' : 'rgba(20,60,140,0.9)') : heal ? (urgent ? '#1fae5a' : 'rgba(10,80,50,0.85)') : skill ? (urgent ? '#b21fd6' : '#6a2bb8') : urgent ? '#e0283a' : 'rgba(2,20,45,0.8)';
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = jelly ? '#bfe2ff' : heal ? '#b8ffd0' : skill ? '#f0c8ff' : urgent ? '#ffd0c8' : 'rgba(160,240,255,0.6)';
      ctx.stroke();
      if (jelly) { // 小水母：圓頂＋三條觸手
        const c = fs * 0.62, jx = -pw * 0.2;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(jx, c * 0.05, c * 0.42, Math.PI, 0); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1, c * 0.1);
        for (const dx of [-0.25, 0, 0.25]) { ctx.beginPath(); ctx.moveTo(jx + dx * c, c * 0.05); ctx.lineTo(jx + dx * c, c * 0.45); ctx.stroke(); }
      } else if (heal) { // 綠底白十字
        const c = fs * 0.62;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-pw * 0.2 - c * 0.17, -c / 2, c * 0.34, c);
        ctx.fillRect(-pw * 0.2 - c / 2, -c * 0.17, c, c * 0.34);
      } else drawSword(ctx, -pw * 0.2, 0, fs * 0.85);
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.fillText(String(st.countdown), pw * 0.2, fs * 0.05);
      ctx.restore();
    }
    // 防禦盾牌：被水母削弱（defense < baseDefense）時變藍紫色並出現裂痕；削到 0 就是碎盾
    if (showDef) {
      const sx = pos.def, s = sW;
      const weakened = def < baseDef;
      const broken = def <= 0;
      ctx.save();
      ctx.translate(sx, rowY);
      if (broken) ctx.globalAlpha *= 0.75;
      shieldPath(ctx, s);
      const g = ctx.createLinearGradient(0, -s * 0.5, 0, s * 0.6);
      const buffed = !!st.buffed && !weakened; // 盾牌戰士鱟加了防禦：金色盾牌
      g.addColorStop(0, weakened ? '#d9ccff' : buffed ? '#fff3b0' : '#d7e2ee');
      g.addColorStop(1, weakened ? '#6a58b8' : buffed ? '#d9a21c' : '#6d7f98');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#0b2547';
      ctx.stroke();
      if (weakened) {
        // 裂痕越削越多
        const lost = baseDef > 0 ? 1 - def / baseDef : 1;
        drawShieldCracks(ctx, s, lost);
      }
      ctx.fillStyle = weakened ? '#ffffff' : '#0b2547';
      ctx.strokeStyle = '#2a1a6b';
      ctx.lineWidth = fs * 0.18;
      ctx.lineJoin = 'round';
      ctx.textAlign = 'center';
      const label = String(def);
      ctx.font = `900 ${fs * (label.length >= 3 ? 0.6 : 0.85)}px "Segoe UI", sans-serif`;
      if (weakened) ctx.strokeText(label, 0, s * 0.02);
      ctx.fillText(label, 0, s * 0.02);
      ctx.restore();
    }
    // 攻擊力：紅橘色爆擊徽章 + 數字（怪物的基礎攻擊力）
    if (st.atk != null) {
      const ax = pos.atk, r = aW * 0.5;
      ctx.save();
      ctx.translate(ax, rowY);
      ctx.beginPath();
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * TAU - Math.PI / 2, rr = k % 2 ? r * 0.74 : r;
        k ? ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath();
      const g = ctx.createLinearGradient(0, -r, 0, r);
      g.addColorStop(0, st.pierce ? '#c8ff7a' : '#ffc27a'); // 綠色水母：綠色徽章（無視防禦）
      g.addColorStop(1, st.pierce ? '#2f9a2a' : '#e0283a');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#0b2547';
      ctx.stroke();
      const label = String(st.atk);
      ctx.font = `900 ${fs * (label.length >= 3 ? 0.6 : 0.8)}px "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineJoin = 'round';
      ctx.lineWidth = fs * 0.2;
      ctx.strokeStyle = st.pierce ? '#0f3d0c' : '#5a0a08';
      ctx.strokeText(label, 0, fs * 0.04);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(label, 0, fs * 0.04);
      if ((st.atkHits || 1) > 1) { // 橘色水母：右下角「×2」小標（每回合攻擊 2 次）
        const tag = '×' + st.atkHits;
        ctx.font = `900 ${fs * 0.55}px "Segoe UI", sans-serif`;
        const tw = ctx.measureText(tag).width + fs * 0.3, th = fs * 0.62;
        roundRect(ctx, r * 0.45, r * 0.25, tw, th, th / 2);
        ctx.fillStyle = '#ff8a1e'; ctx.fill();
        ctx.lineWidth = 1.2; ctx.strokeStyle = '#0b2547'; ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.fillText(tag, r * 0.45 + tw / 2, r * 0.25 + th / 2 + fs * 0.03);
      }
      ctx.restore();
    }
    ctx.restore();
  }

  function shieldPath(ctx, s) {
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.55);
    ctx.quadraticCurveTo(s * 0.3, -s * 0.4, s * 0.48, -s * 0.42);
    ctx.quadraticCurveTo(s * 0.5, s * 0.25, 0, s * 0.58);
    ctx.quadraticCurveTo(-s * 0.5, s * 0.25, -s * 0.48, -s * 0.42);
    ctx.quadraticCurveTo(-s * 0.3, -s * 0.4, 0, -s * 0.55);
    ctx.closePath();
  }

  // lost = 0~1，失去的防禦比例；比例越高裂痕越多
  function drawShieldCracks(ctx, s, lost) {
    const cracks = [
      [[-0.05, -0.55], [0.06, -0.3], [-0.06, -0.12], [0.05, 0.1], [-0.02, 0.35]],
      [[0.46, -0.3], [0.26, -0.18], [0.3, 0.02]],
      [[-0.44, -0.2], [-0.24, -0.05], [-0.3, 0.16]],
    ];
    const n = Math.max(1, Math.ceil(lost * cracks.length));
    ctx.save();
    shieldPath(ctx, s);
    ctx.clip();
    ctx.strokeStyle = '#1a0f45';
    ctx.lineWidth = Math.max(1.2, s * 0.07);
    ctx.lineJoin = 'round';
    for (let i = 0; i < n; i++) {
      ctx.beginPath();
      cracks[i].forEach(([x, y], j) => (j ? ctx.lineTo(x * s, y * s) : ctx.moveTo(x * s, y * s)));
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawSword(ctx, x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-Math.PI / 4);
    ctx.fillStyle = '#e8f4ff';
    ctx.strokeStyle = '#0b2547';
    ctx.lineWidth = Math.max(1, s * 0.08);
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.5);
    ctx.lineTo(s * 0.09, -s * 0.38);
    ctx.lineTo(s * 0.09, s * 0.2);
    ctx.lineTo(-s * 0.09, s * 0.2);
    ctx.lineTo(-s * 0.09, -s * 0.38);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffd23d';
    ctx.fillRect(-s * 0.25, s * 0.18, s * 0.5, s * 0.09);
    ctx.strokeRect(-s * 0.25, s * 0.18, s * 0.5, s * 0.09);
    ctx.fillStyle = '#9c5a2a';
    ctx.fillRect(-s * 0.06, s * 0.27, s * 0.12, s * 0.2);
    ctx.restore();
  }

  // ---- 怪物區背景：依章節換主題（theme = 章節編號 1～7；沒給或不認得 → 第 1 章珊瑚礁） ----
  // far（第一百一十一節）：選用的「遠景」繪製函式，在背景底色畫完、光束／地形／植物之前呼叫一次（章節頭目背景剪影用）
  let bdFar = null;
  function bdFarPass(ctx, w, h) { const f = bdFar; bdFar = null; if (f) { ctx.save(); try { f(ctx, w, h); } catch (e) { console.error(e); } ctx.restore(); } }
  function drawMonsterBackdrop(ctx, w, h, time = 0, theme = 1, far = null) {
    const fn = BACKDROPS[theme] || backdropReef;
    bdFar = typeof far === 'function' ? far : null;
    ctx.save();
    fn(ctx, w, h, time);
    ctx.restore();
    bdFarPass(ctx, w, h); // 保險：背景沒經過底色函式時，最後補畫（仍在怪物之前）
  }

  // 各戰鬥背景的地面線（第一百一十六節）：畫地面與章節頭目剪影的下界都讀這裡，兩邊不會不一致。數值是畫布高的比例（越大越低）。
  // bdGround 型：[左, 中, 右]，中間兩段二次曲線的控制點分別再高 0.03、低 0.03（見 bdGround）。平地板型：[高度]。
  const GROUND = { kelp: [0.86, 0.88, 0.85], wreck: [0.86, 0.85, 0.87], deepJelly: [0.87, 0.86, 0.88], ice: [0.86, 0.87, 0.85], fortress: [0.86], castle: [0.84], throne: [0.82] };
  const GROUND_REEF = [0.86, 0.8, 0.85, 0.9, 0.84]; // 珊瑚礁沙地：起點、控制點、中點、控制點、終點
  const GROUND_OF = { 1: 'reef', 2: 'kelp', 3: 'wreck', 4: 'deepJelly', 5: 'ice', 6: 'fortress', 7: 'castle', throne: 'throne' };
  function groundQuad(theme) { // 轉成 [y0, c1, y1, c2, y2]（控制點 x 固定 0.25、0.75）
    const k = GROUND_OF[theme] || 'reef';
    if (k === 'reef') return GROUND_REEF;
    const g = GROUND[k];
    if (g.length === 1) return [g[0], g[0], g[0], g[0], g[0]];
    return [g[0], (g[0] + g[1]) / 2 - 0.03, g[1], (g[1] + g[2]) / 2 + 0.03, g[2]];
  }
  // 地面線在橫向位置 x（0～1）的高度（畫布高比例）
  function backdropGroundY(theme, x) {
    const q = groundQuad(theme), t = Math.max(0, Math.min(1, x)) * 2;
    const [a, c, b] = t <= 1 ? [q[0], q[1], q[2]] : [q[2], q[3], q[4]], u = t <= 1 ? t : t - 1;
    return (1 - u) * (1 - u) * a + 2 * (1 - u) * u * c + u * u * b;
  }
  // x0～x1 範圍內地面的最高點（數值最小）
  function backdropGroundTop(theme, x0, x1) {
    let m = 1; const n = 24;
    for (let i = 0; i <= n; i++) m = Math.min(m, backdropGroundY(theme, x0 + ((x1 - x0) * i) / n));
    return m;
  }

  // 背景共用小工具（座標都用 0～1 的比例，跟著畫布大小縮放）
  function bdFill(ctx, w, h, stops) {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    stops.forEach(([o, c]) => g.addColorStop(o, c));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    bdFarPass(ctx, w, h); // 第一百一十一節：底色之後、其他背景之前
  }
  function bdRays(ctx, w, h, time, alpha, tint = '255,255,255', n = 4) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < n; i++) {
      const x = w * (0.12 + i * (1.08 / n)) + Math.sin(time * 0.4 + i * 1.7) * w * 0.04;
      const lg = ctx.createLinearGradient(0, 0, 0, h * 0.85);
      lg.addColorStop(0, `rgba(${tint},${alpha})`);
      lg.addColorStop(1, `rgba(${tint},0)`);
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.moveTo(x - w * 0.03, 0); ctx.lineTo(x + w * 0.05, 0);
      ctx.lineTo(x, h * 0.85); ctx.lineTo(x - w * 0.12, h * 0.85);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
  // 地面：上緣用 3 段二次曲線，ys = 左、中、右的高度比例
  function bdGround(ctx, w, h, ys, c1, c2) {
    const sg = ctx.createLinearGradient(0, h * Math.min(...ys), 0, h);
    sg.addColorStop(0, c1); sg.addColorStop(1, c2);
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.moveTo(0, h * ys[0]);
    ctx.quadraticCurveTo(w * 0.25, h * (ys[0] + ys[1]) / 2 - h * 0.03, w * 0.5, h * ys[1]);
    ctx.quadraticCurveTo(w * 0.75, h * (ys[1] + ys[2]) / 2 + h * 0.03, w, h * ys[2]);
    ctx.lineTo(w, h); ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();
  }
  function bdPoly(ctx, w, h, pts, fill) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(w * x, h * y) : ctx.moveTo(w * x, h * y)));
    ctx.closePath();
    ctx.fill();
  }
  function bdBubbles(ctx, w, h, time, color = 'rgba(255,255,255,0.6)', n = 9) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.2;
    for (let i = 0; i < n; i++) {
      const k = (time * (0.08 + (i % 3) * 0.03) + i * 0.137) % 1;
      const x = w * ((i * 0.113 + 0.05) % 1) + Math.sin(time * 2 + i) * 4;
      const y = h * (1 - k);
      const r = 1.5 + (i % 4);
      ctx.globalAlpha = Math.min(1, (1 - k) * 2);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  // 慢慢漂浮的小光點／浮游物（twinkle：會閃爍）
  function bdMotes(ctx, w, h, time, color, n, size = 1.6, twinkle = false) {
    ctx.fillStyle = color;
    for (let i = 0; i < n; i++) {
      const sx = (i * 0.618 + 0.07) % 1, sy = (i * 0.377 + 0.11) % 1;
      const x = w * ((sx + time * 0.006 * (1 + i % 3)) % 1);
      const y = h * (sy * 0.85) + Math.sin(time * 0.7 + i * 2.1) * h * 0.02;
      ctx.globalAlpha = twinkle ? 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(time * 2.2 + i * 1.9)) : 0.7;
      ctx.beginPath();
      ctx.arc(x, y, size * (0.6 + (i % 3) * 0.4), 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  // 搖擺的長條（海草、昆布）
  function bdStalk(ctx, w, h, x, hh, col, width, time, ph, sway = 0.012) {
    ctx.strokeStyle = col;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    const bx = w * x, by = h * 0.95;
    ctx.moveTo(bx, by);
    const pts = [];
    for (let k = 1; k <= 8; k++) {
      const yy = by - (k / 8) * h * hh;
      const xx = bx + Math.sin(time * 1.1 + k * 0.6 + ph) * w * sway * k / 4;
      ctx.lineTo(xx, yy);
      pts.push([xx, yy]);
    }
    ctx.stroke();
    return pts;
  }

  // ---- 第 2 章：海藻森林海域（黃綠色海水、從海底長到水面的巨型昆布、深綠岩石地面） ----
  function backdropKelp(ctx, w, h, time) {
    bdFill(ctx, w, h, [[0, '#5fd0a8'], [0.55, '#249682'], [1, '#105e5a']]);
    bdRays(ctx, w, h, time, 0.14, '255,250,200');
    // 遠方的昆布林（暗綠剪影，從畫面外長上來）
    for (let i = 0; i < 9; i++) {
      const x = 0.04 + i * 0.118 + ((i * 37) % 5) * 0.006;
      bdStalk(ctx, w, h, x, 1.05, 'rgba(14,80,64,0.45)', Math.max(4, w * 0.016), time * 0.7, i * 1.3, 0.008);
    }
    // 遠方岩堆
    bdPoly(ctx, w, h, [[0, 0.8], [0.1, 0.62], [0.2, 0.7], [0.3, 0.64], [0.38, 0.78], [0.62, 0.78], [0.72, 0.6], [0.84, 0.68], [0.92, 0.58], [1, 0.66], [1, 1], [0, 1]], 'rgba(20,70,55,0.55)');
    // 地面：深綠岩床
    bdGround(ctx, w, h, GROUND.kelp, '#6d8a4c', '#3f5a30');
    ctx.fillStyle = '#56723c';
    for (const [x, y, rx, ry] of [[0.18, 0.9, 0.04, 0.03], [0.55, 0.93, 0.03, 0.022], [0.8, 0.9, 0.05, 0.03]]) {
      ctx.beginPath(); ctx.ellipse(w * x, h * y, w * rx, h * ry, 0, 0, TAU); ctx.fill();
    }
    // 前景兩側的粗昆布：主莖＋一片片葉子＋黃色浮囊
    for (const [x, hh, ph] of [[0.035, 1.0, 0], [0.085, 0.8, 1.4], [0.925, 0.95, 2.2], [0.97, 0.75, 3.1]]) {
      const pts = bdStalk(ctx, w, h, x, hh, '#7a8f2c', Math.max(3, w * 0.01), time, ph, 0.014);
      pts.forEach(([px, py], k) => {
        if (k % 2) return;
        const side = (k / 2) % 2 ? 1 : -1;
        ctx.fillStyle = k % 4 ? '#9aae3a' : '#86a032';
        ctx.beginPath();
        ctx.ellipse(px + side * w * 0.018, py, w * 0.022, h * 0.025, side * 0.5, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#d6b84a';
        ctx.beginPath(); ctx.arc(px, py, Math.max(1.5, w * 0.005), 0, TAU); ctx.fill();
      });
    }
    bdMotes(ctx, w, h, time, 'rgba(230,255,200,0.8)', 10, 1.2);
    bdBubbles(ctx, w, h, time, 'rgba(235,255,230,0.55)', 7);
  }

  // ---- 第 3 章：沉船遺跡（混濁藍灰海水、傾斜的沉船、斷掉的桅杆、錨與木桶、灰沙地） ----
  function backdropWreck(ctx, w, h, time) {
    bdFill(ctx, w, h, [[0, '#4a9ab0'], [0.55, '#2a6a84'], [1, '#183f56']]);
    bdRays(ctx, w, h, time, 0.09, '220,240,255', 3);
    // 遠方沉船剪影（右後方，船頭朝上傾斜）
    ctx.save();
    ctx.translate(w * 0.8, h * 0.74);
    ctx.rotate(-0.16);
    ctx.fillStyle = 'rgba(16,48,66,0.7)';
    ctx.beginPath();
    ctx.moveTo(-w * 0.2, -h * 0.12);
    ctx.lineTo(w * 0.2, -h * 0.2);
    ctx.quadraticCurveTo(w * 0.17, h * 0.05, w * 0.08, h * 0.12);
    ctx.lineTo(-w * 0.16, h * 0.12);
    ctx.quadraticCurveTo(-w * 0.21, 0, -w * 0.2, -h * 0.12);
    ctx.fill();
    // 船身木板縫與破洞
    ctx.strokeStyle = 'rgba(40,80,100,0.6)';
    ctx.lineWidth = 1.5;
    for (let k = 1; k <= 2; k++) {
      ctx.beginPath(); ctx.moveTo(-w * 0.19, -h * 0.12 + k * h * 0.07); ctx.lineTo(w * 0.17, -h * 0.2 + k * h * 0.08); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(8,28,40,0.8)';
    ctx.beginPath(); ctx.ellipse(-w * 0.04, -h * 0.03, w * 0.025, h * 0.04, 0.3, 0, TAU); ctx.fill();
    // 斷掉的桅杆
    ctx.strokeStyle = 'rgba(16,48,66,0.75)';
    ctx.lineWidth = Math.max(3, w * 0.008);
    ctx.beginPath(); ctx.moveTo(w * 0.02, -h * 0.16); ctx.lineTo(w * 0.05, -h * 0.55); ctx.stroke();
    ctx.lineWidth = Math.max(2, w * 0.005);
    ctx.beginPath(); ctx.moveTo(-w * 0.03, -h * 0.42); ctx.lineTo(w * 0.1, -h * 0.47); ctx.stroke();
    // 破帆
    ctx.fillStyle = 'rgba(150,180,190,0.18)';
    ctx.beginPath(); ctx.moveTo(w * 0.045, -h * 0.5); ctx.lineTo(w * 0.1, -h * 0.46); ctx.lineTo(w * 0.085, -h * 0.3); ctx.lineTo(w * 0.06, -h * 0.34); ctx.closePath(); ctx.fill();
    ctx.restore();
    // 左後方倒下的另一段船骨（肋骨狀）
    ctx.strokeStyle = 'rgba(16,48,66,0.55)';
    ctx.lineWidth = Math.max(2, w * 0.006);
    for (let k = 0; k < 4; k++) {
      const x = w * (0.1 + k * 0.045);
      ctx.beginPath(); ctx.moveTo(x, h * 0.84); ctx.quadraticCurveTo(x - w * 0.02, h * (0.6 - k * 0.03), x + w * 0.01, h * (0.5 - k * 0.02)); ctx.stroke();
    }
    // 灰沙地
    bdGround(ctx, w, h, GROUND.wreck, '#a89a78', '#776a4e');
    // 半埋在沙裡的錨與鐵鍊
    ctx.save();
    ctx.translate(w * 0.06, h * 0.86);
    ctx.rotate(-0.35);
    ctx.strokeStyle = '#4b5560';
    ctx.lineWidth = Math.max(2.5, w * 0.007);
    ctx.lineCap = 'round';
    const a = w * 0.045;
    ctx.beginPath(); ctx.moveTo(0, -a * 1.2); ctx.lineTo(0, a * 0.5); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -a * 1.35, a * 0.16, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-a * 0.4, -a * 0.8); ctx.lineTo(a * 0.4, -a * 0.8); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -a * 0.1, a * 0.55, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = '#59636e';
    ctx.lineWidth = 1.6;
    for (let k = 0; k < 6; k++) {
      ctx.beginPath(); ctx.ellipse(w * (0.09 + k * 0.016), h * (0.9 + Math.sin(k) * 0.01), w * 0.008, h * 0.014, k % 2 ? 0 : Math.PI / 2, 0, TAU); ctx.stroke();
    }
    // 木桶與寶箱（右前方）
    const bx = w * 0.9, by = h * 0.9, br = w * 0.03;
    ctx.fillStyle = '#7a5530';
    ctx.beginPath(); ctx.ellipse(bx, by - br * 0.3, br, br * 0.75, 0.25, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#4b5560'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.ellipse(bx - br * 0.4, by - br * 0.4, br * 0.15, br * 0.7, 0.25, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(bx + br * 0.4, by - br * 0.2, br * 0.15, br * 0.7, 0.25, 0, TAU); ctx.stroke();
    const cx = w * 0.8, cy = h * 0.93, cw = w * 0.05, ch = h * 0.07;
    ctx.fillStyle = '#8a5a2a'; ctx.fillRect(cx - cw / 2, cy - ch, cw, ch);
    ctx.fillStyle = '#a56e34'; ctx.beginPath(); ctx.ellipse(cx, cy - ch, cw / 2, ch * 0.4, 0, Math.PI, TAU); ctx.fill();
    ctx.fillStyle = '#e0b440'; ctx.fillRect(cx - cw * 0.08, cy - ch * 1.05, cw * 0.16, ch * 0.35);
    // 寶箱縫裡的金光閃一下
    ctx.globalAlpha = 0.4 + 0.4 * Math.sin(time * 2.4);
    ctx.fillStyle = '#ffe680';
    ctx.beginPath(); ctx.arc(cx + cw * 0.3, cy - ch * 1.05, Math.max(1.5, w * 0.004), 0, TAU); ctx.fill();
    ctx.globalAlpha = 1;
    // 混濁海水裡的懸浮粒子
    bdMotes(ctx, w, h, time, 'rgba(200,220,210,0.7)', 18, 1.1);
    bdBubbles(ctx, w, h, time, 'rgba(255,255,255,0.45)', 6);
  }

  // ---- 第 4 章：深海水母海域（深藍紫幽暗海水、發光的遠方水母、浮游光點、發光海葵） ----
  function backdropDeepJelly(ctx, w, h, time) {
    bdFill(ctx, w, h, [[0, '#1d3a80'], [0.5, '#141f58'], [1, '#090c2e']]);
    // 上方微弱的藍光
    const rg = ctx.createRadialGradient(w * 0.5, -h * 0.2, 0, w * 0.5, -h * 0.2, h * 1.1);
    rg.addColorStop(0, 'rgba(120,170,255,0.25)'); rg.addColorStop(1, 'rgba(120,170,255,0)');
    ctx.fillStyle = rg; ctx.fillRect(0, 0, w, h);
    // 遠方漂浮的發光水母（半透明、慢慢上下飄）
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const [x, y, s, col, ph] of [[0.12, 0.3, 0.05, '255,140,220', 0], [0.88, 0.25, 0.06, '120,220,255', 1.7], [0.3, 0.12, 0.03, '180,150,255', 3.1], [0.7, 0.14, 0.035, '255,170,230', 4.4], [0.96, 0.62, 0.03, '150,255,230', 2.3]]) {
      const px = w * x + Math.sin(time * 0.3 + ph) * w * 0.01;
      const py = h * y + Math.sin(time * 0.6 + ph) * h * 0.04;
      const r = w * s;
      const glow = ctx.createRadialGradient(px, py, 0, px, py, r * 2.2);
      glow.addColorStop(0, `rgba(${col},0.28)`); glow.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(px, py, r * 2.2, 0, TAU); ctx.fill();
      const pulse = 1 + Math.sin(time * 1.6 + ph) * 0.06;
      ctx.fillStyle = `rgba(${col},0.35)`;
      ctx.beginPath(); ctx.ellipse(px, py, r * pulse, r * 0.7 / pulse, 0, Math.PI, TAU); ctx.fill();
      ctx.strokeStyle = `rgba(${col},0.3)`;
      ctx.lineWidth = 1.2;
      for (let k = -2; k <= 2; k++) {
        ctx.beginPath();
        ctx.moveTo(px + k * r * 0.35, py);
        ctx.quadraticCurveTo(px + k * r * 0.35 + Math.sin(time * 1.4 + k + ph) * r * 0.3, py + r * 0.9, px + k * r * 0.3, py + r * 1.7);
        ctx.stroke();
      }
    }
    ctx.restore();
    // 深色岩床
    bdPoly(ctx, w, h, [[0, 0.74], [0.12, 0.6], [0.22, 0.72], [0.36, 0.8], [0.64, 0.8], [0.76, 0.66], [0.88, 0.58], [1, 0.7], [1, 1], [0, 1]], 'rgba(20,24,70,0.85)');
    bdGround(ctx, w, h, GROUND.deepJelly, '#2a2f6a', '#141640');
    // 發光海葵（左右兩叢，觸手尖端會呼吸發光）
    for (const [x, n, col] of [[0.07, 6, '120,240,255'], [0.15, 4, '255,140,220'], [0.86, 5, '190,150,255'], [0.94, 6, '120,240,255']]) {
      const bx = w * x, by = h * 0.9;
      for (let k = 0; k < n; k++) {
        const ang = -Math.PI / 2 + (k - (n - 1) / 2) * 0.32 + Math.sin(time * 1.3 + k + x * 10) * 0.08;
        const len = h * (0.16 + (k % 2) * 0.05);
        const tx = bx + Math.cos(ang) * len, ty = by + Math.sin(ang) * len;
        ctx.strokeStyle = 'rgba(60,70,140,0.95)';
        ctx.lineWidth = Math.max(2, w * 0.005);
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(tx, ty); ctx.stroke();
        ctx.fillStyle = `rgba(${col},${0.55 + 0.45 * Math.sin(time * 2 + k * 1.3 + x * 7)})`;
        ctx.beginPath(); ctx.arc(tx, ty, Math.max(1.8, w * 0.0055), 0, TAU); ctx.fill();
      }
    }
    // 浮游生物的閃爍光點
    bdMotes(ctx, w, h, time, '#bff4ff', 22, 1.3, true);
    bdBubbles(ctx, w, h, time, 'rgba(170,210,255,0.4)', 6);
  }

  // ---- 第 5 章：極地冰海（淺冰藍海水、頭頂的冰層與冰柱、水下冰山、雪白海床） ----
  function backdropIce(ctx, w, h, time) {
    bdFill(ctx, w, h, [[0, '#b8ecfa'], [0.45, '#62b8de'], [1, '#2c78ac']]);
    bdRays(ctx, w, h, time, 0.2, '255,255,255', 5);
    // 遠方水下冰山（淡藍多邊形）
    bdPoly(ctx, w, h, [[-0.02, 0.85], [0.05, 0.42], [0.12, 0.3], [0.2, 0.46], [0.26, 0.62], [0.3, 0.85]], 'rgba(200,240,255,0.35)');
    bdPoly(ctx, w, h, [[0.66, 0.85], [0.74, 0.5], [0.82, 0.36], [0.88, 0.44], [0.97, 0.4], [1.02, 0.85]], 'rgba(200,240,255,0.35)');
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(w * 0.12, h * 0.3); ctx.lineTo(w * 0.16, h * 0.6); ctx.moveTo(w * 0.82, h * 0.36); ctx.lineTo(w * 0.8, h * 0.62); ctx.stroke();
    // 頭頂的冰層（薄薄一條，鋸齒狀下緣與冰柱）
    ctx.fillStyle = 'rgba(240,252,255,0.92)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w, 0);
    const icicles = 14;
    for (let i = icicles; i >= 0; i--) {
      const x = w * (i / icicles);
      const base = h * (0.06 + 0.02 * Math.sin(i * 1.7));
      ctx.lineTo(x, base);
      if (i > 0) {
        const tip = (i * 7) % 3 === 0 ? h * 0.07 : h * 0.025;
        ctx.lineTo(x - w / icicles * 0.5, base + tip);
      }
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(170,225,245,0.6)';
    ctx.fillRect(0, 0, w, h * 0.025);
    // 雪白海床與冰塊
    bdGround(ctx, w, h, GROUND.ice, '#f2fbff', '#a8d4ea');
    for (const [x, y, s, r] of [[0.08, 0.86, 0.035, 0.2], [0.13, 0.9, 0.022, -0.3], [0.88, 0.85, 0.04, -0.15], [0.94, 0.9, 0.025, 0.35], [0.5, 0.93, 0.015, 0.1]]) {
      ctx.save();
      ctx.translate(w * x, h * y);
      ctx.rotate(r);
      ctx.fillStyle = 'rgba(205,240,255,0.95)';
      ctx.fillRect(-w * s, -w * s * 0.8, w * s * 2, w * s * 1.6);
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.fillRect(-w * s, -w * s * 0.8, w * s * 2, w * s * 0.35);
      ctx.strokeStyle = 'rgba(120,190,225,0.8)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(-w * s, -w * s * 0.8, w * s * 2, w * s * 1.6);
      ctx.restore();
    }
    // 慢慢飄落的冰晶
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 14; i++) {
      const k = (time * (0.03 + (i % 3) * 0.012) + i * 0.173) % 1;
      const x = w * ((i * 0.137 + 0.03) % 1) + Math.sin(time * 0.9 + i) * w * 0.01;
      const y = h * (0.08 + k * 0.82);
      const r = 1 + (i % 3) * 0.6;
      ctx.globalAlpha = Math.min(1, (1 - k) * 3) * 0.85;
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
    bdBubbles(ctx, w, h, time, 'rgba(255,255,255,0.7)', 6);
  }

  // ---- 第 6 章：鯊魚軍事要塞（鋼灰海水、遠方的要塞城牆與塔樓、閃爍紅色警示燈、掃過的探照燈、金屬地板與拒馬） ----
  function backdropFortress(ctx, w, h, time) {
    bdFill(ctx, w, h, [[0, '#4f86a0'], [0.5, '#2c5670'], [1, '#18334a']]);
    // 探照燈光束（從右邊塔樓慢慢左右掃）
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const sx = w * 0.83, sy = h * 0.34, ang = Math.PI * (0.82 + 0.1 * Math.sin(time * 0.35));
    const lg = ctx.createRadialGradient(sx, sy, 0, sx, sy, w * 0.7);
    lg.addColorStop(0, 'rgba(255,245,190,0.2)'); lg.addColorStop(1, 'rgba(255,245,190,0)');
    ctx.fillStyle = lg;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.arc(sx, sy, w * 0.7, ang - 0.09, ang + 0.09); ctx.closePath(); ctx.fill();
    ctx.restore();
    // 要塞城牆（有垛口）與兩座塔樓
    const wallTop = 0.58;
    ctx.fillStyle = 'rgba(22,44,60,0.85)';
    ctx.fillRect(0, h * wallTop, w, h * (1 - wallTop));
    for (let i = 0; i < 16; i++) if (i % 2 === 0) ctx.fillRect(w * i / 16, h * (wallTop - 0.05), w / 16, h * 0.05);
    for (const [x, tw, th] of [[0.12, 0.09, 0.4], [0.83, 0.1, 0.36]]) {
      ctx.fillStyle = 'rgba(20,40,56,0.92)';
      ctx.fillRect(w * (x - tw / 2), h * (wallTop - th), w * tw, h * th);
      ctx.beginPath();
      ctx.moveTo(w * (x - tw * 0.6), h * (wallTop - th));
      ctx.lineTo(w * x, h * (wallTop - th - 0.09));
      ctx.lineTo(w * (x + tw * 0.6), h * (wallTop - th));
      ctx.fill();
      // 塔上的鯊魚鰭旗
      ctx.fillStyle = 'rgba(160,40,50,0.8)';
      ctx.beginPath();
      ctx.moveTo(w * x, h * (wallTop - th - 0.09));
      ctx.lineTo(w * x, h * (wallTop - th - 0.2));
      ctx.lineTo(w * (x + 0.04), h * (wallTop - th - 0.13));
      ctx.closePath(); ctx.fill();
      // 塔窗
      ctx.fillStyle = 'rgba(255,220,130,0.55)';
      ctx.fillRect(w * (x - 0.012), h * (wallTop - th * 0.7), w * 0.024, h * 0.06);
      // 閃爍的紅色警示燈
      const on = (Math.sin(time * 3 + x * 9) > 0.2);
      ctx.fillStyle = on ? 'rgba(255,60,60,0.95)' : 'rgba(110,30,30,0.8)';
      ctx.beginPath(); ctx.arc(w * (x + tw / 2), h * (wallTop - th + 0.03), Math.max(2, w * 0.006), 0, TAU); ctx.fill();
      if (on) {
        const rg = ctx.createRadialGradient(w * (x + tw / 2), h * (wallTop - th + 0.03), 0, w * (x + tw / 2), h * (wallTop - th + 0.03), w * 0.03);
        rg.addColorStop(0, 'rgba(255,60,60,0.45)'); rg.addColorStop(1, 'rgba(255,60,60,0)');
        ctx.fillStyle = rg;
        ctx.beginPath(); ctx.arc(w * (x + tw / 2), h * (wallTop - th + 0.03), w * 0.03, 0, TAU); ctx.fill();
      }
    }
    // 城牆上的鋼板接縫
    ctx.strokeStyle = 'rgba(70,100,120,0.35)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 8; i++) { ctx.beginPath(); ctx.moveTo(w * i / 8, h * wallTop); ctx.lineTo(w * i / 8, h * 0.85); ctx.stroke(); }
    // 金屬地板（鋼板＋鉚釘）
    const fy = h * GROUND.fortress[0];
    const fg = ctx.createLinearGradient(0, fy, 0, h);
    fg.addColorStop(0, '#6d7e8c'); fg.addColorStop(1, '#3a4854');
    ctx.fillStyle = fg;
    ctx.fillRect(0, fy, w, h - fy);
    ctx.fillStyle = '#8b9ba8';
    ctx.fillRect(0, fy, w, Math.max(1.5, h * 0.012));
    ctx.strokeStyle = 'rgba(30,40,50,0.6)';
    ctx.fillStyle = 'rgba(30,40,50,0.6)';
    for (let i = 1; i < 10; i++) {
      ctx.beginPath(); ctx.moveTo(w * i / 10, fy); ctx.lineTo(w * i / 10, h); ctx.stroke();
      ctx.beginPath(); ctx.arc(w * i / 10 - w * 0.012, fy + h * 0.05, 1.3, 0, TAU); ctx.arc(w * i / 10 + w * 0.012, fy + h * 0.05, 1.3, 0, TAU); ctx.fill();
    }
    // 左右的鋼鐵拒馬
    ctx.strokeStyle = '#3c4650';
    ctx.lineWidth = Math.max(2.5, w * 0.007);
    ctx.lineCap = 'round';
    for (const x of [0.05, 0.95]) {
      const bx = w * x, by = fy, s = w * 0.035;
      ctx.beginPath();
      ctx.moveTo(bx - s, by); ctx.lineTo(bx + s, by - s * 1.6);
      ctx.moveTo(bx + s, by); ctx.lineTo(bx - s, by - s * 1.6);
      ctx.moveTo(bx, by + s * 0.1); ctx.lineTo(bx, by - s * 1.7);
      ctx.stroke();
    }
    // 垂下來的鐵鍊（輕輕擺動）
    ctx.strokeStyle = 'rgba(40,55,68,0.8)';
    ctx.lineWidth = 1.5;
    for (const [x, len] of [[0.28, 0.24], [0.7, 0.18]]) {
      const swing = Math.sin(time * 0.8 + x * 10) * w * 0.006;
      for (let k = 0; k < len / 0.03; k++) {
        ctx.beginPath();
        ctx.ellipse(w * x + swing * k / 6, h * (0.015 + k * 0.03), w * 0.004, h * 0.016, k % 2 ? 0 : Math.PI / 2, 0, TAU);
        ctx.stroke();
      }
    }
    bdBubbles(ctx, w, h, time, 'rgba(220,235,245,0.45)', 6);
  }

  // ---- 第 7 章：鯊魚王的深海城堡（紫黑海水、背後的城堡剪影與發光窗戶、紫色光暈、王座紅毯、鯊魚旗幟） ----
  function backdropCastle(ctx, w, h, time) {
    bdFill(ctx, w, h, [[0, '#45307e'], [0.5, '#271a56'], [1, '#120c2c']]);
    // 城堡後方的紫色光暈
    const pulse = 0.85 + 0.15 * Math.sin(time * 0.8);
    const rg = ctx.createRadialGradient(w * 0.5, h * 0.45, 0, w * 0.5, h * 0.45, w * 0.45);
    rg.addColorStop(0, `rgba(190,110,255,${0.35 * pulse})`); rg.addColorStop(1, 'rgba(190,110,255,0)');
    ctx.fillStyle = rg; ctx.fillRect(0, 0, w, h);
    // 城堡剪影：主堡＋左右塔樓，屋頂做成鯊魚鰭的形狀
    const base = 0.82;
    ctx.fillStyle = 'rgba(26,16,58,0.9)';
    ctx.fillRect(w * 0.3, h * 0.38, w * 0.4, h * (base - 0.38));
    for (const [x, tw, top] of [[0.24, 0.07, 0.3], [0.76, 0.07, 0.3], [0.38, 0.06, 0.2], [0.62, 0.06, 0.2], [0.5, 0.09, 0.12]]) {
      ctx.fillRect(w * (x - tw / 2), h * top, w * tw, h * (base - top));
      // 鰭狀尖頂（往後彎）
      ctx.beginPath();
      ctx.moveTo(w * (x - tw * 0.6), h * top);
      ctx.quadraticCurveTo(w * (x - tw * 0.1), h * (top - 0.08), w * (x + tw * 0.25), h * (top - 0.16));
      ctx.quadraticCurveTo(w * (x + tw * 0.2), h * (top - 0.06), w * (x + tw * 0.6), h * top);
      ctx.closePath();
      ctx.fill();
      // 發光的窗戶
      ctx.fillStyle = `rgba(255,200,110,${0.45 + 0.2 * Math.sin(time * 1.2 + x * 20)})`;
      ctx.beginPath();
      ctx.ellipse(w * x, h * (top + 0.1), w * 0.008, h * 0.035, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(26,16,58,0.9)';
    }
    // 主堡垛口
    for (let i = 0; i < 10; i++) if (i % 2 === 0) ctx.fillRect(w * (0.3 + i * 0.04), h * 0.34, w * 0.04, h * 0.04);
    // 兩側的鯊魚王旗幟（深紅底、金邊、白色鰭紋，輕輕飄）
    for (const x of [0.06, 0.94]) {
      const bx = w * x, top = h * 0.08, bw = w * 0.05, bh = h * 0.5;
      const wave = Math.sin(time * 1.2 + x * 7) * w * 0.004;
      ctx.fillStyle = '#7a1838';
      ctx.beginPath();
      ctx.moveTo(bx - bw / 2, top);
      ctx.lineTo(bx + bw / 2, top);
      ctx.lineTo(bx + bw / 2 + wave, top + bh);
      ctx.lineTo(bx + wave, top + bh * 0.86);
      ctx.lineTo(bx - bw / 2 + wave, top + bh);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#e0b440';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = 'rgba(240,235,255,0.85)';
      ctx.beginPath();
      ctx.moveTo(bx - bw * 0.25 + wave * 0.5, top + bh * 0.55);
      ctx.quadraticCurveTo(bx + wave * 0.5, top + bh * 0.3, bx + bw * 0.22 + wave * 0.5, top + bh * 0.22);
      ctx.quadraticCurveTo(bx + bw * 0.1 + wave * 0.5, top + bh * 0.42, bx + bw * 0.25 + wave * 0.5, top + bh * 0.55);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#e0b440';
      ctx.fillRect(bx - bw * 0.65, top - h * 0.015, bw * 1.3, h * 0.02);
    }
    // 石磚地板＋中間通往王座的紅毯
    const fy = h * GROUND.castle[0];
    const fg = ctx.createLinearGradient(0, fy, 0, h);
    fg.addColorStop(0, '#4a3f6e'); fg.addColorStop(1, '#241d3e');
    ctx.fillStyle = fg;
    ctx.fillRect(0, fy, w, h - fy);
    ctx.strokeStyle = 'rgba(20,14,40,0.6)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, h * 0.92); ctx.lineTo(w, h * 0.92); ctx.stroke();
    for (let i = 0; i < 12; i++) {
      const x = w * (i / 12 + (i % 2) * 0.04);
      ctx.beginPath(); ctx.moveTo(x, fy); ctx.lineTo(x, h * 0.92); ctx.moveTo(x + w * 0.04, h * 0.92); ctx.lineTo(x + w * 0.04, h); ctx.stroke();
    }
    ctx.fillStyle = '#8a1c34';
    ctx.beginPath();
    ctx.moveTo(w * 0.42, fy); ctx.lineTo(w * 0.58, fy); ctx.lineTo(w * 0.66, h); ctx.lineTo(w * 0.34, h);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#e0b440';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(w * 0.425, fy); ctx.lineTo(w * 0.35, h); ctx.moveTo(w * 0.575, fy); ctx.lineTo(w * 0.65, h); ctx.stroke();
    // 漂浮的紫色光點
    bdMotes(ctx, w, h, time, '#d8b0ff', 16, 1.4, true);
    bdBubbles(ctx, w, h, time, 'rgba(220,200,255,0.4)', 5);
  }

  // ---- 7-7 鯊魚王最終戰專用：城堡內部的王座廳 ----
  // 鯊魚王站在畫面正中央，所以王座只露出比他寬的椅背、兩側鰭狀柱子、王冠與底下的台階；
  // 兩側是石柱與發光燈籠、看得到外面深海的拱窗、鯊魚王旗幟、金幣堆，天花板有拱肋，表現「在城堡裡」。
  function backdropThrone(ctx, w, h, time) {
    // 石牆
    bdFill(ctx, w, h, [[0, '#2a1d4e'], [0.55, '#3a2a62'], [1, '#22183e']]);
    ctx.strokeStyle = 'rgba(16,10,34,0.45)';
    ctx.lineWidth = 1;
    for (let r = 0; r < 9; r++) {
      const y = h * (0.08 + r * 0.085);
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      for (let c = 0; c < 14; c++) {
        const x = w * (c / 14 + (r % 2) * 0.036);
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + h * 0.085); ctx.stroke();
      }
    }
    // 王座後方的紫色光暈（鯊魚王的氣場，緩慢脈動）
    const pulse = 0.8 + 0.2 * Math.sin(time * 0.9);
    const aura = ctx.createRadialGradient(w * 0.5, h * 0.5, 0, w * 0.5, h * 0.5, w * 0.32);
    aura.addColorStop(0, `rgba(200,120,255,${0.4 * pulse})`); aura.addColorStop(1, 'rgba(200,120,255,0)');
    ctx.fillStyle = aura; ctx.fillRect(0, 0, w, h);

    // 拱窗：窗外是深海，有泡泡和游過的魚影
    for (const cx of [0.15, 0.85]) {
      const x0 = w * (cx - 0.05), x1 = w * (cx + 0.05), top = h * 0.2, bot = h * 0.62, r = (x1 - x0) / 2;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(x0, bot); ctx.lineTo(x0, top + r); ctx.arc(w * cx, top + r, r, Math.PI, TAU); ctx.lineTo(x1, bot); ctx.closePath();
      const sea = ctx.createLinearGradient(0, top, 0, bot);
      sea.addColorStop(0, '#2f7fc0'); sea.addColorStop(1, '#123e7a');
      ctx.fillStyle = sea; ctx.fill();
      ctx.clip();
      // 游過的魚影
      const fx = x0 - r + ((time * 0.05 + cx) % 1) * (x1 - x0 + 4 * r);
      const fy = top + (bot - top) * (0.45 + 0.1 * Math.sin(time + cx * 9));
      ctx.fillStyle = 'rgba(10,30,70,0.6)';
      ctx.beginPath(); ctx.ellipse(fx, fy, r * 0.5, r * 0.2, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.moveTo(fx - r * 0.45, fy); ctx.lineTo(fx - r * 0.75, fy - r * 0.2); ctx.lineTo(fx - r * 0.75, fy + r * 0.2); ctx.fill();
      ctx.strokeStyle = 'rgba(220,240,255,0.7)'; ctx.lineWidth = 1;
      for (let i = 0; i < 3; i++) {
        const k = (time * 0.12 + i * 0.33 + cx) % 1;
        ctx.beginPath(); ctx.arc(x0 + r * (0.5 + i * 0.5), bot - (bot - top) * k, 1.2 + i * 0.5, 0, TAU); ctx.stroke();
      }
      // 窗格
      ctx.strokeStyle = 'rgba(40,24,70,0.9)'; ctx.lineWidth = Math.max(1.5, w * 0.004);
      ctx.beginPath(); ctx.moveTo(w * cx, top); ctx.lineTo(w * cx, bot); ctx.moveTo(x0, top + r * 1.6); ctx.lineTo(x1, top + r * 1.6); ctx.stroke();
      ctx.restore();
      // 石框＋窗台
      ctx.strokeStyle = '#8a7ab0'; ctx.lineWidth = Math.max(2, w * 0.006);
      ctx.beginPath(); ctx.moveTo(x0, bot); ctx.lineTo(x0, top + r); ctx.arc(w * cx, top + r, r, Math.PI, TAU); ctx.lineTo(x1, bot); ctx.stroke();
      ctx.fillStyle = '#8a7ab0'; ctx.fillRect(x0 - w * 0.01, bot, x1 - x0 + w * 0.02, h * 0.025);
    }

    // 鯊魚王旗幟（王座兩旁，從天花板垂下）
    for (const cx of [0.255, 0.745]) {
      const bx = w * cx, top = h * 0.05, bw = w * 0.05, bh = h * 0.55;
      const wave = Math.sin(time * 1.1 + cx * 8) * w * 0.003;
      ctx.fillStyle = '#8a1c3c';
      ctx.beginPath();
      ctx.moveTo(bx - bw / 2, top); ctx.lineTo(bx + bw / 2, top);
      ctx.lineTo(bx + bw / 2 + wave, top + bh); ctx.lineTo(bx + wave, top + bh * 0.88); ctx.lineTo(bx - bw / 2 + wave, top + bh);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#e8bc48'; ctx.lineWidth = 1.5; ctx.stroke();
      // 白色鰭紋＋小王冠
      ctx.fillStyle = 'rgba(245,240,255,0.9)';
      ctx.beginPath();
      ctx.moveTo(bx - bw * 0.25 + wave / 2, top + bh * 0.6);
      ctx.quadraticCurveTo(bx + wave / 2, top + bh * 0.36, bx + bw * 0.22 + wave / 2, top + bh * 0.28);
      ctx.quadraticCurveTo(bx + bw * 0.1 + wave / 2, top + bh * 0.46, bx + bw * 0.25 + wave / 2, top + bh * 0.6);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e8bc48';
      ctx.beginPath();
      const cy = top + bh * 0.14, cw = bw * 0.5;
      ctx.moveTo(bx - cw / 2, cy + cw * 0.4); ctx.lineTo(bx - cw / 2, cy); ctx.lineTo(bx - cw / 4, cy + cw * 0.2); ctx.lineTo(bx, cy - cw * 0.1);
      ctx.lineTo(bx + cw / 4, cy + cw * 0.2); ctx.lineTo(bx + cw / 2, cy); ctx.lineTo(bx + cw / 2, cy + cw * 0.4); ctx.closePath(); ctx.fill();
      ctx.fillRect(bx - bw * 0.65, top - h * 0.012, bw * 1.3, h * 0.018);
    }

    // 王座：深紅絨布椅背＋金邊，頂端王冠；兩側鰭狀金柱
    const tx0 = w * 0.32, tx1 = w * 0.68, ttop = h * 0.26, tbot = h * 0.8;
    ctx.fillStyle = '#5a1430';
    ctx.beginPath();
    ctx.moveTo(tx0, tbot); ctx.lineTo(tx0, ttop + h * 0.08);
    ctx.quadraticCurveTo(w * 0.5, ttop - h * 0.1, tx1, ttop + h * 0.08);
    ctx.lineTo(tx1, tbot); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#e8bc48'; ctx.lineWidth = Math.max(2, w * 0.006); ctx.stroke();
    ctx.fillStyle = '#7a1c40';
    ctx.beginPath();
    ctx.moveTo(tx0 + w * 0.025, tbot); ctx.lineTo(tx0 + w * 0.025, ttop + h * 0.11);
    ctx.quadraticCurveTo(w * 0.5, ttop - h * 0.04, tx1 - w * 0.025, ttop + h * 0.11);
    ctx.lineTo(tx1 - w * 0.025, tbot); ctx.closePath(); ctx.fill();
    // 絨布上的鈕扣
    ctx.fillStyle = 'rgba(232,188,72,0.8)';
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
      ctx.beginPath(); ctx.arc(w * (0.36 + c * 0.093 + (r % 2) * 0.046), h * (0.36 + r * 0.13), 1.6, 0, TAU); ctx.fill();
    }
    // 王冠
    {
      const cx = w * 0.5, cy = ttop - h * 0.015, cw = w * 0.07, chh = h * 0.08;
      ctx.fillStyle = '#f0c24a';
      ctx.beginPath();
      ctx.moveTo(cx - cw / 2, cy + chh * 0.3); ctx.lineTo(cx - cw / 2, cy - chh * 0.5); ctx.lineTo(cx - cw / 4, cy - chh * 0.05);
      ctx.lineTo(cx, cy - chh * 0.7); ctx.lineTo(cx + cw / 4, cy - chh * 0.05); ctx.lineTo(cx + cw / 2, cy - chh * 0.5); ctx.lineTo(cx + cw / 2, cy + chh * 0.3);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#9a6a10'; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.fillStyle = '#ff4d7a';
      ctx.beginPath(); ctx.arc(cx, cy + chh * 0.05, Math.max(1.8, w * 0.005), 0, TAU); ctx.fill();
      ctx.globalAlpha = 0.5 + 0.5 * Math.sin(time * 2.6);
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(cx - cw * 0.3, cy - chh * 0.3, 1.4, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1;
    }
    // 兩側的鰭狀金柱（扶手柱）
    for (const [x, dir] of [[tx0, -1], [tx1, 1]]) {
      const pw = w * 0.022;
      const pg = ctx.createLinearGradient(x - pw, 0, x + pw, 0);
      pg.addColorStop(0, '#9a6a10'); pg.addColorStop(0.5, '#f0c24a'); pg.addColorStop(1, '#9a6a10');
      ctx.fillStyle = pg;
      ctx.fillRect(x - pw / 2, h * 0.3, pw, tbot - h * 0.3);
      // 頂端往外彎的鯊魚鰭
      ctx.beginPath();
      ctx.moveTo(x - pw * 0.7, h * 0.31);
      ctx.quadraticCurveTo(x + dir * pw * 0.2, h * 0.22, x + dir * pw * 1.6, h * 0.12);
      ctx.quadraticCurveTo(x + dir * pw * 0.9, h * 0.24, x + pw * 0.7, h * 0.31);
      ctx.closePath(); ctx.fill();
      // 扶手
      ctx.fillStyle = '#e8bc48';
      ctx.fillRect(Math.min(x, x + dir * w * 0.035), h * 0.6, w * 0.035, h * 0.035);
    }

    // 石柱（左右前景）＋柱上的發光燈籠
    for (const cx of [0.035, 0.965]) {
      const pw = w * 0.05, x = w * cx - pw / 2;
      const pg = ctx.createLinearGradient(x, 0, x + pw, 0);
      pg.addColorStop(0, '#3a2c5e'); pg.addColorStop(0.45, '#6a5a94'); pg.addColorStop(1, '#2c2048');
      ctx.fillStyle = pg;
      ctx.fillRect(x, 0, pw, h);
      ctx.fillStyle = '#7a6aa4';
      ctx.fillRect(x - pw * 0.15, h * 0.06, pw * 1.3, h * 0.035);
      ctx.fillRect(x - pw * 0.15, h * 0.82, pw * 1.3, h * 0.04);
      ctx.fillStyle = 'rgba(20,12,40,0.35)';
      for (let k = 1; k < 4; k++) ctx.fillRect(x + pw * k / 4 - 0.5, h * 0.1, 1, h * 0.72);
      // 燈籠（金色光，微微閃動）
      const lx = w * cx + (cx < 0.5 ? 1 : -1) * w * 0.035, ly = h * 0.42;
      const flick = 0.85 + 0.15 * Math.sin(time * 7 + cx * 30) * Math.sin(time * 3.1);
      const lg = ctx.createRadialGradient(lx, ly, 0, lx, ly, w * 0.07);
      lg.addColorStop(0, `rgba(255,210,120,${0.5 * flick})`); lg.addColorStop(1, 'rgba(255,210,120,0)');
      ctx.fillStyle = lg;
      ctx.beginPath(); ctx.arc(lx, ly, w * 0.07, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#4a3a20'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(w * cx, ly - h * 0.06); ctx.lineTo(lx, ly - h * 0.06); ctx.lineTo(lx, ly - h * 0.035); ctx.stroke();
      ctx.fillStyle = `rgba(255,${190 + 40 * flick | 0},110,0.95)`;
      ctx.beginPath(); ctx.ellipse(lx, ly, w * 0.011, h * 0.04, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#c89a30';
      ctx.fillRect(lx - w * 0.012, ly - h * 0.045, w * 0.024, h * 0.012);
      ctx.fillRect(lx - w * 0.012, ly + h * 0.035, w * 0.024, h * 0.012);
    }

    // 天花板拱肋（表現在室內）
    ctx.fillStyle = '#1a1236';
    ctx.fillRect(0, 0, w, h * 0.05);
    ctx.strokeStyle = 'rgba(120,100,170,0.55)';
    ctx.lineWidth = Math.max(1.5, w * 0.004);
    for (let i = 0; i < 6; i++) {
      const x0 = w * (i / 6), x1 = w * ((i + 1) / 6);
      ctx.beginPath();
      ctx.moveTo(x0, h * 0.05);
      ctx.quadraticCurveTo((x0 + x1) / 2, h * 0.15, x1, h * 0.05);
      ctx.stroke();
    }

    // 地板：石磚
    const fy = h * GROUND.throne[0];
    const fg = ctx.createLinearGradient(0, fy, 0, h);
    fg.addColorStop(0, '#4c4072'); fg.addColorStop(1, '#251d40');
    ctx.fillStyle = fg;
    ctx.fillRect(0, fy, w, h - fy);
    ctx.strokeStyle = 'rgba(16,10,34,0.5)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, h * 0.91); ctx.lineTo(w, h * 0.91); ctx.stroke();
    for (let i = 0; i <= 12; i++) {
      ctx.beginPath(); ctx.moveTo(w * i / 12, fy); ctx.lineTo(w * (i / 12 + (i / 12 - 0.5) * 0.08), h); ctx.stroke();
    }
    // 王座台階（三層，越下面越寬）＋金邊
    for (let s = 0; s < 3; s++) {
      const sw = w * (0.42 + s * 0.08), sy = h * (0.78 + s * 0.06), sh = h * 0.06;
      ctx.fillStyle = s % 2 ? '#5e5088' : '#6a5c96';
      ctx.fillRect(w * 0.5 - sw / 2, sy, sw, sh);
      ctx.fillStyle = '#c89a30';
      ctx.fillRect(w * 0.5 - sw / 2, sy, sw, Math.max(1, h * 0.008));
    }
    // 紅毯從王座往前延伸
    ctx.fillStyle = '#9a1e3a';
    ctx.beginPath();
    ctx.moveTo(w * 0.44, h * 0.78); ctx.lineTo(w * 0.56, h * 0.78); ctx.lineTo(w * 0.6, h); ctx.lineTo(w * 0.4, h);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#e8bc48'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(w * 0.445, h * 0.78); ctx.lineTo(w * 0.405, h); ctx.moveTo(w * 0.555, h * 0.78); ctx.lineTo(w * 0.595, h); ctx.stroke();
    // 台階兩旁的金幣堆（閃光）
    for (const cx of [0.22, 0.78]) {
      const bx = w * cx, by = h * 0.9;
      ctx.fillStyle = '#c8901c';
      ctx.beginPath(); ctx.ellipse(bx, by, w * 0.05, h * 0.06, 0, Math.PI, TAU); ctx.fill();
      ctx.fillStyle = '#f0c24a';
      for (let k = 0; k < 7; k++) {
        ctx.beginPath();
        ctx.ellipse(bx + w * (((k * 37) % 9) / 9 - 0.5) * 0.08, by - h * (0.01 + ((k * 13) % 5) * 0.01), w * 0.009, h * 0.012, 0, 0, TAU);
        ctx.fill();
      }
      ctx.fillStyle = '#fff6c0';
      ctx.globalAlpha = Math.max(0, Math.sin(time * 2.2 + cx * 11));
      ctx.beginPath(); ctx.arc(bx - w * 0.015, by - h * 0.045, 1.8, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1;
    }
    bdMotes(ctx, w, h, time, '#e0c0ff', 10, 1.2, true);
  }

  // ---- 第 1 章：珊瑚礁海域（原本的背景） ----
  function backdropReef(ctx, w, h, time = 0) {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#2bb6d8');
    g.addColorStop(0.6, '#1680b0');
    g.addColorStop(1, '#0d5a8c');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    bdFarPass(ctx, w, h); // 第一百一十一節：底色之後、其他背景之前

    // 光束
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 4; i++) {
      const x = w * (0.12 + i * 0.27) + Math.sin(time * 0.4 + i * 1.7) * w * 0.04;
      const lg = ctx.createLinearGradient(0, 0, 0, h * 0.85);
      lg.addColorStop(0, 'rgba(255,255,255,0.16)');
      lg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.moveTo(x - w * 0.03, 0);
      ctx.lineTo(x + w * 0.05, 0);
      ctx.lineTo(x + w * 0.0, h * 0.85);
      ctx.lineTo(x - w * 0.12, h * 0.85);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // 遠方岩礁剪影
    ctx.fillStyle = 'rgba(10,60,100,0.55)';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.78);
    ctx.quadraticCurveTo(w * 0.08, h * 0.5, w * 0.18, h * 0.62);
    ctx.quadraticCurveTo(w * 0.24, h * 0.42, w * 0.32, h * 0.66);
    ctx.lineTo(w * 0.68, h * 0.7);
    ctx.quadraticCurveTo(w * 0.78, h * 0.4, w * 0.86, h * 0.58);
    ctx.quadraticCurveTo(w * 0.94, h * 0.48, w, h * 0.64);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    // 海草（左右兩側）
    ctx.lineCap = 'round';
    for (const [x, hh, col, ph] of [[0.05, 0.5, '#1f9a6a', 0], [0.09, 0.36, '#27b27a', 1], [0.93, 0.46, '#1f9a6a', 2], [0.965, 0.32, '#27b27a', 3]]) {
      ctx.strokeStyle = col;
      ctx.lineWidth = Math.max(3, w * 0.014);
      ctx.beginPath();
      const bx = w * x, by = h * 0.92;
      ctx.moveTo(bx, by);
      for (let k = 1; k <= 6; k++) {
        const yy = by - (k / 6) * h * hh;
        ctx.lineTo(bx + Math.sin(time * 1.5 + k * 0.8 + ph) * w * 0.012 * k / 3, yy);
      }
      ctx.stroke();
    }

    // 沙地
    const sg = ctx.createLinearGradient(0, h * 0.8, 0, h);
    sg.addColorStop(0, '#e2c88c');
    sg.addColorStop(1, '#b8965a');
    ctx.fillStyle = sg;
    ctx.beginPath();
    const R = GROUND_REEF;
    ctx.moveTo(0, h * R[0]);
    ctx.quadraticCurveTo(w * 0.25, h * R[1], w * 0.5, h * R[2]);
    ctx.quadraticCurveTo(w * 0.75, h * R[3], w, h * R[4]);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();
    // 沙地上的小石頭
    ctx.fillStyle = '#c9a86e';
    for (const [x, y, r] of [[0.2, 0.93, 0.01], [0.24, 0.95, 0.007], [0.62, 0.94, 0.009], [0.8, 0.96, 0.008]]) {
      ctx.beginPath();
      ctx.arc(w * x, h * y, w * r, 0, TAU);
      ctx.fill();
    }

    // 飄上來的泡泡
    bdBubbles(ctx, w, h, time);
  }
  const BACKDROPS = { 1: backdropReef, 2: backdropKelp, 3: backdropWreck, 4: backdropDeepJelly, 5: backdropIce, 6: backdropFortress, 7: backdropCastle, throne: backdropThrone };

  // ---- 怪物區特效：傷害數字、金幣、命中衝擊 ----
  const mfx = [];
  const DMG_STYLE = {
    normal:    { fill: '#ffffff', stroke: '#0b2547', scale: 1.0 },
    aoe:       { fill: '#ffe066', stroke: '#6b4a00', scale: 0.8 },
    pierce:    { fill: '#ff7a4a', stroke: '#ffffff', scale: 1.1, italic: true },
    miss:      { fill: '#bfe9ff', stroke: '#0b2547', scale: 0.9, italic: true },
    heal:      { fill: '#7dffa8', stroke: '#0b4a2a', scale: 0.95 },
    playerHit: { fill: '#ff4d5e', stroke: '#ffffff', scale: 1.25 },
    weaken:    { fill: '#c4b2ff', stroke: '#2a1a6b', scale: 0.8 },
    defUp:     { fill: '#ffe066', stroke: '#5a3a00', scale: 0.8 },
    lure:      { fill: '#8fd8ff', stroke: '#0a2f66', scale: 0.85 }, // 藍色水母吸引海星攻擊
  };
  // 爆擊：數字放大、改成橘紅色，上方加「爆擊！」小字（使用者指定的爆擊系統）
  const CRIT_STYLE = { fill: '#ffb020', stroke: '#7a1a00', scale: 1.5 };

  // 數值最多顯示到小數一位（1.5 → "1.5"，2.0 → "2"），避免 0.30000000004 這種尾數
  const fmtNum = (v) => String(Math.round((+v || 0) * 10) / 10);

  function spawnDamageNumber(cx, cy, amount, kind = 'normal', opts = {}) {
    const crit = !!(opts && opts.crit);
    const base = DMG_STYLE[kind] || DMG_STYLE.normal;
    const style = crit ? { ...CRIT_STYLE, scale: CRIT_STYLE.scale * (kind === 'aoe' ? 0.75 : 1), italic: base.italic } : base;
    amount = fmtNum(amount);
    let text = amount;
    if (kind === 'miss') text = 'MISS';
    else if (kind === 'heal') text = '+' + amount;
    else if (kind === 'playerHit') text = '-' + amount;
    else if (kind === 'weaken') text = '防禦 −' + amount;
    else if (kind === 'defUp') text = '防禦 +' + amount;
    else if (kind === 'lure') text = '吸引！';
    const jit = kind === 'aoe' ? 1 : 0.5;
    mfx.push({
      type: 'num', text, style, kind, crit, t: 0, life: kind === 'playerHit' || crit ? 1.0 : 0.85,
      x: cx + (Math.random() - 0.5) * 30 * jit, y: cy + (Math.random() - 0.5) * 16 * jit,
      vx: kind === 'miss' ? 30 : (Math.random() - 0.5) * 20,
    });
    if (kind === 'normal' || kind === 'aoe' || kind === 'pierce' || kind === 'weaken') {
      const color = kind === 'pierce' ? '#ff9a6a' : kind === 'weaken' ? '#9f8cff' : '#ffffff';
      mfx.push({ type: 'hit', x: cx, y: cy, t: 0, life: 0.25, color, big: kind === 'normal' || kind === 'pierce' });
    }
    if (crit) mfx.push({ type: 'hit', x: cx, y: cy, t: 0, life: 0.35, color: '#ffb020', big: true }); // 爆擊：多一圈橘色命中閃光
  }

  // onArrive（選用）：每枚金幣飛到金幣欄時呼叫一次（第一百一十七節：受傷掉落金幣在這時入帳）
  function spawnCoinDrop(cx, cy, count = 1, onArrive) {
    for (let i = 0; i < count; i++) {
      mfx.push({
        type: 'coin', x: cx, y: cy, t: 0, life: 1.3, floorY: null,
        vx: (Math.random() - 0.5) * 140, vy: -(140 + Math.random() * 110),
        spin: Math.random() * TAU, flown: false, onArrive: typeof onArrive === 'function' ? onArrive : null,
      });
    }
  }

  function drawCoin(ctx, x, y, r, spin) {
    const sx = Math.max(0.15, Math.abs(Math.cos(spin)));
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sx, 1);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
    g.addColorStop(0, '#fff6b0');
    g.addColorStop(0.6, '#ffc928');
    g.addColorStop(1, '#c98400');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = Math.max(1, r * 0.18);
    ctx.strokeStyle = '#8a5a00';
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = Math.max(1, r * 0.12);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.55, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  function updateAndDrawMonsterEffects(ctx, dt) {
    const H = ctx.canvas.clientHeight || ctx.canvas.height;
    const fsBase = Math.max(14, H * 0.12);
    for (let i = mfx.length - 1; i >= 0; i--) {
      const f = mfx[i];
      f.t += dt;
      if (f.t >= f.life) {
        // 金幣落地後飛到上方金幣欄
        if (f.type === 'coin' && !f.flown) flyCoinToCounter(ctx.canvas, f.x, f.y, f.onArrive);
        mfx.splice(i, 1);
        continue;
      }
      const k = f.t / f.life;
      ctx.save();
      if (f.type === 'num') {
        const pop = k < 0.15 ? 0.6 + (k / 0.15) * 0.6 : 1.2 - Math.min(0.2, (k - 0.15) * 0.6);
        const fs = fsBase * f.style.scale * pop;
        const yy = f.y - (1 - Math.pow(1 - k, 2)) * H * 0.18;
        const xx = f.x + f.vx * f.t + (f.kind === 'playerHit' ? Math.sin(f.t * 50) * 3 * (1 - k) : 0);
        ctx.globalAlpha = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
        ctx.font = `${f.style.italic ? 'italic ' : ''}900 ${fs}px "Segoe UI", "Microsoft JhengHei", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.lineWidth = fs * 0.2;
        ctx.strokeStyle = f.style.stroke;
        ctx.strokeText(f.text, xx, yy);
        ctx.fillStyle = f.style.fill;
        ctx.fillText(f.text, xx, yy);
        if (f.crit) { // 數字上方的「爆擊！」小字
          const ls = fs * 0.45;
          ctx.font = `900 ${ls}px "Segoe UI", "Microsoft JhengHei", sans-serif`;
          ctx.lineWidth = ls * 0.25;
          ctx.strokeStyle = '#7a1a00';
          ctx.strokeText('爆擊！', xx, yy - fs * 0.72);
          ctx.fillStyle = '#fff3c0';
          ctx.fillText('爆擊！', xx, yy - fs * 0.72);
        }
        if (f.kind === 'weaken') {
          // 文字左邊一面裂成兩半、往兩側分開的盾牌
          const tw = ctx.measureText(f.text).width;
          const s = fs * 0.8, gap = fs * 0.1 * Math.min(1, k * 4);
          const ix = xx - tw / 2 - s * 0.7, iy = yy;
          for (const side of [-1, 1]) {
            ctx.save();
            ctx.translate(ix + side * gap, iy + Math.max(0, k - 0.3) * fs * 0.6);
            ctx.rotate(side * 0.15 * Math.min(1, k * 3));
            ctx.beginPath();
            ctx.rect(side < 0 ? -s : 0, -s, s, s * 2);
            ctx.clip();
            shieldPath(ctx, s);
            ctx.fillStyle = '#8d7ae8';
            ctx.fill();
            ctx.lineWidth = Math.max(1.5, fs * 0.08);
            ctx.strokeStyle = '#2a1a6b';
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(0, -s * 0.55); ctx.lineTo(s * 0.08, -s * 0.2); ctx.lineTo(-s * 0.06, s * 0.1); ctx.lineTo(0, s * 0.58);
            ctx.stroke();
            ctx.restore();
          }
        }
        if (f.kind === 'pierce') {
          // 斜劃一道爪痕，表示無視防禦
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = fs * 0.08;
          ctx.beginPath();
          ctx.moveTo(xx - fs * 1.1, yy + fs * 0.35);
          ctx.lineTo(xx - fs * 0.6, yy - fs * 0.45);
          ctx.stroke();
        }
      } else if (f.type === 'hit') {
        const r = (f.big ? 26 : 18) * (0.5 + k);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 1 - k;
        ctx.fillStyle = f.color;
        ctx.beginPath();
        starPath(ctx, f.x, f.y, r, r * 0.25, 4, k * 1.5);
        ctx.fill();
        ctx.strokeStyle = f.color;
        ctx.lineWidth = 3 * (1 - k);
        ctx.beginPath();
        ctx.arc(f.x, f.y, r * 0.9, 0, TAU);
        ctx.stroke();
      } else if (f.type === 'coin') {
        if (f.floorY == null) f.floorY = Math.min(H * 0.92, f.y + H * 0.3);
        f.vy += 600 * dt;
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        if (f.y > f.floorY) { f.y = f.floorY; f.vy *= -0.45; f.vx *= 0.7; }
        f.spin += dt * 10;
        ctx.globalAlpha = k < 0.85 ? 1 : 1 - (k - 0.85) / 0.15;
        drawCoin(ctx, f.x, f.y, Math.max(6, H * 0.04), f.spin);
      }
      ctx.restore();
    }
  }

  // ---- 整頁特效層：光點從棋盤飛向怪物或玩家血條 ----
  let layer = null, lctx = null, rafId = 0, lastTs = 0;
  const orbs = [];
  const ORB_COLOR = { attack: '#ffd23d', defense: '#6cf0a0', evade: '#d2a8ff', heal: '#7dffb0', coin: '#ffc928', weaken: '#7fb8ff' };
  // 光點飛行秒數（DESIGN.md 第四十五節）：
  //   生物光點（攻擊＝小丑魚／海星／螃蟹、防禦＝海龜、迴避＝章魚、削弱＝水母）同一波同時出發、不隨機延遲，
  //   飛行秒數 = ORB_FLY.base + 距離 × ORB_FLY.perPx【暫定；原本固定 0.75 秒＋隨機延遲 0～0.15 秒】→ 近的先到、遠的後到，依抵達順序命中。
  //   其他用途（敵方治療、金幣）維持原本 0.45 秒＋隨機延遲。
  const ORB_LIFE_BASE = 0.45;
  const ORB_FLY = { base: 0.5, perPx: 1 / 1200 };
  // 第一百零七節：攻擊／防禦／迴避光點的飛行放慢倍率（飛行秒數 × 倍率）【暫定，初始測試值】。
  //   軌跡、數量、顏色、大小、緩動曲線都不變；效果仍在光點落地那一刻才生效（製作人確認：跟著落地時間一起延後）。
  //   拖尾保留時間也乘同一倍率，讓拖尾在畫面上的長度與原本相同。削弱（水母）、敵方治療、金幣不受影響。
  const ORB_SLOW = { attack: 1.3, defense: 1.3, evade: 1.3 };
  const CREATURE_ORB = new Set(['attack', 'defense', 'evade', 'weaken']);
  // 命中粒子（spark／drop）同時最多幾顆：超過時新的命中只畫閃光與衝擊波
  const HIT_PARTICLE_CAP = 120;
  let hitBurstTs = 0, hitBurst = 0; // 0.1 秒內連續命中的次數：很多光點同時命中時，每顆的粒子減半
  // '#rrggbb' → 'rgba(r,g,b,a)'（拖尾、光暈的漸層用）
  function hexA(hex, a) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
    if (!m) return `rgba(255,255,255,${a})`;
    const v = parseInt(m[1], 16);
    return `rgba(${(v >> 16) & 255},${(v >> 8) & 255},${v & 255},${a})`;
  }
  function kickLayer() {
    if (!rafId) { lastTs = performance.now(); rafId = requestAnimationFrame(tickLayer); }
  }

  function ensureLayer() {
    if (layer) return;
    layer = document.createElement('canvas');
    layer.id = 'fxLayer';
    layer.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;pointer-events:none;z-index:50';
    document.body.appendChild(layer);
    lctx = layer.getContext('2d');
    const fit = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1); // 效能：全螢幕特效層最多 2 倍解析度（3 倍手機的畫素少一半多）
      layer.width = Math.round(innerWidth * dpr);
      layer.height = Math.round(innerHeight * dpr);
      lctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    fit();
    addEventListener('resize', fit);
  }

  // 光點依「經過的時間」飛行；抵達時呼叫 onArrive() 一次並畫命中特效。回傳預計飛行秒數。
  function spawnOrb(fromX, fromY, toX, toY, color, kind = 'attack', onArrive) {
    ensureLayer();
    const dx = toX - fromX, dy = toY - fromY;
    const len = Math.hypot(dx, dy) || 1;
    const bend = (Math.random() < 0.5 ? -1 : 1) * len * (0.15 + Math.random() * 0.2);
    const creature = CREATURE_ORB.has(kind);
    const delay = creature ? 0 : Math.random() * 0.15; // 生物光點：同一波同時出發
    const slow = ORB_SLOW[kind] || 1; // 第一百零七節
    const life = creature ? (ORB_FLY.base + len * ORB_FLY.perPx) * slow : ORB_LIFE_BASE;
    orbs.push({ slow,
      x0: fromX, y0: fromY, x1: toX, y1: toY,
      cx: (fromX + toX) / 2 - dy / len * bend, cy: (fromY + toY) / 2 + dx / len * bend,
      start: performance.now() + delay * 1000, t: -delay, life,
      color: color || ORB_COLOR[kind] || '#ffffff', kind, trail: [],
      onArrive: typeof onArrive === 'function' ? onArrive : null, arrived: false,
    });
    if (!rafId) { lastTs = performance.now(); rafId = requestAnimationFrame(tickLayer); }
    return delay + life;
  }

  // 光點抵達：只呼叫一次 onArrive，並（可選）畫命中特效
  function arriveOrb(o, withFx) {
    if (o.arrived) return;
    o.arrived = true;
    const cb = o.onArrive;
    o.onArrive = null;
    if (withFx && o.kind !== 'coin' && o.kind !== 'weaken' && o.trail.length > 1) {
      // 命中後拖尾不瞬間消失：留下來由尾端往前收、約 0.15 秒淡出
      layerFx.push({ type: 'trailFade', pts: o.trail.map((p) => [p[0], p[1]]), color: o.color, t: 0, life: 0.15 });
    }
    if (withFx) orbHitFx(o);
    if (cb) { try { cb(); } catch (e) { console.error(e); } }
  }

  // 立刻讓所有未抵達的光點抵達（畫面切換、特效清除時用）
  function flushOrbs() {
    for (const o of orbs) arriveOrb(o, false);
    orbs.length = 0;
    for (const f of layerFx) if (f.type === 'brother') arriveCameo(f, false); // 兄弟還沒衝到：能力立刻生效
    for (const s of strikes) s.onImpact = null; // 離開關卡：海豚大合體不再結算（game.js 另有 battleToken 保護）
    strikes.length = 0;
    for (let i = layerFx.length - 1; i >= 0; i--) if (layerFx[i].type === 'deathFall') layerFx.splice(i, 1); // 離開戰鬥畫面：還在漂的怪物直接移除
    const app = document.querySelector('.app');
    if (app) app.style.transform = '';
    if (lctx) lctx.clearRect(0, 0, innerWidth, innerHeight);
  }

  // 命中特效：攻擊打到怪物 → 星形爆閃與水花；水母 → 盾牌閃一下；增益 → 目標圖示彈一下並發光
  function orbHitFx(o) {
    const { x1: x, y1: y, kind, color } = o;
    if (kind === 'attack') {
      // 攻擊命中（第四十五節）：白色閃光 0.1 秒 → 同色衝擊波擴散 → 星形爆閃 → 向外濺開的粒子
      layerFx.push({ type: 'hitFlash', x, y, t: 0, life: 0.1, color, r: 30 });
      layerFx.push({ type: 'shockwave', x, y, t: 0, life: 0.25, color, r: 45, w: 4 });
      layerFx.push({ type: 'hitStar', x, y, t: 0, life: 0.22 * FX_SLOW, color });
      spawnSparks(x, y, color, 8, 1);
    } else if (kind === 'weaken') {
      layerFx.push({ type: 'shieldFlash', x, y, t: 0, life: 0.4 * FX_SLOW });
    } else {
      layerFx.push({ type: 'hitRing', x, y, t: 0, life: 0.3 * FX_SLOW, color });
    }
    popTarget(x, y, kind);
  }

  // 命中粒子：以命中點為中心向外濺開、快速淡出；受同時粒子上限與連續命中減量限制
  function spawnSparks(x, y, color, n, power) {
    const now = performance.now();
    hitBurst = now - hitBurstTs < 100 ? hitBurst + 1 : 1;
    hitBurstTs = now;
    if (hitBurst > 3) n = Math.ceil(n / 2);
    let live = 0;
    for (const f of layerFx) if (f.type === 'spark' || f.type === 'drop') live++;
    n = Math.max(0, Math.min(n, HIT_PARTICLE_CAP - live));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + (Math.random() - 0.5) * 0.7, sp = (170 + Math.random() * 140) * power;
      layerFx.push({ type: 'spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: 0, life: 0.25 + Math.random() * 0.15,
        r: (1.6 + Math.random() * 1.6) * (0.7 + 0.3 * power), color: i % 2 ? '#ffffff' : color });
    }
  }
  // 海星第 2～5 段的小型命中脈衝（只是特效，傷害由 game.js 照原本規則結算）
  function spawnHitPulse(x, y, color) {
    ensureLayer();
    layerFx.push({ type: 'hitFlash', x, y, t: 0, life: 0.08, color, r: 18 });
    layerFx.push({ type: 'shockwave', x, y, t: 0, life: 0.18, color, r: 26, w: 3 });
    spawnSparks(x, y, color || '#ffd23d', 3, 0.7);
    kickLayer();
  }
  // 拖尾外形：沿著軌跡左右展開成「頭寬尾尖」的帶狀多邊形（pts 由尾到頭）
  function trailPoly(ctx, pts, maxW) {
    const n = pts.length, L = [], Rr = [];
    for (let j = 0; j < n; j++) {
      const a = pts[Math.max(0, j - 1)], b = pts[Math.min(n - 1, j + 1)];
      let dx = b[0] - a[0], dy = b[1] - a[1];
      const d = Math.hypot(dx, dy) || 1;
      dx /= d; dy /= d;
      const w = maxW * 0.5 * Math.pow(j / (n - 1), 0.85);
      L.push([pts[j][0] - dy * w, pts[j][1] + dx * w]);
      Rr.push([pts[j][0] + dy * w, pts[j][1] - dx * w]);
    }
    ctx.beginPath();
    ctx.moveTo(L[0][0], L[0][1]);
    for (let j = 1; j < n; j++) ctx.lineTo(L[j][0], L[j][1]);
    for (let j = n - 1; j >= 0; j--) ctx.lineTo(Rr[j][0], Rr[j][1]);
    ctx.closePath();
  }
  // 拖尾：外層淡光暈 + 同色主體 + 白色細芯，透明度由尾（0）到頭漸層；fade = 整體淡出倍率
  function drawOrbTrail(ctx, pts, color, fade) {
    const n = pts.length;
    if (n < 2) return;
    const t0 = pts[0], h = pts[n - 1];
    if (Math.hypot(h[0] - t0[0], h[1] - t0[1]) < 1) return;
    const grad = (c, a) => {
      const g = ctx.createLinearGradient(t0[0], t0[1], h[0], h[1]);
      g.addColorStop(0, hexA(c, 0));
      g.addColorStop(0.6, hexA(c, a * 0.45));
      g.addColorStop(1, hexA(c, a));
      return g;
    };
    ctx.fillStyle = grad(color, 0.3 * fade); trailPoly(ctx, pts, 24); ctx.fill();
    ctx.fillStyle = grad(color, 0.85 * fade); trailPoly(ctx, pts, 10); ctx.fill();
    ctx.fillStyle = grad('#ffffff', 0.9 * fade); trailPoly(ctx, pts, 3.5); ctx.fill();
  }

  // 找到光點目標位置上的介面元素（防禦、迴避圖示、血條、金幣欄），讓它彈一下
  function popTarget(x, y, kind) {
    if (kind === 'attack' || kind === 'weaken') return;
    const el = document.elementFromPoint(x, y);
    const box = el && el.closest('.buff, .hpbar, .stat');
    if (!box) return;
    box.classList.remove('orb-pop', 'orb-pop-defense', 'orb-pop-evade', 'orb-pop-heal', 'orb-pop-coin');
    void box.offsetWidth;  // 重新觸發 CSS 動畫
    box.classList.add('orb-pop', 'orb-pop-' + kind);
    clearTimeout(box._orbPopTimer);
    box._orbPopTimer = setTimeout(() => box.classList.remove('orb-pop', 'orb-pop-' + kind), 500);
  }

  // 畫面切換（screen-menu ↔ screen-game）或分頁被隱藏時，未抵達的光點立刻生效
  let lastScreen = null;
  function watchScreen() {
    const cur = document.body.classList.contains('screen-menu') ? 'menu' : 'game';
    if (lastScreen && cur !== lastScreen) flushOrbs();
    lastScreen = cur;
  }
  if (document.body) {
    new MutationObserver(watchScreen).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    watchScreen();
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) flushOrbs(); });

  function flyCoinToCounter(canvas, x, y, onArrive) {
    const target = document.getElementById('coins');
    if (!target) { if (onArrive) onArrive(); return; }
    const a = canvas.getBoundingClientRect(), b = target.getBoundingClientRect();
    spawnOrb(a.left + x, a.top + y, b.left + b.width * 0.2, b.top + b.height / 2, ORB_COLOR.coin, 'coin', onArrive);
  }

  // 水母光點：發光的小傘頭 + 三條飄動的觸手尾巴
  function drawJellyOrb(o, x, y) {
    // 從頭往回沿著軌跡取 9 個點，觸手長度固定約 26px，不受速度影響
    const tr = o.trail;
    const pts = [[x, y]];
    let need = 26, step = need / 8, acc = 0, idx = tr.length - 1;
    let [cx, cy] = [x, y];
    while (pts.length < 9 && idx > 0) {
      const [px, py] = tr[idx - 1];
      const seg = Math.hypot(cx - px, cy - py);
      if (acc + seg >= step) {
        const u = (step - acc) / seg;
        cx += (px - cx) * u; cy += (py - cy) * u;
        pts.push([cx, cy]);
        acc = 0;
      } else {
        acc += seg; cx = px; cy = py; idx--;
      }
    }
    const [bx, by] = pts.length > 1 ? pts[1] : [o.x0, o.y0];
    const ang = Math.atan2(y - by, x - bx);
    const nx = -Math.sin(ang), ny = Math.cos(ang);
    lctx.save();
    lctx.globalCompositeOperation = 'lighter';
    lctx.lineCap = 'round';
    for (let n = -1; n <= 1; n++) {
      lctx.beginPath();
      pts.forEach(([tx, ty], k) => {
        const off = n * 3.5 + Math.sin(k * 1.2 + o.t * 25 + n * 2) * (0.8 + k * 0.4);
        const ax = tx + nx * off, ay = ty + ny * off;
        k ? lctx.lineTo(ax, ay) : lctx.moveTo(ax, ay);
      });
      lctx.strokeStyle = 'rgba(160,215,255,0.75)';
      lctx.lineWidth = 2;
      lctx.stroke();
    }
    const g = lctx.createRadialGradient(x, y, 0, x, y, 14);
    g.addColorStop(0, 'rgba(220,240,255,0.95)');
    g.addColorStop(0.45, 'rgba(110,170,255,0.6)');
    g.addColorStop(1, 'rgba(110,170,255,0)');
    lctx.fillStyle = g;
    lctx.beginPath();
    lctx.arc(x, y, 14, 0, TAU);
    lctx.fill();
    lctx.restore();
    // 傘頭（朝向前進方向的半圓）
    lctx.save();
    lctx.translate(x, y);
    lctx.rotate(ang + Math.PI / 2);
    lctx.beginPath();
    lctx.arc(0, 0, 6.5, Math.PI, TAU);
    lctx.quadraticCurveTo(3, 2.5, 0, 0.5);
    lctx.quadraticCurveTo(-3, 2.5, -6.5, 0);
    lctx.fillStyle = '#9fd0ff';
    lctx.fill();
    lctx.lineWidth = 1.5;
    lctx.strokeStyle = '#2565c4';
    lctx.stroke();
    lctx.fillStyle = 'rgba(255,255,255,0.8)';
    lctx.beginPath();
    lctx.arc(-2, -3, 1.5, 0, TAU);
    lctx.fill();
    lctx.restore();
  }

  // ---- 升級成功特效：金色光環 + 星星碎片 + 往上飄的泡泡 + 「LEVEL UP!」----
  const layerFx = [];
  // label：中間的字（預設「LEVEL UP!」；圖鑑解鎖用「+金幣」，第五十九節）
  function spawnUpgradeEffect(x, y, label) {
    ensureLayer();
    layerFx.push({ type: 'ring', x, y, t: 0, life: 0.6 });
    layerFx.push({ type: 'ring', x, y, t: -0.12, life: 0.6 });
    layerFx.push({ type: 'text', x, y: y - 10, t: 0, life: 1.0, label: label || 'LEVEL UP!' });
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * TAU, sp = 120 + Math.random() * 160;
      layerFx.push({ type: 'star', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, t: 0,
        life: 0.6 + Math.random() * 0.3, r: 4 + Math.random() * 4, rot: Math.random() * TAU,
        color: ['#fff3a0', '#ffd23d', '#ffffff', '#7fe8ff'][i % 4] });
    }
    for (let i = 0; i < 10; i++) {
      layerFx.push({ type: 'bubble', x: x + (Math.random() - 0.5) * 80, y: y + 10 + Math.random() * 20,
        vy: -(50 + Math.random() * 70), t: -Math.random() * 0.2, life: 0.9 + Math.random() * 0.4,
        r: 3 + Math.random() * 5, wob: Math.random() * TAU });
    }
    if (!rafId) { lastTs = performance.now(); rafId = requestAnimationFrame(tickLayer); }
  }

  // ---- 兄弟能力特效：救出的兄弟從四連道具的位置跳出來，喊出能力名稱，再衝向目標（企畫書 7.6）----
  // (x, y) = 四連道具所在格（頁面座標）；(tx, ty) = 能力的目標（防禦數值或怪物）
  // opts = { slim: 火箭體型, label: 顯示文字, color: 光環顏色, delay: 延遲秒數（兩兄弟同時觸發時錯開），
  //         kind: 'attack'／'defense'（抵達時的命中回饋，和光點相同），onArrive: 抵達目標時呼叫一次（能力數值在這時套用），
  //         arc: 衝刺路徑的彎曲程度（0 = 直線；0.55 = 控制點偏移路徑長度的 55%），arcSide: 往哪一側彎（-1 左、1 右），
  //         board: { x, y, cell, rows, cols } 棋盤在頁面上的位置（有給才做路徑判定），onCell(r, c): 衝刺時第一次經過某格時呼叫一次（DESIGN.md 第四十七節） }
  // 回傳預計抵達的秒數（game.js 用來設定保險計時）。
  // 各段秒數（未乘 FX_SLOW）：彈出 pop → 停 hold → 衝向目標 dash。使用者要求衝刺（飛行游泳）放慢：dash 0.4 → 0.6【暫定】，總長 life 跟著加 0.2
  const CAMEO = { pop: 0.22, hold: 0.3, dash: 0.6, life: 1.45 };
  function spawnBrotherCameo(x, y, tx, ty, opts = {}) {
    ensureLayer();
    const d = -(opts.delay || 0);
    layerFx.push({ type: 'brother', x, y, tx, ty, t: d, life: CAMEO.life * FX_SLOW, slim: !!opts.slim, label: opts.label || '', color: opts.color || '#ffd23d', trail: [],
      kind: opts.kind || null, onArrive: typeof opts.onArrive === 'function' ? opts.onArrive : null, arrived: false,
      arc: opts.arc || 0, arcSide: opts.arcSide || 1,
      board: opts.board || null, onCell: typeof opts.onCell === 'function' ? opts.onCell : null, seen: new Set(), lastP: null, bubbleAcc: 0 });
    for (let i = 0; i < 8; i++) {
      layerFx.push({ type: 'bubble', x: x + (Math.random() - 0.5) * 40, y: y + 10, vy: -(60 + Math.random() * 60), t: d - Math.random() * 0.15,
        life: 0.7 + Math.random() * 0.3, r: 2 + Math.random() * 4, wob: Math.random() * TAU });
    }
    if (!rafId) { lastTs = performance.now(); rafId = requestAnimationFrame(tickLayer); }
    return (opts.delay || 0) + (CAMEO.pop + CAMEO.hold + CAMEO.dash) * FX_SLOW;
  }
  // 兄弟衝刺的路徑判定（第四十七節）：以海豚的中心線為準。每格畫面從「上一格畫面的位置」走到「這一格畫面的位置」，
  //   用格線逐格走訪（每碰到一條格線就進到下一格），線段穿過的每一格都會算到，一格畫面跨過好幾格也不會漏；
  //   同一格只回報一次（f.seen）。泡泡、擺動不參與判定。
  function cameoPath(f, px, py) {
    const b = f.board;
    if (!b || !f.onCell) { f.lastP = [px, py]; return; }
    const a = f.lastP || [px, py];
    const visit = (r, c) => {
      if (r < 0 || r >= b.rows || c < 0 || c >= b.cols) return;
      const k = r * b.cols + c;
      if (f.seen.has(k)) return;
      f.seen.add(k);
      layerFx.push({ type: 'hitRing', x: b.x + (c + 0.5) * b.cell, y: b.y + (r + 0.5) * b.cell, t: 0, life: 0.3, color: f.color }); // 經過的格子閃一圈
      try { f.onCell(r, c); } catch (e) { console.error(e); }
    };
    const gx0 = (a[0] - b.x) / b.cell, gy0 = (a[1] - b.y) / b.cell, gx1 = (px - b.x) / b.cell, gy1 = (py - b.y) / b.cell;
    let c = Math.floor(gx0), r = Math.floor(gy0);
    const c1 = Math.floor(gx1), r1 = Math.floor(gy1), dx = gx1 - gx0, dy = gy1 - gy0, sc = Math.sign(dx), sr = Math.sign(dy);
    const tdx = dx ? Math.abs(1 / dx) : Infinity, tdy = dy ? Math.abs(1 / dy) : Infinity;
    let tmx = dx ? (sc > 0 ? c + 1 - gx0 : gx0 - c) * tdx : Infinity;
    let tmy = dy ? (sr > 0 ? r + 1 - gy0 : gy0 - r) * tdy : Infinity;
    visit(r, c);
    for (let guard = 0; (c !== c1 || r !== r1) && guard < 64; guard++) {
      if (tmx < tmy) { tmx += tdx; c += sc; } else { tmy += tdy; r += sr; }
      visit(r, c);
    }
    f.lastP = [px, py];
  }
  // 泡泡拖尾（第四十七節）：小Ｑ＝圓潤、大小不一、慢慢往上飄；火箭＝更密、更長，加上水流推進線。泡泡逐漸縮小、淡出，總數有上限
  const TRAIL_BUBBLE_CAP = 360;
  function cameoBubbles(f, px, py, ang) {
    const rocket = f.slim;
    f.bubbleAcc += (rocket ? 160 : 85) * (1 / 60); // 每格畫面約生成幾顆（以 60fps 計）
    let live = 0;
    for (const x of layerFx) if (x.type === 'trailBubble' || x.type === 'flowLine') live++;
    const bx = -Math.cos(ang), by = -Math.sin(ang); // 往後方
    while (f.bubbleAcc >= 1) {
      f.bubbleAcc--;
      if (live >= TRAIL_BUBBLE_CAP) continue;
      live++;
      const back = (rocket ? 18 : 14) + Math.random() * 10, side = (Math.random() - 0.5) * (rocket ? 10 : 14);
      const x = px + bx * back - by * side, y = py + by * back + bx * side;
      const sp = rocket ? 60 + Math.random() * 80 : 20 + Math.random() * 30;
      layerFx.push({ type: 'trailBubble', x, y, vx: bx * sp + (Math.random() - 0.5) * 20, vy: by * sp - (rocket ? 20 : 35) - Math.random() * 25,
        t: 0, life: rocket ? 0.55 + Math.random() * 0.35 : 0.8 + Math.random() * 0.5, r: rocket ? 1.5 + Math.random() * 3 : 2 + Math.random() * 4.5, wob: Math.random() * TAU });
    }
    if (rocket && live < TRAIL_BUBBLE_CAP && Math.random() < 0.6) { // 水流推進線：沿著機身後方的細長淡光
      layerFx.push({ type: 'flowLine', x: px + bx * 16, y: py + by * 16, dx: bx, dy: by, len: 26 + Math.random() * 22, t: 0, life: 0.22 });
    }
  }
  // 兄弟衝到目標：只觸發一次。withFx = 畫命中回饋（和光點相同：打到怪物 → 爆閃水花；防禦 → 防禦欄彈一下並發光）
  function arriveCameo(f, withFx) {
    if (f.arrived) return;
    f.arrived = true;
    const cb = f.onArrive;
    f.onArrive = null;
    if (withFx && f.kind) orbHitFx({ x1: f.tx, y1: f.ty, kind: f.kind, color: f.color });
    if (withFx && f.slim) spawnBubbleBurst(f.tx, f.ty, 46); // 火箭抵達：短暫的泡泡爆散
    if (cb) { try { cb(); } catch (e) { console.error(e); } }
  }
  // 火箭命中的專屬爆炸（卡通小爆炸，約 0.45 秒）。(x, y) = 實際被命中的怪物位置（頁面座標）；size = 該怪物的顯示大小。
  // 大小跟著怪物大小走：核心半徑 0.3 × size、火花最遠約 0.42 × size，爆炸中心略低於怪物中心，不會碰到頭上的血條與倒數 UI。
  // 命中類特效是否還在播放：飛行中的光點、命中星光、命中光環、火箭爆炸與火花、水母盾牌閃光
  // （命中後往下掉的小水花只是裝飾，可以和死亡動畫重疊，不列入等待）
  const HIT_FX = new Set(['hitStar', 'hitRing', 'boomCore', 'boomSpark', 'shieldFlash']);
  // 還有兄弟在衝刺中（還沒抵達）：game.js 等兄弟路徑判定完成才統一清除（第四十七節）
  function cameoActive() { return layerFx.some((f) => f.type === 'brother' && !f.arrived); }
  function hitFxActive() {
    return orbs.length > 0 || layerFx.some((f) => HIT_FX.has(f.type) && f.t < f.life) || layerFx.some((f) => f.type === 'brother' && !f.arrived);
  }
  function spawnRocketBoom(x, y, size = 100) {
    ensureLayer();
    const cy = y + size * 0.08;
    layerFx.push({ type: 'boomCore', x, y: cy, t: 0, life: 0.32, r: size * 0.3, rot: Math.random() * TAU });
    const n = 14;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + (Math.random() - 0.5) * 0.4;
      const up = Math.sin(a) < 0 ? 0.7 : 1; // 往上的火花飛短一點（上方是 UI）
      const sp = size * (2.0 + Math.random() * 0.55) * up; // 減速 drag 6 → 最遠約 sp / 6 ≈ 0.33～0.42 × size
      layerFx.push({ type: 'boomSpark', x, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: 0,
        life: 0.3 + Math.random() * 0.15, r: 2.5 + Math.random() * 2,
        color: ['#ffd23d', '#ff9a2e', '#ffffff', '#ffb84a'][i % 4] });
    }
    if (!rafId) { lastTs = performance.now(); rafId = requestAnimationFrame(tickLayer); }
  }
  // 水中風格的爆炸（怪物死亡用，使用者指定藍色系泡泡爆散，符合海底世界觀）：
  //   淡青色的水光一閃 → 兩圈藍色水波擴散 → 一團大小不一的泡泡往四周爆開、減速、往上浮並左右搖、最後「啵」地破掉；外加幾道淺藍水花光痕
  function spawnBubbleBurst(x, y, size = 100) {
    ensureLayer();
    layerFx.push({ type: 'waterCore', x, y, t: 0, life: 0.38, r: size * 0.42 });
    layerFx.push({ type: 'waterRing', x, y, t: 0, life: 0.55, r: size * 0.7, w: 1 });
    layerFx.push({ type: 'waterRing', x, y, t: -0.08, life: 0.5, r: size * 0.5, w: 0.6 });
    const n = 24;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + (Math.random() - 0.5) * 0.5;
      const sp = size * (1.4 + Math.random() * 2.2);
      layerFx.push({ type: 'burstBubble', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.85, t: 0,
        life: 0.8 + Math.random() * 0.55, r: size * (0.022 + Math.random() * 0.07), rise: size * (1.4 + Math.random() * 1.2),
        ph: Math.random() * TAU, hue: ['#dff7ff', '#bfeaff', '#9fdcff'][i % 3] });
    }
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU + (Math.random() - 0.5) * 0.4;
      const sp = size * (1.8 + Math.random() * 0.6);
      layerFx.push({ type: 'boomSpark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: 0,
        life: 0.3 + Math.random() * 0.15, r: 2 + Math.random() * 2,
        color: ['#bff4ff', '#7fd8ff', '#ffffff', '#4fb8ff'][i % 4] });
    }
    if (!rafId) { lastTs = performance.now(); rafId = requestAnimationFrame(tickLayer); }
  }
  // 怪物被打倒：把怪物交給整頁特效層，翻肚後往下漂、隨機飄移打轉，一路漂出戰鬥視窗、經過頁面，掉出畫面下緣。
  //   (x, y, size) = 怪物在頁面上的位置與大小；opts.seed 決定方向與搖擺（0~1）；opts.life = 動畫秒數（和 game.js 的死亡時間相同）。
  function spawnDeathFall(type, x, y, size, opts = {}) {
    ensureLayer();
    layerFx.push({ type: 'deathFall', mtype: type, x, y, size, seed: opts.seed ?? Math.random(), wound: opts.wound || 0,
      time0: opts.time || 0, t: 0, life: opts.life || 1.8, shake: opts.shake || 0, // shake：開頭晃動占整段的比例
      onBoom: typeof opts.onBoom === 'function' ? opts.onBoom : null }); // 爆炸那一刻呼叫（game.js 在這時播死亡音效）
    if (!rafId) { lastTs = performance.now(); rafId = requestAnimationFrame(tickLayer); }
  }
  // 小Ｑ防禦強化的專屬特效（約 0.6 秒）：(x, y) = 防禦欄的位置（頁面座標）。
  // 防禦欄外圈綠色光環擴散、綠白小星星往上方噴出；綠色龜殼盾牌在防禦欄「上方」彈出再往上飄走（不蓋住防禦數字）。
  function spawnShellBurst(x, y, size = 34) {
    ensureLayer();
    layerFx.push({ type: 'shellShield', x, y, t: 0, life: 0.65, size });
    layerFx.push({ type: 'hitRing', x, y, t: 0, life: 0.35 * FX_SLOW, color: '#6cf0a0' });
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4, sp = 110 + Math.random() * 90;
      layerFx.push({ type: 'star', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: -i * 0.012,
        life: 0.45 + Math.random() * 0.2, r: 3 + Math.random() * 3, rot: Math.random() * TAU, color: i % 3 ? '#8ff7b0' : '#ffffff' });
    }
    if (!rafId) { lastTs = performance.now(); rafId = requestAnimationFrame(tickLayer); }
  }
  function drawBrotherCameo(f) {
    const T = f.t / FX_SLOW; // 以未放慢的時間軸計算各段
    const pop = Math.min(1, T / CAMEO.pop);
    const dashK = Math.max(0, Math.min(1, (T - CAMEO.pop - CAMEO.hold) / CAMEO.dash));
    const fade = Math.max(0, Math.min(1, (CAMEO.life - T) / 0.25));
    if (dashK >= 1 && !f.arrived) {
      if (f.lastP) cameoPath(f, f.tx, f.ty); // 最後一格畫面到目標之間的路段也要判定，才抵達
      arriveCameo(f, true);
    }
    // 光環（跳出時）
    if (pop < 1 || dashK === 0) {
      lctx.save();
      lctx.globalCompositeOperation = 'lighter';
      lctx.globalAlpha = (1 - dashK) * 0.8;
      const g = lctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, 46);
      g.addColorStop(0, 'rgba(255,255,255,0.8)');
      g.addColorStop(0.5, f.color);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      lctx.fillStyle = g;
      lctx.beginPath(); lctx.arc(f.x, f.y, 46 * (0.6 + 0.4 * pop), 0, TAU); lctx.fill();
      lctx.restore();
    }
    // 海豚：彈出 → 停一下 → 衝向目標（越衝越快、拖出光痕）
    if (dashK < 1) {
      const e = dashK * dashK;
      let px = f.x + (f.tx - f.x) * e, py = f.y - 18 * pop + (f.ty - f.y + 18) * e;
      let ang = dashK > 0 ? Math.atan2(f.ty - f.y, f.tx - f.x) : -0.25;
      let left = dashK > 0 ? f.tx < f.x : false;
      if (f.arc && dashK > 0) {
        // 繞遠路：二次貝茲曲線，控制點往外側（arcSide）大幅偏移，避開一般攻擊光點的路徑；機身沿曲線切線轉向
        const sx = f.x, sy = f.y - 18, dx = f.tx - sx, dy = f.ty - sy, len = Math.hypot(dx, dy) || 1;
        let nx = -dy / len, ny = dx / len;
        if (Math.abs(nx) < 0.15 ? ny > 0 : Math.sign(nx) !== f.arcSide) { nx = -nx; ny = -ny; }
        const cx = (sx + f.tx) / 2 + nx * len * f.arc, cy = (sy + f.ty) / 2 + ny * len * f.arc;
        const u = 1 - e;
        px = u * u * sx + 2 * u * e * cx + e * e * f.tx;
        py = u * u * sy + 2 * u * e * cy + e * e * f.ty;
        const tx = 2 * u * (cx - sx) + 2 * e * (f.tx - cx), ty = 2 * u * (cy - sy) + 2 * e * (f.ty - cy);
        ang = Math.atan2(ty, tx);
        left = tx < 0;
      }
      const sc = pop < 1 ? 1 + 0.25 * Math.sin(pop * Math.PI) - (1 - pop) * (1 - pop) : 1; // 彈出時稍微放大再回彈
      if (dashK > 0) {
        cameoPath(f, px, py);
        cameoBubbles(f, px, py, ang);
        f.trail.push([px, py]);
        if (f.trail.length > (f.arc ? 12 : 8)) f.trail.shift(); // 曲線路徑的光痕留長一點，看得出弧線
        lctx.save();
        lctx.globalCompositeOperation = 'lighter';
        lctx.lineCap = 'round';
        lctx.strokeStyle = f.color;
        for (let j = 1; j < f.trail.length; j++) {
          lctx.globalAlpha = j / f.trail.length;
          lctx.lineWidth = 2 + 8 * (j / f.trail.length);
          lctx.beginPath(); lctx.moveTo(f.trail[j - 1][0], f.trail[j - 1][1]); lctx.lineTo(f.trail[j][0], f.trail[j][1]); lctx.stroke();
        }
        lctx.restore();
      }
      lctx.save();
      lctx.globalAlpha = 1 - dashK * 0.3;
      // 往左衝時上下翻轉，鼻子朝左但肚子仍朝下
      // 小Ｑ：衝刺時身體輕輕上下擺（游泳）；火箭：機身細微高頻晃動（推進感）。只是畫面位置，路徑判定用的是未擺動的路徑
      const sway = dashK > 0 ? (f.slim ? { x: (Math.random() - 0.5) * 2.4, y: (Math.random() - 0.5) * 2.4, a: Math.sin(f.t * 40) * 0.05 } : { x: 0, y: Math.sin(f.t * 16) * 4, a: Math.sin(f.t * 16) * 0.12 }) : { x: 0, y: 0, a: 0 };
      drawDolphin(lctx, px + sway.x, py + sway.y, 58 * Math.max(0.01, sc), ang + sway.a, Math.sin(f.t * (f.slim ? 22 : 14)) * 0.3, left, false, f.slim);
      lctx.restore();
    }
    // 能力名稱（停在跳出的位置，最後淡出）
    if (f.label) {
      const s = Math.min(1, T / 0.15);
      lctx.save();
      lctx.globalAlpha = fade;
      lctx.translate(f.x, f.y - 52 - T * 10);
      lctx.scale(0.7 + 0.3 * s, 0.7 + 0.3 * s);
      lctx.font = '900 20px "Arial Rounded MT Bold", "Microsoft JhengHei", sans-serif';
      lctx.textAlign = 'center';
      lctx.textBaseline = 'middle';
      lctx.lineJoin = 'round';
      lctx.lineWidth = 6;
      lctx.strokeStyle = '#0b2547';
      lctx.strokeText(f.label, 0, 0);
      lctx.fillStyle = '#ffffff';
      lctx.fillText(f.label, 0, 0);
      lctx.lineWidth = 2;
      lctx.strokeStyle = f.color;
      lctx.strokeText(f.label, 0, 0);
      lctx.fillStyle = '#ffffff';
      lctx.fillText(f.label, 0, 0);
      lctx.restore();
    }
  }

  function drawLayerFx(dt) {
    for (let i = layerFx.length - 1; i >= 0; i--) {
      const f = layerFx[i];
      f.t += dt;
      if (f.t < 0) continue;
      if (f.t >= f.life) { layerFx.splice(i, 1); continue; }
      const k = f.t / f.life;
      if (f.type === 'brother') { drawBrotherCameo(f); continue; }
      if (f.type === 'deathFall') {
        // 晃動結束、正要翻肚漂走的那一刻：水中風格的泡泡爆散（藍色系，使用者指定），增加衝擊感
        if (!f.boomed && k >= (f.shake || 0)) {
          f.boomed = true;
          spawnBubbleBurst(f.x, f.y, f.size * 1.2);
          if (f.onBoom) { try { f.onBoom(); } catch (e) { console.error(e); } f.onBoom = null; }
          // 特效層由後往前畫（索引大的先畫、在下面）：把怪物移到最後面，爆炸才會蓋在怪物上
          layerFx.splice(i, 1);
          layerFx.push(f);
        }
        drawMonster(lctx, f.mtype, f.x, f.y, f.size, { time: f.time0 + f.t, dead: Math.max(1e-4, k), deathShake: f.shake, deathSeed: f.seed, wound: f.wound });
        continue;
      }
      lctx.save();
      // 光點命中強化（第四十五節）：閃光、衝擊波、向外粒子、命中後拖尾消散
      if (f.type === 'hitFlash' || f.type === 'shockwave' || f.type === 'spark' || f.type === 'trailFade') {
        lctx.globalCompositeOperation = 'lighter';
        if (f.type === 'hitFlash') {
          const R = f.r * (0.6 + 0.4 * k);
          const g = lctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, R);
          g.addColorStop(0, `rgba(255,255,255,${0.95 * (1 - k)})`);
          g.addColorStop(0.5, hexA(f.color, 0.5 * (1 - k)));
          g.addColorStop(1, hexA(f.color, 0));
          lctx.fillStyle = g;
          lctx.beginPath();
          lctx.arc(f.x, f.y, R, 0, TAU);
          lctx.fill();
        } else if (f.type === 'shockwave') {
          const e = 1 - Math.pow(1 - k, 2);
          lctx.globalAlpha = 0.9 * (1 - k);
          lctx.strokeStyle = f.color;
          lctx.lineWidth = f.w * (1 - k) + 0.5;
          lctx.beginPath();
          lctx.arc(f.x, f.y, 4 + e * f.r, 0, TAU);
          lctx.stroke();
        } else if (f.type === 'spark') {
          const drag = Math.pow(0.02, dt);
          f.vx *= drag; f.vy = f.vy * drag + 160 * dt;
          f.x += f.vx * dt; f.y += f.vy * dt;
          lctx.globalAlpha = 1 - k;
          lctx.fillStyle = f.color;
          lctx.beginPath();
          lctx.arc(f.x, f.y, f.r * (1 - 0.5 * k), 0, TAU);
          lctx.fill();
        } else {
          const pts = f.pts.slice(Math.min(f.pts.length - 2, Math.floor(k * f.pts.length)));
          drawOrbTrail(lctx, pts, f.color, 1 - k);
        }
        lctx.restore();
        continue;
      }
      if (f.type === 'ring') {
        lctx.globalCompositeOperation = 'lighter';
        lctx.globalAlpha = 1 - k;
        lctx.strokeStyle = '#ffd23d';
        lctx.lineWidth = 8 * (1 - k) + 1;
        lctx.beginPath();
        lctx.arc(f.x, f.y, 10 + ease(k) * 70, 0, TAU);
        lctx.stroke();
        const g = lctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, 60);
        g.addColorStop(0, `rgba(255,250,210,${0.7 * (1 - k)})`);
        g.addColorStop(1, 'rgba(255,220,120,0)');
        lctx.fillStyle = g;
        lctx.beginPath();
        lctx.arc(f.x, f.y, 60, 0, TAU);
        lctx.fill();
      } else if (f.type === 'star') {
        f.vy += 260 * dt;
        f.x += f.vx * dt; f.y += f.vy * dt;
        f.vx *= 1 - 2 * dt;
        lctx.globalCompositeOperation = 'lighter';
        lctx.globalAlpha = 1 - k;
        lctx.fillStyle = f.color;
        lctx.beginPath();
        starPath(lctx, f.x, f.y, f.r, f.r * 0.4, 4, f.rot + f.t * 6);
        lctx.fill();
      } else if (f.type === 'trailBubble') {
        // 往後方飄散、慢慢往上浮並減速，逐漸縮小、淡出
        const drag = Math.pow(0.15, dt);
        f.vx *= drag; f.vy = f.vy * drag - 30 * dt;
        f.x += f.vx * dt; f.y += f.vy * dt;
        const rr = f.r * (1 - 0.6 * k);
        const bx = f.x + Math.sin(f.t * 7 + f.wob) * 2;
        lctx.globalAlpha = (1 - k) * 0.95;
        lctx.strokeStyle = 'rgba(255,255,255,0.85)';
        lctx.lineWidth = 1.2;
        lctx.fillStyle = 'rgba(190,240,255,0.22)';
        lctx.beginPath();
        lctx.arc(bx, f.y, rr, 0, TAU);
        lctx.fill();
        lctx.stroke();
        if (rr > 2.5) { // 小亮點
          lctx.fillStyle = 'rgba(255,255,255,0.8)';
          lctx.beginPath();
          lctx.arc(bx - rr * 0.35, f.y - rr * 0.35, rr * 0.25, 0, TAU);
          lctx.fill();
        }
      } else if (f.type === 'flowLine') {
        lctx.globalCompositeOperation = 'lighter';
        lctx.globalAlpha = 0.45 * (1 - k);
        lctx.strokeStyle = '#bff4ff';
        lctx.lineWidth = 2;
        lctx.lineCap = 'round';
        const L = f.len * (0.6 + 0.4 * k);
        lctx.beginPath();
        lctx.moveTo(f.x + f.dx * k * 20, f.y + f.dy * k * 20);
        lctx.lineTo(f.x + f.dx * (k * 20 + L), f.y + f.dy * (k * 20 + L));
        lctx.stroke();
      } else if (f.type === 'bubble') {
        f.y += f.vy * dt;
        const bx = f.x + Math.sin(f.t * 8 + f.wob) * 4;
        lctx.globalAlpha = Math.min(1, (1 - k) * 2);
        lctx.strokeStyle = 'rgba(255,255,255,0.9)';
        lctx.lineWidth = 1.5;
        lctx.fillStyle = 'rgba(180,240,255,0.2)';
        lctx.beginPath();
        lctx.arc(bx, f.y, f.r, 0, TAU);
        lctx.fill();
        lctx.stroke();
      } else if (f.type === 'hitStar') {
        lctx.globalCompositeOperation = 'lighter';
        lctx.globalAlpha = 1 - k;
        const r = 10 + k * 22;
        lctx.fillStyle = '#ffffff';
        lctx.beginPath();
        starPath(lctx, f.x, f.y, r, r * 0.22, 4, k * 1.2);
        lctx.fill();
        lctx.strokeStyle = f.color;
        lctx.lineWidth = 4 * (1 - k) + 1;
        lctx.beginPath();
        lctx.arc(f.x, f.y, r * 0.8, 0, TAU);
        lctx.stroke();
      } else if (f.type === 'drop') {
        f.vy += 420 * dt;
        f.x += f.vx * dt; f.y += f.vy * dt;
        lctx.globalAlpha = 1 - k;
        lctx.fillStyle = f.color;
        lctx.beginPath();
        lctx.arc(f.x, f.y, f.r, 0, TAU);
        lctx.fill();
      } else if (f.type === 'boomCore') {
        // 火箭命中：爆炸核心。瞬間閃亮（白→黃→橘），快速撐開後淡出；外圍幾團可愛的圓形火球跟著鼓起再縮小
        lctx.globalCompositeOperation = 'lighter';
        const grow = 1 - Math.pow(1 - Math.min(1, k * 2.2), 3);
        const R0 = f.r * (0.35 + 0.65 * grow);
        lctx.globalAlpha = Math.max(0, 1 - k * 1.1);
        const g = lctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, R0);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.3, '#fff4b0');
        g.addColorStop(0.6, '#ffc233');
        g.addColorStop(1, 'rgba(255,110,20,0)');
        lctx.fillStyle = g;
        lctx.beginPath(); lctx.arc(f.x, f.y, R0, 0, TAU); lctx.fill();
        lctx.globalCompositeOperation = 'source-over';
        for (let j = 0; j < 6; j++) {
          const a = f.rot + j * TAU / 6;
          const pr = f.r * 0.22 * Math.sin(Math.PI * Math.min(1, k * 1.6));
          if (pr <= 0.3) continue;
          const d = f.r * (0.25 + 0.4 * grow);
          lctx.globalAlpha = Math.max(0, 1 - k * 1.3);
          lctx.fillStyle = j % 2 ? '#ff8a1e' : '#ffb21e';
          lctx.beginPath(); lctx.arc(f.x + Math.cos(a) * d, f.y + Math.sin(a) * d, pr, 0, TAU); lctx.fill();
        }
      } else if (f.type === 'shellShield') {
        // 小Ｑ防禦：綠色龜殼盾牌在防禦欄上方「啵」地彈出（放大回彈），停一下後往上飄、淡出
        const pop = Math.min(1, k / 0.25);
        const sc = pop < 1 ? 0.3 + 0.95 * Math.sin(pop * Math.PI / 2) + 0.15 * Math.sin(pop * Math.PI) : 1;
        const fade = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
        const S = f.size * sc;
        lctx.translate(f.x, f.y - f.size * 0.75 - k * f.size * 0.45);
        // 背後光暈
        lctx.globalCompositeOperation = 'lighter';
        lctx.globalAlpha = 0.55 * fade;
        const gl = lctx.createRadialGradient(0, 0, 0, 0, 0, S * 0.95);
        gl.addColorStop(0, 'rgba(190,255,210,0.9)');
        gl.addColorStop(1, 'rgba(108,240,160,0)');
        lctx.fillStyle = gl;
        lctx.beginPath(); lctx.arc(0, 0, S * 0.95, 0, TAU); lctx.fill();
        lctx.globalCompositeOperation = 'source-over';
        lctx.globalAlpha = fade;
        // 盾牌本體：綠色漸層、深色外框
        shieldPath(lctx, S);
        const gs = lctx.createLinearGradient(0, -S * 0.55, 0, S * 0.58);
        gs.addColorStop(0, '#9ff7b8');
        gs.addColorStop(1, '#1f9d55');
        lctx.fillStyle = gs;
        lctx.fill();
        lctx.lineWidth = Math.max(2, S * 0.07);
        lctx.strokeStyle = '#0b4a2a';
        lctx.stroke();
        // 中間的龜殼六角紋（呼應小Ｑ的海龜能力）
        const h = S * 0.17;
        lctx.lineWidth = Math.max(1.2, S * 0.04);
        lctx.strokeStyle = 'rgba(11,74,42,0.75)';
        lctx.fillStyle = 'rgba(255,255,255,0.28)';
        lctx.beginPath();
        for (let j = 0; j < 6; j++) { const a = Math.PI / 6 + j * TAU / 6; lctx[j ? 'lineTo' : 'moveTo'](Math.cos(a) * h, Math.sin(a) * h + S * 0.02); }
        lctx.closePath(); lctx.fill(); lctx.stroke();
        for (let j = 0; j < 6; j++) {
          const a = Math.PI / 6 + j * TAU / 6;
          lctx.beginPath();
          lctx.moveTo(Math.cos(a) * h, Math.sin(a) * h + S * 0.02);
          lctx.lineTo(Math.cos(a) * h * 1.9, Math.sin(a) * h * 1.9 + S * 0.02);
          lctx.stroke();
        }
        // 左上的亮面
        lctx.fillStyle = 'rgba(255,255,255,0.55)';
        lctx.beginPath(); lctx.ellipse(-S * 0.2, -S * 0.3, S * 0.09, S * 0.05, -0.6, 0, TAU); lctx.fill();
      } else if (f.type === 'waterCore') {
        // 水中爆炸的核心：白→淡青→藍的水光一閃，快速撐開後淡出
        lctx.globalCompositeOperation = 'lighter';
        const grow = 1 - Math.pow(1 - Math.min(1, k * 2.4), 3);
        const R0 = f.r * (0.3 + 0.7 * grow);
        lctx.globalAlpha = Math.max(0, 1 - k * 1.15);
        const g = lctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, R0);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.35, '#d6f7ff');
        g.addColorStop(0.7, 'rgba(110,200,255,0.75)');
        g.addColorStop(1, 'rgba(60,150,255,0)');
        lctx.fillStyle = g;
        lctx.beginPath(); lctx.arc(f.x, f.y, R0, 0, TAU); lctx.fill();
      } else if (f.type === 'waterRing') {
        // 水波：淺藍色圓圈往外擴散、越擴越細越淡
        const e = 1 - Math.pow(1 - k, 3);
        lctx.globalCompositeOperation = 'lighter';
        lctx.globalAlpha = (1 - k) * 0.9 * f.w;
        lctx.strokeStyle = '#9fe4ff';
        lctx.lineWidth = Math.max(1, f.r * 0.12 * (1 - k) * f.w);
        lctx.beginPath(); lctx.arc(f.x, f.y, f.r * (0.25 + 0.95 * e), 0, TAU); lctx.stroke();
      } else if (f.type === 'burstBubble') {
        // 爆散的泡泡：先往外衝並減速，接著往上浮、左右搖；最後 12% 破掉（變成一圈小水波）
        const drag = Math.exp(-5 * dt);
        f.vx *= drag; f.vy *= drag;
        f.vy -= f.rise * dt * Math.min(1, k * 3);
        f.x += f.vx * dt + Math.sin(f.t * 7 + f.ph) * f.r * 0.6 * dt * 10;
        f.y += f.vy * dt;
        if (k < 0.88) {
          const r = f.r * (0.7 + 0.3 * Math.min(1, k * 5));
          lctx.globalAlpha = Math.min(1, (0.88 - k) * 6);
          lctx.fillStyle = 'rgba(120,205,255,0.22)';
          lctx.strokeStyle = f.hue;
          lctx.lineWidth = Math.max(1, r * 0.22);
          lctx.beginPath(); lctx.arc(f.x, f.y, r, 0, TAU); lctx.fill(); lctx.stroke();
          lctx.fillStyle = '#ffffff';
          lctx.beginPath(); lctx.arc(f.x - r * 0.35, f.y - r * 0.38, r * 0.28, 0, TAU); lctx.fill();
        } else {
          const pk = (k - 0.88) / 0.12;
          lctx.globalAlpha = 1 - pk;
          lctx.strokeStyle = f.hue;
          lctx.lineWidth = 1;
          lctx.beginPath(); lctx.arc(f.x, f.y, f.r * (1 + pk * 0.9), 0, TAU); lctx.stroke();
        }
      } else if (f.type === 'boomSpark') {
        // 火箭命中的火花：往四周快速噴散、逐漸減速（不受重力），拉出短短的光痕，越飛越細、淡出
        const drag = Math.exp(-6 * dt);
        f.vx *= drag; f.vy *= drag;
        f.x += f.vx * dt; f.y += f.vy * dt;
        lctx.globalCompositeOperation = 'lighter';
        lctx.globalAlpha = 1 - k;
        lctx.strokeStyle = f.color;
        lctx.lineCap = 'round';
        lctx.lineWidth = Math.max(0.5, f.r * (1 - k));
        lctx.beginPath();
        lctx.moveTo(f.x, f.y);
        lctx.lineTo(f.x - f.vx * 0.035, f.y - f.vy * 0.035);
        lctx.stroke();
      } else if (f.type === 'shock') {
        // 巨大海豚撞擊的衝擊波：粗白圈快速擴張
        lctx.globalCompositeOperation = 'lighter';
        lctx.globalAlpha = 1 - k;
        lctx.strokeStyle = '#dff8ff';
        lctx.lineWidth = 10 * (1 - k) + 1;
        lctx.beginPath();
        lctx.arc(f.x, f.y, 12 + ease(k) * f.r, 0, TAU);
        lctx.stroke();
      } else if (f.type === 'hitRing') {
        lctx.globalCompositeOperation = 'lighter';
        lctx.globalAlpha = 1 - k;
        lctx.strokeStyle = f.color;
        lctx.lineWidth = 4 * (1 - k) + 1;
        lctx.beginPath();
        lctx.arc(f.x, f.y, 6 + ease(k) * 22, 0, TAU);
        lctx.stroke();
        const g = lctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, 18);
        g.addColorStop(0, `rgba(255,255,255,${0.8 * (1 - k)})`);
        g.addColorStop(1, 'rgba(255,255,255,0)');
        lctx.fillStyle = g;
        lctx.beginPath();
        lctx.arc(f.x, f.y, 18, 0, TAU);
        lctx.fill();
      } else if (f.type === 'shieldFlash') {
        // 一面藍紫色盾牌放大閃一下、出現裂痕後淡出
        const s = 26 * (0.8 + 0.4 * ease(Math.min(1, k * 2)));
        lctx.translate(f.x, f.y - 6);
        lctx.globalAlpha = k < 0.3 ? 1 : 1 - (k - 0.3) / 0.7;
        lctx.shadowColor = '#b9a8ff';
        lctx.shadowBlur = 16;
        shieldPath(lctx, s);
        lctx.fillStyle = 'rgba(170,150,255,0.55)';
        lctx.fill();
        lctx.lineWidth = 2.5;
        lctx.strokeStyle = '#ffffff';
        lctx.stroke();
        lctx.shadowBlur = 0;
        drawShieldCracks(lctx, s, Math.min(1, k * 3));
      } else if (f.type === 'text') {
        const pop = k < 0.15 ? 0.5 + (k / 0.15) * 0.7 : 1.2 - Math.min(0.2, (k - 0.15));
        const fs = 26 * pop;
        lctx.globalAlpha = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
        lctx.font = `italic 900 ${fs}px "Segoe UI", "Microsoft JhengHei", sans-serif`;
        lctx.textAlign = 'center';
        lctx.textBaseline = 'middle';
        lctx.lineJoin = 'round';
        lctx.lineWidth = fs * 0.22;
        lctx.strokeStyle = INK;
        const ty = f.y - ease(k) * 40;
        lctx.strokeText(f.label || 'LEVEL UP!', f.x, ty);
        const g = lctx.createLinearGradient(0, ty - fs / 2, 0, ty + fs / 2);
        g.addColorStop(0, '#fff6b0');
        g.addColorStop(1, '#ffb800');
        lctx.fillStyle = g;
        lctx.fillText(f.label || 'LEVEL UP!', f.x, ty);
      }
      lctx.restore();
    }
  }

  // ---- 海豚大合體：海洋漩渦 → 巨大海豚衝出 → 撞擊怪物群（全場事件，畫在所有光點之上）----
  // opts: { x, y 漩渦中心（頁面座標）, R 漩渦半徑, to {x,y} 撞擊點, targets [{x,y}] 各怪物位置, onImpact }
  // 撞擊時呼叫 onImpact() 一次。回傳撞擊發生的秒數。
  const strikes = [];
  const STRIKE = { vortexIn: 0.7, emerge: 0.65, dash: 0.45, after: 0.8 };
  function spawnDolphinStrike(opts) {
    ensureLayer();
    const impactAt = STRIKE.vortexIn + STRIKE.emerge + STRIKE.dash;
    strikes.push({ ...opts, start: performance.now(), impactAt, life: impactAt + STRIKE.after, hit: false });
    if (!rafId) { lastTs = performance.now(); rafId = requestAnimationFrame(tickLayer); }
    return impactAt;
  }
  function strikeImpact(s) {
    if (s.hit) return;
    s.hit = true;
    const pts = [s.to, ...(s.targets || [])];
    if (s.golden) for (const p of pts) { // 金海豚撞擊：金色閃光與金色水波
      layerFx.push({ type: 'hitFlash', x: p.x, y: p.y, t: 0, life: 0.25, color: '#ffd23d', r: 90 });
      layerFx.push({ type: 'shockwave', x: p.x, y: p.y, t: 0, life: 0.5, color: '#ffd23d', r: 110, w: 6 });
    }
    for (const p of pts) {
      layerFx.push({ type: 'shock', x: p.x, y: p.y, t: 0, life: 0.7, r: 90 });
      layerFx.push({ type: 'shock', x: p.x, y: p.y, t: -0.12, life: 0.7, r: 60 });
      for (let i = 0; i < 14; i++) {
        const a = -Math.PI / 2 + (Math.random() - 0.5) * 3.2, sp = 160 + Math.random() * 260;
        layerFx.push({ type: 'drop', x: p.x, y: p.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: 0,
          life: 0.6 + Math.random() * 0.3, r: 3 + Math.random() * 4, color: i % 3 ? '#bff3ff' : '#ffffff' });
      }
    }
    const cb = s.onImpact;
    s.onImpact = null;
    if (cb) { try { cb(); } catch (e) { console.error(e); } }
  }
  // 金海豚：把原本的海豚畫在暫存畫布上，把色相換成金色（眼睛、輪廓、肚子明暗都保留），
  // 再用海豚本身的形狀裁掉外面，最後加一道細的流動高光
  let goldCanvas = null, goldMask = null;
  function drawGoldDolphin(ctx, x, y, L, ang, wag, flip, t) {
    const S = Math.ceil(L * 1.6);
    if (S < 4) return;
    if (!goldCanvas) { goldCanvas = document.createElement('canvas'); goldMask = document.createElement('canvas'); }
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (goldCanvas.width !== S * dpr) { goldCanvas.width = goldMask.width = S * dpr; goldCanvas.height = goldMask.height = S * dpr; }
    // 海豚由好幾塊組成，先完整畫在 goldMask，之後用它當形狀遮罩
    const m = goldMask.getContext('2d');
    m.setTransform(dpr, 0, 0, dpr, 0, 0);
    m.globalCompositeOperation = 'source-over';
    m.clearRect(0, 0, S, S);
    drawDolphin(m, S / 2, S / 2, L, ang, wag, flip);
    const g = goldCanvas.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, goldCanvas.width, goldCanvas.height);
    g.drawImage(goldMask, 0, 0);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    // 染金色：「色相」換成金色，明暗沿用原本的海豚（眼睛、輪廓、肚子都看得到）
    g.globalCompositeOperation = 'color';
    g.fillStyle = '#ffb800';
    g.fillRect(0, 0, S, S);
    g.globalCompositeOperation = 'screen'; // 整體提亮一點，避免變成土黃色
    g.fillStyle = 'rgba(255,214,90,0.35)';
    g.fillRect(0, 0, S, S);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'destination-in'; // 只留海豚的形狀
    g.drawImage(goldMask, 0, 0);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.globalCompositeOperation = 'source-atop'; // 細的流動高光
    const sh = (t * 0.8) % 1;
    const gr = g.createLinearGradient(0, 0, S, S);
    gr.addColorStop(0, 'rgba(255,255,230,0)');
    gr.addColorStop(Math.max(0, sh - 0.06), 'rgba(255,255,230,0)');
    gr.addColorStop(sh, 'rgba(255,255,230,0.45)');
    gr.addColorStop(Math.min(1, sh + 0.06), 'rgba(255,255,230,0)');
    gr.addColorStop(1, 'rgba(255,255,230,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, S, S);
    g.globalCompositeOperation = 'source-over';
    ctx.drawImage(goldCanvas, x - S / 2, y - S / 2, S, S);
    ctx.save(); // 輕微「加亮」，帶一點發光但不蓋掉五官
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha *= 0.12;
    ctx.drawImage(goldCanvas, x - S / 2, y - S / 2, S, S);
    ctx.restore();
  }
  function drawVortex(ctx, x, y, R, rot, alpha, t) {
    if (R <= 1 || alpha <= 0) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = alpha;
    // 外擴波紋
    for (let j = 0; j < 3; j++) {
      const ph = (t * 1.4 + j / 3) % 1;
      ctx.strokeStyle = `rgba(170,240,255,${0.55 * (1 - ph)})`;
      ctx.lineWidth = 3 * (1 - ph) + 1;
      ctx.beginPath();
      ctx.arc(0, 0, R * (0.95 + ph * 0.7), 0, TAU);
      ctx.stroke();
    }
    // 深色漩渦本體
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
    g.addColorStop(0, 'rgba(4,20,60,0.98)');
    g.addColorStop(0.4, 'rgba(14,70,150,0.85)');
    g.addColorStop(0.78, 'rgba(40,160,220,0.45)');
    g.addColorStop(1, 'rgba(120,230,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, TAU);
    ctx.fill();
    // 旋轉的螺旋水流
    ctx.rotate(rot);
    ctx.lineCap = 'round';
    for (let a = 0; a < 6; a++) {
      const a0 = (a / 6) * TAU;
      ctx.beginPath();
      for (let k = 0; k <= 24; k++) {
        const u = k / 24, rr = R * (0.12 + 0.85 * u), ang = a0 + u * 2.8;
        const px = Math.cos(ang) * rr, py = Math.sin(ang) * rr;
        k ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
      }
      ctx.strokeStyle = a % 2 ? 'rgba(200,250,255,0.75)' : 'rgba(110,210,255,0.6)';
      ctx.lineWidth = R * 0.05;
      ctx.stroke();
    }
    // 中心亮點
    const c = ctx.createRadialGradient(0, 0, 0, 0, 0, R * 0.25);
    c.addColorStop(0, 'rgba(220,255,255,0.9)');
    c.addColorStop(1, 'rgba(120,230,255,0)');
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.25, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  function drawStrikes(now, dt) {
    const app = document.querySelector('.app');
    let shake = 0;
    for (let i = strikes.length - 1; i >= 0; i--) {
      const s = strikes[i];
      const t = (now - s.start) / 1000;
      if (t >= s.life) { strikeImpact(s); strikes.splice(i, 1); continue; }
      const { vortexIn: vi, emerge: em, dash: da } = STRIKE;
      // 漩渦：登場放大（帶一點過衝）→ 撞擊後縮小淡出
      let vr;
      if (t < vi) { const k = t / vi; vr = 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2); }
      else if (t < s.impactAt) vr = 1;
      else vr = Math.max(0, 1 - (t - s.impactAt) / (STRIKE.after * 0.8));
      drawVortex(lctx, s.x, s.y, s.R * vr, t * 3.2, Math.min(1, t / 0.2) * (t > s.impactAt ? vr : 1), t);
      const gold = !!s.golden; // 金海豚（第四十八節）：流程、時間完全相同，只換成金色外觀
      // 登場閃光
      if (t < (gold ? 0.6 : 0.35)) {
        const fl = gold ? 0.6 : 0.35;
        lctx.save();
        lctx.globalCompositeOperation = 'lighter';
        lctx.globalAlpha = (gold ? 0.8 : 0.6) * (1 - t / fl);
        const g = lctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.R * 1.6);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(1, gold ? 'rgba(255,210,61,0)' : 'rgba(120,230,255,0)');
        lctx.fillStyle = g;
        lctx.beginPath();
        lctx.arc(s.x, s.y, s.R * 1.6, 0, TAU);
        lctx.fill();
        lctx.restore();
      }
      // 巨大海豚
      const L = s.R * 2.1;
      const ang = Math.atan2(s.to.y - s.y, s.to.x - s.x);
      let dx = s.x, dy = s.y, sc = 0, alpha = 1;
      if (t >= vi && t < vi + em) {
        const k = (t - vi) / em;
        sc = 0.15 + 0.85 * (1 - Math.pow(1 - k, 2));
        dy = s.y - k * s.R * 0.25;
      } else if (t >= vi + em) {
        const k = Math.min(1, (t - vi - em) / da);
        const e = k * k;
        const y0 = s.y - s.R * 0.25;
        sc = 1;
        dx = s.x + (s.to.x - s.x) * e;
        dy = y0 + (s.to.y - y0) * e;
        if (t > s.impactAt) {
          const k2 = (t - s.impactAt) / STRIKE.after;
          dx = s.to.x + Math.cos(ang) * k2 * L * 0.6;
          dy = s.to.y + Math.sin(ang) * k2 * L * 0.6;
          alpha = Math.max(0, 1 - k2 * 1.4);
        }
      }
      if (sc > 0 && alpha > 0) {
        lctx.save();
        lctx.globalAlpha = alpha;
        // 光暈
        lctx.globalCompositeOperation = 'lighter';
        const gl = lctx.createRadialGradient(dx, dy, 0, dx, dy, L * sc * 0.7);
        gl.addColorStop(0, gold ? 'rgba(255,236,140,0.85)' : 'rgba(180,245,255,0.55)');
        gl.addColorStop(1, gold ? 'rgba(255,200,40,0)' : 'rgba(120,230,255,0)');
        lctx.fillStyle = gl;
        lctx.beginPath();
        lctx.arc(dx, dy, L * sc * 0.7, 0, TAU);
        lctx.fill();
        // 衝刺速度線
        if (t >= vi + em && t < s.impactAt) {
          lctx.strokeStyle = gold ? 'rgba(255,236,150,0.8)' : 'rgba(220,250,255,0.7)';
          lctx.lineCap = 'round';
          for (let j = -2; j <= 2; j++) {
            const ox = -Math.sin(ang) * j * L * 0.08, oy = Math.cos(ang) * j * L * 0.08;
            lctx.lineWidth = 3;
            lctx.beginPath();
            lctx.moveTo(dx + ox - Math.cos(ang) * L * 0.4, dy + oy - Math.sin(ang) * L * 0.4);
            lctx.lineTo(dx + ox - Math.cos(ang) * L * (0.9 + Math.abs(j) * 0.1), dy + oy - Math.sin(ang) * L * (0.9 + Math.abs(j) * 0.1));
            lctx.stroke();
          }
        }
        lctx.globalCompositeOperation = 'source-over';
        if (gold) drawGoldDolphin(lctx, dx, dy, L * sc, ang, Math.sin(t * 16) * 0.35, Math.cos(ang) < 0, t);
        else drawDolphin(lctx, dx, dy, L * sc, ang, Math.sin(t * 16) * 0.35, Math.cos(ang) < 0);
        lctx.restore();
        if (gold && Math.random() < 0.8) { // 金色泡泡／光點拖尾
          const bx = dx - Math.cos(ang) * L * sc * 0.45, by = dy - Math.sin(ang) * L * sc * 0.45;
          layerFx.push({ type: 'spark', x: bx + (Math.random() - 0.5) * 20, y: by + (Math.random() - 0.5) * 20, vx: -Math.cos(ang) * 60 + (Math.random() - 0.5) * 60,
            vy: -Math.sin(ang) * 60 - 40 - Math.random() * 40, t: 0, life: 0.5 + Math.random() * 0.4, r: 2 + Math.random() * 2.5, color: Math.random() < 0.5 ? '#ffd23d' : '#fff3a0' });
        }
        if (Math.random() < 0.5) layerFx.push({ type: 'bubble', x: dx - Math.cos(ang) * L * sc * 0.4, y: dy - Math.sin(ang) * L * sc * 0.4,
          vy: -(40 + Math.random() * 60), t: 0, life: 0.6 + Math.random() * 0.3, r: 3 + Math.random() * 5, wob: Math.random() * TAU });
      }
      // 撞擊：衝擊波、水花、白閃、畫面震動
      if (t >= s.impactAt) {
        strikeImpact(s);
        const k = (t - s.impactAt) / 0.45;
        if (k < 1) {
          shake = Math.max(shake, 1 - k);
          lctx.save();
          lctx.globalAlpha = 0.45 * (1 - k);
          lctx.fillStyle = '#e8fbff';
          lctx.fillRect(0, 0, innerWidth, innerHeight);
          lctx.restore();
        }
      }
    }
    if (app) {
      app.style.transform = shake > 0 ? `translate(${(Math.random() - 0.5) * 16 * shake}px, ${(Math.random() - 0.5) * 12 * shake}px)` : '';
    }
  }

  // 戰鬥暫停（game.js 第六十三節）：暫停中特效層不推進也不清除（停在最後一格）；
  // 恢復時把光點與衝擊的起始時間往後挪「暫停的長度」，從暫停前的位置繼續飛，抵達時間跟著順延
  let layerPaused = false, layerPausedAt = 0;
  function setPaused(p) {
    p = !!p;
    if (p === layerPaused) return;
    const now = performance.now();
    if (p) { layerPaused = true; layerPausedAt = now; return; }
    const d = now - layerPausedAt;
    layerPaused = false;
    for (const o of orbs) o.start += d;
    for (const st of strikes) st.start += d;
    lastTs = now;
  }
  function tickLayer(ts) {
    if (layerPaused) { lastTs = ts; rafId = requestAnimationFrame(tickLayer); return; }
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    lctx.clearRect(0, 0, innerWidth, innerHeight);
    drawLayerFx(dt);
    const now = performance.now();
    for (let i = orbs.length - 1; i >= 0; i--) {
      const o = orbs[i];
      o.t = (now - o.start) / 1000;
      if (o.t < 0) continue;
      if (!o.launched) {
        // 出發格閃一圈，讓玩家看出光點是從哪隻生物飛出去的
        o.launched = true;
        if (o.kind !== 'coin') layerFx.push({ type: 'hitRing', x: o.x0, y: o.y0, t: 0, life: 0.25 * FX_SLOW, color: o.color });
      }
      const k = Math.min(1, o.t / o.life);
      if (k >= 1) {
        orbs.splice(i, 1);
        arriveOrb(o, true);
        continue;
      }
      const e = 0.45 * k + 0.55 * k * k;  // 一出發就前進，越飛越快地撞上目標
      const u = 1 - e;
      const x = u * u * o.x0 + 2 * u * e * o.cx + e * e * o.x1;
      const y = u * u * o.y0 + 2 * u * e * o.cy + e * e * o.y1;
      // 尾巴只留最近一小段時間的位置，畫面卡頓時也不會拉成長線
      o.trail.push([x, y, o.t]);
      const keep = o.kind === 'weaken' ? 0.14 * (o.life / ORB_LIFE_BASE) : o.kind === 'coin' ? 0.16 : 0.3 * (o.slow || 1); // 第一百零七節：放慢的光點拖尾時間同倍率拉長（畫面長度不變）； 生物光點：保留最近 0.3 秒的位置，越飛越快拖尾就越長
      while (o.trail.length > 2 && o.t - o.trail[0][2] > keep) o.trail.shift();
      if (o.kind === 'weaken') { drawJellyOrb(o, x, y); continue; }
      lctx.save();
      lctx.globalCompositeOperation = 'lighter';
      const n = o.trail.length;
      if (o.kind === 'coin') {
        // 金幣：維持原本由細到粗、由淡到亮的線
        lctx.lineCap = 'round';
        lctx.strokeStyle = o.color;
        for (let j = 1; j < n; j++) {
          const f = j / (n - 1 || 1);
          lctx.globalAlpha = 0.15 + 0.6 * f;
          lctx.lineWidth = 1 + 7 * f;
          lctx.beginPath();
          lctx.moveTo(o.trail[j - 1][0], o.trail[j - 1][1]);
          lctx.lineTo(o.trail[j][0], o.trail[j][1]);
          lctx.stroke();
        }
        lctx.globalAlpha = 1;
        lctx.globalCompositeOperation = 'source-over';
        drawCoin(lctx, x, y, 7, o.t * 12);
      } else {
        // 拖尾（頭寬尾尖的帶狀＋外層光暈＋白芯）→ 外圍光暈（飛行中輕微明暗）→ 同色環 → 明亮白色核心
        drawOrbTrail(lctx, o.trail, o.color, 1);
        const pop = o.t < 0.1 ? 1 + 0.6 * (1 - o.t / 0.1) : 1; // 出發瞬間亮一下（不延遲出發）
        const R = 17 * pop * (1 + 0.1 * Math.sin(o.t * 22));
        const g = lctx.createRadialGradient(x, y, 0, x, y, R);
        g.addColorStop(0, hexA(o.color, 0.6));
        g.addColorStop(0.45, hexA(o.color, 0.28));
        g.addColorStop(1, hexA(o.color, 0));
        lctx.fillStyle = g;
        lctx.beginPath();
        lctx.arc(x, y, R, 0, TAU);
        lctx.fill();
        lctx.fillStyle = o.color;
        lctx.beginPath();
        lctx.arc(x, y, 6.5 * pop, 0, TAU);
        lctx.fill();
        lctx.fillStyle = '#ffffff';
        lctx.beginPath();
        lctx.arc(x, y, 3.8 * pop, 0, TAU);
        lctx.fill();
      }
      lctx.restore();
    }
    drawStrikes(now, dt);
    rafId = orbs.length || layerFx.length || strikes.length ? requestAnimationFrame(tickLayer) : 0;
    if (!rafId) lctx.clearRect(0, 0, innerWidth, innerHeight);
  }

  // ---------- 救援戰：籠子裡熟睡的海豚兄弟 + 正下方的藍色倒數條 ----------
  // st = { time, remain: 0~1 剩餘安全時間, label: 倒數文字, name: 兄弟名字,
  //        open: 0~1 救援成功（籠子升起、海豚醒來）, fail: 0~1 救援失敗（睡得更熟） }
  // 藍色倒數條不是生命值，固定畫在海豚正下方（企畫書 6.3）。
  function drawRescueCage(ctx, cx, cy, size, st) {
    const t = st.time || 0, open = st.open || 0, fail = st.fail || 0;
    const awake = open > 0.35;
    const W = size * 0.86, H = size * 0.78;
    const top = cy - H * 0.55, bottom = cy + H * 0.45;
    ctx.save();
    // 海豚（睡覺時慢慢上下浮動；救出後開心跳起）
    const hop = awake ? -Math.abs(Math.sin(t * 6)) * size * 0.08 : Math.sin(t * 1.6) * size * 0.025;
    const dx = cx, dy = cy + size * 0.04 + hop;
    drawDolphin(ctx, dx, dy, size * 0.62, awake ? -0.15 : 0.08, Math.sin(t * (awake ? 9 : 1.5)) * 0.25, false, !awake, st.slim);
    // Zzz（失敗時變大變多：睡死了）
    if (!awake) {
      const n = fail > 0 ? 5 : 3;
      for (let k = 0; k < n; k++) {
        const ph = (t * 0.45 + k / n) % 1;
        const s = size * (0.1 + 0.06 * k / n) * (1 + fail * 1.2);
        ctx.globalAlpha = Math.sin(ph * Math.PI) * (1 - open);
        ctx.font = `900 ${s}px "Arial Rounded MT Bold", sans-serif`;
        ctx.fillStyle = '#e9f6ff';
        ctx.strokeStyle = '#1d4f8f';
        ctx.lineWidth = Math.max(2, s * 0.14);
        ctx.textAlign = 'center';
        const zx = dx + size * (0.22 + ph * 0.25 + fail * 0.1), zy = dy - size * (0.18 + ph * (0.45 + fail * 0.3));
        ctx.strokeText('Z', zx, zy);
        ctx.fillText('Z', zx, zy);
      }
      ctx.globalAlpha = 1;
      // 失敗：鼻涕泡泡一脹一縮
      if (fail > 0) {
        const r = size * (0.05 + 0.07 * (0.5 + 0.5 * Math.sin(t * 2.4))) * fail;
        ctx.fillStyle = 'rgba(190,240,255,0.55)';
        ctx.strokeStyle = 'rgba(255,255,255,0.9)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(dx + size * 0.3, dy + size * 0.02, r, 0, TAU);
        ctx.fill(); ctx.stroke();
      }
    }
    // 籠子（救援成功時往上升起並淡出）
    if (open < 1) {
      ctx.save();
      ctx.globalAlpha = 1 - open;
      ctx.translate(0, -open * size * 0.9);
      const bars = 7;
      ctx.lineCap = 'round';
      // 欄杆
      const domeY = top + H * 0.14, domeR = H * 0.2;
      for (let k = 0; k < bars; k++) {
        const x = cx - W / 2 + (W * k) / (bars - 1);
        const u = Math.min(1, Math.abs(x - cx) / (W / 2));
        const y0 = domeY - domeR * Math.sqrt(1 - u * u); // 欄杆接到圓頂的弧線上
        ctx.strokeStyle = '#3a2a18';
        ctx.lineWidth = size * 0.045;
        ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, bottom); ctx.stroke();
        ctx.strokeStyle = '#c9a25a';
        ctx.lineWidth = size * 0.025;
        ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, bottom); ctx.stroke();
      }
      // 圓頂
      ctx.strokeStyle = '#3a2a18';
      ctx.lineWidth = size * 0.06;
      ctx.beginPath(); ctx.ellipse(cx, top + H * 0.14, W / 2, H * 0.2, 0, Math.PI, TAU); ctx.stroke();
      ctx.strokeStyle = '#e0b866';
      ctx.lineWidth = size * 0.035;
      ctx.beginPath(); ctx.ellipse(cx, top + H * 0.14, W / 2, H * 0.2, 0, Math.PI, TAU); ctx.stroke();
      // 吊環
      ctx.beginPath(); ctx.arc(cx, domeY - domeR - size * 0.045, size * 0.045, 0, TAU); ctx.stroke();
      // 底座
      const bg = ctx.createLinearGradient(0, bottom - 4, 0, bottom + size * 0.08);
      bg.addColorStop(0, '#e0b866'); bg.addColorStop(1, '#8a6431');
      ctx.fillStyle = bg;
      ctx.strokeStyle = '#3a2a18';
      ctx.lineWidth = 2;
      roundRectPath(ctx, cx - W / 2 - size * 0.04, bottom - size * 0.02, W + size * 0.08, size * 0.09, size * 0.03);
      ctx.fill(); ctx.stroke();
      // 大鎖
      ctx.fillStyle = '#ffd34d';
      ctx.strokeStyle = '#3a2a18';
      ctx.lineWidth = 2;
      roundRectPath(ctx, cx - size * 0.07, cy + H * 0.12, size * 0.14, size * 0.12, size * 0.025);
      ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy + H * 0.12, size * 0.045, Math.PI, TAU); ctx.stroke();
      ctx.restore();
    }
    // 救出：閃光
    if (open > 0 && open < 1) {
      ctx.globalAlpha = Math.sin(open * Math.PI) * 0.8;
      ctx.fillStyle = '#fff6c4';
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * TAU + t, r = size * (0.3 + open * 0.4);
        ctx.beginPath(); ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.8, size * 0.03, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    // 名字
    const nameY = bottom + size * 0.16;
    ctx.font = `900 ${Math.max(12, size * 0.13)}px "Arial Rounded MT Bold", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#0b2547';
    ctx.strokeText(st.name || '', cx, nameY);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(st.name || '', cx, nameY);
    // 藍色倒數條（救出後隱藏）
    if (open <= 0) {
      const bw = W * 1.05, bh = Math.max(12, size * 0.11), bx = cx - bw / 2, by = nameY + size * 0.1;
      const remain = Math.max(0, Math.min(1, st.remain));
      const danger = remain < 0.25 && fail <= 0 ? 0.5 + 0.5 * Math.sin(t * 10) : 0;
      ctx.fillStyle = 'rgba(5,20,45,0.85)';
      ctx.strokeStyle = danger ? `rgba(255,255,255,${0.6 + danger * 0.4})` : '#cdeeff';
      ctx.lineWidth = 2;
      roundRectPath(ctx, bx, by, bw, bh, bh / 2);
      ctx.fill();
      if (remain > 0) {
        const g = ctx.createLinearGradient(0, by, 0, by + bh);
        g.addColorStop(0, '#9fe4ff'); g.addColorStop(0.5, '#38a8ff'); g.addColorStop(1, '#1b5fd0');
        ctx.fillStyle = g;
        roundRectPath(ctx, bx + 2, by + 2, Math.max(bh - 4, (bw - 4) * remain), bh - 4, (bh - 4) / 2);
        ctx.fill();
      }
      roundRectPath(ctx, bx, by, bw, bh, bh / 2);
      ctx.stroke();
      if (st.label) {
        ctx.font = `900 ${bh * 0.78}px "Arial Rounded MT Bold", sans-serif`;
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#0b2547';
        ctx.fillStyle = '#ffffff';
        ctx.strokeText(st.label, cx, by + bh / 2 + 1);
        ctx.fillText(st.label, cx, by + bh / 2 + 1);
      }
    }
    ctx.restore();
  }
  // 大鯨魚頭像（對話框用）：QQ 的弟弟，體型最大、年紀最小 → 圓滾滾的大頭、大眼睛、腮紅、頭頂噴水
  // 面向左；(cx, cy) 為中心，size 約等於頭像寬度
  function drawWhale(ctx, cx, cy, size, opts = {}) {
    const t = opts.time || 0;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(size, size);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const OUT = '#16365e', lw = 0.028;
    // 噴水（頭頂）
    ctx.save();
    ctx.fillStyle = '#bfeeff';
    ctx.strokeStyle = OUT;
    ctx.lineWidth = lw * 0.7;
    ctx.beginPath();
    ctx.moveTo(-0.08, -0.26);
    ctx.quadraticCurveTo(-0.12, -0.4, -0.2, -0.44);
    ctx.quadraticCurveTo(-0.1, -0.4, -0.06, -0.33);
    ctx.quadraticCurveTo(-0.04, -0.44, 0.02, -0.47);
    ctx.quadraticCurveTo(-0.01, -0.38, -0.02, -0.33);
    ctx.quadraticCurveTo(0.04, -0.4, 0.12, -0.42);
    ctx.quadraticCurveTo(0.04, -0.34, -0.02, -0.26);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    [[-0.22, -0.46, 0.025], [0.14, -0.45, 0.02], [0.03, -0.5, 0.018]].forEach(([x, y, r]) => {
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.stroke();
    });
    ctx.restore();
    // 尾巴（右邊翹起）
    ctx.save();
    ctx.translate(0.34, -0.02);
    ctx.rotate(-0.35 + Math.sin(t * 2) * 0.08);
    ctx.beginPath();
    ctx.moveTo(0, 0.04);
    ctx.quadraticCurveTo(0.08, -0.04, 0.1, -0.16);
    ctx.quadraticCurveTo(0.14, -0.08, 0.22, -0.1);
    ctx.quadraticCurveTo(0.16, 0.0, 0.2, 0.08);
    ctx.quadraticCurveTo(0.1, 0.04, 0.02, 0.1);
    ctx.closePath();
    ctx.fillStyle = '#3f7fd6';
    ctx.fill();
    ctx.lineWidth = lw; ctx.strokeStyle = OUT; ctx.stroke();
    ctx.restore();
    // 身體（大大的圓頭）
    const body = new Path2D();
    body.moveTo(-0.42, 0.02);
    body.bezierCurveTo(-0.42, -0.3, -0.05, -0.32, 0.18, -0.2);
    body.bezierCurveTo(0.32, -0.12, 0.38, -0.02, 0.38, 0.06);
    body.bezierCurveTo(0.3, 0.26, -0.1, 0.3, -0.3, 0.22);
    body.bezierCurveTo(-0.4, 0.17, -0.42, 0.1, -0.42, 0.02);
    body.closePath();
    const g = ctx.createLinearGradient(0, -0.3, 0, 0.28);
    g.addColorStop(0, '#3f7fd6');
    g.addColorStop(0.6, '#6aa8ee');
    g.addColorStop(1, '#8fc3f5');
    ctx.fillStyle = g;
    ctx.fill(body);
    ctx.save();
    ctx.clip(body);
    // 白色肚子（有條紋）
    ctx.fillStyle = '#eef7ff';
    ctx.beginPath();
    ctx.ellipse(-0.06, 0.24, 0.36, 0.13, -0.05, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,160,210,0.6)';
    ctx.lineWidth = lw * 0.6;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(-0.3 + i * 0.12, 0.14 + i * 0.005);
      ctx.lineTo(-0.28 + i * 0.12, 0.3);
      ctx.stroke();
    }
    // 頭頂亮光
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.ellipse(-0.12, -0.2, 0.14, 0.04, -0.15, 0, TAU);
    ctx.fill();
    ctx.restore();
    ctx.lineWidth = lw; ctx.strokeStyle = OUT; ctx.stroke(body);
    // 小鰭
    ctx.beginPath();
    ctx.moveTo(0.02, 0.14);
    ctx.quadraticCurveTo(0.06, 0.26, 0.16, 0.26);
    ctx.quadraticCurveTo(0.12, 0.18, 0.1, 0.12);
    ctx.closePath();
    ctx.fillStyle = '#3f7fd6';
    ctx.fill();
    ctx.lineWidth = lw * 0.8; ctx.stroke();
    // 大眼睛（年紀最小：圓圓亮亮）
    ctx.fillStyle = '#132a4a';
    ctx.beginPath();
    ctx.ellipse(-0.22, -0.05, 0.05, 0.06, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(-0.205, -0.075, 0.02, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(-0.235, -0.03, 0.01, 0, TAU); ctx.fill();
    // 腮紅
    ctx.fillStyle = 'rgba(255,130,170,0.6)';
    ctx.beginPath();
    ctx.ellipse(-0.3, 0.05, 0.05, 0.028, 0, 0, TAU);
    ctx.fill();
    // 小嘴（微笑）
    ctx.strokeStyle = OUT;
    ctx.lineWidth = lw * 0.8;
    ctx.beginPath();
    ctx.moveTo(-0.4, 0.07);
    ctx.quadraticCurveTo(-0.34, 0.12, -0.28, 0.1);
    ctx.stroke();
    ctx.restore();
  }

  // 兄弟頭像（對話框用）：opts = { slim, sleepy }
  function drawBrother(ctx, cx, cy, size, opts = {}) {
    drawDolphin(ctx, cx, cy, size, -0.12, 0, false, !!opts.sleepy, !!opts.slim);
  }
  // QQ 對話頭像（DESIGN.md 第五十五節）：沿用海豚道具的「海水圓徽章＋QQ」辨識特徵（藍色海水、波浪、QQ 本身的造型與配色都不變），
  // 但不畫道具用的金色旋轉光芒、金框與金色閃光；外環改成海底玻璃環（半透明青藍／薄荷、上緣白色反光、內側細暗邊做出厚度、極淡柔光）。
  // size = 頭像畫布邊長
  function drawQQPortrait(ctx, cx, cy, size) {
    const R = size * 0.4;                 // 玻璃環中心半徑
    const ringW = Math.max(3, size * 0.075); // 玻璃環厚度
    const inner = R - ringW / 2 - size * 0.015; // 海水圓半徑（和玻璃環之間留一點間隔）
    ctx.save();
    // 1. 極淡的外側柔光
    const glow = ctx.createRadialGradient(cx, cy, R, cx, cy, R + ringW * 1.6);
    glow.addColorStop(0, 'rgba(141,224,192,0.28)');
    glow.addColorStop(1, 'rgba(141,224,192,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(cx, cy, R + ringW * 1.6, 0, TAU); ctx.fill();
    // 2. 海水圓徽章（原本的配色）
    const bg = ctx.createRadialGradient(cx, cy - inner * 0.3, inner * 0.1, cx, cy, inner);
    bg.addColorStop(0, '#c9f4ff');
    bg.addColorStop(0.6, '#56c2f0');
    bg.addColorStop(1, '#1d6fb8');
    ctx.fillStyle = bg;
    ctx.beginPath(); ctx.arc(cx, cy, inner, 0, TAU); ctx.fill();
    // 波浪
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, inner, 0, TAU); ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    const wy = cy + inner * 0.5;
    ctx.moveTo(cx - inner, wy);
    for (let i = 0; i <= 8; i++) ctx.lineTo(cx - inner + (i / 8) * inner * 2, wy + Math.sin(i * 1.6) * inner * 0.06);
    ctx.lineTo(cx + inner, cy + inner); ctx.lineTo(cx - inner, cy + inner); ctx.closePath(); ctx.fill();
    ctx.restore();
    // 3. 玻璃環：半透明青藍→薄荷的漸層本體
    const body = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
    body.addColorStop(0, 'rgba(225,252,255,0.85)');
    body.addColorStop(0.35, 'rgba(150,225,235,0.55)');
    body.addColorStop(0.7, 'rgba(120,210,190,0.5)');
    body.addColorStop(1, 'rgba(70,160,185,0.65)');
    ctx.strokeStyle = body;
    ctx.lineWidth = ringW;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.stroke();
    // 厚度：內緣細暗邊＋外緣細亮邊
    ctx.lineWidth = Math.max(1, size * 0.012);
    ctx.strokeStyle = 'rgba(20,80,110,0.45)';
    ctx.beginPath(); ctx.arc(cx, cy, R - ringW / 2, 0, TAU); ctx.stroke();
    ctx.strokeStyle = 'rgba(240,255,255,0.8)';
    ctx.beginPath(); ctx.arc(cx, cy, R + ringW / 2, 0, TAU); ctx.stroke();
    // 局部白色反光（左上一道弧＋右下一小點），水晶透明感
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = Math.max(1.2, ringW * 0.38);
    ctx.beginPath(); ctx.arc(cx, cy, R, Math.PI * 1.08, Math.PI * 1.42); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = Math.max(1, ringW * 0.28);
    ctx.beginPath(); ctx.arc(cx, cy, R, Math.PI * 0.18, Math.PI * 0.26); ctx.stroke();
    ctx.restore();
    // 4. QQ（造型、表情、配色不變；比道具稍小，和外環之間留出間距）
    drawDolphin(ctx, cx - size * 0.02, cy + size * 0.01, size * 0.62, -0.15, 0, false);
  }
  function roundRectPath(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }


  // ======================= 關卡進入：共用海洋泡泡轉場（DESIGN.md 第四十九節）=======================
  // 七章共用同一套流程，只換 theme（顏色、少量粒子）。獨立的全螢幕畫布 #diveFx，有自己的動畫迴圈，結束就停止並清空。
  // 流程：變暗 → 泡泡湧出 → 完全遮蔽（呼叫 onCover 切換場景，等兩格畫面讓新場景畫好）→ 泡泡散去、新場景浮現。
  // 回傳 Promise，浮現完成後 resolve。保險：超過預定時間 3 秒還沒結束就強制收尾（onCover 一定會被呼叫一次）。
  let diveActive = null;
  function playDiveTransition(o) {
    if (diveActive) return diveActive;
    const cv = document.getElementById('diveFx');
    const T = o.times, th = o.theme;
    const play = (n) => { try { if (o.sfx) o.sfx(n); } catch (e) {} };
    let covered = false;
    const cover = () => { if (covered) return; covered = true; o.onCover(); };
    if (!cv) { cover(); return Promise.resolve(); }
    const c = cv.getContext('2d');
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    let W = 0, H = 0;
    const fit = () => {
      W = window.innerWidth; H = window.innerHeight;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    cv.hidden = false; fit();
    const mobile = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || W < 700;
    const cap = o.reduced ? 0 : Math.min(mobile ? o.mobileBubbles : o.maxBubbles, Math.round(W * H / 4500) + 30);
    const t1 = T.darken, t2 = t1 + T.rise, t3 = t2 + T.cover; // 遮蔽完成的時間點
    const bubbles = [], sparks = [];
    const hexRgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
    const rgba = (h, a) => { const [r, g, b] = hexRgb(h); return `rgba(${r},${g},${b},${a})`; };
    const deep = th.water[1];
    function addBubble(big) {
      const r = big ? 50 + Math.random() * 70 : 4 + Math.pow(Math.random(), 1.6) * 40;
      const z = big ? 1 : 0.35 + Math.random() * 0.65; // 景深：小、慢、淡的在後面
      bubbles.push({
        x: Math.random() * W, y: big ? H + r : H * (0.55 + Math.random() * 0.75) + r, r, // 從畫面下半部各處湧出
        vy: -(H * (1.1 + Math.random() * 1.3) * (0.55 + z * 0.55)) * (big ? 1.3 : 1),
        sway: 8 + Math.random() * 22, ph: Math.random() * 6.28, fq: 1.5 + Math.random() * 2.5,
        col: th.bubble[Math.random() < 0.5 ? 0 : 1], a: big ? 0.35 : 0.35 + z * 0.5, big,
      });
    }
    for (let i = 0; i < (o.reduced ? 0 : th.spark.n); i++)
      sparks.push({ x: Math.random() * W, y: H * (0.2 + Math.random() * 0.9), vy: -(20 + Math.random() * 60), ph: Math.random() * 6.28, r: 1.5 + Math.random() * 2.5 });
    let spawned = 0, bigSpawned = 0;
    const bigTotal = o.reduced ? 0 : (mobile ? 2 : 3);
    function drawBubble(b, alpha) {
      const a = b.a * alpha;
      if (a <= 0.01) return;
      c.globalAlpha = a;
      c.fillStyle = rgba(b.col, b.big ? 0.10 : 0.22);
      c.beginPath(); c.arc(b.x, b.y, b.r, 0, 6.283); c.fill();
      c.lineWidth = Math.max(1, b.r * (b.big ? 0.05 : 0.12));
      c.strokeStyle = rgba(b.col, 0.85);
      c.stroke();
      c.fillStyle = 'rgba(255,255,255,0.75)'; // 高光
      c.beginPath(); c.ellipse(b.x - b.r * 0.38, b.y - b.r * 0.4, b.r * 0.22, b.r * 0.13, -0.7, 0, 6.283); c.fill();
    }
    function drawSpark(p, alpha, time) {
      const tw = 0.55 + 0.45 * Math.sin(time * 6 + p.ph);
      c.globalAlpha = alpha * tw;
      const col = th.spark.color, sh = th.spark.shape;
      if (sh === 'glint' || sh === 'crystal') {
        const R = p.r * (sh === 'glint' ? 3.2 : 2.4);
        c.strokeStyle = col; c.lineWidth = 1.3;
        c.beginPath();
        c.moveTo(p.x - R, p.y); c.lineTo(p.x + R, p.y); c.moveTo(p.x, p.y - R); c.lineTo(p.x, p.y + R);
        if (sh === 'crystal') { const d = R * 0.7; c.moveTo(p.x - d, p.y - d); c.lineTo(p.x + d, p.y + d); c.moveTo(p.x + d, p.y - d); c.lineTo(p.x - d, p.y + d); }
        c.stroke();
      }
      c.fillStyle = col;
      c.beginPath(); c.arc(p.x, p.y, sh === 'mote' ? p.r * 0.7 : p.r, 0, 6.283); c.fill();
      if (sh === 'glow' || sh === 'dot') { c.globalAlpha *= 0.35; c.beginPath(); c.arc(p.x, p.y, p.r * 3.2, 0, 6.283); c.fill(); }
    }
    const ease = (k) => k * k * (3 - 2 * k);
    const clamp01 = (k) => Math.max(0, Math.min(1, k));
    diveActive = new Promise((resolve) => {
      const start = performance.now();
      let last = start, revealStart = null, waitFrames = 0, raf = 0, done = false;
      const total = t3 + T.reveal;
      const finish = () => {
        if (done) return; done = true;
        cancelAnimationFrame(raf); clearTimeout(guard); window.removeEventListener('resize', fit);
        cover(); // 保險：無論如何都要切換到關卡
        bubbles.length = 0; sparks.length = 0;
        c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height);
        cv.width = cv.height = 1; cv.hidden = true;
        diveActive = null; resolve();
      };
      const guard = setTimeout(finish, (total + 3) * 1000);
      window.addEventListener('resize', fit);
      play('diveDown');
      let bubSnd = false, arrSnd = false;
      function frame(now) {
        if (done) return;
        const dt = Math.min(0.05, (now - last) / 1000); last = now;
        const el = (now - start) / 1000;
        // 遮蔽完成：切換場景，等兩格畫面讓新場景（棋盤、怪物）畫好再開始浮現
        if (el >= t3 && !covered) { cover(); waitFrames = 2; }
        if (covered && revealStart == null) { if (waitFrames-- <= 0) revealStart = now; }
        const rk = revealStart == null ? 0 : clamp01((now - revealStart) / 1000 / T.reveal);
        if (rk >= 1) { finish(); return; }
        if (el >= t1 && !bubSnd) { bubSnd = true; play('diveBubbles'); }
        if (revealStart != null && !arrSnd) { arrSnd = true; play('diveArrive'); }
        // 泡泡：湧出階段逐漸增加，遮蔽階段補到上限，浮現階段不再生成
        if (el >= t1 && revealStart == null) {
          const want = Math.round(cap * clamp01((el - t1) / (T.rise + T.cover * 0.5)));
          while (spawned < want) { addBubble(false); spawned++; }
          const wantBig = Math.round(bigTotal * clamp01((el - t1) / T.rise));
          while (bigSpawned < wantBig) { addBubble(true); bigSpawned++; }
        }
        for (const b of bubbles) { b.y += b.vy * dt; b.ph += b.fq * dt; }
        for (let i = bubbles.length - 1; i >= 0; i--) if (bubbles[i].y < -bubbles[i].r * 2) bubbles.splice(i, 1);
        for (const p of sparks) { p.y += p.vy * dt; p.x += Math.sin(p.ph + el * 2) * 10 * dt; }
        // 畫面：變暗層（保留一點海水色）＋海水遮蔽層（泡泡湧出時漸增，遮蔽階段到 100%）
        const darkA = revealStart == null ? 0.5 * ease(clamp01(el / t1)) : 0.5 * (1 - ease(rk));
        const fillA = revealStart == null ? ease(clamp01((el - t1) / (T.rise + T.cover))) : 1 - ease(clamp01(rk / 0.7));
        c.setTransform(dpr, 0, 0, dpr, 0, 0);
        c.globalCompositeOperation = 'source-over';
        c.globalAlpha = 1;
        c.clearRect(0, 0, W, H);
        if (darkA > 0) { c.globalAlpha = darkA; c.fillStyle = deep; c.fillRect(0, 0, W, H); }
        if (fillA > 0) {
          const g = c.createLinearGradient(0, 0, 0, H);
          g.addColorStop(0, th.water[0]); g.addColorStop(1, th.water[1]);
          c.globalAlpha = fillA; c.fillStyle = g; c.fillRect(0, 0, W, H);
        }
        // 章節額外光效：第 6 章紅色警示光（只在上方角落、很淡）、第 7 章紫色光暈呼吸
        const fxA = revealStart == null ? clamp01((el - t1) / T.rise) : 1 - rk;
        if (th.glow && fxA > 0) {
          c.globalCompositeOperation = 'lighter';
          if (th.glow === 'alert') {
            const pulse = 0.5 + 0.5 * Math.sin(el * 7);
            for (const x of [0, W]) {
              const g = c.createRadialGradient(x, 0, 0, x, 0, Math.max(W, H) * 0.45);
              g.addColorStop(0, 'rgba(255,40,40,0.28)'); g.addColorStop(1, 'rgba(255,40,40,0)');
              c.globalAlpha = fxA * (0.35 + 0.4 * pulse); c.fillStyle = g; c.fillRect(0, 0, W, H);
            }
          } else if (th.glow === 'breath') {
            const br = 0.5 + 0.5 * Math.sin(el * 3.2);
            const g = c.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.6);
            g.addColorStop(0, 'rgba(170,90,255,0.35)'); g.addColorStop(1, 'rgba(170,90,255,0)');
            c.globalAlpha = fxA * (0.4 + 0.45 * br); c.fillStyle = g; c.fillRect(0, 0, W, H);
          }
          c.globalCompositeOperation = 'source-over';
        }
        const bubA = revealStart == null ? 1 : 1 - ease(rk);
        for (const b of bubbles) if (!b.big) { const xs = b.x + Math.sin(b.ph) * b.sway; const x0 = b.x; b.x = xs; drawBubble(b, bubA); b.x = x0; }
        c.globalCompositeOperation = (th.spark.shape === 'glow' || th.spark.shape === 'glint') ? 'lighter' : 'source-over';
        for (const p of sparks) drawSpark(p, fxA * 0.9, el);
        c.globalCompositeOperation = 'source-over';
        for (const b of bubbles) if (b.big) { const x0 = b.x; b.x += Math.sin(b.ph) * b.sway; drawBubble(b, bubA); b.x = x0; } // 鏡頭前的大泡泡畫在最上層
        c.globalAlpha = 1;
        raf = requestAnimationFrame(frame);
      }
      raf = requestAnimationFrame(frame);
    });
    return diveActive;
  }
  const diveBusy = () => !!diveActive;


  // ======================= 結算面板的海豚 QQ 剪影（DESIGN.md 第一百零二節）=======================
  // 用現有的 QQ 海豚美術（drawDolphin）每格畫到暫存畫布，整個填成單一淡色當剪影（尾巴擺動 wag 每格不同，所以不快取）。
  // (x, y) = 中心；L = 身長（CSS 像素）；angle = 身體傾斜；face = 面向（1 向右、−1 向左，中間值 = 轉身中變窄）；dpr = 畫布倍率
  const qqSil = { cv: null };
  function drawQQSilhouette(ctx, x, y, L, angle, wag, face, color, dpr = 1) {
    const S = Math.ceil(L * 1.7 * dpr);
    if (!qqSil.cv) qqSil.cv = document.createElement('canvas');
    const c = qqSil.cv;
    if (c.width !== S) { c.width = S; c.height = S; }
    const g = c.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, S, S);
    drawDolphin(g, S / 2, S / 2, L * dpr, 0, wag, false, false, false);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = color;
    g.fillRect(0, 0, S, S);
    g.globalCompositeOperation = 'source-over';
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(face, 1);
    ctx.rotate(angle);
    ctx.drawImage(c, -S / dpr / 2, -S / dpr / 2, S / dpr, S / dpr);
    ctx.restore();
  }

  // ======================= 遠方生物剪影（DESIGN.md 第五十節）=======================
  // 用現有怪物美術（drawMonster）先畫一次到暫存畫布，整個填成單一暗色、稍微模糊，當作剪影圖；之後每格只要貼圖，很省。
  // 畫在 #bgSwimmers（頁面背景之上、所有介面之下、不攔截操作）。不進怪物資料、不參與任何判定。
  // game.js 每格呼叫 stepSwimmers(dt, opts)：opts = { mode: 'menu'|'game'|'quiet'|'off', chapter, cfg }
  //   menu：偶爾出現；game：低頻；quiet（玩家操作中／大量特效）：不再生成新的、現有的變淡；off（結算面板、轉場、離開）：淡出並停止。
  const swim = { list: [], cv: null, ctx: null, W: 0, H: 0, timer: 6, chapter: 0, sprites: {}, dirty: false, alpha: 1 };
  function swimSprite(type, size, color) {
    const key = type + '|' + size + '|' + color;
    if (swim.sprites[key]) return swim.sprites[key];
    const S = Math.ceil(size * 2.4 * Math.max(1, (MONSTERS[type] || {}).scale || 1)); // 美術本身放大的怪物（頭目等）畫布跟著加大，不被裁切
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d');
    try { drawMonster(g, type, S / 2, S / 2, size, { time: 0, portrait: true, noShadow: true }); } catch (e) {} // portrait：不畫頭目名牌與血條
    g.globalCompositeOperation = 'source-in'; // 只留輪廓，整個填成剪影色
    g.fillStyle = color;
    g.fillRect(0, 0, S, S);
    // 柔化邊緣：用模糊再疊一次（不支援 filter 的瀏覽器就維持清楚的輪廓）
    const out = document.createElement('canvas');
    out.width = out.height = S;
    const o = out.getContext('2d');
    if ('filter' in o) o.filter = `blur(${Math.max(1, size * 0.025).toFixed(1)}px)`;
    o.drawImage(c, 0, 0);
    swim.sprites[key] = out;
    return out;
  }
  function swimFit() {
    const W = window.innerWidth, H = window.innerHeight;
    if (W === swim.W && H === swim.H) return;
    swim.W = W; swim.H = H;
    swim.cv.width = W; swim.cv.height = H; // 剪影本來就模糊，用 1 倍解析度即可
  }
  // 抽選（第七十一節）：各章 species（每種權重 1）＋怪物池（整池權重 cfg.pool.w，依等級比例分配、同等級平分）。
  //   最近 recent 種不重複；上一隻是頭目就不再抽頭目。
  //   先抽、再看放不放得下：佔用量（maxLoad − 畫面上的）不夠時，這隻「保留」起來，等前面的游走再出場，期間不放別的 → 大型怪物出現時自動少放小型的。
  const swimRecent = [];
  let swimLastTier = '';
  function swimPick(theme, pool, cfg) {
    const P = cfg.pool;
    const build = (useRecent) => {
      const cand = [];
      for (const sp of theme.species) {
        if (!sp.school && pool && pool.some((it) => it.type === sp.type)) continue; // 單隻、又在怪物池裡的（例如第 4 章的燈籠魚、巨型水母）交給怪物池，才有正確的體型等級
        if (!useRecent || !swimRecent.includes(sp.type)) cand.push({ w: 1, sp, tier: 'normal', load: 1 });
      }
      if (P && pool && pool.length) {
        const list = [];
        for (const it of pool) {
          const tr = P.tiers[it.tier] || P.tiers.normal;
          if (it.tier === 'rare' && swimLastTier === 'rare') continue;
          if (useRecent && swimRecent.includes(it.type)) continue;
          list.push({ it, tr });
        }
        // 各等級佔整池的比例固定（tiers.w），同等級內平分；池裡沒有的等級不補給別的等級（第 7 章幾乎沒有普通怪，頭目也不會因此變多）
        const cnt = {};
        for (const it of pool) cnt[it.tier] = (cnt[it.tier] || 0) + 1;
        for (const c of list) cand.push({ w: c.tr.w / cnt[c.it.tier] * P.w, it: c.it, tier: c.it.tier, load: c.tr.load, tr: c.tr });
      }
      return cand;
    };
    let cand = build(true);
    if (!cand.length) cand = build(false);
    if (!cand.length) return null;
    let r = Math.random() * cand.reduce((a, c) => a + c.w, 0);
    let pick = cand[cand.length - 1];
    for (const c of cand) { r -= c.w; if (r <= 0) { pick = c; break; } }
    if (pick.it) { // 怪物池：體型＝普通怪基準 × 等級倍率 ×（原本美術倍率限制在 artClamp 內）÷ 原本美術倍率
      const k = (MONSTERS[pick.it.type] || {}).scale || 1;
      const kc = Math.min(P.artClamp[1], Math.max(P.artClamp[0], k));
      const f = pick.tr.scale * kc / k, dm = pick.tr.durMul || 1;
      pick.sp = { type: pick.it.type, size: [P.size[0] * f, P.size[1] * f], dur: [P.dur[0] * dm, P.dur[1] * dm] };
    }
    swimRecent.push(pick.sp.type);
    // 不重複的種數：最多 recent 種，但不超過候選種類的三分之一（種類少的章節若排除太多，剩下的會幾乎都是頭目）
    const kinds = new Set([...theme.species.map((x) => x.type), ...((pool || []).map((x) => x.type))]).size;
    const keep = Math.max(1, Math.min(P ? P.recent : 3, Math.floor(kinds / 3)));
    while (swimRecent.length > keep) swimRecent.shift();
    swimLastTier = pick.tier;
    return pick;
  }
  function spawnSwimmer(theme, pool, cfg, room) {
    if (!swim.pending) swim.pending = swimPick(theme, pool, cfg);
    const pick = swim.pending;
    if (!pick || pick.load > room + 1e-6) return; // 放不下：保留到下次
    swim.pending = null;
    const sp = pick.sp;
    const W = swim.W, H = swim.H;
    const dir = Math.random() < 0.5 ? 1 : -1;
    const size = sp.size[0] + Math.random() * (sp.size[1] - sp.size[0]);
    const n = sp.school || 1;
    const sprite = swimSprite(sp.type, Math.round(size), theme.color);
    const band = sp.band || [0.08, 0.34]; // 預設走上方遠景，少穿過棋盤
    // 高度：試 5 個位置，選離畫面上其他剪影最遠的，避免疊在一起
    let y = 0, bestD = -1;
    for (let tr = 0; tr < 5; tr++) {
      const yy = H * (band[0] + Math.random() * (band[1] - band[0]));
      const d = swim.list.reduce((m, o) => Math.min(m, Math.abs(o.y - yy)), Infinity);
      if (d > bestD) { bestD = d; y = yy; }
    }
    const dur = sp.dur[0] + Math.random() * (sp.dur[1] - sp.dur[0]);
    const span = W + sprite.width * 2 + (n > 1 ? size * 4 : 0);
    const members = [];
    for (let i = 0; i < n; i++) members.push({ dx: -i * size * (0.9 + Math.random() * 0.5) * dir, dy: (Math.random() - 0.5) * size * 1.6, ph: Math.random() * 6.28 });
    swim.list.push({
      sprite, size, dir, y, members, t: 0, dur,
      x0: dir > 0 ? -sprite.width : W + sprite.width, vx: dir * span / dur,
      flip: (sp.faceRight ? 1 : -1) * dir < 0, // 美術預設朝左；往右游就左右翻轉
      alpha: sp.alpha || theme.alpha, bob: sp.bob || 6, fade: 0,
      type: sp.type, tier: pick.tier, load: pick.load,
    });
  }
  function stepSwimmers(dt, o) {
    if (!swim.cv) { swim.cv = document.getElementById('bgSwimmers'); if (!swim.cv) return; swim.ctx = swim.cv.getContext('2d'); }
    const cfg = o.cfg, theme = cfg && cfg.themes[o.chapter];
    if (o.chapter !== swim.chapter) { swim.list.length = 0; swim.chapter = o.chapter; swim.pending = null; swim.timer = 3 + Math.random() * 4; swim.dirty = true; } // 換章：清掉上一章的剪影
    const mode = o.mode;
    // 整體透明度：quiet 時壓低、off 時淡出到 0
    const targetA = mode === 'off' ? 0 : mode === 'quiet' ? cfg.quietAlpha : 1;
    swim.alpha += (targetA - swim.alpha) * Math.min(1, dt / 0.6);
    if (mode === 'off' && swim.alpha < 0.02) {
      if (swim.list.length || swim.dirty) { swim.list.length = 0; swim.ctx.clearRect(0, 0, swim.W, swim.H); swim.dirty = false; }
      return;
    }
    // 生成：同時最多 cfg.max 隻（一群魚算一隻），每隻之間留安靜空檔
    if (theme && (mode === 'game' || mode === 'menu')) {
      swim.timer -= dt;
      if (swim.timer <= 0) {
        const load = swim.list.reduce((a, s) => a + (s.load || 1), 0);
        const room = (cfg.maxLoad || cfg.max) - load;
        if (swim.list.length < cfg.max) { swimFit(); spawnSwimmer(theme, o.pool, cfg, room); }
        const gap = mode === 'menu' ? cfg.menuGap : cfg.gameGap;
        swim.timer = gap[0] + Math.random() * (gap[1] - gap[0]);
      }
    }
    if (!swim.list.length) { if (swim.dirty) { swim.ctx.clearRect(0, 0, swim.W, swim.H); swim.dirty = false; } return; }
    swimFit();
    const c = swim.ctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, swim.W, swim.H);
    for (let i = swim.list.length - 1; i >= 0; i--) {
      const s = swim.list[i];
      s.t += dt;
      const k = s.t / s.dur;
      if (k >= 1) { swim.list.splice(i, 1); continue; }
      const edge = Math.min(1, k / 0.12, (1 - k) / 0.12); // 進出畫面時淡入淡出，不會突然出現或消失
      const x = s.x0 + s.vx * s.t;
      for (const m of s.members) {
        const bx = x + m.dx, by = s.y + m.dy + Math.sin(s.t * 1.6 + m.ph) * s.bob;
        const sway = Math.sin(s.t * 2.4 + m.ph) * 0.035; // 身體輕微擺動
        c.save();
        c.globalAlpha = s.alpha * edge * swim.alpha;
        c.translate(bx, by);
        c.rotate(sway);
        c.scale(s.flip ? -1 : 1, 1 + Math.sin(s.t * 4.8 + m.ph) * 0.025);
        c.drawImage(s.sprite, -s.sprite.width / 2, -s.sprite.height / 2);
        c.restore();
      }
    }
    swim.dirty = true;
    if (!swim.list.length) { c.clearRect(0, 0, swim.W, swim.H); swim.dirty = false; }
  }
  const swimmerCount = () => swim.list.length;
  const swimmerList = () => swim.list.map((s) => ({ type: s.type, tier: s.tier, size: Math.round(s.size), w: s.sprite.width, y: Math.round(s.y) })); // 測試用

  return {
    setPaused, // 戰鬥暫停（第六十三節）
    COLOR_COUNT,
    palette,
    drawBoard,
    drawPiece,
    spawnClear,
    spawnSpecial,
    updateAndDrawEffects,
    drawFloatText,
    drawPlayerHitText,
    drawComboText,
    // 打怪第一階段
    MONSTERS,
    drawMonsterBackdrop,
    backdropGroundY,
    backdropGroundTop,
    drawMonster,
    monsterBounds,      // 怪物圖實際顯示範圍（快取）
    monsterHudOffset,   // 頭上 UI 距中心的高度（自動避開圖案）
    hudRowAbove,        // 頭上 UI 圖示列高出血條多少像素
    nameplateHeight,    // 頭目名牌高度（像素）
    spawnDamageNumber,
    spawnCoinDrop,
    updateAndDrawMonsterEffects,
    spawnOrb,
    spawnHitPulse,
    playDiveTransition, diveBusy, stepSwimmers, swimmerCount, swimmerList,
    // 打怪第二階段
    spawnUpgradeEffect,
    flushOrbs,
    spawnDeathFall,
    spawnBubbleBurst,
    spawnDolphinStrike,
    drawRescueCage,
    drawBrother,
    drawQQPortrait,     // QQ 對話頭像（玻璃外環，第五十五節）
    drawQQSilhouette,   // 結算面板的 QQ 剪影（第一百零二節）
    drawWhale,
    spawnBrotherCameo,
    cameoActive,
    spawnRocketBoom,
    spawnShellBurst,
    hitFxActive,        // 還有光點在飛或命中特效在播（怪物死亡流程等它播完）
  };
})();
