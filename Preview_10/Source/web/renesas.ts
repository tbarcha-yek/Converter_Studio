// ISL73847 V2 nominal sensitivity only. No fitted design values or measured loop data enter the coefficients.
namespace StudioTrace {
  interface Parameters {ic:string;Rosc:number;Rslp:number;side:string;Rwi?:number;Rsh?:number}
  export function v2Estimate(v:Parameters) {
    const sense=(v.side==="winding"?v.Rwi:v.Rsh)??0;
    if(v.ic!=="ISL73847SEH"||!(sense>0&&v.Rosc>0&&v.Rslp>0))return null;
    // OSCSLP, nominal 1 V reference, R3 positive segment and R6 inverse VPWLR.
    // Current in µA and node 133 voltage in µV. Do not extrapolate beyond the model table.
    const i=12*v.Rslp/(v.Rosc+1),segments=[[0,0],[2.0396,2.15],[4.439,4.439],[11.3,10.2],[25.0364,17.9]] as const;
    const k=segments.findIndex(([u])=>i<=u);
    if(k<=0)return null;
    const [a,y]=segments[k-1]!,[b,z]=segments[k]!,control=y+(i-a)*(z-y)/(b-a);
    // G3 or G4 = 1/3 S. C2 or C3 = 18.5 pF. PWMX G1 x R7 = 390 µS x 20 kΩ.
    return {Se:control*1e-6/3/18.5e-12,Ri:7.8*sense};
  }
}
