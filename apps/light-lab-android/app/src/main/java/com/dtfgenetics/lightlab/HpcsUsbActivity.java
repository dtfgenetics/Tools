package com.dtfgenetics.lightlab;

import android.app.*;
import android.content.*;
import android.hardware.usb.*;
import android.os.*;
import android.widget.*;
import com.hoho.android.usbserial.driver.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicBoolean;
import java.io.IOException;

/** Explicit one-shot USB acquisition. No background acquisition or calibration writes. */
public final class HpcsUsbActivity extends Activity {
    private final ExecutorService executor=Executors.newSingleThreadExecutor();
    private final AtomicBoolean cancel=new AtomicBoolean();
    private UsbManager manager;
    private TextView output;
    private Button scan;
    private boolean busy,visible,destroyed,permissionPending;
    private final Handler permissionHandler=new Handler(Looper.getMainLooper());
    private UsbDevice selected;
    private final String permissionAction="com.dtfgenetics.lightlab.USB_PERMISSION";
    private final BroadcastReceiver receiver=new BroadcastReceiver(){
        @Override public void onReceive(Context context,Intent intent){
            if(!permissionAction.equals(intent.getAction()))return;
            permissionPending=false;
            if(destroyed)return;
            scan.setEnabled(!busy);
            output.setText(selected!=null&&manager.hasPermission(selected)?"USB permission granted. Select device again to measure.":"USB permission denied or device removed.");
        }
    };
    @Override protected void onCreate(Bundle state){
        super.onCreate(state);manager=getSystemService(UsbManager.class);
        ScrollView scroll=new ScrollView(this);LinearLayout body=new LinearLayout(this);body.setOrientation(LinearLayout.VERTICAL);body.setPadding(24,56,24,48);scroll.addView(body);setContentView(scroll);
        TextView title=new TextView(this);title.setText("USB spectrometer");title.setTextSize(26);body.addView(title);
        TextView info=new TextView(this);info.setText("Experimental HPCS-330P only. Connect a USB OTG adapter, set meter to COM mode, and select the actual device. No verified calibration.");body.addView(info);
        scan=new Button(this);scan.setText("Select USB instrument");body.addView(scan);scan.setOnClickListener(v->choose());
        output=new TextView(this);output.setText("No instrument selected.");output.setTextIsSelectable(true);body.addView(output);
        Button stop=new Button(this);stop.setText("Stop / return");body.addView(stop);stop.setOnClickListener(v->{cancel.set(true);finish();});
        if(Build.VERSION.SDK_INT>=33)registerReceiver(receiver,new IntentFilter(permissionAction),Context.RECEIVER_NOT_EXPORTED);else registerReceiver(receiver,new IntentFilter(permissionAction));
    }
    private void choose(){
        if(busy||permissionPending||!visible||manager==null)return;
        List<UsbDevice> devices=new ArrayList<>();
        for(UsbDevice d:manager.getDeviceList().values())if(d.getVendorId()==0x0483&&(d.getProductId()==0x5740||d.getProductId()==0x5741)&&CdcAcmSerialDriver.probe(d))devices.add(d);
        if(devices.isEmpty()){output.setText("No candidate HPCS CDC/ACM USB device. Check COM mode and OTG.");return;}
        String[] names=new String[devices.size()];for(int i=0;i<names.length;i++)names[i]="USB candidate "+(i+1)+" · "+String.format(Locale.US,"%04x:%04x",devices.get(i).getVendorId(),devices.get(i).getProductId());
        new AlertDialog.Builder(this).setTitle("Select your HPCS-330P").setItems(names,(d,i)->select(devices.get(i))).setNegativeButton("Cancel",null).show();
    }
    private void select(UsbDevice device){
        if(busy||permissionPending||!visible)return;
        selected=device;
        if(!manager.hasPermission(device)){
            permissionPending=true;scan.setEnabled(false);
            try{
                PendingIntent callback=PendingIntent.getBroadcast(this,0,new Intent(permissionAction).setPackage(getPackageName()),PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
                manager.requestPermission(device,callback);output.setText("Approve USB access, then select the instrument again.");
                permissionHandler.postDelayed(()->{if(!destroyed&&permissionPending){permissionPending=false;scan.setEnabled(!busy);output.setText("USB permission request ended or timed out. Select device again.");}},60000);
            }catch(RuntimeException e){permissionPending=false;scan.setEnabled(true);output.setText("USB permission unavailable.");}
            return;
        }
        busy=true;cancel.set(false);scan.setEnabled(false);output.setText("Reading selected instrument…");
        executor.execute(()->{
            String result;
            UsbDeviceConnection connection=null;UsbSerialPort port=null;
            try{
                if(cancel.get()||!manager.hasPermission(device))throw new IOException("USB access unavailable");
                CdcAcmSerialDriver driver=new CdcAcmSerialDriver(device);
                if(driver.getPorts().size()!=1)throw new IOException("Unsupported USB port layout");
                connection=manager.openDevice(device);if(connection==null)throw new IOException("Open USB device failed");
                port=driver.getPorts().get(0);port.open(connection);
                port.setParameters(115200,8,UsbSerialPort.STOPBITS_1,UsbSerialPort.PARITY_NONE);
                port.setDTR(true);port.setRTS(true);
                final UsbSerialPort serial=port;
                HpcsUsbProtocol protocol=new HpcsUsbProtocol(new HpcsUsbProtocol.Port(){
                    public int read(byte[] data,int timeout)throws IOException{return serial.read(data,timeout);}
                    public void write(byte[] data,int timeout)throws IOException{serial.write(data,timeout);}
                },cancel::get);
                HpcsUsbProtocol.Spectrum s=HpcsUsbProtocol.decode(protocol.capture());
                // The live result is not a persisted record; do not invent a frame identity.
                result=new SpectralImport.Result("hpcs330-native-usb","HPCS-330P",null,s.nm,s.irradiance,s.ppfd).summary()+"\nInstrument-reported lux: "+s.lux+" lx";
            }catch(Exception e){result="USB measurement rejected: "+e.getClass().getSimpleName()+": "+e.getMessage();}
            finally{if(port!=null)try{port.close();}catch(Exception ignored){}if(connection!=null)connection.close();}
            final String message=result;
            runOnUiThread(()->{busy=false;if(!destroyed){scan.setEnabled(!permissionPending);output.setText(cancel.get()?"Capture interrupted; no result retained.":message);}});
        });
    }
    @Override protected void onResume(){super.onResume();visible=true;}
    @Override protected void onPause(){visible=false;cancel.set(true);super.onPause();}
    @Override protected void onDestroy(){destroyed=true;cancel.set(true);permissionHandler.removeCallbacksAndMessages(null);unregisterReceiver(receiver);executor.shutdown();super.onDestroy();}
}
