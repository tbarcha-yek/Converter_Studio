/** Time-domain scope math. Samples at a switching edge may share the same
 * timestamp. They describe a discontinuity, never a ramp of invented width. */
namespace StudioOsc {
  type Samples = ArrayLike<number>;
  export type Trace = {name:string; unit:"A"|"V"; y:Samples};
  export type Moments = {min:number; max:number; avg:number; rms:number; pp:number};
  export function timebase(t:Samples) {
    if(t.length<2||!(t[t.length-1]!>t[0]!))return false;
    for(let i=0;i<t.length;i++)if(!Number.isFinite(t[i])||(i>0&&t[i]!<t[i-1]!))return false;
    return true;
  }
  export function valid(y:Samples,n:number) {
    if(y.length!==n)return false;
    for(let i=0;i<n;i++)if(!Number.isFinite(y[i]))return false;
    return true;
  }
  // First sample strictly after x. Thus a cursor at an edge reads the new state.
  function after(t:Samples,x:number) {
    let a=0,b=t.length;
    while(a<b){const m=(a+b)>>>1;if(t[m]!<=x)a=m+1;else b=m;}
    return a;
  }
  function between(a:number,b:number,y0:number,y1:number,x:number) {
    return x===a?y0:x===b?y1:y0+(x-a)/(b-a)*(y1-y0);
  }
  export function value(t:Samples,y:Samples,x:number) {
    const j=after(t,x);
    return j===0?y[0]!:j===t.length?y[j-1]!:between(t[j-1]!,t[j]!,y[j-1]!,y[j]!,x);
  }
  /** Exact time integrals of the piecewise-linear samples, clipped to the time
   * window. Only nonzero segments contribute to extrema at window boundaries.
   * A single instant has no time average. The offset is the full record mean
   * for AC coupling, independent of zoom and cursor order. */
  export function moments(t:Samples,y:Samples,from:number,to:number,offset=0):Moments|null {
    const a=Math.max(t[0]!, Math.min(from,to)),b=Math.min(t[t.length-1]!,Math.max(from,to));
    if(!(b>a)||!Number.isFinite(offset))return null;
    let mn=Infinity,mx=-Infinity,avg=0,square=0;
    // Accumulate area around a nearby level to retain small ripple on a DC rail.
    const ref=value(t,y,a)-offset;
    for(let j=after(t,a); j<t.length&&t[j-1]!<b; j++){
      const x0=t[j-1]!,x1=t[j]!,l=Math.max(x0,a),r=Math.min(x1,b);
      if(!(r>l))continue;
      const p=between(x0,x1,y[j-1]!,y[j]!,l)-offset;
      const q=between(x0,x1,y[j-1]!,y[j]!,r)-offset;
      const weight=(r-l)/(b-a);
      mn=Math.min(mn,p,q);mx=Math.max(mx,p,q);
      avg+=weight*((p-ref)+(q-ref))*0.5;
      square+=weight*(p*p+p*q+q*q)/3;
    }
    if(!Number.isFinite(mn)||!Number.isFinite(mx))return null;
    return {min:mn,max:mx,avg:ref+avg,rms:Math.sqrt(Math.max(0,square)),pp:mx-mn};
  }
  // Keep duplicate timestamps and original SI values for external analysis.
  export function csv(t:Samples,channels:readonly Trace[]) {
    if(!timebase(t)||channels.some(c=>!valid(c.y,t.length)))throw Error("Invalid waveform sample data.");
    const col=(c:Trace,i:number)=>'"CH'+(i+1)+' '+c.name.replace(/[\r\n]/g," ").replace(/"/g,'""')+' ['+c.unit+']"';
    const lines=[["time_s",...channels.map(col)].join(",")];
    for(let j=0;j<t.length;j++)lines.push([t[j]!,...channels.map(c=>c.y[j]!)].join(","));
    return lines.join("\r\n")+"\r\n";
  }
}
