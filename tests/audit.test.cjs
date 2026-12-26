const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
process.env.TZ='Europe/Istanbul';
const src=f=>fs.readFileSync(require('node:path').join(__dirname,'..',f),'utf8');
const main=src('script.js'),html=src('index.html'),core=src('besi-core.js');
let now=Date.parse('2026-12-24T12:00:00+03:00');
class Clock extends Date{
  constructor(...a){super(...(a.length?a:[now]))}
  static now(){return now}
}
const storage=()=>Object.create({getItem(k){return Object.hasOwn(this,k)?this[k]:null},setItem(k,v){this[k]=String(v)},removeItem(k){delete this[k]}});
function start(t='2026-12-24T12:00:00+03:00',localStorage=storage()){
 now=Date.parse(t);
 const els=new Map(), notes=[];
 function make(tag='div',id='',type=''){
   return {id,type,tagName:tag.toUpperCase(),_value:'',get value(){return this._value},set value(v){this._value=String(v)},textContent:'',innerText:'',style:{},checked:false,attrs:{},removeAttribute(k){delete this.attrs[k]},classList:{contains(){return false},add(){},remove(){},toggle(){}},setAttribute(k,v){this.attrs[k]=v},getAttribute(k){return this.attrs[k]},
   set innerHTML(s){this._html=s;this.children=[];scan(s);if(tag==='select')this.value=(s.match(/<option value="([^"]*)"/)||['',''])[1]},get innerHTML(){return this._html||''},children:[],get options(){return this.children},
   appendChild(e){if(tag==='select'&&!this.children.length)this.value=e.value;this.children.push(e);if(e.id)els.set(e.id,e);return e},append(...a){for(const e of a)this.appendChild(e)},prepend(){},replaceChildren(){this.children=[];this.value=''},addEventListener(){},querySelector(){return make()},querySelectorAll(){return []},insertRow(){return make('tr')},insertCell(){return make('td')},focus(){},click(){}}
 }
 function scan(s){
   for(const [a,tag] of s.matchAll(/<([a-z0-9]+)\b[^>]*\bid="[^"]+"[^>]*>/gi)){
    const attr=k=>(a.match(new RegExp('\\b'+k+'="([^"]*)"'))||['',''])[1];
    const id=attr('id'),e=make(tag,id,attr('type'));e.value=attr('value');e.checked=/\bchecked\b/.test(a);els.set(id,e)
   }
 }
 scan(html);
 const field=k=>els.get(k)??null;
 const ctx=vm.createContext({localStorage,sessionStorage:storage(),document:{getElementById:field,createElement:make,addEventListener(){},querySelectorAll(){return []}},window:{addEventListener(){}},firebase:{auth:()=>({onAuthStateChanged(){}})},console,crypto:globalThis.crypto,setTimeout(){},setInterval(){},clearTimeout(){},alert:m=>notes.push(m),confirm:()=>true,prompt:()=>'',navigator:{onLine:false},location:{hostname:'localhost',reload(){}},Date:Clock,offlineSnapshot:async()=>{},field});
 const run=code=>vm.runInContext(code,ctx);
 run(core);run(main);
 run('gelistiriciGiris()');
 const set=vals=>{for(const[k,v]of Object.entries(vals))field(k).value=v};
 const val=k=>field(k).value;
 const data=(k)=>JSON.parse(localStorage.getItem('isletme_1_'+k));
 const get=()=>run('sonHesaplananPatoklar[1]');
 const calc=vals=>{set(vals);run('hesapla()')};
 return {run,field,set,val,data,get,calc,notes,localStorage}
}
const test=require('node:test');
const plan={p1_sayi:29,p1_kg:436.4,p1_hedef:600,p1_aylikArtis:42,p1_artis:1.35,p1_hb_yem:150,p1_hb_arpa:140,p1_hb_saman:50,guncelEtFiyati:600,p1_alisFiyati:90000,p1_birikmisYem:10000};
const near=(x,y)=>assert.ok(Math.abs(x-y)<0.00001,x+' != '+y);
const nextDay=(a,n=1)=>start(new Date(Date.parse('2026-12-24T12:00:00+03:00')+n*86400000).toISOString(),a.localStorage);
test('29 baş, saman hariç ve dahil toplamlar, aylık artış ve tarih',()=>{
 const a=start();a.calc(plan);
 assert.equal(a.get().hedefGun,117);near(a.get().gunlukArtis,1.4);
 assert.match(a.field('plan_1').innerHTML,/117 gün/);
 assert.match(a.field('finans_sonuc_p1').innerHTML,/117 Gün/);
 assert.equal(a.field('p1_samanHaricGosterge').textContent,'10,00 kg/baş/gün');
 assert.match(a.field('p1_toplam').textContent,/340 kg · 11,72 kg/);
 assert.match(a.run('isletmeOzetHesapla(1)'),/29 Baş/);
 near(a.get().ptMaliyet,9.5*140+150*12.5+50*3.5);
 near(a.get().toplamKM,(290*0.88+50*0.90)/29);
 near(a.get().rasyonHP,(140*11+150*14)/290);
});
test('Eski günlük değer korunur, sıfır artış kilo kazandırmaz',()=>{
 const a=start();a.calc({...plan,p1_aylikArtis:''});near(+a.val('p1_aylikArtis'),40.5);
 a.calc({p1_aylikArtis:0});assert.equal(a.get().hedefGun,null);
 near(+nextDay(a).val('p1_kg'),436.4);
});
test('Her gün açmakla otuzuncu gün açmak aynı kiloyu verir',()=>{
 let a=start();a.calc({...plan,p1_kg:450,p1_aylikArtis:40});
 let b=start(undefined,Object.assign(storage(),a.localStorage));
 for(let i=1;i<=30;i++)a=nextDay(a,i);
 b=nextDay(b,30);
 near(a.get().kg,490);near(a.get().kg,b.get().kg);near(a.get().guncelMaliyet,b.get().guncelMaliyet);
});
test('Geçmiş tahmini maliyet korunur, tekrar açılışta stok iki kez düşmez',()=>{
 const a=start();a.run("stokDegisti('yem',5000);yemFiyatDegisti('yem',10)");
 a.calc({...plan,p1_kg:450,p1_alisTarihi:'2026-11-24',p1_birikmisYem:'',p1_hb_saman:0,p1_hb_arpa:0,p1_hb_yem:290});
 near(a.get().guncelMaliyet,93000);
 const b=nextDay(a);near(b.get().guncelMaliyet,93100);near(b.data('stok_yem'),4710);
 const c=nextDay(b);near(c.get().guncelMaliyet,93100);near(c.data('stok_yem'),4710);
 c.run("yemFiyatDegisti('yem',20)");near(c.get().guncelMaliyet,93100);
});
test('Kesimde fire bir kez uygulanır, baş sayısı değişse de yem toplamı değişmez',()=>{
 const a=start();a.calc({...plan,p1_kg:600});a.run('patokuKesimeGonder(1)');
 near(+a.val('kesimModal_karkas'),323.4);
 a.set({kesimModal_sayi:9});a.run('kesimModalSayiDegisti();kesimModalKaydet()');
 near(a.data('kesimler')[0].ciro/9,194040);near(+a.val('p1_sayi'),20);
 near(a.data('tuketim_arpa'),140);near(a.data('tuketim_yem'),150);
 assert.match(a.notes.at(-1),/11,72 → 17 kg/);
 assert.equal(a.field('p1_samanHaricGosterge').textContent,'14,50 kg/baş/gün');
});
test('Kısmi kesim genel gideri iki kez yüklemez',()=>{
 const a=start();a.field('genelGiderDahilEt').checked=true;
 a.calc({...plan,p1_sayi:10,giderAciklama:'Örnek',giderKategori:'Elektrik / Su',giderTutar:1000});a.run('giderEkle();patokuKesimeGonder(1)');
 a.set({kesimModal_sayi:5});a.run('kesimModalSayiDegisti();kesimModalKaydet()');
 near(a.get().guncelMaliyet*5+a.data('kesimler')[0].maliyet,1001000);
});
test('Aktarımda planlar korunur, boş hedefe uyarı ve aylık hedef gider',()=>{
 const a=start();a.calc(plan);a.run('patokEkle();patokHareketAc(1)');
 a.set({hareketModal_sayi:29,hareketModal_tip:'transfer',hareketModal_hedefPatok:2});a.run('hareketModalKaydet()');
 near(+a.val('p2_aylikArtis'),42);near(+a.val('p2_kg'),436.4);near(+a.val('p2_hedef'),600);
 near(+a.val('p1_hb_arpa'),140);near(+a.val('p2_hb_arpa'),0);assert.match(a.notes.at(-1),/planı girilmedi/);
});
test('Geçmiş ilaç arınma tarihinde ve gelecekte kesim engellenir',()=>{
 const a=start();a.calc(plan);a.set({saglikIlac:'Örnek',saglikTarih:'2026-12-17',saglikArinma:4});
 a.run('saglikKaydet();patokuKesimeGonder(1)');
 for(const tarih of ['2026-12-19','2026-12-25']){
  a.set({kesimModal_tarih:tarih});a.run('kesimModalKaydet()');assert.equal(a.data('kesimler'),null);
 }
});
test('Tartım tekrarı ve gelecek gün engellenir, silince önceki ölçümden bugüne dönülür',()=>{
 const a=start();a.calc(plan);
 for(const [d,k] of [[23,400],[24,410],[24,415],[25,425]]){
  now+=1000;a.set({tartim_tarih_1:'2026-12-'+d,tartim_kg_1:k});a.run('tartimKaydet(1)');
 }
 assert.equal(a.data('tartim_p1').length,2);near(+a.val('p1_kg'),410);
 a.run("tartimSil(1,v21Read('tartim_p1')[1].id)");near(+a.val('p1_kg'),401.4);
});
test('Gerçek yem girişinde patok seçimi korunur, ikinci dokunma ve kapalı gün stok düşmez',()=>{
 const a=start();a.run("stokDegisti('arpa',1000);patokEkle()");a.calc({p2_sayi:12,p2_kg:300});a.run('v132FeedEnable()');
 a.set({v132Patok:2,v132Yem:'arpa',v132Kg:120});a.run('v132Price();v132FeedSave();v132FeedSave()');
 assert.equal(a.val('v132Patok'),'2');assert.equal(a.val('v132Yem'),'arpa');a.run('v14CloseDay()');
 a.set({v132Kg:100});a.run('v132FeedSave();patokSil(1)');
 near(a.data('stok_arpa'),880);assert.equal(a.data('gercekYemDefteri').length,1);assert.equal(a.data('patokSayisi'),2);
});
test('Ayrılan süt ikinci kez satılamaz',()=>{
 const a=start();a.run("v21Write('inekler',[{kupe:'A',durum:'Sağmal',cinsiyet:'Dişi',sut:0}])");
 a.set({v21MilkCow:'A',v21MilkDate:'2026-12-24',v21AM:15,v21PM:10,v21Discard:5});a.run('v21MilkSave()');
 a.set({sutSatisTarih:'2026-12-24',sutSatisToplam:25,sutMandiraLt:25,sutMandiraFiyat:10});
 a.run('sutSatisKaydet()');assert.equal(a.data('sutSatis'),null);
 a.set({sutMandiraLt:20});a.run('sutSatisKaydet()');near(a.data('sutSatis')[0].toplamGelir,200);
});
test('Yedek ve kurtarma kopyası patok miktarını ve fiyatları korur, hatalı sayı reddedilir',()=>{
 const a=start();a.calc(plan);a.run("stokDegisti('arpa',528);localStorage.setItem(APP_PREFIX+'stok_fiyatBirim_arpa','torba')");
 const check=a.run("yedekVerisiniDogrula(v13Local())");
 assert.equal(check.gecerli,true,check.hata);
 near(Number(check.temizVeri.isletme_1_p1_pt_arpa),140);
 near(Number(check.temizVeri.isletme_1_stok_arpa),528);
 assert.equal(a.run("yedekVerisiniDogrula({isletme_1_p1_sayi:'2.5'}).gecerli"),false);
 assert.equal(a.run("yedekVerisiniDogrula({isletme_1_saglik:'[null]'}).gecerli"),false);
 assert.equal(a.run("prompt=()=> '1';yedekVerisiniDogrula(kurtarmaSec({a:{at:1000,yerel:v13Local(),bulut:{}}})).temizVeri.isletme_1_p1_sayi"),'29');
});
test('Küpeli kısmi transferde yalnızca seçilen küpe gider, gider payları korunur',()=>{
 const a=start();a.run('patokEkle()');a.field('genelGiderDahilEt').checked=true;
 a.calc({...plan,p1_sayi:2,p2_sayi:1,p2_kg:400,giderAciklama:'Örnek',giderKategori:'Elektrik / Su',giderTutar:300,giderPatok:1});
 a.run("giderEkle();v21Write('kupeler_p1',[{kupeNo:'A'},{kupeNo:'B'}]);patokHareketAc(1)");
 a.set({hareketModal_sayi:1,hareketModal_tip:'transfer',hareketModal_hedefPatok:2});
 a.run("prompt=()=> 'B';hareketModalKaydet()");
 assert.equal(a.data('kupeler_p1')[0].kupeNo,'A');assert.equal(a.data('kupeler_p2')[0].kupeNo,'B');
 near(a.data('giderler')[0].paylar[1],0.5);near(a.data('giderler')[0].paylar[2],0.5);
});
test('Zayiat sonrası yem değişmez, uyarı çıkar, kullanılan yem silinmez',()=>{
 const a=start();a.calc(plan);a.run("patokHareketAc(1)");
 a.set({hareketModal_sayi:1,hareketModal_tip:'zayiat'});a.run("hareketModalKaydet()");
 near(+a.val('p1_sayi'),28);near(a.data('tuketim_yem'),150);assert.match(a.notes.at(-1),/değişmedi/);
 a.run("ozelYemSil('arpa')");assert.equal(a.run("yemListesi.some(y=>y.id==='arpa')"),true);
});
test('FCR yalnızca tamamlanan, aynı sürüye ait gerçek tüketim günlerinde hesaplanır',()=>{
 const start={tarih:'2026-12-21',kg:350},end={tarih:'2026-12-23',kg:353};
 const dates=['2026-12-21','2026-12-22'];
 const rows=dates.map(tarih=>({tarih,tahmini:false,adet:10,patok:1,kg:100,km:90}));
 const {fcr}=require('../besi-core.js');
 near(fcr(rows,start,end,1,10,[],dates),6);
 assert.equal(fcr(rows,start,end,1,10,[],dates.slice(0,1)),null);
 assert.equal(fcr(rows,start,end,1,10,[dates[0]],dates),null);
});

test('Patokta alıştan geçen gün ile kesime kalan gün ayrıdır',()=>{
 const a=start();
 for(const [d,expect] of [['2026-11-24','30 gündür sende'],['2026-12-24','0 gündür sende'],['','Alış tarihi ekle'],['2027-02-02','Alış tarihi ekle']]){
  a.calc({...plan,p1_alisTarihi:d});
  const text=a.field('plan_1').innerHTML;
  assert.ok(text.includes(expect),d);assert.match(text,/117 gün/);
 }
});
const herd=()=>{
 const a=start();
 a.run("v21Write('inekler',[{kupe:'TR-01',durum:'Sağmal',irk:'Holstein'},{kupe:'TR-02',durum:'Sağmal'},{kupe:'D-03',durum:'Düve'},{kupe:'X-04',durum:'Sürü dışı'}]);v21Refresh()");
 return a;
};
test('Sürü araması, aktif ve arşiv grupları',()=>{
 const a=herd();
 const cards=()=>a.field('inekListesiAlan').innerHTML;
 assert.doesNotMatch(cards(),/X-04/);
 a.set({v21Find:'holst'});a.run('v21Profiles()');assert.match(cards(),/TR-01/);assert.doesNotMatch(cards(),/TR-02/);
 a.run("herdGroup(2)");assert.match(cards(),/D-03/);assert.doesNotMatch(cards(),/TR-01/);
 a.set({v21Filter:'out'});a.run("v21Profiles()");assert.match(cards(),/X-04/);assert.doesNotMatch(cards(),/TR-01/);
});
test('Sağımda sabahı koru, tek günlük satır, net süt ve 7 günlük grafik',()=>{
 const a=herd();a.set({v21MilkCow:'TR-02',v21MilkDate:'2026-12-24',v21AM:12.5});a.run('v21MilkSave()');
 a.set({v21MilkCow:'TR-01'});a.run('milkLoad()');assert.equal(a.val('v21AM'),'');
 a.set({v21MilkCow:'TR-02'});a.run('milkLoad()');assert.equal(a.val('v21AM'),'12.5');
 a.set({v21PM:8,v21Discard:1});a.run('v21MilkSave()');
 assert.equal(a.data('v21Milk').length,1);
 assert.match(a.field('v21Dashboard').innerHTML,/20,5 L/);
 assert.match(a.field('milkDaily').innerHTML,/19,5 L/);
 assert.equal(a.field('milkChart').innerHTML.match(/<i style/g).length,7);
 a.set({v21Discard:30});a.run('v21MilkSave()');assert.equal(a.data('v21Milk')[0].discard,1);
});
test('Damızlıkta grup rasyonu ve başına maliyet, plan değişince stok aynı kalır',()=>{
 const a=herd();a.set({v21Group:'Sağmal'});
 a.run("yemListesi.find(y=>y.id==='arpa').fiyat=10;yemListesi.find(y=>y.id==='saman').fiyat=4;v21FeedRender()");
 a.set({v21Feed_arpa:8,v21Feed_saman:2});a.run('feedTotals()');
 const str=a.field('feedDaily').innerHTML;
 for(const v of ['5 kg/baş','4 kg/baş/gün','88 ₺','44 ₺/baş'])assert.ok(str.includes(v),str);
 a.run('v21SaveRation()');assert.equal(a.data('v21Rations')[0].items.arpa,8);assert.equal(a.data('v21FeedLedger'),null);
 a.set({v21Group:'Kuru'});a.run('v21FeedRender()');assert.doesNotMatch(a.field('feedDaily').innerHTML,/Infinity|NaN/);
});

test('Eski damızlık planında grup küçülünce rasyon sabit, yeniden kaydedene kadar uyarı',()=>{
 const a=herd();a.set({v21Group:'Sağmal'});
 a.run("v21Write('v21Rations',[{group:'Sağmal',items:{arpa:8}}]);v21Write('inekler',v21Read('inekler').slice(1));v21Refresh()");
 assert.equal(a.data('v21Rations')[0].items.arpa,8);
 assert.match(a.field('feedDaily').innerHTML,/8 kg sabit/);
 assert.match(a.field('v21Dashboard').innerHTML,/8 kg\/baş/);
 a.run("v21SaveRation()");assert.doesNotMatch(a.field('feedDaily').innerHTML,/kg sabit/);
 assert.equal(a.data('v21Rations')[0].heads,1);
});

function mixed(){
 const a=herd();
 a.run("aktifIsletme.tur='karma';v21Write('v21Rations',[{group:'Sağmal',items:{arpa:20}},{group:'Buzağı',items:{arpa:50}}]);localStorage.setItem(APP_PREFIX+'stok_arpa','800')");
 a.calc({...plan,p1_hb_arpa:80});return a;
}
test('Karma stokta 800 kg / (80 + 20) = 8 gün. Boş grup hariç, otomatik kesinti yalnız besi',()=>{
 const a=mixed();assert.match(a.field('stokSonucAlani').innerHTML,/8 Gün/);
 near(a.data('tuketim_arpa'),80);
 const b=nextDay(a);near(b.data('stok_arpa'),720);
});
test('Alıştan önce tartım girilemez',()=>{
 const a=start();a.calc({...plan,p1_alisTarihi:'2026-12-02',tartim_tarih_1:'2026-12-01',tartim_kg_1:200});
 a.run('tartimKaydet(1)');assert.equal(a.data('tartim_p1'),null);near(+a.val('p1_kg'),436.4);
});
test('Süt satışında toplam üretim, girilen sağımdan az olamaz',()=>{
 const a=herd();a.set({v21MilkCow:'TR-01',v21AM:15,v21PM:12});a.run('v21MilkSave()');
 a.set({sutSatisTarih:'2026-12-24',sutSatisToplam:15,sutMandiraLt:12,sutMandiraFiyat:20});
 a.run('sutSatisKaydet()');assert.equal(a.data('sutSatis'),null);near(a.run('v21ReportData(v21Today(),v21Today()).liters'),27);
});
test('Buzağı kaydında küpe büyük küçük harfle tekrar edilemez',()=>{
 const a=herd();a.set({v21CalfTag:'tr-01',v21CalfMother:'TR-02',v21CalfDate:'2026-12-23',v21CalfWeight:38,v21CalfSex:'Dişi'});
 a.run('v21CalfSave()');assert.equal(a.data('inekler').length,4);
});
test('Eski kuruya çıkarma kaydı yeni doğumu ve aktif grubu geri alamaz',()=>{
 const a=herd();a.set({v21ReproCow:'TR-02',v21ReproDate:'2026-12-18',v21ReproType:'Doğum'});a.run('v21ReproSave()');
 a.set({v21ReproDate:'2026-10-15',v21ReproType:'Kuruya çıkarma'});a.run('v21ReproSave()');
 assert.equal(a.data('inekler')[1].durum,'Sağmal');
});
test('Sağlık gideri aynı kayıtla iki kez oluşamaz',()=>{
 const a=herd();a.set({v21HealthCow:'TR-02',v21HealthDate:'2026-12-20',v21HealthType:'Veteriner',v21HealthCost:350});
 a.run('v21HealthSave();v21HealthSave()');near(a.run("v21ReportData('2026-12-01',v21Today()).expense"),350);
});

test('14 günlük alımda 600 kg açık, 43 kg torba ile 14 torba. 7 gün için sipariş yok',()=>{
 const a=mixed();const price=a.run("yemListesi.find(y=>y.id==='arpa').fiyat");
 const r=a.run("stockNeed(yemListesi.find(y=>y.id==='arpa'),14)");
 near(r.shortage,600);near(r.bags,14);near(r.kg,602);near(r.cost,602*price);
 const week=a.run("stockNeed(yemListesi.find(y=>y.id==='arpa'),7)");
 near(week.kg,0);
 a.run("localStorage.setItem(APP_PREFIX+'stok_birim_arpa','kg')");
 near(a.run("stockNeed(yemListesi.find(y=>y.id==='arpa'),14).kg"),600);
 a.run("aktifIsletme.tur='damizlik';stokGoster()");
 near(a.run("stockNeed(yemListesi.find(y=>y.id==='arpa')).days"),40);
 a.run("aktifIsletme.tur='besi';stokGoster()");
 near(a.run("stockNeed(yemListesi.find(y=>y.id==='arpa')).days"),10);
});
test('Karma işletmede damızlık tüketimi bir kere kaydedilir, ertesi gün yalnız besi düşer',()=>{
 const a=mixed();a.set({v21Group:'Sağmal'});a.run("v21FeedRender();v21Consume();v21Consume()");
 near(a.data('stok_arpa'),780);assert.equal(a.data('v21FeedLedger').length,1);
 const b=nextDay(a);near(b.data('stok_arpa'),700);
});
test('Satış kaydından sonra toplamı taşıran yeni sağım engellenir, mevcut kayıt korunur',()=>{
 const a=herd();a.set({v21MilkCow:'TR-01',v21AM:10,v21PM:8,v21Discard:2});a.run('v21MilkSave()');
 a.set({sutSatisTarih:'2026-12-24',sutSatisToplam:25,sutMandiraLt:20,sutMandiraFiyat:15});a.run("sutSatisKaydet()");
 a.set({v21MilkCow:'TR-02',v21AM:9,v21PM:1,v21Discard:0});a.run('v21MilkSave()');
 assert.equal(a.data('v21Milk').length,1);near(a.data('sutSatis')[0].toplamGelir,300);
 a.set({v21AM:6});a.run('v21MilkSave()');assert.equal(a.data('v21Milk').length,2);
 near(a.run("v21ReportData(v21Today(),v21Today()).liters"),25);
});
test('Hayvan geçmişi sadece seçilen küpeye ait, eksik sağım filtresi ve arınma notu',()=>{
 const a=herd();a.run("v21Write('v21Health',[{kupe:'TR-01',tarih:'2026-12-20',type:'Tedavi',note:'<not>',until:'2026-12-25'}]);v21Write('v21Milk',[{tarih:v21Today(),kupe:'TR-01',am:15,pm:6,discard:0}]);showMissing()");
 assert.doesNotMatch(a.field('inekListesiAlan').innerHTML,/TR-01|D-03/);assert.match(a.field('inekListesiAlan').innerHTML,/TR-02/);
 assert.match(a.run("cowHistory('TR-01')"),/&lt;not&gt;/);assert.doesNotMatch(a.run("cowHistory('TR-02')"),/Tedavi/);
 assert.equal(a.run("milkForSale(v21Today()).tags[0]"),'TR-01');
});
test('Son tartım sonrası sürü hareketi olduğunda eski sürünün artışını güncel gibi sunma',()=>{
 const a=start();a.calc(plan);a.run("v21Write('tartim_p1',[{id:1,kg:400,tarih:'2026-12-10'},{id:2,kg:413,tarih:'2026-12-20'}]);tartimListele(1)");
 assert.match(a.field('tartim_ozet_p1').innerHTML,/-0,1 kg\/gün/);
 a.run('v14Movement(1);tartimListele(1)');assert.match(a.field('tartim_ozet_p1').innerHTML,/Sürü veya dönem/);
});

test('1.2.8 • Bireysel maliyet, kimlik, gün ve sevkiyat kontrolü',()=>{
 const a=start();a.calc(plan);a.set({kupe_no_1:'TR-07',tagDate_1:'2026-11-24',tagPrice_1:80000,tagFeed_1:15222,tagExtra_1:312,kupe_alisKg_1:260});
 a.run('kupeKaydet(1)');const d=a.run("unitDetails(1,v21Read('kupeler_p1')[0])");
 assert.equal(d.total,95534);assert.equal(d.days,30);assert.equal(a.run('dispatchData(1).missing'),28);
 assert.match(a.run('dispatchData(1).rows[0][4]'),/Son tartım/);
 a.set({kupe_no_1:'tr-07',tagPrice_1:100});a.run('kupeKaydet(1)');assert.equal(a.data('kupeler_p1')[0].tagPrice,80000);
 a.run("kupeDuzenle(1,v21Read('kupeler_p1')[0].id)");a.set({tagExtra_1:0});a.run("kupeKaydet(1)");assert.equal(a.data('kupeler_p1')[0].tagExtra,0);
});
test('1.2.8 • Boş, sıfır ve sağım yapılmadı ayrı, eski sıfır belirsiz',()=>{
 const a=mixed();a.set({v21MilkCow:'TR-01',v21MilkDate:'2026-12-24',v21AM:0,v21PM:''});a.run('v21MilkSave()');
 assert.deepEqual(a.data('v21Milk')[0].shifts,{am:'done',pm:'open'});
 a.field('skipPM').checked=true;a.run("skipMilking('PM');v21MilkSave();milkLoad();todayBoard()");
 assert.equal(a.field('v21PM').disabled,true);assert.equal(a.val('v21AM'),'0');
 assert.equal(a.run("needsMilking(v21Read('v21Milk')[0])"),false);assert.equal(a.run("shiftText({am:0},'am')"),'Belirsiz');
 assert.ok(a.field('todayBoard').children.some(b=>b.textContent.includes('Akşam sağımı · 1/2')));
});
test('1.2.8 • Yem iadesi, kapanan gün ve sonradan değişen stok',()=>{
 for(const mode of ['ok','day','stock']){
 const a=start();a.calc(plan);a.run("stokDegisti('arpa',500);v132FeedEnable()");
 a.set({v132Patok:1,v132Yem:'arpa',v132Kg:100,v132Fiyat:12});const prev=a.val('p1_birikmisYem');a.run("v132FeedSave()");
 assert.equal(a.data('stok_arpa'),400);
 if(mode==='day')a.run('v14CloseDay()');
 if(mode==='stock')a.run("stokDegisti('arpa',370)");
 a.run("undoFarm('feed')");
 assert.equal(a.data('stok_arpa'),mode==='day'?400:mode==='stock'?370:500);
 assert.equal(a.data('gercekYemDefteri')?.length||0,mode==='ok'?0:1);
 if(mode==='ok')near(+a.val('p1_birikmisYem'),+prev);
 }
});
test('1.2.8 • Damızlık rasyonu ve stok iadesi, bağımsız gider geri alma',()=>{
 const a=mixed();a.set({v21Group:'Sağmal',v21FeedDate:'2026-12-24',v21Feed_arpa:45,v21FinDate:'2026-12-24',v21FinAmount:600});
 a.run('v21Consume();v21FinSave()');assert.equal(a.data('stok_arpa'),755);assert.equal(a.data('v21Finance')[0].amount,600);
 a.run("undoFarm('dairy')");assert.equal(a.data('stok_arpa'),800);assert.equal(a.data('v21Rations')[0].items.arpa,20);assert.equal(a.data('v21Finance').length,1);
 a.run("undoFarm('finance')");assert.equal(a.data('v21Finance')?.length||0,0);
});
test('1.2.8 • Besi gideri geri alınır',()=>{
 const a=start();a.calc({...plan,giderAciklama:'Örnek',giderKategori:'Elektrik / Su',giderTutar:1000});a.run("giderEkle()");assert.equal(a.data('giderler').length,1);
 a.run("undoFarm('gider')");assert.equal(a.data('giderler')?.length||0,0);
});

