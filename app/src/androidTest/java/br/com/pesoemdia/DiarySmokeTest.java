package br.com.pesoemdia;

import android.os.SystemClock;
import android.webkit.WebView;
import android.view.ViewGroup;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import org.junit.Test;
import org.junit.runner.RunWith;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import static org.junit.Assert.*;

@RunWith(AndroidJUnit4.class)
public class DiarySmokeTest {
    private String eval(ActivityScenario<MainActivity> scenario, String js) throws Exception {
        AtomicReference<String> result = new AtomicReference<>();
        CountDownLatch latch = new CountDownLatch(1);
        scenario.onActivity(activity -> {
            ViewGroup content = activity.findViewById(android.R.id.content);
            WebView web = (WebView) content.getChildAt(0);
            web.evaluateJavascript(js, value -> { result.set(value); latch.countDown(); });
        });
        assertTrue("JavaScript timeout", latch.await(10, TimeUnit.SECONDS));
        return result.get();
    }
    private void waitReady(ActivityScenario<MainActivity> scenario) throws Exception {
        for(int i=0;i<60;i++){
            if("true".equals(eval(scenario,"Boolean(document.getElementById('date') && document.getElementById('date').value && document.getElementById('todayLabel').textContent)"))) return;
            SystemClock.sleep(500);
        }
        fail("Interface offline não carregou.");
    }
    @Test public void offlineDiarySavesAndPersistsAcrossActivityRecreation() throws Exception {
        try(ActivityScenario<MainActivity> scenario = ActivityScenario.launch(MainActivity.class)){
            waitReady(scenario);
            eval(scenario,"localStorage.clear(); location.reload(); true;");
            waitReady(scenario);
            eval(scenario,"document.getElementById('weight').value='82,50';document.getElementById('note').value='Medição fictícia';document.getElementById('saveBtn').click();true;");
            for(int i=0;i<20;i++){
                if("true".equals(eval(scenario,"document.getElementById('latestWeight').textContent==='82,5'"))) break;
                SystemClock.sleep(250);
            }
            assertEquals("true",eval(scenario,"document.getElementById('latestWeight').textContent==='82,5' && document.getElementById('historyList').textContent.includes('Medição fictícia') && !document.getElementById('chart').hidden"));
            scenario.recreate();
            waitReady(scenario);
            assertEquals("true",eval(scenario,"document.getElementById('latestWeight').textContent==='82,5'"));
            eval(scenario,"document.querySelector('.record-actions .danger').click(); true;");
            assertEquals("true",eval(scenario,"document.getElementById('confirmDialog').open"));
            eval(scenario,"document.getElementById('dialogAccept').click(); true;");
            SystemClock.sleep(200);
            assertEquals("true",eval(scenario,"document.getElementById('historyEmpty').hidden===false"));
            eval(scenario,"localStorage.clear(); true;");
        }
    }
}
