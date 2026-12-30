
/* workspace.js — a single design, operating point and comparison throughout the app */
(() => {
'use strict';
const U=self.UI, P=self.PCM, h=U.h, S=P.show, $=id=>document.getElementById(id), copy=d=>JSON.parse(JSON.stringify(d));
const B=U.wbButton=(text,onclick,cls='',title='')=>h('button'+cls,{type:'button',onclick,title:title||undefined},text);
const icons={book:'M12 6C9 4 6 4 2 5v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 1v14',save:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',pin:'M8 3h8l-1 8 4 4H5l4-4-1-8M12 15v6',expand:'M4 9V4h5m6 0h5v5m0 6v5h-5M9 20H4v-5',back:'M19 12H5m6-6-6 6 6 6',folder:'M2 6h7l2 2h11v11H2Z',trace:'M2 13h5l2-8 5 14 2-6h6'};
U.wi=k=>h('i.wb-i',{html:'<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons[k]+'"/></svg>'});
const W=U.W={part:'C',eq:false,pin:null,tab:'Tv',compare:true,compact:innerWidth<800?'hide':'normal',base:null,epoch:0};
U.pageLabel=p=>({workbench:'Circuit',need:'Requirements',real:'Real parts',current:'Current loop',diagram:'Control diagram',plant:'Plant',map:'Line & load',impedance:'Impedance'}[p.id]||p.title);
const bp=() => U.S.page==='workbench', known=v=>v!==null&&v!==undefined, clean=x=>String(x).replace(/[\\/:*?"<>|]/g,'-');
const select=(key,label)=>{
 W.part=key; W.label=label||''; if(!W.pin)W.topic=key;
 if(bp()&&W.reselect)W.reselect();else U.go('workbench');
};
U.learnLocate=(key,topic)=>{W.eq=true;W.pin=null;select(key);if(topic&&W.topic!==topic){W.topic=topic;W.reselect?.()}};
U.wbSelect=select;
function capture(d){
 W.base=copy(d);W.bv=null;W.xb=null;W.basestate='';W.calcKey='';W.epoch++;
 try{W.bv=P.values(W.base).v}catch{}
}
U.startWorkspace=d=>{capture(d);Object.assign(W,{part:'C',topic:'C',label:'',eq:false,pin:null,tab:'Tv',compare:true,zoom:'',returnTo:null,scroll:0,details:[]})};
U.checkWorkspace=base=>{if(!W.base||U.S.design.kind!==W.base.kind)U.startWorkspace(U.S.design);if(base&&base.kind===U.S.design.kind&&base!==W.base)capture(base)};
U.startBuck=()=>{
 const d=U.fresh('buck',{Vg1:9,Vg2:13,Vo:5,Io:5,Iom:.5,Fs:500000,dI:2.5,dV:.15,dR:.03},{N:2,ncer:0,nC:1,tI:62.5e-9,Cone:220e-6,Rone:.006,Lone:0,R2:14000,C1:12e-9,C2:1e-10},'5 V point-of-load',{controller:'ISL73847SEH',driver:'ISL73041SEH',fet:'EPC7066PCSH'},'own');
 U.open(d,'workbench',{Vg:12,Io:5});
};
const persist=()=>U.persistProject();
U.metricChanges=()=>{
 const x=U.ready()?U.X:null,base=W.xb;
 for(const [k,cls,unit,precision] of [['fx','fc','Hz',3],['pm','pm','°',1],['gm','gm','dB',2]]){
   const b=document.querySelector('#vitals .wb-'+cls+' b');
   if(!b)continue;
   b.querySelector('.cs-v-diff')?.remove();
   if(!x||!base||base===x||!x.stable||!base.stable||!Number.isFinite(x[k])||!Number.isFinite(base[k])||k==='pm'&&(base.cross?.length!==x.cross?.length))continue;
   const delta=x[k]-base[k];
   if(Math.abs(delta)<(k==='fx'?1:k==='pm'?.05:.005))continue;
   const magnitude=k==='fx'?S(Math.abs(delta),unit,precision):Math.abs(delta).toFixed(precision)+unit;
   const note=(delta<0?'−':'+')+magnitude;
   b.append(h('span.cs-v-diff',{title:'Change from baseline at the same input and load','aria-label':note+' from baseline'},note));
 }
};
const pretty=(k,v)=>!known(v)?'Auto':['D1','D2','Dp1','Dp2'].includes(k)?S(v,'%',4):typeof v==='number'?(P.SYM[k]?U.show(k,v,5):String(+v.toPrecision(5))):typeof v==='boolean'?(v?'Yes':'No'):String(v);
const desc=k=>({D1:'Duty at minimum input',D2:'Duty at maximum input',Dp1:'1 − D at minimum input',Dp2:'1 − D at maximum input',R2:'R2 · Compensation resistor',C1:'C1 · Compensation capacitor',C2:'C2 · Pole capacitor',Rsh:'Rs · Sense shunt',RL:'DCR per winding',Rfs:'Rf · Sense filter',Cfs:'Cf · Sense filter',Rwi:'DCR used for sensing',Rslp:'Rslp · Slope setting',ncer:'Ceramic quantity',nC:'Main bank quantity'})[k]||P.SYM[k]?.[2]||({nC:'Capacitors in parallel',bank:'Capacitor type',two:'Second stage',fb:'Sense point',ig:'Driver',name:'Design name',fixed:'Fixed values',rect:'Rectification'}[k]||k);
function diff(){
 const a=W.base,d=U.S.design,rows=[],derived=[];
 if(!a||!d)return [rows,derived];
 function walk(x,y,root){
  if(JSON.stringify(x)===JSON.stringify(y))return;
  if((x&&typeof x==='object')||(y&&typeof y==='object')){
    for(const k of new Set([...Object.keys(x||{}),...Object.keys(y||{})])){if(!root&&['app','format','unit','fixed'].includes(k))continue;walk(x?.[k],y?.[k],root?root+'.'+k:k)}return
  }
  const k=root.split('.').pop(), own=root.startsWith('own.'),v0=own&&!known(x)?W.bv?.[k]:x,v1=own&&!known(y)?U.R.v?.[k]:y;
  // Holding a design snapshots calculated defaults. Never count an identical
  // automatic value as an edit just because it now has a stored copy.
  if((a.fixed||d.fixed)&&(!known(x)||!known(y))){
    if(own && ((!known(x)&&d.fixed&&!d.fixed.mine.includes(k))||(!known(y)&&a.fixed&&!a.fixed.mine.includes(k))))return;
    if(root.startsWith('extra.filter.')&& ((!known(x)&&!d.fixed?.filter?.includes(k))||(!known(y)&&!a.fixed?.filter?.includes(k))))return;
  }
  const entry=root.startsWith('extra.impedance.')?root.slice(16):'',reportKey=entry?({lo:'Low edge',hi:'High edge',tr:'10–90% rise time',dv:'Allowed dip',di:'Current step',pct:'Peak-to-peak budget',sheet:'Workbook overlay',bulk:'Bulk estimate',method:'Target method'})[entry]||entry.replace(/^extra\.(\d+)\.(.*)$/,(_,i,key)=>'Trial '+(+i+1)+' · '+({n:'Quantity',l:'ESL',c:'Capacitance',r:'ESR',at:'Node'})[key]):'';
  const value=x=>entry&&typeof x==='number'&&k!=='n'?S(x,({lo:'Hz',hi:'Hz',tr:'s',dv:'V',di:'A',c:'F',r:'Ω',l:'H'})[k]||'',5)+(k==='pct'?'%':''):pretty(k,x);
  rows.push([root,entry?'Impedance · '+reportKey:(root.startsWith('extra.')?root.slice(6)+' · ':'')+desc(k),value(v0)+(own&&!known(x)?' (auto)':''),value(v1)+(own&&!known(y)?' (auto)':'')]);
 }
 walk(a,d,'');
 if(!!a.fixed!==!!d.fixed)rows.push(['fixed','Fixed values',a.fixed?'Yes':'No',d.fixed?'Yes':'No']);
 if(W.bv&&U.R.v)for(const k of new Set([...(U.R.keys||[]),'C','Rc','Lesl','Ccer','Rcer','Lcer','vrip','fx','Ri','Se','D1','D2','fesr','dIL','Ipk','Vo','Fs','RLL','Vog'])){
  const x=W.bv[k],y=U.R.v[k];if(!known(x)||!known(y)||x===y||!P.SYM[k]||rows.some(row=>row[0]==='own.'+k||row[0]==='spec.'+k))continue;
  if(typeof x==='number'&&Math.abs(x-y)<1e-8*Math.max(Math.abs(x),Math.abs(y)))continue;
  derived.push([k,desc(k),pretty(k,x),pretty(k,y)]);
 }
 return [rows,derived];
}
const autoParts=new Set('R2 C1 C2 Rslp Rfs Cfs Rtop Rbot Rosc Rdu Rdl Rsh L Lf Cf Cd Cdf Rcf Rd Rdf Lm Llk Rwi RLED'.split(' '));
U.adjusted=derived=>derived.filter(([k])=>autoParts.has(k)&&!known(U.S.design.own[k]));
U.wbDiff=diff;
U.baseline=()=>{capture(U.S.design);U.refresh();persist();U.say('Baseline set for this design')};
function changeTable(rows){
 return h('div.scroll',h('table.facts.wb-table',h('thead',h('tr',['Parameter','Baseline','Current'].map(q=>h('th',q)))),h('tbody',rows.map(([k,name,x,y])=>h('tr',h('td',{title:k},name),h('td',x),h('td',y))))));
}
U.reportChanges=m=>{
 const cards=m.querySelector('.cards2');
 if(cards&&U.R.v){
   const picture=U.studioCanvas({onPick:select});
   const wrap=h('section.wb-print-circuit',h('h3','Circuit and controller'),picture,h('p.dim','Functional connections at the selected operating point. Check bias, protection, bypass and isolation circuits separately.'));
   const old=Array.from(cards.children).find(k=>k.querySelector('h3')?.textContent==='Circuit and controller');
   old?.classList.add('wb-original');
   cards.before(wrap);
   U.follow(()=>picture.update());
 }
 const el=h('section.card.wb-report');m.append(el);U.follow(()=>{const [a,b]=diff();el.hidden=!a.length;if(a.length)el.replaceChildren(h('h3','Changes from baseline'),changeTable(a),...(b.length?[h('h4','Calculated changes'),changeTable(b)]:[]))})};
function changes(){
 const [a,b]=diff(),modal=U.dialog('Changes from baseline',
  h('p.dim','This comparison follows your design across pages. The count includes differences from the baseline even in a saved example. Saving a file preserves both versions.'),
  h('div.cs-design-meta',h('b',U.S.design.fixed?'Parts held':'Auto sizing'),B('Sizing options',()=>{modal.close();U.sizing()},'.link')),
  U.adjusted(b).length?h('p.cs-auto-callout','Automatically adjusted relative to baseline · '+U.adjusted(b).map(row=>row[0]).join(', ')):null,
  a.length?changeTable(a):h('p','All saved parameters match your baseline.'),
  b.length?h('details',{open:true},h('summary','Calculated changes · '+b.length),changeTable(b)):null,
  h('div.row.wb-actions',B('Set new baseline',()=>{modal.close();U.baseline()},'.btn.main'),a.length?B('Restore baseline',()=>{
   modal.close();U.change(d=>{for(const k of Object.keys(d))delete d[k];Object.assign(d,copy(W.base))});U.go(U.S.page,true);U.say('Restored. Undo is available.')
  },'.btn'):null,B('Close',()=>modal.close(),'.btn')));
}
function outputs(){
 const d=U.S.design, file=clean(d.name), exportTo=sel=>{dia.close();U.go('report');requestAnimationFrame(()=>document.querySelector(sel)?.scrollIntoView({block:'start'}))};
 if(!U.R.v){U.saveProject();U.say('Resolve requirements to enable the other exports.');return}
 const dia=U.dialog('Save and export',h('p.dim',d.name+' · '+P.KIND[d.kind].short),
 h('div.menu',B('Save design  ·  Project file',()=>{U.saveProject();dia.close()},'.btn.main'),
 B('SIMPLIS  ·  Schematic, netlist and loop comparison',()=>{dia.close();U.goSim()},'.btn'),B('Engineering report  ·  Print or PDF',()=>exportTo('.pagehead'),'.btn'),
 B('Design notebook  ·  Equations and derivations',()=>{dia.close();U.learnBook(W.pin||W.part)},'.btn'),
 U.ready()?B('Frequency response  ·  CSV',()=>{U.exportCurves();dia.close()},'.btn'):null),
 h('p.dim','Project files include the inputs, operating point, comparison baseline and workspace. Reopening a project recalculates results.'),B('Close',()=>dia.close(),'.btn'));
}
U.mountHeader=()=>{
 const bar=$('bar'),cluster=h('div.wb-head',B('Baseline',changes,'#wb-changes','Review changes, set or restore a baseline'),B([U.wi('book'),h('span','Notebook')],()=>U.learnBook(W.pin||(bp()?(W.eq?W.topic:W.part):U.S.page)),'#wb-read','Open the design notebook'),B([U.wi('save'),h('span','Export')],outputs,'#wb-out','Save project, SIMPLIS, CSV or report'));
 bar.querySelector('.name').before(B([U.wi('folder'),h('span','Designs')],()=>U.go('choose'),'.wb-designs','New design or open a file'));
 bar.querySelector('.depth').after(cluster);
 for(const b of cluster.children)b.setAttribute('aria-label',b.title);
};
function bias(key,label,unit,low,hi){
 const n=U.S.pt[key], now=h('button.wb-bias',{type:'button',title:'Change operating '+label.toLowerCase(),onclick:()=>{
  const control=h('input',{type:'number',step:'any',min:low,max:hi,value:n,'aria-label':label}), error=h('div.dim');
  const set=x=>{if(!Number.isFinite(x)||x<low||x>hi){error.textContent='Enter a value inside the design range.';return}dialog.close();U.look({[key]:x})};
  const dialog=U.dialog('Operating '+label.toLowerCase(),h('p','Sets the operating point on every page. Allowed range '+S(low,unit)+' to '+S(hi,unit)+'.'),h('div.row.wb-input',control,unit,B('Apply',()=>set(control.valueAsNumber),'.btn.main')),h('div.row.wb-actions',[...new Set([low,(low+hi)/2,hi])].map(x=>B(S(x,unit),()=>set(x),'.btn'))),error,B('Edit requirements',()=>{dialog.close();U.go('need')},'.link'),B('Close',()=>dialog.close(),'.btn'));
  control.onkeydown=e=>{if(e.key==='Enter')set(control.valueAsNumber)};control.select()
 }},h('span',label),h('b',S(n,unit,4)+'  ▾'));
 return now;
}
U.workspaceHeader=()=>{
 const box=$('vitals'),d=U.S.design,show=!!d&&U.S.page!=='choose',cluster=$('wb-out').parentNode;
 box.hidden=!show;cluster.hidden=!show;
 if(!show)return;
 U.checkWorkspace(); U.comparePoint();
 const v=U.R.v,x=U.ready()?U.X:null,rows=diff()[0],short=rows.length===1?rows[0][2]+' → '+rows[0][3]:'';
 const ch=$('wb-changes');ch.textContent=rows.length?'Baseline  ·  '+rows.length:'Baseline';ch.classList.toggle('dirty',!!rows.length);
 const delta=rows.length===1&&rows[0][0]==='own.nC'&&W.bv&&v?'COUT   '+S(W.bv.C,'F')+' → '+S(v.C,'F'):rows.length===1&&short.length<=21?rows[0][0].split('.').pop()+'   '+short:'';
 ch.setAttribute('aria-label','Review baseline · '+rows.length+' differences');
 ch.title='Review changes, set or restore a baseline';if(short&&short.length<25)ch.title=rows[0][1]+'   '+short;
 $('wb-read').disabled=!v;
 $('wb-out').disabled=false;
 const info=(label,val,id,cls='')=>B([h('span',label),h('b',val)],()=>id==='gm'?U.marginInfo():U.go(id),'.wb-stat'+cls);
 const showExact=(k,u)=>!x?(U.Xold?'…':'—'):!x.stable?'Unstable':Number.isFinite(x[k])?S(x[k],u,4):x[k]===Infinity?'∞':'—';
 const err=U.R.err||U.R.opError||(!U.Xold&&U.X?.error);
 const items=[info(P.KIND[d.kind].short+(v?.N>1?' · '+v.N+' phases':'')+(d.fixed?' · held':''),v?.ic||'Generic model', v?'real':'need','.wb-kind')];
 if(v&&U.S.pt)items.push(bias('Vg','Input','V',v.Vg1,v.Vg2),bias('Io','Load','A',Math.min(v.Iom,v.Io),v.Io),info('Output setpoint',S(v.Vo,'V',4),'need','.wb-setpoint'),info('Switching / phase',S(v.Fs,'Hz',4),'need','.wb-rate'));
 if(err)items.push(info('Model unavailable',String(err).slice(0,155),'need','.wb-problem'));
 else items.push(info('Duty',x?S(x.D,'%',3):'—','stage','.wb-duty'),info(x?.cross?.length>1?'First Tᵥ crossing':'Tᵥ crossover',showExact('fx','Hz'),'voltage','.wb-fc'),info(x?.cross?.length>1?'Tᵥ min at '+showExact('fpm','Hz'):'Tᵥ phase margin',showExact('pm','°'),'voltage','.wb-pm'+(x&&(!x.stable||x.pm<40)?'.wb-problem':'')),info('Sampled GM',showExact('gm','dB'),'gm','.wb-gm'+(x&&(!x.stable||x.gm<6)?'.wb-problem':'')));
 const checks=U.reviewChecks(),bad=checks.filter(q=>q.ok==='bad').length,warn=checks.filter(q=>q.ok==='warn').length;
 const status=bad?bad+' flagged':warn?warn+(warn===1?' advisory':' advisories'):U.cornerState==='pending'?'Running…':U.cornerState==='complete'?'Review':'Partial';
 const check=B([U.labIcon('verify'),h('span',status)],()=>U.openChecks(),'.cs-status.'+(bad?'bad':warn?'warn':'normal'),'Design checks · '+status);
 check.setAttribute('aria-label','Design checks · '+status);
 const all=B(bad||warn?(bad||warn)+' ! ▾':'All ▾',()=>U.showVitals(),'.cs-all.'+(bad?'bad':warn?'warn':'normal'),'Operating point and design checks · '+status);
 all.setAttribute('aria-label','All operating values and checks · '+status);
 const active=box.contains(document.activeElement)?Array.from(box.children).indexOf(document.activeElement):-1;
 box.replaceChildren(...items,check,all);U.metricChanges();if(active>=0&&!document.querySelector('dialog[open]'))box.children[active]?.focus({preventScroll:true});
 persist();
};


U.beforePage=id=>{
 const old=$('wb-strip');if(old)old.remove();
 W.redraw=null;W.reselect=null;
 $('app').dataset.view=id;
 document.documentElement.style.removeProperty('--wb-ribbon');
};
U.attachWorkspace=(id,root)=>{

 if(id==='workbench'||id==='choose'||!U.R?.v)return;
 const bar=h('div#wb-strip.noprint'), view=h('div.wb-small'), label=h('span','Circuit');
 const controls=h('div.wb-compact',label,B('Open circuit',()=>U.go('workbench')),B('Equations',()=>U.learnBook(id)));
 const toggle=B('',()=>{W.compact=W.compact==='hide'?'normal':'hide';render()});
 const enlarge=B('',()=>{W.compact=W.compact==='tall'?'normal':'tall';render()});
 controls.append(enlarge,toggle);bar.append(view,controls);
 $('main').before(bar);
 let canvas=null;
 function render(){
  bar.dataset.mode=W.compact;
  toggle.textContent=W.compact==='hide'?'Show circuit':'Hide';enlarge.textContent=W.compact==='tall'?'Reduce':'Enlarge';
  if(W.compact!=='hide'&&!canvas){
    canvas=U.studioCanvas({selected:W.part,compact:true,onPick:(key,title)=>{
     W.returnTo={id,y:window.scrollY};select(key,title)
    }});view.append(canvas);
  }
  if(canvas&&W.compact!=='hide')canvas.update?.({selected:W.part});
  document.documentElement.style.setProperty('--wb-ribbon',bar.offsetHeight+'px');
 }
 let last;U.follow(()=>{if(last!==U.version){last=U.version;render()}});
};
U.pages.push({id:'workbench',title:'Circuit',build:root=>U.labWorkbench(root)});
})();
