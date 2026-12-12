// Each clock tick advances both independent human and machine systems.
// Rendering and playback speed never alter solver or sampling intervals.
(function (root) {
  'use strict';
  const TB = root.TerraBeestG3;
  const DT = 0.0005;
  const STRIDE = Math.round(0.01 / DT);
  const isCandidate = id => ['dual', '8a', '8b'].includes(id);

  function parameters(id, spec) {
    const ov = { ...spec.extra, cam_notch: spec.camNotch };
    if (isCandidate(id)) Object.assign(ov, root.TB4.overrides(spec, id));
    return TB.presetArch(isCandidate(id) ? 'G3_RegenDist' : id, ov);
  }

  function makeRun(id, sc, primarySpring) {
    const params = parameters(id, sc);
    if (primarySpring !== undefined) params.regen_k = primarySpring;
    const { world, planner } = TB.buildScenarioFromSpec(sc);
    const sim = new TB.TerraBeestG3Sim(params, world, planner);
    const stats = {
      n: 0, sumExt: 0, sumL5: 0, reachCnt: 0, maxHandGap: 0, maxBootGap: 0,
      pkHipZ: 0, pkLumbar: 0, pkYoke: 0, maxTemp: params.ambient_temp_C, maxEerr: 0, maxFbal: 0,
    };
    return { id, sim, stats, samples: [], tel: null };
  }

  function record(run, t) {
    run.tel = t;
    const a = run.stats;
    a.maxEerr = Math.max(a.maxEerr, t.EerrPct);
    a.maxFbal = Math.max(a.maxFbal, t.forceBalErrPct);
    a.maxTemp = Math.max(a.maxTemp, ...t.drumTempC);
    if (t.engaged) {
      a.n++;
      a.sumExt += t.extGndSupportPct;
      a.sumL5 += t.F_L5S1_N;
      if (t.reachViolation) a.reachCnt++;
      a.maxHandGap = Math.max(a.maxHandGap, t.handGapCm);
      a.maxBootGap = Math.max(a.maxBootGap, t.bootGapCm);
      a.pkHipZ = Math.max(a.pkHipZ, Math.abs(t.Fhip[2]));
      a.pkLumbar = Math.max(a.pkLumbar, t.tauLumbar);
      a.pkYoke = Math.max(a.pkYoke, t.pkYokeNm);
    }
    run.samples.push({
      t: t.t, engaged: t.engaged, ext: t.extGndSupportPct, l5: t.F_L5S1_N,
      torso: t.pwr.torsoTrans + t.pwr.torsoRot, boot: t.pwr.boot, hand: t.pwr.hand, total: t.pwr.total,
    });
  }

  function summary(run) {
    const a = run.stats, st = run.sim.st;
    const seconds = Math.min(st.t, run.sim.P.release_time);
    const torso = st.W_torso_pos / seconds;
    const twist = st.W_torso_rot_pos / seconds;
    const boots = (st.W_pos.bootL + st.W_pos.bootR) / seconds;
    const hands = (st.W_pos.handL + st.W_pos.handR) / seconds;
    const pos = st.W_torso_pos + st.W_torso_rot_pos + st.W_pos.bootL + st.W_pos.bootR + st.W_pos.handL + st.W_pos.handR;
    return {
      dryMassKg: run.sim.dryMass, routeDistM: st.gaitS, invWposW: pos / seconds, netWorkW: st.W_total / seconds,
      meanExtGndPct: a.n ? a.sumExt / a.n : 0, meanL5S1N: a.n ? a.sumL5 / a.n : 0,
      reachViolPct: a.n ? 100 * a.reachCnt / a.n : 0, forceWhileDetached: st.forceWhileDetached,
      collObs: st.collStrutObs, collHuman: st.collStrutHuman, collArmPod: st.collArmPod,
      ...a, workW: { torso, twist, boots, hands },
      ratesW: { recycled: st.E_regen_transferred / seconds, slip: st.E_slip / seconds,
        impact: st.E_impact / seconds, damping: st.E_mech_damp / seconds,
        other: (st.E_gnd_fric + st.E_hyst + st.E_cam_fric + st.E_pneu_seal) / seconds },
    };
  }

  function create(sc, primaryId, referenceId, primarySpring) {
    const runs = [makeRun(primaryId, sc, primarySpring)];
    if (referenceId) runs.push(makeRun(referenceId, sc));
    const limit = Math.round(sc.duration / DT);
    let tick = 0;
    const faults = [];
    function advance(steps) {
      const stop = Math.min(tick + steps, limit);
      for (; tick < stop; tick++) {
        // Same zero-based 100 Hz sampling and final-step inclusion as g3_runner.js.
        const sample = tick % STRIDE === 0 || tick === limit - 1;
        for (const run of runs) {
          const tel = run.sim.step(DT, sample);
          if (sample) record(run, tel);
        }
      }
    }
    function inject(kind) {
      if (tick === limit) return;
      const time = runs[0].sim.st.t;
      if (kind !== 'jam' && kind !== 'eject') throw Error('Unknown fault');
      for (const { sim } of runs) {
        if (kind === 'jam') {
          sim.P.jam_strut_idx = 0;
          sim.P.jam_start_time = Math.min(time, sim.P.jam_start_time);
        } else sim.P.release_time = Math.min(time, sim.P.release_time);
      }
      faults.push({ kind, time });
    }
    function snapshot() {
      return {
        sc, faults, dt: DT, steps: tick, complete: tick === limit,
        runs: runs.map(run => ({
          design: run.id, parameters: run.sim.P, effectiveAftM: run.sim.hipLocal[0],
          summary: summary(run), samples: run.samples,
        })),
      };
    }
    advance(1);
    return { advance, inject, runs, sc, faults, snapshot, get done() { return tick === limit; } };
  }
  root.TB4Run = { parameters, create, summary, DT };
})(window);
