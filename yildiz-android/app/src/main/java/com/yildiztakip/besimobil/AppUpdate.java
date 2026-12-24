package com.yildiztakip.besimobil;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;
import androidx.core.content.FileProvider;
import java.io.File;
import java.io.IOException;

final class AppUpdate {
    private final Activity host;
    private boolean resumed;
    private Release awaitingPermission;
    private Job active;
    private File waiting;
    private AlertDialog dialog;
    private ProgressBar bar;
    private TextView label;

    AppUpdate(Activity activity){ host=activity; }
    boolean busy(){return awaitingPermission!=null || active!=null || waiting!=null;}
    private void notifyUser(String msg){Toast.makeText(host,msg,Toast.LENGTH_LONG).show();}

    void start(Release next){
        if(busy() || host.isFinishing() || host.isDestroyed())return;
        if(host.getPackageManager().canRequestPackageInstalls()){
            begin(next);
            return;
        }
        new AlertDialog.Builder(host)
          .setTitle("Güncelleme izni")
          .setMessage("Yıldız Çiftlik’in kendi güncellemesini kurabilmesi için ayarlarda bu kaynağa izin ver. Geri döndüğünde indirme başlayacak.")
          .setNegativeButton("Vazgeç",null)
          .setPositiveButton("Ayarları aç",(d,w)->{
              awaitingPermission=next;
              try {
                  host.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                          Uri.parse("package:"+host.getPackageName())));
              } catch(RuntimeException e){
                  awaitingPermission=null;
                  notifyUser("Kurulum ayarı açılamadı. Telefon ayarlarından Yıldız Çiftlik için uygulama yükleme iznini kontrol et.");
              }
          }).show();
    }
    void resume(){
        resumed=true;
        if(awaitingPermission!=null){
            Release next=awaitingPermission;
            awaitingPermission=null;
            if(host.getPackageManager().canRequestPackageInstalls())begin(next);
            else notifyUser("İzin verilmedi. Mevcut sürümü kullanmaya devam edebilirsin.");
        }
        if(waiting!=null)install();
    }
    void pause(){resumed=false;}
    void destroy(){
        if(active!=null)active.cancel=true;
        active=null;
        if(waiting!=null)waiting.delete();
        waiting=null;
        if(dialog!=null)dialog.dismiss();
    }
    private void begin(Release next){
        Job job=new Job(next);
        active=job;
        int pad=Math.round(24*host.getResources().getDisplayMetrics().density);
        LinearLayout box=new LinearLayout(host);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(pad,pad,pad,pad/3);
        label=new TextView(host);
        label.setText("İndirme başlıyor…");
        label.setTextSize(16);
        bar=new ProgressBar(host,null,android.R.attr.progressBarStyleHorizontal);
        bar.setMax(100);
        box.addView(label);
        box.addView(bar,LinearLayout.LayoutParams.MATCH_PARENT,pad);
        dialog=new AlertDialog.Builder(host)
            .setTitle("Yıldız Çiftlik "+next.version)
            .setView(box).setCancelable(false)
            .setNegativeButton("İptal",(d,w)->{job.cancel=true;active=null;}).show();
        new Thread(job,"signed-update").start();
    }
    static boolean matches(String expectedName,String actualName,String expectedVersion,
                           String actualVersion,long oldCode,long newCode,Signature[] installed,Signature[] incoming){
        return expectedName.equals(actualName) && expectedVersion.equals(actualVersion) && newCode>oldCode
            && installed!=null && incoming!=null && installed.length==1 && incoming.length==1
            && installed[0].equals(incoming[0]);
    }
    @SuppressWarnings("deprecation")
    private void verify(File file, Release release) throws PackageManager.NameNotFoundException {
        PackageManager pm=host.getPackageManager();
        boolean modern=Build.VERSION.SDK_INT>=28;
        int flags=modern?PackageManager.GET_SIGNING_CERTIFICATES:PackageManager.GET_SIGNATURES;
        PackageInfo current=pm.getPackageInfo(host.getPackageName(),flags);
        PackageInfo next=pm.getPackageArchiveInfo(file.getAbsolutePath(),flags);
        if(next==null || (modern && (next.signingInfo==null || current.signingInfo==null)))
            throw new SecurityException("Invalid package");
        if(!matches(host.getPackageName(),next.packageName,release.version,next.versionName,
                modern?current.getLongVersionCode():current.versionCode,modern?next.getLongVersionCode():next.versionCode,
                modern?current.signingInfo.getApkContentsSigners():current.signatures,
                modern?next.signingInfo.getApkContentsSigners():next.signatures))
            throw new SecurityException("Update identity mismatch");
    }
    private final class Job implements Runnable,UpdaterIO.Listener {
        final Release release;
        volatile boolean cancel;
        Job(Release next){release=next;}
        @Override public boolean cancelled(){return cancel;}
        @Override public void progress(int p){
            host.runOnUiThread(()->{
                if(active!=this)return;
                bar.setProgress(p);
                label.setText(p==100?"İmza kontrol ediliyor…":"İndiriliyor  %"+p);
            });
        }
        @Override public void run(){
            File target=null;
            try {
                File dir=new File(host.getCacheDir(),"signed-updates");
                if(!dir.isDirectory()&&!dir.mkdirs())throw new IOException();
                File[] old=dir.listFiles();
                if(old!=null)for(File f:old)if(f.lastModified()<System.currentTimeMillis()-86400000L)f.delete();
                target=File.createTempFile("yildiz-",".apk",dir);
                UpdaterIO.download(release,target,this);
                if(cancel){target.delete();return;}
                verify(target,release);
                File ready=target;
                host.runOnUiThread(()->finish(ready,null));
            }catch(Exception ex){
                if(target!=null)target.delete();
                String error=ex instanceof SecurityException
                    ?"Dosya doğrulanamadı. Güvenlik için kurulum durduruldu."
                    :"Güncelleme indirilemedi. İnternet bağlantını ve depolama alanını kontrol et.";
                host.runOnUiThread(()->finish(null,error));
            }
        }
        void finish(File file,String error){
            if(cancel || active!=this || host.isFinishing() || host.isDestroyed()){
                if(file!=null)file.delete();
                return;
            }
            active=null;
            dialog.dismiss();
            if(error!=null){notifyUser(error);return;}
            waiting=file;
            if(resumed)install();
        }
    }
    static Intent installIntent(Uri uri){
        return new Intent(Intent.ACTION_VIEW)
            .setDataAndType(uri,"application/vnd.android.package-archive")
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
    }
    private void install(){
        File apk=waiting;
        waiting=null;
        try{
            if(!host.getPackageManager().canRequestPackageInstalls()||!apk.isFile())throw new SecurityException();
            Uri uri=FileProvider.getUriForFile(host,host.getPackageName()+".updates",apk);
            host.startActivity(installIntent(uri));
        }catch(RuntimeException ex){
            apk.delete();
            notifyUser("Kurulum başlatılamadı. Yıldız Çiftlik için yükleme iznini kontrol et.");
        }
    }
}
