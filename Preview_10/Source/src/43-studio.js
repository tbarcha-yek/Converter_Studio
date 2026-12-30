/* Alternative workspace built on the existing application. */
(()=>{
'use strict';
const U=self.UI,P=self.PCM,W=U.W,h=U.h,S=P.show,btn=U.wbButton;
const $=id=>document.getElementById(id);
const glyphs={
  pop:'M13 3h8v8m0-8L10 14M9 5H4v15h15v-5',
  search:'M18 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0M16 16l5 5',
  lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
  adjust:'M3 6h5m4 0h9M3 12h10m4 0h4M3 18h3m4 0h11M8 4h4v4H8zM13 10h4v4h-4zM6 16h4v4H6z',
  circuit:'M3 12h5m0-5v10m5-10v10m0-5h8M3 9v6m18-6v6M8 4h5M8 20h5',
  build:'M4 6h8m4 0h4M4 12h3m4 0h9M4 18h11m4 0h1M12 4h4v4h-4zM7 10h4v4H7zM15 16h4v4h-4z',
  wave:'M3 3v18h18M5 14h3l3-8 4 11 3-7h3',
  verify:'M9 3H6a2 2 0 0 0-2 2v15a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V5a2 2 0 0 0-2-2h-3M9 2h6v4H9zM8 13l3 3 5-6',
  report:'M6 3h8l5 5v13H5V3zM14 3v6h5M8 12h7m-7 4h7',
  notebook:'M12 6C9 4 5 4 2 5v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 1v14',
  exit:'M4 11V4h7m2 0h7v7m0 2v7h-7m-2 0H4v-7',
  expand:'M3 9V3h6M15 3h6v6m0 6v6h-6m-6 0H3v-6',
  studio:'M3 4h18v16H3zM15 4v16M3 14h18',
  quad:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  focus:'M3 4h18v16H3zM16 4v16',
  folder:'M3 5h7l2 2h9v12H3zM3 10h18',
  save:'M4 3h13l4 4v14H3V3zM7 3v6h9V3M7 21v-8h10v8',
  samples:'m12 3 10 5-10 5L2 8l10-5Zm-10 9 10 5 10-5M2 16l10 5 10-5',
  menu:'M3 6h18M3 12h18M3 18h18',
  arrow:'M5 12h14m-6-6 6 6-6 6',
  link:'M7 17 18 6M8 6h10v10',
  pulse:'M2 16h7V7h13',
  cursor:'M12 3v4m0 10v4M3 12h4m10 0h4M12 5a7 7 0 1 0 .001 14A7 7 0 0 0 12 5Z',
  flag:'M5 21V4c5-4 9 4 15 0v10c-5 4-10-4-15 0',
  back:'M5 12h14m-7-7-7 7 7 7',
  change:'M4 7h15l-4-4M20 17H5l4 4',
  pen:'M5 15 17 3l4 4L9 19l-6 2 2-6Zm10-10 4 4',
  more:'m6 9 6 6 6-6',cross:'M5 5l14 14M19 5 5 19',
  trend:'M3 6c5 0 5 7 10 7s4 5 9 5M3 3v18h18',
  sun:'M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2M12 8a4 4 0 1 0 .001 8A4 4 0 0 0 12 8Z',
  eye:'M2 12Q12-2 22 12 12 26 2 12ZM12 9a3 3 0 1 0 .01 6A3 3 0 0 0 12 9',
  control:'M2 5h7v6H2zm13 0h7v6h-7zM9 8h6m3 3v7H5v-7m3 4-3 3 3 3',
  z:'M2 12h4l2-5 4 10 4-10 2 5h4',
  parts:'M3 5h3m4 0h11M3 12h3m4 0h11M3 19h3m4 0h11',
  wave2:'M1 12C6-5 8 29 13 12S20 29 23 12',
  power:'M14 2 4 14h7l-1 8 10-12h-7l1-8Z'
};
const icon=k=>h('i.lab-icon',{html:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+glyphs[k]+'"/></svg>'});
U.labIcon=icon;
const ib=(key,label,fn,cl='')=>{const el=btn(icon(key),fn,'.lab-iconbtn'+cl,label);el.setAttribute('aria-label',label);return el};

function focusOn(el){if(el){if(!el.matches('button,select,input,[tabindex]'))el.tabIndex=-1;el.focus({preventScroll:true})}}
const gotoSim=U.goSim=()=>{
 if(!U.R?.v)return;
 U.go('report');
 if(!document.querySelector('.sx-box'))return;
 U.reinstateSim();const box=document.querySelector('.sx-box');focusOn(box.querySelector('h3'));window.scrollTo(0,0);
};
U.reinstateSim=()=>{
 $('app').dataset.section='sim';
 rail.querySelector('[aria-current]')?.removeAttribute('aria-current');
 rail.querySelector('[aria-label=SIMPLIS]').setAttribute('aria-current','page');
 document.querySelectorAll('.lab-tools button').forEach(el=>{if(el.textContent==='SIMPLIS')el.setAttribute('aria-current','page');else el.removeAttribute('aria-current')});
};
U.listParts=()=>{
 if(!U.R?.v)return [];
 const c=document.querySelector('.wb-stage>.cxBoard')||U.studioCanvas({selected:W.part});
 const parts=c.partList?.()||Array.from(c.querySelectorAll('[data-component]'),e=>({key:e.dataset.component,label:e.getAttribute('aria-label')}));
 if(P.lists(U.S.design.kind)&&!parts.some(p=>p.key==='Ccer1'))parts.push({key:'Ccer1',label:'Add a ceramic bank'});
 return [...new Map(parts.map(p=>[p.key,p])).values()];
};
U.jumpPart=(key,label)=>{
 const outside=U.S.page!=='workbench';
 if(outside)W.returnTo={id:U.S.page,y:window.scrollY};
 W.pin=null;W.eq=false;U.wbSelect(key==='Vo'?'Io':key,label);
 const el=document.querySelector('.wb-stage>.cxBoard');
 if(el?.locate)el.locate(key==='Vo'?'Io':key);
 const target=document.querySelector('.wb-content');
 if(target){
   target.scrollTop=0;
   const name=({Vg:'Vg1',Ccer1:'ncer',C:U.R.v.bank?'nC':'C'})[key]||key;
   const field=[...target.querySelectorAll('input[data-field]')].find(n=>n.dataset.field===name&&n.offsetWidth);
   if(field&&innerWidth>900){
     focusOn(field);field.select();field.scrollIntoView({block:'nearest'});
   }else focusOn(target)
 }
 if(innerWidth<=900)target?.closest('.lab-pane')?.scrollIntoView({block:'start'});
};
U.marginInfo=()=>U.injections();
const details=[['Design','build',[['need','Requirements'],['real','Real parts'],['stage','Power stage'],['current','Current loop']]],['Analyze','wave',[['diagram','Control diagram'],['plant','Plant'],['voltage','Voltage loop'],['impedance','Output impedance'],['map','Line & load']]],['Verify','verify',[['step','Load step'],['filter','Input filter'],['worst','Worst case'],['stress','Parts stress']]]];
const sections=new Map(),tools=[],modes=[],retire=new Set();
let fly,rail,layout,relayout,flags={},modesNode,nowMenu,home,returnbtn;
function dismiss(){
 if(nowMenu){nowMenu.setAttribute('aria-expanded','false');nowMenu=null}
 fly?.remove();fly=null;
}
function openGroup(q,title,choices){
 if(nowMenu===q){dismiss();return}
 dismiss();nowMenu=q;q.setAttribute('aria-expanded','true');
 const rows=choices.map(([id,name,fn])=>{
  const button=btn([h("span",name),flags[id]?h("i.lab-dot"+(flags[id]>1?".red":"")):null,icon('arrow')],()=>{dismiss();if(fn)fn();else{U.go(id);focusOn(document.querySelector('#main h2,#main h3')||$('main'))}},'.lab-item');
  button.disabled=!!id&&!U.R?.v&&id!=='need'&&id!=='choose';
  if(flags[id])button.setAttribute('aria-label',name+(flags[id]>1?' · Needs attention':' · Advisory'));
  if(id&&U.S.page===id)button.setAttribute('aria-current','page');return button
 });
 fly=h("section.lab-menu.noprint",{"aria-label":title},h("div.lab-menu-h",title,ib('cross','Dismiss',()=>{dismiss();q.focus()})),rows);
 document.body.append(fly);
 const r=q.getBoundingClientRect(),f=fly.getBoundingClientRect();
 fly.style.left=Math.max(8,Math.min(innerWidth-f.width-8,r.right+9))+'px';
 fly.style.top=Math.max(8,Math.min(innerHeight-f.height-9,r.top-8))+'px';
 fly.onkeydown=e=>{
   const list=Array.from(fly.querySelectorAll('button:not(:disabled)'));
   const i=list.indexOf(document.activeElement);
   if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();list[(i+(e.key==='ArrowUp'?-1:1)+list.length)%list.length].focus()}
   if(e.key==='Tab'&&(i===list.length-1&&!e.shiftKey||i===0&&e.shiftKey)){e.preventDefault();dismiss();q.focus()}
 };
 rows.find(row=>!row.disabled)?.focus({preventScroll:true});
}
function tool(key,title,fn,cl=''){
 const q=btn([icon(key),h("span",title)],()=>fn(q),'.lab-tool'+cl,title);
 q.setAttribute('aria-label',title);return q;
}
function updateModes(){
 modes.forEach(([key,b])=>b.setAttribute('aria-pressed',String(layout.active===key)));
 relayout?.();
}
function choose(key){
 if(W.zoom)W.toggleZoom?.(W.zoom);
 layout.choose(key);updateModes();if(U.S.page!=='workbench')U.go('workbench');else if(innerWidth<=900)scrollTo(0,0)
}
U.launchLab=()=>{
 document.documentElement.classList.add('lab-preview');
 W.compact='hide';layout=new Studio.SplitLayout(U.kept('layout'),v=>U.keep('layout',v));
 const bar=$('bar');
 const mark=h('div.lab-mark',{html:'<svg width="42" height="42" viewBox="0 0 44 44" aria-hidden="true"><path d="M5 24h7l6-14 8 24 6-14h7" fill="none" stroke="#5ee3cc" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="37" cy="9" r="3" fill="#ad9aff"/></svg>'});
 home=tool('circuit','Circuit',()=>U.go('workbench'));
 const files=tool('folder','Project',q=>openGroup(q,'Project',[
   ['choose','New design'],[null,'Open project',()=>U.openFile()],[null,'Save project',()=>U.saveProject()],[null,'Open live plots',()=>Studio.openLive(U,W.tab==="scope"?"both":"loop")],[null,'SIMPLIS examples',()=>U.showExamples()]]));
 files.setAttribute('aria-expanded','false');
 const groups=details.map(([label,key,opts])=>{
   const el=tool(key,label,q=>openGroup(q,label,opts));
   el.setAttribute('aria-expanded','false');
   opts.forEach(([id])=>sections.set(id,el));tools.push([el,opts]);return el;
 });
 const out=tool('report','Report',()=>U.go('report'));
 sections.set('report',out);sections.set('workbench',home);sections.set('choose',files);
 const book=tool('notebook','Learn',()=>$('wb-read').click());
 const palette=bar.querySelector('[aria-label="Light or dark"]');
 const more=bar.querySelector('[aria-label=Menu]');
 const ex=tool('samples','Examples',()=>U.showExamples());
 const sim=tool('pulse','SIMPLIS',gotoSim);
 const railMenu=tool('menu','More',()=>{if(innerWidth<=760)U.findItem('tools');else more.click()});
 const settings=tool('menu','Settings',()=>more.click(),'.cs-mobile-settings');
 const mobileNav=tool('menu','Tools',()=>U.findItem('tools'),'.cs-mobile-tools');
 rail=h('nav.lab-rail.noprint',{'aria-label':'Workspace navigation'},mark,files,h('div.lab-line'),home,...groups,out,h('div.lab-line'),book,sim,h('div.lab-space'),ex,railMenu,settings,mobileNav);
 document.body.prepend(rail);
 U.lFlags=a=>{
   flags=a;
   for(const [q,opts] of tools){
     const rank=Math.max(0,...opts.map(([key])=>a[key]||0));q.dataset.flag=rank;
     q.title=q.getAttribute('aria-label')+(rank>1?' · Check required':rank?' · Advisory':'')
   }
   [home,book,sim,out].forEach(q=>q.disabled=!U.R.v);
   files.disabled=false;ex.disabled=false
 };
 document.addEventListener('pointerdown',e=>{if(fly&&!fly.contains(e.target)&&!nowMenu.contains(e.target))dismiss()},true);
 document.addEventListener('keydown',e=>{
   if(e.key==='Escape'&&fly){const q=nowMenu;dismiss();q.focus();e.stopImmediatePropagation();return}
   if(document.querySelector('dialog[open]')||e.altKey||e.metaKey||e.ctrlKey||e.target.matches('input,select,textarea,[contenteditable]'))return;
   if(e.key==='F6'&&U.S.page==='workbench'){
    e.preventDefault();
    const boxes=Array.from(document.querySelectorAll('.lab-grid>.lab-pane')).filter(b=>b.clientWidth);
    const c=boxes.findIndex(b=>b.contains(document.activeElement));
    boxes[(c+(e.shiftKey?-1:1)+boxes.length)%boxes.length]?.focus();
   }
   if(e.key==='Escape'&&W.zoom)W.toggleZoom?.(W.zoom)
 },true);
 const save=btn([icon('save'),h('span','Save')],()=>U.saveProject(),'#lab-save','Save a project · Ctrl+S');
 const invite=btn([icon('folder'),h('span','Open')],()=>U.openFile(),'#lab-open','Open a project · Ctrl+O');
 save.setAttribute('aria-label','Save project');invite.setAttribute('aria-label','Open project');
 $('wb-out').before(invite,save);
 const quick=btn([icon('search'),h('span','Find'),h('kbd','Ctrl K')],()=>U.findItem(),'.cs-search','Find parts and tools · Ctrl+K');
 quick.setAttribute('aria-label','Find parts and tools');
 const label=bar.querySelector('.name input');label.title="Rename design";
 bar.querySelector('.name').prepend(icon('pen'));
 const brand=bar.querySelector('.brand');brand.replaceChildren(h('span','Converter ',h('b','Studio')));
 const layouts=[['studio','Studio','Wide schematic, live response and editor'],['quad','Quad','Equal tiles for comparing four views'],['focus','Focus','Large schematic and editor']];
 modesNode=h('div.lab-layouts',{role:'group','aria-label':'Workspace layout'},layouts.map(([key,name,note])=>{
   const b=btn([icon(key),h('span',name)],()=>choose(key),'.lab-preset',note);
   b.dataset.layout=key;b.setAttribute('aria-label',name);modes.push([key,b]);return b;
 }));
 returnbtn=btn([icon("back"),h("span","Back to circuit")],()=>U.go('workbench'),'.lab-return','Return to the circuit');
 bar.querySelector('.name').after(quick,modesNode,returnbtn);
 palette.classList.add('lab-palette');
 const old=U.beforePage;
 U.beforePage=id=>{
   $('app').dataset.section='';
   retire.forEach(fn=>fn());retire.clear();dismiss();W.zoom='';W.toggleZoom=null;relayout=null;old(id);
 };
 const header=U.workspaceHeader;
 U.workspaceHeader=()=>{
  header();Studio.refreshLive();save.classList.toggle('warn-save',$('cs-save')?.classList.contains('cs-unavailable')||false);
  if(U.S.design)save.title=(save.classList.contains('warn-save')?'Recovery unavailable. Save a project file':'Save project · Ctrl+S')+' · '+U.projectRevision();
 };
 U.syncLab=(id,root)=>{
   rail.querySelectorAll('[aria-current]').forEach(q=>q.removeAttribute('aria-current'));
   sections.get(id)?.setAttribute('aria-current','page');
   modesNode.hidden=id!=='workbench';returnbtn.hidden=id==='workbench'||!U.S.design||!U.R.v;
   if(id==='choose')U.lFlags({});
   updateModes();const strip=$('wb-strip');
   if(!strip||id==='workbench')return;
   const toggles=strip.querySelectorAll('.wb-compact button');
   const keepRibbon=()=>{if(W.compact==='hide'){toggles[2].hidden=true;}else{toggles[2].hidden=false;}};
   keepRibbon();toggles.forEach(t=>t.addEventListener('click',keepRibbon));
   const list=h("div.lab-tools");
   const group=details.find(([label,k,items])=>items.some(([page])=>page===id));
   for(const [page,label] of group?.[2]||[]){
    const q=btn(label,()=>U.go(page),'.lab-page');if(id===page)q.setAttribute('aria-current','page');list.append(q)
   }
   if(id==='report')list.append(btn('Report',()=>U.go('report'),'.lab-page'),btn('SIMPLIS',gotoSim,'.lab-page'),btn('Save',()=>U.saveProject(),'.lab-page','Save project'),btn('Notebook',()=>$('wb-read').click(),'.lab-page'));
   const jump=h('select.lab-jump',{'aria-label':'Jump to a section'},h('option',{value:''},'Jump to section'));
   const nodes=Array.from(root.querySelectorAll('.card>h3,.sx-box h3,.wb-print-circuit h3')).filter(q=>q.textContent.trim()&&q.offsetWidth>0);
   nodes.forEach((q,i)=>jump.append(new Option(q.textContent.trim().slice(0,60),i+1)));
   jump.onchange=()=>{const q=nodes[Number(jump.value)-1];if(q)q.scrollIntoView({block:'start'});jump.value=''};
   if(nodes.length>=2)list.append(jump);
   if(id==='report')list.firstChild.setAttribute('aria-current','page');
   strip.prepend(list);
   const measure=new ResizeObserver(()=>{if(!strip.isConnected){measure.disconnect();return}document.documentElement.style.setProperty('--wb-ribbon',strip.offsetHeight+'px')});
   measure.observe(strip);retire.add(()=>measure.disconnect());
 };
};


function bindScope(host,zoom){
 const frame=h('div.lab-scope');
 const cut=h('select.lab-measure',{'aria-label':'Loop measurement'},new Option('Tᵥ   Design only','Tv'),new Option('A   Command · Tₘ','Tm'));
 const divider=new Option('B   Divider','Tdivider');
 cut.add(divider);
 cut.value=['Tm','Tdivider'].includes(W.cut)?W.cut:'Tv';
 const phase=h('select.lab-phase',{'aria-label':'Loop phase display',title:'Choose DC-aligned, raw return or signed loop phase'},
    new Option('DC 180°','dc'),new Option('Return','raw'),new Option('Signed T','signed'));
 phase.value=W.phaseView||U.kept('loop-phase')||'dc';
 if(!phase.value)phase.value='dc';W.phaseView=phase.value;
 if(U.injectionState().matched)U.alignPlotPolarity();
 phase.onchange=()=>{
   const p=U.injectionState();
   W.phaseView=phase.value;U.keep('loop-phase',phase.value);
   if(p.matched&&p.model!=='reference'&&phase.value!=='dc')U.simExport.phase=phase.value==='raw'?'raw':'studio';
   U.updatePorts();
 };
 const explain=()=>U.injections(cut.value);

 const state=h('span.lab-legend');
 const base=btn('Baseline',()=>{W.compare=!W.compare;U.saveWorkspace();draw(true)},'.lab-base','Show or hide the same-bias baseline');
 const measures=btn('',()=>{},'.lab-measurements','Open loop measurements');
 const exp=ib('link','Open detailed loop analysis',()=>{
   if(cut.value==='Tv')return U.go('voltage');
   const p=U.injectionState();
   gotoSim();if(p.matched)document.querySelector('.port-match')?.click();
 });
 const about=btn('Injections',explain,'.cs-margins','Compare injections, phase references and margins');
 about.setAttribute('aria-label','Compare injections');
 const bar=h('div.lab-title',icon('wave'),h('b','Loop response'),cut,phase,state,base,measures,h("div.lab-space"),about,ib('pop','Open live plots in a new window',()=>Studio.openLive(U,W.tab==='scope'?'both':'loop'),'.l8-open'),exp,zoom);
 host.append(bar,frame);
 let dispose=()=>{},lastX,lastB,lastKey='',id=0;
 function draw(force=false){
   const x=U.ready()?U.X:null, b=W.xb;
   const plan=U.injectionState();
   cut.value=plan.view;
   phase.value=W.phaseView||'dc';
   phase.querySelector('[value="raw"]').disabled=plan.matched&&plan.model==='reference';
   divider.disabled=!!x&&!x.Tdivider;
   divider.textContent=plan.opto?'B   Sense input':'B   Divider · '+plan.tap;
   cut.title=plan.view==='Tv'?'Analytical design loop. Select A or B to link the export.':plan.fault||plan.modelName+' · '+plan.ratio;
   if(x&&divider.disabled&&cut.value==='Tdivider')divider.textContent='B   Unavailable';
   exp.title=cut.value==='Tdivider'?'Compare divider loop in SIMPLIS':cut.value==='Tm'?'Compare loop (Tm) in SIMPLIS':'Open detailed voltage-loop analysis';
   exp.setAttribute('aria-label',exp.title);
   host.dataset.which=cut.value;const mode=cut.value, k=[U.version,mode,phase.value,W.epoch,W.compare,W.basestate].join(':');
   if(!force&&lastX===x&&lastB===b&&lastKey===k)return;
   lastX=x;lastB=b;lastKey=k;const request=++id;
   dispose();frame.replaceChildren();measures.hidden=true;
   state.textContent=x&&!x.stable?'Unstable orbit':W.basestate||'';
   state.classList.toggle('bad',!!x&&!x.stable);
   base.hidden=!b||b===x||!x;base.setAttribute('aria-pressed',String(W.compare));
   if(plan.blocked){frame.append(h('div.wb-wait',h('p',plan.fault),btn('Select an available port',U.showPortMap,'.btn.slim')));return}
   if(!x||!x.f?.length||!x[mode]){frame.append(h('p.wb-wait',U.Xold?'Calculating response…':(U.X?.error||U.R.err||'No solution at this operating point.')));return}
   const phaseAxis=Studio.phaseAxis(phase.value,x.lowAngle?.[mode]);
   phase.title=phaseAxis.fallback?'Low-frequency limit unresolved. Showing the raw return.':
     (phaseAxis.mode==='dc'?'Relative to the low-frequency limit':phaseAxis.mode==='raw'?'Raw return R = −T':'Signed loop gain T')+' · critical '+phaseAxis.critical+'°';
   const read=(q,end)=>({f:q.f,gain:U.dB(q[mode]),phase:U.loopPhase(q[mode],phaseAxis.shift),end,phaseAxis});
   const signals=read(x,U.R.v.Fs/2);
   if(W.compare&&b&&b!==x&&b.f&&b[mode])signals.baseline=read(b,(W.bv?.Fs||U.R.v.Fs)/2);
   if(phaseAxis.fallback)state.textContent='DC unknown · raw';
   if(W.compare&&b&&b!==x&&!b[mode])state.textContent='No matching baseline';
   function show(info){
    if(!frame.isConnected||request!==id||!U.ready()||U.X!==x)return;
    dispose();frame.replaceChildren();dispose=Studio.dualScope(frame,{...signals,cross:info?.cross||[],stable:x.stable});
    if(!info)return;
    const rows=U.loopCrossingRows(info.cross);
    const t=rows.rows.length>1?rows.rows.length+' crossings':!rows.first?'No crossover':mode!=='Tv'?(info.gm?'Bode GM '+info.gm.db.toFixed(4)+' dB':'No phase crossing'):'';
    measures.hidden=!t;measures.textContent=t;
    measures.onclick=()=>{
      const d=U.dialog('Loop measurements',U.loopCrossingTable(mode==='Tm'?'Injected Tm':mode==='Tdivider'?'Divider':'Voltage loop Tv',rows),
       mode!=='Tv'&&info.gm?h('p','Bode GM '+info.gm.db.toFixed(4)+' dB'+' at '+S(info.gm.f,'Hz',5)):null,
       !x.stable?h('p.wb-problem','Unstable periodic orbit'):null,
       btn('Compare injections',()=>{d.close();explain()},'.btn.main'),btn('Close',()=>d.close(),'.btn'));
    };
   }
   const key=mode==='Tdivider'?'divMeasure':'tm';
   if(mode==='Tv')show(x);
   else if(W[key]?.x===x)show(W[key]);
   else{
     show(null);
     U.run('wbTm',{which:mode,kind:U.S.design.kind,v:U.R.v,pt:{...U.S.pt},min:x.f[0],max:U.R.v.Fs*.499999},'wbTm')
      .then(result=>{if(x===U.X&&U.ready()){W[key]={x,...result};show(result)}})
      .catch(e=>{if(request===id&&frame.isConnected&&e.message!=='replaced')state.textContent='Crossings unavailable'});
   }
 }
 cut.onchange=()=>{const next=cut.value;cut.value=W.cut;U.selectInjection(next)};
 retire.add(()=>{dispose();id++});
 return draw;
}
function changes(body){
 const [inputs,derived]=U.wbDiff(),table=(caption,rows)=>{
  if(!rows.length)return null;
  return h('div.lc-section',h('b',caption),h('table',h('thead',h('tr',['Parameter','Baseline','Current'].map(l=>h('th',l)))),
   h('tbody',rows.map(([k,label,x,y])=>h('tr',h('td',{title:k},label),h('td',x),h('td',{className:x!==y?'diff':''},y))))));
 };
 const x=U.ready()?U.X:null,base=W.xb;
 const results=[];
 if(x&&base){
   for(const [k,name,u] of [['fx','Tᵥ first crossover','Hz'],['pm','Tᵥ phase margin','°'],['gm','Sampled GM','dB'],['D','Duty','%']]){
     const read=q=>!q.stable&&k!=='D'?'Unstable':Number.isFinite(q[k])?S(q[k],u,4):'—';
     results.push([k,(k==='pm'&&(x.cross?.length>1||base.cross?.length>1))?'Least clearance':name,read(base),read(x)]);
     if(k==='pm'&&(x.cross?.length>1||base.cross?.length>1))results.push(['fpm','At frequency',S(base.fpm,'Hz'),S(x.fpm,'Hz')]);
   }
 }
 U.put(body,h('div.lab-com-head',h('h3',inputs.length===0?'Baseline matches':inputs.length+(inputs.length===1?' difference':' differences')),btn('Review / restore',()=>$('wb-changes').click(),'.link')),
    U.adjusted(derived).length?h('p.cs-auto-callout','Automatically adjusted · '+U.adjusted(derived).map(q=>q[0]).join(', ')):null,
    table('Compared with baseline',inputs),table('At '+(U.S.pt?S(U.S.pt.Vg,'V')+' and '+S(U.S.pt.Io,'A'):'the current operating point'),results),!results.length?h('p.dim',W.basestate||'Waiting for the active response.'):null,table('Derived values',derived));
}
U.labWorkbench=root=>{
 const pane=(cls,name)=>h('section.lab-pane.'+cls,{'aria-label':name,tabindex:'-1'});
 const sc=pane('wb-stage','Circuit schematic'),side=pane('wb-side','Component inspector'),plot=pane('lab-mainplot','Loop response'),more=pane('wb-dock','Additional results');
 const grid=h('div.lab-grid',sc,side,plot,more);root.append(grid);
 const canvas=U.studioCanvas({selected:W.part,onPick:(k,t)=>{U.wbSelect(k,t)}});
 const status=h('div.cs-context');
 const hold=btn('',()=>U.sizing(),'.cs-hold');
 const update=btn('',()=>{if(W.zoom)W.toggleZoom(W.zoom);switchToChanges.click();if(innerWidth<=900)side.scrollIntoView({block:'start'})},'.cs-update','Review baseline differences');
 const find=btn([icon('search'),h('span','Find part')],()=>U.findItem('parts'),'.cs-locate','Find a component');
 const port=btn('',()=>U.showPortMap(),'.port-chip','Show the AC injection points on the schematic');
 port.setAttribute('aria-label','Show injection points');
 status.append(hold,update,port,find);sc.append(canvas,status);
 const expandButton=(kind,name)=>ib('expand','Expand '+name,()=>W.toggleZoom(kind),'.lab-zoom');
 const panel=U.wbPanel(side),bar=side.querySelector('.wb-tabs'),body=side.querySelector('.wb-content');
 const cue=btn('More settings  ↓',()=>{body.scrollBy({top:Math.max(body.clientHeight*.78,70),behavior:'instant'})},'.cs-scroll-hint');
 cue.hidden=true;side.append(cue);
 const updateHint=()=>{if(!body.isConnected)return;cue.hidden=body.hidden||body.scrollHeight-body.clientHeight-body.scrollTop<18||W.eq;};
 body.addEventListener('scroll',updateHint,{passive:true});
 const observer=new ResizeObserver(updateHint);observer.observe(body);retire.add(()=>observer.disconnect());
 const switchToChanges=btn('Changes',()=>{detailsView=true;syncInspector()},'.lab-compare');
 const chart=bindScope(plot,expandButton('loop','loop response'));
 let detailsView=false;
 const comparison=h('div.lab-diff');side.append(comparison);
 const val=bar.querySelector('.v-tab'),eq=bar.querySelector('.e-tab');
 const exitChanges=()=>{detailsView=false;syncInspector()};
 function syncInspector(){
    const p=U.injectionState();
    port.dataset.state=p.blocked?'warn':p.matched?'linked':'idle';
    port.textContent=p.blocked?'Check port':p.active?(p.matched?'Linked ':'Export ')+p.prefix+' · '+p.ratio:'No AC';
    port.title=p.fault||p.modelName+' · '+(p.matched?'Both use '+p.ratio:p.active?'Design view. Export uses '+p.ratio:'No AC injection')+'. Show injection points';
    U.refreshInjectionMarkers?.();
    requestAnimationFrame(updateHint);body.hidden=detailsView;comparison.hidden=!detailsView;side.dataset.compare=String(detailsView);
    const [inputs,derived]=U.wbDiff(),n=inputs.length,auto=U.adjusted(derived),held=!!U.S.design.fixed;
    if(hold.dataset.held!==String(held)){
       hold.dataset.held=String(held);hold.replaceChildren(icon(held?'lock':'adjust'),h('span',held?'Parts held':'Auto sizing'),icon('more'));
       hold.title=held?'Resume automatic sizing':'Hold current parts to change one component at a time';
    }
    update.classList.toggle('delta',!!n);
    const item=inputs[0],key=item?.[0].split('.').pop();
    const tag=({RL:'DCR',Rwi:'DCR',Rsh:'Shunt',nC:'COUT ×',ncer:'MLCC ×',fixed:'Parts held',name:'Project'})[key]||key;
    update.textContent=n?(n===1?tag+'   '+item[2]+' → '+item[3]:n+' differences from baseline')+(auto.length?'   ·   Auto adjusted '+auto.map(q=>q[0]).join(', '):''):'Select a symbol to edit its values or view equations';
    update.title=n?update.textContent+' · Review differences':'View the design baseline';
    if(n===0)update.title='Compare with the baseline';
    switchToChanges.replaceChildren('Changes');if(n)switchToChanges.append(h('span',String(n)));
    switchToChanges.setAttribute('aria-pressed',String(detailsView));
    const labels=body.querySelectorAll('.wb-edit .fields label');
    for(const label of labels){
      const t=label.lastChild;
      if(t?.nodeType===3)t.nodeValue=t.nodeValue.replace('Inductance in series with one capacitor','ESL per capacitor').replace('Capacitance of one capacitor','Capacitance per part').replace('ESR of one capacitor','ESR per capacitor').replace('Capacitance of one ceramic capacitor, at the voltage it works at','Capacitance at DC bias').replace('Inductance in series with one ceramic capacitor','ESL per ceramic').replace('ESL of one ceramic capacitor','ESL per ceramic').replace('ESR of one ceramic capacitor','ESR per ceramic');
    }
    if(detailsView){val.setAttribute('aria-pressed','false');eq.setAttribute('aria-pressed','false');changes(comparison)}
 }
 val.onclick=exitChanges;eq.onclick=exitChanges;
 bar.querySelector('.wb-pin').before(switchToChanges);
 bar.append(expandButton('panel','inspector'));
 const extras=[['step','Load step','pulse','step'],['z','Output impedance','z','impedance'],['learn','Live equations','notebook','learn'],['changes','Design changes','change','changes'],['scope','Oscilloscope','wave2','stage'],['wave','Waveforms','wave2','stage'],['control','Control diagram','control','diagram'],['parts','Parts list','parts','real']];
 // A saved project's result wins over any previous design. "Tv" in older
 // projects refers to the main loop, with Load step as the secondary pane.
 const use=extras.find(t=>t[0]===W.tab)||extras[0];
 const selectView=k=>{
   more.dataset.view=k;
   grid.dataset.probing=String(k==='scope');
   relayout?.();
 };
 selectView(use[0]);
 const pick=h('select.lab-extra',{'aria-label':'Additional result'},extras.map(([k,name])=>new Option(name,k)));
 pick.value=use[0];
 const sym=h('span.lab-sym',icon(use[2]));
 const deep=ib('link','Open detailed analysis',()=>{
   if(pick.value==='scope')wire.help();else if(pick.value==='learn')U.learnBook(W.part);else if(pick.value==='changes')$('wb-changes').click();else U.go(extras.find(t=>t[0]===pick.value)[3])
 });
 const quickStep=btn('Load step',()=>{pick.value='step';pick.onchange()},'.cs-measure-action');
 const quickZ=btn('Impedance',()=>{pick.value='z';pick.onchange()},'.cs-measure-action');
 const quickScope=btn('Scope',()=>{pick.value='scope';pick.onchange()},'.cs-measure-action.quick7','Open the oscilloscope');
 const quickGroup=h('div.cs-measures',quickStep,quickZ,quickScope);
 const moreBar=h('div.lab-title',sym,quickGroup,pick,h('div.lab-space'),ib('notebook','Explain this result',()=>pick.value==='scope'?wire.help():U.learnBook(({step:'step',wave:'L',control:'diagram',parts:W.part,z:'impedance'})[pick.value])),deep,expandButton('extra','result'));
 const markPick=()=>{
   quickStep.setAttribute('aria-pressed',String(pick.value==='step'));quickZ.setAttribute('aria-pressed',String(pick.value==='z'));
   const short=['step','z'].includes(pick.value);quickGroup.hidden=!short;
   pick.classList.toggle('compact',short);
   pick.title='Switch result · '+pick.selectedOptions[0].label;
 };
 markPick();const special=h('div.lab-special');
 const slot=h('div.wave-slot',{hidden:true});
 more.append(moreBar,special,slot);
 const wire=U.wireScope(canvas,status,slot,on=>{
   if(on&&W.zoom==='circuit')W.toggleZoom('circuit');
   pick.value=on?'scope':W.scopeBack||'step';pick.onchange();
   if(on&&innerWidth<=900)more.scrollIntoView({block:'start',behavior:'instant'});
 });
 retire.add(wire.dispose);
 const plotExtra=U.wbDock(more);retire.add(()=>plotExtra.dispose());
 let lastRecord='',lastTopic='';
 const draw=force=>{
   const inText=['learn','changes'].includes(pick.value);
   moreBar.querySelector('.lab-space+.lab-iconbtn').hidden=inText;
   const probing=pick.value==='scope';
   deep.hidden=probing;
   if(probing)moreBar.querySelector('.lab-space+.lab-iconbtn').hidden=false;
   special.hidden=!inText;plotExtra(force);wire.sync(probing);
   if(!inText){special.replaceChildren();lastRecord='';return}
   const topic=pick.value==='learn'?W.part:'changes';
   const key=JSON.stringify([U.version,U.ready(),!!W.xb,W.epoch,topic,W.tm?.x===U.X,U.wbDiff()[0]]);
   if(!force&&key===lastRecord)return;
   lastRecord=key;
   const position=topic===lastTopic?special.scrollTop:0;lastTopic=topic;
   if(pick.value==='learn'){
     const opened=Array.from(special.querySelectorAll('details'),d=>d.open);
     special.replaceChildren(U.learnPanel(W.part));
     if(position)special.querySelectorAll('details').forEach((d,i)=>{if(opened[i]!==undefined)d.open=opened[i]});
   }else changes(special);
   special.scrollTop=position;
 };
 pick.onchange=event=>{
   if(pick.value==='scope'&&more.dataset.view!=='scope')W.scopeBack=more.dataset.view;
   selectView(pick.value);markPick();W.tab=pick.value;sym.replaceChildren(icon(extras.find(t=>t[0]===pick.value)[2]));
   // A result chosen from the menu must remain visible even in Focus.
   if(layout.active==='focus'&&event&&pick.value!=='scope')choose('studio');
   draw(true);U.saveWorkspace()
 };
 const switcher=h('nav.cs-pane-jump',{'aria-label':'Jump to workspace panel'});
 for(const [p,label,k] of [[sc,'Circuit','circuit'],[side,'Editor','panel'],[plot,'Loop','loop'],[more,'Results','extra']]){
   const jump=btn(label,()=>{if(W.zoom)W.toggleZoom(W.zoom);if((p===plot||p===more)&&layout.active==='focus')choose('studio');p.scrollIntoView({block:'start'});focusOn(p)});
   switcher.append(jump);
 }
 root.prepend(switcher);
 function indicatePane(){
  if(innerWidth>900)return;
  const panes=[sc,side,plot,more],top=switcher.getBoundingClientRect().bottom+7;
  const end=scrollY>0&&innerHeight+scrollY>=document.documentElement.scrollHeight-2;
  const target=panes.reduce((i,node,j)=>{
    const r=node.getBoundingClientRect();
    if(!r.height||r.bottom<=top||r.top>=innerHeight-50)return i;
    const gap=Math.abs(r.top-top);
    return end||gap<i.gap?{gap,j}:i;
  },{j:0,gap:Infinity});
  Array.from(switcher.children).forEach((button,i)=>{if(i===target.j)button.setAttribute('aria-current','location');else button.removeAttribute('aria-current')});
 }
 addEventListener('scroll',indicatePane,{passive:true});retire.add(()=>removeEventListener('scroll',indicatePane));
 addEventListener('resize',indicatePane);retire.add(()=>removeEventListener('resize',indicatePane));
 requestAnimationFrame(indicatePane);
 const resize=layout.mount(grid);relayout=resize;
 const maximized={circuit:sc,loop:plot,panel:side,extra:more};
 
 function fit(){
  grid.dataset.zoom=W.zoom||'';
  for(const [key,q] of Object.entries(maximized)){
   const b=q.querySelector('.lab-zoom,.cxExpand');q.classList.toggle('large',W.zoom===key);
   b.title=(W.zoom===key?'Restore ':'Expand ')+q.getAttribute('aria-label').toLowerCase();
   b.setAttribute('aria-label',b.title);b.setAttribute('aria-pressed',String(W.zoom===key));
  }
 }
 W.toggleZoom=k=>{
   const y=grid.getBoundingClientRect().top;
   W.zoom=W.zoom===k?'':k;fit();
   if(innerWidth<901&&(!W.zoom||y<0))(maximized[k]||grid).scrollIntoView({block:'start'});
 };
 W.redraw=()=>{U.metricChanges();if(grid.isConnected){chart();draw();panel(false,true);syncInspector()}};
 W.reselect=()=>{if(W.zoom)W.toggleZoom(W.zoom);detailsView=false;canvas.update({selected:W.part});panel(true);syncInspector();draw();U.saveWorkspace();if(innerWidth<901)side.scrollIntoView({block:'start'})};
 let v;
 U.follow(exact=>{
   if(!grid.isConnected)return;
   U.comparePoint();if(v!==U.version){canvas.update({selected:W.part});v=U.version}
   chart();draw();panel(false,exact);syncInspector()
 });
 fit();resize();
};
})();
