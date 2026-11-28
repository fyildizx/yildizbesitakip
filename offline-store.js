// Account-scoped IndexedDB recovery snapshots. LocalStorage remains the legacy UI adapter.
const offlineDB = new Promise((resolve,reject)=>{const r=indexedDB.open('yildiz-offline-v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('snapshots');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
offlineDB.catch(()=>{});
async function offlineSnapshot(uid,data,base=null){const db=await offlineDB;return new Promise((resolve,reject)=>{const tx=db.transaction('snapshots','readwrite');tx.objectStore('snapshots').put({data,base,at:Date.now()},uid);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});}
async function offlineRead(uid){const db=await offlineDB;return new Promise((resolve,reject)=>{const r=db.transaction('snapshots').objectStore('snapshots').get(uid);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
async function offlineDelete(uid){const db=await offlineDB;return new Promise((resolve,reject)=>{const tx=db.transaction('snapshots','readwrite');tx.objectStore('snapshots').delete(uid);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});}
