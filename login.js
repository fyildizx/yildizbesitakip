// One form with explicit login, registration and recovery modes.
// Credential Manager is used only in the Android build that provides the native channel.
(() => {
  const $ = id => document.getElementById(id);
  const form=$('loginForm'), email=$('auth-email'), password=$('auth-sifre'), confirm=$('auth-confirm');
  const submit=$('btn-giris'), google=$('btn-google'), back=$('btn-back'), register=$('btn-kayit'), reset=$('btn-forgot'), show=$('btn-show'), status=$('auth-hata');
  const mode=document.documentElement.dataset.login || 'web';
  const titles={
    login:['Yıldız Çiftlik','Çiftlik hesabına giriş yap.','Giriş yap'],
    register:['Yeni hesap oluştur','Bu işlem yeni bir çiftlik hesabı açar. Mevcut kayıtların için önceki hesabınla giriş yap.','Hesabı oluştur'],
    reset:['Şifreni yenile','Uygulama şifreni yenilemek için kayıtlı e-posta adresini gir.','Sıfırlama bağlantısı gönder']
  };
  const errors={
    'auth/invalid-email':'Geçerli bir e-posta adresi gir.',
    'auth/email-already-in-use':'Bu e-posta kayıtlı. Giriş ekranına dönüp mevcut hesabını kullan.',
    'auth/user-disabled':'Hesabın devre dışı bırakılmış.',
    'auth/weak-password':'Şifre çok zayıf. Daha uzun bir şifre belirle.',
    'auth/password-does-not-meet-requirements':'Şifre hesap kurallarına uymuyor. Büyük ve küçük harf, rakam ve simge kullanmayı dene.',
    'auth/too-many-requests':'Çok fazla deneme yapıldı. Bir süre sonra tekrar dene.',
    'auth/operation-not-allowed':'Bu giriş yöntemi Firebase’de kapalı. Authentication → Sign-in method bölümünü kontrol et.',
    'auth/network-request-failed':'Firebase’e ulaşılamadı. İnternet bağlantını kontrol et.',
    'auth/unauthorized-domain':'Bu alan adına Firebase’de Google girişi izni verilmemiş.',
    'auth/popup-blocked':'Tarayıcı Google giriş penceresini engelledi. Bu siteye açılır pencere izni ver.',
    'auth/popup-closed-by-user':'Google giriş penceresi kapatıldı.',
    'auth/account-exists-with-different-credential':'Bu adresle farklı bir oturum açma yöntemi kayıtlı. Önceki giriş yöntemini kullan.',
    'auth/invalid-api-key':'Firebase uygulama anahtarı geçersiz.',
    'auth/app-not-authorized':'Firebase bu sürüme izin vermiyor. Proje ayarlarını kontrol et.',
    'app/unavailable':'Oturum hizmeti başlatılamadı. Uygulamayı kapatıp yeniden aç.',
    'google/cancel':'Google ile giriş iptal edildi.',
    'google/missing':'Google hesabı bulunamadı. Telefonda bir Google hesabı olduğundan emin ol.',
    'google/config':'Google hesabı açılamadı. Google Play Hizmetleri ile Firebase paket ve SHA-1 kaydını kontrol et.',
    'google/bridge':'Android hesap seçicisi hazır değil. Uygulamayı yeniden aç.',
    'app/timeout':'Yanıt gecikti. Bağlantını kontrol et. İşlem tamamlanmış olabilir, yeniden hesap oluşturmadan önce giriş yapmayı dene.'
  };
  let page='login', busy=false;
  function notice(text='',kind='error'){
    status.textContent=text; status.dataset.kind=kind; status.hidden=!text;
    if(text) status.scrollIntoView?.({block:'nearest'});
  }
  function lock(value){
    busy=value;
    [submit,google,register,reset,back,show].forEach(b=>b.disabled=value);
    form.setAttribute('aria-busy',String(value));
    email.readOnly=password.readOnly=confirm.readOnly=value;
    submit.textContent=value?'Lütfen bekle…':titles[page][2];
  }
  function change(next){
    if(busy)return;
    page=next;
    const creating=next==='register', login=next==='login', forgot=next==='reset';
    $('auth-title').textContent=titles[next][0];
    $('auth-description').textContent=titles[next][1];
    $('google-row').hidden=register.hidden=reset.hidden=!login;
    back.hidden=login;
    $('password-row').hidden=password.disabled=forgot;
    $('confirm-row').hidden=confirm.disabled=!creating;
    password.autocomplete=creating?'new-password':'current-password';
    password.placeholder=creating?'En az 6 karakter':'Uygulama şifren';
    password.value=confirm.value='';password.type='password';
    show.textContent='Göster';show.setAttribute('aria-pressed','false');
    submit.textContent=titles[next][2];notice();
  }
  function errorText(e,method){
    const code=e?.code||'';
    if(['auth/wrong-password','auth/user-not-found','auth/invalid-login-credentials','auth/invalid-credential'].includes(code)){
      return method==='google'?'Google oturumu kabul edilmedi. Firebase Google ayarlarını kontrol et.':'E-posta veya uygulama şifresi hatalı. Daha önce Google ile giriş yaptıysan aynı yöntemi seç.';
    }
    return errors[code]||('İşlem tamamlanamadı. '+(/^(auth|google|app)\/[a-z0-9-]+$/.test(code)?'Hata kodu '+code:'Uygulamayı yeniden açıp tekrar dene.'));
  }
  function invalid(el,message){notice(message);el.focus();return false}
  function service(){
    if(typeof auth==='undefined'||!auth||typeof uygulamaBaslat!=='function') throw {code:'app/unavailable'};
    return auth;
  }
  async function run(method){
    if(busy)return;
    const mail=email.value.trim(),pass=password.value;
    if(method!=='google'){
      if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail))return invalid(email,'Geçerli bir e-posta adresi gir.');
      if(method!=='reset'&&!pass)return invalid(password,'Uygulama şifreni gir.');
      if(method==='register'&&pass.length<6)return invalid(password,'En az 6 karakterden oluşan bir şifre gir.');
      if(method==='register'&&pass!==confirm.value)return invalid(confirm,'Şifreler aynı değil. İkinci şifreyi kontrol et.');
    }
    if(navigator.onLine===false)return notice('İnternet bağlantısı yok. Bağlandıktan sonra tekrar dene.');
    if(method==='google'&&mode==='browser'){
      notice('Google ile giriş tarayıcıda devam eder. Oturum web sürümünde açık kalır.','info');
      location.assign('https://yildiztakip.com/#google-login');
      return;
    }
    lock(true);
    notice({login:'Giriş yapılıyor…',register:'Hesap oluşturuluyor…',reset:'Bağlantı isteniyor…',google:'Google hesabını seç…'}[method],'info');
    let timer;
    try{
      const sdk=service();
      let operation;
      if(method==='login')operation=sdk.signInWithEmailAndPassword(mail,pass);
      if(method==='register')operation=sdk.createUserWithEmailAndPassword(mail,pass);
      if(method==='reset')operation=sdk.sendPasswordResetEmail(mail);
      if(method==='google'){
        if(mode==='native'){
          if(!window.pickGoogleAccount)throw {code:'google/bridge'};
          operation=window.pickGoogleAccount().then(token=>sdk.signInWithCredential(firebase.auth.GoogleAuthProvider.credential(token)));
        }else{
          const provider=new firebase.auth.GoogleAuthProvider();
          provider.setCustomParameters({prompt:'select_account'});
          operation=sdk.signInWithPopup(provider);
        }
      }
      await Promise.race([operation,new Promise((_,reject)=>{timer=setTimeout(()=>reject({code:'app/timeout'}),method==='google'?120000:30000)})]);
      password.value=confirm.value='';
      if(method==='reset'){
        lock(false);change('login');
        notice('Bu adresle kayıtlı bir hesap varsa sıfırlama bağlantısı gönderildi. Gelen kutusunu ve spam klasörünü kontrol et.','ok');
      }else notice('Giriş başarılı. Çiftlik kayıtların açılıyor…','ok');
    }catch(e){notice(errorText(e,method))}
    finally{clearTimeout(timer);lock(false)}
  }
  form.addEventListener('submit',event=>{event.preventDefault();run(page)});
  register.addEventListener('click',()=>change('register'));
  reset.addEventListener('click',()=>change('reset'));
  back.addEventListener('click',()=>change('login'));
  google.addEventListener('click',()=>run('google'));
  show.addEventListener('click',()=>{const reveal=password.type==='password';password.type=reveal?'text':'password';show.textContent=reveal?'Gizle':'Göster';show.setAttribute('aria-pressed',String(reveal))});
  change('login');
  if(mode==='browser') google.textContent='Google ile giriş · Tarayıcıda aç';
  if(mode==='web'&&location.hash==='#google-login') notice('Google ile devam et düğmesine dokun. Oturumun bu tarayıcıda açılacak.','info');
  try {service()}catch(_){
    $('yukleniyor-ekrani').style.display='none';$('auth-ekrani').style.display='flex';
    notice(errors['app/unavailable']);
  }
})();
