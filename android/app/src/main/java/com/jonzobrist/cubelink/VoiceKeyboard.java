package com.jonzobrist.cubelink;

import android.inputmethodservice.InputMethodService;
import android.media.*;
import android.os.*;
import android.text.InputType;
import android.view.*;
import android.view.inputmethod.*;
import android.widget.*;
import java.io.*;
import java.util.Arrays;
import java.util.concurrent.*;
import java.util.concurrent.atomic.*;

public class VoiceKeyboard extends InputMethodService {
    private static native byte[] decode(String path, short[] pcm);
    private static final ExecutorService decoder = Executors.newSingleThreadExecutor();
    private final Handler ui = new Handler(Looper.getMainLooper());
    private Button talk;
    private boolean hold;
    private int pointer=MotionEvent.INVALID_POINTER_ID;

    private String readyLabel() { return hold ? "Hold to talk" : "Tap to dictate"; }
    private void releaseVoice() {
        if(!listening) return;
        listening=false;
        talk.setEnabled(false);
        status.setText("Transcribing…");
    }
    private TextView status;
    private volatile int generation;
    private volatile boolean listening;
    private boolean composing;
    private CubeStream cube;

    private Button button(String label, View.OnClickListener action) {
        Button b=new Button(this);
        b.setText(label);
        b.setMinWidth(0);
        b.setMinimumWidth(0);
        b.setMinHeight((int)(56*getResources().getDisplayMetrics().density));
        b.setPadding(4,4,4,4);
        b.setAllCaps(false);
        b.setOnClickListener(action);
        return b;
    }

    @Override public View onCreateInputView() {
        LinearLayout panel=new LinearLayout(this);
        panel.setOrientation(LinearLayout.VERTICAL);

        panel.setPadding(24,28,24,36);
        status=new TextView(this);

        status.setGravity(Gravity.CENTER);
        status.setTextSize(17);
        panel.addView(status);
        var prefs=getSharedPreferences("keyboard",MODE_PRIVATE);
        hold=prefs.getBoolean("hold",true);
        talk=button(readyLabel(),v->{
            if(listening) releaseVoice();
            else if(!hold) startVoice();
            else status.setText("Choose tap mode for single-tap control");
        });
        talk.setOnTouchListener((v,e)->{
            if(!hold) return false;
            int action=e.getActionMasked();
            if(action==MotionEvent.ACTION_DOWN && v.isEnabled() && !listening) {
                pointer=e.getPointerId(0);
                startVoice();
            } else if(action==MotionEvent.ACTION_CANCEL || action==MotionEvent.ACTION_UP ||
                    (action==MotionEvent.ACTION_POINTER_UP && e.getPointerId(e.getActionIndex())==pointer)) {
                pointer=MotionEvent.INVALID_POINTER_ID;
                releaseVoice();
            }
            return true;
        });
        Button mode=button(hold?"Use tap mode":"Use hold mode",v->{
            if(listening || !talk.isEnabled()) return;
            hold=!hold;
            prefs.edit().putBoolean("hold",hold).apply();
            talk.setText(readyLabel());
            ((Button)v).setText(hold?"Use tap mode":"Use hold mode");
        });
        panel.addView(mode);
        panel.addView(talk);
        LinearLayout row=new LinearLayout(this);
        row.addView(button("Keyboard",v->getSystemService(InputMethodManager.class).showInputMethodPicker()));
        row.addView(button("Space",v->{if(!listening && talk.isEnabled()) getCurrentInputConnection().commitText(" ",1);}));
        row.addView(button("⌫",v->{if(!listening && talk.isEnabled()) getCurrentInputConnection().deleteSurroundingText(1,0);}));
        row.addView(button("↵",v->{
            if(!listening && talk.isEnabled() && !sendDefaultEditorAction(true))
                sendDownUpKeyEvents(android.view.KeyEvent.KEYCODE_ENTER);
        }));
        for(int i=0;i<row.getChildCount();i++) {
            row.getChildAt(i).setLayoutParams(new LinearLayout.LayoutParams(0,-2,1));
        }
        row.getChildAt(2).setContentDescription("Backspace");
        row.getChildAt(3).setTag("enter");
        row.getChildAt(3).setContentDescription("Enter or editor action");
        status.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        panel.addView(row);
        applySkin(panel);
        return panel;
    }

    private void applySkin(LinearLayout panel) {
        boolean cyber=getSharedPreferences("keyboard",MODE_PRIVATE).getBoolean("cyber",true);
        panel.setBackgroundColor(cyber ? 0xff080819 : 0xff101927);
        status.setTextColor(cyber ? 0xff21ffff : 0xffbdff68);
        tintKeys(panel,talk,cyber);
    }

    static void tintKeys(ViewGroup group,Button talk,boolean cyber) {
        for(int i=0;i<group.getChildCount();i++) {
            View child=group.getChildAt(i);
            if(child instanceof ViewGroup nested) tintKeys(nested,talk,cyber);
            if(child instanceof Button key) {
                if(key.getTag(R.id.original_key_text)==null) {
                    key.setTag(R.id.original_key_background,key.getBackgroundTintList());
                    key.setTag(R.id.original_key_text,key.getTextColors());
                }
                key.setBackgroundTintList(cyber ? android.content.res.ColorStateList.valueOf(
                    key==talk ? 0xff21ffff : 0xff184d84) :
                    (android.content.res.ColorStateList)key.getTag(R.id.original_key_background));
                key.setTextColor(cyber ? android.content.res.ColorStateList.valueOf(
                    key==talk ? 0xff080819 : 0xffe7ffff) :
                    (android.content.res.ColorStateList)key.getTag(R.id.original_key_text));
            }
        }
    }

    @Override public void onStartInputView(EditorInfo info, boolean restarting) {
        super.onStartInputView(info,restarting);
        applySkin((LinearLayout)talk.getParent());
        cancel();
        int variant=info.inputType & InputType.TYPE_MASK_VARIATION;
        boolean password=variant==InputType.TYPE_TEXT_VARIATION_PASSWORD ||
            variant==InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD ||
            variant==InputType.TYPE_TEXT_VARIATION_WEB_PASSWORD ||
            ((info.inputType & InputType.TYPE_MASK_CLASS)==InputType.TYPE_CLASS_NUMBER &&
             variant==InputType.TYPE_NUMBER_VARIATION_PASSWORD);
        Button enter=(Button)((LinearLayout)talk.getParent()).findViewWithTag("enter");
        boolean submit=(info.imeOptions & EditorInfo.IME_MASK_ACTION)==EditorInfo.IME_ACTION_SEND &&
            (info.imeOptions & EditorInfo.IME_FLAG_NO_ENTER_ACTION)==0;
        enter.setText(submit?"🏴‍☠️ Full send!":"↵");
        enter.setContentDescription(submit?"Full send!":"Enter or editor action");
        talk.setEnabled(!password);
        talk.setText(readyLabel());
        status.setText(password?"Password field • use another keyboard":
            Zonos3.selected(this)?Zonos3.LABEL+" • remote":Models.active(this).label+" • offline");
    }

    private void cancel() {
        pointer=MotionEvent.INVALID_POINTER_ID;
        generation++;
        listening=false;
        if(cube!=null) cube.close();
        cube=null;
        composing=false;
        Zonos3.cancel();
    }
    @Override public void onFinishInputView(boolean finishing) {
        cancel();
        super.onFinishInputView(finishing);
    }
    @Override public void onFinishInput() { cancel(); super.onFinishInput(); }

    private void startVoice() {
        if(checkSelfPermission(android.Manifest.permission.RECORD_AUDIO)!=0) {
            status.setText("Allow microphone access in Cube Link STT first");
            return;
        }
        int id=++generation;
        listening=true;
        talk.setText(hold?"Release to finish":"Stop and type");
        status.setText("Listening…");
        cube=new CubeStream(this);
        CubeStream link=cube;
        new Thread(()->record(id,link),"voice-capture").start();
    }

    private void record(int id,CubeStream link) {
        AudioRecord recorder=null;
        try {
            int min=AudioRecord.getMinBufferSize(16000,AudioFormat.CHANNEL_IN_MONO,AudioFormat.ENCODING_PCM_16BIT);
            recorder=new AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION,16000,
                AudioFormat.CHANNEL_IN_MONO,AudioFormat.ENCODING_PCM_16BIT,Math.max(8192,min));
            recorder.startRecording();
            short[] pcm=new short[16000*20];
            int count=0,last=0;
            AtomicBoolean decoding=new AtomicBoolean();
            while(id==generation && listening && count<pcm.length) {
                int n=recorder.read(pcm,count,Math.min(1600,pcm.length-count));
                if(n<=0) throw new IOException();
                count+=n;
                if(count>=512) link.audio(pcm,count);
                if(count-last>=16000 && decoding.compareAndSet(false,true)) {
                    last=count;
                    if(Zonos3.selected(this)) decoding.set(false);
                    else submit(id,Arrays.copyOf(pcm,count),false,decoding);
                }
            }
            if(id!=generation) return;
            listening=false;
            ui.post(()->{if(id==generation){ talk.setEnabled(false); status.setText("Transcribing…"); }});
            submit(id,Arrays.copyOf(pcm,count),true,decoding);
        } catch(Exception ex) {
            ui.post(()->{if(id==generation) finish("Microphone unavailable");});
        } finally {
            if(recorder!=null) recorder.release();
            link.close();
        }
    }

    static String transcribe(android.content.Context context, short[] pcm) throws IOException {
        if(pcm.length<4000) return "";
        if(Zonos3.selected(context)) return Zonos3.transcribe(context,pcm);
        return transcribeLocal(context,pcm);
    }

    static synchronized String transcribeLocal(android.content.Context context, short[] pcm) throws IOException {
        Models m=Models.active(context);
        try {return runModel(context,m,pcm);}
        catch(IOException failure) {
            if(m==Models.parakeet) throw failure;
            Models.prefs(context).edit().putString("active","parakeet").putString("choice","parakeet")
                .putString("result","Switched to Parakeet after a decoder error.").apply();
            return runModel(context,Models.parakeet,pcm);
        }
    }

    static synchronized String runModel(android.content.Context context, Models m,short[] pcm) throws IOException {
        System.loadLibrary("voice");
        File file=m.file(context);
        if(m==Models.parakeet) {
            try {file=m.install(context,null);}
            catch(Exception e) {throw new IOException("Cannot prepare Parakeet",e);}
        }
        byte[] text=decode(file.getPath(),pcm);
        if(text==null) throw new IOException("Decoder failed for "+m.label);
        return new String(text,java.nio.charset.StandardCharsets.UTF_8);
    }

    private void submit(int id,short[] pcm,boolean done,AtomicBoolean decoding) {
        decoder.execute(()->{
            try {
                if(id!=generation) return;
                String text=transcribe(this,pcm);
                ui.post(()->{
                    if(id!=generation) return;
                    InputConnection ic=getCurrentInputConnection();
                    if(ic==null) {cancel();return;}
                    if(done) {
                        if(!text.isEmpty() || composing) ic.commitText(text.isEmpty()?"":text.trim()+" ",1);
                        finish(text.isEmpty()?"No speech detected":"Inserted");
                    } else if(!text.isEmpty()) {
                        composing=ic.setComposingText(text.trim(),1);
                    }
                });
            } catch(Exception|LinkageError e) {
                ui.post(()->{if(id==generation) finish(Zonos3.selected(this)?"ZONOS3-Small request failed":"Could not load offline speech model");});
            } finally { decoding.set(false); }
        });
    }
    private void finish(String message) {
        cancel();
        talk.setEnabled(true);
        talk.setText(readyLabel());
        status.setText(message);
    }
}
