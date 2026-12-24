const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const text=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const login=text('login.js');
const tick=()=>new Promise(r=>setImmediate(r));
function setup(mode='browser',authError=null){
 const els={},requests=[],links=[];
 const document={documentElement:{dataset:{login:mode}},getElementById:id=>els[id]};
 for(const [,id] of text('index.html').matchAll(/\bid="([^"]+)"/g)){
   els[id]={id,disabled:false,style:{},dataset:{},value:'',setAttribute(k,v){this[k]=v},addEventListener(k,f){this[k]=f},focus(){this.focused=true},scrollIntoView(){}};
 }
 const ctx={document,window:{},setTimeout,clearTimeout,navigator:{onLine:true},location:{assign:v=>links.push(v)},uygulamaBaslat(){},firebase:{auth:{GoogleAuthProvider:class{setCustomParameters(o){this.p=o}static credential(t){return {idToken:t}}}}},auth:{}};
 for(const name of ['signInWithEmailAndPassword','createUserWithEmailAndPassword','sendPasswordResetEmail','signInWithCredential','signInWithPopup']){
  ctx.auth[name]=async(...values)=>{requests.push({name,values});if(authError)throw {code:authError}};
 }
 vm.runInNewContext(login,ctx);
 const submit=()=>els.loginForm.submit({preventDefault(){}});
 const click=id=>els[id].click();
 return {ctx,els,requests,links,submit,click,status:()=>els['auth-hata'].textContent};
}
test('Giriş formu alanları doğrular. E-posta boşlukları temizlenir, şifre değişmez.',async()=>{
 const {els,submit,requests,status,click}=setup();
 submit();assert.match(status(),/e-posta/);assert.equal(requests.length,0);
 els['auth-email'].value=' test@example.org ';submit();assert.match(status(),/şifreni/);
 els['auth-sifre'].value=' 123456 ';click('btn-show');assert.equal(els['auth-sifre'].type,'text');click('btn-show');
 submit();submit();assert.ok(els['btn-giris'].disabled);await tick();
 assert.deepEqual(requests,[{name:'signInWithEmailAndPassword',values:['test@example.org',' 123456 ']}]);assert.ok(!els['btn-giris'].disabled);
});
test('Kayıt önce ayrı formu açar ve iki şifreyi karşılaştırır',async()=>{
 const {els,click,requests,status,submit}=setup();
 click('btn-kayit');assert.ok(!els['confirm-row'].hidden);assert.equal(requests.length,0);
 els['auth-email'].value='test@example.org';els['auth-sifre'].value='123456';submit();assert.match(status(),/aynı değil/);
 els['auth-confirm'].value='123456';submit();await tick();assert.equal(requests[0].name,'createUserWithEmailAndPassword');
});
test('Kurtarma yalnızca e-posta ister ve sonrasında girişe döner',async()=>{
 const {els,click,requests,status,submit}=setup();
 click('btn-forgot');assert.ok(els['password-row'].hidden);assert.equal(requests.length,0);
 els['auth-email'].value='test@example.org';submit();await tick();
 assert.equal(requests[0].name,'sendPasswordResetEmail');assert.match(status(),/spam/);assert.ok(!els['password-row'].hidden);
});
test('Çevrimdışı durum ve hesap hatası formu kilitlemez',async()=>{
 const {ctx,els,requests,status,submit}=setup('browser','auth/invalid-credential');
 els['auth-email'].value='test@example.org';els['auth-sifre'].value='123456';ctx.navigator.onLine=false;
 submit();assert.match(status(),/İnternet/);assert.equal(requests.length,0);
 ctx.navigator.onLine=true;submit();await tick();assert.match(status(),/hatalı/);assert.ok(!els['btn-giris'].disabled);
});
test('Tarayıcı seçeneği web adresini açar, APK içinde açılır pencere denemez',async()=>{
 const {links,requests,click,status}=setup();
 await click('btn-google');assert.equal(links[0],'https://yildiztakip.com/#google-login');assert.match(status(),/tarayıcı/);assert.equal(requests.length,0);
});
test('Web sürümü Google sağlayıcısını kullanır',async()=>{
 const {click,requests}=setup('web');await click('btn-google');assert.equal(requests[0].name,'signInWithPopup');
});
test('Android kaynak projesi kimlik seçimi sonrasında Firebase oturumu başlatır',async()=>{
 const {ctx,click,requests,status}=setup('native');
 ctx.window.pickGoogleAccount=async()=>{throw {code:'google/cancel'}};await click('btn-google');assert.match(status(),/iptal/);
 ctx.window.pickGoogleAccount=async()=>'fake-for-test';await click('btn-google');
 assert.equal(requests.length,1);assert.equal(requests[0].name,'signInWithCredential');assert.equal(requests[0].values[0].idToken,'fake-for-test');
});
test('Android iletişim kanalı yalnızca beklenen isteği eşler',async()=>{
 const {ctx,click,requests}=setup('native');let listen,request;
 Object.assign(ctx,{crypto:globalThis.crypto,BesiExcel:{},alert:()=>assert.fail('native channel not ready')});
 ctx.document.querySelector=()=>({});ctx.window.addEventListener=(name,handler)=>{if(name==='message')listen=handler};
 vm.runInNewContext(text('android.js'),ctx);
 const port={postMessage:s=>{request=JSON.parse(s)}};
 listen({source:null,ports:[port],data:'besitakip-android'});
 const sign=click('btn-google');assert.equal(request.action,'google');
 port.onmessage({data:JSON.stringify({id:'different',token:'not-accepted'})});assert.equal(requests.length,0);
 port.onmessage({data:JSON.stringify({id:request.id,token:'test-id'})});await sign;assert.equal(requests[0].values[0].idToken,'test-id');
});
test('Sürüm kontrolü hem giriş hem hesap ekranından aynı güvenli işlemi çağırır',()=>{
 const {ctx,els}=setup('native');let listen;const messages=[];
 Object.assign(ctx,{crypto:globalThis.crypto,BesiExcel:{},alert:()=>assert.fail('native channel not ready')});
 ctx.document.querySelector=()=>({});ctx.window.addEventListener=(name,handler)=>{if(name==='message')listen=handler};
 vm.runInNewContext(text('android.js'),ctx);
 const port={postMessage:s=>messages.push(JSON.parse(s))};
 listen({source:null,ports:[port],data:'besitakip-android'});
 els['app-version'].onclick();els['update-check'].onclick();
 assert.deepEqual(messages,[{action:'update'},{action:'update'}]);
});
