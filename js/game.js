/**
 * Hardened, high-performance Three.js 3D chase-camera game engine for JET.
 * Includes GPU object pooling (zero runtime allocs for trails/particles),
 * WebGL context-loss recovery, adaptive pixel ratio, visibility auto-pause,
 * throttled HUD updates, cached biome colors, and safe resource disposal.
 */
(function () {
  const { BIOMES, generateCheckpointRewards } = window.JET_DATA;
  const {
    createJetMesh,
    updateSkyCanvas,
    createObstacleMesh,
    createCollectibleMesh,
    createCheckpointPortal,
    createCorridorArch,
  } = window.JET_3D;

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  const hexCache = new Map();
  function hexToRgb(hex) {
    let rgb = hexCache.get(hex);
    if (!rgb) {
      const clean = hex.replace('#', '');
      const n = parseInt(clean, 16);
      rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
      hexCache.set(hex, rgb);
    }
    return rgb;
  }

  function lerpColorInto(target, c1, c2, t) {
    const a = hexToRgb(c1);
    const b = hexToRgb(c2);
    target.setRGB(
      lerp(a[0], b[0], t) / 255,
      lerp(a[1], b[1], t) / 255,
      lerp(a[2], b[2], t) / 255
    );
    return target;
  }

  function lerpRgbCss(c1, c2, t) {
    const a = hexToRgb(c1);
    const b = hexToRgb(c2);
    return `rgb(${Math.round(lerp(a[0], b[0], t))},${Math.round(lerp(a[1], b[1], t))},${Math.round(lerp(a[2], b[2], t))})`;
  }

  class JetGame {
    constructor(canvas, saveManager, callbacks) {
      this.canvas = canvas;
      this.save = saveManager;
      this.cb = callbacks;

      this.width = Math.max(1, window.innerWidth);
      this.height = Math.max(1, window.innerHeight);
      this.baseDpr = Math.min(window.devicePixelRatio || 1, 1.75);
      this.currentDpr = this.baseDpr;
      this.avgFrameMs = 16.7;
      this.perfCooldown = 0;

      // Game states: 'menu' | 'playing' | 'paused' | 'checkpoint' | 'gameover'
      this.state = 'menu';
      this.time = 0;
      this.lastFrame = 0;
      this.rafId = null;
      this.contextLost = false;
      this.hidden = document.hidden;
      this.suspended = false;
      this._forceRender = true;
      this.hudAccum = 0;
      this.resizeTimer = null;
      this.lastFov = 62;

      // Biome cross-fade
      this.biomeIdx = 0;
      this.prevBiomeIdx = 0;
      this.biomeBlend = 1;
      this.cycle = 1;
      this.lastSkyUpdate = 0;

      // Flight corridor bounds
      this.boundX = 10.6;
      this.minY = 2.0;
      this.maxY = 11.4;

      // World scroll
      this.baseSpeed = 48;
      this.speed = 48;
      this.scrollDist = 0;

      // Player state
      this.jet = {
        x: 4.2,
        y: 6.1,
        vx: 0,
        vy: 0,
        roll: 0,
        pitch: 0,
        yaw: 0,
        hull: 3,
        maxHull: 3,
        shields: 0,
        invuln: 0,
        boost: 100,
        boostTimer: 0,
        magnetTimer: 0,
        ammoMax: 5,
        ammo: 5,
        fireCooldown: 0,
        reloading: false,
        reloadTimer: 0,
        reloadDuration: 2.5,
        flipActive: false,
        flipTimer: 0,
        flipDuration: 0.56,
        flipDir: 1,
        flipCooldown: 0,
      };
      this.menuFlipTimer = 3.2;

      // Run metrics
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

      // Entities & reusable pools
      this.obstacles = [];
      this.collectibles = [];
      this.particlePool = [];
      this.trailPool = [];
      this.bulletPool = [];
      this.telegraphPool = [];
      this.trailMesh = null;
      this.particleMesh = null;
      this.trailNormalColor = new THREE.Color(0x38bdf8);
      this.trailBoostColor = new THREE.Color(0xfbbf24);
      this._burstColor = new THREE.Color(0xffffff);
      this._tmpObj = new THREE.Object3D();
      this._zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
      this._trailDirty = false;
      this._particleDirty = false;
      this._cachedMults = null;
      this.trailCursor = 0;
      this.particleCursor = 0;
      this.bulletCursor = 0;
      this.trailSpawnAccum = 0;
      this.scenery = [];
      this.clouds = [];
      this.arches = [];
      this.archTimer = 1.6;
      this.windX = 0;
      this.windPhase = 0;
      this.spawnTimer = 1.1;
      this.collectibleTimer = 0.7;
      this.shake = 0;
      this.flashAlpha = 0;
      this.flashEl = null;
      this.currentRewards = [];
      this.jetIdBuilt = null;
      this.tmpColor = new THREE.Color();

      // Input (Finger drag + Accelerometer tilt)
      this.activeTouchId = null;
      this.dragActive = false;
      this.dragLastX = 0;
      this.dragLastY = 0;
      this.dragLastTime = 0;
      this.dragTargetX = 0;
      this.dragTargetY = 5.5;
      this.lastTapTime = 0;
      this.lastTapX = 0;
      this.lastTapY = 0;

      // Accelerometer / DeviceOrientation state
      this.tiltListening = false;
      this.tiltHasData = false;
      this.tiltCalibrated = false;
      this.tiltRawX = 0;
      this.tiltRawY = 0;
      this.tiltNeutralX = 0;
      this.tiltNeutralY = 0;
      this.tiltSmoothX = 0;
      this.tiltSmoothY = 0;
      this.tiltWarnTimer = null;
      this.orientationHandler = null;

      this.initOverlayFX();
      if (!this.initThree()) return;
      this.buildWorld();
      this.initPools();
      this.applyBiomeVisuals(1, true);
      this.refreshJetModel();
      this.bindEvents();
      this.startLoop();
    }

    initOverlayFX() {
      const flash = document.createElement('div');
      flash.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:8;opacity:0;background:#fff;will-change:opacity;';
      document.body.appendChild(flash);
      this.flashEl = flash;
    }

    triggerFlash(color, alpha) {
      if (!this.flashEl) return;
      this.flashEl.style.background = color;
      this.flashAlpha = alpha;
      this.flashEl.style.opacity = String(alpha);
    }

    initThree() {
      try {
        this.renderer = new THREE.WebGLRenderer({
          canvas: this.canvas,
          antialias: this.baseDpr < 1.6,
          powerPreference: 'high-performance',
          stencil: false,
        });
      } catch (err) {
        this.cb.onToast?.('WebGL unavailable — try enabling hardware acceleration.', 'gold');
        return false;
      }

      this.renderer.setPixelRatio(this.currentDpr);
      this.renderer.setSize(this.width, this.height, false);
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;

      this.scene = new THREE.Scene();
      this.scene.fog = new THREE.Fog(0x3b82f6, 52, 185);

      this.camera = new THREE.PerspectiveCamera(62, this.width / this.height, 0.2, 340);
      this.camera.position.set(0, 6.2, 12.2);

      // Lighting rig
      this.hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x1e3a5f, 1.15);
      this.scene.add(this.hemiLight);

      this.sunLight = new THREE.DirectionalLight(0xfff7ed, 1.35);
      this.sunLight.position.set(32, 48, 22);
      this.scene.add(this.sunLight);

      this.rimLight = new THREE.DirectionalLight(0x38bdf8, 0.55);
      this.rimLight.position.set(-28, 18, -32);
      this.scene.add(this.rimLight);

      // Sky dome gradient texture
      this.skyCanvas = document.createElement('canvas');
      this.skyCanvas.width = 4;
      this.skyCanvas.height = 128;
      const b0 = BIOMES[0];
      updateSkyCanvas(this.skyCanvas, b0.skyTop, b0.skyMid, b0.skyBottom);
      this.skyTex = new THREE.CanvasTexture(this.skyCanvas);
      this.skyDome = new THREE.Mesh(
        new THREE.SphereGeometry(260, 20, 12),
        new THREE.MeshBasicMaterial({ map: this.skyTex, side: THREE.BackSide, fog: false })
      );
      this.scene.add(this.skyDome);

      // Glowing 3D Sun / Moon with soft radial halo sprite
      this.sunGroup = new THREE.Group();
      this.sunDisc = new THREE.Mesh(
        new THREE.SphereGeometry(11, 16, 12),
        new THREE.MeshBasicMaterial({ color: 0xfde68a, fog: false })
      );
      const haloCanvas = document.createElement('canvas');
      haloCanvas.width = 128;
      haloCanvas.height = 128;
      const hctx = haloCanvas.getContext('2d');
      const hgrad = hctx.createRadialGradient(64, 64, 14, 64, 64, 64);
      hgrad.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
      hgrad.addColorStop(0.45, 'rgba(255, 255, 255, 0.24)');
      hgrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      hctx.fillStyle = hgrad;
      hctx.fillRect(0, 0, 128, 128);
      const haloTex = new THREE.CanvasTexture(haloCanvas);
      this.sunHalo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: haloTex,
          color: 0xfde68a,
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          fog: false,
        })
      );
      this.sunHalo.scale.set(58, 58, 1);
      this.sunGroup.add(this.sunDisc, this.sunHalo);
      this.sunGroup.position.set(42, 34, -175);
      this.scene.add(this.sunGroup);

      // Starfield
      const starPos = new Float32Array(140 * 3);
      for (let i = 0; i < 140; i++) {
        starPos[i * 3] = (Math.random() - 0.5) * 260;
        starPos[i * 3 + 1] = 18 + Math.random() * 110;
        starPos[i * 3 + 2] = -60 - Math.random() * 150;
      }
      const starGeo = new THREE.BufferGeometry();
      starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
      this.starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 1.15, transparent: true, opacity: 0, fog: false });
      this.stars = new THREE.Points(starGeo, this.starMat);
      this.scene.add(this.stars);

      // Aurora ribbon
      const aurGeo = new THREE.PlaneGeometry(180, 18, 22, 1);
      const posAttr = aurGeo.attributes.position;
      for (let i = 0; i < posAttr.count; i++) {
        const px = posAttr.getX(i);
        posAttr.setZ(i, Math.sin(px * 0.05) * 14);
      }
      aurGeo.computeVertexNormals();
      this.auroraMat = new THREE.MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      });
      this.aurora = new THREE.Mesh(aurGeo, this.auroraMat);
      this.aurora.position.set(0, 46, -155);
      this.aurora.rotation.x = 0.25;
      this.scene.add(this.aurora);

      // Ground altitude shadow disc
      this.shadowDisc = new THREE.Mesh(
        new THREE.CircleGeometry(1.75, 16).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({
          color: 0x050b14,
          transparent: true,
          opacity: 0.36,
          depthWrite: false,
        })
      );
      this.shadowDisc.position.set(0, -0.35, 0);
      this.scene.add(this.shadowDisc);

      // Magnet aura ring
      this.magnetRing = new THREE.Mesh(
        new THREE.TorusGeometry(2.9, 0.07, 8, 24).rotateX(Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.65 })
      );
      this.magnetRing.visible = false;
      this.scene.add(this.magnetRing);

      // Weather points
      const wCount = 160;
      const wPos = new Float32Array(wCount * 3);
      for (let i = 0; i < wCount; i++) {
        wPos[i * 3] = (Math.random() - 0.5) * 56;
        wPos[i * 3 + 1] = Math.random() * 24;
        wPos[i * 3 + 2] = -Math.random() * 140 + 14;
      }
      const wGeo = new THREE.BufferGeometry();
      wGeo.setAttribute('position', new THREE.BufferAttribute(wPos, 3));
      this.weatherMat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.35, transparent: true, opacity: 0 });
      this.weatherPoints = new THREE.Points(wGeo, this.weatherMat);
      this.scene.add(this.weatherPoints);

      // Speed lines for Afterburner Boost
      this.speedLines = new THREE.Group();
      const slMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7, transparent: true, opacity: 0.52 });
      const slGeom = new THREE.BoxGeometry(0.08, 0.08, 9);
      for (let i = 0; i < 16; i++) {
        const line = new THREE.Mesh(slGeom, slMat);
        const angle = (i / 16) * Math.PI * 2;
        const rad = 6 + Math.random() * 10;
        line.position.set(Math.cos(angle) * rad, 6 + Math.sin(angle) * (rad * 0.5), -Math.random() * 110);
        this.speedLines.add(line);
      }
      this.speedLines.visible = false;
      this.scene.add(this.speedLines);

      return true;
    }

    initPools() {
      // Zero-allocation InstancedMesh contrail pool (1 geometry, 1 material, 1 draw call)
      const trailCount = 56;
      const trailGeo = new THREE.BoxGeometry(0.12, 0.12, 0.7);
      const trailMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.62 });
      this.trailMesh = new THREE.InstancedMesh(trailGeo, trailMat, trailCount);
      this.trailMesh.frustumCulled = false;
      this.trailMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.trailMesh.visible = false;
      for (let i = 0; i < trailCount; i++) {
        this.trailMesh.setMatrixAt(i, this._zeroMatrix);
        this.trailMesh.setColorAt(i, this.trailNormalColor);
        this.trailPool.push({ x: 0, y: 0, z: 0, life: 0, active: false });
      }
      this.trailMesh.instanceMatrix.needsUpdate = true;
      if (this.trailMesh.instanceColor) this.trailMesh.instanceColor.needsUpdate = true;
      this.scene.add(this.trailMesh);

      // Zero-allocation InstancedMesh particle burst pool (1 geometry, 1 material, 1 draw call)
      const partCount = 72;
      const partGeo = new THREE.OctahedronGeometry(0.28, 0);
      const partMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      this.particleMesh = new THREE.InstancedMesh(partGeo, partMat, partCount);
      this.particleMesh.frustumCulled = false;
      this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.particleMesh.visible = false;
      for (let i = 0; i < partCount; i++) {
        this.particleMesh.setMatrixAt(i, this._zeroMatrix);
        this.particleMesh.setColorAt(i, this._burstColor);
        this.particlePool.push({ x: 0, y: 0, z: 0, rx: 0, vx: 0, vy: 0, vz: 0, life: 0, active: false });
      }
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
      this.scene.add(this.particleMesh);

      // Reusable missile telegraph warning lines (shared geometry & material)
      this.telegraphGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 8),
        new THREE.Vector3(0, 0, -165),
      ]);
      this.telegraphMat = new THREE.LineBasicMaterial({ color: 0xf87171, transparent: true, opacity: 0.85 });
      for (let i = 0; i < 4; i++) {
        const line = new THREE.Line(this.telegraphGeo, this.telegraphMat);
        line.visible = false;
        this.scene.add(line);
        this.telegraphPool.push(line);
      }

      // Zero-allocation reusable twin-plasma cannon projectile pool
      const boltOuterGeo = new THREE.BoxGeometry(0.34, 0.34, 6.8);
      const boltCoreGeo = new THREE.BoxGeometry(0.16, 0.16, 7.4);
      const boltOuterMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const boltCoreMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      for (let i = 0; i < 10; i++) {
        const group = new THREE.Group();
        [-1.05, 1.05].forEach((ox) => {
          const outer = new THREE.Mesh(boltOuterGeo, boltOuterMat);
          outer.position.x = ox;
          const core = new THREE.Mesh(boltCoreGeo, boltCoreMat);
          core.position.x = ox;
          group.add(outer, core);
        });
        group.visible = false;
        this.scene.add(group);
        this.bulletPool.push({ mesh: group, x: 0, y: 0, z: 0, prevZ: 0, vz: 115, life: 0, active: false });
      }
    }

    acquireTelegraph(x, y) {
      let line = this.telegraphPool.pop();
      if (!line) {
        line = new THREE.Line(this.telegraphGeo, this.telegraphMat);
        this.scene.add(line);
      }
      line.position.set(x, y, 0);
      line.visible = true;
      return line;
    }

    releaseTelegraph(line) {
      if (!line) return;
      line.visible = false;
      this.telegraphPool.push(line);
    }

    buildWorld() {
      this.terrainMat = new THREE.MeshStandardMaterial({
        color: 0x1e4268,
        flatShading: true,
        roughness: 0.9,
        metalness: 0.06,
      });
      this.gridLineMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.14,
      });

      this.terrainTiles = [];
      for (let t = 0; t < 2; t++) {
        const geo = new THREE.PlaneGeometry(180, 180, 22, 18);
        geo.rotateX(-Math.PI / 2);
        const pos = geo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const px = pos.getX(i);
          const pz = pos.getZ(i);
          const absX = Math.abs(px);
          const valley = clamp((absX - 13) / 18, 0, 1);
          const ridge =
            (Math.sin(px * 0.09 + pz * 0.06) * 4.5 +
              Math.cos(px * 0.17 - pz * 0.11) * 3.2 +
              5.5) *
            valley *
            valley;
          const ripple = Math.sin(px * 0.25) * 0.35 + Math.cos(pz * 0.18) * 0.35;
          pos.setY(i, ridge + ripple - 0.65);
        }
        geo.computeVertexNormals();
        const mesh = new THREE.Mesh(geo, this.terrainMat);
        mesh.position.z = -t * 180;
        this.scene.add(mesh);

        const railGeo = new THREE.BoxGeometry(0.18, 0.08, 180);
        [-12.2, 12.2].forEach((rx) => {
          const rail = new THREE.Mesh(railGeo, this.gridLineMat);
          rail.position.set(rx, 0.18, 0);
          mesh.add(rail);
        });
        this.terrainTiles.push(mesh);
      }

      // Flanking peaks sharing 1 geometry
      this.sceneryMat = new THREE.MeshStandardMaterial({
        color: 0x13314c,
        flatShading: true,
        roughness: 0.8,
        metalness: 0.15,
      });
      const peakGeo = new THREE.ConeGeometry(1, 1, 5);
      for (let i = 0; i < 24; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const h = 10 + Math.random() * 22;
        const w = 3.5 + Math.random() * 5.2;
        const peak = new THREE.Mesh(peakGeo, this.sceneryMat);
        peak.scale.set(w, h, w);
        peak.position.set(side * (16 + Math.random() * 26), h / 2 - 1.2, -i * 8.6);
        this.scene.add(peak);
        this.scenery.push(peak);
      }

      // Clouds sharing 1 puff geometry & material
      this.cloudMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.72,
        roughness: 1,
        metalness: 0,
      });
      const puffGeo = new THREE.DodecahedronGeometry(1, 1);
      for (let i = 0; i < 16; i++) {
        const cg = new THREE.Group();
        const puffs = 3;
        for (let p = 0; p < puffs; p++) {
          const m = new THREE.Mesh(puffGeo, this.cloudMat);
          const s = 2.0 + Math.random() * 1.7;
          m.scale.set(s, s * 0.55, s);
          m.position.set((p - 1) * 2.4, (Math.random() - 0.5) * 1.0, (Math.random() - 0.5) * 1.3);
          cg.add(m);
        }
        const side = Math.random() < 0.5 ? -1 : 1;
        cg.position.set(side * (12 + Math.random() * 44), 11 + Math.random() * 18, -Math.random() * 190);
        this.scene.add(cg);
        this.clouds.push(cg);
      }
    }

    refreshJetModel() {
      if (!this.scene) return;
      const jetDef = this.save.getJet();
      if (this.jetIdBuilt === jetDef.id && this.jetObj) return;
      if (this.jetObj) {
        this.scene.remove(this.jetObj.group);
        this.jetObj.dispose?.();
      }
      this.jetObj = createJetMesh(jetDef, { shielded: this.jet.shields > 0 });
      this.jetIdBuilt = jetDef.id;
      this.trailNormalColor.set(jetDef.flame);
      this._cachedMults = null;
      this._forceRender = true;
      this.scene.add(this.jetObj.group);
    }

    setSuspended(flag) {
      const next = Boolean(flag);
      if (this.suspended === next) return;
      this.suspended = next;
      if (!next) {
        this.lastFrame = performance.now();
        this._forceRender = true;
      }
    }

    invalidateStats() {
      this._cachedMults = null;
    }

    resize() {
      if (!this.renderer) return;
      this.width = Math.max(1, window.innerWidth);
      this.height = Math.max(1, window.innerHeight);
      this.camera.aspect = this.width / this.height;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(this.width, this.height, false);
      this._forceRender = true;
    }

    getScreenAngle() {
      if (window.screen && window.screen.orientation && typeof window.screen.orientation.angle === 'number') {
        return window.screen.orientation.angle;
      }
      return typeof window.orientation === 'number' ? window.orientation : 0;
    }

    async enableTiltControl(silentIfUnsupported = false) {
      if (typeof window.DeviceOrientationEvent === 'undefined') {
        if (!silentIfUnsupported) {
          this.cb.onToast?.('Tilt sensor not available on this device', 'gold');
        }
        return false;
      }
      if (typeof window.DeviceOrientationEvent.requestPermission === 'function') {
        try {
          const perm = await window.DeviceOrientationEvent.requestPermission();
          if (perm !== 'granted') {
            this.cb.onToast?.('Motion permission denied — using finger drag', 'gold');
            return false;
          }
        } catch {
          this.cb.onToast?.('Could not enable motion sensor', 'gold');
          return false;
        }
      }
      this.startTiltListener();
      return true;
    }

    startTiltListener() {
      if (this.tiltListening) {
        this.calibrateTilt(false);
        return;
      }
      this.tiltListening = true;
      this.tiltHasData = false;
      this.tiltCalibrated = false;

      this.orientationHandler = (e) => {
        if (e.gamma === null || e.beta === null) return;
        const angle = ((this.getScreenAngle() % 360) + 360) % 360;
        let rx = e.gamma;
        let ry = e.beta;
        if (angle === 90) {
          rx = e.beta;
          ry = -e.gamma;
        } else if (angle === 270) {
          rx = -e.beta;
          ry = e.gamma;
        } else if (angle === 180) {
          rx = -e.gamma;
          ry = -e.beta;
        }
        this.tiltRawX = rx;
        this.tiltRawY = ry;
        if (!this.tiltHasData) {
          this.tiltHasData = true;
          clearTimeout(this.tiltWarnTimer);
          this.calibrateTilt(false);
        }
      };

      window.addEventListener('deviceorientation', this.orientationHandler, true);
      clearTimeout(this.tiltWarnTimer);
      this.tiltWarnTimer = setTimeout(() => {
        if (this.save.data.controlMode === 'tilt' && !this.tiltHasData) {
          this.cb.onToast?.('No tilt sensor detected — drag with finger/mouse', 'gold');
        }
      }, 1300);
    }

    stopTiltListener() {
      clearTimeout(this.tiltWarnTimer);
      if (this.tiltListening && this.orientationHandler) {
        window.removeEventListener('deviceorientation', this.orientationHandler, true);
      }
      this.tiltListening = false;
      this.tiltHasData = false;
      this.tiltCalibrated = false;
      this.tiltSmoothX = 0;
      this.tiltSmoothY = 0;
    }

    calibrateTilt(announce = true) {
      if (!this.tiltHasData) return;
      this.tiltNeutralX = this.tiltRawX;
      this.tiltNeutralY = this.tiltRawY;
      this.tiltSmoothX = 0;
      this.tiltSmoothY = 0;
      this.tiltCalibrated = true;
      if (announce) {
        window.soundEngine.click();
        this.cb.onToast?.('Tilt calibrated to current angle', 'cyan');
      }
    }

    setControlMode(mode) {
      const next = mode === 'tilt' ? 'tilt' : 'touch';
      this.save.data.controlMode = next;
      this.save.save();
      if (next === 'tilt') {
        this.enableTiltControl(false);
      } else {
        this.stopTiltListener();
      }
    }

    beginDrag(x, y, nowMs) {
      if (this.state !== 'playing') return;
      window.soundEngine.unlock();

      // Double-tap anywhere on flight canvas triggers Afterburner Boost
      const dtTap = nowMs - this.lastTapTime;
      const distTap = Math.hypot(x - this.lastTapX, y - this.lastTapY);
      if (dtTap > 40 && dtTap < 280 && distTap < 40) {
        this.triggerBoost();
        this.lastTapTime = 0;
      } else {
        this.lastTapTime = nowMs;
        this.lastTapX = x;
        this.lastTapY = y;
      }

      this.dragActive = true;
      this.dragLastX = x;
      this.dragLastY = y;
      this.dragLastTime = nowMs;
      this.dragTargetX = this.jet.x;
      this.dragTargetY = this.jet.y;
    }

    moveDrag(x, y) {
      if (!this.dragActive || this.state !== 'playing') return;
      const nowMs = performance.now();
      const dx = x - this.dragLastX;
      const dy = y - this.dragLastY;
      const dtMs = Math.max(8, nowMs - this.dragLastTime);
      this.dragLastX = x;
      this.dragLastY = y;
      this.dragLastTime = nowMs;

      const sens = clamp(Number(this.save.data.controlSensitivity) || 1.0, 0.5, 1.8);
      const scaleX = ((this.boundX * 2) / Math.max(260, this.width)) * 1.48 * sens;
      const scaleY = ((this.maxY - this.minY) / Math.max(260, this.height)) * 1.55 * sens;
      this.dragTargetX = clamp(this.dragTargetX + dx * scaleX, -this.boundX, this.boundX);
      this.dragTargetY = clamp(this.dragTargetY - dy * scaleY, this.minY, this.maxY);

      // Sharp horizontal flick triggers a 360° side flip in the dodge direction
      const horizSpeed = Math.abs(dx) / (dtMs / 1000);
      if (Math.abs(dx) >= 12 && horizSpeed >= 480) {
        this.triggerSideFlip(dx < 0 ? 1 : -1);
      }
    }

    endDrag() {
      this.dragActive = false;
      this.activeTouchId = null;
    }

    bindEvents() {
      window.addEventListener('resize', () => {
        clearTimeout(this.resizeTimer);
        this.resizeTimer = setTimeout(() => this.resize(), 120);
      });

      // Re-calibrate tilt automatically if phone rotates between portrait and landscape
      window.addEventListener('orientationchange', () => {
        setTimeout(() => {
          this.resize();
          if (this.save.data.controlMode === 'tilt' && this.tiltHasData) {
            this.calibrateTilt(false);
          }
        }, 180);
      });

      // Pause cleanly & avoid GPU drain or giant dt spikes when tab is hidden
      document.addEventListener('visibilitychange', () => {
        this.hidden = document.hidden;
        if (this.hidden) {
          this.endDrag();
          this.save.flushSave?.();
          if (this.state === 'playing') {
            this.togglePause();
          }
        } else {
          this.lastFrame = performance.now();
          this._forceRender = true;
        }
      });
      window.addEventListener('pagehide', () => {
        this.save.flushSave?.();
      });

      // Resilient WebGL context loss / restore handling
      this.canvas.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
        this.contextLost = true;
        if (this.state === 'playing') this.togglePause();
        this.cb.onToast?.('Graphics context paused — restoring…', 'gold');
      });
      this.canvas.addEventListener('webglcontextrestored', () => {
        this.contextLost = false;
        this.skyTex.needsUpdate = true;
        this.lastFrame = performance.now();
        this._forceRender = true;
        this.cb.onToast?.('Graphics restored', 'emerald');
      });

      // Keep only utility shortcuts (pause, mute, checkpoint card pick)
      window.addEventListener('keydown', (e) => {
        const k = e.key.toLowerCase();
        if ((k === 'p' || k === 'escape') && (this.state === 'playing' || this.state === 'paused')) {
          this.togglePause();
        } else if (k === 'm') {
          this.cb.onToggleMute?.();
        } else if (this.state === 'checkpoint' && (k === '1' || k === '2' || k === '3')) {
          this.pickReward(Number(k) - 1);
        }
      });

      // Multi-touch relative finger steering (tracks one dedicated touchId so
      // tapping BOOST with a second thumb never interrupts or snaps steering!)
      this.canvas.addEventListener('touchstart', (e) => {
        if (this.state !== 'playing') return;
        e.preventDefault();
        if (this.activeTouchId !== null) return;
        const touch = e.changedTouches[0];
        if (!touch) return;
        this.activeTouchId = touch.identifier;
        this.beginDrag(touch.clientX, touch.clientY, performance.now());
      }, { passive: false });

      this.canvas.addEventListener('touchmove', (e) => {
        if (this.activeTouchId === null || this.state !== 'playing') return;
        e.preventDefault();
        for (let i = 0; i < e.changedTouches.length; i++) {
          const touch = e.changedTouches[i];
          if (touch.identifier === this.activeTouchId) {
            this.moveDrag(touch.clientX, touch.clientY);
            break;
          }
        }
      }, { passive: false });

      const onTouchEnd = (e) => {
        if (this.activeTouchId === null) return;
        for (let i = 0; i < e.changedTouches.length; i++) {
          if (e.changedTouches[i].identifier === this.activeTouchId) {
            this.endDrag();
            break;
          }
        }
      };
      this.canvas.addEventListener('touchend', onTouchEnd, { passive: true });
      this.canvas.addEventListener('touchcancel', onTouchEnd, { passive: true });

      // Mouse drag fallback for desktop/trackpad (uses identical relative delta math)
      this.canvas.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'touch' || this.state !== 'playing') return;
        this.beginDrag(e.clientX, e.clientY, performance.now());
      });
      window.addEventListener('pointermove', (e) => {
        if (e.pointerType === 'touch' || !this.dragActive || this.state !== 'playing') return;
        this.moveDrag(e.clientX, e.clientY);
      });
      const onPointerEnd = (e) => {
        if (e.pointerType === 'touch') return;
        this.endDrag();
      };
      window.addEventListener('pointerup', onPointerEnd);
      window.addEventListener('pointercancel', onPointerEnd);
    }

    getActiveJet() {
      return this.save.getJet();
    }

    hasPerk(id) {
      return Array.isArray(this.save.data.equippedPerks) && this.save.data.equippedPerks.includes(id);
    }

    getUpgradeMultipliers() {
      if (this._cachedMults) return this._cachedMults;
      const jet = this.getActiveJet();
      const u = this.save.data.upgrades || {};
      const jp = jet.perks || {};
      const cannonLvl = u.cannon || 0;
      const windbreaker = this.hasPerk('windbreaker');
      const hyperCap = this.hasPerk('hyper_cap');
      const goldRush = this.hasPerk('gold_rush');
      this._cachedMults = {
        handling: (jp.handling || 1) * (1 + (u.engine || 0) * 0.06),
        boostRate: (jp.boostRate || 1) * (1 + (u.engine || 0) * 0.06) * (windbreaker ? 1.2 : 1),
        magnetRadius: (4.6 + (u.magnet || 0) * 0.85) * (jp.magnet || 1),
        xpMult: (jp.xp || 1) * (1 + (u.xpSensor || 0) * 0.1),
        bountyMult: (jp.credits || 1) * (1 + (u.bounty || 0) * 0.1) * (goldRush ? 1.3 : 1),
        startShield: (jp.startShield || 0) + (this.hasPerk('aegis_core') ? 1 : 0),
        maxHull: 3 + (jp.hullBonus || 0) + (this.hasPerk('hull_plate') ? 1 : 0),
        ammoMax: 5 + (jp.ammoBonus || 0) + (this.hasPerk('ext_mag') ? 3 : 0),
        reloadDuration: Number((2.5 * (jp.reloadMult || 1) * Math.max(0.45, 1 - cannonLvl * 0.06) * (this.hasPerk('rapid_reload') ? 0.65 : 1)).toFixed(2)),
        blastMult: (jp.blastMult || 1) * (hyperCap ? 1.45 : 1),
        killXpMult: hyperCap ? 1.45 : 1,
        killScoreBonus: cannonLvl * 18,
        flipDuration: Number((0.62 / (jp.flipSpeed || 1)).toFixed(2)),
        flipImpulse: this.hasPerk('flip_impulse'),
        nearMissBoost: jp.nearMissBoost || 1,
        windResist: windbreaker ? 0.2 : 1.0,
      };
      return this._cachedMults;
    }

    clearDynamicEntities() {
      for (const ob of this.obstacles) {
        this.scene.remove(ob.mesh);
        if (ob.telegraphLine) {
          this.releaseTelegraph(ob.telegraphLine);
          ob.telegraphLine = null;
        }
      }
      this.obstacles.length = 0;

      for (const c of this.collectibles) {
        this.scene.remove(c.mesh);
      }
      this.collectibles.length = 0;

      for (const ar of this.arches) {
        this.scene.remove(ar.mesh);
      }
      this.arches.length = 0;

      for (let i = 0; i < this.particlePool.length; i++) {
        this.particlePool[i].active = false;
        if (this.particleMesh) this.particleMesh.setMatrixAt(i, this._zeroMatrix);
      }
      if (this.particleMesh) {
        this.particleMesh.instanceMatrix.needsUpdate = true;
        this.particleMesh.visible = false;
      }

      for (let i = 0; i < this.trailPool.length; i++) {
        this.trailPool[i].active = false;
        if (this.trailMesh) this.trailMesh.setMatrixAt(i, this._zeroMatrix);
      }
      if (this.trailMesh) {
        this.trailMesh.instanceMatrix.needsUpdate = true;
        this.trailMesh.visible = false;
      }

      for (const b of this.bulletPool) {
        b.active = false;
        b.mesh.visible = false;
      }

      if (this.checkpointGate) {
        this.scene.remove(this.checkpointGate.mesh);
        this.checkpointGate = null;
      }
    }

    startRun() {
      if (!this.renderer) return;
      window.soundEngine.unlock();
      window.soundEngine.click();
      this.clearDynamicEntities();
      this._cachedMults = null;
      const mults = this.getUpgradeMultipliers();

      this.state = 'playing';
      this.biomeIdx = 0;
      this.prevBiomeIdx = 0;
      this.biomeBlend = 1;
      this.cycle = 1;
      this.windX = 0;
      this.windPhase = 0;
      this.archTimer = 1.4;
      this.applyBiomeVisuals(1, true);

      this.baseSpeed = 48;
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
      this.multiplier = 1.0;
      this.combo = 0;
      this.comboTimer = 0;
      this.nearMisses = 0;
      this.xpAccum = 0;
      this.hudAccum = 1;

      this.jet = {
        x: 0,
        y: 5.5,
        vx: 0,
        vy: 0,
        roll: 0,
        pitch: 0,
        yaw: 0,
        hull: mults.maxHull,
        maxHull: mults.maxHull,
        shields: mults.startShield,
        invuln: 1.25,
        boost: 100,
        boostTimer: 0,
        magnetTimer: 0,
        ammoMax: mults.ammoMax,
        ammo: mults.ammoMax,
        fireCooldown: 0,
        reloading: false,
        reloadTimer: 0,
        reloadDuration: mults.reloadDuration,
        flipActive: false,
        flipTimer: 0,
        flipDuration: mults.flipDuration,
        flipDir: 1,
        flipCooldown: 0,
      };
      this.refreshJetModel();

      this.spawnTimer = 0.9;
      this.collectibleTimer = 0.6;
      this.shake = 0;
      this.endDrag();
      this.dragTargetX = this.jet.x;
      this.dragTargetY = this.jet.y;
      if (this.save.data.controlMode === 'tilt') {
        this.enableTiltControl(true).then((ok) => {
          if (ok && this.tiltHasData) this.calibrateTilt(false);
        });
      } else {
        this.stopTiltListener();
      }
      this.triggerFlash('#ffffff', 0.22);

      this.save.data.totalFlights += 1;
      this.save.save();
      this.cb.onStateChange?.(this.state);
      this.cb.onHudUpdate?.(this.getHudSnapshot());
    }

    returnToMenu() {
      if (!this.renderer) return;
      this.clearDynamicEntities();
      this.state = 'menu';
      this.windX = 0;
      this.jet.x = 4.2;
      this.jet.y = 6.1;
      this.jet.roll = 0;
      this.jet.pitch = 0;
      this.jet.yaw = 0;
      this.jet.flipActive = false;
      this.jet.flipTimer = 0;
      this.jet.flipCooldown = 0;
      this.menuFlipTimer = 2.6;
      this.jet.shields = this.getUpgradeMultipliers().startShield;
      this.refreshJetModel();
      this.endDrag();
      this.cb.onStateChange?.(this.state);
    }

    togglePause() {
      if (this.state === 'playing') {
        this.state = 'paused';
        this.endDrag();
        this.save.flushSave?.();
        this._forceRender = true;
        window.soundEngine.click();
        this.cb.onStateChange?.(this.state);
      } else if (this.state === 'paused') {
        this.state = 'playing';
        this.lastFrame = performance.now();
        this._forceRender = true;
        if (this.save.data.controlMode === 'tilt' && this.tiltHasData) {
          this.calibrateTilt(false);
        }
        window.soundEngine.click();
        this.cb.onStateChange?.(this.state);
      }
    }

    triggerBoost() {
      if (this.state !== 'playing') return;
      if (this.jet.boost < 40 || this.jet.boostTimer > 0) return;
      this.jet.boost = Math.max(0, this.jet.boost - 45);
      this.jet.boostTimer = 2.2;
      this.jet.invuln = Math.max(this.jet.invuln, 2.25);
      this.shake = Math.max(this.shake, 0.45);
      this.triggerFlash('#fbbf24', 0.16);
      window.soundEngine.boost();
      this.cb.onToast?.('AFTERBURNER BOOST!', 'gold');
      this.emitBurst(this.jet.x, this.jet.y, 1.8, 12, 0xff8a3d, 15);
    }

    triggerSideFlip(dir = 1, allowMenu = false) {
      if (!allowMenu && this.state !== 'playing') return false;
      if (this.jet.flipActive || this.jet.flipCooldown > 0) return false;
      this.jet.flipActive = true;
      this.jet.flipTimer = 0;
      this.jet.flipDir = dir >= 0 ? 1 : -1;
      this.jet.flipCooldown = allowMenu ? 1.5 : 0.78;
      if (this.state === 'playing') {
        const mults = this.getUpgradeMultipliers();
        if (mults.flipImpulse) {
          this.jet.invuln = Math.max(this.jet.invuln, 0.55);
          this.jet.boost = Math.min(100, this.jet.boost + 10);
        }
        window.soundEngine.flip();
      }
      return true;
    }

    getSideFlipAngle() {
      if (!this.jet.flipActive) return 0;
      const p = clamp(this.jet.flipTimer / this.jet.flipDuration, 0, 1);
      // Smooth quadratic ease-in-out full 360° barrel roll
      const eased = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      return this.jet.flipDir * eased * Math.PI * 2;
    }

    startReload() {
      if (this.state !== 'playing') return;
      if (this.jet.reloading || this.jet.ammo >= this.jet.ammoMax) return;
      this.jet.reloading = true;
      this.jet.reloadTimer = 0;
      window.soundEngine.reloadStart();
      this.hudAccum = 1;
    }

    fireCannon() {
      if (this.state !== 'playing') return;
      if (this.jet.reloading) return;
      if (this.jet.fireCooldown > 0) return;
      if (this.jet.ammo <= 0) {
        this.startReload();
        return;
      }

      this.jet.ammo -= 1;
      this.jet.fireCooldown = 0.16;

      const slot = this.bulletPool[this.bulletCursor];
      this.bulletCursor = (this.bulletCursor + 1) % this.bulletPool.length;
      slot.active = true;
      slot.x = this.jet.x;
      slot.y = this.jet.y;
      slot.z = -3.4;
      slot.prevZ = -1.2;
      slot.vz = 115;
      slot.life = 1.4;
      slot.mesh.position.set(slot.x, slot.y, slot.z);
      slot.mesh.rotation.z = this.jet.roll + this.getSideFlipAngle();
      slot.mesh.visible = true;

      // Crisp muzzle sparks at wingtip cannon mounts
      this.emitBurst(this.jet.x, this.jet.y, -2.0, 5, 0x38bdf8, 8);
      this.shake = Math.max(this.shake, 0.12);
      window.soundEngine.fire();

      if (this.jet.ammo <= 0) {
        this.startReload();
      }
      this.hudAccum = 1;
    }

    updateBullets(dt) {
      const mults = this.getUpgradeMultipliers();
      const destroyLabels = {
        mine: 'MINE DESTROYED',
        meteor: 'METEOR SHATTERED',
        missile: 'MISSILE INTERCEPTED',
        storm: 'STORM CLEARED',
        sweeper: 'SWEEPER DESTROYED',
      };
      const hitRadius = 1.85 * mults.blastMult;

      for (const b of this.bulletPool) {
        if (!b.active) continue;
        b.prevZ = b.z;
        b.z -= b.vz * dt;
        b.life -= dt;
        b.mesh.position.z = b.z;

        if (b.life <= 0 || b.z < -160) {
          b.active = false;
          b.mesh.visible = false;
          continue;
        }

        let hit = false;
        for (let i = this.obstacles.length - 1; i >= 0; i--) {
          const ob = this.obstacles[i];
          if (ob.kind === 'missile' && ob.telegraph > 0) continue;

          // Swept Z check prevents fast plasma bolts from tunneling through targets
          if (ob.z > b.prevZ + 2.8 || ob.z < b.z - 2.8) continue;

          const dist = this.getObstacleDistance(ob, b.x, b.y);
          if (dist <= hitRadius) {
            hit = true;
            if (ob.kind === 'mine' || ob.kind === 'meteor' || ob.kind === 'missile' || ob.kind === 'storm' || ob.kind === 'sweeper') {
              const basePts = ob.kind === 'sweeper' ? 110 : 80;
              const baseXp = ob.kind === 'sweeper' ? 12 : 8;
              const pts = Math.round((basePts + mults.killScoreBonus) * this.multiplier);
              this.score += pts;
              this.awardXp(Math.round(baseXp * mults.xpMult * mults.killXpMult), false);
              const burstColor = ob.kind === 'storm' ? 0xfde047 : ob.kind === 'sweeper' ? 0xf472b6 : 0xff8a3d;
              this.emitBurst(ob.x, ob.y, ob.z, 18, burstColor, 17);
              this.shake = Math.max(this.shake, 0.25);
              window.soundEngine.explode();
              this.cb.onToast?.(`${destroyLabels[ob.kind]} +${pts}`, 'gold');
              this.removeObstacleAt(i);
              this.hudAccum = 1;
            } else {
              // Armored pillar / laser barrier deflects cannon fire with sparks
              this.emitBurst(b.x, b.y, ob.z + 0.8, 6, 0x7dd3fc, 10);
              window.soundEngine.ricochet();
            }
            break;
          }
        }

        if (hit) {
          b.active = false;
          b.mesh.visible = false;
        }
      }
    }

    setFovSmooth(target, dt) {
      const next = lerp(this.camera.fov, target, dt * 6);
      if (Math.abs(next - this.lastFov) > 0.04) {
        this.camera.fov = next;
        this.lastFov = next;
        this.camera.updateProjectionMatrix();
      }
    }

    adaptQuality(frameMs, dt) {
      if (this.state !== 'playing' || frameMs > 120) return;
      this.avgFrameMs = this.avgFrameMs * 0.92 + frameMs * 0.08;
      if (this.perfCooldown > 0) {
        this.perfCooldown -= dt;
        return;
      }
      if (this.avgFrameMs > 24 && this.currentDpr > 0.85) {
        this.currentDpr = Math.max(0.85, Number((this.currentDpr - 0.2).toFixed(2)));
        this.renderer.setPixelRatio(this.currentDpr);
        this.renderer.setSize(this.width, this.height, false);
        this.perfCooldown = 2.0;
        this._forceRender = true;
      }
    }

    startLoop() {
      this.lastFrame = performance.now();
      const tick = (now) => {
        this.rafId = requestAnimationFrame(tick);
        if (this.hidden || this.contextLost || this.suspended) return;

        const rawMs = now - this.lastFrame;
        this.lastFrame = now;
        const dt = Math.min(0.05, Math.max(0.001, rawMs / 1000));
        this.time += dt;

        this.adaptQuality(rawMs, dt);

        if (this.state === 'playing' || this.state === 'menu') {
          this.update(dt);
          this.renderScene();
          this._forceRender = false;
        } else if (this._forceRender) {
          this.renderScene();
          this._forceRender = false;
        }
      };
      this.rafId = requestAnimationFrame(tick);
    }

    update(dt) {
      if (this.biomeBlend < 1) {
        this.biomeBlend = Math.min(1, this.biomeBlend + dt * 0.65);
        this.applyBiomeVisuals(this.biomeBlend, false);
      }
      if (this.flashAlpha > 0) {
        this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.4);
        if (this.flashEl) this.flashEl.style.opacity = String(this.flashAlpha);
      }
      if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 1.8);

      if (this.state === 'menu') {
        this.refreshJetModel();
        this.speed = 26;
        this.scrollDist += this.speed * dt;
        this.updateWorldScroll(dt);

        const isNarrow = this.width < 760;
        this.menuFlipTimer -= dt;
        if (this.menuFlipTimer <= 0 && !this.jet.flipActive) {
          this.triggerSideFlip(Math.random() < 0.5 ? 1 : -1, true);
          this.menuFlipTimer = 6.2;
        }
        if (this.jet.flipCooldown > 0) this.jet.flipCooldown = Math.max(0, this.jet.flipCooldown - dt);
        if (this.jet.flipActive) {
          this.jet.flipTimer += dt * 0.85;
          if (this.jet.flipTimer >= this.jet.flipDuration) {
            this.jet.flipActive = false;
            this.jet.flipTimer = 0;
          }
        }

        this.jet.x = isNarrow ? 0 : 4.2;
        this.jet.y = (isNarrow ? 8.2 : 6.1) + Math.sin(this.time * 1.35) * 0.55;
        this.jet.roll = Math.sin(this.time * 0.9) * 0.16 - 0.34;
        this.jet.pitch = Math.cos(this.time * 1.35) * 0.06 + 0.08;
        this.jet.yaw = 0.62;

        this.jetObj.group.visible = true;
        this.jetObj.group.position.set(this.jet.x, this.jet.y, 0);
        this.jetObj.group.rotation.order = 'YXZ';
        this.jetObj.group.rotation.set(this.jet.pitch, this.jet.yaw, this.jet.roll + this.getSideFlipAngle());
        this.jetObj.update(this.time, false, this.getUpgradeMultipliers().startShield > 0);
        this.shadowDisc.position.set(this.jet.x, -0.35, 0);
        this.shadowDisc.scale.setScalar(clamp(1.2 - this.jet.y * 0.05, 0.45, 1));
        this.magnetRing.visible = false;
        this.speedLines.visible = false;

        this.setFovSmooth(54, dt);
        this.camera.position.set(isNarrow ? 0 : 0.2, isNarrow ? 9.4 : 8.2, isNarrow ? 11.5 : 10.4);
        this.camera.lookAt(isNarrow ? 0 : 1.2, isNarrow ? 6.0 : 4.8, -14);
        return;
      }

      const mults = this.getUpgradeMultipliers();
      const biome = BIOMES[this.biomeIdx];
      const diffScale = 1 + Math.min(1.85, this.checkpoints * 0.105);
      const targetSpeed = this.baseSpeed * diffScale * (this.jet.boostTimer > 0 ? 1.56 : 1);
      this.speed = lerp(this.speed, targetSpeed, dt * 4);
      this.scrollDist += this.speed * dt;

      // Crosswind gusts start after CP 0 so the opening remains welcoming.
      const gustStrength = this.checkpoints === 0
        ? 0
        : Math.max(biome.windStrength || 0, this.checkpoints >= 2 ? Math.min(0.95, 0.22 + this.checkpoints * 0.08) : 0);
      if (gustStrength > 0.05) {
        this.windPhase += dt * (0.48 + gustStrength * 0.25);
        const wave = Math.sin(this.windPhase);
        const shaped = wave * wave * wave; // Smooth gust peaks with calm troughs
        this.windX = lerp(this.windX, shaped * gustStrength * 5.2, dt * 2.5);
      } else {
        this.windX = lerp(this.windX, 0, dt * 3);
      }

      const deltaMeters = this.speed * dt * 0.72;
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

      if (this.jet.invuln > 0) this.jet.invuln = Math.max(0, this.jet.invuln - dt);
      if (this.jet.boostTimer > 0) this.jet.boostTimer = Math.max(0, this.jet.boostTimer - dt);
      if (this.jet.magnetTimer > 0) this.jet.magnetTimer = Math.max(0, this.jet.magnetTimer - dt);
      if (this.jet.fireCooldown > 0) this.jet.fireCooldown = Math.max(0, this.jet.fireCooldown - dt);
      if (this.jet.flipCooldown > 0) this.jet.flipCooldown = Math.max(0, this.jet.flipCooldown - dt);
      if (this.jet.reloading) {
        this.jet.reloadTimer += dt;
        if (this.jet.reloadTimer >= this.jet.reloadDuration) {
          this.jet.reloading = false;
          this.jet.reloadTimer = 0;
          this.jet.ammo = this.jet.ammoMax;
          window.soundEngine.reloadDone();
          this.cb.onToast?.('CANNON RELOADED', 'cyan');
          this.hudAccum = 1;
        }
      }
      if (this.jet.flipActive) {
        this.jet.flipTimer += dt;
        if (this.jet.flipTimer >= this.jet.flipDuration) {
          this.jet.flipActive = false;
          this.jet.flipTimer = 0;
        }
      }
      this.jet.boost = Math.min(100, this.jet.boost + dt * 9.5 * mults.boostRate);
      if (this.comboTimer > 0) {
        this.comboTimer -= dt;
        if (this.comboTimer <= 0) this.combo = 0;
      }

      const moveSpeed = 17.5 * mults.handling;
      const sens = clamp(Number(this.save.data.controlSensitivity) || 1.0, 0.5, 1.8);
      const isTiltMode = this.save.data.controlMode === 'tilt';

      if (isTiltMode && this.tiltHasData && this.tiltCalibrated) {
        const deadzone = 1.6;
        const rawDx = this.tiltRawX - this.tiltNeutralX;
        const rawDy = this.tiltRawY - this.tiltNeutralY;
        const cleanX = Math.abs(rawDx) < deadzone ? 0 : rawDx - Math.sign(rawDx) * deadzone;
        const cleanY = Math.abs(rawDy) < deadzone ? 0 : rawDy - Math.sign(rawDy) * deadzone;
        // Full deflection around ~17 degrees scaled by sensitivity
        const range = 17 / sens;
        const normX = clamp(cleanX / range, -1, 1);
        const normY = clamp(-cleanY / range, -1, 1);
        this.tiltSmoothX = lerp(this.tiltSmoothX, normX, 1 - Math.exp(-10 * dt));
        this.tiltSmoothY = lerp(this.tiltSmoothY, normY, 1 - Math.exp(-10 * dt));

        if (this.dragActive) {
          // Allow finger drag nudging even while in Tilt mode
          this.jet.vx = lerp(this.jet.vx, (this.dragTargetX - this.jet.x) * 11, dt * 14);
          this.jet.vy = lerp(this.jet.vy, (this.dragTargetY - this.jet.y) * 11, dt * 14);
        } else {
          this.jet.vx = lerp(this.jet.vx, this.tiltSmoothX * moveSpeed * 1.08, dt * 12);
          this.jet.vy = lerp(this.jet.vy, this.tiltSmoothY * moveSpeed * 0.92, dt * 12);
          this.dragTargetX = this.jet.x;
          this.dragTargetY = this.jet.y;
          // Trigger barrel roll on steep intentional tilt
          if (Math.abs(this.tiltSmoothX) > 0.78) {
            this.triggerSideFlip(this.tiltSmoothX < 0 ? 1 : -1);
          }
        }
      } else if (this.dragActive) {
        // Smooth relative finger drag steering (zero snapping, thumb never covers jet)
        this.jet.vx = lerp(this.jet.vx, (this.dragTargetX - this.jet.x) * 11.5, dt * 14);
        this.jet.vy = lerp(this.jet.vy, (this.dragTargetY - this.jet.y) * 11.5, dt * 14);
      } else {
        this.jet.vx = lerp(this.jet.vx, 0, dt * 8);
        this.jet.vy = lerp(this.jet.vy, 0, dt * 8);
      }

      const windPush = this.windX * mults.windResist;
      this.jet.x = clamp(this.jet.x + (this.jet.vx + windPush) * dt, -this.boundX, this.boundX);
      this.jet.y = clamp(this.jet.y + this.jet.vy * dt, this.minY, this.maxY);

      this.jet.roll = lerp(this.jet.roll, clamp(-this.jet.vx * 0.048, -0.78, 0.78), dt * 12);
      this.jet.pitch = lerp(this.jet.pitch, clamp(this.jet.vy * 0.036, -0.45, 0.45), dt * 12);
      this.jet.yaw = lerp(this.jet.yaw, clamp(-this.jet.vx * 0.015, -0.22, 0.22), dt * 10);

      // High-speed lateral banking dodge also triggers a sleek side flip
      if (Math.abs(this.jet.vx) > 13.5 && !this.jet.flipActive && this.jet.flipCooldown <= 0) {
        this.triggerSideFlip(this.jet.vx < 0 ? 1 : -1);
      }

      const flipAngle = this.getSideFlipAngle();
      const blink = this.jet.invuln > 0 && this.jet.boostTimer <= 0 && Math.floor(this.time * 18) % 2 === 0;
      this.jetObj.group.visible = !blink;
      this.jetObj.group.position.set(this.jet.x, this.jet.y, 0);
      this.jetObj.group.rotation.order = 'YXZ';
      this.jetObj.group.rotation.set(this.jet.pitch, this.jet.yaw, this.jet.roll + flipAngle);
      this.jetObj.update(this.time, this.jet.boostTimer > 0, this.jet.shields > 0);

      this.shadowDisc.position.set(this.jet.x, -0.32, 0);
      this.shadowDisc.scale.setScalar(clamp(1.35 - this.jet.y * 0.06, 0.42, 1.15));

      this.magnetRing.visible = this.jet.magnetTimer > 0;
      if (this.jet.magnetTimer > 0) {
        this.magnetRing.position.set(this.jet.x, this.jet.y, 0);
        this.magnetRing.rotation.z = this.time * 2.5;
        this.magnetRing.scale.setScalar(1 + Math.sin(this.time * 8) * 0.08);
      }

      this.setFovSmooth(this.jet.boostTimer > 0 ? 77 : 62, dt);
      const sx = this.shake > 0.01 ? (Math.random() - 0.5) * this.shake : 0;
      const sy = this.shake > 0.01 ? (Math.random() - 0.5) * this.shake : 0;
      this.camera.position.set(
        lerp(this.camera.position.x, this.jet.x * 0.48, dt * 8) + sx,
        lerp(this.camera.position.y, this.jet.y * 0.62 + 4.4, dt * 8) + sy,
        this.jet.boostTimer > 0 ? 10.2 : 11.4
      );
      this.camera.lookAt(this.jet.x * 0.28, this.jet.y * 0.42 + 0.6, -34);
      const camFlipKick = this.jet.flipActive ? Math.sin((this.jet.flipTimer / this.jet.flipDuration) * Math.PI) * this.jet.flipDir * 0.08 : 0;
      this.camera.rotation.z = lerp(this.camera.rotation.z, clamp(-this.jet.vx * 0.008, -0.14, 0.14) + camFlipKick, dt * 6);

      this.speedLines.visible = this.jet.boostTimer > 0;
      if (this.jet.boostTimer > 0) {
        for (const l of this.speedLines.children) {
          l.position.z += this.speed * 2.2 * dt;
          if (l.position.z > 14) l.position.z = -120;
        }
      }

      this.updateWorldScroll(dt);
      this.updateTrail(dt);

      if (!this.checkpointGate && this.distance >= this.nextCheckpointDist - 78) {
        const mesh = createCheckpointPortal();
        mesh.position.set(0, 0, -148);
        this.scene.add(mesh);
        this.checkpointGate = { mesh, z: -148, passed: false };
      }

      this.archTimer -= dt;
      if (this.archTimer <= 0) {
        const archColorHex = parseInt((biome.archColor || biome.obstacleEdge).replace('#', ''), 16);
        const archMesh = createCorridorArch(archColorHex);
        archMesh.position.set(0, 0, -162);
        this.scene.add(archMesh);
        this.arches.push({ mesh: archMesh, z: -162 });
        this.archTimer = clamp(105 / Math.max(30, this.speed), 1.0, 2.5);
      }

      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0 && (!this.checkpointGate || this.checkpointGate.z > -115)) {
        this.spawnObstaclePattern();
        const baseInt = Math.max(0.44, 1.32 - this.checkpoints * 0.068);
        this.spawnTimer = baseInt * (0.84 + Math.random() * 0.28);
      }

      this.collectibleTimer -= dt;
      if (this.collectibleTimer <= 0) {
        this.spawnCollectiblePattern();
        this.collectibleTimer = 1.4 + Math.random() * 0.9;
      }

      if (this.checkpointGate) {
        this.checkpointGate.z += this.speed * dt;
        this.checkpointGate.mesh.position.z = this.checkpointGate.z;
        this.checkpointGate.mesh.userData.ring.rotation.z = this.time * 1.4;
        if (!this.checkpointGate.passed && this.checkpointGate.z >= -0.8) {
          this.checkpointGate.passed = true;
          this.scene.remove(this.checkpointGate.mesh);
          this.checkpointGate = null;
          this.reachCheckpoint();
          return;
        }
      }

      this.updateBullets(dt);
      this.updateObstacles(dt);
      this.updateCollectibles(dt, mults);
      this.updateParticles(dt);

      // Throttle HUD DOM updates to ~15Hz to reduce layout thrashing
      this.hudAccum += dt;
      if (this.hudAccum >= 0.065) {
        this.hudAccum = 0;
        this.cb.onHudUpdate?.(this.getHudSnapshot());
      }
    }

    updateWorldScroll(dt) {
      for (const tile of this.terrainTiles) {
        tile.position.z += this.speed * dt;
        if (tile.position.z > 180) tile.position.z -= 360;
      }

      for (const s of this.scenery) {
        s.position.z += this.speed * dt;
        if (s.position.z > 18) s.position.z -= 206.4;
      }

      for (let i = this.arches.length - 1; i >= 0; i--) {
        const ar = this.arches[i];
        ar.z += this.speed * dt;
        ar.mesh.position.z = ar.z;
        if (ar.z > 18) {
          this.scene.remove(ar.mesh);
          this.arches.splice(i, 1);
        }
      }

      for (const c of this.clouds) {
        c.position.z += this.speed * 0.42 * dt;
        if (c.position.z > 22) {
          c.position.z = -180 - Math.random() * 30;
          const side = Math.random() < 0.5 ? -1 : 1;
          c.position.x = side * (12 + Math.random() * 44);
        }
      }

      // Skip GPU vertex upload when weather is invisible (clear biomes)
      if (this.weatherMat.opacity > 0.01) {
        const biome = BIOMES[this.biomeIdx];
        const pos = this.weatherPoints.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          let wx = pos.getX(i) + this.windX * 1.45 * dt;
          let wy = pos.getY(i);
          let wz = pos.getZ(i) + this.speed * 0.9 * dt;
          if (biome.weather === 'rain') wy -= 28 * dt;
          else if (biome.weather === 'snow') wy -= 6 * dt;
          else wy += Math.sin(this.time * 2 + i) * 1.2 * dt;

          if (wx > 28) wx = -28;
          if (wx < -28) wx = 28;
          if (wz > 14) wz = -140;
          if (wy < -1) wy = 24;
          if (wy > 25) wy = 1;
          pos.setX(i, wx);
          pos.setY(i, wy);
          pos.setZ(i, wz);
        }
        pos.needsUpdate = true;
      }

      if (this.auroraMat.opacity > 0.01) {
        this.aurora.position.x = Math.sin(this.time * 0.25) * 12;
      }
    }

    updateTrail(dt) {
      if (!this.trailMesh) return;
      let colorDirty = false;
      this.trailSpawnAccum += dt;
      const interval = this.jet.flipActive ? 0.018 : 0.032;
      if (this.trailSpawnAccum >= interval) {
        this.trailSpawnAccum = 0;
        const spawnColor = this.jet.boostTimer > 0 ? this.trailBoostColor : this.trailNormalColor;
        const visualRoll = this.jet.roll + this.getSideFlipAngle();
        const cosR = Math.cos(visualRoll);
        const sinR = Math.sin(visualRoll);
        const len = this.trailPool.length;
        for (let s = 0; s < 2; s++) {
          const ox = s === 0 ? -1.85 : 1.85;
          const idx = this.trailCursor;
          this.trailCursor = (idx + 1) % len;
          const slot = this.trailPool[idx];
          slot.active = true;
          slot.life = 1;
          slot.x = this.jet.x + ox * cosR;
          slot.y = this.jet.y + ox * sinR;
          slot.z = 1.4;
          this.trailMesh.setColorAt(idx, spawnColor);
          colorDirty = true;
        }
      }

      let matrixDirty = false;
      let anyActive = false;
      const tmp = this._tmpObj;
      tmp.rotation.set(0, 0, 0);
      for (let i = 0; i < this.trailPool.length; i++) {
        const t = this.trailPool[i];
        if (!t.active) continue;
        t.z += this.speed * 0.9 * dt;
        t.life -= dt * 2.8;
        matrixDirty = true;
        if (t.life <= 0) {
          t.active = false;
          this.trailMesh.setMatrixAt(i, this._zeroMatrix);
        } else {
          tmp.position.set(t.x, t.y, t.z);
          tmp.scale.setScalar(t.life);
          tmp.updateMatrix();
          this.trailMesh.setMatrixAt(i, tmp.matrix);
          anyActive = true;
        }
      }
      if (colorDirty && this.trailMesh.instanceColor) this.trailMesh.instanceColor.needsUpdate = true;
      if (matrixDirty) this.trailMesh.instanceMatrix.needsUpdate = true;
      this.trailMesh.visible = anyActive;
    }

    spawnObstaclePattern() {
      const cp = this.checkpoints;
      const b = BIOMES[this.biomeIdx];
      const mainHex = parseInt(b.obstacleMain.replace('#', ''), 16);
      const edgeHex = parseInt(b.obstacleEdge.replace('#', ''), 16);
      const roll = Math.random();
      const spawnZ = -152;

      const spawnMissile = (zOff = 0) => {
        const x = (Math.random() * 2 - 1) * (this.boundX - 1.5);
        const y = this.minY + 0.8 + Math.random() * (this.maxY - this.minY - 1.6);
        const line = this.acquireTelegraph(x, y);
        const mesh = createObstacleMesh('missile', {}, mainHex, edgeHex);
        mesh.position.set(x, y, spawnZ + zOff);
        mesh.visible = false;
        this.scene.add(mesh);
        this.obstacles.push({
          kind: 'missile',
          mesh,
          telegraphLine: line,
          telegraph: Math.max(0.62, 0.85 - cp * 0.02),
          x,
          y,
          z: spawnZ + zOff,
          r: 1.35,
          vz: this.speed * 1.72,
          nearMissed: false,
        });
      };

      // Missile (twin missiles at CP 5+)
      if (cp >= 2 && roll < 0.17) {
        spawnMissile(0);
        if (cp >= 5 && Math.random() < 0.45) {
          spawnMissile(-18);
        }
        return;
      }

      // Sweeping horizontal drone hazard (destroyable with cannon!)
      if (cp >= 1 && roll < 0.31) {
        const y = this.minY + 1.0 + Math.random() * (this.maxY - this.minY - 2.0);
        const mesh = createObstacleMesh('sweeper', {}, mainHex, edgeHex);
        const amp = 4.2 + Math.random() * 3.8;
        const baseX = (Math.random() * 2 - 1) * Math.max(1, this.boundX - amp - 1.5);
        mesh.position.set(baseX, y, spawnZ);
        this.scene.add(mesh);
        this.obstacles.push({
          kind: 'sweeper',
          mesh,
          baseX,
          x: baseX,
          y,
          z: spawnZ,
          w: 3.4,
          h: 1.4,
          sweepAmp: amp,
          sweepSpeed: 1.8 + Math.min(1.6, cp * 0.14) + Math.random() * 0.4,
          phase: Math.random() * Math.PI * 2,
          nearMissed: false,
        });
        return;
      }

      if (cp >= 1 && roll < 0.49) {
        const count = cp >= 4 ? 3 : cp >= 2 ? 2 : 1;
        for (let i = 0; i < count; i++) {
          const x = (Math.random() * 2 - 1) * (this.boundX - 1.4);
          const y = this.minY + 1 + Math.random() * (this.maxY - this.minY - 2);
          const r = 1.2 + Math.random() * 0.45;
          const mesh = createObstacleMesh('mine', { r }, mainHex, edgeHex);
          mesh.position.set(x, y, spawnZ - i * 13);
          this.scene.add(mesh);
          this.obstacles.push({
            kind: 'mine',
            mesh,
            x,
            baseY: y,
            y,
            z: spawnZ - i * 13,
            r,
            phase: Math.random() * Math.PI * 2,
            amp: 1.5 + Math.random() * 1.8,
            nearMissed: false,
          });
        }
        return;
      }

      if (cp >= 1 && roll < 0.67) {
        const orientation = Math.random() < 0.5 ? 'vertical' : 'horizontal';
        const gapSize = Math.max(4.9, 7.6 - cp * 0.22);
        const gapCenter =
          orientation === 'vertical'
            ? (Math.random() * 2 - 1) * (this.boundX - gapSize * 0.65)
            : this.minY + gapSize * 0.55 + Math.random() * (this.maxY - this.minY - gapSize * 1.1);
        const mesh = createObstacleMesh('laser', { orientation, gapCenter, gapSize }, mainHex, edgeHex);
        mesh.position.set(0, 0, spawnZ);
        this.scene.add(mesh);
        this.obstacles.push({
          kind: 'laser',
          mesh,
          orientation,
          gapCenter,
          gapSize,
          z: spawnZ,
          nearMissed: false,
        });
        // Combo: flanking mine slightly downrange at CP 2+
        if (cp >= 2 && Math.random() < 0.52) {
          const mx = orientation === 'vertical'
            ? clamp(gapCenter + (Math.random() < 0.5 ? -1.4 : 1.4), -this.boundX + 1.5, this.boundX - 1.5)
            : (Math.random() * 2 - 1) * (this.boundX - 2.0);
          const my = orientation === 'vertical'
            ? this.minY + 1.4 + Math.random() * (this.maxY - this.minY - 2.8)
            : clamp(gapCenter, this.minY + 1.2, this.maxY - 1.2);
          const r = 1.15;
          const mMesh = createObstacleMesh('mine', { r }, mainHex, edgeHex);
          mMesh.position.set(mx, my, spawnZ - 18);
          this.scene.add(mMesh);
          this.obstacles.push({
            kind: 'mine',
            mesh: mMesh,
            x: mx,
            baseY: my,
            y: my,
            z: spawnZ - 18,
            r,
            phase: Math.random() * Math.PI * 2,
            amp: 1.0,
            nearMissed: false,
          });
        }
        return;
      }

      if (cp >= 3 && roll < 0.81) {
        const x = (Math.random() * 2 - 1) * (this.boundX - 2.2);
        const y = this.minY + 1.8 + Math.random() * (this.maxY - this.minY - 2.6);
        const mesh = createObstacleMesh('storm', {}, mainHex, edgeHex);
        mesh.position.set(x, y, spawnZ);
        this.scene.add(mesh);
        this.obstacles.push({
          kind: 'storm',
          mesh,
          x,
          y,
          z: spawnZ,
          w: 4.8,
          h: 2.6,
          pulse: Math.random() * Math.PI * 2,
          nearMissed: false,
        });
        return;
      }

      if (cp >= 2 && roll < 0.91) {
        const x = (Math.random() * 2 - 1) * (this.boundX + 2);
        const y = this.maxY + 2 + Math.random() * 4;
        const r = 1.25 + Math.random() * 0.5;
        const mesh = createObstacleMesh('meteor', { r }, mainHex, edgeHex);
        mesh.position.set(x, y, spawnZ);
        this.scene.add(mesh);
        this.obstacles.push({
          kind: 'meteor',
          mesh,
          x,
          y,
          z: spawnZ,
          r,
          vx: (Math.random() < 0.5 ? -1 : 1) * (2.8 + Math.random() * 2.8),
          vy: -(3.4 + Math.random() * 2.5),
          vz: this.speed * 1.28,
          nearMissed: false,
        });
        return;
      }

      const count = cp >= 4 ? 3 : cp >= 2 ? 2 : 1;
      for (let i = 0; i < count; i++) {
        const w = 2.6 + Math.random() * 1.8;
        const fromTop = Math.random() < 0.28;
        const h = fromTop ? 5.5 + Math.random() * 4.5 : 8.5 + Math.random() * 6.5;
        const x = (Math.random() * 2 - 1) * (this.boundX - 1.2);
        const y = fromTop ? 14.2 - h / 2 : h / 2 - 0.8;
        const mesh = createObstacleMesh('pillar', { w, h, fromTop }, mainHex, edgeHex);
        mesh.position.set(x, y, spawnZ - i * 11);
        this.scene.add(mesh);
        this.obstacles.push({
          kind: 'pillar',
          mesh,
          x,
          y,
          z: spawnZ - i * 11,
          w,
          h,
          nearMissed: false,
        });
      }
    }

    spawnCollectiblePattern() {
      const z0 = -148;
      const cx = (Math.random() * 2 - 1) * (this.boundX - 2.4);
      const cy = this.minY + 1.2 + Math.random() * (this.maxY - this.minY - 2.4);
      const roll = Math.random();

      if (roll < 0.12) {
        this.addCollectible('shield', cx, cy, z0);
      } else if (roll < 0.24) {
        this.addCollectible('magnet', cx, cy, z0);
      } else if (roll < 0.4) {
        this.addCollectible('xp', cx, cy, z0);
      } else {
        for (let i = 0; i < 5; i++) {
          const y = clamp(cy + Math.sin((i / 4) * Math.PI) * 1.8, this.minY + 0.6, this.maxY - 0.6);
          this.addCollectible('coin', cx, y, z0 - i * 5.2);
        }
      }
    }

    addCollectible(kind, x, y, z) {
      const mesh = createCollectibleMesh(kind);
      mesh.position.set(x, y, z);
      this.scene.add(mesh);
      this.collectibles.push({ kind, mesh, x, y, z, phase: Math.random() * Math.PI * 2 });
    }

    removeObstacleAt(i) {
      const ob = this.obstacles[i];
      this.scene.remove(ob.mesh);
      if (ob.telegraphLine) {
        this.releaseTelegraph(ob.telegraphLine);
        ob.telegraphLine = null;
      }
      this.obstacles.splice(i, 1);
    }

    updateObstacles(dt) {
      const jx = this.jet.x;
      const jy = this.jet.y;
      const jr = 1.15;

      for (let i = this.obstacles.length - 1; i >= 0; i--) {
        const ob = this.obstacles[i];

        if (ob.kind === 'missile') {
          if (ob.telegraph > 0) {
            ob.telegraph -= dt;
            if (ob.telegraphLine) {
              this.telegraphMat.opacity = 0.25 + 0.65 * Math.abs(Math.sin(this.time * 28));
            }
            if (ob.telegraph <= 0) {
              ob.mesh.visible = true;
              if (ob.telegraphLine) {
                this.releaseTelegraph(ob.telegraphLine);
                ob.telegraphLine = null;
              }
            }
            continue;
          }
          ob.z += ob.vz * dt;
          ob.mesh.position.z = ob.z;
        } else if (ob.kind === 'meteor') {
          ob.x += ob.vx * dt;
          ob.y += ob.vy * dt;
          ob.z += ob.vz * dt;
          ob.mesh.position.set(ob.x, ob.y, ob.z);
          if (ob.mesh.userData.rock) {
            ob.mesh.userData.rock.rotation.x += dt * 3.8;
            ob.mesh.userData.rock.rotation.y += dt * 2.9;
          }
        } else if (ob.kind === 'mine') {
          ob.z += this.speed * dt;
          ob.y = clamp(ob.baseY + Math.sin(this.time * 2.8 + ob.phase) * ob.amp, this.minY + 0.4, this.maxY - 0.4);
          ob.mesh.position.set(ob.x, ob.y, ob.z);
          ob.mesh.rotation.y += dt * 1.4;
          ob.mesh.rotation.x += dt * 0.9;
        } else if (ob.kind === 'storm') {
          ob.z += this.speed * dt;
          ob.pulse += dt * 8;
          ob.mesh.position.z = ob.z;
          if (ob.mesh.userData.bolt) {
            ob.mesh.userData.bolt.visible = Math.sin(ob.pulse) > 0.25;
          }
        } else if (ob.kind === 'sweeper') {
          ob.z += this.speed * dt;
          ob.x = clamp(ob.baseX + Math.sin(this.time * ob.sweepSpeed + ob.phase) * ob.sweepAmp, -this.boundX + 1.5, this.boundX - 1.5);
          ob.mesh.position.set(ob.x, ob.y, ob.z);
          if (ob.mesh.userData.ring) {
            ob.mesh.userData.ring.rotation.z += dt * 4.2;
          }
        } else {
          ob.z += this.speed * dt;
          ob.mesh.position.z = ob.z;
        }

        if (ob.z > 16 || ob.y < -6) {
          this.removeObstacleAt(i);
          continue;
        }

        if (Math.abs(ob.z) < 2.2) {
          const dist = this.getObstacleDistance(ob, jx, jy);
          if (dist <= jr) {
            if (this.jet.boostTimer > 0) {
              this.score += 65 * this.multiplier;
              this.emitBurst(jx, jy, 0, 12, 0xfbbf24, 15);
              this.cb.onToast?.('SHATTERED! +65', 'gold');
              this.removeObstacleAt(i);
              continue;
            }
            if (this.jet.invuln <= 0) {
              this.handleDamage();
              this.removeObstacleAt(i);
              if (this.state === 'gameover') return;
              continue;
            }
          } else if (!ob.nearMissed && dist < 3.4 && ob.z > -0.4) {
            ob.nearMissed = true;
            this.registerNearMiss();
          }
        }
      }
    }

    getObstacleDistance(ob, px, py) {
      if (ob.kind === 'mine' || ob.kind === 'meteor' || ob.kind === 'missile') {
        return Math.hypot(px - ob.x, py - ob.y) - ob.r;
      }
      if (ob.kind === 'pillar' || ob.kind === 'storm' || ob.kind === 'sweeper') {
        const cx = clamp(px, ob.x - ob.w / 2, ob.x + ob.w / 2);
        const cy = clamp(py, ob.y - ob.h / 2, ob.y + ob.h / 2);
        return Math.hypot(px - cx, py - cy);
      }
      if (ob.kind === 'laser') {
        const val = ob.orientation === 'vertical' ? px : py;
        const half = ob.gapSize / 2 - 0.35;
        const diff = Math.abs(val - ob.gapCenter);
        return diff < half ? 99 : Math.max(0, 1.5 - (diff - half));
      }
      return 99;
    }

    registerNearMiss() {
      this.nearMisses += 1;
      this.combo += 1;
      this.comboTimer = 4.0;
      const mults = this.getUpgradeMultipliers();
      const bonusScore = Math.round(50 * this.multiplier);
      this.score += bonusScore;
      this.jet.boost = Math.min(100, this.jet.boost + 14 * (mults.nearMissBoost || 1));
      this.awardXp(Math.round(14 * mults.xpMult), false);
      this.trackMission('nearMiss', 1);
      window.soundEngine.nearMiss();
      this.emitBurst(this.jet.x, this.jet.y, 0.5, 7, 0x4cd4e8, 10);
    }

    updateCollectibles(dt, mults) {
      const pullRadius = this.jet.magnetTimer > 0 ? Math.max(15, mults.magnetRadius * 2.5) : mults.magnetRadius;
      for (let i = this.collectibles.length - 1; i >= 0; i--) {
        const c = this.collectibles[i];
        c.phase += dt * 3.5;
        c.z += this.speed * dt;
        const dx = this.jet.x - c.x;
        const dy = this.jet.y - c.y;
        const dz = -c.z;
        const dist = Math.hypot(dx, dy, dz);

        if (dist < pullRadius && c.z < 4 && c.z > -32) {
          const pull = (this.jet.magnetTimer > 0 ? 34 : 20) * dt;
          c.x += (dx / Math.max(0.5, dist)) * pull;
          c.y += (dy / Math.max(0.5, dist)) * pull;
        }

        c.mesh.position.set(c.x, c.y + Math.sin(c.phase) * 0.25, c.z);
        c.mesh.rotation.y += dt * 2.8;

        if (c.z > 14) {
          this.scene.remove(c.mesh);
          this.collectibles.splice(i, 1);
          continue;
        }

        if (dist < 2.25) {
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
            this.emitBurst(c.x, c.y, 0, 6, 0xf6c453, 9);
          } else if (c.kind === 'xp') {
            const gain = Math.round(42 * mults.xpMult);
            this.awardXp(gain, false);
            this.score += Math.round(60 * this.multiplier);
            window.soundEngine.powerup();
            this.cb.onToast?.(`+${gain} XP`, 'cyan');
            this.emitBurst(c.x, c.y, 0, 9, 0x4cd4e8, 11);
          } else if (c.kind === 'shield') {
            this.jet.shields = Math.min(4, this.jet.shields + 1);
            window.soundEngine.powerup();
            this.cb.onToast?.('+1 AEGIS SHIELD', 'cyan');
            this.emitBurst(c.x, c.y, 0, 9, 0x4cd4e8, 11);
          } else if (c.kind === 'magnet') {
            this.jet.magnetTimer = Math.max(this.jet.magnetTimer, 10);
            window.soundEngine.powerup();
            this.cb.onToast?.('MAGNET 10s', 'emerald');
            this.emitBurst(c.x, c.y, 0, 9, 0x34d399, 11);
          }
          this.scene.remove(c.mesh);
          this.collectibles.splice(i, 1);
          this.hudAccum = 1; // Instant feedback on pickup
        }
      }
    }

    reachCheckpoint() {
      this.checkpoints += 1;
      this.save.data.totalCheckpoints += 1;
      this.lastCheckpointDist = this.nextCheckpointDist;
      this.checkpointSpan = Math.min(760, 500 + this.checkpoints * 25);
      this.nextCheckpointDist += this.checkpointSpan;

      this.prevBiomeIdx = this.biomeIdx;
      this.biomeIdx = this.checkpoints % BIOMES.length;
      this.biomeBlend = 0;
      this.cycle = Math.floor(this.checkpoints / BIOMES.length) + 1;

      const mults = this.getUpgradeMultipliers();
      const cpScore = Math.round(250 * this.multiplier * (1 + this.checkpoints * 0.12));
      this.score += cpScore;
      this.awardXp(Math.round((45 + this.checkpoints * 14) * mults.xpMult), false);
      this.trackMission('checkpoints', 1);

      for (let i = this.obstacles.length - 1; i >= 0; i--) {
        if (this.obstacles[i].z > -55) this.removeObstacleAt(i);
      }

      this.triggerFlash('#fde68a', 0.34);
      this.shake = 0.55;
      this.emitBurst(this.jet.x, this.jet.y, 0, 18, 0xfde68a, 18);
      window.soundEngine.checkpoint();

      this.currentRewards = generateCheckpointRewards(
        this.checkpoints,
        this.jet.hull,
        this.jet.maxHull,
        mults.bountyMult,
        mults.xpMult
      );
      this.state = 'checkpoint';
      this.save.flushSave?.();
      this._forceRender = true;
      this.cb.onCheckpoint?.({
        number: this.checkpoints,
        biomeName: this.getCurrentBiomeName(),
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
        this.cb.onToast?.(`+${reward.value} Credits`, 'gold');
      } else if (reward.id === 'xp') {
        this.awardXp(reward.value, true);
        this.cb.onToast?.(`+${reward.value} XP`, 'cyan');
      } else if (reward.id === 'shield') {
        this.jet.shields = Math.min(4, this.jet.shields + 1);
        this.cb.onToast?.('+1 Shield Layer', 'cyan');
      } else if (reward.id === 'multiplier') {
        this.multiplier = Number((this.multiplier + reward.value).toFixed(1));
        this.cb.onToast?.(`Score Multiplier x${this.multiplier}`, 'gold');
      } else if (reward.id === 'magnet') {
        this.jet.magnetTimer = Math.max(this.jet.magnetTimer, reward.value);
        this.cb.onToast?.('Super Magnet Active!', 'emerald');
      } else if (reward.id === 'overcharge') {
        this.jet.boost = 100;
        this.jet.boostTimer = reward.value;
        this.jet.invuln = Math.max(this.jet.invuln, reward.value + 0.3);
        window.soundEngine.boost();
        this.cb.onToast?.('Overcharge Burst!', 'gold');
      } else if (reward.id === 'repair') {
        this.jet.hull = Math.min(this.jet.maxHull, this.jet.hull + 1);
        this.cb.onToast?.('+1 Hull Repaired', 'emerald');
      }

      this.save.save();
      this.jet.invuln = Math.max(this.jet.invuln, 1.5);
      this.state = 'playing';
      this.lastFrame = performance.now();
      this.cb.onStateChange?.(this.state);
      this.cb.onHudUpdate?.(this.getHudSnapshot());
    }

    handleDamage() {
      if (this.jet.shields > 0) {
        this.jet.shields -= 1;
        this.jet.invuln = 1.65;
        this.shake = 0.72;
        this.triggerFlash('#4cd4e8', 0.28);
        window.soundEngine.shieldBreak();
        this.emitBurst(this.jet.x, this.jet.y, 0, 14, 0x4cd4e8, 16);
        this.cb.onToast?.('SHIELD ABSORBED HIT', 'cyan');
        this.hudAccum = 1;
        return;
      }

      this.jet.hull -= 1;
      this.combo = 0;
      this.shake = 0.95;
      this.triggerFlash('#f87171', 0.35);
      this.emitBurst(this.jet.x, this.jet.y, 0, 18, 0xff6b35, 18);
      this.hudAccum = 1;

      if (this.jet.hull <= 0) {
        window.soundEngine.hit();
        this.finishRun();
      } else {
        this.jet.invuln = 1.85;
        window.soundEngine.hit();
        this.cb.onToast?.('HULL HIT!', 'gold');
      }
    }

    finishRun() {
      this.state = 'gameover';
      this._forceRender = true;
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

      if (window.JetCloud && typeof window.JetCloud.submitScore === 'function') {
        window.JetCloud.submitScore(this.save.data, {
          score: finalScore,
          distance: finalDist,
          checkpoints: this.checkpoints,
        }).catch(() => { /* ignore offline leaderboard errors */ });
      }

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

    awardXp(amount, announce) {
      if (amount <= 0) return;
      this.runXp += amount;
      const res = this.save.addXp(amount);
      if (res.levelsGained > 0) {
        window.soundEngine.levelUp();
        this.cb.onToast?.(`LEVEL UP! LV ${res.level} (+${res.bonusCredits} cr)`, 'cyan');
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

    emitBurst(x, y, z, count, colorHex, speed = 12) {
      if (!this.particleMesh) return;
      const clamped = Math.min(count, 14);
      const len = this.particlePool.length;
      this._burstColor.setHex(colorHex);
      const tmp = this._tmpObj;
      tmp.rotation.set(0, 0, 0);
      tmp.scale.setScalar(1);
      tmp.position.set(x, y, z);
      tmp.updateMatrix();
      for (let i = 0; i < clamped; i++) {
        const idx = this.particleCursor;
        this.particleCursor = (idx + 1) % len;
        const slot = this.particlePool[idx];
        slot.active = true;
        slot.life = 1;
        slot.x = x;
        slot.y = y;
        slot.z = z;
        slot.rx = 0;
        slot.vx = (Math.random() - 0.5) * speed * 1.4;
        slot.vy = (Math.random() - 0.5) * speed * 1.4;
        slot.vz = (Math.random() - 0.5) * speed * 1.2;
        this.particleMesh.setColorAt(idx, this._burstColor);
        this.particleMesh.setMatrixAt(idx, tmp.matrix);
      }
      if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
      this.particleMesh.instanceMatrix.needsUpdate = true;
      this.particleMesh.visible = true;
    }

    updateParticles(dt) {
      if (!this.particleMesh) return;
      let matrixDirty = false;
      let anyActive = false;
      const tmp = this._tmpObj;
      for (let i = 0; i < this.particlePool.length; i++) {
        const p = this.particlePool[i];
        if (!p.active) continue;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.rx += dt * 6;
        p.life -= dt * 1.9;
        matrixDirty = true;
        if (p.life <= 0) {
          p.active = false;
          this.particleMesh.setMatrixAt(i, this._zeroMatrix);
        } else {
          tmp.position.set(p.x, p.y, p.z);
          tmp.rotation.set(p.rx, 0, 0);
          tmp.scale.setScalar(p.life);
          tmp.updateMatrix();
          this.particleMesh.setMatrixAt(i, tmp.matrix);
          anyActive = true;
        }
      }
      if (matrixDirty) this.particleMesh.instanceMatrix.needsUpdate = true;
      this.particleMesh.visible = anyActive;
    }

    applyBiomeVisuals(t, forceSky = false) {
      const a = BIOMES[this.prevBiomeIdx];
      const b = BIOMES[this.biomeIdx];

      lerpColorInto(this.terrainMat.color, a.midMountain, b.midMountain, t);
      lerpColorInto(this.sceneryMat.color, a.nearRidge, b.nearRidge, t);
      lerpColorInto(this.gridLineMat.color, a.obstacleEdge, b.obstacleEdge, t);
      lerpColorInto(this.scene.fog.color, a.skyBottom, b.skyBottom, t);
      lerpColorInto(this.sunDisc.material.color, a.sunColor, b.sunColor, t);
      lerpColorInto(this.sunHalo.material.color, a.sunColor, b.sunColor, t);
      lerpColorInto(this.hemiLight.color, a.skyBottom, b.skyBottom, t);
      lerpColorInto(this.hemiLight.groundColor, a.nearRidge, b.nearRidge, t);
      lerpColorInto(this.rimLight.color, a.obstacleEdge, b.obstacleEdge, t);

      this.starMat.opacity = lerp(a.stars, b.stars, t);
      this.auroraMat.opacity = lerp(a.aurora ? 0.34 : 0, b.aurora ? 0.34 : 0, t);
      this.cloudMat.opacity = lerp(a.stars > 0.7 ? 0.25 : 0.72, b.stars > 0.7 ? 0.25 : 0.72, t);
      lerpColorInto(this.weatherMat.color, a.weatherColor || '#ffffff', b.weatherColor || '#ffffff', t);
      this.weatherMat.opacity = b.weather === 'rain' ? 0.58 : b.weather === 'snow' ? 0.78 : b.weather === 'dust' || b.weather === 'space' ? 0.55 : 0;

      if (forceSky || this.time - this.lastSkyUpdate > 0.18) {
        this.lastSkyUpdate = this.time;
        updateSkyCanvas(
          this.skyCanvas,
          lerpRgbCss(a.skyTop, b.skyTop, t),
          lerpRgbCss(a.skyMid, b.skyMid, t),
          lerpRgbCss(a.skyBottom, b.skyBottom, t)
        );
        this.skyTex.needsUpdate = true;
      }
    }

    getCurrentBiomeName() {
      const b = BIOMES[this.biomeIdx];
      return this.cycle > 1 ? `${b.name} ${window.JET_DATA.toRoman(this.cycle)}` : b.name;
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
        windX: Number(this.windX.toFixed(2)),
        ammo: this.jet.ammo,
        ammoMax: this.jet.ammoMax,
        reloading: this.jet.reloading,
        reloadProgress: this.jet.reloading
          ? clamp(this.jet.reloadTimer / Math.max(0.01, this.jet.reloadDuration), 0, 1)
          : 0,
        controlMode: this.save.data.controlMode,
        tiltActive: this.save.data.controlMode === 'tilt' && this.tiltHasData,
        tiltX: this.tiltSmoothX,
        tiltY: this.tiltSmoothY,
      };
    }

    renderScene() {
      if (!this.renderer || this.contextLost) return;
      this.renderer.render(this.scene, this.camera);
    }
  }

  window.JetGame = JetGame;
})();
