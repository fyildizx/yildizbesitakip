const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),vm=require('node:vm');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const markup=read('index.html');
const ids=[...markup.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]);
assert.equal(new Set(ids).size,ids.length);
for(const [,id] of markup.matchAll(/data-section="([^"]+)"/g))assert.ok(ids.includes(id));
assert.equal((markup.match(/data-section=/g)||[]).length,6);
const mobile=read('mobile.js');
const elements={},events={},store=new Map();
const element=id=>elements[id]??=( {
 id,open:true,attrs:{},setAttribute(k,v){this.attrs[k]=v},getAttribute(k){return this.attrs[k]},
 addEventListener(name,fn){events[id+name]=fn},contains(el){return el===this},
 replaceChildren(...children){this.options=children}
});
for(const id of ids)element(id);
const pens=[{id:'patok_1'},{id:'patok_2'}];
for(const number of [1,2,3]){
 element('p'+number+'_sayi').value=number===3?'0':'29';
 element('p'+number+'_aktif').checked=true;
}
elements.patoklar.querySelectorAll=()=>pens;
const mq={matches:true,addEventListener(_,fn){this.refresh=fn}};
const ctx={
 window:{scrollTo(){}},mevcutKullanici:{uid:'test'},aktifIsletmeId:'1',
 sessionStorage:{setItem:(k,v)=>store.set(k,v),getItem:k=>store.get(k)??null},
 document:{getElementById:id=>elements[id],addEventListener:(event,fn)=>events[event]=fn},
 matchMedia:()=>mq,MutationObserver:class {observe(){}},Option:class {constructor(text,value){Object.assign(this,{text,value})}}
};
vm.runInNewContext(mobile,ctx);
const sel=elements.mobilPatok;
assert.equal(sel.value,'1');assert.equal(pens[1].hidden,true);assert.equal(elements.prices.open,false);
elements.priceToggle.onclick();assert.equal(elements.prices.open,true);
sel.value='2';sel.onchange();assert.equal(elements.prices.open,false);assert.ok(pens[0].hidden&&!pens[1].hidden);
sel.value='';sel.onchange();assert.ok(pens.every(p=>!p.hidden));
pens.push({id:'patok_3'});ctx.window.selectNewPen(3);assert.equal(sel.value,'3');assert.ok(!pens[2].hidden);
ctx.aktifIsletmeId='2';mq.refresh();assert.equal(sel.value,'1');
ctx.aktifIsletmeId='1';mq.refresh();assert.equal(sel.value,'3');
events.menuToggleclick();assert.equal(elements.menuToggle.attrs['aria-expanded'],'true');
events.keydown({key:'Escape'});assert.equal(elements.menuToggle.attrs['aria-expanded'],'false');
ctx.aktifIsletmeId='3';mq.matches=false;mq.refresh();assert.equal(sel.value,'');assert.ok(elements.prices.open);
const source=read('script.js');
const extract=(start,end)=>source.slice(source.indexOf(start),source.indexOf(end,source.indexOf(start)+start.length));
const sim=vm.createContext({
 window:{matchMedia:()=>({matches:true})}, escapeHTML:v=>v, patokYemKayitliToplam:()=>0,
 yemListesi:['arpa','misir','yem','saman'].map(id=>({id,ad:id})), IZINLI_KEY_PREFIXLER:['isletme_']
});
vm.runInContext(extract('function patokYemGirdiHTML','function tumPatokYemGirdileriniYenile')+extract('const JSON_DIZI_ANAHTAR_SONEKLERI','function yedekYukle(')+extract('function stokSayi(','function stokYuvarla('),sim);
assert.deepEqual([...sim.patokYemGirdiHTML(2).matchAll(/data-feed="([^"]+)"/g)].map(m=>m[1]),['arpa','yem','saman','misir']);
for(const kg of [40,43,50,0,-10,'invalid']){
 const check=sim.yedekVerisiniDogrula({isletme_1_dinamikYemler:JSON.stringify([{id:'y1',ad:'Test',torbaKg:kg}])});
 assert.equal(JSON.parse(check.temizVeri.isletme_1_dinamikYemler)[0].torbaKg,kg>0?kg:undefined);
}
console.log('Mobil menü, fiyatlar, patok seçimi, işletme ayrımı, yem sırası ve yedek birimleri doğrulandı.');
