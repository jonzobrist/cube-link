package com.jonzobrist.cubelink;

import static org.junit.Assert.*;
import android.os.Bundle;
import android.os.SystemClock;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.*;
import java.nio.*;
import java.util.*;
import org.junit.Test;

public class DictationTest {
    @Test public void offlineSpeech() throws Exception {
        var runner=InstrumentationRegistry.getInstrumentation();
        byte[] data=new byte[7*16000*2];
        try(var input=new DataInputStream(runner.getContext().getAssets().open("dictation.pcm"))) {
            input.readFully(data);
        }
        short[] pcm=new short[data.length/2];
        ByteBuffer.wrap(data).order(ByteOrder.LITTLE_ENDIAN).asShortBuffer().get(pcm);
        if(InstrumentationRegistry.getArguments().containsKey("allModels")) {
            var c=runner.getTargetContext();
            var battery=c.getSystemService(android.os.BatteryManager.class);
            for(Models m:new Models[]{Models.tiny,Models.parakeet,Models.cohere}) {
                m.install(c,null);
                long charge=battery.getLongProperty(android.os.BatteryManager.BATTERY_PROPERTY_CHARGE_COUNTER);
                long start=SystemClock.elapsedRealtime();
                List<Long> times=new ArrayList<>();
                String transcript="";
                boolean hot=false;
                do {
                    long tick=SystemClock.elapsedRealtime();
                    transcript=VoiceKeyboard.runModel(c,m,pcm);
                    times.add(SystemClock.elapsedRealtime()-tick);
                    hot|=Models.hot(c);
                } while(SystemClock.elapsedRealtime()-start<30000);
                Bundle report=new Bundle();
                report.putString("stream",m+" cold "+times.remove(0)+" ms, warm count "+times.size()+
                    ", first/last "+times.get(0)+"/"+times.get(times.size()-1)+" ms, hot "+hot+
                    ", charge delta uAh "+(charge-battery.getLongProperty(android.os.BatteryManager.BATTERY_PROPERTY_CHARGE_COUNTER))+
                    "\n"+transcript+"\n");
                runner.sendStatus(0,report);
                assertTrue(transcript.toLowerCase(Locale.ROOT).contains("headaches"));
            }
            Models.select(c,"auto",null);
            Bundle status=new Bundle();
            status.putString("stream",Models.status(c).toString());
            runner.sendStatus(0,status);
        }
        long[] timings=new long[6];
        String text="";
        for(int i=0;i<timings.length;i++) {
            long start=SystemClock.elapsedRealtime();
            text=VoiceKeyboard.transcribe(runner.getTargetContext(),pcm);
            timings[i]=SystemClock.elapsedRealtime()-start;
        }
        Bundle result=new Bundle();
        result.putString("stream","7s sample, cold then warm decodes (ms): "+Arrays.toString(timings)+"\n"+text+"\n");
        runner.sendStatus(0,result);
        assertTrue(text.toLowerCase(Locale.ROOT).contains("headaches"));
    }
}
