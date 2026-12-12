(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const Engine = window.TB4Run;
  const hashes = JSON.parse($('manifest').textContent);
  const keys = ['slPayload', 'slNotch', 'slRegenK', 'slMu', 'slTrim', 'slGrade', 'slTraction'];
  const num = id => Number($(id).value);
  const names = {
    dual: 'v4 dual', '8a': 'v4 8a', '8b': 'v4 8b', G3_RegenDist: 'Gen 3.1', G2_Audit: 'Gen 2',
    G3_P3_Dist: 'Saddle', G3_P5_Pneu: 'Pneumatic', G3_P2_Float: 'Floating', G3_P1_Rear: 'Rigid',
  };
  let activeScId, playback, custom, lastTs;
  let playing = false, compare = true;
  /* VIEWER */

  function syncDefaults() {
    const sc = scById[activeScId];
    const defaults = Engine.parameters($('selArch').value, sc);
    $('slPayload').value = defaults.payload_mass;
    $('slNotch').value = defaults.cam_notch;
    $('slRegenK').value = defaults.regen_k;
    $('slMu').value = defaults.capstan_mu_s;
    $('slTrim').value = Math.round((sc.extra?.dist_pod_trim_x || 0) * 1000);
    $('slGrade').value = sc.terrain.gradeDeg || 0;
    $('slGrade').disabled = sc.terrain.type === 'obstacles';
    $('slTraction').value = sc.terrain.mu;
    $('slSpeed').value = 1;
  }

  function reset() {
    const sc = scById[activeScId];
    const primaryId = $('selArch').value;
    const defaults = Engine.parameters(primaryId, sc);
    const edited = JSON.parse(JSON.stringify(sc));
    const ex = edited.extra;
    if (num('slPayload') !== defaults.payload_mass) ex.payload_mass = num('slPayload');
    if (num('slMu') !== defaults.capstan_mu_s) {
      ex.capstan_mu_s = num('slMu');
      ex.capstan_mu_k = +(ex.capstan_mu_s * 0.84375).toFixed(4);
    }
    const trim = num('slTrim') / 1000;
    if (trim !== (ex.dist_pod_trim_x || 0)) ex.dist_pod_trim_x = trim;
    edited.camNotch = num('slNotch');
    if (num('slGrade') !== (sc.terrain.gradeDeg || 0)) edited.terrain.gradeDeg = num('slGrade');
    edited.terrain.mu = num('slTraction');
    custom = JSON.stringify(edited) !== JSON.stringify(sc) || num('slRegenK') !== defaults.regen_k;
    playback = Engine.create(edited, primaryId, compare ? $('selCmpArch').value : null, num('slRegenK'));
    const { sim } = playback.runs[0];
    $('slRegenK').disabled = !sim.activeRegen;
    updateSliderReadouts();
    $('valGrade').textContent = num('slGrade') + '°';
    $('valTraction').textContent = num('slTraction').toFixed(2);
    $('config').textContent = `${names[primaryId]} · ${Math.round(sim.P.pack_com_aft_offset * 1000)} mm aft · ${Math.round(sim.hipLocal[0] * 1000)} mm effective aft`;
    $('scMetaBox').textContent = `${sc.short} · ${sc.duration} s · ${sc.tier} · ${num('slGrade')}° grade · ${sc.terrain.crossDeg || 0}° cross slope · μ ${edited.terrain.mu}. Original route requires ${sc.minExtGndPct}% support.`;
    $('lblActiveRun').textContent = sc.id;
    for (const [i, run] of playback.runs.entries()) {
      $(i ? 'badgeCmp' : 'badgeMain').textContent = `${names[run.id]} · ${run.sim.dryMass.toFixed(2)} kg dry`;
      $(i ? 'thBase' : 'thPrim').textContent = names[run.id];
    }
    $('runKind').textContent = custom ? 'Custom inputs' : 'Scenario defaults';
    $('btnCompare').textContent = compare ? 'Hide baseline' : 'Show baseline';
    for (const id of ['cmpPane', 'cmpSummaryCard', 'cmpKey']) $(id).classList.toggle('hidden', !compare);
    $('viewportWrap').classList.toggle('md:grid-cols-2', compare);
    $('selCmpArch').disabled = !compare;
    for (const b of document.querySelectorAll('.quickScBtn')) {
      b.setAttribute('aria-pressed', b.getAttribute('data-quick') === sc.id);
    }
    setPlaying(playing);
    refresh();
  }

  function showScenario(id) {
    activeScId = id;
    $('selScenario').value = id;
    syncDefaults();
    reset();
  }
  function setPlaying(value) {
    lastTs = null;
    playing = value;
    $('btnPlay').textContent = playing ? 'Pause' : (playback.done ? 'Replay' : 'Play');
  }
  function drawAll() {
    const th = themeColors();
    const [a, b] = playback.runs;
    drawViewport(cvMain, ctxMain, a.sim, a.tel, th);
    if (b) drawViewport(cvCmp, ctxCmp, b.sim, b.tel, th);
    function chart(cv, ctx, key, high) {
      const series = playback.runs.map((run, i) => ({
        data: run.samples.slice(-500).map(s => s[key]), color: i ? th.warning : th.primary, lw: i ? 1.4 : 2.1,
      }));
      const values = series.flatMap(s => s.data);
      const lower = Math.floor(Math.min(0, ...values) / 50) * 50;
      const upper = Math.ceil(Math.max(high, ...values) / 50) * 50;
      drawStripChart(cv, ctx, series, lower, upper, th);
    }
    chart(cvChart1, ctxChart1, 'ext', 150);
    const key = $('selectTrace').value;
    chart(cvChart2, ctxChart2, key, key === 'l5' ? 1000 : 200);
  }

  function refresh() {
    const [run, ref] = playback.runs;
    const a = Engine.summary(run);
    const t = run.tel;
    const { ratesW: rates } = a;
    $('lblSimClock').textContent = `${run.sim.st.t.toFixed(2)} / ${playback.sc.duration} s · ${a.routeDistM.toFixed(1)} m`;
    $('kpiExtGnd').textContent = a.meanExtGndPct.toFixed(1) + '%';
    $('kpiExtGnd').style.color = a.meanExtGndPct >= playback.sc.minExtGndPct ? 'var(--success)' : 'var(--warning)';
    $('kpiExtCmp').textContent = 'Now ' + t.extGndSupportPct.toFixed(0) + '%';
    $('kpiWpos').textContent = a.invWposW.toFixed(1) + ' W';
    $('kpiWnet').textContent = 'Net ' + a.netWorkW.toFixed(1) + ' W';
    $('kpiL5').textContent = Math.round(a.meanL5S1N) + ' N';
    $('kpiLumbar').textContent = `Peak ${a.pkLumbar.toFixed(1)} N·m`;
    $('kpiReach').textContent = a.reachViolPct.toFixed(1) + '%';
    $('kpiGap').textContent = `${a.maxHandGap.toFixed(1)} / ${a.maxBootGap.toFixed(1)} cm`;
    $('kpiDetachF').textContent = a.forceWhileDetached;
    $('kpiColl').textContent = `Hits ${a.collObs}/${a.collHuman}/${a.collArmPod}`;
    for (const [id, bad] of [['kpiReach', a.reachCnt], ['kpiDetachF', a.forceWhileDetached],
      ['kpiColl', a.collObs + a.collHuman + a.collArmPod]]) {
      $(id).style.color = bad ? 'var(--error)' : 'var(--success)';
    }
    $('kpiYoke').textContent = a.pkYoke.toFixed(1) + ' N·m';
    $('kpiHipZ').textContent = 'Hip peak ' + Math.round(a.pkHipZ) + ' N';
    $('kpiRegen').textContent = rates.recycled.toFixed(1) + ' W';
    $('kpiTemp').textContent = 'Drum ' + a.maxTemp.toFixed(1) + '°C';
    $('kpiFbal').textContent = 'Force ' + a.maxFbal.toFixed(2) + '%';
    $('kpiEerr').textContent = 'Energy ' + a.maxEerr.toFixed(2) + '%';
    const colors = { recycled: 'success', slip: 'error', impact: 'warning', damping: 'primary', other: 'chart-4' };
    $('lblEnergySummary').textContent = Object.entries(rates).map(([name, value]) =>
      `${name} ${value.toFixed(1)} W`).join(' · ');
    $('sankeyBar').innerHTML = Object.entries(rates).map(([name, value]) =>
      `<div title="${name}" style="flex:${Math.max(value, 0)};background:var(--${colors[name]})"></div>`).join('');
    for (const [id, key] of [['wTorso', 'torso'], ['wRot', 'twist'], ['wBoot', 'boots'], ['wHand', 'hands']]) {
      $(id).textContent = a.workW[key].toFixed(1) + ' W';
    }
    $('strutTbody').innerHTML = ['Boot L', 'Boot R', 'Pole L', 'Pole R'].map((label, i) => {
      const attached = i < 2 ? t.bootAttached[i] : t.handAttached[i - 2];
      return `<tr><td>${label}</td><td>${t.strutState[i]}</td><td>${t.strutF[i].toFixed(0)} N</td>
        <td>${t.gForce[i][2].toFixed(0)} N</td><td>${t.drumTempC[i].toFixed(1)}°C</td>
        <td>${attached ? 'On' : 'Off'}</td></tr>`;
    }).join('');
    if (ref) {
      const b = Engine.summary(ref);
      const rows = [
        ['Support', a.meanExtGndPct, b.meanExtGndPct, '%'],
        ['Effort', a.invWposW, b.invWposW, ' W'],
        ['Net work', a.netWorkW, b.netWorkW, ' W'],
        ['Spine', a.meanL5S1N, b.meanL5S1N, ' N'],
        ['Slip loss', a.ratesW.slip, b.ratesW.slip, ' W'],
      ];
      $('cmpTbody').innerHTML = rows.map(([name, x, y, unit]) =>
        `<tr><td>${name}</td><td class="text-right">${x.toFixed(1)}${unit}</td>
        <td class="text-right">${y.toFixed(1)}${unit}</td>
        <td class="text-right text-[var(--primary)]">${x > y ? '+' : ''}${(x-y).toFixed(1)}${unit === '%' ? ' pp' : unit}</td></tr>`
      ).join('');
    }
    if (playback.done) setPlaying(false);
    drawAll();
  }

  function loop(ts) {
    if (playing && lastTs !== null) {
      const dt = Math.min(0.05, (ts - lastTs) / 1000) * num('slSpeed');
      playback.advance(Math.round(dt / Engine.DT));
      refresh();
    }
    lastTs = ts;
    requestAnimationFrame(loop);
  }

  $('btnPlay').onclick = () => {
    if (playback.done) reset();
    setPlaying(!playing);
  };
  $('btnReset').onclick = reset;
  $('btnDefaults').onclick = () => showScenario(activeScId);
  $('btnStep').onclick = () => { setPlaying(false); playback.advance(100); refresh(); };
  $('btnCompare').onclick = () => { compare = !compare; reset(); };
  $('selScenario').onchange = () => showScenario($('selScenario').value);
  $('selArch').onchange = () => {
    $('slRegenK').value = Engine.parameters($('selArch').value, scById[activeScId]).regen_k;
    reset();
  };
  $('selCmpArch').onchange = reset;
  $('btnToggleControls').onclick = () => $('controlsPanel').classList.toggle('hidden');
  for (const id of keys) $(id).oninput = reset;
  $('slSpeed').oninput = updateSliderReadouts;
  for (const button of document.querySelectorAll('.quickScBtn')) {
    button.onclick = () => { showScenario(button.getAttribute('data-quick')); setPlaying(true); };
  }
  for (const [id, kind] of [['btnEject', 'eject'], ['btnJamBoot', 'jam']]) {
    $(id).onclick = () => {
      if (playback.done) return;
      playback.inject(kind);
      $('runKind').textContent = `Manual ${kind} at ${playback.runs[0].sim.st.t.toFixed(3)} s`;
    };
  }
  $('selectTrace').onchange = $('chkForces').onchange = drawAll;
  $('btnTheme').onclick = () => {
    const dark = document.documentElement.classList.toggle('dark');
    document.documentElement.classList.toggle('light', !dark);
    $('btnTheme').textContent = dark ? 'Light theme' : 'Dark theme';
    drawAll();
  };
  $('btnExportJson').onclick = () => {
    const data = { hashes, custom: custom || playback.faults.length > 0, ...playback.snapshot() };
    downloadBlob(`v4_lab_${activeScId}.json`, JSON.stringify(data), 'application/json');
  };
  $('btnExportCsv').onclick = () => {
    const rows = ['scenario,role,design,time_s,engaged,support_pct,L5S1_N,torso_W,boot_W,hand_W,total_W'];
    playback.runs.forEach((run, i) => {
      for (const s of run.samples) rows.push([activeScId, i ? 'baseline' : 'primary', run.id,
        s.t.toFixed(4), s.engaged, s.ext, s.l5, s.torso, s.boot, s.hand, s.total].join(','));
    });
    downloadBlob(`v4_lab_${activeScId}.csv`, rows.join('\n'), 'text/csv');
  };
  window.addEventListener('resize', drawAll);
  for (const id of ['selArch', 'selCmpArch']) {
    $(id).innerHTML = Object.entries(names).map(([value, text]) =>
      `<option value="${value}">${text}</option>`).join('');
  }
  $('selArch').value = 'dual';
  $('selCmpArch').value = 'G3_RegenDist';
  activeScId = scenarios[0].id;
  populateScenarios();
  showScenario(activeScId);
  requestAnimationFrame(loop);
})();
