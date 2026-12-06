# Track C (RFC-C1): Whole-Body Estimated Metabolic Power & $\dot{V}\text{O}_2$ Model

This document specifies the read-only physiological post-processor ([`tools/metabolic_estimator.js`](../tools/metabolic_estimator.js)) implementing Track C RFC-C1 ([#4](https://github.com/edvaisman/terrabeest-g3/issues/4)).

> **Scientific Integrity Boundary:** All metabolic power (`W`) and oxygen uptake ($\dot{V}\text{O}_2$, $\text{mL O}_2/(\text{kg}\cdot\text{min})$) outputs are **estimated physiological post-processing models**, strictly separate from exact simulated mechanical work ($W^+, W^-$) and **unvalidated by human indirect calorimetry**.

## Equations & Literature Basis

1. **Unloaded & Conventional-Pack Walking Baseline (Looney et al. 2019 LCDA, *Med. Sci. Sports Exerc.* 51(9):1954–1961):**
   $$M_{\text{LCDA}}(v, G) = 1.44 + 1.94\,v^{0.43} + 0.24\,v^4 + 0.34\,v\,G\left(1 - 1.05^{1 - 1.1^{G+32}}\right) \quad [\text{W/kg}]$$
   where $v$ is speed ($\text{m/s}$) and $G = 100 \tan(\text{grade})$ is percent grade. Total baseline power is $P_{\text{base}} = m \cdot M_{\text{LCDA}}$ ($m = m_b = 75\text{ kg}$ unloaded; $m = m_b + m_{\text{pay}}$ for a conventional backpack). For level and uphill grades ($G \ge 0$), Pandolf et al. (1977) is reported alongside LCDA as a cross-check.
2. **Incremental TerraBeest Mechanical-to-Metabolic Cost (Margaria 1968 / Cavagna):**
   $$\Delta P_{\text{mech}} = \frac{W^+}{\eta_+} + \frac{W^-}{|\eta_-|}$$
   with nominal efficiencies $\eta_+ = 0.25$ (uncertainty band `[0.22, 0.28]`) and $|\eta_-| = 1.20$ (`[1.00, 1.40]`).
3. **Isometric Lumbar/Core Stabilization Sensitivity:**
   $$P_{\text{iso}} = c_{\text{iso}} \cdot \max\left(0,\, F_{\text{L5/S1}} - F_{\text{upper}}\right), \qquad c_{\text{iso}} = 0.015\text{ W/N}\;(\text{band } [0.0075, 0.0225])$$
   where $F_{\text{upper}} = 0.50\,m_b g = 367.9\text{ N}$.
4. **Oxygen Uptake Conversion ($\text{RER} \approx 0.85 \implies 20.9\text{ J/mL O}_2$):**
   $$\dot{V}\text{O}_2 = \frac{P_{\text{met}}}{20.9} \cdot \frac{60}{m_b} \quad [\text{mL O}_2/(\text{kg}\cdot\text{min})]$$

## Candid Interpretation (Gen 3.1 Baseline & Gen 4 Target)

Running `node tools/metabolic_estimator.js` on the live Gen 3.1 baseline (`G3_RegenDist`, `4.180 kg`, `38.8 W` level $W^+$) makes the central biomechanical trade-off completely explicit:
- **Structural & Spinal Offloading:** TerraBeest Gen 3.1 transfers `98.6%` of the 25 kg pack weight directly to the ground and cuts mean L5/S1 spinal compression by `-53.8%` (`1,226 N → 566 N`).
- **Whole-Body Metabolic Parity Target:** Because human concentric muscle efficiency is only $\sim 25\%$, every `4 W` of positive swing/interface work costs `~16 W` of metabolic oxygen. On level 25 kg walking (`CORE_01_Level60s`, `457.9 W` vs. `371.3 W` conventional 25 kg pack, `+86.6 W` model-estimated gap), metabolic parity requires driving positive mechanical work $W^+$ down toward **`~17.1 W`** (and `~36.2 W` on heavy 35 kg `HOLD_04_Heavy35kg`, where Gen 3.1 already narrows the gap to `+49.0 W`: `571.1 W` vs. `522.2 W`). Track B's PR #15 reductions (`CORE_01: 40.8 → 38.8 W`, `HOLD_05: 49.2 → 38.6 W`) already recovered `-9.8 W` (level) and `-51.5 W` (brisk 12 kg) of estimated metabolic power and chart the exact quantitative target for Generation 4.
