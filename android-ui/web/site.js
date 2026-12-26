(() => {
  const apk = 'https://github.com/fyildizx/yildizbesitakip/releases/latest/download/Yildiz-Ciftlik.apk';
  for (const id of ['app-version','update-check']) {
    document.getElementById(id).addEventListener('click',()=>location.assign(apk));
  }
  if ('serviceWorker' in navigator && window.isSecureContext) {
    navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(err=>console.warn('Çevrimdışı kurulum başarısız',err));
  }
})();
