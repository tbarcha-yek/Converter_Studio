/* The Circuit workspace uses the periodic solution for the current design.
   Probing is view state only. No test sources or electrical edits are made. */
(()=>{
"use strict";
const U=self.UI,h=U.h,W=U.W,S=self.PCM.show,icon=k=>U.labIcon(k),B=U.wbButton;
const A=(el,pressed)=>el.setAttribute('aria-pressed',String(pressed));
const bg=(s,fn,name,cl='')=>{const b=B(s,fn,cl,name);b.setAttribute('aria-label',name);return b};
const gesture='Click a wire for V. Shift-click for I. Drag between nodes for ΔV.';
const text=(el,t)=>{if(el.textContent!==t)el.textContent=t};
const wireAt=el=>el?.closest?.('.w7.usable');
U.wireScope=(canvas,status,slot,reveal)=>{
 const pane=canvas.querySelector('.cxPane');
 const open=bg([icon('wave2'),h('span','Probe')],()=>reveal(true),'Probe the circuit with the oscilloscope','.w7-open');
 open.title=gesture;status.insertBefore(open,status.querySelector('.cs-update'));
 let live=false,w,scope,mode='v',plus='',at=0,state={},prior='',lines=[],refs=[],band,drag,dirty=true;
 const current=()=>U.ready()?U.X?.wave:undefined;
 const get=id=>w?.probes&&Studio.signal(w.probes,id);
 const title=h('span.w7-state'),clock=h('span.w7-time'),track=h('input.w7-clock',{type:'range',min:0,max:2000,value:0,'aria-label':'Scrub through the switching period with cursor A'});
 const hint=h('div.w7-tip',{hidden:true,'aria-hidden':'true'});
 const pick=bg('V',()=>set('v'),'Probe voltage','.w7-v');
 const amps=bg('I',()=>set('i'),'Probe current in amperes','.w7-i');
 const diff=bg('ΔV',()=>set('d'),'Measure first node minus second node','.w7-d');
 const cancel=bg(icon('cross'),()=>reveal(false),'Close probes and return to results','.w7-close');
 const info=bg(icon('notebook'),help,'How to probe the schematic','.w7-help');
 const jump=bg(icon('arrow'),()=>slot.parentElement.scrollIntoView({block:'start'}),'Go to oscilloscope','.w7-jump');
 const back=bg('‹',()=>adjacent(-1),'Previous switching interval','.w7-back');
 const next=bg('›',()=>adjacent(1),'Next switching interval','.w7-next');
 const dock=h('div.w7-bar',{hidden:true,role:'group','aria-label':'Oscilloscope probes'},h('b','Probe'),h('div.w7-choices',pick,amps,diff),back,track,next,clock,title,jump,info,cancel);
 status.after(dock);
 const toggle=(button,value)=>{button.disabled=!value};
 const steps=()=>w?.intervals||w?.states||[];
 function adjacent(sign){
   const rows=steps();
   if(rows.length&&scope){
     const k=rows.indexOf(Studio.instant(rows,at)),r=rows[(k+sign+rows.length)%rows.length];
     scope.setTime((r.t0+r.t1)/2);
   }
 }
 track.oninput=()=>{if(w&&scope)scope.setTime(w.T*track.value/2000)};
 function help(){
   const dlg=U.dialog('Probe the switching period',
   h('p','The scope uses the Studio model at the current input and load. It shows one periodic record. A full bridge cycle may include two PWM intervals. Open Load step for a transient or SIMPLIS for a simulator comparison.'),
   h('p',h('b','V · Node voltage. '),'Select a highlighted wire. Hover for the node name and value at the selected cursor. The selectable wires follow the active schematic view. Use Power stage to see more branches.'),
   h('p',h('b','I · Branch current. '),'Select I or hold Shift when clicking. Hover to check the positive direction. Current is defined on a branch. At a junction, select the intended side.'),
   h('p',h('b','ΔV · Differential voltage. '),'Drag from the positive node to the negative one, or select ΔV and choose the two nodes in order. Only nodes with a shared reference can be subtracted. Escape cancels a pending pair.'),
   h('p','In probe mode, Tab to the wire group. Use arrows to change wires and Enter to select. Use + Trace for other calculated signals. Up to six traces are saved with your project.'),
   h('p','Select a trace label to measure it. Solo scales that signal to fill the plot so you can inspect millivolts alongside a large switching waveform. Choose A or B below the plot, or Shift-click the plot for B. Drag the lines or use arrow keys. View switches statistics between the visible window and A–B. AC subtracts each full-period mean. CSV always exports raw samples.'),
   h('p','Move either cursor on the plot or scrub below the circuit to see conducting devices in amber. The arrows step through switching intervals. On an edge, the cursor reads the new state. The last sample closes the record. For a multiphase buck, use Power stage to inspect hidden phases.'),
   h('p','The schematic is functional. Gate transitions, device capacitance, individual parallel components and other details without a solved signal cannot be probed. A zero-current interval can still have a commanded switch on.'),
   h('p','These probes leave the A and B injection points and export unchanged. Open Injections to change the AC loop measurement.'),
   B('Close',()=>dlg.close(),'.btn.main'));
 }
 function cursor(t){
   if(!live||!w)return;
   at=t;track.value=Math.round(t/w.T*2000);track.setAttribute('aria-valuetext',S(t,'s',6));
   const q=Studio.instant(steps(),t),on=q?.on||[];
   const cursorName=state.which==='b'?'B':'A';text(clock,cursorName+' '+S(t,'s',4));clock.title='Cursor '+cursorName+' · '+S(t,'s',7)+' of '+S(w.T,'s',6);
   const key=on.join(', ');
   const summary=mode==='d'?(plus?'− Select second node   ·   + '+get(plus)?.name:'+ Select first node'):key?key+' on':'All switches off';
   text(title,summary);title.title=(q?S(q.t0,'s',5)+' – '+S(q.t1,'s',5)+'   ·   ':'')+summary;
   if(key!==band){
     band=key;
     for(const [el,ids] of refs)el.classList.toggle('w7-on',ids.some(id=>on.includes(id)));
   }
 }
 function set(next){
   mode=next;plus='';hint.hidden=true;refresh();
 }
 function refresh(){
   A(pick,mode==='v');A(amps,mode==='i');A(diff,mode==='d');
   const ids=W.channels||[];
   let first=true;
   for(const el of lines){
     const {wire:v,amps:i}=el.dataset,a=get(v),b=get(i),key=mode==='i'?i:v;
     const signal=get(key),valid=!!(a||b),ok=mode==='d'?!!a&&!a.isolated:!!signal;
     el.classList.toggle('usable',valid);
     el.classList.toggle('aim',live&&ok);
     el.classList.toggle('positive',!!plus&&v===plus);
     el.classList.toggle('chosen',live&&ok&&ids.some(k=>k.split('/').some(id=>get(id)?.name===signal.name)));
     el.classList.remove('w7-over');
     if(live&&ok){
       el.setAttribute('role','button');el.setAttribute('aria-label','Probe '+signal.name+' ('+signal.unit+')');
       el.setAttribute('tabindex',first?'0':'-1');first=false;
     }else for(const k of ['role','aria-label','tabindex'])el.removeAttribute(k);
   }
   if(w&&live)cursor(at);
 }
 function changed(){
   drag=null;
   if(!pane.contains(hint))pane.append(hint);
   hint.hidden=true;lines=[...pane.querySelectorAll('.w7')];band=null;
   refs=lines.filter(el=>el.dataset.path).map(el=>[el,[el.dataset.path]]);
   for(const el of pane.querySelectorAll('.cxPart')){
     const ids=[...el.querySelectorAll('.cxRef')].map(s=>s.textContent).filter(s=>/^[QD](?:[A-Z0-9]+|r\d*|c)$/.test(s));
     if(ids.length)refs.push([el,ids]);
   }
   refresh();
 }
 canvas.onMapChange=changed;
 function clear(){
   scope?.dispose();scope=undefined;slot.replaceChildren();prior='';hint.hidden=true;
 }
 function mount(force=false){
   const x=current();
   if(!live)return;
   if(!x?.probes||!StudioOsc.timebase(x.t)){
     clear();const waiting=U.Xold||!U.X;
     slot.append(h('p.w7-empty',waiting?'Solving switching period…':U.X.error||'No periodic waveforms are available at this operating point.'));
     text(title,waiting?'Solving…':'No period');text(clock,'—');return;
   }
   let {probes,channels}=Studio.scopeRecords(x.probes,W.channels);
   if(!channels.length)channels=['vo',get('iL1')?'iL1':get('iL')?'iL':'im'].filter(id=>get(id));
   const tag=channels.join(',');
   if(!force&&scope&&tag===prior)return;
   clear();W.channels=channels;prior=tag;
   for(const id of Object.keys(probes)){
     const s=probes[id];
     if(s.direction&&!s.note)probes[id]={...s,note:s.direction};
   }
   scope=U.oscillator(slot,{...x,probes},channels,{cursor,add,remove,state});
   refresh();
 }
 function save(ids){
   W.channels=ids;
   if(!live)reveal(true);else {mount(true);U.saveWorkspace()}
 }
 function remove(id){
   const remain=(W.channels||[]).filter(k=>k!==id);if(remain.length)save(remain);
 }
 function add(id){
   if(!id||!w||w!==current())return;
   const ids=(W.channels||[]).filter(k=>k!==id&&(!get(id)||get(k)?.name!==get(id).name));
   if(ids.length>=6){U.say('All six traces are in use. Remove a trace before adding another.');return}
   state.active=id;save([...ids,id]);
 }
 function sync(visible){
   const changedView=visible!==live;
   live=visible;slot.hidden=!live;dock.hidden=!live;status.hidden=live;
   canvas.classList.toggle('w7-live',live);
   const x=current(),fresh=w!==x;
   if(changedView||fresh||dirty){
     dirty=false;w=x;plus='';drag=null;band=null;at=0;
     if(!live)mode='v';
     for(const [el] of refs)el.classList.remove('w7-on');
     clear();changed();
     for(const b of [pick,amps,diff,track,next,back])toggle(b,!!w?.probes);
   }
   if(live)mount();
 }
 function error(msg){U.say(msg);hint.hidden=true}
 function pair(a,b){
   try{Studio.difference(w.probes,a,b)}
   catch(err){error(err.message);return}
   plus='';set('v');add(a+'/'+b);
 }
 function select(el,shift){
   if(!w||w!==current())return;
   const {wire:v,amps:i}=el.dataset;
   if(shift||mode==='i'){
     if(!get(i))return error('No solved branch current here. Select the wire on the component side of a junction.');
     add(i);return;
   }
   if(mode==='d'){
     if(!get(v)||get(v).isolated)return error('Choose a marked node voltage with a known return.');
     if(!plus){plus=v;refresh()}else pair(plus,v);
     return;
   }
   if(!get(v))return error('Current only at this wire. Shift-click or select I to measure it.');
   add(v);
 }
 function leave(){
   hint.hidden=true;
   for(const line of lines)line.classList.remove('w7-over');
 }
 function hover(el,e){
   if(!w||!el||w!==current())return leave();
   const {wire:v,amps:i}=el.dataset;
   const isI=e?.shiftKey||(!drag&&mode==='i'),node=isI?i:v;
   const trace=get(node),alt=get(isI?v:i);
   const tip=trace?[trace.name,live?S(StudioOsc.value(w.t,trace.y,at),trace.unit,5):null,trace.direction||null]:[];
   if(!live&&trace)tip.push(isI?'Click for current':'Click for voltage');
   if(alt)tip.push(isI?'V · '+alt.name:'Shift · '+alt.name);
   if(mode==='d')tip.unshift(plus?'−':'＋');
   if(!tip.length)return leave();
   for(const line of lines)line.classList.toggle('w7-over',line===el||!!trace&&(isI?line.dataset.amps:line.dataset.wire)===node);
   text(hint,tip.filter(Boolean).join('   ·   '));hint.hidden=false;
   const r=pane.getBoundingClientRect(),b=el.getBoundingClientRect(),x=(e?.clientX??b.left+b.width/2)-r.left,y=(e?.clientY??b.top+b.height/2)-r.top;
   hint.style.left=Math.max(4,Math.min(x-hint.offsetWidth/2,r.width-hint.offsetWidth-4))+'px';
   hint.style.top=Math.max(3,Math.min(r.height-hint.offsetHeight-3,y>hint.offsetHeight+18?y-hint.offsetHeight-15:y+18))+'px';
 }
 function pointerDown(e){
   const el=wireAt(e.target);
   if(!el||!w||w!==current()||e.button!==0||!e.isPrimary)return;
   e.preventDefault();e.stopPropagation();pane.setPointerCapture(e.pointerId);
   drag={id:e.pointerId,el,x:e.clientX,y:e.clientY,shift:e.shiftKey};
 }
 function pointerMove(e){
   if(drag&&drag.id===e.pointerId){
     drag.moved=drag.moved||Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>6;
     if(drag.moved){
       const start=drag.el.dataset.wire;
       for(const el of lines)el.classList.toggle('positive',!!start&&el.dataset.wire===start);
       hover(wireAt(document.elementFromPoint(e.clientX,e.clientY)),e);
     }
   }else if(e.pointerType==='mouse')hover(wireAt(e.target),e);
 }
 function pointerUp(e){
   if(!drag||drag.id!==e.pointerId)return;
   const from=drag,to=wireAt(document.elementFromPoint(e.clientX,e.clientY));
   drag=null;leave();refresh();
   if(!from.moved)return select(from.el,e.shiftKey||from.shift);
   if(to&&w&&w===current())pair(from.el.dataset.wire,to.dataset.wire);
 }
 function cancelPair(e){
   if(live&&e.key==='Escape'&&(plus||drag)&&!document.querySelector('dialog[open]')){
     plus='';drag=null;leave();refresh();e.preventDefault();e.stopPropagation();
   }
 }
 document.addEventListener('keydown',cancelPair,true);
 function key(e){
   const el=wireAt(e.target);if(!el)return;
   if(e.key===' '||e.key==='Enter')select(el,e.shiftKey);
   else if(/^(Arrow(Right|Down|Left|Up)|Home|End)$/.test(e.key)&&!e.shiftKey){
     const items=lines.filter(s=>s.classList.contains('aim')),n=items.length;
     if(!n)return;
     const i=items.indexOf(el),step=/Left|Up/.test(e.key)?-1:1;
     const target=items[e.key==='Home'?0:e.key==='End'?n-1:(i+step+n)%n];
     el.setAttribute('tabindex','-1');target.setAttribute('tabindex','0');target.focus({preventScroll:true});
   }else return;
   e.preventDefault();e.stopPropagation();
 }
 pane.addEventListener('pointerdown',pointerDown,true);
 pane.addEventListener('pointermove',pointerMove);
 pane.addEventListener('pointerup',pointerUp,true);
 pane.addEventListener('pointercancel',()=>{drag=null;leave();refresh()});
 pane.addEventListener('lostpointercapture',()=>{if(drag){drag=null;leave();refresh()}});
 pane.addEventListener('pointerleave',leave);
 pane.addEventListener('keydown',key,true);
 pane.addEventListener('focusin',e=>hover(wireAt(e.target)));
 pane.addEventListener('focusout',leave);
 pane.addEventListener('wheel',leave);
 function dispose(){document.removeEventListener('keydown',cancelPair,true);canvas.onMapChange=null;clear()}
 return {sync,dispose,help};
};
})();
