const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync(require('node:path').join(__dirname,'../script.js'),'utf8');
const slice=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b));
const elems=new Map(), store=new Map();
const el=(id,value='')=>{const o={value:String(value),style:{},textContent:'',innerHTML:'',checked:true};elems.set(id,o);return o;};
const yemListesi=[{id:'yem',ad:'Fabrika yemi',tip:'kesif',fiyat:16},{id:'arpa',ad:'Arpa ezme',tip:'kesif',fiyat:15},{id:'misir',ad:'Mısır flake',tip:'kesif',fiyat:18},{id:'saman',ad:'Saman',tip:'kaba',fiyat:3},{id:'custom1',ad:'Buğday / Arpa Samanı',tip:'kaba',fiyat:3},{id:'custom2',ad:'Yonca',tip:'kaba',fiyat:5}];
const ctx=vm.createContext({yemListesi,patokSayisi:2,APP_PREFIX:'t_',sonHesaplananPatoklar:{},document:{getElementById:id=>elems.get(id)||null},localStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,String(v))},activeArinmaKontrol:()=>[],aktifArinmaKontrol:()=>[],escapeHTML:s=>s,paraFormat:n=>String(n),tumAlanlarıKaydet(){},stokGoster(){},gorevMerkeziniGuncelle(){}});
vm.runInContext(slice('function planArtisi(', 'function tahminiYem(')+slice('function patokYemToplam(', 'function patokYemGirdiHTML(')+slice('function hesapla() {','// ─── DİNAMİK STOK TAKİBİ'),ctx);
const run=s=>vm.runInContext(s,ctx);const calc=()=>run('hesapla()');
el('guncelEtFiyati');el('genelSonucAlani');el('kpiHbSamanHaric');
for(let p=1;p<=2;p++){
 for(const field of ['sayi','kg','hedef','artis','alisTarihi','alisFiyati','alisKg','karkasRandiman','fire','aylikArtis','birikmisYem','aktif','samanHaricGosterge'])el(`p${p}_${field}`);
 for(const y of yemListesi)el(`p${p}_hb_${y.id}`,0);
}
const set=(id,value)=>elems.get(id).value=String(value);const txt=id=>elems.get(id).textContent;
set('p1_sayi',10);set('p1_hb_yem',60);set('p1_hb_arpa',30);set('p1_hb_misir',10);set('p1_hb_saman',20);set('p1_hb_custom1',10);
set('p2_sayi',20);set('p2_hb_yem',80);set('p2_hb_custom2',20);calc();
assert.equal(txt('p1_samanHaricGosterge'),'10,00 kg/baş/gün');assert.equal(txt('p2_samanHaricGosterge'),'5,00 kg/baş/gün');assert.equal(txt('kpiHbSamanHaric'),'Saman hariç: 6,67 kg/baş/gün');
assert.equal(store.get('t_tuketim_saman'),'20');assert.equal(store.get('t_tuketim_custom1'),'10');
set('p1_sayi',5);calc();assert.equal(txt('p1_samanHaricGosterge'),'20,00 kg/baş/gün');
elems.get('p2_aktif').checked=false;calc();assert.equal(txt('kpiHbSamanHaric'),'Saman hariç: 20,00 kg/baş/gün');
set('p1_sayi',0);calc();assert.equal(txt('p1_samanHaricGosterge'),'— (hayvan yok)');assert.equal(txt('kpiHbSamanHaric'),'Saman hariç: — (hayvan yok)');
assert.equal(run("yemSamanMi({id:'custom',ad:'MERCİMEK SAMANI'})"),true);assert.equal(run("yemSamanMi({id:'custom',ad:'Yonca'})"),false);
console.log('V19: patok toplamı, ağırlıklı ortalama, özel saman, diğer kaba yem, pasif patok, sıfır hayvan ve stok tüketimi testleri başarılı.');
