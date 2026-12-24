package com.yildiztakip.besimobil;

import android.graphics.Insets;
import android.view.View;
import android.view.WindowInsets;
import android.widget.FrameLayout;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;
import static org.junit.Assert.*;

@RunWith(RobolectricTestRunner.class)
@Config(sdk=35, manifest=Config.NONE)
public class SafeFrameTest {
    private void check(FrameLayout frame, int w, int h, Insets bars, int keyboard, int bottom) {
        WindowInsets insets = new WindowInsets.Builder()
            .setInsets(WindowInsets.Type.statusBars(), Insets.of(0,bars.top,0,0))
            .setInsets(WindowInsets.Type.navigationBars(), Insets.of(bars.left,0,bars.right,bars.bottom))
            .setInsets(WindowInsets.Type.ime(), Insets.of(0,0,0,keyboard))
            .setVisible(WindowInsets.Type.systemBars(),true)
            .setVisible(WindowInsets.Type.ime(),keyboard>0).build();
        assertTrue(frame.dispatchApplyWindowInsets(insets).isConsumed());
        frame.measure(View.MeasureSpec.makeMeasureSpec(w,View.MeasureSpec.EXACTLY),
                      View.MeasureSpec.makeMeasureSpec(h,View.MeasureSpec.EXACTLY));
        frame.layout(0,0,w,h);
        View child=frame.getChildAt(0);
        assertEquals(bars.left,child.getLeft());
        assertEquals(bars.top,child.getTop());
        assertEquals(w-bars.right,child.getRight());
        assertEquals(h-bottom,child.getBottom());
    }

    @Test public void threeButtonsKeyboardAndRotation() {
        FrameLayout root=MainActivity.safeFrame(new View(RuntimeEnvironment.getApplication()));
        Insets bars=Insets.of(0,62,0,82);
        check(root,709,1536,bars,0,82);
        check(root,709,1536,bars,564,564);
        check(root,709,1536,bars,0,82);
        check(root,1536,709,Insets.of(48,42,84,0),0,0);
    }
    @Test public void gestureNavigation() {
        FrameLayout root=MainActivity.safeFrame(new View(RuntimeEnvironment.getApplication()));
        check(root,1080,2340,Insets.of(0,92,0,53),0,53);
    }
}
