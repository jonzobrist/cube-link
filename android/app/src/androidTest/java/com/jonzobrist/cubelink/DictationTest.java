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
