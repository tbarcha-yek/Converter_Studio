/* One analytical switching period. The caller owns selected probes and the
   schematic. This view owns rendering, frequency-independent SI readouts,
   and two synchronized time cursors. */
(() => {
  "use strict";
  const U=self.UI,h=U.h,M=StudioOsc,fmt=self.PCM.show;
  const colors=["#63e1c6","#ffbb75","#86bfff","#c8a7ff","#ff8d9d","#dbe980"];
  const accents={a:"#a5cfff",b:"#ffd195"};
  const bound=(x,a,b)=>Math.max(a,Math.min(x,b));
  const sv=(tag,props,...children)=>{
    const node=document.createElementNS("http://www.w3.org/2000/svg",tag);
    for(const k in props)node.setAttribute(k,props[k]);
    node.append(...children);return node;
  };
  const svgText=(x,y,s,fill,anchor="start",size=11,weight=500)=>sv("text",
    {x,y,fill,"font-size":size,"text-anchor":anchor,"font-weight":weight},s);
  const line=(x,y,X,Y,color,dash="none")=>sv("line",{x1:x,y1:y,x2:X,y2:Y,stroke:color,"stroke-dasharray":dash});
  // Fit an engineering scale to each lane. Δ quantities use independent prefixes.
  function ticks(lo,hi,count){
    const spacing=(hi-lo)/count,base=10**Math.floor(Math.log10(spacing));
    const step=([1,2,2.5,5,10].find(z=>z*base>=spacing*.88)||10)*base;
    const values=[],first=Math.ceil(lo/step);
    for(let i=0;i<20;i++){
      const x=(first+i)*step;
      if(x>hi)break;
      values.push(x);
    }
    return {values,step};
  }
  function labels(lo,hi,unit,step){
    const exp=bound(Math.floor(Math.log10(Math.max(Math.abs(lo),Math.abs(hi))||1)/3),-5,3);
    const scale=10**(3*exp),suffix=["f","p","n","µ","m","","k","M","G"][5+exp]+unit;
    const digits=bound(Math.ceil(-Math.log10(step/scale)+.01),0,8);
    return x=>String(+((x/scale).toFixed(digits))).replace("-","−")+" "+suffix;
  }
  const tip="Click to place the selected cursor. Shift-click for B. Drag either line. A or B selects a cursor. Arrow keys move it, Shift speeds up.";
  const icons={
    zoom:"M4 4v16M20 4v16M10 8l-4 4 4 4M14 8l4 4-4 4",
    reset:"M3 9a9 9 0 1 1 1 9M3 3v6h6",
    csv:"M12 2v13m-5-5 5 5 5-5M4 15v5h16v-5"
  };
  function button(key,title,click,content){
    return h("button.osc7-"+key,{type:"button",title,"aria-label":title,onclick:click},
      content||sv("svg",{width:16,height:16,viewBox:"0 0 24 24",fill:"none","aria-hidden":"true",stroke:"currentColor","stroke-width":1.8,"stroke-linecap":"round","stroke-linejoin":"round"},sv("path",{d:icons[key]})));
  }
  U.oscillator=(host,w,ids,actions)=>{
    const root=h("div.osc7",{"aria-label":"Oscilloscope · one steady-state period",role:"group"});
    host.append(root);
    const t=w?.t,all=w?.probes||{},state=actions.state||{};
    if(!t||!M.timebase(t)){
      root.append(h("p.osc7-empty","No switching period at this operating point."));
      return {active:()=>"",setTime(){},dispose:()=>root.remove()};
    }
    const keys=Object.keys(all).filter(k=>all[k]?.y&&M.valid(all[k].y,t.length));
    const selected=Array.from(new Set(ids)).filter(id=>keys.includes(id)).slice(0,colors.length);
    const start=t[0],end=t[t.length-1],span=end-start;
    const traces=selected.map((id,i)=>{
      const p=all[id],avg=M.moments(t,p.y,start,end).avg;
      return {id,name:p.name,unit:p.unit,note:p.note,y:p.y,avg,color:colors[i],channel:"CH"+(i+1)};
    });
    const last=traces.at(-1);
    const active=()=>traces.find(c=>c.id===state.active)||last;
    if(last&&(state.last!==last.id||!selected.includes(state.active)))state.active=last.id;
    state.last=last?.id;
    const picker=h("select.osc7-add",{"aria-label":"Add waveform",title:"Add a voltage or current trace"},
      h("option",{value:"",disabled:true,selected:true},traces.length===colors.length?"6 traces":"+ Trace"));
    const groups={V:h("optgroup",{label:"Voltages (V)"}),A:h("optgroup",{label:"Currents (A)"})};
    const seen=new Set(),currentNames=new Set(traces.map(c=>c.name));
    for(const id of keys){
      const c=all[id];
      if(seen.has(c.name))continue;
      seen.add(c.name);
      groups[c.unit]?.append(h("option",{value:id,disabled:currentNames.has(c.name),title:c.note},c.name));
    }
    picker.append(groups.V,groups.A);
    picker.disabled=traces.length===colors.length||keys.length===traces.length;
    picker.onchange=()=>{const id=picker.value;picker.value="";if(id)actions.add(id);};
    if(!traces.length){
      root.append(h("div.osc7-tools",picker),h("p.osc7-empty","Select a trace or probe a wire on the schematic."));
      return {active:()=>"",setTime(){},dispose:()=>root.remove()};
    }
    // Preserve the fraction of a period when the user edits the clock.
    const fraction=x=>(x-start)/span;
    const from=(x,f)=>start+span*(Number.isFinite(x)?bound(x,0,1):f);
    let lo=from(state.left,0),hi=from(state.right,1);
    if(hi-lo<span*1e-7){lo=start;hi=end;}
    const pos={a:bound(from(state.a,.2),lo,hi),b:bound(from(state.b,.7),lo,hi)};
    let which=state.which==="b"?"b":"a",drag=null,area=null,disposed=false;
    const offset=c=>state.ac?c.avg:0;
    const value=(c,k)=>M.value(t,c.y,pos[k])-offset(c);
    const graph=sv("svg",{role:"slider","aria-label":"Switching waveforms. "+tip,tabindex:0,
      "aria-orientation":"horizontal",width:"100%",height:"100%"});
    const chart=h("div.osc7-plot",{title:tip},graph);
    const chips=h("div.osc7-traces",{"aria-label":"Select a waveform to measure"});
    for(const c of traces){
      const name=c.channel+" · "+c.name+" ("+c.unit+")"+(c.note?" · "+c.note:"");
      const focus=button("focus","Measure "+name,()=>{
        state.active=c.id;draw();
      },h("span",c.name));
      const remove=button("remove","Remove "+c.name,()=>actions.remove(c.id),"×");
      remove.disabled=traces.length===1;
      const item=h("span.osc7-trace",{"data-id":c.id,style:{"color":c.color}},focus,remove);
      chips.append(item);c.el=item;c.focus=focus;
    }
    const ac=button("ac","Toggle AC coupling. AC subtracts the full-period mean of each trace.",()=>{
      state.ac=!state.ac;draw();
    },"DC");
    const zoom=button("zoom","Zoom to the time between A and B",()=>{
      if(Math.abs(pos.b-pos.a)<span*1e-7)return;
      lo=Math.min(pos.a,pos.b);hi=Math.max(pos.a,pos.b);draw();
    });
    const reset=button("reset","Restore the full period",()=>{lo=start;hi=end;draw();});
    const csv=button("csv","Download raw traces in seconds, volts and amperes for the full period",()=>{
      U.save("Scope_"+(U.projectRevision?.()||"waveforms")+".csv",M.csv(t,traces),"text/csv;charset=utf-8");
    });
    const solo=button("solo","Show only the selected trace at its own scale. CSV keeps all traces.",()=>{
      state.solo=!state.solo;draw();
    },"Solo");
    if(traces.length<2)state.solo=false;
    solo.disabled=traces.length<2;
    const measured=h("span.osc7-current",{"aria-live":"polite"});
    const tools=h("div.osc7-tools",picker,measured,chips,solo,ac,zoom,reset,csv);
    tools.classList.toggle("full",traces.length===colors.length);
    chips.style.setProperty("--trace-count",traces.length);
    const rows={},vals={};
    for(const k of ["a","b","d"]){
      const label=k==="d"?"Δ":k.toUpperCase();
      const elems=[h("b",label),h("span"),h("strong")];vals[k]=elems;
      rows[k]=k==="d"?h("div.osc7-diff",{title:"B minus A"},elems):
        button("mark","Select cursor "+label,()=>{move(k,pos[k]);graph.focus({preventScroll:true});},elems);
      rows[k].dataset.cursor=k;
    }
    const cursorLine=h("div.osc7-read",rows.a,rows.b,rows.d);
    const region=button("region","Measure the visible range or only the interval between the cursors",()=>{
      state.interval=!state.interval;read();
    },"View");
    const stats=h("div.osc7-stats",region),fields={};
    for(const [k,name] of [["avg","Avg"],["rms","RMS"],["pp","P–P"],["min","Min"],["max","Max"]]){
      const cell=h("span.osc7-stat",h("span",name),h("strong"));
      fields[k]=cell;stats.append(cell);
    }
    const help=h("div.osc7-help",h("span","Click or drag a cursor · Shift-click for B · Use ← / → to fine-tune"),h("span","One period · CSV keeps DC"));
    root.append(tools,chart,cursorLine,stats,help);
    function read(){
      if(disposed||!area)return;
      const c=active(),left=area.x(lo),right=area.x(hi);
      state.left=fraction(lo);state.right=fraction(hi);
      state.a=fraction(pos.a);state.b=fraction(pos.b);state.which=which;
      const interval=!!state.interval;
      const from=interval?Math.min(pos.a,pos.b):lo,to=interval?Math.max(pos.a,pos.b):hi;
      const r=M.moments(t,c.y,from,to,offset(c));
      if(r&&state.ac&&from===start&&to===end)r.avg=0;
      stats.style.setProperty("--trace",c.color);
      stats.setAttribute("aria-label","Statistics for "+c.name+" in "+(state.ac?"AC":"DC")+" coupling");
      for(const key in fields){
        fields[key].lastChild.textContent=r?fmt(r[key],c.unit,area.compact?4:5):"—";
        fields[key].title=c.name+" · "+fmt(from,"s",6)+" to "+fmt(to,"s",6)+" · "+
          (r?fmt(r[key],c.unit,8):"Separate the cursors to measure an interval");
      }
      region.textContent=interval?"A–B":"View";
      region.setAttribute("aria-pressed",String(interval));
      zoom.disabled=Math.abs(pos.b-pos.a)<span*1e-7;
      reset.disabled=lo===start&&hi===end;
      const cur=area.controls;cur.replaceChildren();
      const xa=area.x(pos.a),xb=area.x(pos.b);
      if(interval)cur.append(sv("rect",{x:Math.min(xa,xb),width:Math.abs(xa-xb),y:area.top,height:area.bottom-area.top,fill:"#98c7ff","fill-opacity":.085}));
      const both=Math.abs(xa-xb)<24;
      for(const k of ["a","b","d"]){
        const d=k==="d",xv=d?pos.b-pos.a:pos[k],yv=d?value(c,"b")-value(c,"a"):value(c,k);
        const a=fmt(xv,"s",5),b=fmt(yv,c.unit,5);
        vals[k][1].textContent=a;vals[k][2].textContent=b;
        const title=(d?"B − A":"Cursor "+k.toUpperCase())+" · "+a+" · "+c.name+" "+b;
        rows[k].title=title;
        if(d)continue;
        rows[k].setAttribute("aria-pressed",String(k===which));
        if(k===which){
          graph.setAttribute("aria-valuetext",title);
          graph.setAttribute("aria-valuenow",pos[k]);
        }
        const x=area.x(pos[k]),accent=accents[k];
        cur.append(line(x,area.top-2,x,area.bottom,accent,k===which?"none":"3 3"));
        for(const tr of traces)if(tr===c||(!state.solo&&traces.length<4)){
          const y=tr.py(value(tr,k));
          if(y<tr.floor||y>tr.ceiling)continue;
          cur.append(sv("circle",{cx:x,cy:y,r:tr===c?3.5:2.5,fill:tr.color,stroke:"#0e2037","stroke-width":1.1}));
        }
        const anchor=both?bound((xa+xb)/2,left+18,right-18)+((k==="a")===(xa<=xb)?-10:10):x;
        cur.append(sv("rect",{x:anchor-8,y:0,width:16,height:15,rx:3,fill:k===which?accent:"#283b55"}),
          svgText(anchor,11.5,k.toUpperCase(),k===which?"#11233c":accent,"middle",11,750));
      }
    }

    function draw(){
      const width=chart.clientWidth;
      if(disposed||width<135)return;
      const focused=active(),packed=width<300+traces.length*90||traces.some(c=>c.name.length>17);
      tools.classList.toggle("packed",packed);
      const label=focused.channel+" · "+focused.name;
      if(measured.textContent!==label)measured.textContent=label;
      measured.style.color=focused.color;
      measured.title=focused.focus.title;
      // Give every signal an unambiguous ID in a narrow dock. Keep the
      // selected signal's complete human-readable name above the legend.
      for(const c of traces)c.focus.lastChild.textContent=c.name;
      if(packed&&traces.some(c=>c.focus.lastChild.scrollWidth>c.focus.lastChild.clientWidth)){
        for(const c of traces)c.focus.lastChild.textContent=c.channel;
      }
      const height=chart.clientHeight,large=width>720&&height>250;
      if(height<72)return;
      const textSize=large?13:11.5;
      graph.setAttribute("viewBox","0 0 "+width+" "+height);
      graph.setAttribute("aria-valuemin",lo);graph.setAttribute("aria-valuemax",hi);
      graph.replaceChildren();
      const selected=focused.el,visible=state.solo?[focused]:traces;
      solo.setAttribute("aria-pressed",String(!!state.solo));
      chips.classList.toggle("solo",!!state.solo);
      for(const c of traces){
        c.focus.setAttribute("aria-pressed",String(c===focused));
        c.el.classList.toggle("active",c===focused);
      }
      if(selected.offsetLeft<chips.scrollLeft||selected.offsetLeft+selected.offsetWidth>chips.scrollLeft+chips.clientWidth)
        chips.scrollLeft=selected.offsetLeft;
      ac.textContent=state.ac?"AC":"DC";
      ac.setAttribute("aria-pressed",String(!!state.ac));
      const controls=sv("g",{"aria-hidden":"true"});
      const top=18,bottom=height-(large?25:18);
      const groups=["V","A"].map(u=>visible.filter(c=>c.unit===u)).filter(g=>g.length);
      const gap=groups.length===1?0:(large?20:8),lane=(bottom-top-gap)/groups.length;
      const levels=groups.map((g,i)=>{
        const bounds=g.map(c=>M.moments(t,c.y,lo,hi,offset(c)));
        let min=Math.min(...bounds.map(r=>r.min)),max=Math.max(...bounds.map(r=>r.max));
        const flat=max-min<Math.max(1e-14,Math.abs(max)*1e-11);
        const padding=flat?Math.max(.001,.035*Math.abs(max)):(max-min)*(lane<60?.16:.1);
        min-=padding;max+=padding;
        const y=top+i*(lane+gap),unit=g[0].unit,out=v=>y+lane*(max-v)/(max-min);
        for(const c of g){c.py=out;c.floor=y;c.ceiling=y+lane;}
        let {values,step}=ticks(min,max,Math.max(2.1,Math.min(7,lane/(large?37:25))));
        if(values.length<2)({values,step}=ticks(min,max,3.4));
        const label=labels(min,max,unit,step);
        const lines=values.map(v=>({y:out(v),text:label(v),v})).reverse();
        if(lines.length<2||lane<28){
          const marks=lane<24?[.5]:flat?[.13,.87]:[padding/(max-min),1-padding/(max-min)];
          const exactLabel=labels(min,max,unit,(max-min)/100);
          lines.splice(0,lines.length,...marks.map(k=>{
            const v=max-k*(max-min);
            return {y:out(v),text:exactLabel(v),v};
          }));
        }
        return {y,lines};
      });
      const maxLabel=Math.max(...levels.flatMap(d=>d.lines.map(l=>l.text.length)));
      const left=Math.min(width*.37,Math.max(40,maxLabel*(large?6.8:5.65)+12)),right=width-(large?25:16);
      const x=v=>left+(right-left)*(v-lo)/(hi-lo);
      area={x,left,right,top,bottom,controls,compact:width<405};
      const axis="#b2c6df",grid="#344762";
      const xt=ticks(lo,hi,Math.max(2,Math.min(10,(right-left)/(large?110:68))));
      const timeFmt=labels(lo,hi,"s",xt.step*.01);
      const text=(xx,s,anchor)=>svgText(xx,bottom+(large?19:14),s,axis,anchor,textSize);
      const t0=timeFmt(lo),t1=timeFmt(hi),factor=large?6.8:5.75;
      graph.append(text(left,t0,"start"),text(right,t1,"end"));
      for(const mark of xt.values){
        const xx=x(mark),s=timeFmt(mark);
        if(xx-left>1&&right-xx>1)graph.append(line(xx,top,xx,bottom,grid,"3 4"));
        if(xx-left>factor*(t0.length+s.length*.5+1)&&right-xx>factor*(t1.length+s.length*.5+1))graph.append(text(xx,s,"middle"));
      }
      for(const l of levels){
        let prev=-Infinity;
        graph.append(sv("rect",{x:left,y:l.y,width:right-left,height:lane,fill:"none",stroke:"#344762","stroke-opacity":.65}));
        for(const y of l.lines){
          if(y.y-prev<textSize+1)continue;
          graph.append(line(left,y.y,right,y.y,y.v===0?"#617590":grid,y.v===0?"5 3":"3 4"),
             svgText(left-8,y.y+textSize*.31,y.text,axis,"end",textSize));
          prev=y.y;
        }
      }
      for(const c of visible.slice().sort((a,b)=>Number(a===focused)-Number(b===focused))){
        const px=(xx,y)=>x(xx).toFixed(2)+" "+c.py(y-offset(c)).toFixed(2);
        // Clipped windows can start and end between samples. Preserve both
        // sides of internal jumps and do not synthesize a finite rise time.
        let d="M"+px(lo,M.value(t,c.y,lo));
        for(let i=0;i<t.length;i++)if(t[i]>lo&&t[i]<hi)d+=" L"+px(t[i],c.y[i]);
        let j=t.length-1;while(j>0&&t[j-1]>=hi)j--;
        d+=" L"+px(hi,t[j]===hi?c.y[j]:M.value(t,c.y,hi));
        graph.append(sv("path",{d,fill:"none",stroke:c.color,"stroke-width":c===focused?2:1.6,
          "stroke-linejoin":"round","stroke-opacity":c===focused?1:.83,"data-probe":c.id}));
      }
      graph.append(controls);
      read();
    }
    function move(k,v){
      if(!Number.isFinite(v)||disposed)return;
      which=k;pos[k]=bound(v,lo,hi);read();actions.cursor(pos[which]);
    }
    const pointerX=e=>(e.clientX-graph.getBoundingClientRect().left);
    function point(e){
      if(!area||!drag||e.pointerId!==drag.id)return;
      const ratio=bound((pointerX(e)-area.left)/(area.right-area.left),0,1);
      move(drag.k,lo+ratio*(hi-lo));
    }
    graph.addEventListener("pointerdown",e=>{
      if(!area||e.button!==0||drag)return;
      const x=pointerX(e),da=Math.abs(x-area.x(pos.a)),db=Math.abs(x-area.x(pos.b));
      const k=e.shiftKey?"b":Math.min(da,db)<=10&&da!==db?(da<db?"a":"b"):which;
      graph.setPointerCapture(e.pointerId);graph.focus({preventScroll:true});e.preventDefault();
      drag={id:e.pointerId,k};point(e);
    });
    graph.addEventListener("pointermove",point);
    graph.addEventListener("pointerup",e=>{point(e);if(e.pointerId===drag?.id)drag=null;});
    graph.addEventListener("lostpointercapture",()=>drag=null);
    graph.addEventListener("keydown",e=>{
      if(e.altKey||e.metaKey||e.ctrlKey)return;
      const key=e.key.toLowerCase(),step=(hi-lo)/(e.shiftKey?50:500);
      if(key==="a"||key==="b")move(key,pos[key]);
      else if(key==="arrowleft"||key==="arrowdown")move(which,pos[which]-step);
      else if(key==="arrowright"||key==="arrowup")move(which,pos[which]+step);
      else if(key==="home"||key==="end")move(which,key==="home"?lo:hi);
      else return;
      e.preventDefault();e.stopPropagation();
    });
    let frame=0;
    const obs=new ResizeObserver(()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(draw);});
    obs.observe(chart);draw();actions.cursor(pos[which]);
    return {
      active:()=>active().id,
      setTime(v){
        if(!Number.isFinite(v)||disposed)return;
        if(v<lo||v>hi){lo=start;hi=end;draw();}
        move("a",v);
      },
      dispose(){disposed=true;cancelAnimationFrame(frame);obs.disconnect();root.remove();}
    };
  };
})();
