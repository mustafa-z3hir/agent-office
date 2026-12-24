// Pixel-art office world geometry, stations, waypoints, and environment renderer
// Virtual pixel resolution: 480 x 288 (16:9.6 crisp retro pixel scale)

window.OfficeMap = (() => {
  const WORLD_W = 480;
  const WORLD_H = 288;

  // Named stations agents can walk to
  const STATIONS = {
    // Dev Desks (Coding)
    desk_0: { x: 64,  y: 122, zone: 'desk', label: 'Kodlama Masası #1', facing: 'up' },
    desk_1: { x: 128, y: 122, zone: 'desk', label: 'Kodlama Masası #2', facing: 'up' },
    desk_2: { x: 64,  y: 184, zone: 'desk', label: 'Kodlama Masası #3', facing: 'up' },
    desk_3: { x: 128, y: 184, zone: 'desk', label: 'Kodlama Masası #4', facing: 'up' },

    // Server / Terminal Room
    server_0: { x: 222, y: 116, zone: 'server', label: 'Sunucu Konsolu', facing: 'up' },
    server_1: { x: 266, y: 116, zone: 'server', label: 'Terminal Rack', facing: 'up' },

    // Library / Research
    library_0: { x: 356, y: 114, zone: 'library', label: 'Kütüphane Rafı', facing: 'up' },
    library_1: { x: 416, y: 124, zone: 'library', label: 'Araştırma Masası', facing: 'up' },

    // Strategy / Whiteboard & Meeting
    whiteboard_0: { x: 224, y: 186, zone: 'whiteboard', label: 'Strateji Tahtası', facing: 'up' },
    meeting_0:    { x: 266, y: 204, zone: 'meeting', label: 'Toplantı Masası', facing: 'left' },

    // IDLE STATIONS (Boşta kalınca yapılacak aktiviteler!)
    idle_coffee:      { x: 356, y: 192, zone: 'lounge', idleType: 'coffee',      label: 'Kahve Barı', facing: 'up' },
    idle_arcade:      { x: 438, y: 192, zone: 'lounge', idleType: 'arcade',      label: 'Retro Arcade', facing: 'up' },
    idle_couch_0:     { x: 368, y: 248, zone: 'lounge', idleType: 'nap',         label: 'Dinlenme Koltuğu', facing: 'down' },
    idle_couch_1:     { x: 400, y: 248, zone: 'lounge', idleType: 'nap',         label: 'Dinlenme Koltuğu', facing: 'down' },
    idle_plant_0:     { x: 30,  y: 244, zone: 'lounge', idleType: 'plant',       label: 'Ofis Bitkisi', facing: 'left' },
    idle_plant_1:     { x: 312, y: 244, zone: 'lounge', idleType: 'plant',       label: 'Salon Bitkisi', facing: 'right' },
    idle_window_0:    { x: 96,  y: 72,  zone: 'lounge', idleType: 'window',      label: 'Şehir Penceresi', facing: 'up' },
    idle_window_1:    { x: 386, y: 72,  zone: 'lounge', idleType: 'window',      label: 'Panoramik Cam', facing: 'up' },
    idle_water_0:     { x: 320, y: 194, zone: 'lounge', idleType: 'watercooler', label: 'Su Sebili', facing: 'right' },
    idle_water_1:     { x: 334, y: 202, zone: 'lounge', idleType: 'watercooler', label: 'Su Sebili Sohbet', facing: 'left' },
  };

  // Main corridor Y lanes so agents walk cleanly without clipping walls
  const HALLWAY_Y = 148;
  const LOWER_HALL_Y = 224;

  function buildPath(fromX, fromY, toX, toY) {
    const pts = [];
    // If staying very close, go direct
    if (Math.hypot(toX - fromX, toY - fromY) < 42) {
      pts.push({ x: toX, y: toY });
      return pts;
    }
    // Route via nearest hallway
    const laneY = (fromY > 195 && toY > 195) ? LOWER_HALL_Y : HALLWAY_Y;
    pts.push({ x: fromX, y: laneY });
    pts.push({ x: toX, y: laneY });
    pts.push({ x: toX, y: toY });
    return pts;
  }

  // Stars & skyline buildings pre-generated for consistency
  const STARS = Array.from({ length: 42 }, (_, i) => ({
    x: (i * 37 + 11) % WORLD_W,
    y: 4 + ((i * 19) % 24),
    phase: i * 0.7,
  }));

  const BUILDINGS = [
    { x: 8, w: 28, h: 36 }, { x: 40, w: 22, h: 28 }, { x: 66, w: 34, h: 42 },
    { x: 106, w: 24, h: 30 }, { x: 136, w: 30, h: 38 }, { x: 172, w: 26, h: 25 },
    { x: 204, w: 36, h: 40 }, { x: 246, w: 24, h: 32 }, { x: 276, w: 32, h: 36 },
    { x: 314, w: 26, h: 29 }, { x: 346, w: 34, h: 41 }, { x: 386, w: 28, h: 33 },
    { x: 420, w: 30, h: 39 }, { x: 454, w: 22, h: 27 },
  ];

  function drawSkyline(ctx, t, skyMode) {
    // Window band: y = 0..48
    let grad = ctx.createLinearGradient(0, 0, 0, 48);
    if (skyMode === 'day') {
      grad.addColorStop(0, '#38bdf8');
      grad.addColorStop(1, '#bae6fd');
    } else if (skyMode === 'sunset') {
      grad.addColorStop(0, '#312e81');
      grad.addColorStop(0.55, '#be185d');
      grad.addColorStop(1, '#fb923c');
    } else {
      grad.addColorStop(0, '#070b18');
      grad.addColorStop(1, '#172554');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, WORLD_W, 50);

    // Stars (night/sunset) or drifting clouds (day)
    if (skyMode !== 'day') {
      for (const s of STARS) {
        const twinkle = 0.4 + 0.6 * Math.abs(Math.sin(t * 2 + s.phase));
        ctx.fillStyle = `rgba(255,255,255,${twinkle.toFixed(2)})`;
        ctx.fillRect(s.x, s.y, 1, 1);
      }
      // Moon
      ctx.fillStyle = skyMode === 'sunset' ? '#fed7aa' : '#fef08a';
      ctx.fillRect(422, 8, 8, 8);
      ctx.fillStyle = skyMode === 'sunset' ? '#4c1d95' : '#0c142c';
      ctx.fillRect(425, 8, 5, 5);
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      for (let i = 0; i < 5; i++) {
        const cx = ((t * 4 + i * 105) % (WORLD_W + 40)) - 20;
        const cy = 8 + (i % 3) * 7;
        ctx.fillRect(Math.floor(cx), cy, 18, 5);
        ctx.fillRect(Math.floor(cx) + 4, cy - 3, 10, 4);
      }
    }

    // City Silhouette Buildings
    for (let i = 0; i < BUILDINGS.length; i++) {
      const b = BUILDINGS[i];
      const by = 48 - b.h;
      ctx.fillStyle = skyMode === 'day' ? '#64748b' : skyMode === 'sunset' ? '#1e1b4b' : '#0f172a';
      ctx.fillRect(b.x, by, b.w, b.h);
      ctx.fillStyle = skyMode === 'day' ? '#475569' : '#1e293b';
      ctx.fillRect(b.x, by, b.w, 2);

      // Building windows
      for (let wy = by + 5; wy < 44; wy += 6) {
        for (let wx = b.x + 4; wx < b.x + b.w - 4; wx += 5) {
          const lit = ((wx * 7 + wy * 13 + i) % 5) !== 0;
          if (!lit) continue;
          if (skyMode === 'day') {
            ctx.fillStyle = '#cbd5e1';
          } else {
            ctx.fillStyle = ((wx + wy) % 3 === 0) ? '#38bdf8' : '#fde047';
          }
          ctx.fillRect(wx, wy, 2, 3);
        }
      }
    }

    // Moving skyline traffic lights / drone specks
    for (let i = 0; i < 4; i++) {
      const lx = ((t * (14 + i * 5) + i * 120) % WORLD_W);
      ctx.fillStyle = i % 2 === 0 ? '#38bdf8' : '#fb7185';
      ctx.fillRect(Math.floor(lx), 44 - (i % 2) * 3, 3, 1);
    }

    // Window mullions / frame
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, WORLD_W, 4);
    ctx.fillRect(0, 46, WORLD_W, 6);
    for (let x = 0; x <= WORLD_W; x += 80) {
      ctx.fillRect(x, 0, 4, 50);
    }
    // Wall below window
    ctx.fillStyle = '#253149';
    ctx.fillRect(0, 52, WORLD_W, 12);
    ctx.fillStyle = '#1a2336';
    ctx.fillRect(0, 62, WORLD_W, 2);
  }

  function drawFloors(ctx) {
    // Base warm slate office floor
    ctx.fillStyle = '#1b2333';
    ctx.fillRect(0, 64, WORLD_W, WORLD_H - 64);

    // Subtle tile grid
    ctx.fillStyle = 'rgba(255,255,255,0.022)';
    for (let y = 64; y < WORLD_H; y += 16) {
      for (let x = 0; x < WORLD_W; x += 16) {
        if (((x / 16) + (y / 16)) % 2 === 0) {
          ctx.fillRect(x, y, 16, 16);
        }
      }
    }

    // Zone 1: Dev Area (left: x 8..180, y 72..220) — subtle cool carpet
    ctx.fillStyle = '#1e293d';
    ctx.fillRect(12, 74, 166, 140);
    ctx.strokeStyle = '#2c3d5c';
    ctx.lineWidth = 1;
    ctx.strokeRect(12.5, 74.5, 165, 139);

    // Zone 2: Server Room (center-top: x 192..300, y 74..134) — dark tech tiles
    ctx.fillStyle = '#101724';
    ctx.fillRect(192, 74, 106, 62);
    ctx.strokeStyle = '#1e3a5f';
    ctx.strokeRect(192.5, 74.5, 105, 61);

    // Zone 3: Library (top-right: x 312..468, y 74..136) — warm wood floor
    ctx.fillStyle = '#2c221e';
    ctx.fillRect(312, 74, 156, 62);
    ctx.fillStyle = '#362924';
    for (let y = 76; y < 134; y += 6) {
      ctx.fillRect(312, y, 156, 2);
    }

    // Zone 4: War Room / Whiteboard (center-bottom: x 192..300, y 162..226)
    ctx.fillStyle = '#192634';
    ctx.fillRect(192, 162, 106, 62);

    // Zone 5: Lounge & Café (bottom-right: x 312..468, y 162..276) — cozy rug
    ctx.fillStyle = '#261e30';
    ctx.fillRect(312, 162, 156, 114);
    // Cozy woven rug under couch
    ctx.fillStyle = '#3b243f';
    ctx.fillRect(344, 228, 92, 38);
    ctx.strokeStyle = '#7e4a87';
    ctx.strokeRect(346.5, 230.5, 87, 33);

    // Room Labels (crisp pixel tags on floor)
    ctx.font = 'bold 7px monospace';
    ctx.fillStyle = 'rgba(148,163,184,0.55)';
    ctx.fillText('DEV ALANI', 18, 84);
    ctx.fillText('SUNUCU ODASI', 198, 84);
    ctx.fillText('KÜTÜPHANE', 318, 84);
    ctx.fillText('STRATEJİ', 198, 172);
    ctx.fillText('DİNLENME & KAFE', 318, 172);
  }

  function drawDesk(ctx, x, y, occupied, t) {
    // Desk body
    ctx.fillStyle = '#334155';
    ctx.fillRect(x - 22, y - 22, 44, 16);
    ctx.fillStyle = '#475569';
    ctx.fillRect(x - 22, y - 22, 44, 3);
    // Legs
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(x - 20, y - 6, 3, 6);
    ctx.fillRect(x + 17, y - 6, 3, 6);

    // Dual Monitors
    const drawMon = (mx, my) => {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(mx, my, 16, 11);
      ctx.fillStyle = occupied ? '#0b2942' : '#111827';
      ctx.fillRect(mx + 1, my + 1, 14, 8);
      if (occupied) {
        // Animated code lines
        const shift = Math.floor(t * 5) % 4;
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(mx + 2, my + 2 + (shift % 2), 8, 1);
        ctx.fillStyle = '#34d399';
        ctx.fillRect(mx + 2, my + 4, 11, 1);
        ctx.fillStyle = '#a78bfa';
        ctx.fillRect(mx + 4, my + 6, 6, 1);
      } else {
        // Screensaver dot
        const sx = mx + 2 + (Math.floor(t * 6) % 10);
        ctx.fillStyle = '#334155';
        ctx.fillRect(sx, my + 4, 2, 2);
      }
      // Stand
      ctx.fillStyle = '#64748b';
      ctx.fillRect(mx + 7, my + 11, 2, 2);
    };
    drawMon(x - 18, y - 30);
    drawMon(x + 2, y - 30);

    // Keyboard & mug
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(x - 8, y - 14, 16, 4);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(x + 13, y - 15, 4, 4);

    // Chair
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(x - 6, y - 2, 12, 8);
    ctx.fillStyle = '#334155';
    ctx.fillRect(x - 5, y - 1, 10, 4);
  }

  function drawServerRoom(ctx, t, activeServer) {
    // 4 server racks along top of server room
    for (let i = 0; i < 4; i++) {
      const rx = 200 + i * 24;
      const ry = 84;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(rx, ry, 18, 24);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(rx + 1, ry + 1, 16, 22);
      // Rack blades & blinking LEDs
      for (let b = 0; b < 4; b++) {
        ctx.fillStyle = '#090e1a';
        ctx.fillRect(rx + 2, ry + 3 + b * 5, 14, 3);
        const blink = ((Math.floor(t * (activeServer ? 9 : 3)) + i * 3 + b) % 3) === 0;
        ctx.fillStyle = blink ? (activeServer ? '#f59e0b' : '#34d399') : '#14532d';
        ctx.fillRect(rx + 13, ry + 4 + b * 5, 2, 1);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(rx + 3, ry + 4 + b * 5, 2, 1);
      }
    }
  }

  function drawLibrary(ctx) {
    // 3 bookshelves
    const bookColors = ['#ef4444', '#38bdf8', '#f59e0b', '#10b981', '#a855f7', '#ec4899'];
    for (let i = 0; i < 3; i++) {
      const bx = 322 + i * 44;
      const by = 82;
      ctx.fillStyle = '#5c3a21';
      ctx.fillRect(bx, by, 34, 24);
      ctx.fillStyle = '#3d2514';
      ctx.fillRect(bx + 2, by + 3, 30, 8);
      ctx.fillRect(bx + 2, by + 13, 30, 8);
      // Little colorful books
      for (let k = 0; k < 9; k++) {
        ctx.fillStyle = bookColors[(i * 5 + k) % bookColors.length];
        ctx.fillRect(bx + 3 + k * 3, by + 4, 2, 7);
        ctx.fillStyle = bookColors[(i * 3 + k + 2) % bookColors.length];
        ctx.fillRect(bx + 3 + k * 3, by + 14, 2, 7);
      }
    }
    // Reading table
    ctx.fillStyle = '#6b4423';
    ctx.fillRect(398, 114, 38, 14);
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(408, 117, 10, 7); // open book
  }

  function drawWarRoom(ctx, t) {
    // Whiteboard
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(200, 170, 48, 22);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(202, 172, 44, 18);
    // Flowchart scribbles
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(206, 175, 10, 5);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(226, 175, 10, 5);
    ctx.fillStyle = '#10b981';
    ctx.fillRect(216, 183, 12, 5);
    ctx.fillStyle = '#334155';
    ctx.fillRect(216, 177, 10, 1);

    // Meeting table
    ctx.fillStyle = '#334155';
    ctx.fillRect(256, 194, 34, 22);
    ctx.fillStyle = '#475569';
    ctx.fillRect(258, 196, 30, 18);
    // Hologram / laptop pulse in center
    const glow = 0.5 + 0.5 * Math.sin(t * 3);
    ctx.fillStyle = `rgba(56, 189, 248, ${0.35 + glow * 0.45})`;
    ctx.fillRect(269, 202, 8, 6);
  }

  function drawLounge(ctx, t) {
    // Watercooler (x: 318, y: 180)
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(318, 182, 10, 14);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(319, 175, 8, 8);
    ctx.fillStyle = '#bae6fd';
    ctx.fillRect(321, 177, 2, 4);

    // Coffee Bar & Espresso Machine (x: 340..380, y: 176)
    ctx.fillStyle = '#5c3a21';
    ctx.fillRect(342, 178, 38, 14);
    ctx.fillStyle = '#7c4f2b';
    ctx.fillRect(342, 178, 38, 3);
    // Espresso machine
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(350, 169, 14, 11);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(352, 173, 10, 5);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(361, 170, 2, 2);
    // Rising coffee steam
    const sy = Math.floor(t * 8) % 6;
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.fillRect(356, 166 - sy, 1, 2);
    ctx.fillRect(358, 164 - ((sy + 3) % 6), 1, 2);

    // Retro Arcade Machine (x: 428, y: 168)
    ctx.fillStyle = '#4c1d95';
    ctx.fillRect(428, 168, 22, 26);
    ctx.fillStyle = '#7c3aed';
    ctx.fillRect(430, 170, 18, 4);
    // Animated game screen
    ctx.fillStyle = '#090d16';
    ctx.fillRect(431, 175, 16, 11);
    const gx = 433 + Math.floor(Math.sin(t * 4) * 5 + 5);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(gx, 182, 3, 2);
    ctx.fillStyle = '#fb7185';
    ctx.fillRect(434, 177, 3, 2);
    ctx.fillStyle = '#34d399';
    ctx.fillRect(441, 178, 3, 2);
    // Joystick
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(435, 188, 2, 2);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(441, 188, 2, 2);

    // Cozy Sofa (x: 354..418, y: 238)
    ctx.fillStyle = '#9f1239';
    ctx.fillRect(354, 238, 62, 18);
    ctx.fillStyle = '#be123c';
    ctx.fillRect(358, 240, 26, 12);
    ctx.fillRect(386, 240, 26, 12);
    ctx.fillStyle = '#881337';
    ctx.fillRect(354, 236, 62, 5); // backrest

    // Cat Bed (x: 158, y: 244)
    ctx.fillStyle = '#92400e';
    ctx.fillRect(150, 244, 22, 14);
    ctx.fillStyle = '#fde68a';
    ctx.fillRect(153, 247, 16, 8);
  }

  function drawPlant(ctx, x, y) {
    // Pot
    ctx.fillStyle = '#b45309';
    ctx.fillRect(x - 5, y - 4, 10, 8);
    ctx.fillStyle = '#d97706';
    ctx.fillRect(x - 6, y - 6, 12, 3);
    // Leaves
    ctx.fillStyle = '#15803d';
    ctx.fillRect(x - 8, y - 14, 6, 8);
    ctx.fillRect(x + 2, y - 13, 6, 7);
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(x - 4, y - 18, 8, 12);
    ctx.fillStyle = '#4ade80';
    ctx.fillRect(x - 2, y - 16, 3, 4);
  }

  function drawEnvironment(ctx, t, skyMode, occupiedZones) {
    drawSkyline(ctx, t, skyMode);
    drawFloors(ctx);

    // Draw 4 Dev Desks
    drawDesk(ctx, 64, 122, occupiedZones.has('desk_0'), t);
    drawDesk(ctx, 128, 122, occupiedZones.has('desk_1'), t);
    drawDesk(ctx, 64, 184, occupiedZones.has('desk_2'), t);
    drawDesk(ctx, 128, 184, occupiedZones.has('desk_3'), t);

    drawServerRoom(ctx, t, occupiedZones.has('server_0') || occupiedZones.has('server_1'));
    drawLibrary(ctx);
    drawWarRoom(ctx, t);
    drawLounge(ctx, t);

    // Potted Plants
    drawPlant(ctx, 22, 246);
    drawPlant(ctx, 322, 248);
    drawPlant(ctx, 456, 256);
    drawPlant(ctx, 184, 80);
  }

  return {
    WORLD_W,
    WORLD_H,
    STATIONS,
    buildPath,
    drawEnvironment,
  };
})();
