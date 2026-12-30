// Ratings are per physical item. Only thermal POWER derating is interpolated.
// A rating or a missing estimate never silently becomes a zero measurement.
namespace Studio {
 export const stressAxes=["V","pk","rms","W"] as const;
 type Axis=typeof stressAxes[number];
 type Applied=Partial<Record<Axis,number|null>> & {n?:number,bound?:boolean};
 type PartLimits=Partial<Record<Axis|"fv"|"fi"|"fp"|"hot"|"max"|"start"|"extra"|"r"|"manualV"|"manualPk"|"manualRms",number>>;
 type SettingsPSA=Record<string,PartLimits>;
 type Solve={pt:Bias;mu?:number;error?:string;data:Record<string,Applied>};
 type Item={id:string; key:string; ref:string; n:number; value:string; name:string; method:string; base:PartLimits; category:string; curve?:{v:number;i:number}};
 const fraction={V:"fv",pk:"fi",rms:"fi",W:"fp"} as const;
 export function validStress(input:unknown):input is SettingsPSA{
   if(!record(input)||Object.keys(input).length>600)return false;
   return Object.entries(input).every(([key,set])=>/^p_[a-zA-Z0-9_.-]{1,125}$/.test(key)&&record(set)&&
     Object.entries(set).every(([k,x])=>typeof x==="number"&&Number.isFinite(x)&&(
       ["hot","start","max"].includes(k)?x>=-273.15&&x<=2000:
       ["fv","fi","fp"].includes(k)?x>0&&x<=100:
       ["manualV","manualPk","manualRms","extra","r"].includes(k)?x>=0&&x<1e10:
       ["V","pk","rms","W"].includes(k)&&x>0&&x<1e10))&&
     (set.start===undefined||typeof set.max==="number"&&typeof set.start==="number"&&set.start<set.max)
     &&!(typeof set.manualPk==="number"&&typeof set.manualRms==="number"&&set.manualRms>set.manualPk));
 }
 export function stressReport(items:Item[],points:Solve[],config:SettingsPSA,ambient:number){
   const skipped=points.filter(p=>p.error||!(typeof p.mu==="number"&&p.mu<1-1e-9));
   const sums=points.map(()=>0),count=points.map(()=>0);
   const rows=items.map(item=>{
     const custom=config[item.key]||{},s={...item.base,...custom},hot=s.hot??ambient;
     const tempScale=s.start!=null&&s.max!=null?Math.min(1,Math.max(0,(s.max-hot)/(s.max-s.start))):1;
     const values=points.map((p,j)=>{
       if(p.error||!(typeof p.mu==="number"&&p.mu<1-1e-9))return {};
       const z:Applied={...p.data[item.id]};
       if(z.V==null&&custom.manualV!=null)z.V=custom.manualV;
       if(z.pk==null&&custom.manualPk!=null)z.pk=custom.manualPk;
       if(z.rms==null&&custom.manualRms!=null)z.rms=custom.manualRms;
       if(z.rms!=null&&s.r!=null)z.W=(z.W??0)+z.rms*z.rms*s.r*1e-3;
       if(s.extra!=null)z.W=(z.W??0)+s.extra;
       if(z.W!=null&&!z.bound&&Number.isFinite(z.W)){
          sums[j]!+=item.n*z.W;count[j]!+=item.n;
       }
       return z;
     });
     const checks=stressAxes.map(axis=>{
       const rated=s[axis],factor=s[fraction[axis]]??100;
       let at=-1,applied:number|null=null,known=0;
       values.forEach((value,j)=>{
         const a:unknown=(value as Applied)[axis];
         if(typeof a==="number"&&Number.isFinite(a)){known++;if(applied===null||a>applied){at=j;applied=a}}
       });
       const thermal=axis==="W"?tempScale:axis==="V"?item.curve?.v??1:axis==="rms"?item.curve?.i??1:1;
       const allowed=rated==null?null:rated*thermal*factor/100;
       const ratio=applied==null||allowed==null?null:allowed===0?(applied>0?Infinity:0):applied/allowed;
       return {axis,at,applied:applied as number|null,rated,factor,thermal,allowed,ratio,known};
     });
     const overT=s.max!==undefined&&hot>s.max;
     const worst=checks.filter(a=>a.ratio!==null).sort((a,b)=>b.ratio!-a.ratio!)[0];
     const over=overT||!!worst&&worst.ratio!>1+1e-10;
     const bound=values.some(x=>(x as Applied).bound);
     const nominal=bound?null:((values[0] as Applied)?.W??null);
     const incomplete=checks.some(a=>a.known!==points.length||a.rated==null)||s.max==null||!!skipped.length;
     const status=over?"Over limit":!worst?"Unrated":incomplete?"Partial":"Within limits";
     return {...item,s,custom,hot,tempScale,nominal,checks,over,overT,worst,bound,status,incomplete};
   });
   const nominal=points[0]?.error||!count[0]?null:sums[0]!;
   const highest=sums.reduce((a,b,i)=>count[i]&&(a<0||b>sums[a]!)?i:a,-1);
   return {rows,skipped,sums,count,highest,nominal,over:rows.filter(x=>x.over).length,unrated:rows.filter(x=>!x.worst).length};
 }
}

