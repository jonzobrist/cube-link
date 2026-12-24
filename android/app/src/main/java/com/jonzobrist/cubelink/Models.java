package com.jonzobrist.cubelink;

import android.app.ActivityManager;
import android.content.*;
import android.os.*;
import java.io.*;
import java.net.*;
import java.nio.*;
import java.security.*;
import java.util.*;
import com.getcapacitor.JSObject;

enum Models {
    cohere("Cohere Nano", "cohere_nano",445565308,"f0a4de440b240bf4703122749826814f3f21194d1568dac0f14887fcc48762fe"),
    parakeet("Parakeet", "accurate",116518407,"2a817b96d9c9e134d413fbab0d6815bc95dd320a9bafb75f8d03434f04bfbc70"),
    tiny("Tiny", "tiny",13939686,"780722eb868f312ee1725bcd627de8b97627b54db12c932839c42935a83ad3fb");

    final String label,asset,hash;
    final long size;
    Models(String label,String asset,long size,String hash) {
        this.label=label; this.asset=asset; this.size=size; this.hash=hash;
    }
    File file(Context c) {return new File(c.getNoBackupFilesDir(),name()+"-"+hash.substring(0,8)+".tstt");}
    boolean ready(Context c) {return this==parakeet || file(c).length()==size;}
    static SharedPreferences prefs(Context c) {return c.getSharedPreferences("models",0);}
    static Models active(Context c) {
        try {
            Models m=valueOf(prefs(c).getString("active","parakeet"));
            return m.ready(c)?m:parakeet;
        } catch(IllegalArgumentException e) {return parakeet;}
    }
    static JSObject status(Context c) {
        JSObject o=new JSObject();
        o.put("active",Zonos3.selected(c)?Zonos3.LABEL:active(c).label);
        o.put("pirate",Pirate.ready(c));
        o.put("choice",prefs(c).getString("choice","auto"));
        o.put("result",prefs(c).getString("result",""));
        o.put("remote",Zonos3.selected(c));
        o.put("zonos3Host",Zonos3.host(c));
        o.put("zonos3Url",Zonos3.customUrl(c));
        o.put("zonos3Model",Zonos3.model(c));
        o.put("zonos3Key",Zonos3.hasKey(c));
        for(Models m:values()) o.put(m.name(),m.ready(c));
        return o;
    }
    interface Progress {void update(int percent);}
    synchronized File install(Context c,Progress progress) throws Exception {
        URL url=this==parakeet?null:new URL("https://github.com/spelabs-ai/tstt/releases/download/v0.3.0/"+asset+".q8.tstt");
        return download(c,file(c),url,size,hash,progress);
    }
    static File download(Context c, File dest, URL url, long size, String hash, Progress progress) throws Exception {
        if(dest.length()==size) return dest;
        if(dest.getParentFile().getUsableSpace()<size+32000000) throw new IOException("Free up storage and try again.");
        File tmp=new File(dest+".part");
        HttpURLConnection conn=null;
        try {
            if(url!=null) {
                conn=(HttpURLConnection)url.openConnection();
                conn.setConnectTimeout(15000);
                conn.setReadTimeout(30000);
                if(conn.getResponseCode()!=200) throw new IOException("Download failed (HTTP "+conn.getResponseCode()+")");
            }
            MessageDigest sha=MessageDigest.getInstance("SHA-256");
            try(InputStream in=conn==null?c.getAssets().open("parakeet.tstt"):conn.getInputStream();
                OutputStream out=new FileOutputStream(tmp)) {
                byte[] buf=new byte[131072];
                long count=0;
                int last=-1;
                for(int n;(n=in.read(buf))!=-1;) {
                    count+=n;
                    if(count>size || Thread.currentThread().isInterrupted()) throw new IOException("Download interrupted");
                    sha.update(buf,0,n);
                    out.write(buf,0,n);
                    int pct=(int)(count*100/size);
                    if(progress!=null && pct!=last) progress.update(last=pct);
                }
            }
            String actual=String.format(Locale.ROOT,"%064x",new java.math.BigInteger(1,sha.digest()));
            if(tmp.length()!=size || !actual.equals(hash)) throw new IOException("Model verification failed");
            if(!tmp.renameTo(dest)) throw new IOException("Could not save model");
            return dest;
        } finally {
            if(conn!=null) conn.disconnect();
            tmp.delete();
        }
    }
    static boolean hot(Context c) {
        return Build.VERSION.SDK_INT>=29 && c.getSystemService(PowerManager.class).getCurrentThermalStatus()>=PowerManager.THERMAL_STATUS_MODERATE;
    }
    static void select(Context c,String choice,Progress progress) throws Exception {
        StringBuilder result=new StringBuilder();
        Models selected=parakeet;
        if(!choice.equals("auto")) {
            selected=valueOf(choice);
            selected.install(c,progress);
        } else {
            byte[] bytes=new byte[224000];
            try(DataInputStream in=new DataInputStream(c.getAssets().open("benchmark.pcm"))) {in.readFully(bytes);}
            short[] clip=new short[bytes.length/2];
            ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN).asShortBuffer().get(clip);
            ActivityManager.MemoryInfo info=new ActivityManager.MemoryInfo();
            c.getSystemService(ActivityManager.class).getMemoryInfo(info);
            for(Models m:values()) {
                if(!m.ready(c)) continue;
                if(m==cohere && (info.lowMemory || info.availMem<1200000000L || hot(c))) continue;
                long ms;
                try {
                    VoiceKeyboard.runModel(c,m,clip);
                    long start=SystemClock.elapsedRealtime();
                    for(int i=0;i<3;i++)
                        if(VoiceKeyboard.runModel(c,m,clip).trim().isEmpty()) throw new IOException("Empty test transcript");
                    ms=(SystemClock.elapsedRealtime()-start)/3;
                } catch(IOException e) {
                    if(m==parakeet) throw e;
                    result.append(m.label+" unavailable. ");
                    continue;
                }
                result.append(m.label+" "+ms+" ms. ");
                if((ms<=650 && !hot(c)) || m==tiny) {selected=m;break;}
            }
        }
        prefs(c).edit().putString("choice",choice).putString("active",selected.name()).putString("result",result.toString()).apply();
    }
}
