
/* dock.js — plot the actual background solution, or a same-bias baseline. */
(()=>{
'use strict';
const U=self.UI,P=self.PCM,W=U.W,h=U.h,B=U.wbButton,S=P.show;
const tabs=[['Tv','Loop gain','voltage'],['control','Control diagram','diagram'],['z','Impedance','impedance'],['step','Load step','step'],['wave','Waveforms','stage'],['parts','Parts list','real']];
const uiJob=()=>{
 const v=U.R.v,pt=U.S.pt,j={mode:'up',edge:'late',...U.S.design.extra.step},dI=Math.min(U.S.design.spec.dI,v.Io),least=Math.max(1e-3*v.Io,Math.min(v.Iom,v.Io-dI)),low=pt.Io-dI>=least?pt.Io-dI:Math.max(least,Math.min(pt.Io,v.Io-dI)),top=j.mode==='line'?pt.Io:Math.min(low+dI,Math.max(v.Io,pt.Io)),from=j.mode==='down'?top:j.mode==='up'?low:top,to=j.mode==='down'?low:top,fx=U.X.fx>0?U.X.fx:v.fx,limits=U.limits(),dVg=j.mode==='line'?(j.dVg??P.sig(.3*(v.Vg2-v.Vg1)||.1*v.Vg1,2)):null,rate=dVg?null:j.rate,most=6000;
 const cycles=Math.min(most,Math.round(Math.min(700,Math.max(70,9*v.Fs/(2*Math.PI*fx)*2.2)))+(rate?Math.ceil(Math.abs(to-from)/rate*v.Fs):0));
 return {kind:U.S.design.kind,v,pt:dVg?{Vg:Math.min(pt.Vg,v.Vg2-Math.min(dVg,v.Vg2-v.Vg1)),Io:pt.Io}:{Vg:pt.Vg,Io:Math.max(from,to)},from,to,rate,cycles,most,high:j.lim??P.sig(limits.high,P.LIBRARY.controller[limits.name]?3:2),peak:limits.peak,count:limits.count,dVg,late:!dVg&&j.edge!=='clock'};
};
// A protection or partial-run notice is only valid for the matching step job.
let stepNotice=null;
U.currentStepNotice=()=> U.ready() && stepNotice && stepNotice.key===JSON.stringify(uiJob()) ? stepNotice : null;
U.wbDock=host=>{
 const content=h('div.wb-views');host.append(content);
 let last='',timer,curves=[],lastJob='',jobResult,extent='',pending='',pendingVersion=-1;
 const reset=()=>{curves.forEach(x=>x.obs?.disconnect());curves=[];content.replaceChildren();content.className='wb-views'};
 const msg=t=>content.append(h('p.wb-wait',t));
 function graph(title,meta,panel,x,legend=false){
   const box=h('div.wb-plot'),slot=h('div.wb-graph',h('div.wb-plottitle',h('b',title),typeof meta==='string'?h('span',meta):meta),box);content.append(slot);
   const plot=new U.Plot(box,{toggle:true});curves.push(plot);
   panel.h=Math.max(86,((content.clientHeight||244)-(legend?110:82))/(box.clientWidth<520?.86:1));
   plot.set({alt:title,x,panels:[panel],legend});return plot
 }
 function line(x,y,c,name,extra){return {x,y,name,c,w:2.2,...extra}}
 function yaxis(lines,unit,step){const [min,max]=U.range(lines.map(l=>l.y),.06,step);return {min,max,unit,step,say:a=>S(a,unit,4)}}
 function wave(x){
   const w=x.wave;if(!w?.vo||!w.t?.length)return msg('Waveform unavailable at this operating point.');
   const a={min:w.t[0],max:w.t[w.t.length-1],unit:'s',label:'Time (s)'};
   const phase=U.phaseCurrents(w),rows=phase.filter(Boolean).map((y,i)=>line(w.t,y,['blue','green','verm','purple','amber','gray'][i%6],'L'+(i+1)));
   content.classList.add('wave-lab');if(rows.length)graph(w.coils?'Phase currents (A)':'Winding current (A)',rows.length>1?rows.length+' windings':'',{lines:rows,y:yaxis(rows,'A')},a,rows.length>1);
   const values=U.acRipple(w,"vo"),pp=Math.max(...values)-Math.min(...values),out=[line(w.t,values.map(q=>1000*q),'green','Signed output − mean')];
   graph('Ripple (mV)',S(pp,'V',4)+' p-p',{lines:out,y:yaxis(out,'mV')},a);
   const padding=Math.max(...curves.map(p=>p.head.offsetHeight+p.host.previousElementSibling.offsetHeight))+62;
   for(const p of curves){p.spec.panels[0].h=Math.max(72,(content.clientHeight-padding)/(p.host.clientWidth<520?.86:1));p.draw()}
 }
 function step(){
   const job=uiJob(),key=JSON.stringify(job);
   function display(s){
    if(!content.isConnected||host.dataset.view!=='step'||key!==lastJob||!U.ready()||U.R.v!==job.v)return;
    reset();content.classList.add('wb-solo');
    const tripped=!!s.tripped||s.stop>0;
    const event=s.err?"Transient unavailable. "+s.err:tripped?
      "Protection stopped switching at "+S(s.stop,"s",5)+". No complete transient result.":
      !s.whole?"Incomplete transient at "+S(s.time,"s",4)+". The required response has not settled.":"";
    const limit=s.limits>0?"Current limit ended "+s.limits+(s.limits===1?" pulse.":" pulses."):"";
    const alert=[event,limit].filter(Boolean).join(" ");
    const label=job.dVg?"Line step":S(job.from,"A")+" → "+S(job.to,"A");
    stepNotice=alert?{key,tripped,text:"Circuit · "+label+" at "+S(job.pt.Vg,"V")+". "+alert}:null;
    let notice;
    if(alert){
      notice=h("div.cs-step-alert",{role:"status",style:"padding:.3rem .6rem;font-size:.9rem;font-weight:600;color:var(--verm2)"},alert);
      content.append(notice);
    }
    if(s.err)return;
    // Clip before thinning, so a late extremum can never be merged into a valid bin.
    const cut=tripped?s.t.findIndex(a=>a>s.stop):-1;
    const n=cut<0?s.t.length:cut,stride=Math.max(1,Math.ceil(n/2000)),t=[],y=[];
    if(n<2||s.t[n-1]<=s.t[0])return msg("Insufficient pre-shutdown waveform samples.");
    for(let i=0;i<n;i+=stride){
      let lo=i,hi=i;for(let j=i+1;j<Math.min(i+stride,n);j++){if(s.vo[j]<s.vo[lo])lo=j;if(s.vo[j]>s.vo[hi])hi=j}
      for(const m of lo===hi?[lo]:[Math.min(lo,hi),Math.max(lo,hi)]){t.push(s.t[m]);y.push(1e3*(s.vo[m]-s.Vref))}
    }
    if(t.at(-1)!==s.t[n-1]){t.push(s.t[n-1]);y.push(1e3*(s.vo[n-1]-s.Vref))}
    const lines=[line(t,y,"green","Switched output")],marks=[{type:"v",x:0,c:"gray"}];
    if(tripped)marks.push({type:"v",x:s.stop,c:"verm"});
    const meta=tripped?"Until shutdown":!s.whole?"Partial waveform":"Dip "+S(Math.max(0,s.dip),"V")+" / overshoot "+S(Math.max(0,s.over),"V");
    const p=graph(label+"   ·   ΔV (mV)",meta,{y:yaxis(lines,"mV"),lines,marks},{min:t[0],max:tripped?s.stop:t.at(-1),unit:"s",label:"Time (s)"});
    if(notice){p.spec.panels[0].h=Math.max(78,p.spec.panels[0].h-notice.offsetHeight);p.draw()}
   }
   if(key===lastJob&&jobResult)return display(jobResult);
   lastJob=key;jobResult=null;msg('Solving the switching transient…');
   if(pending===key&&pendingVersion===U.version)return;
   clearTimeout(timer);
   timer=setTimeout(async()=>{
     if(!host.isConnected||host.dataset.view!=='step'||key!==lastJob||!U.ready())return;
     const version=U.version;
     pending=key;pendingVersion=version;
     let result;
     try{result=await U.run('step',job,'wbStep')}
     catch(e){if(e.message==='replaced')return;result={err:e.message}}
     finally{if(pending===key&&pendingVersion===version)pending=''}
     if(version===U.version&&key===lastJob&&host.isConnected){jobResult=result;display(result)}
   },90);
 }
 function draw(force){
   if(!host.isConnected)return;
   const x=U.ready()?U.X:null,v=U.R.v,newKey=JSON.stringify([U.version,host.dataset.view,!!x,W.epoch,!!W.xb,U.S.design.extra.step,U.S.design.extra.impedance]);
   if(!force&&last===newKey)return;last=newKey;if(!host.clientWidth||!host.clientHeight){clearTimeout(timer);reset();return;}
   reset();host.dataset.chart=host.dataset.view;
   if(host.dataset.view==='parts'){
    const map={controller:'controller',switches:'switches',driver:'driver',rectifiers:'rectifiers',transformer:'Np',inductor:'L',outputCapacitor:'C',ceramicCapacitors:'Ccer1',secondStage:'Lf',sense:'Ri',feedback:'C1'};
    const d=U.S.design,req=U.wanted(d,U.R,U.corners),labels={controller:v.ic,driver:v.ig,switches:v.iq,outputCapacitor:v.bank&&v.bank!=='own'?v.bank:''};
    const coils=Object.fromEntries(P.coilBom(v).map(b=>[b.ref==='L'?'inductor':'secondStage',b.value+' × '+b.n]));
    const table=h('table.wb-parts',h('thead',h('tr',['Component','Part or model','Operating requirements'].map(s=>h('th',s)))));
    const body=h('tbody');
    for(const [k,g] of Object.entries(req)){
      const name=U.SLOTS[k]||k,part=d.parts[k],source=typeof part==='string'?part:part?.name,model=coils[k]||source||labels[k]||'Generic';
      const details=g.rows.slice(0,3).map(row=>row[0]+'  '+row[1]).join('   ·   ')||g.dev?.map(z=>z.names).flat().join(', ')||'See report for stress limits';
      body.append(h('tr',h('td',B(name,()=>{W.eq=false;W.pin=null;U.wbSelect(map[k]||'controller',name);},'.link')),h('td',model),h('td',details)))
    }
    table.append(body);content.classList.add('wb-solo');content.append(table);return;
   }
   if(host.dataset.view==='control'){
     const op=U.R.op;
     if(!op?.c)return msg('Select a valid operating point to view the control diagram.');
     const o={comp:op.comp,sense:op.opt.sense,line:op.opt.line,opto:v.amp==='opto'},q=P.loop(U.S.design.kind,v,op.c,o);
     if(!q.name)return msg(q.why||'The hand diagram is unavailable for this configuration. See Plant for the switched model.');
     const div=h('div.wb-loop');content.classList.add('wb-solo');content.append(div);
     const map=new U.LoopMap(div,id=>{U.jumpBlock=id;U.go('diagram');requestAnimationFrame(()=>document.querySelector('.loopcols .blkinfo')?.scrollIntoView({block:'center'}))});
     map.info=P.loopInfo(q,U.S.design.kind,v,op.c,o).info;map.set(q,null,null);
     const box=div.querySelector('.lmbox'),scene=box?.querySelector('.in');
     if(scene){
       const available=content.clientHeight-12,raw=box.offsetHeight;
       const scale=Math.min(1,available/raw,(content.clientWidth-14)/box.offsetWidth);
       if(scale>0&&scale<1){
         const old=scene.style.transform;
         scene.style.transform=old+' scale('+scale+')';
         box.style.width=Math.ceil(box.offsetWidth*scale)+'px';box.style.height=Math.ceil(raw*scale)+'px';
       }
     }
     return
   }
   if(host.dataset.view==='z'&&U.impedanceSpec){
     let D;try{D=U.impedanceData(v,U.S.design.kind,x,U.S.design.extra.impedance)}catch(e){return msg(e.message)}const spec=U.impedanceSpec(D,'load',true),box=h('div.wb-plot');
     content.classList.add('wb-solo');content.append(box);if(!spec)return msg('See the Impedance page for this output network.');
     const plot=new U.Plot(box,{toggle:true});curves.push(plot);spec.panels[0].h=Math.max(75,content.clientHeight-100);plot.set(spec);
     spec.panels[0].h=Math.max(86, (content.clientHeight-plot.head.offsetHeight-57)/(box.clientWidth<520?.86:1));plot.draw();return
   }
   if(!x)return msg(U.Xold?'Computing the operating point…':(U.X?.error||U.R.err||'No solution at this operating point.'));
   
   if(host.dataset.view==='wave')wave(x);
   if(host.dataset.view==='step')step()
 }
 const observer=new ResizeObserver(()=>{if(!host.isConnected){observer.disconnect();reset();clearTimeout(timer);return}const now=host.clientWidth+'|'+host.clientHeight;if(now!==extent){extent=now;draw(true)}});
 observer.observe(host);
 draw.dispose=()=>{observer.disconnect();clearTimeout(timer);if(pending)U.stop('wbStep');reset()};return draw;
};
})();

