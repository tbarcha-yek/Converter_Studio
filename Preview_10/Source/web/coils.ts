namespace Studio {
  type Reference = number|null;
  export interface MagneticPart {
    id:string; uH:number; tolerancePct:number; dcrTyp_mOhm:number; dcrMax_mOhm:number;
    srfMin_MHz:Reference; srfTyp_MHz:Reference; srfRef_MHz:Reference;
    isat10_A:Reference; isat20_A:Reference; isat30_A:Reference;
    irms20_A:Reference; irms30_A:Reference; irms40_A:Reference; irmsRef_A:Reference;
  }
  export interface MagneticSeries {
    id:string;url:string;pdf:string;ambientMin_C:number;ambientMaxAtIrms_C:number;
    maxPart_C:number;voltageMax_V:Reference;test_kHz:number;parts:MagneticPart[];
  }
  export type CoilSlot="L"|"Lf";
  export type CoilFit={id:string;basis:"typ"|"max";temp:number};
  const parts=new Map<string,{s:MagneticSeries;p:MagneticPart}>();
  export function loadCoils(data:{series:MagneticSeries[]}) {
    parts.clear();
    for(const s of data.series)for(const p of s.parts)parts.set(p.id,{s,p});
  }
  export const coilList=()=>Array.from(parts.values());
  // Coilcraft, Current and Temperature Ratings, Eq. 4. Temperature is
  // explicitly supplied at the winding, independent of the WCA ambient.
  export function coilData(a:unknown) {
    if(!record(a)||typeof a.id!=="string"||(a.basis!=="typ"&&a.basis!=="max")||
        typeof a.temp!=="number"||!Number.isFinite(a.temp))return;
    const row=parts.get(a.id);if(!row)return;
    const {s,p}=row;if(a.temp<s.ambientMin_C||a.temp>s.maxPart_C)return;
    const R25=(a.basis==="typ"?p.dcrTyp_mOhm:p.dcrMax_mOhm)*1e-3;
    return {p,s,L:p.uH*1e-6,R:R25*(1+0.00385*(a.temp-25)),
      pk:p.isat10_A??p.isat20_A??p.isat30_A,drop:p.isat10_A?10:p.isat20_A?20:30,
      rms:p.irms20_A??p.irmsRef_A,rise:p.irms20_A?20:null};
  }
  // Numeric parameters remain authoritative. Changing a fitted value by hand
  // detaches only that part. Project import checks the part and both values.
  function matches(d:Inputs,k:string,a:unknown) {
    const q=coilData(a);
    if(!q || !record(a) || Object.keys(a).length!==3)return false;
    const near=(x:unknown,y:number)=>typeof x==="number"&&Math.abs(x-y)<=1e-10*y;
    const o=d.own;
    if(k==="Lf")return d.kind!=="flybuck"&&o.two===true&&near(o.Lf,q.L)&&near(o.RLf,q.R);
    return k==="L"&&!d.kind.startsWith("fly")&&near(o.L,q.L)&&
      (o.Rwi===undefined?near(o.RL,q.R):o.RL===undefined&&near(o.Rwi,q.R));
  }
  export function syncCoils(d:Inputs):boolean {
    const c=d.extra?.coils;if(c===undefined)return true;
    let ok=record(c);
    if(record(c))for(const [k,a] of Object.entries(c)){
      if(!matches(d,k,a)){delete c[k];ok=false;}
    }
    if(!record(c)||!Object.keys(c).length)delete d.extra.coils;
    return ok;
  }
}
