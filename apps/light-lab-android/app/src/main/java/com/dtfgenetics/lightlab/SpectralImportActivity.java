/*
 * Document-picker flow adapted from android/storage-samples ActionOpenDocument.
 * Copyright (C) 2017 The Android Open Source Project
 * Licensed under the Apache License, Version 2.0.
 * See LICENSE.android-storage-samples in this application repository.
 */
package com.dtfgenetics.lightlab;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.widget.*;
import java.io.InputStream;
import java.util.concurrent.*;

public final class SpectralImportActivity extends Activity {
    private static final int PICK=80;
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private TextView result;
    private Button open;
    private boolean destroyed;
    @Override protected void onCreate(Bundle saved){
        super.onCreate(saved);
        ScrollView scroll=new ScrollView(this);LinearLayout body=new LinearLayout(this);
        body.setOrientation(LinearLayout.VERTICAL);body.setPadding(24,56,24,48);scroll.addView(body);setContentView(scroll);
        TextView title=new TextView(this);title.setTextSize(26);title.setText("External spectrum analysis");body.addView(title);
        TextView description=new TextView(this);description.setText("Open a JSON export from the THC HPCS USB or Bluetooth laboratory adapter. Files stay local. Experimental instrument data only.");body.addView(description);
        open=new Button(this);open.setText("Choose spectrum JSON");body.addView(open);open.setOnClickListener(v->pick());
        result=new TextView(this);result.setTextSize(18);result.setTextIsSelectable(true);result.setText("No spectrum selected.");body.addView(result);
        Button usb=new Button(this);usb.setText("Connect HPCS-330P via USB");body.addView(usb);usb.setOnClickListener(v->{if(open.isEnabled())startActivity(new Intent(this,UsbSpectralActivity.class));});
        Button back=new Button(this);back.setText("Return to meter");body.addView(back);back.setOnClickListener(v->finish());
    }
    private void pick(){
        Intent intent=new Intent(Intent.ACTION_OPEN_DOCUMENT);intent.setType("*/*");
        intent.addCategory(Intent.CATEGORY_OPENABLE);intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        intent.putExtra(Intent.EXTRA_MIME_TYPES,new String[]{"application/json","text/plain","application/octet-stream"});
        try{startActivityForResult(intent,PICK);}catch(RuntimeException e){result.setText("Document picker unavailable.");}
    }
    @Override protected void onActivityResult(int request,int code,Intent data){
        super.onActivityResult(request,code,data);
        if(request!=PICK||code!=RESULT_OK||data==null||data.getData()==null||destroyed)return;
        Uri uri=data.getData();if(!"content".equals(uri.getScheme())){result.setText("Unsupported document URI.");return;}
        open.setEnabled(false);result.setText("Reading selected document…");
        worker.execute(()->{
            String message;
            try(InputStream input=getContentResolver().openInputStream(uri)){message=SpectralImport.read(input).summary();}
            catch(Exception e){message="Spectrum rejected: "+e.getClass().getSimpleName();}
            final String display=message;
            runOnUiThread(()->{if(!destroyed&&!isFinishing()){result.setText(display);open.setEnabled(true);}});
        });
    }
    @Override protected void onDestroy(){destroyed=true;worker.shutdownNow();super.onDestroy();}
}
