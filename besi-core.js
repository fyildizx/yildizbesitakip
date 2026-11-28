/* Pure domain functions, shared with automated tests. */
(function(root){
 const day=86400000;
 function fcr(rows, start, end, patok, count, changes, closed){
  const a=Date.parse(start.tarih), b=Date.parse(end.tarih);
  if(!Number.isInteger(count)||count<=0||!Number.isFinite(a)||!Number.isFinite(b)||b<=a||!(end.kg>start.kg))return null;
  if(changes.some(x=>x>=start.tarih&&x<=end.tarih))return null;
  let total=0;
  for(let t=a;t<b;t+=day){const date=new Date(t).toISOString().slice(0,10); if(!closed.includes(date))return null;
   const entries=rows.filter(r=>Number(r.patok)===Number(patok)&&r.tarih===date);
   if(!entries.length||entries.some(r=>r.tahmini!==false||r.adet!==count||!(r.kg>0)||!(r.km>0&&r.km<=100)))return null;
   total+=entries.reduce((s,r)=>s+r.kg*r.km/100,0);
  }
  return total/(count*(end.kg-start.kg));
 }
 const api={fcr}; if(typeof module!=='undefined')module.exports=api;else root.BesiCore=api;
})(globalThis);
