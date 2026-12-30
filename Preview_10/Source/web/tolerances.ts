namespace Studio {
  export interface LimitsProfile {
    initial:number; bonding:number; ppm:number; ambient:number; min:number; max:number;
    eol:Record<string,number>; held?:string[];
  }
  export const defaultLimits:LimitsProfile={initial:0.1,bonding:0.2,ppm:25,ambient:25,min:-25,max:75,eol:{}};
  export const resistors = new Set(["R1","R2","Ru","Rpu","RLED","Rd","Rdf","Rcl","Rh","Rdv","Rfs","Rsh","Rrt","Rtop","Rbot","Rslp","Rosc","Rdu","Rdl","Rtn","Rdrp","Rpf","Rpg","Rgl","Rgk","Rgu","Rgd","Rdh","Ren1","Ren2","Rdg","RLL"]);
  export function tempCost(a:LimitsProfile,mode?:string):number{
    const dt=mode==="cold"?a.ambient-a.min:mode==="hot"?a.max-a.ambient:Math.max(a.ambient-a.min,a.max-a.ambient);
    return dt*a.ppm/10000;
  }
  export function validProfile(x:unknown,keys:Record<string,unknown>):x is LimitsProfile {
    if(!record(x)||!record(x.eol))return false;
    if(Object.keys(x).some(k=>k!=="held"&&!Object.hasOwnProperty.call(defaultLimits,k)))return false;
    if(!Object.keys(defaultLimits).every(k=>k==="eol"||Number.isFinite(x[k])))return false;
    const a=x as unknown as LimitsProfile;
    if(a.held!==undefined&&(!Array.isArray(a.held)||a.held.length>128||!a.held.every(k=>typeof k==="string"&&(k==="kr"||Object.hasOwnProperty.call(keys,k)))))return false;
    if(a.min< -273.15||a.max>1500||a.ambient<a.min||a.ambient>a.max||Math.min(a.ppm,a.initial,a.bonding)<0||a.ppm>100000)return false;
    const cost=a.initial+a.bonding+tempCost(a);
    return cost<100&&Object.entries(a.eol).every(([k,v])=>(k==="kr"||Object.hasOwnProperty.call(keys,k))&&Number.isFinite(v)&&v>=0&&v+((resistors.has(k)||k==="Ri")?cost:0)<100);
  }
  export type Spread=[[number,number],[number,number]];
  // The existing solver multiplies independent factor pairs. Normalize the second
  // pair so that the specified absolute worst-case resistor terms add at each end.
  export function resistanceLimits(a:LimitsProfile,mode?:string,eol=0):Spread {
    const i=a.initial/100,t=(a.initial+a.bonding+tempCost(a,mode)+eol)/100;
    return [[1-i,1+i],[(1-t)/(1-i),(1+t)/(1+i)]];
  }
  export function applyLimits(k:string,base:Spread,a:LimitsProfile,mode:string|undefined,custom:boolean):Spread{
    const life=a.eol[k]??0;
    if(!custom&&resistors.has(k))return resistanceLimits(a,mode,life);
    if(!life)return base;
    return [[...base[0]],[base[1][0]*(1-life/100),base[1][1]*(1+life/100)]];
  }
}
