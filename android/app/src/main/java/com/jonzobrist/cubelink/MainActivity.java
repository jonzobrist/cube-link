package com.jonzobrist.cubelink;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override public void onCreate(android.os.Bundle state) {
        registerPlugin(KeyboardPlugin.class);
        super.onCreate(state);
    }
}
