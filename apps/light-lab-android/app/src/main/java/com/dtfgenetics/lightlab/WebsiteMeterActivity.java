package com.dtfgenetics.lightlab;

import android.app.Activity;
import android.graphics.Bitmap;
import android.hardware.*;
import android.net.Uri;
import android.os.*;
import android.webkit.*;
import android.widget.*;
import androidx.webkit.*;
import java.util.Collections;
import org.json.JSONObject;

/** Foreground-only hardware lux delivery to the owned website, never to other frames. */
public final class WebsiteMeterActivity extends Activity implements SensorEventListener {
    private WebView web;
    private SensorManager manager;
    private Sensor light;
    private JavaScriptReplyProxy reply;
    private String session;
    private boolean resumed, waiting;
    private long sequence, requestedNs, previousNs=-1;
    private final Handler timer=new Handler(Looper.getMainLooper());
    private static final String ORIGIN="https://dtfseeds.com";
    private static boolean trusted(String value){
        if(value==null)return false;
        Uri u=Uri.parse(value);
        return "https".equals(u.getScheme())&&"dtfseeds.com".equals(u.getHost())&&
            (u.getPort()==-1||u.getPort()==443)&&u.getUserInfo()==null&&
            ("/ppfd-chart/".equals(u.getPath())||"/ppfd-chart".equals(u.getPath()));
    }
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        manager=getSystemService(SensorManager.class);light=manager==null?null:manager.getDefaultSensor(Sensor.TYPE_LIGHT);
        if(!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)){
            TextView message=new TextView(this);message.setPadding(24,64,24,24);
            message.setText("Update Android System WebView to connect the phone sensor to Light Lab.");setContentView(message);return;
        }
        web=new WebView(this);setContentView(web);
        WebSettings settings=web.getSettings();settings.setJavaScriptEnabled(true);settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest request){
                return !request.isForMainFrame()||!trusted(request.getUrl().toString());
            }
            @Override public void onPageStarted(WebView view,String url,Bitmap icon){stopSensor(true);}
            @Override public void onReceivedSslError(WebView view,SslErrorHandler handler,android.net.http.SslError error){handler.cancel();stopSensor(true);}
        });
        WebViewCompat.addWebMessageListener(web,"LightLabAmbient",Collections.singleton(ORIGIN),
            (view,message,origin,mainFrame,proxy)->{
                if(!mainFrame||!ORIGIN.equals(origin.toString())||!trusted(view.getUrl())||!resumed)return;
                try{
                    JSONObject command=new JSONObject(message.getData());String id=command.optString("session");
                    if(!id.matches("[0-9a-fA-F-]{36}"))return;
                    if("stop".equals(command.optString("command"))){if(id.equals(session))stopSensor(false);return;}
                    if(!"start".equals(command.optString("command")))return;
                    stopSensor(false);session=id;reply=proxy;sequence=0;previousNs=-1;
                    if(light==null){fail("This phone has no ambient-light sensor.");return;}
                    requestSample();
                }catch(Exception ignored){/* Invalid commands never start hardware. */}
            });
        web.loadUrl(ORIGIN+"/ppfd-chart/#meter");
    }
    // TYPE_LIGHT is on-change. Re-activation asks for a fresh initial hardware
    // report even under constant light; no timer republishes a cached lux value.
    private void requestSample(){
        if(session==null||!resumed||!trusted(web.getUrl()))return;
        manager.unregisterListener(this);requestedNs=SystemClock.elapsedRealtimeNanos();waiting=true;
        if(!manager.registerListener(this,light,SensorManager.SENSOR_DELAY_NORMAL)){fail("Light sensor registration failed.");return;}
        timer.postDelayed(watchdog,2000);
    }
    private final Runnable nextSample=()->requestSample();
    private final Runnable watchdog=()->{if(waiting)fail("The phone sensor stopped reporting. Retry the sensor.");};
    private void send(JSONObject packet){
        if(reply==null||session==null||!resumed||!trusted(web.getUrl()))return;
        try{packet.put("session",session);reply.postMessage(packet.toString());}catch(Exception ignored){stopSensor(false);}
    }
    private void fail(String reason){
        try{send(new JSONObject().put("type","error").put("message",reason));}catch(Exception ignored){}
        stopSensor(false);
    }
    private void stopSensor(boolean notify){
        if(notify&&session!=null){try{send(new JSONObject().put("type","error").put("message","Phone measurement paused."));}catch(Exception ignored){}}
        timer.removeCallbacksAndMessages(null);if(manager!=null)manager.unregisterListener(this);
        waiting=false;session=null;reply=null;
    }
    @Override public void onSensorChanged(SensorEvent event){
        if(!waiting||session==null||event.sensor!=light||event.values.length==0)return;
        long now=SystemClock.elapsedRealtimeNanos();double lux=event.values[0],maximum=light.getMaximumRange();
        if(event.timestamp<requestedNs||event.timestamp<=previousNs||event.timestamp>now||now-event.timestamp>=1_500_000_000L)return;
        if(!Double.isFinite(lux)||lux<0||!Double.isFinite(maximum)||maximum<=0||lux>=maximum*.99){fail("Light sensor saturated or invalid. Reduce intensity or use a PAR meter.");return;}
        previousNs=event.timestamp;waiting=false;timer.removeCallbacks(watchdog);manager.unregisterListener(this);
        try{send(new JSONObject().put("type","reading").put("sequence",++sequence).put("lux",lux)
            .put("maximumRange",maximum).put("ageMs",(now-event.timestamp)/1_000_000.0).put("sentAtEpochMs",System.currentTimeMillis()));}
        catch(Exception ignored){fail("Could not deliver sensor reading.");return;}
        if(session!=null)timer.postDelayed(nextSample,500);
    }
    @Override public void onAccuracyChanged(Sensor sensor,int accuracy){}
    @Override protected void onResume(){super.onResume();resumed=true;if(web!=null)web.onResume();}
    @Override protected void onPause(){stopSensor(true);resumed=false;if(web!=null)web.onPause();super.onPause();}
    @Override protected void onDestroy(){stopSensor(false);if(web!=null){web.destroy();web=null;}super.onDestroy();}
}
