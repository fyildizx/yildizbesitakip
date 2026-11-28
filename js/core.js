/* V13 pure calculation and synchronization helpers. */
(function(root){
'use strict';
const n=(v)=>Number.isFinite(Number(v))?Math.max(0,Number(v)):0;
const day=(d=new Date())=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const days=(a,b)=>(Date.parse(b+'T00:00:00Z')-Date.parse(a+'T00:00:00Z'))/86400000;
function ration(items){let km=0,hp=0,me=0,kaba=0,cost=0,kesif=0,khp=0,kme=0;const extras={}; for(const key of ['ndf','adf','starch','fat','ca','p'])extras[key]={sum:0,known:0};for(const y of items){const q=n(y.qty),d=q*Math.min(100,n(y.km))/100;km+=d;hp+=d*n(y.hp)/100;me+=d*n(y.me);cost+=q*n(y.fiyat);if(y.tip==='kaba')kaba+=d;if(y.tip==='kesif'){kesif+=d;khp+=d*n(y.hp)/100;kme+=d*n(y.me);}for(const [key,x] of Object.entries(extras)){if(y[key]!==undefined&&y[key]!==null&&y[key]!==''&&Number.isFinite(Number(y[key]))){x.sum+=d*n(y[key])/100;x.known+=d;}}}return {km,hp:hp*1000,me,cost,hpPct:km?100*hp/km:0,meDensity:km?me/km:0,kabaPct:km?100*kaba/km:0,kesifHP:kesif?100*khp/kesif:0,kesifME:kesif?kme/kesif:0,extras:Object.fromEntries(Object.entries(extras).map(([k,x])=>[k,km&&Math.abs(x.known-km)<1e-7?100*x.sum/km:null]))};}
function weighted(a,b,x,y){return x+y>0?(n(a)*x+n(b)*y)/(x+y):0;}
function merge(base,local,remote){const data={...remote}, conflicts=[];for(const k of new Set([...Object.keys(base),...Object.keys(local),...Object.keys(remote)])){const b=base[k],l=local[k],r=remote[k];if(l===b)continue;if(r!==b&&r!==l){conflicts.push(k);continue;}if(l===undefined)delete data[k];else data[k]=l;}return {data,conflicts};}
const api={n,day,days,ration,weighted,merge};if(typeof module!=='undefined')module.exports=api;else root.FarmCore=api;
})(typeof globalThis!=='undefined'?globalThis:this);
