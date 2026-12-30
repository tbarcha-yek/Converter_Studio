/* ISL74420SLH startup. The public .subckt and .node_map define the terminal
   order. Parameter names and codes come from the DEMO6 U8 instance. */
(function (def) { const P = self.PCM = self.PCM || { parts: [] }; P.parts.push(def); def(P); })(function (P) {
  "use strict";
  const model = P.renClockModel = {
    file: "ISL74420_CHIP_iSim.lb", sub: "ISL74420_CHIP",
    pins: ["VCC", "VCCEXT", "PVIN", "CLKOUT0", "OUTEN", "READY_pin", "CLKOUT1", "GND_pin", "CLKIN", "CLKOUT2", "OSCTUNE", "CLKOUT3", "CONFIG_ERROR"],
    left: ["PVIN", "VCC", "VCCEXT", "CLKIN", "OSCTUNE", "OUTEN", "GND_pin"],
    right: ["CLKOUT0", "CLKOUT1", "CLKOUT2", "CLKOUT3", "READY_pin", "CONFIG_ERROR"]
  };
  const check = (ok, why) => { if (!ok) throw new Error("ISL74420SLH startup requires " + why + "."); };
  const code = (v, n) => Number.isInteger(v) && v >= 0 && v < n;
  const inRange = (x, bounds) => Number.isFinite(x) && x >= bounds[0]*(1-1e-9) && x <= bounds[1]*(1+1e-9);

  P.renClock = function (D, S, V, notes) {
    const v = S.v, k = P.LIBRARY.clock[v.ck], c = P.LIBRARY.controller[v.ic], vg = S.c.Vg;
    check(v.ck === "ISL74420SLH" && v.ic === "ISL73847SEH" && k && c, "the Renesas clock and ISL73847SEH controller");
    check(c.N.includes(v.N) && v.Nc === V.M && V.M*c.pair === v.N, "one controller for each pair of phases");
    check(inRange(vg, k.vdd), "PVIN between 3 and 18 V");
    check(v.Ren1 > 0 && v.Ren2 > 0 && vg/(1 + v.Ren1/v.Ren2) <= k.readyV[0] && vg/v.Ren1 <= k.readyI,
      "an EN divider within the READY pin voltage and sink current limits");
    check(inRange(v.Rtn, k.Rtn), "an OSCTUNE resistance from 8.2 to 26.7 kOhm");
    const leader = v.mst === "leader", external = v.fcx > 0;
    check(leader || v.mst === "follower", "leader or follower mode");
    check(leader || external, "an external CLKIN in follower mode");
    check(v.fcx === 0 || inRange(v.fcx, [leader ? k.clkin[0] : 0, k.clkin[1]]),
      leader ? "a grounded CLKIN or a 35 to 50 MHz input in leader mode" : "a CLKIN no higher than 50 MHz");
    check(code(v.pre, k.pre.length), "PRESCL set to low, open or high");
    const outputs = P.clockOutputs(v);
    check(P.clockGroups(outputs.map(q => q.o)).ok, "a supported grouping of CLKOUT frequencies (datasheet section 5.1.3)");
    const core = external ? v.fcx : P.clockTuned(k, v.Rtn);
    const pin = { VCC: "vcc_UCLK", VCCEXT: "vcc_UCLK", PVIN: "in", OUTEN: "vcc_UCLK", READY_pin: "en", GND_pin: "0",
      CLKIN: external ? "clkin_UCLK" : "0", OSCTUNE: "tune_UCLK", CONFIG_ERROR: "cfgerr_UCLK" };
    const vars = ["MASTER_par=" + Number(leader), "PRESCL_par=" + v.pre];
    for (const q of outputs) {
      const channel = "CH" + q.i;
      check(code(q.o, k.div.length) && code(q.asked, 24), "valid frequency and phase options for " + channel);
      check(q.asked === q.a, "a phase supported by the selected frequency and grouping for " + channel);
      if (q.to !== null) {
        const sync = core/(q.o ? k.div[q.o]*k.pre[v.pre] : 1);
        check(inRange(sync, c.sync), "a SYNC_I frequency within the controller limits");
        check(Math.abs(sync*S.c.Ts/2 - 1) < 1e-8, "SYNC_I at twice the design switching frequency. Recalculate the clock settings");
      }
      pin["CLKOUT" + q.i] = q.to === null ? "nc" + q.i + "_UCLK" : "sync_U" + (q.to + 1);
      vars.push(channel + "FREQ_par=" + q.o, channel + "PH_par=" + q.a);
    }
    // Use the design's READY to EN connection and EN divider from 16-library.
    // The model has no serial bus. PVIN is already driven by the ideal input.
    D.rem("ISL74420SLH startup. OUTEN and VCCEXT use VCC. READY holds the EN divider low during initialization.");
    D.rem("Clock pins in model order: " + model.pins.join(" "));
    D.C("vcc_UCLK", pin.VCC, "0", k.fixed.find(p => p[0] === "C_VCC")[2], 0);
    D.R("tune_UCLK", pin.OSCTUNE, "0", v.Rtn);
    if (external) D.pulse("clkin_UCLK", pin.CLKIN, 0, 3.3, v.fcx, 0.5, 0);
    D.X("UCLK", model.pins.map(p => pin[p]), model.sub, vars.join(" "));
    notes.push("ISL74420SLH startup uses the design's READY connection to EN and OUTEN tied to VCC. DEMO6 ties READY to OUTEN instead. Check the measured SYNC_I period before comparing switching rates.");
  };
});
