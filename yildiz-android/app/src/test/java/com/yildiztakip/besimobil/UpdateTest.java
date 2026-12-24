package com.yildiztakip.besimobil;
import org.junit.Test;
import static org.junit.Assert.*;
import java.io.*;
import java.net.URL;
import java.util.*;
import org.json.JSONObject;

public class UpdateTest implements UpdaterIO.Listener {
    private static final String HASH="ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
    final List<Integer> steps=new ArrayList<>();
    boolean stop;
    public boolean cancelled(){return stop;}
    public void progress(int n){steps.add(n);}
    void run(String text,String hash) throws Exception {
        UpdaterIO.checkedCopy(new ByteArrayInputStream(text.getBytes("UTF-8")),
                new ByteArrayOutputStream(),3,hash,this);
    }
    @Test public void checksDownloads()throws Exception{
        run("abc",HASH);
        assertEquals(Arrays.asList(100),steps);
        assertThrows(SecurityException.class,()->run("abd",HASH));
        assertThrows(SecurityException.class,()->run("abcd",HASH));
        assertThrows(EOFException.class,()->run("ab",HASH));
        stop=true;
        assertThrows(InterruptedIOException.class,()->run("abc",HASH));
    }
    @Test public void redirectRestrictions()throws Exception{
        assertTrue(UpdaterIO.permitted(new URL("https://release-assets.githubusercontent.com/a")));
        for(String url:new String[]{"http://github.com/","https://github.com@example.org/","https://example.org/",
                "https://github.com.example.org/","https://github.com:444/","https://x@github.com/"})
            assertFalse(UpdaterIO.permitted(new URL(url)));
    }
    @Test public void rejectMissingDigestOrHugeFiles()throws Exception {
        JSONObject r=ReleaseTest.release("1.2.6");
        JSONObject apk=r.getJSONArray("assets").getJSONObject(0);
        apk.put("size",200000000L);
        assertThrows(IOException.class,()->Release.parse("1.2.4",r));
        apk.put("size",1000).remove("digest");
        assertThrows(IOException.class,()->Release.parse("1.2.4",r));
    }
    @Test public void realDownloadWhenRequested()throws Exception {
        org.junit.Assume.assumeTrue("true".equals(System.getenv("VERIFY_PUBLIC_DOWNLOAD")));
        Release current=Release.latest("0.0.1");
        File target=File.createTempFile("public-yildiz-", ".apk");
        try{
            UpdaterIO.download(current,target,this);
            assertEquals(current.bytes,target.length());
            assertEquals(100,(int)steps.get(steps.size()-1));
            assertTrue(steps.size()>1);
        }finally{target.delete();}
    }
}
