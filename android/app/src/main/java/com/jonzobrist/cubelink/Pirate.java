package com.jonzobrist.cubelink;

import android.content.Context;
import java.io.*;
import java.net.URL;

final class Pirate {
    private static final String URL_PACK="https://github.com/jonzobrist/cube-link/releases/download/pirate-v1/pirate-v1.q8";
    private static final String SHA="a897cee3397cd44a18e7578b29d9cbc7267e2e911b96678ccb12a13d5bcbda00";
    private static final int SIZE=61318414;

    private static File file(Context c) {
        return new File(c.getNoBackupFilesDir(),"pirate-v1-"+SHA.substring(0,8)+".q8");
    }
    static boolean ready(Context c) {return file(c).length()==SIZE;}
    static synchronized void install(Context c,Models.Progress progress) throws Exception {
        Models.download(c,file(c),new URL(URL_PACK),SIZE,SHA,progress);
    }
    private static native String rewrite(String path,String line);
    static synchronized String translate(Context c,String text) throws IOException {
        if(!ready(c) || text.length()>480 || !text.matches("[ -~]+")) throw new IOException("Invalid input");
        System.loadLibrary("pirate");
        String value=rewrite(file(c).getPath(),text);
        if(value==null) throw new IOException("Decoder unavailable");
        return value.trim();
    }
}
