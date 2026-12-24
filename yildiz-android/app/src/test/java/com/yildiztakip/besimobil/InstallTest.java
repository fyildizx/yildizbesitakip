package com.yildiztakip.besimobil;

import android.content.Intent;
import android.content.pm.Signature;
import android.net.Uri;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;
import static org.junit.Assert.*;

@RunWith(RobolectricTestRunner.class)
@Config(sdk=35,manifest=Config.NONE)
public class InstallTest {
    final Signature[] own={new Signature(new byte[]{1,2})};
    boolean matches(String name,String version,long code,Signature[] sig){
        return AppUpdate.matches("example",name,"1.2.5",version,7,code,own,sig);
    }
    @Test public void ownNewerAppOnly(){
        assertTrue(matches("example","1.2.5",8,own));
        assertFalse(matches("example","1.2.5",8,new Signature[]{new Signature(new byte[]{1,3})}));
        assertFalse(matches("example","1.2.5",8,null));
        assertFalse(matches("other","1.2.5",8,own));
        assertFalse(matches("example","1.2.3",8,own));
        assertFalse(matches("example","1.2.5",7,own));
        assertFalse(matches("example","1.2.5",6,own));
    }
    @Test public void readOnlyInstall(){
        Uri file=Uri.parse("content://example.updates/releases/installer.apk");
        Intent intent=AppUpdate.installIntent(file);
        assertEquals(Intent.ACTION_VIEW,intent.getAction());
        assertEquals(file,intent.getData());
        assertEquals("application/vnd.android.package-archive",intent.getType());
        assertEquals(Intent.FLAG_GRANT_READ_URI_PERMISSION,intent.getFlags());
    }
}
