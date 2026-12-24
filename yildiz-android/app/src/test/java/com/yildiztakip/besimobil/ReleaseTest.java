package com.yildiztakip.besimobil;

import org.json.*;
import org.junit.Test;
import static org.junit.Assert.*;
import java.io.IOException;

public class ReleaseTest {
    static JSONObject release(String v) throws JSONException {
        String url="https://github.com/fyildizx/yildizbesitakip/releases/download/v"+v+"/Yildiz-Ciftlik.apk";
        JSONObject apk=new JSONObject().put("name","Yildiz-Ciftlik.apk").put("browser_download_url",url)
            .put("digest","sha256:0000000000000000000000000000000000000000000000000000000000000000").put("size",2138090).put("state","uploaded");
        return new JSONObject().put("draft",false).put("prerelease",false).put("tag_name","v"+v)
            .put("body","Hata düzeltmeleri").put("assets",new JSONArray().put(apk));
    }
    @Test public void validUpdate() throws Exception {
        Release r=Release.parse("1.2.2",release("1.2.10"));
        assertEquals("1.2.10",r.version);
        assertEquals("Hata düzeltmeleri",r.notes);
        assertTrue(r.url.endsWith("/v1.2.10/Yildiz-Ciftlik.apk"));
        assertNotNull(Release.parse("1.9.9",release("2.0.0")));
    }
    @Test public void noDowngrades() throws Exception{
        assertNull(Release.parse("1.2.2",release("1.2.2")));
        assertNull(Release.parse("1.2.2",release("1.2.1")));
        assertNull(Release.parse("1.2.2",release("1.1.10")));
    }
    @Test public void wrongChannel(){
        for(String flag:new String[]{"draft","prerelease"})
            assertThrows(IOException.class,()->Release.parse("1.2.2",release("1.2.3").put(flag,true)));
        assertThrows(IOException.class,()->Release.parse("1.2.2",release("1.2.3-beta")));
    }
    @Test public void missingOrWrongAsset() throws JSONException {
        JSONObject r=release("1.3.0");
        r.getJSONArray("assets").getJSONObject(0).put("browser_download_url","https://example.org/app.apk");
        assertThrows(IOException.class,()->Release.parse("1.2.2",r));
        assertThrows(IOException.class,()->Release.parse("1.2.2",r.put("assets",new JSONArray())));
    }
}
