package com.jonzobrist.cubelink;

import android.widget.Button;
import android.widget.LinearLayout;
import androidx.test.platform.app.InstrumentationRegistry;
import org.junit.Test;
import static org.junit.Assert.*;

public class KeyboardThemeTest {
    @Test public void switchAndRestoreKeyColors() {
        var runner=InstrumentationRegistry.getInstrumentation();
        runner.runOnMainSync(()->{
            var context=runner.getTargetContext();
            var panel=new LinearLayout(context);
            var row=new LinearLayout(context);
            var talk=new Button(context);
            var enter=new Button(context);
            enter.setTag("enter");
            panel.addView(talk);
            panel.addView(row);
            row.addView(enter);
            var original=talk.getTextColors();
            var background=enter.getBackgroundTintList();
            VoiceKeyboard.tintKeys(panel,talk,true);
            VoiceKeyboard.tintKeys(panel,talk,true);
            assertEquals(0xff21ffff,talk.getBackgroundTintList().getDefaultColor());
            assertEquals(0xff184d84,enter.getBackgroundTintList().getDefaultColor());
            VoiceKeyboard.tintKeys(panel,talk,false);
            assertSame(original,talk.getTextColors());
            assertSame(background,enter.getBackgroundTintList());
            assertSame(enter,panel.findViewWithTag("enter"));
        });
    }
}
