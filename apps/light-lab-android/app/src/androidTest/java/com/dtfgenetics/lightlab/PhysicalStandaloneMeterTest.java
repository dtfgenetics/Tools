package com.dtfgenetics.lightlab;

import android.hardware.Sensor;
import android.hardware.SensorManager;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.util.Log;
import android.view.View;
import android.widget.EditText;
import android.widget.Spinner;
import android.widget.TextView;
import androidx.lifecycle.Lifecycle;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;
import java.util.Locale;
import java.util.concurrent.atomic.AtomicReference;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import static org.junit.Assert.*;

/** Real standalone sensor path, not a synthetic or website bridge test. */
@RunWith(AndroidJUnit4.class)
public final class PhysicalStandaloneMeterTest {
    private static final Pattern LUX=Pattern.compile("Current hardware state: ([0-9.]+) lx");
    private static final Pattern PPFD=Pattern.compile("Estimated PPFD: ([0-9.]+)");
    private static final Pattern DLI=Pattern.compile("Estimated stable-light DLI: ([0-9.]+)");

    private static <T extends View> T control(MainActivity a,String tag,Class<T> type){
        View view=a.getWindow().getDecorView().findViewWithTag(tag);
        assertTrue("Missing standalone meter control: "+tag,type.isInstance(view));
        return type.cast(view);
    }

    private static JSONObject read(ActivityScenario<MainActivity> scenario) throws Exception {
        AtomicReference<JSONObject> result=new AtomicReference<>();
        AtomicReference<Exception> failure=new AtomicReference<>();
        scenario.onActivity(a->{
            try{
                long[] timing=a.ambientStateTiming();
                result.set(new JSONObject()
                    .put("hardwareNs",timing[0]).put("observedNs",timing[1])
                    .put("sampledNs",SystemClock.elapsedRealtimeNanos())
                    .put("luxText",control(a,"light-lab-ambient-state",TextView.class).getText().toString())
                    .put("photonText",control(a,"light-lab-ambient-photon",TextView.class).getText().toString()));
            }catch(Exception error){failure.set(error);}
        });
        if(failure.get()!=null)throw failure.get();
        assertNotNull("Standalone UI did not produce a snapshot",result.get());
        return result.get();
    }

    private static double parse(Pattern pattern,String value){
        Matcher m=pattern.matcher(value);
        return m.find()?Double.parseDouble(m.group(1)):Double.NaN;
    }

    private static boolean positiveFresh(JSONObject s){
        long hardware=s.optLong("hardwareNs",-1),observed=s.optLong("observedNs",-1),now=s.optLong("sampledNs",-1);
        return hardware>=0&&observed>=hardware&&now>=observed&&now-observed<2_000_000_000L
            &&parse(LUX,s.optString("luxText"))>0
            &&parse(PPFD,s.optString("photonText"))>0;
    }

    private static JSONObject waitForPositive(ActivityScenario<MainActivity> scenario,AtomicReference<JSONObject> last) throws Exception {
        long deadline=SystemClock.elapsedRealtime()+20000;
        while(SystemClock.elapsedRealtime()<deadline){
            JSONObject s=read(scenario);last.set(s);
            if(positiveFresh(s))return s;
            Thread.sleep(250);
        }
        fail("No positive standalone hardware-backed estimate: "+last.get());
        return last.get();
    }

    private static void verifyArithmetic(JSONObject s){
        double lux=parse(LUX,s.optString("luxText")),ppfd=parse(PPFD,s.optString("photonText")),dli=parse(DLI,s.optString("photonText"));
        assertEquals("Source-specific neutral white LED estimate",lux*0.014334661309605815,ppfd,0.051);
        assertEquals("12-hour calculated DLI",lux*0.014334661309605815*12*.0036,dli,.006);
        assertTrue("Accuracy warning must remain visible",s.optString("photonText").contains("phone accuracy unverified"));
    }

    @Test public void physicalStandaloneStateAndLifecycle() throws Exception {
        String identity=(Build.FINGERPRINT+" "+Build.MODEL+" "+Build.HARDWARE).toLowerCase(Locale.ROOT);
        assertFalse("Physical test cannot run on an emulator",identity.contains("generic")||identity.contains("emulator")
            ||identity.contains("goldfish")||identity.contains("ranchu")||identity.contains("sdk_gphone"));
        SensorManager manager=InstrumentationRegistry.getInstrumentation().getTargetContext().getSystemService(SensorManager.class);
        Sensor sensor=manager==null?null:manager.getDefaultSensor(Sensor.TYPE_LIGHT);
        assertNotNull("Physical device lacks TYPE_LIGHT",sensor);
        AtomicReference<JSONObject> last=new AtomicReference<>(new JSONObject());
        boolean acquired=false,lifecycle=false,steady=false;
        int observations=0,unchanged=0,unchangedOld=0; long previousObserved=-1,previousHardware=-1,maxHardwareAge=0,maxRepeatedHardwareAge=0;
        try(ActivityScenario<MainActivity> scenario=ActivityScenario.launch(MainActivity.class)){
            scenario.onActivity(a->{
                control(a,"light-lab-ambient-spectrum",Spinner.class).setSelection(9);
                control(a,"light-lab-ambient-hours",EditText.class).setText("12");
            });
            JSONObject first=waitForPositive(scenario,last);verifyArithmetic(first);acquired=true;
            previousObserved=first.getLong("observedNs");previousHardware=first.getLong("hardwareNs");
            long deadline=SystemClock.elapsedRealtime()+12000;
            while(SystemClock.elapsedRealtime()<deadline){
                JSONObject s=read(scenario);last.set(s);
                assertTrue("Positive hardware estimate disappeared during steady-light test: "+s,positiveFresh(s));
                verifyArithmetic(s);
                long observed=s.getLong("observedNs"),hardware=s.getLong("hardwareNs");
                assertTrue("Observation time regressed",observed>=previousObserved);
                assertTrue("Hardware time regressed",hardware>=previousHardware);
                if(observed>previousObserved){
                    observations++;
                    if(hardware==previousHardware){
                        unchanged++;
                        maxRepeatedHardwareAge=Math.max(maxRepeatedHardwareAge,observed-hardware);
                        if(observed-hardware>=2_000_000_000L)unchangedOld++;
                    }
                    maxHardwareAge=Math.max(maxHardwareAge,observed-hardware);
                }
                previousObserved=observed;previousHardware=hardware;
                Thread.sleep(250);
            }
            assertTrue("Too few distinct OS callback observation timestamps",observations>=8);
            // A changing field may never return an old event. Do not falsely claim the on-change case.
            steady=unchangedOld>0&&maxRepeatedHardwareAge>=2_000_000_000L;
            scenario.onActivity(a->control(a,"light-lab-ambient-spectrum",Spinner.class).setSelection(11));
            Thread.sleep(1000);
            JSONObject unsupported=read(scenario);last.set(unsupported);
            assertTrue("Unsupported spectrum must suppress PPFD",Double.isNaN(parse(PPFD,unsupported.optString("photonText"))));
            scenario.onActivity(a->control(a,"light-lab-ambient-spectrum",Spinner.class).setSelection(9));
            waitForPositive(scenario,last);
            scenario.moveToState(Lifecycle.State.CREATED);
            JSONObject paused=read(scenario);last.set(paused);
            assertEquals("Pause clears hardware time",-1L,paused.getLong("hardwareNs"));
            assertEquals("Pause clears observation time",-1L,paused.getLong("observedNs"));
            assertTrue("Pause clears estimate",Double.isNaN(parse(PPFD,paused.optString("photonText"))));
            long resumedAfter=SystemClock.elapsedRealtimeNanos();
            scenario.moveToState(Lifecycle.State.RESUMED);
            JSONObject resumed=waitForPositive(scenario,last);
            assertTrue("Resume requires a new OS observation",resumed.getLong("observedNs")>=resumedAfter);
            lifecycle=true;
            assertTrue("On-change steady-light case was not observed; use stable illumination before retrying",steady);
        }finally{
            JSONObject evidence=new JSONObject().put("schema","thc-android-standalone-physical-test@2")
                .put("model",Build.MODEL).put("android",Build.VERSION.RELEASE).put("sensor",sensor.getName())
                .put("reportingMode",sensor.getReportingMode()).put("positiveAcquisitionObserved",acquired)
                .put("observations",observations).put("unchangedHardwareTimestampObservations",unchanged)
                .put("maximumHardwareAgeNs",maxHardwareAge).put("maximumRepeatedHardwareAgeNs",maxRepeatedHardwareAge)
                .put("unchangedHardwareTimestampAtLeastTwoSecondsObservations",unchangedOld).put("steadyOnChangeCaseObserved",steady)
                .put("lifecyclePassed",lifecycle).put("lastSnapshot",last.get())
                .put("injectedReadings",false).put("ppfdAccuracyVerified",false);
            Log.i("LightLabPhysical",evidence.toString());
            Bundle result=new Bundle();result.putString("light_lab_standalone_evidence",evidence.toString());
            InstrumentationRegistry.getInstrumentation().sendStatus(0,result);
        }
    }
}
