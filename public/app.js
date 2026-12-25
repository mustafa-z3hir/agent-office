// Antigravity Agent HQ — Live SSE + Hybrid/Demo Simulation + Rich Idle Life Engine

(() => {
  const canvas = document.getElementById('officeCanvas');
  const ctx = canvas.getContext('2d');
  const { WORLD_W, WORLD_H, STATIONS, buildPath, drawEnvironment } = window.OfficeMap;
  const { getPalette, drawAgent, drawBubble, drawCat, drawParticles } = window.PixelSprites;

  // UI elements
  const liveDot = document.getElementById('liveDot');
  const connectionBadge = document.getElementById('connectionBadge');
  const statsPill = document.getElementById('statsPill');
  const agentListEl = document.getElementById('agentList');
  const agentCountEl = document.getElementById('agentCount');
  const activityFeedEl = document.getElementById('activityFeed');
  const sidebarEl = document.getElementById('sidebar');
  const inspectorEl = document.getElementById('inspector');

  let mode = 'hybrid'; // 'hybrid' | 'live' | 'demo'
  let skyMode = 'night'; // 'night' | 'sunset' | 'day'
  let selectedAgentId = null;
  let liveAgentsRaw = [];
  let agentsMap = new Map(); // id -> runtime visual agent
  let particles = [];
  let feedItems = [];
  let demoCounter = 1;

  // Office Cat ("Mırnav")
  const cat = {
    x: 160,
    y: 250,
    tx: 160,
    ty: 250,
    sleeping: false,
    timer: 4,
  };

  // Fun Turkish idle activities when an agent has no active task
  const IDLE_CATALOG = [
    { station: 'idle_coffee',   idleType: 'coffee',      bubbles: ['☕ Bi kahve iyi gider', '☕ Espresso doluyor...', '☕ Kafein yükleniyor'], particle: '☕', color: '#fde68a' },
    { station: 'idle_arcade',   idleType: 'arcade',      bubbles: ['🕹️ High score geliyor!', '🕹️ Retro mola!', '🕹️ Boss kesiyorum'], particle: '♪', color: '#c084fc' },
    { station: 'idle_couch_0',  idleType: 'nap',         bubbles: ['💤 Azıcık kestireyim...', '💤 Uyku modu aktif', '💤 5 dk şekerleme'], particle: 'Z', color: '#93c5fd' },
    { station: 'idle_couch_1',  idleType: 'nap',         bubbles: ['💤 Koltuk çok rahat', '💤 Şarj oluyorum...'], particle: 'z', color: '#93c5fd' },
    { station: 'idle_plant_0',  idleType: 'plant',       bubbles: ['🪴 Bitkiler susamış', '🪴 Ofise yeşil lazım'], particle: '💧', color: '#38bdf8' },
    { station: 'idle_plant_1',  idleType: 'plant',       bubbles: ['🪴 Çiçekleri suluyorum', '🪴 Yapraklar parladı'], particle: '💧', color: '#38bdf8' },
    { station: 'idle_window_0', idleType: 'window',      bubbles: ['🌃 Manzara güzelmiş', '🌃 Şehir ışıkları harika', '🌃 Yeni fikirler geliyor'], particle: '✦', color: '#fef08a' },
    { station: 'idle_window_1', idleType: 'window',      bubbles: ['🌃 Dışarıyı izliyorum', '🌃 Hava nasıl acaba?'], particle: '✦', color: '#fef08a' },
    { station: 'idle_water_0',  idleType: 'watercooler', bubbles: ['💬 Tokenlar bugün ucuz', '💬 Bug kalmadı valla', '💧 Su molası'], particle: '💬', color: '#6ee7b7' },
    { station: 'idle_water_1',  idleType: 'watercooler', bubbles: ['💬 Refactor bitti mi?', '💬 Prompt çok netti'], particle: '💬', color: '#6ee7b7' },
    { station: 'pet_cat',       idleType: 'pet_cat',     bubbles: ['🐱 Gel pisi pisi', '❤️ Mırnav çok tatlı', '🐱 Kedi sevme molası'], particle: '♥', color: '#fb7185' },
  ];

  // Demo tasks for simulated subagents
  const DEMO_TASKS = [
    { activity: 'coding',      zone: 'desk',       bubble: 'Kodluyor: App.tsx',         tool: 'edit_file' },
    { activity: 'coding',      zone: 'desk',       bubble: 'CSS animasyon yazıyor',     tool: 'write_file' },
    { activity: 'terminal',    zone: 'server',     bubble: 'Testleri çalıştırıyor...',  tool: 'run_command' },
    { activity: 'terminal',    zone: 'server',     bubble: 'Build alıyor (vite)',       tool: 'run_command' },
    { activity: 'researching', zone: 'library',    bubble: 'API dokümanı okuyor',       tool: 'read_file' },
    { activity: 'researching', zone: 'library',    bubble: 'Web araştırması yapıyor',   tool: 'search_web' },
    { activity: 'planning',    zone: 'whiteboard', bubble: 'Mimari plan çıkarıyor',     tool: 'update_steps' },
    { activity: 'delegating',  zone: 'meeting',    bubble: 'Alt ajanları koordine ediyor', tool: 'invoke_subagent' },
  ];

  const DEMO_ROSTER = [
    { id: 'demo-coder',    name: 'Kodlayıcı Ajan',   shortName: 'Kodlayıcı',  role: 'Frontend Subagent', paletteIdx: 1, model: 'gemini-flash' },
    { id: 'demo-research', name: 'Araştırmacı Ajan', shortName: 'Araştırmacı',role: 'Research Subagent', paletteIdx: 2, model: 'gemini-flash' },
    { id: 'demo-tester',   name: 'Test & DevOps',    shortName: 'Test/CI',    role: 'QA Subagent',       paletteIdx: 3, model: 'gemini-pro' },
    { id: 'demo-designer', name: 'UI Tasarımcı',     shortName: 'Tasarımcı',  role: 'Design Subagent',   paletteIdx: 4, model: 'gemini-neon' },
  ];

  function pushFeed(agentName, text, kind = 'work') {
    const now = new Date();
    const ts = now.toTimeString().slice(0, 8);
    feedItems.unshift({ ts, agentName, text, kind });
    if (feedItems.length > 35) feedItems.pop();
    renderFeed();
  }

  function renderFeed() {
    activityFeedEl.innerHTML = feedItems.map(item => `
      <div class="feed-item ${item.kind}">
        <span class="feed-time">${item.ts}</span>
        <strong>${escapeHtml(item.agentName)}</strong>: ${escapeHtml(item.text)}
      </div>
    `).join('');
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }

  function pickStationForZone(zone, agentId) {
    const keys = Object.keys(STATIONS).filter(k => STATIONS[k].zone === zone && !STATIONS[k].idleType);
    if (!keys.length) return 'desk_0';
    // Prefer unoccupied station
    const taken = new Set();
    for (const a of agentsMap.values()) {
      if (a.id !== agentId && a.stationKey) taken.add(a.stationKey);
    }
    const free = keys.filter(k => !taken.has(k));
    const pool = free.length ? free : keys;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function assignIdleActivity(agent) {
    const taken = new Set();
    for (const a of agentsMap.values()) {
      if (a.id !== agent.id && a.stationKey) taken.add(a.stationKey);
    }
    const options = IDLE_CATALOG.filter(o => o.station === 'pet_cat' || !taken.has(o.station));
    const pick = options[Math.floor(Math.random() * options.length)] || IDLE_CATALOG[0];

    agent.idleType = pick.idleType;
    agent.idleParticle = pick.particle;
    agent.idleParticleColor = pick.color;
    agent.bubble = pick.bubbles[Math.floor(Math.random() * pick.bubbles.length)];
    agent.idleTimer = 9 + Math.random() * 8;

    if (pick.station === 'pet_cat') {
      agent.stationKey = 'pet_cat';
      const tx = Math.max(24, Math.min(WORLD_W - 24, cat.x + 12));
      const ty = Math.max(76, Math.min(WORLD_H - 18, cat.y));
      agent.path = buildPath(agent.x, agent.y, tx, ty);
      agent.facing = 'left';
      agent.zoneLabel = 'Ofis Kedisi (Mırnav)';
    } else {
      agent.stationKey = pick.station;
      const st = STATIONS[pick.station];
      agent.path = buildPath(agent.x, agent.y, st.x, st.y);
      agent.facing = st.facing;
      agent.zoneLabel = st.label;
    }
    pushFeed(agent.shortName || agent.name, agent.bubble, 'idle');
  }

  function moveAgentToZone(agent, zone) {
    const stKey = pickStationForZone(zone, agent.id);
    const st = STATIONS[stKey];
    agent.stationKey = stKey;
    agent.idleType = null;
    agent.zoneLabel = st.label;
    agent.facing = st.facing;
    agent.path = buildPath(agent.x, agent.y, st.x, st.y);
  }

  function ensureDemoAgents() {
    for (const d of DEMO_ROSTER) {
      if (agentsMap.has(d.id)) continue;
      const startIdle = Math.random() < 0.45;
      const ag = {
        id: d.id,
        name: d.name,
        shortName: d.shortName,
        role: d.role,
        source: 'demo',
        isPrimary: false,
        model: d.model,
        tokens: Math.floor(4000 + Math.random() * 28000),
        activity: startIdle ? 'idle' : 'coding',
        zone: startIdle ? 'lounge' : 'desk',
        bubble: startIdle ? 'Boşta' : 'Hazırlanıyor...',
        userGoal: 'Simüle edilen alt ajan (Demo/Hibrit)',
        recentTools: [],
        palette: getPalette(d.paletteIdx),
        hasHeadphones: d.paletteIdx % 2 === 1,
        x: 240 + (Math.random() - 0.5) * 60,
        y: 148,
        path: [],
        moving: false,
        facing: 'down',
        seed: Math.random() * 100,
        demoTimer: 5 + Math.random() * 10,
        idleTimer: 0,
      };
      agentsMap.set(ag.id, ag);
      if (startIdle) {
        assignIdleActivity(ag);
      } else {
        assignRandomDemoTask(ag);
      }
    }
  }

  function assignRandomDemoTask(ag) {
    const task = DEMO_TASKS[Math.floor(Math.random() * DEMO_TASKS.length)];
    ag.activity = task.activity;
    ag.zone = task.zone;
    ag.bubble = task.bubble;
    ag.tokens += Math.floor(300 + Math.random() * 1800);
    ag.recentTools.unshift({ name: task.tool, at: new Date().toISOString() });
    ag.recentTools = ag.recentTools.slice(0, 8);
    ag.demoTimer = 10 + Math.random() * 10;
    moveAgentToZone(ag, task.zone);
    pushFeed(ag.shortName, task.bubble, task.zone === 'server' ? 'server' : 'work');
  }

  function syncAgentsWithMode() {
    // 1. Live agents
    const activeLiveIds = new Set();
    if (mode === 'live' || mode === 'hybrid') {
      liveAgentsRaw.forEach((raw, idx) => {
        activeLiveIds.add(raw.id);
        let ag = agentsMap.get(raw.id);
        if (!ag) {
          ag = {
            id: raw.id,
            name: raw.name,
            shortName: raw.isPrimary ? 'Antigravity' : raw.name.slice(0, 12),
            role: raw.role,
            source: 'live',
            isPrimary: Boolean(raw.isPrimary),
            model: raw.model,
            tokens: raw.tokens,
            activity: raw.activity,
            zone: raw.zone,
            bubble: raw.bubble,
            userGoal: raw.userGoal,
            recentTools: raw.recentTools || [],
            palette: getPalette(raw.isPrimary ? 0 : idx + 2),
            hasHeadphones: !raw.isPrimary,
            x: 100 + idx * 30,
            y: 148,
            path: [],
            moving: false,
            facing: 'down',
            seed: idx * 3.1 + 1,
            idleTimer: 0,
          };
          agentsMap.set(raw.id, ag);
          if (raw.activity === 'idle') {
            assignIdleActivity(ag);
          } else {
            moveAgentToZone(ag, raw.zone);
            pushFeed(ag.shortName, raw.bubble, raw.zone === 'server' ? 'server' : 'work');
          }
        } else {
          const prevActivity = ag.activity;
          const prevBubble = ag.bubble;
          ag.name = raw.name;
          ag.model = raw.model;
          ag.tokens = raw.tokens;
          ag.userGoal = raw.userGoal;
          ag.recentTools = raw.recentTools || [];
          ag.isPrimary = Boolean(raw.isPrimary);

          if (raw.activity !== 'idle') {
            ag.activity = raw.activity;
            ag.bubble = raw.bubble;
            if (ag.zone !== raw.zone || prevActivity === 'idle') {
              ag.zone = raw.zone;
              moveAgentToZone(ag, raw.zone);
            }
            if (prevBubble !== raw.bubble) {
              pushFeed(ag.shortName, raw.bubble, raw.zone === 'server' ? 'server' : 'work');
            }
          } else if (prevActivity !== 'idle') {
            ag.activity = 'idle';
            ag.zone = 'lounge';
            assignIdleActivity(ag);
          }
        }
      });
    }

    // Remove stale live agents or demo agents depending on mode
    for (const [id, ag] of agentsMap.entries()) {
      if (ag.source === 'live' && (mode === 'demo' || !activeLiveIds.has(id))) {
        agentsMap.delete(id);
      }
      if (ag.source === 'demo' && mode === 'live') {
        agentsMap.delete(id);
      }
    }

    if (mode === 'demo' || mode === 'hybrid') {
      ensureDemoAgents();
    }

    renderSidebar();
    updateInspector();
  }

  function spawnParticle(x, y, text, color) {
    particles.push({
      x: x + (Math.random() - 0.5) * 6,
      y,
      vx: (Math.random() - 0.5) * 5,
      vy: -10 - Math.random() * 8,
      text,
      color,
      life: 1.4,
      maxLife: 1.4,
    });
  }

  // Main update loop
  let lastTs = performance.now();
  let particleAccum = 0;

  function tick(now) {
    const dt = Math.min(0.05, (now - lastTs) / 1000);
    lastTs = now;
    const t = now / 1000;
    particleAccum += dt;

    // Update Office Cat
    cat.timer -= dt;
    if (cat.timer <= 0) {
      if (Math.random() < 0.35) {
        cat.sleeping = true;
        cat.timer = 6 + Math.random() * 6;
      } else {
        cat.sleeping = false;
        cat.tx = 60 + Math.random() * 340;
        cat.ty = 148 + Math.random() * 105;
        cat.timer = 5 + Math.random() * 7;
      }
    }
    if (!cat.sleeping) {
      const dx = cat.tx - cat.x;
      const dy = cat.ty - cat.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 2) {
        cat.x += (dx / dist) * 18 * dt;
        cat.y += (dy / dist) * 18 * dt;
      }
    }

    // Update Agents
    const occupiedZones = new Set();
    for (const ag of agentsMap.values()) {
      // Path following
      if (ag.path && ag.path.length > 0) {
        ag.moving = true;
        const target = ag.path[0];
        const dx = target.x - ag.x;
        const dy = target.y - ag.y;
        const dist = Math.hypot(dx, dy);
        const speed = 52;
        if (dist < 2.2) {
          ag.x = target.x;
          ag.y = target.y;
          ag.path.shift();
        } else {
          ag.x += (dx / dist) * speed * dt;
          ag.y += (dy / dist) * speed * dt;
          if (Math.abs(dy) > Math.abs(dx)) {
            ag.facing = dy < 0 ? 'up' : 'down';
          } else {
            ag.facing = dx < 0 ? 'left' : 'right';
          }
        }
      } else {
        ag.moving = false;
        if (ag.stationKey && STATIONS[ag.stationKey]) {
          ag.facing = STATIONS[ag.stationKey].facing;
          occupiedZones.add(ag.stationKey);
        }
      }

      // Autonomous Idle Activity Cycling (applies to BOTH live & demo agents when idle!)
      if (ag.activity === 'idle' && !ag.moving) {
        ag.idleTimer -= dt;
        if (ag.idleTimer <= 0) {
          assignIdleActivity(ag);
        }
      }

      // Demo AI state transitions
      if (ag.source === 'demo') {
        ag.demoTimer -= dt;
        if (ag.demoTimer <= 0) {
          if (ag.activity === 'idle') {
            assignRandomDemoTask(ag);
          } else if (Math.random() < 0.45) {
            ag.activity = 'idle';
            ag.zone = 'lounge';
            ag.demoTimer = 14 + Math.random() * 12;
            assignIdleActivity(ag);
          } else {
            assignRandomDemoTask(ag);
          }
          renderSidebar();
        }
      }
    }

    // Spawn cute ambient particles every ~0.65s
    if (particleAccum > 0.65) {
      particleAccum = 0;
      for (const ag of agentsMap.values()) {
        if (ag.moving) continue;
        if (ag.activity === 'idle' && ag.idleParticle && Math.random() < 0.55) {
          spawnParticle(ag.x, ag.y - 24, ag.idleParticle, ag.idleParticleColor || '#fde68a');
        } else if (ag.activity === 'coding' && Math.random() < 0.4) {
          const syms = ['{}', '</>', '01', 'fn'];
          spawnParticle(ag.x, ag.y - 26, syms[Math.floor(Math.random() * syms.length)], '#38bdf8');
        } else if (ag.activity === 'terminal' && Math.random() < 0.4) {
          spawnParticle(ag.x, ag.y - 26, '>_', '#fbbf24');
        } else if (ag.activity === 'planning' && Math.random() < 0.35) {
          spawnParticle(ag.x, ag.y - 26, '💡', '#34d399');
        }
      }
    }

    // Update particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }

    // Render crisp scaled pixel canvas
    renderScene(t, occupiedZones);
    requestAnimationFrame(tick);
  }

  // Compute crisp letterbox transform
  let viewScale = 1;
  let offsetX = 0;
  let offsetY = 0;

  function resizeCanvas() {
    const rect = canvas.parentElement.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    const sx = canvas.width / WORLD_W;
    const sy = canvas.height / WORLD_H;
    viewScale = Math.min(sx, sy);
    offsetX = Math.floor((canvas.width - WORLD_W * viewScale) / 2);
    offsetY = Math.floor((canvas.height - WORLD_H * viewScale) / 2);
  }

  function renderScene(t, occupiedZones) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#090d16';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    ctx.translate(offsetX, offsetY);
    ctx.scale(viewScale, viewScale);
    ctx.imageSmoothingEnabled = false;

    drawEnvironment(ctx, t, skyMode, occupiedZones);

    // Depth-sort cat + agents by Y coordinate
    const drawables = [{ kind: 'cat', y: cat.y }];
    for (const ag of agentsMap.values()) {
      drawables.push({ kind: 'agent', y: ag.y, ag });
    }
    drawables.sort((a, b) => a.y - b.y);

    for (const item of drawables) {
      if (item.kind === 'cat') {
        drawCat(ctx, cat, t);
      } else {
        drawAgent(ctx, item.ag, t, item.ag.id === selectedAgentId);
      }
    }

    drawParticles(ctx, particles);

    // Draw speech bubbles on top
    for (const ag of agentsMap.values()) {
      drawBubble(ctx, ag);
    }

    ctx.restore();
  }

  // Sidebar & Inspector UI
  function activityLabel(act) {
    const map = {
      coding: 'Kodluyor',
      terminal: 'Terminal',
      researching: 'Araştırıyor',
      planning: 'Planlıyor',
      delegating: 'Yönetiyor',
      idle: 'Boşta',
    };
    return map[act] || act;
  }

  function renderSidebar() {
    const list = Array.from(agentsMap.values());
    const working = list.filter(a => a.activity !== 'idle').length;
    const idle = list.length - working;

    agentCountEl.textContent = String(list.length);
    statsPill.textContent = `${list.length} Ajan • ${working} Çalışıyor • ${idle} Boşta`;

    agentListEl.innerHTML = list.map(a => `
      <div class="agent-card ${a.id === selectedAgentId ? 'selected' : ''}" data-id="${a.id}">
        <div class="agent-card-top">
          <div class="agent-name-wrap">
            <span class="agent-swatch" style="background:${a.palette.accent}"></span>
            <span class="agent-name">${escapeHtml(a.name)}</span>
          </div>
          <span class="status-tag tag-${a.activity}">${activityLabel(a.activity)}</span>
        </div>
        <div class="agent-sub">${escapeHtml(a.bubble || a.zoneLabel || '')}</div>
      </div>
    `).join('');

    agentListEl.querySelectorAll('.agent-card').forEach(el => {
      el.addEventListener('click', () => {
        selectedAgentId = el.dataset.id;
        renderSidebar();
        updateInspector();
      });
    });
  }

  function updateInspector() {
    const ag = selectedAgentId ? agentsMap.get(selectedAgentId) : null;
    if (!ag) {
      inspectorEl.classList.add('hidden');
      return;
    }
    inspectorEl.classList.remove('hidden');
    document.getElementById('inspName').textContent = ag.name;
    document.getElementById('inspRole').textContent = ag.role;
    document.getElementById('inspStatus').textContent = ag.bubble;
    document.getElementById('inspModel').textContent = ag.model || '-';
    document.getElementById('inspZone').textContent = ag.zoneLabel || ag.zone;
    document.getElementById('inspTokens').textContent = ag.tokens ? ag.tokens.toLocaleString('tr-TR') : '-';
    document.getElementById('inspSource').textContent = ag.source === 'live' ? 'Canlı Log' : 'Demo';
    document.getElementById('inspGoal').textContent = ag.userGoal ? `Görev: ${ag.userGoal}` : '';

    const toolsEl = document.getElementById('inspTools');
    toolsEl.innerHTML = (ag.recentTools || []).length
      ? ag.recentTools.map(rt => `<li>• ${escapeHtml(rt.name)}</li>`).join('')
      : '<li>Henüz araç kaydı yok</li>';

    const actionsEl = document.getElementById('inspActions');
    if (ag.source === 'demo') {
      actionsEl.innerHTML = `
        <button class="btn btn-amber" id="inspForceIdle">☕ Mola Verdir</button>
        <button class="btn btn-emerald" id="inspForceWork">⚡ Görev Ver</button>
      `;
      document.getElementById('inspForceIdle').onclick = () => {
        ag.activity = 'idle';
        ag.zone = 'lounge';
        ag.demoTimer = 18;
        assignIdleActivity(ag);
        renderSidebar();
        updateInspector();
      };
      document.getElementById('inspForceWork').onclick = () => {
        assignRandomDemoTask(ag);
        renderSidebar();
        updateInspector();
      };
    } else {
      actionsEl.innerHTML = `<button class="btn" id="inspNewIdle">🎲 Farklı Mola Aktivitesi</button>`;
      document.getElementById('inspNewIdle').onclick = () => {
        if (ag.activity === 'idle') {
          assignIdleActivity(ag);
          updateInspector();
        }
      };
    }
  }

  // Canvas click to select an agent
  canvas.addEventListener('click', (e) => {
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const cx = (e.clientX - rect.left) * dpr;
    const cy = (e.clientY - rect.top) * dpr;
    const wx = (cx - offsetX) / viewScale;
    const wy = (cy - offsetY) / viewScale;

    let hit = null;
    for (const ag of agentsMap.values()) {
      if (Math.abs(wx - ag.x) < 14 && wy >= ag.y - 28 && wy <= ag.y + 8) {
        hit = ag;
        break;
      }
    }
    selectedAgentId = hit ? hit.id : null;
    renderSidebar();
    updateInspector();
  });

  // Topbar controls
  document.getElementById('inspClose').onclick = () => {
    selectedAgentId = null;
    renderSidebar();
    updateInspector();
  };

  document.querySelectorAll('#modeSwitch button').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#modeSwitch button').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      mode = btn.dataset.mode;
      syncAgentsWithMode();
    });
  });

  document.getElementById('btnSpawn').onclick = () => {
    if (mode === 'live') {
      mode = 'hybrid';
      document.querySelectorAll('#modeSwitch button').forEach(b => b.classList.toggle('active', b.dataset.mode === 'hybrid'));
    }
    const id = `demo-extra-${demoCounter++}`;
    const names = ['Veri Analisti', 'Güvenlik Ajanı', 'Tarayıcı Ajanı', 'Optimizasyon', 'Dokümantasyon'];
    const name = names[(demoCounter - 2) % names.length];
    const ag = {
      id,
      name: `${name} #${demoCounter - 1}`,
      shortName: name.slice(0, 11),
      role: 'Spawned Subagent',
      source: 'demo',
      isPrimary: false,
      model: 'gemini-flash',
      tokens: 1200,
      activity: 'coding',
      zone: 'desk',
      bubble: 'Yeni spawn oldu!',
      userGoal: 'Kullanıcı tarafından eklendi',
      recentTools: [{ name: 'invoke_subagent', at: new Date().toISOString() }],
      palette: getPalette(demoCounter),
      hasHeadphones: true,
      x: 240,
      y: 268,
      path: [],
      moving: false,
      facing: 'up',
      seed: Math.random() * 100,
      demoTimer: 12,
      idleTimer: 0,
    };
    agentsMap.set(id, ag);
    assignRandomDemoTask(ag);
    spawnParticle(ag.x, ag.y - 20, '⚡', '#fde047');
    renderSidebar();
  };

  document.getElementById('btnAllIdle').onclick = () => {
    for (const ag of agentsMap.values()) {
      if (ag.source === 'demo' || ag.activity === 'idle') {
        ag.activity = 'idle';
        ag.zone = 'lounge';
        ag.demoTimer = 22;
        assignIdleActivity(ag);
      }
    }
    renderSidebar();
    updateInspector();
  };

  document.getElementById('btnAllWork').onclick = () => {
    for (const ag of agentsMap.values()) {
      if (ag.source === 'demo') {
        assignRandomDemoTask(ag);
      }
    }
    renderSidebar();
    updateInspector();
  };

  const skyBtn = document.getElementById('btnSky');
  skyBtn.onclick = () => {
    if (skyMode === 'night') {
      skyMode = 'sunset';
      skyBtn.textContent = '🌇 Gün Batımı';
    } else if (skyMode === 'sunset') {
      skyMode = 'day';
      skyBtn.textContent = '☀️ Gündüz';
    } else {
      skyMode = 'night';
      skyBtn.textContent = '🌙 Gece';
    }
  };

  document.getElementById('btnTogglePanel').onclick = () => {
    sidebarEl.classList.toggle('collapsed');
    setTimeout(resizeCanvas, 220);
  };

  // Connect to Live Antigravity SSE stream (or auto-demo on static GitHub Pages)
  function connectSSE() {
    if (location.hostname.endsWith('github.io') || location.protocol === 'file:') {
      mode = 'demo';
      liveDot.classList.remove('offline');
      connectionBadge.textContent = 'Demo Simülasyon Modu (4 Ajan)';
      syncAgentsWithMode();
      return;
    }
    const es = new EventSource('/api/events');
    es.onopen = () => {
      liveDot.classList.remove('offline');
      connectionBadge.textContent = 'Canlı Log Bağlı';
    };
    es.onmessage = (ev) => {
      try {
        const data = JSON.parse(ev.data);
        liveAgentsRaw = data.agents || [];
        connectionBadge.textContent = data.available
          ? `Canlı (${liveAgentsRaw.length} Antigravity)`
          : 'Demo Modu';
        syncAgentsWithMode();
      } catch (err) {
        console.error('SSE parse error', err);
      }
    };
    es.onerror = () => {
      liveDot.classList.add('offline');
      connectionBadge.textContent = 'Yeniden bağlanıyor...';
    };
  }

  window.addEventListener('resize', resizeCanvas);
  resizeCanvas();
  syncAgentsWithMode();
  connectSSE();
  requestAnimationFrame(tick);
})();
