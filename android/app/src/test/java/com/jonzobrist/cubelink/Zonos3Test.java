package com.jonzobrist.cubelink;

import static org.junit.Assert.*;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import org.junit.Test;

public class Zonos3Test {
    @Test public void cloudAndCustomBaseUrls() throws Exception {
        assertEquals(Zonos3.CLOUD, Zonos3.baseUrl("cloud",""));
        assertEquals("http://192.168.1.10:8000/v1", Zonos3.baseUrl("custom","http://192.168.1.10:8000"));
        assertEquals("https://gpu.example/v1", Zonos3.baseUrl("custom","https://gpu.example/v1/"));
        assertEquals(Zonos3.CLOUD, Zonos3.baseUrl("custom", Zonos3.CLOUD+"/"));
        try { Zonos3.baseUrl("custom","192.168.1.10:8000"); fail(); }
        catch(Exception expected) {}
        assertEquals(Zonos3.CLOUD, Zonos3.baseUrl("cloud","http://example.invalid"));
    }

    @Test public void wavWrapsSixteenKilohertzMonoPcm() {
        short[] pcm={0, 1, -2, 32767};
        byte[] wav=Zonos3.wav(pcm);
        assertEquals(44+pcm.length*2, wav.length);
        assertEquals("RIFF", new String(wav,0,4));
        assertEquals("WAVE", new String(wav,8,4));
        ByteBuffer buf=ByteBuffer.wrap(wav).order(ByteOrder.LITTLE_ENDIAN);
        assertEquals(16000, buf.getInt(24));
        assertEquals(1, buf.getShort(22));
        assertEquals(16, buf.getShort(34));
        assertEquals(pcm.length*2, buf.getInt(40));
        assertEquals(1, buf.getShort(46));
        assertEquals(-2, buf.getShort(48));
    }

    @Test public void modelIdDefaultsAndRejectsOverflow() throws Exception {
        assertEquals(Zonos3.MODEL, Zonos3.modelId(""));
        assertEquals("Zyphra/ZONOS3-Small", Zonos3.modelId(" Zyphra/ZONOS3-Small "));
        try { Zonos3.modelId("x".repeat(121)); fail(); }
        catch(Exception expected) {}
    }

    @Test public void rejectsHtmlTranscriptBodies() throws Exception {
        try { Zonos3.parseTranscript("<html>login</html>"); fail(); }
        catch(Exception expected) {}
        assertEquals("hello there", Zonos3.parseTranscript("hello there"));
    }
}
