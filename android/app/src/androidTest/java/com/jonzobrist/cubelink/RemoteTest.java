package com.jonzobrist.cubelink;

import androidx.test.core.app.ActivityScenario;
import androidx.test.platform.app.InstrumentationRegistry;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.TimeUnit;
import org.junit.Test;
import static org.junit.Assert.*;
import static org.junit.Assume.assumeTrue;

/** Opt-in physical check. No keyboard, mouse or consumer reports are requested. */
public class RemoteTest {
    private String evaluate(ActivityScenario<MainActivity> app, String expression) throws Exception {
        var result = new ArrayBlockingQueue<String>(1);
        app.onActivity(activity -> activity.getBridge().getWebView()
            .evaluateJavascript(expression, result::offer));
        return result.poll(3, TimeUnit.SECONDS);
    }

    private void await(ActivityScenario<MainActivity> app, String condition) throws Exception {
        long until = System.nanoTime() + TimeUnit.SECONDS.toNanos(18);
        while (System.nanoTime() < until) {
            if ("true".equals(evaluate(app, condition))) return;
            Thread.sleep(200);
        }
        fail("Remote check timed out: " + condition + " " +
             evaluate(app, "document.getElementById('status')?.textContent"));
    }

    @Test public void pairedS3() throws Exception {
        String target = InstrumentationRegistry.getArguments().getString("cubeName", "");
        assumeTrue(target.matches("Cube-[A-F0-9]{4}"));
        try (var app = ActivityScenario.launch(MainActivity.class)) {
            await(app, "document.getElementById('saved')?.textContent.endsWith('" + target +
                  "') && !document.getElementById('connect').disabled");
            evaluate(app, "document.getElementById('connect').click()");
            await(app, "document.body.classList.contains('connected')");
            evaluate(app, "document.getElementById('remoteTab').click()");
            await(app, "!document.getElementById('remoteDeck').disabled");
            await(app, "document.getElementById('touchpad').clientHeight>=160 && " +
                  "document.documentElement.scrollWidth<=window.innerWidth+1 && " +
                  "document.querySelectorAll('#remoteDeck button[data-action]').length===26");
            evaluate(app, "document.getElementById('voiceTab').click()");
            await(app, "document.getElementById('remoteView').hidden");
            evaluate(app, "document.getElementById('disconnect').click()");
            await(app, "!document.body.classList.contains('connected')");
        }
    }
}
