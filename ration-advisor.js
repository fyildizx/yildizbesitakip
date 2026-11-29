/* V23: bounded approximate ration screening, not a certified formulation. */
function v23Optimize(feeds, weight, gain, mode) {
 if(weight<200||weight>650||gain<0.5||gain>2||!feeds.length||feeds.length>20) return null;
 if(feeds.some(f=>![f.current,f.km,f.hp,f.me,f.price,f.cap].every(Number.isFinite)||f.km<=0||f.km>1||f.hp<=0||f.me<=0||f.price<0||f.cap<0))return null;
 const target=490+1.1*weight+420*(gain-.9), nem=.077*(weight*.96)**.75, neg=.0557*(weight*.96)**.75*(gain*.956)**1.097;
 const bounds=feeds.map(f=>[f.lock?f.current:Math.max(0,f.current*.7),Math.min(f.cap,f.lock?f.current:f.current*1.3)]);
 if(bounds.some(b=>b[0]>b[1]))return null;
 function evaluate(x){let dm=0,hp=0,me=0,rough=0,cost=0,change=0;feeds.forEach((f,i)=>{let q=x[i],d=q*f.km;dm+=d;hp+=q*f.hp;me+=q*f.me;rough+=d*(f.rough?1:0);cost+=q*f.price;change+=Math.abs(q-f.current)*f.km;});let e=me/dm,em=1.37*e-.138*e*e+.0105*e**3-1.12,eg=1.42*e-.174*e*e+.0122*e**3-1.65;let need=e>=1.8&&e<=3.5&&em>0&&eg>0?nem/em+neg/eg:Infinity;let violation=Math.max(0,(target-hp)/target)+Math.max(0,(need-dm)/(weight*.025))+Math.max(0,(weight*.02-dm)/(weight*.02))+Math.max(0,(dm-weight*.027)/(weight*.027))+Math.max(0,.2-rough/dm)*5;return {x,dm,hp,me,cost,rough:rough/dm,need,violation,score:violation*1e6+(mode==='economy'?cost:mode==='performance'?Math.abs(dm-need)*10+change:change*10)+change*.001};}
 let best=null; const clamp=(x,i)=>Math.max(bounds[i][0],Math.min(bounds[i][1],x));
 for(let seed=0;seed<9;seed++){let x=feeds.map((f,i)=>clamp(seed===0?f.current:bounds[i][0]+(bounds[i][1]-bounds[i][0])*((seed*(i+3)*.61803398875)%1),i));let a=evaluate(x);for(const step of [.5,.2,.05,.01]){for(let pass=0;pass<35;pass++){let b=a;for(let i=0;i<x.length;i++)for(const sign of [-1,1]){let z=a.x.slice();z[i]=clamp(z[i]+sign*step,i);let c=evaluate(z);if(c.score<b.score-1e-9)b=c;}if(b===a)break;a=b;}}if(!best||a.score<best.score)best=a;}
 return best&&best.violation<1e-8?best:null;
}
if(typeof module!=='undefined')module.exports={v23Optimize};
