/** Two synchronized, sampled Bode plots. Values are interpolated in log Hz.
 * Every crossing annotation uses the solved crossing, never the nearest grid node.
 */
namespace Studio {
  export interface ScopeSeries {
    f:ArrayLike<number>; gain:ArrayLike<number>; phase:ArrayLike<number>; end:number;
  }
  export interface ScopeSpec extends ScopeSeries {
    phaseAxis:PhaseAxis;
    cross?:readonly (readonly [number,number,"down"|"up"])[];
    baseline?:ScopeSeries; stable:boolean;
  }

  export type PhaseMode="dc"|"raw"|"signed";
  export interface PhaseAxis {
    mode: PhaseMode; shift:number; critical:number; fallback:boolean;
  }
  // Signed loop T has a critical angle of -180 degrees. Rotating the view
  // rotates this angle as well. It never changes the loop seen by the solver.
  export function phaseAxis(view:string,low:number|null|undefined):PhaseAxis {
    const valid=typeof low==="number"&&Number.isFinite(low);
    const mode:PhaseMode=view==="dc"&&valid?"dc":view==="signed"?"signed":"raw";
    const shift=mode==="dc"&&valid?180-low:mode==="raw"?180:0;
    return {mode,shift,critical:shift-180,fallback:view==="dc"&&mode!=="dc"};
  }
  export function dualScope(host:HTMLElement,specs:ScopeSpec):()=>void {
    type Channel="gain"|"phase";
    type Sample={f:number;gain:number;phase:number};
    type Panel={left:number;right:number;center:number;read:(at:number|null)=>void};
    const ns="http://www.w3.org/2000/svg";
    const svg=document.createElementNS(ns,"svg");
    const bg="#121f34",axis="#a8bad1",white="#f0f5ff",ref="#93a8c0";
    const mint="#56e1c4",lilac="#b7a6ff";
    const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
    const number=(v:number,digits=2)=>Number.isFinite(v)?
      v.toFixed(digits).replace(/^-0\.00$/,"0.00").replace("-","−"):"—";
    const hz=(f:number,n=4)=>{
      const [unit,scale]=f>=1e6?["MHz",1e6] as const:f>=1e3?["kHz",1e3] as const:["Hz",1] as const;
      return +(f/scale).toPrecision(n)+" "+unit;
    };
    const tick=(f:number)=>hz(f,3).replace(/ ?Hz$/,"").replace(" ","");
    const xy=(x:number,y:number)=>x.toFixed(2)+" "+y.toFixed(2);
    const interpolate=(a:Sample,b:Sample,f:number):Sample=>{
      const z=Math.log(f/a.f)/Math.log(b.f/a.f);
      return {f,gain:a.gain+(b.gain-a.gain)*z,phase:a.phase+(b.phase-a.phase)*z};
    };
    function windowed(data:ScopeSeries):Sample[]{
      const out:Sample[]=[];
      if(!(data.end>0))return out;
      for(let i=0;i<data.f.length;i++){
        const f=data.f[i],a=out[out.length-1];
        if(f===undefined||!Number.isFinite(f)||f<=0||a&&a.f>=f)continue;
        const b={f,gain:data.gain[i]??NaN,phase:data.phase[i]??NaN};
        if(f>data.end){
          if(a&&a.f<data.end)out.push(interpolate(a,b,data.end));
          break;
        }
        out.push(b);
      }
      return out;
    }
    function at(data:Sample[],f:number):Sample|null {
      let lo=0,hi=data.length-1;
      if(hi<0||f<data[0]!.f||f>data[hi]!.f)return null;
      while(hi-lo>1) {
        const m=(lo+hi)>>1;
        if(data[m]!.f<=f)lo=m;else hi=m;
      }
      const a=data[lo]!,b=data[hi]!;
      return f===a.f?a:f===b.f?b:interpolate(a,b,f);
    }
    const axisInfo=specs.phaseAxis;
    const main=windowed(specs);
    const start=main[0]?.f??1,end=main[main.length-1]?.f??1;
    const prior=specs.baseline?windowed({...specs.baseline,end:Math.min(end,specs.baseline.end)}):[];
    const base=prior.filter(p=>p.f>=start);
    if(base.length&&base[0]!.f>start){
      const edge=at(prior,start);
      if(edge)base.unshift(edge);
    }
    const crossings=(specs.cross??[]).filter(([f,m])=>f>=start&&f<=end&&Number.isFinite(m))
      .map(([f,pm,slope])=>({f,pm,slope,clear:Math.abs(pm-360*Math.round(pm/360))}));
    const first=crossings.find(r=>r.slope==="down");
    const closest=crossings.slice().sort((a,b)=>a.clear-b.clear)[0];
    const multiple=crossings.length>1;
    const panels:Panel[]=[];
    let width=-1,height=-1,freq:number|null=null;
    svg.style.cssText='display:block;width:100%;height:100%;background:'+bg+
      ';font-family:"Source Sans","Segoe UI",sans-serif;font-variant-numeric:tabular-nums;touch-action:pan-y;cursor:crosshair';
    svg.setAttribute("class","cs-bode-scope");
    svg.dataset.phase=axisInfo.mode;
    svg.dataset.critical=String(axisInfo.critical);
    svg.setAttribute("role","slider");
    svg.setAttribute("tabindex","0");
    svg.setAttribute("aria-label","Bode plot. Use arrow keys to inspect gain and phase, Escape to reset.");
    svg.setAttribute("aria-valuemin",String(start));
    svg.setAttribute("aria-valuemax",String(end));
    host.replaceChildren(svg);

    function plot(k:Channel,x0:number,y0:number,w:number,h:number,stack:boolean):Panel {
      const gain=k==="gain",unit=gain?" dB":"°",color=gain?mint:lilac;
      const tight=h<124,small=w<345,mini=w<260,mid=y0+(tight?12:19);
      const pad=small?12:16,zt=gain?0:axisInfo.critical;
      const left=x0+(small?40:46),right=x0+w-pad;
      const top=y0+(tight?22:33),bottom=y0+h-(stack&&gain?10:tight?17:25);
      const H=bottom-top,W=right-left,axisSize=small||tight?11:12;
      const px=(f:number)=>left+W*Math.log(f/start)/Math.log(end/start);
      const points=main.concat(base).map(p=>p[k]).filter(Number.isFinite);
      const tickLeft=left-8;
      const g=document.createElementNS(ns,"g");
      svg.append(g);
      let buf="";
      function text(x:number,y:number,s:string,c:string,a="start",size=axisSize,bold=450){
        buf+='<text x="'+x+'" y="'+y+'" text-anchor="'+a+'" fill="'+c+'" font-size="'+size+'" font-weight="'+bold+'">'+s+'</text>';
      }
      function rule(x:number,y:number,x2:number,y2:number,c:string,dash="2 3",alpha=1){
        buf+='<path d="M'+xy(x,y)+' L'+xy(x2,y2)+'" fill="none" stroke="'+c+'" stroke-opacity="'+alpha+'" stroke-dasharray="'+dash+'"/>';
      }
      if(!gain){
        if(stack)rule(13,y0,w-13,y0,"#2a3b55","none");
        else rule(x0,11,x0,h-11,"#2a3b55","none");
      }
      const titleX=x0+pad;
      buf+='<circle cx="'+(titleX+3)+'" cy="'+(mid-4)+'" r="3.5" fill="'+color+'"/>';
      const label=axisInfo.mode==="dc"?"Relative":axisInfo.mode==="raw"?"Return":"Signed";
      const phaseTitle=(w<290?"Phase":label)+" · "+(w<290?"crit. ":"critical ")+zt+"°";
      text(titleX+14,mid,gain?"Gain (dB)":phaseTitle,white,"start",tight||mini||!gain&&w<360?12:14,600);
      if(points.length===0||W<36||H<15){
        text((left+right)/2,(top+bottom)/2,"No samples",axis,"middle");
        g.innerHTML=buf;
        return {left,right,center:y0+h/2,read:()=>{}};
      }
      let lo=Infinity,hi=-Infinity;
      for(const v of points){lo=Math.min(lo,v);hi=Math.max(hi,v)}
      if(!gain){
        lo=Math.min(lo,zt);
        hi=Math.max(hi,axisInfo.mode==="signed"?0:180);
      }
      const range=hi-lo||Math.max(1,Math.abs(hi)*.1);
      lo-=.075*range;hi+=.075*range;
      const py=(v:number)=>bottom-H*(v-lo)/(hi-lo);
      const target=(hi-lo)/Math.max(1.6,Math.min(7,H/24));
      const tickBase=10**Math.floor(Math.log10(target));
      const steps=gain?[1,2,2.5,5,10]:[1,1.5,2,3,4.5,6,9,10];
      const step=gain?(steps.find(r=>r*tickBase>=target*.86)??10)*tickBase:
        [15,30,45,90,180,360,720].find(r=>r>=target*.78)??720;
      for(let i=Math.ceil(lo/step),last=Math.floor(hi/step);i<=last&&i<Math.ceil(lo/step)+20;i++){
        const v=i*step,y=py(v);
        if(Math.abs(y-py(zt))>14||Math.abs(v-zt)<1e-8||zt<lo||zt>hi){
          if(Math.abs(v-zt)>1e-8)rule(left,y,right,y,"#35455d");
          text(tickLeft,y+3.75,String(+v.toPrecision(5)).replace("-","−"),axis,"end");
        }
      }
      if(zt>=lo&&zt<=hi){
        rule(left,py(zt),right,py(zt),"#7184a2","5 4",.83);
        if(Math.abs(zt/step-Math.round(zt/step))>1e-8)
          text(tickLeft,py(zt)+3.75,number(zt,0),axis,"end");
      }
      const dx=W/Math.log10(end/start);
      const tickLabel=(x:number,label:string,anchor="middle")=>{
        buf+='<g data-tick-x="'+x+'">';
        text(x,bottom+(tight?13:17),label,axis,anchor);
        buf+='</g>';
      };
      let lastX=-Infinity;
      for(let i=Math.floor(Math.log10(start));i<=Math.ceil(Math.log10(end));i++){
        for(const m of [1,2,5]){
          const f=m*10**i;
          if(f<start||f>end)continue;
          const x=px(f);
          if(m===1||dx>=56)rule(x,top,x,bottom,m===1?"#35465e":"#283951",m===1?"3 3":"1 4");
          if(stack&&gain)continue;
          if((m===1||dx>160)&&x-lastX>38&&x<right-23){
            tickLabel(x,tick(f));lastX=x;
          }
        }
      }
      if(!stack||!gain)tickLabel(right,"Hz","end");
      rule(left,top,left,bottom,"#3d4e68","none");
      rule(left,bottom,right,bottom,"#3d4e68","none");

      function curve(data:Sample[],prior:boolean){
        let d="",move=true;
        for(const p of data){
          if(!Number.isFinite(p[k])){move=true;continue}
          d+=(move?"M":"L")+xy(px(p.f),py(p[k]));move=false;
        }
        if(!d)return;
        const shape='d="'+d+'" fill="none" stroke-linejoin="round" stroke-linecap="round" ';
        if(prior)buf+='<path '+shape+'stroke="'+ref+'" stroke-width="1.6" stroke-dasharray="5 5" opacity=".9"/>';
        else buf+='<path '+shape+'stroke="'+color+'" stroke-width="5" opacity=".065"/><path '+shape+'stroke="'+color+'" stroke-width="2.1"/>';
      }
      curve(base,true);curve(main,false);
      const focus=gain?first:closest;
      for(const row of crossings){
        const x=px(row.f),sample=at(main,row.f),strong=row===focus;
        if(!sample||!Number.isFinite(sample[k]))continue;
        // The plotted phase branch may differ from the signed margin by full turns.
        const mark=row.pm+axisInfo.critical;
        const value=gain?0:mark+360*Math.round((sample.phase-mark)/360);
        if(value<lo||value>hi)continue;
        const y=py(value);
        rule(x,top,x,bottom,color,"3 4",strong ? .55 : .26);
        if(strong)buf+='<circle cx="'+x+'" cy="'+y+'" r="7.5" fill="'+color+'" opacity=".14"/>';
        buf+='<circle cx="'+x+'" cy="'+y+'" r="'+(strong?3.6:2.9)+'" fill="'+bg+'" stroke="'+color+'" stroke-width="2"/>';
      }
      const rightEdge=x0+w-pad;
      const rest=!specs.stable?(gain?"Unstable":""):gain?
        (first?(multiple&&!mini?"First ":"")+"fc  "+hz(first.f):specs.cross?"No falling fc":""):
        closest?(multiple?(mini?"Min "+number(closest.clear,1)+"° @ "+hz(closest.f,3):"Min  "+number(closest.clear)+"° at "+hz(closest.f)):"PM  "+number(closest.pm)+"°"):"";
      g.innerHTML=buf;
      const ticks=Array.from(g.querySelectorAll<SVGGElement>("[data-tick-x]"));
      const key=document.createElementNS(ns,"text"),guide=document.createElementNS(ns,"g");
      key.setAttribute("x",String(rightEdge));key.setAttribute("y",String(mid));
      key.setAttribute("font-weight","600");key.setAttribute("font-size",mini?"11":tight?"12":"13.5");
      key.setAttribute("text-anchor","end");
      guide.setAttribute("pointer-events","none");
      g.append(key,guide);
      function read(f:number|null){
        guide.replaceChildren();
        if(f===null){
          for(const tick of ticks)tick.style.visibility="";
          key.textContent=rest;
          key.setAttribute("fill",specs.stable?color:"#ffb180");return;
        }
        const v=at(main,f)?.[k],prior=at(base,f)?.[k],x=px(f);
        const arrow=v!==undefined&&Number.isFinite(v)?number(v)+unit:"—";
        const refOK=prior!==undefined&&Number.isFinite(prior);
        key.setAttribute("fill",color);
        key.innerHTML=(refOK&&w>=(gain?310:363)?'<tspan fill="'+ref+'" font-weight="450">'+number(prior)+unit+'   /   </tspan>':"")+arrow;
        let line='<path stroke="#e0efff" stroke-opacity=".74" stroke-dasharray="3 3" d="M'+xy(x,top)+'V'+bottom+'"/>';
        if(refOK)line+='<circle cx="'+x+'" cy="'+py(prior)+'" r="3.1" stroke="'+ref+'" fill="'+bg+'" stroke-width="1.5"/>';
        if(v!==undefined&&Number.isFinite(v)){
          line+='<path stroke="'+color+'" stroke-opacity=".46" stroke-dasharray="2 4" d="M'+xy(left,py(v))+'H'+right+'"/>';
          line+='<circle cx="'+x+'" cy="'+py(v)+'" r="4" stroke="'+bg+'" fill="'+color+'" stroke-width="1.6"/>';
        }
        if(!stack||!gain){
          const tx=clamp(x,left+18,right-40),ty=bottom+(tight?10:13);
          for(const tick of ticks)
            tick.style.visibility=Math.abs(Number(tick.dataset.tickX)-tx)<55?"hidden":"";
          line+='<rect x="'+(tx-40)+'" y="'+(ty-9)+'" width="80" height="18" rx="4" fill="#e1eefe"/>'+
            '<text x="'+tx+'" y="'+(ty+4)+'" text-anchor="middle" fill="'+bg+'" font-size="11.5" font-weight="650">'+hz(f,5)+'</text>';
        }
        guide.innerHTML=line;
      }
      return {left,right,center:y0+h/2,read};
    }
    const inspect=(f:number|null)=>{
      freq=f;
      panels.forEach(p=>p.read(f));
      const q=f??first?.f??start,s=at(main,q);
      svg.setAttribute("aria-valuenow",String(q));
      svg.setAttribute("aria-valuetext",hz(q,5)+(s?", gain "+number(s.gain)+" dB, "+axisInfo.mode+" phase "+number(s.phase)+" degrees, critical "+axisInfo.critical+" degrees":""));
    };
    function draw(){
      const w=host.clientWidth,h=host.clientHeight;
      if(w===width&&h===height)return;
      width=w;height=h;panels.length=0;svg.replaceChildren();
      if(!w||!h)return;
      svg.setAttribute("viewBox","0 0 "+width+" "+height);
      if(!main.length||end<=start){
        svg.innerHTML='<text x="50%" y="50%" text-anchor="middle" font-size="13" fill="'+axis+'">No frequency sweep available</text>';
        return;
      }
      const stacked=w<570;
      const W=stacked?w:w/2,H=stacked?h/2:h;
      panels.push(plot("gain",0,0,W,H,stacked),plot("phase",w-W,h-H,W,H,stacked));
      inspect(freq);
    }
    function move(e:PointerEvent){
      if(!panels.length)return;
      const r=svg.getBoundingClientRect(),x=(e.clientX-r.left)*width/r.width,y=(e.clientY-r.top)*height/r.height;
      const p=panels[width<570?(y<height/2?0:1):(x<width/2?0:1)]!;
      if(x<p.left||x>p.right)return inspect(null);
      const u=(x-p.left)/(p.right-p.left);
      inspect(clamp(start*Math.pow(end/start,u),start,end));
    }
    const reset=()=>inspect(null);
    function key(e:KeyboardEvent){
      if(!panels.length)return;
      if(e.key==="Escape")return reset();
      if(!["Home","End","ArrowLeft","ArrowDown","ArrowRight","ArrowUp"].includes(e.key))return;
      e.preventDefault();
      const step=Math.pow(end/start,(e.shiftKey?10:1)/400);
      const q=freq??first?.f??Math.sqrt(start*end);
      inspect(e.key==="Home"?start:e.key==="End"?end:clamp(e.key==="ArrowLeft"||e.key==="ArrowDown"?q/step:q*step,start,end));
    }
    svg.addEventListener("pointermove",move);
    svg.addEventListener("pointerdown",move);
    svg.addEventListener("pointerleave",reset);
    svg.addEventListener("pointercancel",reset);
    svg.addEventListener("keydown",key);
    svg.addEventListener("blur",reset);
    const observer=new ResizeObserver(draw);
    observer.observe(host);draw();
    return ()=>{
      observer.disconnect();
      svg.removeEventListener("pointermove",move);
      svg.removeEventListener("pointerdown",move);
      svg.removeEventListener("pointerleave",reset);
      svg.removeEventListener("pointercancel",reset);
      svg.removeEventListener("keydown",key);
      svg.removeEventListener("blur",reset);
      svg.remove();panels.length=0;
    };
  }
}
