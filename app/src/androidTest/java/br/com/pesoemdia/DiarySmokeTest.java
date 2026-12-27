package br.com.pesoemdia;

import android.content.Context;
import android.os.SystemClock;
import android.webkit.WebView;
import android.view.ViewGroup;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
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
    private void waitFor(ActivityScenario<MainActivity> scenario, String js, String stage) throws Exception {
        for(int i=0;i<80;i++){
            if("true".equals(eval(scenario,js))) return;
            SystemClock.sleep(250);
        }
        String debug=eval(scenario,"JSON.stringify({title:document.title,date:document.getElementById('date')?.value,weight:document.getElementById('latestWeight')?.textContent,history:document.getElementById('historyList')?.textContent,storage:document.getElementById('storageAlert')?.textContent,error:document.getElementById('formError')?.textContent,toast:document.getElementById('toast')?.textContent,raw:window.AndroidBridge?.loadEntries()})");
        fail(stage+" | "+debug);
    }
    private void waitReady(ActivityScenario<MainActivity> scenario) throws Exception {
        waitFor(scenario,"Boolean(document.readyState==='complete' && document.getElementById('date')?.value && document.getElementById('todayLabel')?.textContent && !document.getElementById('storageAlert')?.textContent)","Interface offline não carregou");
    }
    @Test public void offlineDiarySavesAndPersistsAcrossActivityRecreation() throws Exception {
        Context ctx=InstrumentationRegistry.getInstrumentation().getTargetContext();
        assertTrue(ctx.getSharedPreferences("diary",Context.MODE_PRIVATE).edit().clear().commit());
        try(ActivityScenario<MainActivity> scenario = ActivityScenario.launch(MainActivity.class)){
            waitReady(scenario);
            assertEquals("Estado inicial vazio","true",eval(scenario,"document.getElementById('historyEmpty').hidden===false"));
            eval(scenario,"document.getElementById('weight').value='82,50';document.getElementById('weight').dispatchEvent(new Event('input',{bubbles:true}));document.getElementById('note').value='Medição fictícia';document.getElementById('note').dispatchEvent(new Event('input',{bubbles:true}));document.getElementById('entryForm').requestSubmit();true;");
            waitFor(scenario,"document.getElementById('latestWeight').textContent==='82,5' && document.getElementById('historyList').textContent.includes('Medição fictícia') && !document.getElementById('chart').hidden","Salvar registro e atualizar gráfico");
            assertTrue("Gravação nativa",ctx.getSharedPreferences("diary",Context.MODE_PRIVATE).getString("entries_json","").contains("82.5"));
            scenario.recreate();
            waitReady(scenario);
            waitFor(scenario,"document.getElementById('latestWeight').textContent==='82,5' && document.getElementById('historyList').textContent.includes('Medição fictícia')","Persistência após recriar Activity");
            eval(scenario,"document.querySelector('.record-actions .danger').click(); true;");
            waitFor(scenario,"document.getElementById('confirmDialog').open","Confirmação de exclusão");
            eval(scenario,"document.getElementById('dialogAccept').click(); true;");
            waitFor(scenario,"document.getElementById('historyEmpty').hidden===false","Excluir registro");
        } finally {
            ctx.getSharedPreferences("diary",Context.MODE_PRIVATE).edit().clear().commit();
        }
    }
}
