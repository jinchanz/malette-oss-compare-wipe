function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function addSubtleGrain(ctx, w, h, amount = 10, seedOffset = 0) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  let s = (0x9e3779b9 ^ seedOffset) >>> 0;
  for (let i = 0; i < d.length; i += 4) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const n = (((s >>> 24) & 0xff) / 255 - 0.5) * amount;
    d[i] = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);
}

function paintStudioRelightPair() {
  const w = 960;
  const h = 1200;

  const render = (lit) => {
    const canvas = makeCanvas(w, h);
    const c = canvas.getContext('2d');

    // Architectural studio wall backdrop
    const wall = c.createLinearGradient(0, 0, w, h * 0.78);
    if (lit) {
      wall.addColorStop(0, '#2a221c');
      wall.addColorStop(0.42, '#4a3829');
      wall.addColorStop(0.75, '#1e1918');
      wall.addColorStop(1, '#101014');
    } else {
      wall.addColorStop(0, '#495059');
      wall.addColorStop(0.5, '#525a64');
      wall.addColorStop(1, '#414750');
    }
    c.fillStyle = wall;
    c.fillRect(0, 0, w, h);

    // Subtle warm sunbeam falloff across upper right wall in After
    if (lit) {
      const beam = c.createRadialGradient(w * 0.78, h * 0.14, 30, w * 0.68, h * 0.28, w * 0.85);
      beam.addColorStop(0, 'rgba(255, 211, 140, 0.58)');
      beam.addColorStop(0.32, 'rgba(235, 165, 88, 0.28)');
      beam.addColorStop(1, 'rgba(0, 0, 0, 0)');
      c.fillStyle = beam;
      c.fillRect(0, 0, w, h);
    }

    // Recessed travertine arch alcove
    const drawArchPath = (x, y, aw, ah) => {
      const r = aw / 2;
      c.beginPath();
      c.moveTo(x, y + ah);
      c.lineTo(x, y + r);
      c.arc(x + r, y + r, r, Math.PI, 0, false);
      c.lineTo(x + aw, y + ah);
      c.closePath();
    };

    c.save();
    drawArchPath(146, 132, 668, 760);
    const alcoveGrad = c.createLinearGradient(146, 132, 814, 892);
    if (lit) {
      alcoveGrad.addColorStop(0, '#161316');
      alcoveGrad.addColorStop(0.45, '#2b201b');
      alcoveGrad.addColorStop(0.88, '#664933');
      alcoveGrad.addColorStop(1, '#9f6e44');
    } else {
      alcoveGrad.addColorStop(0, '#3e444c');
      alcoveGrad.addColorStop(0.6, '#484f58');
      alcoveGrad.addColorStop(1, '#3b4149');
    }
    c.fillStyle = alcoveGrad;
    c.fill();
    c.lineWidth = 4;
    c.strokeStyle = lit ? 'rgba(255, 214, 152, 0.30)' : 'rgba(215, 224, 236, 0.14)';
    c.stroke();
    c.restore();

    // Inner ribbed fluting inside the arch for tactile architectural shadow depth
    c.save();
    drawArchPath(146, 132, 668, 760);
    c.clip();
    for (let i = 0; i < 16; i++) {
      const fx = 166 + i * 42;
      const flute = c.createLinearGradient(fx, 0, fx + 34, 0);
      if (lit) {
        flute.addColorStop(0, 'rgba(0, 0, 0, 0.24)');
        flute.addColorStop(0.55, 'rgba(255, 212, 148, 0.08)');
        flute.addColorStop(1, 'rgba(0, 0, 0, 0.34)');
      } else {
        flute.addColorStop(0, 'rgba(0, 0, 0, 0.06)');
        flute.addColorStop(0.5, 'rgba(255, 255, 255, 0.05)');
        flute.addColorStop(1, 'rgba(0, 0, 0, 0.08)');
      }
      c.fillStyle = flute;
      c.fillRect(fx, 132, 34, 760);
    }

    // Diagonal window gobo slash in After
    if (lit) {
      c.fillStyle = 'rgba(255, 216, 150, 0.18)';
      c.beginPath();
      c.moveTo(490, 110);
      c.lineTo(840, 290);
      c.lineTo(840, 610);
      c.lineTo(290, 892);
      c.lineTo(140, 892);
      c.closePath();
      c.fill();
    }
    c.restore();

    // Stone studio plinth tabletop
    const tableY = 850;
    const tableGrad = c.createLinearGradient(0, tableY, 0, h);
    if (lit) {
      tableGrad.addColorStop(0, '#5a4332');
      tableGrad.addColorStop(0.18, '#2d221b');
      tableGrad.addColorStop(1, '#121012');
    } else {
      tableGrad.addColorStop(0, '#596069');
      tableGrad.addColorStop(0.24, '#474e56');
      tableGrad.addColorStop(1, '#32373e');
    }
    c.fillStyle = tableGrad;
    c.fillRect(0, tableY, w, h - tableY);

    // Table edge specular bevel
    c.fillStyle = lit ? 'rgba(255, 214, 152, 0.34)' : 'rgba(220, 226, 235, 0.12)';
    c.fillRect(0, tableY, w, 3);

    // Cast shadows onto tabletop (soft ambient in Before, crisp angled warm-edge shadow in After)
    c.save();
    c.filter = lit ? 'blur(14px)' : 'blur(26px)';
    c.fillStyle = lit ? 'rgba(10, 6, 4, 0.72)' : 'rgba(20, 24, 30, 0.28)';
    c.beginPath();
    c.ellipse(lit ? 280 : 345, 922, lit ? 195 : 135, 28, -0.04, 0, Math.PI * 2);
    c.fill();
    c.beginPath();
    c.ellipse(lit ? 430 : 500, 916, lit ? 185 : 120, 30, 0.03, 0, Math.PI * 2);
    c.fill();
    c.beginPath();
    c.ellipse(lit ? 635 : 680, 926, lit ? 115 : 85, 22, 0, 0, Math.PI * 2);
    c.fill();
    c.restore();

    // Sculptural travertine cylinder pedestal centered LEFT of focal hero (flanks mid split)
    const cylX = 196;
    const cylW = 136;
    const cylTop = 488;
    const cylBot = 908;
    const cylGrad = c.createLinearGradient(cylX, 0, cylX + cylW, 0);
    if (lit) {
      cylGrad.addColorStop(0, '#2a2220');
      cylGrad.addColorStop(0.28, '#553f32');
      cylGrad.addColorStop(0.68, '#d4a373');
      cylGrad.addColorStop(0.90, '#ffe0b2');
      cylGrad.addColorStop(1, '#f4c58a');
    } else {
      cylGrad.addColorStop(0, '#626870');
      cylGrad.addColorStop(0.45, '#767c84');
      cylGrad.addColorStop(0.85, '#6d737b');
      cylGrad.addColorStop(1, '#5d636b');
    }
    c.fillStyle = cylGrad;
    c.fillRect(cylX, cylTop, cylW, cylBot - cylTop);
    c.beginPath();
    c.ellipse(cylX + cylW / 2, cylBot, cylW / 2, 22, 0, 0, Math.PI * 2);
    c.fill();

    // Cylinder top cap
    const capGrad = c.createRadialGradient(cylX + cylW * 0.72, cylTop - 4, 8, cylX + cylW / 2, cylTop, cylW * 0.6);
    if (lit) {
      capGrad.addColorStop(0, '#fff0d6');
      capGrad.addColorStop(0.5, '#d7a878');
      capGrad.addColorStop(1, '#684e3c');
    } else {
      capGrad.addColorStop(0, '#858b93');
      capGrad.addColorStop(1, '#6a7078');
    }
    c.fillStyle = capGrad;
    c.beginPath();
    c.ellipse(cylX + cylW / 2, cylTop, cylW / 2, 22, 0, 0, Math.PI * 2);
    c.fill();

    // Large matte ceramic sphere straddling top-center axis (directly across x = 50%)
    const spX = 480;
    const spY = 368;
    const spR = 112;
    const spGrad = c.createRadialGradient(
      lit ? spX + 48 : spX - 18,
      lit ? spY - 42 : spY - 26,
      lit ? 8 : 20,
      spX,
      spY,
      spR * 1.15,
    );
    if (lit) {
      spGrad.addColorStop(0, '#fff7e8');
      spGrad.addColorStop(0.28, '#f0c694');
      spGrad.addColorStop(0.62, '#8b6043');
      spGrad.addColorStop(0.88, '#261b18');
      spGrad.addColorStop(1, '#3b4a62');
    } else {
      spGrad.addColorStop(0, '#8e959d');
      spGrad.addColorStop(0.6, '#707780');
      spGrad.addColorStop(1, '#555c65');
    }
    c.fillStyle = spGrad;
    c.beginPath();
    c.arc(spX, spY, spR, 0, Math.PI * 2);
    c.fill();

    // Hero terracotta vase centered directly across x = 50% (480px) so split bisects same object
    c.save();
    c.beginPath();
    c.moveTo(382, 916);
    c.bezierCurveTo(356, 772, 378, 636, 422, 558);
    c.lineTo(426, 492);
    c.lineTo(534, 492);
    c.lineTo(538, 558);
    c.bezierCurveTo(582, 636, 604, 772, 578, 916);
    c.closePath();
    const vaseGrad = c.createLinearGradient(362, 0, 598, 0);
    if (lit) {
      vaseGrad.addColorStop(0, '#2a1612');
      vaseGrad.addColorStop(0.24, '#5a2d1f');
      vaseGrad.addColorStop(0.62, '#c86f46');
      vaseGrad.addColorStop(0.86, '#ffbd80');
      vaseGrad.addColorStop(1, '#ffe5c2');
    } else {
      vaseGrad.addColorStop(0, '#625e60');
      vaseGrad.addColorStop(0.5, '#7c7678');
      vaseGrad.addColorStop(1, '#635f61');
    }
    c.fillStyle = vaseGrad;
    c.fill();
    c.restore();

    // Vase rim opening
    c.fillStyle = lit ? '#22120e' : '#4a4a4e';
    c.beginPath();
    c.ellipse(480, 492, 54, 13, 0, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = lit ? 'rgba(255, 224, 178, 0.72)' : 'rgba(210, 214, 220, 0.25)';
    c.lineWidth = 2.5;
    c.stroke();

    // Brushed brass reflective accent orb (right foreground balancing pedestal)
    const orbX = 682;
    const orbY = 858;
    const orbR = 62;
    const orbGrad = c.createRadialGradient(
      lit ? orbX + 24 : orbX - 10,
      lit ? orbY - 22 : orbY - 14,
      lit ? 5 : 14,
      orbX,
      orbY,
      orbR * 1.1,
    );
    if (lit) {
      orbGrad.addColorStop(0, '#fffdf2');
      orbGrad.addColorStop(0.22, '#f9d37a');
      orbGrad.addColorStop(0.55, '#b67d2e');
      orbGrad.addColorStop(0.84, '#362312');
      orbGrad.addColorStop(1, '#859cc0');
    } else {
      orbGrad.addColorStop(0, '#96968e');
      orbGrad.addColorStop(0.6, '#767670');
      orbGrad.addColorStop(1, '#585854');
    }
    c.fillStyle = orbGrad;
    c.beginPath();
    c.arc(orbX, orbY, orbR, 0, Math.PI * 2);
    c.fill();

    // Warm caustic reflection streak on table from brass orb
    if (lit) {
      const caustic = c.createRadialGradient(572, 910, 6, 560, 912, 118);
      caustic.addColorStop(0, 'rgba(255, 222, 148, 0.50)');
      caustic.addColorStop(0.45, 'rgba(240, 175, 86, 0.16)');
      caustic.addColorStop(1, 'rgba(0, 0, 0, 0)');
      c.fillStyle = caustic;
      c.fillRect(420, 845, 320, 140);
    }

    // Subtle lens vignette for After
    if (lit) {
      const vig = c.createRadialGradient(w * 0.54, h * 0.48, w * 0.28, w * 0.5, h * 0.5, h * 0.72);
      vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
      vig.addColorStop(1, 'rgba(6, 7, 12, 0.46)');
      c.fillStyle = vig;
      c.fillRect(0, 0, w, h);
    }

    addSubtleGrain(c, w, h, lit ? 9 : 13, lit ? 101 : 202);
    return canvas.toDataURL('image/jpeg', 0.92);
  };

  return {
    id: 'studio',
    label: 'Studio Relight',
    aspect: '4:5',
    beforeLabel: 'Flat Raw',
    afterLabel: 'Relit 3400K',
    beforeSrc: render(false),
    afterSrc: render(true),
  };
}

function paintCinemaGradePair() {
  const w = 1280;
  const h = 800;

  const render = (graded) => {
    const canvas = makeCanvas(w, h);
    const c = canvas.getContext('2d');

    const sky = c.createLinearGradient(0, 0, 0, 510);
    if (graded) {
      sky.addColorStop(0, '#050914');
      sky.addColorStop(0.45, '#0f1f3a');
      sky.addColorStop(0.80, '#1f3654');
      sky.addColorStop(1, '#4c3234');
    } else {
      sky.addColorStop(0, '#444b55');
      sky.addColorStop(0.55, '#59616c');
      sky.addColorStop(1, '#686b6e');
    }
    c.fillStyle = sky;
    c.fillRect(0, 0, w, h);

    // Horizon sunset glow
    const sun = c.createRadialGradient(w * 0.62, 465, 18, w * 0.62, 465, 420);
    if (graded) {
      sun.addColorStop(0, 'rgba(255, 196, 124, 0.72)');
      sun.addColorStop(0.35, 'rgba(235, 118, 72, 0.36)');
      sun.addColorStop(1, 'rgba(0, 0, 0, 0)');
    } else {
      sun.addColorStop(0, 'rgba(175, 175, 172, 0.25)');
      sun.addColorStop(1, 'rgba(0, 0, 0, 0)');
    }
    c.fillStyle = sun;
    c.fillRect(0, 120, w, 460);

    // Skyline architectural blocks
    const towers = [
      [34, 210, 148, 300, 18],
      [204, 154, 162, 356, 22],
      [392, 248, 122, 262, 16],
      [540, 112, 176, 398, 24],
      [742, 194, 154, 316, 20],
      [924, 138, 148, 372, 18],
      [1098, 220, 148, 290, 22],
    ];

    for (const [bx, by, bw, bh, seed] of towers) {
      c.fillStyle = graded ? '#0a1222' : '#4a5058';
      c.fillRect(bx, by, bw, bh);
      // Warm rim strip on side facing sunset
      c.fillStyle = graded ? 'rgba(255, 176, 108, 0.16)' : 'rgba(200, 204, 210, 0.08)';
      c.fillRect(bx + bw - 3, by, 3, bh);

      const cols = Math.floor((bw - 24) / 22);
      const rows = Math.floor((bh - 30) / 28);
      for (let r = 0; r < rows; r++) {
        for (let col = 0; col < cols; col++) {
          const hash = (r * 11 + col * 17 + seed) % 13;
          if (hash < 4) continue;
          if (graded) {
            c.fillStyle = hash % 3 === 0 ? '#ffd890' : hash % 3 === 1 ? '#80ddff' : '#ffb86e';
          } else {
            c.fillStyle = hash % 2 === 0 ? '#8c9094' : '#7b8086';
          }
          c.fillRect(bx + 14 + col * 22, by + 18 + r * 28, 11, 14);
        }
      }
    }

    // Wet reflective boulevard foreground
    const road = c.createLinearGradient(0, 505, 0, h);
    if (graded) {
      road.addColorStop(0, '#101828');
      road.addColorStop(0.28, '#0b1220');
      road.addColorStop(1, '#06080f');
    } else {
      road.addColorStop(0, '#4f545c');
      road.addColorStop(1, '#3e4248');
    }
    c.fillStyle = road;
    c.fillRect(0, 505, w, h - 505);

    // Anamorphic streetlamp & water reflections
    const streaks = [
      [120, 515, 42, 230, graded ? 'rgba(92, 205, 255, 0.34)' : 'rgba(145, 150, 156, 0.14)'],
      [290, 512, 68, 250, graded ? 'rgba(255, 184, 96, 0.42)' : 'rgba(155, 155, 150, 0.16)'],
      [625, 512, 92, 265, graded ? 'rgba(255, 142, 82, 0.48)' : 'rgba(165, 160, 156, 0.16)'],
      [840, 514, 58, 240, graded ? 'rgba(84, 214, 255, 0.32)' : 'rgba(148, 152, 158, 0.14)'],
      [1015, 512, 74, 255, graded ? 'rgba(255, 204, 118, 0.42)' : 'rgba(155, 155, 150, 0.14)'],
    ];
    for (const [sx, sy, sw, sh, color] of streaks) {
      const g = c.createLinearGradient(0, sy, 0, sy + sh);
      g.addColorStop(0, color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      for (let k = 0; k < 18; k++) {
        const y = sy + k * (sh / 18);
        const wobble = Math.sin(k * 1.4 + sx) * (graded ? 12 : 4);
        const wSpan = sw * (1 - k * 0.032);
        c.fillRect(sx - wSpan / 2 + wobble, y, wSpan, 7);
      }
    }

    // Crisp boardwalk rail silhouette
    c.fillStyle = graded ? '#080c15' : '#3a3f46';
    c.fillRect(0, 502, w, 8);
    c.fillStyle = graded ? 'rgba(255, 214, 142, 0.38)' : 'rgba(195, 200, 206, 0.18)';
    c.fillRect(0, 502, w, 2);

    addSubtleGrain(c, w, h, graded ? 8 : 11, graded ? 303 : 404);
    return canvas.toDataURL('image/jpeg', 0.92);
  };

  return {
    id: 'cinema',
    label: 'Cinema Grade',
    aspect: '16:10',
    beforeLabel: 'Log Flat',
    afterLabel: 'Teal & Amber',
    beforeSrc: render(false),
    afterSrc: render(true),
  };
}

function paintMacroPrismPair() {
  const w = 1000;
  const h = 1000;

  const render = (vivid) => {
    const canvas = makeCanvas(w, h);
    const c = canvas.getContext('2d');

    const bg = c.createRadialGradient(w * 0.45, h * 0.35, 60, w * 0.5, h * 0.5, w * 0.78);
    if (vivid) {
      bg.addColorStop(0, '#184033');
      bg.addColorStop(0.55, '#0c221d');
      bg.addColorStop(1, '#050d0c');
    } else {
      bg.addColorStop(0, '#5a635e');
      bg.addColorStop(0.6, '#48504c');
      bg.addColorStop(1, '#39403c');
    }
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);

    // Sweeping botanical leaf blades
    const drawLeaf = (cx, cy, len, width, angle, c1, c2) => {
      c.save();
      c.translate(cx, cy);
      c.rotate(angle);
      const lg = c.createLinearGradient(0, -width, 0, width);
      lg.addColorStop(0, c1);
      lg.addColorStop(0.5, c2);
      lg.addColorStop(1, c1);
      c.fillStyle = lg;
      c.beginPath();
      c.moveTo(0, 0);
      c.bezierCurveTo(len * 0.28, -width, len * 0.72, -width * 0.7, len, 0);
      c.bezierCurveTo(len * 0.72, width * 0.7, len * 0.28, width, 0, 0);
      c.closePath();
      c.fill();
      c.strokeStyle = vivid ? 'rgba(182, 245, 198, 0.32)' : 'rgba(205, 212, 208, 0.14)';
      c.lineWidth = 2.5;
      c.beginPath();
      c.moveTo(14, 0);
      c.lineTo(len - 20, 0);
      c.stroke();
      c.restore();
    };

    drawLeaf(110, 810, 620, 118, -0.78, vivid ? '#0f3626' : '#4f5852', vivid ? '#2d7d57' : '#68716b');
    drawLeaf(280, 910, 640, 110, -1.08, vivid ? '#0b2b1e' : '#4a524d', vivid ? '#226b48' : '#616a64');
    drawLeaf(850, 860, 560, 98, -2.35, vivid ? '#10382a' : '#505854', vivid ? '#338a62' : '#6a726d');

    // Optical glass triangular prism center
    c.save();
    c.beginPath();
    c.moveTo(500, 190);
    c.lineTo(768, 728);
    c.lineTo(232, 728);
    c.closePath();
    const prism = c.createLinearGradient(250, 210, 740, 730);
    if (vivid) {
      prism.addColorStop(0, 'rgba(218, 248, 255, 0.34)');
      prism.addColorStop(0.45, 'rgba(255, 214, 130, 0.24)');
      prism.addColorStop(0.75, 'rgba(92, 205, 255, 0.20)');
      prism.addColorStop(1, 'rgba(255, 165, 92, 0.30)');
    } else {
      prism.addColorStop(0, 'rgba(210, 214, 216, 0.16)');
      prism.addColorStop(1, 'rgba(160, 166, 168, 0.14)');
    }
    c.fillStyle = prism;
    c.fill();
    c.lineWidth = vivid ? 4 : 2;
    c.strokeStyle = vivid ? 'rgba(255, 248, 224, 0.85)' : 'rgba(210, 216, 216, 0.36)';
    c.stroke();

    // Inner prism facet bevel
    c.beginPath();
    c.moveTo(500, 190);
    c.lineTo(548, 728);
    c.lineWidth = vivid ? 2.5 : 1.5;
    c.strokeStyle = vivid ? 'rgba(255, 232, 168, 0.58)' : 'rgba(200, 206, 208, 0.2)';
    c.stroke();
    c.restore();

    // Refracted spectral fan rays (crisp high-contrast difference in Vivid)
    if (vivid) {
      const bands = [
        ['rgba(255, 118, 102, 0.36)', 0],
        ['rgba(255, 196, 86, 0.42)', 26],
        ['rgba(130, 238, 162, 0.34)', 52],
        ['rgba(88, 202, 255, 0.36)', 78],
      ];
      for (const [color, offset] of bands) {
        c.fillStyle = color;
        c.beginPath();
        c.moveTo(596, 465 + offset * 0.4);
        c.lineTo(1000, 560 + offset * 1.45);
        c.lineTo(1000, 594 + offset * 1.45);
        c.lineTo(596, 480 + offset * 0.4);
        c.closePath();
        c.fill();
      }
      // Incoming warm white ray
      c.strokeStyle = 'rgba(255, 252, 232, 0.85)';
      c.lineWidth = 8;
      c.beginPath();
      c.moveTo(0, 610);
      c.lineTo(368, 468);
      c.stroke();
    }

    // Crisp specular dew droplets
    const drops = [
      [340, 640, 22],
      [675, 598, 17],
      [285, 420, 14],
      [740, 412, 19],
    ];
    for (const [dx, dy, r] of drops) {
      const dg = c.createRadialGradient(dx - r * 0.32, dy - r * 0.34, 1, dx, dy, r);
      if (vivid) {
        dg.addColorStop(0, '#ffffff');
        dg.addColorStop(0.28, 'rgba(220, 252, 238, 0.88)');
        dg.addColorStop(0.75, 'rgba(42, 118, 92, 0.42)');
        dg.addColorStop(1, 'rgba(255, 232, 168, 0.72)');
      } else {
        dg.addColorStop(0, '#bfc5c2');
        dg.addColorStop(0.6, '#7b827f');
        dg.addColorStop(1, '#585f5c');
      }
      c.fillStyle = dg;
      c.beginPath();
      c.arc(dx, dy, r, 0, Math.PI * 2);
      c.fill();
    }

    addSubtleGrain(c, w, h, vivid ? 8 : 12, vivid ? 505 : 606);
    return canvas.toDataURL('image/jpeg', 0.92);
  };

  return {
    id: 'prism',
    label: 'Macro Prism',
    aspect: '1:1',
    beforeLabel: 'Overcast',
    afterLabel: 'Refracted',
    beforeSrc: render(false),
    afterSrc: render(true),
  };
}

export function createOfflineSamples() {
  return [paintStudioRelightPair(), paintCinemaGradePair(), paintMacroPrismPair()];
}
