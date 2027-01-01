/**
 * UI controller connecting JetGame, SaveManager, Hangar previews,
 * endless upgrades, missions, checkpoint reward cards, and overlays.
 */
(function () {
  const {
    JETS,
    UPGRADES,
    SaveManager,
    getRankTitle,
    xpForLevel,
    getUpgradeCost,
    drawJet,
  } = window.JET_DATA;

  const save = new SaveManager();
  window.soundEngine.setEnabled(save.data.soundEnabled);

  const $ = (id) => document.getElementById(id);

  const els = {
    canvas: $('gameCanvas'),
    hud: $('hud'),
    flightBar: $('flightBar'),
    hudDistance: $('hudDistance'),
    hudScore: $('hudScore'),
    hudComboPill: $('hudComboPill'),
    hudCombo: $('hudCombo'),
    hudBiomeName: $('hudBiomeName'),
    hudNextCp: $('hudNextCp'),
    hudCpFill: $('hudCpFill'),
    hudHearts: $('hudHearts'),
    hudCredits: $('hudCredits'),
    hudLevel: $('hudLevel'),
    hudBoostFill: $('hudBoostFill'),
    activeBuffs: $('activeBuffs'),
    btnBoostTouch: $('btnBoostTouch'),
    btnCalibrateHud: $('btnCalibrateHud'),
    tiltIndicator: $('tiltIndicator'),
    tiltDot: $('tiltDot'),
    btnSoundHud: $('btnSoundHud'),
    btnSoundMenu: $('btnSoundMenu'),
    btnPause: $('btnPause'),
    toastStack: $('toastStack'),

    btnModeTouchMenu: $('btnModeTouchMenu'),
    btnModeTiltMenu: $('btnModeTiltMenu'),
    sensSliderMenu: $('sensSliderMenu'),
    sensValMenu: $('sensValMenu'),
    btnModeTouchPause: $('btnModeTouchPause'),
    btnModeTiltPause: $('btnModeTiltPause'),
    sensSliderPause: $('sensSliderPause'),
    sensValPause: $('sensValPause'),
    btnCalibratePause: $('btnCalibratePause'),

    titleOverlay: $('titleOverlay'),
    menuLevel: $('menuLevel'),
    menuRank: $('menuRank'),
    menuXpText: $('menuXpText'),
    menuXpFill: $('menuXpFill'),
    menuCredits: $('menuCredits'),
    menuBestDist: $('menuBestDist'),
    menuBestScore: $('menuBestScore'),
    menuTotalCp: $('menuTotalCp'),
    menuMissionSummary: $('menuMissionSummary'),
    btnPlay: $('btnPlay'),
    btnHangar: $('btnHangar'),
    btnMissionsOpen: $('btnMissionsOpen'),

    checkpointOverlay: $('checkpointOverlay'),
    cpNumberLabel: $('cpNumberLabel'),
    cpTitle: $('cpTitle'),
    cpBonusSummary: $('cpBonusSummary'),
    cpRewardGrid: $('cpRewardGrid'),

    hangarOverlay: $('hangarOverlay'),
    hangarCredits: $('hangarCredits'),
    btnHangarClose: $('btnHangarClose'),
    jetGrid: $('jetGrid'),
    upgradeGrid: $('upgradeGrid'),
    missionList: $('missionList'),

    pauseOverlay: $('pauseOverlay'),
    pauseDist: $('pauseDist'),
    pauseScore: $('pauseScore'),
    pauseBiome: $('pauseBiome'),
    btnResume: $('btnResume'),
    btnRestartPause: $('btnRestartPause'),
    btnQuitMenu: $('btnQuitMenu'),

    gameOverOverlay: $('gameOverOverlay'),
    goBadge: $('goBadge'),
    goDist: $('goDist'),
    goScore: $('goScore'),
    goCheckpoints: $('goCheckpoints'),
    goNearMiss: $('goNearMiss'),
    goCredits: $('goCredits'),
    goXp: $('goXp'),
    goRank: $('goRank'),
    goXpProgress: $('goXpProgress'),
    goXpFill: $('goXpFill'),
    btnRetry: $('btnRetry'),
    btnGoHangar: $('btnGoHangar'),
    btnGoMenu: $('btnGoMenu'),
  };

  function showToast(text, tone = '') {
    const el = document.createElement('div');
    el.className = `toast ${tone}`.trim();
    el.textContent = text;
    els.toastStack.appendChild(el);
    setTimeout(() => el.remove(), 2750);
  }

  function syncMuteIcons() {
    const muted = !save.data.soundEnabled;
    els.btnSoundHud.classList.toggle('muted-audio', muted);
    els.btnSoundMenu.classList.toggle('muted-audio', muted);
  }

  function toggleMute() {
    save.data.soundEnabled = !save.data.soundEnabled;
    window.soundEngine.setEnabled(save.data.soundEnabled);
    save.save();
    syncMuteIcons();
    showToast(save.data.soundEnabled ? 'Sound On' : 'Sound Off');
  }

  function formatNum(n) {
    return Math.round(n).toLocaleString();
  }

  function refreshMenu() {
    const d = save.data;
    const needed = xpForLevel(d.level);
    els.menuLevel.textContent = d.level;
    els.menuRank.textContent = getRankTitle(d.level);
    els.menuXpText.textContent = `${formatNum(d.xp)} / ${formatNum(needed)} XP`;
    els.menuXpFill.style.width = `${Math.min(100, (d.xp / needed) * 100)}%`;
    els.menuCredits.textContent = formatNum(d.credits);
    els.menuBestDist.textContent = `${formatNum(d.bestDistance)} m`;
    els.menuBestScore.textContent = formatNum(d.bestScore);
    els.menuTotalCp.textContent = formatNum(d.totalCheckpoints);

    const closest = d.missions.reduce((best, m) =>
      m.progress / m.target > best.progress / best.target ? m : best
    );
    els.menuMissionSummary.textContent = `${closest.label} (${Math.floor(closest.progress)}/${closest.target})`;
    syncMuteIcons();
  }

  const lastHud = {};
  function setText(key, el, val) {
    if (lastHud[key] !== val) {
      lastHud[key] = val;
      el.textContent = val;
    }
  }

  function updateHud(snap) {
    setText('dist', els.hudDistance, `${formatNum(snap.distance)} m`);
    setText('score', els.hudScore, formatNum(snap.score));
    setText('biome', els.hudBiomeName, snap.biomeName);
    setText('nextCp', els.hudNextCp, `CP ${snap.nextCpNum} · ${formatNum(snap.nextCpDist)}m`);
    setText('credits', els.hudCredits, formatNum(snap.credits));
    setText('level', els.hudLevel, String(snap.level));

    const cpPct = `${(snap.cpProgress * 100).toFixed(1)}%`;
    if (lastHud.cpPct !== cpPct) {
      lastHud.cpPct = cpPct;
      els.hudCpFill.style.width = cpPct;
    }
    const boostPct = `${snap.boost.toFixed(0)}%`;
    if (lastHud.boostPct !== boostPct) {
      lastHud.boostPct = boostPct;
      els.hudBoostFill.style.width = boostPct;
    }

    const showCombo = snap.combo > 1 || snap.multiplier > 1;
    if (lastHud.showCombo !== showCombo) {
      lastHud.showCombo = showCombo;
      els.hudComboPill.classList.toggle('hidden', !showCombo);
    }
    if (showCombo) {
      const total = (snap.multiplier * (snap.combo > 1 ? 1 + Math.min(1.5, snap.combo * 0.08) : 1)).toFixed(1);
      setText('combo', els.hudCombo, `x${total}`);
    }

    const pipKey = `${snap.maxHull}_${snap.hull}_${snap.shields}`;
    if (lastHud.pipKey !== pipKey) {
      lastHud.pipKey = pipKey;
      let pips = '';
      for (let i = 0; i < snap.maxHull; i++) {
        pips += `<span class="pip ${i < snap.hull ? 'hull' : ''}"></span>`;
      }
      for (let s = 0; s < snap.shields; s++) {
        pips += '<span class="pip shield"></span>';
      }
      els.hudHearts.innerHTML = pips;
    }

    const magSec = Math.ceil(snap.magnetTimer);
    const buffKey = `${snap.boostActive ? 1 : 0}_${magSec}`;
    if (lastHud.buffKey !== buffKey) {
      lastHud.buffKey = buffKey;
      let buffs = '';
      if (snap.boostActive) buffs += '<span class="buff-tag" style="color:#fbbf24">BOOST</span>';
      if (magSec > 0) buffs += `<span class="buff-tag" style="color:#34d399">MAG ${magSec}s</span>`;
      els.activeBuffs.innerHTML = buffs;
    }

    const isTilt = snap.controlMode === 'tilt';
    if (lastHud.isTilt !== isTilt) {
      lastHud.isTilt = isTilt;
      els.tiltIndicator.classList.toggle('hidden', !isTilt);
      els.btnCalibrateHud.classList.toggle('hidden', !isTilt);
    }
    if (isTilt) {
      const tx = ((snap.tiltX || 0) * 12).toFixed(1);
      const ty = (-(snap.tiltY || 0) * 12).toFixed(1);
      const tKey = `${tx}_${ty}`;
      if (lastHud.tiltPos !== tKey) {
        lastHud.tiltPos = tKey;
        els.tiltDot.style.transform = `translate(${tx}px, ${ty}px)`;
      }
    }
  }

  const game = new window.JetGame(els.canvas, save, {
    onStateChange(state) {
      els.titleOverlay.classList.toggle('hidden', state !== 'menu');
      els.hud.classList.toggle('hidden', state === 'menu');
      els.flightBar.classList.toggle('hidden', state !== 'playing');
      els.pauseOverlay.classList.toggle('hidden', state !== 'paused');
      els.checkpointOverlay.classList.toggle('hidden', state !== 'checkpoint');
      els.gameOverOverlay.classList.toggle('hidden', state !== 'gameover');

      if (state === 'menu') {
        refreshMenu();
      } else if (state === 'paused') {
        const snap = game.getHudSnapshot();
        els.pauseDist.textContent = `${formatNum(snap.distance)} m`;
        els.pauseScore.textContent = formatNum(snap.score);
        els.pauseBiome.textContent = game.getCurrentBiomeName();
      }
    },
    onHudUpdate: updateHud,
    onToast: showToast,
    onToggleMute: toggleMute,
    onCheckpoint({ number, biomeName, bonusScore, rewards }) {
      els.hud.classList.remove('hidden');
      els.flightBar.classList.add('hidden');
      els.checkpointOverlay.classList.remove('hidden');
      els.cpNumberLabel.textContent = `CHECKPOINT ${number} REACHED`;
      els.cpTitle.textContent = `Entering ${biomeName}`;
      els.cpBonusSummary.textContent = `+${formatNum(bonusScore)} bonus score awarded. Choose one endless reward:`;

      els.cpRewardGrid.innerHTML = '';
      rewards.forEach((r, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'reward-card';
        btn.innerHTML = `
          <span class="reward-key">${idx + 1}</span>
          <span class="reward-tag ${r.tagClass}">${r.tag}</span>
          <span class="reward-name">${r.name}</span>
          <span class="reward-desc">${r.desc}</span>
          <span class="reward-amount">${r.amountText}</span>
        `;
        btn.addEventListener('click', () => game.pickReward(idx));
        els.cpRewardGrid.appendChild(btn);
      });
    },
    onGameOver(summary) {
      els.flightBar.classList.add('hidden');
      els.gameOverOverlay.classList.remove('hidden');
      els.goBadge.textContent = summary.isNewBest ? 'NEW PERSONAL BEST' : 'FLIGHT ENDED';
      els.goDist.textContent = `${formatNum(summary.distance)} m`;
      els.goScore.textContent = formatNum(summary.score);
      els.goCheckpoints.textContent = formatNum(summary.checkpoints);
      els.goNearMiss.textContent = formatNum(summary.nearMisses);
      els.goCredits.textContent = `+${formatNum(summary.creditsEarned)}`;
      els.goXp.textContent = `+${formatNum(summary.xpEarned)} XP`;

      const d = save.data;
      const needed = xpForLevel(d.level);
      els.goRank.textContent = `LV ${d.level} · ${getRankTitle(d.level)}`;
      els.goXpProgress.textContent = `${formatNum(d.xp)} / ${formatNum(needed)} XP`;
      els.goXpFill.style.width = `${Math.min(100, (d.xp / needed) * 100)}%`;
      refreshMenu();
    },
  });

  // ==================== Hangar & Previews ====================

  let previewRaf = null;
  const previewCanvases = [];
  let previewRenderer = null;
  let previewScene = null;
  let previewCamera = null;
  const previewMeshes = new Map();

  function ensurePreviewRenderer() {
    if (previewRenderer) return;
    const w = 280;
    const h = 112;
    try {
      previewRenderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, stencil: false });
    } catch {
      return;
    }
    previewRenderer.domElement.addEventListener('webglcontextlost', (e) => e.preventDefault());
    previewRenderer.setSize(w, h, false);
    previewRenderer.setPixelRatio(1);
    previewRenderer.outputColorSpace = THREE.SRGBColorSpace;

    previewScene = new THREE.Scene();
    previewScene.add(new THREE.HemisphereLight(0xe0f2fe, 0x0f172a, 1.3));
    const key = new THREE.DirectionalLight(0xfff7ed, 1.6);
    key.position.set(8, 12, 10);
    previewScene.add(key);
    const rim = new THREE.DirectionalLight(0x38bdf8, 0.9);
    rim.position.set(-8, 4, -8);
    previewScene.add(rim);

    previewCamera = new THREE.PerspectiveCamera(42, w / h, 0.1, 40);
    previewCamera.position.set(0, 2.35, 6.2);
    previewCamera.lookAt(0, 0, 0);
  }

  function openHangar(initialTab = 'jets') {
    window.soundEngine.click();
    els.hangarOverlay.classList.remove('hidden');
    switchTab(initialTab);
    renderHangar();
    startPreviewLoop();
  }

  function closeHangar() {
    window.soundEngine.click();
    els.hangarOverlay.classList.add('hidden');
    if (previewRaf) {
      cancelAnimationFrame(previewRaf);
      previewRaf = null;
    }
    game.refreshJetModel?.();
    refreshMenu();
  }

  function switchTab(tab) {
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      const active = btn.dataset.tab === tab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    $('tabJets').classList.toggle('active', tab === 'jets');
    $('tabUpgrades').classList.toggle('active', tab === 'upgrades');
    $('tabMissions').classList.toggle('active', tab === 'missions');
  }

  function renderHangar() {
    els.hangarCredits.textContent = formatNum(save.data.credits);
    renderJetGrid();
    renderUpgradeGrid();
    renderMissionList();
  }

  function renderJetGrid() {
    previewCanvases.length = 0;
    els.jetGrid.innerHTML = '';

    JETS.forEach((jet) => {
      const unlocked = save.data.unlockedJets.includes(jet.id);
      const equipped = save.data.equippedJet === jet.id;
      const meetsLevel = save.data.level >= jet.unlockLevel;
      const canBuy = !unlocked && save.data.credits >= jet.cost && meetsLevel;

      const card = document.createElement('div');
      card.className = `jet-card ${equipped ? 'equipped' : ''}`;

      const canvas = document.createElement('canvas');
      canvas.className = 'jet-preview';
      canvas.width = 280;
      canvas.height = 112;
      previewCanvases.push({ canvas, jet });

      let btnClass = 'buy';
      let btnLabel = `Unlock · ${formatNum(jet.cost)} cr`;
      let disabled = false;

      if (equipped) {
        btnClass = 'equipped';
        btnLabel = 'Equipped';
        disabled = true;
      } else if (unlocked) {
        btnClass = 'equip';
        btnLabel = 'Equip Jet';
      } else if (!meetsLevel) {
        btnClass = 'equip';
        btnLabel = `Requires LV ${jet.unlockLevel} · ${formatNum(jet.cost)} cr`;
        disabled = true;
      } else if (!canBuy) {
        disabled = true;
      }

      const body = document.createElement('div');
      body.innerHTML = `
        <div class="jet-title-row">
          <span class="jet-name">${jet.name}</span>
          <span class="jet-tier">${jet.tier}</span>
        </div>
        <div class="jet-perk">${jet.perkText}</div>
        <div class="jet-stats" style="margin-top:8px">
          <div>SPEED<div class="jet-stat-bar"><span style="width:${jet.speed}%"></span></div></div>
          <div>AGILITY<div class="jet-stat-bar"><span style="width:${jet.handling}%"></span></div></div>
          <div>BONUS<div class="jet-stat-bar"><span style="width:${jet.bonusStat}%"></span></div></div>
        </div>
      `;

      const actionBtn = document.createElement('button');
      actionBtn.type = 'button';
      actionBtn.className = `jet-action-btn ${btnClass}`;
      actionBtn.textContent = btnLabel;
      actionBtn.disabled = disabled;
      actionBtn.addEventListener('click', () => {
        if (unlocked) {
          save.data.equippedJet = jet.id;
          save.save();
          game.refreshJetModel?.();
          window.soundEngine.click();
          showToast(`${jet.name} equipped`, 'cyan');
        } else if (canBuy) {
          save.data.credits -= jet.cost;
          save.data.unlockedJets.push(jet.id);
          save.data.equippedJet = jet.id;
          save.save();
          game.refreshJetModel?.();
          window.soundEngine.unlockJet();
          showToast(`Unlocked ${jet.name}!`, 'gold');
        }
        renderHangar();
        refreshMenu();
      });

      card.appendChild(canvas);
      card.appendChild(body);
      card.appendChild(actionBtn);
      els.jetGrid.appendChild(card);
    });
  }

  let lastPreviewDraw = 0;

  function startPreviewLoop() {
    if (previewRaf) cancelAnimationFrame(previewRaf);
    ensurePreviewRenderer();

    for (const item of previewCanvases) {
      if (!item.ctx) item.ctx = item.canvas.getContext('2d');
      if (!previewMeshes.has(item.jet.id)) {
        const obj = window.JET_3D.createJetMesh(item.jet, { shielded: item.jet.perks.startShield > 0 });
        obj.group.visible = false;
        previewScene.add(obj.group);
        previewMeshes.set(item.jet.id, obj);
      }
    }

    const modalEl = els.hangarOverlay.querySelector('.modal-card');
    const draw = (now) => {
      if (els.hangarOverlay.classList.contains('hidden')) return;
      previewRaf = requestAnimationFrame(draw);
      if (document.hidden || !previewRenderer || previewRenderer.getContext().isContextLost()) return;
      if (now - lastPreviewDraw < 33) return;
      if (!$('tabJets').classList.contains('active')) return;
      lastPreviewDraw = now;

      const t = now / 1000;
      const mRect = modalEl ? modalEl.getBoundingClientRect() : null;
      for (let i = 0; i < previewCanvases.length; i++) {
        const item = previewCanvases[i];
        if (mRect) {
          const r = item.canvas.getBoundingClientRect();
          if (r.bottom < mRect.top - 40 || r.top > mRect.bottom + 40) continue;
        }
        const obj = previewMeshes.get(item.jet.id);
        if (!obj || !item.ctx) continue;
        obj.group.visible = true;
        obj.group.position.set(0, Math.sin(t * 2 + i) * 0.14, 0);
        obj.group.rotation.order = 'YXZ';
        obj.group.rotation.set(0.14, t * 0.72 + i * 0.9, Math.sin(t * 1.3 + i) * 0.08);
        obj.update(t, false, item.jet.perks.startShield > 0);
        previewRenderer.clear();
        previewRenderer.render(previewScene, previewCamera);
        obj.group.visible = false;

        item.ctx.clearRect(0, 0, item.canvas.width, item.canvas.height);
        item.ctx.drawImage(previewRenderer.domElement, 0, 0, item.canvas.width, item.canvas.height);
      }
    };
    previewRaf = requestAnimationFrame(draw);
  }

  function renderUpgradeGrid() {
    els.upgradeGrid.innerHTML = '';
    UPGRADES.forEach((u) => {
      const lvl = save.data.upgrades[u.id] || 0;
      const cost = getUpgradeCost(u, lvl);
      const canAfford = save.data.credits >= cost;

      const card = document.createElement('div');
      card.className = 'upgrade-card';
      card.innerHTML = `
        <div class="upgrade-head">
          <span class="upgrade-name">${u.name}</span>
          <span class="upgrade-lvl">LV ${lvl}</span>
        </div>
        <div class="upgrade-desc">${u.desc}</div>
        <div class="upgrade-bonus">Current: ${u.bonusText(lvl)}</div>
      `;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'jet-action-btn buy';
      btn.textContent = `Upgrade · ${formatNum(cost)} cr`;
      btn.disabled = !canAfford;
      btn.addEventListener('click', () => {
        if (save.data.credits < cost) return;
        save.data.credits -= cost;
        save.data.upgrades[u.id] = lvl + 1;
        save.save();
        window.soundEngine.powerup();
        showToast(`${u.name} → LV ${lvl + 1}`, 'emerald');
        renderHangar();
        refreshMenu();
      });
      card.appendChild(btn);
      els.upgradeGrid.appendChild(card);
    });
  }

  function renderMissionList() {
    els.missionList.innerHTML = '';
    save.data.missions.forEach((m) => {
      const pct = Math.min(100, (m.progress / m.target) * 100);
      const card = document.createElement('div');
      card.className = 'mission-card';
      card.innerHTML = `
        <div class="mission-body">
          <div class="mission-title">${m.label}</div>
          <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
          <div class="mission-meta">
            <span class="mono">Tier ${m.tier}</span>
            <span class="mono">${Math.floor(m.progress)} / ${m.target}</span>
          </div>
        </div>
        <div class="mission-reward">
          <div>+${m.credits} cr</div>
          <div style="color:#4cd4e8">+${m.xp} XP</div>
        </div>
      `;
      els.missionList.appendChild(card);
    });
  }

  function syncControlUI() {
    const mode = save.data.controlMode === 'tilt' ? 'tilt' : 'touch';
    const sens = Number(save.data.controlSensitivity || 1.0).toFixed(1);
    els.btnModeTouchMenu.classList.toggle('active', mode === 'touch');
    els.btnModeTiltMenu.classList.toggle('active', mode === 'tilt');
    els.btnModeTouchPause.classList.toggle('active', mode === 'touch');
    els.btnModeTiltPause.classList.toggle('active', mode === 'tilt');
    els.btnCalibratePause.classList.toggle('hidden', mode !== 'tilt');
    els.btnCalibrateHud.classList.toggle('hidden', mode !== 'tilt');
    els.tiltIndicator.classList.toggle('hidden', mode !== 'tilt');

    els.sensSliderMenu.value = sens;
    els.sensSliderPause.value = sens;
    els.sensValMenu.textContent = `${sens}x`;
    els.sensValPause.textContent = `${sens}x`;
  }

  function applyModeSelection(mode) {
    window.soundEngine.click();
    game.setControlMode(mode);
    syncControlUI();
    showToast(mode === 'tilt' ? 'Tilt / Accelerometer Mode' : 'Finger Drag Mode', 'cyan');
  }

  function applySensitivity(val) {
    const clamped = Math.min(1.8, Math.max(0.5, Number(val) || 1.0));
    save.data.controlSensitivity = clamped;
    save.save();
    syncControlUI();
  }

  // ==================== Button bindings ====================

  els.btnPlay.addEventListener('click', () => game.startRun());
  els.btnHangar.addEventListener('click', () => openHangar('jets'));
  els.btnMissionsOpen.addEventListener('click', () => openHangar('missions'));
  els.btnHangarClose.addEventListener('click', closeHangar);
  els.btnSoundHud.addEventListener('click', toggleMute);
  els.btnSoundMenu.addEventListener('click', toggleMute);
  els.btnPause.addEventListener('click', () => game.togglePause());

  // Zero-delay multi-touch BOOST thumb trigger
  els.btnBoostTouch.addEventListener('touchstart', (e) => {
    e.preventDefault();
    e.stopPropagation();
    game.triggerBoost();
  }, { passive: false });
  els.btnBoostTouch.addEventListener('click', (e) => {
    e.stopPropagation();
    game.triggerBoost();
  });

  els.btnCalibrateHud.addEventListener('click', () => game.calibrateTilt(true));
  els.btnCalibratePause.addEventListener('click', () => game.calibrateTilt(true));

  els.btnModeTouchMenu.addEventListener('click', () => applyModeSelection('touch'));
  els.btnModeTiltMenu.addEventListener('click', () => applyModeSelection('tilt'));
  els.btnModeTouchPause.addEventListener('click', () => applyModeSelection('touch'));
  els.btnModeTiltPause.addEventListener('click', () => applyModeSelection('tilt'));

  els.sensSliderMenu.addEventListener('input', (e) => applySensitivity(e.target.value));
  els.sensSliderPause.addEventListener('input', (e) => applySensitivity(e.target.value));

  els.btnResume.addEventListener('click', () => game.togglePause());
  els.btnRestartPause.addEventListener('click', () => game.startRun());
  els.btnQuitMenu.addEventListener('click', () => game.returnToMenu());
  els.btnRetry.addEventListener('click', () => game.startRun());
  els.btnGoHangar.addEventListener('click', () => {
    game.returnToMenu();
    openHangar('jets');
  });
  els.btnGoMenu.addEventListener('click', () => game.returnToMenu());

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      window.soundEngine.click();
      switchTab(btn.dataset.tab);
    });
  });

  // ==================== Android In-App OTA Bridge ====================

  const btnOtaCheck = $('btnOtaCheck');
  const otaVersionLabel = $('otaVersionLabel');
  const otaBanner = $('otaBanner');
  const otaBannerText = $('otaBannerText');

  function initOtaBridge() {
    if (!window.JetOTA || typeof window.JetOTA.getVersion !== 'function') return;
    btnOtaCheck.classList.remove('hidden');
    try {
      otaVersionLabel.textContent = `v${window.JetOTA.getVersion()}`;
      const pending = window.JetOTA.getPendingVersion?.();
      if (pending) {
        otaBannerText.textContent = `Update v${pending} ready — Tap to apply`;
        otaBanner.classList.remove('hidden');
      }
    } catch {
      otaVersionLabel.textContent = 'v1.1';
    }

    btnOtaCheck.addEventListener('click', () => {
      window.soundEngine.click();
      showToast('Checking for updates…', 'cyan');
      try {
        window.JetOTA.checkForUpdate();
      } catch {
        showToast('Unable to check updates', 'gold');
      }
    });

    otaBanner.addEventListener('click', () => {
      window.soundEngine.powerup();
      try {
        window.JetOTA.applyUpdate();
      } catch {
        window.location.reload();
      }
    });
  }

  window.onJetOtaEvent = (event) => {
    if (!event || !event.status) return;
    if (event.status === 'updated') {
      otaBannerText.textContent = `Update v${event.version} ready — Tap to apply`;
      otaBanner.classList.remove('hidden');
      showToast(`OTA Update v${event.version} downloaded!`, 'emerald');
    } else if (event.manual) {
      if (event.status === 'up_to_date') {
        showToast(event.message || 'Up to date!', 'emerald');
      } else if (event.status === 'busy') {
        showToast('Already checking for updates…', 'cyan');
      } else {
        showToast(event.message || 'Offline — try again later', 'gold');
      }
    }
  };

  // Initial menu paint
  initOtaBridge();
  syncControlUI();
  refreshMenu();
})();
