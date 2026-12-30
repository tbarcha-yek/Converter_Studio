// The saved view stores identifiers only. Never accept waveform samples from a project file.
namespace Studio {
  export interface Probe {
    unit: "V"|"A"; name:string; domain:string; isolated?:boolean;
    y:ArrayLike<number>; direction?:string
  }
  export type Signals=Record<string, Probe>;
  export const savedChannels=(raw:unknown):string[]=> Array.isArray(raw) ?
    [...new Set(raw.filter((s):s is string=>typeof s==="string" && /^[a-zA-Z]\w{0,25}(?:\/[a-zA-Z]\w{0,25})?$/.test(s)))].slice(-6) : [];
  export const signal=(signals:Signals, id:string)=>Object.prototype.hasOwnProperty.call(signals,id)?signals[id]:undefined;
  export function difference(signals:Signals, plus:string, minus:string):Probe {
    const a=signal(signals,plus), b=signal(signals,minus);
    if(!a||!b||a.unit!=="V"||b.unit!=="V"||a.isolated||b.isolated)
      throw Error("Choose two node voltages. Internal control signals have no common reference here.");
    if(a.domain!==b.domain)throw Error("These nodes are on opposite sides of an isolation barrier. Select two nodes with the same return.");
    if(plus===minus||a===b||a.y===b.y)throw Error("Those points share a node. Select a different negative terminal.");
    if(!a.y.length||a.y.length!==b.y.length)throw Error("The node waveforms do not share a time base.");
    const y=Float64Array.from(a.y,(v,i)=>v-b.y[i]!);
    if(!y.every(Number.isFinite))throw Error("No finite waveform for this voltage pair.");
    return {name:a.name+" − "+b.name,unit:"V",domain:a.domain,isolated:true,y};
  }
  export function scopeRecords(raw:Signals,ids:string[]) {
    const probes:Signals={...raw}, channels:string[]=[];
    for(const key of savedChannels(ids)) {
      if(key.includes("/")) {
        const [p,m]=key.split("/");
        try { probes[key]=difference(raw,p!,m!); }catch { continue; }
      }
      const probe=signal(probes,key);
      if(probe&&!channels.some(id=>probes[id]===probe||probes[id]?.name===probe.name))channels.push(key);
    }
    return {probes,channels};
  }
  // At a discontinuity the cursor takes the state immediately after the event.
  // At the last sample of the record it stays on the final interval.
  export function instant<T extends {t0:number;t1:number}>(list:T[],t:number):T|undefined {
    return list.find(s=>s.t0<=t&&t<s.t1) ?? (t>=0?list[list.length-1]:list[0]);
  }
}
