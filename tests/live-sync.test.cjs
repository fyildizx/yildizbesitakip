const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../script.js'),'utf8');
const code=source.slice(source.indexOf('let v13Sync'),source.indexOf('setInterval(()=>{if(uygulamaYuklendiMi'));
const delay=ms=>new Promise(r=>setTimeout(r,ms));
let root=null, subscribers=new Set(), connected=new Set(), commits=0;
const copy=o=>o==null?o:JSON.parse(JSON.stringify(o));
const snapshot=o=>({val:()=>copy(o)});
function send(){for(const fn of [...subscribers])fn(snapshot(root));}
function make(name){
 const values={}, state={reloads:0,status:null,archive:[],focus:null,online:true};
 const localStorage=Object.assign(Object.create(null),{});
 for(const [k,fn] of Object.entries({getItem:k=>Object.hasOwn(localStorage,k)?localStorage[k]:null,setItem:(k,v)=>{localStorage[k]=String(v)},removeItem:k=>{delete localStorage[k]}}))Object.defineProperty(localStorage,k,{value:fn,enumerable:false});
 const database={ref(path){
  const info=path==='.info/connected', pool=info?connected:subscribers;
  return {on(type,fn){pool.add(fn);queueMicrotask(()=>fn(snapshot(info?state.online:root)))},off(type,fn){pool.delete(fn)},once:async()=>snapshot(root),transaction:async fn=>{if(!state.online)throw Error('offline');const next=fn(copy(root));if(next===undefined)return {committed:false};root=copy(next);commits++;send();return {committed:true,snapshot:snapshot(root)}}};
 }};
 const node={title:''};
 const ctx=vm.createContext({console,setTimeout,clearTimeout,queueMicrotask,localStorage,database,navigator:{get onLine(){return state.online}},document:{get activeElement(){return state.focus},querySelectorAll:()=>[],addEventListener(){},getElementById:()=>node},location:{reload(){state.reloads++}},mevcutKullanici:{uid:'same-user'},uygulamaYuklendiMi:false,guvenliJsonParse:(s,d)=>{try{return s?JSON.parse(s):d}catch{return d}},promiseTimeout:p=>p,offlineSnapshot:async(uid,data)=>{state.archive.push({uid,data:copy(data)})},offlineRead:async()=>null,syncDurumGuncelle:(kind,text)=>{state.status={kind,text}},saatStr:()=> '12:00'});
 vm.runInContext(code,ctx);const run=x=>vm.runInContext(x,ctx);
 run("v18Listen('same-user')");
 return {state,localStorage,run,async start(){await run('verileriBulutaYedekle()');ctx.uygulamaYuklendiMi=true},stop(){run('v18Stop()');ctx.uygulamaYuklendiMi=false}};
}
async function waitFor(fn,ms=1500){for(let i=0;i<ms/25;i++){if(fn())return;await delay(25)}throw Error('condition timed out');}
(async()=>{
 const a=make('A'),b=make('B');
 try{
 await a.start();await b.start();
 const k='isletme_1_p1_sayi', stock='isletme_1_stok_yem';
 a.localStorage.setItem(k,10);await a.run('verileriBulutaYedekle()');
 await waitFor(()=>b.localStorage.getItem(k)==='10');assert.equal(b.state.reloads,1);
 b.localStorage.setItem(stock,5000);await b.run('verileriBulutaYedekle()');
 await waitFor(()=>a.localStorage.getItem(stock)==='5000');
 assert.equal(a.localStorage.getItem(k),'10');
 // Changes received while a field is being edited are not applied until editing ends.
 b.state.focus={tagName:'INPUT',type:'number'};
 a.localStorage.setItem(k,12);await a.run('verileriBulutaYedekle()');
 await waitFor(()=>b.state.status?.text.includes('düzenleme bitince'));
 assert.equal(b.localStorage.getItem(k),'10');
 b.state.focus=null;b.run('v18Request()');await waitFor(()=>b.localStorage.getItem(k)==='12');
 // Reconnection pulls and sends offline edits.
 b.state.online=false;b.localStorage.setItem(stock,4900);
 await assert.rejects(b.run('verileriBulutaYedekle()'),/offline/);
 b.state.online=true;b.run('v18Request()');await waitFor(()=>a.localStorage.getItem(stock)==='4900');
 await delay(400);const count=commits;await delay(400);assert.equal(commits,count,'own write must not create an endless loop');
 // Verify recovery is kept on a true same-farm simultaneous conflict.
 const base=a.run("guvenliJsonParse(localStorage.getItem(v13BaseKey('same-user')),null)");
 const local={...base,[k]:'13'},remote={...base,[k]:'14'};
 const plan=a.run(`v15Merge(${JSON.stringify(base)},${JSON.stringify(local)},${JSON.stringify(remote)})`);
 assert.equal(plan.target[k],'14');assert.equal(plan.conflicts[0],'farm:1');
 a.run("v18Error({code:'PERMISSION_DENIED'})");assert.match(a.state.status.text,/izni reddedildi/);
 console.log('V18: çift yönlü canlı aktarım, düzenleme koruması, yeniden bağlantı, döngü kontrolü, çakışma ve izin tanısı başarılı (Firebase benzetimi).');
 } finally {a.stop();b.stop();}
})().catch(e=>{console.error(e);process.exitCode=1});
