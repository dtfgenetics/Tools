package com.dtfgenetics.lightlab;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.bluetooth.*;
import android.bluetooth.le.*;
import android.content.pm.PackageManager;
import android.os.*;
import java.util.*;

/** Explicit foreground-only discovery and single outstanding read. No control writes. */
@SuppressLint("MissingPermission")
final class ExternalMeterClient {
    interface Listener {void update(String status);}
    private final Activity activity;
    private final Listener listener;
    private final Handler handler=new Handler(Looper.getMainLooper());
    private final UUID service=UUID.fromString(ExternalMeterPacket.SERVICE), reading=UUID.fromString(ExternalMeterPacket.READING);
    private BluetoothLeScanner scanner;
    private ScanCallback scan;
    private BluetoothGatt gatt;
    private BluetoothGattCharacteristic characteristic;
    private AlertDialog chooser;
    private int generation, readToken;
    private boolean inFlight, busy;
    private ExternalMeterPacket.Stream stream;
    ExternalMeterClient(Activity activity,Listener listener){this.activity=activity;this.listener=listener;}
    boolean active(){return busy;}
    boolean permitted(){return Build.VERSION.SDK_INT>=31&&activity.checkSelfPermission(Manifest.permission.BLUETOOTH_SCAN)==PackageManager.PERMISSION_GRANTED&&activity.checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT)==PackageManager.PERMISSION_GRANTED;}
    void discover(){
        stop("Preparing discovery…");
        if(!permitted()){listener.update("Nearby-device permission required (Android 12+).");return;}
        final int token=generation;
        try{
            BluetoothManager manager=activity.getSystemService(BluetoothManager.class);
            BluetoothAdapter adapter=manager==null?null:manager.getAdapter();
            scanner=adapter==null?null:adapter.getBluetoothLeScanner();
            if(scanner==null){stop("Enable Bluetooth or use a BLE-capable phone.");return;}
            busy=true;
            LinkedHashMap<String,BluetoothDevice> devices=new LinkedHashMap<>();
            scan=new ScanCallback(){
                @Override public void onScanResult(int type,ScanResult result){
                    handler.post(()->{if(token!=generation||scan!=this||devices.size()>=20)return;
                        BluetoothDevice device=result.getDevice();if(device!=null)try{devices.putIfAbsent(device.getAddress(),device);}catch(SecurityException ignored){}});
                }
                @Override public void onScanFailed(int error){handler.post(()->{if(token==generation&&scan==this)stop("BLE scan failed: "+error);});}
            };
            scanner.startScan(Collections.singletonList(new ScanFilter.Builder().setServiceUuid(new ParcelUuid(service)).build()),new ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_POWER).build(),scan);
            listener.update("Scanning for THC protocol v1 meters (8 seconds)…");
            handler.postDelayed(()->{
                if(token!=generation)return;endScan();
                if(devices.isEmpty()){stop("No compatible THC protocol meter found.");return;}
                ArrayList<BluetoothDevice> list=new ArrayList<>(devices.values());String[] names=new String[list.size()];
                for(int i=0;i<names.length;i++){
                    BluetoothDevice d=list.get(i);String name=null;
                    try{name=d.getName();}catch(SecurityException ignored){}
                    names[i]=(name==null?"Compatible advertisement":name)+" · device "+(i+1);
                }
                chooser=new AlertDialog.Builder(activity).setTitle("Select your instrument (unverified identity)").setItems(names,(dialog,index)->{
                    if(token==generation){chooser=null;connect(list.get(index),token);}
                }).setNegativeButton("Cancel",(d,w)->stop("Discovery cancelled.")).setOnCancelListener(d->stop("Discovery cancelled.")).create();chooser.show();
            },8000);
        }catch(RuntimeException e){stop("Discovery unavailable: "+e.getClass().getSimpleName());}
    }
    private void endScan(){if(scanner!=null&&scan!=null)try{scanner.stopScan(scan);}catch(RuntimeException ignored){}scan=null;scanner=null;}
    private void connect(BluetoothDevice device,int token){
        if(token!=generation||!permitted()){stop("Bluetooth permission changed.");return;}
        try{
            stream=new ExternalMeterPacket.Stream();
            gatt=device.connectGatt(activity,false,new BluetoothGattCallback(){
                @Override public void onConnectionStateChange(BluetoothGatt g,int status,int state){
                    handler.post(()->{
                        if(!current(g,token))return;
                        if(status!=BluetoothGatt.GATT_SUCCESS||state==BluetoothProfile.STATE_DISCONNECTED){stop("External meter disconnected.");return;}
                        if(state==BluetoothProfile.STATE_CONNECTED)try{if(!g.discoverServices())stop("Service discovery unavailable.");}catch(RuntimeException e){stop("Service discovery failed.");}
                    });
                }
                @Override public void onServicesDiscovered(BluetoothGatt g,int status){
                    handler.post(()->{
                        if(!current(g,token))return;
                        try{
                            BluetoothGattService s=status==BluetoothGatt.GATT_SUCCESS?g.getService(service):null;
                            characteristic=s==null?null:s.getCharacteristic(reading);
                            if(characteristic==null||(characteristic.getProperties()&BluetoothGattCharacteristic.PROPERTY_READ)==0){stop("Required readable THC characteristic absent.");return;}
                            poll(token);
                        }catch(RuntimeException e){stop("Unable to read service.");}
                    });
                }
                @Override public void onCharacteristicRead(BluetoothGatt g,BluetoothGattCharacteristic c,byte[] value,int status){
                    if(Build.VERSION.SDK_INT>=33)dispatch(g,c,value,status,token);
                }
                @Override public void onCharacteristicRead(BluetoothGatt g,BluetoothGattCharacteristic c,int status){
                    if(Build.VERSION.SDK_INT<33)dispatch(g,c,c.getValue(),status,token);
                }
            },BluetoothDevice.TRANSPORT_LE);
            if(gatt==null){stop("Connection unavailable.");return;}
            listener.update("Connecting to selected instrument…");
            handler.postDelayed(()->{if(token==generation&&characteristic==null)stop("Connection/service discovery timed out.");},12000);
        }catch(RuntimeException e){stop("Connection failed: "+e.getClass().getSimpleName());}
    }
    private boolean current(BluetoothGatt g,int token){return token==generation&&gatt==g&&busy;}
    private void dispatch(BluetoothGatt g,BluetoothGattCharacteristic c,byte[] bytes,int status,int token){
        byte[] copy=bytes==null?null:bytes.clone();
        handler.post(()->{
            if(!current(g,token)||!inFlight||c==null||!reading.equals(c.getUuid()))return;
            inFlight=false;
            if(status!=BluetoothGatt.GATT_SUCCESS){stop("Instrument read failed.");return;}
            ExternalMeterPacket p=stream.accept(copy);
            if(p==null)listener.update("External reading unavailable: invalid, stale or repeated packet.");
            else listener.update(String.format(Locale.US,"Instrument-reported %s: %.3f %s\nUnverified calibration · external device, not phone measurement",p.basis.toUpperCase(Locale.ROOT),p.value,p.unit()));
            final int acceptedToken=readToken;
            handler.postDelayed(()->{if(token==generation&&acceptedToken==readToken)listener.update("Waiting for a fresh external reading…");},1500);
            handler.postDelayed(()->poll(token),1000);
        });
    }
    private void poll(int token){
        if(token!=generation||gatt==null||characteristic==null||inFlight)return;
        try{
            if(!permitted()){stop("Bluetooth permission changed.");return;}
            inFlight=true;int request=++readToken;
            listener.update("Reading external instrument…");
            if(!gatt.readCharacteristic(characteristic)){stop("Instrument read request rejected.");return;}
            handler.postDelayed(()->{if(token==generation&&inFlight&&request==readToken)stop("External reading timed out.");},3000);
        }catch(RuntimeException e){stop("Instrument read unavailable.");}
    }
    void stop(String status){
        generation++;busy=false;inFlight=false;characteristic=null;stream=null;endScan();
        if(chooser!=null){AlertDialog d=chooser;chooser=null;d.dismiss();}
        BluetoothGatt old=gatt;gatt=null;if(old!=null){try{old.disconnect();}catch(RuntimeException ignored){}try{old.close();}catch(RuntimeException ignored){}}
        listener.update(status);
    }
}
