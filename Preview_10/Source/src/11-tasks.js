
/* tasks.js - the longer computations, as functions from plain data to plain data, so that they can run in a background
   worker or on the page. A job holds {kind, v: the values of the design, pt: {Vg, Io}} and what the task needs besides. */
(function (def) { const P = self.PCM = self.PCM || { parts: [] }; P.parts.push(def); def(P); })(function (P) {
  "use strict";
  const { jw, logspace, linspace, has } = P, PI = Math.PI;
  const split = list => { const re = new Float64Array(list.length), im = new Float64Array(list.length); list.forEach((z, i) => { re[i] = z ? z.re : NaN; im[i] = z ? z.im : NaN; }); return { re, im }; };
  // The log sweep never samples DC. Only accept the low-frequency asymptote
  // if successive decades agree and approach an integer power of s.
  function lowAngle(e,name,fs) {
    let last=NaN;
    for (const factor of [1e-6,1e-7,1e-8,1e-9]) {
      const z=safe(()=>e[name](jw(fs*factor)));
      if(!z || !(z.abs()>0) || !Number.isFinite(z.abs()))continue;
      const angle=z.arg()*180/Math.PI, target=90*Math.round(angle/90);
      const delta=angle-last;
      if(Math.abs(angle-target)<.025 && Math.abs(delta-360*Math.round(delta/360))<.08)
        return target===180?-180:target;
      last=angle;
    }
    return null;
  }
  const safe = (fun, other) => { try { return fun(); } catch (e) { return other === undefined ? null : other; } };
  /* What it means for the design when the exact model finds no operating point: said in the words of a designer. Below a
     quarter of the load the converter skips pulses, which is no fault; at full load the on-time asked for cannot be made. */
  const PINNED = /waits for the end of the blanking|inside the blanking time|singular/;
  P.skips = (text, v, pt) => PINNED.test(text) && !!pt && pt.Io < 0.25*v.Io;
  const JARGON = /do not settle|pile up at one|no change of sign|singular matrix|no convergence|not a number/, MUST = /^(\w+) must (be positive|not be negative) \(got (.*)\)$/;
  /* The words of a solver, or of a value that the recipe has worked out, say nothing to a designer. */
  const plain = text => { const m = MUST.exec(text); return m && P.SYM[m[1]] ? "with these values the recipe finds nothing possible for: " + P.inText(m[1]) + ". One of the values that you have set does not go with the others" : /the inductor current reaches zero|rectifiers do not change over/.test(text) ? "at this load the inductor current stops in every period, and this recipe needs it to flow all the time: take a larger inductor" : /diode of the isolated output stops conducting/.test(text) ? "at this load the diode of the isolated output stops conducting before the off-time ends, and this recipe needs it to conduct: take a larger magnetizing inductance" : /tsr must not exceed tdz/.test(text) ? "the dead time of the rectifiers is longer than that of the primary side, and a rectifier would turn off late: make it the same or shorter" : JARGON.test(text) ? "the model finds no operating point: one of the values lies far outside what this converter can have" : text; };
  P.explain = (text, v, pt) => P.skips(text, v, pt) ? "the converter skips pulses, because even its shortest on-time gives more than this load takes" : /waits for the end of the blanking|inside the blanking time/.test(text) ? "the on-time would have to be shorter than blanking time and delay allow. A lower switching frequency makes it longer, and so " + (has(v.Np) ? "do fewer secondary turns" : "does a converter with a transformer") : /the duty limit does/.test(text) ? "the duty cycle has reached its limit, so the output voltage cannot be held here" : plain(text);
  const grid = (Fs, N, n) => logspace(Fs/5000, 0.999*Math.max(1, Math.min(N || 1, 2))*Fs, n || 220);

  /* One period at the operating point: output voltage, inductor current, sensed signal, control voltage, the current of
     every device, which devices conduct when, and what each device has to take. coils: the current of every inductor, if there are
     several; icap: that of the (first) output capacitor, and icaps: of every kind of capacitor that it is made of, if there are several; gates: how often every gate is switched on, per second; arm: from the
     clock to the end of the blanking; trips: the instants of the comparator in this wave. */
  function period(c, e, cpl, view = {}) {
    // the current of the output capacitor is what comes less what goes on: into the second stage, or into the load, whose current moves with the output voltage as in the netlist (P.load)
    const p = cpl || e.cpl || 0, load = u => u*(1 - 2*p)/c.R + 2*p*c.Vload/c.R;
    const kind = c instanceof P.Boost || c instanceof P.Flyback, two = has(c.Lf), cap = w => c instanceof P.Flybuck ? null : (kind ? w.i.D1 : w.iL).map((x, k) => x - (two ? w.iLf[k] : load(w.vo[k])));
    if (e instanceof P.BuckExact) {
      const w = e.wave(160, !!view), N = c.N, sum = w.t.map((_, i) => w.iL.reduce((a, q) => a + q[i], 0)), D = e.D, T = e.T, q = w.iL[0], on = { Q1: [], Q2: [] };
      w.t.forEach((t, i) => { const h = i < w.t.length - 1 && (P.mod(t, T) < D*T*(1 - 1e-9) || (i && w.on[i])); on.Q1.push(h ? q[i] : 0); on.Q2.push(h ? 0 : q[i]); });
      const cs = w.t.map((t, i) => w.on[i] ? c.Ris[0]*q[i] : 0), stress = {}; for (const k of ["Q1", "Q2"]) stress[k] = Object.assign(rms(w.t, on[k], T), { v: c.Vg, p: null });
      const out = { T, t: w.t, iL: N > 1 ? sum : q, phases: N > 1 ? w.iL : null, coils: N > 1 ? w.iL : null, iLf: two ? w.iLf : null, vo: w.vo, v1: two ? w.v1 : null, cs: c.shunt ? w.cs[0] : cs, ci: c.shunt ? q.map(x => c.Ris[0]*x) : null, vc: w.vc, i: on, states: [{ t0: 0, t1: D*T, on: ["Q1"] }, { t0: D*T, t1: T, on: ["Q2"] }], stress, trips: [D*T - c.td], arm: c.tb, gates: { Q1: 1/T, Q2: 1/T } };
      out.icap = c.bank1.every(q => q[2] > 0) && !two ? w.t.map((_, i) => w.ic.reduce((a, y) => a + y[i], 0)) : cap(out); out.icaps = c.bank1.length > 1 ? w.ic : null; return view ? attachProbes(out,c,e,w,view) : out;        // (with an inductance in series the load is not a function of the output voltage alone)
    }
    const net = e.net, n = c.shunt && c.shunt.place === "switch" ? 90 : 26, rows = { vo: k => net.vrow(k, e.out), cs: (k, s) => [s.sx.slice(0, e.m), s.su], vc: (k, s) => s.vx ? [s.vx, s.vu] : [new Float64Array(1), Float64Array.from([0, 0, e.Vc])] }, own = net.st.filter(q => /^iL\d*$/.test(q));
    if (net.st.includes("im")) rows.im = "im"; if (net.st.includes("iL")) rows.iL = "iL"; else if (own.length) rows.iL = () => { const r = new Float64Array(net.st.length); own.forEach(q => { r[net.st.indexOf(q)] = 1; }); return [r, new Float64Array(3)]; }; else rows.iL = "im";
    if (own.length > 1) own.forEach(q => { rows["coil_" + q] = q; }); if (two) rows.iLf = "iLf";
    const allL = c.bank1 && c.bank1.every(q => q[2] > 0) && !two, kinds = c.bank1 && (c.bank1.length > 1 || allL) && (net.st.includes("vC0") || net.st.includes("vC")) ? c.bank1.map((_, k) => net.st.includes("vC0") ? "vC" + k : "vC") : null; if (kinds) kinds.forEach((q, k) => { rows["ic_" + k] = key => net.irow(key, q); });       // the output capacitor is made of several kinds: the current of each
    if ("out2" in net.nodes) rows.v2 = k => net.vrow(k, "out2");
    if (e.first) rows.v1 = k => net.vrow(k, e.first);                      // the first of two filter stages
    if (net.st.includes("vcl")) rows.vcl = "vcl";
    if (c.shunt) { const at = c.shunt.place === "low" ? [["iL", 1]] : e.sense, Ri = e.Ri; rows.ci = k => { let rx = new Float64Array(net.st.length), ru = new Float64Array(3); for (const [name, wt] of at) { const [a, b] = net.irow(k, name); rx = P.lin(rx, a, Ri*wt); ru = P.lin(ru, b, Ri*wt); } return [rx, ru]; }; }       // the current itself, for comparison with what the comparator gets of it
    e.names.forEach(d => { rows["i_" + d] = k => net.irow(k, d); });
    net.dev.forEach((d, j) => { rows["v_" + d.name] = k => k[j] ? [new Float64Array(net.st.length), new Float64Array(3)] : net._dv(net.mode(k), d.k, d.a); });       // what a device blocks
    if(view) probeRows(rows,c,e);
    const w = e.wave(rows, n, !!e.evCl), states = [], stress = {}, i = {}, gates = {}; let t0 = 0;
    for (const q of w.events) if (q.dur > 0) { states.push({ t0, t1: t0 + q.dur, on: e.names.filter((_, j) => q.key[j]) }); t0 += q.dur; }
    const loss = safe(() => e.losses(40), { parts: {}, cut: 0 });
    e.names.forEach(d => { i[d] = w["i_" + d]; stress[d] = Object.assign(rms(w.t, i[d], e.T), { v: Math.max(...w["v_" + d]), p: loss.parts[d] ? loss.parts[d][0] + loss.parts[d][1] : null }); });
    e.prog.forEach(list => list.forEach(([, , ch]) => { for (const g in ch) if (ch[g]) gates[g] = (gates[g] || 0) + 1/e.T; }));
    const out = { T: e.T, t: w.t, iL: w.iL, im: w.im || null, coils: own.length > 1 ? own.map(q => w["coil_" + q]) : null, iLf: w.iLf || null, vo: w.vo, v1: w.v1 || null, v2: w.v2 || null, vcl: w.vcl || null, cs: w.cs, ci: w.ci || null, vc: w.vc, i, states, stress, cut: loss.cut, trips: e.ttrip.map((t, k) => t + k*e.Ts), arm: (e.tarm || 0) + (e.tb || 0), gates };
    const each = kinds ? kinds.map((_, k) => w["ic_" + k]) : null; out.icap = each && allL ? w.t.map((_, i) => each.reduce((a, y) => a + y[i], 0)) : cap(out); out.icaps = each && each.length > 1 ? each : null; return view ? attachProbes(out,c,e,w,view) : out;
  }

  /* Scope acquisition is read-only. For the general solver, ask for all
     physical quantities in the same propagation that supplies the legacy
     period. A missing signal must stay unavailable. Never add a floating
     node to a solved Net by asking vrow for an unknown name. */
  function probeRows(rows, c, e) {
    const net=e.net, inv=c instanceof P.BuckBoost, pair=c.kind==="two";
    const V=(id,a,b="0")=>{
      if((a==="0"||a in net.nodes)&&(b==="0"||b in net.nodes))
        rows[id]=k=>net.vrow(k,a,b);
    }, I=(id,name)=>{ if(net.element(name)) rows[id]=k=>net.irow(k,name); };
    const ret=inv?P.feeds(c):"0";
    V("vin","in",ret);
    rows.iin=k=>net.inrow(k);
    if (c instanceof P.Buck) V("sw1","x");
    if (c instanceof P.Boost || c instanceof P.Flybuck || c instanceof P.ActiveClamp || c instanceof P.Flyback && !pair)
      V("sw","sw",ret);
    if (c instanceof P.Forward && !pair) V("sw","p");
    if (!pair) V("vclamp","cl");
    if (c instanceof P.Forward || c instanceof P.ActiveClamp) {
      V("vsec","a" in net.nodes?"a":"s1");
      V("vrect","x");
    }
    if (c instanceof P.Flyback) V("vsec","s2" in net.nodes?"s2":"s1");
    if (c instanceof P.PushPull) {
      const bridge=c instanceof P.FullBridge;
      V("swa",bridge?"p1":"a"); V("swb",bridge?"p2":"b");
      if (c.doubler) { V("vrect1","x1"); V("vrect2","x2"); }
      else { V("vseca","ma"); V("vsecb","mb"); V("vrect","x"); }
      if (bridge) V("vpri",c.Cb?"pw":"pl");
    }
    const wp=net.element("Wp");
    if(wp) rows.vp=k=>net.vrow(k,wp.a,wp.b);
    I("ip","Wp"); I("ipa","WpA"); I("ipb","WpB");
    I("ict","Wct"); I("ib","Rb"); I("icl","vcl");
    I("io2","Rload2"); I("ic2aux","v2");
    if(!rows.ic_0) I("ic_0",net.element("vC0")?"vC0":"vC");
    I("icf","vCf0"); I("idamp","vCf1");
  }

  /* Repeated abscissas are deliberate. The endpoint on a segment is the
     left limit, then the next segment starts at the right limit. Collapse
     only rounding error from splitting the cycle into individual steps. */
  function alignEdges(t,T){
    const eps=T*1e-13;
    for(let i=1;i<t.length;i++) if(Math.abs(t[i]-t[i-1])<eps)t[i]=t[i-1];
    for(let i=t.length-1;i>=0 && Math.abs(t[i]-T)<eps;i--)t[i]=T;
  }
  function attachProbes(out, c, e, w, v) {
    const {t,T}=out, probes=out.probes={}, inv=c instanceof P.BuckBoost, flybuck=c instanceof P.Flybuck,
          flyback=c instanceof P.Flyback, buck=c instanceof P.Buck, pair=c.kind==="two",
          isolated=c instanceof P.Forward || c instanceof P.ActiveClamp || c instanceof P.PushPull || flyback,
          pri=isolated||flybuck?"primary":"common", sec=isolated?"secondary":pri;
    alignEdges(t,T);
    const neg=a=>a.map(x=>-x), signed=a=>inv&&a?neg(a):a;
    const V=(id,name,y,domain=sec,note="",isolated=false)=>{
      if(y&&y.length===t.length&&y.every(Number.isFinite))probes[id]={name,unit:"V",domain,y,note,isolated};
    }, I=(id,name,y,direction,domain=sec,note="")=>{
      if(y&&y.length===t.length&&y.every(Number.isFinite))probes[id]={name,unit:"A",domain,y,direction,note};
    };
    const supply="From source to converter", rail=inv?"From return toward the negative rail":"From positive rail to return";
    const hs="From VIN to switch node", ls="From return to switch node";
    const mid=i=>i>0&&t[i]>t[i-1]?(t[i]+t[i-1])/2:
      t[i+1]>t[i]?(t[i]+t[i+1])/2:t[i]+(t[i]===T?-1:1)*T*1e-13;
    V("vo","VOUT",signed(out.vo));
    V("v1","V1",signed(out.v1));
    V("vin","VIN",w.vin||t.map(()=>c.Vg),pri);
    if(!flyback&&!flybuck) I("iL",out.coils?"Σ I(L)":"I(L1)",out.iL,
      c instanceof P.Boost?(inv?"From switch node to return":"From VIN to switch node"):"Toward the output");
    I("iLf","I(Lf)",out.iLf,inv?"From VOUT to V1":"From V1 to VOUT");
    I("im","I(Lm)",out.im,"Into the primary dot, referred to one primary winding",pri);
    I("ip","I(primary)",w.ip,"Into the dotted end of the primary winding",pri);
    I("ipa","I(primary A)",w.ipa,"From center tap to QA",pri);
    I("ipb","I(primary B)",w.ipb&&neg(w.ipb),"From center tap to QB",pri);
    I("ict","I(CT primary)",w.ict,"Toward the primary return",pri);
    I("ib","I(burden)",w.ib,"From CT output to local return",pri);
    if(w.ib&&c.ct)V("vrb","V(Rb)",w.ib.map(i=>i*c.ct.N*c.Ri),"CT","Burden voltage before the sense filter, relative to the CT return",true);
    I("icl","I(Ccl)",w.icl,"From clamp node to VIN",pri);
    V("vp","V(primary)",w.vp,pri,"Dotted end minus undotted end of the ideal winding",true);
    V("vpri","V(primary +)",w.vpri,pri);
    V("vcl","V(clamp)",w.vclamp,pri);
    V("sw","SW",w.sw,pri);
    V("swa","SW A",w.swa,pri); V("swb","SW B",w.swb,pri);
    V("vsec","V(sec)",w.vsec); V("vseca","V(sec A)",w.vseca); V("vsecb","V(sec B)",w.vsecb);
    V("vrect","V(rect)",w.vrect); V("vrect1","V(rect 1)",w.vrect1); V("vrect2","V(rect 2)",w.vrect2);
    // An optional second winding sits in its own isolation domain. In a
    // flyback the regulated output is already on the secondary side.
    V("v2","V2",out.v2,"secondary","Relative to the auxiliary return",flyback);
    I("io2","I(load 2)",w.io2,"Into the auxiliary load","secondary");
    I("ic2aux","I(Caux)",w.ic2aux,"Into the auxiliary capacitor","secondary");
    const ic=w.ic||[w.ic_0,w.ic_1].filter(Boolean);
    const total=ic.length?t.map((_,i)=>ic.reduce((a,q)=>a+q[i],0)):out.icap;
    I("icap","I(C bank)",total,rail);
    if(ic.length>1)ic.forEach((a,j)=>I("ic"+j,j===0?"I(bulk)":j===1?"I(MLCC)":"I(C group "+(j+1)+")",a,rail));
    I("icf","I(Cf)",w.icf,rail); I("idamp","I(damper)",w.idamp,rail);
    // KCL also handles the bandwidth-limited constant-power model, where
    // the load ripple is not just the terminal voltage divided by R.
    const feed=out.iLf||(flybuck?w.ip:c instanceof P.Boost||flyback?out.i.D1:out.iL);
    if(feed&&total)I("io","I(load)",feed.map((x,i)=>x-(out.iLf?w.icf[i]+(w.idamp?.[i]||0):total[i])),rail);
    if(e instanceof P.BuckExact) {
      // Displayed Renesas phase numbering follows controller / PWM order.
      // The electrical solver interleaves in time order instead.
      const N=c.N;
      const sum=t.map(()=>0), states=t.map(()=>[]);
      for(let p=0;p<N;p++){
        const k=P.phaseIndex(v,p);
        const n=p+1, high="Q"+(2*p+1), low="Q"+(2*p+2), coil=w.iL[k];
        const on=t.map((_,i)=>P.mod(mid(i)-k*T/N,T)<e.D*T);
        const a=on.map((q,i)=>{states[i].push(q?high:low); return q?coil[i]:0;});
        const b=on.map((q,i)=>q?0:coil[i]);
        a.forEach((q,i)=>sum[i]+=q);
        V("sw"+n,"SW"+n,on.map(q=>q?c.Vg:0),pri,"Ideal switch node for the solved conduction interval");
        I("iL"+n,"I(L"+n+")",coil,"From SW"+n+" toward the output");
        I("i"+high,"I("+high+")",a,hs); I("i"+low,"I("+low+")",b,ls);
        if(p>0)V("cs"+n,"CS"+n,c.shunt?w.cs[k]:a.map(i=>i*c.Ris[k]),pri,"Comparator sense before ramp",true);
      }
      I("iin","I(IN)",sum,supply,pri);
      const intervals=out.intervals=[];
      for(let i=1;i<t.length;i++)if(t[i]>t[i-1]){
        const prev=intervals[intervals.length-1], on=states[i];
        if(prev&&on.every((q,j)=>q===prev.on[j]))prev.t1=t[i];
        else intervals.push({t0:t[i-1],t1:t[i],on});
      }
    } else {
      I("iin","I(IN)",w.iin,supply,pri);
      V("sw1","SW1",w.sw1,pri);
      if(buck)I("iL1","I(L1)",out.iL,"From SW1 toward the output");
      out.coils?.forEach((a,j)=>I("iL"+(j+1),"I(L"+(j+1)+")",a,"From rectifier toward output"));
      for(const [d,y] of Object.entries(out.i)){
        if(["Dct","Dz"].includes(d))continue;
        const rect=/^(Q[FWS]|D[12AB])/.test(d);
        const reverse=(buck||flybuck)&&d==="Q2"||rect&&d.startsWith("Q");
        const name=pair&&d==="Q1"?"Q1, Q2":pair&&d==="Dc"?"Dr1, Dr2":d;
        let direction=d[0]==="D"?"Anode to cathode":"Drain to source";
        if(rect&&reverse)direction="Source to drain, in the rectification direction";
        if(buck||flybuck){if(d==="Q1")direction=hs;if(d==="Q2"||buck&&d==="D2")direction=ls;}
        const domain=flybuck&&d==="D2"?"secondary":rect?sec:pri;
        I("i"+d,"I("+name+")",reverse?neg(y):y,direction,domain,pair?"Series pairs use the equivalent primary model":"");
      }
      // On a push-pull or a full bridge the shunt is in the common
      // return. Use the signed combination defined by the solver itself.
      if (c instanceof P.PushPull && v.side==="switch") {
        const current=t.map((_,j)=>e.sense.reduce((sum,[name,sign])=>sum+sign*out.i[name][j],0));
        I("iRsh","I(Rs)",current,"From the common switch return toward primary ground",pri,
          "Signed sum of "+e.sense.map(([name])=>name).join(" and ")+", before the sense filter");
      }
      if(pair){
        probes.iQ2=probes.iQ1;
        probes.iDr1=probes.iDr2=probes.iDc;
      }
      // Simultaneous events can leave round-off-sized modes in the solver
      // log. They have no display interval and must not trap the step arrows.
      out.intervals=[];
      let previous=0;
      for(const {t0,t1,on} of out.states){
        if(t1-t0<=T*1e-13)continue;
        const visible=on.flatMap(d=>["Dct","Dz"].includes(d)?[]:pair&&d==="Q1"?["Q1","Q2"]:pair&&d==="Dc"?["Dr1","Dr2"]:[d]);
        out.intervals.push({t0:previous,t1,on:visible});
        previous=t1;
      }
      out.intervals[out.intervals.length-1].t1=T;
    }
    if(buck){
      // The analytical inductor combines DCR and an optional inline shunt.
      // Reconstruct the intermediate terminals with the SAME series model.
      // The sense network's lead and lag act only on the sensed signal.
      const rail=probes.v1||probes.vo;
      const note="Solved phase current × series resistance above "+rail.name+". Sense-path inductance and RC loading are excluded from this power-path drop.";
      for(let n=1;n<=c.N;n++){
        const current=probes["iL"+n].y;
        const addDrop=r=>rail.y.map((u,i)=>u+r*current[i]);
        if(c.Rsense>0)V("vsh"+n,"V(Rs"+n+" +)",addDrop(c.Rsense),pri,note);
        else probes["vsh"+n]=rail;
        if(c.RL>0)V("vdcr"+n,"V(DCR"+n+" +)",addDrop(c.Rseries),pri,note);
        else probes["vdcr"+n]=probes["vsh"+n];
      }
    } else if(c instanceof P.Forward || c instanceof P.ActiveClamp || c instanceof P.Boost) {
      // Resolve the two series drops of the same solved iL branch. Its
      // downstream terminal is the first rail, SW on a boost, or the
      // external return on an inverting buck-boost.
      const rail=inv?null:c instanceof P.Boost?probes.sw:probes.v1||probes.vo;
      const rs=v.side==="inductor"?v.Rsh:0;
      const terminal=r=>out.iL.map((i,k)=>(rail?rail.y[k]:0)+i*r);
      const note="Reconstructed from the solved series current. Sense-path inductance and filter loading are excluded.";
      if(rs>0)V("vsh1","V(Rs1 +)",terminal(rs),sec,note);
      else if(rail)probes.vsh1=rail;
      if(c.RL>rs)V("vdcr1","V(DCR1 +)",terminal(c.RL),sec,note);
      else if(probes.vsh1)probes.vdcr1=probes.vsh1;
      else V("vdcr1","Return",terminal(0),sec,"Power return");
    }
    // These are comparator-domain signals. The last point before a clock
    // retains the previous ramp peak, even when the next clock shares its time.
    const ramp=t.map((q,i)=>c.Se*(q-Math.floor(mid(i)/c.Ts)*c.Ts));
    const ctl=(id,name,y,note)=>V(id,name,y,pri,note,true);
    ctl("vc","VC",out.vc,"Analytical comparator command");
    ctl("cs","CS",out.cs,"Sensed signal before ramp, first phase");
    ctl("ramp","Ramp",ramp,"Slope compensation from the first phase clock");
    ctl("sum","CS + ramp",out.cs.map((x,i)=>x+ramp[i]),"Comparator signal before blanking");
    return out;
  }

  function rms(t, y, T) { let a = 0, b = 0; for (let k = 1; k < t.length; k++) { const h = 0.5*(t[k] - t[k - 1]); a += h*(y[k] + y[k - 1]); b += h*(y[k]**2 + y[k]*y[k - 1] + y[k - 1]**2)/1.5; } return { mean: a/T, rms: Math.sqrt(b/T), peak: Math.max(...y.map(Math.abs)) }; }        // of a current that is straight between its samples
  const swing = y => Math.max(...y) - Math.min(...y);

  /* What the parts have to stand over the whole range of input voltage and load: for every device the largest voltage that it
     blocks and its largest peak, rms and mean current (magnitudes), for every inductor and the output capacitor the same of their
     currents, and the largest ripple of the output, each as [value, Vg, Io] with the point at which it occurs. Between the ends of the
     input range too, because not everything is largest at an end: interleaved phases cancel their ripple there and not in between. */
  function ratings(job) {
    const v = job.v, out = { dev: {}, coil: {}, more: {}, gates: null, Ts: null, points: 0, lost: [] }, load = Math.max(v.Iom, 1e-3*v.Io);
    const pts = (v.Vg1 === v.Vg2 ? [v.Vg1] : linspace(v.Vg1, v.Vg2, 5)).map(Vg => ({ Vg, Io: v.Io })); if (v.Vrip > v.Vg1 && v.Vrip < v.Vg2) pts.push({ Vg: v.Vrip, Io: v.Io }); if (load < v.Io) for (const Vg of [v.Vg1, v.Vg2]) pts.push({ Vg, Io: load });
    for (const pt of pts) {
      let c, w; try { P.collect(() => { const b = P.build(job.kind, v, pt); c = b.c; w = period(c, safe(() => c.exact(b.comp, b.opt)) || c.exact(null, b.opt.cpl ? { cpl: b.opt.cpl } : {}), b.opt.cpl, null); }); } catch (e) { out.lost.push(Object.assign({ why: P.explain(e.message, v, pt), skip: P.skips(e.message, v, pt) }, pt)); continue; }
      const keep = (box, k, x) => { x = Math.abs(x); if (Number.isFinite(x) && (!box[k] || x > box[k][0]*(1 + 1e-9))) box[k] = [x, pt.Vg, pt.Io]; }, T = w.T; out.points++; out.gates = w.gates; out.Ts = c.Ts;
      for (const d in w.stress) { const q = w.stress[d], b = out.dev[d] = out.dev[d] || {}; for (const k of ["v", "peak", "rms", "mean", "p"]) if (q[k] !== null) keep(b, k, q[k]); if (q.mean < -1e-3*q.peak) b.back = true; }
      (w.coils || [w.iL]).forEach(y => { const q = rms(w.t, y, T); keep(out.coil, "peak", q.peak); keep(out.coil, "rms", q.rms); });
      if (w.iLf) { const q = rms(w.t, w.iLf, T); keep(out.more, "f.peak", q.peak); } if (w.icap) keep(out.more, "c.rms", rms(w.t, w.icap, T).rms); if (w.icaps) w.icaps.forEach((y, k) => keep(out.more, "c" + k + ".rms", rms(w.t, y, T).rms)); keep(out.more, "ripple", swing(w.vo)); if (w.v1) keep(out.more, "ripple1", swing(w.v1));
    }
    return out;
  }

  /* The exact model at one operating point: what the pages show of it. job.curves false: only the numbers. */
  function point(job) {
    const said = P.collect(() => {
      const { c, comp, opt } = P.build(job.kind, job.v, job.pt), e = c.exact(comp, opt), Fs = 1/c.Ts, out = { D: e.D, Vc: e.Vc, Qp: c.Qp, ccm: e.ccm === undefined ? c.ccm : e.ccm };
      const x = P.crossover(e, { npts: 160 }), mu = e.multipliers(); out.fx = x.fx; out.cross = x.all; out.mult = mu.slice(0, 8).map(z => [z.re, z.im]); out.radius = mu[0].abs(); out.stable = out.radius < 1 - 1e-9;
      [out.fpm, out.pm] = out.stable && isFinite(x.fx) ? x.least : [x.fx, x.pm];       // of several crossings the one that comes closest to an oscillation, at the frequency fpm
      const [g, fz] = safe(() => e.gainMargin(500), [NaN, null]); out.gm = 20*Math.log10(g); out.fz = fz;
      if (!out.stable) out.gm = NaN;
      /* With a load line the amplifier hears the voltage and the current, and the loop of the pages, at its output, holds both ways. A network analyzer at the
         divider opens the way of the voltage alone, with the other one closed: there it reads T0/(1 + T - T0), T0 being the loop without the line. */
      if (opt.line && out.stable) { const e0 = safe(() => c.exact(comp, Object.assign({}, opt, { line: null }))), xd = e0 ? safe(() => P.crossover(e, { npts: 160, which: s => { const T0 = e0.Tv(s); return T0.div(e.Tv(s).sub(T0).add(1)); } })) : null; if (xd && isFinite(xd.fx)) out.div = { fx: xd.fx, pm: xd.least[1] }; }
      const peaks = out.stable ? P.peaksOf(e, x.fx) : [];
      [out.zpk, out.zpf] = peaks[0] || [Infinity, null];
      out.zoBand = P.zoBand(Fs);
      if (job.curves === false) return out;
      out.SeMin = safe(() => c.exact(null, opt.src || opt.cpl ? { src: opt.src, cpl: opt.cpl } : {}).SeMin());
      // Keep the actual extremum even next to a very close ring or grid sample.
      const seed = P.withRings(P.withRings(grid(Fs, 2, job.n), e, true), e);
      const N = c.N || 1, f = [...new Set(seed.concat(peaks.map(q => q[1])))].sort((a,b) => a-b), lists = { Gvc: [], Gvg: [], Zo: [], Tv: [], Tm: [], Ts: [], ZoC: [], GvgC: [] };
      const oneTrip = !(e.Nph > 1);
      if(typeof e.Tdivider==="function"&&!(Array.isArray(opt.sense)&&(job.v.amp==="opto"||job.v.amp==="gmf")))lists.Tdivider=[];
      out.lowAngle={};
      for(const name of ["Tv","Tm","Tdivider"])if(lists[name])out.lowAngle[name]=lowAngle(e,name,Fs);
      for (const q of f) {
        const s = jw(q), t = e.three(s); lists.Gvc.push(t[0]); lists.Gvg.push(t[1]); lists.Zo.push(t[2]);
        const injected=e.Tm(s);
        if(lists.Tdivider)lists.Tdivider.push(q<Fs/2?(e.Tdivider===e.Tm?injected:safe(()=>e.Tdivider(s))):null);
        lists.Tv.push(e.Tv(s)); lists.Tm.push(injected); lists.ZoC.push(e.Zo(s)); lists.GvgC.push(e.Gvg(s)); lists.Ts.push(q < N*Fs/2*1.001 && (oneTrip || q < Fs/2) ? e.Tstar(s) : null);
      }
      if(lists.Tdivider && lists.Tdivider.some((v,i)=>f[i]<Fs/2 && (!v||!Number.isFinite(v.abs()))))delete lists.Tdivider;
      out.f = f; for (const k in lists) out[k] = split(lists[k]);
      out.wave = period(c, e, opt.cpl, job.v); out.Iin = safe(() => e.Iin()); out.V2 = e.V2 === undefined ? null : e.V2;
      return out;
    });
    return Object.assign(said.value, { warnings: said.warnings });
  }

  /* Numbers of the exact model over a grid of input voltage and load. */
  function map(job, tell) {
    const rows = []; let n = 0;
    for (const Vg of job.Vgs) { const row = []; for (const Io of job.Ios) { let q; try { q = point({ kind: job.kind, v: job.v, pt: { Vg, Io }, curves: false }); } catch (e) { q = { error: P.explain(e.message, job.v, { Vg, Io }), skip: P.skips(e.message, job.v, { Vg, Io }) }; } row.push(Object.assign({ Vg, Io }, q)); n++; if (tell) tell(n/(job.Vgs.length*job.Ios.length)); } rows.push(row); }
    return rows;
  }

  // ---------------------------------------------------------------- the time domain
  /* The answer in time to a step, from a transfer function: the inverse Laplace transform of F(s)/s (method of Abate and
     Whitt, with Euler's summation). */
  const rampOf = (F, t, Tr) => Tr > 0 ? (stepOf(s => F(s).div(s), t) - stepOf(s => F(s).div(s), t - Tr))/Tr : stepOf(F, t);      // the answer to a change that takes the time Tr
  function stepOf(F, t) {
    if (t <= 0) return 0;
    const A = 18.4, a = A/(2*t), G = s => F(s).div(s).re; let sum = 0.5*G(P.cx(a, 0)); const M = 11, N = 18, part = [];
    for (let k = 1; k <= N + M; k++) { sum += (k % 2 ? -1 : 1)*G(P.cx(a, k*PI/t)); if (k >= N) part.push(sum); }
    let b = 1, tot = 0; for (let k = 0; k <= M; k++) { tot += b*part[k]; b = b*(M - k)/(k + 1); }
    return Math.exp(A/2)/t*tot/Math.pow(2, M);
  }
  /* The voltage loop by a hand model. A compensator that hears v_s = w1 v1 + w2 vo, of the first capacitor and of the load, gets
     the gain Gvc as if it were multiplied by w1 Z11/Z21 + w2; in every hand model the load has the part Z21/Z11 of v1. */
  const heard = (c, sense, s, line) => {
    const two = has(c.Lf), Z = two ? c.Znet(s) : null, split = two && Array.isArray(sense), k = split && has(sense[2]) ? sense[2] : 1;
    const base = !sense || sense === "load" || !two ? P.cx(1) : sense === "first" ? Z[0].div(Z[1]) : (() => { const x = s.mul(sense[1]); return x.mul(Z[0].div(Z[1])).add(1).div(x.add(k)); })();
    // a load line adds the current of the inductors, i = vo/Z21, times R_LL behind its filter: in every hand model
    return line && line[0] > 0 ? base.add((two ? Z[1] : P.Zload(c.R, c.C, c.Rc, s, c.Lesl)).inv().mul(line[0]/k).div(s.mul(line[1] || 0).add(1))) : base;
  };
  /* [output impedance, line response] of the pocket model with the voltage loop closed. */
  const closedHand = (c, comp, sense, s, line) => {
    const G = P.pocket(c, s), A = P.Aof(comp, s), two = has(c.Lf), plain = !sense || sense === "load" || !two; line = line && line[0] > 0 ? line : null;
    if (plain && !line) { const T = G[0].mul(A).add(1); return [G[2].div(T), G[1].div(T)]; }
    const one = P.cx(1), k = !plain && Array.isArray(sense) && has(sense[2]) ? sense[2] : 1; let vs = i => G[i];
    if (!plain) { const G1 = P.pocket(c, s, "first"), w = sense === "first" ? [one, P.cx(0)] : (() => { const x = s.mul(sense[1]), d = x.add(k); return [x.div(d), one.div(d)]; })(); vs = i => w[0].mul(G1[i]).add(w[1].mul(G[i])); }
    let M = vs;
    if (line) {                                    // the current of the inductors: vo = Z21 iL + Z22 io
      const Zn = two ? c.Znet(s) : null, Z21 = two ? Zn[1] : P.Zload(c.R, c.C, c.Rc, s, c.Lesl), Z22 = two ? Zn[2] : Z21, K = s.mul(line[1] || 0).add(1).inv().mul(line[0]/k);
      M = i => vs(i).add(K.mul((i === 2 ? G[2].sub(Z22) : G[i]).div(Z21)));
    }
    const T = M(0).mul(A).add(1);
    return [2, 1].map(i => G[i].sub(G[0].mul(A).mul(M(i)).div(T)));
  };
  /* A load step up, or its release, in the switching simulation, with the answers of the linear models beside it.
     job: from, to (load currents, A), rate (A/s; without it the load changes within v.tI, the time of the design, or at once), cycles, high (control voltage at the current limit), peak and count (a limit of the sensed
     signal itself, and how many pulses that it ends stop the converter; see simulate), dVg (a step of the input voltage instead), most: up to so many cycles the run is made longer while the output still moves away. Returned besides:
     ramp, the time that the change takes; time, what the run covers after its start; whole: the change is over by then, and the
     lowest point after a rise of the load, or the highest one after its fall, lies in the run and not beyond its end; ip, im: the
     highest and the lowest current of an inductor from the step on; limits: how many pulses the current limit has ended, stop: how long after the step they were enough, or 0. */
  function step(job, tell) {
    let n = job.cycles || 120, r; for (;;) { r = stepOnce(Object.assign({}, job, { cycles: n }), tell); if (r.whole || r.tripped || !(n < job.most)) return r; n = Math.min(2*n, job.most); }
  }
  function stepOnce(job, tell) {
    const pt = { Vg: job.pt.Vg, Io: job.from }, { c, comp, opt } = P.build(job.kind, job.v, pt), e = c.exact(comp, opt), Ts = c.Ts, set = P.setup(c, e), dI = job.to - job.from, pre = 6, tie = job.late ? P.mod((has(e.D) ? e.D : c.D) + 0.02, 1) : has(job.phase) ? job.phase : 0;       // the instant of the load step within a clock period
    const slope = job.rate || (job.v.tI > 0 && dI !== 0 ? Math.abs(dI)/job.v.tI : null);       // the design says how long its load takes to change, unless the job has a slope of its own
    const steps = job.dVg ? [{ t: (pre + tie)*Ts, what: "vg", to: pt.Vg + job.dVg, rate: job.rateVg || null }] : [{ t: (pre + tie)*Ts, what: "io", to: dI, rate: slope }], cycles = job.cycles || 120;
    const st = set.c.net.st, coils = st.filter(n => /^iL\d*$/.test(n)), sigs = P.signals(set); coils.forEach(n => { const row = new Float64Array(st.length); row[st.indexOf(n)] = 1; sigs["own_" + n] = () => [row, new Float64Array(3)]; });       // the current of every inductor
    const per = cycles > 400 ? 24 : 48, w = P.simulate(set, { cycles, steps, signals: sigs, per, stopOnTrip: true, thin: cycles > 1500 ? 8 : 1, dense: pre, high: job.high, peak: job.peak, count: job.count, low: has(job.low) ? job.low : 0, extremes: [{ name: "vo", from: 0, to: steps[0].t }, { name: "vo", from: steps[0].t }, { name: "vo", from: steps[0].t, to: 0.1*steps[0].t + 0.9*cycles*Ts }, ...coils.map(n => ({ name: "own_" + n, from: steps[0].t - Ts }))] }), vo = w.vo, t0 = steps[0].t, base = vo.slice(0, pre*per), Vref = base.reduce((a, b) => a + b, 0)/base.length;
    if (tell) tell(0.7);
    const tripped = w.stop !== null;
    if (tripped && w.stop <= t0) throw new Error("Protection stopped switching before the step. No valid transient is available.");
    const { lo, hi, tlo: tl, thi: th } = w.extremes[1];
    if (![lo, hi, Vref].every(Number.isFinite)) throw new Error("No finite transient extrema were found.");
    const time = (tripped ? w.stop : cycles*Ts) - t0, size = job.dVg || dI, rate = job.dVg ? job.rateVg : slope, ramp = rate ? Math.abs(size)/rate : 0, early = w.extremes[2], moving = job.dVg ? false : dI > 0 ? early.lo - lo > 2e-3*(Vref - lo) : hi - early.hi > 2e-3*(hi - Vref), whole = !tripped && time >= ramp && !moving;
    const vcTop = w.vc.reduce((a, b) => b > a ? b : a, -Infinity);           // the largest command for the current in the run
    const own = w.extremes.slice(3), ip = own.length ? Math.max(...own.map(q => q.hi)) : null, im = own.length ? Math.min(...own.map(q => q.lo)) : null, limits = w.limits.filter(q => q[1] > t0).length, stop = tripped ? w.stop - t0 : 0;
    if (job.quick) return { dip: Vref - lo, over: hi - Vref, notes: w.notes, ramp, time, whole, cycles, tripped, vcTop, ip, im, limits, stop, tie };
    const linear = {}, ts = linspace(0, time, 140), k = job.dVg ? job.dVg : -dI;
    linear.pocket = safe(() => ts.map(t => Vref + k*rampOf(s => closedHand(c, comp, opt.sense, s, opt.line)[job.dVg ? 1 : 0], t, ramp)));
    if (tell) tell(0.8);
    linear.exact = safe(() => ts.map(t => Vref + k*rampOf(s => job.dVg ? e.Gvg(s) : e.Zo(s), t, ramp)));
    return { t: Float64Array.from(w.t, t => t - t0), vo: Float64Array.from(vo), iL: Float64Array.from(w.iL || []), vc: Float64Array.from(w.vc), v2: w.v2 ? Float64Array.from(w.v2) : null, tl: ts, linear, Vref, dip: Vref - lo, over: hi - Vref, tDip: tl - t0, tOver: th - t0, notes: w.notes, trips: w.trips.map(q => [q[2] - t0, q[1]/Ts]), Ts, N: c.N || 1, ramp, time, whole, cycles, tripped, ripple: w.extremes[0].hi - w.extremes[0].lo, vcTop, ip, im, limits, stop, tie };
  }
  /* What a finished design is checked with: the exact model at the corners of input voltage and load, what the parts have to
     stand over the whole range, and the largest load step, up and down, at both ends of the input range, with the edge at the clock and
     right after the turn-off. Other instants can be a little deeper, by up to 0.7 % in the designs that were tried. So where the result comes within 5 % of what is
     allowed, seven more are looked at. tie: the instant, as a part of the clock period. */
  function verify(job, tell) {
    const lim = job.limits ? { high: job.limits.high, peak: job.limits.peak, count: job.limits.count } : { high: 1.3*job.top };       // what a real chip limits, or room enough
    const out = { map: map(job), rate: safe(() => ratings(job)), dips: [] }, v = job.v, Fs = v.Fs, dI = Math.min(v.dI, v.Io*0.999), low = Math.max(v.Io - dI, 1e-3*v.Io);
    if (tell) tell(0.4, out);
    for (const Vg of job.Vgs) {
      const at = out.map[job.Vgs.indexOf(Vg)].find(q => q.Io === v.Io); if (!at || at.error || !at.stable) continue;
      for (const up of [true, false]) { const edges = [{ late: false }, { late: true }]; let top = 0; for (let i = 0; i < edges.length; i++) {
        const { late, phase } = edges[i], q = { Vg, up, late, dI }; try { const r = step(Object.assign({ kind: job.kind, v, pt: { Vg, Io: v.Io }, from: up ? low : v.Io, to: up ? v.Io : low, late, phase, cycles: Math.round(Math.min(420, Math.max(60, 3*Fs/at.fx))), most: 1700, quick: true }, lim)); q.v = up ? r.dip : r.over; q.notes = r.notes; q.whole = r.whole; q.tripped = r.tripped; q.time = r.time; q.ramp = r.ramp; q.vc = r.vcTop; q.ip = r.ip; q.im = r.im; q.limits = r.limits; q.stop = r.stop; q.tie = r.tie; top = Math.max(top, q.v); } catch (e) { q.error = e.message; }
        out.dips.push(q); if (i === 1 && top > 0.95*v.dV && top <= v.dV) for (let k = 1; k < 8; k++) edges.push({ late: false, phase: k/8 });
      } }
    }
    return out;
  }
  /* A response measured on the simulation at a list of frequencies, as with a network analyzer. left: what remains of the start if
     the converter takes longer to forget it than the run is willing to wait. */
  const MOST = 8000;
  function measure(job, tell) {
    const { c, comp, opt } = P.build(job.kind, job.v, job.pt), open = job.what !== "Tm" && job.what !== "ZoC", e = open ? c.exact(null, { src: opt.src, cpl: opt.cpl }) : c.exact(comp, opt), rho = e.multipliers()[0].abs();
    if (rho >= 1 - 1e-9) throw new Error(open ? "with its voltage loop open the converter is unstable at this point, a disturbance grows by " + P.show(rho, "", 3) + " times in every period" + (job.v.cpl > 0 ? ", because a load of constant power is a negative resistance" : "") + ". There is no steady state in which this response could be measured. The curves of the models hold all the same, because they need none" : "the loop is unstable at this point: there is no steady state to measure");
    // one slow mode that only decays is taken out by calculation; what else there is has to die out
    const set = P.setup(c, e), mu = e.multipliers(), need = z => Math.max(60, Math.ceil(Math.log(3e-4)/Math.log(Math.max(z.abs(), 1e-3)))), slow = need(mu[0]) > 1200 && mu.length > 1 && mu[0].re > 0 && Math.abs(mu[0].im) < 1e-9, last = slow ? mu[1] : mu[0], settle = Math.min(MOST, need(last)), left = need(last) > MOST ? Math.pow(last.abs(), settle) : 0, f = [], re = [], im = [];
    const what = job.what === "ZoC" ? "Zo" : job.what;
    job.f.forEach((q, i) => { const [fm, z] = P.measure(set, what, q, { Vc: c.Vc, Io: job.pt.Io, settle, slow }); f.push(fm); re.push(z.re); im.push(z.im); if (tell) tell((i + 1)/job.f.length, { f: f.slice(), re: re.slice(), im: im.slice() }); });
    return { f, re, im, left };
  }

  // ---------------------------------------------------------------- input filter, worst case
  /* N equal phases of a buck converter as one, with L/N and R_i/N: the sum of their currents behaves like the current of this one
     far below the switching frequency, and that is where the voltage loop crosses over behind an input filter. At half the switching
     frequency it does not: N phases are sampled N times in a period, so the gain margin of the one phase is not theirs. And it draws in
     one pulse what they draw in N, so behind a small filter it may have no operating point where they have one. That is why
     filter() asks the N phases themselves what is stable (P.behind). */
  const together = c => c instanceof P.Buck && c.N > 1 ? new P.Buck(Object.assign({}, c.given.p, { L: c.L/c.N, RL: c.RL/c.N, Rsense: c.Rsense/c.N, Ri: c.Ri/c.N, phases: 1 })) : c;
  /* Converter and input filter together (Chapter 25): job.filter {L, C, RL, Rc, Cd, Rd, Lbus}. */
  function filter(job) {
    const q = job.filter, src = (Lb, damp) => new P.InputFilter({ L: q.L + (Lb || 0), C: q.C, RL: q.RL, Rc: q.Rc, Cd: damp ? q.Cd : null, Rd: damp ? q.Rd : 0 });
    const { c: all, comp, opt } = P.build(job.kind, job.v, job.pt), c = together(all), Fs = 1/c.Ts, out = { rows: [], N: all.N || 1 }, base = c.exact(comp, Object.assign({ net: true }, opt)), f0 = Math.min(src(q.Lbus, true).f0/30, Fs/5000), near = [0, 0.3, 0.7, 1.3, 2.5, 5, 10, 20], peaks = [[0, false], [0, true], [q.Lbus, false], [q.Lbus, true]].filter(z => (z[0] > 0 || z[0] === 0) && !(z[1] && !(q.Cd > 0))).flatMap(z => { const s = src(z[0], z[1]), [top, at] = s.peak(), Q = Math.max(1, top/(2*PI*at*s.L)); return near.flatMap(k => [at*(1 + k/(2*Q)), at/(1 + k/(2*Q))]); }),
      f = [...new Set([...logspace(f0, Fs/2, 160), ...peaks.filter(x => x > f0 && x < Fs/2)])].sort((a, b) => a - b);      // and close to every peak, which is narrow
    out.f = f; out.Zin = split(f.map(x => safe(() => base.Zin(jw(x))))); out.Iin = safe(() => base.Iin()); out.Rin = job.pt.Vg/out.Iin; 
    // The first falling crossing and the least phase clearance can occur at different frequencies.
    const least = e => {
      const x = P.crossover(e, { npts: 120 }), radius = e.radius();
      const [fpm, pm] = radius < 1 - 1e-9 && isFinite(x.fx) ? x.least : [x.fx, x.pm];
      return { radius, fx: x.fx, pm, fpm };
    };
    const real = all === c ? base : all.exact(comp, opt), gain = e => 20*Math.log10(safe(() => e.gainMargin(), [NaN])[0]); out.alone = Object.assign(least(real), { gm: gain(real) });
    for (const [name, Lb, damp] of [["stiff", 0, false], ["stiff", 0, true], ["bus", q.Lbus, false], ["bus", q.Lbus, true]]) {
      if (name === "bus" && !(q.Lbus > 0)) continue;
      if (damp && !(q.Cd > 0)) continue;
      const s = src(Lb, damp), row = { name, damp, Lb, peak: s.peak(), Zs: split(f.map(x => s.Zs(jw(x)))) };
      const verdict = (mu, T) => ({ radius: mu.abs(), ring: Math.abs(mu.arg())/(2*PI*T) }), one = () => c.exact(comp, Object.assign({}, opt, { src: s }));
      try {
        if (all === c) { const e = one(); Object.assign(row, least(e), verdict(e.multipliers()[0], e.T), { gm: gain(e) }); }
        else { const v = verdict(P.behind(all, comp, opt, s).mu[0], all.Ts), x = safe(() => least(one()), { fx: NaN, pm: NaN }); Object.assign(row, { fx: x.fx, pm: x.pm, fpm: x.fpm, gm: null }, v); }
      } catch (err) { row.error = err.message; }
      out.rows.push(row);
    }
    return out;
  }
  /* The worst case of the loop (Chapter 30). job.limits: spreads; job.at: operating points {Vg, Io}. */
  function worst(job, tell) {
    const build = q => { const v = Object.assign({}, q), pt = { Vg: q.Vg, Io: q.Io }; if (has(q.kr)) P.warm(v, q.kr, job.kind); P.biasParts(v,job.v); const b = P.build(job.kind, v, pt); return { c: b.c, comp: b.comp, opt: b.opt }; };
    const w = new P.Worst(build, Object.assign({ kr: 1 }, job.v, { Vg: 0, Io: 0 }), job.limits, job.at, n => { if (tell && n % 5 === 0) tell(null, { looks: n }); }), out = { q: {}, names: w.names };
    const quantities = job.quantities || ["pm", "gm", "zo", "slow"];
    out.requested = quantities.concat(job.step ? ["dip"] : []);
    out.status = "pending";
    for (const q of quantities) {
      const n = w.nominal(q), r = w.corner(q); out.q[q] = { nominal: n[0], nominalAt: n[1], worst: r.value, at: r.at, ends: r.ends, others: r.others }; const mode = w.look(r.at).ccm; if (has(mode) && has(r.others.ccm) && mode !== r.others.ccm) out.q[q].mode = r.others.ccm ? "continuous" : "discontinuous"; out.all = r.all; out.count = w.count();
      if (isFinite(r.value)) { out.q[q].rss = w.rss(q); out.q[q].back = w.back(q); }
      out.q[q].each = w.each(q);
      if (tell) tell(null, { looks: w.seen.size, partial: JSON.parse(JSON.stringify(out, (k, x) => typeof x === "number" && !isFinite(x) ? String(x) : x)) });
    }
    const later = w.later(); if (later) { const own = job.at.map((_, i) => [w.look(i).later, i]).filter(x => has(x[0])).sort((a, b) => a[0] - b[0])[0]; out.q.later = { nominal: own ? own[0] : null, worst: later.worst, at: later.at, ends: later.ends, n: later.n }; }
    if (job.step) {
      // The corner of the load step belongs to the power stage, and the exact model does not know it: the simulation has to look
      // for it. It starts from the deepest of the corners that were found and of a weak power stage, and turns one part after the other as long as that
      // makes the dip deeper. job.step: {Vgs, high, peak, count}, as for the checks of a design.
      const lim = job.limits, names = Object.keys(lim), v0 = job.v;
      const dI = Math.min(v0.dI, v0.Io*0.999), low = Math.max(v0.Io - dI, 1e-3*v0.Io);
      const slow = out.q.slow && out.q.slow.worst > 0 && isFinite(out.q.slow.worst) ? out.q.slow.worst : v0.fx;
      const coverage = out.stepCoverage = { attempted: 0, completed: 0, incomplete: 0, failed: 0, tripped: 0, issues: [] };
      // Each candidate has its own clock. Allow six pre-step cycles, up to a
      // cycle of clock offset, the entire ramp and a post-ramp response window.
      // Unresolved cases at the resource cap are counted and block a pass.
      const maxCycles = 4000;
      const plan = v => {
        const rampEnd = 7 + Math.ceil(Math.max(v.tI || 0, 0)*v.Fs);
        const tail = Math.max(40, Math.ceil(1.5*v.Fs/(slow > 0 ? slow : .02*v.Fs)));
        return { rampEnd, cycles: Math.min(maxCycles, rampEnd + tail) };
      };
      const unit = ends => { const v = Object.assign({}, v0); for (const k of names) { const j = ends[k] > 0 ? 1 : 0, x = ends[k] ? lim[k][0][j]*lim[k][1][j] : 1; if (k === "kr") P.warm(v, x, job.kind); else if (has(v[k])) v[k] *= x; } return P.biasParts(v,v0); };
      const weak = Object.fromEntries(names.map(k => [k, ["C", "Lm", "Fs", "td", "R2", "C1", "Cf", "gm"].includes(k) ? -1 : 1]));      // a power stage at its weakest, a slow loop
      const full = q => job.at.findIndex(z => z.Vg === q && z.Io === v0.Io), seen = {}; out.steps = 0;
      const oneEdge = (ends, Vg, late) => {
        const id = names.map(k => ends[k] > 0 ? "+" : ends[k] ? "-" : "0").join("") + "|" + Vg + "|" + late;
        if (id in seen) return seen[id];
        const v = unit(ends), { rampEnd, cycles } = plan(v);
        const issue = (status, reason, detail = {}) => {
          coverage[status]++;
          coverage.issues.push({ status, reason, ends, Vg, late, Fs: v.Fs, ...detail });
          return seen[id] = null;
        };
        coverage.attempted++;
        if (rampEnd >= maxCycles) return issue("incomplete", "The ramp alone reaches the 4,000-cycle run limit.", { ramp: v.tI });
        let r;
        try {
          out.steps++;
          r = step({ kind: job.kind, v, pt: { Vg, Io: v.Io }, from: low, to: v.Io, late, cycles, most: maxCycles,
            high: job.step.high, peak: job.step.peak, count: job.step.count, quick: true });
        } catch (e) {
          return issue("failed", e.message || "Simulation failed.");
        }
        const detail = { ramp: r.ramp, time: r.time, cycles: r.cycles, dip: r.dip, stop: r.stop };
        if (r.tripped) return issue("tripped", "Protection stopped switching.", detail);
        if (!r.whole) return issue("incomplete", "The dip was still increasing at the run limit.", detail);
        coverage.completed++;
        return seen[id] = { ...detail, Vg, ends, late, duty: r.notes.includes("duty"), ip: r.ip, limits: r.limits };
      };
      const more = (a, b) => !b || a && a.dip >= b.dip ? a : b;
      const deep = (ends, Vg, both) => {
        const late = oneEdge(ends, Vg, true);
        const best = both ? more(late, oneEdge(ends, Vg, false)) : late;
        if (tell) tell(null, { looks: w.seen.size, steps: out.steps });
        return best;
      };
      let plain = null, best = null; for (const Vg of job.step.Vgs) plain = more(plain, deep({}, Vg, true));
      for (const Vg of job.step.Vgs) {
        let own = null, back = {}; for (const e of ["zo", "pm", "gm", "slow"].filter(q => out.q[q] && isFinite(out.q[q].worst)).map(q => out.q[q].ends).concat([weak])) own = more(own, deep(e, Vg)); if (!own) continue;
        for (let round = 0, turned = true; turned && round < 4; round++) { turned = false; back = {}; for (const k of names) { const r = deep(Object.assign({}, own.ends, { [k]: -own.ends[k] }), Vg); if (r && r.dip > own.dip*1.0005) { own = r; turned = true; } else if (r) back[k] = own.dip - r.dip; } }
        own = more(deep(own.ends, Vg, true), own); if (!best || own.dip > best.dip) best = Object.assign({ back }, own);
      }
      // Never claim a smaller dip than an observed nominal result.
      if (plain && (!best || plain.dip > best.dip)) best = plain;
      if (best) out.q.dip = { nominal: plain?.dip ?? null, nominalAt: plain ? Math.max(0, full(plain.Vg)) : null, worst: best.dip,
        whole: true, cycles: best.cycles, time: best.time, ramp: best.ramp, late: best.late, at: Math.max(0, full(best.Vg)), ends: best.ends, back: best.back, duty: best.duty, ip: best.ip, limits: best.limits, stop: best.stop };
    }
    if (job.samples) { out.samples = []; const N = job.samples; for (let i = 0; i < N; i += 10) { out.samples.push(...w.sample(Math.min(10, N - i), 7 + i, "pm").map(x => [x.pm, x.gm, x.fx])); if (tell) tell((i + 10)/N, { looks: w.seen.size }); } }
    if (out.count) out.count = w.count();
    const sc = out.stepCoverage;
    out.status = out.requested.every(k => out.q[k]) && (!sc || sc.attempted > 0 && sc.completed === sc.attempted) ? "complete" : "incomplete";
    out.looks = w.seen.size; out.why = [...new Set(w.why.values())].slice(0, 3);
    return out;
  }
  function loopStats(e,name,lo,hi,common){
    const response=s=>e[name](s);
    // Route only the frequency-response evaluation through the selected cut.
    // Keep the original operating point and the original sampled stability calculation.
    const view=Object.assign(Object.create(e),{Tm:response});
    const f=common?P.withRings(P.logspace(lo,hi,320),e,true):undefined;
    const r=P.crossover(e,{which:response,npts:160,f});
    return {name,fx:r.fx,pm:r.least?.[1]??r.pm,fpm:r.least?.[0]??r.fx,cross:r.all,gm:P.tmGainMargin(view,lo,hi)};
  }
  // Fixed-size batches also keep Stop responsive when a local browser disallows workers.
  function endpoints(job){
    const {kind,v,limits,at,offset,length,metrics}=job, names=Object.keys(limits);
    const stride=2**names.length;
    if(!Number.isSafeInteger(at.length*stride)||!Number.isInteger(offset)||offset<0||length<1||length>512)throw Error("Invalid endpoint range.");
    const build=q=>{
      const pt={Vg:q.Vg,Io:q.Io};
      P.warm(q,q.kr,kind);
      return P.build(kind,P.biasParts(q,v),pt);
    };
    const w=new P.Worst(build,{...v,kr:1,Vg:0,Io:0},limits,at);
    const rows=[];
    for(let id=offset;id<Math.min(offset+length,stride*at.length);id++){
      const k=Math.floor(id/stride),mask=id%stride;
      const ends=Object.fromEntries(names.map((key,j)=>[key,Math.floor(mask/2**j)%2?1:-1]));
      const row={id,k,mask};
      try{
        P.collect(()=>{
          const b=build(w.set(k,ends)),e=b.c.exact(b.comp,b.opt),mult=e.multipliers();
          const radius=Math.max(...mult.map(x=>x.abs()));
          if(!Number.isFinite(radius))throw Error("Unresolved cycle multipliers");
          row.radius=radius;row.stable=e.stable();
          if(!row.stable){
            const lead=mult.find(x=>x.abs()===radius);
            row.real=lead.re;row.imag=lead.im;
            row.modeHz=Math.abs(Math.atan2(lead.im,lead.re))/(2*Math.PI*e.T);
            row.flip=lead.re < -1 && Math.abs(lead.im)<1e-8;
          }
          if(metrics){
            const r=w.look(k,ends);
            if(!isFinite(r.fx)||!isFinite(r.pm)||row.stable&&(!isFinite(r.zo)||Number.isNaN(r.gm)))row.issue=w.why.get(w.key(k,ends,ends))||"Unresolved loop metrics";
            row.pm=r.later==null?r.pm:Math.min(r.pm,r.later);
            row.fx=r.fx;row.gm=r.gm;row.zo=r.zo;
          }
        });
      }catch(err){row.issue=err.message||"Unresolved operating point";}
      rows.push(row);
    }
    return rows;
  }
  P.TASKS = { endpoints, compareCuts(job){
      const {c,comp,opt}=P.build(job.kind,job.v,job.pt),e=c.exact(comp,opt);
      return ["Tv","Tm","Tdivider"].filter(name=>typeof e[name]==="function"&&!(name==="Tdivider"&&Array.isArray(opt.sense)&&(job.v.amp==="opto"||job.v.amp==="gmf"))).map(name=>{
        try{return loopStats(e,name,job.min,job.max,true)}
        catch(err){return {name,error:err.message}}
      });
    }, wbTm(job){
      const {c,comp,opt}=P.build(job.kind,job.v,job.pt),e=c.exact(comp,opt);
      return loopStats(e,job.which==="Tdivider"?"Tdivider":"Tm",job.min,job.max,true);
    }, ratings, point, map, verify, step, measure, filter, worst };
  Object.assign(P, { lowAngle, ratings, period, together, stepOf, rampOf, heard, closedHand, freqGrid: grid });
});

