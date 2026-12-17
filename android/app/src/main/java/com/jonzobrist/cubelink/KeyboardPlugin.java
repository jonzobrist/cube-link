package com.jonzobrist.cubelink;

import android.content.Intent;
import android.provider.Settings;
import android.view.inputmethod.InputMethodManager;
import com.getcapacitor.*;
import com.getcapacitor.annotation.*;

@CapacitorPlugin(name="KeyboardSetup", permissions={@Permission(alias="mic",strings={android.Manifest.permission.RECORD_AUDIO})})
public class KeyboardPlugin extends Plugin {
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
}
