package com.jonzobrist.cubelink;

import android.content.Intent;
import android.provider.Settings;
import android.view.inputmethod.InputMethodManager;
import com.getcapacitor.*;
import com.getcapacitor.annotation.*;

@CapacitorPlugin(name="KeyboardSetup", permissions={@Permission(alias="mic",strings={android.Manifest.permission.RECORD_AUDIO})})
public class KeyboardPlugin extends Plugin {
    private volatile int session;
    private volatile boolean capture;
    private final java.util.concurrent.ExecutorService speech=java.util.concurrent.Executors.newSingleThreadExecutor();
    @PluginMethod public void skin(PluginCall call) {
        getContext().getSharedPreferences("keyboard",0).edit()
            .putBoolean("cyber",call.getBoolean("cyber",true)).apply();
        call.resolve();
    }
    @PluginMethod public void pirate(PluginCall call) {
        if(capture) {call.reject("Finish speaking first.");return;}
        speech.execute(()->{
            try {
                JSObject result=new JSObject();
                if(call.getBoolean("install",false)) {
                    Pirate.install(getContext(),percent->{
                        JSObject progress=new JSObject();
                        progress.put("percent",percent);
                        notifyListeners("pirateDownload",progress);
                    });
                } else {
                    result.put("text",Pirate.translate(getContext(),call.getString("text","")));
                }
                call.resolve(result);
            } catch(Exception|LinkageError error) {
                call.reject("Pirate Mode unavailable. Check the model download and try again.");
            }
        });
    }
    @PluginMethod public void models(PluginCall call) {
        String choice=call.getString("choice");
        if(choice==null) {call.resolve(Models.status(getContext()));return;}
        if(capture) {call.reject("Finish speaking first.");return;}
        Zonos3.cancel();
        speech.execute(()->{
            try {
                if("zonos3".equals(choice)) Zonos3.select(getContext());
                else Models.select(getContext(),choice,pct->{
                    JSObject data=new JSObject();
                    data.put("percent",pct);
                    notifyListeners("download",data);
                });
                call.resolve(Models.status(getContext()));
            } catch(Exception|LinkageError e) {call.reject("Model setup failed. "+e.getMessage());}
        });
    }
    @PluginMethod public void zonos3(PluginCall call) {
        if(capture) {call.reject("Finish speaking first.");return;}
        Zonos3.cancel();
        try {
            Zonos3.save(getContext(),call.getString("host","cloud"),call.getString("url",""),
                call.getString("model",Zonos3.MODEL),call.getString("key",""));
            call.resolve(Models.status(getContext()));
        } catch(Exception e) {call.reject(e.getMessage());}
    }
    @PluginMethod public void enable(PluginCall call) {
        if(getPermissionState("mic")!=PermissionState.GRANTED) requestPermissionForAlias("mic",call,"settings");
        else settings(call);
    }
    @PermissionCallback private void settings(PluginCall call) {
        if(getPermissionState("mic")!=PermissionState.GRANTED) {call.reject("Allow microphone access first.");return;}
        getActivity().startActivity(new Intent(Settings.ACTION_INPUT_METHOD_SETTINGS));
        call.resolve();
    }
    @PluginMethod public void choose(PluginCall call) {
        getActivity().runOnUiThread(()->getActivity().getSystemService(InputMethodManager.class).showInputMethodPicker());
        call.resolve();
    }

    @PluginMethod public void start(PluginCall call) {
        if(getPermissionState("mic")!=PermissionState.GRANTED) requestPermissionForAlias("mic",call,"begin");
        else begin(call);
    }
    @PermissionCallback private void begin(PluginCall call) {
        if(getPermissionState("mic")!=PermissionState.GRANTED) {call.reject("Allow microphone access in Settings.");return;}
        int id=++session;
        capture=true;
        boolean dictate=call.getBoolean("dictate",false);
        int pauseMs=Math.max(320,Math.min(2000,call.getInt("pauseMs",480)));
        getActivity().runOnUiThread(()->getActivity().getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON));
        new Thread(()->record(call,id,dictate,pauseMs),"cube-audio").start();
    }
    @PluginMethod public void stop(PluginCall call) {
        capture=false;
        if(call.getBoolean("discard",false)) { ++session; Zonos3.cancel(); }
        call.resolve();
    }
    @Override protected void handleOnPause() {capture=false; ++session; Zonos3.cancel();}
    @Override protected void handleOnDestroy() {capture=false; ++session; Zonos3.cancel(); speech.shutdownNow();}

    private void phrase(int id, short[] audio, int length) {
        short[] copy=java.util.Arrays.copyOf(audio,length);
        speech.execute(()->{
            if(id!=session) return;
            JSObject result=new JSObject();
            try {
                String text=VoiceKeyboard.transcribe(getContext(),copy).trim();
                result.put("text",text);
            } catch(Exception|LinkageError error) {
                String message=error.getMessage();
                result.put("error",message==null || message.trim().isEmpty()?"Speech recognition failed":message);
            }
            if(id==session) notifyListeners("phrase",result);
        });
    }

    private void record(PluginCall call,int id,boolean dictate,int pauseMs) {
        android.media.AudioRecord in=null;
        boolean started=false;
        boolean bluetooth=call.getBoolean("headset",false);
        Headset route=new Headset();
        try {
            if(bluetooth) route.connect(getContext());
            if(id!=session || !capture) {call.reject("Microphone stopped.");return;}
            int min=android.media.AudioRecord.getMinBufferSize(16000,16,2);
            in=new android.media.AudioRecord(bluetooth?android.media.MediaRecorder.AudioSource.VOICE_COMMUNICATION:
                android.media.MediaRecorder.AudioSource.VOICE_RECOGNITION,
                16000,android.media.AudioFormat.CHANNEL_IN_MONO,android.media.AudioFormat.ENCODING_PCM_16BIT,Math.max(min,8192));
            in.startRecording();
            if(in.getRecordingState()!=android.media.AudioRecord.RECORDSTATE_RECORDING) throw new IllegalStateException();
            if(bluetooth) route.verify(in);
            started=true;
            call.resolve();
            short[] audio=new short[16000*7];
            int count=0,quiet=0,spoken=0;
            double floor=45;
            while(id==session && capture) {
                int n=in.read(audio,count,Math.min(1280,audio.length-count));
                if(n<=0) throw new IllegalStateException();
                if(bluetooth) route.verify(in);
                double sum=0;
                for(int k=count;k<count+n;k++) sum+=(double)audio[k]*audio[k];
                count+=n;
                if(count>=512) {
                    JSObject level=new JSObject();
                    level.put("packed",CubeStream.levels(audio,count));
                    notifyListeners("level",level);
                }
                double rms=Math.sqrt(sum/n);
                if(rms>Math.max(100,3*floor)) {spoken+=n; quiet=0;}
                else {quiet+=n; floor=.94*floor+.06*rms;}
                if(!dictate || (spoken==0 && count>5120)) {
                    int keep=Math.min(count,3840);
                    System.arraycopy(audio,count-keep,audio,0,keep);
                    count=keep;
                }
                if(count==audio.length || (spoken>0 && quiet>=16*pauseMs)) {
                    if(dictate && spoken>=2560) phrase(id,audio,count);
                    count=quiet=spoken=0;
                }
            }
            if(id==session && dictate && spoken>=2560) phrase(id,audio,count);
        } catch(Exception error) {
            if(id==session) capture=false;
            if(!started) call.reject(bluetooth?"Bluetooth mic unavailable. Check headset call audio and Android 12+ support.":"Could not open the phone microphone.");
            else if(id==session) notifyListeners("failed",new JSObject());
        } finally {
            if(in!=null) in.release();
            route.close();
            if(getActivity()!=null) getActivity().runOnUiThread(()->{
                if(!capture && getActivity()!=null) getActivity().getWindow().clearFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            });
            // All earlier phrase callbacks must precede a manual Enter.
            if(started && id==session) speech.execute(()->{
                if(id==session) notifyListeners("drained",new JSObject());
            });
        }
    }
}
