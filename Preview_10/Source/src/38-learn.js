
/* Contextual engineering notes. Sizing steps, controller fits and loop blocks use the
   same expressions and operating-point objects as the corresponding design pages. */
(function () {
  'use strict';
  const UI=self.UI,P=self.PCM,h=UI.h,S=P.show,T=String.raw,pi=Math.PI,real=Number.isFinite;
  const p=t=>h('p',{html:UI.rich(t)}), sub=t=>h('h4',t),button=(text,onclick)=>h('button.ln-action',{text,type:'button',onclick});
  const equation=(a,b)=>h('div.ln-math',h('div',{html:UI.math(a,true)}),b&&h('div.ln-eval',{html:UI.math(b,true)}));
  const note=(title,...body)=>h('div.ln-aside',h('strong',title),body);
  const tbl=rows=>h('div.ln-table',h('table',h('tbody',rows.filter(q=>q&&q[1]!=null).map(q=>h('tr',h('th',{scope:'row'},q[0]),h('td',q[1]))))));
  const show=(n,u,d=4)=>real(n)?S(n,u,d):n===Infinity?'∞':'—';
  const math=(n,u,d=4)=>P.texVal(n,u,d), period=v=>1/v.Fs;
  const stepKey={duty:'switches',clampv:'switches',par:'rectifiers',turns:'Np',trafo:'Lm',ind:'L',cap:'C',fast:'L',delay:'driver',second:'Lf',clampc:'Ccl',flux:'Np',chain:'Rsh',sense:'Ri',reset:'Nct',slopes:'Ri',ramp:'Se',fx:'controller',amp:'R1',zp:'R2',parts:'R2'};
  const blockKey={A:'C1',slow:'Ru',fast:'RLED',He:'controller',Ri:'Ri',Fm:'Se',kf:'Vg',kr:'C',Z:'C',Z2:'C21',Zb:'Cf',Yf:'Lf',tau:'Ch',mix:'Rh',Il:'L',IL:'L',N:'L',n:'Np',Gx:'Np',Gm:'Lm',ILm:'Lm',Zcl:'Ccl',D:'Vg',Vap:'switches',lag:'driver',LL:'controller'};
  const fitKey={clock:'Fs',times:'driver',sense:'Rsh',filter:'Rfs',ramp:'Se',divider:'Rtop',two:'Lf',comp:'R2',dead:'driver',gate:'driver',boot:'driver',gres:'driver'};
  const alias={
    C:'cap',Ccer1:'cap',Ccer:'cap',Rcer1:'cap',Lcer1:'cap',ncer:'cap',Lesl:'cap',nC:'cap',Cone:'cap',Rone:'cap',Lone:'cap',Rc:'cap',C21:'cap',Rc2:'cap',L:'ind',RL:'ind',Cf:'second',Lf:'second',Rcf:'second',RLf:'second',Cdf:'second',Rdf:'second',Rh:'second',Ch:'second',
    Rsh:'chain',Rwi:'chain',Rfs:'chain',Cfs:'chain',Lsh:'chain',Rs:'sense',Ri:'sense',Nct:'sense',Lct:'reset',Se:'ramp',R1:'amp',Rtop:'fit-divider',Rbot:'fit-divider',C1:'parts',C2:'parts',R2:'parts',RLED:'parts',Ru:'amp',CTR:'amp',Np:'turns',Ns:'turns',Lm:'trafo',Lr:'trafo',Ccl:'clampc',Rcl:'clampc',Vg:'duty',Io:'step',I2:'cap',
    Vo:'overview',Vg1:'overview',Vg2:'overview',Iom:'overview',cpl:'overview',outputCapacitor:'cap',load:'step',tI:'step',Rslp:'ramp',Rosc:'clock',Llk:'trafo',transformer:'turns',divider:'amp',gates:'delay',two:'second',Vref:'amp',Hz:'clock',Qpt:'ramp',td:'delay',tb:'delay',
    Tv:'loop',Tm:'verification',wave:'ind',control:'diagram',controller:'loop',driver:'delay',switches:'duty',rectifiers:'par',Fs:'clock',N:'clock',real:'clock',need:'overview',stage:'duty',current:'sense',voltage:'loop',map:'loop',report:'verification',export:'verification',feedback:'amp',comp:'parts',out:'cap',phase:'ind',transient:'step',z:'impedance',Zout:'impedance'
  };
  function symbols(rows){
    const set=new Set();
    for(const r of rows){
      if(P.SYM[r.l]&&!r.sym)set.add(r.l);
      for(const m of (r.t||'').matchAll(/\{[=#]?([A-Za-z][A-Za-z0-9]*)\}/g))if(P.SYM[m[1]])set.add(m[1]);
    }
    return [...set];
  }
  function lookup(ctx,key){
    let id=Object.hasOwn(alias,key)?alias[key]:key;
    if(['Cd','Rd'].includes(key))id=ctx.kind==='clamp'?'clampc':'second';
    if(key==='driver'&&ctx.v.ic)id='fit-dead';
    if(key==='Fs'&&ctx.v.ic)id='fit-clock';
    if(key==='Vg'&&!ctx.index[id])id='overview';
    if(!ctx.index[id])id=({chain:'sense',trafo:'ind',turns:'duty',duty:'clampv',par:'duty','fit-divider':'amp',clampc:'trafo'})[id]||id;
    return ctx.index[id]||ctx.list.find(q=>q.keys.includes(key))||ctx.index['block-'+key]||ctx.list[0];
  }
  function context(){
    const d=UI.S.design,R=UI.R,v=R&&R.v;if(!d||!v||!R.w)return null;
    const kind=d.kind,K=P.KIND[kind],op=R.op||{},c=op.c,pt=UI.S.pt||{Vg:v.Vg1,Io:v.Io},X=UI.ready()?UI.X:null;
    const cx={d,R,v,kind,K,op,c,pt,X,list:[],index:Object.create(null)},st=P.steps(kind,v);
    function add(category,id,title,page,part,terms='',obj={},w=R.w){
      const rows=[...obj.rows||[],...obj.gives||[],...obj.after||[]],sym=symbols(rows),keys=[...obj.keys||[],...obj.more||[]];
      if(part==='L'&&!v.L)part='Lm';if(part==='Rsh'&&v.side==='winding')part='Rwi';
      if(part==='R1'&&v.ic)part='Rtop';if(part==='R2'&&v.amp==='opto')part='RLED';
      if(part==='Lf'&&!v.two)part='C';
      const search=[id,title,category,terms,part,obj.pin,obj.why,obj.text,obj.tex,obj.note,obj.ref, ...keys,...sym.flatMap(k=>[k,...P.SYM[k]])].join(' ');
      const item={category,id,title,page,part,sym,keys,rows,obj,w,search,pos:cx.list.length};
      cx.list.push(item);cx.index[id]=item;
    }
    const nodal='Design',verify='Checks and verification',analysis='Small signals',power='Power stage';
    add(nodal,'overview','Operating point and design limits','need','Vg','DC input requirements current power specs symbols');
    add(nodal,'clock','Clock and switching intervals','stage','Fs','time switching frequency phase timing interleaving');
    const addSteps=(section,page)=>st[page].forEach(q=>{
      const title={cap:'Output capacitor bank',ind:Number.isFinite(v.RL)?'Inductance, DCR and ripple':'Inductance and ripple',parts:v.amp==='opto'?'Optocoupler and TL431':'Type II compensation',second:'Second LC stage and feedback',chain:q.title,par:'Conduction losses and voltage drops'}[q.id]||q.title;
      add(section,q.id,title,page,stepKey[q.id],({ind:'DCR copper winding IR drop loss current resistance',cap:'COUT ESL ESR bank MLCC bulk peak resonance',parts:'compensator Rcomp error integrator amp zero pole COMP',second:'damping load split output filter Lf Cf',sense:'shunt current sense transformer CT',ramp:'slope compensation comparator PWM',fast:'slew'})[q.id],q);
      if(q.id==='cap')add(section,'impedance','Output impedance and target','impedance','C','total parallel capacitor groups transient ESL ESR load step target mask current spectral antiresonance');
    });
    addSteps(power,'stage');addSteps('Current loop','current');addSteps('Voltage loop','voltage');
    add(analysis,'plant','From the circuit to the plant','plant','L','models Gvc Gvg Zo pocket refined exact transfer function frequency Bode sampling Fh He averaged');
    add(analysis,'loop','Loop gain and stability','voltage','controller','gain margin phase margin PM GM Tm Tv sampled crossover stability Bode');
    add(analysis,'diagram','Control diagram','diagram','controller','signal feedback path modulator loop gain blocks');
    if(c){
      const o={comp:op.comp,sense:op.opt.sense,opto:v.amp==='opto',line:op.opt.line};
      try{
        const q=cx.loop=P.loop(kind,v,c,o);
        if(q.name){
          const z=cx.detail=P.loopInfo(q,kind,v,c,o),faces=P.LOOPS.faces(q.name,q.opt).face;
          for(const [b,info] of Object.entries(z.info)){
            if(info)add('Control blocks','block-'+b,info.title,'diagram',blockKey[b]||'controller',b+' '+faces[b],info,z.w);
          }
        }
      }catch(e){cx.loopError=e.message;}
    }
    if(v.ic)for(const a of P.fits(v))add('Real parts','fit-'+a.id,a.title,a.at,fitKey[a.id]||'controller',v.ic+' '+v.ig,a);
    add(verify,'step','Load-step response','step','Io','transient current slew dip overshoot recovery step load sag');
    add(verify,'filter','Input filter and converter interaction','filter','Vg','EMI damping negative resistance impedance Zin bus Middlebrook',{ref:'sec:if_recipe'});
    add(verify,'worst','Worst case over line and load','worst','controller','tolerance drift sensitivity RSS corners',{ref:'sec:wc_recipe'});
    add(verify,'verification','Check the loop in SIMPLIS','report','controller','simulation comparison Tm POP CSV Bode gain margin injection probe export');
    return cx;
  }
  function reducedBlocks(x,fold){
    if(!x.c)return null;
    let m;
    try{m=P.blocks(x.kind,x.v,x.c);}catch(e){return null;}
    if(!m.type)return m.why&&note('Availability of the hand model',p(m.why));
    const ids=new Set(UI.diagramKeys(m));
    if(m.type!=='packet'){ids.add('He');ids.add('Fh');}
    const extras=[...ids].filter(k=>m.blocks[k]&&(!x.detail?.info[k]||k==='He'||(x.v.two&&k==='Z')));
    if(!extras.length)return null;
    return fold('Inside the reduced plant model',
      p('These expressions come from the hand model at the selected bias. The full control diagram lists the remaining signal paths. A reduced block may combine several physical devices.'),
      extras.map(k=>{const a=m.blocks[k];return [sub(a.title),h('div.ln-chip',{html:UI.ref(a.ref)}),p(a.text),a.tex&&equation(a.tex),rowSet(a.rows,m.w)];}));
  }
  function modelLesson(x){
    const {c,X,v}=x,rows=[];
    if(X&&c&&X.f?.length){
      const f=X.f,fx=real(X.fx)?X.fx:v.Fs/20;
      let j=0;for(let k=1;k<f.length;k++)if(Math.abs(Math.log(f[k]/fx))<Math.abs(Math.log(f[j]/fx)))j=k;
      for(const m of UI.MODELS){
        let z;
        try{
          const s=P.jw(f[j]);
          if(m.id==='exact')z=P.cx(X.Gvc.re[j],X.Gvc.im[j]);
          else if(!P.handless(c)){
            if(m.id==='ideal')z=P.ideal(c,s)[0];
            else if(m.id==='factored')z=P.factored(c,s);
            else if(m.id==='pocket')z=P.pocket(c,s)[0];
            else if((c instanceof P.Buck||c instanceof P.Forward)&&c.ccm)z=P.refined(c,s)[0];
          }
        }catch(e){z=null;}
        if(z&&real(z.abs())&&z.abs()>0)rows.push([m.name,show(20*Math.log10(z.abs()),'dB')+'  ∠ '+show(z.arg()*180/pi,'°')]);
      }
      if(rows.length)return [sub('Control to output at '+S(f[j],'Hz',4)),tbl(rows),p('All rows use the same sweep frequency and bias. Phase is wrapped to ±180°. Only models available at this point appear.')];
    }
    return [pending(x)];
  }
  function pending(x){
    return note('Operating point',h('p',x.R.err||x.R.opError||(UI.X&&!UI.Xold&&UI.X.error)||'The switched model is still solving. Its results appear when ready.'));
  }
  function metrics(x){
    const a=x.X;if(!a)return pending(x);
    return [tbl([['First falling crossover',show(a.fx,'Hz',5)],['Phase margin',show(a.pm,'°')],real(a.fpm)&&['Margin frequency',show(a.fpm,'Hz',5)],['Sampled gain margin',a.stable?show(a.gm,'dB'):'Unstable orbit'],['Largest multiplier magnitude',show(a.radius,'',5)]]),a.cross?.length>1&&p('Several crossings exist. For a stable orbit Studio uses the phase margin closest to instability, which can occur at a later crossing.')];
  }
  function countControl(x){
    const n=x.v.nC, dec=button('−',()=>UI.set('nC',Math.max(1,UI.R.v.nC-1))),
      inc=button('+',()=>{const q=UI.R.v.nC+1;if(!P.refuse('nC',q))UI.set('nC',q);});
    dec.setAttribute('aria-label','Remove one capacitor');inc.setAttribute('aria-label','Add one capacitor');
    dec.disabled=n<=1;inc.disabled=!!P.refuse('nC',n+1);
    return h('div.ln-count',h('strong','Main bank quantity'),dec,h('b',String(n)),inc);
  }
  function compareBank(x){
    const w=UI.W,b=w?.bv,v=x.v;
    if(!b||!(b.C>0)||!w.base||w.base.kind!==x.kind||!['C','Rc','ncer','Ccer','Ccer1','Lesl','Cf','Lf'].some(k=>b[k]!==v[k]))return null;
    const points=[['Bulk C','C','F'],['Bulk ESR','Rc','Ω'],['Bulk RC zero',q=>q.Rc>0?1/(2*pi*q.C*q.Rc):null,'Hz'],['Ceramics','Ccer','F'],['Second bank','Cf','F']];
    const rows=points.map(([k,test,u])=>{
      const get=q=>typeof test==='function'?test(q):q[test];
      if(k!=='Bulk RC zero'&&get(v)===get(b))return null;
      return [k,show(get(b),u,5),show(get(v),u,5)];
    }).filter(Boolean);
    const body=h('tbody',rows.map(r=>h('tr',h('th',{scope:'row'},r[0]),h('td',r[1]),h('td',r[2]))));
    const table=h('div.ln-table.ln-diff',h('table',h('thead',h('tr',h('th','Parameter'),h('th','Baseline'),h('th','Current'))),body));
    const update=()=>{
      if(!UI.ready()||!x.X||UI.X!==x.X||w.bv!==b||!w.xb||w.xb===x.X||w.xb.error)return false;
      const multiple=[w.xb,x.X].some(y=>y?.cross?.length>1);
      for(const [label,k,u] of [[multiple?'First crossover (Tᵥ)':'Crossover (Tᵥ)','fx','Hz'],[multiple?'Least phase margin':'Phase margin','pm','°'],...(multiple?[['PM frequency','fpm','Hz']]:[])])body.append(h('tr',h('th',{scope:'row'},label),h('td',show(w.xb[k],u,5)),h('td',show(x.X[k],u,5))));
      return true;
    };
    if(!update()&&x.X&&w.basestate==='Computing baseline'){
      let tries=0;const timer=setInterval(()=>{if(!table.isConnected||++tries>160||update())clearInterval(timer);},240);
    }
    return [sub('Compared with the baseline'),table];
  }
  function windingLesson({v,X,kind},fold){
    const w=X?.wave;
    if(kind==='buck'||!real(v.RL)||!w?.iL||w.coils)return null;
    const m=StudioOsc.moments(w.t,w.iL,0,w.T);
    if(!m)return null;
    const rs=v.side==='inductor'?v.Rsh:0,cu=P.inductorDcr(kind,v);
    return fold('Winding and shunt loss at this load',
      p('The storage inductance has zero mean voltage over a complete cycle. Its winding resistance still drops voltage. Use average current for DC drop and RMS current for heating.'),
      equation(T`V_{\rm drop}=I_{L,\rm avg}(R_{\rm DCR}+R_s)`,T`=${math(m.avg*(cu+rs),'V')}`),
      equation(T`P_{\rm Cu}=I_{L,\rm rms}^2 R_{\rm DCR}`,T`=${math(m.rms*m.rms*cu,'W')}`),
      rs>0&&equation(T`P_s=I_{L,\rm rms}^2 R_s`,T`=${math(m.rms*m.rms*rs,'W')}`),
      tbl([['Mean current',show(m.avg,'A')],['RMS current',show(m.rms,'A')],['Winding DCR',show(cu,'Ω')],['Inline shunt',show(rs,'Ω')],['Series loss',show(m.rms*m.rms*(cu+rs),'W')]]),
      p('Studio integrates the sampled switching current over one full period. Only a separate inline shunt adds resistance here. Winding sensing uses the same copper once. Core and AC winding losses require separate data.'));
  }
  function narrative(x,id,fold,mode){
    const {kind,K,v,c,pt,X,R,d}=x, t=period(v);
    switch(id){
      case 'overview':return [
        p('The design limits choose the parts. The selected input and load define the operating point for the control blocks and plots. A hat marks a small change around that point.'),
        equation(T`v_o(t)=V_o+\hat v_o(t),\quad s=j2\pi f`),
        tbl([['Converter',K.name],['Input range',show(v.Vg1,'V')+' – '+show(v.Vg2,'V')],['Selected input',show(pt.Vg,'V')],['Selected load',show(pt.Io,'A')],['Nominal output magnitude',show(v.Vo,'V')],['Maximum load',show(v.Io,'A')],['Switching frequency',show(v.Fs,'Hz')],['Allowed excursion',show(v.dV,'V')],['Allowed ripple',show(v.dR,'V')],['Load change',show(v.dI,'A')]]),
        p('Equations labeled “Sizing” use the design range. The companion tables list the selected parts, including your overrides. The exact model follows the circuit over a switching cycle.'),
        c&&tbl([['Operating mode',(X?X.ccm:c.ccm)?'Continuous':'Discontinuous'],['Duty at this point',show(X?X.D:c.D,'%')]]),
        R.err&&p(R.err),v.ic&&note('Selected controller',h('p',v.ic+'   ·   '+v.ig))];
      case 'clock':return [
        p('The clock sets the time available for energy transfer, switch commutation and current sensing. Raising the frequency shortens each interval.'),
        equation(T`T_s=\frac{1}{F_s}`,T`=\frac{1}{${math(v.Fs,"Hz")}}=${math(t,"s")}`),
        c&&real(c.D)&&equation(T`t_{\rm on}=D T_s`,T`=${math(c.D,"")}\cdot ${math(c.Ts,"s")}=${math(c.D*c.Ts,"s")}`),
        v.N>1&&[equation(T`\Delta t=T_s/N,\quad\Delta\phi=360^\circ/N`,T`\Delta t=${math(t/v.N,"s")},\quad\Delta\phi=${math(360/v.N,"°")}`),p('Equal phases shifted by one phase interval cancel harmonics whose index is not a multiple of N. Unequal currents and timing errors leave residual ripple.')],
        v.doubler&&p('In a current doubler each output choke receives a power pulse in alternate clock periods. Use the actual interval sequence for its ripple.')];
      case 'duty': case 'clampv':return [
        p('Periodic operation requires each inductor to end the cycle at the current it started with. Integrating its terminal voltage over the entire cycle gives the volt-second balance.'),
        equation(T`\int_0^T v_L(t)\,dt=L\,[i_L(T)-i_L(0)]=0`),
        kind==='buck'&&fold('Derive the ideal buck conversion ratio',p('Neglect drops and assume two intervals with continuous current. During the upper switch interval the inductor sees the difference between input and output. During freewheel it sees the negative output.'),equation(T`D(V_g-V_o)+(1-D)(-V_o)=0`,T`D_{\rm ideal}=\frac{V_o}{V_g}=${math(v.Vo/pt.Vg,"")}`)),
        X&&tbl([['Switched duty at this point',show(X.D,'%')]])];
      case 'turns':case 'trafo':return [
        p('Changing turns changes the voltage applied to the rectifier and the current reflected to the primary. At the dotted ends, the ideal part obeys the following signed relations with both currents entering the dots.'),
        equation(T`n=\frac{N_s}{N_p},\qquad v_s=n v_p,\qquad i_p=-n i_s`,v.n&&T`n=${math(v.n,"")}`),
        fold('Separate magnetizing and leakage current',p('A magnetizing branch draws current even with the secondary open. A series leakage path limits how quickly current transfers at each switching edge. Check the primary volt-seconds over a complete reset cycle.'),equation(T`\Delta i_m=\frac1{L_m}\int v_p\,dt,\qquad E_{\ell}=\tfrac12 L_{\ell}i^2`))];
      case 'ind':return [
        p('The voltage across the storage inductance sets the slope of its current. Use the actual interval duration when a clamp, commutation or a zero-current interval changes the waveform.'),
        equation(T`\Delta i_L=\frac1L\int_{t_0}^{t_1}v_L(t)\,dt`),
        kind==='buck'&&c&&c.ccm&&[equation(T`V_x=V_1+(R_{\rm DCR}+R_{\rm series}) I_o/N,\quad D\simeq V_x/V_g`),
          equation(T`\Delta i_{L,\rm pp}\simeq\frac{(V_g-V_x)D}{L F_s}`,T`=${math(c.dIL,"A")}`),
          p('V₁ is the first capacitor voltage. A separate inline shunt adds series resistance. Winding sensing uses the existing inductor DCR once.')],
        windingLesson(x,fold),
        kind==='buck'&&c&&fold('Estimate winding loss at this load',equation(T`V_{\rm drop}=I_oR_{\rm DCR}/N`),
          equation(c.ccm?T`P_{\rm Cu,phase}\simeq R_{\rm DCR}\left[(I_o/N)^2+\Delta i_{L,\rm pp}^2/12\right]`:T`P_{\rm Cu}\simeq R_{\rm DCR} I_{\rm pk}^2(D+D_s)/3`),
          p('This estimate assumes triangular ripple and equal current sharing. Use the winding resistance at the modeled temperature. Core and AC winding effects require separate loss data.'),
          v.two&&p('The second-stage inductor carries the total load current. Its DC loss enters the total once.'),
          ((q)=>tbl([['DCR per winding',show(q.R,'Ω')],['DC drop per phase',show(q.drop,'V')],['Copper loss per phase',show(q.phase,'W')],v.two&&['Filter copper loss at DC',show(q.filter,'W')],['All windings',show(q.total,'W')]]))(P.inductorLosses(v,pt,c))),
        c&&real(c.dIL)&&tbl([['Operating-point ripple',show(c.dIL,'A')],real(c.Ipk)&&['Peak current',show(c.Ipk,'A')]])];
      case 'cap':return [
        mode==='side'&&v.bank&&countControl(x),
        p('Each part sees the same voltage. Adding identical branches increases stored charge and divides ripple current between the parts.'),
        equation(T`C=N_c C_{\rm one},\quad R_c=R_{\rm one}/N_c`,T`C=${math(v.C,"F")},\quad R_c=${math(v.Rc,"Ω")}`),
        v.bank&&tbl([['Parallel parts',String(v.nC)],['Per part',show(v.Cone,'F')+'  ·  '+show(v.Rone,'Ω')]]),
        v.Rc>0&&[sub('Why the RC zero stays fixed'),equation(T`f_z=\frac{1}{2\pi R_c C}`,T`=\frac{1}{2\pi(${math(v.Rc,"Ω")} )(${math(v.C,"F")} )}=${math(1/(2*pi*v.Rc*v.C),"Hz",5)}`),
        p('The two factors of the capacitor count cancel in the product. This is the bulk branch’s RC zero with ESL neglected. Other branches can add resonances.')],
        mode!=='print'&&compareBank(x),
        fold('Derive the passive output pole',p('For a simplified network with one series RC branch and a resistive load R, the injected current splits at the output. Kirchhoff’s current law gives'),equation(T`\hat i=\frac{\hat v}{R}+\frac{sC\hat v}{1+sR_cC}`,T`\frac{\hat v}{\hat i}=R\frac{1+sR_cC}{1+s(R+R_c)C}`),
          !v.two&&!v.ncer&&c&&real(c.R)&&!v.cpl&&equation(T`f_p=\frac1{2\pi(R+R_c)C}`,T`=${math(1/(2*pi*(c.R+v.Rc)*v.C),"Hz")}`),
          p('Above that pole and well below the zero, a small ESR leaves about 1/(ωC) ohms. More capacitance lowers this gain and can shift crossover even when the zero stays fixed. The full loop includes current sensing and compensation.')),
        ...(v.bank?[sub('Capacitor count and fitted values'),rowSet([...P.bankRows.rows,...P.bankRows.gives],R.w)]:[]),
        P.besideRows&&P.lists(kind)&&rowSet(P.besideRows(v),R.w)];
      case 'impedance':{
        let z=null;
        try{if(UI.impedanceData)z=UI.impedanceData(v,kind,X,d.extra.impedance);}catch(e){ /* An incomplete network can still be studied symbolically. */ }
        return [
          p('The allowed voltage excursion divided by the load change gives an impedance budget. Choose the excursion at the load. Reserve margin for ripple, DC error and load-line drop where your specification includes them.'),
          equation(T`Z_{\rm target}=\frac{\Delta V_{\rm available}}{|\Delta I|}`,z&&z.target&&T`=\frac{${math(z.available,'V')}}{${math(z.di,'A')}}=${math(z.target,'Ω')}`),
          z&&tbl([['Lower edge',z.lo?show(z.lo,'Hz'):'Set the frequency'],['Upper edge',z.hi?show(z.hi,'Hz'):'Set the edge time'],z.band&&z.fittedPeak&&['Fitted passive peak',show(z.fittedPeak.z,'Ω')+' at '+show(z.fittedPeak.f,'Hz')]]),
          p('The crossover is a useful starting frequency for checking the capacitors. For an edge with a single-pole shape, the 10–90% rise time gives an approximate upper frequency. Override either edge for a defined load spectrum.'),
          equation(T`t_{10-90}=\tau\ln 9,\quad f_H=\frac{\ln 9}{2\pi t_{10-90}}\approx\frac{0.35}{t_{10-90}}`),
          fold('Add the complex branch currents',p('Each group k has Nₖ equal capacitors in parallel. Rₖ, Lₖ and Cₖ describe one part. For ideal series ESL, add complex admittances before taking a magnitude. Currents can cancel near antiresonance. The plotted network also includes Studio’s high-frequency resistor across each ESL.'),equation(T`Z_k=R_k+sL_k+\frac{1}{sC_k}`,T`Z_{\rm bank}=\left(\sum_k\frac{N_k}{Z_k}\right)^{-1}`)),
          v.two&&twoStage(v),
          note('A frequency-domain screen',p('The passive curve excludes active regulation. Check the closed-loop output impedance across the model’s valid band and verify voltage excursions in the load-step simulation. A magnitude limit alone cannot guarantee a time-domain peak.'))];
      }
      case 'second':return v.two?[twoStage(v),loadPort(v,fold),fold('Find the undamped resonance',p('The current exchanged by the capacitor banks charges one while discharging the other. The two voltage changes add, so the series-equivalent capacitance enters the natural frequency. This two-capacitor estimate omits load, ESR, ceramic branches, damping and regulation. The Impedance page also gives an estimate including parallel ceramics.'),equation(T`C_s^{-1}=C^{-1}+C_f^{-1},\quad f_r=\frac1{2\pi\sqrt{L_f C_s}}`,T`f_r\approx ${math(Math.sqrt((1/v.C+1/v.Cf)/v.Lf)/(2*pi),'Hz')}`))]:[p('The present design uses a single stage. Add a second stage in Power stage to see the design equations for the extra inductor, capacitor, damping and feedback path.')];
      case 'sense':return [v.side==='ct'?equation(T`i_s\simeq\frac{i_p}{N_{\rm CT}},\qquad v_{\rm sense}=i_s R_{\rm bu}`):equation(T`\hat v_{\rm sense}=R_i\hat i`,real(v.Ri)&&T`R_i=${math(v.Ri,'V/A')}`),p('Keep the current reference on the same side of the transformer as the sense gain. The comparator sees the sensed voltage plus the compensating ramp.')];
      case 'chain':return [p('A series resistance and inductance create a zero. A lightly loaded RC sense filter creates a pole. Matching their time constants cancels the frequency dependence in this idealized ratio.'),equation(T`\frac{\hat v_{\rm pins}}{\hat i}=\frac{R_s+sL_s}{1+sR_fC_f}`,T`R_f C_f=\frac{L_s}{R_s}`),
        tbl([['Sensor time constant',show(v.taus,'s')],['Filter time constant',show(v.tauf,'s')]]),
        p('The sensor is the winding itself for DCR sensing. Input loading, amplifier bandwidth and sampling can still affect the comparator voltage.')];
      case 'slopes':case 'ramp':return [fold('How a timing error propagates',p('Consider an ideal continuous-current peak controller with a linear ramp and fixed command. A positive starting error in the sensed voltage advances the trip, reducing the on-time. The changed interval converts the rising slope into a falling one.'),equation(T`\delta t=-\frac{\delta v_n}{S_n+S_e}`,T`\frac{\delta v_{n+1}}{\delta v_n}=1-\frac{S_n+S_f}{S_n+S_e}`),p('Here Sₙ and S_f are positive slope magnitudes. Requiring an absolute ratio below one gives the following boundary for this simplified case.'),equation(T`S_e>\frac{S_f-S_n}{2}`),p('Use the actual sampled model when a transformer, sense filter, delay, discontinuous operation or magnetic coupling changes this simple cycle map.'))];
      case 'parts':{
        if(v.amp==='opto')return [p('The optocoupler sees both a fast LED current path and a slower reference correction. The integrator and the direct path meet near the zero set by the upper divider resistor and compensation capacitor.'),equation(T`f_z=\frac1{2\pi R_u C_1}`,T`=${math(1/(2*pi*v.Ru*v.C1),'Hz')}`)];
        const fz=1/(2*pi*v.R2*v.C1),fp=fz*(v.C1+v.C2)/v.C2,gm=v.amp==='gm'||v.amp==='gmf',scale=1/((gm?v.kd:1)*((v.amp==='gm'?0:v.R1)+(gm?1/(P.betaOf(v)*v.gm):0)));
        return [p('The amplifier drives a series R₂–C₁ branch in parallel with C₂. Low frequencies see an integrator, the resistor creates a zero, and a nonzero C₂ rolls off the gain again.'),
          equation(T`Z_c(s)=\frac{1+sR_2C_1}{s(C_1+C_2)+s^2R_2C_1C_2}`),
          sub('From the selected components'),
          equation(T`f_z=\frac1{2\pi R_2 C_1}`,T`=\frac1{2\pi(${math(v.R2,'Ω')})(${math(v.C1,'F')})}=${math(fz,'Hz',5)}`),
          v.C2>0&&equation(T`f_p=\frac{C_1+C_2}{2\pi R_2 C_1 C_2}`,T`=${math(fp,'Hz',5)}`),
          fold('Derive the compensator transfer function',p('Add the branch admittances and divide injected current by the sum to obtain the impedance above.'),equation(T`Y_c(s)=\frac{sC_1}{1+sR_2 C_1}+sC_2`),
            p('With the negative-feedback sign handled at the summing node, the compensator gain is proportional to this impedance. This expression excludes any separately modeled delay.'),
            equation(T`A(s)=k Z_c(s),\qquad k=`+(v.amp==='gm'?T`\frac{\beta g_m}{k_d}`:v.amp==='gmf'?T`\frac1{k_d(R_1+1/(\beta g_m))}`:T`\frac1{R_1}`),T`k=${math(scale,'S')},\quad\omega_I=${math(scale/(v.C1+v.C2),'rad/s')}`),
            gm&&p('β is the feedback ratio used by the amplifier, including any fast-path scaling in the divider. The command gain includes the internal divider k_d.'))];
      }
      case 'plant':return [
        p('Hold the voltage command fixed to isolate the load and line responses. Then perturb the command while holding input and load disturbances at zero to find the control path. The current loop remains active.'),
        equation(T`\hat v_o=G_{vc}\hat v_c+G_{vg}\hat v_g-Z_o\hat i_{\rm load}`),
        modelLesson(x),
        fold('From an averaged model to a switching model',
          p('The pocket model uses averaged switches, sampling gain and fixed feedforward coefficients. The refined model makes those coefficients frequency dependent. Both rely on the operating mode and topology.'),
          p('The switched model linearizes the periodic orbit. A cycle maps the state perturbation to its value one period later. For a sinusoidal input, substitution gives the frequency-domain state.'),
          equation(T`\hat x_{n+1}=M\hat x_n+B(s)\hat u_n`,T`\hat x=(e^{sT}I-M)^{-1} B(s)\hat u`),
          p('Here T is the repeat period. The output still has to be evaluated across the switching intervals. This is a small-signal result for the modeled circuit. Large steps can hit duty or current limits.')),reducedBlocks(x,fold)];
      case 'loop':return [
        p('Crossover occurs at unity loop magnitude. The signed loop T has critical phase −180°. Raw return R = −T has critical phase 0°. The two differ by 180° with identical gain and stability margins.'),
        equation(T`|T_v(j2\pi f_c)|=1`,T`{\rm PM}=180^\circ+\angle T_v(j2\pi f_c)`),
        metrics(x),
        fold('Why a DC-aligned curve starts at 180°',p('A Type II compensator integrates. As frequency tends to zero, signed phase approaches −90° and raw phase approaches +90°. The DC 180° view adds the same offset to the curve and its critical phase. For the integrator the critical line is +90°. A finite positive DC loop instead gives a raw return of +180° and a critical line of 0°.'),
          equation(T`\phi_{plot}(f)=180^\circ+\angle T(f)-\angle T(0^+)`,T`\phi_{crit}=-\angle T(0^+)`),
          p('The limit is estimated below the plotted band. A logarithmic axis cannot include 0 Hz. Select Return or Signed T in Circuit to read the physical probe phase.')),
        fold('Which response should I use?',p('Use Tᵥ for compensator design. Tₘ is the analyzer ratio with a small series source before the PWM command. The return to the divider instead probes the sensed output before it enters the divider. A separate droop path can stay active around that injection and alter the measured response.'),
          UI.wbButton('Compare injections',()=>UI.injections(),'.btn.slim')),
        fold('Why a Bode and a sampled margin can differ',p('The Bode margin reads the gain at a negative-real-axis crossing of the selected loop response. The sampled gain margin scales the compensator until a cycle multiplier reaches the unit circle.'),
          equation(T`{\rm GM}_{\rm Bode}=-20\log_{10}|T(j2\pi f_{180})|`),
          equation(T`\delta x_{n+1}=M\delta x_n,\quad \rho(M)<1`),
          p('A multiplier reaching −1 signals period doubling. The analyzer response and the sampled-cycle stability limit can differ near half the clock frequency.'))];
      case 'diagram':return [
        p('Trace a disturbance from its injection point to the output. Follow the feedback path back to the summing node. A hat denotes a perturbation. Select a block for its transfer function or numerical gain.'),
        x.detail?diagram(x):p(x.loopError||x.loop?.why||'A valid operating point is required to draw the diagram.'),
        p('The diagram follows the hand model at this operating point. Open Control diagram to inject a signal or examine a loop cut.')];
      case 'step':return [
        p('At the load, current from the upstream path must supply the load and the capacitor network. The network supplies the difference before the upstream current can rise.'),
        equation(T`i_C=i_{\rm feed}-i_{\rm load}`),
        fold('Separate charge loss and series voltage drop',p('For one series RLC branch, integrate the current change for the capacitive term. Resistance responds to the instantaneous current and inductance to its slope.'),equation(T`\Delta v=R\Delta i+L\frac{d\Delta i}{dt}+\frac1C\int_0^t\Delta i\,dt`),
          p('For a linear current edge, the voltage from series inductance scales as LΔI divided by the edge time. A zero-duration edge gives no finite ESL spike. Parallel branches share the transient according to their impedances.')),
        tbl([['Load change',show(v.dI,'A')],['Voltage allowance',show(v.dV,'V')],['Ripple allowance, p-p',show(v.dR,'V')],v.tI>0&&['Full edge time',show(v.tI,'s')]]),
        v.two&&p('Use the current after the second inductor for the final load. The first capacitor responds to a different current imbalance.')];
      case 'filter':{
        const f=P.filterOf(kind,R,d.extra.filter||{})?.v;
        return [p('A converter drawing nearly constant power takes less input current as input voltage rises. Differentiating at fixed input power gives a negative incremental resistance.'),
          equation(T`i_g=P/v_g,\quad r_{\rm in}=\left(\frac{d i_g}{d v_g}\right)^{-1}=-\frac{V_g^2}{P}`),
          f&&[sub('Low-line sizing'),rowSet([{l:'Rin',t:T`\frac{{Vg1}^2}{{Pmax}}`,note:'magnitude'}, {l:'Zg',t:T`\sqrt{\frac{{Lg}}{{Cg}}}`},{l:'Zpk',t:T`\frac{{Zg}^2}{{RLg}+{Rcg}}`,note:'undamped estimate'},{l:'Zw',t:T`\frac{{Rin}}{3}`,note:'damping objective'}],f)],
          p('The one-third target is a screening rule. Check the filter output impedance against the converter input impedance over frequency and verify the stability of the combined system.')];
      }
      case 'worst':return [
        p('Component spreads, environmental drift, line and load can move the design in different directions. Evaluate the same physical parts at each operating point. Re-sizing at every corner would compare different designs.'),
        equation(T`\Delta y\simeq\sum_k\frac{\partial y}{\partial x_k}\Delta x_k`),
        p('Linear sensitivity gives a local estimate. A root-sum-square combination assumes independent contributions. Correlated shifts and simultaneous extremes can be larger.'),
        fold('Check the weak corners',p('Inspect phase margin, sampled gain margin and the transient separately. Their worst cases can occur in different units. Review any missing operating points or mode changes before relying on the search.'),p('A finite search can miss an interior extremum. Re-run it after changing parts, temperature assumptions or tolerances.'))];
      case 'verification':return [
        p('Choose A or B directly on the schematic. Open SIMPLIS and compare the selected circuit. Match input voltage, load, clock, compensation, current sensing and the periodic operating point before comparing frequency responses.'),
        equation(T`T_m=-\frac{\hat v_{\rm CA}}{\hat v_{\rm C}}`),
        p('A measures the command return. The buffered reference uses −VCA/VC. B measures the feedback input using OUT, V1 or FBM over FBT. The embedded Renesas AC model injects at the divider. Match the tap first and the probe sign second. DC 180° is a display reference only. Imported data and the comparison CSV use physical probe conventions.'),
        X&&UI.W?.tm?.x===X&&tbl([[UI.W.tm.cross?.length>1?'First Tₘ crossover':'Tₘ crossover',show(UI.W.tm.fx,'Hz',5)],[UI.W.tm.cross?.length>1?'Least Tₘ phase margin':'Tₘ phase margin',show(UI.W.tm.pm,'°')],UI.W.tm.cross?.length>1&&['Tₘ margin frequency',show(UI.W.tm.fpm,'Hz',5)],UI.W.tm.gm&&['Tₘ Bode gain margin',show(UI.W.tm.gm.db,'dB')],['Sampled gain margin',X.stable?show(X.gm,'dB'):'Unstable orbit']]),
        note('Read the same margin',p('Use the selected loop comparison to import a trace and compare its Bode gain margin. The dashboard presents the sampled stability limit.')),
        p('For an as-built export, inspect the device, timing and parasitic assumptions in the export notes. They can alter both the bias and the measured response.')];
      default:return [];
    }
  }
  function loadPort(v,fold){
    return [
      fold('Derive both current-to-voltage paths',
        p('Define the branch between nodes by $Z_f=R_{Lf}+sL_f$. A controlled source injects $\\hat i$ at node 1. A positive disturbance $\\hat i_d$ draws extra current at the load. Let $Y_1=1/Z_1$ and $Y_2=1/Z_2+Y_L$, where $Y_L$ is incremental load admittance.'),
        equation(T`\hat i_f=\frac{\hat v_1-\hat v_2}{Z_f}`),
        p('Apply Kirchhoff’s current law at each capacitor bank.'),
        equation(T`\hat i=Y_1\hat v_1+\hat i_f`,T`\hat i_f=Y_2\hat v_2+\hat i_d`),
        p('Eliminate the branch current and collect the common denominator. It has units of siemens.'),
        equation(T`D_Y=Y_1+Y_2+Z_fY_1Y_2`),
        equation(T`\hat v_1=\frac{(1+Z_fY_2)\hat i-\hat i_d}{D_Y}`,T`\hat v_2=\frac{\hat i-(1+Z_fY_1)\hat i_d}{D_Y}`),
        p('With the disturbance set to zero, the expressions give both transfer functions. Their ratio is the attenuation from node 1 to node 2.'),
        equation(T`\frac{\hat v_1}{\hat i}=\frac{1+Z_fY_2}{D_Y},\quad\frac{\hat v_2}{\hat i}=\frac{1}{D_Y}`,T`\frac{\hat v_2}{\hat v_1}=\frac{1}{1+Z_fY_2}`)),
      fold('Close the loop at either capacitor bank',
        p('For intuition, treat the controlled power stage as an ideal current source. Combine the compensator and current command path into $G(s)$ in A/V. The two sensing weights are $H_1(s)$ and $H_2(s)$. Hold the reference fixed.'),
        equation(T`\hat i=-G(H_1\hat v_1+H_2\hat v_2)`),
        p('Substituting into both node equations gives the impedance at the load.'),
        equation(T`Z_{\rm out}=-\frac{\hat v_2}{\hat i_d}`,T`=\frac{1+Z_f(Y_1+GH_1)}{D_Y+G[H_1(1+Z_fY_2)+H_2]}`),
        p('With feedback from node 1 alone and high gain, the regulator holds that node quiet. The inductor and its resistance remain between the regulated point and the load.'),
        equation(T`H_2=0,\quad Z_{\rm out}\longrightarrow\frac{Z_f}{1+Z_fY_2}`),
        p('With feedback from node 2 alone, large loop gain drives the load impedance toward zero at low frequency. Near resonance the additional phase can cost stability. Split sensing can correct low-frequency error at the load while sensing fast changes at node 1.'),
        p('These limiting cases neglect droop, current-source output admittance, delay and sampling. Use the regulated impedance curve and switching simulation for the fitted design.'))];
  }

  function twoStage(v){
    return [
      sub('What the load sees'),
      p('Call the first shunt bank Z₁ and all final shunt branches, including damping, Z₂. Hold the upstream current source fixed and remove the external load. From the load, the route through the filter inductor and Z₁ sits in parallel with Z₂.'),
      equation(T`Z_{\rm pass,load}=Z_2\parallel\left(R_{Lf}+sL_f+Z_1\right)`),
      p('The load impedance budget still comes from the load. The extra resonance changes where to look for peaks. Check below crossover too, especially when sensing ahead of the inductor.'),
      v.amp==='opto'?p('The TL431 and LED paths can sense different nodes. Check both paths on the control diagram.'):v.fb==='first'?equation(T`\Delta V_{\rm DCR}=R_{Lf}\Delta I`,T`=${math(v.RLf*v.dI,'V')}`):p(v.fb==='split'?'Split feedback takes the DC correction from the load and a fast component from the first bank.':'Sensing at the load includes the additional phase of the LC stage in the loop.')];
  }
  function rowSet(rows,w){
    return rows.map(r=>{
      try{
        const node=h('div.ln-row',{html:UI.eq(r,w)});
        if(!node.querySelector('.katex-error'))return node;
      }catch(e){ /* Keep a symbolic reading when a limit prevents evaluation. */ }
      return h('div.ln-row',h('span',{html:UI.sym(r.l)}),' · Value unavailable at this point');
    });
  }
  function diagram(x){
    const host=h('div.ln-map');
    const build=()=>{
      const w=host.clientWidth; if(!w||!host.isConnected||host.firstChild)return;
      const map=new UI.LoopMap(host,key=>x.jump?x.jump('block-'+key):UI.learnBook('block-'+key));
      map.info=x.detail.info;map.set(x.loop,null,null,!!host.closest('.ln-paper'));
    };
    host.lnDraw=build;requestAnimationFrame(build);return host;
  }
  const related={
    overview:['duty','clock','loop'],clock:['fit-clock','delay','duty','ind'],cap:['impedance','second','step','block-Z','loop'],
    impedance:['cap','second','step','loop'],second:['impedance','block-Yf','block-Zb','loop'],
    ind:['block-Il','slopes','fast','cap'],sense:['chain','reset','slopes','block-Ri'],chain:['fit-filter','sense','slopes'],
    ramp:['slopes','block-Fm','sense'],parts:['amp','zp','block-A','loop'],amp:['parts','block-A','loop'],
    loop:['plant','diagram','verification','worst'],plant:['block-Z','loop','diagram'],verification:['loop','diagram','impedance'],
    step:['fast','cap','impedance','second'],filter:['loop','plant'],worst:['loop','step','verification']
  };
  function render(x,item,mode){
    const {obj,w,sym,category,id,page,title}=item;
    const paper=mode==='print',side=mode==='side',block=id.startsWith('block-'),fit=id.startsWith('fit-');
    const art=h('article.ln-lesson'+(side?'.ln-side':''),{'data-topic':id});
    const fold=(title,...children)=>h('details',{open:!side},h('summary',title),children);
    const link=(k,title)=>button(title||x.index[k].title,()=>x.jump?x.jump(k):UI.learnBook(k));
    const jump=(page,label)=>button(label,()=>{
      document.querySelector('dialog.ln-book[open]')?.close();
      if(block&&page==='diagram')UI.jumpBlock=id.slice(6);
      UI.go(page);
    });
    const meta=h('div.ln-meta',h('span',category),obj.ref&&h('span',{html:UI.ref(obj.ref)}));
    art.append(meta,h('h3',title));
    if(obj.pin)art.append(h('div.ln-chip',(obj.chip==='g'?x.v.ig:x.v.ic)+'  ·  '+obj.pin));
    if(block)art.append(h('div.ln-chip','Selected bias  ·  '+S(x.pt.Vg,'V')+'  ·  '+S(x.pt.Io,'A')));
    if(block&&obj.text)art.append(p(obj.text));
    if(!block)art.append(h('div.ln-explain',narrative(x,id,fold,mode)));
    if(obj.tex)art.append(equation(obj.tex));
    if(obj.why){
      if(!fit)art.append(sub('Sizing  ·  '+S(x.v.Vg1,'V')+' to '+S(x.v.Vg2,'V')+'  ·  '+S(x.v.Io,'A')+' full load'));
      art.append(p(obj.why));
    }
    if(obj.rows?.length)art.append(...rowSet(obj.rows,w));
    if(obj.gives?.length)art.append(sub('From the fitted parts'),...rowSet(obj.gives,w));
    if(obj.after?.length)art.append(...rowSet(obj.after,w));
    if(obj.note)art.append(p(obj.note));
    if(obj.second)art.append(fold('Follower controller',p(obj.second.why),rowSet(obj.second.rows||[],w)));
    if(obj.box)art.append(note(({watch:'Watch for',plain:'Physical meaning',key:'Design implication'})[obj.box[0]]||'Design note',p(obj.box[1])));
    const data=item.keys.filter(k=>real(x.v[k])&&P.SYM[k]);
    if(data.length)art.append(sub('Selected values'),tbl(data.map(k=>[h('span',h('span',{html:UI.sym(k)}),'  ·  '+P.SYM[k][2]),show(x.v[k],P.SYM[k][1])])));
    if(sym.length&&mode!=='print')art.append(fold('Symbols and values',tbl(sym.map(k=>[h('span',h('span',{html:UI.sym(k)}),'  ·  '+P.SYM[k][2]),show(w[k],P.SYM[k][1])]))));
    if(paper)return art;
    const links=[...new Set([...(obj.fits||[]).map(k=>'fit-'+k),...(related[id]||[]),...(block?['diagram','loop']:[])])].filter(k=>x.index[k]);
    const actions=h('div.ln-actions');
    if(side)actions.append(button('Read in notebook',()=>UI.learnBook(id)));
    const go=UI.pages.find(q=>q.id===page);
    if(go)actions.append(jump(page,'Open '+(UI.pageLabel?UI.pageLabel(go):go.title)));
    if(page!=='diagram'&&x.detail)actions.append(jump('diagram','Control diagram'));
    if(page!=='impedance'&&['cap','second','step','block-Z'].includes(id)&&UI.pages.some(q=>q.id==='impedance'))actions.append(jump('impedance','Impedance'));
    art.append(actions);
    if(!links.length&&x.index.diagram)links.push('diagram','overview');
    if(links.length)art.append(h('div.ln-links',sub('Related topics'),links.map(k=>link(k,x.index[k].title+'  →'))));
    return art;
  }
  const empty=()=>h('article.ln-lesson',sub('Choose a valid design'),h('p',UI.R?.err||'Open a converter to see its design notebook.'),button('Requirements',()=>UI.go('need')));
  UI.learnPanel=key=>{
    const x=context();if(!x)return empty();
    return render(x,lookup(x,key),'side');
  };
  const normalize=s=>s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9α-ω]+/g,'');
  UI.learnBook=key=>{
    if(UI.S.design)UI.comparePoint();
    const old=document.querySelector('dialog.ln-book[open]');if(old)old.close();
    let x=context();if(!x){UI.dialog('Design notebook',empty(),button('Close',ev=>ev.target.closest('dialog').close()));return;}
    let entry=lookup(x,key),printed=false,refresh;
    const reader=h('div.ln-reader',{tabindex:'-1'}),nav=h('div.ln-toc'),filter=h('input.ln-search',{type:'search',placeholder:'Search topics or symbols','aria-label':'Search notebook'}),
      noteBar=h('div.ln-hint'),printArea=h('div.ln-paper'),toc=h('div.ln-index',filter,noteBar,nav);
    const bar=h('div.ln-bar',h('strong','Design notebook'),h('span.ln-bias',x.K.short+'  /  '+show(x.pt.Vg,'V')+'  ·  '+show(x.pt.Io,'A')),
      button('Show on circuit',()=>{book.close();if(UI.learnLocate)UI.learnLocate(entry.part,entry.id);else UI.go(entry.page);}),
      button('Print / PDF',()=>{prepare();window.print();}),button('Close',()=>book.close()));
    const book=h('dialog.ln-book',{'aria-label':'Design notebook'},bar,h('div.ln-body',toc,reader),printArea);
    const open=(k,focus=true)=>{
      entry=lookup(x,k);
      const by=i=>x.list[entry.pos+i],move=i=>by(i)&&button((i<0?'←  ':'')+by(i).title+(i>0?'  →':''),()=>open(by(i).id));
      reader.replaceChildren(render(x,entry,'book'),h('div.ln-turn',move(-1),move(1)));
      reader.scrollTop=0;
      if(filter.value&&!nav.querySelector('button[data-id="'+entry.id+'"]')){filter.value='';search();}
      nav.querySelectorAll('button').forEach(a=>a.setAttribute('aria-current',a.dataset.id===entry.id?'page':'false'));
      if(focus)reader.focus({preventScroll:true});
      const row=nav.querySelector('[aria-current="page"]');
      if(row){if(row.offsetTop<nav.scrollTop||row.offsetTop+row.offsetHeight>nav.scrollTop+nav.clientHeight)nav.scrollTop=row.offsetTop-nav.clientHeight*.35;
        if(row.offsetLeft<nav.scrollLeft||row.offsetLeft+row.offsetWidth>nav.scrollLeft+nav.clientWidth)nav.scrollLeft=row.offsetLeft;}
    };
    const search=()=>{
      const s=normalize(filter.value);
      const hits=x.list.filter(q=>!s||normalize(q.search).includes(s));
      noteBar.textContent=hits.length===0?'No matching topic':hits.length+' topic'+(hits.length>1?'s':'');
      nav.replaceChildren();let cat='';
      for(const q of hits){
        if(q.category!==cat)nav.append(h('div.ln-category',cat=q.category));
        const b=button(q.title,()=>open(q.id));b.dataset.id=q.id;b.setAttribute('aria-current',q.id===entry.id?'page':'false');nav.append(b);
      }
    };
    filter.addEventListener('input',search);
    filter.addEventListener('keydown',ev=>{
      if(ev.key==='Enter'){
        const hits=[...nav.querySelectorAll('button')],s=normalize(filter.value);
        (hits.find(b=>normalize(b.dataset.id)===s)||hits.find(b=>normalize(b.textContent).includes(s))||hits[0])?.click();
      }
    });
    const prepare=()=>{
      if(printed||!book.open)return;printed=true;
      const printCtx=UI.ready()&&!x.X?context():x;
      const header=h('div.ln-cover',h('h2','Design notebook'),h('strong',x.d.name),h('p',x.K.name+'   /   '+show(x.pt.Vg,'V')+' input   /   '+show(x.pt.Io,'A')+' load'),
        h('p','Section and equation numbers refer to the Peak Current-Mode Control Pocketbook. Sizing uses the specified line and load range. Operating-point results use the selected input and load.'));
      printArea.replaceChildren(header,...printCtx.list.map(q=>render(printCtx,q,'print')));
      printArea.classList.add('ln-prepare');
      printArea.querySelectorAll('.ln-map').forEach(m=>m.lnDraw());
      const shrink=[];
      for(const formula of printArea.querySelectorAll('.ln-row .katex-display,.ln-eval,.ln-math>div,.ln-row .nums')){
        if(formula.scrollWidth>formula.clientWidth+1)shrink.push([formula,Math.max(6.5,9*(formula.clientWidth-20)/formula.scrollWidth)+'pt']);
      }
      shrink.forEach(([el,size])=>el.style.fontSize=size);
      printArea.classList.remove('ln-prepare');
    };
    const cleanup=()=>{printed=false;printArea.replaceChildren();};
    window.addEventListener('beforeprint',prepare);window.addEventListener('afterprint',cleanup);
    book.addEventListener('close',()=>{clearInterval(refresh);window.removeEventListener('beforeprint',prepare);window.removeEventListener('afterprint',cleanup);book.remove();});
    x.jump=open;document.body.append(book);book.showModal();search();open(entry.id);
    if(!x.X&&UI.Xold)refresh=setInterval(()=>{
      if(UI.Xold||!book.open)return;
      clearInterval(refresh);const fresh=context();if(!fresh)return;
      const top=reader.scrollTop;x=fresh;x.jump=open;open(entry.id,false);reader.scrollTop=top;
    },220);
    return book;
  };
})();

