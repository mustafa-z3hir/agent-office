// Procedural Pixel-Art Character, Office Cat, Particles & Speech Bubble Renderer

window.PixelSprites = (() => {
  const PALETTES = [
    { name: 'cyan',   shirt: '#0284c7', accent: '#38bdf8', hair: '#1e293b', skin: '#fcd5b5', pants: '#1e293b' },
    { name: 'purple', shirt: '#7c3aed', accent: '#c4b5fd', hair: '#3b1d0a', skin: '#f5c29b', pants: '#1e1b4b' },
    { name: 'emerald',shirt: '#059669', accent: '#6ee7b7', hair: '#0f172a', skin: '#fde0c4', pants: '#1f2937' },
    { name: 'amber',  shirt: '#d97706', accent: '#fde68a', hair: '#451a03', skin: '#e8b48a', pants: '#1e293b' },
    { name: 'rose',   shirt: '#e11d48', accent: '#fda4af', hair: '#18181b', skin: '#fcd5b5', pants: '#27272a' },
    { name: 'indigo', shirt: '#4f46e5', accent: '#a5b4fc', hair: '#78350f', skin: '#f8cba6', pants: '#1e293b' },
  ];

  function getPalette(index) {
    return PALETTES[Math.abs(index) % PALETTES.length];
  }

  function drawAgent(ctx, agent, t, isSelected) {
    const x = Math.round(agent.x);
    const y = Math.round(agent.y);
    const pal = agent.palette;

    const isWalking = agent.moving;
    const bob = isWalking ? Math.abs(Math.sin(t * 11 + agent.seed)) * 2 : (agent.idleType === 'nap' ? 0 : Math.sin(t * 2.5 + agent.seed) * 0.6);
    const legSwing = isWalking ? Math.round(Math.sin(t * 11 + agent.seed) * 2) : 0;

    // Selection ring
    if (isSelected) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(x, y + 2, 10, 5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.fillRect(x - 6, y + 1, 12, 3);

    // Special pose: Napping on couch
    if (!isWalking && agent.activity === 'idle' && agent.idleType === 'nap') {
      // Lying/slouched cozy pose
      ctx.fillStyle = pal.pants;
      ctx.fillRect(x - 8, y - 4, 8, 4);
      ctx.fillStyle = pal.shirt;
      ctx.fillRect(x - 2, y - 6, 8, 6);
      ctx.fillStyle = pal.skin;
      ctx.fillRect(x + 4, y - 9, 6, 6);
      ctx.fillStyle = pal.hair;
      ctx.fillRect(x + 4, y - 10, 6, 3);
      // Closed eyes
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(x + 6, y - 6, 2, 1);
      drawNameTag(ctx, x, y - 15, agent);
      return;
    }

    const py = Math.round(y - bob);

    // Legs
    ctx.fillStyle = pal.pants;
    ctx.fillRect(x - 4, py - 5 + (legSwing > 0 ? -1 : 0), 3, 6);
    ctx.fillRect(x + 1, py - 5 + (legSwing < 0 ? -1 : 0), 3, 6);

    // Torso / Hoodie
    ctx.fillStyle = pal.shirt;
    ctx.fillRect(x - 5, py - 13, 10, 8);
    // Hoodie accent stripe / badge
    ctx.fillStyle = pal.accent;
    ctx.fillRect(x - 1, py - 12, 2, 6);

    // Arms (animated when typing, playing arcade, holding coffee, watering)
    const armAnim = Math.sin(t * 14 + agent.seed) > 0 ? 1 : 0;
    ctx.fillStyle = pal.shirt;
    if (!isWalking && (agent.activity === 'coding' || agent.activity === 'terminal' || agent.idleType === 'arcade')) {
      ctx.fillRect(x - 7, py - 12 - armAnim, 2, 5);
      ctx.fillRect(x + 5, py - 12 + armAnim, 2, 5);
    } else if (!isWalking && agent.idleType === 'coffee') {
      ctx.fillRect(x - 7, py - 12, 2, 5);
      ctx.fillRect(x + 5, py - 13, 2, 4);
      // Coffee cup in hand
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(x + 6, py - 12, 3, 4);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(x + 6, py - 12, 3, 1);
    } else if (!isWalking && agent.idleType === 'plant') {
      ctx.fillRect(x - 7, py - 12, 2, 5);
      ctx.fillRect(x + 5, py - 12, 2, 4);
      // Little watering can
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(x + 6, py - 10, 4, 3);
    } else {
      ctx.fillRect(x - 7, py - 12 + (legSwing < 0 ? 1 : 0), 2, 6);
      ctx.fillRect(x + 5, py - 12 + (legSwing > 0 ? 1 : 0), 2, 6);
    }

    // Head
    ctx.fillStyle = pal.skin;
    ctx.fillRect(x - 4, py - 21, 8, 8);

    // Hair
    ctx.fillStyle = pal.hair;
    ctx.fillRect(x - 5, py - 23, 10, 4);
    ctx.fillRect(x - 5, py - 20, 2, 3);
    ctx.fillRect(x + 3, py - 20, 2, 3);

    // Primary Agent golden crown/visor accent
    if (agent.isPrimary) {
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(x - 4, py - 24, 8, 2);
      ctx.fillRect(x - 3, py - 25, 2, 1);
      ctx.fillRect(x + 1, py - 25, 2, 1);
    } else if (agent.hasHeadphones) {
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(x - 6, py - 20, 2, 4);
      ctx.fillRect(x + 4, py - 20, 2, 4);
      ctx.fillRect(x - 5, py - 23, 10, 1);
    }

    // Eyes (unless facing up)
    if (agent.facing !== 'up') {
      ctx.fillStyle = '#0f172a';
      const blink = Math.floor(t * 2 + agent.seed) % 9 === 0 && (t % 1) < 0.12;
      if (!blink) {
        ctx.fillRect(x - 2, py - 17, 1, 2);
        ctx.fillRect(x + 1, py - 17, 1, 2);
      } else {
        ctx.fillRect(x - 2, py - 16, 2, 1);
        ctx.fillRect(x + 1, py - 16, 2, 1);
      }
    }

    drawNameTag(ctx, x, py - 28, agent);
  }

  function drawNameTag(ctx, x, y, agent) {
    const label = agent.shortName || agent.name;
    ctx.font = 'bold 6.5px monospace';
    const w = Math.min(72, ctx.measureText(label).width + 8);
    ctx.fillStyle = 'rgba(11, 15, 25, 0.82)';
    ctx.fillRect(Math.round(x - w / 2), Math.round(y - 6), Math.round(w), 9);
    ctx.fillStyle = agent.isPrimary ? '#fde047' : agent.source === 'live' ? '#38bdf8' : '#e2e8f0';
    ctx.textAlign = 'center';
    ctx.fillText(label.slice(0, 14), x, y + 1);
    ctx.textAlign = 'left';
  }

  function drawBubble(ctx, agent) {
    if (!agent.bubble) return;
    const text = agent.bubble.length > 26 ? agent.bubble.slice(0, 25) + '…' : agent.bubble;
    ctx.font = '6.5px sans-serif';
    const tw = ctx.measureText(text).width;
    const bw = Math.ceil(tw + 10);
    const bh = 13;
    const bx = Math.max(4, Math.min(480 - bw - 4, Math.round(agent.x - bw / 2)));
    const by = Math.max(4, Math.round(agent.y - 48));

    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = agent.activity === 'idle' ? '#fb7185' : '#38bdf8';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);

    // Pointer triangle
    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.fillRect(Math.round(agent.x) - 2, by + bh, 4, 2);

    ctx.fillStyle = '#f8fafc';
    ctx.fillText(text, bx + 5, by + 9);
  }

  function drawCat(ctx, cat, t) {
    const x = Math.round(cat.x);
    const y = Math.round(cat.y);
    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(x - 5, y + 1, 10, 2);

    if (cat.sleeping) {
      // Curled up orange cat
      ctx.fillStyle = '#f97316';
      ctx.fillRect(x - 4, y - 3, 8, 4);
      ctx.fillStyle = '#fed7aa';
      ctx.fillRect(x - 2, y - 2, 3, 2);
      // Tiny Zzz
      if (Math.floor(t * 2) % 2 === 0) {
        ctx.font = '6px monospace';
        ctx.fillStyle = '#cbd5e1';
        ctx.fillText('z', x + 4, y - 6 - (t * 4) % 4);
      }
      return;
    }

    const wag = Math.round(Math.sin(t * 8) * 1.5);
    // Tail
    ctx.fillStyle = '#ea580c';
    ctx.fillRect(x - 6, y - 5 + wag, 2, 4);
    // Body
    ctx.fillStyle = '#f97316';
    ctx.fillRect(x - 4, y - 4, 8, 4);
    // Head
    ctx.fillRect(x + 2, y - 7, 5, 4);
    // Ears
    ctx.fillStyle = '#ea580c';
    ctx.fillRect(x + 2, y - 8, 1, 1);
    ctx.fillRect(x + 6, y - 8, 1, 1);
    // Eyes
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(x + 4, y - 6, 1, 1);
  }

  function drawParticles(ctx, particles) {
    ctx.font = '7px monospace';
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life / p.maxLife));
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, Math.round(p.x), Math.round(p.y));
    }
    ctx.globalAlpha = 1;
  }

  return {
    getPalette,
    drawAgent,
    drawBubble,
    drawCat,
    drawParticles,
  };
})();
