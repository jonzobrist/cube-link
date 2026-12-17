package com.jonzobrist.cubelink;

import android.content.Context;
import android.media.*;
import android.os.Build;
import android.os.SystemClock;
import java.io.IOException;

// Capture only after Android confirms a Bluetooth input. Release the communication
// route on stop so other apps can resume their usual media output.
final class Headset implements AutoCloseable {
    private AudioManager manager;
    private int previous;
    private static boolean bluetooth(AudioDeviceInfo d) {
        return d!=null && (d.getType()==AudioDeviceInfo.TYPE_BLUETOOTH_SCO ||
                d.getType()==AudioDeviceInfo.TYPE_BLE_HEADSET);
    }
    void connect(Context c) throws IOException {
        if(Build.VERSION.SDK_INT<31) throw new IOException("Bluetooth headset mode requires Android 12 or later.");
        AudioManager audio=c.getSystemService(AudioManager.class);
        for(AudioDeviceInfo device:audio.getAvailableCommunicationDevices()) {
            if(!bluetooth(device)) continue;
            previous=audio.getMode();
            if(previous!=AudioManager.MODE_NORMAL) throw new IOException("Audio is in use by another call.");
            manager=audio;
            audio.setMode(AudioManager.MODE_IN_COMMUNICATION);
            if(!audio.setCommunicationDevice(device)) break;
            for(int i=0;i<60;i++) {
                if(bluetooth(audio.getCommunicationDevice())) return;
                SystemClock.sleep(50);
            }
            break;
        }
        throw new IOException("Connect a Bluetooth headset with call audio enabled.");
    }
    void verify(AudioRecord input) throws IOException {
        if(!bluetooth(input.getRoutedDevice())) throw new IOException("Bluetooth microphone unavailable.");
    }
    @Override public void close() {
        if(manager!=null && Build.VERSION.SDK_INT>=31) {
            manager.clearCommunicationDevice();
            manager.setMode(previous);
            manager=null;
        }
    }
}
