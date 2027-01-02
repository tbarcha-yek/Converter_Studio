// Targeted long-dwell confirmation at the most demanding high-line pulses.
const fs=require('fs'),i=+process.argv[2]
const src=fs.readFileSync('study.cjs','utf8').split('let fresh=true')[0]
if(!src.includes('210:save')||!src.includes('long?300'))throw Error('check dwell')
let {run,c}=Function('require','process',src.replace('210:save','480:save').replace('long?300','long?570')+'return {run,c}')(require,{argv:[0,1,i,'dwell']})
if(process.argv[4]==='prior' && i===6){c.RS=3570;c.CP=330e-12}
if(i!==6)throw Error("1.0 V only")
const cases=[.64,1.2].flatMap(l=>[6.9e-6,9e-6].map(cer=>({vin:6.3,f:.942,l,b:.9,r:1,corner:0,cer,phase:.7/c.N,rhot:.08+.012*c.Vo/6.3})))
const z=run(cases[+process.argv[3]])
z.half_cycles=480
if(i===6){z.Rsh_factor='';z.Rsw=cases[+process.argv[3]].rhot}
console.log(Object.keys(z).join(','))
console.log(Object.values(z).map(x=>typeof x==='number'?+x.toPrecision(10):x).join(','))
