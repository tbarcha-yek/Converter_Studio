/* Measurements use one operating point. Labels follow the actual injection
   terminals in 19-simplis.js and the probe plan in 20-sxsch.js. */
(()=>{
 "use strict";
 const U=self.UI,P=self.PCM,h=U.h,B=U.wbButton,S=P.show;
 const fmt=(x,u,n=5)=>!Number.isFinite(x)?'—':u==='dB'?x.toFixed(4).replace('-','−')+' dB':S(x,u,n);
 const deg=x=>Number.isFinite(x)?x.toFixed(2).replace('-','−')+'°':'—';
 const names={Tv:'Tᵥ · Design',Tm:'A · Tₘ',Tdivider:'B · Divider'};
 const entry=(label,body)=>h('div.inj-note',h('b',label),h('span',body));
 const opt=(name,body)=>h('details',h('summary',name),body);
 U.injections=(initial)=>{
   if(!U.R?.v||!U.S.pt)return;
   const v=U.R.v,pt={...U.S.pt},tap=U.injectionState().tap;
   const droop=!!(v.RLLg>0||U.R.op?.opt?.line);
   const where=tap==='FBM'?'FBM blends the load voltage through Rh with the first-stage voltage through Ch. The local divider can load that junction.':
     tap==='V1'?'V1 is before the second inductor. The load voltage can differ from V1 as filter current changes.':
     v.two?'OUT is after the second inductor. Its resonance is in the sensed voltage.':'OUT is the regulated output.';
   let key=names[initial]?initial:names[U.W.cut]?U.W.cut:'Tv',X=null;
   const info=h('div.inj-info'),status=h('p.dim',{role:'status'},'Solving all available measurements at the same bias…');
   const rows=h('tbody'),table=h('table',h('thead',h('tr',['Loop','Crossover','Signed PM','Bode GM','GM frequency'].map(s=>h('th',{scope:'col'},s)))),rows);
   const rule=h('div.inj-rule');
   // Read the same frequency from all exact transfer functions. No phase
   // normalization here, since it could obscure a path-dependent offset.
   const testHz=h('input',{type:'number',step:'any','aria-label':'Test frequency in Hz',inputmode:'decimal'});
   testHz.value=String(Math.min(10000,v.Fs/10));
   const results=h('div.inj-read',{'aria-live':'polite'});
   let exact=null;
   function readAt(){
     U.put(results);
     if(!X||X!==U.X||!U.ready())return;
     const freq=Number(testHz.value);
     if(!(freq>=X.f[0]&&freq<v.Fs/2)){
       results.textContent='Enter a frequency from '+fmt(X.f[0],'Hz')+' to below '+fmt(v.Fs/2,'Hz')+'.';return;
     }
     try{
       if(!exact){
         const {c,comp,opt}=P.build(U.S.design.kind,v,pt);
         exact=c.exact(comp,opt);
       }
       const z=P.jw(freq), body=h('tbody');
       for(const k of Object.keys(names))if(X[k]){
         const r=exact[k](z),signed=r.arg()*180/Math.PI;
         const ph=signed>90?signed-360:signed;
         body.append(h('tr',h('th',{scope:'row'},names[k]),h('td',fmt(20*Math.log10(r.abs()),'dB')),h('td',deg(ph)),h('td',deg(ph+180))));
       }
       results.append(h('table',h('thead',h('tr',['Loop','Gain','Signed T','Return'].map(t=>h('th',{scope:'col'},t)))),body));
     }catch(err){results.textContent='No measurement available at that frequency.'}
   }
   testHz.oninput=readAt;
   const spot=opt('Compare gain and phase at one frequency',[
     h('label.inj-freq','Test frequency',testHz,'Hz'),results,
     h('p.dim','These are the physical phases modulo 360°. Compare the same column across rows. DC alignment can hide a difference between two low-frequency limits.')
   ]);
   spot.ontoggle=()=>{if(spot.open)readAt()};
   const stillCurrent=()=>X?.[key]&&X===U.X&&U.ready();
   const open=B('Show on circuit',()=>{
     if(!stillCurrent())return;
     d.close();
     U.selectInjection(key,()=>{
       if(U.S.page!=='workbench')U.go('workbench');
       if(key!=='Tv')U.showPortMap();
       else{
         if(U.W.zoom)U.W.toggleZoom(U.W.zoom);
         if(!document.querySelector('.lab-measure')?.offsetWidth)document.querySelector('[data-layout="studio"]')?.click();
         document.querySelector('.lab-measure')?.closest('.lab-pane')?.scrollIntoView({block:'nearest'});
       }
     });
   },'.btn.main');
   const connect=B('Use for SIMPLIS',()=>{
     if(!stillCurrent()||key==='Tv')return;
     d.close();U.selectInjection(key,()=>U.goSim());
   },'.btn');
   connect.disabled=true;
   open.disabled=true;
   const d=U.dialog('Compare loop injections',
     h('div.inj-bias',h('b',fmt(pt.Vg,'V')+' in  ·  '+fmt(pt.Io,'A')+' load  ·  '+fmt(v.Fs,'Hz')+' switching'),h('span','Analytical model')),
     h('p','A small AC test signal leaves the DC bias and component values unchanged. Select a loop to see the signal path. The table shows the first falling crossover for each loop.'),
     h('div.inj-table',table),status,info,rule,spot,
     opt('Bode gain margin, sampled stability and droop',[
       entry('Gain crossover and phase margin','The first falling crossing is where |T| falls through 1. Signed PM = 180° + ∠T there, using the continuous phase branch. With several crossings the dashboard can show the least angular clearance at another frequency.'),
       entry('Bode gain margin','At the critical phase, GM = −20 log₁₀ |T|. The table gives the smallest such margin within the stated band. A dash means no crossing was resolved there.'),
       entry('Sampled gain margin','Studio varies the compensator gain until a cycle multiplier reaches the unit circle. T* describes the sampled loop. It has no separate AC injection port. The same design has one sampled stability result across these measurements.'),
       entry('Droop and split sensing','When command injection sees a voltage path T₀ and an additional droop path D, the simple two-path model gives Tcommand ≈ T₀ + D and Tdivider ≈ T₀/(1 + D). That denominator can substantially reduce low-frequency divider gain. The exact buck calculation also includes loading at a split tap.')
     ]),
     opt('Where to put the SIMPLIS probes',[
       entry('Command source','VC = VCA + Vinj. The raw return is VCA/VC. The stage is OUT/VC and the compensator returns VCA from the sense node. The dedicated Tₘ comparison uses the signed probe −VCA/VC.'),
       entry('Divider source','FBT = '+tap+' + Vinj. The raw return is '+tap+'/FBT. With the embedded Renesas controller the power stage is OUT/COMP and the raw compensator is COMP/FBT. Multiply by '+tap+'/OUT if the tap differs from OUT.'),
       entry('What to match','Use the same bias, feedback path, sign, switching frequency and sweep limits. A voltage injection works best when a low output impedance drives a high input impedance. Studio can break the command path or the sensed voltage where both are supported. The buffered reference uses A only. The Renesas AC export uses the divider. Startup has no AC probe.')
     ]),
     opt('Other cuts and disturbances',[
       entry('Duty-cycle cuts','In the reduced control diagram, Tᵢ opens the voltage loop and tests current feedback at the PWM duty signal. Tᵈ cuts the duty path with both feedback paths active. These test a different gain change from a compensator adjustment.'),
       entry('Line, load and reference','Vary the supply to measure line-to-output gain, inject current into the output for impedance, or vary the reference to check tracking. These are disturbance and tracking measurements. Their phases keep their physical signs.')
     ]),
     h('div.row.inj-actions',open,B('Voltage loop',()=>{d.close();U.go('voltage')},'.btn'),connect));
   d.classList.add('inj-dialog');
   d.querySelector('h3').append(B('Close',()=>d.close(),'.btn.slim'));
   function show(){
     for(const b of rows.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.key===key));
     connect.disabled=key==='Tv';connect.title=key==='Tv'?'Select a physical point, A or B, to export.':'';
     const low=X.lowAngle?.[key],axis=Studio.phaseAxis('dc',low);
     const mode=key==='Tv'?'Design loop · Tᵥ':key==='Tm'?'Command injection · Tₘ':'Divider injection · '+tap;
     const path=key==='Tv'?['Command','PWM + stage','Sense + EA','Return']:
       key==='Tm'?['VC','PWM + stage','Sense + EA','VCA']:['FBT','Error amplifier','PWM + stage',tap];
     const detail=key==='Tv'?
       'Studio opens the outer voltage path mathematically while current feedback remains active. Use this loop for compensator design and the dashboard crossover. It has no physical injection source. Select A or B to link the plot and the export. In a switched converter, the fundamental read by an analyzer can differ from this design loop.':
       key==='Tm'?'Insert the source after the error amplifier and before the PWM command. The probe sees the paths that return to the command, including droop when fitted. The buffered Tₘ reference sheet isolates the feedback tap. Selecting A for an embedded controller requires changing the export model.':
       'Insert the source between '+tap+' and the top of the divider, FBT. '+where+' '+(droop?'Droop stays closed around this injection and can change gain, crossover and margins.':'With a single unloaded path and no droop, divider and command responses can coincide.');
     const probe=key==='Tv'?'Analytical cut':key==='Tm'?'Signed Tₘ = −VCA / VC':'Signed T = −'+tap+' / FBT';
     U.put(info,h('div.inj-h',h('b',mode),h('strong',probe)),h('div.inj-path',path.map(a=>h('span',a))),h('p',detail),key==='Tdivider'&&v.amp==='opto'?h('p','For the behavioral optocoupler, B feeds the combined sensing model. A break at just the upper divider resistor in hardware has other parallel paths.'):null);
     const right=axis.fallback?'The limit was unresolved, so the circuit displays the raw return.':
       'The DC 180° view adds '+axis.shift+'° to signed T. Its critical line is '+axis.critical+'°. Read PM from the distance to that line.';
     U.put(rule,entry('Phase reference', (low===-90?'This loop integrates. As frequency approaches zero, signed T approaches −90° and the raw return approaches +90°. ':low===0?'This loop approaches positive real gain. Its raw return approaches +180°. ':'')+right),
       h('p.dim','Return shows ∠(−T) with 0° critical. Signed T uses −180° critical. DC 180° rotates the reference and trace together. Overlaid curves share one rotation. The log axis starts above zero. Use Return or Signed T to match the exported probe.'));
     open.disabled=!X[key]||!!rows.querySelector('button[aria-pressed=true]:disabled');
   }
   const rev=U.projectRevision();
   async function calculate(){
     if(!d.open)return;
     if(rev!==U.projectRevision()){d.close();return}
     if(!U.ready()){
       if(U.Xold){setTimeout(calculate,175);return}
       status.textContent='No solution for this operating point.';return;
     }
     X=U.X;
     const min=X.f[0],max=v.Fs*.499999;
     try{
       const data=await U.run('compareCuts',{kind:U.S.design.kind,v,pt,min,max},'injection-guide');
       if(!d.open||X!==U.X||rev!==U.projectRevision())return;
       if(!X[key]||data.some(r=>r.name===key&&r.error))key='Tv';
       for(const r of data){
         const first=U.loopCrossingRows(r.cross||[]).first;
         const b=B(names[r.name],()=>{key=r.name;show()},'.link');
         b.dataset.key=r.name;
         if(r.error||!X[r.name])b.disabled=true;
         const values=[fmt(first?.f,'Hz'),deg(first?.pm),fmt(r.gm?.db,'dB'),fmt(r.gm?.f,'Hz')];
         rows.append(h('tr',h('th',{scope:'row'},b),r.error?h('td',{colSpan:4},'Unavailable'):values.map(a=>h('td',a))));
       }
       status.textContent=fmt(min,'Hz')+' to just below '+fmt(v.Fs/2,'Hz')+' · '+(X.stable?'Sampled GM '+(X.gm===Infinity?'unbounded in search':fmt(X.gm,'dB')):'Unstable periodic orbit')+
        (X.Tdivider?'':' · This model has no separate analytical divider response.');
       show();if(spot.open)readAt();
     }catch(e){if(d.open)status.textContent='Comparison unavailable. '+e.message}
   }
   calculate();
 };
})();

