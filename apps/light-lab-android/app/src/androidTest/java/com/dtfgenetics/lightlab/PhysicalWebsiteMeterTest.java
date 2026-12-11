package com.dtfgenetics.lightlab;

import android.hardware.Sensor;
import android.hardware.SensorManager;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import android.view.ViewGroup;
import android.webkit.WebView;
import androidx.lifecycle.Lifecycle;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import org.json.JSONObject;
import org.json.JSONTokener;
import org.junit.Test;
import org.junit.runner.RunWith;
import java.util.Locale;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import static org.junit.Assert.*;

/** Physical-device acquisition test. No fake sensor, JS readings or camera injection. */
@RunWith(AndroidJUnit4.class)
public final class PhysicalWebsiteMeterTest {
    private static JSONObject evaluate(WebView web,String expression) throws Exception {
        CountDownLatch done=new CountDownLatch(1);AtomicReference<String> value=new AtomicReference<>();
        InstrumentationRegistry.getInstrumentation().runOnMainSync(()->web.evaluateJavascript(
            "JSON.stringify(("+expression+"))",result->{value.set(result);done.countDown();}));
        assertTrue("Website JS did not respond",done.await(5,TimeUnit.SECONDS));
        Object decoded=new JSONTokener(value.get()==null?"null":value.get()).nextValue();
        return decoded instanceof String?new JSONObject((String)decoded):new JSONObject();
    }
    private static final String SNAPSHOT="(()=>({ready:document.getElementById('phoneCapabilityStatus')?.textContent?.includes('Android light-sensor state connected')&&typeof window.LightLabNativeAmbientSensor==='function',"
        +"ppfd:document.getElementById('ppfd')?.value||'',dli:document.getElementById('dliValue')?.textContent||'',"
        +"lux:document.getElementById('phoneLuxOut')?.textContent||'',status:document.getElementById('phoneLightStatus')?.textContent||'',"
        +"source:document.getElementById('readingSourceStatus')?.textContent||''}))()";
    private static JSONObject waitFor(WebView web,boolean reading,long timeoutMs) throws Exception {
        long deadline=android.os.SystemClock.elapsedRealtime()+timeoutMs;JSONObject state=new JSONObject();
        while(android.os.SystemClock.elapsedRealtime()<deadline){
            state=evaluate(web,SNAPSHOT);
            if(state.optBoolean("ready")&&(!reading||!state.optString("ppfd").isEmpty()))return state;
            Thread.sleep(500);
        }
        fail("No "+(reading?"hardware-backed PPFD":"loaded native receiver")+" within deadline: "+state);
        return state;
    }
    @Test public void physicalSensorUpdatesProductionMeterAndDli() throws Exception {
        String identity=(Build.FINGERPRINT+" "+Build.MODEL+" "+Build.HARDWARE).toLowerCase(Locale.ROOT);
        assertFalse("Physical test cannot run on an emulator",identity.contains("generic")||identity.contains("emulator")||identity.contains("goldfish")||identity.contains("ranchu")||identity.contains("sdk_gphone"));
        SensorManager manager=InstrumentationRegistry.getInstrumentation().getTargetContext().getSystemService(SensorManager.class);
        Sensor sensor=manager==null?null:manager.getDefaultSensor(Sensor.TYPE_LIGHT);
        assertNotNull("Physical device has no TYPE_LIGHT sensor",sensor);
        android.content.pm.PackageInfo provider=androidx.webkit.WebViewCompat.getCurrentWebViewPackage(InstrumentationRegistry.getInstrumentation().getTargetContext());
        assertTrue("Update device WebView before testing: "+(provider==null?"missing":provider.versionName),
            WebRuntimeSupport.supported(provider==null?null:provider.versionName));
        try(ActivityScenario<WebsiteMeterActivity> scenario=ActivityScenario.launch(WebsiteMeterActivity.class)){
            AtomicReference<WebView> ref=new AtomicReference<>();
            scenario.onActivity(a->ref.set((WebView)((ViewGroup)a.findViewById(android.R.id.content)).getChildAt(0)));
            WebView web=ref.get();waitFor(web,false,30000);
            evaluate(web,"(()=>{const el=id=>document.getElementById(id);el('phoneOptions').open=true;"
                +"el('phoneLightSource').value='sensor';el('phoneLightSource').dispatchEvent(new Event('change'));"
                +"el('phoneLightType').value='led-neutral';el('phoneLightType').dispatchEvent(new Event('change'));"
                +"el('hours').value='12';el('hours').dispatchEvent(new Event('input'));el('startPhoneLux').click();return {started:true};})()");
            JSONObject observed=waitFor(web,true,20000);
            double ppfd=Double.parseDouble(observed.getString("ppfd"));
            double dli=Double.parseDouble(observed.getString("dli"));
            assertTrue("Test requires nonzero, nonsaturated, stable actual illumination",ppfd>0&&ppfd<=3000);
            assertEquals("DLI must derive from the acquired PPFD",ppfd*12*.0036,dli,.051);
            assertTrue("Native state provenance missing",observed.optString("source").contains("Android sensor state"));
            evaluate(web,"(()=>{document.getElementById('stopPhoneLux').click();return {stopped:true};})()");
            JSONObject stopped=evaluate(web,SNAPSHOT);assertEquals("Stop must clear connected PPFD","",stopped.optString("ppfd"));
            evaluate(web,"(()=>{document.getElementById('startPhoneLux').click();return {restarted:true};})()");
            waitFor(web,true,20000);
            scenario.moveToState(Lifecycle.State.CREATED);scenario.moveToState(Lifecycle.State.RESUMED);
            JSONObject resumed=evaluate(web,SNAPSHOT);long clearDeadline=android.os.SystemClock.elapsedRealtime()+5000;
            while(!resumed.optString("ppfd").isEmpty()&&android.os.SystemClock.elapsedRealtime()<clearDeadline){
                Thread.sleep(200);resumed=evaluate(web,SNAPSHOT);
            }
            assertEquals("Background/resume must not restore an old reading","",resumed.optString("ppfd"));
            JSONObject evidence=new JSONObject().put("schema","thc-android-physical-acquisition-test@1")
                .put("model",Build.MODEL).put("manufacturer",Build.MANUFACTURER).put("android",Build.VERSION.RELEASE)
                .put("sensor",sensor.getName()).put("sensorVendor",sensor.getVendor()).put("maximumLux",sensor.getMaximumRange())
                .put("reportingMode",sensor.getReportingMode()).put("observed",observed)
                .put("physicalAcquisitionObserved",true).put("ppfdAccuracyVerified",false).put("injectedReadings",false);
            Log.i("LightLabPhysical",evidence.toString());Bundle result=new Bundle();result.putString("light_lab_evidence",evidence.toString());
            InstrumentationRegistry.getInstrumentation().sendStatus(0,result);
        }
    }
}
