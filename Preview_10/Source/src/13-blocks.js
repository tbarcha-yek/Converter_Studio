
/* blocks.js - the hand model as a block diagram with numbers (Chapters 7, 18, 22 and 26): which blocks there are, what each of
   them stands for, its formula and its value at the operating point. */
(function () {
  "use strict";
  const P = self.PCM, { has, cx, cexp, jw } = P, PI = Math.PI, F = (a, b) => "\\frac{" + a + "}{" + b + "}";
  Object.assign(P.SYM, { D: ["D", "", "Duty cycle"], Fm: ["F_m", "1/V", "Modulator gain"], kf: ["k_f", "", "Feedforward gain of the input voltage"], kr: ["k_r", "", "Feedforward gain of the output voltage"], gx: ["g_x", "S", "What the input voltage adds to the inductor current"], gRs: ["1/R_s", "S", "Amperes of the output inductor per volt of control"], gvc: ["g_{vc}", "S", "Peak current per volt of control"], kpk: ["k_{pk}", "", "Output current per ampere of the peak, on the primary side"], ILm: ["I_L", "A", "Mean inductor current"], tlag: ["t_{lag}", "s", "Delay of a packet of charge"], nRi: ["R_s", "V/A", "Sense gain seen from the output side"], fn: ["F_s/2", "Hz", "Half the switching frequency"] });
  const HE = "H_e(s)=\\frac{sT_s}{e^{sT_s}-1}\\approx1+\\frac{s}{\\omega_nQ_z}+\\frac{s^2}{\\omega_n^2}", FH = "F_h(s)=\\frac{1}{H_e(s)+sT_s\\,m_cD'}\\approx\\frac{1}{1+\\frac{s}{\\omega_nQ_p}+\\frac{s^2}{\\omega_n^2}}";
  const row = (l, t, o) => Object.assign({ l, t }, o || {});

  /* {type: "cell" | "line" | "rhp" | "packet", w: values, blocks: {id: {title, tex (a formula as it stands), rows, text, ref}},
     share: true if a clamp takes part of the current}. */
  P.blocks = (kind, v, c) => {
    const no = P.handless(c); if (no) return { type: null, why: no, blocks: {} }; const sh = c.shunt, chi = sh ? c.seen : 1; c = c.twin || c; const w = Object.assign({}, v, { Ts: c.Ts, R: c.R, D: c.D, fn: 1/(2*c.Ts) }), out = { w, blocks: {} }, b = out.blocks, buck = c instanceof P.Buck, fly = c instanceof P.Flyback, n = fly ? c.n : 1; if (has(c.tf)) w.tf = c.tf; for (const k of ["Sn", "Sf", "Sm", "Se", "mcDp", "Qp", "Do", "Roff", "Gp", "Vap", "wrz", "Kinf"]) if (has(c[k])) w[k] = c[k];
    const p = P.plant(c); w.wp = p.wp; w.wz = p.wz; w.wn = PI/c.Ts; w.C = p.C; const s0 = jw(1e-3), dc = (() => { try { return P.pocket(c, s0); } catch (e) { return null; } })();
    b.Z = { title: "Capacitor and load", tex: "Z(s)=R\\parallel\\Big(R_c+\\frac{1}{sC}\\Big)", rows: [row("R", null, { note: "the load at this operating point" }), row("C", null), row("Rc", null)], text: "What turns the current into the output voltage. Its pole comes from the load and the capacitor, its zero from the ESR.", ref: "@3.2" };
    if (has(c.Lf)) { w.C = v.C; b.Z = { title: "Both filter stages and the load", tex: "Z_{21}(s)=\\frac{Z_C\\,Z_b}{Z_C+Z_{Lf}+Z_b}", rows: [row("C", null, { note: "with its ESR: $Z_C$" }), row("Lf", null, { note: "with its resistance: $Z_{Lf}$" }), row("Cf", null, { note: "with the damping branch and the load: $Z_b$" })], text: "What turns the current into the voltage at the load. The current itself feels only the voltage of the first capacitor, so inside the loops of this diagram stands $Z_{11}$, and the second stage passes on the part $Z_{21}/Z_{11}$ of it.", ref: "eq:ts_Z" }; }
    b.He = { title: "Sampling gain", tex: HE, rows: [row("fn", null, { note: "there it is $\\pi/2$, with $-90^\\circ$" })], text: "The comparator decides once per period, and the decision holds until the next one. Seen from the inductor current that is a lag of half a period, and a gain that rises towards half the switching frequency.", ref: "@5.4" };
    b.Fh = { title: "Current loop, closed", tex: FH, rows: has(w.mcDp) ? [row("Qp", F("1", "\\pi*({mcDp}-\\tfrac12)"))] : [], text: "What is left of the current loop once it is closed: a gain of one, and a double pole at half the switching frequency. Its height there is $Q_p$, and the ramp sets it.", ref: "@5.6" };
    if (!c.ccm) {
      out.type = "packet"; Object.assign(w, { gvc: c.gvc, kpk: has(c.kpk0) ? c.kpk0 : c.kpk, geq: c.geq, Gp: has(c.Gp0) ? c.Gp0 : c.Gp, tlag: c.tlag });        // with a clamp: its slow values
      b.gvc = { title: "Peak current", rows: [row("gvc", null)], text: "One volt of control raises the peak current by this much. With a ramp it is less than $1/R_i$.", ref: "sec:dc_plant" };
      b.kpk = { title: "Packet", rows: [row("kpk", null), row("tlag", null, { note: "how late the packet arrives, on average" })], text: "Every period the inductor delivers one packet of charge, which grows with the square of its peak current. This is the slope of that square.", ref: "sec:dc_packet" };
      b.Gp = { title: "The stage loads its own output", rows: [row("Gp", null)], text: "A higher output voltage empties the inductor faster, and the packet becomes smaller. That acts like a second load.", ref: "sec:dc_plant" };
      b.geq = { title: "Input voltage to output current", rows: [row("geq", null)], text: "What a change of the input voltage does to the packet before the loop answers.", ref: "sec:dc_line" };
      return out;
    }
    if (buck) {
      out.type = "cell"; const T = c.Ts, N = c.N || 1; w.L = v.L; w.Vg = c.Vg; w.td = c.td; w.Fm = 1/((c.Sn + c.Se)*T); const fol = c.follow ? P.settling(c, jw(1e-3)) : null, r0 = c.ramped ? c.ramped[0] : 0, r1 = c.ramped ? c.ramped[1] : 0, late = c.tf ? F("{td}+{tf}", "{Ts}") : F("{td}", "{Ts}"), a = (c.td + c.tf)/T; w.kf = -(c.Ri*T/c.L)*(c.D*(1 - c.D/2) - a) - c.Ri*r0; w.kr0 = c.Ri*T/c.L*(0.5 - a) - c.Ri*(r1 - r0); w.kr = w.kr0 - (fol ? c.Ri*T/c.L*fol[1].re : 0); w.Ri = c.Ri;
      b.stage = { title: "Power stage", tex: "sL\\,\\hat\\imath_L=D\\,\\hat v_g+V_g\\,\\hat d-\\hat v_o", rows: [row("D", null), row("Vg", null), row("L", null, { note: N > 1 ? "of one phase; all phases together act like $L/N$" : null })], text: "The averaged buck converter: the inductor sees the mean of the switched voltage, less the output voltage.", ref: "eq:ps1" };
      if (c.Rseries) {
        b.stage.tex = "(sL+R_{\\Sigma})\\,\\hat\\imath_L=D\\,\\hat v_g+V_g\\,\\hat d-\\hat v_o";
        b.stage.text = "Each phase sees the switched voltage less the output voltage and the series drop. The winding and any separate inline shunt together contribute " + P.show(c.Rseries, "Ω") + " per phase.";
      }
      b.Fm = { title: "Modulator gain", rows: [row("Fm", F("1", "({Sn}+{Se})*{Ts}"))], text: "The sensed current and the ramp climb towards the control voltage together. The steeper they climb, the less a change of the control voltage moves the instant at which they meet.", ref: "eq:Fm" };
      b.Ri = { title: "Current sense", rows: [row("Ri", null)], text: "Volts at the comparator per ampere in the inductor." + (sh ? " The shunt, its filter and its amplifier are in it: the comparator is shown the part $\\chi$ = " + P.show(chi, "", 3) + " of a change of the ripple." : ""), ref: sh ? "sec:sn_chain" : "sec:sizing" };
      b.kf = { title: "Feedforward of the input voltage", rows: [row("kf", "-" + F("{Ri}*{Ts}", "{L}") + "*\\Big[{D}*\\Big(1-" + F("{D}", "2") + "\\Big)-" + late + "\\Big]")], text: "The loop holds the peak of the current, not its mean. A change of the input voltage changes the ripple, and with it the distance between the two. This gain puts that into an averaged model.", ref: "eq:kfkr" };
      b.kr = { title: "Feedforward of the output voltage", rows: [row("kr", F("{Ri}*{Ts}", "{L}") + "*\\Big[\\tfrac12-" + late + "\\Big]")], text: "The same for the output voltage: a higher one makes the current fall faster, so the mean lies further below the peak.", ref: "eq:kfkr" };
      b.lag = { title: "Delay", tex: "e^{-s\\,t_d}", rows: [row("td", null)], text: "The switch turns off this much after the comparator has tripped.", ref: "sec:delay_pocket" };
      if (c.ramped) for (const k of ["kf", "kr"]) delete b[k].rows[0].t; if (c.follow) { delete b.kr.rows[0].t; b.He.tex += "\\ \\cdot\\ \\frac{H_d(s)}{\\chi}"; b.He.text += " Behind the shunt stands a network that needs a part of the period to follow: that is $H_d$."; }
      return out;
    }
    if (c instanceof P.Boost || fly) {
      out.type = "rhp"; w.nRi = n*c.Ri; w.gRs = 1/w.nRi; w.ILm = c.IL; w.L = fly ? c.L : v.L; w.td = c.td; w.geq = c.geq; w.frzx = c.wrz/(2*PI);
      b.cur = { title: "Current loop, closed", tex: "\\frac{1}{R_s}\\,F_h(s)\\,e^{-s\\,t_d}", rows: [row("gRs", null), row("Qp", F("1", "\\pi*({mcDp}-\\tfrac12)"))], text: "The control voltage commands the inductor current, as in a buck converter: a gain, a double pole at half the switching frequency, and the delay.", ref: fly ? "sec:fl_ccm" : "sec:bo_model" };
      b.Do = { title: "What the output gets", tex: "D_o\\Big(1-\\frac{s}{\\omega_{rz}}\\Big)", rows: [row("Do", null, { note: "close to $D'$" }), row("frzx", null)], text: "Only during the off-time does the inductor current reach the output. To raise the current, the switch first stays on longer, and the output gets less for that moment: a zero in the right half-plane.", ref: "sec:bo_rhpz" };
      b.Roff = { title: "The off-time tilts the current", rows: [row("Roff", null)], text: "A higher output voltage makes the current fall faster during the off-time. The mean of the current then lies further below its peak.", ref: fly ? "sec:fl_ccm" : "sec:bo_model" };
      b.Gp = { title: "The stage loads its own output", rows: [row("Gp", null)], text: "The stage delivers a power rather than a current: at a higher output voltage its current is smaller. That acts like a second load.", ref: fly ? "sec:fl_ccm" : "sec:bo_model" };
      b.geq = { title: "Input voltage to output current", rows: [row("geq", null)], text: "What a change of the input voltage does to the output current before the voltage loop answers.", ref: fly ? "sec:fl_reject" : "sec:bo_reject" };
      return out;
    }
    // the family of the buck converter behind a transformer
    out.type = "line"; const Rx = p.Rx || c.Rx, both = c instanceof P.PushPull; w.Rx = Rx; w.td = c.td; w.nRi = has(c.Rs) ? c.Rs/((c instanceof P.PushPull) ? c.N : 1) : c.Ri; w.gRs = 1/w.nRi; w.gx = dc ? dc[1].re/dc[2].re : 0; w.L = v.L || v.Lm; out.share = kind === "clamp" && has(c.Kinf);
    b.gRs = { title: "Command", tex: "\\frac{1}{R_s}\\,e^{-s\\,t_d}", rows: [row("nRi", null, { note: kind === "flybuck" ? null : "sense gain, turns ratio included" }), row("gRs", F("1", "{nRi}")), row("td", null)], text: "One volt of control commands this many amperes in the output inductor.", ref: "sec:fw_ideal" };
    b.gx = { title: "Input voltage", rows: [row("gx", null)], text: "A higher input voltage makes the ripple larger and the on-time shorter. Both move the mean of the current away from its commanded peak, in opposite directions.", ref: "eq:Rx_gx" };
    b.Rx = { title: "Output resistance of the source", rows: [row("Rx", c instanceof P.Forward ? F("{L}", "{Ts}*({mcDp}-\\tfrac12)+{td}" + (c.tf ? "+{tf}" : "")) : null, { rel: "\\approx" })], text: "The inductor is not a perfect current source: at a higher output voltage it delivers a little less. A ramp lowers this resistance.", ref: "eq:Rx_gx" };
    if (out.share) b.share = { title: "Share of the output inductor", tex: "K(s):\\ 1\\ \\to\\ K_\\infty", rows: [row("Kinf", null, { note: "above the clamp's resonance" })], text: "The sensor sees the magnetizing current as well. Slow changes go to the output inductor alone, because the clamp lets no dc pass. Fast ones are shared between both inductances.", ref: "sec:ac_share" };
    if (kind === "flybuck") delete b.Rx.rows[0].t;
    if (both && has(c.mS)) { out.both = true; Object.assign(w, { mS: c.mS, mm: c.mm }); b.Fh.tex = "F_h(s)=\\frac{1}{H_e(s)+sT_s\\Big(m_\\Sigma-\\dfrac{m_m}{1+e^{sT_s}}\\Big)}"; b.Fh.rows = [row("Qp", null, { note: "the double pole that is left" })]; b.Fh.text += " A core that is driven both ways adds a share of its own: its magnetizing current changes sign from one half cycle to the next."; b.Fh.ref = "sec:pp_model"; }
    return out;
  };
  /* Control to output by the diagram, for the test: it has to be the hand model. part: the sampling gain, the current loop
     closed (F_h) and its loop gain instead. */
  P.diagramGvc = (q, c, f, part) => {
    c = c.twin || c; const s = jw(f), fol = c.follow ? P.settling(c, s) : null, w = q.w, T = c.Ts*(c.doubler ? 2 : 1), Zn = has(c.Lf) ? c.Znet(s) : null, Z = Zn ? Zn[0] : c.bank1 && (c.bank1.length > 1 || c.esl) ? P.Ybank(c.bank1, s).add(1/c.R).inv() : P.Zload(c.R, w.C, w.Rc, s) /* ceramic capacitors and inductances: the capacitors as they are */, on = Zn ? Zn[1].div(Zn[0]) : cx(1), He = s.mul(T).div(cexp(s.mul(T)).sub(1)).mul(fol ? fol[0] : 1), lag = cexp(s.mul(-(w.td || 0))), Fh = q.both ? He.add(s.mul(T).mul(cexp(s.mul(c.Ts)).add(1).inv().mul(-w.mm).add(w.mS))).inv() : has(w.mcDp) ? He.add(s.mul(T*w.mcDp)).inv() : null;
    if (part) return { He, Fh, Ti: has(w.mcDp) ? He.div(q.both ? Fh.inv().sub(He) : s.mul(T*w.mcDp)) : null };
    if (q.type === "cell") { const L = w.L/(c.N || 1), Ri = w.Ri/(c.N || 1), g = w.Vg*w.Fm; return on.mul(lag).mul(g).mul(Z).div(s.mul(L).add(Z).add(He.add(c.eps || 0).mul(g*Ri)).sub(Z.mul(g).mul(fol ? fol[1].mul(-c.Ri*c.Ts/c.L).add(w.kr0) : w.kr))); }
    if (q.type === "line") return on.mul(lag).mul(w.gRs).mul(Fh).mul(Z).div(Fh.mul(Z).mul(fol && !(c instanceof P.PushPull) ? fol[1].sub(P.settling(c, jw(1e-3))[1]).mul(T/w.L).add(1/w.Rx) : 1/w.Rx).add(1));
    if (q.type === "rhp") { const N = s.mul(-1/w.wrz).add(1).mul(w.Do), fwd = Fh.mul(N); return on.mul(lag).mul(w.gRs).mul(fwd).mul(Z).div(Z.mul(w.Gp).add(1).add(fwd.mul(Z).div(w.Roff))); }
    return on.mul(cexp(s.mul(-w.tlag))).mul(w.gvc*w.kpk).mul(Z).div(Z.mul(w.Gp).add(1));
  };
})();

