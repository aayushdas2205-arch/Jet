/**
 * Core 60fps HTML5 Canvas game engine for JET.
 * Handles endless flight physics, biome cross-fading, parallax worlds,
 * fair obstacle generation, checkpoint gates, collectibles, particles, and input.
 */
(function () {
  const { BIOMES, drawJet, generateCheckpointRewards } = window.JET_DATA;

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function hexToRgb(hex) {
    const clean = hex.replace('#', '');
    const n = parseInt(clean, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function lerpColor(c1, c2, t) {
    if (c1.startsWith('rgba') || c2.startsWith('rgba')) return t < 0.5 ? c1 : c2;
    const a = hexToRgb(c1);
    const b = hexToRgb(c2);
    const r = Math.round(lerp(a[0], b[0], t));
    const g = Math.round(lerp(a[1], b[1], t));
    const bl = Math.round(lerp(a[2], b[2], t));
    return `rgb(${r},${g},${bl})`;
  }

  class JetGame {
    constructor(canvas, saveManager, callbacks) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.save = saveManager;
      this.cb = callbacks;

      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);

      // Game states: 'menu' | 'playing' | 'paused' | 'checkpoint' | 'gameover'
      this.state = 'menu';
      this.time = 0;
      this.lastFrame = 0;
      this.rafId = null;

      // Biome cross-fade
      this.biomeIdx = 0;
      this.prevBiomeIdx = 0;
      this.biomeBlend = 1;
      this.cycle = 1;

      // World scroll & parallax
      this.scrollDist = 0;
      this.baseSpeed = 310;
      this.speed = 310;
      this.clouds = [];
      this.stars = [];
      this.weatherParts = [];
      this.mountainSeed = Math.random() * 100;

      // Player state
      this.jet = {
        x: 180,
        y: 260,
        vx: 0,
        vy: 0,
        tilt: 0,
        hull: 3,
        maxHull: 3,
        shields: 0,
        invuln: 0,
        boost: 100,
        boostTimer: 0,
        magnetTimer: 0,
      };

      // Run metrics
      this.distance = 0;
      this.missionDistAccum = 0;
      this.score = 0;
      this.runCredits = 0;
      this.runXp = 0;
      this.checkpoints = 0;
      this.nextCheckpointDist = 500;
      this.lastCheckpointDist = 0;
      this.checkpointSpan = 500;
      this.checkpointGate = null;
      this.multiplier = 1.0;
      this.combo = 0;
      this.comboTimer = 0;
      this.nearMisses = 0;
      this.xpAccum = 0;

      // Entities & FX
      this.obstacles = [];
      this.collectibles = [];
      this.particles = [];
      this.trail = [];
      this.floatingTexts = [];
      this.spawnTimer = 1.1;
      this.collectibleTimer = 0.7;
      this.shake = 0;
      this.flashAlpha = 0;
      this.flashColor = '#ffffff';
      this.currentRewards = [];

      // Input state
      this.keys = new Set();
      this.pointerActive = false;
      this.pointerX = 0;
      this.pointerY = 0;

      this.resize();
      this.initBackground();
      this.bindEvents();
      this.startLoop();
    }

    resize() {
      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.floor(this.width * this.dpr);
      this.canvas.height = Math.floor(this.height * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      if (this.state === 'menu') {
        this.jet.x = this.width > 700 ? this.width * 0.67 : this.width * 0.5;
        this.jet.y = this.width > 700 ? this.height * 0.45 : this.height * 0.26;
      } else {
        this.jet.x = clamp(this.jet.x, 70, Math.min(this.width * 0.45, 420));
        this.jet.y = clamp(this.jet.y, 46, this.height - 46);
      }
    }

    initBackground() {
      this.clouds = Array.from({ length: 12 }, () => ({
        x: Math.random() * this.width * 1.4,
        y: 45 + Math.random() * (this.height * 0.68),
        w: 70 + Math.random() * 140,
        h: 22 + Math.random() * 34,
        speed: 0.14 + Math.random() * 0.2,
        alpha: 0.45 + Math.random() * 0.45,
      }));
      this.stars = Array.from({ length: 90 }, () => ({
        x: Math.random() * this.width,
        y: Math.random() * this.height * 0.85,
        r: 0.7 + Math.random() * 1.8,
        twinkle: Math.random() * Math.PI * 2,
      }));
      this.weatherParts = Array.from({ length: 55 }, () => ({
        x: Math.random() * this.width,
        y: Math.random() * this.height,
        speed: 120 + Math.random() * 240,
        size: 1 + Math.random() * 2.4,
      }));
    }

    bindEvents() {
      window.addEventListener('resize', () => this.resize());

      window.addEventListener('keydown', (e) => {
        const k = e.key.toLowerCase();
        if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
          if (this.state === 'playing' || this.state === 'checkpoint') {
            e.preventDefault();
          }
        }
        this.keys.add(k);

        if (k === ' ' && this.state === 'playing') {
          this.triggerBoost();
        } else if (k === 'shift' && this.state === 'playing') {
          this.triggerBoost();
        } else if ((k === 'p' || k === 'escape') && (this.state === 'playing' || this.state === 'paused')) {
          this.togglePause();
        } else if (k === 'm') {
          this.cb.onToggleMute?.();
        } else if (this.state === 'checkpoint' && (k === '1' || k === '2' || k === '3')) {
          this.pickReward(Number(k) - 1);
        }
      });

      window.addEventListener('keyup', (e) => {
        this.keys.delete(e.key.toLowerCase());
      });

      const onPointerDown = (e) => {
        if (this.state !== 'playing') return;
        this.pointerActive = true;
        this.pointerX = e.clientX;
        this.pointerY = e.clientY;
        window.soundEngine.unlock();
      };
      const onPointerMove = (e) => {
        if (!this.pointerActive || this.state !== 'playing') return;
        this.pointerX = e.clientX;
        this.pointerY = e.clientY;
      };
      const onPointerUp = () => {
        this.pointerActive = false;
      };

      this.canvas.addEventListener('pointerdown', onPointerDown);
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('pointercancel', onPointerUp);
    }

    getActiveJet() {
      return this.save.getJet();
    }

    getUpgradeMultipliers() {
      const jet = this.getActiveJet();
      const u = this.save.data.upgrades;
      return {
        handling: jet.perks.handling * (1 + u.engine * 0.06),
        boostRate: jet.perks.boostRate * (1 + u.engine * 0.06),
        magnetRadius: (58 + u.magnet * 18) * jet.perks.magnet,
        xpMult: jet.perks.xp * (1 + u.xpSensor * 0.1),
        bountyMult: jet.perks.credits * (1 + u.bounty * 0.1),
        startShield: jet.perks.startShield,
      };
    }

    startRun() {
      window.soundEngine.unlock();
      window.soundEngine.click();
      const mults = this.getUpgradeMultipliers();

      this.state = 'playing';
      this.biomeIdx = 0;
      this.prevBiomeIdx = 0;
      this.biomeBlend = 1;
      this.cycle = 1;

      this.baseSpeed = 315;
      this.speed = this.baseSpeed;
      this.distance = 0;
      this.missionDistAccum = 0;
      this.score = 0;
      this.runCredits = 0;
      this.runXp = 0;
      this.checkpoints = 0;
      this.lastCheckpointDist = 0;
      this.checkpointSpan = 500;
      this.nextCheckpointDist = 500;
      this.checkpointGate = null;
      this.multiplier = 1.0;
      this.combo = 0;
      this.comboTimer = 0;
      this.nearMisses = 0;
      this.xpAccum = 0;

      this.jet = {
        x: Math.min(this.width * 0.22, 220),
        y: this.height * 0.5,
        vx: 0,
        vy: 0,
        tilt: 0,
        hull: 3,
        maxHull: 3,
        shields: mults.startShield,
        invuln: 1.2,
        boost: 100,
        boostTimer: 0,
        magnetTimer: 0,
      };

      this.obstacles = [];
      this.collectibles = [];
      this.particles = [];
      this.trail = [];
      this.floatingTexts = [];
      this.spawnTimer = 0.9;
      this.collectibleTimer = 0.5;
      this.shake = 0;
      this.flashAlpha = 0.22;
      this.flashColor = '#ffffff';
      this.pointerActive = false;

      this.save.data.totalFlights += 1;
      this.save.save();
      this.cb.onStateChange?.(this.state);
      this.cb.onHudUpdate?.(this.getHudSnapshot());
    }

    returnToMenu() {
      this.state = 'menu';
      this.obstacles = [];
      this.collectibles = [];
      this.checkpointGate = null;
      this.floatingTexts = [];
      this.trail = [];
      this.jet.x = this.width > 700 ? this.width * 0.67 : this.width * 0.5;
      this.jet.y = this.width > 700 ? this.height * 0.45 : this.height * 0.26;
      this.jet.tilt = 0;
      this.pointerActive = false;
      this.cb.onStateChange?.(this.state);
    }

    togglePause() {
      if (this.state === 'playing') {
        this.state = 'paused';
        window.soundEngine.click();
        this.cb.onStateChange?.(this.state);
      } else if (this.state === 'paused') {
        this.state = 'playing';
        this.lastFrame = performance.now();
        window.soundEngine.click();
        this.cb.onStateChange?.(this.state);
      }
    }

    triggerBoost() {
      if (this.state !== 'playing') return;
      if (this.jet.boost < 40 || this.jet.boostTimer > 0) return;
      this.jet.boost = Math.max(0, this.jet.boost - 45);
      this.jet.boostTimer = 2.1;
      this.jet.invuln = Math.max(this.jet.invuln, 2.15);
      this.shake = Math.max(this.shake, 7);
      this.flashAlpha = 0.16;
      this.flashColor = '#fbbf24';
      window.soundEngine.boost();
      this.spawnFloatingText(this.jet.x + 12, this.jet.y - 34, 'AFTERBURNER!', '#fbbf24');
      this.emitBurst(this.jet.x - 22, this.jet.y, 18, '#ff8a3d', 220);
    }

    startLoop() {
      this.lastFrame = performance.now();
      const tick = (now) => {
        const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrame) / 1000));
        this.lastFrame = now;
        this.time += dt;
        if (this.state === 'playing' || this.state === 'menu') {
          this.update(dt);
        }
        this.render();
        this.rafId = requestAnimationFrame(tick);
      };
      this.rafId = requestAnimationFrame(tick);
    }

    update(dt) {
      if (this.biomeBlend < 1) {
        this.biomeBlend = Math.min(1, this.biomeBlend + dt * 0.65);
      }
      if (this.flashAlpha > 0) this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.4);
      if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 28);

      if (this.state === 'menu') {
        this.scrollDist += 120 * dt;
        this.jet.x = this.width > 700 ? this.width * 0.67 : this.width * 0.5;
        const baseY = this.width > 700 ? this.height * 0.45 : this.height * 0.25;
        this.jet.y = baseY + Math.sin(this.time * 1.4) * 24;
        this.jet.tilt = Math.cos(this.time * 1.4) * 0.08;
        this.updateCloudsAndWeather(dt, 120);
        this.updateTrail(dt, 120);
        return;
      }

      // Active flight speed scaling
      const mults = this.getUpgradeMultipliers();
      const diffScale = 1 + Math.min(1.5, this.checkpoints * 0.075);
      const targetSpeed = this.baseSpeed * diffScale * (this.jet.boostTimer > 0 ? 1.52 : 1);
      this.speed = lerp(this.speed, targetSpeed, dt * 4);
      this.scrollDist += this.speed * dt;

      // Update distance, score & passive XP
      const deltaMeters = (this.speed * dt) / 9.2;
      this.distance += deltaMeters;
      this.missionDistAccum += deltaMeters;
      if (this.missionDistAccum >= 25) {
        const chunk = Math.floor(this.missionDistAccum);
        this.missionDistAccum -= chunk;
        this.trackMission('distance', chunk);
      }

      const activeCombo = this.combo > 1 ? 1 + Math.min(1.5, this.combo * 0.08) : 1;
      this.score += deltaMeters * this.multiplier * activeCombo * (this.jet.boostTimer > 0 ? 1.6 : 1);

      this.xpAccum += deltaMeters * 0.16 * mults.xpMult;
      if (this.xpAccum >= 5) {
        const grant = Math.floor(this.xpAccum);
        this.xpAccum -= grant;
        this.awardXp(grant, false);
      }

      // Timers
      if (this.jet.invuln > 0) this.jet.invuln = Math.max(0, this.jet.invuln - dt);
      if (this.jet.boostTimer > 0) this.jet.boostTimer = Math.max(0, this.jet.boostTimer - dt);
      if (this.jet.magnetTimer > 0) this.jet.magnetTimer = Math.max(0, this.jet.magnetTimer - dt);
      this.jet.boost = Math.min(100, this.jet.boost + dt * 9.5 * mults.boostRate);

      if (this.comboTimer > 0) {
        this.comboTimer -= dt;
        if (this.comboTimer <= 0) this.combo = 0;
      }

      // Player steering (keyboard + smooth pointer drag)
      const moveSpeed = 390 * mults.handling;
      let inputX = 0;
      let inputY = 0;
      if (this.keys.has('arrowup') || this.keys.has('w')) inputY -= 1;
      if (this.keys.has('arrowdown') || this.keys.has('s')) inputY += 1;
      if (this.keys.has('arrowleft') || this.keys.has('a')) inputX -= 1;
      if (this.keys.has('arrowright') || this.keys.has('d')) inputX += 1;

      if (inputY !== 0 || inputX !== 0) {
        const mag = Math.hypot(inputX, inputY);
        this.jet.vx = lerp(this.jet.vx, (inputX / mag) * moveSpeed * 0.65, dt * 11);
        this.jet.vy = lerp(this.jet.vy, (inputY / mag) * moveSpeed, dt * 12);
      } else if (this.pointerActive) {
        const dx = clamp(this.pointerX - this.jet.x, -160, 160);
        const dy = clamp(this.pointerY - this.jet.y, -180, 180);
        this.jet.vx = lerp(this.jet.vx, dx * 4.5, dt * 10);
        this.jet.vy = lerp(this.jet.vy, dy * 6.8, dt * 12);
      } else {
        this.jet.vx = lerp(this.jet.vx, 0, dt * 8);
        this.jet.vy = lerp(this.jet.vy, 0, dt * 8);
      }

      this.jet.x = clamp(this.jet.x + this.jet.vx * dt, 62, Math.min(this.width * 0.45, 420));
      this.jet.y = clamp(this.jet.y + this.jet.vy * dt, 58, this.height - 52);
      this.jet.tilt = lerp(this.jet.tilt, clamp(this.jet.vy / 560, -0.45, 0.45), dt * 12);

      this.updateCloudsAndWeather(dt, this.speed);
      this.updateTrail(dt, this.speed);

      // Spawn checkpoint gate right before reaching target distance
      if (!this.checkpointGate && this.distance >= this.nextCheckpointDist - 36) {
        this.checkpointGate = {
          x: this.width + 80,
          passed: false,
        };
      }

      // Spawn obstacles
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0 && (!this.checkpointGate || this.checkpointGate.x > this.width + 30)) {
        this.spawnObstaclePattern();
        const baseInterval = Math.max(0.68, 1.48 - this.checkpoints * 0.055);
        this.spawnTimer = baseInterval * (0.88 + Math.random() * 0.28);
      }

      // Spawn collectibles
      this.collectibleTimer -= dt;
      if (this.collectibleTimer <= 0) {
        this.spawnCollectiblePattern();
        this.collectibleTimer = 1.6 + Math.random() * 1.1;
      }

      // Update checkpoint gate
      if (this.checkpointGate) {
        this.checkpointGate.x -= this.speed * dt;
        if (!this.checkpointGate.passed && this.checkpointGate.x <= this.jet.x + 14) {
          this.checkpointGate.passed = true;
          this.checkpointGate = null;
          this.reachCheckpoint();
          return;
        }
      }

      this.updateObstacles(dt);
      this.updateCollectibles(dt, mults);
      this.updateParticles(dt);
      this.updateFloatingTexts(dt);

      this.cb.onHudUpdate?.(this.getHudSnapshot());
    }

    updateCloudsAndWeather(dt, spd) {
      for (const c of this.clouds) {
        c.x -= spd * c.speed * dt;
        if (c.x + c.w < -40) {
          c.x = this.width + 40 + Math.random() * 140;
          c.y = 45 + Math.random() * (this.height * 0.68);
        }
      }
      const biome = BIOMES[this.biomeIdx];
      for (const p of this.weatherParts) {
        if (biome.weather === 'rain') {
          p.x -= (spd * 0.55 + p.speed) * dt;
          p.y += (340 + p.speed) * dt;
        } else if (biome.weather === 'snow') {
          p.x -= (spd * 0.25 + Math.sin(this.time + p.size) * 20) * dt;
          p.y += (65 + p.size * 22) * dt;
        } else {
          p.x -= (spd * 0.35 + p.speed * 0.4) * dt;
          p.y += Math.sin(this.time * 2 + p.x * 0.01) * 18 * dt;
        }
        if (p.x < -20) p.x = this.width + 20;
        if (p.y > this.height + 20) p.y = -20;
        if (p.y < -20) p.y = this.height + 20;
      }
    }

    updateTrail(dt, spd) {
      const jet = this.getActiveJet();
      if (Math.random() < 0.85) {
        this.trail.push({
          x: this.jet.x - 24,
          y: this.jet.y + (Math.random() - 0.5) * 4,
          life: 1,
          size: this.jet.boostTimer > 0 ? 6.5 : 3.6,
          color: this.jet.boostTimer > 0 ? '#fbbf24' : jet.flame,
        });
      }
      for (let i = this.trail.length - 1; i >= 0; i--) {
        const t = this.trail[i];
        t.x -= spd * 0.85 * dt;
        t.life -= dt * (this.jet.boostTimer > 0 ? 2.4 : 2.9);
        if (t.life <= 0) this.trail.splice(i, 1);
      }
    }

    spawnObstaclePattern() {
      const cp = this.checkpoints;
      const roll = Math.random();
      const topPad = 68;
      const botPad = 66;
      const playH = this.height - topPad - botPad;

      // Unlock more obstacle types smoothly as checkpoints rise
      if (cp >= 2 && roll < 0.2) {
        // Telegraphed heat-seeker drone missile
        const y = topPad + 30 + Math.random() * (playH - 60);
        this.obstacles.push({
          kind: 'missile',
          x: this.width + 40,
          y,
          w: 48,
          h: 18,
          telegraph: 0.72,
          vx: this.speed * 1.48,
          nearMissed: false,
        });
        return;
      }

      if (cp >= 1 && roll < 0.42) {
        // Bobbing spiked sky mine cluster
        const count = cp >= 4 && Math.random() < 0.5 ? 2 : 1;
        for (let i = 0; i < count; i++) {
          const y = topPad + 40 + Math.random() * (playH - 80);
          this.obstacles.push({
            kind: 'mine',
            x: this.width + 50 + i * 95,
            baseY: y,
            y,
            r: 22 + Math.random() * 6,
            phase: Math.random() * Math.PI * 2,
            amp: 28 + Math.random() * 34,
            nearMissed: false,
          });
        }
        return;
      }

      if (cp >= 1 && roll < 0.62) {
        // Laser gate with generous guaranteed safe gap
        const gapH = Math.max(132, 186 - cp * 4.5);
        const gapY = topPad + 20 + Math.random() * Math.max(40, playH - gapH - 40);
        this.obstacles.push({
          kind: 'laser',
          x: this.width + 60,
          w: 22,
          gapY,
          gapH,
          nearMissed: false,
        });
        return;
      }

      if (cp >= 3 && roll < 0.78) {
        // Storm cloud bank with crackling lightning core
        const y = topPad + 48 + Math.random() * (playH - 96);
        this.obstacles.push({
          kind: 'storm',
          x: this.width + 80,
          y,
          w: 118,
          h: 58,
          pulse: Math.random() * Math.PI * 2,
          nearMissed: false,
        });
        return;
      }

      if (cp >= 2 && roll < 0.9) {
        // Diagonal meteor
        const startY = topPad + Math.random() * (playH * 0.4);
        this.obstacles.push({
          kind: 'meteor',
          x: this.width + 50,
          y: startY,
          r: 18 + Math.random() * 8,
          vy: 95 + Math.random() * 90,
          vx: this.speed * 1.15,
          rot: Math.random() * Math.PI * 2,
          nearMissed: false,
        });
        return;
      }

      // Classic top or bottom sky pillar
      const fromTop = Math.random() < 0.5;
      const maxH = Math.min(playH * 0.56, 260 + cp * 8);
      const h = 110 + Math.random() * (maxH - 110);
      this.obstacles.push({
        kind: 'pillar',
        x: this.width + 50,
        y: fromTop ? 0 : this.height - h,
        w: 44 + Math.random() * 20,
        h,
        fromTop,
        nearMissed: false,
      });
    }

    spawnCollectiblePattern() {
      const yCenter = 95 + Math.random() * (this.height - 190);
      const r = Math.random();

      if (r < 0.12) {
        // Bonus Shield orb
        this.collectibles.push({
          kind: 'shield',
          x: this.width + 40,
          y: yCenter,
          r: 15,
          phase: Math.random() * Math.PI * 2,
        });
      } else if (r < 0.24) {
        // Magnet orb
        this.collectibles.push({
          kind: 'magnet',
          x: this.width + 40,
          y: yCenter,
          r: 15,
          phase: Math.random() * Math.PI * 2,
        });
      } else if (r < 0.4) {
        // Big XP star
        this.collectibles.push({
          kind: 'xp',
          x: this.width + 40,
          y: yCenter,
          r: 13,
          phase: Math.random() * Math.PI * 2,
        });
      } else {
        // Arc of 5 coins
        const count = 5;
        const amp = (Math.random() < 0.5 ? 1 : -1) * (24 + Math.random() * 28);
        for (let i = 0; i < count; i++) {
          this.collectibles.push({
            kind: 'coin',
            x: this.width + 40 + i * 44,
            y: clamp(yCenter + Math.sin((i / (count - 1)) * Math.PI) * amp, 72, this.height - 72),
            r: 11,
            phase: i * 0.4,
          });
        }
      }
    }

    updateObstacles(dt) {
      const jx = this.jet.x;
      const jy = this.jet.y;
      const jr = 15; // Fair player hitbox radius slightly smaller than sprite

      for (let i = this.obstacles.length - 1; i >= 0; i--) {
        const ob = this.obstacles[i];

        if (ob.kind === 'missile') {
          if (ob.telegraph > 0) {
            ob.telegraph -= dt;
            // Gently track jet vertically during telegraph only
            ob.y = lerp(ob.y, jy, dt * 1.9);
            continue;
          }
          ob.x -= ob.vx * dt;
        } else if (ob.kind === 'meteor') {
          ob.x -= ob.vx * dt;
          ob.y += ob.vy * dt;
          ob.rot += dt * 4.5;
        } else if (ob.kind === 'mine') {
          ob.x -= this.speed * dt;
          ob.y = clamp(ob.baseY + Math.sin(this.time * 2.6 + ob.phase) * ob.amp, 60, this.height - 60);
        } else if (ob.kind === 'storm') {
          ob.x -= this.speed * dt;
          ob.pulse += dt * 6;
        } else {
          ob.x -= this.speed * dt;
        }

        // Remove offscreen
        if (ob.x < -160 || ob.y > this.height + 120) {
          this.obstacles.splice(i, 1);
          continue;
        }

        // Collision check
        const hitDist = this.getObstacleDistance(ob, jx, jy);
        if (hitDist <= jr) {
          if (this.jet.boostTimer > 0) {
            // Boost smashes through obstacles for bonus points!
            this.score += 65 * this.multiplier;
            this.emitBurst(ob.x, ob.kind === 'laser' ? jy : ob.y + (ob.h ? ob.h / 2 : 0), 14, '#fbbf24', 200);
            this.spawnFloatingText(jx + 18, jy - 22, '+SHATTER', '#fbbf24');
            this.obstacles.splice(i, 1);
            continue;
          }
          if (this.jet.invuln <= 0) {
            this.handleDamage();
            this.obstacles.splice(i, 1);
            if (this.state === 'gameover') return;
            continue;
          }
        } else if (!ob.nearMissed && hitDist < 48 && this.isObstaclePassingPlayer(ob, jx)) {
          ob.nearMissed = true;
          this.registerNearMiss(jx, jy);
        }
      }
    }

    getObstacleDistance(ob, px, py) {
      if (ob.kind === 'mine' || ob.kind === 'meteor') {
        return Math.hypot(px - ob.x, py - ob.y) - ob.r;
      }
      if (ob.kind === 'missile') {
        const cx = clamp(px, ob.x - ob.w / 2, ob.x + ob.w / 2);
        const cy = clamp(py, ob.y - ob.h / 2, ob.y + ob.h / 2);
        return Math.hypot(px - cx, py - cy);
      }
      if (ob.kind === 'storm') {
        const cx = clamp(px, ob.x - ob.w * 0.42, ob.x + ob.w * 0.42);
        const cy = clamp(py, ob.y - ob.h * 0.36, ob.y + ob.h * 0.36);
        return Math.hypot(px - cx, py - cy);
      }
      if (ob.kind === 'pillar') {
        const cx = clamp(px, ob.x, ob.x + ob.w);
        const cy = clamp(py, ob.y, ob.y + ob.h);
        return Math.hypot(px - cx, py - cy);
      }
      if (ob.kind === 'laser') {
        if (py > ob.gapY + 6 && py < ob.gapY + ob.gapH - 6) {
          return 999; // Safe corridor
        }
        const cx = clamp(px, ob.x, ob.x + ob.w);
        const cy = py <= ob.gapY + 6 ? clamp(py, 0, ob.gapY) : clamp(py, ob.gapY + ob.gapH, this.height);
        return Math.hypot(px - cx, py - cy);
      }
      return 999;
    }

    isObstaclePassingPlayer(ob, px) {
      if (ob.kind === 'pillar' || ob.kind === 'laser') {
        return ob.x + ob.w * 0.5 < px + 18 && ob.x + ob.w * 0.5 > px - 28;
      }
      return ob.x < px + 18 && ob.x > px - 28;
    }

    registerNearMiss(jx, jy) {
      this.nearMisses += 1;
      this.combo += 1;
      this.comboTimer = 4.0;
      const mults = this.getUpgradeMultipliers();
      const bonusScore = Math.round(50 * this.multiplier);
      this.score += bonusScore;
      this.jet.boost = Math.min(100, this.jet.boost + 14);
      this.awardXp(Math.round(14 * mults.xpMult), false);
      this.trackMission('nearMiss', 1);
      window.soundEngine.nearMiss();
      this.spawnFloatingText(jx + 16, jy - 28, `NEAR MISS +${bonusScore}`, '#4cd4e8');
      this.emitBurst(jx + 12, jy, 8, '#4cd4e8', 130);
    }

    updateCollectibles(dt, mults) {
      const pullRadius = this.jet.magnetTimer > 0 ? Math.max(260, mults.magnetRadius * 2.6) : mults.magnetRadius;
      for (let i = this.collectibles.length - 1; i >= 0; i--) {
        const c = this.collectibles[i];
        c.phase += dt * 4;
        const dx = this.jet.x - c.x;
        const dy = this.jet.y - c.y;
        const dist = Math.hypot(dx, dy);

        if (dist < pullRadius && dist > 1) {
          const pull = (this.jet.magnetTimer > 0 ? 640 : 420) * dt;
          c.x += (dx / dist) * pull;
          c.y += (dy / dist) * pull;
        } else {
          c.x -= this.speed * dt;
        }

        if (c.x < -50) {
          this.collectibles.splice(i, 1);
          continue;
        }

        if (dist < c.r + 22) {
          if (c.kind === 'coin') {
            this.combo += 1;
            this.comboTimer = 3.5;
            const gain = Math.max(1, Math.round(4 * mults.bountyMult));
            this.runCredits += gain;
            this.save.data.credits += gain;
            this.score += Math.round(25 * this.multiplier);
            this.awardXp(Math.round(6 * mults.xpMult), false);
            this.trackMission('coins', 1);
            window.soundEngine.coin(this.combo);
            this.emitBurst(c.x, c.y, 7, '#f6c453', 110);
          } else if (c.kind === 'xp') {
            const gain = Math.round(42 * mults.xpMult);
            this.awardXp(gain, false);
            this.score += Math.round(60 * this.multiplier);
            window.soundEngine.powerup();
            this.spawnFloatingText(c.x, c.y - 16, `+${gain} XP`, '#4cd4e8');
            this.emitBurst(c.x, c.y, 12, '#4cd4e8', 150);
          } else if (c.kind === 'shield') {
            this.jet.shields = Math.min(3, this.jet.shields + 1);
            window.soundEngine.powerup();
            this.spawnFloatingText(c.x, c.y - 16, '+1 SHIELD', '#4cd4e8');
            this.emitBurst(c.x, c.y, 14, '#4cd4e8', 160);
          } else if (c.kind === 'magnet') {
            this.jet.magnetTimer = Math.max(this.jet.magnetTimer, 10);
            window.soundEngine.powerup();
            this.spawnFloatingText(c.x, c.y - 16, 'MAGNET 10s', '#34d399');
            this.emitBurst(c.x, c.y, 14, '#34d399', 160);
          }
          this.collectibles.splice(i, 1);
        }
      }
    }

    reachCheckpoint() {
      this.checkpoints += 1;
      this.save.data.totalCheckpoints += 1;
      this.lastCheckpointDist = this.nextCheckpointDist;
      this.checkpointSpan = Math.min(760, 500 + this.checkpoints * 25);
      this.nextCheckpointDist += this.checkpointSpan;

      // Cross-fade into next biome!
      this.prevBiomeIdx = this.biomeIdx;
      this.biomeIdx = this.checkpoints % BIOMES.length;
      this.biomeBlend = 0;
      this.cycle = Math.floor(this.checkpoints / BIOMES.length) + 1;

      const mults = this.getUpgradeMultipliers();
      // Base guaranteed checkpoint bonus
      const cpScore = Math.round(250 * this.multiplier * (1 + this.checkpoints * 0.12));
      this.score += cpScore;
      this.awardXp(Math.round((45 + this.checkpoints * 14) * mults.xpMult), false);
      this.trackMission('checkpoints', 1);

      // Clear close dangerous obstacles for fair transition
      this.obstacles = this.obstacles.filter((o) => o.x > this.jet.x + 260);
      this.flashAlpha = 0.34;
      this.flashColor = '#fde68a';
      this.shake = 9;
      this.emitBurst(this.jet.x + 20, this.jet.y, 28, '#fde68a', 260);
      window.soundEngine.checkpoint();

      // Prepare endless reward pick-1-of-3 modal
      this.currentRewards = generateCheckpointRewards(
        this.checkpoints,
        this.jet.hull,
        this.jet.maxHull,
        mults.bountyMult,
        mults.xpMult
      );
      this.state = 'checkpoint';
      const nextBiome = this.getCurrentBiomeName();
      this.cb.onCheckpoint?.({
        number: this.checkpoints,
        biomeName: nextBiome,
        bonusScore: cpScore,
        rewards: this.currentRewards,
      });
    }

    pickReward(index) {
      if (this.state !== 'checkpoint') return;
      const reward = this.currentRewards[index];
      if (!reward) return;

      window.soundEngine.powerup();
      if (reward.id === 'credits') {
        this.runCredits += reward.value;
        this.save.data.credits += reward.value;
        this.spawnFloatingText(this.jet.x + 16, this.jet.y - 26, `+${reward.value} CREDITS`, '#f6c453');
      } else if (reward.id === 'xp') {
        this.awardXp(reward.value, true);
        this.spawnFloatingText(this.jet.x + 16, this.jet.y - 26, `+${reward.value} XP`, '#4cd4e8');
      } else if (reward.id === 'shield') {
        this.jet.shields = Math.min(4, this.jet.shields + 1);
        this.spawnFloatingText(this.jet.x + 16, this.jet.y - 26, '+1 SHIELD', '#4cd4e8');
      } else if (reward.id === 'multiplier') {
        this.multiplier = Number((this.multiplier + reward.value).toFixed(1));
        this.spawnFloatingText(this.jet.x + 16, this.jet.y - 26, `SCORE x${this.multiplier}`, '#ff8a3d');
      } else if (reward.id === 'magnet') {
        this.jet.magnetTimer = Math.max(this.jet.magnetTimer, reward.value);
        this.spawnFloatingText(this.jet.x + 16, this.jet.y - 26, 'SUPER MAGNET!', '#34d399');
      } else if (reward.id === 'overcharge') {
        this.jet.boost = 100;
        this.jet.boostTimer = reward.value;
        this.jet.invuln = Math.max(this.jet.invuln, reward.value + 0.3);
        window.soundEngine.boost();
        this.spawnFloatingText(this.jet.x + 16, this.jet.y - 26, 'OVERCHARGE!', '#fbbf24');
      } else if (reward.id === 'repair') {
        this.jet.hull = Math.min(this.jet.maxHull, this.jet.hull + 1);
        this.spawnFloatingText(this.jet.x + 16, this.jet.y - 26, '+1 HULL', '#34d399');
      }

      this.save.save();
      this.jet.invuln = Math.max(this.jet.invuln, 1.4);
      this.state = 'playing';
      this.lastFrame = performance.now();
      this.cb.onStateChange?.(this.state);
      this.cb.onHudUpdate?.(this.getHudSnapshot());
    }

    handleDamage() {
      if (this.jet.shields > 0) {
        this.jet.shields -= 1;
        this.jet.invuln = 1.6;
        this.shake = 12;
        this.flashAlpha = 0.25;
        this.flashColor = '#4cd4e8';
        window.soundEngine.shieldBreak();
        this.emitBurst(this.jet.x, this.jet.y, 22, '#4cd4e8', 220);
        this.spawnFloatingText(this.jet.x, this.jet.y - 26, 'SHIELD BLOCKED', '#4cd4e8');
        return;
      }

      this.jet.hull -= 1;
      this.combo = 0;
      this.shake = 16;
      this.flashAlpha = 0.32;
      this.flashColor = '#f87171';
      this.emitBurst(this.jet.x, this.jet.y, 26, '#ff6b35', 240);

      if (this.jet.hull <= 0) {
        window.soundEngine.hit();
        this.finishRun();
      } else {
        this.jet.invuln = 1.85;
        window.soundEngine.hit();
        this.spawnFloatingText(this.jet.x, this.jet.y - 26, 'HULL HIT!', '#f87171');
      }
    }

    finishRun() {
      this.state = 'gameover';
      const mults = this.getUpgradeMultipliers();
      const distBonusCredits = Math.round((this.distance / 28) * mults.bountyMult);
      this.runCredits += distBonusCredits;
      this.save.data.credits += distBonusCredits;

      const finalDist = Math.round(this.distance);
      const finalScore = Math.round(this.score);
      const isNewBest = finalDist > this.save.data.bestDistance || finalScore > this.save.data.bestScore;
      if (finalDist > this.save.data.bestDistance) this.save.data.bestDistance = finalDist;
      if (finalScore > this.save.data.bestScore) this.save.data.bestScore = finalScore;
      this.save.save();

      this.cb.onGameOver?.({
        distance: finalDist,
        score: finalScore,
        checkpoints: this.checkpoints,
        nearMisses: this.nearMisses,
        creditsEarned: this.runCredits,
        xpEarned: this.runXp,
        isNewBest,
      });
    }

    awardXp(amount, announce = false) {
      if (amount <= 0) return;
      this.runXp += amount;
      const res = this.save.addXp(amount);
      if (res.levelsGained > 0) {
        window.soundEngine.levelUp();
        this.cb.onToast?.(`LEVEL UP! LV ${res.level} (+${res.bonusCredits} Credits)`, 'cyan');
      } else if (announce) {
        this.save.save();
      }
    }

    trackMission(type, amount) {
      const done = this.save.updateMissionProgress(type, amount);
      done.forEach((m) => {
        window.soundEngine.levelUp();
        this.cb.onToast?.(`MISSION CLEAR: +${m.credits} cr · +${m.xp} XP`, 'emerald');
      });
    }

    emitBurst(x, y, count, color, speed = 160) {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = speed * (0.35 + Math.random() * 0.8);
        this.particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          life: 1,
          size: 2 + Math.random() * 3.5,
          color,
        });
      }
    }

    spawnFloatingText(x, y, text, color = '#ffffff') {
      this.floatingTexts.push({ x, y, text, color, life: 1 });
    }

    updateParticles(dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.94;
        p.vy *= 0.94;
        p.life -= dt * 1.9;
        if (p.life <= 0) this.particles.splice(i, 1);
      }
    }

    updateFloatingTexts(dt) {
      for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
        const ft = this.floatingTexts[i];
        ft.y -= 44 * dt;
        ft.life -= dt * 1.15;
        if (ft.life <= 0) this.floatingTexts.splice(i, 1);
      }
    }

    getCurrentBiomeName() {
      const b = BIOMES[this.biomeIdx];
      return this.cycle > 1 ? `${b.name} ${window.JET_DATA.toRoman(this.cycle)}` : b.name;
    }

    getBlendedBiome() {
      const a = BIOMES[this.prevBiomeIdx];
      const b = BIOMES[this.biomeIdx];
      const t = this.biomeBlend;
      return {
        skyTop: lerpColor(a.skyTop, b.skyTop, t),
        skyMid: lerpColor(a.skyMid, b.skyMid, t),
        skyBottom: lerpColor(a.skyBottom, b.skyBottom, t),
        sunColor: lerpColor(a.sunColor, b.sunColor, t),
        sunGlow: b.sunGlow,
        sunX: lerp(a.sunX, b.sunX, t),
        sunY: lerp(a.sunY, b.sunY, t),
        sunR: lerp(a.sunR, b.sunR, t),
        farMountain: lerpColor(a.farMountain, b.farMountain, t),
        midMountain: lerpColor(a.midMountain, b.midMountain, t),
        nearRidge: lerpColor(a.nearRidge, b.nearRidge, t),
        obstacleMain: lerpColor(a.obstacleMain, b.obstacleMain, t),
        obstacleEdge: lerpColor(a.obstacleEdge, b.obstacleEdge, t),
        obstacleGlow: b.obstacleGlow,
        cloudColor: b.cloudColor,
        stars: lerp(a.stars, b.stars, t),
        aurora: b.aurora,
        weather: b.weather,
      };
    }

    getHudSnapshot() {
      const prog = clamp(
        (this.distance - this.lastCheckpointDist) / Math.max(1, this.nextCheckpointDist - this.lastCheckpointDist),
        0,
        1
      );
      return {
        distance: Math.round(this.distance),
        score: Math.round(this.score),
        combo: this.combo,
        multiplier: this.multiplier,
        biomeName: this.getCurrentBiomeName().toUpperCase(),
        nextCpNum: this.checkpoints + 1,
        nextCpDist: Math.max(0, Math.round(this.nextCheckpointDist - this.distance)),
        cpProgress: prog,
        hull: this.jet.hull,
        maxHull: this.jet.maxHull,
        shields: this.jet.shields,
        credits: this.save.data.credits,
        level: this.save.data.level,
        boost: this.jet.boost,
        boostActive: this.jet.boostTimer > 0,
        magnetTimer: this.jet.magnetTimer,
      };
    }

    // ==================== Rendering ====================

    render() {
      const ctx = this.ctx;
      const w = this.width;
      const h = this.height;
      const b = this.getBlendedBiome();

      ctx.save();
      if (this.shake > 0.4) {
        ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
      }

      // 1. Sky gradient
      const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
      skyGrad.addColorStop(0, b.skyTop);
      skyGrad.addColorStop(0.55, b.skyMid);
      skyGrad.addColorStop(1, b.skyBottom);
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, w, h);

      // 2. Stars
      if (b.stars > 0.02) {
        for (const s of this.stars) {
          const alpha = b.stars * (0.45 + 0.55 * Math.sin(this.time * 2.2 + s.twinkle));
          ctx.fillStyle = `rgba(255,255,255,${alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 3. Aurora ribbon
      if (b.aurora) {
        ctx.save();
        ctx.globalAlpha = 0.24;
        const ag = ctx.createLinearGradient(0, h * 0.12, w, h * 0.4);
        ag.addColorStop(0, 'rgba(52, 211, 153, 0)');
        ag.addColorStop(0.35, 'rgba(52, 211, 153, 0.9)');
        ag.addColorStop(0.7, 'rgba(56, 189, 248, 0.85)');
        ag.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.strokeStyle = ag;
        ctx.lineWidth = 46;
        ctx.beginPath();
        for (let x = -40; x <= w + 40; x += 40) {
          const y = h * 0.22 + Math.sin(x * 0.0045 + this.time * 0.55) * 32;
          if (x === -40) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.restore();
      }

      // 4. Sun / Moon
      const sx = w * b.sunX;
      const sy = h * b.sunY;
      const halo = ctx.createRadialGradient(sx, sy, b.sunR * 0.3, sx, sy, b.sunR * 3.1);
      halo.addColorStop(0, b.sunGlow);
      halo.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(sx, sy, b.sunR * 3.1, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = b.sunColor;
      ctx.beginPath();
      ctx.arc(sx, sy, b.sunR, 0, Math.PI * 2);
      ctx.fill();

      // 5. Parallax Clouds
      ctx.fillStyle = b.cloudColor;
      for (const c of this.clouds) {
        ctx.globalAlpha = c.alpha * 0.85;
        ctx.beginPath();
        ctx.roundRect(c.x, c.y, c.w, c.h, c.h * 0.5);
        ctx.arc(c.x + c.w * 0.32, c.y, c.h * 0.55, Math.PI, 0);
        ctx.arc(c.x + c.w * 0.62, c.y + 2, c.h * 0.48, Math.PI, 0);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // 6. Layered mountains / skyline silhouettes
      this.drawMountainLayer(b.farMountain, h * 0.72, 62, 0.08, 0.0045);
      if (b.weather === 'city') {
        this.drawCitySilhouette(b.midMountain, h * 0.86, 0.16);
      } else {
        this.drawMountainLayer(b.midMountain, h * 0.81, 48, 0.18, 0.0075);
      }
      this.drawMountainLayer(b.nearRidge, h * 0.91, 28, 0.36, 0.012);

      // 7. Weather particles
      this.drawWeather(b);

      // 8. Speed lines during boost
      if (this.jet.boostTimer > 0) {
        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.lineWidth = 1.6;
        for (let i = 0; i < 16; i++) {
          const lx = ((i * 197 - this.scrollDist * 2.4) % (w + 180) + (w + 180)) % (w + 180) - 90;
          const ly = (i * 73 + 29) % h;
          ctx.beginPath();
          ctx.moveTo(lx, ly);
          ctx.lineTo(lx + 72, ly);
          ctx.stroke();
        }
      }

      // 9. Checkpoint Gate
      if (this.checkpointGate) {
        this.drawCheckpointGate(this.checkpointGate.x);
      }

      // 10. Collectibles
      this.drawCollectibles();

      // 11. Obstacles
      this.drawObstacles(b);

      // 12. Contrail & particles
      for (const t of this.trail) {
        ctx.globalAlpha = Math.max(0, t.life * 0.6);
        ctx.fillStyle = t.color;
        ctx.beginPath();
        ctx.arc(t.x, t.y, t.size * t.life, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      for (const p of this.particles) {
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // 13. Player Jet
      const blink = this.jet.invuln > 0 && this.jet.boostTimer <= 0 && Math.floor(this.time * 18) % 2 === 0;
      if (!blink) {
        ctx.save();
        ctx.translate(this.jet.x, this.jet.y);
        ctx.rotate(this.jet.tilt);
        if (this.jet.magnetTimer > 0) {
          ctx.strokeStyle = `rgba(52, 211, 153, ${0.28 + Math.sin(this.time * 8) * 0.14})`;
          ctx.lineWidth = 2;
          ctx.setLineDash([8, 8]);
          ctx.beginPath();
          ctx.arc(0, 0, 44, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        const jetScale = this.state === 'menu'
          ? (this.width < 520 ? 1.25 : 1.72)
          : (this.width < 520 ? 0.92 : 1.08);
        drawJet(ctx, this.getActiveJet(), this.time, jetScale, {
          boosting: this.jet.boostTimer > 0,
          shielded: this.jet.shields > 0,
        });
        ctx.restore();
      }

      // 14. Floating feedback text
      ctx.font = '700 13px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      for (const ft of this.floatingTexts) {
        ctx.globalAlpha = Math.max(0, ft.life);
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
      }
      ctx.globalAlpha = 1;

      // 15. Transition flash overlay
      if (this.flashAlpha > 0.01) {
        ctx.fillStyle = this.flashColor;
        ctx.globalAlpha = this.flashAlpha;
        ctx.fillRect(0, 0, w, h);
        ctx.globalAlpha = 1;
      }

      ctx.restore();
    }

    drawMountainLayer(color, baseY, amp, speedRatio, freq) {
      const ctx = this.ctx;
      const offset = this.scrollDist * speedRatio;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, this.height);
      const step = 34;
      for (let x = 0; x <= this.width + step; x += step) {
        const sample = (x + offset) * freq + this.mountainSeed;
        const y =
          baseY -
          Math.abs(Math.sin(sample)) * amp -
          Math.sin(sample * 2.1) * (amp * 0.35);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(this.width, this.height);
      ctx.closePath();
      ctx.fill();
    }

    drawCitySilhouette(color, baseY, speedRatio) {
      const ctx = this.ctx;
      const bWidth = 48;
      const offset = (this.scrollDist * speedRatio) % bWidth;
      const startIdx = Math.floor((this.scrollDist * speedRatio) / bWidth);
      const count = Math.ceil(this.width / bWidth) + 2;

      for (let i = 0; i < count; i++) {
        const seed = Math.sin((startIdx + i) * 12.9898) * 43758.5453;
        const frac = seed - Math.floor(seed);
        const bh = 38 + frac * 112;
        const x = i * bWidth - offset;
        const y = baseY - bh;
        ctx.fillStyle = color;
        ctx.fillRect(x, y, bWidth - 4, this.height - y);
        // Subtle lit windows
        ctx.fillStyle = 'rgba(246, 196, 83, 0.32)';
        if (frac > 0.35) {
          for (let wy = y + 10; wy < baseY - 12; wy += 16) {
            ctx.fillRect(x + 8, wy, 5, 6);
            ctx.fillRect(x + 22, wy, 5, 6);
          }
        }
      }
    }

    drawWeather(b) {
      const ctx = this.ctx;
      if (b.weather === 'rain') {
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.34)';
        ctx.lineWidth = 1.4;
        for (const p of this.weatherParts) {
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - 10, p.y + 18);
          ctx.stroke();
        }
      } else if (b.weather === 'snow') {
        ctx.fillStyle = 'rgba(248, 250, 252, 0.72)';
        for (const p of this.weatherParts) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (b.weather === 'dust' || b.weather === 'space') {
        ctx.fillStyle = b.weather === 'dust' ? 'rgba(254, 215, 170, 0.42)' : 'rgba(255, 255, 255, 0.45)';
        for (const p of this.weatherParts) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 0.7, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    drawCheckpointGate(x) {
      const ctx = this.ctx;
      const g = ctx.createLinearGradient(x - 32, 0, x + 32, 0);
      g.addColorStop(0, 'rgba(246, 196, 83, 0)');
      g.addColorStop(0.5, 'rgba(246, 196, 83, 0.7)');
      g.addColorStop(1, 'rgba(246, 196, 83, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - 32, 0, 64, this.height);

      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 3;
      ctx.setLineDash([12, 10]);
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, this.height);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#fde68a';
      ctx.font = '700 13px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`CHECKPOINT ${this.checkpoints + 1}`, x, 86);
    }

    drawCollectibles() {
      const ctx = this.ctx;
      for (const c of this.collectibles) {
        const bob = Math.sin(c.phase) * 3;
        const y = c.y + bob;
        ctx.save();
        ctx.translate(c.x, y);

        if (c.kind === 'coin') {
          ctx.fillStyle = '#f6c453';
          ctx.beginPath();
          ctx.arc(0, 0, c.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#fef3c7';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, c.r - 3.5, 0, Math.PI * 2);
          ctx.stroke();
        } else if (c.kind === 'xp') {
          ctx.rotate(this.time * 2.2);
          ctx.fillStyle = '#4cd4e8';
          ctx.beginPath();
          for (let i = 0; i < 8; i++) {
            const rad = i % 2 === 0 ? c.r + 3 : c.r * 0.45;
            const ang = (i * Math.PI) / 4;
            if (i === 0) ctx.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
            else ctx.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
          }
          ctx.closePath();
          ctx.fill();
        } else if (c.kind === 'shield') {
          ctx.fillStyle = 'rgba(76, 212, 232, 0.25)';
          ctx.strokeStyle = '#4cd4e8';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(0, 0, c.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#e0f2fe';
          ctx.font = '700 11px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('S', 0, 1);
        } else if (c.kind === 'magnet') {
          ctx.fillStyle = 'rgba(52, 211, 153, 0.25)';
          ctx.strokeStyle = '#34d399';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(0, 0, c.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#d1fae5';
          ctx.font = '700 11px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('M', 0, 1);
        }
        ctx.restore();
      }
    }

    drawObstacles(b) {
      const ctx = this.ctx;
      for (const ob of this.obstacles) {
        if (ob.kind === 'pillar') {
          ctx.fillStyle = b.obstacleMain;
          ctx.fillRect(ob.x, ob.y, ob.w, ob.h);
          ctx.fillStyle = b.obstacleEdge;
          const capY = ob.fromTop ? ob.y + ob.h - 6 : ob.y;
          ctx.fillRect(ob.x - 3, capY, ob.w + 6, 6);
          ctx.strokeStyle = b.obstacleEdge;
          ctx.globalAlpha = 0.55;
          ctx.lineWidth = 2;
          ctx.strokeRect(ob.x + 1, ob.y + 1, ob.w - 2, ob.h - 2);
          ctx.globalAlpha = 1;
        } else if (ob.kind === 'laser') {
          // Safe gap emitters
          ctx.fillStyle = b.obstacleMain;
          ctx.fillRect(ob.x - 2, ob.gapY - 12, ob.w + 4, 12);
          ctx.fillRect(ob.x - 2, ob.gapY + ob.gapH, ob.w + 4, 12);
          // Active laser beams top and bottom
          const pulse = 0.65 + 0.35 * Math.sin(this.time * 16);
          ctx.fillStyle = `rgba(248, 113, 113, ${pulse})`;
          ctx.fillRect(ob.x + 5, 0, ob.w - 10, ob.gapY - 10);
          ctx.fillRect(ob.x + 5, ob.gapY + ob.gapH + 10, ob.w - 10, this.height);
          ctx.fillStyle = '#fecaca';
          ctx.fillRect(ob.x + 9, 0, 4, ob.gapY - 10);
          ctx.fillRect(ob.x + 9, ob.gapY + ob.gapH + 10, 4, this.height);
        } else if (ob.kind === 'mine') {
          ctx.save();
          ctx.translate(ob.x, ob.y);
          ctx.rotate(this.time * 1.4 + ob.phase);
          ctx.fillStyle = b.obstacleMain;
          ctx.strokeStyle = b.obstacleEdge;
          ctx.lineWidth = 2;
          for (let s = 0; s < 8; s++) {
            const ang = (s * Math.PI) / 4;
            ctx.beginPath();
            ctx.moveTo(Math.cos(ang - 0.16) * (ob.r - 4), Math.sin(ang - 0.16) * (ob.r - 4));
            ctx.lineTo(Math.cos(ang) * (ob.r + 9), Math.sin(ang) * (ob.r + 9));
            ctx.lineTo(Math.cos(ang + 0.16) * (ob.r - 4), Math.sin(ang + 0.16) * (ob.r - 4));
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          }
          ctx.beginPath();
          ctx.arc(0, 0, ob.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = `rgba(248, 113, 113, ${0.55 + 0.45 * Math.sin(this.time * 10 + ob.phase)})`;
          ctx.beginPath();
          ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (ob.kind === 'missile') {
          if (ob.telegraph > 0) {
            // Clear telegraph warning line
            const alpha = 0.25 + 0.55 * Math.abs(Math.sin(this.time * 24));
            ctx.strokeStyle = `rgba(248, 113, 113, ${alpha})`;
            ctx.lineWidth = 2;
            ctx.setLineDash([10, 8]);
            ctx.beginPath();
            ctx.moveTo(0, ob.y);
            ctx.lineTo(this.width, ob.y);
            ctx.stroke();
            ctx.setLineDash([]);
            // Right edge chevron alert
            ctx.fillStyle = '#f87171';
            ctx.fillRect(this.width - 28, ob.y - 12, 22, 24);
            ctx.fillStyle = '#111318';
            ctx.font = '700 15px "JetBrains Mono", monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('!', this.width - 17, ob.y + 1);
            continue;
          }
          ctx.save();
          ctx.translate(ob.x, ob.y);
          // Exhaust
          ctx.fillStyle = '#ff6b35';
          ctx.beginPath();
          ctx.moveTo(22, -4);
          ctx.lineTo(42 + Math.random() * 14, 0);
          ctx.lineTo(22, 4);
          ctx.closePath();
          ctx.fill();
          // Body
          ctx.fillStyle = '#e2e8f0';
          ctx.beginPath();
          ctx.moveTo(-24, 0);
          ctx.lineTo(-10, -8);
          ctx.lineTo(22, -7);
          ctx.lineTo(22, 7);
          ctx.lineTo(-10, 8);
          ctx.closePath();
          ctx.fill();
          // Red warhead nose
          ctx.fillStyle = '#ef4444';
          ctx.beginPath();
          ctx.moveTo(-24, 0);
          ctx.lineTo(-10, -8);
          ctx.lineTo(-10, 8);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        } else if (ob.kind === 'storm') {
          ctx.save();
          ctx.translate(ob.x, ob.y);
          ctx.fillStyle = '#1e293b';
          ctx.beginPath();
          ctx.roundRect(-ob.w * 0.45, -ob.h * 0.25, ob.w * 0.9, ob.h * 0.6, 24);
          ctx.arc(-ob.w * 0.22, -ob.h * 0.14, 24, 0, Math.PI * 2);
          ctx.arc(ob.w * 0.06, -ob.h * 0.24, 28, 0, Math.PI * 2);
          ctx.arc(ob.w * 0.28, -ob.h * 0.1, 20, 0, Math.PI * 2);
          ctx.fill();
          // Lightning arc glow
          if (Math.sin(ob.pulse) > 0.2) {
            ctx.strokeStyle = '#fde047';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.moveTo(-12, 8);
            ctx.lineTo(2, 18);
            ctx.lineTo(-6, 22);
            ctx.lineTo(14, 34);
            ctx.stroke();
          }
          ctx.restore();
        } else if (ob.kind === 'meteor') {
          ctx.save();
          ctx.translate(ob.x, ob.y);
          // Fire tail
          const g = ctx.createLinearGradient(0, 0, 56, -34);
          g.addColorStop(0, 'rgba(251, 146, 60, 0.85)');
          g.addColorStop(1, 'rgba(251, 146, 60, 0)');
          ctx.strokeStyle = g;
          ctx.lineWidth = ob.r * 1.1;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(52, -30);
          ctx.stroke();

          ctx.rotate(ob.rot);
          ctx.fillStyle = '#334155';
          ctx.strokeStyle = '#fb923c';
          ctx.lineWidth = 2;
          ctx.beginPath();
          for (let k = 0; k < 7; k++) {
            const ang = (k * Math.PI * 2) / 7;
            const rad = ob.r * (k % 2 === 0 ? 1.05 : 0.82);
            if (k === 0) ctx.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
            else ctx.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }
    }
  }

  window.JetGame = JetGame;
})();
