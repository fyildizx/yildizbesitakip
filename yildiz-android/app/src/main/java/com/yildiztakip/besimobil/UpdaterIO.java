package com.yildiztakip.besimobil;

import java.io.*;
import java.net.URL;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import javax.net.ssl.HttpsURLConnection;

final class UpdaterIO {
    interface Listener {
        void progress(int percent);
        boolean cancelled();
    }

    static boolean permitted(URL url) {
        String h=url.getHost();
        return "https".equals(url.getProtocol()) && url.getUserInfo()==null
            && (url.getPort()==-1 || url.getPort()==443)
            && ("github.com".equals(h) || "release-assets.githubusercontent.com".equals(h)
                || "objects.githubusercontent.com".equals(h)
                || "github-releases.githubusercontent.com".equals(h));
    }

    static void download(Release release, File dest, Listener listener) throws IOException {
        URL url=new URL(release.url);
        for(int redirect=0;redirect<5;redirect++) {
            if(listener.cancelled())throw new InterruptedIOException();
            if(!permitted(url))throw new SecurityException("Forbidden host");
            HttpsURLConnection c=(HttpsURLConnection)url.openConnection();
            c.setConnectTimeout(10000);
            c.setReadTimeout(15000);
            c.setUseCaches(false);
            c.setInstanceFollowRedirects(false);
            c.setRequestProperty("User-Agent","Yildiz-Ciftlik-Android");
            c.setRequestProperty("Accept-Encoding","identity");
            try {
                int code=c.getResponseCode();
                if(code==301 || code==302 || code==303 || code==307 || code==308) {
                    String where=c.getHeaderField("Location");
                    if(where==null)throw new IOException("Missing redirect");
                    url=new URL(url,where);
                    continue;
                }
                if(code!=200)throw new IOException("Download failed");
                try(InputStream in=c.getInputStream(); OutputStream out=new FileOutputStream(dest)){
                    checkedCopy(in,out,release.bytes,release.digest,listener);
                }
                return;
            } finally { c.disconnect(); }
        }
        throw new IOException("Too many redirects");
    }

    static void checkedCopy(InputStream in,OutputStream out,long bytes,String expected,Listener listener)
            throws IOException {
        MessageDigest hash;
        try { hash=MessageDigest.getInstance("SHA-256"); }
        catch(NoSuchAlgorithmException impossible){ throw new IllegalStateException(impossible); }
        long count=0;
        int last=-1;
        byte[] block=new byte[32768];
        while(true){
            if(listener.cancelled())throw new InterruptedIOException();
            int n=in.read(block);
            if(n<0)break;
            count+=n;
            if(count>bytes)throw new SecurityException("Oversize");
            hash.update(block,0,n);
            out.write(block,0,n);
            int percent=(int)(100L*count/bytes);
            if(percent!=last){ listener.progress(percent);last=percent; }
        }
        if(count!=bytes)throw new EOFException();
        StringBuilder actual=new StringBuilder();
        for(byte b:hash.digest())actual.append(Integer.toHexString((b&255)|256).substring(1));
        if(!expected.equals(actual.toString()))throw new SecurityException("Digest");
    }
}
