package com.jonzobrist.cubelink;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.Base64;
import java.io.*;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

final class Zonos3 {
    static final String CLOUD="https://api.zyphracloud.com/api/v1";
    static final String MODEL="zyphra/ZONOS3-Small";
    static final String LABEL="ZONOS3-Small";
    static final int MAX_BODY=256*1024;
    static final long DEADLINE_MS=90000;

    private static final Object TRANSCRIBE=new Object();
    private static volatile HttpURLConnection active;
    private static volatile boolean cancelled;
    private static volatile long deadline;

    static SharedPreferences prefs(Context c) {return c.getSharedPreferences("zonos3",0);}
    static boolean selected(Context c) {
        return "zonos3".equals(Models.prefs(c).getString("active","parakeet"));
    }
    static boolean hasKey(Context c) {
        Config cfg=peek(c);
        return cfg!=null && !cfg.key.isEmpty();
    }
    static String host(Context c) {return prefs(c).getString("host","cloud");}
    static String customUrl(Context c) {return prefs(c).getString("url","");}
    static String model(Context c) {return prefs(c).getString("model",MODEL);}

    static void cancel() {
        cancelled=true;
        HttpURLConnection conn=active;
        if(conn!=null) try {conn.disconnect();} catch(Exception ignored) {}
    }

    static synchronized void save(Context c,String host,String url,String model,String key) throws IOException {
        String nextHost="custom".equals(host)?"custom":"cloud";
        String nextUrl=url==null?"":url.trim();
        String nextModel=modelId(model);
        if("custom".equals(nextHost) && nextUrl.isEmpty())
            throw new IOException("Enter the self-hosted server URL.");
        String nextBase=baseUrl(nextHost,nextUrl);
        String nextKey=key==null?"":key.trim();
        String previousBase=safeBase(host(c),customUrl(c));
        if(nextKey.isEmpty() && nextBase.equals(previousBase))
            nextKey=boundKey(c,previousBase);
        if("cloud".equals(nextHost) && nextKey.isEmpty())
            throw new IOException("Add a Zyphra Inference Cloud API key.");
        prefs(c).edit()
            .putString("host",nextHost)
            .putString("url",nextUrl)
            .putString("model",nextModel)
            .putString("key",nextKey)
            .putString("keyEndpoint",nextKey.isEmpty()?"":nextBase)
            .apply();
    }

    static synchronized void select(Context c) throws IOException {
        Config cfg=snapshot(c);
        if("cloud".equals(cfg.host) && cfg.key.isEmpty())
            throw new IOException("Add a Zyphra Inference Cloud API key.");
        Models.prefs(c).edit().putString("choice","zonos3").putString("active","zonos3")
            .putString("result","Audio is sent to "+endpointLabel(c)+".").apply();
    }

    static String endpointLabel(Context c) {
        return "custom".equals(host(c))?"the custom ZONOS3-Small server":"Zyphra Inference Cloud";
    }

    static String modelId(String id) throws IOException {
        String model=id==null?"":id.trim();
        if(model.isEmpty()) return MODEL;
        if(model.length()>120) throw new IOException("Model ID is too long.");
        return model;
    }

    static String baseUrl(String host,String custom) throws IOException {
        String raw=("custom".equals(host)?custom:CLOUD);
        if(raw==null) raw="";
        raw=raw.trim().replaceAll("/+$","");
        if(!raw.regionMatches(true,0,"http://",0,7) && !raw.regionMatches(true,0,"https://",0,8))
            throw new IOException("Server URL must start with http:// or https://");
        if(!"custom".equals(host) && !raw.regionMatches(true,0,"https://",0,8))
            throw new IOException("Zyphra Inference Cloud requires HTTPS.");
        String lower=raw.toLowerCase(Locale.ROOT);
        if(!lower.endsWith("/v1") && !lower.endsWith("/api/v1")) raw=raw+"/v1";
        return raw;
    }

    static byte[] wav(short[] pcm) {
        int data=pcm.length*2;
        ByteBuffer buf=ByteBuffer.allocate(44+data).order(ByteOrder.LITTLE_ENDIAN);
        buf.put("RIFF".getBytes(StandardCharsets.US_ASCII));
        buf.putInt(36+data);
        buf.put("WAVEfmt ".getBytes(StandardCharsets.US_ASCII));
        buf.putInt(16);
        buf.putShort((short)1);
        buf.putShort((short)1);
        buf.putInt(16000);
        buf.putInt(32000);
        buf.putShort((short)2);
        buf.putShort((short)16);
        buf.put("data".getBytes(StandardCharsets.US_ASCII));
        buf.putInt(data);
        for(short sample:pcm) buf.putShort(sample);
        return buf.array();
    }

    static String parseTranscript(String body) throws IOException {
        if(body==null) throw new IOException("Empty ZONOS3-Small response");
        String text=body.trim();
        if(text.isEmpty()) return "";
        if(text.charAt(0)=='<') throw new IOException("ZONOS3-Small returned a non-transcript response");
        if(text.charAt(0)!='{' && text.charAt(0)!='[') return text;
        try {
            JSONObject json=new JSONObject(text);
            if(json.has("text")) return json.optString("text","").trim();
            JSONArray choices=json.optJSONArray("choices");
            if(choices!=null && choices.length()>0) {
                JSONObject message=choices.getJSONObject(0).optJSONObject("message");
                if(message!=null) {
                    Object content=message.opt("content");
                    if(content instanceof String) return ((String)content).trim();
                    if(content instanceof JSONArray) {
                        JSONArray parts=(JSONArray)content;
                        StringBuilder out=new StringBuilder();
                        for(int i=0;i<parts.length();i++) {
                            Object part=parts.get(i);
                            if(part instanceof String) out.append(part);
                            else if(part instanceof JSONObject) out.append(((JSONObject)part).optString("text",""));
                        }
                        return out.toString().trim();
                    }
                }
                String alt=choices.getJSONObject(0).optString("text","");
                if(!alt.isEmpty()) return alt.trim();
            }
            throw new IOException("ZONOS3-Small returned no transcript");
        } catch(IOException e) {throw e;}
        catch(Exception e) {throw new IOException("Could not read ZONOS3-Small transcript",e);}
    }

    static String transcribe(Context c, short[] pcm) throws IOException {
        synchronized(TRANSCRIBE) {
            cancelled=false;
            deadline=System.currentTimeMillis()+DEADLINE_MS;
            Config cfg=snapshot(c);
            if("cloud".equals(cfg.host) && cfg.key.isEmpty())
                throw new IOException("Add a Zyphra Inference Cloud API key.");
            byte[] wav=wav(pcm);
            try {
                return parseTranscript(postMultipart(cfg.base+"/audio/transcriptions",cfg.key,cfg.model,wav));
            } catch(HttpStatus missing) {
                if(missing.code!=404 && missing.code!=405 && missing.code!=501) throw missing;
                checkAlive();
                return parseTranscript(postChat(cfg.base+"/chat/completions",cfg.key,cfg.model,wav));
            } finally {
                active=null;
            }
        }
    }

    static final class HttpStatus extends IOException {
        final int code;
        HttpStatus(int code,String message) {super(message); this.code=code;}
    }

    static final class Config {
        final String host,url,model,key,base;
        Config(String host,String url,String model,String key,String base) {
            this.host=host; this.url=url; this.model=model; this.key=key; this.base=base;
        }
    }

    private static Config peek(Context c) {
        try {return snapshot(c);} catch(Exception e) {return null;}
    }

    private static synchronized Config snapshot(Context c) throws IOException {
        String host=host(c), url=customUrl(c), model=model(c);
        String base=baseUrl(host,url);
        return new Config(host,url,model,boundKey(c,base),base);
    }

    private static String boundKey(Context c,String base) {
        String key=prefs(c).getString("key","");
        if(key.isEmpty()) return "";
        String bound=prefs(c).getString("keyEndpoint","");
        if(bound.isEmpty()) bound=safeBase(host(c),customUrl(c));
        return base.equals(bound)?key:"";
    }

    private static String safeBase(String host,String url) {
        try {return baseUrl(host,url);} catch(Exception e) {return "";}
    }

    private static String postMultipart(String url,String key,String model,byte[] wav) throws IOException {
        String boundary="----CubeLinkZonos3"+System.nanoTime();
        HttpURLConnection conn=open(url,key);
        conn.setRequestProperty("Content-Type","multipart/form-data; boundary="+boundary);
        try(OutputStream out=conn.getOutputStream()) {
            writeField(out,boundary,"model",model);
            writeField(out,boundary,"response_format","json");
            writeField(out,boundary,"stream","false");
            out.write(("--"+boundary+"\r\nContent-Disposition: form-data; name=\"file\"; filename=\"speech.wav\"\r\nContent-Type: audio/wav\r\n\r\n").getBytes(StandardCharsets.US_ASCII));
            out.write(wav);
            out.write(("\r\n--"+boundary+"--\r\n").getBytes(StandardCharsets.US_ASCII));
        }
        return read(conn);
    }

    private static String postChat(String url,String key,String model,byte[] wav) throws IOException {
        HttpURLConnection conn=open(url,key);
        conn.setRequestProperty("Content-Type","application/json");
        try {
            JSONObject audio=new JSONObject().put("format","wav").put("data",Base64.encodeToString(wav,Base64.NO_WRAP));
            JSONArray content=new JSONArray()
                .put(new JSONObject().put("type","input_audio").put("input_audio",audio))
                .put(new JSONObject().put("type","text").put("text","Transcribe this recording. Return only the spoken words."));
            JSONObject body=new JSONObject()
                .put("model",model)
                .put("max_tokens",512)
                .put("messages",new JSONArray().put(new JSONObject().put("role","user").put("content",content)));
            try(OutputStream out=conn.getOutputStream()) {
                out.write(body.toString().getBytes(StandardCharsets.UTF_8));
            }
            return read(conn);
        } catch(IOException e) {throw e;}
        catch(Exception e) {throw new IOException("Could not build ZONOS3-Small chat request",e);}
    }

    private static HttpURLConnection open(String url,String key) throws IOException {
        checkAlive();
        HttpURLConnection conn=(HttpURLConnection)new URL(url).openConnection();
        conn.setConnectTimeout(15000);
        conn.setReadTimeout(15000);
        conn.setDoOutput(true);
        conn.setInstanceFollowRedirects(false);
        conn.setRequestMethod("POST");
        conn.setRequestProperty("Accept","application/json");
        if(key!=null && !key.isEmpty()) conn.setRequestProperty("Authorization","Bearer "+key);
        active=conn;
        return conn;
    }

    private static void writeField(OutputStream out,String boundary,String name,String value) throws IOException {
        out.write(("--"+boundary+"\r\nContent-Disposition: form-data; name=\""+name+"\"\r\n\r\n"+value+"\r\n").getBytes(StandardCharsets.UTF_8));
    }

    private static String read(HttpURLConnection conn) throws IOException {
        try {
            checkAlive();
            int code=conn.getResponseCode();
            InputStream in=code>=400?conn.getErrorStream():conn.getInputStream();
            String body="";
            if(in!=null) try(InputStream stream=in) {
                ByteArrayOutputStream out=new ByteArrayOutputStream();
                byte[] buf=new byte[4096];
                for(int n;(n=stream.read(buf))!=-1;) {
                    checkAlive();
                    if(out.size()+n>MAX_BODY) throw new IOException("ZONOS3-Small response is too large");
                    out.write(buf,0,n);
                }
                body=new String(out.toByteArray(),StandardCharsets.UTF_8);
            }
            if(code<200 || code>=300) {
                String detail=body.trim();
                if(detail.length()>180) detail=detail.substring(0,180);
                throw new HttpStatus(code,"ZONOS3-Small request failed (HTTP "+code+(detail.isEmpty()?"":": "+detail)+")");
            }
            return body;
        } finally {
            conn.disconnect();
            if(active==conn) active=null;
        }
    }

    private static void checkAlive() throws IOException {
        if(cancelled) throw new IOException("ZONOS3-Small request cancelled");
        if(System.currentTimeMillis()>deadline) throw new IOException("ZONOS3-Small request timed out");
    }
}
