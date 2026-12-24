package com.yildiztakip.besimobil;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URL;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Stable, signed Android releases only. No account or farm data is sent. */
final class Release {
    private static final String REPO = "fyildizx/yildizbesitakip";
    private static final String FILE = "Yildiz-Ciftlik.apk";
    private static final String VERSION = "(0|[1-9][0-9]{0,5})";
    final String version, url, notes, digest;
    final long bytes;
    private Release(String v,String u,String n,long b,String d) {
        version=v; url=u; notes=n; bytes=b; digest=d;
    }

    static Release latest(String installed) throws IOException, JSONException {
        URL endpoint = new URL("https://api.github.com/repos/"+REPO+"/releases/latest");
        HttpsURLConnection c=(HttpsURLConnection)endpoint.openConnection();
        c.setInstanceFollowRedirects(false);
        c.setRequestProperty("Accept","application/vnd.github+json");
        c.setRequestProperty("User-Agent","Yildiz-Ciftlik-Android");
        c.setUseCaches(false);
        c.setConnectTimeout(5000);
        c.setReadTimeout(5000);
        try {
            if (c.getResponseCode()!=200) throw new IOException("Unavailable");
            try (InputStream in=c.getInputStream()) {
                ByteArrayOutputStream data=new ByteArrayOutputStream();
                byte[] buf=new byte[4096];
                int n;
                while ((n=in.read(buf))!=-1) {
                    if(data.size()+n>262144)throw new IOException("Size");
                    data.write(buf,0,n);
                }
                return parse(installed,new JSONObject(data.toString("UTF-8")));
            }
        } finally {c.disconnect();}
    }

    static Release parse(String installed, JSONObject release) throws JSONException, IOException {
        String tag=release.getString("tag_name");
        String pattern=VERSION+"[.]"+VERSION+"[.]"+VERSION;
        if(release.getBoolean("draft") || release.getBoolean("prerelease") ||
                !tag.matches("v"+pattern) || !installed.matches(pattern))throw new IOException("Channel");
        String v=tag.substring(1);
        String[] candidate=v.split("[.]"), local=installed.split("[.]");
        int delta=0;
        for(int i=0; i<3 && delta==0; i++)delta=Integer.parseInt(candidate[i])-Integer.parseInt(local[i]);
        if(delta<=0)return null;
        String url="https://github.com/"+REPO+"/releases/download/"+tag+"/"+FILE;
        JSONArray assets=release.getJSONArray("assets");
        for(int i=0;i<assets.length();i++){
            JSONObject a=assets.getJSONObject(i);
            if (FILE.equals(a.optString("name")) && "uploaded".equals(a.optString("state")) &&
                    url.equals(a.optString("browser_download_url")) && a.optLong("size")>0){
                String note=release.optString("body","").trim();
                if(note.length()>350)note=note.substring(0,350)+"…";
                long size=a.getLong("size");
                String hash=a.optString("digest","");
                if(size>100L*1024*1024 || !hash.matches("sha256:[0-9a-f]{64}"))
                    throw new IOException("Missing or invalid APK metadata");
                return new Release(v,url,note,size,hash.substring(7));
            }
        }
        throw new IOException("APK unavailable");
    }
}
