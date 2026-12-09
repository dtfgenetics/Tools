package com.dtfgenetics.lightlab;

import android.app.*;
import android.content.*;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.hardware.usb.*;
import android.os.Bundle;
import android.widget.*;
import com.hoho.android.usbserial.driver.CdcAcmSerialDriver;
import com.hoho.android.usbserial.driver.UsbSerialPort;
import org.json.*;
import java.util.*;

/** Explicit, foreground-only one-shot USB measurement. No automatic attachment or device selection. */
public final class UsbSpectralActivity extends Activity {
    private UsbManager manager;
    private TextView status;
    private Button capture,share;
    private volatile boolean cancelled;
    private boolean busy,visible,permissionPending,destroyed;
    private final Handler handler=new Handler(Looper.getMainLooper());
    private UsbDevice selected;
    private final String permissionAction="com.dtfgenetics.lightlab.HPCS_USB_PERMISSION";
    private final BroadcastReceiver permissionReceiver=new BroadcastReceiver(){
        @Override public void onReceive(Context context,Intent intent){
            if(!permissionAction.equals(intent.getAction())||!permissionPending||destroyed)return;
            permissionPending=false;handler.removeCallbacksAndMessages(null);capture.setEnabled(!busy);
            status.setText(selected!=null&&manager.hasPermission(selected)?"USB permission granted. Choose the instrument again to measure.":"USB permission denied or device removed.");
        }
    };
    private String report;
    @Override public void onCreate(Bundle state){
        super.onCreate(state);manager=getSystemService(UsbManager.class);
        ScrollView scroll=new ScrollView(this);LinearLayout body=new LinearLayout(this);body.setOrientation(LinearLayout.VERTICAL);body.setPadding(24,48,24,32);scroll.addView(body);setContentView(scroll);
        TextView title=new TextView(this);title.setText("USB spectral meter");title.setTextSize(26);body.addView(title);
        TextView help=new TextView(this);help.setText("Experimental HPCS-330P only. Set the meter to COM mode and attach via USB host adapter. Device calibration is not independently verified. Choose an instrument explicitly.");body.addView(help);
        capture=new Button(this);capture.setText("Choose USB instrument");body.addView(capture);capture.setOnClickListener(v->choose());
        Button stop=new Button(this);stop.setText("Cancel measurement");body.addView(stop);stop.setOnClickListener(v->{cancelled=true;status.setText("Stopping after current USB operation…");});
        status=new TextView(this);status.setText("No measurement.");status.setTextSize(18);body.addView(status);
        share=new Button(this);share.setText("Share spectral JSON");share.setEnabled(false);body.addView(share);share.setOnClickListener(v->{if(report!=null){Intent i=new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT,report);startActivity(Intent.createChooser(i,"Share spectrum"));}});
        Button back=new Button(this);back.setText("Return to Light Lab");body.addView(back);back.setOnClickListener(v->finish());
        if(Build.VERSION.SDK_INT>=33)registerReceiver(permissionReceiver,new IntentFilter(permissionAction),Context.RECEIVER_NOT_EXPORTED);
        else registerReceiver(permissionReceiver,new IntentFilter(permissionAction));
    }
    @Override protected void onResume(){super.onResume();visible=true;}
    @Override protected void onPause(){visible=false;cancelled=true;super.onPause();}
    @Override protected void onDestroy(){destroyed=true;cancelled=true;handler.removeCallbacksAndMessages(null);unregisterReceiver(permissionReceiver);super.onDestroy();}
    private void choose(){
        if(busy||permissionPending||!visible||destroyed)return;
        if(manager==null){status.setText("USB host unavailable.");return;}
        ArrayList<UsbDevice> devices=new ArrayList<>();
        for(UsbDevice d:manager.getDeviceList().values())if(d.getVendorId()==0x0483&&(d.getProductId()==0x5740||d.getProductId()==0x5741)&&CdcAcmSerialDriver.probe(d))devices.add(d);
        if(devices.isEmpty()){status.setText("No matching CDC/ACM USB instrument candidate. Check cable, host support and COM mode.");return;}
        String[] labels=new String[devices.size()];for(int i=0;i<labels.length;i++)labels[i]="USB candidate "+(i+1)+" · "+Integer.toHexString(devices.get(i).getProductId());
        new AlertDialog.Builder(this).setTitle("Select physical instrument").setItems(labels,(d,i)->start(devices.get(i))).setNegativeButton("Cancel",null).show();
    }
    private void start(UsbDevice device){
        if(!visible||busy||permissionPending||destroyed)return;
        try{
            if(!manager.hasPermission(device)){
                // No automatic capture from permission broadcast. User must explicitly choose again.
                selected=device;permissionPending=true;capture.setEnabled(false);
                Intent action=new Intent(permissionAction).setPackage(getPackageName());
                manager.requestPermission(device,PendingIntent.getBroadcast(this,11,action,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT));
                handler.postDelayed(()->{if(!destroyed&&permissionPending){permissionPending=false;capture.setEnabled(!busy);status.setText("USB permission request timed out. Choose the instrument again.");}},60000);
                status.setText("Grant USB access, then choose the instrument again.");return;
            }
        }catch(RuntimeException e){permissionPending=false;capture.setEnabled(!busy);status.setText("USB access unavailable.");return;}
        busy=true;cancelled=false;capture.setEnabled(false);share.setEnabled(false);report=null;status.setText("Identifying and measuring selected USB instrument…");
        new Thread(()->{
            String message,json=null;
            try{
                if(cancelled||!manager.hasPermission(device))throw new java.io.IOException("USB access unavailable");
                CdcAcmSerialDriver driver=new CdcAcmSerialDriver(device);
                if(driver.getPorts().size()!=1)throw new IllegalArgumentException("Expected one CDC/ACM port");
                UsbDeviceConnection connection=manager.openDevice(device);
                if(connection==null)throw new IllegalArgumentException("USB device could not be opened");
                try{
                    UsbSerialPort port=driver.getPorts().get(0);
                    try{
                        port.open(connection);
                        port.setParameters(115200,UsbSerialPort.DATABITS_8,UsbSerialPort.STOPBITS_1,UsbSerialPort.PARITY_NONE);
                        port.setDTR(true);port.setRTS(true);
                        HpcsUsbProtocol.Result r=new HpcsUsbProtocol(new HpcsUsbProtocol.Transport(){
                            public void write(byte[] data,int timeout)throws java.io.IOException{port.write(data,timeout);}
                            public int read(byte[] data,int timeout)throws java.io.IOException{return port.read(data,timeout);}
                            public boolean cancelled(){return UsbSpectralActivity.this.cancelled;}
                        }).measure();
                        JSONArray samples=new JSONArray();for(int nm=350;nm<=800;nm++)samples.put(new JSONObject().put("nm",nm).put("wattsPerM2PerNm",r.at(nm)));
                        json=new JSONObject().put("schema","thc-light-external-spectrum@1").put("status","instrument-reported-not-certified").put("instrument","HPCS-330P").put("source","hpcs330-usb-frame").put("frameSha256",r.frameSha256).put("units","W/m2/nm").put("integrationMs",r.integrationMs).put("reported",new JSONObject().put("ppfd",r.reportedPPFD).put("lux",r.reportedLux)).put("samples",samples).toString();
                        message=String.format(Locale.US,"Instrument spectrum: 350–800 nm\nComputed PPFD %.3f µmol/m²/s\nComputed ePPFD %.3f µmol/m²/s\nInstrument-reported PPFD %.3f · lux %.1f\nCalibration not independently verified. CCT unavailable through this spectral range.",r.ppfd,r.eppfd,r.reportedPPFD,r.reportedLux);
                    }finally{try{port.close();}catch(Exception ignored){}}
                }finally{connection.close();}
            }catch(Exception e){message="USB measurement unavailable: "+e.getMessage();json=null;}
            final String result=message,export=json;
            runOnUiThread(()->{busy=false;if(destroyed||isFinishing()||isDestroyed())return;capture.setEnabled(true);if(cancelled||!visible){status.setText("USB capture interrupted. No new measurement retained.");return;}report=export;share.setEnabled(report!=null);status.setText(result);});
        },"THC-USB-spectral").start();
    }
}
