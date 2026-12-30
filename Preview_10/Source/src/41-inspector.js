
/* inspector.js — use the same input validation and design history as the detailed pages. */
(()=>{
 'use strict';
 const U=self.UI,P=self.PCM,W=U.W,h=U.h,B=U.wbButton,S=P.show;
 const groups=[
 ['Output capacitor bank','C Rc Lesl Ccer1 ncer Cone Rone Lone nC cap outputCapacitor','stage','cap',''],
 ['Second LC stage','Cf Lf Rcf RLf Cd Rd Cdf Rdf Rh Ch second two','stage','second','att Lf RLf Cf Rcf Cd Rd Cdf Rdf Rh Ch'],
 ['Power inductor','L ind RL','stage','ind','L RL rip'],
 ['Transformer','Np Ns Lm Llk Lr trafo turns transformer','stage','trafo','Np Ns Np2 Ns2 n Lm Llk Lr Rpri Rsec'],
 ['Input supply','Vg Vg1 Vg2 need','need','duty',''],
 ['Output & load','Io Vo load Iom cpl','need','duty','cpl'],
 ['Auxiliary output','I2 C21 V2t','stage','cap','I2 V2t C21 Rc2'],
 ['Current sensing','Rsh Ri Rwi Rfs Cfs Nct Lsh Vct side sense chain current','current','sense','Rsh Lsh Cfs Rfs Rwi Nct Lct Ri Vct fa'],
 ['Feedback divider','Rtop Rbot R1 Vref divider','voltage','amp','Rtop Rbot R1 Vref'],
 ['Error amplifier & compensation','C1 C2 R2 gm amp fx kz parts comp voltage','voltage','parts','R1 R2 C1 C2 gm Vref kd fx kz'],
 ['Slope compensation','Se Rslp Qpt ramp','current','ramp','Rslp Se Qpt'],
 ['Oscillator & timing','Fs clock Rosc N','need','delay','Rosc td tb'],
 ['Power switches','switches Vsw Rdh','stage','duty','Vsw Rdh Vsd rsd Rpri Rsec Dmax'],
 ['Output rectifiers','rectifiers rect VF','stage','turns','VF rF Vsd rsd tsr'],
 ['Gate drive','driver gates delay td tb','real','delay','tdu tdl Rdu Rdl Vdr Cbt Cpv Rgu Rgd Rgl Rgk td tb'],
 ['Clamp network','Ccl Rcl clampc','stage','clampc','Ccl Rcl Cd Rd'],
 ['Optocoupler feedback','CTR RLED Ru','voltage','parts','RLED Ru CTR R1 R2 C1 C2'],
 ['Controller','controller loop diagram plant map','diagram','amp','Vref gm Rosc Rslp td tb fx'],
 ['Load transient','step tI','step','fast','tI'],
 ['Impedance','impedance','impedance','cap','']
 ];
 const normalize=k=>U.S.design.kind==='clamp'&&['Cd','Rd'].includes(k)?'clampc':k;
 const group=k=>groups.find(q=>q[1].split(' ').includes(normalize(k)))||[P.SYM[k]?.[2]||'Power stage',k,'stage',k,k];
 function overview(key,tab){
   const v=U.R.v,d=U.S.design;let rows=[];
   const facts=ks=>ks.split(' ').forEach(k=>{if(Number.isFinite(v[k])&&P.SYM[k])rows.push([P.SYM[k][2],U.show(k,v[k],4)])});
   if(tab==="cap"&&key==="Ccer1"&&!(v.ncer>0))return null;
   if(tab==="cap"&&key==="Ccer1"&&v.ncer>0){
     rows=[['Ceramics',S(v.Ccer,'F',4)],['Bank ESR',S(v.Rcer,'Ω',4)],['Bank ESL',S(v.Lcer||0,'H',4)]];
   }else if(tab==='cap'&&key!=='C21'){
     rows=[['Main bank',S(v.C,'F',4)],['ESR',S(v.Rc,'Ω',4)]];
     if(v.Lesl>0)rows.push(['ESL',S(v.Lesl,'H',4)]);
     if(v.Rc>0)rows.push(['ESR zero',S(1/(2*Math.PI*v.Rc*v.C),'Hz',4)]);
     
   }else if(d.kind==='buck' && (tab==='ind' || tab==='second' && v.two) && U.R.op?.c){
     const q=P.inductorLosses(v,U.S.pt,U.R.op.c);
     rows=tab==='ind'?[['DC drop / phase',S(q.drop,'V')],['Copper / phase',S(q.phase,'W')]]:
       [['Filter DC drop',S(q.filterDrop,'V')],['Filter copper · DC',S(q.filter,'W')]];
     if(v.N>1 || v.two)rows.push(['All windings',S(q.total,'W')]);
   }else if(key==='controller' ||key==='loop')rows=[['Controller',v.ic||'Generic'],['Switching',S(v.Fs,'Hz')]];
   else if(key==='driver'||key==='switches')rows=[[key==='driver'?'Gate driver':'MOSFET',key==='driver'?(v.ig||'Generic'):(v.iq||'Generic')]];
   else facts(({ind:'Ipk dIL',trafo:'n Lm',sense:'Ri fa',ramp:'Se',parts:'fx wzc wpc',second:'Lf Cf',fast:'dV dI',delay:'td tb',amp:'Vo Vref'})[tab]||'Vo Io');
   return rows.length?h('div.wb-facts',rows.map(([n,a])=>h('div',h('small',n),h('b',a)))):null;
 }
 function edit(key){
  const d=U.S.design,v=U.R.v,all=P.steps(d.kind,v),steps=Object.values(all).flat(),[title,,page,id,fields]=group(key);
  const ceramics=key==='Ccer1'&&P.lists(d.kind),section=h('div.wb-edit'),isCap=key!=='C21'&&id==='cap',isSecond=id==='second';
  const capHead=h('div.wb-facthost'),head=h('div.wb-title',h('small',({C:'COUT',Ccer1:'MLCC',Io:'LOAD',Vg:'VIN',N:'Phases',RL:'DCR',Rwi:'DCR',Rsh:'Rs'})[key]||W.label?.split(' · ')[0]||key),
    h('h2',ceramics?'Ceramic capacitor bank':title),
    B('Find part',()=>U.findItem('parts'),'.cs-find-part','Choose a component on the circuit'));
  section.append(head,capHead);
  U.follow(()=>U.put(capHead,overview(key,id)));
  const st=steps.find(s=>s.id===id), row=ks=>h('div.fields',ks.map(k=>U.field(k))),allowed=k=>k&&U.R.keys?.includes(k)&&P.SYM[k]&&typeof v[k]==='number';
  let keys=[],spec=[],picks=[];
  if(isCap){
    function quantity(k,caption){
      const el=U.field(k),add=(step,t)=>B(step>0?'+':'−',()=>{
         const next=U.R.v[k]+step;if(!P.refuse(k,next))U.set(k,next)
      },'',t+' '+caption.toLowerCase());
      const minus=add(-1,'Decrease'),plus=add(1,'Increase');
      for(const b of [minus,plus])b.setAttribute('aria-label',b.title);
      U.follow(()=>{minus.disabled=!!P.refuse(k,U.R.v[k]-1);plus.disabled=!!P.refuse(k,U.R.v[k]+1)});
      el.querySelector('label').textContent=caption;
      el.querySelector('.in').prepend(minus);el.querySelector('.in').append(plus);
      el.classList.add('wb-quantity');return el;
    }
    if(ceramics){
      section.append(quantity('ncer','Ceramic quantity'),row(['Ccer1','Rcer1','Lcer1'].filter(allowed)));
      if(v.ncer===0)section.append(h('p.dim','This bank is disabled. Increase the quantity to add ceramic capacitors.'));
      section.append(B('Edit main output bank →',()=>U.wbSelect('C'),'.link.cs-bank-switch'));
    }else{
      if(P.hasBank(d.kind))section.append(U.bankSelect(v.bank||'',U.useBank,'Single equivalent capacitor'));
      if(v.bank){
        section.append(quantity('nC','Main bank quantity'));
        keys.push(...(v.bank==='own'?['Cone','Rone']:[]),'Lone');
      }else keys.push('C','Rc','Lesl','tc');
      const valid=[...new Set(keys.filter(allowed))];
      if(valid.length)section.append(row(valid));
      if(P.lists(d.kind)){
        const link=B('',()=>U.wbSelect('Ccer1'),'.cs-bank-switch');
        U.follow(()=>{const r=U.R.v;link.textContent=r.ncer>0?'Edit ceramics  ·  '+r.ncer+' × '+S(r.Ccer1,'F')+' →':'+ Add a ceramic bank'});
        section.append(link);
      }
    }
    if(P.lists(d.kind)&&allowed('tI'))section.append(h('details.wb-more',h('summary','Load rise time'),row(['tI'])));
    const q=steps.find(s=>s.id==='second')?.picks?.find(p=>p.key==='two');
    if(q)section.append(h('div.wb-sub',h('b','Output filter'),U.pick(q),v.two?B('Inspect LC stage →',()=>U.wbSelect('Lf'),'.link'):null));
    section.append(B('Plot capacitor impedances →',()=>U.go('impedance'),'.btn.main.wb-whole'));
    keys=[];
  }else{
    if(id==='second'||id==='sense'||id==='amp'||key==='controller'||key==='rectifiers'||key==='switches')picks=(st?.picks||[]).slice();
    if(['controller','driver','switches','rectifiers','Fs','N'].includes(key))picks.push(...steps.flatMap(q=>q.picks||[]).filter(q=>['N','rect'].includes(q.key)));
    if(id==='parts')picks.push(...(steps.find(q=>q.id==='amp')?.picks||[]));
    const seen=new Set();for(const pick of picks)if(!seen.has(pick.key)){section.append(U.pick(pick));seen.add(pick.key)}
    keys=fields.split(' ');
    if(key==='Vg'||key==='Vg1'||key==='Vg2'||key==='need')spec=['Vg1','Vg2','Fs'];
    if(['Io','Vo','load','Iom','need'].includes(key))spec.push('Vo','Io','Iom','dI','dV','dR');
    if(key==='Fs'||key==='controller')spec.push('Fs');
    if(key==='step')spec.push('dI','dV');
    if(spec.length)section.append(h('div.fields',spec.map(k=>U.specField(k))));
    if(id==="ind"||isSecond)U.coilButton(section,isSecond?"Lf":"L");
    if(isSecond&&!v.two)keys=[];
    if(isSecond)keys=keys.filter(k=>!['Cd','Rd','Cdf','Rdf'].includes(k)||P.dampOf(d.kind==='clamp').includes(k));
    if(id==='clampc'&&d.kind!=='clamp')keys=keys.filter(k=>!['Cd','Rd'].includes(k));
    if(key==='controller'||key==='driver'||key==='switches')section.append(B(v.ic?'Change fitted parts →':'Choose real parts →',()=>U.go('real'),'.btn.wb-whole'));
    if(!fields&&st)keys=[...st.keys,...(st.more||[])];
    if(!spec.length&&allowed(key)&&!keys.includes(key)&&!picks.some(q=>q.key===key))keys.unshift(key);
    if(v.side==='winding' && id==='ind')keys=keys.map(k=>k==='RL'?'Rwi':k);
    const valid=[...new Set(keys.filter(allowed))];if(valid.length)section.append(row(valid));
    if(id==='ind' && Number.isFinite(v.RL))section.append(h('p.dim',v.side==='winding'?
      'This DCR sets copper loss and filter matching. The amplifier gain follows the requested V/A in generic designs.':
      'Enter winding copper only at operating temperature. Use 0 for an ideal inductor. Studio adds a separate inline shunt automatically.'));
    if(id==='ind' && v.two)section.append(B('Edit second-stage DCR →',()=>U.wbSelect('Lf'),'.link'));
    if(!valid.length&&!spec.length&&!picks.length)section.append(h('p.dim','This device follows the selected topology. Use the detailed design page to inspect its model and operating limits.'));
    if(id==='sense' && (d.kind==='buck'||P.shunted(v))){
      const note=h('p.dim');section.append(note);
      U.follow(()=>{
        const u=U.R.v;
        note.textContent=P.electrical.senseNote(d.kind,u,'model');
        if(u?.ic && P.shunted(u) && u.side!=='winding'){
          const {shunt}=P.electrical.buckSense(u,'built');
          const drop=U.S.pt.Io*shunt/(u.N||1);
          note.textContent+=' At equal current sharing the shunt drops '+P.show(drop,'V')+' per phase.';
        }
      });
    }
    if(isSecond)section.append(B('Impedance at the load →',()=>U.go('impedance'),'.btn.wb-whole'));
  }
  section.append(h('div.wb-linkrow',B('ƒx   Explain this',()=>{W.eq=true;W.topic=key;W.pin=null;W.reselect()},'.link'), B('Open '+(U.pages.find(q=>q.id===page)?.title||page)+' →',()=>U.go(page),'.link')));
  return section;
 }
 U.wbPanel=host=>{
  const body=h('div.wb-content'),tools=h('div.wb-tabs'),sub=h('div.wb-return');
  host.append(tools,sub,body);
  const values=B('Values',()=>mode(false)),eq=B('ƒx   Equations',()=>mode(true)),pin=B(U.wi('pin'),()=>{W.pin=W.pin?null:W.topic;W.topic=W.pin||W.part;paint(true)},'.wb-pin','Pin this equation while selecting components');
  const read=B([U.wi('book'),'Notebook'],()=>U.learnBook(W.pin||W.topic||W.part),'.wb-nb');
  tools.append(values,eq,pin,read);values.classList.add("v-tab");eq.classList.add("e-tab");
  const mode=eq=>{W.eq=eq;W.topic=W.pin||W.part;paint(true)};
  let listeners=[],last='',lastShape='',remember=0,held;
  function paint(force,only){
   const t=W.pin||W.topic||W.part,k=W.eq?'e'+t:'v'+W.part;
   const shape=JSON.stringify([U.R.keys,U.R.v.side,U.R.v.bank,U.R.v.ic,U.R.v.ig,U.R.v.iq,U.R.v.two,U.R.v.ncer>0,W.label]);
   const same=k===last;
   if(!W.eq&&same&&lastShape===shape&&!force){listeners.forEach(f=>f(!!only));return}
   if(W.eq&&same&&held===U.X&&lastShape===shape&&!force&&only)return;
   held=U.X;lastShape=shape;
   values.setAttribute('aria-pressed',!W.eq);eq.setAttribute('aria-pressed',!!W.eq);pin.hidden=!W.eq;pin.setAttribute('aria-pressed',!!W.pin);
   sub.replaceChildren();
   if(W.pin&&W.eq)sub.append(B('Pinned · '+group(W.pin)[0]+'    ×',()=>pin.click()));
   if(W.returnTo){const target=W.returnTo;sub.append(B('← Return to '+(U.pages.find(q=>q.id===target.id)?.title||'analysis'),()=>{W.returnTo=null;U.go(target.id);scrollTo(0,target.y)}))}
   let saved=same?body.scrollTop:0;
   if(last.startsWith('e'))remember=body.scrollTop;
   if(!same&&W.eq&&last==='v'+t)saved=remember;
   if(!same&&last!=='v'+t)remember=0;
   const opened=same?Array.from(body.querySelectorAll('details'),d=>d.open):[];
   const parent=U.live;listeners=[];U.live=listeners;
   try{body.replaceChildren(W.eq?U.learnPanel(t):edit(W.part))}
   finally{U.live=parent}
   body.querySelectorAll('details').forEach((d,i)=>{if(opened[i]!==undefined)d.open=opened[i]});
   body.scrollTop=saved;last=k;U.saveWorkspace();
  }
  return paint;
 };
})();

