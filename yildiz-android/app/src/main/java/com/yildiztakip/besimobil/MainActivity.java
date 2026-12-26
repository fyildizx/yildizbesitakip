package com.yildiztakip.besimobil;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Build;
import android.os.CancellationSignal;
import android.os.Handler;
import android.os.Looper;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.util.Base64;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.View;
import android.widget.FrameLayout;
import android.webkit.*;
import android.widget.Toast;
import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.CustomCredential;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialException;
import androidx.credentials.exceptions.NoCredentialException;
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;
import org.json.JSONObject;
import java.io.ByteArrayInputStream;
import java.io.OutputStream;
import java.util.Collections;
import java.util.concurrent.Executor;

public final class MainActivity extends Activity {
    private static final String HOST="appassets.androidplatform.net";
    private static final Uri ORIGIN=Uri.parse("https://"+HOST);
    private static final String START=ORIGIN+"/index.html";
    private WebView web;
    private WebMessagePort port;
    private CancellationSignal current;
    private ValueCallback<Uri[]> input;
    private byte[] download;
    private final Handler main=new Handler(Looper.getMainLooper());
    private final Executor ui=action -> main.post(action);

    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        web=new WebView(this);
        web.setBackgroundColor(Color.rgb(13,38,48));
        WebSettings settings=web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.setWebViewClient(new WebViewClient(){
            @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest request){
                return asset(request.getUrl());
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest req){
                Uri uri=req.getUrl();
                if(!req.isForMainFrame()) return false;
                if(START.equals(uri.toString()))return false;
                if("https".equals(uri.getScheme()) && !HOST.equals(uri.getHost())){
                    try {startActivity(new Intent(Intent.ACTION_VIEW,uri));}
                    catch(Exception ex){note("Bağlantı açılamadı.");}
                }
                return true;
            }
            @Override public void onPageStarted(WebView v,String url,android.graphics.Bitmap icon){closeBridge();}
            @Override public void onPageFinished(WebView v,String url){
                if(!START.equals(url)||!START.equals(v.getUrl())||port!=null)return;
                WebMessagePort[] channel=v.createWebMessageChannel();
                port=channel[0];
                port.setWebMessageCallback(new WebMessagePort.WebMessageCallback(){
                    @Override public void onMessage(WebMessagePort p,WebMessage msg){
                        if(p==port && START.equals(web.getUrl()))handle(p,msg.getData());
                    }
                });
                v.postWebMessage(new WebMessage("besitakip-android",new WebMessagePort[]{channel[1]}),ORIGIN);
            }
        });
        web.setWebChromeClient(new WebChromeClient(){
            @Override public boolean onShowFileChooser(WebView v,ValueCallback<Uri[]> callback,FileChooserParams params){
                if(input!=null)input.onReceiveValue(null);
                input=callback;
                try {startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/json"),11);}
                catch(Exception ex){input=null;callback.onReceiveValue(null);note("Dosya seçilemedi.");}
                return true;
            }
        });
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            FrameLayout frame = safeFrame(web);
            setContentView(frame);
            WindowInsetsController controller = getWindow().getInsetsController();
            if (controller != null) {
                controller.setSystemBarsAppearance(0, WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                    | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS);
            }
            frame.requestApplyInsets();
        } else {
            // On earlier versions the decor already fits the system bars.
            setContentView(web);
        }
        web.loadUrl(START);
        checkUpdates(false);
    }

    // WebView content ignores View padding. Resize its actual viewport instead.
    @android.annotation.TargetApi(30)
    static FrameLayout safeFrame(View child) {
        FrameLayout frame = new FrameLayout(child.getContext());
        frame.setBackgroundColor(Color.rgb(16,61,53));
        frame.addView(child, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        frame.setOnApplyWindowInsetsListener((v, insets) -> {
            android.graphics.Insets safe = insets.getInsets(WindowInsets.Type.systemBars()
                    | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
            v.setPadding(safe.left, safe.top, safe.right, safe.bottom);
            // The page and its fixed navigation now fit entirely inside the safe area.
            return WindowInsets.CONSUMED;
        });
        return frame;
    }

    private WebResourceResponse asset(Uri uri){
        if(!HOST.equals(uri.getHost()))return null;
        String path=uri.getPath();
        if("https".equals(uri.getScheme()) && uri.getPort()==-1 && path!=null && path.matches("/[A-Za-z0-9._-]+")){
            String type=path.endsWith(".js")?"application/javascript":path.endsWith(".css")?"text/css":
                path.endsWith(".json")?"application/json":path.endsWith(".png")?"image/png":path.equals("/index.html")?"text/html":null;
            if(type!=null)try{return new WebResourceResponse(type,type.equals("image/png")?null:"UTF-8",getAssets().open("web"+path));}
            catch(Exception ignored){}
        }
        return new WebResourceResponse("text/plain","UTF-8",404,"Not Found",Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));
    }

    private void handle(WebMessagePort p,String message){
        try{
            JSONObject request=new JSONObject(message);
            switch(request.getString("action")){
                case "update":
                    checkUpdates(true);
                    break;
                case "google":
                    String id=request.getString("id");
                    if(id.matches("[a-fA-F0-9-]{36}"))google(p,id);
                    break;
                case "print":
                    PrintManager mgr=(PrintManager)getSystemService(PRINT_SERVICE);
                    mgr.print("Yıldız Çiftlik",web.createPrintDocumentAdapter("Yıldız Çiftlik"),
                        new PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build());
                    break;
                case "save":
                    String name=request.getString("name");
                    if(!name.matches("[A-Za-z0-9_.-]{1,100}\\.(xlsx|json)")||download!=null)return;
                    String mime=name.endsWith(".json")?"application/json":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
                    download=Base64.decode(request.getString("base64"),Base64.DEFAULT);
                    startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .setType(mime).putExtra(Intent.EXTRA_TITLE,name),12);
                    break;
            }
        }catch(Exception ex){download=null;note("İşlem tamamlanamadı.");}
    }

    private boolean checking, showResult;
    private void checkUpdates(boolean manual) {
        if(manual){
            showResult=true;
            note("Güncellemeler kontrol ediliyor…");
        }
        if(checking)return;
        checking=true;
        new Thread(()->{
            try {
                String installed=getPackageManager().getPackageInfo(getPackageName(),0).versionName;
                Release next=Release.latest(installed);
                main.post(()->finishUpdateCheck(installed,next));
            } catch(Exception e){
                main.post(()->finishUpdateCheck(null,null));
            }
        },"release-check").start();
    }

    private void finishUpdateCheck(String installed, Release next) {
        checking=false;
        boolean manual=showResult;
        showResult=false;
        if(isFinishing() || isDestroyed())return;
        if(next==null){
            if(manual)note(installed==null?"Sürüm kontrol edilemedi. Daha sonra tekrar dene.":
                "Yıldız Çiftlik "+installed+" güncel.");
            return;
        }
        String info="Yüklü sürüm  "+installed+"\nYeni sürüm  "+next.version;
        if(!next.notes.isEmpty())info+="\n\n"+next.notes;
        info+="\n\nAPK, İndirilenler klasörüne kaydedilir. Kurulumu sen başlatırsın.";
        new android.app.AlertDialog.Builder(this)
            .setTitle("Yeni güncelleme mevcut").setMessage(info)
            .setNegativeButton("Daha sonra",null)
            .setNeutralButton("Tarayıcıdan indir",(dialog,which)->browserDownload(next))
            .setPositiveButton("APK indir",(dialog,which)->downloadRelease(next)).show();
    }

    private void browserDownload(Release next) {
        try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(next.url))); }
        catch (RuntimeException ex) { note("Tarayıcı açılamadı. yildiztakip.com üzerinden indirebilirsin."); }
    }

    // Only the repository, tag and asset URL validated by Release.parse reach this method.
    private void downloadRelease(Release next) {
        if(Build.VERSION.SDK_INT<29){browserDownload(next);return;}
        try {
            android.app.DownloadManager manager=getSystemService(android.app.DownloadManager.class);
            String filename="Yildiz-Ciftlik-"+next.version+"-"+System.currentTimeMillis()+".apk";
            android.app.DownloadManager.Request request=new android.app.DownloadManager.Request(Uri.parse(next.url))
                .setTitle("Yıldız Çiftlik "+next.version)
                .setDescription("Android güncellemesi")
                .setNotificationVisibility(android.app.DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                .setDestinationInExternalPublicDir(android.os.Environment.DIRECTORY_DOWNLOADS,filename);
            manager.enqueue(request);
            note("İndirme sırasına eklendi. İndirilenler klasörünü kontrol et.");
        } catch (RuntimeException error) {
            browserDownload(next);
        }
    }

    private String readClientId() throws java.io.IOException {
        try (java.io.BufferedReader reader=new java.io.BufferedReader(new java.io.InputStreamReader(
                getAssets().open("client-id.txt"),java.nio.charset.StandardCharsets.US_ASCII))) {
            String id=reader.readLine();
            if(id==null || !id.endsWith(".apps.googleusercontent.com"))throw new java.io.IOException("Missing configuration");
            return id;
        }
    }

    private void google(WebMessagePort p,String id){
        if(current!=null)current.cancel();
        final CancellationSignal signal=new CancellationSignal();
        current=signal;
        try{
            GetSignInWithGoogleOption option=new GetSignInWithGoogleOption.Builder(readClientId()).build();
            GetCredentialRequest req=new GetCredentialRequest.Builder().addCredentialOption(option).build();
            CredentialManager.create(this).getCredentialAsync(this,req,signal,ui,
                new CredentialManagerCallback<GetCredentialResponse,GetCredentialException>(){
                    @Override public void onResult(GetCredentialResponse response){
                        if(signal!=current)return;
                        current=null;
                        try{
                            Credential c=response.getCredential();
                            if(c instanceof CustomCredential && GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(c.getType())){
                                String token=GoogleIdTokenCredential.createFrom(c.getData()).getIdToken();
                                reply(p,id,"token",token);
                                return;
                            }
                        }catch(Exception ignored){}
                        reply(p,id,"error","google/config");
                    }
                    @Override public void onError(GetCredentialException e){
                        if(signal!=current)return;
                        current=null;
                        reply(p,id,"error",e instanceof GetCredentialCancellationException?"google/cancel":
                            e instanceof NoCredentialException?"google/missing":"google/config");
                    }
                });
        }catch(Exception ex){current=null;reply(p,id,"error","google/config");}
    }

    private void reply(WebMessagePort p,String id,String key,String value){
        if(p!=port||isFinishing()||isDestroyed()||!START.equals(web.getUrl()))return;
        try{p.postMessage(new WebMessage(new JSONObject().put("id",id).put(key,value).toString()));}
        catch(Exception ignored){note("Giriş yanıtı alınamadı.");}
    }
    @Override protected void onActivityResult(int req,int result,Intent data){
        super.onActivityResult(req,result,data);
        if(req==11 && input!=null){
            input.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result,data));input=null;
        }
        if(req==12){
            byte[] buffer=download;download=null;
            if(result!=RESULT_OK||data==null||data.getData()==null||buffer==null)return;
            try(OutputStream out=getContentResolver().openOutputStream(data.getData())){
                if(out==null)throw new java.io.IOException();
                out.write(buffer);out.flush();note("Dosya kaydedildi.");
            }catch(Exception ex){note("Dosya kaydedilemedi.");}
        }
    }
    @Override public void onBackPressed(){
        web.evaluateJavascript("(()=>{const menu=document.getElementById('menuToggle');if(menu?.getAttribute('aria-expanded')==='true'){menu.click();return true}const m=[...document.querySelectorAll('.modal-overlay')].reverse().find(e=>getComputedStyle(e).display!=='none');if(m){m.style.display='none';return true}const b=document.getElementById('btn-back');if(b && b.offsetHeight){b.click();return true}return false})()",
            value->{if(!"true".equals(value))finish();});
    }
    private void note(String s){Toast.makeText(this,s,Toast.LENGTH_SHORT).show();}
    private void closeBridge(){
        if(current!=null){current.cancel();current=null;}
        if(port!=null){port.close();port=null;}
    }
    @Override protected void onDestroy(){
        closeBridge();
        if(input!=null)input.onReceiveValue(null);
        input=null;download=null;web.destroy();super.onDestroy();
    }
}
