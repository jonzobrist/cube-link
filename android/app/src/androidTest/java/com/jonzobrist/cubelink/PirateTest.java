package com.jonzobrist.cubelink;

import static org.junit.Assert.*;
import androidx.test.platform.app.InstrumentationRegistry;
import android.os.*;
import org.junit.Test;

public class PirateTest {
    @Test public void offlineRewrite() throws Exception {
        var runner=InstrumentationRegistry.getInstrumentation();
        var context=runner.getTargetContext();
        if(InstrumentationRegistry.getArguments().containsKey("installPirate")) Pirate.install(context,null);
        org.junit.Assume.assumeTrue(Pirate.ready(context));
        String[] inputs={"The server is down.","Hello friend, can you help me?",
            "Good morning everyone.", "Please send the report by Friday.", "Meet me at 3 PM."};
        for(String line:inputs) {
            long start=SystemClock.elapsedRealtime();
            String output=Pirate.translate(context,line);
            Bundle report=new Bundle();
            report.putString("stream","\n"+(SystemClock.elapsedRealtime()-start)+" ms: "+line+" -> "+output+"\n");
            runner.sendStatus(0,report);
            if(line.equals(inputs[0])) assertEquals("The server is down, matey.",output);
            if(line.equals(inputs[1])) assertTrue(output.contains("ye help me"));
        }
        assertEquals("",Pirate.translate(context,"abc ".repeat(120)));
    }
}
