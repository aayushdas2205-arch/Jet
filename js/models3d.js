/**
 * Procedural Three.js 3D model builders for JET.
 * Creates all 7 distinct unlockable jet meshes, glowing thruster cones,
 * sky dome gradient helper, 3D obstacles, collectibles, and checkpoint portal.
 */
(function () {
  function hexInt(hex) {
    return parseInt(hex.replace('#', ''), 16);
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
   * Returns { group, flames, shieldMesh, update(time, boosting, shielded) }.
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

    // Nose length varies by jet model
    const isNeedle = jet.shape === 'needle';
    const isApex = jet.shape === 'apex';
    const bodyLen = isNeedle ? 3.5 : isApex ? 3.1 : 2.75;

    // Main fuselage (cylinder tapered + pointed nose cone)
    const fuseGeom = new THREE.CylinderGeometry(0.28, 0.38, bodyLen, 14);
    fuseGeom.rotateX(Math.PI / 2);
    const fuse = new THREE.Mesh(fuseGeom, bodyMat);
    group.add(fuse);

    const noseGeom = new THREE.ConeGeometry(0.28, isNeedle ? 1.65 : 1.15, 14);
    noseGeom.rotateX(-Math.PI / 2);
    const nose = new THREE.Mesh(noseGeom, bodyMat);
    nose.position.z = -(bodyLen / 2 + (isNeedle ? 0.82 : 0.56));
    group.add(nose);

    // Subtle colored nose stripe
    const stripeGeom = new THREE.BoxGeometry(0.14, 0.08, bodyLen * 0.92);
    const stripe = new THREE.Mesh(stripeGeom, trimMat);
    stripe.position.set(0, 0.33, -0.1);
    group.add(stripe);

    // Cockpit canopy
    const canopyGeom = new THREE.SphereGeometry(0.25, 14, 10);
    canopyGeom.scale(0.9, 0.72, isNeedle ? 2.6 : 2.1);
    const canopy = new THREE.Mesh(canopyGeom, canopyMat);
    canopy.position.set(0, 0.28, isNeedle ? -0.85 : -0.62);
    group.add(canopy);

    // Wing silhouettes by shape (in XZ plane, -Z is forward)
    // Note: rotateX(-PI/2) maps shape (x, y) -> (x, 0, -y) so +y is forward (-Z)
    let leftWingPts;
    if (jet.shape === 'delta') {
      leftWingPts = [
        [0.24, 0.75],
        [2.25, -1.05],
        [2.05, -1.35],
        [0.24, -1.2],
      ];
    } else if (jet.shape === 'forward') {
      leftWingPts = [
        [0.24, 0.15],
        [2.1, 1.05],
        [2.25, 0.55],
        [0.24, -0.85],
      ];
    } else if (jet.shape === 'needle') {
      leftWingPts = [
        [0.24, 1.15],
        [1.15, -0.35],
        [1.85, -1.3],
        [1.65, -1.55],
        [0.24, -1.35],
      ];
    } else if (jet.shape === 'twin') {
      leftWingPts = [
        [0.24, 0.55],
        [2.15, -0.55],
        [1.85, -1.2],
        [0.24, -1.05],
      ];
    } else if (jet.shape === 'apex') {
      leftWingPts = [
        [0.26, 0.9],
        [2.45, -0.5],
        [2.25, -1.2],
        [0.26, -1.15],
      ];
    } else if (jet.shape === 'swept') {
      leftWingPts = [
        [0.24, 0.35],
        [2.1, -0.7],
        [1.88, -1.12],
        [0.24, -0.68],
      ];
    } else {
      // classic
      leftWingPts = [
        [0.24, 0.45],
        [1.95, -0.35],
        [1.8, -0.85],
        [0.24, -0.65],
      ];
    }

    const rightWingGeom = makeWingGeometry(leftWingPts, 0.11);
    const rightWing = new THREE.Mesh(rightWingGeom, accentMat);
    group.add(rightWing);

    const mirrorPts = leftWingPts.map(([x, y]) => [-x, y]).reverse();
    const leftWingGeom = makeWingGeometry(mirrorPts, 0.11);
    const leftWing = new THREE.Mesh(leftWingGeom, accentMat);
    group.add(leftWing);

    // Wingtip glowing accents
    const tipZ = jet.shape === 'forward' ? -0.8 : jet.shape === 'delta' ? 1.15 : jet.shape === 'needle' ? 1.38 : 0.72;
    const tipX = jet.shape === 'apex' ? 2.38 : jet.shape === 'needle' ? 1.78 : jet.shape === 'delta' ? 2.18 : 1.96;
    const tipGeom = new THREE.BoxGeometry(0.12, 0.08, 0.42);
    [-1, 1].forEach((side) => {
      const tip = new THREE.Mesh(tipGeom, trimMat);
      tip.position.set(side * tipX, 0.02, tipZ);
      group.add(tip);
    });

    // Canards for Apex / Needle
    if (jet.shape === 'apex' || jet.shape === 'needle') {
      const cPts = [[0.2, 0.32], [0.85, -0.15], [0.75, -0.32], [0.2, -0.2]];
      const cR = new THREE.Mesh(makeWingGeometry(cPts, 0.06), trimMat);
      cR.position.z = -1.25;
      group.add(cR);
      const cL = new THREE.Mesh(makeWingGeometry(cPts.map(([x, y]) => [-x, y]).reverse(), 0.06), trimMat);
      cL.position.z = -1.25;
      group.add(cL);
    }

    // Horizontal tail stabilizers
    const stPts = [[0.18, 0.15], [0.95, -0.45], [0.82, -0.68], [0.18, -0.5]];
    const tailR = new THREE.Mesh(makeWingGeometry(stPts, 0.08), accentMat);
    tailR.position.z = bodyLen / 2 - 0.3;
    group.add(tailR);
    const tailL = new THREE.Mesh(makeWingGeometry(stPts.map(([x, y]) => [-x, y]).reverse(), 0.08), accentMat);
    tailL.position.z = bodyLen / 2 - 0.3;
    group.add(tailL);

    // Vertical tail fin(s)
    const finShape = new THREE.Shape();
    finShape.moveTo(0, 0);
    finShape.lineTo(0.85, 0);
    finShape.lineTo(0.32, 0.92);
    finShape.lineTo(-0.15, 0.92);
    finShape.closePath();
    const finGeom = new THREE.ExtrudeGeometry(finShape, {
      depth: 0.07,
      bevelEnabled: false,
    });
    finGeom.rotateY(-Math.PI / 2);
    finGeom.translate(0.035, 0, -0.3);

    if (jet.shape === 'twin' || jet.shape === 'apex') {
      [-1, 1].forEach((side) => {
        const fin = new THREE.Mesh(finGeom, accentMat);
        fin.position.set(side * 0.42, 0.16, bodyLen / 2 - 0.25);
        fin.rotation.z = side * -0.26;
        group.add(fin);
      });
    } else {
      const fin = new THREE.Mesh(finGeom, accentMat);
      fin.position.set(0, 0.24, bodyLen / 2 - 0.28);
      group.add(fin);
    }

    // Engine nozzle(s) + animated afterburner flames
    const flames = [];
    const nozzleOffsets = jet.shape === 'twin' || jet.shape === 'apex' ? [-0.28, 0.28] : [0];
    const nozzleZ = bodyLen / 2 + 0.06;

    nozzleOffsets.forEach((nx) => {
      const nozGeom = new THREE.CylinderGeometry(0.18, 0.24, 0.34, 12);
      nozGeom.rotateX(Math.PI / 2);
      const noz = new THREE.Mesh(nozGeom, engineMat);
      noz.position.set(nx, -0.02, nozzleZ);
      group.add(noz);

      const outerMat = new THREE.MeshBasicMaterial({
        color: hexInt(jet.flame),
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

      const outerCone = new THREE.ConeGeometry(0.2, 1.55, 10);
      outerCone.rotateX(Math.PI / 2);
      outerCone.translate(0, 0, 0.775);
      flameGroup.add(new THREE.Mesh(outerCone, outerMat));

      const innerCone = new THREE.ConeGeometry(0.1, 0.95, 8);
      innerCone.rotateX(Math.PI / 2);
      innerCone.translate(0, 0, 0.475);
      flameGroup.add(new THREE.Mesh(innerCone, innerMat));

      group.add(flameGroup);
      flames.push({ group: flameGroup, outerMat });
    });

    // Optional shield energy dome
    const shieldGeom = new THREE.SphereGeometry(2.6, 20, 14);
    shieldGeom.scale(1.06, 0.56, 1.12);
    const shieldMat = new THREE.MeshBasicMaterial({
      color: 0x4cd4e8,
      transparent: true,
      opacity: 0.18,
      wireframe: false,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const shieldMesh = new THREE.Mesh(shieldGeom, shieldMat);
    shieldMesh.visible = Boolean(opts.shielded);
    group.add(shieldMesh);

    const shieldRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.45, 0.04, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.55 })
    );
    shieldRing.rotation.x = Math.PI / 2;
    shieldMesh.add(shieldRing);

    return {
      group,
      flames,
      shieldMesh,
      update(time, boosting, shielded) {
        const flick = 0.86 + Math.sin(time * 52) * 0.14 + Math.random() * 0.12;
        const lenScale = (boosting ? 2.15 : 1.0) * flick;
        for (const f of flames) {
          f.group.scale.set(boosting ? 1.35 : 0.95, boosting ? 1.35 : 0.95, lenScale);
          f.outerMat.color.setHex(boosting ? 0xfbbf24 : hexInt(jet.flame));
        }
        shieldMesh.visible = Boolean(shielded);
        if (shielded) {
          shieldMesh.rotation.y = time * 1.4;
          shieldMat.opacity = 0.14 + Math.sin(time * 6) * 0.04;
        }
      },
    };
  }

  /**
   * Generate a smooth vertical gradient canvas texture for the 3D sky dome.
   */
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
   * Build 3D obstacle meshes matching the 6 obstacle types.
   */
  function createObstacleMesh(kind, cfg, mainHex, edgeHex) {
    const group = new THREE.Group();
    const mainMat = new THREE.MeshStandardMaterial({
      color: mainHex,
      roughness: 0.55,
      metalness: 0.35,
    });
    const edgeMat = new THREE.MeshStandardMaterial({
      color: edgeHex,
      emissive: edgeHex,
      emissiveIntensity: 0.85,
      roughness: 0.25,
      metalness: 0.2,
    });

    if (kind === 'pillar') {
      const { w, h } = cfg;
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), mainMat);
      group.add(body);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.34, 0.34, w + 0.34), edgeMat);
      cap.position.y = cfg.fromTop ? -h / 2 + 0.17 : h / 2 - 0.17;
      group.add(cap);

      // Vertical beacon strip facing the player
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.18, h * 0.92, 0.12), edgeMat);
      strip.position.z = w / 2 + 0.04;
      group.add(strip);
    } else if (kind === 'mine') {
      const r = cfg.r;
      const core = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), mainMat);
      group.add(core);

      const spikeGeom = new THREE.ConeGeometry(r * 0.22, r * 0.65, 6);
      const dirs = [
        [1, 0, 0], [-1, 0, 0],
        [0, 1, 0], [0, -1, 0],
        [0, 0, 1], [0, 0, -1],
      ];
      dirs.forEach(([dx, dy, dz]) => {
        const sp = new THREE.Mesh(spikeGeom, edgeMat);
        sp.position.set(dx * r * 1.15, dy * r * 1.15, dz * r * 1.15);
        if (dx !== 0) sp.rotation.z = dx > 0 ? -Math.PI / 2 : Math.PI / 2;
        else if (dz !== 0) sp.rotation.x = dz > 0 ? Math.PI / 2 : -Math.PI / 2;
        else if (dy < 0) sp.rotation.x = Math.PI;
        group.add(sp);
      });

      const eye = new THREE.Mesh(
        new THREE.SphereGeometry(r * 0.42, 10, 10),
        new THREE.MeshBasicMaterial({ color: 0xf87171 })
      );
      eye.position.z = r * 0.72;
      group.add(eye);
    } else if (kind === 'laser') {
      // Twin vertical emitter pylons on either side with horizontal glowing beam bars
      // leaving a generous gap centered at cfg.gapCenter (horizontal or vertical)
      const beamMat = new THREE.MeshBasicMaterial({ color: 0xf87171 });
      const coreMat = new THREE.MeshBasicMaterial({ color: 0xfecaca });
      const span = 27;

      if (cfg.orientation === 'vertical') {
        // Two walls left & right leaving vertical corridor centered at gapCenter X
        const leftEnd = cfg.gapCenter - cfg.gapSize / 2;
        const rightStart = cfg.gapCenter + cfg.gapSize / 2;
        const lW = Math.max(0.5, leftEnd - -span / 2);
        const rW = Math.max(0.5, span / 2 - rightStart);

        const wallL = new THREE.Mesh(new THREE.BoxGeometry(lW, 13.5, 0.7), new THREE.MeshBasicMaterial({
          color: 0xef4444, transparent: true, opacity: 0.34,
        }));
        wallL.position.set(-span / 2 + lW / 2, 7.0, 0);
        group.add(wallL);

        const wallR = new THREE.Mesh(new THREE.BoxGeometry(rW, 13.5, 0.7), new THREE.MeshBasicMaterial({
          color: 0xef4444, transparent: true, opacity: 0.34,
        }));
        wallR.position.set(rightStart + rW / 2, 7.0, 0);
        group.add(wallR);

        // Bright emitter posts framing the safe corridor
        [leftEnd, rightStart].forEach((px) => {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.45, 13.8, 0.9), beamMat);
          post.position.set(px, 7.0, 0);
          group.add(post);
        });
      } else {
        // Horizontal laser barrier blocking bottom or top leaving open altitude band
        const lowerTop = cfg.gapCenter - cfg.gapSize / 2;
        const upperBot = cfg.gapCenter + cfg.gapSize / 2;

        if (lowerTop > 0.6) {
          const bH = lowerTop;
          const beam = new THREE.Mesh(new THREE.BoxGeometry(span, 0.45, 0.45), beamMat);
          beam.position.set(0, lowerTop, 0);
          group.add(beam);
          const field = new THREE.Mesh(new THREE.BoxGeometry(span, bH, 0.25), new THREE.MeshBasicMaterial({
            color: 0xef4444, transparent: true, opacity: 0.32,
          }));
          field.position.set(0, bH / 2, 0);
          group.add(field);
          const core = new THREE.Mesh(new THREE.BoxGeometry(span, 0.16, 0.5), coreMat);
          core.position.set(0, lowerTop, 0);
          group.add(core);
        }
        if (upperBot < 13.4) {
          const uH = 14 - upperBot;
          const beam = new THREE.Mesh(new THREE.BoxGeometry(span, 0.45, 0.45), beamMat);
          beam.position.set(0, upperBot, 0);
          group.add(beam);
          const field = new THREE.Mesh(new THREE.BoxGeometry(span, uH, 0.25), new THREE.MeshBasicMaterial({
            color: 0xef4444, transparent: true, opacity: 0.32,
          }));
          field.position.set(0, upperBot + uH / 2, 0);
          group.add(field);
          const core = new THREE.Mesh(new THREE.BoxGeometry(span, 0.16, 0.5), coreMat);
          core.position.set(0, upperBot, 0);
          group.add(core);
        }
      }

      // Side pylon frames
      [-span / 2, span / 2].forEach((sx) => {
        const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.9, 15, 0.9), mainMat);
        pylon.position.set(sx, 7, 0);
        group.add(pylon);
      });
    } else if (kind === 'missile') {
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.36, 2.5, 10).rotateX(Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.6, roughness: 0.25 })
      );
      group.add(body);
      const warhead = new THREE.Mesh(
        new THREE.ConeGeometry(0.34, 0.85, 10).rotateX(Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 0.45 })
      );
      warhead.position.z = 1.65;
      group.add(warhead);
      const exhaust = new THREE.Mesh(
        new THREE.ConeGeometry(0.28, 1.5, 8).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: 0xff6b35, transparent: true, opacity: 0.85 })
      );
      exhaust.position.z = -1.95;
      group.add(exhaust);
    } else if (kind === 'storm') {
      const cloudMat = new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.95,
        metalness: 0.05,
      });
      const puffs = [
        [0, 0.3, 0, 1.65],
        [-1.35, -0.1, 0.15, 1.25],
        [1.35, -0.05, -0.1, 1.3],
        [-0.55, 0.7, -0.25, 1.15],
        [0.65, 0.62, 0.2, 1.1],
      ];
      puffs.forEach(([px, py, pz, pr]) => {
        const m = new THREE.Mesh(new THREE.DodecahedronGeometry(pr, 0), cloudMat);
        m.position.set(px, py, pz);
        group.add(m);
      });
      // Lightning bolt accent
      const boltMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
      const bolt = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.6, 0.18), boltMat);
      bolt.position.set(0, -1.65, 0.4);
      bolt.rotation.z = 0.22;
      group.add(bolt);
      group.userData.bolt = bolt;
    } else if (kind === 'meteor') {
      const r = cfg.r;
      const rock = new THREE.Mesh(
        new THREE.DodecahedronGeometry(r, 0),
        new THREE.MeshStandardMaterial({
          color: 0x334155,
          emissive: 0x9a3412,
          emissiveIntensity: 0.45,
          roughness: 0.85,
        })
      );
      group.add(rock);
      const glow = new THREE.Mesh(
        new THREE.ConeGeometry(r * 0.92, r * 3.8, 10).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({
          color: 0xfb923c,
          transparent: true,
          opacity: 0.45,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      glow.position.z = -r * 2.1;
      group.add(glow);
      group.userData.rock = rock;
    }

    return group;
  }

  /**
   * Build 3D collectible meshes.
   */
  function createCollectibleMesh(kind) {
    const group = new THREE.Group();
    if (kind === 'coin') {
      const m = new THREE.Mesh(
        new THREE.CylinderGeometry(0.68, 0.68, 0.18, 16).rotateX(Math.PI / 2),
        new THREE.MeshStandardMaterial({
          color: 0xf6c453,
          emissive: 0xd97706,
          emissiveIntensity: 0.42,
          metalness: 0.72,
          roughness: 0.22,
        })
      );
      group.add(m);
    } else if (kind === 'xp') {
      const m = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.75, 0),
        new THREE.MeshStandardMaterial({
          color: 0x4cd4e8,
          emissive: 0x0ea5e9,
          emissiveIntensity: 0.7,
          metalness: 0.3,
          roughness: 0.18,
        })
      );
      group.add(m);
    } else if (kind === 'shield') {
      const outer = new THREE.Mesh(
        new THREE.TorusGeometry(0.72, 0.11, 10, 20),
        new THREE.MeshBasicMaterial({ color: 0x4cd4e8 })
      );
      const inner = new THREE.Mesh(
        new THREE.SphereGeometry(0.45, 12, 10),
        new THREE.MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.75 })
      );
      group.add(outer, inner);
    } else if (kind === 'magnet') {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.72, 0.14, 10, 20),
        new THREE.MeshBasicMaterial({ color: 0x34d399 })
      );
      const core = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.36, 0),
        new THREE.MeshBasicMaterial({ color: 0xa7f3d0 })
      );
      group.add(ring, core);
    }
    return group;
  }

  /**
   * Build the huge glowing 3D checkpoint portal gate spanning the sky corridor.
   */
  function createCheckpointPortal() {
    const group = new THREE.Group();
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xfde68a });
    const glowMat = new THREE.MeshBasicMaterial({
      color: 0xf6c453,
      transparent: true,
      opacity: 0.35,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const ring = new THREE.Mesh(new THREE.TorusGeometry(11.5, 0.38, 12, 48), ringMat);
    ring.position.y = 7.2;
    group.add(ring);

    const halo = new THREE.Mesh(new THREE.TorusGeometry(12.2, 1.15, 10, 48), glowMat);
    halo.position.y = 7.2;
    group.add(halo);

    [-11.8, 11.8].forEach((px) => {
      const pylon = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 20, 0.95),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, emissive: 0xf6c453, emissiveIntensity: 0.35 })
      );
      pylon.position.set(px, 8.5, 0);
      group.add(pylon);
    });

    group.userData.ring = ring;
    return group;
  }

  window.JET_3D = {
    createJetMesh,
    updateSkyCanvas,
    createObstacleMesh,
    createCollectibleMesh,
    createCheckpointPortal,
  };
})();
