// ═══════════════════════════════════════════════════════════════════════════
// YILDIZ ÇİFTLİK YÖNETİM SİSTEMİ — v21 damızlık yönetimi (v18 canlı eşitleme korunur)
// Patok Toplamı Dinamik Rasyon · Tahmini Kümülatif Yem Gideri · Tartım & FCR
// İlaç Arınma Kilidi · Cari Takip · Offline SVG Grafikler · WhatsApp & PDF
// ═══════════════════════════════════════════════════════════════════════════

const auth = firebase.auth();
let mevcutKullanici = null;
let uygulamaYuklendiMi = false;
let bulutZamanlayici = null;

const IZINLI_KEY_PREFIXLER = ['isletme_', 'aktifIsletmeId', 'isletmeListesi', 'favoriIsletmeId'];

function gelistirmeOrtamiMi() {
    const h = location.hostname;
    const p = location.protocol;
    return p === 'file:' || h === 'localhost' || h === '127.0.0.1' || h === '';
}

function promiseTimeout(promise, ms = 4000) {
    return Promise.race([
        promise,
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))
    ]);
}

function yerelVerileriTemizle() {
    clearTimeout(bulutZamanlayici);
    v131Conflict=null;
    Object.keys(localStorage).forEach(k => {
        if (IZINLI_KEY_PREFIXLER.some(prefix => k.startsWith(prefix)) || k === 'sonKullanilanModul' || k === 'sonKullaniciUid' || k.startsWith('v13_base_')) {
            localStorage.removeItem(k);
        }
    });
    sessionStorage.removeItem('bulutVerisiYuklendi');
    sessionStorage.removeItem('uygulamaBasladi');
}

function guvenliJsonParse(str, varsayilan) {
    if (!str) return varsayilan;
    try {
        const parsed = JSON.parse(str);
        return (parsed !== null && parsed !== undefined) ? parsed : varsayilan;
    } catch (e) {
        return varsayilan;
    }
}

// ─── BULUT SENKRONİZASYON GÖSTERGESİ ────────────────────────────────────────
function syncDurumGuncelle(durum, metin) {
    let dot = document.getElementById('syncDot');
    let txt = document.getElementById('syncMetin');
    if (!dot || !txt) return;
    dot.className = 'sync-dot ' + durum;
    txt.innerText = metin;
}

function saatStr() {
    let d = new Date();
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}

// ─── AUTH İŞLEMLERİ ─────────────────────────────────────────────────────────
async function cikisYap() {
    try {
        if (mevcutKullanici?.uid !== 'test_kullanici_123') {
            await promiseTimeout(verileriBulutaYedekle(), 12000);
            const base=guvenliJsonParse(localStorage.getItem(v13BaseKey(mevcutKullanici.uid)),null);
            if(!base || !v13Equal(base,v13Local()))throw Error('unsynced records');
        }
        if(mevcutKullanici) await offlineDelete(mevcutKullanici.uid);
        await auth.signOut();
        uygulamaYuklendiMi = false;
        yerelVerileriTemizle();
        location.reload();
    } catch(e) { alert('Çıkış durduruldu: veriler eşitlenmedi. İnternet bağlantısını ve eşitleme durumunu kontrol edin.'); }
}
function gelistiriciGiris() {
    if (!gelistirmeOrtamiMi()) {
        alert("Test girişi güvenlik nedeniyle canlı ortamda kapalıdır.");
        return;
    }
    mevcutKullanici = { uid: "test_kullanici_123" };
    let yukleniyor = document.getElementById('yukleniyor-ekrani');
    if (yukleniyor) yukleniyor.style.display = 'none';
    document.getElementById('auth-ekrani').style.display = 'none';
    document.getElementById('ana-uygulama').style.display = 'block';
    sessionStorage.setItem('bulutVerisiYuklendi', '1');
    syncDurumGuncelle('local', 'Test Modu (Yerel)');
    if (!uygulamaYuklendiMi) { uygulamaYuklendiMi = true; uygulamaBaslat(); }
}

auth.onAuthStateChanged((user) => {
    if (mevcutKullanici && mevcutKullanici.uid === "test_kullanici_123") return;
    let yukleniyor = document.getElementById('yukleniyor-ekrani');
    if (yukleniyor) yukleniyor.style.display = 'none';

    if (user) {
        // Farklı bir hesapla giriş yapıldıysa önceki hesabın yerel verisini anında temizle
        let oncekiUid = localStorage.getItem('sonKullaniciUid');
        if (oncekiUid && oncekiUid !== user.uid) {
            yerelVerileriTemizle();
        }
        localStorage.setItem('sonKullaniciUid', user.uid);

        mevcutKullanici = user;
        v18Listen(user.uid);
        document.getElementById('auth-ekrani').style.display = 'none';
        document.getElementById('ana-uygulama').style.display = 'block';
        syncDurumGuncelle('syncing', 'Buluttan yükleniyor...');
        verileriBuluttanCek(user.uid);
    } else {
        v18Stop();
        uygulamaYuklendiMi = false;
        mevcutKullanici = null;
        document.getElementById('auth-ekrani').style.display = 'flex';
        document.getElementById('ana-uygulama').style.display = 'none';
    }
});

window.addEventListener('online', () => {
    if (mevcutKullanici && mevcutKullanici.uid !== "test_kullanici_123" && uygulamaYuklendiMi) {
        syncDurumGuncelle('syncing', 'Bağlantı geldi, eşitleniyor...');
        verileriBulutaYedekle().catch(()=>{});
    }
});

window.addEventListener('offline', () => {
    if (uygulamaYuklendiMi) {
        syncDurumGuncelle('local', 'Çevrimdışı Mod (Yerel)');
    }
});

// ─── TEMİZ ÇOKLU İŞLETME FİREBASE YEDEKLEME ─────────────────────────────────
function bulutaYedekleZamanla() {
    if(mevcutKullanici && uygulamaYuklendiMi) offlineSnapshot(mevcutKullanici.uid,v13Local(),localStorage.getItem(v13BaseKey(mevcutKullanici.uid))).catch(e=>console.warn("Yerel yedek başarısız",e));
    if (!uygulamaYuklendiMi) return;
    if (!mevcutKullanici || mevcutKullanici.uid === "test_kullanici_123") return;
    if (!navigator.onLine) {
        syncDurumGuncelle('local', 'Çevrimdışı (Yerel Kaydedildi)');
        return;
    }
    const base = guvenliJsonParse(localStorage.getItem(v13BaseKey(mevcutKullanici.uid)),null);
    if(base && v13Equal(base,v13Local())) return;
    syncDurumGuncelle('syncing', 'Kaydediliyor...');
    clearTimeout(bulutZamanlayici);
    bulutZamanlayici = setTimeout(() => {
        verileriBulutaYedekle().catch(()=>{});
    }, 1800);
}

// V13: hesap bazlı karşılaştırmalı yedekleme. Çakışmada hiçbir veri ezilmez.
let v13Sync = Promise.resolve();
function v13BaseKey(uid) { return 'v13_base_' + uid; }
function v13Local() {
    const out = {};
    for (const k of Object.keys(localStorage)) if (k.startsWith('isletme_') || k === 'isletmeListesi' || k === 'favoriIsletmeId') out[k] = localStorage.getItem(k);
    return out;
}
function v13Flat(root) {
    const out = {};
    for (const group of Object.values(root?.isletmeler || {})) Object.assign(out, group);
    for (const [id, group] of Object.entries(root || {})) if (/^\d+$/.test(id) && group && typeof group === 'object') for (const [k,v] of Object.entries(group)) if (!(k in out)) out[k]=v;
    Object.assign(out, root?.meta || {});
    return Object.fromEntries(Object.entries(out).filter(([k,v]) => typeof v === 'string' && (k.startsWith('isletme_') || k === 'isletmeListesi' || k === 'favoriIsletmeId')));
}
function v13Equal(a,b) { return JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort()); }
// V13.2: sunucu karşılaştırması, güvenli yeniden deneme ve elle kurtarma.
let v131Conflict = null;
function v131Download(data, name) {
    if (window.androidSaveJSON) return window.androidSaveJSON(name, data);
    const a=document.createElement('a');
    const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
    a.href=url; a.download=name; a.click(); setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function v131ConflictShow(uid, remote) {
    v131Conflict={uid,remote};
    syncDurumGuncelle('local','Kayıtlar korunuyor · eşitleme bekliyor');
}
async function v131Recover() {
    const uid=mevcutKullanici?.uid;
    if(!uid)return;
    try {
        const snap=await promiseTimeout(database.ref('users/'+uid+'/_syncRecovery').once('value'),8000);
        const records=snap.val();
        if(records) v131Download(records,'yildiz-kurtarma-'+Date.now()+'.json');
        else alert('Bulutta kurtarma kaydı yok.');
    } catch(e) {alert('Kurtarma arşivi için internet bağlantısını kontrol edin.');}
}
function v131Apply(remote) {
    for (const k of Object.keys(v13Local())) localStorage.removeItem(k);
    for (const [k,v] of Object.entries(remote)) localStorage.setItem(k,v);
}
function v131Start() {
    if (uygulamaYuklendiMi) return;
    isletmeler=guvenliJsonParse(localStorage.getItem('isletmeListesi'),[]);
    if (!Array.isArray(isletmeler)||!isletmeler.length) isletmeler=[{id:'1',ad:'Ana Çiftliğim',tur:'karma'}];
    aktifIsletme=isletmeler.find(i=>String(i.id)===localStorage.getItem('aktifIsletmeId'))||isletmeler[0];
    aktifIsletmeId=String(aktifIsletme.id); APP_PREFIX='isletme_'+aktifIsletmeId+'_';
    localStorage.setItem('aktifIsletmeId',aktifIsletmeId);
    uygulamaYuklendiMi=true; uygulamaBaslat();
}
function v131Plan(base,local,remote) {
    if (v13Equal(local,remote)) return 'same';
    if (!base) return !Object.keys(remote).length?'push':!Object.keys(local).some(k=>k.startsWith('isletme_'))?'pull':'conflict';
    if (v13Equal(local,base)) return 'pull';
    if (v13Equal(remote,base)) return 'push';
    return 'conflict';
}
// Three-way merge: independent farms are atomic; metadata keys are independent.
// Without a common base, never overwrite a populated cloud farm with local defaults.
function v15Merge(base, local, remote) {
    const group=k=>{const m=k.match(/^isletme_([^_]+)_/);return m?'farm:'+m[1]:'meta:'+k;};
    const keys=[...new Set([...Object.keys(base||{}),...Object.keys(local),...Object.keys(remote)])];
    const out={}, conflicts=[];
    for(const g of new Set(keys.map(group))) {
        const pick=o=>Object.fromEntries(keys.filter(k=>group(k)===g && Object.hasOwn(o,k)).map(k=>[k,o[k]]));
        const b=pick(base||{}),l=pick(local),r=pick(remote);
        if(v13Equal(l,r)) Object.assign(out,l);
        else if(base && v13Equal(l,b)) Object.assign(out,r);
        else if(base && v13Equal(r,b)) Object.assign(out,l);
        else if(!base && !Object.keys(l).length) Object.assign(out,r);
        else if(!base && !Object.keys(r).length) Object.assign(out,l);
        else { Object.assign(out,Object.keys(r).length?r:l); conflicts.push(g); }
    }
    // Keep all farms visible if their metadata lists diverged.
    if(conflicts.includes('meta:isletmeListesi')) {
        const list=o=>guvenliJsonParse(o.isletmeListesi,[]);
        const farms=new Map();
        for(const f of [...list(local),...list(remote)]) if(f&&f.id!=null) farms.set(String(f.id),f);
        out.isletmeListesi=JSON.stringify([...farms.values()]);
    }
    return {target:out,conflicts};
}
let v15Retry=null;
let v15Pending=null;
// Keep an actual RTDB subscription alive: once() alone releases the cache and
// a compare-and-swap transaction may start with null and abort prematurely.
let v18Live=null, v18Timer=null, v18Again=false, v18HasRecovery=false;
function v18Stop(){
    if(v18Live){v18Live.ref.off('value',v18Live.value);v18Live.info.off('value',v18Live.connection);}
    v18Live=null; clearTimeout(v18Timer); clearTimeout(v15Retry); v18Again=false; v18HasRecovery=false;
}
function v18Request(delay=120){
    if(!v18Live || !uygulamaYuklendiMi || !navigator.onLine)return;
    clearTimeout(v18Timer);
    v18Timer=setTimeout(()=>{if(v15Pending){v18Again=true;return;}verileriBulutaYedekle().catch(()=>{});},delay);
}
function v18Listen(uid){
    if(v18Live?.uid===uid)return;
    v18Stop();
    const ref=database.ref('users/'+uid), info=database.ref('.info/connected');
    const state={uid,ref,info,connected:false,ready:false,error:null,last:null};
    v18Live=state;
    state.value=snap=>{
        if(v18Live!==state)return;
        const root=snap.val(), flat=v13Flat(root);
        const changed=!state.ready || !v13Equal(state.last,flat);
        state.ready=true; state.error=null; state.last=flat;
        v18HasRecovery=Boolean(root?._syncRecovery);
        if(changed)v18Request();
    };
    state.connection=snap=>{
        if(v18Live!==state)return;
        state.connected=snap.val()===true;
        if(state.connected)v18Request();
        else if(uygulamaYuklendiMi)syncDurumGuncelle('local','Bulut bağlantısı bekleniyor · yerel kayıt');
    };
    const failed=e=>{if(v18Live===state){state.error=e;v18Error(e);}};
    ref.on('value',state.value,failed);
    info.on('value',state.connection,failed);
}
async function v18Ready(uid){
    const state=v18Live;
    if(!state || state.uid!==uid)throw Error('account changed');
    for(let i=0;i<80;i++){
        if(v18Live!==state)throw Error('account changed');
        if(state.error)throw state.error;
        if(!navigator.onLine)throw Error('offline');
        if(state.ready&&state.connected)return state;
        await new Promise(r=>setTimeout(r,100));
    }
    throw Error('connection timeout');
}
function v18Editing(){
    if(!uygulamaYuklendiMi)return false;
    const el=document.activeElement;
    if(el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && !['checkbox','button','file','hidden'].includes(el.type))return true;
    return Array.from(document.querySelectorAll('.modal-overlay')).some(m=>getComputedStyle(m).display!=='none');
}
function v18Error(e){
    const code=String(e?.code||e?.message||'unknown');
    const status=document.getElementById('syncMetin');
    if(status)status.title='Eşitleme ayrıntısı: '+code;
    if(/permission.denied/i.test(code))syncDurumGuncelle('error','Firebase yazma/okuma izni reddedildi');
    else if(/offline|connection|timeout|network/i.test(code))syncDurumGuncelle('local','Bulut bağlantısı bekleniyor · yerel kayıt');
    else if(/retry|changed/i.test(code))syncDurumGuncelle('syncing','Eşitleme yeniden deneniyor');
    else syncDurumGuncelle('error','Eşitleme başarısız · ayrıntı için dokun');
}
async function v18SyncClick(){
    const dot=document.getElementById('syncDot');
    if(v18HasRecovery && dot?.className==='sync-dot '){await v131Recover();return;}
    try{await verileriBulutaYedekle();}catch(e){alert('Eşitleme: '+String(e?.code||e?.message||e));}
}
document.addEventListener('focusout',()=>v18Request(300));
document.addEventListener('visibilitychange',()=>{if(!document.hidden)v18Request();});
function verileriBulutaYedekle() {
    if (!mevcutKullanici || mevcutKullanici.uid==='test_kullanici_123') return Promise.resolve();
    const uid=mevcutKullanici.uid;
    if(v15Pending?.uid===uid) return v15Pending.run;
    const task=async()=>{
        if (mevcutKullanici?.uid!==uid || !navigator.onLine) throw Error('offline/account');
        const live=await v18Ready(uid);
        const ref=live.ref;
        const root=(await promiseTimeout(ref.once('value'),8000)).val();
        if(!live.connected)throw Error('connection lost');
        if (mevcutKullanici?.uid!==uid) throw Error('account changed');
        const remote=v13Flat(root), local=v13Local(), base=guvenliJsonParse(localStorage.getItem(v13BaseKey(uid)),null);
        let plan=v131Plan(base,local,remote);
        let target=local, archive=null;
        // An unexpectedly empty local snapshot is not a deletion request.
        if(!Object.keys(local).some(k=>k.startsWith('isletme_')) && Object.keys(remote).some(k=>k.startsWith('isletme_'))) plan='pull';
        if(plan==='conflict') {
            const merged=v15Merge(base,local,remote); target=merged.target; plan='merge';
            if(merged.conflicts.length) {
                archive={at:Date.now(),yerel:local,bulut:remote,base:base||{},groups:merged.conflicts};
                // Durable account-scoped archive before any local replacement.
                await offlineSnapshot(uid+':recovery:'+archive.at,archive);
                if(mevcutKullanici?.uid!==uid) throw Error('account changed');
            }
        }
        // Never refresh the page while an input or modal is being edited.
        if((plan==='pull'||plan==='merge') && v18Editing()) {
            syncDurumGuncelle('syncing','Diğer cihaz güncelledi · düzenleme bitince alınacak');
            v18Request(2000);
            return;
        }
        if (plan==='pull'||plan==='same') {
            if(plan==='pull') {
                if(!v13Equal(v13Local(),local)) throw Error('local changed; retry');
                v131Apply(remote);
            }
            localStorage.setItem(v13BaseKey(uid),JSON.stringify(remote));
            v131Conflict=null;
            if(plan==='pull'&&uygulamaYuklendiMi) {location.reload(); return;}
        } else {
            const result=await ref.transaction(current=>{
                if(!v13Equal(v13Flat(current),remote)) return;
                const next={...(current||{}),isletmeler:{},meta:{}};
                if(archive) next._syncRecovery={...(next._syncRecovery||{}),[String(archive.at)]:archive};
                for(const [k,v] of Object.entries(target)) {
                    const m=k.match(/^isletme_([^_]+)_(.+)$/);
                    if(m) (next.isletmeler[m[1]] ||= {})[k]=v;
                    else next.meta[k]=v;
                }
                for(const k of Object.keys(next)) if(/^\d+$/.test(k)) delete next[k];
                return next;
            },undefined,false);
            if(!result.committed) throw Error('remote changed; retry');
            if(mevcutKullanici?.uid!==uid) throw Error('account changed');
            localStorage.setItem(v13BaseKey(uid),JSON.stringify(v13Flat(result.snapshot.val())));
            v131Conflict=null;
            if(plan==='merge') {
                if(v18Editing() && !v13Equal(target,v13Local())) {
                    if(base) localStorage.setItem(v13BaseKey(uid),JSON.stringify(base));
                    else localStorage.removeItem(v13BaseKey(uid));
                    v18Request(2000);
                    return;
                }
                if(!v13Equal(v13Local(),local)) {
                    const latest=v13Local();
                    const rebased=v15Merge(local,latest,target);
                    if(rebased.conflicts.length) {
                        const recovery={at:Date.now(),yerel:latest,bulut:target,base:local,groups:rebased.conflicts};
                        await offlineSnapshot(uid+':recovery:'+recovery.at,recovery);
                        v131Conflict=recovery;
                        // Keep current edits intact and retry against the previous base.
                        localStorage.setItem(v13BaseKey(uid),JSON.stringify(local));
                        throw Error('local changed; retry');
                    }
                    target=rebased.target;
                }
                const changed=!v13Equal(v13Local(),target);
                if(changed){v131Apply(target);
                    if(uygulamaYuklendiMi) {location.reload();return;}
                }
            }
        }
        offlineSnapshot(uid,v13Local(),localStorage.getItem(v13BaseKey(uid))).catch(console.warn);
        clearTimeout(v15Retry);
        if(!live.connected)throw Error('connection lost');
        v18HasRecovery=Boolean(archive || root?._syncRecovery || v18HasRecovery);
        const dirty=!v13Equal(v13Local(),guvenliJsonParse(localStorage.getItem(v13BaseKey(uid)),{}));
        if(dirty){syncDurumGuncelle('syncing','Yeni kayıtlar eşitleniyor...');v18Request(250);}
        else {const el=document.getElementById('syncMetin');if(el)el.title='Canlı bulut eşitlemesi';
            syncDurumGuncelle('', (v18HasRecovery ? 'Eşitlendi · Kurtarma arşivi var' : 'Canlı eşitlendi · '+saatStr()));}
    };
    const run=v13Sync.catch(()=>{}).then(task); v13Sync=run;
    v15Pending={uid,run};
    run.then(()=>{if(v15Pending?.run===run)v15Pending=null;if(v18Again){v18Again=false;v18Request();}},e=>{
        if(v15Pending?.run===run)v15Pending=null;
        console.warn(e);
        if(mevcutKullanici?.uid!==uid)return;
        v18Error(e);
        v18Again=false;
        clearTimeout(v15Retry);
        v15Retry=setTimeout(()=>{if(mevcutKullanici?.uid===uid&&navigator.onLine)verileriBulutaYedekle().catch(()=>{});},/changed; retry/i.test(String(e?.message))?750:15000);
    });
    return run;
}
async function verileriBuluttanCek(uid) {
    if(!Object.keys(v13Local()).some(k=>k.startsWith('isletme_'))) {
        try {const saved=await offlineRead(uid);if(saved && mevcutKullanici?.uid===uid && !Object.keys(v13Local()).some(k=>k.startsWith('isletme_'))) {v131Apply(saved.data);if(saved.base) localStorage.setItem(v13BaseKey(uid),saved.base);}}catch(e){console.warn(e);}
    }
    try {await verileriBulutaYedekle();} catch(e) {console.warn(e);}
    if(mevcutKullanici?.uid===uid) {
        if (!localStorage.getItem(v13BaseKey(uid)) && !Object.keys(v13Local()).some(k=>k.startsWith('isletme_')) && !v131Conflict) {
            syncDurumGuncelle('error','İlk bulut okuması bekleniyor');
            setTimeout(()=>{if(mevcutKullanici?.uid===uid&&!uygulamaYuklendiMi) verileriBuluttanCek(uid);},15000);
            return;
        }
        v131Start();
    }
}
setInterval(()=>{if(uygulamaYuklendiMi&&navigator.onLine&&mevcutKullanici) verileriBulutaYedekle().catch(()=>{});},15000);
window.addEventListener('focus',()=>{if(uygulamaYuklendiMi&&navigator.onLine&&mevcutKullanici) verileriBulutaYedekle().catch(()=>{});});

function escapeHTML(str) {
    if (str === null || str === undefined) return '';
    return String(str).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function paraFormat(num) {
    return (Number(num) || 0).toLocaleString('tr-TR', { maximumFractionDigits: 0 });
}

// ─── İŞLETME YÖNETİMİ ───────────────────────────────────────────────────────
let isletmeler = guvenliJsonParse(localStorage.getItem('isletmeListesi'), null);
if (!Array.isArray(isletmeler) || isletmeler.length === 0) isletmeler = [{id: '1', ad: 'Ana Çiftliğim', tur: 'karma'}];
isletmeler = isletmeler.map(i => ({
    id: String(i.id),
    ad: String(i.ad || 'Çiftlik'),
    tur: ['karma', 'besi', 'damizlik'].includes(i.tur) ? i.tur : 'karma'
}));
if (!sessionStorage.getItem('uygulamaBasladi')) {
    let favId = localStorage.getItem('favoriIsletmeId');
    if (favId && isletmeler.find(i => i.id === favId)) localStorage.setItem('aktifIsletmeId', favId);
    sessionStorage.setItem('uygulamaBasladi', 'true');
}

let aktifIsletmeId = localStorage.getItem('aktifIsletmeId') || '1';
let aktifIsletme = isletmeler.find(i => i.id === aktifIsletmeId);
if (!aktifIsletme) {
    aktifIsletme = isletmeler[0];
    aktifIsletmeId = aktifIsletme.id;
    localStorage.setItem('aktifIsletmeId', aktifIsletmeId);
}

let APP_PREFIX = 'isletme_' + aktifIsletmeId + '_';
let patokSayisi = 0;

// ─── DİNAMİK YEM LİSTESİ ────────────────────────────────────────────────────
const VARSAYILAN_YEMLER = [
    { id: 'arpa',   ad: 'Arpa Ezme',      tip: 'kesif', fiyat: 9.5,  hp: 11.0, me: 2.80, km: 88, sabit: true },
    { id: 'misir',  ad: 'Mısır Flake',    tip: 'kesif', fiyat: 11.0, hp: 8.5,  me: 3.10, km: 88, sabit: true },
    { id: 'yem',    ad: 'Fabrika Yemi',   tip: 'kesif', fiyat: 12.5, hp: 14.0, me: 2.65, km: 88, sabit: true },
    { id: 'soya',   ad: 'Soya Küspesi',   tip: 'kesif', fiyat: 22.0, hp: 44.0, me: 2.80, km: 89, sabit: true },
    { id: 'bugday', ad: 'Buğday',         tip: 'kesif', fiyat: 10.5, hp: 12.5, me: 3.05, km: 88, sabit: true },
    { id: 'katki',  ad: 'Katkı / Soda',   tip: 'katki', fiyat: 25.0, hp: 0.0,  me: 0.00, km: 98, sabit: true },
    { id: 'saman',  ad: 'Saman',          tip: 'kaba',  fiyat: 3.5,  hp: 3.5,  me: 1.40, km: 90, sabit: true }
];

let yemListesi = [];

function yemListesiniYukle() {
    let kayitli = localStorage.getItem(APP_PREFIX + 'dinamikYemler');
    if (kayitli) {
        try {
            yemListesi = JSON.parse(kayitli);
            if (!Array.isArray(yemListesi) || yemListesi.length === 0) yemListesi = JSON.parse(JSON.stringify(VARSAYILAN_YEMLER));
        } catch(e) {
            yemListesi = JSON.parse(JSON.stringify(VARSAYILAN_YEMLER));
        }
    } else {
        yemListesi = JSON.parse(JSON.stringify(VARSAYILAN_YEMLER));
        // Eski sürümden kalan birim fiyatları varsa aktar
        let eskiArpa = parseFloat(localStorage.getItem(APP_PREFIX + 'fiyatArpa'));
        let eskiMisir = parseFloat(localStorage.getItem(APP_PREFIX + 'fiyatMisir'));
        let eskiYem = parseFloat(localStorage.getItem(APP_PREFIX + 'fiyatYem'));
        let eskiSoya = parseFloat(localStorage.getItem(APP_PREFIX + 'fiyatSoya'));
        let eskiBugday = parseFloat(localStorage.getItem(APP_PREFIX + 'fiyatBugday'));
        let eskiKatki = parseFloat(localStorage.getItem(APP_PREFIX + 'fiyatKatki'));
        let eskiSaman = parseFloat(localStorage.getItem(APP_PREFIX + 'fiyatSaman'));

        yemListesi.forEach(y => {
            if (y.id === 'arpa' && eskiArpa > 0) y.fiyat = eskiArpa;
            if (y.id === 'misir' && eskiMisir > 0) y.fiyat = parseFloat((eskiMisir / 40).toFixed(2));
            if (y.id === 'yem' && eskiYem > 0) y.fiyat = parseFloat((eskiYem / 50).toFixed(2));
            if (y.id === 'soya' && eskiSoya > 0) y.fiyat = eskiSoya;
            if (y.id === 'bugday' && eskiBugday > 0) y.fiyat = eskiBugday;
            if (y.id === 'katki' && eskiKatki > 0) y.fiyat = eskiKatki;
            if (y.id === 'saman' && eskiSaman > 0) y.fiyat = eskiSaman;
        });
        localStorage.setItem(APP_PREFIX + 'dinamikYemler', JSON.stringify(yemListesi));
    }
}

function yemFiyatAlaniniCiz() {
    let alan = document.getElementById('dinamikYemFiyatAlani');
    if (!alan) return;
    alan.innerHTML = '';
    yemListesi.forEach(y => {
        let safeId = String(y.id || '').replace(/[^a-zA-Z0-9_-]/g, '');
        let fiyatVal = Number(y.fiyat) || 0;
        let hpVal = Number(y.hp) || 0;
        let meVal = Number(y.me) || 0;
        let kmVal = Number(y.km) || 88;
        let tipClass = y.tip === 'kaba' ? 'yem-tip-kaba' : (y.tip === 'katki' ? 'yem-tip-katki' : '');
        let tipAd = y.tip === 'kaba' ? 'Kaba' : (y.tip === 'katki' ? 'Katkı' : 'Kesif');

        let kart = document.createElement('div');
        kart.className = 'yem-kart-mini';
        kart.innerHTML = `
            <div class="yem-kart-baslik">
                <span style="font-size:12px; font-weight:700; color:var(--text);">${escapeHTML(y.ad)}</span>
                <div style="display:flex; align-items:center; gap:3px;">
                    <span class="yem-tip-badge ${tipClass}">${tipAd}</span>
                </div>
            </div>
            <input type="number" step="0.05" id="yemFiyat_${safeId}" value="${fiyatVal}" placeholder="TL/kg">
            <div style="font-size:10px; color:var(--text-soft); margin-top:4px;">HP %${hpVal} · ME ${meVal} · KM %${kmVal}</div>
        `;
        let inp = kart.querySelector('input');
        inp.addEventListener('input', () => yemFiyatDegisti(safeId, inp.value));
        inp.addEventListener('change', () => {
            if(stokSayi(inp.value)===null){inp.value=y.fiyat;alert('Geçersiz fiyat. Önceki değer korundu.');}
        });

        if (yemListesi.length > 1) {
            let silBtn = document.createElement('button');
            silBtn.type = 'button';
            silBtn.className = 'yem-sil-x';
            silBtn.title = 'Yemi Sil';
            silBtn.textContent = '×';
            silBtn.addEventListener('click', () => ozelYemSil(safeId));
            kart.querySelector('.yem-kart-baslik > div').appendChild(silBtn);
        }
        alan.appendChild(kart);
    });
}

function yemFiyatDegisti(yemId, val) {
    let y = yemListesi.find(item => item.id === yemId);
    if (y) {
        const n = stokSayi(val);
        if (n === null) return;
        y.fiyat = n;
        localStorage.setItem(APP_PREFIX + 'dinamikYemler', JSON.stringify(yemListesi));
        stokGorunumGuncelle(y, false, true);
        hesapla();
    }
}

const HAZIR_YEM_KUTUPHANESI = [
    // Kaba Yemler
    { key: 'misir_silaji',   grup: 'Kaba Yemler',          ad: 'Mısır Silajı',            tip: 'kaba',  hp: 8.0,  me: 2.40, km: 32, birim: 'ton' },
    { key: 'yonca_kuru',     grup: 'Kaba Yemler',          ad: 'Yonca Kuru Otu',          tip: 'kaba',  hp: 16.0, me: 2.15, km: 88, birim: 'kg' },
    { key: 'fig_otu',        grup: 'Kaba Yemler',          ad: 'Fiğ Kuru Otu',            tip: 'kaba',  hp: 14.0, me: 2.10, km: 88, birim: 'kg' },
    { key: 'yulaf_otu',      grup: 'Kaba Yemler',          ad: 'Yulaf Kuru Otu',          tip: 'kaba',  hp: 9.0,  me: 2.00, km: 88, birim: 'kg' },
    { key: 'cayir_otu',      grup: 'Kaba Yemler',          ad: 'Çayır Kuru Otu',          tip: 'kaba',  hp: 8.5,  me: 1.95, km: 88, birim: 'kg' },
    { key: 'bugday_samani',  grup: 'Kaba Yemler',          ad: 'Buğday / Arpa Samanı',    tip: 'kaba',  hp: 3.5,  me: 1.40, km: 90, birim: 'kg' },
    { key: 'mercimek_samani',grup: 'Kaba Yemler',          ad: 'Mercimek Samanı',         tip: 'kaba',  hp: 6.5,  me: 1.65, km: 90, birim: 'kg' },

    // Tahıllar & Enerji
    { key: 'arpa_ezme',      grup: 'Tahıllar & Enerji',    ad: 'Arpa Ezme',               tip: 'kesif', hp: 11.0, me: 2.80, km: 88, birim: 'kg' },
    { key: 'misir_flake',    grup: 'Tahıllar & Enerji',    ad: 'Mısır Flake',             tip: 'kesif', hp: 8.5,  me: 3.10, km: 88, birim: 'torba40' },
    { key: 'misir_kirma',    grup: 'Tahıllar & Enerji',    ad: 'Mısır Kırması',           tip: 'kesif', hp: 8.5,  me: 3.05, km: 88, birim: 'kg' },
    { key: 'bugday_ezme',    grup: 'Tahıllar & Enerji',    ad: 'Buğday',                  tip: 'kesif', hp: 12.5, me: 3.05, km: 88, birim: 'kg' },
    { key: 'yulaf_tane',     grup: 'Tahıllar & Enerji',    ad: 'Yulaf Tane',              tip: 'kesif', hp: 11.5, me: 2.65, km: 89, birim: 'kg' },
    { key: 'tritikale',      grup: 'Tahıllar & Enerji',    ad: 'Tritikale',               tip: 'kesif', hp: 12.0, me: 2.95, km: 88, birim: 'kg' },
    { key: 'bugday_kepegi',  grup: 'Tahıllar & Enerji',    ad: 'Buğday Kepeği',           tip: 'kesif', hp: 15.0, me: 2.35, km: 88, birim: 'torba40' },
    { key: 'yas_pancar',     grup: 'Tahıllar & Enerji',    ad: 'Yaş Pancar Posası',       tip: 'kaba',  hp: 9.0,  me: 2.55, km: 22, birim: 'ton' },
    { key: 'kuru_pancar',    grup: 'Tahıllar & Enerji',    ad: 'Kuru Pancar Posası',      tip: 'kesif', hp: 9.0,  me: 2.65, km: 90, birim: 'kg' },
    { key: 'melas',          grup: 'Tahıllar & Enerji',    ad: 'Şeker Pancarı Melası',    tip: 'kesif', hp: 6.5,  me: 2.75, km: 75, birim: 'kg' },

    // Protein & Küspeler
    { key: 'soya_kuspesi',   grup: 'Protein & Küspeler',   ad: 'Soya Küspesi (%44)',      tip: 'kesif', hp: 44.0, me: 2.80, km: 89, birim: 'kg' },
    { key: 'atk_28',         grup: 'Protein & Küspeler',   ad: 'Ayçiçeği Küspesi (%28)',  tip: 'kesif', hp: 28.0, me: 2.25, km: 90, birim: 'kg' },
    { key: 'atk_36',         grup: 'Protein & Küspeler',   ad: 'Ayçiçeği Küspesi (%36)',  tip: 'kesif', hp: 36.0, me: 2.45, km: 90, birim: 'kg' },
    { key: 'ptk',            grup: 'Protein & Küspeler',   ad: 'Pamuk Tohumu Küspesi',    tip: 'kesif', hp: 32.0, me: 2.35, km: 90, birim: 'kg' },
    { key: 'kanola',         grup: 'Protein & Küspeler',   ad: 'Kanola Küspesi',          tip: 'kesif', hp: 35.0, me: 2.55, km: 90, birim: 'kg' },
    { key: 'ddgs',           grup: 'Protein & Küspeler',   ad: 'Mısır DDGS',              tip: 'kesif', hp: 27.0, me: 2.85, km: 89, birim: 'kg' },

    // Fabrika Besi Yemleri
    { key: 'besi_16',        grup: 'Fabrika Besi Yemleri', ad: 'Besi Başlangıç Yemi (%16)',  tip: 'kesif', hp: 16.0, me: 2.65, km: 88, birim: 'torba50' },
    { key: 'besi_15',        grup: 'Fabrika Besi Yemleri', ad: 'Besi Yemi (%15)',            tip: 'kesif', hp: 15.0, me: 2.70, km: 88, birim: 'torba50' },
    { key: 'besi_14',        grup: 'Fabrika Besi Yemleri', ad: 'Besi Geliştirme Yemi (%14)', tip: 'kesif', hp: 14.0, me: 2.70, km: 88, birim: 'torba50' },
    { key: 'besi_12',        grup: 'Fabrika Besi Yemleri', ad: 'Besi Bitirme Yemi (%12)',    tip: 'kesif', hp: 12.0, me: 2.80, km: 88, birim: 'torba50' },

    // Katkı & Mineraller
    { key: 'soda',           grup: 'Katkı & Mineraller',   ad: 'Sodyum Bikarbonat (Soda)',   tip: 'katki', hp: 0.0,  me: 0.00, km: 99, birim: 'kg' },
    { key: 'mermer_tozu',    grup: 'Katkı & Mineraller',   ad: 'Mermer Tozu (Kalsiyum)',     tip: 'katki', hp: 0.0,  me: 0.00, km: 99, birim: 'kg' },
    { key: 'tuz',            grup: 'Katkı & Mineraller',   ad: 'Tuz / Mineral',              tip: 'katki', hp: 0.0,  me: 0.00, km: 99, birim: 'kg' },
    { key: 'premiks',        grup: 'Katkı & Mineraller',   ad: 'Vitamin-Mineral Premiks',    tip: 'katki', hp: 0.0,  me: 0.00, km: 98, birim: 'kg' },
    { key: 'maya',           grup: 'Katkı & Mineraller',   ad: 'Canlı Maya / Toksin Bağl.',  tip: 'katki', hp: 0.0,  me: 0.00, km: 96, birim: 'kg' }
];

let aktifYemModalMod = 'liste';

function yemKutuphanesiniDoldur() {
    let sel = document.getElementById('yemModal_kutuphane');
    if (!sel) return;
    sel.innerHTML = '<option value="">— Bir yem seçiniz —</option>';
    let gruplar = {};
    HAZIR_YEM_KUTUPHANESI.forEach(y => {
        if (!gruplar[y.grup]) gruplar[y.grup] = [];
        gruplar[y.grup].push(y);
    });
    Object.keys(gruplar).forEach(grupAdi => {
        let og = document.createElement('optgroup');
        og.label = grupAdi;
        gruplar[grupAdi].forEach(y => {
            let opt = document.createElement('option');
            opt.value = y.key;
            opt.text = y.ad;
            og.appendChild(opt);
        });
        sel.appendChild(og);
    });
}

function yemModDegistir(mod) {
    aktifYemModalMod = mod;
    document.getElementById('yemModBtn_liste').classList.toggle('aktif', mod === 'liste');
    document.getElementById('yemModBtn_manuel').classList.toggle('aktif', mod === 'manuel');
    document.getElementById('yemModal_listeAlani').style.display = (mod === 'liste') ? 'block' : 'none';
    document.getElementById('yemModal_manuelAlani').style.display = (mod === 'manuel') ? 'block' : 'none';

    if (mod === 'manuel') {
        yemTipVarsayilanDoldur();
    } else {
        yemKutuphaneSecildi();
    }
}

function yemKutuphaneSecildi() {
    let key = document.getElementById('yemModal_kutuphane').value;
    let ozetDiv = document.getElementById('yemModal_ozetBilgi');
    let secilen = HAZIR_YEM_KUTUPHANESI.find(y => y.key === key);
    if (!secilen) {
        if (ozetDiv) ozetDiv.style.display = 'none';
        return;
    }
    document.getElementById('yemModal_ad').value = secilen.ad;
    document.getElementById('yemModal_tip').value = secilen.tip;
    document.getElementById('yemModal_hp').value = secilen.hp;
    document.getElementById('yemModal_me').value = secilen.me;
    document.getElementById('yemModal_km').value = secilen.km;
    document.getElementById('yemModal_birim').value = secilen.birim || 'kg';

    let tipAd = secilen.tip === 'kaba' ? 'Kaba Yem' : (secilen.tip === 'katki' ? 'Katkı / Mineral' : 'Kesif Yem');
    if (ozetDiv) {
        ozetDiv.innerText = `Otomatik Değerler: ${tipAd} · HP %${secilen.hp} · ME ${secilen.me} · Kuru Madde %${secilen.km}`;
        ozetDiv.style.display = 'block';
    }
    yemKgFiyatOnizle();
}

function yemTipVarsayilanDoldur() {
    let tip = document.getElementById('yemModal_tip').value;
    if (tip === 'kaba') {
        document.getElementById('yemModal_hp').value = '7.0';
        document.getElementById('yemModal_me').value = '1.80';
        document.getElementById('yemModal_km').value = '88';
    } else if (tip === 'katki') {
        document.getElementById('yemModal_hp').value = '0';
        document.getElementById('yemModal_me').value = '0';
        document.getElementById('yemModal_km').value = '98';
    } else {
        document.getElementById('yemModal_hp').value = '13.0';
        document.getElementById('yemModal_me').value = '2.75';
        document.getElementById('yemModal_km').value = '88';
    }
}

function yemModalKgFiyatHesapla() {
    let fiyat = parseFloat(document.getElementById('yemModal_fiyat').value) || 0;
    let birim = document.getElementById('yemModal_birim').value;
    if (birim === 'torba50') return fiyat / 50;
    if (birim === 'torba40') return fiyat / 40;
    if (birim === 'ton') return fiyat / 1000;
    return fiyat;
}

function yemKgFiyatOnizle() {
    let el = document.getElementById('yemModal_kgOnizleme');
    if (!el) return;
    let fiyat = parseFloat(document.getElementById('yemModal_fiyat').value) || 0;
    let birim = document.getElementById('yemModal_birim').value;
    if (fiyat > 0 && birim !== 'kg') {
        let kgFiyat = yemModalKgFiyatHesapla();
        el.innerHTML = `Hesaplanan kg fiyatı: <strong style="color:var(--brand);">${kgFiyat.toFixed(2)} TL/kg</strong>`;
    } else {
        el.innerHTML = '';
    }
}

function yeniYemModalAc() {
    yemKutuphanesiniDoldur();
    document.getElementById('yemModal_kutuphane').value = '';
    document.getElementById('yemModal_ad').value = '';
    document.getElementById('yemModal_fiyat').value = '';
    document.getElementById('yemModal_birim').value = 'kg';
    document.getElementById('yemModal_tip').value = 'kesif';
    document.getElementById('yemModal_ozetBilgi').style.display = 'none';
    document.getElementById('yemModal_kgOnizleme').innerHTML = '';
    document.getElementById('yemModal_gelismis').open = false;
    yemModDegistir('liste');
    document.getElementById('yemModal').style.display = 'flex';
}

function yeniYemKaydet() {
    let ad = '';
    if (aktifYemModalMod === 'liste') {
        let key = document.getElementById('yemModal_kutuphane').value;
        let secilen = HAZIR_YEM_KUTUPHANESI.find(y => y.key === key);
        if (!secilen) { alert("Lütfen listeden bir yem seçin veya 'Manuel Ekle' sekmesine geçin."); return; }
        ad = secilen.ad;
    } else {
        ad = document.getElementById('yemModal_ad').value.trim();
        if (!ad) { alert("Lütfen yem adını giriniz."); return; }
    }

    let tip = document.getElementById('yemModal_tip').value;
    let fiyatKg = yemModalKgFiyatHesapla();
    let hp = parseFloat(document.getElementById('yemModal_hp').value) || 0;
    let me = parseFloat(document.getElementById('yemModal_me').value) || 0;
    let km = parseFloat(document.getElementById('yemModal_km').value) || 88;

    if(!Number.isFinite(fiyatKg)||fiyatKg<0 || hp<0||hp>100||me<0||km>100||km<=0||document.getElementById('yemModal_km').value==='0')return alert('Fiyat, protein, enerji ve kuru madde değerlerini kontrol edin.');
    if(yemListesi.some(y=>y.ad.trim().toLocaleLowerCase('tr-TR')===ad.trim().toLocaleLowerCase('tr-TR')))return alert('Bu yem zaten var. Farklı bir ad seçin.');
    let yeniId = 'yem_' + Date.now();
    const secilenBirim = document.getElementById('yemModal_birim').value;
    yemListesi.push({ id: yeniId, ad: ad.slice(0, 60), tip, fiyat: fiyatKg, hp, me, km, sabit: false, ...(secilenBirim === 'torba50' || secilenBirim === 'torba40' ? {torbaKg: Number(secilenBirim.slice(5))} : {}) });
    if (secilenBirim === 'torba50' || secilenBirim === 'torba40') localStorage.setItem(APP_PREFIX + 'stok_birim_' + yeniId, 'torba');
    localStorage.setItem(APP_PREFIX + 'dinamikYemler', JSON.stringify(yemListesi));
    document.getElementById('yemModal').style.display = 'none';

    yemFiyatAlaniniCiz();
    tumPatokYemGirdileriniYenile();
    eskiStoklariAktar();
    stokGirdiAlaniniCiz();
    hesapla();
    bulutaYedekleZamanla();
}

function ozelYemSil(yemId) {
    if (yemListesi.length <= 1) {
        alert("Sistemde en az 1 yem kalemi bulunmalıdır.");
        return;
    }
    let y = yemListesi.find(item => item.id === yemId);
    if(y && (stokKg(y)>0 || v21Read('v21Rations').some(r=>Number(r.items?.[yemId])>0) || Array.from({length:patokSayisi},(_,i)=>i+1).some(p=>patokYemToplam(p,yemId)>0)))return alert('Stokta veya günlük planda bulunan yem silinemez. Önce miktarları kontrol edin.');
    let yemAdi = y ? y.ad : 'Bu yem';
    if (!confirm(yemAdi + " kalemini listeden silmek istediğinize emin misiniz?")) return;
    yemListesi = yemListesi.filter(item => item.id !== yemId);
    localStorage.setItem(APP_PREFIX + 'dinamikYemler', JSON.stringify(yemListesi));
    yemFiyatAlaniniCiz();
    tumPatokYemGirdileriniYenile();
    stokGirdiAlaniniCiz();
    hesapla();
    bulutaYedekleZamanla();
}

const PATOK_TEMEL_ALANLARI = ['sayi','kg','hedef','artis','alisFiyati','alisKg','alisTarihi','karkasRandiman','fire','aylikArtis','aktif','birikmisYem'];
const DAMIZLIK_KAYIT_ALANLARI = ['fiyatSutYemi', 'fiyatSilaj', 'fiyatYonca', 'fiyatArpaDamizlik', 'fiyatSamanDamizlik', 'd_sayi', 'd_ortSut', 'd_sutYemi', 'd_silaj', 'd_yonca', 'd_arpa', 'd_saman', 'sutMandiraFiyat', 'sutPerakendeFiyat'];
const ATLANACAK_ALANLAR = ['saglikTarih','saglikIlac','saglikDoz','saglikPatokSec','saglikArinma','inekKupe','inekLaktasyon','inekSut','inekDurum','tohumTarihi','spermaKodu','tohumlamaInekSec', 'giderTarih', 'giderKategori', 'giderAciklama', 'giderTutar', 'sutSatisTarih', 'sutSatisToplam', 'sutMandiraLt', 'sutPerakendeLt', 'cariKisi', 'cariTur', 'cariTutar', 'cariVade', 'cariAciklama', 'grafikPatokSec'];

function isletmeTurEtiket(tur) {
    if (tur === 'besi') return 'Besi';
    if (tur === 'damizlik') return 'Damızlık';
    return 'Karma';
}

function isletmeOzetHesapla(isletmeId) {
    let pref = 'isletme_' + isletmeId + '_';
    let pSayisi = parseInt(localStorage.getItem(pref + 'patokSayisi')) || 1;
    let toplamBas = 0;
    let aktifPatok = 0;
    for (let p = 1; p <= pSayisi; p++) {
        let aktif = localStorage.getItem(pref + 'p' + p + '_aktif');
        let sayi = parseFloat(localStorage.getItem(pref + 'p' + p + '_sayi')) || 0;
        if (aktif !== 'false' && sayi > 0) {
            toplamBas += sayi;
            aktifPatok++;
        }
    }
    let inekler = guvenliJsonParse(localStorage.getItem(pref + 'inekler'), []);
    let inekSayisi = Array.isArray(inekler) ? inekler.length : 0;

    let parcalar = [];
    if (toplamBas > 0 || aktifPatok > 0) parcalar.push(`${toplamBas} Baş Besi (${aktifPatok} Patok)`);
    if (inekSayisi > 0) parcalar.push(`${inekSayisi} Damızlık`);
    return parcalar.length > 0 ? parcalar.join(' · ') : 'Henüz hayvan kaydı yok';
}

function isletmeDropdownDoldur() {
    let adEl = document.getElementById('headerIsletmeAdi');
    let turEl = document.getElementById('headerIsletmeTur');
    if (adEl) adEl.innerText = aktifIsletme.ad;
    if (turEl) turEl.innerText = isletmeTurEtiket(aktifIsletme.tur);
    isletmeTuruUygula();
}

function isletmeTuruUygula() {
    let tur = aktifIsletme.tur || 'karma';
    let btnBesi = document.getElementById('btn-besiModulu');
    let btnDamizlik = document.getElementById('btn-damizlikModulu');
    let btnKesim = document.getElementById('btn-kesimModulu');
    let secici = document.getElementById('anaModulSecici');
    if (!btnBesi || !btnDamizlik || !btnKesim || !secici) return;

    if (tur === 'besi') {
        btnBesi.style.display = 'block';
        btnDamizlik.style.display = 'none';
        btnKesim.style.display = 'block';
        secici.style.gridTemplateColumns = 'repeat(2, minmax(0, 1fr))';
        if (localStorage.getItem('sonKullanilanModul') === 'damizlikModulu') {
            modulDegistir('besiModulu', btnBesi);
        }
    } else if (tur === 'damizlik') {
        btnBesi.style.display = 'none';
        btnDamizlik.style.display = 'block';
        btnKesim.style.display = 'block';
        secici.style.gridTemplateColumns = 'repeat(2, minmax(0, 1fr))';
        if ((localStorage.getItem('sonKullanilanModul') || 'besiModulu') === 'besiModulu') {
            modulDegistir('damizlikModulu', btnDamizlik);
        }
    } else {
        btnBesi.style.display = 'block';
        btnDamizlik.style.display = 'block';
        btnKesim.style.display = 'block';
        secici.style.gridTemplateColumns = 'repeat(3, minmax(0, 1fr))';
    }
}

function isletmeYonet(acik) {
    const modal=document.getElementById('isletmeModal');
    modal.classList.toggle('managing', acik);
    const btn=document.getElementById('farmManage');
    btn.setAttribute('aria-pressed', String(acik));
    btn.textContent=acik ? 'Bitti' : 'Yönet';
    if(!acik)isletmeFormSifirla();
}
function isletmeFormGoster() {
    document.getElementById('farmForm').hidden=false;
    document.getElementById('isletmeForm_vazgecBtn').style.display='block';
    document.getElementById('isletmeForm_ad').focus();
}
function isletmeModalAc() {
    isletmeYonet(false);
    isletmeModalListele();
    let modal = document.getElementById('isletmeModal');
    if (modal) {
        modal.style.display = 'flex';
        modal.querySelector('.modal-box').scrollTop=0;
        modal.querySelector('.modal-close').focus({preventScroll:true});
    }
}

function isletmeModalKapat() {
    let modal = document.getElementById('isletmeModal');
    if (modal) modal.style.display = 'none';
}

function isletmeFormSifirla() {
    document.getElementById('farmForm').hidden=true;
    let idEl = document.getElementById('isletmeForm_duzenleId');
    let adEl = document.getElementById('isletmeForm_ad');
    let turEl = document.getElementById('isletmeForm_tur');
    let baslikEl = document.getElementById('isletmeFormBaslik');
    let btnKaydet = document.getElementById('isletmeForm_kaydetBtn');
    let btnVazgec = document.getElementById('isletmeForm_vazgecBtn');
    if (idEl) idEl.value = '';
    if (adEl) adEl.value = '';
    if (turEl) turEl.value = 'karma';
    if (baslikEl) baslikEl.innerText = 'Yeni çiftlik';
    if (btnKaydet) btnKaydet.innerText = 'Çiftlik ekle';
    if (btnVazgec) btnVazgec.style.display = 'none';
}

function isletmeDuzenleHazirla(id) {
    let hedef = isletmeler.find(i => i.id === id);
    if (!hedef) return;
    document.getElementById('isletmeForm_duzenleId').value = hedef.id;
    document.getElementById('isletmeForm_ad').value = hedef.ad;
    document.getElementById('isletmeForm_tur').value = hedef.tur || 'karma';
    document.getElementById('isletmeFormBaslik').innerText = 'Çiftliği düzenle';
    document.getElementById('isletmeForm_kaydetBtn').innerText = 'Değişiklikleri Kaydet';
    document.getElementById('isletmeForm_vazgecBtn').style.display = 'inline-block';
    isletmeFormGoster();
}

function isletmeModalListele() {
    let liste = document.getElementById('isletmeModalListe');
    if (!liste) return;
    liste.innerHTML = '';
    let favId = localStorage.getItem('favoriIsletmeId');

    isletmeler.forEach(i => {
        let aktifMi = (i.id === aktifIsletmeId);
        let favMi = (i.id === favId);
        let ozet = isletmeOzetHesapla(i.id);

        let row = document.createElement('div');
        row.className = 'ws-item' + (aktifMi ? ' ws-aktif' : '');

        let main = document.createElement('button');
        main.type = 'button';
        main.className = 'ws-item-main';
        main.setAttribute('aria-current',String(aktifMi));
        main.setAttribute('aria-label',i.ad+(aktifMi?' seçili':' çiftliğine geç'));
        main.innerHTML = `
            <div class="ws-item-title">
                <span>${escapeHTML(i.ad)}</span>
                ${aktifMi ? '<span class="ws-badge-aktif">Aktif</span>' : ''}
                <span class="ws-badge-tur">${isletmeTurEtiket(i.tur)}</span>
            </div>
            <div class="ws-item-sub">${escapeHTML(ozet)}</div>
        `;
        main.insertAdjacentHTML('beforeend',aktifMi?'<span class="ws-check" aria-hidden="true">✓</span>':'<span class="ws-go">Seç ›</span>');
        main.addEventListener('click', () => isletmeDegistir(i.id));

        let actions = document.createElement('div');
        actions.className = 'ws-item-actions';

        let favBtn = document.createElement('button');
        favBtn.type = 'button';
        favBtn.className = 'ws-icon-btn' + (favMi ? ' ws-fav-aktif' : '');
        favBtn.title = favMi ? 'Varsayılan Favori İşletme' : 'Favori (Açılış) İşletmesi Yap';
        favBtn.textContent = favMi?'★ Favori':'☆ Favori';
        favBtn.addEventListener('click', (e) => { e.stopPropagation(); favoriIsletmeKaydet(i.id); });
        actions.appendChild(favBtn);

        let editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'ws-icon-btn';
        editBtn.title = 'Adını ve Türünü Düzenle';
        editBtn.textContent = 'Düzenle';
        editBtn.addEventListener('click', (e) => { e.stopPropagation(); isletmeDuzenleHazirla(i.id); });
        actions.appendChild(editBtn);

        if (isletmeler.length > 1) {
            let delBtn = document.createElement('button');
            delBtn.type = 'button';
            delBtn.className = 'ws-icon-btn ws-sil';
            delBtn.title = 'İşletmeyi Sil';
            delBtn.textContent = 'Sil';
            delBtn.addEventListener('click', (e) => { e.stopPropagation(); isletmeSil(i.id); });
            actions.appendChild(delBtn);
        }

        row.appendChild(main);
        row.appendChild(actions);
        liste.appendChild(row);
    });
}

function isletmeDegistir(id) {
    if (id === aktifIsletmeId) { isletmeModalKapat(); return; }
    localStorage.setItem('aktifIsletmeId', id);
    sessionStorage.removeItem('bulutVerisiYuklendi');
    if (mevcutKullanici && mevcutKullanici.uid !== "test_kullanici_123" && navigator.onLine) {
        promiseTimeout(database.ref('users/' + mevcutKullanici.uid + '/_sonIsletme').set(id), 1500)
            .catch(() => {})
            .finally(() => location.reload());
    } else {
        location.reload();
    }
}

function isletmeFormKaydet() {
    let duzenleId = document.getElementById('isletmeForm_duzenleId').value;
    let ad = document.getElementById('isletmeForm_ad').value.trim();
    let tur = document.getElementById('isletmeForm_tur').value;
    if (!ad) { alert("Lütfen işletme adını giriniz."); return; }

    if (duzenleId) {
        let hedef = isletmeler.find(i => i.id === duzenleId);
        if (hedef) {
            hedef.ad = ad.slice(0, 80);
            hedef.tur = ['karma', 'besi', 'damizlik'].includes(tur) ? tur : 'karma';
            if (hedef.id === aktifIsletmeId) aktifIsletme = hedef;
            localStorage.setItem('isletmeListesi', JSON.stringify(isletmeler));
            isletmeDropdownDoldur();
            isletmeModalListele();
            isletmeFormSifirla();
            bulutaYedekleZamanla();
        }
    } else {
        let yeniId = Date.now().toString();
        isletmeler.push({ id: yeniId, ad: ad.slice(0, 80), tur: ['karma', 'besi', 'damizlik'].includes(tur) ? tur : 'karma' });
        localStorage.setItem('isletmeListesi', JSON.stringify(isletmeler));
        localStorage.setItem('aktifIsletmeId', yeniId);
        promiseTimeout(verileriBulutaYedekle(), 1800)
            .catch(() => {})
            .finally(() => location.reload());
    }
}

function isletmeSil(hedefId) {
    let silId = hedefId || aktifIsletmeId;
    if (isletmeler.length <= 1) { alert("Tek kalan ana işletmeyi silemezsiniz!"); return; }
    let hedef = isletmeler.find(i => i.id === silId);
    if (!hedef) return;
    if (!confirm(`"${hedef.ad}" işletmesini silmek istediğinize emin misiniz? Bütün verileri kalıcı olarak silinecek!`)) return;

    let silinecekPrefix = 'isletme_' + silId + '_';
    Object.keys(localStorage).forEach(key => { if (key.startsWith(silinecekPrefix)) localStorage.removeItem(key); });
    isletmeler = isletmeler.filter(i => i.id !== silId);
    localStorage.setItem('isletmeListesi', JSON.stringify(isletmeler));
    if (localStorage.getItem('favoriIsletmeId') === silId) {
        localStorage.removeItem('favoriIsletmeId');
    }

    if (silId === aktifIsletmeId) {
        localStorage.setItem('aktifIsletmeId', isletmeler[0].id);
        promiseTimeout(verileriBulutaYedekle(), 1800)
            .catch(() => {})
            .finally(() => location.reload());
    } else {
        isletmeModalListele();
        bulutaYedekleZamanla();
    }
}

function favoriIsletmeKaydet(hedefId) {
    let favId = hedefId || aktifIsletmeId;
    localStorage.setItem('favoriIsletmeId', favId);
    isletmeModalListele();
    bulutaYedekleZamanla();
}

function yedekAl() {
    let yedekVerisi = {};
    Object.keys(localStorage).forEach(key => {
        if (key.startsWith('isletme_') || key === 'isletmeListesi' || key === 'aktifIsletmeId' || key === 'favoriIsletmeId') {
            yedekVerisi[key] = localStorage.getItem(key);
        }
    });
    let a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(yedekVerisi, null, 2)], {type: 'application/json'}));
    a.download = 'yildiz_ciftlik_yedek_' + new Date().toLocaleDateString('tr-TR').replace(/\./g, '-') + '.json';
    a.click();
}

const JSON_DIZI_ANAHTAR_SONEKLERI = ['dinamikYemler', 'rasyonSablonlari', 'saglik', 'inekler', 'tohumlama', 'giderler', 'cariler', 'sutSatis', 'kesimler', 'zayiatlar', 'yemMaliyetGecmisi', 'gercekYemDefteri', 'patokHareketleri', 'v21Milk', 'v21Repro', 'v21Health', 'v21Finance', 'v21Rations', 'v21FeedLedger'];

function yedekVerisiniDogrula(veri, esnekMod = false) {
    if (!veri || typeof veri !== 'object' || Array.isArray(veri)) {
        return { gecerli: false, hata: 'Yedek dosyası geçerli bir JSON nesnesi değil.' };
    }
    const anahtarlar = Object.keys(veri);
    if (anahtarlar.length === 0 || anahtarlar.length > 2000) {
        return { gecerli: false, hata: 'Yedek dosyası boş veya desteklenmeyen boyutta.' };
    }

    const temizVeri = {};
    for (const key of anahtarlar) {
        if (!key.startsWith('isletme_') && !['isletmeListesi','aktifIsletmeId','favoriIsletmeId'].includes(key)) continue;
        if (!/^[a-zA-Z0-9_\-]+$/.test(key)) {
            if (esnekMod) continue;
            return { gecerli: false, hata: 'Geçersiz anahtar adı tespit edildi.' };
        }
        const val = veri[key];
        if (typeof val !== 'string' || val.length > 500000) {
            if (esnekMod) continue;
            return { gecerli: false, hata: 'Bozuk veya aşırı büyük veri alanı: ' + key };
        }

        if(/_patokSayisi$/.test(key) && (!/^[1-9]\d*$/.test(val)|| Number(val)>1000))return {gecerli:false,hata:'Geçersiz patok sayısı.'};
        if(/_p\d+_sayi$/.test(key)&&(!Number.isSafeInteger(Number(val))||Number(val)<0))return {gecerli:false,hata:'Hayvan sayısı geçersiz.'};
        // JSON dizi olması gereken alanları doğrula
        const diziMi = key === 'isletmeListesi' ||
            JSON_DIZI_ANAHTAR_SONEKLERI.some(s => key.endsWith('_' + s)) ||
            /_(tartim|kupeler|fcrKapali|fcrHareket)_p\d+$/.test(key);

        if (diziMi) {
            let parsed;
            try { parsed = JSON.parse(val); } catch (e) {
                if (esnekMod) continue;
                return { gecerli: false, hata: 'Bozuk JSON verisi: ' + key };
            }
            if (!Array.isArray(parsed)) {
                if (esnekMod) continue;
                return { gecerli: false, hata: 'Beklenen liste formatı bozuk: ' + key };
            }
            if(/_fcr(Kapali|Hareket)_p\d+$/.test(key)){
                if(parsed.some(x=>!v20TarihGecerli(x)))return {gecerli:false,hata:'Geçersiz günlük kayıt.'};
            }else if(parsed.some(r=>!r || typeof r!=='object' || Array.isArray(r)))return {gecerli:false,hata:'Eksik liste kaydı.'};
            if (key === 'isletmeListesi') {
                const gecerliIsletmeler = parsed.filter(i => i && typeof i.id === 'string' && /^[a-zA-Z0-9_\-]+$/.test(i.id) && typeof i.ad === 'string' && i.ad.trim().length > 0);
                if (gecerliIsletmeler.length === 0) {
                    if (esnekMod) continue;
                    return { gecerli: false, hata: 'İşletme listesi geçersiz.' };
                }
                temizVeri[key] = JSON.stringify(gecerliIsletmeler.map(i => ({ id: i.id, ad: i.ad.trim().slice(0, 80), tur: ['karma', 'besi', 'damizlik'].includes(i.tur) ? i.tur : 'karma' })));
                continue;
            }
            if (key.endsWith('_dinamikYemler')) {
                const temizYemler = parsed
                    .filter(y => y && typeof y.id === 'string' && /^[a-zA-Z0-9_\-]+$/.test(y.id) && typeof y.ad === 'string')
                    .map(y => ({
                        id: y.id,
                        ad: y.ad.trim().slice(0, 60),
                        tip: ['kesif', 'kaba', 'katki'].includes(y.tip) ? y.tip : 'kesif',
                        fiyat: Number.isFinite(Number(y.fiyat)) ? Number(y.fiyat) : 0,
                        hp: Number.isFinite(Number(y.hp)) ? Number(y.hp) : 0,
                        me: Number.isFinite(Number(y.me)) ? Number(y.me) : 0,
                        km: Number.isFinite(Number(y.km)) ? Number(y.km) : 88,
                        ...(stokSayi(y.torbaKg) > 0 ? {torbaKg: Number(y.torbaKg)} : {}),
                        sabit: Boolean(y.sabit)
                    }));
                temizVeri[key] = JSON.stringify(temizYemler);
                continue;
            }
        }
        if(/_stok_(?!birim_|fiyatBirim_)[A-Za-z0-9_-]+$/.test(key) && val!=='' && stokSayi(val)===null)return {gecerli:false,hata:'Geçersiz stok miktarı.'};
        temizVeri[key] = val;
    }

    if (Object.keys(temizVeri).length === 0) {
        return { gecerli: false, hata: 'Yedek dosyasında geçerli çiftlik verisi bulunamadı.' };
    }
    return { gecerli: true, temizVeri };
}

function kurtarmaSec(veri){
    if(!veri || typeof veri!=='object' || Array.isArray(veri))return veri;
    const kayitlar=Object.values(veri).filter(r=>r && Number.isFinite(r.at) && (r.yerel||r.bulut)).sort((a,b)=>b.at-a.at);
    if(!kayitlar.length)return veri;
    const secilen=kayitlar.length===1?1:Number(prompt('Kurtarma kaydının sıra numarasını girin.\n'+kayitlar.slice(0,15).map((r,i)=>(i+1)+'. '+new Date(r.at).toLocaleString('tr-TR')).join('\n'),'1'));
    if(!Number.isInteger(secilen)||secilen<1||secilen>kayitlar.length)return null;
    const r=kayitlar[secilen-1];
    const tip=prompt(new Date(r.at).toLocaleString('tr-TR')+'\n1 · Telefonda kalan kayıtlar\n2 · Buluttaki kayıtlar\nYüklenecek kopyanın numarasını girin.');
    if(tip===null)return null;
    const secim=tip==='1'?r.yerel:tip==='2'?r.bulut:null;
    if(!secim){alert('Geçerli bir kopya seçilmedi.');return null;}
    return secim;
}
function yedekYukle(event) {
    let dosya = event.target.files[0];
    if (!dosya) return;
    if (dosya.size > 5 * 1024 * 1024) {
        alert("Hata: Yedek dosyası 5 MB'dan büyük olamaz.");
        event.target.value = '';
        return;
    }
    const uid=mevcutKullanici?.uid;
    let reader = new FileReader();
    reader.onload = async function(e) {
        try {
            const veri=kurtarmaSec(JSON.parse(e.target.result));
            if(!veri || !uid || uid!==mevcutKullanici?.uid)return;
            let sonuc = yedekVerisiniDogrula(veri, false);
            if (!sonuc.gecerli) {
                alert("Yedek reddedildi: " + sonuc.hata);
                return;
            }
            if(!confirm('Yedekten '+Object.keys(sonuc.temizVeri).length+' alan yüklenecek. Aynı alanlardaki mevcut kayıtların üzerine yazılacak. Devam edilsin mi?'))return;
            const eski=v13Local(), aktif=localStorage.getItem('aktifIsletmeId');
            await offlineSnapshot(uid+':beforeRestore',eski,localStorage.getItem(v13BaseKey(uid)));
            if(uid!==mevcutKullanici?.uid || !v13Equal(eski,v13Local()))return alert('Kayıtlar değişti. Yükleme durduruldu.');
            try{
                for(const [k,v] of Object.entries(sonuc.temizVeri))localStorage.setItem(k,v);
            }catch(e){
                v131Apply(eski);
                if(aktif===null)localStorage.removeItem('aktifIsletmeId');else localStorage.setItem('aktifIsletmeId',aktif);
                return alert('Yedek sığmadı. Önceki veriler korundu.');
            }
            const yeni=v13Local();
            try{await promiseTimeout(verileriBulutaYedekle(),10000);}catch(e){console.warn('Yerel yedek eşitleme bekliyor.');}
            if(uid!==mevcutKullanici?.uid)return;
            const base=guvenliJsonParse(localStorage.getItem(v13BaseKey(uid)),{});
            alert(v13Equal(base,yeni)?'Yedek yüklendi ve eşitlendi.':'Yedek telefona yüklendi. Bulut eşitleme durumunu kontrol edin.');
            location.reload();
        } catch(err) {
            alert("Hata: Dosya okunamadı veya geçerli bir JSON yedeği değil!");
        }
    };
    reader.readAsText(dosya);
    event.target.value = '';
}

function modulDegistir(modulId, btnElement) {
    document.querySelectorAll('.modul-icerik').forEach(el => el.classList.remove('aktif-modul-icerik'));
    document.querySelectorAll('.modul-btn').forEach(el => el.classList.remove('aktif-modul'));
    document.getElementById(modulId).classList.add('aktif-modul-icerik');
    btnElement.classList.add('aktif-modul');
    localStorage.setItem('sonKullanilanModul', modulId);

    if (modulId === 'damizlikModulu' && uygulamaYuklendiMi) v21Refresh();
    if (modulId === 'kesimModulu') { kesimListele(); zayiatListele(); patokHareketRaporu(); }
}

function sekmeDegistir(sekmeId, btnElement) {
    document.querySelectorAll('#besiModulu .sekme-icerik').forEach(el => el.classList.remove('aktif-sekme'));
    document.querySelectorAll('#besiModulu .sekme-btn').forEach(el => el.classList.remove('aktif'));
    document.getElementById(sekmeId).classList.add('aktif-sekme');
    btnElement.classList.add('aktif');
    if (sekmeId === 'stokSekmesi') {stokGoster(); v132FeedRender();}
    if (sekmeId === 'grafikSekmesi') grafikleriCiz();
    if (sekmeId === 'giderGecmisSekmesi') v20GecmisAc();
}

function sekmeDegistirDamizlik(sekmeId, btnElement) {
    document.querySelectorAll('#damizlikModulu .sekme-icerik').forEach(el => el.classList.remove('aktif-sekme'));
    document.querySelectorAll('#damizlikModulu .sekme-btn').forEach(el => el.classList.remove('aktif'));
    document.getElementById(sekmeId).classList.add('aktif-sekme');
    btnElement.classList.add('aktif');
    if(sekmeId==='v21Milk') milkLoad();
    if(sekmeId==='sutSatisSekmesi')salePreview();
    if(sekmeId==='inekKayitSekmesi') {v21Dashboard();v21Profiles();}
    if(sekmeId==='damizlikRasyonSekmesi')feedTotals();
    window.scrollTo?.(0,0);
}

function planTarihi(p){
    const card=v21El('patok_'+p);
    patokMiniSekmeDegistir(p,'finans',card.querySelectorAll('.patok-mini-btn')[1]);
    v21El('p'+p+'_alisTarihi').focus();
}
function patokMiniSekmeDegistir(pId, tabAdi, btnEl) {
    let card = document.getElementById('patok_' + pId);
    if (!card) return;
    card.querySelectorAll('.patok-tab-panel').forEach(el => el.classList.remove('aktif'));
    card.querySelectorAll('.patok-mini-btn').forEach(el => el.classList.remove('aktif'));
    let panel = document.getElementById('p' + pId + '_tab_' + tabAdi);
    if (panel) panel.classList.add('aktif');
    if (btnEl) btnEl.classList.add('aktif');
    if (tabAdi === 'tartim') tartimListele(pId);
    if (tabAdi === 'kupe') kupeListele(pId);
}

document.addEventListener('focusin',e=>{
    if(/^p\d+_sayi$/.test(e.target.id||''))e.target.dataset.onceki=e.target.value;
});
document.addEventListener('input', function(e) {
    if (!uygulamaYuklendiMi) return;
    if (e.target.closest && e.target.closest('#auth-ekrani')) return;
    if (e.target.tagName.toLowerCase() === 'input' || e.target.tagName.toLowerCase() === 'select') {
        let id = e.target.id || '';
        const alan = /^p(\d+)_(aylikArtis|kg|sayi|hedef|alisKg|alisFiyati|birikmisYem|karkasRandiman|fire|hb_.+)$/.exec(id);
        if (alan || id==='guncelEtFiyati' || /^p\d+_alisTarihi$/.test(id)) {
            if(id.endsWith('_alisTarihi')){
                if(e.target.value>v21Today()){e.target.setCustomValidity('Alış tarihi gelecekte olamaz.');e.target.reportValidity();return;}
                e.target.setCustomValidity('');
                hesapla();return;
            }
            const n=Number(e.target.value);
            if (e.target.validity?.badInput || !Number.isFinite(n) || n<0 || (alan?.[2]==='sayi'&&!Number.isSafeInteger(n)) ||
                (alan?.[2]==='fire'&&n>=100) || (alan?.[2]==='karkasRandiman' && e.target.value!=='' && (n<=0 || n>100))) {
                e.target.setCustomValidity('Geçerli bir değer girin. Hayvan sayısı tam sayı olmalı. Randıman 0 ile 100 arasında, fire 100’den küçük olmalı.');
                e.target.reportValidity();
                return;
            }
            e.target.setCustomValidity('');
            if (alan?.[2]==='aylikArtis') document.getElementById('p'+alan[1]+'_artis').value='';
            if (alan?.[2]==='kg') localStorage.removeItem(APP_PREFIX+id+'_tam');
        }
        if (id === 'mobilPatok' || id.startsWith('v132') || id.startsWith('auth-') || id.startsWith('v20') || id.startsWith('v21') || id.startsWith('gider')) return;
        if (!ATLANACAK_ALANLAR.includes(id) && !id.startsWith('kesimModal') && !id.startsWith('hareketModal') && !id.startsWith('yemModal') && !id.startsWith('tartim_') && !id.startsWith('yemFiyat_') && !id.startsWith('stok_') && !id.startsWith('kupe_') && !id.startsWith('sablon_') && !id.startsWith('isletmeForm_')) {
            hesapla();
            damizlikRasyonHesapla();
        }
    }
});

document.addEventListener('change', function(e) {
    if (!uygulamaYuklendiMi) return;
    if (e.target.closest && e.target.closest('#auth-ekrani')) return;
    if(e.target.validity?.customError){
        const k=e.target.id.replace('_hb_', '_pt_');
        e.target.value=localStorage.getItem(APP_PREFIX+k)??'';
        e.target.setCustomValidity('');
        hesapla();
        return;
    }
    const sayi=/^p(\d+)_sayi$/.exec(e.target.id||'');
    if(sayi && e.target.dataset.onceki!==undefined){
        const p=Number(sayi[1]), once=Number(e.target.dataset.onceki), son=Number(e.target.value);
        if(son<guvenliJsonParse(localStorage.getItem(APP_PREFIX+'kupeler_p'+p),[]).length){
            e.target.value=once;
            hesapla();
            return alert('Kayıtlı küpe sayısının altına inemezsiniz. Giriş / çıkış bölümünü kullanın.');
        }
        if(once!==son && once>0){
            v14Movement(p);
            bulutaYedekleZamanla();
            alert(yemUyarisi(p,once,son)+'\nSayıyı elle değiştirmek hareket kaydı oluşturmaz.');
        }
        e.target.dataset.onceki=e.target.value;
    }
    if (e.target.tagName.toLowerCase() === 'input' && e.target.type === 'checkbox') {
        let id = e.target.id || '';
        if (!id.startsWith('kesimModal') && !id.startsWith('hareketModal')) {
            hesapla();
        }
    }
});

window.onload = function() {
    // Test girişi butonunu sadece yerel geliştirme ortamında (TrebEdit / localhost) göster
    let testBtn = document.getElementById('btn-test-giris');
    if (testBtn && gelistirmeOrtamiMi()) {
        testBtn.style.display = 'block';
    }

    setTimeout(function() {
        let yukleniyor = document.getElementById('yukleniyor-ekrani');
        if (yukleniyor) yukleniyor.style.display = 'none';
        let authEkrani = document.getElementById('auth-ekrani');
        let anaUygulama = document.getElementById('ana-uygulama');
        if (authEkrani && anaUygulama && authEkrani.style.display === 'none' && anaUygulama.style.display === 'none') {
            authEkrani.style.display = 'flex';
        }
    }, 1500);

    if (mevcutKullanici && sessionStorage.getItem('bulutVerisiYuklendi') && !uygulamaYuklendiMi) {
        uygulamaBaslat();
        uygulamaYuklendiMi = true;
    }
};

function uygulamaBaslat() {
    localStorage.setItem("isletmeListesi",JSON.stringify(isletmeler));
    isletmeDropdownDoldur();
    yemListesiniYukle();
    sablonlariYukle();
    yemFiyatAlaniniCiz();

    let sonModul = localStorage.getItem('sonKullanilanModul') || 'besiModulu';
    if (sonModul === 'apkModulu' || (sonModul==='besiModulu' && aktifIsletme.tur==='damizlik') || (sonModul==='damizlikModulu' && aktifIsletme.tur==='besi')) sonModul = aktifIsletme.tur === 'damizlik' ? 'damizlikModulu' : 'besiModulu';
    let modulBtn = document.getElementById('btn-' + sonModul);
    if (modulBtn) modulDegistir(sonModul, modulBtn);

    let etVal = localStorage.getItem(APP_PREFIX + 'guncelEtFiyati');
    if (etVal !== null && document.getElementById('guncelEtFiyati')) document.getElementById('guncelEtFiyati').value = etVal;

    let genelGiderEl = document.getElementById('genelGiderDahilEt');
    if (genelGiderEl) genelGiderEl.checked = (localStorage.getItem(APP_PREFIX + 'genelGiderDahilEt') === 'true');

    DAMIZLIK_KAYIT_ALANLARI.forEach(id => {
        let val = localStorage.getItem(APP_PREFIX + id);
        if (val !== null && document.getElementById(id)) document.getElementById(id).value = val;
    });

    let kayitliPatokSayisi = localStorage.getItem(APP_PREFIX + 'patokSayisi');
    let adet = kayitliPatokSayisi ? parseInt(kayitliPatokSayisi) : 1;
    for (let i = 1; i <= adet; i++) { patokEkle(false); }

    // Patok temel alanlarını ve hayvan başı yemlerini yükle
    for (let i = 1; i <= patokSayisi; i++) {
        PATOK_TEMEL_ALANLARI.forEach(alan => {
            let el = document.getElementById('p' + i + '_' + alan);
            if (!el) return;
            let val = localStorage.getItem(APP_PREFIX + 'p' + i + '_' + alan);
            if (val !== null) {
                if (el.type === 'checkbox') el.checked = (val === 'true');
                else el.value = val;
            }
        });
        yemListesi.forEach(y => {
            let el = document.getElementById('p' + i + '_hb_' + y.id);
            if (!el) return;
            el.value = patokYemKayitliToplam(i, y.id);
        });
    }

    stokGirdiAlaniniCiz();

    let bugunFormat = v20YerelTarih(new Date());
    ['saglikTarih', 'giderTarih', 'sutSatisTarih', 'kesimModal_tarih', 'hareketModal_tarih', 'cariVade'].forEach(id => {
        if (document.getElementById(id)) document.getElementById(id).value = bugunFormat;
    });

    let hareketSayiEl = document.getElementById('hareketModal_sayi');
    if (hareketSayiEl) hareketSayiEl.addEventListener('input', hareketKayipGuncelle);

    gunlukOtomatikGuncelle();
    hesapla();
    damizlikRasyonHesapla();
    stokGoster();
    saglikPatokGuncelle();
    saglikListele();
    inekListele();
    tohumlamaInekDoldur();
    tohumlamaListele();
    giderListele();
    cariListele();
    sutSatisListele();
    kesimListele();
    zayiatListele();
    gorevMerkeziniGuncelle();
    v21Refresh();
}

function tumAlanlarıKaydet() {
    if (!uygulamaYuklendiMi) return;
    if(patokSayisi>0)localStorage.setItem(APP_PREFIX+'patokSayisi',patokSayisi);
    let etEl = document.getElementById('guncelEtFiyati');
    if (etEl && !etEl.validity?.customError) localStorage.setItem(APP_PREFIX + 'guncelEtFiyati', etEl.value);

    let genelGiderEl = document.getElementById('genelGiderDahilEt');
    if (genelGiderEl) localStorage.setItem(APP_PREFIX + 'genelGiderDahilEt', genelGiderEl.checked);

    DAMIZLIK_KAYIT_ALANLARI.forEach(id => {
        let el = document.getElementById(id);
        if (el) localStorage.setItem(APP_PREFIX + id, el.value);
    });

    for (let i = 1; i <= patokSayisi; i++) {
        PATOK_TEMEL_ALANLARI.forEach(alan => {
            let el = document.getElementById('p' + i + '_' + alan);
            if (el && !el.validity?.customError) {
                if (el.type === 'checkbox') localStorage.setItem(APP_PREFIX + 'p' + i + '_' + alan, el.checked);
                else localStorage.setItem(APP_PREFIX + 'p' + i + '_' + alan, el.value);
            }
        });
        yemListesi.forEach(y => {
            let el = document.getElementById('p' + i + '_hb_' + y.id);
            if (el && !el.validity?.customError && (el.value !== '' || patokHayvanSayisi(i) > 0 || localStorage.getItem(APP_PREFIX + 'p' + i + '_pt_' + y.id) !== null)) localStorage.setItem(APP_PREFIX + 'p' + i + '_pt_' + y.id, el.value);
        });
    }
    bulutaYedekleZamanla();
}

// ─── GÜNLÜK OTOMATİK STOK DÜŞÜMÜ + KÜMÜLATİF GERÇEK YEM GİDERİ + KİLO ───────
// Bir plan ayı 30 gün. Eski sürümde yalnızca günlük değer girilmiş olabilir.
function planArtisi(i) {
    const ay=document.getElementById('p'+i+'_aylikArtis'), gun=document.getElementById('p'+i+'_artis');
    if(ay.value==='' && gun.value!=='') ay.value=Number((Math.max(0,Number(gun.value))*30).toFixed(6));
    const kg=Math.max(0,Number(ay.value)||0)/30;
    gun.value=ay.value===''?'':Number(kg.toFixed(6));
    const o=document.getElementById('p'+i+'_gunluk');
    if(o)o.textContent=ay.value===''?'30 gün üzerinden':kg.toLocaleString('tr-TR',{maximumFractionDigits:3})+' kg/gün';
    return kg;
}
function tahminiYem(i,kg,maliyet,tarih=v20YerelTarih(new Date())){
    const alis=document.getElementById('p'+i+'_alisTarihi').value;
    const ilk=Number(document.getElementById('p'+i+'_alisKg').value);
    const gun=v20TarihGecerli(alis)?Math.max(0,v20GunNo(tarih)-v20GunNo(alis)):0;
    return gun*maliyet*(ilk>0 && kg>=ilk?(ilk+kg)/(2*kg):1);
}
function yemBakiyesi(i){
    const el=document.getElementById('p'+i+'_birikmisYem');
    if(el.value!=='')return Math.max(0, Number(el.value)||0);
    const m=yemListesi.reduce((v,y)=>v+patokYemHayvanBasi(i,y.id)*y.fiyat,0);
    return tahminiYem(i,Number(document.getElementById('p'+i+'_kg').value),m);
}
function gunlukOtomatikGuncelle() {
    let bugun = new Date();
    bugun.setHours(0, 0, 0, 0);
    let bugunTarih = bugun.getTime();
    let sonTarih = localStorage.getItem(APP_PREFIX + 'sonGunlukIslemTarih') || localStorage.getItem(APP_PREFIX + 'stokTarih');

    if (sonTarih) {
        sonTarih = parseInt(sonTarih);
        if (bugunTarih > sonTarih) {
            const sonGun=v20YerelTarih(new Date(sonTarih));
            const gunFarki=v20GunNo(v20YerelTarih(bugun))-v20GunNo(sonGun);
            if(!Number.isSafeInteger(gunFarki)||gunFarki<=0)return;

            const gercekMod=localStorage.getItem(APP_PREFIX+'gercekYemModu')==='1';
            const maliyetGecmisi=guvenliJsonParse(localStorage.getItem(APP_PREFIX+'yemMaliyetGecmisi'),[]);
            // 1) Dinamik stoklardan düş
            yemListesi.forEach(y => {
                let gunlukTuketim = parseFloat(localStorage.getItem(APP_PREFIX + 'tuketim_' + y.id)) || 0;
                let mevcutStok = parseFloat(localStorage.getItem(APP_PREFIX + 'stok_' + y.id)) || 0;
                if (aktifIsletme?.tur!=='damizlik' && !gercekMod && mevcutStok > 0 && gunlukTuketim > 0) {
                    let yeniStok = Math.max(0, mevcutStok - (gunlukTuketim * gunFarki));
                    localStorage.setItem(APP_PREFIX + 'stok_' + y.id, String(stokYuvarla(yeniStok)));
                    stokGorunumGuncelle(y);
                }
            });

            // 2) Aktif patokların kilosunu ve TAHMİNİ KÜMÜLATİF YEM MALİYETİNİ güncelle
            for (let i = 1; i <= patokSayisi; i++) {
                let aktifEl = document.getElementById('p' + i + '_aktif');
                if (aktifIsletme?.tur==='damizlik' || (aktifEl && !aktifEl.checked) || !patokHayvanSayisi(i)) continue;

                let kgEl = document.getElementById('p' + i + '_kg');
                let mevcutKg = parseFloat(kgEl ? kgEl.value : 0) || 0;
                const artis=planArtisi(i);
                if(mevcutKg>0 && artis>0){
                    const key=APP_PREFIX+'p'+i+'_kg';
                    const eski=Number(localStorage.getItem(key+'_tam'));
                    const temel=eski>0 && Number(eski.toFixed(2))===mevcutKg?eski:mevcutKg;
                    const yeni=temel+artis*gunFarki;
                    kgEl.value=Number(yeni.toFixed(2));
                    localStorage.setItem(key+'_tam',String(yeni));
                    localStorage.setItem(key,kgEl.value);
                }

                // O günün gerçek hayvan başı günlük yem maliyetini kümülatif ekle
                let gunlukHbMaliyet = 0;
                const yemDetay=[];
                yemListesi.forEach(y => {
                    let hbKg = patokYemHayvanBasi(i, y.id);
                    gunlukHbMaliyet += (hbKg * y.fiyat);
                    if(hbKg>0) yemDetay.push({id:y.id,ad:y.ad,kgBas:hbKg,fiyat:y.fiyat,km:y.km});
                });
                let birikmisEl = document.getElementById('p' + i + '_birikmisYem');
                if (!gercekMod && birikmisEl && gunlukHbMaliyet > 0) {
                    maliyetGecmisi.push({baslangic:sonTarih,bitis:bugunTarih,gun:gunFarki,patok:i,adet:Number(document.getElementById('p'+i+'_sayi').value)||0,gunlukHbMaliyet,yemler:yemDetay,tahmini:true});
                    const mevcutBirikmis = birikmisEl.value==='' ? tahminiYem(i,mevcutKg,gunlukHbMaliyet,sonGun) : Number(birikmisEl.value);
                    let yeniBirikmis = mevcutBirikmis + (gunlukHbMaliyet * gunFarki);
                    birikmisEl.value = Number(yeniBirikmis.toFixed(8));
                    localStorage.setItem(APP_PREFIX + 'p' + i + '_birikmisYem', birikmisEl.value);
                }
            }
            localStorage.setItem(APP_PREFIX+'yemMaliyetGecmisi',JSON.stringify(maliyetGecmisi));
        }
    }
    if (!(sonTarih>bugunTarih)) localStorage.setItem(APP_PREFIX + 'sonGunlukIslemTarih', bugunTarih);
}

// ─── PATOK EKLE / SİL / YEM GİRDİLERİNİ ÇİZ ─────────────────────────────────
function patokYemKayitliToplam(p, id) {
    const key = APP_PREFIX + 'p' + p;
    const total = localStorage.getItem(key + '_pt_' + id);
    if (total !== null) return total;
    const hb = localStorage.getItem(key + '_hb_' + id);
    const n = Math.max(0, Number(localStorage.getItem(key + '_sayi')) || 0);
    if (hb !== null && hb !== '' && n > 0) return String(Number((Math.max(0, Number(hb) || 0) * n).toFixed(6)));
    return localStorage.getItem(key + '_' + id) ?? '';
}
function patokYemToplam(p, id) {
    return Math.max(0, Number(document.getElementById('p' + p + '_hb_' + id)?.value) || 0);
}
function patokHayvanSayisi(p) {
    return Math.max(0, Number(document.getElementById('p' + p + '_sayi')?.value) || 0);
}
function patokYemHayvanBasi(p, id) {
    const n = patokHayvanSayisi(p);
    return n > 0 ? patokYemToplam(p, id) / n : 0;
}

// Yalnızca samanı hariç tut; yonca, silaj ve diğer yemler dahildir.
function yemSamanMi(y) {
    const ad = String(y.ad || '').toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');
    return y.id === 'saman' || /\bsaman(?:i|lar|lari)?\b/.test(ad);
}
function samanHaricHbMetin(kg, adet) {
    return adet > 0 && Number.isFinite(adet) && Number.isFinite(kg)
        ? (kg / adet).toLocaleString('tr-TR', {minimumFractionDigits:2, maximumFractionDigits:2}) + ' kg/baş/gün'
        : '— (hayvan yok)';
}

function patokYemGirdiHTML(pId) {
    const first = ['arpa','yem','saman'];
    const rank = y => first.includes(y.id) ? first.indexOf(y.id) : first.length;
    const feeds = window.matchMedia?.('(max-width: 760px)').matches ? [...yemListesi].sort((a,b)=>rank(a)-rank(b)) : yemListesi;
    const main=[],extra=[];
    feeds.forEach(y => {
        let kayitliVal = patokYemKayitliToplam(pId, y.id);
        const block=`<div data-feed="${escapeHTML(y.id)}"><label class="kucuk-label" for="p${pId}_hb_${escapeHTML(y.id)}">${escapeHTML(y.ad)}<span class="wide"> (kg/patok)</span></label><input min="0" type="number" id="p${pId}_hb_${escapeHTML(y.id)}" inputmode="decimal" step="0.05" value="${escapeHTML(kayitliVal)}" placeholder="0"></div>`;
        (first.includes(y.id)||Number(kayitliVal)>0?main:extra).push(block);
    });
    return main.join('')+(extra.length?`<details class="extra-feeds"><summary>Diğer yemler (${extra.length})</summary><div class="grid-5">${extra.join('')}</div></details>`:'');
}

function tumPatokYemGirdileriniYenile() {
    for (let i = 1; i <= patokSayisi; i++) {
        let alan = document.getElementById('p' + i + '_yemGrid');
        if (alan) alan.innerHTML = patokYemGirdiHTML(i);
    }
}

function patokEkle(kaydet = true) {
    patokSayisi++;
    let pId = patokSayisi;
    let bugunFormat = v20YerelTarih(new Date());

    let rContainer = document.getElementById('patoklar');
    let yPatok = document.createElement('div');
    yPatok.className = 'patok-card';
    yPatok.id = 'patok_' + pId;
    yPatok.innerHTML = `
        <h3>
            <span>Patok ${pId}</span>
            <button class="phone movement" type="button" onclick="patokHareketAc(${pId})">Giriş / çıkış</button>
            <label class="aktif-rozet">
                <input type="checkbox" id="p${pId}_aktif" checked>
                Aktif
            </label>
        </h3>

        <div id="uyari_ust_p${pId}"></div>

        <div class="patok-mini-tabs">
            <button type="button" class="patok-mini-btn aktif" data-patok-tab="rasyon" onclick="patokMiniSekmeDegistir(${pId}, 'rasyon', this)">Rasyon</button>
            <button type="button" class="patok-mini-btn" onclick="patokMiniSekmeDegistir(${pId}, 'finans', this)">Finans</button>
            <button type="button" class="patok-mini-btn" data-patok-tab="tartim" onclick="patokMiniSekmeDegistir(${pId}, 'tartim', this)">Tartım</button>
            <button type="button" class="patok-mini-btn" onclick="patokMiniSekmeDegistir(${pId}, 'kupe', this)">Küpeler</button>
        </div>

        <!-- MİNİ SEKME 1: PATOK TOPLAM RASYONU -->
        <div id="p${pId}_tab_rasyon" class="patok-tab-panel aktif">
            <section class="day-card" id="plan_${pId}" aria-label="Günlük plan"></section>
            <div class="dortlu-grup animals">
                <div class="form-group"><label for="p${pId}_sayi">Hayvan sayısı</label><input type="number" min="0" step="1" id="p${pId}_sayi" inputmode="numeric" placeholder="Örn: 30"></div>
                <div class="form-group"><label for="p${pId}_kg">Canlı ağırlık (kg)</label><input type="number" min="0" step="any" inputmode="decimal" id="p${pId}_kg" placeholder="Örn: 360"></div>
                <div class="form-group"><label for="p${pId}_hedef">Kesim hedefi (kg)</label><input type="number" min="0" step="any" inputmode="decimal" id="p${pId}_hedef" placeholder="Örn: 600"></div>
                <div class="form-group"><label for="p${pId}_aylikArtis">Aylık artış (kg)</label><input type="number" id="p${pId}_aylikArtis" inputmode="decimal" min="0" step="any" placeholder="Örn. 42"><small id="p${pId}_gunluk"></small><input type="hidden" id="p${pId}_artis"></div>
            </div>
            <details class="templates"><summary>Rasyon şablonları</summary><div class="sablon-bar">
                <select id="sablon_sec_${pId}"></select>
                <button type="button" class="btn-soft-blue" onclick="sablonUygula(${pId})">Şablon Uygula</button>
                <button type="button" class="btn-soft-green" onclick="sablonKaydet(${pId})">Şablon Kaydet</button>
                <button type="button" class="btn-soft-red" onclick="sablonSil(${pId})" title="Seçili Şablonu Sil">×</button>
            </div></details>
            <div class="yem-patok-baslik"><b>Günlük yem</b><span>kg / patok</span></div>
            <div id="p${pId}_yemGrid" class="grid-5">
                ${patokYemGirdiHTML(pId)}
            </div>
            <div class="feed-summary">
                <span>Toplam yem</span><strong id="p${pId}_toplam">0 kg</strong>
                <span>Saman hariç</span><strong id="p${pId}_samanHaricGosterge">—</strong>
            </div>
            <div id="sonuc_p${pId}" class="patok-ic-sonuc" style="display:none;"></div>
        </div>

        <!-- MİNİ SEKME 2: FİNANS & KÜMÜLATİF MALİYET -->
        <div id="p${pId}_tab_finans" class="patok-tab-panel">
            <div class="uclu-grup">
                <div class="form-group"><label>Alış Fiyatı (TL/baş)</label><input type="number" id="p${pId}_alisFiyati" placeholder="Örn: 65000"></div>
                <div class="form-group"><label>İlk Alış Kg</label><input type="number" id="p${pId}_alisKg" placeholder="Örn: 350"></div>
                <div class="form-group"><label>Sürüye Alış Tarihi</label><input type="date" id="p${pId}_alisTarihi"></div>
            </div>
            <div class="uclu-grup">
                <div class="form-group"><label>Karkas Randımanı (%)</label><input type="number" id="p${pId}_karkasRandiman" value="55"></div>
                <div class="form-group"><label>Fire Oranı (%)</label><input type="number" id="p${pId}_fire" value="2"></div>

            </div>
            <div class="form-group" style="background:var(--surface-soft); padding:10px; border-radius:8px; border:1px solid var(--border); margin-top:6px;">
                <label style="display:flex; justify-content:space-between; align-items:center;">
                    <span>Birikmiş yem (₺/baş)</span>
                    <button type="button" class="btn-kucuk-mor" onclick="gecmisYemTahminiDoldur(${pId})">Geçmişi Hesapla</button>
                </label>
                <input type="number" id="p${pId}_birikmisYem" step="1" placeholder="Her gün otomatik artar (isterseniz elle düzeltin)">
                <div style="font-size:10.5px; color:var(--text-muted); margin-top:4px;">Boşsa alış tarihinden itibaren tahmin edilir. Sıfır girerseniz geçmiş gider eklenmez.</div>
            </div>
            <div id="finans_sonuc_p${pId}" class="patok-ic-sonuc" style="display:none;"></div>
        </div>

        <!-- MİNİ SEKME 3: KANTAR TARTIM & FCR -->
        <div id="p${pId}_tab_tartim" class="patok-tab-panel">
            <div class="ikili-grup">
                <div class="form-group"><label>Tartım Tarihi</label><input type="date" id="tartim_tarih_${pId}" value="${bugunFormat}"></div>
                <div class="form-group"><label>Kantar Ortalaması (kg)</label><input type="number" id="tartim_kg_${pId}" step="0.5" placeholder="Örn: 415"></div>
            </div>
            <button type="button" class="btn-blue" onclick="tartimKaydet(${pId})" style="padding:9px; font-size:12.5px;">Tartım Kaydet & Kiloyu Güncelle</button>
            <div id="tartim_ozet_p${pId}" style="margin-top:10px;"></div>
            <div id="tartim_liste_p${pId}" style="margin-top:10px; overflow-x:auto;"></div>
        </div>

        <!-- MİNİ SEKME 4: KÜPE BAZLI BİREYSEL HAYVAN KARTI -->
        <div id="p${pId}_tab_kupe" class="patok-tab-panel">
            <details class="dispatch"><summary onclick="dispatchRender(${pId})">Sevkiyat kontrolü</summary>
                <div id="dispatch_${pId}"></div>
                <button type="button" class="btn-primary" onclick="dispatchSheet(${pId})">Sevkiyat Excel’i</button>
            </details>
            <div class="dortlu-grup">
                <div class="form-group"><label>Küpe No</label><input type="text" id="kupe_no_${pId}" placeholder="Örn: TR42001234"></div>
                <div class="form-group"><label>Alış Kg</label><input type="number" id="kupe_alisKg_${pId}" step="0.5" placeholder="Örn: 350"></div>
                <div class="form-group"><label>Son Tartım Kg</label><input type="number" id="kupe_sonKg_${pId}" step="0.5" placeholder="Örn: 410"></div>
                <div class="form-group"><label>Durum</label>
                    <select id="kupe_durum_${pId}">
                        <option value="Normal">Normal</option>
                        <option value="Takip/Hasta">Takip / Hasta</option>
                        <option value="Geri Kalan">Geri Kalan</option>
                    </select>
                </div>
            </div>
            <div class="unit-fields">
              <label>Alış tarihi<input type="date" id="tagDate_${pId}"></label>
              <label>Alış tutarı (₺)<input type="number" min="0" step="any" id="tagPrice_${pId}"></label>
              <label>Birikmiş yem (₺)<input type="number" min="0" step="any" id="tagFeed_${pId}" placeholder="Patok payı"></label>
              <label>Diğer gider (₺)<input type="number" min="0" step="any" id="tagExtra_${pId}" placeholder="Patok payı"></label>
            </div><p class="unit-help">Boş maliyet alanlarında patok ortalaması kullanılır. Bu değerler yalnız küpe kartına aittir, genel gidere tekrar eklenmez.</p>
            <div class="form-group"><label>Hastalık / Bakım Notu</label><input type="text" id="kupe_not_${pId}" placeholder="Örn: 12.11 solunum tedavisi gördü"></div>
            <div style="display:flex; gap:8px; margin-top:6px;">
                <button type="button" class="btn-primary" onclick="kupeKaydet(${pId})" style="flex:1; padding:9px; font-size:12.5px;">Küpe Ekle / Güncelle</button>
                <button type="button" class="btn-csv" onclick="kupeleriCsvIndir(${pId})">Excel indir</button>
            </div>
            <button id="cancelTag_${pId}" type="button" hidden class="revert" onclick="clearTag(${pId})">Düzenlemeden vazgeç</button><div id="kupe_ozet_p${pId}" style="margin-top:10px;"></div>
            <div id="kupe_liste_p${pId}" style="margin-top:10px; overflow-x:auto;"></div>
        </div>

        <details class="daily-details actions"><summary>Kesim, paylaşım ve diğer işlemler</summary><div class="patok-aksiyonlar">
            <button type="button" onclick="patokuKesimeGonder(${pId})" class="btn-soft-amber">Kesime Gönder</button>
            <button type="button" onclick="patokHareketAc(${pId})" class="btn-soft-blue">Giriş / çıkış</button>
            <button type="button" onclick="patokWhatsAppPaylas(${pId})" class="btn-soft-green">WhatsApp</button>
            <button type="button" onclick="patokPdfYazdir(${pId})" class="btn-soft-purple">PDF / Yazdır</button>
            <button type="button" onclick="patokSil(${pId})" class="btn-soft-red">Patoku sil</button>
        </div></details>
    `;
    rContainer.appendChild(yPatok);

    if (kaydet) {
        window.selectNewPen?.(pId);
        localStorage.setItem(APP_PREFIX + 'patokSayisi', patokSayisi);
        bulutaYedekleZamanla();
    }
    saglikPatokGuncelle();
    grafikPatokDropdownDoldur();
    sablonDropdownGuncelle(pId);
}

function gecmisYemTahminiDoldur(pId) {
    let alisTarihi = document.getElementById('p' + pId + '_alisTarihi').value;
    if (!alisTarihi) { alert("Önce sürüye alış tarihini giriniz."); return; }
    const el=document.getElementById('p'+pId+'_birikmisYem');
    if (el.value!=='' && !confirm('Biriken yem maliyetinin yerine bugünkü fiyatlarla hesaplanan tahmin yazılsın mı?')) return;
    const gunluk=yemListesi.reduce((v,y)=>v+patokYemHayvanBasi(pId,y.id)*y.fiyat,0);
    el.value=tahminiYem(pId,Number(document.getElementById('p'+pId+'_kg').value),gunluk).toFixed(2);
    hesapla();
}

function patokSil(silId) {
    if (Number(document.getElementById("p"+silId+"_sayi")?.value)>0 || aktifArinmaKontrol(silId).length) return alert("Hayvan veya aktif arınma kaydı bulunan patok silinemez.");
    if (patokSayisi <= 1) {
        alert("Sistemde en az 1 patok kalmalıdır!");
        return;
    }
    if(silId!==patokSayisi)return alert('Geçmiş kayıtların numaralarını korumak için yalnızca sondaki boş patok silinebilir. Bu patoku pasif yapabilirsiniz.');
    const bagli=['tartim_p','kupeler_p','fcrKapali_p','fcrHareket_p'].some(k=>guvenliJsonParse(localStorage.getItem(APP_PREFIX+k+silId),[]).length)
        || ['saglik','kesimler','zayiatlar','giderler','gercekYemDefteri','yemMaliyetGecmisi','patokHareketleri'].some(k=>
          guvenliJsonParse(localStorage.getItem(APP_PREFIX+k),[]).some(r=>Number(r.patok)===silId || r.paylar?.[silId]>0));
    if(bagli)return alert('Geçmiş kayıtları bulunan patok silinemez. Aktif işaretini kaldırabilirsiniz.');
    if(!confirm('Patok '+silId+' ve bu patoktaki yem planı silinsin mi?'))return;
    tumAlanlarıKaydet();
    clearTimeout(bulutZamanlayici);
    for(const k of Object.keys(localStorage))if(k.startsWith(APP_PREFIX+'p'+silId+'_'))localStorage.removeItem(k);
    for(const k of ['tartim_p','kupeler_p','fcrKapali_p','fcrHareket_p'])localStorage.removeItem(APP_PREFIX+k+silId);
    patokSayisi--;
    localStorage.setItem(APP_PREFIX + 'patokSayisi', patokSayisi);

    // Buluta yazılmasını bekleyip (maks. 2 sn) sayfayı yenile
    promiseTimeout(verileriBulutaYedekle(), 2000)
        .catch(() => {})
        .finally(() => {
            alert("Patok " + silId + " silindi.");
            location.reload();
        });
}

// ─── İLAÇ ARINMA SÜRESİ KONTROLÜ ────────────────────────────────────────────
function aktifArinmaKontrol(pId,tarih=v21Today()) {
    let kayitlar = JSON.parse(localStorage.getItem(APP_PREFIX + 'saglik')) || [];
    const uyarilar=[];
    for(const k of kayitlar){
        if(String(k.patok)!==String(pId) || !(Number(k.arinma)>0) || k.tarih>tarih)continue;
        const bitis=v20GunNo(k.tarih)+Math.ceil(Number(k.arinma));
        const kalan=bitis-v20GunNo(tarih);
        if(kalan>0)uyarilar.push({ilac:k.ilac,kalan,bitis:v20GunStr(bitis).split('-').reverse().join('.')});
    }
    return uyarilar;
}

// ─── KANTAR TARTIM & FCR ────────────────────────────────────────────────────
function tartimKaydet(pId) {
    let tarih = document.getElementById('tartim_tarih_' + pId).value;
    let kg = parseFloat(document.getElementById('tartim_kg_' + pId).value);
    if (!v20TarihGecerli(tarih)||tarih>v21Today()||!Number.isFinite(kg)||kg<=0) { alert("Lütfen geçerli bir tarih ve tartım kilosu giriniz."); return; }

    const entry=v21Val('p'+pId+'_alisTarihi');
    if(entry && tarih<entry)return alert('Tartım, patok alış tarihinden önce olamaz.');
    let kayitlar = JSON.parse(localStorage.getItem(APP_PREFIX + 'tartim_p' + pId)) || [];
    if(kayitlar.some(r=>r.tarih===tarih))return alert('Bu gün için tartım var. Önce mevcut kaydı kontrol edin.');
    const mevcut=Number(document.getElementById('p'+pId+'_kg').value);
    kayitlar.push({ id: Date.now(), tarih, kg, onceki:mevcut });
    kayitlar.sort((a, b) => new Date(a.tarih) - new Date(b.tarih));
    localStorage.setItem(APP_PREFIX + 'tartim_p' + pId, JSON.stringify(kayitlar));

    // En son tartım kilosunu patok canlı kilosuna işle
    let son = kayitlar[kayitlar.length - 1];
    if(son.tarih===tarih)tartimdanGuncelle(pId,son);
    document.getElementById('tartim_kg_' + pId).value = '';

    hesapla();
    tartimListele(pId);
    bulutaYedekleZamanla();
}

function tartimdanGuncelle(p,son){
    if(guvenliJsonParse(localStorage.getItem(APP_PREFIX+'fcrHareket_p'+p),[]).some(t=>t>son.tarih)){
        alert('Tartım sonrasında sürü değişti. Mevcut kilo korundu.');
        return;
    }
    const aktif=document.getElementById('p'+p+'_aktif').checked;
    const gecen=v20GunNo(v21Today())-v20GunNo(son.tarih);
    const kg=Number(son.kg)+(aktif && patokHayvanSayisi(p)?gecen*planArtisi(p):0);
    localStorage.setItem(APP_PREFIX+'p'+p+'_kg_tam',String(kg));
    document.getElementById('p'+p+'_kg').value=Number(kg.toFixed(2));
}
function tartimSil(pId, id) {
    if (!confirm("Bu tartım kaydını silmek istediğinize emin misiniz?")) return;
    let kayitlar = JSON.parse(localStorage.getItem(APP_PREFIX + 'tartim_p' + pId)) || [];
    const son=kayitlar.at(-1);
    kayitlar = kayitlar.filter(t => t.id !== id);
    if(son?.id===id){
        if(kayitlar.length)tartimdanGuncelle(pId,kayitlar.at(-1));
        else alert('Başka tartım yok. Güncel kilo korundu, gerekirse elle düzeltin.');
        hesapla();
    }
    localStorage.setItem(APP_PREFIX + 'tartim_p' + pId, JSON.stringify(kayitlar));
    tartimListele(pId);
    bulutaYedekleZamanla();
}

function tartimListele(pId) {
    let kayitlar = JSON.parse(localStorage.getItem(APP_PREFIX + 'tartim_p' + pId)) || [];
    let ozetDiv = document.getElementById('tartim_ozet_p' + pId);
    let listeDiv = document.getElementById('tartim_liste_p' + pId);
    if (!ozetDiv || !listeDiv) return;

    if (kayitlar.length === 0) {
        ozetDiv.innerHTML = '<div style="font-size:12px; color:var(--text-muted);">Henüz kantar tartımı girilmemiş. İlk tartımı girdiğinizde gerçekleşen günlük artış (GCAA) ve yemden yararlanma (FCR) hesaplanır.</div>';
        listeDiv.innerHTML = '';
        return;
    }

    kayitlar.sort((a, b) => new Date(a.tarih) - new Date(b.tarih));

    // Gerçekleşen GCAA hesapla (son iki tartım veya alış kilosu ile son tartım)
    let gercekGCAA = 0;
    let aciklama = "";
    if (kayitlar.length >= 2) {
        let onceki = kayitlar[kayitlar.length - 2];
        let son = kayitlar[kayitlar.length - 1];
        let gun = Math.max(1, Math.round((new Date(son.tarih) - new Date(onceki.tarih)) / (1000 * 60 * 60 * 24)));
        gercekGCAA = (son.kg - onceki.kg) / gun;
        aciklama = `Son iki tartım arası (${gun} gün)`;
    } else {
        let alisTarihi = document.getElementById('p' + pId + '_alisTarihi').value;
        let alisKg = parseFloat(document.getElementById('p' + pId + '_alisKg').value) || 0;
        let son = kayitlar[0];
        if (alisTarihi && alisKg > 0 && alisTarihi<son.tarih) {
            let gun = Math.max(1, Math.round((new Date(son.tarih) - new Date(alisTarihi)) / (1000 * 60 * 60 * 24)));
            gercekGCAA = (son.kg - alisKg) / gun;
            aciklama = `Alıştan tartıma (${gun} gün)`;
        }
    }

    const rows=guvenliJsonParse(localStorage.getItem(APP_PREFIX+'gercekYemDefteri'),[]);
    const closed=guvenliJsonParse(localStorage.getItem(APP_PREFIX+'fcrKapali_p'+pId),[]);
    const changes=guvenliJsonParse(localStorage.getItem(APP_PREFIX+'fcrHareket_p'+pId),[]);
    const count=Number(document.getElementById('p'+pId+'_sayi')?.value);
    const ilkGun=kayitlar.at(-2)?.tarih||document.getElementById('p'+pId+'_alisTarihi').value;
    const uygun=!!count && !changes.some(t=>t>=ilkGun) && !(v21Val('p'+pId+'_alisTarihi')>ilkGun);
    if(!uygun)aciklama='';
    const fcrKM=uygun&&kayitlar.length>=2 ? BesiCore.fcr(rows,kayitlar.at(-2),kayitlar.at(-1),pId,count,changes,closed):null;
    let fcrYorum = "";
    if (fcrKM > 0) {
        if (fcrKM <= 6.5) fcrYorum = '<span style="color:var(--brand); font-weight:700;">Mükemmel</span>';
        else if (fcrKM <= 8.0) fcrYorum = '<span style="color:var(--blue); font-weight:700;">İyi / Normal</span>';
        else fcrYorum = '<span style="color:var(--red); font-weight:700;">Yüksek (Verim Düşük)</span>';
    }

    ozetDiv.innerHTML = `
        ${weighInsight(pId,aciklama,gercekGCAA,uygun)}
        <div class="metric-grid-3">
            <div class="metric-box">
                <div class="metric-box-label">Gerçekleşen Artış</div>
                <div class="metric-box-val" style="color:var(--brand);">${aciklama ? gercekGCAA.toFixed(2) + ' kg/gün' : '—'}</div>
            </div>
            <div class="metric-box">
                <div class="metric-box-label">Kayıt bazlı FCR (KM)</div>
                <div class="metric-box-val" style="color:var(--purple);">${fcrKM > 0 ? fcrKM.toFixed(2) : '—'}</div>
            </div>
            <div class="metric-box">
                <div class="metric-box-label">Verim Durumu</div>
                <div class="metric-box-val" style="font-size:13px;">${fcrYorum || 'Eksik dönem kaydı'}</div>
            </div>
        </div>
        ${aciklama && fcrKM>0 ? `<div style="font-size:11px; color:var(--text-muted); margin-bottom:6px;">${aciklama} · 1 kg canlı ağırlık artışı için <strong>${fcrKM > 0 ? fcrKM.toFixed(2) : '—'} kg</strong> kuru madde tüketimi kaydedildi.</div>` : ''}
    `;

    let tablo = document.createElement('table');
    tablo.className = 'saglik-tablo';
    tablo.innerHTML = `<tr><th>Tarih</th><th>Ort. Kg</th><th>Fark</th><th>İşlem</th></tr>`;
    kayitlar.forEach((t, idx) => {
        let farkStr = '—';
        if (idx > 0) {
            let d = t.kg - kayitlar[idx - 1].kg;
            farkStr = `<span style="color:${d >= 0 ? 'var(--brand)' : 'var(--red)'}; font-weight:700;">${d >= 0 ? '+' : ''}${d.toFixed(1)} kg</span>`;
        }
        let tr = document.createElement('tr');
        tr.innerHTML = `<td>${new Date(t.tarih).toLocaleDateString('tr-TR')}</td><td><strong>${t.kg} kg</strong></td><td>${farkStr}</td><td></td>`;
        let silBtn = document.createElement('button');
        silBtn.type = 'button'; silBtn.className = 'btn-kucuk-sil'; silBtn.textContent = 'Sil';
        silBtn.addEventListener('click', () => tartimSil(pId, t.id));
        tr.querySelector('td:last-child').appendChild(silBtn);
        tablo.appendChild(tr);
    });
    listeDiv.innerHTML = '';
    listeDiv.appendChild(tablo);
}

// ─── ANA HESAPLAMA MOTORU ───────────────────────────────────────────────────
let sonHesaplananPatoklar = {}; // Grafikler, WhatsApp ve PDF için önbellek

function hesapla() {
    let etFiyati = parseFloat(document.getElementById('guncelEtFiyati').value) || 0;
    let genelGiderDahil = document.getElementById('genelGiderDahilEt')?.checked || false;

    let toplamAktifHayvan = 0;
    let aktifPatokAdet = 0;
    for (let i = 1; i <= patokSayisi; i++) {
        let p_aktif = document.getElementById('p' + i + '_aktif')?.checked ?? true;
        if (p_aktif) {
            let pSayi = parseFloat(document.getElementById('p' + i + '_sayi').value) || 0;
            toplamAktifHayvan += pSayi;
            if (pSayi > 0) aktifPatokAdet++;
        }
    }

    let ciftlikGiderler = JSON.parse(localStorage.getItem(APP_PREFIX + 'giderler')) || [];
    const giderPaylari={};
    if(genelGiderDahil)for(const g of ciftlikGiderler){
        for(const [id,pay] of Object.entries(giderDagilimi(g))){
            giderPaylari[id]=(giderPaylari[id]||0)+Math.max(0,Number(g.tutar)||0)*pay;
        }
    }

    let genelGider = 0;
    let genelYemKgMap = {};
    let genelYemGiderMap = {};
    yemListesi.forEach(y => { genelYemKgMap[y.id] = 0; genelYemGiderMap[y.id] = 0; });

    sonHesaplananPatoklar = {};

    for (let i = 1; i <= patokSayisi; i++) {
        let p_aktif = document.getElementById('p' + i + '_aktif')?.checked ?? true;
        let patokDiv = document.getElementById('patok_' + i);
        if (patokDiv) patokDiv.style.opacity = p_aktif ? '1' : '0.58';

        let s      = parseFloat(document.getElementById('p' + i + '_sayi').value)   || 0;
        let ckg    = parseFloat(document.getElementById('p' + i + '_kg').value)     || 0;
        let hkg    = parseFloat(document.getElementById('p' + i + '_hedef').value)  || 0;
        const artis = planArtisi(i);

        let alisTarihi     = document.getElementById('p' + i + '_alisTarihi').value;
        let alisFiyati     = parseFloat(document.getElementById('p' + i + '_alisFiyati').value) || 0;
        let alisKg         = parseFloat(document.getElementById('p' + i + '_alisKg').value)     || 0;
        let karkasRandiman = parseFloat(document.getElementById('p' + i + '_karkasRandiman').value) || 55;
        let fireOrani      = parseFloat(document.getElementById('p' + i + '_fire').value)          || 0;
        let birikmisYemVal = document.getElementById('p' + i + '_birikmisYem').value;

        // Üst uyarılar (Arınma süresi + Rasyon geçiş kilosu)
        let ustUyariHTML = "";
        let arinmalar = aktifArinmaKontrol(i);
        arinmalar.forEach(a => {
            ustUyariHTML += `<div class="uyari-kirmizi" style="margin-top:0; margin-bottom:8px;">İlaç Arınma Kilidi: <strong>${escapeHTML(a.ilac)}</strong> için <strong>${a.kalan} gün</strong> kaldı (Bitiş: ${a.bitis}). Kesim önerilmez.</div>`;
        });
        if(p_aktif && s>0 && !yemListesi.some(y=>patokYemToplam(i,y.id)>0)){
            ustUyariHTML += '<div class="uyari-sari">Günlük yem planı boş. Tahmini tüketim ve yem maliyeti hesaplanamıyor.</div>';
        }
        let ustUyariDiv = document.getElementById('uyari_ust_p' + i);
        if (ustUyariDiv) ustUyariDiv.innerHTML = ustUyariHTML;

        // Hayvan başı yemlerden patok toplamını hesapla
        let hb_maliyet = 0;
        let kesifKilo_hb = 0, kabaKilo_hb = 0;
        let kesifHPToplam = 0, kesifMEToplam = 0;
        let kesifKM = 0, kabaKM = 0;
        let patokToplamDetay = [];
        let samanHaricPatokKg = 0;

        yemListesi.forEach(y => {
            let hbKg = patokYemHayvanBasi(i, y.id);
            let patokKg = s > 0 ? patokYemToplam(i, y.id) : 0;
            let hbTutar = hbKg * y.fiyat;
            let patokTutar = patokKg * y.fiyat;
            if (!yemSamanMi(y)) samanHaricPatokKg += patokKg;

            hb_maliyet += hbTutar;

            if (hbKg > 0) {
                patokToplamDetay.push(`${escapeHTML(y.ad)}: <strong>${patokKg.toFixed(2)} kg</strong> (${hbKg.toFixed(2)} kg/baş)`);
                let kmOran = (y.km || 88) / 100;
                if (y.tip === 'kaba') {
                    kabaKilo_hb += hbKg;
                    kabaKM += hbKg * kmOran;
                } else {
                    kesifKM += hbKg * kmOran;
                    if (y.tip === 'kesif') {
                        kesifKilo_hb += hbKg;
                        kesifHPToplam += hbKg * (y.hp || 0);
                        kesifMEToplam += hbKg * (y.me || 0);
                    }
                }
            }

            if (p_aktif) {
                genelYemKgMap[y.id] += patokKg;
                genelYemGiderMap[y.id] += patokTutar;
            }
        });

        const samanHaricGosterge = document.getElementById('p' + i + '_samanHaricGosterge');
        if (samanHaricGosterge) samanHaricGosterge.textContent = samanHaricHbMetin(samanHaricPatokKg, s);

        let pt_maliyet = hb_maliyet * Math.max(0, s);
        if (p_aktif) genelGider += pt_maliyet;

        let rasyonHP = kesifKilo_hb > 0 ? (kesifHPToplam / kesifKilo_hb) : 0;
        let rasyonME = kesifKilo_hb > 0 ? (kesifMEToplam / kesifKilo_hb) : 0;
        let toplamKM = kesifKM + kabaKM;

        const fmt=(v,nd=2)=>v.toLocaleString('tr-TR',{maximumFractionDigits:nd});
        const hedefGun=ckg>0 && hkg>0?(ckg>=hkg?0:artis>0?Math.ceil((hkg-ckg)/artis-1e-10):null):null;
        const hedefTarih=new Date();
        if(hedefGun)hedefTarih.setDate(hedefTarih.getDate()+hedefGun);
        const gecerliTarih=hedefGun!==null && Number.isFinite(hedefTarih.getTime());
        const baslik=!p_aktif?'Pasif':!s?'Hayvan yok':!gecerliTarih?'—':hedefGun===0?'Hedefte':hedefTarih.toLocaleDateString('tr-TR',{day:'numeric',month:'short',year:'numeric'});
        const alt=!p_aktif?'Plan beklemede':!s?'Sayı girin':!ckg||!hkg?'Kilo ve hedef girin':!gecerliTarih?'Aylık artış girin':hedefGun?hedefGun+' gün kaldı':'Hedefe ulaşıldı';
        const sure=alisTarihi && v20TarihGecerli(alisTarihi) ? v20GunNo(v21Today())-v20GunNo(alisTarihi):null;
        const tarihVar=sure!==null && sure>=0;
        const iceridekiGun=tarihVar?sure:0;
        const elde=s>0 && tarihVar?iceridekiGun+' gündür sende':!s?'Hayvan yok':'Alış tarihi ekle';
        const ozet=document.getElementById('plan_'+i);
        const miktar=yemListesi.reduce((v,y)=>v+patokYemToplam(i,y.id),0);
        const eksikFiyat=yemListesi.some(y=>patokYemToplam(i,y.id)>0 && !Number(y.fiyat));
        if(ozet)ozet.innerHTML=`<div><span>Günlük yem gideri</span><b>${s && miktar?fmt(pt_maliyet)+' ₺':'—'}</b><small>${eksikFiyat?'Sıfır fiyat var':s && miktar?fmt(hb_maliyet)+' ₺ / baş':'Yem planı bekleniyor'}</small></div><div><span>Tahmini kesim</span><b>${baslik}</b><small>${gecerliTarih && p_aktif && s?hkg+' kg hedef': 'Kesim planı'}</small></div>
           <footer><button type="button" onclick="planTarihi(${i})">${elde} <span aria-hidden="true">›</span></button><strong>${alt}</strong></footer>`;
        const toplam=document.getElementById('p'+i+'_toplam');
        if(toplam)toplam.textContent=fmt(miktar)+' kg'+(s>0?' · '+fmt(miktar/s)+' kg/baş':'');
        const extra=document.getElementById('p'+i+'_yemGrid')?.querySelector?.('.extra-feeds');
        if(extra?.querySelectorAll){
            const dolu=[...extra.querySelectorAll('input')].filter(el=>Number(el.value)>0);
            const summary=extra.querySelector('summary');
            if(summary)summary.textContent=dolu.length?'Diğer yemler · '+dolu.length+' çeşit kullanılıyor':'Diğer yemler ('+extra.querySelectorAll('input').length+')';
        }
        const patokSonucDiv=document.getElementById('sonuc_p'+i);
        if(patokSonucDiv) {
            const acik=patokSonucDiv.querySelector?.('details')?.open;
            patokSonucDiv.innerHTML=`<details class="daily-details" ${acik?'open':''}>
                <summary>Yem dağılımı ve kuru madde</summary>
                <div class="feed-breakdown">${patokToplamDetay.join('<br>')}</div>
                <p>Kesif yem karışımı · HP %${fmt(rasyonHP)} · ME ${fmt(rasyonME)} Mcal/kg</p>
                <p>Kuru madde · ${fmt(toplamKM)} kg/baş · Kaba yem payı %${toplamKM?fmt(kabaKM*100/toplamKM,1):'—'}</p>
                <small>Yem tanımlarındaki değerlere göre hesaplanır.</small>
            </details>`;
            patokSonucDiv.style.display=s>0 && miktar?'block':'none';
        }

        // FİNANS HESAPLARI
        let finansSonucDiv = document.getElementById('finans_sonuc_p' + i);
        if (finansSonucDiv) {
            if (s > 0 && ckg > 0) {
                const finansGunlukArtis = artis;
                let yagliKarkasKg = ckg * (karkasRandiman / 100);
                let fireKg        = yagliKarkasKg * (fireOrani / 100);
                let netEtKg       = yagliKarkasKg - fireKg;

                let brutDeger      = yagliKarkasKg * etFiyati;
                let fireKesintiTL  = fireKg * etFiyati;
                let netSatisDegeri = brutDeger - fireKesintiTL;

                let gunlukNetKarkasArtisi = finansGunlukArtis * (karkasRandiman / 100) * (1 - (fireOrani / 100));
                let birimKarkasMaliyet = (gunlukNetKarkasArtisi > 0) ? (hb_maliyet / gunlukNetKarkasArtisi) : 0;

                // Gerçek kümülatif yem gideri varsa onu kullan; boşsa büyüme ortalaması tahminini göster
                let gercekYemKullanildi = (birikmisYemVal !== '' && !isNaN(parseFloat(birikmisYemVal)));
                let toplamYedirilenYem = 0;
                if (gercekYemKullanildi) {
                    toplamYedirilenYem = parseFloat(birikmisYemVal) || 0;
                } else {
                    toplamYedirilenYem = tahminiYem(i,ckg,hb_maliyet);
                }

                let patokGenelPay = p_aktif && s>0 ? (giderPaylari[i]||0)/s : 0;
                let guncelMaliyet = alisFiyati + toplamYedirilenYem + patokGenelPay;

                finansSonucDiv.setAttribute('data-guncel-maliyet', guncelMaliyet.toFixed(2));

                let tahminiKarZarar = netSatisDegeri - guncelMaliyet;
                let karClass = tahminiKarZarar >= 0 ? "uyari-yesil" : "uyari-kirmizi";
                let basabasFiyat = (netEtKg > 0) ? (guncelMaliyet / netEtKg) : 0;

                let projeksiyonHTML = "";
                if (hkg > ckg && gecerliTarih && finansGunlukArtis > 0) {
                    let kalanGunHedef = hedefGun;
                    let kalanYemMaliyeti = kalanGunHedef * hb_maliyet;
                    let hedefTopMaliyet  = guncelMaliyet + kalanYemMaliyeti;
                    let hedefNetEtKg     = hkg * (karkasRandiman / 100) * (1 - (fireOrani / 100));
                    let hedefNetSatis    = hedefNetEtKg * etFiyati;
                    let hedefNetKar      = hedefNetSatis - hedefTopMaliyet;
                    let hedefBasabas     = (hedefNetEtKg > 0) ? (hedefTopMaliyet / hedefNetEtKg) : 0;
                    let hKarRenk         = hedefNetKar >= 0 ? "var(--brand)" : "var(--red)";

                    projeksiyonHTML = `
                        <div class="projeksiyon-kutu">
                            <strong>Hedef Kilo Projeksiyonu (${hkg} kg · Kalan ${kalanGunHedef} Gün)</strong><br>
                            • Kalan Yem Gideri: <strong>${paraFormat(kalanYemMaliyeti)} ₺</strong>/baş<br>
                            • Hedef Net Et: <strong>${hedefNetEtKg.toFixed(1)} kg</strong> · Hedef Başabaş: <strong>${hedefBasabas.toFixed(2)} TL/kg</strong><br>
                            • Hedef Kiloda Tahmini Net Kâr: <strong style="color:${hKarRenk}; font-size:14px;">${hedefNetKar >= 0 ? '+' : ''}${hedefNetKar.toFixed(2)} ₺</strong>/baş
                        </div>
                    `;
                }

                let beklenenKgVal = (alisKg > 0 && iceridekiGun > 0) ? (alisKg + (iceridekiGun * finansGunlukArtis)).toFixed(1) + ' kg' : '—';

                finansSonucDiv.innerHTML = `
                    <div class="metric-grid">
                        <div class="metric-box"><div class="metric-box-label">İçerideki Süre</div><div class="metric-box-val" style="color:var(--purple);">${tarihVar?iceridekiGun+' gün':'—'}</div></div>
                        <div class="metric-box"><div class="metric-box-label">Beklenen Canlı Kg</div><div class="metric-box-val" style="color:var(--blue);">${beklenenKgVal}</div></div>
                    </div>

                    <table class="analiz-tablo" style="margin-bottom:10px;">
                        <tr><th>Karkas Analizi</th><th style="text-align:right;">Miktar</th><th style="text-align:right;">Değer</th></tr>
                        <tr><td>Brüt Karkas (%${karkasRandiman})</td><td style="text-align:right; font-weight:600;">${yagliKarkasKg.toFixed(1)} kg</td><td style="text-align:right;">${brutDeger.toFixed(2)} ₺</td></tr>
                        <tr><td style="color:var(--red);">Fire (%${fireOrani})</td><td style="text-align:right; color:var(--red);">-${fireKg.toFixed(1)} kg</td><td style="text-align:right; color:var(--red);">-${fireKesintiTL.toFixed(2)} ₺</td></tr>
                        <tr style="background:var(--brand-soft);"><td style="font-weight:700; color:#065f46;">Net Satılabilir Et</td><td style="text-align:right; font-weight:700; color:#065f46;">${netEtKg.toFixed(1)} kg</td><td style="text-align:right; font-weight:700; color:#065f46;">${netSatisDegeri.toFixed(2)} ₺</td></tr>
                    </table>

                    <div class="tuketim-kutu">
                        <strong>Maliyet Özeti (Hayvan Başı)</strong><br>
                        1 kg Net Etin Yem Maliyeti: <strong style="color:var(--red);">${gunlukNetKarkasArtisi>0?birimKarkasMaliyet.toFixed(2)+' ₺':'—'}</strong><br>
                        Alış Maliyeti: ${alisFiyati.toFixed(2)} ₺<br>
                        Toplam Yem Gideri: <strong>${toplamYedirilenYem.toFixed(2)} ₺</strong> <span style="font-size:10.5px; color:#64748b;">(${gercekYemKullanildi ? 'Tahmini Kümülatif' : 'Tahmini'})</span><br>
                        ${patokGenelPay > 0 ? `Genel Gider Payı: <strong>${patokGenelPay.toFixed(2)} ₺</strong><br>` : ''}
                        <strong>Güncel Toplam Maliyet: <span style="color:var(--red);">${guncelMaliyet.toFixed(2)} ₺</span></strong>
                    </div>

                    <div class="${karClass}">
                        Bugün Kesilirse Net Kâr/Zarar: <strong>${tahminiKarZarar >= 0 ? '+' : ''}${tahminiKarZarar.toFixed(2)} ₺</strong> / baş
                    </div>

                    <div class="basabas-kutu">
                        <strong>Bugünkü Başabaş Kesim Fiyatı:</strong>
                        <span style="color:var(--amber); font-size:14.5px; font-weight:800;">${basabasFiyat.toFixed(2)} TL/kg</span>
                    </div>

                    ${projeksiyonHTML}
                `;
                finansSonucDiv.style.display = 'block';

                sonHesaplananPatoklar[i] = {
                    pId: i, aktif: p_aktif, sayi: s, kg: ckg, hedef: hkg,
                    hbMaliyet: hb_maliyet, ptMaliyet: pt_maliyet,
                    iceridekiGun, netEtKg, netSatisDegeri, guncelMaliyet, hedefGun, gunlukArtis:artis,
                    tahminiKarZarar, basabasFiyat, rasyonHP, rasyonME, toplamKM
                };
                if(eksikFiyat || !etFiyati || !alisFiyati || !miktar) finansSonucDiv.innerHTML='<div class="uyari-sari">Eksik fiyat veya yem planı var. Kâr ve maliyet değerleri eksik olabilir.</div>'+finansSonucDiv.innerHTML;
            } else {
                finansSonucDiv.style.display = 'none';
                finansSonucDiv.removeAttribute('data-guncel-maliyet');
            }
        }
    }

    // Üst KPI Özet Kartlarını Güncelle
    if (document.getElementById('kpiAktifHayvan')) document.getElementById('kpiAktifHayvan').innerText = toplamAktifHayvan + ' Baş';
    if (document.getElementById('kpiPatokSayisi')) document.getElementById('kpiPatokSayisi').innerText = aktifPatokAdet + ' aktif patok';
    if (document.getElementById('kpiGunlukYem'))   document.getElementById('kpiGunlukYem').innerText   = paraFormat(genelGider) + ' ₺';
    if (document.getElementById('kpiHbYem'))       document.getElementById('kpiHbYem').innerText       = (toplamAktifHayvan > 0 ? (genelGider / toplamAktifHayvan).toFixed(1).replace('.',',') : '0') + ' ₺ / baş';
    if (document.getElementById('kpiAylikYem'))    document.getElementById('kpiAylikYem').innerText    = paraFormat(genelGider * 30) + ' ₺';

    // Aktif patokların ağırlıklı genel ortalaması (saman hariç).
    const genelSamanHaricKg = yemListesi.reduce((sum, y) => sum + (yemSamanMi(y) ? 0 : (genelYemKgMap[y.id] || 0)), 0);
    const genelSamanHaricGosterge = document.getElementById('kpiHbSamanHaric');
    if (genelSamanHaricGosterge) genelSamanHaricGosterge.textContent = 'Saman hariç: ' + samanHaricHbMetin(genelSamanHaricKg, toplamAktifHayvan);

    // Dinamik tüketimleri kaydet
    let tuketimSatirlari = "";
    let giderSatirlari = "";
    yemListesi.forEach(y => {
        let topKg = genelYemKgMap[y.id] || 0;
        let topTL = genelYemGiderMap[y.id] || 0;
        localStorage.setItem(APP_PREFIX + 'tuketim_' + y.id, topKg);
        if (topKg > 0) {
            tuketimSatirlari += `<div class="tuketim-satir"><span>${escapeHTML(y.ad)}</span> <span><strong>${topKg.toFixed(1)} kg</strong>/Gün · <strong>${(topKg * 30).toFixed(0)} kg</strong>/Ay</span></div>`;
            giderSatirlari += `<div class="kalem-maliyet"><span>${escapeHTML(y.ad)}</span> <span>${topTL.toFixed(2)} ₺/Gün · ${paraFormat(topTL * 30)} ₺/Ay</span></div>`;
        }
    });

    let genelAlan = document.getElementById('genelSonucAlani');
    if (genelGider > 0) {
        genelAlan.innerHTML = `
            <div class="genel-toplam">
                Genel Ahır Rasyon Gideri<br>
                <span style="color:var(--red); font-size:16px;">Günlük: ${genelGider.toFixed(2)} ₺</span>
                <span style="color:var(--text-muted); margin:0 6px;">·</span>
                <span style="color:var(--text); font-size:15px;">Aylık: ${paraFormat(genelGider * 30)} ₺</span>
            </div>
            <div class="tuketim-ozet">
                <div style="font-weight:700; font-size:12px; text-transform:uppercase; color:var(--text-muted); margin-bottom:6px;">Günlük / Aylık Toplam Tüketim</div>
                ${tuketimSatirlari}
            </div>
            <div>${giderSatirlari}</div>
        `;
        genelAlan.style.display = 'block';
    } else {
        genelAlan.style.display = 'none';
    }

    tumAlanlarıKaydet();
    stokGoster();
    gorevMerkeziniGuncelle();
    if (document.getElementById('grafikSekmesi')?.classList?.contains('aktif-sekme')) grafikleriCiz();
    if (document.getElementById('giderGecmisSekmesi')?.classList?.contains('aktif-sekme')) v20GecmisGoster();
}

// ─── DİNAMİK STOK TAKİBİ ────────────────────────────────────────────────────
function eskiStoklariAktar() {
    if (localStorage.getItem(APP_PREFIX + 'eskiStokAktarildi') === '1') return;

    let arpaBirim = localStorage.getItem(APP_PREFIX + 'stokArpaBirim') || 'kg';
    let arpaTorbaKg = parseFloat(localStorage.getItem(APP_PREFIX + 'arpaTorbaKg')) || 43;

    let eskiArpa   = parseFloat(localStorage.getItem(APP_PREFIX + 'stokArpa'))   || 0;
    let eskiMisir  = parseFloat(localStorage.getItem(APP_PREFIX + 'stokMisir'))  || 0;
    let eskiYem    = parseFloat(localStorage.getItem(APP_PREFIX + 'stokYem'))    || 0;
    let eskiSoya   = parseFloat(localStorage.getItem(APP_PREFIX + 'stokSoya'))   || 0;
    let eskiBugday = parseFloat(localStorage.getItem(APP_PREFIX + 'stokBugday')) || 0;
    let eskiKatki  = parseFloat(localStorage.getItem(APP_PREFIX + 'stokKatki'))  || 0;
    let eskiSaman  = parseFloat(localStorage.getItem(APP_PREFIX + 'stokSaman'))  || 0;

    let eslesme = {
        arpa:   (arpaBirim === 'torba') ? (eskiArpa * arpaTorbaKg) : eskiArpa,
        misir:  eskiMisir * 40, // Eski sürümde 40 kg torba olarak tutuluyordu
        yem:    eskiYem * 50,   // Eski sürümde 50 kg torba olarak tutuluyordu
        soya:   eskiSoya,
        bugday: eskiBugday,
        katki:  eskiKatki,
        saman:  eskiSaman
    };

    Object.keys(eslesme).forEach(yemId => {
        let yeniKey = APP_PREFIX + 'stok_' + yemId;
        if (localStorage.getItem(yeniKey) === null && eslesme[yemId] > 0) {
            localStorage.setItem(yeniKey, Number(eslesme[yemId].toFixed(1)).toString());
        }
    });

    localStorage.setItem(APP_PREFIX + 'eskiStokAktarildi', '1');
}

// V17: kilogram is the canonical stock unit. Display preferences never rewrite stock.
function stokSayi(v) {
    if (v === null || String(v).trim() === '') return null;
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? n : null;
}
function stokYuvarla(n) { return Number(n.toFixed(6)); }
function stokFormat(n) { return n.toLocaleString('tr-TR', {maximumFractionDigits: 3}); }
function stokTorbaVarsayilan(y) {
    if (y.id === 'arpa') return stokSayi(localStorage.getItem(APP_PREFIX + 'arpaTorbaKg')) || 43;
    if (y.id === 'misir') return 40;
    return stokSayi(y.torbaKg) || 50;
}
function stokAyar(y) {
    const id = y.id;
    const kg = stokSayi(localStorage.getItem(APP_PREFIX + 'stok_torbaKg_' + id)) || stokTorbaVarsayilan(y);
    const defaultBirim = ['arpa','misir','yem'].includes(id) || (y.tip === 'kesif' && /arpa|flake|fabrika|besi|yem/i.test(y.ad)) ? 'torba' : 'kg';
    const birim = localStorage.getItem(APP_PREFIX + 'stok_birim_' + id) || defaultBirim;
    const fiyatBirim = localStorage.getItem(APP_PREFIX + 'stok_fiyatBirim_' + id) || 'kg';
    return {kg, birim: birim === 'torba' ? 'torba' : 'kg', fiyatBirim: fiyatBirim === 'torba' ? 'torba' : 'kg'};
}
function stokKg(y) { return stokSayi(localStorage.getItem(APP_PREFIX + 'stok_' + y.id)) || 0; }
function stokKgCevir(miktar, birim, torbaKg) {
    const n = stokSayi(miktar), b = stokSayi(torbaKg);
    if (n === null || (birim === 'torba' && !b)) return null;
    const kg = birim === 'torba' ? n * b : n;
    return Number.isFinite(kg) ? stokYuvarla(kg) : null;
}
function stokTorbaMetni(kg, torbaKg) {
    const tam = Math.floor(kg / torbaKg);
    let kalan = stokYuvarla(kg - tam * torbaKg);
    if (kalan >= torbaKg) return stokFormat(tam + 1) + ' torba';
    return stokFormat(tam) + ' tam torba' + (kalan > 0 ? ' + ' + stokFormat(kalan) + ' kg' : '');
}
// Stok tahmini, gerçekleşen stok hareketlerinden bağımsızdır.
function stockNeed(y,days=14){
    const mode=typeof aktifIsletme==='undefined'?'besi':aktifIsletme?.tur||'karma';
    const beef=mode==='damizlik'?0:stokSayi(localStorage.getItem(APP_PREFIX+'tuketim_'+y.id))||0;
    let dairy=0;
    if(mode!=='besi'){
        const groups=new Set(v21Active().map(c=>c.durum));
        for(const r of v21Read('v21Rations'))if(groups.delete(r.group))dairy+=stokSayi(r.items?.[y.id])||0;
    }
    const daily=stokYuvarla(beef+dairy),onHand=stokKg(y),cfg=stokAyar(y);
    const shortage=Math.max(0,stokYuvarla(daily*days-onHand));
    const bags=cfg.birim==='torba'?Math.ceil(shortage/cfg.kg-1e-10):null;
    const kg=bags===null?shortage:stokYuvarla(bags*cfg.kg);
    return {beef,dairy,daily,onHand,days:daily>0?Math.floor(onHand/daily+1e-9):null,shortage,bags,kg,cost:kg&&!(y.fiyat>0)?null:kg*(Number(y.fiyat)||0)};
}
let orderDays=14;
function stockHorizon(days){
    if([7,14,30].includes(days)){orderDays=days;renderSupply()}
}
function renderSupply(){
    const lines=yemListesi.map(y=>({name:y.ad,...stockNeed(y,orderDays)})).filter(r=>r.daily>0).sort((a,b)=>a.days-b.days);
    const cost=lines.reduce((s,r)=>s+(r.cost||0),0), missing=lines.some(r=>r.cost===null);
    const count=lines.filter(r=>r.kg>0).length;
    const rows=lines.map(r=>`<article><header><strong>${escapeHTML(r.name)}</strong><b class="${r.days<=7?'low':''}">${r.days} tam gün</b></header>
        <small>Stok ${stokFormat(r.onHand)} kg · Günlük ${stokFormat(r.daily)} kg</small>
        <small>Besi ${stokFormat(r.beef)} kg · Damızlık ${stokFormat(r.dairy)} kg</small>
        <div class="cover-meter"><i style="width:${Math.min(100,100*r.onHand/(orderDays*r.daily))}%"></i></div>
        ${r.kg?`<div class="to-buy"><span>${r.bags===null?stokFormat(r.kg)+' kg':r.bags+' torba · '+stokFormat(r.kg)+' kg'}</span><b>${r.cost===null?'Fiyat eksik':v21Fmt(r.cost)+' ₺'}</b></div>`:'<small>Bu süre için yeterli</small>'}</article>`).join('');
    for(const id of ['besi','dam']){
        const panel=v21El('order-'+id);if(!panel)continue;
        const cover=v21El('cover-'+id);
        cover.textContent=!lines.length?'Plan yok':lines[0].days===0?'Bugün eksik':'En az '+lines[0].days+' gün';
        cover.classList.toggle('low',!!lines.length&&lines[0].days<=7);
        v21El('supply-'+id).querySelectorAll('[data-days]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.days===orderDays)));
        panel.innerHTML=lines.length?`<div class="order-total"><span>${orderDays} gün · ${count} kalem alınacak</span><b>${missing?'Fiyat eksik':v21Fmt(cost)+' ₺'}</b></div>${rows}`:'<p>Gün hesabı için aktif bir gruba yem planı girin.</p>';
    }
}

function stokGorunumGuncelle(y, miktariYaz = true, fiyatiYaz = true) {
    const id = y.id, a = stokAyar(y), kg = stokKg(y);
    const inp = document.getElementById('stok_' + id);
    const fiyat = document.getElementById('stok_fiyat_' + id);
    const ozet = document.getElementById('stok_ozet_' + id);
    if (inp && miktariYaz) inp.value = localStorage.getItem(APP_PREFIX + 'stok_' + id) === null ? '' : String(stokYuvarla(a.birim === 'torba' ? kg / a.kg : kg));
    if (fiyat && fiyatiYaz) fiyat.value = String(stokYuvarla((Number(y.fiyat) || 0) * (a.fiyatBirim === 'torba' ? a.kg : 1)));
    if (ozet) {
        const gunluk = stockNeed(y).daily;
        ozet.textContent = stokFormat(kg) + ' kg · ' + stokTorbaMetni(kg, a.kg) + ' · ' + paraFormat(kg * (Number(y.fiyat) || 0)) + ' TL' + (gunluk > 0 ? ' · ' + Math.floor(kg/gunluk) + ' gün' : '');
    }
}
function stokGirdiAlaniniCiz() {
    const alan = document.getElementById('dinamikStokGirdiAlani');
    if (!alan) return;
    alan.innerHTML = '';
    yemListesi.forEach(y => {
        const id = String(y.id || '').replace(/[^a-zA-Z0-9_-]/g, '');
        if (id !== y.id) return;
        const a = stokAyar(y), div = document.createElement('div');
        div.className = 'stok-v17-kart';
        div.innerHTML = `
          <strong>${escapeHTML(y.ad)}</strong>
          <div class="stok-v17-grid">
            <div class="form-group"><label for="stok_torbaKg_${id}">Çuval ağırlığı (kg)</label><input id="stok_torbaKg_${id}" type="number" min="0.001" step="any" value="${a.kg}"></div>
            <div class="form-group"><label for="stok_birim_${id}">Stok birimi</label><select id="stok_birim_${id}"><option value="torba">Torba</option><option value="kg">Kilogram</option></select></div>
            <div class="form-group stok-v17-full"><label for="stok_${id}">Mevcut stok (seçilen birim)</label><input type="number" id="stok_${id}" min="0" step="any" placeholder="0"></div>
            <div class="form-group"><label for="stok_fiyatBirim_${id}">Fiyat birimi</label><select id="stok_fiyatBirim_${id}"><option value="kg">TL/kg</option><option value="torba">TL/torba</option></select></div>
            <div class="form-group"><label for="stok_fiyat_${id}">Birim fiyat (TL)</label><input id="stok_fiyat_${id}" type="number" min="0" step="any"></div>
          </div><div class="stok-v17-ozet" id="stok_ozet_${id}" aria-live="polite"></div>`;
        alan.appendChild(div);
        const miktar = document.getElementById('stok_' + id), agirlik = document.getElementById('stok_torbaKg_' + id), birim = document.getElementById('stok_birim_' + id), fiyatBirim = document.getElementById('stok_fiyatBirim_' + id), fiyat = document.getElementById('stok_fiyat_' + id);
        birim.value = a.birim; fiyatBirim.value = a.fiyatBirim;
        stokGorunumGuncelle(y);
        miktar.addEventListener('change', () => {
            const ayar = stokAyar(y), kg = stokKgCevir(miktar.value, ayar.birim, ayar.kg);
            if (kg === null) { alert('Geçerli bir stok miktarı girin. Stoku sıfırlamak için 0 yazın.'); stokGorunumGuncelle(y); return; }
            stokDegisti(id, kg);
        });
        agirlik.addEventListener('change', () => {
            const n = stokSayi(agirlik.value);
            if (!n || n < 0.001) { alert('Çuval ağırlığı en az 0,001 kg olmalıdır.'); agirlik.value = stokAyar(y).kg; return; }
            localStorage.setItem(APP_PREFIX + 'stok_torbaKg_' + id, String(n));
            stokGorunumGuncelle(y); stokGoster(); bulutaYedekleZamanla();
        });
        birim.addEventListener('change', () => {
            localStorage.setItem(APP_PREFIX + 'stok_birim_' + id, birim.value);
            stokGorunumGuncelle(y); stokGoster(); bulutaYedekleZamanla();
        });
        fiyatBirim.addEventListener('change', () => {
            localStorage.setItem(APP_PREFIX + 'stok_fiyatBirim_' + id, fiyatBirim.value);
            stokGorunumGuncelle(y); bulutaYedekleZamanla();
        });
        fiyat.addEventListener('change', () => {
            const ayar = stokAyar(y), n = stokSayi(fiyat.value);
            if (n === null) { alert('Geçerli bir fiyat girin.'); stokGorunumGuncelle(y); return; }
            const kgFiyat = n / (ayar.fiyatBirim === 'torba' ? ayar.kg : 1);
            if (!Number.isFinite(kgFiyat)) { stokGorunumGuncelle(y); return; }
            const anaFiyat = document.getElementById('yemFiyat_' + id);
            if (anaFiyat) anaFiyat.value = String(kgFiyat);
            yemFiyatDegisti(id, kgFiyat);
        });
    });
}
function stokDegisti(yemId, kg) {
    const n = stokSayi(kg);
    if (n === null) return;
    localStorage.setItem(APP_PREFIX + 'stok_' + yemId, String(stokYuvarla(n)));
    const y = yemListesi.find(item => item.id === yemId);
    if (y) stokGorunumGuncelle(y);
    stokGoster(); gorevMerkeziniGuncelle(); bulutaYedekleZamanla();
}

function stokGoster() {
    if(document.getElementById('order-besi'))renderSupply();
    let stokSonuc = document.getElementById('stokSonucAlani');
    if (!stokSonuc) return;
    let html = '';

    yemListesi.forEach(y => {
        let stokMiktari = parseFloat(localStorage.getItem(APP_PREFIX + 'stok_' + y.id)) || 0;
        let gunlukTuketim = stockNeed(y).daily;
        let isim = escapeHTML(y.ad);
        const a = stokAyar(y), stokMetni = stokFormat(stokMiktari) + ' kg' + (a.birim === 'torba' ? ' · ' + stokTorbaMetni(stokMiktari,a.kg) : '') + ' · ' + paraFormat(stokMiktari * (Number(y.fiyat)||0)) + ' TL';
        stokGorunumGuncelle(y, false, false);

        if (stokMiktari <= 0 && gunlukTuketim <= 0) return;

        if (stokMiktari <= 0) {
            html += `<div class="stok-kalem stok-kirmizi"><div><strong>${isim}</strong><br><span style="color:var(--red); font-size:12px;">Stokta ürün yok (Günlük tüketim: ${gunlukTuketim.toFixed(1)} kg)</span></div></div>`;
        } else if (gunlukTuketim <= 0) {
            html += `<div class="stok-kalem"><div><strong>${isim}</strong><br><span style="color:var(--text-muted); font-size:12px;">${stokMetni} mevcut · Rasyonda kullanılmıyor</span></div></div>`;
        } else {
            let kalanGun = Math.floor(stokMiktari / gunlukTuketim);
            let tarih = new Date(); tarih.setDate(tarih.getDate() + kalanGun);
            let tarihMetni = tarih.toLocaleDateString('tr-TR', { year: 'numeric', month: 'long', day: 'numeric' });
            let sinif = kalanGun <= 7 ? "stok-kirmizi" : "stok-yesil";
            let uyari = kalanGun <= 7 ? " · Kritik Seviye" : "";
            html += `
                <div class="stok-kalem ${sinif}">
                    <div>
                        <strong>${isim}</strong><span style="color:var(--red); font-size:11px; font-weight:700;">${uyari}</span><br>
                        <span style="font-size:12px; color:var(--text-muted);">Kalan: <strong>${kalanGun} Gün</strong> (${stokMetni})</span>
                    </div>
                    <div style="text-align:right; font-size:12.5px; font-weight:700; color:var(--text);">${tarihMetni}</div>
                </div>`;
        }
    });

    const toplamDeger = yemListesi.reduce((sum,y) => sum + stokKg(y) * (Number(y.fiyat)||0), 0);
    if (html) html = '<div class="stok-v17-toplam">Toplam stok değeri: <strong>' + paraFormat(toplamDeger) + ' TL</strong></div>' + html;
    stokSonuc.innerHTML = html || '<p style="text-align:center; color:#64748b; font-size:13px;">Stok veya aktif rasyon tüketimi girilmedi.</p>';
    stokSonuc.style.display = 'block';
}

// ─── SAĞLIK & ARINMA SÜRESİ ─────────────────────────────────────────────────
function saglikPatokGuncelle() {
    let select = document.getElementById('saglikPatokSec');
    if (!select) return;
    select.innerHTML = '';
    for (let i = 1; i <= patokSayisi; i++) {
        let option = document.createElement('option');
        option.value = String(i); option.text = 'Patok ' + i;
        select.appendChild(option);
    }
}

function saglikKaydet() {
    let pNo = document.getElementById('saglikPatokSec').value;
    let tarih = document.getElementById('saglikTarih').value;
    let ilac = document.getElementById('saglikIlac').value.trim();
    let doz = document.getElementById('saglikDoz').value.trim() || '-';
    const arinma=Number(document.getElementById('saglikArinma').value);
    if(!v20TarihGecerli(tarih)||tarih>v21Today()||!Number.isSafeInteger(arinma)||arinma<0 || !pNo)return alert('Patok, tarih ve tam gün cinsinden arınma süresini kontrol edin.');
    if (!tarih || !ilac) { alert("Lütfen Tarih ve İlaç/Aşı Adı giriniz!"); return; }

    let kayitlar = JSON.parse(localStorage.getItem(APP_PREFIX + 'saglik')) || [];
    kayitlar.push({ id: Date.now(), patok: String(pNo), tarih, ilac, doz, arinma });
    localStorage.setItem(APP_PREFIX + 'saglik', JSON.stringify(kayitlar));
    document.getElementById('saglikIlac').value = '';
    document.getElementById('saglikDoz').value = '';
    document.getElementById('saglikArinma').value = '0';
    saglikListele();
    hesapla();
    bulutaYedekleZamanla();
}

function saglikListele() {
    let kayitlar = JSON.parse(localStorage.getItem(APP_PREFIX + 'saglik')) || [];
    let gecmisDiv = document.getElementById('saglikGecmisi');
    if (!gecmisDiv) return;
    if (kayitlar.length === 0) { gecmisDiv.innerHTML = '<p style="text-align:center; color:#64748b; font-size:13px;">Henüz kayıtlı bir aşı/ilaç bulunmuyor.</p>'; return; }

    kayitlar.sort((a, b) => new Date(b.tarih) - new Date(a.tarih));
    let bugun = new Date(); bugun.setHours(0,0,0,0);

    let tablo = document.createElement('table'); tablo.className = 'saglik-tablo'; tablo.style.minWidth = '540px';
    tablo.innerHTML = `<tr><th>Patok</th><th>Tarih</th><th>İlaç/Aşı</th><th>Doz</th><th>Arınma Durumu</th><th>İşlem</th></tr>`;
    kayitlar.forEach(k => {
        let arinmaStr = '<span style="color:#64748b;">Yok</span>';
        let arinmaGun = parseInt(k.arinma) || 0;
        if (arinmaGun > 0) {
            let bitis = new Date(k.tarih); bitis.setHours(0,0,0,0);
            bitis.setDate(bitis.getDate() + arinmaGun);
            let kalan = Math.ceil((bitis - bugun) / (1000 * 60 * 60 * 24));
            if (kalan > 0) {
                arinmaStr = `<span style="color:var(--red); font-weight:700;">${kalan} gün kaldı (${bitis.toLocaleDateString('tr-TR')})</span>`;
            } else {
                arinmaStr = `<span style="color:var(--brand); font-weight:600;">Tamamlandı</span>`;
            }
        }
        let tr = document.createElement('tr');
        tr.innerHTML = `<td><strong>P-${escapeHTML(String(k.patok))}</strong></td><td>${new Date(k.tarih).toLocaleDateString('tr-TR')}</td><td>${escapeHTML(k.ilac)}</td><td>${escapeHTML(k.doz)}</td><td>${arinmaStr}</td><td></td>`;
        let silBtn = document.createElement('button'); silBtn.type = 'button'; silBtn.className = 'btn-kucuk-sil'; silBtn.textContent = 'Sil';
        silBtn.addEventListener('click', () => saglikSil(k.id));
        tr.querySelector('td:last-child').appendChild(silBtn); tablo.appendChild(tr);
    });
    gecmisDiv.innerHTML = ''; gecmisDiv.appendChild(tablo);
}

function saglikSil(id) {
    const record=guvenliJsonParse(localStorage.getItem(APP_PREFIX+'saglik'),[]).find(k=>k.id===id);
    if(record && aktifArinmaKontrol(record.patok).length) return alert('Aktif arınma bulunan patokta sağlık kaydı silinemez.');
    if (!confirm("Bu sağlık kaydını silmek istediğinize emin misiniz?")) return;
    let kayitlar = JSON.parse(localStorage.getItem(APP_PREFIX + 'saglik')) || [];
    kayitlar = kayitlar.filter(k => k.id !== id);
    localStorage.setItem(APP_PREFIX + 'saglik', JSON.stringify(kayitlar));
    saglikListele();
    hesapla();
    bulutaYedekleZamanla();
}

// ─── GİDERLER & CARİ TAKİBİ ─────────────────────────────────────────────────
let v20GiderDuzenlenen = null;
function giderEkle(...args){return rememberFarm('gider',()=>write_giderEkle(...args))}
function write_giderEkle() {
    let tarih = document.getElementById('giderTarih').value;
    let kategori = document.getElementById('giderKategori').value;
    let aciklama = document.getElementById('giderAciklama').value.trim();
    let tutar = parseFloat(document.getElementById('giderTutar').value);
    const patokRaw=document.getElementById('giderPatok').value;
    const patok=patokRaw === '' ? null : Number(patokRaw);
    if (!v20TarihGecerli(tarih) || tarih>v21Today() || patok>patokSayisi || !aciklama || !Number.isFinite(tutar) || tutar <= 0 || (patok!==null && (!Number.isSafeInteger(patok) || patok<=0))) { alert("Lütfen geçerli tarih, açıklama, tutar ve varsa patok numarası giriniz!"); return; }
    let giderler = JSON.parse(localStorage.getItem(APP_PREFIX + 'giderler')) || [];
    const yeni={id: v20GiderDuzenlenen ?? Date.now(), tarih, kategori, aciklama, tutar, patok};
    if(v20GiderDuzenlenen!==null){
        const index=giderler.findIndex(g=>g.id===v20GiderDuzenlenen);
        if(index<0){alert('Düzenlenen kayıt artık bulunmuyor.');v20GiderFormSifirla();return;}
        const onceki=giderler[index];
        if (onceki.paylar && (String(onceki.patok)!==String(patok) || kategori==='Yem Alımı')) delete onceki.paylar;
        giderler[index]={...onceki,...yeni};
    }else {
        const dagilim=giderDagilimi(yeni);
        if(Object.keys(dagilim).length)yeni.paylar=dagilim;
        giderler.push(yeni);
    }
    localStorage.setItem(APP_PREFIX + 'giderler', JSON.stringify(giderler));
    v20GiderFormSifirla();
    giderListele();
    hesapla();
    bulutaYedekleZamanla();
}

function giderListele() {
    let giderler = JSON.parse(localStorage.getItem(APP_PREFIX + 'giderler')) || [];
    let listeAlan = document.getElementById('giderListesi');
    let ozetAlan = document.getElementById('giderOzetAlani');
    if (giderler.length === 0) { listeAlan.innerHTML = '<p style="text-align:center; color:#64748b; font-size:13px;">Henüz kaydedilmiş bir gider bulunmuyor.</p>'; ozetAlan.style.display = 'none'; return; }

    giderler.sort((a, b) => new Date(b.tarih) - new Date(a.tarih));
    let toplamGider = 0;
    let tablo = document.createElement('table'); tablo.className = 'saglik-tablo'; tablo.style.minWidth = '500px';
    tablo.innerHTML = `<tr><th>Tarih</th><th>Kategori</th><th>Patok</th><th>Açıklama</th><th>Tutar</th><th>İşlem</th></tr>`;
    giderler.forEach(g => {
        toplamGider += Number(g.tutar)||0;
        let tr = document.createElement('tr');
        tr.innerHTML = `<td>${new Date(g.tarih).toLocaleDateString('tr-TR')}</td><td><strong>${escapeHTML(g.kategori)}</strong></td><td>${g.patok ? escapeHTML(g.patok) : "Genel"}</td><td>${escapeHTML(g.aciklama)}</td><td style="color:var(--red); font-weight:700;">${(Number(g.tutar)||0).toLocaleString('tr-TR')} ₺</td><td></td>`;
        let silBtn = document.createElement('button'); silBtn.type = 'button'; silBtn.className = 'btn-kucuk-sil'; silBtn.textContent = 'Sil';
        silBtn.addEventListener('click', () => giderSil(g.id));
        const editBtn=document.createElement('button');editBtn.type='button';editBtn.className='btn-pill';editBtn.textContent='Düzenle';editBtn.addEventListener('click',()=>v20GiderDuzenle(g.id));
        tr.querySelector('td:last-child').append(editBtn,silBtn); tablo.appendChild(tr);
    });
    listeAlan.innerHTML = ''; listeAlan.appendChild(tablo);
    ozetAlan.innerHTML = `<strong>Çiftlik Toplam Gideri:</strong> <span style="color:var(--red); font-size:18px; font-weight:800;">${toplamGider.toLocaleString('tr-TR')} ₺</span>`;
    ozetAlan.style.display = 'block';
}

function giderSil(...args){return rememberFarm('gider',()=>write_giderSil(...args))}
function write_giderSil(id) {
    if (!confirm("Bu gider kalemini silmek istediğinize emin misiniz?")) return;
    let giderler = JSON.parse(localStorage.getItem(APP_PREFIX + 'giderler')) || [];
    giderler = giderler.filter(g => g.id !== id);
    if(v20GiderDuzenlenen===id)v20GiderFormSifirla();
    localStorage.setItem(APP_PREFIX + 'giderler', JSON.stringify(giderler));
    giderListele();
    hesapla();
    bulutaYedekleZamanla();
}

function cariEkle() {
    let kisi = document.getElementById('cariKisi').value.trim();
    let tur = document.getElementById('cariTur').value;
    let tutar = parseFloat(document.getElementById('cariTutar').value);
    let vade = document.getElementById('cariVade').value;
    let aciklama = document.getElementById('cariAciklama').value.trim() || '-';
    if (!kisi || isNaN(tutar) || tutar <= 0) { alert("Lütfen Kişi/Firma adı ve geçerli bir Tutar giriniz!"); return; }

    let cariler = JSON.parse(localStorage.getItem(APP_PREFIX + 'cariler')) || [];
    cariler.push({ id: Date.now(), kisi, tur, tutar, vade, aciklama, odendi: false });
    localStorage.setItem(APP_PREFIX + 'cariler', JSON.stringify(cariler));
    document.getElementById('cariKisi').value = '';
    document.getElementById('cariTutar').value = '';
    document.getElementById('cariAciklama').value = '';
    cariListele();
    bulutaYedekleZamanla();
}

function cariDurumDegistir(id) {
    let cariler = JSON.parse(localStorage.getItem(APP_PREFIX + 'cariler')) || [];
    let c = cariler.find(item => item.id === id);
    if (c) c.odendi = !c.odendi;
    localStorage.setItem(APP_PREFIX + 'cariler', JSON.stringify(cariler));
    cariListele();
    bulutaYedekleZamanla();
}

function cariSil(id) {
    if (!confirm("Bu cari kaydı silmek istediğinize emin misiniz?")) return;
    let cariler = JSON.parse(localStorage.getItem(APP_PREFIX + 'cariler')) || [];
    cariler = cariler.filter(c => c.id !== id);
    localStorage.setItem(APP_PREFIX + 'cariler', JSON.stringify(cariler));
    cariListele();
    bulutaYedekleZamanla();
}

function cariListele() {
    let cariler = JSON.parse(localStorage.getItem(APP_PREFIX + 'cariler')) || [];
    let listeAlan = document.getElementById('cariListesi');
    let ozetAlan = document.getElementById('cariOzetAlani');
    if (!listeAlan || !ozetAlan) return;

    if (cariler.length === 0) {
        listeAlan.innerHTML = '<p style="text-align:center; color:#64748b; font-size:13px;">Henüz cari (alacak/verecek) kaydı bulunmuyor.</p>';
        ozetAlan.style.display = 'none';
        return;
    }

    cariler.sort((a, b) => (a.odendi === b.odendi) ? (new Date(a.vade || 0) - new Date(b.vade || 0)) : (a.odendi ? 1 : -1));
    let acikAlacak = 0, acikVerecek = 0;

    let tablo = document.createElement('table'); tablo.className = 'saglik-tablo'; tablo.style.minWidth = '600px';
    tablo.innerHTML = `<tr><th>Kişi / Firma</th><th>Tür</th><th>Tutar</th><th>Vade</th><th>Durum</th><th>İşlem</th></tr>`;
    cariler.forEach(c => {
        if (!c.odendi) {
            if (c.tur === 'Alacak') acikAlacak += c.tutar;
            else acikVerecek += c.tutar;
        }
        let tr = document.createElement('tr');
        if (c.odendi) tr.style.opacity = '0.55';
        let turRenk = c.tur === 'Alacak' ? 'var(--brand)' : 'var(--red)';
        tr.innerHTML = `
            <td><strong>${escapeHTML(c.kisi)}</strong><br><span style="font-size:11px; color:#64748b;">${escapeHTML(c.aciklama)}</span></td>
            <td style="color:${turRenk}; font-weight:700;">${escapeHTML(c.tur)}</td>
            <td style="font-weight:700;">${c.tutar.toLocaleString('tr-TR')} ₺</td>
            <td>${c.vade ? new Date(c.vade).toLocaleDateString('tr-TR') : '-'}</td>
            <td>${c.odendi ? '<span style="color:var(--brand); font-weight:700;">Ödendi</span>' : '<span style="color:var(--amber); font-weight:700;">Açık</span>'}</td>
            <td style="display:flex; gap:5px;"></td>
        `;
        let td = tr.querySelector('td:last-child');
        let okBtn = document.createElement('button');
        okBtn.type = 'button'; okBtn.className = 'btn-kucuk-yesil';
        okBtn.textContent = c.odendi ? 'Geri Al' : 'Ödendi';
        okBtn.addEventListener('click', () => cariDurumDegistir(c.id));
        td.appendChild(okBtn);

        let silBtn = document.createElement('button');
        silBtn.type = 'button'; silBtn.className = 'btn-kucuk-sil'; silBtn.textContent = 'Sil';
        silBtn.addEventListener('click', () => cariSil(c.id));
        td.appendChild(silBtn);
        tablo.appendChild(tr);
    });

    listeAlan.innerHTML = ''; listeAlan.appendChild(tablo);
    let netCari = acikAlacak - acikVerecek;
    ozetAlan.innerHTML = `
        <div class="metric-grid-3" style="margin-bottom:0;">
            <div class="metric-box"><div class="metric-box-label">Açık Alacak</div><div class="metric-box-val" style="color:var(--brand);">${paraFormat(acikAlacak)} ₺</div></div>
            <div class="metric-box"><div class="metric-box-label">Açık Verecek</div><div class="metric-box-val" style="color:var(--red);">${paraFormat(acikVerecek)} ₺</div></div>
            <div class="metric-box"><div class="metric-box-label">Net Cari Bakiye</div><div class="metric-box-val" style="color:${netCari >= 0 ? 'var(--brand)' : 'var(--red)'};">${netCari >= 0 ? '+' : ''}${paraFormat(netCari)} ₺</div></div>
        </div>
    `;
    ozetAlan.style.display = 'block';
    gorevMerkeziniGuncelle();
}

// ─── GÖRSEL GRAFİKLER (SAF SVG / HTML — %100 OFFLINE) ────────────────────────
function grafikPatokDropdownDoldur() {
    let sel = document.getElementById('grafikPatokSec');
    if (!sel) return;
    let onceki = sel.value;
    sel.innerHTML = '';
    for (let i = 1; i <= patokSayisi; i++) {
        let opt = document.createElement('option');
        opt.value = i; opt.text = 'Patok ' + i;
        sel.appendChild(opt);
    }
    if (onceki && parseInt(onceki) <= patokSayisi) sel.value = onceki;
}

function grafikleriCiz() {
    grafikPatokDropdownDoldur();

    // 1) Patok Bazlı Maliyet vs Tahmini Gelir
    let mgDiv = document.getElementById('grafikMaliyetGelir');
    let patoklar = Object.values(sonHesaplananPatoklar).filter(p => p.sayi > 0);
    if (patoklar.length === 0) {
        mgDiv.innerHTML = '<p style="font-size:12.5px; color:var(--text-muted);">Grafik için en az bir patokta hayvan sayısı ve canlı kilo giriniz.</p>';
    } else {
        let maxVal = Math.max(...patoklar.map(p => Math.max(p.guncelMaliyet, p.netSatisDegeri)), 1);
        let html = '';
        patoklar.forEach(p => {
            let mW = Math.min(100, (p.guncelMaliyet / maxVal) * 100);
            let gW = Math.min(100, (p.netSatisDegeri / maxVal) * 100);
            html += `
                <div style="margin-bottom:14px; padding-bottom:10px; border-bottom:1px solid var(--border);">
                    <div style="font-weight:700; font-size:13px; margin-bottom:6px;">Patok ${p.pId} (${p.sayi} Baş · ${p.kg.toFixed(0)} kg)</div>
                    <div class="chart-bar-wrap" style="margin-bottom:6px;">
                        <div class="chart-bar-header"><span style="color:var(--red);">Maliyet</span><span>${paraFormat(p.guncelMaliyet)} ₺</span></div>
                        <div class="chart-bar-track"><div class="chart-bar-fill" style="width:${mW}%; background:var(--red);"></div></div>
                    </div>
                    <div class="chart-bar-wrap" style="margin-bottom:0;">
                        <div class="chart-bar-header"><span style="color:var(--brand);">Tahmini Gelir</span><span>${paraFormat(p.netSatisDegeri)} ₺</span></div>
                        <div class="chart-bar-track"><div class="chart-bar-fill" style="width:${gW}%; background:var(--brand);"></div></div>
                    </div>
                </div>
            `;
        });
        mgDiv.innerHTML = html;
    }

    // 2) Tartım Büyüme Eğrisi (SVG)
    let tDiv = document.getElementById('grafikTartimEgrisi');
    let pId = parseInt(document.getElementById('grafikPatokSec')?.value) || 1;
    let tartimlar = JSON.parse(localStorage.getItem(APP_PREFIX + 'tartim_p' + pId)) || [];
    let hedefKg = parseFloat(document.getElementById('p' + pId + '_hedef')?.value) || 0;

    if (tartimlar.length < 2) {
        tDiv.innerHTML = '<p style="font-size:12.5px; color:var(--text-muted);">Büyüme eğrisi için seçili patoğa en az 2 kantar tartımı ekleyin.</p>';
    } else {
        tartimlar.sort((a, b) => new Date(a.tarih) - new Date(b.tarih));
        let W = 520, H = 200, pad = 34;
        let minKg = Math.min(...tartimlar.map(t => t.kg)) * 0.92;
        let maxKg = Math.max(...tartimlar.map(t => t.kg), hedefKg) * 1.05;
        let range = Math.max(1, maxKg - minKg);

        let pts = tartimlar.map((t, idx) => {
            let x = pad + (idx / (tartimlar.length - 1)) * (W - pad * 2);
            let y = H - pad - ((t.kg - minKg) / range) * (H - pad * 2);
            return { x, y, kg: t.kg, tarih: new Date(t.tarih).toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit' }) };
        });

        let polyline = pts.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
        let hedefLine = '';
        if (hedefKg > 0) {
            let hy = H - pad - ((hedefKg - minKg) / range) * (H - pad * 2);
            hedefLine = `
                <line x1="${pad}" y1="${hy}" x2="${W - pad}" y2="${hy}" stroke="#7c3aed" stroke-dasharray="5,4" stroke-width="1.5"/>
                <text x="${W - pad}" y="${hy - 5}" text-anchor="end" font-size="10" fill="#7c3aed" font-weight="700">Hedef: ${hedefKg} kg</text>
            `;
        }

        let dots = pts.map(p => `
            <circle cx="${p.x}" cy="${p.y}" r="4.5" fill="#059669" stroke="#fff" stroke-width="1.5"/>
            <text x="${p.x}" y="${p.y - 9}" text-anchor="middle" font-size="10" fill="#0f172a" font-weight="700">${p.kg}</text>
            <text x="${p.x}" y="${H - 10}" text-anchor="middle" font-size="9.5" fill="#64748b">${p.tarih}</text>
        `).join('');

        tDiv.innerHTML = `
            <svg viewBox="0 0 ${W} ${H}" style="width:100%; height:auto; background:var(--surface-soft); border-radius:10px; border:1px solid var(--border);">
                <line x1="${pad}" y1="${H - pad}" x2="${W - pad}" y2="${H - pad}" stroke="#cbd5e1" stroke-width="1"/>
                ${hedefLine}
                <polyline fill="none" stroke="#059669" stroke-width="2.5" points="${polyline}"/>
                ${dots}
            </svg>
        `;
    }

    // 3) Gider Dağılımı
    let gDiv = document.getElementById('grafikGiderDagilimi');
    let giderler = JSON.parse(localStorage.getItem(APP_PREFIX + 'giderler')) || [];
    if (giderler.length === 0) {
        gDiv.innerHTML = '<p style="font-size:12.5px; color:var(--text-muted);">Gider dağılımı için Gider & Cari sekmesinden kayıt ekleyin.</p>';
    } else {
        let katMap = {};
        let toplam = 0;
        giderler.forEach(g => {
            katMap[g.kategori] = (katMap[g.kategori] || 0) + g.tutar;
            toplam += g.tutar;
        });
        let renkler = ['#2563eb', '#059669', '#d97706', '#7c3aed', '#dc2626'];
        let html = '';
        Object.keys(katMap).sort((a, b) => katMap[b] - katMap[a]).forEach((kat, idx) => {
            let yuzde = (katMap[kat] / toplam) * 100;
            html += `
                <div class="chart-bar-wrap">
                    <div class="chart-bar-header"><span>${escapeHTML(kat)}</span><span>${paraFormat(katMap[kat])} ₺ (%${yuzde.toFixed(1)})</span></div>
                    <div class="chart-bar-track"><div class="chart-bar-fill" style="width:${yuzde}%; background:${renkler[idx % renkler.length]};"></div></div>
                </div>
            `;
        });
        gDiv.innerHTML = html;
    }
}

// ─── WHATSAPP & PDF ÖZET ÇIKTISI ────────────────────────────────────────────
function patokWhatsAppPaylas(pId) {
    let p = sonHesaplananPatoklar[pId];
    if (!p) { alert("Özet için önce patokta hayvan sayısı ve canlı kilo giriniz."); return; }
    let metin = `*${aktifIsletme.ad} — Patok ${pId} Özeti*\n` +
        `• Hayvan: ${p.sayi} Baş (Ort. ${p.kg.toFixed(1)} kg)\n` +
        `• İçerideki Süre: ${p.iceridekiGun} Gün\n` +
        `• Günlük Yem: ${p.hbMaliyet.toFixed(2)} ₺/baş (Toplam: ${p.ptMaliyet.toFixed(0)} ₺/gün)\n` +
        `• Rasyon: HP %${p.rasyonHP.toFixed(1)} | ME ${p.rasyonME.toFixed(2)} | KMT ${p.toplamKM.toFixed(2)} kg\n` +
        `• Net Satılabilir Et: ${p.netEtKg.toFixed(1)} kg\n` +
        `• Güncel Maliyet: ${paraFormat(p.guncelMaliyet)} ₺/baş\n` +
        `• Başabaş Kesim Fiyatı: ${p.basabasFiyat.toFixed(2)} TL/kg\n` +
        `• Bugünkü Net Kâr/Zarar: ${p.tahminiKarZarar >= 0 ? '+' : ''}${paraFormat(p.tahminiKarZarar)} ₺/baş`;

    let url = 'https://wa.me/?text=' + encodeURIComponent(metin);
    window.open(url, '_blank');
}

function patokPdfYazdir(pId) {
    let p = sonHesaplananPatoklar[pId];
    if (!p) { alert("Rapor için önce patokta hayvan sayısı ve canlı kilo giriniz."); return; }
    let yazdir = document.getElementById('yazdirAlani');
    yazdir.innerHTML = `
        <h2 style="margin-bottom:4px;">${escapeHTML(aktifIsletme.ad)} — Patok ${pId} Raporu</h2>
        <p style="font-size:12px; color:#555; margin-top:0;">Tarih: ${new Date().toLocaleDateString('tr-TR')}</p>
        <hr>
        <table style="width:100%; border-collapse:collapse; font-size:13px; margin-top:12px;">
            <tr><td style="padding:8px; border:1px solid #ccc;"><strong>Hayvan Sayısı</strong></td><td style="padding:8px; border:1px solid #ccc;">${p.sayi} Baş</td></tr>
            <tr><td style="padding:8px; border:1px solid #ccc;"><strong>Mevcut / Hedef Canlı Kilo</strong></td><td style="padding:8px; border:1px solid #ccc;">${p.kg.toFixed(1)} kg / ${p.hedef || '-'} kg</td></tr>
            <tr><td style="padding:8px; border:1px solid #ccc;"><strong>İçerideki Süre</strong></td><td style="padding:8px; border:1px solid #ccc;">${p.iceridekiGun} Gün</td></tr>
            <tr><td style="padding:8px; border:1px solid #ccc;"><strong>Günlük Yem Maliyeti</strong></td><td style="padding:8px; border:1px solid #ccc;">${p.hbMaliyet.toFixed(2)} ₺/baş (Patok: ${p.ptMaliyet.toFixed(2)} ₺/gün)</td></tr>
            <tr><td style="padding:8px; border:1px solid #ccc;"><strong>Rasyon Değerleri</strong></td><td style="padding:8px; border:1px solid #ccc;">HP %${p.rasyonHP.toFixed(1)} · ME ${p.rasyonME.toFixed(2)} Mcal · KMT ${p.toplamKM.toFixed(2)} kg</td></tr>
            <tr><td style="padding:8px; border:1px solid #ccc;"><strong>Net Satılabilir Karkas</strong></td><td style="padding:8px; border:1px solid #ccc;">${p.netEtKg.toFixed(1)} kg (Değer: ${paraFormat(p.netSatisDegeri)} ₺)</td></tr>
            <tr><td style="padding:8px; border:1px solid #ccc;"><strong>Güncel Toplam Maliyet</strong></td><td style="padding:8px; border:1px solid #ccc;">${paraFormat(p.guncelMaliyet)} ₺/baş</td></tr>
            <tr><td style="padding:8px; border:1px solid #ccc;"><strong>Başabaş Kesim Fiyatı</strong></td><td style="padding:8px; border:1px solid #ccc;"><strong>${p.basabasFiyat.toFixed(2)} TL/kg</strong></td></tr>
            <tr><td style="padding:8px; border:1px solid #ccc;"><strong>Tahmini Net Kâr / Zarar</strong></td><td style="padding:8px; border:1px solid #ccc;"><strong>${p.tahminiKarZarar >= 0 ? '+' : ''}${paraFormat(p.tahminiKarZarar)} ₺/baş</strong></td></tr>
        </table>
    `;
    window.print();
}

function kesimWhatsAppPaylas(kayitId) {
    let kayitlar = JSON.parse(localStorage.getItem(APP_PREFIX + 'kesimler')) || [];
    let k = kayitlar.find(x => String(x.id) === String(kayitId));
    if (!k) return;
    let metin = `*${aktifIsletme.ad} — Kesim Özeti*\n` +
        `• Grup: ${k.isim}\n` +
        `• Tarih: ${new Date(k.tarih).toLocaleDateString('tr-TR')}\n` +
        `• Hayvan: ${k.sayi} Baş (Ort. Karkas: ${k.karkas.toFixed(1)} kg)\n` +
        `• Kesim Fiyatı: ${k.fiyat.toLocaleString('tr-TR')} ₺/kg\n` +
        `• Toplam Ciro: ${paraFormat(k.ciro)} ₺\n` +
        `• Toplam Maliyet: ${paraFormat(k.maliyet)} ₺\n` +
        `• Net Kâr/Zarar: ${k.kar >= 0 ? '+' : ''}${paraFormat(k.kar)} ₺`;
    window.open('https://wa.me/?text=' + encodeURIComponent(metin), '_blank');
}

// ─── DAMIZLIK MODÜLÜ FONKSİYONLARI ──────────────────────────────────────────
function inekEkle() { return v21ProfileSave(); }

function inekListele() { if(v21El('v21Dashboard')) return v21Profiles();

    let inekler = JSON.parse(localStorage.getItem(APP_PREFIX + 'inekler')) || [];
    let listeAlan = document.getElementById('inekListesiAlan'); let ozetAlan = document.getElementById('sutOzetAlan');
    if (inekler.length === 0) { listeAlan.innerHTML = '<p style="text-align:center; color:#64748b; font-size:13px;">Sürüde henüz kayıtlı hayvan bulunmuyor.</p>'; ozetAlan.style.display = 'none'; return; }
    let toplamSut = 0, sagmalSayisi = 0;
    let tablo = document.createElement('table'); tablo.className = 'saglik-tablo'; tablo.style.minWidth = '500px';
    tablo.innerHTML = `<tr><th>Küpe / İsim</th><th>Laktasyon</th><th>Durum</th><th>Günlük Süt</th><th>İşlem</th></tr>`;
    inekler.forEach(inek => {
        if (inek.durum === 'Sağmal') { toplamSut += inek.sut; sagmalSayisi++; }
        let tr = document.createElement('tr');
        tr.innerHTML = `<td><strong>${escapeHTML(inek.kupe)}</strong></td><td>${escapeHTML(inek.laktasyon || '-')}</td><td>${escapeHTML(inek.durum)}</td><td><strong style="color:var(--brand);">${inek.durum === 'Sağmal' ? escapeHTML(String(inek.sut)) + ' Lt' : '-'}</strong></td><td></td>`;
        let silBtn = document.createElement('button'); silBtn.type = 'button'; silBtn.className = 'btn-kucuk-sil'; silBtn.textContent = 'Sil';
        silBtn.addEventListener('click', () => inekSil(inek.kupe));
        tr.querySelector('td:last-child').appendChild(silBtn); tablo.appendChild(tr);
    });
    listeAlan.innerHTML = ''; listeAlan.appendChild(tablo);
    let ortalama = sagmalSayisi > 0 ? (toplamSut / sagmalSayisi).toFixed(1) : 0;
    ozetAlan.innerHTML = `<strong>Sürü Süt Özeti:</strong> ${inekler.length} Baş · Sağmal: ${sagmalSayisi} Baş<br><strong>Toplam Günlük Süt: <span style="color:var(--brand); font-size:16px;">${toplamSut} Litre</span></strong> · Ort: ${ortalama} Lt/baş`;
    ozetAlan.style.display = 'block';
}

function inekSil(kupe) {
    if (confirm(kupe + " numaralı hayvanı sürüden silmek istediğinize emin misiniz?")) {
        let inekler = JSON.parse(localStorage.getItem(APP_PREFIX + 'inekler')) || [];
        inekler = inekler.filter(i => i.kupe !== kupe);
        localStorage.setItem(APP_PREFIX + 'inekler', JSON.stringify(inekler));
        inekListele(); tohumlamaInekDoldur();
        bulutaYedekleZamanla();
    }
}

function tohumlamaInekDoldur() {
    let inekler = JSON.parse(localStorage.getItem(APP_PREFIX + 'inekler')) || [];
    let select = document.getElementById('tohumlamaInekSec');
    if (!select) return;
    select.innerHTML = '';
    inekler.forEach(inek => {
        let opt = document.createElement('option'); opt.value = inek.kupe; opt.text = inek.kupe + (inek.durum === 'Sağmal' ? ' (Sağmal)' : ' (Kuru/Düve)'); select.appendChild(opt);
    });
}

function tohumlamaEkle() {
    let kupe = document.getElementById('tohumlamaInekSec').value;
    let tarih = document.getElementById('tohumTarihi').value;
    let sperma = document.getElementById('spermaKodu').value.trim();
    if (!kupe || !v20TarihGecerli(tarih) || tarih>v21Today() || !v21Active().some(c=>c.kupe===kupe&&c.durum!=='Buzağı'&&c.cinsiyet!=='Erkek')) { alert("Geçerli hayvan ve tarih seçiniz!"); return; }
    let kayitlar = JSON.parse(localStorage.getItem(APP_PREFIX + 'tohumlama')) || [];
    kayitlar.push({ id: Date.now(), kupe, tarih, sperma });
    localStorage.setItem(APP_PREFIX + 'tohumlama', JSON.stringify(kayitlar));
    tohumlamaListele();
    v21Refresh();
    gorevMerkeziniGuncelle();
    bulutaYedekleZamanla();
}

function tohumlamaListele() {
    let kayitlar = JSON.parse(localStorage.getItem(APP_PREFIX + 'tohumlama')) || [];
    let listeAlan = document.getElementById('tohumlamaListesiAlan');
    if (kayitlar.length === 0) { listeAlan.innerHTML = '<p style="text-align:center; color:#64748b; font-size:13px;">Kayıtlı tohumlama bulunmuyor.</p>'; return; }
    kayitlar.sort((a, b) => new Date(b.tarih) - new Date(a.tarih));
    let bugun = new Date(); bugun.setHours(0,0,0,0);
    let tablo = document.createElement('table'); tablo.className = 'saglik-tablo'; tablo.style.minWidth = '600px';
    tablo.innerHTML = `<tr><th>Küpe</th><th>Tohumlama</th><th>Boğa Kodu</th><th>Tahmini Doğum</th><th>Durum</th><th>İşlem</th></tr>`;
    const latest=reproductionStates();
    kayitlar.forEach(k => {
        let tTarih = new Date(k.tarih); let dogumTarih = new Date(tTarih); dogumTarih.setDate(dogumTarih.getDate() + 283);
        let kalanGun = Math.round((dogumTarih - bugun) / (1000 * 60 * 60 * 24));
        let durumMetni = "", bgRenk = "";
        if (kalanGun < 0) { durumMetni = `<span style="color:var(--red); font-weight:700;">Doğum Gerçekleşmiş Olmalı</span>`; }
        else if (kalanGun <= 60) { durumMetni = `<span style="color:var(--amber); font-weight:700;">Kuruya Çıkar (Kalan: ${kalanGun} Gün)</span>`; bgRenk = "background-color: var(--amber-soft);"; }
        else { durumMetni = `<span style="color:var(--blue); font-weight:600;">Tahmini doğum (${kalanGun} Gün)</span>`; }
        const state=latest(k.kupe);
        if(state.service?.id!==k.id)durumMetni="Geçmiş / kapanmış kayıt";else if(state.status!=="Gebe")durumMetni="Gebelik doğrulanmadı";
        let tr = document.createElement('tr'); tr.style.cssText = bgRenk;
        tr.innerHTML = `<td><strong>${escapeHTML(k.kupe)}</strong></td><td>${tTarih.toLocaleDateString('tr-TR')}</td><td>${escapeHTML(k.sperma || '-')}</td><td style="font-weight:700; color:var(--purple);">${dogumTarih.toLocaleDateString('tr-TR')}</td><td>${durumMetni}</td><td></td>`;
        let silBtn = document.createElement('button'); silBtn.type = 'button'; silBtn.className = 'btn-kucuk-sil'; silBtn.textContent = 'Sil';
        silBtn.addEventListener('click', () => tohumlamaSil(k.id));
        tr.querySelector('td:last-child').appendChild(silBtn); tablo.appendChild(tr);
    });
    listeAlan.innerHTML = ''; listeAlan.appendChild(tablo);
}

function tohumlamaSil(id) {
    if (confirm("Bu tohumlama kaydını silmek istediğinize emin misiniz?")) {
        let kayitlar = JSON.parse(localStorage.getItem(APP_PREFIX + 'tohumlama')) || [];
        kayitlar = kayitlar.filter(k => k.id !== id);
        localStorage.setItem(APP_PREFIX + 'tohumlama', JSON.stringify(kayitlar));
        tohumlamaListele();
        v21Refresh();
        bulutaYedekleZamanla();
    }
}

function damizlikRasyonHesapla() {
    let fSutYemi = (parseFloat(document.getElementById('fiyatSutYemi').value) || 0) / 50;
    let fSilaj = (parseFloat(document.getElementById('fiyatSilaj').value) || 0) / 1000;
    let fYonca = parseFloat(document.getElementById('fiyatYonca').value) || 0;
    let fArpa = parseFloat(document.getElementById('fiyatArpaDamizlik').value) || 0;
    let fSaman = parseFloat(document.getElementById('fiyatSamanDamizlik').value) || 0;
    let s = parseFloat(document.getElementById('d_sayi').value) || 0;
    let ortSut = parseFloat(document.getElementById('d_ortSut').value) || 0;
    let mSutYemi = parseFloat(document.getElementById('d_sutYemi').value) || 0;
    let mSilaj = parseFloat(document.getElementById('d_silaj').value) || 0;
    let mYonca = parseFloat(document.getElementById('d_yonca').value) || 0;
    let mArpa = parseFloat(document.getElementById('d_arpa').value) || 0;
    let mSaman = parseFloat(document.getElementById('d_saman').value) || 0;
    let hbMaliyet = (mSutYemi * fSutYemi) + (mSilaj * fSilaj) + (mYonca * fYonca) + (mArpa * fArpa) + (mSaman * fSaman);
    let suruMaliyet = hbMaliyet * s;
    let sutMaliyeti = (ortSut > 0) ? (hbMaliyet / ortSut) : 0;
    let sonucDiv = document.getElementById('sonuc_damizlikRasyon');
    if (s > 0 || hbMaliyet > 0) {
        sonucDiv.innerHTML = `
            <div class="metric-grid">
                <div class="metric-box"><div class="metric-box-label">Hayvan Başı Günlük</div><div class="metric-box-val" style="color:var(--red);">${hbMaliyet.toFixed(2)} ₺</div></div>
                <div class="metric-box"><div class="metric-box-label">1 Lt Süt Yem Maliyeti</div><div class="metric-box-val" style="color:var(--brand);">${sutMaliyeti.toFixed(2)} ₺</div></div>
            </div>
            <div style="font-size:12.5px; color:var(--text-muted);">Sürü Günlük Toplam Rasyon Maliyeti: <strong style="color:var(--text);">${suruMaliyet.toFixed(2)} ₺</strong></div>
        `;
        sonucDiv.style.display = 'block';
    } else { sonucDiv.style.display = 'none'; }
}

function sutSatisKaydet() {
    let tarih = document.getElementById('sutSatisTarih').value;
    let toplamLt = parseFloat(document.getElementById('sutSatisToplam').value) || 0;
    let m_lt = parseFloat(document.getElementById('sutMandiraLt').value) || 0; let m_fiyat = parseFloat(document.getElementById('sutMandiraFiyat').value) || 0;
    let p_lt = parseFloat(document.getElementById('sutPerakendeLt').value) || 0; let p_fiyat = parseFloat(document.getElementById('sutPerakendeFiyat').value) || 0;
    if (!v20TarihGecerli(tarih) || tarih>v21Today() || toplamLt <= 0 || [m_lt,m_fiyat,p_lt,p_fiyat].some(n=>!Number.isFinite(n)||n<0) || m_lt+p_lt>toplamLt) { alert("Lütfen tarih ve günlük toplam üretilen süt miktarını giriniz."); return; }
    const daily=milkForSale(tarih);
    if(daily.gross>toplamLt+1e-8)return alert('Sağım kayıtlarında '+v21Fmt(daily.gross)+' L var. Günlük toplam daha az olamaz.');
    if((m_lt>0&&!m_fiyat)||(p_lt>0&&!p_fiyat))return alert('Satılan miktar için litre fiyatını girin.');
    const ayrilan=v21Read('v21Milk').filter(r=>r.tarih===tarih).reduce((a,r)=>a+(Number(r.discard)||0),0);
    if(m_lt+p_lt+ayrilan>toplamLt+1e-8)return alert('Satış ile ayrılan süt ('+ayrilan+' L) toplam üretimi aşıyor.');
    let m_gelir = m_lt * m_fiyat; let p_gelir = p_lt * p_fiyat; let toplamGelir = m_gelir + p_gelir; let zayiat = toplamLt - (m_lt + p_lt);
    let kayitlar = JSON.parse(localStorage.getItem(APP_PREFIX + 'sutSatis')) || [];
    if(kayitlar.some(k=>k.tarih===tarih)){alert('Bu tarih için süt satış kaydı var. Düzeltmek için eski kaydı silin.');return;}
    kayitlar.push({ id: Date.now(), tarih, toplamLt, m_lt, m_fiyat, m_gelir, p_lt, p_fiyat, p_gelir, toplamGelir, zayiat });
    localStorage.setItem(APP_PREFIX + 'sutSatis', JSON.stringify(kayitlar));
    document.getElementById('sutSatisToplam').value = ''; document.getElementById('sutMandiraLt').value = ''; document.getElementById('sutPerakendeLt').value = ''; sutSatisListele();
    v21Refresh();
    bulutaYedekleZamanla();
}

function sutSatisListele() {
    let kayitlar = JSON.parse(localStorage.getItem(APP_PREFIX + 'sutSatis')) || [];
    let listeAlan = document.getElementById('sutSatisListesi'); let ozetAlan = document.getElementById('sutSatisOzetAlani');
    if (kayitlar.length === 0) { listeAlan.innerHTML = '<p style="text-align:center; color:#64748b; font-size:13px;">Henüz kaydedilmiş bir süt satışı bulunmuyor.</p>'; ozetAlan.style.display = 'none'; return; }
    kayitlar.sort((a, b) => new Date(b.tarih) - new Date(a.tarih));
    let genelToplamGelir = 0, genelToplamLt = 0;
    let tablo = document.createElement('table'); tablo.className = 'saglik-tablo'; tablo.style.minWidth = '650px';
    tablo.innerHTML = `<tr><th>Tarih</th><th>Üretim</th><th>Mandıra</th><th>Perakende</th><th>Toplam Gelir</th><th>İşlem</th></tr>`;
    kayitlar.forEach(k => {
        genelToplamGelir += k.toplamGelir; genelToplamLt += k.toplamLt;
        let tr = document.createElement('tr');
        tr.innerHTML = `<td>${new Date(k.tarih).toLocaleDateString('tr-TR')}</td><td><strong>${k.toplamLt} Lt</strong><br><span style="font-size:10.5px; color:#64748b;">Satılmayan: ${k.zayiat} Lt</span></td><td>${k.m_gelir.toLocaleString('tr-TR')} ₺<br><span style="font-size:10.5px; color:#64748b;">(${k.m_lt} Lt × ${k.m_fiyat} ₺)</span></td><td>${k.p_gelir.toLocaleString('tr-TR')} ₺<br><span style="font-size:10.5px; color:#64748b;">(${k.p_lt} Lt × ${k.p_fiyat} ₺)</span></td><td style="color:var(--brand); font-weight:700;">${k.toplamGelir.toLocaleString('tr-TR')} ₺</td><td></td>`;
        let silBtn = document.createElement('button'); silBtn.type = 'button'; silBtn.className = 'btn-kucuk-sil'; silBtn.textContent = 'Sil';
        silBtn.addEventListener('click', () => sutSatisSil(k.id));
        tr.querySelector('td:last-child').appendChild(silBtn); tablo.appendChild(tr);
    });
    listeAlan.innerHTML = ''; listeAlan.appendChild(tablo);
    ozetAlan.innerHTML = `<strong>Toplam Süt Satış Geliri:</strong> <span style="color:var(--brand); font-size:18px; font-weight:800;">${genelToplamGelir.toLocaleString('tr-TR')} ₺</span><br><span style="font-size:12px; color:#64748b;">Toplam İşlenen Süt: ${genelToplamLt} Lt</span>`;
    ozetAlan.style.display = 'block';
}

function sutSatisSil(id) {
    if (confirm("Bu süt satış kaydını silmek istediğinize emin misiniz?")) {
        let kayitlar = JSON.parse(localStorage.getItem(APP_PREFIX + 'sutSatis')) || [];
        kayitlar = kayitlar.filter(k => k.id !== id); localStorage.setItem(APP_PREFIX + 'sutSatis', JSON.stringify(kayitlar)); sutSatisListele();
        v21Refresh();
        bulutaYedekleZamanla();
    }
}

// ─── KISMİ KESİM, TRANSFER VE ZAYİAT (ARINMA KİLİDİ ENTEGRE) ────────────────
// Maliyet, hareketten önce paylaştırılır. Ayrılan grubun payı tekrar dağıtılmaz.
function giderDagilimi(g) {
    if(g.kategori==='Yem Alımı')return {};
    if(g.paylar)return g.paylar;
    const sayilar={};
    let n=0;
    for(let i=1;i<=patokSayisi;i++){
        if(g.patok && Number(g.patok)!==i)continue;
        if(!document.getElementById('p'+i+'_aktif')?.checked)continue;
        const count=patokHayvanSayisi(i);
        if(count>0){sayilar[i]=count;n+=count;}
    }
    for(const i in sayilar)sayilar[i]=sayilar[i]/n;
    return sayilar;
}
function giderHareketi(p,adet,hedef=null) {
    const key=APP_PREFIX+'giderler', giderler=guvenliJsonParse(localStorage.getItem(key),[]);
    if(!giderler.length)return;
    for(const g of giderler){
        if(g.kategori==='Yem Alımı')continue;
        const pay=giderDagilimi(g);
        if(!Object.keys(pay).length)continue;
        if(adet && pay[p]>0) {
            const payi=pay[p]*adet/patokHayvanSayisi(p);
            pay[p]=Math.max(0,pay[p]-payi);
            if(hedef)pay[hedef]=(pay[hedef]||0)+payi;
        }
        g.paylar=pay;
    }
    localStorage.setItem(key,JSON.stringify(giderler));
}
function yemUyarisi(p,once,son) {
    const kg=yemListesi.reduce((a,y)=>a+patokYemToplam(p,y.id),0);
    const fmt=n=>n.toLocaleString('tr-TR',{maximumFractionDigits:2});
    if(!son)return 'Patok '+p+' boş. Yem planı saklandı, stoktan düşüm durdu.';
    if(!kg)return 'Patok '+p+' için günlük yem planı girilmedi. Stoktan düşüm yapılmaz.';
    return 'Patok '+p+' · Günlük toplam '+fmt(kg)+' kg değişmedi. Saman dahil '+(once?fmt(kg/once)+' → ':'')+fmt(kg/son)+' kg/baş. Yem planını kontrol edin.';
}
function patokBirimMaliyetGetir(pId) {
    if(sonHesaplananPatoklar[pId])return sonHesaplananPatoklar[pId].guncelMaliyet;
    let finansSonucDiv = document.getElementById('finans_sonuc_p' + pId);
    if (finansSonucDiv && finansSonucDiv.getAttribute('data-guncel-maliyet')) {
        return parseFloat(finansSonucDiv.getAttribute('data-guncel-maliyet')) || 0;
    }
    const giderler=guvenliJsonParse(localStorage.getItem(APP_PREFIX+'giderler'),[]);
    const pay=document.getElementById('genelGiderDahilEt')?.checked && patokHayvanSayisi(pId)>0 ?
        giderler.reduce((sum,g)=>sum+Number(g.tutar)*(giderDagilimi(g)[pId]||0),0)/patokHayvanSayisi(pId):0;
    return (Number(document.getElementById('p'+pId+'_alisFiyati').value)||0)+yemBakiyesi(pId)+pay;
}

function patokuKesimeGonder(pId) {
    let s = parseFloat(document.getElementById('p' + pId + '_sayi').value) || 0;
    if (!Number.isSafeInteger(s)||s<=0) { alert("Bu patokta geçerli hayvan sayısı yok."); return; }

    // İlaç arınma süresi kilidi kontrolü
    let arinmalar = aktifArinmaKontrol(pId);
    if (arinmalar.length > 0) {
        let mesaj = "DİKKAT — İLAÇ ARINMA SÜRESİ DOLMADI!\n\n" +
            arinmalar.map(a => `• ${a.ilac}: ${a.kalan} gün kaldı (Bitiş: ${a.bitis})`).join('\n') +
            "\n\nYine de kesim işlemine devam etmek istiyor musunuz?";
        alert(mesaj.replace("Yine de kesim işlemine devam etmek istiyor musunuz?", "Kesim kaydı engellendi.")); return;
    }

    let ckg = parseFloat(document.getElementById('p' + pId + '_kg').value) || 0;
    let karkasRandiman = parseFloat(document.getElementById('p' + pId + '_karkasRandiman').value) || 55;
    let etFiyati = parseFloat(document.getElementById('guncelEtFiyati').value) || 0;

    const fire=Number(document.getElementById('p'+pId+'_fire').value);
    if(!(karkasRandiman>0 && karkasRandiman<=100 && fire>=0 && fire<100))return alert('Randıman ve fire oranlarını kontrol edin.');
    let tahminiKarkas = ckg * (karkasRandiman / 100) * (1-fire/100);
    let cMaliyet = patokBirimMaliyetGetir(pId);
    let toplamMaliyet = cMaliyet * s;

    document.getElementById('kesimModal_pId').value = pId;
    document.getElementById('kesimModal_islemTipi').value = 'patok_gonder';
    document.getElementById('kesimModal_hedefKayitId').value = '';
    document.getElementById('kesimModal_birimMaliyet').value = String(cMaliyet);

    document.getElementById('kesimModal_baslik').innerText = 'Patok ' + pId + ' · Kesime Gönder';
    document.getElementById('kesimModal_isim').value = 'Patok ' + pId + ' Kesim';
    document.getElementById('alan_isim').style.display = 'block';
    document.getElementById('kesimModal_tarih').value = v20YerelTarih(new Date());
    document.getElementById('kesimModal_sayi').value = s;
    document.getElementById('kesimModal_canli').value = ckg;
    document.getElementById('kesimModal_karkas').value = Number(tahminiKarkas.toFixed(8));
    document.getElementById('kesimModal_fiyat').value = etFiyati;
    document.getElementById('kesimModal_maliyet').value = (toplamMaliyet).toFixed(2);

    document.getElementById('lbl_sayi').innerText = "Kesilecek Sayı (Mevcut: " + s + ")";
    document.getElementById('lbl_maliyet').innerHTML = 'Toplam Maliyet (TL) <span style="font-size:10px; color:#64748b;">(Sayıya göre otomatik güncellenir)</span>';

    document.getElementById('kesimModal').style.display = 'flex';
}

function kesimModalSayiDegisti() {
    let islemTipi = document.getElementById('kesimModal_islemTipi').value;
    if (islemTipi !== 'patok_gonder') return;
    let birimMaliyet = parseFloat(document.getElementById('kesimModal_birimMaliyet').value) || 0;
    let sayi = parseFloat(document.getElementById('kesimModal_sayi').value) || 0;
    if (birimMaliyet > 0 && sayi > 0) {
        document.getElementById('kesimModal_maliyet').value = (birimMaliyet * sayi).toFixed(2);
    }
}

function yeniBagimsizKesimEkle() {
    document.getElementById('kesimModal_pId').value = '';
    document.getElementById('kesimModal_islemTipi').value = 'yeni';
    document.getElementById('kesimModal_hedefKayitId').value = '';
    document.getElementById('kesimModal_birimMaliyet').value = '';

    document.getElementById('kesimModal_baslik').innerText = 'Geçmiş Kesim Kaydı Ekle';
    document.getElementById('alan_isim').style.display = 'block';
    document.getElementById('kesimModal_isim').value = 'Bağımsız Kesim';
    document.getElementById('kesimModal_tarih').value = v20YerelTarih(new Date());

    ['sayi','canli','karkas','fiyat','maliyet'].forEach(id => document.getElementById('kesimModal_'+id).value = '');

    document.getElementById('lbl_sayi').innerText = "Hayvan Sayısı";
    document.getElementById('lbl_maliyet').innerHTML = 'Toplam Maliyet (TL) <span style="font-size:10px; color:#64748b;">(Kâr/zarar hesabı için)</span>';

    document.getElementById('kesimModal').style.display = 'flex';
}

function kesimeHayvanEkle(kayitId) {
    document.getElementById('kesimModal_pId').value='';
    const row=guvenliJsonParse(localStorage.getItem(APP_PREFIX+'kesimler'),[]).find(k=>String(k.id)===String(kayitId));
    document.getElementById('kesimModal_islemTipi').value = 'ekle';
    document.getElementById('kesimModal_hedefKayitId').value = kayitId;
    document.getElementById('kesimModal_birimMaliyet').value = '';

    document.getElementById('kesimModal_baslik').innerText = 'Kesilen Gruba Ek Hayvan Ekle';
    document.getElementById('alan_isim').style.display = 'none';

    document.getElementById('kesimModal_tarih').value = row?.tarih||v20YerelTarih(new Date());
    ['sayi','canli','karkas','fiyat','maliyet'].forEach(id => document.getElementById('kesimModal_'+id).value = '');

    document.getElementById('lbl_sayi').innerText = "Eklenecek Hayvan Sayısı";
    document.getElementById('lbl_maliyet').innerHTML = 'Bu Hayvanların Ek Maliyeti (TL)';

    document.getElementById('kesimModal').style.display = 'flex';
}

function kesimModalKaydet() {
    let islemTipi = document.getElementById('kesimModal_islemTipi').value;
    let hedefId = document.getElementById('kesimModal_hedefKayitId').value;
    let pId = document.getElementById('kesimModal_pId').value;

    let isim = document.getElementById('kesimModal_isim').value || "İsimsiz Kesim";
    let tarih = document.getElementById('kesimModal_tarih').value;
    let sayi = parseFloat(document.getElementById('kesimModal_sayi').value) || 0;
    let fiyat = parseFloat(document.getElementById('kesimModal_fiyat').value) || 0;
    let canli = parseFloat(document.getElementById('kesimModal_canli').value) || 0;
    let karkas = parseFloat(document.getElementById('kesimModal_karkas').value) || 0;
    let maliyet = parseFloat(document.getElementById('kesimModal_maliyet').value) || 0;

    if(!v20TarihGecerli(tarih)||tarih>v21Today())return alert('Kesim tarihi bugünden sonra olamaz.');
    if(!document.getElementById('kesimModal_maliyet').value || maliyet<0 || canli<0 || (canli>0 && karkas>canli) || ![karkas*sayi*fiyat,maliyet,canli].every(Number.isFinite))return alert('Maliyet, canlı kilo ve net karkas değerlerini kontrol edin.');
    if (islemTipi === 'patok_gonder' && tarih<document.getElementById('p'+pId+'_alisTarihi').value)return alert('Kesim tarihi alıştan önce olamaz.');
    if (islemTipi === 'patok_gonder' && (aktifArinmaKontrol(pId).length || aktifArinmaKontrol(pId,tarih).length)) return alert('Arınma süresi dolmadan kesim kaydı yapılamaz.');
    if (!Number.isInteger(sayi) || sayi <= 0 || karkas <= 0 || fiyat <= 0) { alert("Lütfen sayı, karkas ağırlığı ve fiyat bilgilerini eksiksiz giriniz."); return; }

    let kayitlar = JSON.parse(localStorage.getItem(APP_PREFIX + 'kesimler')) || [];
    let toplamKarkas = sayi * karkas;
    let ciro = Number((toplamKarkas * fiyat).toFixed(2));
    let kar = ciro - maliyet;

    if (islemTipi === 'yeni' || islemTipi === 'patok_gonder') {
        if (islemTipi === 'patok_gonder' && pId) {
            let sayiInput = document.getElementById('p' + pId + '_sayi');
            let mevcutSayi = parseFloat(sayiInput.value) || 0;
            if (sayi > mevcutSayi) {
                alert("Kesilecek hayvan sayısı patoktaki mevcut hayvan sayısından (" + mevcutSayi + ") fazla olamaz!");
                return;
            }
            const key=APP_PREFIX+'kupeler_p'+pId,tags=guvenliJsonParse(localStorage.getItem(key),[]);
            let removed=tags.slice();
            if(sayi!==mevcutSayi&&tags.length){const answer=prompt('Kesilen kayıtlı hayvanların küpelerini virgülle ayırın; kayıtsızlar için boş bırakın.\n'+tags.map(k=>k.kupeNo).join(', '));if(answer===null)return;const nums=answer.split(',').map(x=>x.trim().toLowerCase()).filter(Boolean);removed=tags.filter(k=>nums.includes(String(k.kupeNo).toLowerCase()));if(new Set(nums).size!==nums.length||removed.length!==nums.length||removed.length>sayi||sayi-removed.length>Math.max(0,mevcutSayi-tags.length))return alert('Küpe seçimi uyuşmuyor.');}
            giderHareketi(pId,sayi);
            localStorage.setItem(key,JSON.stringify(tags.filter(k=>!removed.includes(k))));v14Movement(pId,tarih);
            if(tarih!==v21Today())v14Movement(pId);
            kupeListele(pId);
            kayitlar.push({ id: Date.now(), isim, tarih, sayi, canli, karkas, fiyat, maliyet, toplamKarkas, ciro, kar, kupeler:removed,patok:pId });

            if(document.getElementById('p'+pId+'_birikmisYem').value==='')document.getElementById('p'+pId+'_birikmisYem').value=Number(yemBakiyesi(pId).toFixed(8));
            let kalanSayi = mevcutSayi - sayi;
            sayiInput.value = kalanSayi;
            if (kalanSayi === 0) {
                let aktifCheckbox = document.getElementById('p' + pId + '_aktif');
                if (aktifCheckbox) aktifCheckbox.checked = false;
                alert(`Patok ${pId} tamamen kesime gönderildi. (Patok pasif duruma alındı.)`);
            } else {
                alert('Kısmi kesim kaydedildi. '+kalanSayi+' baş kaldı.\n'+yemUyarisi(pId,mevcutSayi,kalanSayi));
            }
            hesapla();
        } else {
            kayitlar.push({ id: Date.now(), isim, tarih, sayi, canli, karkas, fiyat, maliyet, toplamKarkas, ciro, kar });
            alert("Kesim kaydı başarıyla eklendi!");
        }
    } else if (islemTipi === 'ekle') {
        let r = kayitlar.find(k => String(k.id) === String(hedefId));
        if (r) {
            if(tarih!==r.tarih)return alert('Farklı tarihli kesimi ayrı kaydedin.');
            let yeniSayi = r.sayi + sayi;
            let yeniMaliyet = r.maliyet + maliyet;
            let yeniToplamKarkas = r.toplamKarkas + toplamKarkas;
            let yeniCiro = r.ciro + ciro;

            r.sayi = yeniSayi;
            r.maliyet = yeniMaliyet;
            r.toplamKarkas = yeniToplamKarkas;
            r.ciro = yeniCiro;
            r.kar = yeniCiro - yeniMaliyet;

            r.karkas = parseFloat((yeniToplamKarkas / yeniSayi).toFixed(1));
            if (r.canli <= 0 || canli<=0) r.canli=0; else r.canli = parseFloat((((r.canli * (r.sayi - sayi)) + (canli * sayi)) / yeniSayi).toFixed(1));
            r.fiyat = parseFloat((yeniCiro / yeniToplamKarkas).toFixed(2));
            r.tarih = tarih;
            alert("Hayvanlar gruba dahil edildi.");
        }
    }

    localStorage.setItem(APP_PREFIX + 'kesimler', JSON.stringify(kayitlar));
    document.getElementById('kesimModal').style.display = 'none';
    kesimListele();
    bulutaYedekleZamanla();
}

function patokHareketAc(pId) {
    let s = parseFloat(document.getElementById('p' + pId + '_sayi').value) || 0;
    document.getElementById('hareketModal_kg').value = '';
    document.getElementById('hareketModal_alis').value = '';
    document.getElementById('hareketModal_pId').value = pId;
    document.getElementById('hareketModal_baslik').innerText = `Patok ${pId} · Hayvan hareketi (${s} baş)`;
    document.getElementById('hareketModal_sayi').value = 1;
    document.getElementById('hareketModal_tarih').value = v20YerelTarih(new Date());
    document.getElementById('hareketModal_neden').value = '';

    let hedefSelect = document.getElementById('hareketModal_hedefPatok');
    hedefSelect.innerHTML = '';
    for (let i = 1; i <= patokSayisi; i++) {
        if (i !== pId) {
            let opt = document.createElement('option');
            opt.value = i;
            let hedefSayi = parseFloat(document.getElementById('p' + i + '_sayi').value) || 0;
            opt.text = `Patok ${i} (Mevcut: ${hedefSayi} Baş)`;
            hedefSelect.appendChild(opt);
        }
    }

    const tip = document.getElementById('hareketModal_tip');
    tip.querySelector('[value="transfer"]').disabled = s <= 0 || hedefSelect.options.length === 0;
    tip.querySelector('[value="zayiat"]').disabled = s <= 0;
    tip.value = 'giris';
    hareketTipDegisti();
    hareketKayipGuncelle();
    document.getElementById('hareketModal').style.display = 'flex';
}

function hareketTipDegisti() {
    let tip = document.getElementById('hareketModal_tip').value;
    const count = document.getElementById('hareketModal_sayi');
    const pId = Number(document.getElementById('hareketModal_pId').value);
    if (tip === 'giris') count.removeAttribute('max');
    else count.max = patokHayvanSayisi(pId);
    document.getElementById('hareketModal_girisAlani').hidden = tip !== 'giris';
    document.getElementById('hareketModal_transferAlani').style.display = (tip === 'transfer') ? 'block' : 'none';
    document.getElementById('hareketModal_zayiatAlani').style.display = (tip === 'zayiat') ? 'block' : 'none';
}

function hareketKayipGuncelle() {
    let pId = parseInt(document.getElementById('hareketModal_pId').value);
    let adet = parseFloat(document.getElementById('hareketModal_sayi').value) || 0;
    if (!pId || adet <= 0) return;
    let birimMaliyet = patokBirimMaliyetGetir(pId);
    document.getElementById('hareketModal_kayip').value = (birimMaliyet * adet).toFixed(2);
}

function hareketModalKaydet() {
    let pId = parseInt(document.getElementById('hareketModal_pId').value);
    let tip = document.getElementById('hareketModal_tip').value;
    let adet = parseFloat(document.getElementById('hareketModal_sayi').value) || 0;
    let tarih = document.getElementById('hareketModal_tarih').value;

    if(!v20TarihGecerli(tarih)||tarih>v21Today())return alert('Geçerli bir işlem tarihi girin.');
    let kaynakSayiEl = document.getElementById('p' + pId + '_sayi');
    let kaynakSayi = parseFloat(kaynakSayiEl.value) || 0;

    if(tip!=='giris'&&tarih<document.getElementById('p'+pId+'_alisTarihi').value)return alert('Çıkış tarihi alıştan önce olamaz.');
    if (tip === 'giris') {
        if (patokAlisKaydet(pId, adet, tarih)) document.getElementById('hareketModal').style.display = 'none';
        return;
    }

    if (!Number.isInteger(adet) || adet <= 0 || adet > kaynakSayi) {
        alert("Geçerli bir hayvan sayısı giriniz (1 ile " + kaynakSayi + " arası).");
        return;
    }

    if (tip === 'transfer') {
        let hedefSelect = document.getElementById('hareketModal_hedefPatok');
        if (!hedefSelect.value) { alert("Transfer edilecek başka patok yok! Önce yeni bir patok ekleyin."); return; }
        let hedefId = parseInt(hedefSelect.value);
        if(!Number.isInteger(hedefId)||hedefId<1||hedefId>patokSayisi)return alert('Hedef patoku kontrol edin.');
        let hedefSayiEl = document.getElementById('p' + hedefId + '_sayi');
        let hedefSayi = parseFloat(hedefSayiEl.value) || 0;

        let kaynakKg = parseFloat(document.getElementById('p' + pId + '_kg').value) || 0;
        let hedefKg  = parseFloat(document.getElementById('p' + hedefId + '_kg').value) || 0;

        if (hedefId === pId) return alert('Aynı patoğa transfer yapılamaz.');
        const sourceKey=APP_PREFIX+'kupeler_p'+pId, targetKey=APP_PREFIX+'kupeler_p'+hedefId;
        const source=guvenliJsonParse(localStorage.getItem(sourceKey),[]), target=guvenliJsonParse(localStorage.getItem(targetKey),[]);
        let tasinan=source.slice();
        if(source.length && adet!==kaynakSayi){
            const yanit=prompt('Taşınan küpeleri virgülle ayırın. Küpesiz hayvanlar için boş bırakın.\n'+source.map(r=>r.kupeNo).join(', '));
            if(yanit===null)return;
            const secim=yanit.split(',').map(x=>x.trim().toLowerCase()).filter(Boolean);
            tasinan=source.filter(r=>secim.includes(String(r.kupeNo).toLowerCase()));
            if(tasinan.length!==secim.length||tasinan.length>adet||adet-tasinan.length>kaynakSayi-source.length)return alert('Küpe seçimi hayvan sayısıyla uyuşmuyor.');
        }
        if (tasinan.some(k=>target.some(t=>String(t.kupeNo).toLowerCase()===String(k.kupeNo).toLowerCase()))) return alert('Hedefte aynı küpe numarası var.');
        giderHareketi(pId,adet,hedefId);
        const kaynakYem=yemBakiyesi(pId), hedefYem=yemBakiyesi(hedefId);
        document.getElementById('p'+pId+'_birikmisYem').value=Number(kaynakYem.toFixed(8));
        document.getElementById('p'+hedefId+'_birikmisYem').value=Number(((kaynakYem*adet+hedefYem*hedefSayi)/(adet+hedefSayi)).toFixed(8));
        if(!hedefSayi)for(const alan of ['alisTarihi','hedef','artis','aylikArtis','fire','karkasRandiman']){
            document.getElementById('p'+hedefId+'_'+alan).value=document.getElementById('p'+pId+'_'+alan).value;
        }
        for (const alan of ['alisFiyati','alisKg']) {
            const a=document.getElementById('p'+pId+'_'+alan), b=document.getElementById('p'+hedefId+'_'+alan);
            b.value=((hedefSayi*(Number(b.value)||0)+adet*(Number(a.value)||0))/(hedefSayi+adet)).toFixed(2);
        }
        if (tasinan.length) { localStorage.setItem(targetKey,JSON.stringify(target.concat(tasinan))); localStorage.setItem(sourceKey,JSON.stringify(source.filter(k=>!tasinan.includes(k)))); }
        const health=guvenliJsonParse(localStorage.getItem(APP_PREFIX+'saglik'),[]);
        const copied=health.filter(k=>String(k.patok)===String(pId)).map((k,i)=>({...k,id:Date.now()+i,patok:String(hedefId)}));
        localStorage.setItem(APP_PREFIX+'saglik',JSON.stringify((adet===kaynakSayi ? health.map(k=>String(k.patok)===String(pId)?{...k,patok:String(hedefId)}:k) : health.concat(copied))));
        let yeniHedefSayi = hedefSayi + adet;
        if (kaynakKg > 0) {
            let yeniHedefKg = (hedefSayi > 0 && hedefKg > 0)
                ? (((hedefSayi * hedefKg) + (adet * kaynakKg)) / yeniHedefSayi)
                : kaynakKg;
            localStorage.removeItem(APP_PREFIX+'p'+hedefId+'_kg_tam');
            document.getElementById('p' + hedefId + '_kg').value = Number(yeniHedefKg.toFixed(2));
        }

        v14Movement(pId);v14Movement(hedefId);
        if(tarih!==v21Today()){v14Movement(pId,tarih);v14Movement(hedefId,tarih);}
        let kalanKaynakSayi = kaynakSayi - adet;
        kaynakSayiEl.value = kalanKaynakSayi;
        hedefSayiEl.value = yeniHedefSayi;

        let hedefAktif = document.getElementById('p' + hedefId + '_aktif');
        if (hedefAktif) hedefAktif.checked = true;
        if (kalanKaynakSayi === 0) {
            let kaynakAktif = document.getElementById('p' + pId + '_aktif');
            if (kaynakAktif) kaynakAktif.checked = false;
        }

        hesapla();
        saglikListele(); kupeListele(pId); kupeListele(hedefId);
        alert(`Patok ${pId}'den ${adet} baş hayvan Patok ${hedefId}'ye aktarıldı.\n${yemUyarisi(pId,kaynakSayi,kalanKaynakSayi)}\n${yemUyarisi(hedefId,hedefSayi,yeniHedefSayi)}`);
    } else if (tip === 'zayiat') {
        const key=APP_PREFIX+'kupeler_p'+pId;
        const tags=guvenliJsonParse(localStorage.getItem(key),[]);
        let removed=[];
        if(tags.length && adet===kaynakSayi) removed=tags.slice();
        else if(tags.length) {
            const answer=prompt('Ölen kayıtlı hayvanların küpe numaralarını virgülle ayırın. Kayıtsız hayvanlar için boş bırakın.\n'+tags.map(k=>k.kupeNo).join(', '));
            if(answer===null) return;
            const nums=answer.split(',').map(x=>x.trim().toLowerCase()).filter(Boolean);
            removed=tags.filter(k=>nums.includes(String(k.kupeNo).toLowerCase()));
            if(new Set(nums).size!==nums.length||removed.length!==nums.length||removed.length>adet||adet-removed.length>Math.max(0,kaynakSayi-tags.length)) return alert('Küpe seçimi hayvan sayısıyla uyuşmuyor.');
        }
        let neden = document.getElementById('hareketModal_neden').value.trim() || "Belirtilmedi";
        let kayip = parseFloat(document.getElementById('hareketModal_kayip').value) || 0;
        let canliKg = parseFloat(document.getElementById('p' + pId + '_kg').value) || 0;

        let zayiatlar = JSON.parse(localStorage.getItem(APP_PREFIX + 'zayiatlar')) || [];
        if(kayip<0||!Number.isFinite(kayip))return alert('Kayıp tutarını kontrol edin.');
        giderHareketi(pId,adet);
        if(tarih!==v21Today())v14Movement(pId,tarih);
        document.getElementById('p'+pId+'_birikmisYem').value=Number(yemBakiyesi(pId).toFixed(8));
        zayiatlar.push({ id: Date.now(), patok: pId, tarih: tarih || v20YerelTarih(new Date()), sayi: adet, canliKg, neden, kayip, kupeler: removed });
        localStorage.setItem(key,JSON.stringify(tags.filter(k=>!removed.includes(k))));
        kupeListele(pId);
        localStorage.setItem(APP_PREFIX + 'zayiatlar', JSON.stringify(zayiatlar));

        v14Movement(pId);
        let kalanSayi = kaynakSayi - adet;
        kaynakSayiEl.value = kalanSayi;
        if (kalanSayi === 0) {
            let kaynakAktif = document.getElementById('p' + pId + '_aktif');
            if (kaynakAktif) kaynakAktif.checked = false;
        }

        hesapla();
        zayiatListele();
        alert(`Patok ${pId}'den ${adet} baş zayiat kaydı işlendi.\n${yemUyarisi(pId,kaynakSayi,kalanSayi)}`);
    }

    document.getElementById('hareketModal').style.display = 'none';
    bulutaYedekleZamanla();
}

function patokAlisKaydet(pId, adet, tarih) {
    const kg = Number(document.getElementById('hareketModal_kg').value);
    const fiyatInput = document.getElementById('hareketModal_alis');
    const fiyat = stokSayi(fiyatInput.value);
    const sayi = patokHayvanSayisi(pId);
    const toplam = sayi + adet;
    if (!Number.isSafeInteger(adet) || adet <= 0 || !Number.isSafeInteger(toplam) ||
        !Number.isFinite(kg) || kg <= 0 || fiyat === null || !Number.isFinite(fiyat * adet) ||
        !v20TarihGecerli(tarih) || tarih > v20YerelTarih(new Date())) {
        alert('Hayvan sayısını, ortalama kiloyu, fiyatı ve bugünü aşmayan giriş tarihini kontrol edin.');
        return false;
    }

    giderHareketi(pId,0);
    localStorage.removeItem(APP_PREFIX+'p'+pId+'_kg_tam');
    if(sayi)document.getElementById('p'+pId+'_birikmisYem').value=Number(yemBakiyesi(pId).toFixed(8));
    for (const [alan, yeniDeger] of Object.entries({ kg, alisKg: kg, alisFiyati: fiyat, birikmisYem: 0 })) {
        const el = document.getElementById('p' + pId + '_' + alan);
        const onceki = stokSayi(el.value);
        el.value = (sayi && onceki !== null && (alan !== 'kg' && alan !== 'alisKg' || onceki > 0))
            ? (onceki * (sayi / toplam) + yeniDeger * (adet / toplam)).toFixed(2)
            : yeniDeger;
    }
    document.getElementById('p' + pId + '_sayi').value = toplam;
    document.getElementById('p' + pId + '_aktif').checked = true;
    if (!sayi) document.getElementById('p' + pId + '_alisTarihi').value = tarih;
    v14Movement(pId, tarih);
    if (tarih !== v20YerelTarih(new Date())) v14Movement(pId);

    const key = APP_PREFIX + 'patokHareketleri';
    const rows = guvenliJsonParse(localStorage.getItem(key), []);
    rows.push({ id: crypto.randomUUID(), tarih, patok: pId, adet, kg, fiyat });
    localStorage.setItem(key, JSON.stringify(rows));
    hesapla();
    alert(yemUyarisi(pId,sayi,toplam));
    return true;
}

function patokHareketRaporu() {
    const target = document.getElementById('patokHareketRaporu');
    if (!target) return;
    const kayıtlar = guvenliJsonParse(localStorage.getItem(APP_PREFIX + 'patokHareketleri'), []);
    const rows = kayıtlar.filter(row => row && v20TarihGecerli(row.tarih));
    const table = rows.slice().sort((a, b) => String(b.tarih).localeCompare(String(a.tarih)))
        .map(row => `<tr><td>${escapeHTML(row.tarih)}</td><td>${escapeHTML(row.patok)}</td><td>${escapeHTML(row.adet)}</td><td>${escapeHTML(row.kg)}</td><td>${paraFormat(Number(row.fiyat) || 0)} ₺</td></tr>`).join('');
    target.innerHTML = '<h3>Hayvan girişleri</h3>' + (table
        ? '<div class="hareket-tablosu"><table class="saglik-tablo"><tr><th>Tarih</th><th>Patok</th><th>Baş</th><th>Kg/baş</th><th>TL/baş</th></tr>' + table + '</table></div>'
        : '<p>Henüz hayvan giriş kaydı yok.</p>');
}

function zayiatListele() {
    let kayitlar = JSON.parse(localStorage.getItem(APP_PREFIX + 'zayiatlar')) || [];
    let listeAlan = document.getElementById('zayiatListesiAlani');
    let ozetAlan = document.getElementById('zayiatOzetAlani');
    if (!listeAlan || !ozetAlan) return;

    if (kayitlar.length === 0) {
        listeAlan.innerHTML = '<p style="text-align:center; color:#64748b; font-size:13px;">Kayıtlı zayiat/ölüm bulunmuyor.</p>';
        ozetAlan.style.display = 'none';
        return;
    }

    kayitlar.sort((a, b) => new Date(b.tarih) - new Date(a.tarih));
    let toplamBas = 0, toplamKayip = 0;

    let tablo = document.createElement('table');
    tablo.className = 'saglik-tablo';
    tablo.style.minWidth = '550px';
    tablo.innerHTML = `<tr><th>Tarih</th><th>Patok</th><th>Adet</th><th>Neden</th><th>Tahmini Kayıp</th><th>İşlem</th></tr>`;

    kayitlar.forEach(z => {
        toplamBas += z.sayi;
        toplamKayip += (parseFloat(z.kayip) || 0);
        let tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${new Date(z.tarih).toLocaleDateString('tr-TR')}</td>
            <td><strong>P-${escapeHTML(String(z.patok))}</strong></td>
            <td><strong>${z.sayi} Baş</strong></td>
            <td>${escapeHTML(z.neden)}</td>
            <td style="color:var(--red); font-weight:700;">-${(parseFloat(z.kayip) || 0).toLocaleString('tr-TR')} ₺</td>
            <td></td>
        `;
        let silBtn = document.createElement('button');
        silBtn.type = 'button'; silBtn.className = 'btn-kucuk-sil'; silBtn.textContent = 'Sil';
        silBtn.addEventListener('click', () => zayiatSil(z.id));
        tr.querySelector('td:last-child').appendChild(silBtn);
        tablo.appendChild(tr);
    });

    listeAlan.innerHTML = '';
    listeAlan.appendChild(tablo);
    ozetAlan.innerHTML = `<div class="uyari-kirmizi" style="margin-top:0;">Toplam Zayiat: <strong>${toplamBas} Baş</strong> · Tahmini Maddi Kayıp: <strong>-${toplamKayip.toLocaleString('tr-TR')} ₺</strong></div>`;
    ozetAlan.style.display = 'block';
}

function zayiatSil(id) {
    if (!confirm("Yalnızca zayiat raporu silinir. Hayvan sayısı, küpeler ve gider dağılımı geri alınmaz. Devam edilsin mi?")) return;
    let kayitlar = JSON.parse(localStorage.getItem(APP_PREFIX + 'zayiatlar')) || [];
    kayitlar = kayitlar.filter(z => z.id !== id);
    localStorage.setItem(APP_PREFIX + 'zayiatlar', JSON.stringify(kayitlar));
    zayiatListele();
    bulutaYedekleZamanla();
}

function kesimListele() {
    let kayitlar = JSON.parse(localStorage.getItem(APP_PREFIX + 'kesimler')) || [];
    let listeAlan = document.getElementById('kesimListesiAlani');
    let ozetAlan = document.getElementById('kesimOzetAlani');

    let kpiKar  = document.getElementById('kpiKesimKar');
    let kpiAdet = document.getElementById('kpiKesimAdet');

    if (kayitlar.length === 0) {
        listeAlan.innerHTML = '<p style="text-align:center; color:#64748b; font-size:13px;">Sistemde henüz kayıtlı bir kesim bulunmuyor.</p>';
        ozetAlan.style.display = 'none';
        if (kpiKar) { kpiKar.innerText = '0 ₺'; kpiKar.className = 'kpi-value kpi-green'; }
        if (kpiAdet) kpiAdet.innerText = '0 baş kesildi';
        return;
    }

    kayitlar.sort((a, b) => new Date(b.tarih) - new Date(a.tarih));

    let toplamCiroHesabi = 0, toplamKarHesabi = 0, toplamHayvan = 0;

    let tablo = document.createElement('table');
    tablo.className = 'saglik-tablo';
    tablo.style.minWidth = '740px';
    tablo.innerHTML = `<tr><th>Grup Adı</th><th>Tarih</th><th>Sayı & Kilo</th><th>Finansal Sonuç</th><th>İşlemler</th></tr>`;

    kayitlar.forEach(k => {
        toplamCiroHesabi += k.ciro;
        toplamKarHesabi += k.kar;
        toplamHayvan += k.sayi;

        let karRenk = k.kar >= 0 ? 'var(--brand)' : 'var(--red)';
        let isaret = k.kar >= 0 ? '+' : '';

        let tr = document.createElement('tr');
        tr.innerHTML = `
            <td><strong>${escapeHTML(k.isim)}</strong></td>
            <td>${new Date(k.tarih).toLocaleDateString('tr-TR')}</td>
            <td style="line-height:1.45;">
                <span style="color:var(--blue); font-weight:700;">${k.sayi} Baş</span><br>
                <span style="font-size:11px; color:#64748b;">Ort. Karkas: ${k.karkas.toFixed(1)} kg · ${k.fiyat.toLocaleString('tr-TR')} ₺/kg</span>
            </td>
            <td style="line-height:1.45;">
                <span style="font-size:11px; color:#64748b;">Ciro: ${k.ciro.toLocaleString('tr-TR')} ₺</span><br>
                <span style="font-weight:700; color:${karRenk}; font-size:13px;">Net: ${isaret}${k.kar.toLocaleString('tr-TR')} ₺</span>
            </td>
            <td style="display:flex; flex-direction:column; gap:5px;"></td>
        `;

        let tdIslem = tr.querySelector('td:last-child');

        let waBtn = document.createElement('button');
        waBtn.type = 'button'; waBtn.className = 'btn-kucuk-yesil'; waBtn.textContent = 'WhatsApp';
        waBtn.addEventListener('click', () => kesimWhatsAppPaylas(k.id));
        tdIslem.appendChild(waBtn);

        let ekleBtn = document.createElement('button');
        ekleBtn.type = 'button'; ekleBtn.className = 'btn-kucuk-mor'; ekleBtn.textContent = '+ Hayvan Ekle';
        ekleBtn.addEventListener('click', () => kesimeHayvanEkle(k.id));
        tdIslem.appendChild(ekleBtn);

        let silBtn = document.createElement('button');
        silBtn.type = 'button'; silBtn.className = 'btn-kucuk-sil'; silBtn.textContent = 'Kaydı Sil';
        silBtn.addEventListener('click', () => kesimSil(k.id));
        tdIslem.appendChild(silBtn);

        tablo.appendChild(tr);
    });

    listeAlan.innerHTML = '';
    listeAlan.appendChild(tablo);

    if (kpiKar) {
        kpiKar.innerText = (toplamKarHesabi >= 0 ? '+' : '') + paraFormat(toplamKarHesabi) + ' ₺';
        kpiKar.className = 'kpi-value ' + (toplamKarHesabi >= 0 ? 'kpi-green' : 'kpi-red');
    }
    if (kpiAdet) kpiAdet.innerText = toplamHayvan + ' baş kesildi';

    let kRenk = toplamKarHesabi >= 0 ? 'var(--brand)' : 'var(--red)';
    ozetAlan.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
            <div>
                <div style="font-size:12px; color:#64748b;">Toplam Kesilen: <strong style="color:var(--blue);">${toplamHayvan} Baş</strong></div>
                <div style="font-size:13px; margin-top:2px;">Toplam Ciro: <strong>${toplamCiroHesabi.toLocaleString('tr-TR')} ₺</strong></div>
            </div>
            <div style="text-align:right;">
                <div style="font-size:11px; color:#64748b; text-transform:uppercase; font-weight:700;">Toplam Net Kâr</div>
                <div style="color:${kRenk}; font-size:20px; font-weight:800;">${toplamKarHesabi >= 0 ? '+' : ''}${toplamKarHesabi.toLocaleString('tr-TR')} ₺</div>
            </div>
        </div>
    `;
    ozetAlan.style.display = 'block';
}

function kesimSil(id) {
    if (confirm("Bu işlem yalnızca kesim raporunu siler. Hayvan sayısı, küpeler ve gider dağılımı geri alınmaz. Devam edilsin mi?")) {
        let kayitlar = JSON.parse(localStorage.getItem(APP_PREFIX + 'kesimler')) || [];
        kayitlar = kayitlar.filter(k => k.id !== id);
        localStorage.setItem(APP_PREFIX + 'kesimler', JSON.stringify(kayitlar));
        kesimListele();
        bulutaYedekleZamanla();
    }
}


// ═══════════════════════════════════════════════════════════════════════════
// RASYON ŞABLONLARI (DÖNEMLİK HAZIR REÇETELER)
// ═══════════════════════════════════════════════════════════════════════════
const VARSAYILAN_SABLONLAR = [
    { id: 'sablon_baslangic', ad: 'Başlangıç (350 kg)', yemler: { arpa: 2.5, yem: 4.5, saman: 2.5, katki: 0.15 } },
    { id: 'sablon_gelistirme', ad: 'Geliştirme (420 kg)', yemler: { arpa: 3.5, yem: 5.0, saman: 2.2, katki: 0.15 } },
    { id: 'sablon_bitirme', ad: 'Bitirme (480+ kg)', yemler: { arpa: 4.5, yem: 5.5, saman: 2.0, katki: 0.2 } }
];

let rasyonSablonlari = [];

function sablonlariYukle() {
    let kayitli = guvenliJsonParse(localStorage.getItem(APP_PREFIX + 'rasyonSablonlari'), null);
    if (Array.isArray(kayitli) && kayitli.length > 0) {
        rasyonSablonlari = kayitli;
    } else {
        rasyonSablonlari = JSON.parse(JSON.stringify(VARSAYILAN_SABLONLAR));
        localStorage.setItem(APP_PREFIX + 'rasyonSablonlari', JSON.stringify(rasyonSablonlari));
    }
}

function sablonDropdownGuncelle(pId) {
    let sel = document.getElementById('sablon_sec_' + pId);
    if (!sel) return;
    let onceki = sel.value;
    sel.innerHTML = '<option value="">— Rasyon Şablonu Seç —</option>';
    rasyonSablonlari.forEach(s => {
        let opt = document.createElement('option');
        opt.value = s.id;
        opt.text = s.ad;
        sel.appendChild(opt);
    });
    if (onceki && rasyonSablonlari.some(s => s.id === onceki)) sel.value = onceki;
}

function tumSablonDropdownlariniGuncelle() {
    for (let i = 1; i <= patokSayisi; i++) sablonDropdownGuncelle(i);
}

function sablonUygula(pId) {
    let sel = document.getElementById('sablon_sec_' + pId);
    if (!sel || !sel.value) { alert("Lütfen uygulamak için bir rasyon şablonu seçin."); return; }
    let sablon = rasyonSablonlari.find(s => s.id === sel.value);
    if (!sablon) return;
    if (!patokHayvanSayisi(pId)) return alert('Önce hayvan sayısını girin.');

    yemListesi.forEach(y => {
        let el = document.getElementById('p' + pId + '_hb_' + y.id);
        if (el) {
            let val = (sablon.yemler && sablon.yemler[y.id] !== undefined) ? sablon.yemler[y.id] : '';
            el.value = val === '' ? '' : Number((Number(val) * patokHayvanSayisi(pId)).toFixed(6));
        }
    });
    hesapla();
    tumPatokYemGirdileriniYenile();
    alert(`"${sablon.ad}" şablonu Patok ${pId}'ye uygulandı.`);
}

function sablonKaydet(pId) {
    let ad = prompt("Bu patoğun mevcut rasyonunu şablon olarak kaydetmek için ad girin (Örn: Bitirme Özel):");
    if (!ad || !ad.trim()) return;
    let yemler = {};
    let doluVar = false;
    yemListesi.forEach(y => {
        let val = patokYemHayvanBasi(pId, y.id);
        if (val > 0) { yemler[y.id] = val; doluVar = true; }
    });
    if (!doluVar) { alert("Şablon kaydetmek için patokta en az bir yem miktarı girili olmalıdır."); return; }

    let yeniId = 'sablon_' + Date.now();
    rasyonSablonlari.push({ id: yeniId, ad: ad.trim().slice(0, 60), yemler });
    localStorage.setItem(APP_PREFIX + 'rasyonSablonlari', JSON.stringify(rasyonSablonlari));
    tumSablonDropdownlariniGuncelle();
    let sel = document.getElementById('sablon_sec_' + pId);
    if (sel) sel.value = yeniId;
    bulutaYedekleZamanla();
    alert(`"${ad.trim()}" şablonu kaydedildi!`);
}

function sablonSil(pId) {
    let sel = document.getElementById('sablon_sec_' + pId);
    if (!sel || !sel.value) { alert("Silmek için önce listeden bir şablon seçin."); return; }
    let sablon = rasyonSablonlari.find(s => s.id === sel.value);
    if (!sablon) return;
    if (!confirm(`"${sablon.ad}" şablonunu silmek istediğinize emin misiniz?`)) return;
    rasyonSablonlari = rasyonSablonlari.filter(s => s.id !== sablon.id);
    localStorage.setItem(APP_PREFIX + 'rasyonSablonlari', JSON.stringify(rasyonSablonlari));
    tumSablonDropdownlariniGuncelle();
    bulutaYedekleZamanla();
}


// ═══════════════════════════════════════════════════════════════════════════
// KÜPE BAZLI BİREYSEL HAYVAN KARTI (PATOK İÇİ ALT LİSTE)
// ═══════════════════════════════════════════════════════════════════════════
function kupeKaydet(pId) {
    let kupeNo = document.getElementById('kupe_no_' + pId).value.trim();
    let alisKg = parseFloat(document.getElementById('kupe_alisKg_' + pId).value) || 0;
    let sonKg  = parseFloat(document.getElementById('kupe_sonKg_' + pId).value) || 0;
    let durum  = document.getElementById('kupe_durum_' + pId).value;
    let not    = document.getElementById('kupe_not_' + pId).value.trim();

    if(v21Active().some(c=>sameTag(c.kupe,kupeNo)))return alert('Bu küpe damızlıkta aktif. Önce sürü kaydını kontrol edin.');
    if(kupeNo.length>40||alisKg<0||sonKg<0)return alert('Küpe en fazla 40 karakter olmalı. Kilo negatif olamaz.');
    if (!kupeNo) { alert("Lütfen Küpe No giriniz."); return; }

    for(let i=1;i<=patokSayisi;i++) if(i!==pId && guvenliJsonParse(localStorage.getItem(APP_PREFIX+'kupeler_p'+i),[]).some(k=>k.kupeNo.toLowerCase()===kupeNo.toLowerCase())) return alert('Bu küpe başka patokta kayıtlı.');
    let kayitlar = guvenliJsonParse(localStorage.getItem(APP_PREFIX + 'kupeler_p' + pId), []);
    let idx = kayitlar.findIndex(k => k.kupeNo.toLowerCase() === kupeNo.toLowerCase());
    if(idx<0 && kayitlar.length>=patokHayvanSayisi(pId))return alert('Küpe sayısı hayvan sayısını aşamaz. Önce patok sayısını kontrol edin.');
    const old=idx>=0?kayitlar[idx]:{};
    if(idx>=0&&String(v21El('kupe_no_'+pId).getAttribute?.('data-edit')||'')!==String(old.id))return alert('Bu küpe kayıtlı. Karttan Düzenle’yi seçin.');
    const unit=tagInputs(pId);
    if(!unit)return;
    let yeniKayit = {...old,...unit,
        id: idx > -1 ? kayitlar[idx].id : Date.now(),
        kupeNo: kupeNo.slice(0, 40),
        alisKg,
        sonKg,
        durum,
        not: not.slice(0, 150),
        guncelleme: v20YerelTarih(new Date())
    };

    if (idx > -1) kayitlar[idx] = yeniKayit;
    else kayitlar.push(yeniKayit);

    localStorage.setItem(APP_PREFIX + 'kupeler_p' + pId, JSON.stringify(kayitlar));
    clearTag(pId);
    document.getElementById('kupe_no_' + pId).value = '';
    document.getElementById('kupe_alisKg_' + pId).value = '';
    document.getElementById('kupe_sonKg_' + pId).value = '';
    document.getElementById('kupe_not_' + pId).value = '';
    document.getElementById('kupe_durum_' + pId).value = 'Normal';

    kupeListele(pId);
    bulutaYedekleZamanla();
}

function kupeDuzenle(pId, id) {
    let kayitlar = guvenliJsonParse(localStorage.getItem(APP_PREFIX + 'kupeler_p' + pId), []);
    let k = kayitlar.find(item => item.id === id);
    if (!k) return;
    v21El('kupe_no_'+pId).setAttribute('data-edit',String(k.id));
    v21El('kupe_no_'+pId).readOnly=true;
    for(const key of tagKeys)v21El(key+'_'+pId).value=k[key]??'';
    v21El('cancelTag_'+pId).hidden=false;
    document.getElementById('kupe_no_' + pId).value = k.kupeNo || '';
    document.getElementById('kupe_alisKg_' + pId).value = k.alisKg || '';
    document.getElementById('kupe_sonKg_' + pId).value = k.sonKg || '';
    document.getElementById('kupe_durum_' + pId).value = k.durum || 'Normal';
    document.getElementById('kupe_not_' + pId).value = k.not || '';
}

function kupeSil(pId, id) {
    if (!confirm("Bu küpe kaydını silmek istediğinize emin misiniz?")) return;
    let kayitlar = guvenliJsonParse(localStorage.getItem(APP_PREFIX + 'kupeler_p' + pId), []);
    kayitlar = kayitlar.filter(k => k.id !== id);
    localStorage.setItem(APP_PREFIX + 'kupeler_p' + pId, JSON.stringify(kayitlar));
    kupeListele(pId);
    bulutaYedekleZamanla();
}

function kupeListele(pId) {
    let kayitlar = guvenliJsonParse(localStorage.getItem(APP_PREFIX + 'kupeler_p' + pId), []);
    let ozetDiv = document.getElementById('kupe_ozet_p' + pId);
    let listeDiv = document.getElementById('kupe_liste_p' + pId);
    if (!ozetDiv || !listeDiv) return;
    dispatchRender(pId);

    if (kayitlar.length === 0) {
        ozetDiv.innerHTML = '<div style="font-size:12px; color:var(--text-muted);">Bu patokta henüz bireysel küpe kaydı yok. Geri kalan veya takip gerektiren hayvanları küpe numarasıyla ekleyebilirsiniz.</div>';
        listeDiv.innerHTML = '';
        return;
    }

    let patokOrtKg = parseFloat(document.getElementById('p' + pId + '_kg')?.value) || 0;
    let kilolular = kayitlar.filter(k => (Number(k.sonKg) || 0) > 0);
    let kupeOrtKg = kilolular.length > 0 ? (kilolular.reduce((a, b) => a + Number(b.sonKg), 0) / kilolular.length) : patokOrtKg;
    let hastaSayisi = kayitlar.filter(k => k.durum === 'Takip/Hasta').length;
    let geriSayisi = kayitlar.filter(k => k.durum === 'Geri Kalan' || (kupeOrtKg > 0 && k.sonKg > 0 && k.sonKg < kupeOrtKg * 0.90)).length;

    ozetDiv.innerHTML = `
        <div class="metric-grid-3">
            <div class="metric-box"><div class="metric-box-label">Kayıtlı Küpe</div><div class="metric-box-val">${kayitlar.length} Baş</div></div>
            <div class="metric-box"><div class="metric-box-label">Küpe Ort. Kg</div><div class="metric-box-val" style="color:var(--blue);">${kupeOrtKg > 0 ? kupeOrtKg.toFixed(1) + ' kg' : '—'}</div></div>
            <div class="metric-box"><div class="metric-box-label">Takip / Geri Kalan</div><div class="metric-box-val" style="color:${(hastaSayisi + geriSayisi) > 0 ? 'var(--red)' : 'var(--brand)'};">${hastaSayisi} / ${geriSayisi}</div></div>
        </div>
    `;

    listeDiv.innerHTML=kayitlar.map((k,i)=>unitCard(pId,k,i,kupeOrtKg)).join('');
    listeDiv.querySelectorAll('button').forEach(btn=>btn.onclick=()=>{
        const tag=kayitlar[Number(btn.dataset.ix)];
        if(btn.dataset.act==='edit'){kupeDuzenle(pId,tag.id);v21El('kupe_no_'+pId).scrollIntoView?.({block:'center'});}
        else {kupeSil(pId,tag.id);clearTag(pId);}
    });
}


// ═══════════════════════════════════════════════════════════════════════════
// OTOMATİK GÖREV & TAKVİM / UYARI MERKEZİ
// ═══════════════════════════════════════════════════════════════════════════
function goreveGit(hedefModul, hedefSekme) {
    uyariModalKapat();
    let modulBtn = document.getElementById('btn-' + hedefModul);
    if (modulBtn && modulBtn.style.display !== 'none') {
        modulDegistir(hedefModul, modulBtn);
    }
    if (hedefSekme) {
        let kapsayici = document.getElementById(hedefModul);
        if (kapsayici) {
            let btns = kapsayici.querySelectorAll('.sekme-btn');
            btns.forEach(btn => {
                let oc = btn.getAttribute('onclick') || '';
                if (oc.includes("'" + hedefSekme + "'")) {
                    if (hedefModul === 'besiModulu') sekmeDegistir(hedefSekme, btn);
                    else if (hedefModul === 'damizlikModulu') sekmeDegistirDamizlik(hedefSekme, btn);
                }
            });
        }
    }
    document.getElementById(hedefSekme || hedefModul)?.scrollIntoView({block:'start'});
}

function uyariModalAc() {
    gorevMerkeziniGuncelle();todayBoard();
    let modal = document.getElementById('uyariModal');
    if (modal) modal.style.display = 'flex';
}

function uyariModalKapat() {
    let modal = document.getElementById('uyariModal');
    if (modal) modal.style.display = 'none';
}

function gorevMerkeziniGuncelle() {
    let liste = document.getElementById('gorevListeAlani');
    let modalListe = document.getElementById('uyariModalListe');
    let rozet = document.getElementById('gorevRozet');
    let kutu  = document.getElementById('gorevMerkezi');
    let zilSayac = document.getElementById('bildirimSayac');
    if (!liste || !rozet || !kutu) return;

    let gorevler = [];
    let bugun = new Date(); bugun.setHours(0, 0, 0, 0);

    // 1. Et arınma süresi devam eden ilaçlar
    for (let i = 1; i <= patokSayisi; i++) {
        let arinmalar = aktifArinmaKontrol(i);
        arinmalar.forEach(a => {
            gorevler.push({
                seviye: 'kritik',
                metin: `Patok ${i} — ${a.ilac} arınma süresine ${a.kalan} gün kaldı (Bitiş: ${a.bitis}).`,
                etiket: 'Sağlık',
                modul: 'besiModulu',
                sekme: 'saglikSekmesi'
            });
        });
    }

    // 2. 7 gün veya daha az kalan kritik yem stokları
    yemListesi.forEach(y => {
        let stok = parseFloat(localStorage.getItem(APP_PREFIX + 'stok_' + y.id)) || 0;
        let tuketim = stockNeed(y).daily;
        if (tuketim > 0) {
            let kalanGun = Math.floor(stok / tuketim);
            if (stok <= 0) {
                gorevler.push({
                    seviye: 'kritik',
                    metin: `${y.ad} stoğu tükendi! (Günlük tüketim: ${tuketim.toFixed(1)} kg)`,
                    etiket: 'Stok',
                    modul: 'besiModulu',
                    sekme: 'stokSekmesi'
                });
            } else if (kalanGun <= 7) {
                gorevler.push({
                    seviye: 'uyari',
                    metin: `${y.ad} stoğu kritik seviyede: yaklaşık ${kalanGun} gün kaldı (${stok.toFixed(0)} kg).`,
                    etiket: 'Stok',
                    modul: 'besiModulu',
                    sekme: 'stokSekmesi'
                });
            }
        }
    });

    if(aktifIsletme?.tur==='damizlik')gorevler=gorevler.filter(t=>t.etiket==='Stok').map(t=>({...t,modul:'damizlikModulu',sekme:'damizlikRasyonSekmesi'}));
    // 3. Vadesi geçmiş veya 7 gün içinde dolacak açık cari hesaplar
    let cariler = guvenliJsonParse(localStorage.getItem(APP_PREFIX + 'cariler'), []);
    if(aktifIsletme?.tur!=='damizlik')cariler.forEach(c => {
        if (!c.odendi && c.vade) {
            let v = new Date(c.vade); v.setHours(0, 0, 0, 0);
            let gun = Math.round((v - bugun) / (1000 * 60 * 60 * 24));
            if (gun < 0) {
                gorevler.push({
                    seviye: 'kritik',
                    metin: `Vadesi geçmiş ${c.tur}: ${c.kisi} (${paraFormat(c.tutar)} ₺ · ${Math.abs(gun)} gün gecikti).`,
                    etiket: 'Cari',
                    modul: 'besiModulu',
                    sekme: 'giderSekmesi'
                });
            } else if (gun <= 7) {
                gorevler.push({
                    seviye: 'uyari',
                    metin: `Yaklaşan ${c.tur}: ${c.kisi} (${paraFormat(c.tutar)} ₺ · ${gun === 0 ? 'Bugün' : gun + ' gün kaldı'}).`,
                    etiket: 'Cari',
                    modul: 'besiModulu',
                    sekme: 'giderSekmesi'
                });
            }
        }
    });

    const latest=reproductionStates();
    if(aktifIsletme?.tur!=='besi')for(const c of v21Active()){
        const state=latest(c.kupe);
        const date=state.status==='Gebe'?state.due:state.status==='Kontrol bekliyor'?state.check:null;
        if(!date)continue;
        const left=v20GunNo(date)-v20GunNo(v21Today());
        if(left>(state.status==='Gebe'?60:0))continue;
        const what=state.status==='Gebe'?'Tahmini doğum':'Gebelik kontrolü';
        const when=left<0?(-left)+' gün geçti':left===0?'Bugün':left+' gün kaldı';
        gorevler.push({seviye:'uyari',metin:`${c.kupe} · ${what} · ${prettyDay(date)} · ${when}`,etiket:'Damızlık',modul:'damizlikModulu',sekme:'tohumlamaSekmesi'});
    }

    // 5. Hedef kesim kilosuna ulaşmış aktif patoklar
    Object.values(sonHesaplananPatoklar).forEach(p => {
        if (aktifIsletme?.tur!=='damizlik' && p.aktif && p.hedef > 0 && p.kg >= p.hedef) {
            gorevler.push({
                seviye: 'bilgi',
                metin: `Patok ${p.pId} (${p.sayi} Baş) hedef kesim kilosuna ulaştı (${p.kg.toFixed(0)} / ${p.hedef} kg).`,
                etiket: 'Patoklar',
                modul: 'besiModulu',
                sekme: 'rasyonSekmesi'
            });
        }
    });

    const sira = { kritik: 0, uyari: 1, bilgi: 2 };
    gorevler.sort((a, b) => sira[a.seviye] - sira[b.seviye]);

    const kritikVar = gorevler.some(g => g.seviye === 'kritik');

    if (zilSayac) {
        if (gorevler.length > 0) {
            zilSayac.innerText = gorevler.length > 99 ? '99+' : String(gorevler.length);
            zilSayac.style.display = 'inline-flex';
        } else {
            zilSayac.style.display = 'none';
        }
    }

    let html = '';
    if (gorevler.length === 0) {
        kutu.className = 'gorev-merkezi durum-temiz';
        rozet.className = 'gorev-rozet gorev-rozet-temiz';
        rozet.innerText = 'Tümü Güncel';
        html = '<div style="font-size:12.5px; color:var(--text-muted); padding:4px 0;">Acil stok, cari vade, ilaç arınma süresi veya doğum uyarısı bulunmuyor.</div>';
    } else {
        kutu.className = 'gorev-merkezi ' + (kritikVar ? 'durum-kritik' : 'durum-uyari');
        rozet.className = 'gorev-rozet ' + (kritikVar ? 'gorev-rozet-kritik' : 'gorev-rozet-uyari');
        rozet.innerText = gorevler.length + ' Uyarı';
        html = gorevler.map(g => `
            <div class="gorev-satir gorev-${g.seviye}" onclick="goreveGit('${g.modul}', '${g.sekme}')">
                <span>${escapeHTML(g.metin)}</span>
                <span class="gorev-etiket-ok">${escapeHTML(g.etiket)} ›</span>
            </div>
        `).join('');

        // Herhangi bir uyarı varsa otomatik açık gelsin (kullanıcı kapatmadıysa)
        if (!window.matchMedia?.('(max-width: 760px)').matches && !sessionStorage.getItem('gorevKullaniciKapatti')) {
            kutu.open = true;
        }
    }

    liste.innerHTML = html;
    if (modalListe) modalListe.innerHTML = html;
}


// ═══════════════════════════════════════════════════════════════════════════
// EXCEL DIŞA AKTARIM
// ═══════════════════════════════════════════════════════════════════════════
function excelIndir(dosyaAdi, basliklar, satirlar) {
    const tarih = v20YerelTarih(new Date());
    BesiExcel.download(dosyaAdi + '_' + tarih, [basliklar, ...satirlar]);
}

function giderleriCsvIndir() {
    let giderler = guvenliJsonParse(localStorage.getItem(APP_PREFIX + 'giderler'), []);
    if (giderler.length === 0) { alert("İndirilecek gider kaydı bulunmuyor."); return; }
    let satirlar = giderler.map(g => [
        g.tarih ? new Date(g.tarih).toLocaleDateString('tr-TR') : '-',
        g.kategori || '-',
        g.patok || 'Genel',
        g.aciklama || '-',
        Number(g.tutar || 0)
    ]);
    excelIndir('yildiz_giderler', ['Tarih', 'Kategori', 'Patok', 'Açıklama', 'Tutar (TL)'], satirlar);
}

function carileriCsvIndir() {
    let cariler = guvenliJsonParse(localStorage.getItem(APP_PREFIX + 'cariler'), []);
    if (cariler.length === 0) { alert("İndirilecek cari kaydı bulunmuyor."); return; }
    let satirlar = cariler.map(c => [
        c.kisi || '-',
        c.tur || '-',
        Number(c.tutar || 0),
        c.vade ? new Date(c.vade).toLocaleDateString('tr-TR') : '-',
        c.odendi ? 'Ödendi' : 'Açık',
        c.aciklama || '-'
    ]);
    excelIndir('yildiz_cari_hesaplar', ['Kişi / Firma', 'Tür', 'Tutar (TL)', 'Vade Tarihi', 'Durum', 'Açıklama'], satirlar);
}

function kesimleriCsvIndir() {
    let kesimler = guvenliJsonParse(localStorage.getItem(APP_PREFIX + 'kesimler'), []);
    if (kesimler.length === 0) { alert("İndirilecek kesim kaydı bulunmuyor."); return; }
    let satirlar = kesimler.map(k => [
        k.isim || '-',
        k.tarih ? new Date(k.tarih).toLocaleDateString('tr-TR') : '-',
        k.sayi || 0,
        Number(k.canli || 0),
        Number(k.karkas || 0),
        Number(k.fiyat || 0),
        Number(k.ciro || 0),
        Number(k.maliyet || 0),
        Number(k.kar || 0)
    ]);
    excelIndir('yildiz_kesim_gecmisi', ['Grup Adı', 'Tarih', 'Baş Sayısı', 'Ort. Canlı (kg)', 'Ort. Karkas (kg)', 'Fiyat (TL/kg)', 'Toplam Ciro (TL)', 'Toplam Maliyet (TL)', 'Net Kâr/Zarar (TL)'], satirlar);
}

function zayiatlariCsvIndir() {
    let zayiatlar = guvenliJsonParse(localStorage.getItem(APP_PREFIX + 'zayiatlar'), []);
    if (zayiatlar.length === 0) { alert("İndirilecek zayiat kaydı bulunmuyor."); return; }
    let satirlar = zayiatlar.map(z => [
        z.tarih ? new Date(z.tarih).toLocaleDateString('tr-TR') : '-',
        'Patok ' + (z.patok || '-'),
        z.sayi || 0,
        z.canliKg || 0,
        z.neden || '-',
        Number(z.kayip || 0)
    ]);
    excelIndir('yildiz_zayiat_kayitlari', ['Tarih', 'Patok', 'Adet', 'Canlı Kg', 'Neden', 'Tahmini Kayıp (TL)'], satirlar);
}

function kupeleriCsvIndir(pId) {
    let kupeler = guvenliJsonParse(localStorage.getItem(APP_PREFIX + 'kupeler_p' + pId), []);
    if (kupeler.length === 0) { alert("Bu patokta indirilecek küpe kaydı bulunmuyor."); return; }
    let satirlar = kupeler.map(k => [
        'Patok ' + pId,
        k.kupeNo || '-',
        Number(k.alisKg || 0),
        Number(k.sonKg || 0),
        k.durum || 'Normal',
        k.not || '-',
        k.guncelleme || '-', k.tagDate||'', k.tagPrice??'',k.tagFeed??'',k.tagExtra??'',unitDetails(pId,k).total??''
    ]);
    excelIndir('yildiz_patok' + pId + '_kupeler', ['Patok', 'Küpe No', 'Alış Kg', 'Son Tartım Kg', 'Durum', 'Not', 'Son Güncelleme','Alış tarihi','Alış ₺','Yem ₺','Diğer ₺','Toplam (boşlarda patok payı)'], satirlar);
}

// Actual feed consumption: measured group quantities, price and dry matter snapshots.
function v132FeedRender(){
 const el=document.getElementById('gercekYemPanel'); if(!el)return;
 const oldP=document.getElementById('v132Patok')?.value||document.getElementById('mobilPatok')?.value||'1';
 const oldY=document.getElementById('v132Yem')?.value;
 const mode=localStorage.getItem(APP_PREFIX+'gercekYemModu')==='1';
 const rows=guvenliJsonParse(localStorage.getItem(APP_PREFIX+'gercekYemDefteri'),[]);
 el.innerHTML='<h3>Gerçek yem tüketim defteri</h3><p>'+ (mode?'Gerçek kayıt modu açık. Otomatik stok ve yem gideri düşümü kapalı.':'Tahmini mod açık. Gerçek moda geçiş geçmiş tahminleri değiştirmez.')+'</p>'+
 (!mode?'<button onclick="v132FeedEnable()">Gerçek kayıt moduna geç</button>':`<label>Patok</label><select id="v132Patok">${Array.from({length:patokSayisi},(_,i)=>'<option value="'+(i+1)+'">Patok '+(i+1)+'</option>').join('')}</select><label>Yem</label><select id="v132Yem" onchange="v132Price()">${yemListesi.map(y=>'<option value="'+escapeHTML(y.id)+'">'+escapeHTML(y.ad)+'</option>').join('')}</select><label>Gerçek tüketim (toplam kg)</label><input id="v132Kg" type="number" min="0" step="0.01"><label>Birim maliyet (TL/kg)</label><input id="v132Fiyat" type="number" min="0" step="0.01"><button onclick="v132FeedSave()">Bugünkü tüketimi kaydet</button><button onclick="v14CloseDay()">Patok için bugünü tamamla</button>`)+
 '<p>Gerçek kayıt toplamı: '+paraFormat(rows.reduce((a,r)=>a+r.tutar,0))+' TL</p>'+rows.slice(-20).reverse().map(r=>'<p>'+escapeHTML(r.tarih)+' · Patok '+r.patok+' · '+escapeHTML(r.ad)+' · '+r.kg+' kg · '+paraFormat(r.tutar)+' TL</p>').join('');
 if(mode){
    if(Number(oldP)>0 && Number(oldP)<=patokSayisi)document.getElementById('v132Patok').value=oldP;
    if(yemListesi.some(y=>y.id===oldY))document.getElementById('v132Yem').value=oldY;
    v132Price();
 }
}
function v132Price(){const y=yemListesi.find(y=>y.id===document.getElementById('v132Yem')?.value);if(y)document.getElementById('v132Fiyat').value=y.fiyat;}
function v132FeedEnable(){if(!confirm('Bugünden itibaren tüm patokların gerçek tüketimini elle kaydetmelisiniz. Önce stok ve birikmiş maliyetleri kontrol edin. Devam?'))return;gunlukOtomatikGuncelle();
 for(let p=1;p<=patokSayisi;p++){
    const b=document.getElementById('p'+p+'_birikmisYem');
    if(b.value==='' && patokHayvanSayisi(p)>0)b.value=Number(yemBakiyesi(p).toFixed(8));
 }
 localStorage.setItem(APP_PREFIX+'gercekYemModu','1');tumAlanlarıKaydet();v132FeedRender();}
function v132FeedSave(...args){return rememberFarm('feed',()=>write_v132FeedSave(...args))}
function write_v132FeedSave(){
 if(localStorage.getItem(APP_PREFIX+'gercekYemModu')!=='1')return;
 const p=Number(document.getElementById('v132Patok').value),y=yemListesi.find(y=>y.id===document.getElementById('v132Yem').value);
 const kg=Number(document.getElementById('v132Kg').value),priceEl=document.getElementById('v132Fiyat'),fiyat=Number(priceEl.value),adet=Number(document.getElementById('p'+p+'_sayi')?.value);
 if(!y||!Number.isFinite(kg)||kg<=0||!priceEl.value||!Number.isFinite(fiyat)||fiyat<0||!Number.isInteger(adet)||adet<=0||!document.getElementById('p'+p+'_aktif')?.checked)return alert('Geçerli aktif patok, miktar ve fiyat girin.');
 const stok=Number(localStorage.getItem(APP_PREFIX+'stok_'+y.id)||0);if(kg>stok)return alert('Yetersiz stok. Önce stok girişini kontrol edin.');
 const tutar=kg*fiyat;if(!Number.isFinite(tutar))return;
 const rows=guvenliJsonParse(localStorage.getItem(APP_PREFIX+'gercekYemDefteri'),[]), d=new Date();
 if(guvenliJsonParse(localStorage.getItem(APP_PREFIX+'fcrKapali_p'+p),[]).includes(d.toLocaleDateString('sv-SE')))return alert('Bu gün kapatılmış.');
 const ayni=rows.some(r=>r.tarih===v20YerelTarih(d)&&Number(r.patok)===p&&r.yemId===y.id&&Number(r.kg)===kg);
 const uyari=ayni?'Bugün aynı miktar kaydedildi. Bir kez daha stoktan düşülecek.\n':'';
 if(!confirm(uyari+'Patok '+p+' · '+kg+' kg '+y.ad+' / '+paraFormat(tutar)+' TL kaydedilsin mi?'))return;
 rows.push({id:crypto.randomUUID(),tarih:v20YerelTarih(d),patok:p,adet,ad:y.ad,yemId:y.id,kg,fiyat,km:y.km,tutar,tahmini:false});
 const b=document.getElementById('p'+p+'_birikmisYem');b.value=Number((yemBakiyesi(p)+tutar/adet).toFixed(8));
 localStorage.setItem(APP_PREFIX+'gercekYemDefteri',JSON.stringify(rows));
 localStorage.setItem(APP_PREFIX+'stok_'+y.id,String(stokYuvarla(stok-kg)));stokGorunumGuncelle(y);
 tumAlanlarıKaydet();hesapla();stokGoster();v132FeedRender();
}

function v14CloseDay(){const p=Number(document.getElementById('v132Patok').value),date=new Date().toLocaleDateString('sv-SE');const key=APP_PREFIX+'fcrKapali_p'+p;const rows=guvenliJsonParse(localStorage.getItem(APP_PREFIX+'gercekYemDefteri'),[]);if(!rows.some(r=>r.patok===p&&r.tarih===date))return alert('Önce tüketim girin.');if(!confirm('Bugünkü tüm gerçek tüketimler (yem artıkları düşülmüş) kaydedildi mi? Patok hayvan grubu değişmediyse günü kapatın.'))return;localStorage.setItem(key,JSON.stringify([...new Set([...guvenliJsonParse(localStorage.getItem(key),[]),date])]));bulutaYedekleZamanla();tartimListele(p);alert('Gün kapatıldı.');}
function v14Movement(p, tarih=v20YerelTarih(new Date())){const key=APP_PREFIX+'fcrHareket_p'+p;localStorage.setItem(key,JSON.stringify([...guvenliJsonParse(localStorage.getItem(key),[]),tarih]));}

// V20 — Read-only history report. Existing dated records are never rewritten.
function v20TarihGecerli(s){
    if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;
    const n=Date.parse(s+'T00:00:00Z');return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===s;
}
function v20GunNo(s){return v20TarihGecerli(s)?Date.parse(s+'T00:00:00Z')/86400000:NaN;}
function v20GunStr(n){return new Date(n*86400000).toISOString().slice(0,10);}
function v20YerelTarih(d){
    if(!(d instanceof Date)||!Number.isFinite(d.getTime()))return '';
    return `${String(d.getFullYear()).padStart(4,'0')}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
function v20PatokNo(v){const n=Number(v);return Number.isSafeInteger(n)&&n>0?String(n):'';}
function v20Sayi(v){const n=Number(v);return Number.isFinite(n)&&n>=0?n:0;}
function v20GecmisKayitlari(otomatik,gercek,manuel,bas='',bit=''){
    const rows=[];let invalid=0;const lo=bas?v20GunNo(bas):-Infinity,hi=bit?v20GunNo(bit):Infinity;
    const list=x=>Array.isArray(x)?x:[];
    for(const r of list(otomatik)){
        if(!r||!Number.isFinite(Number(r.baslangic))||!Number.isFinite(Number(r.bitis))){invalid++;continue;}
        const start=v20GunNo(v20YerelTarih(new Date(Number(r.baslangic))));
        const end=v20GunNo(v20YerelTarih(new Date(Number(r.bitis))));
        const days=Number(r.gun), count=v20Sayi(r.adet), hb=Number(r.gunlukHbMaliyet);
        if(!Number.isSafeInteger(days)||days<=0||days>36600||!Number.isFinite(start)||!Number.isFinite(end)||end-start!==days||!Number.isFinite(hb)||hb<0||!count){invalid++;continue;}
        const patok=v20PatokNo(r.patok);if(!patok){invalid++;continue;}
        const yemler=list(r.yemler).filter(y=>y&&typeof y==='object').map(y=>({ad:String(y.ad||y.id||'Yem'),kg:v20Sayi(y.kgBas)*count,fiyat:v20Sayi(y.fiyat)}));
        for(let d=Math.max(start,lo);d<=Math.min(end-1,hi);d++)rows.push({tarih:v20GunStr(d),patok,kategori:'Otomatik tahmini yem',tur:'tahmin',adet:count,hb,tutar:hb*count,kg:yemler.length?yemler.reduce((a,y)=>a+y.kg,0):null,detay:yemler,aciklama:days>1?`${days} günlük toplu tahmin`:'Günlük rasyon tahmini'});
    }
    for(const r of list(gercek)){
        if(!r||!v20TarihGecerli(r.tarih)||!v20PatokNo(r.patok)||!Number.isFinite(Number(r.tutar))||Number(r.tutar)<0){invalid++;continue;}
        const d=v20GunNo(r.tarih);if(d<lo||d>hi)continue;
        const count=v20Sayi(r.adet),tutar=Number(r.tutar),kg=v20Sayi(r.kg);
        rows.push({tarih:r.tarih,patok:v20PatokNo(r.patok),kategori:'Gerçek yem tüketimi',tur:'gercek',adet:count||null,hb:count?tutar/count:null,tutar,kg,detay:[{ad:String(r.ad||r.yemId||'Yem'),kg,fiyat:v20Sayi(r.fiyat)}],aciklama:String(r.ad||'Ölçülmüş tüketim')});
    }
    for(const r of list(manuel)){
        if(!r||!v20TarihGecerli(r.tarih)||!Number.isFinite(Number(r.tutar))||Number(r.tutar)<0){invalid++;continue;}
        const d=v20GunNo(r.tarih);if(d<lo||d>hi)continue;
        rows.push({tarih:r.tarih,patok:v20PatokNo(r.patok),kategori:String(r.kategori||'Diğer'),tur:'manuel',adet:null,hb:null,tutar:Number(r.tutar),kg:null,detay:[],aciklama:String(r.aciklama||'')});
    }
    rows.sort((a,b)=>b.tarih.localeCompare(a.tarih)||Number(a.patok)-Number(b.patok));
    return {rows,invalid};
}
function v20Ozet(rows){
    return rows.reduce((a,r)=>{a[r.tur]+=r.tutar;if(r.tur==='manuel'&&r.kategori==='Yem Alımı')a.yemAlimi+=r.tutar;return a;},{manuel:0,gercek:0,tahmin:0,yemAlimi:0});
}
function v20DonemAnahtari(tarih,grup){
    if(grup==='year')return tarih.slice(0,4);
    if(grup==='month')return tarih.slice(0,7);
    if(grup==='week'){const d=v20GunNo(tarih);const monday=d-((d+3)%7+7)%7;return v20GunStr(monday);}
    return tarih;
}
function v20DonemOzet(rows,grup){
    const m=new Map();for(const r of rows){const k=v20DonemAnahtari(r.tarih,grup);if(!m.has(k))m.set(k,[]);m.get(k).push(r);}
    return [...m.entries()].sort((a,b)=>a[0].localeCompare(b[0])).map(([donem,rs])=>({donem,...v20Ozet(rs)}));
}
function v20GiderFormSifirla(){
    v20GiderDuzenlenen=null;
    for(const id of ['giderAciklama','giderTutar','giderPatok'])document.getElementById(id).value='';
    document.getElementById('giderKaydetBtn').textContent='Gideri Kaydet';
    document.getElementById('giderIptalBtn').hidden=true;
}
function v20GiderDuzenle(id){
    const r=guvenliJsonParse(localStorage.getItem(APP_PREFIX+'giderler'),[]).find(g=>g.id===id);if(!r)return;
    v20GiderDuzenlenen=id;
    const kategori=document.getElementById('giderKategori');
    if(!Array.from(kategori.options).some(o=>o.value===r.kategori)){const o=document.createElement('option');o.value=r.kategori;o.textContent=r.kategori;kategori.appendChild(o);}
    for(const [key,value] of Object.entries({giderTarih:r.tarih,giderKategori:r.kategori,giderAciklama:r.aciklama,giderTutar:r.tutar,giderPatok:r.patok??''}))document.getElementById(key).value=value??'';
    document.getElementById('giderKaydetBtn').textContent='Değişikliği Kaydet';document.getElementById('giderIptalBtn').hidden=false;
    document.getElementById('giderTarih').scrollIntoView({block:'center',behavior:'smooth'});
}
let v20Acildi=false;
function v20GecmisAc(){if(!v20Acildi){v20Acildi=true;v20Donem(30);}else v20GecmisGoster();}
function v20Donem(n){
    const today=v20GunNo(v20YerelTarih(new Date()));
    document.getElementById('v20Bas').value=n?v20GunStr(today-n+1):'';
    document.getElementById('v20Bit').value=n?v20GunStr(today):'';
    v20GecmisGoster();
}
function v20HamKayitlar(){return ['yemMaliyetGecmisi','gercekYemDefteri','giderler'].map(k=>{const a=guvenliJsonParse(localStorage.getItem(APP_PREFIX+k),[]);return Array.isArray(a)?a:[];});}
function v20Secenekler(id,options){
    const el=document.getElementById(id),prev=el.value;
    el.replaceChildren();for(const [value,label] of options){const o=document.createElement('option');o.value=value;o.textContent=label;el.appendChild(o);}
    if(options.some(([v])=>v===prev))el.value=prev;
}
function v20FiltreliKayitlar(){
    const bas=document.getElementById('v20Bas').value,bit=document.getElementById('v20Bit').value;
    if(bas&&bit&&bas>bit)return {rows:[],invalid:0,hata:'Başlangıç tarihi bitişten sonra olamaz.'};
    const raw=v20HamKayitlar(), patok=document.getElementById('v20Patok').value,cat=document.getElementById('v20Kategori').value;
    const result=v20GecmisKayitlari(...raw,bas,bit);
    result.rows=result.rows.filter(r=>(!patok||(patok==='genel'?!r.patok:r.patok===patok))&&(!cat||r.kategori===cat));return result;
}
function v20Para(v){return Number(v).toLocaleString('tr-TR',{minimumFractionDigits:2,maximumFractionDigits:2})+' ₺';}
function v20Kg(v){return v===null?'—':Number(v).toLocaleString('tr-TR',{maximumFractionDigits:3})+' kg';}
function v20GecmisGoster(){
    const raw=v20HamKayitlar(),patoks=new Set(),cats=new Set(['Otomatik tahmini yem','Gerçek yem tüketimi','Yem Alımı']);
    for(let i=1;i<=patokSayisi;i++)patoks.add(String(i));
    for(const a of raw)for(const r of a){if(!r)continue;const p=v20PatokNo(r.patok);if(p)patoks.add(p);}
    for(const r of raw[2])if(r)cats.add(String(r.kategori||'Diğer'));
    v20Secenekler('v20Patok',[['','Tümü'],['genel','Genel çiftlik gideri'],...[...patoks].sort((a,b)=>Number(a)-Number(b)).map(p=>[p,'Patok '+p])]);
    v20Secenekler('v20Kategori',[['','Tümü'],...[...cats].map(c=>[c,c])]);
    const {rows,invalid,hata}=v20FiltreliKayitlar(),total=v20Ozet(rows);
    document.getElementById('v20GecmisUyari').textContent=hata||`${rows.length} kayıt satırı. ${invalid?invalid+' eksik/geçersiz eski kayıt hesaplamaya alınmadı. ':''}Manuel giderler yem alımını içerir; tüketim maliyetleri ile toplanmaz. Kayıtlar eksikse toplamlar tüm besi dönemini temsil etmez.`;
    document.getElementById('v20GecmisOzet').innerHTML=[['Manuel gider (harcama)',total.manuel],['Bunun içindeki yem alımı',total.yemAlimi],['Ölçülmüş yem tüketimi',total.gercek],['Tahmini yem tüketimi',total.tahmin]].map(([label,n])=>`<div>${label}<strong>${v20Para(n)}</strong></div>`).join('');
    const groups=v20DonemOzet(rows,document.getElementById('v20Grup').value), max=groups.reduce((m,g)=>Math.max(m,g.manuel,g.gercek,g.tahmin),1);
    const types=[['manuel','Harcama','#2563eb'],['gercek','Gerçek yem','#059669'],['tahmin','Tahmini yem','#d97706']];
    document.getElementById('v20GecmisGrafik').innerHTML=groups.length?groups.map(g=>`<div class="v20-chart-row"><strong>${escapeHTML(g.donem)}</strong><div>${types.map(([k,label,color])=>`<div>${label}: ${v20Para(g[k])}</div><div class="v20-chart-track"><div class="v20-chart-bar" style="width:${g[k]/max*100}%;background:${color}"></div></div>`).join('')}</div></div>`).join(''):'<p class="v20-note">Seçilen dönemde kayıt yok.</p>';
    const target=document.getElementById('v20GecmisListe');
    if(!rows.length){target.innerHTML='<p class="v20-note">Seçilen filtrelerde geçmiş gider kaydı bulunamadı.</p>';return;}
    // Paginate display for large histories; Excel still contains the complete filtered set.
    const pageSize=200;let limit=pageSize;
    const draw=()=>{target.innerHTML='<table class="saglik-tablo v20-history-table"><thead><tr><th>Tarih</th><th>Patok / Baş</th><th>Tür / Açıklama</th><th>Kg</th><th>TL/baş</th><th>Toplam TL</th><th>Yem detayı</th></tr></thead><tbody>'+rows.slice(0,limit).map(r=>`<tr><td>${escapeHTML(r.tarih)}</td><td>${r.patok?'Patok '+escapeHTML(r.patok):'Genel'}${r.adet?' / '+r.adet:' '}</td><td><strong>${escapeHTML(r.kategori)}</strong><div class="v20-note">${escapeHTML(r.aciklama)}</div></td><td>${v20Kg(r.kg)}</td><td>${r.hb===null?'—':v20Para(r.hb)}</td><td><strong>${v20Para(r.tutar)}</strong></td><td>${r.detay.length?'<details><summary>Fiyat / miktar</summary>'+r.detay.map(y=>`<div>${escapeHTML(y.ad)}: ${v20Kg(y.kg)} × ${v20Para(y.fiyat)}/kg</div>`).join('')+'</details>':'—'}</td></tr>`).join('')+'</tbody></table><p class="v20-note">'+Math.min(limit,rows.length)+' / '+rows.length+' satır</p>';
    if(limit<rows.length){const b=document.createElement('button');b.type='button';b.className='btn-pill';b.textContent='Daha fazla göster';b.addEventListener('click',()=>{limit+=pageSize;draw();});target.appendChild(b);}};draw();
}
function v20GecmisCsv(){
    const {rows,hata}=v20FiltreliKayitlar();if(hata||!rows.length){alert(hata||'İndirilecek kayıt bulunmuyor.');return;}
    const decimal=n=>n===null?'':String(n).replace('.',',');
    excelIndir('yildiz_gider_gecmisi',['Tarih','Patok','Hayvan sayısı','Kategori','Açıklama','Toplam kg','TL/baş','Tutar TL','Yem fiyatı / miktar detayı'],rows.map(r=>[r.tarih,r.patok||'Genel',r.adet??'',r.kategori,r.aciklama,r.kg,r.hb,r.tutar,r.detay.map(y=>`${y.ad}: ${decimal(y.kg)} kg x ${decimal(y.fiyat)} TL/kg`).join(' | ')]));
}

// V21 — damızlık kayıtları. Mevcut işletme anahtarları ve V18 eşitleme korunur.
const v21Groups=['Sağmal','Kuru','Düve','Buzağı'];
function v21El(id){return document.getElementById(id)}
function v21Val(id){return v21El(id)?.value?.trim()||''}
function v21Num(id){const v=v21Val(id),n=Number(v);if(!Number.isFinite(n)||n<0)throw Error('Geçersiz miktar: '+id);return n}
function v21Read(k){return guvenliJsonParse(localStorage.getItem(APP_PREFIX+k),[])}
function v21Write(k,a){
    // Eski planlar ilk sürü değişikliğinde o anki grup sayısını kullanır.
    if(k==='inekler'){
        const plans=v21Read('v21Rations'),old=v21Active();
        let changed=false;
        for(const plan of plans)if(plan.heads==null){
            plan.heads=old.filter(c=>c.durum===plan.group).length;changed=true;
        }
        if(changed)v21Write('v21Rations',plans);
    }
    localStorage.setItem(APP_PREFIX+k,JSON.stringify(a))}
function v21Id(){return globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)}
function v21Today(){const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
function v21Date(id){const d=v21Val(id);if(!v20TarihGecerli(d)||d>v21Today())throw Error('Geçerli, gelecekte olmayan tarih giriniz.');return d}
function v21AddDays(d,n){const t=new Date(d+'T12:00:00Z');t.setUTCDate(t.getUTCDate()+n);return t.toISOString().slice(0,10)}
function v21Fmt(n){return (Number(n)||0).toLocaleString('tr-TR',{maximumFractionDigits:2})}
function v21Active(){return v21Read('inekler').filter(c=>v21Groups.includes(c.durum))}
function v21Cow(id){const c=v21Read('inekler').find(x=>x.kupe===v21Val(id));if(!c||!v21Groups.includes(c.durum))throw Error('Aktif hayvan seçiniz.');return c}
function v21Select(id,rows){const el=v21El(id);if(!el)return;const old=el.value;el.replaceChildren();for(const [v,t] of rows){const o=document.createElement('option');o.value=v;o.textContent=t;el.append(o)}if(rows.some(r=>String(r[0])===old))el.value=old}
function v21Table(id,headers,rows,actions){const el=v21El(id);if(!el)return;el.replaceChildren();if(!rows.length){el.textContent='Henüz kayıt yok.';return}const wrap=document.createElement('div');wrap.className='v21-table';const table=document.createElement('table');table.className='saglik-tablo';const head=table.insertRow();for(const h of headers.concat(actions?['İşlem']:[])){const th=document.createElement('th');th.textContent=h;head.append(th)}rows.forEach((r,i)=>{const tr=table.insertRow();r.forEach((v,j)=>{const td=tr.insertCell();td.setAttribute('data-title',headers[j]);td.textContent=String(v??'—')});if(actions){const td=tr.insertCell();for(const [label,fn] of actions(i)||[]){const b=document.createElement('button');b.type='button';b.className='btn-kucuk-sil';b.textContent=label;b.onclick=fn;td.append(b)}}});wrap.append(table);el.append(wrap)}
function v21Run(fn){try{fn()}catch(e){alert(e.message||String(e))}}
function v21Commit(){
    v21Refresh();bulutaYedekleZamanla();
    const msg=v21El('herdFeedback');msg.hidden=false;
    msg.textContent='✓ Kaydedildi';
    const id=++herdSaveCount;
    setTimeout(()=>{if(herdSaveCount===id)msg.hidden=true},1900);
}
let herdSaveCount=0;
function reproductionStates(today=v21Today()){
    const events=new Map();
    for(const key of ['tohumlama','v21Repro'])for(const e of v21Read(key)){
        if(e.tarih>today)continue;
        if(!events.has(e.kupe))events.set(e.kupe,[]);
        events.get(e.kupe).push(key==='tohumlama'?{...e,type:'Tohumlama'}:e);
    }
    const cache=new Map();
    return kupe=>{
        if(!cache.has(kupe))cache.set(kupe,reproductionResult(events.get(kupe)||[]));
        return cache.get(kupe);
    };
}
function v21LatestRepro(kupe,today=v21Today()){return reproductionStates(today)(kupe)}
function reproductionResult(list){
 const all=list.sort((a,b)=>a.tarih.localeCompare(b.tarih)||(Number(a.created||a.id)||0)-(Number(b.created||b.id)||0));
 let service=null,status='Kayıt yok';for(const r of all){if(r.type==='Tohumlama'){service=r;status='Kontrol bekliyor'}else if(r.type==='Gebelik pozitif'){status='Gebe'}else if(['Gebelik negatif','Doğum','Düşük'].includes(r.type)){status=r.type;service=null}}
 return {status,service,due:service?v21AddDays(service.tarih,283):null,check:service?v21AddDays(service.tarih,30):null};
}
function v21InSurvival(c){return v21Groups.includes(c.durum)}
function v21ProfileSave(){v21Run(()=>{const kupe=v21Val('inekKupe');if(!kupe)throw Error('Küpe numarası gerekli.');const cows=v21Read('inekler');const idx=cows.findIndex(x=>x.kupe===kupe);const prior=cows[idx]||{};
if(!v21El('inekKupe').readOnly && (cows.some(c=>sameTag(c.kupe,kupe))||inBeef(kupe)))throw Error('Bu küpe zaten var. Karttaki Düzenle düğmesini kullanın.');
if(v21El('inekKupe').readOnly && idx<0)throw Error('Kayıt bulunamadı.');
const born=v21Val('v21Born');if(born&&(!v20TarihGecerli(born)||born>v21Today()))throw Error('Doğum tarihi geçersiz.');const laktasyon=v21Num('inekLaktasyon');if(!Number.isInteger(laktasyon))throw Error('Laktasyon tam sayı olmalı.');const durum=v21Val('inekDurum');
if(durum==='Besiye aktarıldı'&&prior.durum!==durum)throw Error('Aktarım için Buzağı bölümünü kullanın.');
if(prior.durum==='Besiye aktarıldı'&&durum!==prior.durum)throw Error('Aktarılan hayvanı buradan yeniden aktifleştirmeyin.');const c={...prior,id:prior.id||v21Id(),kupe,laktasyon,sut:v21Num('inekSut'),durum,irk:v21Val('v21Breed'),dogum:born,alisFiyati:v21Num('v21Price'),anne:v21Val('v21Mother'),baba:v21Val('v21Father'),cinsiyet:v21Val('v21Sex'),not:v21Val('v21Note')};if(idx>=0)cows[idx]=c;else cows.push(c);v21Write('inekler',cows);for(const id of ['inekKupe','inekLaktasyon','inekSut','v21Breed','v21Born','v21Price','v21Mother','v21Father','v21Note'])v21El(id).value='';herdClose();v21El('v21Filter').value=v21InSurvival(c)?'':'out';v21El('v21Find').value='';v21Commit();})}
function v21ProfileEdit(c){v21El('herdForm').hidden=false;v21El('herdHeading').textContent='Hayvanı düzenle';v21El('inekKupe').readOnly=true;for(const [id,k] of Object.entries({inekKupe:'kupe',inekLaktasyon:'laktasyon',inekSut:'sut',inekDurum:'durum',v21Breed:'irk',v21Born:'dogum',v21Price:'alisFiyati',v21Mother:'anne',v21Father:'baba',v21Sex:'cinsiyet',v21Note:'not'}))if(v21El(id))v21El(id).value=c[k]??(id==='v21Sex'?'Dişi':'');v21El('herdForm').scrollIntoView?.({block:'start'})}
function v21MilkSave(){v21Run(()=>{const c=v21Cow('v21MilkCow'),tarih=v21Date('v21MilkDate'),am=v21Num('v21AM'),pm=v21Num('v21PM'),discard=v21Num('v21Discard');if(c.durum!=='Sağmal')throw Error('Sağmal hayvan seçiniz.');const shifts={am:shiftInput('AM'),pm:shiftInput('PM')};
if(shifts.am==='open'&&shifts.pm==='open')throw Error('Sağım girin veya yapılmadı seçin.');
if(c.dogum&&tarih<c.dogum)throw Error('Tarih doğumdan önce olamaz.');
if(discard>am+pm)throw Error('Ayrılan süt toplamı aşamaz.');const a=v21Read('v21Milk');const idx=a.findIndex(r=>r.kupe===c.kupe&&r.tarih===tarih);const r={id:idx>=0?a[idx].id:v21Id(),kupe:c.kupe,tarih,am,pm,discard,shifts};if(idx>=0)a[idx]=r;else a.push(r);
const sale=v21Read('sutSatis').find(x=>x.tarih===tarih);
if(sale&&a.filter(x=>x.tarih===tarih).reduce((t,x)=>t+Number(x.am)+Number(x.pm),0)>Number(sale.toplamLt)+1e-8)throw Error('Sağım toplamı satışta beyan edilen günlük üretimi aşıyor. Süt satışı kaydını kontrol edin.');
if(sale && a.filter(x=>x.tarih===tarih).reduce((n,x)=>n+Number(x.discard),0)+Number(sale.m_lt)+Number(sale.p_lt)>Number(sale.toplamLt)+1e-8)throw Error('Ayrılan süt ve satış günlük üretimi aşıyor. Satış kaydını kontrol edin.');
v21Write('v21Milk',a);const cows=v21Read('inekler'),latest=a.filter(r=>r.kupe===c.kupe).sort((x,y)=>y.tarih.localeCompare(x.tarih))[0];cows.find(x=>x.kupe===c.kupe).sut=latest.am+latest.pm;v21Write('inekler',cows);v21Commit()})}
function v21ReproSave(){v21Run(()=>{const c=v21Cow('v21ReproCow'),tarih=v21Date('v21ReproDate'),type=v21Val('v21ReproType'),a=v21Read('v21Repro');if(c.cinsiyet==='Erkek'||c.durum==='Buzağı')throw Error('Uygun dişi hayvan seçiniz.');if(c.dogum&&tarih<c.dogum)throw Error('İşlem doğum tarihinden önce olamaz.');
if(a.some(r=>r.kupe===c.kupe&&r.tarih===tarih&&(r.type===type||(['Gebelik pozitif','Gebelik negatif'].includes(type)&&['Gebelik pozitif','Gebelik negatif'].includes(r.type)))))throw Error('Bu işlem zaten kayıtlı.');a.push({id:v21Id(),created:Date.now(),kupe:c.kupe,tarih,type,note:v21Val('v21ReproNote')});v21Write('v21Repro',a);if(['Kuruya çıkarma','Doğum'].includes(type)&&!a.some(x=>x.kupe===c.kupe&&x.tarih>tarih&&['Kuruya çıkarma','Doğum'].includes(x.type))){const cows=v21Read('inekler'),x=cows.find(x=>x.kupe===c.kupe);x.durum=type==='Doğum'?'Sağmal':'Kuru';x.sut=0;if(type==='Doğum')x.laktasyon=(Number(x.laktasyon)||0)+1;v21Write('inekler',cows)}v21Commit()})}
function v21CalfSave(){v21Run(()=>{const kupe=v21Val('v21CalfTag'),anne=v21Cow('v21CalfMother'),dogum=v21Date('v21CalfDate'),cows=v21Read('inekler');if(!kupe||cows.some(c=>sameTag(c.kupe,kupe))||inBeef(kupe))throw Error('Benzersiz buzağı küpesi giriniz.');if(anne.cinsiyet==='Erkek'||anne.durum==='Buzağı'||(anne.dogum&&dogum<=anne.dogum))throw Error('Anne kaydını ve doğum tarihini kontrol edin.');
const kg=v21Num('v21CalfWeight'),wean=v21Val('v21Wean');if(kg<=0)throw Error('Doğum ağırlığı giriniz.');if(wean&&(!v20TarihGecerli(wean)||wean<dogum))throw Error('Sütten kesme tarihi geçersiz.');cows.push({id:v21Id(),kupe,durum:'Buzağı',sut:0,laktasyon:0,anne:anne.kupe,baba:v21Val('v21CalfFather'),dogum,cinsiyet:v21Val('v21CalfSex'),dogumKg:kg,agizSutu:v21Num('v21Colostrum'),sutKesme:wean,irk:anne.irk||''});v21Write('inekler',cows);v21El('v21CalfTag').value='';v21Commit()})}
function v21HealthSave(){v21Run(()=>{const c=v21Cow('v21HealthCow'),tarih=v21Date('v21HealthDate'),until=v21Val('v21Withdrawal'),type=v21Val('v21HealthType'),kg=v21Num('v21HealthKg');if(until&&(!v20TarihGecerli(until)||until<tarih))throw Error('Arınma bitiş tarihi geçersiz.');if(type==='Tartım'&&kg<=0)throw Error('Tartım ağırlığı gerekli.');if(c.dogum&&tarih<c.dogum)throw Error('İşlem doğumdan önce olamaz.');
const a=v21Read('v21Health'),note=v21Val('v21HealthNote'),cost=v21Num('v21HealthCost');
if(a.some(r=>r.kupe===c.kupe&&r.tarih===tarih&&r.type===type&&r.note===note&&r.kg===kg&&r.until===until&&r.cost===cost))throw Error('Aynı sağlık kaydı zaten var. Ayrı işlem için açıklamayı değiştirin.');
a.push({id:v21Id(),kupe:c.kupe,tarih,type,note,kg,until,cost});v21Write('v21Health',a);if(type==='Sütten kesme'){const cows=v21Read('inekler');cows.find(x=>x.kupe===c.kupe).sutKesme=tarih;v21Write('inekler',cows)}v21Commit()})}
function v21FinSave(...args){return rememberFarm('finance',()=>write_v21FinSave(...args))}
function write_v21FinSave(){v21Run(()=>{const tarih=v21Date('v21FinDate'),amount=v21Num('v21FinAmount');if(amount<=0)throw Error('Pozitif tutar giriniz.');const a=v21Read('v21Finance');a.push({id:v21Id(),tarih,type:v21Val('v21FinType'),amount,note:v21Val('v21FinNote')});v21Write('v21Finance',a);v21El('v21FinAmount').value='';v21Commit()})}
function v21RationData(){const a=v21Read('v21Rations');return a.find(r=>r.group===v21Val('v21Group'))?.items||{}}
function v21FeedItems(){return yemListesi.map(y=>({id:y.id,ad:y.ad,kg:v21Num('v21Feed_'+y.id),fiyat:Number(y.fiyat)})).filter(y=>y.kg>0)}
function v21SaveRation(){v21Run(()=>{const group=v21Val('v21Group'),items=Object.fromEntries(v21FeedItems().map(y=>[y.id,y.kg]));v21Write('v21Rations',[...v21Read('v21Rations').filter(r=>r.group!==group),{group,items,heads:v21Active().filter(c=>c.durum===group).length}]);v21Commit()})}
function v21Consume(...args){return rememberFarm('dairy',()=>write_v21Consume(...args))}
function write_v21Consume(){v21Run(()=>{const group=v21Val('v21Group'),tarih=v21Date('v21FeedDate'),n=v21Active().filter(c=>c.durum===group).length,items=v21FeedItems(),a=v21Read('v21FeedLedger');if(!n||!items.length)throw Error('Grup hayvanı ve yem miktarı gerekli.');if(a.some(r=>r.group===group&&r.tarih===tarih))throw Error('Bu grubun bu günkü tüketimi zaten kaydedilmiş.');for(const y of items){if(!Number.isFinite(y.fiyat)||y.fiyat<0)throw Error('Yem fiyatı geçersiz.');if(y.kg>stokKg(y)+1e-8)throw Error(y.ad+' stoku yetersiz.')}const total=items.reduce((s,y)=>s+y.kg*y.fiyat,0);if(!confirm(`${group} · ${tarih} · ${v21Fmt(total)} TL tüketim stoktan düşülecek. Onaylıyor musunuz?`))return;for(const y of items)localStorage.setItem(APP_PREFIX+'stok_'+y.id,String(stokYuvarla(Math.max(0,stokKg(y)-y.kg))));for(const item of items)stokGorunumGuncelle(yemListesi.find(y=>y.id===item.id));a.push({id:v21Id(),group,tarih,n,items,total});v21Write('v21FeedLedger',a);v21Write('v21Rations',[...v21Read('v21Rations').filter(r=>r.group!==group),{group,heads:n,items:Object.fromEntries(items.map(y=>[y.id,y.kg]))}]);stokGoster();v21Commit()})}
let v21StockOldUnit='kg',v21StockOldBag=0;
function v21StockLoad(){const y=yemListesi.find(y=>y.id===v21Val('v21StockFeed'));if(!y)return;const a=stokAyar(y);v21El('v21Bag').value=a.kg;v21StockOldBag=a.kg;v21El('v21Unit').value=a.birim==='torba'?'Torba':'kg';v21StockOldUnit=v21El('v21Unit').value;v21El('v21StockQty').value=String(stokYuvarla(stokKg(y)/(v21StockOldUnit==='Torba'?a.kg:1)));v21El('v21StockPrice').value=y.fiyat;v21El('v21StockSummary').textContent=`Mevcut: ${v21Fmt(stokKg(y))} kg · ${stokTorbaMetni(stokKg(y),a.kg)}`}
function v21StockBag(){v21Run(()=>{const bag=v21Num('v21Bag');if(!bag){v21El('v21Bag').value=v21StockOldBag;throw Error('Çuval ağırlığı pozitif olmalı.')}if(v21StockOldUnit==='Torba'&&v21StockOldBag>0)v21El('v21StockQty').value=String(stokYuvarla(v21Num('v21StockQty')*v21StockOldBag/bag));v21StockOldBag=bag})}
function v21StockUnit(){v21Run(()=>{const unit=v21Val('v21Unit'),bag=v21Num('v21Bag');if(!bag)throw Error('Çuval kg pozitif olmalı.');const kg=v21Num('v21StockQty')*(v21StockOldUnit==='Torba'?bag:1);v21El('v21StockQty').value=String(stokYuvarla(kg/(unit==='Torba'?bag:1)));v21StockOldUnit=unit})}
function v21StockSave(){v21Run(()=>{const y=yemListesi.find(y=>y.id===v21Val('v21StockFeed'));if(!y)throw Error('Yem seçiniz.');const bag=v21Num('v21Bag'),unit=v21Val('v21Unit'),kg=v21Num('v21StockQty')*(unit==='Torba'?bag:1);if(!bag)throw Error('Çuval ağırlığı pozitif olmalı.');y.fiyat=v21Num('v21StockPrice');localStorage.setItem(APP_PREFIX+'stok_'+y.id,String(stokYuvarla(kg)));localStorage.setItem(APP_PREFIX+'stok_torbaKg_'+y.id,String(bag));localStorage.setItem(APP_PREFIX+'stok_birim_'+y.id,unit==='Torba'?'torba':'kg');v21Write('dinamikYemler',yemListesi);yemFiyatAlaniniCiz();stokGirdiAlaniniCiz();hesapla();v21Commit()})}
function v21NewFeedAdd(){v21Run(()=>{const ad=v21Val('v21NewFeed');if(!ad||yemListesi.some(y=>y.ad.toLocaleLowerCase('tr')===ad.toLocaleLowerCase('tr')))throw Error('Benzersiz yem adı giriniz.');yemListesi.push({id:'d_'+v21Id().replace(/[^a-zA-Z0-9_-]/g,''),ad:ad.slice(0,60),tip:v21Val('v21NewType'),fiyat:0,hp:0,me:0,km:88,sabit:false});v21Write('dinamikYemler',yemListesi);v21El('v21NewFeed').value='';yemFiyatAlaniniCiz();tumPatokYemGirdileriniYenile();stokGirdiAlaniniCiz();v21Commit();alert('Yem eklendi. Stok ve fiyatını giriniz.')})}
function v21Transfer(){v21Run(()=>{if(aktifIsletme?.tur!=='karma')throw Error('Aktarım yalnızca aynı karma işletmede yapılabilir.');const c=v21Cow('v21TransferCow'),p=Number(v21Val('v21TransferPatok')),kg=v21Num('v21TransferKg'),price=v21Num('v21TransferPrice');if(c.cinsiyet!=='Erkek'||c.durum!=='Buzağı'||!p||p>patokSayisi||kg<=0)throw Error('Erkek buzağı, patok ve ağırlık gerekli.');for(let i=1;i<=patokSayisi;i++)if(v21Read('kupeler_p'+i).some(t=>t.kupeNo.toLowerCase()===c.kupe.toLowerCase()))throw Error('Bu küpe besi kayıtlarında zaten var.');const n=patokHayvanSayisi(p),get=k=>v21El('p'+p+'_'+k),oldkg=Number(get('kg').value)||0,oldPrice=Number(get('alisFiyati').value)||0;if(n>0&&(!oldkg||!oldPrice))throw Error('Hedef patok mevcut ağırlık ve alış fiyatı eksik.');if(!confirm('Buzağı besiye aktarılacak. Patok rasyon toplamı sabit kalacak. Devam?'))return;const bakiye=n?yemBakiyesi(p):0;giderHareketi(p,0);
if(!n)get('alisTarihi').value=v21Today();
localStorage.removeItem(APP_PREFIX+'p'+p+'_kg_tam');
const tags=v21Read('kupeler_p'+p);tags.push({id:v21Id(),kupeNo:c.kupe,tagDate:v21Today(),tagPrice:price,alisKg:kg,sonKg:kg,durum:'Normal',not:'Damızlık iç transferi',guncelleme:v21Today()});v21Write('kupeler_p'+p,tags);const cows=v21Read('inekler'),x=cows.find(x=>x.kupe===c.kupe);x.durum='Besiye aktarıldı';x.transfer={p,tarih:v21Today(),kg,price};v21Write('inekler',cows);get('sayi').value=n+1;get('kg').value=(n*oldkg+kg)/(n+1);get('alisKg').value=(n*(Number(get('alisKg').value)||oldkg)+kg)/(n+1);get('alisFiyati').value=(n*oldPrice+price)/(n+1);get('birikmisYem').value=n*bakiye/(n+1);get('aktif').checked=true;v14Movement(p);hesapla();kupeListele(p);v21Commit();alert(yemUyarisi(p,n,n+1))})}
function v21FinancialRows(){const a=[];for(const x of v21Read('sutSatis'))a.push({tarih:x.tarih,type:'Süt satışı',income:Number(x.toplamGelir)||0,expense:0,cash:0,note:`${x.toplamLt} L`});for(const x of v21Read('v21FeedLedger'))a.push({tarih:x.tarih,type:'Yem tüketimi',income:0,expense:x.total,cash:0,note:x.group});for(const x of v21Read('v21Health'))if(x.cost>0)a.push({tarih:x.tarih,type:x.type,income:0,expense:x.cost,cash:0,note:x.kupe+' '+x.note});for(const x of v21Read('v21Finance')){const income=['Buzağı satışı','Diğer gelir'].includes(x.type),cash=x.type==='Yem alımı (nakit)';a.push({tarih:x.tarih,type:x.type,income:income?x.amount:0,expense:!income&&!cash?x.amount:0,cash:cash?x.amount:0,note:x.note})}return a.sort((x,y)=>y.tarih.localeCompare(x.tarih))}
function v21Range(){return [v21Val('v21From')||'0000-01-01',v21Val('v21To')||v21Today()]}
function v21ReportData(from,to){const within=r=>r.tarih>=from&&r.tarih<=to,rows=v21FinancialRows().filter(within),milk=v21Read('v21Milk').filter(within),sales=v21Read('sutSatis').filter(within);const byDay={};for(const s of sales)byDay[s.tarih]=(byDay[s.tarih]||0)+Number(s.toplamLt||0);const actual={};for(const m of milk)actual[m.tarih]=(actual[m.tarih]||0)+m.am+m.pm;for(const [d,n] of Object.entries(actual))byDay[d]=Math.max(n,byDay[d]||0);const sum=k=>rows.reduce((s,r)=>s+Number(r[k]||0),0);return {rows,income:sum('income'),expense:sum('expense'),cash:sum('cash'),liters:Object.values(byDay).reduce((s,n)=>s+n,0)}}
function v21FinanceRender(){const [from,to]=v21Range();if(from>to){v21El('v21FinanceReport').textContent='Başlangıç bitişten sonra olamaz.';return}const r=v21ReportData(from,to);v21Table('v21FinanceReport',['Tarih','Tür','Gelir TL','Maliyet TL','Yem alımı TL','Açıklama'],r.rows.map(x=>[x.tarih,x.type,v21Fmt(x.income),v21Fmt(x.expense),v21Fmt(x.cash),x.note]));const p=document.createElement('p');p.className='result-box';p.textContent=`Gelir ${v21Fmt(r.income)} TL · Kayıtlı maliyet ${v21Fmt(r.expense)} TL · Fark ${v21Fmt(r.income-r.expense)} TL · Yem alımı (nakit) ${v21Fmt(r.cash)} TL · Üretim ${v21Fmt(r.liters)} L · Litre başı kayıtlı maliyet ${r.liters?v21Fmt(r.expense/r.liters)+' TL':'—'}`;v21El('v21FinanceReport').prepend(p);v21Combined(from,to)}
function v21FinanceCSV(){const [from,to]=v21Range();if(from>to)return alert('Tarih aralığını kontrol edin.');excelIndir('damizlik-gider',['Tarih','Kategori','Gelir TL','Maliyet TL','Yem alımı TL','Not'],v21ReportData(from,to).rows.map(x=>[x.tarih,x.type,x.income,x.expense,x.cash,x.note]))}
function v21Dashboard(){const el=v21El('v21Dashboard');if(!el)return;const cows=v21Active(),today=v21Today(),milk=v21Read('v21Milk').filter(x=>x.tarih===today),liters=milk.reduce((s,x)=>s+x.am+x.pm,0),n=cows.filter(x=>x.durum==='Sağmal').length,latest=reproductionStates(),states=cows.map(c=>({c,...latest(c.kupe)})),r=v21ReportData(today,today),cost=v21Read('v21FeedLedger').filter(r=>r.tarih===today).reduce((s,x)=>s+x.total,0),alerts=[];for(const s of states){if(s.status==='Gebe'&&s.due&&s.due<=v21AddDays(today,60))alerts.push(`${s.c.kupe}: tahmini doğum ${s.due}${s.c.durum==='Sağmal'?' · kuruya çıkarma planını kontrol edin':''}`);if(s.status==='Kontrol bekliyor'&&s.check<=today)alerts.push(`${s.c.kupe}: gebelik kontrolü bekliyor`)}const dairyLog=v21Read('v21Milk');for(const c of cows.filter(c=>c.durum==='Sağmal')){const prev=dairyLog.filter(m=>m.kupe===c.kupe).sort((a,b)=>b.tarih.localeCompare(a.tarih));if(prev.length>1&&prev[0].tarih===today&&prev[1].tarih===v21AddDays(today,-1)){const a=prev[1].am+prev[1].pm,b=prev[0].am+prev[0].pm;if(a>0&&b<a*0.8&&(prev[0].pm>0||!prev[1].pm)&&(prev[0].am>0||!prev[1].am))alerts.push(`${c.kupe}: dünkü kayda göre süt %${Math.round((1-b/a)*100)} azaldı; sağım kaydını ve hayvanı kontrol edin.`)}}for(const h of v21Read('v21Health'))if(h.tarih<=today&&h.until>=today&&cows.some(c=>c.kupe===h.kupe))alerts.push(`${h.kupe}: süt arınma kaydı ${h.until} tarihine kadar`);herdDashboard(el,{cows,today,milk,liters,n,states,r,cost,alerts});}
function v21Refresh(){if(!v21El('v21Dashboard'))return;const cows=v21Active(),female=cows.filter(c=>c.cinsiyet!=='Erkek'&&c.durum!=='Buzağı');const opts=a=>a.map(c=>[c.kupe,c.kupe+' · '+c.durum]);for(const [id,a] of [['v21MilkCow',cows.filter(c=>c.durum==='Sağmal')],['v21ReproCow',female],['tohumlamaInekSec',female],['v21CalfMother',female],['v21HealthCow',cows],['v21TransferCow',cows.filter(c=>c.durum==='Buzağı'&&c.cinsiyet==='Erkek')]])v21Select(id,id==='v21MilkCow'?a.map(c=>[c.kupe,c.kupe]):opts(a));v21Select('v21TransferPatok',Array.from({length:patokSayisi},(_,i)=>[i+1,'Patok '+(i+1)]));v21Select('v21StockFeed',yemListesi.map(y=>[y.id,y.ad]));for(const id of ['v21FeedDate','v21MilkDate','v21CalfDate','v21ReproDate','v21HealthDate','v21FinDate','v21To','tohumTarihi'])if(!v21Val(id))v21El(id).value=v21Today();if(!v21Val('v21From'))v21El('v21From').value=v21Today().slice(0,7)+'-01';v21El('v21Group').onchange=v21FeedRender;v21El('v21MilkCow').onchange=milkLoad;v21El('v21MilkDate').onchange=milkLoad;for(const id of ['v21AM','v21PM','v21Discard'])v21El(id).oninput=milkTotal;v21El('v21StockFeed').onchange=v21StockLoad;v21El('v21Unit').onchange=v21StockUnit;v21El('v21Bag').onchange=v21StockBag;v21Dashboard();v21Profiles();stokGoster();gorevMerkeziniGuncelle();salePreview();tohumlamaListele();v21FeedRender();v21StockLoad();milkLoad();v21FinanceRender();const sort=a=>a.sort((x,y)=>y.tarih.localeCompare(x.tarih));const milk=sort(v21Read('v21Milk'));const month=v21Today().slice(0,7);const mm=milk.filter(m=>m.tarih.startsWith(month));const sum=mm.reduce((n,m)=>n+m.am+m.pm,0),disc=mm.reduce((n,m)=>n+m.discard,0);v21El('v21MilkMonthly').textContent=`${month} · Kayıtlı üretim ${v21Fmt(sum)} L · Ayrılan ${v21Fmt(disc)} L · ${new Set(mm.map(m=>m.tarih)).size} kayıtlı gün`;v21Table('v21MilkHistory',['Tarih','Küpe','Sabah L','Akşam L','Toplam L','Ayrılan L'],milk.map(x=>[x.tarih,x.kupe,shiftText(x,'am'),shiftText(x,'pm'),v21Fmt(x.am+x.pm),x.discard]),i=>[['Düzenle',()=>{const x=milk[i];v21El('v21MilkCow').value=x.kupe;if(!v21Val('v21MilkCow'))return alert('Bu hayvan şu an sağmal grubunda değil.');
v21El('v21MilkDate').value=x.tarih;milkLoad();v21El('v21MilkCow').scrollIntoView?.({block:'center'})}]]);const repro=sort(v21Read('v21Repro'));v21Table('v21ReproHistory',['Tarih','Küpe','İşlem','Not'],repro.map(x=>[x.tarih,x.kupe,x.type,x.note]));const calf=v21Read('inekler').filter(c=>c.durum==='Buzağı'||c.dogumKg);v21Table('v21CalfList',['Küpe','Anne','Doğum','Cinsiyet','Doğum kg','Ağız sütü L','Sütten kesme','Durum'],calf.map(c=>[c.kupe,c.anne,c.dogum,c.cinsiyet,c.dogumKg,c.agizSutu,c.sutKesme,c.durum]));const health=sort(v21Read('v21Health'));v21Table('v21HealthHistory',['Tarih','Küpe','İşlem','Açıklama','Kg','Arınma bitişi','Gider TL'],health.map(x=>[x.tarih,x.kupe,x.type,x.note,x.kg||'—',x.until,v21Fmt(x.cost)]));const feed=sort(v21Read('v21FeedLedger'));v21Table('v21FeedHistory',['Tarih','Grup','Baş','Yemler (kg)','Maliyet TL','TL/baş'],feed.map(x=>[x.tarih,x.group,x.n,x.items.map(y=>`${y.ad}: ${v21Fmt(y.kg)}`).join(' · '),v21Fmt(x.total),v21Fmt(x.total/x.n)]));}

function v21Combined(from,to){const el=v21El('v21Combined');if(!el)return;if(aktifIsletme?.tur!=='karma'){el.textContent='Besi karşılaştırması yalnızca karma işletmede gösterilir.';return}const d=v21ReportData(from,to),r=v20GecmisKayitlari(...v20HamKayitlar(),from,to),b=v20Ozet(r.rows);el.textContent=`Damızlık kayıtlı maliyet ${v21Fmt(d.expense)} TL · Besi gerçek yem ${v21Fmt(b.gercek)} TL · Besi tahmini yem ${v21Fmt(b.tahmin)} TL · Besi manuel harcama ${v21Fmt(b.manuel)} TL (yem alımı ${v21Fmt(b.yemAlimi)} TL dahil). Tahmini ve gerçekleşen maliyetleri, alış harcamalarını ve gerçekleşmemiş kesim kârını birleştirerek net kâr üretilmez.`}

// 1.2.6 — Damızlık
function herdOpen(tab){
    const btn=v21El('go-'+tab);
    if(btn)sekmeDegistirDamizlik(tab,btn);
}
function herdNew(){
    herdClose();
    v21El('herdForm').hidden=false;
    v21El('herdHeading').textContent='Hayvan ekle';
    v21El('inekKupe').focus();
}
function herdClose(){
    const form=v21El('herdForm');
    form.hidden=true;
    for(const el of form.querySelectorAll('input'))el.value='';
    v21El('inekKupe').readOnly=false;
    v21El('inekDurum').value='Sağmal';
    v21El('v21Sex').value='Dişi';
}
function herdAction(c,tab,id){
    v21El(id).value=c.kupe;
    if(tab==='v21Milk')v21El('v21MilkDate').value=v21Today();
    herdOpen(tab);
}
function v21Profiles(){
    const box=v21El('inekListesiAlan');
    const g=v21Val('v21Filter'),q=v21Val('v21Find').toLocaleLowerCase('tr');
    v21El('v21Dashboard').querySelectorAll('.herd-chips button').forEach((b,i)=>b.setAttribute('aria-pressed',String(g===v21Groups[i])));
    const all=v21Read('inekler');
    const today=v21Today(), logged=new Map(v21Read('v21Milk').filter(x=>x.tarih===today).map(x=>[x.kupe,x]));
    const list=all.filter(c=>(g==='all'||(g==='missing'?c.durum==='Sağmal'&&needsMilking(logged.get(c.kupe)):['am','pm'].includes(g)?c.durum==='Sağmal'&&shiftStatus(logged.get(c.kupe),g)==='open':g==='out'?!v21InSurvival(c):g?c.durum===g:v21InSurvival(c))) &&
        [c.kupe,c.irk].some(x=>String(x||'').toLocaleLowerCase('tr').includes(q)));
    const latest=reproductionStates();
    const dates=v21Read('v21Health').filter(x=>x.until>=today && x.tarih<=today);
    const e=escapeHTML;
    box.innerHTML=list.map((c,i)=>{
        const active=v21InSurvival(c), milk=logged.get(c.kupe), female=c.cinsiyet!=='Erkek'&&c.durum!=='Buzağı';
        const state=female?latest(c.kupe):{};
        const sub=[c.irk,c.cinsiyet,c.laktasyon?c.laktasyon+'. laktasyon':''].filter(Boolean).join(' · ');
        const info=[milk?'Sabah '+shiftText(milk,'am')+' · Akşam '+shiftText(milk,'pm')+' · '+v21Fmt(milk.am+milk.pm)+' L':c.durum==='Sağmal'?'Sağım girilmedi':'',state.status==='Gebe'?'Gebe'+(state.due?' · '+prettyDay(state.due):''):'',c.durum==='Buzağı'&&v20TarihGecerli(c.dogum)&&c.dogum<=today?(v20GunNo(today)-v20GunNo(c.dogum))+' günlük':''].filter(Boolean).join(' · ');
        const badge=dates.some(t=>t.kupe===c.kupe)?'<span class="hold">Arınma kaydı var</span>':'';
        const rows=[['Doğum',prettyDay(c.dogum)],['Anne',c.anne],['Baba',c.baba],['Alış',c.alisFiyati?v21Fmt(c.alisFiyati)+' ₺':''],['Son süt verimi',c.durum==='Sağmal'&&c.sut!=null?v21Fmt(c.sut)+' L':''],['Not',c.not]].filter(r=>r[1]);
        return `<article class="herd-animal"><header><span class="tag-mark"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m4 5 10-1 8 8-10 10-8-8z"/><circle cx="9" cy="9" r="1.7"/></svg></span><div><b>${e(c.kupe)}</b><small>${e(sub)}</small></div><span class="animal-group">${e(c.durum)}</span></header>${info?'<p>'+e(info)+'</p>':''}${badge}
        <footer>${c.durum==='Sağmal'?'<button data-do="milk">Sağım</button>':''}${active?'<button data-do="health">Sağlık</button>':''}${active&&female?'<button data-do="repro">Üreme</button>':''}<button data-do="more" aria-expanded="false">Detay</button></footer>
        <section hidden><div class="life-log"></div>${rows.map(([k,v])=>'<p>'+k+' · '+e(String(v))+'</p>').join('')}<footer><button data-do="edit">Düzenle</button>${active?'<button data-do="out">Sürü dışı</button>':''}</footer></section></article>`;
    }).join('')||`<p class="herd-empty">${all.length?'Bu filtrede kayıt yok.':'İlk hayvanı ekleyerek sürü takibine başla.'}</p>`;
    box.querySelectorAll('article').forEach((card,i)=>{
        const c=list[i];
        card.onclick=ev=>{
            const btn=ev.target.closest('button');
            if(!btn)return;
            switch(btn.dataset.do){
                case 'milk':herdAction(c,'v21Milk','v21MilkCow');break;
                case 'health':herdAction(c,'v21Health','v21HealthCow');break;
                case 'repro':herdAction(c,'tohumlamaSekmesi','v21ReproCow');v21El('tohumlamaInekSec').value=c.kupe;break;
                case 'edit':v21ProfileEdit(c);break;
                case 'more':{
                    const section=card.querySelector('section');section.hidden=!section.hidden;
                    if(!section.hidden)section.querySelector('.life-log').innerHTML=cowHistory(c.kupe);
                    btn.setAttribute('aria-expanded',String(!section.hidden));btn.textContent=section.hidden?'Detay':'Kapat';break;
                }
                case 'out':
                    if(confirm(c.kupe+' sürüden çıkarılsın mı? Geçmiş kayıtlar korunur.')){
                        const items=v21Read('inekler'), cow=items.find(x=>x.kupe===c.kupe);
                        if(!cow)return;
                        cow.durum='Sürü dışı';v21Write('inekler',items);herdClose();v21Commit();
                    }
            }
        };
    });
    v21El('sutOzetAlan').style.display='none';
}
function prettyDay(date){
    return v20TarihGecerli(date)?new Date(date+'T12:00:00').toLocaleDateString('tr-TR',{day:'numeric',month:'short',year:'numeric'}):'';
}
function herdDashboard(el,{cows,today,milk,liters,n,states,r,cost,alerts}){
    for(const group of v21Groups){
        const warning=herdPlanWarning(group,cows.filter(c=>c.durum===group).length);
        if(warning)alerts.push(warning);
    }
    const pending=shiftList(cows,milk).length;
    const fmt=v21Fmt, done=milk.filter(m=>cows.some(c=>c.kupe===m.kupe&&c.durum==='Sağmal'));
    const net=milk.reduce((t,m)=>t+m.am+m.pm-m.discard,0);
    const avg=done.length?done.reduce((t,m)=>t+m.am+m.pm,0)/done.length:null;
    const totalFeed=v21Read('v21FeedLedger').some(x=>x.tarih===today);
    const due=states.filter(s=>s.status==='Gebe'&&s.due).sort((a,b)=>a.due.localeCompare(b.due))[0];
    const stats=[['Sağım girilen',done.length+' / '+n],['Sağılan başına',avg===null?'—':fmt(avg)+' L'],['Ayrılan sonrası',milk.length?fmt(net)+' L':'—'],['Gelir',fmt(r.income)+' ₺'],['Gider',fmt(r.expense)+' ₺'],['Gelir − gider',fmt(r.income-r.expense)+' ₺'],['Yem gideri / litre',totalFeed&&r.liters?fmt(cost/r.liters)+' ₺':'—'],['Gebe',states.filter(s=>s.status==='Gebe').length]];
    const open=el.querySelector?.('.herd-stats')?.open;
    el.innerHTML=`<div class="herd-hero">
    <svg class="hills" viewBox="0 0 190 104" aria-hidden="true"><circle cx="140" cy="42" r="25" fill="#fada8b"/><path d="M0 85Q60 31 119 54T190 52V104H0" fill="#539e85"/><path d="M18 99Q102 74 190 48V104H18" fill="#a2cf83"/><path d="M153 72V35q0-6 7-6t7 6v37" fill="#e5edcc"/><path d="M150 37q8-18 20 0" fill="#153f36"/><path d="M87 81V55l18-15 20 15 22 1v21" fill="#ffe9c7"/><path d="M82 57l10-15 13-6 32 1 14 21h-30l-8-13-8-4-10 5-9 12" fill="#dc8254"/><path d="M96 80V60h15v20m16-19h6v7h-6zm10 0h6v7h-6z" fill="#174c40"/><path d="M96 60l15 18m0-18L96 78" stroke="#ffedcf" stroke-width="1.3"/><path d="M0 92Q84 53 190 81V104H0" fill="#32745b"/><path d="M34 104Q100 74 190 63v41" fill="#72af70"/><path d="M82 104Q119 80 190 68M112 104Q145 83 190 76m-45 28q20-13 45-18" fill="none" stroke="#c7e993" stroke-width="3"/></svg>
    <small>Bugün · ${prettyDay(today)}</small><b>${milk.length?fmt(liters)+' L':'— L'}</b><span>Kayıtlı süt · ${done.length}/${n} sağmal</span>
    <div><button onclick="herdGroup(-1)"><small>Aktif sürü</small>${cows.length} baş</button><button onclick="herdOpen('damizlikRasyonSekmesi')"><small>Yem gideri</small>${totalFeed?fmt(cost)+' ₺':'—'}</button><button onclick="herdOpen('v21Finance')"><small>Gelir − gider</small>${fmt(r.income-r.expense)} ₺</button></div></div>
    <div class="herd-chips">${v21Groups.map((g,i)=>`<button onclick="herdGroup(${i})">${g} <b>${cows.filter(c=>c.durum===g).length}</b></button>`).join('')}</div>
    ${pending?`<button class="milk-next" onclick="showMissing()">Sağım kaydı eksik <b>${pending} baş ›</b></button>`:''}
    ${alerts.length?`<details class="herd-alerts"><summary>${alerts.length} hatırlatma · Kontrol et</summary>${alerts.map(x=>'<p>'+escapeHTML(x)+'</p>').join('')}</details>`:''}
    <details class="herd-stats" ${open?'open':''}><summary>Gün özeti ve süt grafiği</summary>
    ${due?'<p>Sıradaki tahmini doğum · '+escapeHTML(due.c.kupe)+' · '+prettyDay(due.due)+'</p>':''}
    <div>${stats.map(([k,v])=>'<span>'+k+'<b>'+v+'</b></span>').join('')}</div>${milkGraph()}</details>`;
    v21El('milkChart').innerHTML=milkGraph();
}
function herdGroup(i){
    const select=v21El('v21Filter');select.value=i<0||select.value===v21Groups[i]?'':v21Groups[i];
    v21El('v21Find').value='';v21Profiles();select.scrollIntoView?.({block:'center'});
}
function milkGraph(){
    const rows=v21Read('v21Milk'),days=Array.from({length:7},(_,i)=>{
        const d=v21AddDays(v21Today(),i-6),r=rows.filter(x=>x.tarih===d);
        return {d,v:r.length?r.reduce((a,b)=>a+b.am+b.pm,0):null};
    });
    const peak=Math.max(1,...days.map(x=>x.v||0));
    return `<section class="milk-graph"><b>Son 7 gün · Kayıtlı süt (L)</b><div>${days.map(({d,v})=>`<span>${v===null?'—':v21Fmt(v)}<i style="height:${v?Math.max(3,68*v/peak):2}px"></i>${new Date(d+'T12:00:00').toLocaleDateString('tr-TR',{weekday:'short'})}</span>`).join('')}</div></section>`;
}
function milkLoad(){
    const x=v21Read('v21Milk').find(r=>r.tarih===v21Val('v21MilkDate')&&r.kupe===v21Val('v21MilkCow'));
    for(const key of ['am','pm']){
        const status=shiftStatus(x,key), slot=key.toUpperCase(),input=v21El('v21'+slot);
        v21El('skip'+slot).checked=input.disabled=status==='skip';
        input.value=status==='done'?x[key]:'';
    }
    v21El('v21Discard').value=x?.discard??'';
    v21El('shiftNote').textContent=x&&!x.shifts?'Eski kayıttaki sıfırların hangi vardiyada girildiği belirsiz. Boş alanları kontrol et.':'';

    milkTotal();
}
function milkTotal(){
    const total=Number(v21Val('v21AM'))+Number(v21Val('v21PM')),net=total-Number(v21Val('v21Discard'));
    v21El('milkDaily').innerHTML=`<span>Toplam süt<b>${v21Fmt(total)} L</b></span><span>Ayrılan sonrası<b>${net<0?'Miktarı kontrol et':v21Fmt(net)+' L'}</b></span>`;
}
function v21FeedRender(){
    const el=v21El('v21FeedRows');if(!el)return;
    el.replaceChildren();
    const items=v21RationData(),extra=document.createElement('details');
    const title=document.createElement('summary');title.textContent='Diğer yemler';extra.append(title);
    let count=0;
    for(const y of yemListesi){
        const row=document.createElement('label');row.className='v21-feed-row';
        const name=document.createElement('span');name.textContent=y.ad;
        const input=document.createElement('input');input.type='number';input.min='0';input.step='any';input.inputMode='decimal';input.placeholder='0';input.id='v21Feed_'+y.id;input.value=items[y.id]??'';
        const out=document.createElement('small');out.id='feed-result-'+y.id;
        input.oninput=feedTotals;row.append(name,input,out);
        if(items[y.id]>0||['arpa','yem','saman'].includes(y.id))el.append(row);
        else {extra.append(row);count++;}
    }
    if(count)el.append(extra);
    feedTotals();
}
function feedTotals(){
    const group=v21Val('v21Group'),n=v21Active().filter(c=>c.durum===group).length;
    let cost=0,kg=0,other=0;
    for(const y of yemListesi){
        const qty=Math.max(0,Number(v21Val('v21Feed_'+y.id))||0);
        kg+=qty;cost+=qty*y.fiyat;if(!yemSamanMi(y))other+=qty;
        const out=v21El('feed-result-'+y.id);
        if(out)out.textContent=(n?v21Fmt(qty/n)+' kg/baş':'—')+' · '+v21Fmt(qty*y.fiyat)+' ₺'+(qty>stokKg(y)?' · Stok yetersiz':'');
    }
    const panel=v21El('feedDaily'),warning=herdPlanWarning(group,n);
    if(panel)panel.innerHTML=`<span>${n} baş · Plan<b>${v21Fmt(kg)} kg</b>${n?v21Fmt(kg/n)+' kg/baş':'—'}</span><span>Günlük gider<b>${v21Fmt(cost)} ₺</b>${n?v21Fmt(cost/n)+' ₺/baş':'—'}</span><strong>Saman hariç · ${n?v21Fmt(other/n)+' kg/baş/gün':'—'}</strong>`+(warning?'<div class="herd-warning">'+escapeHTML(warning)+'</div>':'');
}

function herdPlanWarning(group,n){
    const plan=v21Read('v21Rations').find(x=>x.group===group);
    if(!plan||!Number.isInteger(plan.heads)||plan.heads===n)return '';
    const kg=yemListesi.reduce((sum,y)=>sum+(Number(plan.items?.[y.id])||0),0);
    if(!(kg>0))return '';
    const share=n?'Yeni miktar '+v21Fmt(kg/n)+' kg/baş.':'Grupta hayvan kalmadı.';
    return group+' grubu '+plan.heads+' baştan '+n+' başa değişti. Toplam '+v21Fmt(kg)+' kg sabit. '+share+' Yem planını kontrol edin.';
}


// 1.2.7 • Tartım, sürü geçmişi ve satış kontrolü
function sameTag(a,b){return String(a).trim().toLowerCase()===String(b).trim().toLowerCase()}
function inBeef(tag){
    for(let p=1;p<=patokSayisi;p++)if(v21Read('kupeler_p'+p).some(k=>sameTag(k.kupeNo,tag)))return true;
    return false;
}
function weighInsight(p,period,actual,valid){
    if(!valid)return '<div class="check-note">Sürü veya dönem değişti. Güncel grubu karşılaştırmak için iki yeni tartım girin.</div>';
    if(!period)return '<div class="check-note">Artış için önceki tartım veya alış tarihi ile kilosu gerekli.</div>';
    const target=planArtisi(p),diff=actual-target,plan=sonHesaplananPatoklar[p];
    const cost=plan?.hbMaliyet;
    const complete=!yemListesi.some(y=>patokYemToplam(p,y.id)>0&&!(y.fiyat>0));
    return `<div class="trend-block"><small>${escapeHTML(period)}</small><strong>${target>0?(diff>0?'+':'')+v21Fmt(diff)+' kg/gün · Plan farkı':'Artış hedefi girilmedi'}</strong>
        <span>Gerçek ${v21Fmt(actual)} · Plan ${v21Fmt(target)} kg/baş/gün</span>
        <span>1 kg artışın tahmini yem gideri <b>${target>0&&complete&&cost>0?v21Fmt(cost/target)+' ₺':'—'}</b></span><small>Bugünkü rasyon ve planlanan artışla</small></div>`;
}
function showMissing(filter="missing"){
    v21El('v21Find').value='';v21El('v21Filter').value=filter;v21Profiles();
    v21El('v21Filter').scrollIntoView?.({block:'center'});
}
function cowHistory(tag){
    const rows=[];
    function collect(key,describe){
        for(const e of v21Read(key))if(e.kupe===tag&&v20TarihGecerli(e.tarih))rows.push({date:e.tarih,text:describe(e)});
    }
    collect('v21Milk',m=>'Sağım · '+v21Fmt(+m.am + +m.pm)+' L'+(m.discard?' · Ayrılan '+v21Fmt(m.discard)+' L':''));
    collect('tohumlama',e=>'Tohumlama'+(e.sperma?' · '+e.sperma:''));
    collect('v21Repro',e=>[e.type,e.note].filter(Boolean).join(' · '));
    collect('v21Health',e=>[e.type,e.kg?v21Fmt(e.kg)+' kg':'',e.note,e.cost?v21Fmt(e.cost)+' ₺':'',e.until?'Arınma bitişi '+prettyDay(e.until):''].filter(Boolean).join(' · '));
    rows.sort((a,b)=>b.date.localeCompare(a.date));
    const show=r=>`<li><small>${prettyDay(r.date)}</small>${escapeHTML(r.text)}</li>`;
    return rows.length?`<b>Hayvan geçmişi</b><ul>${rows.slice(0,5).map(show).join('')}</ul>${rows.length>5?`<details><summary>Eski kayıtlar (${rows.length-5})</summary><ul>${rows.slice(5).map(show).join('')}</ul></details>`:''}`:'<p>Henüz işlem kaydı yok.</p>';
}
function milkForSale(day){
    const entries=v21Read('v21Milk').filter(x=>x.tarih===day);
    const gross=entries.reduce((a,r)=>a+Number(r.am||0)+Number(r.pm||0),0);
    const discard=entries.reduce((a,r)=>a+Number(r.discard||0),0);
    const logged=new Set(entries.map(x=>x.kupe));
    const holds=v21Read('v21Health').filter(x=>x.tarih<=day&&x.until>=day&&logged.has(x.kupe));
    return {gross,discard,tags:[...new Set(holds.map(h=>h.kupe))],count:entries.length};
}
function salePreview(){
    const el=v21El('saleLive');if(!el)return;
    const day=v21Val('sutSatisTarih'),info=milkForSale(day);
    const val=id=>Number(v21Val(id))||0,total=val('sutSatisToplam');
    const m=val('sutMandiraLt'),p=val('sutPerakendeLt');
    const left=total-info.discard-m-p,rev=m*val('sutMandiraFiyat')+p*val('sutPerakendeFiyat');
    el.innerHTML=`<span>Kayıtlı sağım <b>${info.count?v21Fmt(info.gross)+' L':'—'}</b></span><span>Ayrılan <b>${v21Fmt(info.discard)} L</b></span>
        <span>Satıştan kalan <b>${total?v21Fmt(left)+' L':'—'}</b></span><span>Satış tutarı <b>${v21Fmt(rev)} ₺</b></span>
        ${total&&(total+1e-8<info.gross||left < -1e-8)?'<strong>Üretim, ayrılan süt ve satış miktarlarını kontrol edin.</strong>':''}
        ${info.tags.length?'<strong>Arınma kaydı olan küpeler · '+escapeHTML(info.tags.join(', '))+'. Ayrılan sütü kontrol edin.</strong>':''}
        ${info.gross>0?'<button type="button" onclick="useMilkTotal()">Kayıtlı toplamı kullan</button>':''}`;
}
function useMilkTotal(){v21El('sutSatisToplam').value=stokYuvarla(milkForSale(v21Val('sutSatisTarih')).gross);salePreview()}
for(const id of ['sutSatisTarih','sutSatisToplam','sutMandiraLt','sutMandiraFiyat','sutPerakendeLt','sutPerakendeFiyat'])v21El(id)?.addEventListener('input',salePreview);

// 1.2.8 • Kişisel kayıt, sevkiyat, vardiyalar ve günlük işler
const tagKeys=['tagDate','tagPrice','tagFeed','tagExtra'];
function clearTag(p){
    for(const key of [...tagKeys,'kupe_no','kupe_sonKg','kupe_alisKg','kupe_not'])v21El(key+'_'+p).value='';
    const e=v21El('kupe_no_'+p);e.readOnly=false;e.removeAttribute('data-edit');
    v21El('kupe_durum_'+p).value='Normal';v21El('cancelTag_'+p).hidden=true;
}
function tagInputs(p){
    const data={};
    for(const key of tagKeys){
        const el=v21El(key+'_'+p),value=el.value.trim();
        if(el.validity?.badInput||(value&&(key==='tagDate'?(!v20TarihGecerli(value)||value>v21Today()):(!Number.isFinite(+value)||+value<0)))){
            alert('Alış tarihi ve maliyetleri kontrol edin. Gelecek tarih veya eksi tutar girilemez.');return null;
        }
        data[key]=value===''?null:key==='tagDate'?value:+value;
    }
    return data;
}
function unitDetails(p,k){
    const price=k.tagPrice??(v21Val('p'+p+'_alisFiyati')===''?null:Number(v21Val('p'+p+'_alisFiyati')));
    const feed=k.tagFeed??yemBakiyesi(p);
    const extra=k.tagExtra??(v21El('genelGiderDahilEt').checked&&patokHayvanSayisi(p)?
        v21Read('giderler').reduce((t,g)=>t+(giderDagilimi(g)[p]||0)*Number(g.tutar),0)/patokHayvanSayisi(p):0);
    const date=k.tagDate||v21Val('p'+p+'_alisTarihi');
    const days=v20GunNo(v21Today())-v20GunNo(date);
    const total=price===null?null:Number(price)+Number(feed)+Number(extra);
    return {date,days:days>=0?days:null,price,feed,extra,total};
}
function unitCard(p,k,i,avg){
    const d=unitDetails(p,k),diff=Number(k.sonKg)-Number(k.alisKg);
    const money=x=>x==null?'—':v21Fmt(x)+' ₺';
    const fields=[['Alış',d.price,k.tagPrice],['Yem',d.feed,k.tagFeed],['Diğer',d.extra,k.tagExtra]];
    const detail=fields.map(([label,value,raw])=>`<span>${label}${raw==null?' *':''}<b>${money(value)}</b></span>`).join('');
    return `<article class="unit-card"><header><b>${escapeHTML(String(k.kupeNo))}</b><span>${escapeHTML(k.durum||'Normal')}</span></header>
    <p>${d.days==null?'Alış tarihi eksik':prettyDay(d.date)+(k.tagDate?'':' *')+' · '+d.days+' gündür sende'}</p>
    <p>Alış ${k.alisKg?v21Fmt(k.alisKg)+' kg':'—'} · Son ${k.sonKg?v21Fmt(k.sonKg)+' kg':'—'} ${k.sonKg&&k.alisKg?'('+(diff>0?'+':'')+v21Fmt(diff)+' kg)':''}</p>
    ${avg>0&&k.sonKg>0&&k.sonKg<avg*.9?'<strong>Ortalamanın %10 altında</strong>':''}
    <div class="unit-values">${detail}</div><p class="unit-total">Toplam <b>${money(d.total)}</b></p>
    ${fields.some(x=>x[2]==null)||!k.tagDate?'<small>* Patok verisi kullanıldı. Eksik giderler toplamı düşürebilir.</small>':''}
    <p>${escapeHTML(k.not||'')}</p><footer><button data-act="edit" data-ix="${i}">Düzenle</button><button data-act="delete" data-ix="${i}">Sil</button></footer></article>`;
}
function dispatchData(p){
    const tags=v21Read('kupeler_p'+p),count=patokHayvanSayisi(p),holds=aktifArinmaKontrol(p);
    const hold=holds.map(h=>h.ilac+' · '+h.bitis).join(', ');
    const records=v21Read('v21Health');
    const rows=tags.map(k=>{
        const warnings=[];
        if(!k.sonKg)warnings.push('Son tartım yok');
        if(!k.tagDate)warnings.push('Bireysel alış tarihi yok');
        if(k.durum&&k.durum!=='Normal')warnings.push(k.durum);
        const health=records.filter(x=>sameTag(x.kupe,k.kupeNo)&&x.tarih<=v21Today()&&x.until>=v21Today()).map(x=>'Damızlık arınma kaydı · '+x.until);
        return [String(k.kupeNo),Number(k.sonKg)||'',k.tagDate||'',hold||'Aktif patok kaydı yok',[...warnings,...health].join(' · ')||'—'];
    });
    return {rows,count,hold,missing:count-tags.length};
}
function dispatchRender(p){
    const el=v21El('dispatch_'+p);if(!el)return;
    const {rows,count,hold,missing}=dispatchData(p);
    el.innerHTML=`<strong>Patok ${p} · ${count} baş · ${rows.length} küpe</strong>
    ${missing?'<p class="check-note">'+Math.abs(missing)+(missing>0?' hayvanın küpesi eksik':' fazla küpe kaydı var')+'</p>':''}
    <p class="check-note">${hold?'Aktif arınma · '+escapeHTML(hold):'Aktif patok arınma kaydı yok.'} Bu bir ön kontroldür. Resmî sevk belgesi veya kesim onayı yerine geçmez.</p>
    ${rows.map(r=>'<div class="ship-row"><b>'+escapeHTML(r[0])+' · '+(r[1]?v21Fmt(r[1])+' kg':'—')+'</b><small>'+escapeHTML(r[4])+'</small></div>').join('')}`;
}
function dispatchSheet(p){
    const {rows,count,hold,missing}=dispatchData(p);
    const overview=['Patok '+p+' · '+count+' baş','','',hold||'Aktif patok kaydı yok',missing<0?-missing+' fazla küpe':missing+' eksik küpe'];
    excelIndir('sevkiyat-p'+p+'-'+v21Today(),['Küpe · Ön kontrol','Son kg','Bireysel alış','Patok arınma','Kontrol notları'],[overview,...rows]);
}
function shiftInput(slot){
    const field=v21El('v21'+slot);
    if(field.validity?.badInput)throw Error('Sağım miktarını kontrol edin.');
    return v21El('skip'+slot).checked?'skip':field.value===''?'open':'done';
}
function skipMilking(slot){
    const field=v21El('v21'+slot);field.disabled=v21El('skip'+slot).checked;
    if(field.disabled)field.value='';
    milkTotal();
}
function shiftStatus(r,key){return r?.shifts?.[key]||(+r?.[key]>0?'done':'open')}
function shiftText(r,key){
    const status=shiftStatus(r,key);
    return status==='skip'?'Yapılmadı':status==='done'?v21Fmt(r[key]):r&&!r.shifts?'Belirsiz':'Eksik';
}
function needsMilking(r){return ['am','pm'].some(k=>shiftStatus(r,k)==='open')}
function shiftList(cows,rows,key){
    const index=new Map(rows.map(x=>[x.kupe,x]));
    return cows.filter(c=>c.durum==='Sağmal'&&(key?shiftStatus(index.get(c.kupe),key)==='open':needsMilking(index.get(c.kupe))));
}
function todayBoard(){
    const board=v21El('todayBoard');if(!board)return;
    const today=v21Today(),mode=aktifIsletme?.tur||'karma',jobs=[];
    const add=(text,action,complete=false)=>jobs.push({text,action,complete});
    if(mode!=='besi'){
        const herd=v21Active(),milk=v21Read('v21Milk').filter(x=>x.tarih===today);
        for(const slot of ['am','pm']){
            const pending=shiftList(herd,milk,slot);
            const total=herd.filter(c=>c.durum==='Sağmal').length;
            if(total)add((slot==='am'?'Sabah':'Akşam')+' sağımı · '+(total-pending.length)+'/'+total+' işlendi',()=>{
                goreveGit('damizlikModulu',pending.length?'inekKayitSekmesi':'v21Milk');
                if(pending.length)showMissing(slot);
            },!pending.length);
        }
        const used=v21Read('v21FeedLedger').filter(x=>x.tarih===today);
        for(const group of v21Groups)if(herd.some(c=>c.durum===group)){
            const done=used.some(x=>x.group===group);
            add(group+' yemi · '+(done?'Kaydedildi':'Tüketim bekliyor'),()=>{
                goreveGit('damizlikModulu','damizlikRasyonSekmesi');
                v21El('v21Group').value=group;v21El('v21FeedDate').value=today;v21FeedRender();
            },done);
        }
        for(const c of herd.filter(c=>c.durum==='Buzağı'&&c.sutKesme&&c.sutKesme<=today)){
            if(!v21Read('v21Health').some(h=>h.kupe===c.kupe&&h.type==='Sütten kesme'))add(c.kupe+' · Sütten kesme tarihini kontrol et',()=>{
                goreveGit('damizlikModulu','v21Health');v21El('v21HealthCow').value=c.kupe;
            });
        }
    }
    if(mode!=='damizlik'){
        const actual=localStorage.getItem(APP_PREFIX+'gercekYemModu')==='1';
        for(let p=1;p<=patokSayisi;p++){
            if(!patokHayvanSayisi(p)||!v21El('p'+p+'_aktif')?.checked)continue;
            const done=actual?v21Read('fcrKapali_p'+p).includes(today):yemListesi.some(y=>patokYemToplam(p,y.id)>0);
            add('Patok '+p+' · '+(actual?(done?'Yem günü kapalı':'Yem gününü kontrol et'):(done?'Tahmini yem planı var':'Yem planı eksik')),()=>{
                goreveGit('besiModulu',actual?'stokSekmesi':'rasyonSekmesi');
                if(actual){v21El('v132Patok').value=String(p);v21El('gercekYemPanel').scrollIntoView?.({block:'center'})}
                else {window.selectNewPen?.(p);v21El('patok_'+p).scrollIntoView?.({block:'start'})}
            },done);
        }
    }
    jobs.sort((a,b)=>Number(a.complete)-Number(b.complete));
    board.innerHTML=`<div class="job-head"><b>${prettyDay(today)}</b><span>${jobs.filter(j=>!j.complete).length} açık iş</span></div>`;
    for(const j of jobs){
        const button=document.createElement('button');button.className='job'+(j.complete?' done':'');
        button.textContent=(j.complete?'✓ ':'○ ')+j.text+' ›';button.onclick=j.action;board.append(button);
    }
}


const lastWrites=new Map();
function undoScope(){return JSON.stringify([mevcutKullanici?.uid,APP_PREFIX,v21Today()])}
function rememberFarm(kind,write){
    const p=Number(v21Val('v132Patok')),scope=undoScope();
    const balances=Array.from({length:patokSayisi},(_,i)=>'p'+(i+1)+'_sayi');
    const [label,keys,guard]={
        feed:['Patok '+p+' yem kaydını',['gercekYemDefteri','stok_'+v21Val('v132Yem'),'p'+p+'_birikmisYem'],['fcrHareket_p'+p,'fcrKapali_p'+p,'p'+p+'_sayi','gercekYemModu']],
        dairy:['Grup tüketimini',['v21FeedLedger','v21Rations',...yemListesi.map(y=>'stok_'+y.id)],['inekler']],
        finance:['Son gelir / gider işlemini',['v21Finance'],[]],
        gider:['Son gider işlemini',['giderler'],balances.concat(balances.map((_,i)=>'fcrHareket_p'+(i+1)))]
    }[kind];
    const read=k=>localStorage.getItem(APP_PREFIX+k),before=keys.map(read);
    if(kind==='feed')before[2]=v21Val(keys[2]);
    const result=write();
    if(scope!==undoScope()||before[0]===read(keys[0]))return result;
    const changes=keys.map((k,i)=>({k,from:before[i],to:read(k)})).filter(c=>c.from!==c.to);
    const check=guard.map(k=>({k,to:read(k)}));
    lastWrites.set(kind,{scope,label,changes,check});
    const btn=v21El('revert-'+kind);btn.textContent='↶ '+label+' geri al';btn.hidden=false;
    return result;
}
function undoFarm(kind){
    const tx=lastWrites.get(kind);
    if(!tx)return;
    const forget=()=>{lastWrites.delete(kind);v21El('revert-'+kind).hidden=true};
    if(tx.scope!==undoScope()||[...tx.changes,...tx.check].some(c=>localStorage.getItem(APP_PREFIX+c.k)!==c.to)
        ||tx.changes.some(c=>c.k.endsWith('_birikmisYem')&&Number(v21Val(c.k))!==Number(c.to))){
        forget();return alert('Kayıt, stok, gün veya işletme değişti. Verileri korumak için işlem geri alınmadı.');
    }
    if(!confirm(tx.label+' geri almak istiyor musun?'))return;
    function apply(field){
        for(const c of tx.changes){
            if(c[field]==null)localStorage.removeItem(APP_PREFIX+c.k);
            else localStorage.setItem(APP_PREFIX+c.k,c[field]);
        }
    }
    try{apply('from')}catch(e){apply('to');return alert('Geri alınamadı. Cihazın boş alanını kontrol et.')}
    forget();
    for(const c of tx.changes)if(c.k.endsWith('_birikmisYem'))v21El(c.k).value=c.from??'';
    if(kind==='gider'){v20GiderFormSifirla();giderListele()}
    if(kind==='feed'||kind==='dairy'){yemListesi.forEach(y=>stokGorunumGuncelle(y));stokGoster();v132FeedRender()}
    bulutaYedekleZamanla();hesapla();v21Refresh();
}

