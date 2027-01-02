/**
 * Procedural Three.js 3D model builders for JET with shared GPU resource caching
 * and safe disposal helpers to prevent memory leaks and minimize draw/allocation overhead.
 */
(function () {
  function hexInt(hex) {
    return parseInt(hex.replace('#', ''), 16);
  }

  // Lazily initialized shared geometries & materials (never disposed per-entity).
  let shared = null;

  function getShared() {
    if (shared) return shared;
    shared = {
      // Collectibles
      coinGeo: new THREE.CylinderGeometry(0.68, 0.68, 0.18, 12).rotateX(Math.PI / 2),
      coinMat: new THREE.MeshStandardMaterial({
        color: 0xf6c453,
        emissive: 0xd97706,
        emissiveIntensity: 0.42,
        metalness: 0.72,
        roughness: 0.22,
      }),
      xpGeo: new THREE.OctahedronGeometry(0.75, 0),
      xpMat: new THREE.MeshStandardMaterial({
        color: 0x4cd4e8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.7,
        metalness: 0.3,
        roughness: 0.18,
      }),
      shieldOuterGeo: new THREE.TorusGeometry(0.72, 0.11, 8, 16),
      shieldOuterMat: new THREE.MeshBasicMaterial({ color: 0x4cd4e8 }),
      shieldInnerGeo: new THREE.SphereGeometry(0.45, 10, 8),
      shieldInnerMat: new THREE.MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.75 }),
      magnetRingGeo: new THREE.TorusGeometry(0.72, 0.14, 8, 16),
      magnetRingMat: new THREE.MeshBasicMaterial({ color: 0x34d399 }),
      magnetCoreGeo: new THREE.OctahedronGeometry(0.36, 0),
      magnetCoreMat: new THREE.MeshBasicMaterial({ color: 0xa7f3d0 }),

      // Obstacle shared primitives
      unitBoxGeo: new THREE.BoxGeometry(1, 1, 1),
      mineCoreGeo: new THREE.IcosahedronGeometry(1, 1),
      mineSpikeGeo: new THREE.ConeGeometry(0.22, 0.65, 6),
      mineEyeGeo: new THREE.SphereGeometry(0.42, 8, 8),
      mineEyeMat: new THREE.MeshBasicMaterial({ color: 0xf87171 }),

      missileBodyGeo: new THREE.CylinderGeometry(0.32, 0.36, 2.5, 10).rotateX(Math.PI / 2),
      missileBodyMat: new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.6, roughness: 0.25 }),
      missileHeadGeo: new THREE.ConeGeometry(0.34, 0.85, 10).rotateX(Math.PI / 2),
      missileHeadMat: new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 0.45 }),
      missileExhaustGeo: new THREE.ConeGeometry(0.28, 1.5, 8).rotateX(-Math.PI / 2),
      missileExhaustMat: new THREE.MeshBasicMaterial({ color: 0xff6b35, transparent: true, opacity: 0.85 }),

      stormPuffGeo: new THREE.DodecahedronGeometry(1, 0),
      stormMat: new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.95, metalness: 0.05 }),
      stormBoltMat: new THREE.MeshBasicMaterial({ color: 0xfde047 }),

      meteorRockGeo: new THREE.DodecahedronGeometry(1, 0),
      meteorRockMat: new THREE.MeshStandardMaterial({
        color: 0x334155,
        emissive: 0x9a3412,
        emissiveIntensity: 0.45,
        roughness: 0.85,
      }),
      meteorGlowGeo: new THREE.ConeGeometry(0.92, 3.8, 8).rotateX(-Math.PI / 2),
      meteorGlowMat: new THREE.MeshBasicMaterial({
        color: 0xfb923c,
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),

      laserBeamMat: new THREE.MeshBasicMaterial({ color: 0xf87171 }),
      laserCoreMat: new THREE.MeshBasicMaterial({ color: 0xfecaca }),
      laserFieldMat: new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.32 }),

      portalRingGeo: new THREE.TorusGeometry(11.5, 0.38, 10, 40),
      portalRingMat: new THREE.MeshBasicMaterial({ color: 0xfde68a }),
      portalHaloGeo: new THREE.TorusGeometry(12.2, 1.15, 8, 40),
      portalHaloMat: new THREE.MeshBasicMaterial({
        color: 0xf6c453,
        transparent: true,
        opacity: 0.35,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      portalPylonMat: new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        emissive: 0xf6c453,
        emissiveIntensity: 0.35,
      }),

      // Sweeper moving drone hazard
      sweeperRingGeo: new THREE.TorusGeometry(1.42, 0.14, 8, 20).rotateX(Math.PI / 2),
      sweeperBarGeo: new THREE.BoxGeometry(3.4, 0.38, 0.55),

      // Landmark corridor arch (non-colliding spatial thrill)
      archGeo: new THREE.TorusGeometry(13.6, 0.24, 6, 32, Math.PI),

      // Cached biome material pairs (keyed by `${mainHex}_${edgeHex}`)
      biomeMats: new Map(),
      archMats: new Map(),
    };
    return shared;
  }

  function getArchMat(colorHex) {
    const s = getShared();
    let mat = s.archMats.get(colorHex);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.58,
      });
      s.archMats.set(colorHex, mat);
    }
    return mat;
  }

  function getBiomeObsMats(mainHex, edgeHex) {
    const s = getShared();
    const key = `${mainHex}_${edgeHex}`;
    let pair = s.biomeMats.get(key);
    if (!pair) {
      pair = {
        mainMat: new THREE.MeshStandardMaterial({
          color: mainHex,
          roughness: 0.55,
          metalness: 0.35,
        }),
        edgeMat: new THREE.MeshStandardMaterial({
          color: edgeHex,
          emissive: edgeHex,
          emissiveIntensity: 0.85,
          roughness: 0.25,
          metalness: 0.2,
        }),
      };
      s.biomeMats.set(key, pair);
    }
    return pair;
  }

  /**
   * Recursively dispose non-shared geometries and materials attached to a Three.js object.
   */
  function disposeObject(root) {
    if (!root) return;
    root.traverse((obj) => {
      if (obj.geometry && !obj.userData.sharedGeo && typeof obj.geometry.dispose === 'function') {
        obj.geometry.dispose();
      }
      if (obj.material && !obj.userData.sharedMat) {
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m && typeof m.dispose === 'function' && m.dispose());
        } else if (typeof obj.material.dispose === 'function') {
          obj.material.dispose();
        }
      }
    });
  }

  function markShared(mesh, geo = true, mat = true) {
    mesh.userData.sharedGeo = geo;
    mesh.userData.sharedMat = mat;
    return mesh;
  }

  function makeWingGeometry(points, depth = 0.14) {
    const shape = new THREE.Shape();
    shape.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) {
      shape.lineTo(points[i][0], points[i][1]);
    }
    shape.closePath();
    const geom = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.03,
      bevelSegments: 2,
    });
    geom.rotateX(-Math.PI / 2);
    geom.translate(0, -depth / 2, 0);
    return geom;
  }

  /**
   * Build a detailed 3D jet pointing down -Z (away from chase camera).
   */
  function createJetMesh(jet, opts = {}) {
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({
      color: hexInt(jet.body),
      metalness: 0.42,
      roughness: 0.28,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: hexInt(jet.accent),
      metalness: 0.35,
      roughness: 0.32,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: hexInt(jet.trim),
      emissive: hexInt(jet.trim),
      emissiveIntensity: 0.25,
      metalness: 0.3,
      roughness: 0.3,
    });
    const canopyMat = new THREE.MeshStandardMaterial({
      color: hexInt(jet.canopy),
      emissive: hexInt(jet.trim),
      emissiveIntensity: 0.14,
      metalness: 0.85,
      roughness: 0.1,
    });
    const engineMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.78,
      roughness: 0.35,
    });

    const isNeedle = jet.shape === 'needle';
    const isApex = jet.shape === 'apex' || jet.shape === 'zenith';
    const isTri = jet.shape === 'valkyrie' || jet.shape === 'zenith';
    const bodyLen = isNeedle ? 3.5 : isApex ? 3.25 : jet.shape === 'phantom' ? 2.6 : 2.75;

    const fuseGeom = new THREE.CylinderGeometry(0.28, 0.38, bodyLen, 12);
    fuseGeom.rotateX(Math.PI / 2);
    group.add(new THREE.Mesh(fuseGeom, bodyMat));

    const noseGeom = new THREE.ConeGeometry(0.28, isNeedle ? 1.65 : jet.shape === 'interceptor' ? 1.42 : 1.15, 12);
    noseGeom.rotateX(-Math.PI / 2);
    const nose = new THREE.Mesh(noseGeom, bodyMat);
    nose.position.z = -(bodyLen / 2 + (isNeedle ? 0.82 : jet.shape === 'interceptor' ? 0.7 : 0.56));
    group.add(nose);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, bodyLen * 0.92), trimMat);
    stripe.position.set(0, 0.33, -0.1);
    group.add(stripe);

    const canopyGeom = new THREE.SphereGeometry(0.25, 12, 8);
    canopyGeom.scale(0.9, 0.72, isNeedle ? 2.6 : 2.1);
    const canopy = new THREE.Mesh(canopyGeom, canopyMat);
    canopy.position.set(0, 0.28, isNeedle ? -0.85 : -0.62);
    group.add(canopy);

    let leftWingPts;
    if (jet.shape === 'delta') {
      leftWingPts = [[0.24, 0.75], [2.25, -1.05], [2.05, -1.35], [0.24, -1.2]];
    } else if (jet.shape === 'forward') {
      leftWingPts = [[0.24, 0.15], [2.1, 1.05], [2.25, 0.55], [0.24, -0.85]];
    } else if (jet.shape === 'needle') {
      leftWingPts = [[0.24, 1.15], [1.15, -0.35], [1.85, -1.3], [1.65, -1.55], [0.24, -1.35]];
    } else if (jet.shape === 'twin') {
      leftWingPts = [[0.24, 0.55], [2.15, -0.55], [1.85, -1.2], [0.24, -1.05]];
    } else if (jet.shape === 'apex') {
      leftWingPts = [[0.26, 0.9], [2.45, -0.5], [2.25, -1.2], [0.26, -1.15]];
    } else if (jet.shape === 'interceptor') {
      leftWingPts = [[0.24, 0.85], [1.35, -0.1], [2.28, -0.95], [1.95, -1.25], [0.24, -0.95]];
    } else if (jet.shape === 'phantom') {
      // Faceted flying-wing bat silhouette
      leftWingPts = [[0.22, 0.78], [2.55, -0.42], [2.18, -1.12], [1.35, -0.62], [0.72, -1.08], [0.22, -0.95]];
    } else if (jet.shape === 'valkyrie') {
      // Heavy armored swept wing with thick outer chord
      leftWingPts = [[0.28, 0.95], [2.48, -0.15], [2.38, -1.08], [0.28, -1.25]];
    } else if (jet.shape === 'starfire') {
      // Twin-boom hyper-fighter wing
      leftWingPts = [[0.24, 0.65], [1.65, 0.05], [2.35, -0.85], [1.88, -1.18], [0.24, -0.85]];
    } else if (jet.shape === 'zenith') {
      // Double-swept apex flagship wing
      leftWingPts = [[0.28, 1.08], [1.25, 0.25], [2.62, -0.62], [2.32, -1.32], [1.18, -0.85], [0.28, -1.22]];
    } else if (jet.shape === 'swept') {
      leftWingPts = [[0.24, 0.35], [2.1, -0.7], [1.88, -1.12], [0.24, -0.68]];
    } else {
      leftWingPts = [[0.24, 0.45], [1.95, -0.35], [1.8, -0.85], [0.24, -0.65]];
    }

    const wingGeoR = makeWingGeometry(leftWingPts, jet.shape === 'valkyrie' ? 0.16 : 0.11);
    const wingGeoL = makeWingGeometry(leftWingPts.map(([x, y]) => [-x, y]).reverse(), jet.shape === 'valkyrie' ? 0.16 : 0.11);
    group.add(new THREE.Mesh(wingGeoR, accentMat), new THREE.Mesh(wingGeoL, accentMat));

    // Twin outer booms / pods for Starfire & Valkyrie
    if (jet.shape === 'starfire' || jet.shape === 'valkyrie') {
      const podGeo = new THREE.CylinderGeometry(0.14, 0.18, 2.05, 8);
      podGeo.rotateX(Math.PI / 2);
      [-1.08, 1.08].forEach((px) => {
        const pod = new THREE.Mesh(podGeo, bodyMat);
        pod.position.set(px, -0.05, 0.25);
        group.add(pod);
      });
    }

    const tipZ = jet.shape === 'forward' ? -0.8 : jet.shape === 'delta' ? 1.15 : jet.shape === 'needle' ? 1.38 : jet.shape === 'zenith' ? 0.98 : 0.72;
    const tipX = jet.shape === 'zenith' ? 2.52 : jet.shape === 'phantom' ? 2.46 : jet.shape === 'valkyrie' ? 2.44 : jet.shape === 'apex' ? 2.38 : jet.shape === 'needle' ? 1.78 : jet.shape === 'delta' ? 2.18 : 1.96;
    const tipGeom = new THREE.BoxGeometry(0.14, 0.09, jet.shape === 'zenith' ? 0.78 : 0.42);
    [-1, 1].forEach((side) => {
      const tip = new THREE.Mesh(tipGeom, trimMat);
      tip.position.set(side * tipX, 0.02, tipZ);
      group.add(tip);
    });

    if (jet.shape === 'apex' || jet.shape === 'needle' || jet.shape === 'interceptor' || jet.shape === 'starfire' || jet.shape === 'zenith') {
      const cPts = [[0.2, 0.34], [0.92, -0.15], [0.8, -0.34], [0.2, -0.2]];
      const cR = new THREE.Mesh(makeWingGeometry(cPts, 0.06), trimMat);
      cR.position.z = jet.shape === 'zenith' ? -1.4 : -1.25;
      const cL = new THREE.Mesh(makeWingGeometry(cPts.map(([x, y]) => [-x, y]).reverse(), 0.06), trimMat);
      cL.position.z = cR.position.z;
      group.add(cR, cL);
    }

    // Zenith dorsal spine crest
    if (jet.shape === 'zenith') {
      const crest = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.24, 1.9), trimMat);
      crest.position.set(0, 0.36, 0.32);
      group.add(crest);
    }

    if (jet.shape !== 'phantom') {
      const stPts = [[0.18, 0.15], [0.95, -0.45], [0.82, -0.68], [0.18, -0.5]];
      const tailR = new THREE.Mesh(makeWingGeometry(stPts, 0.08), accentMat);
      tailR.position.z = bodyLen / 2 - 0.3;
      const tailL = new THREE.Mesh(makeWingGeometry(stPts.map(([x, y]) => [-x, y]).reverse(), 0.08), accentMat);
      tailL.position.z = bodyLen / 2 - 0.3;
      group.add(tailR, tailL);
    }

    const finShape = new THREE.Shape();
    finShape.moveTo(0, 0);
    finShape.lineTo(0.85, 0);
    finShape.lineTo(0.32, 0.92);
    finShape.lineTo(-0.15, 0.92);
    finShape.closePath();
    const finGeom = new THREE.ExtrudeGeometry(finShape, { depth: 0.07, bevelEnabled: false });
    finGeom.rotateY(-Math.PI / 2);
    finGeom.translate(0.035, 0, -0.3);

    if (jet.shape === 'twin' || jet.shape === 'apex' || jet.shape === 'phantom' || jet.shape === 'starfire' || jet.shape === 'zenith') {
      [-1, 1].forEach((side) => {
        const fin = new THREE.Mesh(finGeom, accentMat);
        fin.position.set(side * (jet.shape === 'starfire' ? 1.05 : 0.44), 0.16, bodyLen / 2 - 0.25);
        fin.rotation.z = side * (jet.shape === 'phantom' ? -0.58 : -0.28);
        group.add(fin);
      });
    } else {
      const fin = new THREE.Mesh(finGeom, accentMat);
      fin.position.set(0, 0.24, bodyLen / 2 - 0.28);
      group.add(fin);
    }

    const flames = [];
    const baseFlameColor = hexInt(jet.flame);
    const nozzleOffsets = isTri
      ? [-0.52, 0, 0.52]
      : (jet.shape === 'twin' || jet.shape === 'apex' || jet.shape === 'phantom' || jet.shape === 'starfire')
        ? [-0.28, 0.28]
        : [0];
    const nozzleZ = bodyLen / 2 + 0.06;

    nozzleOffsets.forEach((nx) => {
      const nozGeom = new THREE.CylinderGeometry(0.18, 0.24, 0.34, 10);
      nozGeom.rotateX(Math.PI / 2);
      const noz = new THREE.Mesh(nozGeom, engineMat);
      noz.position.set(nx, -0.02, nozzleZ);
      group.add(noz);

      const outerMat = new THREE.MeshBasicMaterial({
        color: baseFlameColor,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const innerMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });

      const flameGroup = new THREE.Group();
      flameGroup.position.set(nx, -0.02, nozzleZ + 0.16);

      const outerCone = new THREE.ConeGeometry(0.2, 1.55, 8);
      outerCone.rotateX(Math.PI / 2);
      outerCone.translate(0, 0, 0.775);
      flameGroup.add(new THREE.Mesh(outerCone, outerMat));

      const innerCone = new THREE.ConeGeometry(0.1, 0.95, 8);
      innerCone.rotateX(Math.PI / 2);
      innerCone.translate(0, 0, 0.475);
      flameGroup.add(new THREE.Mesh(innerCone, innerMat));

      group.add(flameGroup);
      flames.push({ group: flameGroup, outerMat, isBoostColor: false });
    });

    const shieldGeom = new THREE.SphereGeometry(2.6, 18, 12);
    shieldGeom.scale(1.06, 0.56, 1.12);
    const shieldMat = new THREE.MeshBasicMaterial({
      color: 0x4cd4e8,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const shieldMesh = new THREE.Mesh(shieldGeom, shieldMat);
    shieldMesh.visible = Boolean(opts.shielded);
    group.add(shieldMesh);

    const shieldRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.45, 0.04, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.55 })
    );
    shieldRing.rotation.x = Math.PI / 2;
    shieldMesh.add(shieldRing);

    return {
      group,
      flames,
      shieldMesh,
      update(time, boosting, shielded) {
        const flick = 0.88 + Math.sin(time * 52) * 0.12 + Math.random() * 0.08;
        const lenScale = (boosting ? 2.1 : 1.0) * flick;
        const xyScale = boosting ? 1.32 : 0.95;
        for (const f of flames) {
          f.group.scale.set(xyScale, xyScale, lenScale);
          if (f.isBoostColor !== boosting) {
            f.isBoostColor = boosting;
            f.outerMat.color.setHex(boosting ? 0xfbbf24 : baseFlameColor);
          }
        }
        if (shieldMesh.visible !== Boolean(shielded)) {
          shieldMesh.visible = Boolean(shielded);
        }
        if (shielded) {
          shieldMesh.rotation.y = time * 1.4;
          shieldMat.opacity = 0.14 + Math.sin(time * 6) * 0.04;
        }
      },
      dispose() {
        disposeObject(group);
      },
    };
  }

  function updateSkyCanvas(canvas, top, mid, bottom) {
    const ctx = canvas.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, canvas.height);
    g.addColorStop(0, top);
    g.addColorStop(0.54, mid);
    g.addColorStop(1, bottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  /**
   * Build 3D obstacle meshes reusing shared geometries & cached biome materials.
   */
  function createObstacleMesh(kind, cfg, mainHex, edgeHex) {
    const s = getShared();
    const { mainMat, edgeMat } = getBiomeObsMats(mainHex, edgeHex);
    const group = new THREE.Group();

    if (kind === 'pillar') {
      const { w, h } = cfg;
      const body = markShared(new THREE.Mesh(s.unitBoxGeo, mainMat));
      body.scale.set(w, h, w);
      group.add(body);

      const cap = markShared(new THREE.Mesh(s.unitBoxGeo, edgeMat));
      cap.scale.set(w + 0.34, 0.34, w + 0.34);
      cap.position.y = cfg.fromTop ? -h / 2 + 0.17 : h / 2 - 0.17;
      group.add(cap);

      const strip = markShared(new THREE.Mesh(s.unitBoxGeo, edgeMat));
      strip.scale.set(0.18, h * 0.92, 0.12);
      strip.position.z = w / 2 + 0.04;
      group.add(strip);
    } else if (kind === 'mine') {
      const r = cfg.r;
      const core = markShared(new THREE.Mesh(s.mineCoreGeo, mainMat));
      core.scale.setScalar(r);
      group.add(core);

      const dirs = [
        [1, 0, 0], [-1, 0, 0],
        [0, 1, 0], [0, -1, 0],
        [0, 0, 1], [0, 0, -1],
      ];
      dirs.forEach(([dx, dy, dz]) => {
        const sp = markShared(new THREE.Mesh(s.mineSpikeGeo, edgeMat));
        sp.scale.setScalar(r);
        sp.position.set(dx * r * 1.15, dy * r * 1.15, dz * r * 1.15);
        if (dx !== 0) sp.rotation.z = dx > 0 ? -Math.PI / 2 : Math.PI / 2;
        else if (dz !== 0) sp.rotation.x = dz > 0 ? Math.PI / 2 : -Math.PI / 2;
        else if (dy < 0) sp.rotation.x = Math.PI;
        group.add(sp);
      });

      const eye = markShared(new THREE.Mesh(s.mineEyeGeo, s.mineEyeMat));
      eye.scale.setScalar(r);
      eye.position.z = r * 0.72;
      group.add(eye);
    } else if (kind === 'laser') {
      const span = 27;
      if (cfg.orientation === 'vertical') {
        const leftEnd = cfg.gapCenter - cfg.gapSize / 2;
        const rightStart = cfg.gapCenter + cfg.gapSize / 2;
        const lW = Math.max(0.5, leftEnd + span / 2);
        const rW = Math.max(0.5, span / 2 - rightStart);

        const wallL = markShared(new THREE.Mesh(s.unitBoxGeo, s.laserFieldMat));
        wallL.scale.set(lW, 13.5, 0.7);
        wallL.position.set(-span / 2 + lW / 2, 7.0, 0);
        group.add(wallL);

        const wallR = markShared(new THREE.Mesh(s.unitBoxGeo, s.laserFieldMat));
        wallR.scale.set(rW, 13.5, 0.7);
        wallR.position.set(rightStart + rW / 2, 7.0, 0);
        group.add(wallR);

        [leftEnd, rightStart].forEach((px) => {
          const post = markShared(new THREE.Mesh(s.unitBoxGeo, s.laserBeamMat));
          post.scale.set(0.45, 13.8, 0.9);
          post.position.set(px, 7.0, 0);
          group.add(post);
        });
      } else {
        const lowerTop = cfg.gapCenter - cfg.gapSize / 2;
        const upperBot = cfg.gapCenter + cfg.gapSize / 2;

        if (lowerTop > 0.6) {
          const beam = markShared(new THREE.Mesh(s.unitBoxGeo, s.laserBeamMat));
          beam.scale.set(span, 0.45, 0.45);
          beam.position.set(0, lowerTop, 0);
          const field = markShared(new THREE.Mesh(s.unitBoxGeo, s.laserFieldMat));
          field.scale.set(span, lowerTop, 0.25);
          field.position.set(0, lowerTop / 2, 0);
          const core = markShared(new THREE.Mesh(s.unitBoxGeo, s.laserCoreMat));
          core.scale.set(span, 0.16, 0.5);
          core.position.set(0, lowerTop, 0);
          group.add(beam, field, core);
        }
        if (upperBot < 13.4) {
          const uH = 14 - upperBot;
          const beam = markShared(new THREE.Mesh(s.unitBoxGeo, s.laserBeamMat));
          beam.scale.set(span, 0.45, 0.45);
          beam.position.set(0, upperBot, 0);
          const field = markShared(new THREE.Mesh(s.unitBoxGeo, s.laserFieldMat));
          field.scale.set(span, uH, 0.25);
          field.position.set(0, upperBot + uH / 2, 0);
          const core = markShared(new THREE.Mesh(s.unitBoxGeo, s.laserCoreMat));
          core.scale.set(span, 0.16, 0.5);
          core.position.set(0, upperBot, 0);
          group.add(beam, field, core);
        }
      }

      [-span / 2, span / 2].forEach((sx) => {
        const pylon = markShared(new THREE.Mesh(s.unitBoxGeo, mainMat));
        pylon.scale.set(0.9, 15, 0.9);
        pylon.position.set(sx, 7, 0);
        group.add(pylon);
      });
    } else if (kind === 'missile') {
      const body = markShared(new THREE.Mesh(s.missileBodyGeo, s.missileBodyMat));
      const warhead = markShared(new THREE.Mesh(s.missileHeadGeo, s.missileHeadMat));
      warhead.position.z = 1.65;
      const exhaust = markShared(new THREE.Mesh(s.missileExhaustGeo, s.missileExhaustMat));
      exhaust.position.z = -1.95;
      group.add(body, warhead, exhaust);
    } else if (kind === 'storm') {
      const puffs = [
        [0, 0.3, 0, 1.65],
        [-1.35, -0.1, 0.15, 1.25],
        [1.35, -0.05, -0.1, 1.3],
        [-0.55, 0.7, -0.25, 1.15],
        [0.65, 0.62, 0.2, 1.1],
      ];
      puffs.forEach(([px, py, pz, pr]) => {
        const m = markShared(new THREE.Mesh(s.stormPuffGeo, s.stormMat));
        m.position.set(px, py, pz);
        m.scale.setScalar(pr);
        group.add(m);
      });
      const bolt = markShared(new THREE.Mesh(s.unitBoxGeo, s.stormBoltMat));
      bolt.scale.set(0.18, 2.6, 0.18);
      bolt.position.set(0, -1.65, 0.4);
      bolt.rotation.z = 0.22;
      group.add(bolt);
      group.userData.bolt = bolt;
    } else if (kind === 'meteor') {
      const r = cfg.r;
      const rock = markShared(new THREE.Mesh(s.meteorRockGeo, s.meteorRockMat));
      rock.scale.setScalar(r);
      const glow = markShared(new THREE.Mesh(s.meteorGlowGeo, s.meteorGlowMat));
      glow.scale.setScalar(r);
      glow.position.z = -r * 2.1;
      group.add(rock, glow);
      group.userData.rock = rock;
    } else if (kind === 'sweeper') {
      const core = markShared(new THREE.Mesh(s.mineCoreGeo, mainMat));
      core.scale.setScalar(1.0);
      const ring = markShared(new THREE.Mesh(s.sweeperRingGeo, edgeMat));
      const bar = markShared(new THREE.Mesh(s.sweeperBarGeo, edgeMat));
      const eye = markShared(new THREE.Mesh(s.mineEyeGeo, s.mineEyeMat));
      eye.scale.setScalar(0.95);
      eye.position.z = 0.78;
      group.add(core, ring, bar, eye);
      group.userData.ring = ring;
    }

    return group;
  }

  /**
   * Build 3D collectible meshes reusing shared geometries & materials.
   */
  function createCollectibleMesh(kind) {
    const s = getShared();
    const group = new THREE.Group();
    if (kind === 'coin') {
      group.add(markShared(new THREE.Mesh(s.coinGeo, s.coinMat)));
    } else if (kind === 'xp') {
      group.add(markShared(new THREE.Mesh(s.xpGeo, s.xpMat)));
    } else if (kind === 'shield') {
      group.add(
        markShared(new THREE.Mesh(s.shieldOuterGeo, s.shieldOuterMat)),
        markShared(new THREE.Mesh(s.shieldInnerGeo, s.shieldInnerMat))
      );
    } else if (kind === 'magnet') {
      group.add(
        markShared(new THREE.Mesh(s.magnetRingGeo, s.magnetRingMat)),
        markShared(new THREE.Mesh(s.magnetCoreGeo, s.magnetCoreMat))
      );
    }
    return group;
  }

  /**
   * Build the golden 3D checkpoint portal reusing shared geometry/material.
   */
  function createCheckpointPortal() {
    const s = getShared();
    const group = new THREE.Group();

    const ring = markShared(new THREE.Mesh(s.portalRingGeo, s.portalRingMat));
    ring.position.y = 7.2;
    group.add(ring);

    const halo = markShared(new THREE.Mesh(s.portalHaloGeo, s.portalHaloMat));
    halo.position.y = 7.2;
    group.add(halo);

    [-11.8, 11.8].forEach((px) => {
      const pylon = markShared(new THREE.Mesh(s.unitBoxGeo, s.portalPylonMat));
      pylon.scale.set(0.95, 20, 0.95);
      pylon.position.set(px, 8.5, 0);
      group.add(pylon);
    });

    group.userData.ring = ring;
    return group;
  }

  /**
   * Build a lightweight non-colliding corridor landmark arch for dramatic speed sensation.
   */
  function createCorridorArch(colorHex) {
    const s = getShared();
    const mat = getArchMat(colorHex);
    const group = new THREE.Group();
    const arch = markShared(new THREE.Mesh(s.archGeo, mat));
    arch.position.y = 0.2;
    group.add(arch);

    [-13.6, 13.6].forEach((px) => {
      const col = markShared(new THREE.Mesh(s.unitBoxGeo, mat));
      col.scale.set(0.42, 3.8, 0.42);
      col.position.set(px, 1.4, 0);
      group.add(col);
    });
    group.userData.arch = arch;
    group.userData.colorHex = colorHex;
    return group;
  }

  window.JET_3D = {
    createJetMesh,
    updateSkyCanvas,
    createObstacleMesh,
    createCollectibleMesh,
    createCheckpointPortal,
    createCorridorArch,
    disposeObject,
  };
})();
