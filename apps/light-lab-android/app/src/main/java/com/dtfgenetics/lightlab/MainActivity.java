package com.dtfgenetics.lightlab;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.ImageFormat;
import android.hardware.*;
import android.hardware.camera2.*;
import android.hardware.camera2.params.BlackLevelPattern;
import android.hardware.camera2.params.StreamConfigurationMap;
import android.media.Image;
import android.media.ImageReader;
import android.os.*;
import android.util.Range;
import android.util.Size;
import android.view.View;
import android.widget.*;
import org.json.*;
import java.util.*;
import java.io.File;

public final class MainActivity extends Activity implements SensorEventListener {
    private Spinner ambientSpectrum;
    private EditText ambientHours;
    private TextView ambientPhoton;
    private double lastAmbientLux=Double.NaN,ambientMaximum=Double.NaN;
    private long lastAmbientNs=-1,lastAmbientObservedNs=-1,previousAmbientHardwareNs=-1;
    private SensorEventListener pendingAmbient;
    private long ambientRequestedNs;
    private final Runnable nextAmbient=()->requestAmbientState();
    private final Runnable ambientWatchdog=()->{
        clearAmbientRequest();
        invalidateAmbient("Ambient sensor did not respond. Retrying.");
        if(this.visible)this.ambientTimer.postDelayed(nextAmbient,500);
    };
    private final Handler ambientTimer=new Handler(Looper.getMainLooper());
    private final Runnable ambientRefresh=new Runnable(){public void run(){
        if(!visible)return;
        if(lastAmbientObservedNs>=0&&SystemClock.elapsedRealtimeNanos()-lastAmbientObservedNs>=2_000_000_000L)invalidateAmbient("Ambient sensor state expired.");
        renderAmbientPhoton();ambientTimer.postDelayed(this,500);
    }};
    private void renderAmbientPhoton(){
        if(ambientPhoton==null)return;
        Double estimate=AmbientPhotonEstimate.ppfdFromState(lastAmbientLux,lastAmbientNs,lastAmbientObservedNs,SystemClock.elapsedRealtimeNanos(),ambientMaximum,ambientSpectrum.getSelectedItemPosition());
        if(estimate==null){ambientPhoton.setText("PPFD estimate unavailable: select a supported spectrum and expose the sensor to light. Stale or saturated state observations are rejected.");return;}
        double hours;try{hours=Double.parseDouble(ambientHours.getText().toString());}catch(Exception e){hours=Double.NaN;}
        Double dli=AmbientPhotonEstimate.dli(estimate,hours);
        ambientPhoton.setText(String.format(Locale.US,"Estimated PPFD: %.1f µmol/m²/s\nEstimated stable-light DLI: %s\nSource-based lux conversion; phone accuracy unverified. Not reference-calibrated or measured full-day dose.",estimate,dli==null?"enter 1–24 light hours":String.format(Locale.US,"%.2f mol/m²/day",dli)));
    }
    // Read-only, UI-thread diagnostic snapshot; preserves real hardware and observation clocks.
    long[] ambientStateTiming(){
        return new long[]{lastAmbientNs,lastAmbientObservedNs};
    }
    private void clearAmbientRequest(){
        ambientTimer.removeCallbacks(ambientWatchdog);
        if(sensors!=null&&pendingAmbient!=null)sensors.unregisterListener(pendingAmbient);
        pendingAmbient=null;
    }
    private void invalidateAmbient(String message){
        lastAmbientNs=-1;lastAmbientObservedNs=-1;lastAmbientLux=Double.NaN;ambientMaximum=Double.NaN;
        if(ambient!=null)ambient.setText(message);
        renderAmbientPhoton();
    }
    private void requestAmbientState(){
        if(!visible)return;
        clearAmbientRequest();
        Sensor light=sensors==null?null:sensors.getDefaultSensor(Sensor.TYPE_LIGHT);
        if(light==null){invalidateAmbient("Ambient sensor unavailable");return;}
        ambientRequestedNs=SystemClock.elapsedRealtimeNanos();
        pendingAmbient=new SensorEventListener(){
            @Override public void onSensorChanged(SensorEvent e){
                if(!visible||pendingAmbient!=this||e.sensor!=light||e.values.length==0)return;
                long now=SystemClock.elapsedRealtimeNanos();
                if(!AmbientPhotonEstimate.stateAccepted(ambientRequestedNs,now,e.timestamp,previousAmbientHardwareNs))return;
                double lux=e.values[0],maximum=light.getMaximumRange();
                clearAmbientRequest();
                previousAmbientHardwareNs=e.timestamp;
                if(!Double.isFinite(lux)||lux<0||!Double.isFinite(maximum)||maximum<=0||lux>=maximum*.99){
                    invalidateAmbient("Ambient sensor saturated or invalid");
                }else{
                    lastAmbientLux=lux;ambientMaximum=maximum;lastAmbientNs=e.timestamp;lastAmbientObservedNs=now;
                    ambient.setText(String.format(Locale.US,"Current hardware state: %.2f lx (uncalibrated; event age %.1f s)",lux,(now-e.timestamp)/1e9));
                    renderAmbientPhoton();
                }
                if(visible)ambientTimer.postDelayed(nextAmbient,500);
            }
            @Override public void onAccuracyChanged(Sensor sensor,int accuracy){}
        };
        // A fresh listener request can receive the OS's last on-change state.
        // The original hardware timestamp is never replaced with callback time.
        if(!sensors.registerListener(pendingAmbient,light,SensorManager.SENSOR_DELAY_NORMAL,ambientTimer)){
            clearAmbientRequest();invalidateAmbient("Ambient sensor registration failed.");return;
        }
        ambientTimer.postDelayed(ambientWatchdog,2000);
    }
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final RawWorker rawWorker=new RawWorker();
    private final java.util.concurrent.ExecutorService importWorker=java.util.concurrent.Executors.newSingleThreadExecutor();
    private static final int IMPORT_CORPUS=91;
    private boolean importingCorpus,activityDestroyed;
    private Button calibrationImport;
    private boolean rawReleasePending;
    private CameraManager cameras;
    private SensorManager sensors;
    private TextView ambient, level, output, capabilityStatus;
    private final Map<String,MeasurementCapabilities> capabilityByCamera=new HashMap<>();
    private boolean hasAmbient,hasBle;
    private Button sourceRecommendation;
    private NativeReferenceProfile screenedProfile;
    private Spinner choice;
    private EditText iso, micros;
    private Button capture, share, stop;
    private CheckBox burst, autoExposure;
    private Button temporalCapture;
    private TextView temporalReading;
    private boolean requestedBurst, requestedLive, requestedTemporal;
    private int requestedSpatial;
    private boolean requestedDarkSpatial, requestedDarkPair;
    private Button darkPairCapture;
    private Button darkSpatialCapture;
    private Button spatialCapture;
    private Spinner spatialTiles;
    private TextView liveReading;
    private Button live, experimental, hold, historyButton;
    private TextView sessionReading, heldReading;
    private SessionHistory history, gridHistory;
    private String gridId;
    private Button savedGrids;
    private String gridSaveStatus="";
    private Double latestEstimate;
    private ExternalMeterClient externalMeter;
    private TextView externalStatus;
    private SessionHistory dailyHistory;
    private Button dailyStart;
    private TextView dailyStatus;
    private String pendingStation;
    private long pendingDuration=LoggingGuard.FIVE_MINUTES;
    private String pendingCorpusHash;
    private CanopyGrid grid;
    private Run gridRun;
    private Button newGrid, exportGrid, cancelCell, viewGrid3d;
    private LinearLayout gridRows;
    private TextView gridStatus;
    private NativeReferenceProfile pendingProfile;
    private String[] ids = {};
    private boolean visible;
    private Run run;
    private String report;
    private CalibrationDraft draft;
    private CalibrationDraft.Pair pendingPair;
    private TextView calibrationStatus;
    private Button calibrationCapture, calibrationSetup, calibrationExport, calibrationHoldout;
    private final class Run {
        String id; CameraCharacteristics chars; CameraDevice device; CameraCaptureSession session;
        ImageReader reader, auxiliaryReader; Image image; TotalCaptureResult result; long exposure; int sensitivity;
        Size size;
        int target=1, sequence=0, completedSequence=0;
        boolean continuous, adaptive, temporal;
        int spatialTiles;
        boolean darkSpatial, darkPair;
        DarkPairStats.First firstDark;
        JSONObject firstDarkEvidence;
        boolean processing, readerCloseDeferred, frameStale;
        long frameRequestedElapsedMs;
        Runnable staleWatchdog, frameWatchdog;
        final TemporalCaptureGuard temporalGuard=new TemporalCaptureGuard();
        final long[] temporalTimestamps=new long[64];
        final double[][] temporalSignals=new double[64][4];
        long minExposure, maxExposure, lastTimestamp=-1;
        LiveRawEngine engine=new LiveRawEngine();
        NativeReferenceProfile profile;
        S8SpectralDemo s8Demo;
        String s8DemoUnavailable;
        LightSession lightSession;
        DailyDose daily;
        String station,corpusHash,dailyId;
        java.time.ZoneId dailyZone;
        long anchorWallMs,anchorElapsedNs;
        boolean dailyClockInvalid;
        long dailyDuration,lastCheckpoint;
        Runnable loggingTick;
        boolean screenHeld;
        long startedEpochMs;
        int gridSkipSequence=-1;
        final JSONArray frames=new JSONArray();
        CalibrationDraft.Pair pair;
        boolean fullArrayParityAligned;
    }
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        cameras=getSystemService(CameraManager.class); sensors=getSystemService(SensorManager.class);
        ScrollView scroll=new ScrollView(this); LinearLayout body=new LinearLayout(this);
        body.setOrientation(LinearLayout.VERTICAL); body.setPadding(24,56,24,48); scroll.addView(body); setContentView(scroll);
        text(body,"THC Light Lab",28);
        Button website=new Button(this);website.setText("Open website with phone sensor");body.addView(website);
        website.setOnClickListener(v->startActivity(new Intent(this,WebsiteMeterActivity.class)));
        text(body,"Free offline light meter • experimental",16);
        ambient=text(body,"Ambient sensor: —",18); ambient.setTag("light-lab-ambient-state"); level=text(body,"Tilt: —",18);
        text(body,"Automatic lux-based PPFD estimate · optional",20);
        text(body,"Choose your light type. The phone reads the light automatically. Keep its light sensor uncovered at plant height. Results are estimates; red/blue and unknown lights need reference calibration.",14);
        ambientSpectrum=new Spinner(this);ambientSpectrum.setTag("light-lab-ambient-spectrum");
        ambientSpectrum.setAdapter(new ArrayAdapter<>(this,android.R.layout.simple_spinner_dropdown_item,new String[]{"Choose light type","Sunlight / daylight","Fluorescent (cool white)","HPS / sodium (standard)","HPS / sodium (double-ended)","Metal halide","Ceramic metal halide (4200 K)","Ceramic metal halide (3100 K)","White LED — warm (around 3000 K)","White LED — neutral (around 4000 K)","White LED — cool (around 6500 K)","Red/blue LED or other — calibration needed"}));body.addView(ambientSpectrum);
        text(body,"Light hours per day (for estimated DLI)",14);
        ambientHours=new EditText(this);ambientHours.setTag("light-lab-ambient-hours");ambientHours.setInputType(8194);ambientHours.setText("18");body.addView(ambientHours);
        ambientPhoton=text(body,"Waiting for a fresh sensor sample and spectrum selection.",18);ambientPhoton.setTag("light-lab-ambient-photon");
        liveReading=text(body,"Live signal: unavailable",25);
        text(body,"Physical units require a validated reference profile. Hardware lux is uncalibrated.",14);
        capabilityStatus=text(body,"Checking measurement sources…",14);
        Button deviceInventory=new Button(this);deviceInventory.setText("Share device and sensor specifications");body.addView(deviceInventory);
        deviceInventory.setOnClickListener(v->{try{
            JSONObject report=DeviceInventory.collect(cameras,sensors,getPackageManager().hasSystemFeature(PackageManager.FEATURE_BLUETOOTH_LE));
            Intent share=new Intent(Intent.ACTION_SEND);share.setType("text/plain");share.putExtra(Intent.EXTRA_TEXT,report.toString());
            startActivity(Intent.createChooser(share,"Share hardware metadata (not calibration)"));
        }catch(Exception e){new AlertDialog.Builder(this).setTitle("Device inventory unavailable").setMessage("Hardware metadata could not be read: "+e.getClass().getSimpleName()).setPositiveButton("OK",null).show();}});
        sourceRecommendation=new Button(this);sourceRecommendation.setText("Choose recommended measurement source");body.addView(sourceRecommendation);sourceRecommendation.setOnClickListener(v->chooseRecommendedSource());
        choice=new Spinner(this); body.addView(choice);
        live=new Button(this);live.setText("Start live meter");body.addView(live);live.setOnClickListener(v->{pendingPair=null;pendingProfile=null;requestedTemporal=false;requestedLive=true;requestedBurst=false;begin();});
        experimental=new Button(this);experimental.setText("Start experimental reference lux");body.addView(experimental);
        experimental.setOnClickListener(v->startExperimental());
        sessionReading=text(body,"Session: no accepted reference estimates",16);
        heldReading=text(body,"Held snapshot: none",14);
        hold=new Button(this);hold.setText("Hold current estimate");hold.setEnabled(false);body.addView(hold);
        hold.setOnClickListener(v->{if(run!=null&&run.profile!=null&&latestEstimate!=null)heldReading.setText(String.format(Locale.US,"Held snapshot (not live): %.1f %s · %s",latestEstimate,run.profile.unit(),run.profile.basis));});
        history=new SessionHistory(this);gridHistory=new SessionHistory(this,"light-grids");
        historyButton=new Button(this);historyButton.setText("Saved measurement sessions");body.addView(historyButton);historyButton.setOnClickListener(v->showHistory());
        LinearLayout externalPanel=section(body,"External instruments");
        text(externalPanel,"Experimental THC BLE protocol v1 only. Instrument-reported readings are not verified calibration. No universal commercial meter compatibility.",14);
        externalStatus=text(externalPanel,"External meter disconnected.",18);externalMeter=new ExternalMeterClient(this,status->externalStatus.setText(status));
        Button discover=new Button(this);discover.setText("Find compatible external meter");externalPanel.addView(discover);discover.setOnClickListener(v->startExternal());
        Button disconnect=new Button(this);disconnect.setText("Disconnect external meter");externalPanel.addView(disconnect);disconnect.setOnClickListener(v->externalMeter.stop("External meter disconnected."));
        Button spectrumImport=new Button(this);spectrumImport.setText("Import external spectral JSON");externalPanel.addView(spectrumImport);spectrumImport.setOnClickListener(v->{if(run!=null){output.setText("Stop camera measurement before importing a spectrum.");return;}startActivity(new Intent(this,SpectralImportActivity.class));});
        Button usbSpectral=new Button(this);usbSpectral.setText("USB spectral meter (HPCS-330P)");externalPanel.addView(usbSpectral);usbSpectral.setOnClickListener(v->{if(run!=null){externalStatus.setText("Stop camera measurement first.");return;}startActivity(new Intent(this,UsbSpectralActivity.class));});
        LinearLayout dailyPanel=section(body,"Daily light tracking");
        text(dailyPanel,"Stationary reference-calibrated photon measurements only. Choose 5 minutes, 1 hour or 24 hours (experimental). Extended mode requires external power, foreground screen and thermal monitoring. Missing intervals stay unknown.",14);
        dailyHistory=new SessionHistory(this,"light-daily");
        dailyStatus=text(dailyPanel,"No stationary capture active.",14);
        dailyStart=new Button(this);dailyStart.setText("Start stationary photon-dose run");dailyPanel.addView(dailyStart);dailyStart.setOnClickListener(v->startDaily());
        Button dailyReport=new Button(this);dailyReport.setText("Review saved daily coverage");dailyPanel.addView(dailyReport);dailyReport.setOnClickListener(v->showDaily());
        stop=new Button(this);stop.setText("Stop measurement");stop.setEnabled(false);body.addView(stop);stop.setOnClickListener(v->{if(run!=null)finish(run,run.continuous?"Live meter stopped":"Capture stopped; incomplete series discarded");});
        output=text(body,"Ready to measure.",14);output.setTextIsSelectable(true);
        LinearLayout map=section(body,"Canopy map");
        text(map,"Experimental point measurements only. Keep lamp, diffuser, height and orientation fixed. Move to a grid point, settle, then tap its cell to collect a new stable ten-frame window.",14);
        newGrid=new Button(this);newGrid.setText("New measurement grid");newGrid.setEnabled(false);map.addView(newGrid);newGrid.setOnClickListener(v->chooseGrid());
        gridStatus=text(map,"Start a reference-calibrated estimate to begin mapping.",14);
        gridRows=new LinearLayout(this);gridRows.setOrientation(LinearLayout.VERTICAL);map.addView(gridRows);
        cancelCell=new Button(this);cancelCell.setText("Cancel point capture");cancelCell.setEnabled(false);map.addView(cancelCell);cancelCell.setOnClickListener(v->{if(grid!=null)grid.cancel();renderGrid();});
        exportGrid=new Button(this);exportGrid.setText("Share measured grid JSON");exportGrid.setEnabled(false);map.addView(exportGrid);exportGrid.setOnClickListener(v->shareGrid());
        viewGrid3d=new Button(this);viewGrid3d.setText("View measured 3D chart");viewGrid3d.setEnabled(false);map.addView(viewGrid3d);viewGrid3d.setOnClickListener(v->{if(grid!=null&&grid.count()>0)showGrid3d(grid);});
        savedGrids=new Button(this);savedGrids.setText("Saved canopy maps");map.addView(savedGrids);savedGrids.setOnClickListener(v->showSavedGrids());
        Button compareGrids=new Button(this);compareGrids.setText("Compare saved surveys");map.addView(compareGrids);compareGrids.setOnClickListener(v->chooseComparison());
        LinearLayout advanced=section(body,"Advanced capture settings");
        text(advanced,"Requested ISO (manual sensor)",14); iso=new EditText(this); iso.setInputType(2); iso.setText("100"); advanced.addView(iso);
        text(advanced,"Exposure time (microseconds)",14); micros=new EditText(this); micros.setInputType(2); micros.setText("10000"); advanced.addView(micros);
        capture=new Button(this); capture.setText("Capture RAW diagnostics"); advanced.addView(capture); capture.setOnClickListener(v->{pendingPair=null;pendingProfile=null;requestedTemporal=false;requestedLive=false;requestedBurst=burst.isChecked();begin();});
        spatialTiles=new Spinner(this);spatialTiles.setAdapter(new ArrayAdapter<>(this,android.R.layout.simple_spinner_dropdown_item,new String[]{"3 × 3 spatial sensor tiles","5 × 5 spatial sensor tiles"}));advanced.addView(spatialTiles);
        spatialCapture=new Button(this);spatialCapture.setText("Capture spatial RAW evidence");advanced.addView(spatialCapture);
        text(advanced,"Laboratory mode: fixed ISO/exposure and uniform source. Exports per-Bayer spatial statistics only, not a calibrated measurement.",14);
        spatialCapture.setOnClickListener(v->{
            if(run!=null||!visible||importingCorpus)return;
            if(checkSelfPermission(Manifest.permission.CAMERA)!=PackageManager.PERMISSION_GRANTED){requestPermissions(new String[]{Manifest.permission.CAMERA},43);output.setText("Grant camera access, then tap spatial capture again.");return;}
            pendingPair=null;pendingProfile=null;pendingStation=null;pendingCorpusHash=null;requestedTemporal=false;requestedLive=false;requestedBurst=false;requestedSpatial=spatialTiles.getSelectedItemPosition()==1?5:3;begin();
        });
        darkSpatialCapture=new Button(this);darkSpatialCapture.setText("Capture covered-sensor dark RAW");advanced.addView(darkSpatialCapture);
        text(advanced,"Laboratory only: fully block all light from the selected lens without heating the phone. Signed residual counts, not a light measurement.",14);
        darkSpatialCapture.setOnClickListener(v->{
            if(run!=null||!visible||importingCorpus)return;
            if(checkSelfPermission(Manifest.permission.CAMERA)!=PackageManager.PERMISSION_GRANTED){requestPermissions(new String[]{Manifest.permission.CAMERA},43);output.setText("Grant camera access, then tap dark capture again.");return;}
            new android.app.AlertDialog.Builder(this).setTitle("Covered sensor experiment")
                .setMessage("Confirm the selected lens is fully covered and fixed ISO/exposure are set. The phone cannot verify darkness. No calibration will be activated.")
                .setNegativeButton("Cancel",null).setPositiveButton("Capture",(dialog,which)->{
                    if(run!=null||!visible||importingCorpus)return;
                    pendingPair=null;pendingProfile=null;pendingStation=null;pendingCorpusHash=null;requestedTemporal=false;requestedLive=false;requestedBurst=false;
                    requestedSpatial=spatialTiles.getSelectedItemPosition()==1?5:3;requestedDarkSpatial=true;begin();
                }).show();
        });
        darkPairCapture=new Button(this);darkPairCapture.setText("Capture two covered-sensor frames");advanced.addView(darkPairCapture);
        text(advanced,"Experimental noise study: keep the lens fully covered and the phone stationary. Only paired statistics are exported.",14);
        darkPairCapture.setOnClickListener(v->{
            if(run!=null||!visible||importingCorpus)return;
            if(checkSelfPermission(Manifest.permission.CAMERA)!=PackageManager.PERMISSION_GRANTED){requestPermissions(new String[]{Manifest.permission.CAMERA},43);output.setText("Grant camera access, then tap paired capture again.");return;}
            new android.app.AlertDialog.Builder(this).setTitle("Paired covered-sensor experiment")
                .setMessage("Keep the selected lens fully covered throughout both captures. Fixed manual settings and a stable phone are required. No calibration will be activated.")
                .setNegativeButton("Cancel",null).setPositiveButton("Capture",(dialog,which)->{
                    if(run!=null||!visible||importingCorpus)return;
                    pendingPair=null;pendingProfile=null;pendingStation=null;pendingCorpusHash=null;requestedTemporal=false;requestedLive=false;requestedBurst=false;
                    requestedSpatial=spatialTiles.getSelectedItemPosition()==1?5:3;requestedDarkSpatial=true;requestedDarkPair=true;begin();
                }).show();
        });
        temporalCapture=new Button(this);temporalCapture.setText("Capture 64 temporal diagnostic frames");advanced.addView(temporalCapture);
        temporalCapture.setOnClickListener(v->{if(run!=null)return;pendingPair=null;pendingProfile=null;requestedTemporal=true;requestedLive=false;requestedBurst=false;begin();});
        text(advanced,"Temporal capture uses fixed manual ISO/exposure. Keep phone and lighting geometry stationary. Frequency may remain unresolved.",14);
        temporalReading=text(advanced,"Temporal result: no completed capture",14);
        burst=new CheckBox(this);burst.setText("Collect 10 frames at fixed settings");advanced.addView(burst);
        autoExposure=new CheckBox(this);autoExposure.setText("Automatic exposure (fixed ISO, experimental)");advanced.addView(autoExposure);autoExposure.setChecked(true);
        text(advanced,"Automatic mode applies only to uncalibrated live RAW measurements. Reference capture and reference estimates retain fixed settings.",14);
        share=new Button(this); share.setText("Share diagnostic JSON"); advanced.addView(share); share.setEnabled(false); share.setOnClickListener(v->{
            if(report==null)return; Intent i=new Intent(Intent.ACTION_SEND); i.setType("text/plain"); i.putExtra(Intent.EXTRA_TEXT,report); startActivity(Intent.createChooser(i,"Export sensor statistics"));
        });
        LinearLayout lab=section(body,"Reference calibration laboratory");
        text(lab,"Collect at least 3 fit points and 5 independent holdout points with a calibrated reference meter. Photon corpora are evidence only; absolute PPFD remains unavailable. Experimental lux requires a passing local holdout and matching setup.",14);
        calibrationStatus=text(lab,"Loading calibration draft…",16);
        draft=new CalibrationDraft(getSharedPreferences("light_lab_calibration",MODE_PRIVATE));
        calibrationSetup=new Button(this);calibrationSetup.setText("New calibration setup");lab.addView(calibrationSetup);
        calibrationSetup.setOnClickListener(v->setupCalibration());
        calibrationCapture=new Button(this);calibrationCapture.setText("Capture reference pair (10 frames)");lab.addView(calibrationCapture);
        calibrationCapture.setOnClickListener(v->captureReference());
        calibrationHoldout=new Button(this);calibrationHoldout.setText("Finish fit / begin holdout");lab.addView(calibrationHoldout);
        calibrationHoldout.setOnClickListener(v->new AlertDialog.Builder(this).setTitle("Freeze fit points")
            .setMessage("Begin a separate reference validation session. Keep the same physical phone, camera, diffuser, source and fixed settings. Fit points cannot be added after this.")
            .setNegativeButton("Cancel",null).setPositiveButton("Begin holdout",(d,w)->{try{draft.beginHoldout();updateCalibrationControls();}catch(Exception e){calibrationStatus.setText(e.getMessage());}}).show());
        calibrationExport=new Button(this);calibrationExport.setText("Share calibration corpus JSON");lab.addView(calibrationExport);
        calibrationExport.setOnClickListener(v->{try{Intent i=new Intent(Intent.ACTION_SEND);i.setType("text/plain");i.putExtra(Intent.EXTRA_TEXT,draft.exportCorpus());startActivity(Intent.createChooser(i,"Export calibration corpus"));}catch(Exception e){calibrationStatus.setText(e.getMessage());}});
        calibrationImport=new Button(this);calibrationImport.setText("Import complete calibration corpus");lab.addView(calibrationImport);calibrationImport.setOnClickListener(v->pickCalibrationCorpus());
        updateCalibrationControls();
        try {
            hasAmbient=sensors!=null&&sensors.getDefaultSensor(Sensor.TYPE_LIGHT)!=null;
            hasBle=getPackageManager().hasSystemFeature(PackageManager.FEATURE_BLUETOOTH_LE);
            ids=cameras.getCameraIdList(); ArrayList<String> labels=new ArrayList<>(); int preferred=-1;
            for(String id:ids) {
                CameraCharacteristics c=cameras.getCameraCharacteristics(id);
                Integer facing=c.get(CameraCharacteristics.LENS_FACING);
                MeasurementCapabilities capability=AndroidCapabilityDetector.detect(c,hasAmbient,hasBle);capabilityByCamera.put(id,capability);
                if(capability.live&&(preferred<0||S8ReferenceQualification.isCandidate(Build.MANUFACTURER,Build.DEVICE,id,true)))preferred=labels.size();
                labels.add(id+" • "+(Objects.equals(facing,CameraCharacteristics.LENS_FACING_FRONT)?"front":Objects.equals(facing,CameraCharacteristics.LENS_FACING_BACK)?"back":"other")
                    +" • "+(capability.live?"live RAW candidate":capability.diagnostic?"RAW diagnostics only":"RAW unsupported")
                    +(S8ReferenceQualification.isCandidate(Build.MANUFACTURER,Build.DEVICE,id,capability.live)?" • S8 synthetic demo candidate":""));
            }
            choice.setAdapter(new ArrayAdapter<>(this,android.R.layout.simple_spinner_dropdown_item,labels)); if(preferred>=0)choice.setSelection(preferred);
            choice.setOnItemSelectedListener(new AdapterView.OnItemSelectedListener(){public void onItemSelected(AdapterView<?> p,View v,int position,long id){refreshSourceControls();}public void onNothingSelected(AdapterView<?> p){refreshSourceControls();}});
            updateCalibrationControls();if(preferred<0)output.setText("No compatible full-array RAW camera detected. Hardware lux or external instruments may still be available.");
        } catch(Exception e){ids=new String[0];capabilityByCamera.clear();output.setText("Camera discovery failed: "+e.getClass().getSimpleName());updateCalibrationControls();}
    }
    private LinearLayout section(LinearLayout parent,String title){
        Button toggle=new Button(this);toggle.setText(title+" ▸");parent.addView(toggle);
        LinearLayout panel=new LinearLayout(this);panel.setOrientation(LinearLayout.VERTICAL);panel.setVisibility(View.GONE);parent.addView(panel);
        toggle.setOnClickListener(v->{boolean open=panel.getVisibility()!=View.VISIBLE;panel.setVisibility(open?View.VISIBLE:View.GONE);toggle.setText(title+(open?" ▾":" ▸"));});
        return panel;
    }
    private TextView text(LinearLayout body,String value,int size){TextView t=new TextView(this);t.setText(value);t.setTextSize(size);t.setPadding(0,8,0,8);body.addView(t);return t;}
    private MeasurementCapabilities selectedCapabilities(){
        int i=choice.getSelectedItemPosition();
        MeasurementCapabilities found=i>=0&&i<ids.length?capabilityByCamera.get(ids[i]):null;
        return found!=null?found:AndroidCapabilityDetector.detect(null,hasAmbient,hasBle);
    }
    private boolean matchingProfile(NativeReferenceProfile p){
        if(p==null||!Build.MANUFACTURER.equals(p.manufacturer)||!Build.MODEL.equals(p.model)||!Build.FINGERPRINT.equals(p.fingerprint))return false;
        MeasurementCapabilities c=capabilityByCamera.get(p.camera);if(c==null||!c.live)return false;
        try{
            CameraCharacteristics chars=cameras.getCameraCharacteristics(p.camera);
            Size full=chars.get(CameraCharacteristics.SENSOR_INFO_PIXEL_ARRAY_SIZE);
            Integer cfa=chars.get(CameraCharacteristics.SENSOR_INFO_COLOR_FILTER_ARRANGEMENT);
            Range<Integer> isoRange=chars.get(CameraCharacteristics.SENSOR_INFO_SENSITIVITY_RANGE);
            Range<Long> exposureRange=chars.get(CameraCharacteristics.SENSOR_INFO_EXPOSURE_TIME_RANGE);
            return full!=null&&full.getWidth()==p.width&&full.getHeight()==p.height&&cfa!=null&&cfa==p.cfa&&
                isoRange!=null&&isoRange.contains(p.requestedIso)&&exposureRange!=null&&exposureRange.contains(p.requestedExposure)&&p.requestedExposure<=MeasurementCapabilities.MAX_EXPOSURE_NS;
        }catch(Exception e){return false;}
    }
    private void refreshSourceControls(){
        if(capabilityStatus==null||draft==null||dailyStart==null)return;
        MeasurementCapabilities selected=selectedCapabilities();
        boolean idle=run==null&&!importingCorpus,matching=matchingProfile(screenedProfile)&&"lux".equals(screenedProfile.basis);
        if(spatialCapture!=null){spatialCapture.setEnabled(idle&&selected.live);spatialTiles.setEnabled(idle&&selected.live);}
        if(darkSpatialCapture!=null)darkSpatialCapture.setEnabled(idle&&selected.live);
        if(darkPairCapture!=null)darkPairCapture.setEnabled(idle&&selected.live);
        capture.setEnabled(idle&&selected.diagnostic);live.setEnabled(idle&&selected.live);temporalCapture.setEnabled(idle&&selected.live);
        experimental.setEnabled(idle&&matching);dailyStart.setEnabled(false);
        calibrationCapture.setEnabled(idle&&!importingCorpus&&selected.live&&draft.canCapture());
        boolean anyLive=capabilityByCamera.values().stream().anyMatch(c->c.live);
        boolean anyDiagnostic=capabilityByCamera.values().stream().anyMatch(c->c.diagnostic);
        sourceRecommendation.setEnabled(idle&&(matching||anyLive||hasAmbient||anyDiagnostic||selected.ble));
        capabilityStatus.setText("Available sources (metadata only)\n"+(matching?"Lux reference profile: compatible metadata; confirm setup before use":"Lux reference profile: none compatible or passing holdout")+
            "\nCamera: "+(anyLive?"live RAW candidate":anyDiagnostic?"diagnostics only":"unsupported")+
            "\nHardware lux: "+(hasAmbient?"available, uncalibrated":"unavailable")+
            "\nExternal BLE: "+(selected.ble?"discovery available; instrument required":"unavailable")+
            "\n"+"Stationary photon dose: unavailable pending physical authorization");
    }
    private void chooseRecommendedSource(){
        if(run!=null)return;
        if(matchingProfile(screenedProfile)&&"lux".equals(screenedProfile.basis)){startExperimental();return;}
        for(int i=0;i<ids.length;i++){MeasurementCapabilities c=capabilityByCamera.get(ids[i]);if(c!=null&&S8ReferenceQualification.isCandidate(Build.MANUFACTURER,Build.DEVICE,ids[i],c.live)){choice.setSelection(i);output.setText("S8 camera 0 selected. Tap Start live meter for uncalibrated RAW and synthetic spectral demo.");return;}}
        for(int i=0;i<ids.length;i++){MeasurementCapabilities c=capabilityByCamera.get(ids[i]);if(c!=null&&c.live){choice.setSelection(i);output.setText("Live relative RAW is recommended. Tap Start live meter. No calibrated photon units.");return;}}
        if(hasAmbient){output.setText("Use the hardware lux reading above. It is not PPFD and cannot establish photon dose.");return;}
        for(int i=0;i<ids.length;i++){MeasurementCapabilities c=capabilityByCamera.get(ids[i]);if(c!=null&&c.diagnostic){choice.setSelection(i);output.setText("RAW diagnostics only. Open Advanced capture settings; live reference measurement is unsupported.");return;}}
        if(selectedCapabilities().ble){output.setText("Open External instruments and explicitly select a compatible BLE meter.");return;}
        output.setText("No supported measurement source detected.");
    }
    private static boolean has(CameraCharacteristics c,int cap){int[] a=c.get(CameraCharacteristics.REQUEST_AVAILABLE_CAPABILITIES);if(a!=null)for(int v:a)if(v==cap)return true;return false;}
    @Override protected void onResume(){super.onResume();visible=true;previousAmbientHardwareNs=-1;invalidateAmbient("Waiting for hardware sensor state");ambientTimer.removeCallbacksAndMessages(null);ambientTimer.post(ambientRefresh);ambientTimer.post(nextAmbient);register(Sensor.TYPE_GRAVITY,level);}
    private void register(int type,TextView label){Sensor s=sensors==null?null:sensors.getDefaultSensor(type);if(s==null||!sensors.registerListener(this,s,SensorManager.SENSOR_DELAY_UI))label.setText(type==Sensor.TYPE_LIGHT?"Ambient sensor unavailable":"Gravity sensor unavailable");}
    @Override protected void onPause(){visible=false;ambientTimer.removeCallbacksAndMessages(null);clearAmbientRequest();invalidateAmbient("Ambient sensor: paused");ambientPhoton.setText("PPFD estimate paused");if(externalMeter!=null)externalMeter.stop("External meter disconnected on pause.");if(sensors!=null)sensors.unregisterListener(this);ambient.setText("Ambient sensor: paused");level.setText("Tilt: paused");if(run!=null)finish(run,"Capture interrupted");super.onPause();}
    @Override public void onSensorChanged(SensorEvent e){
        if(!visible)return;
        if(e.sensor.getType()==Sensor.TYPE_GRAVITY&&e.values.length>=3){double x=e.values[0],y=e.values[1],z=e.values[2],norm=Math.sqrt(x*x+y*y+z*z);if(norm>0&&Double.isFinite(norm))level.setText(String.format(Locale.US,"Plane tilt: %.1f°",Math.toDegrees(Math.acos(Math.min(1,Math.abs(z)/norm)))));}
    }
    @Override public void onAccuracyChanged(Sensor s,int a){}
    private void startExternal(){
        if(!hasBle){externalStatus.setText("Bluetooth LE hardware unavailable.");return;}
        if(run!=null){externalStatus.setText("Stop camera measurement first.");return;}
        if(Build.VERSION.SDK_INT<31){externalStatus.setText("External BLE mode requires Android 12 or later; no location permission is requested.");return;}
        if(!externalMeter.permitted()){requestPermissions(new String[]{Manifest.permission.BLUETOOTH_SCAN,Manifest.permission.BLUETOOTH_CONNECT},44);externalStatus.setText("Grant nearby-device access, then tap Find again.");return;}
        externalMeter.discover();
    }
    @Override protected void onDestroy(){activityDestroyed=true;visible=false;ambientTimer.removeCallbacksAndMessages(null);clearAmbientRequest();importWorker.shutdownNow();if(run!=null)finish(run,"Activity destroyed");rawWorker.close();super.onDestroy();}
    private void begin(){
        int spatial=requestedSpatial;requestedSpatial=0;boolean dark=requestedDarkSpatial;requestedDarkSpatial=false;boolean darkPair=requestedDarkPair;requestedDarkPair=false;
        if(importingCorpus){output.setText("Finish calibration import review first.");return;}
        if(rawReleasePending||rawWorker.busy()){output.setText("Previous RAW analysis is still releasing its image. Try again shortly.");return;}
        if(externalMeter!=null&&externalMeter.active())externalMeter.stop("External meter disconnected before camera capture.");
        if(!visible||run!=null||choice.getSelectedItemPosition()<0)return;
        if(checkSelfPermission(Manifest.permission.CAMERA)!=PackageManager.PERMISSION_GRANTED){requestPermissions(new String[]{Manifest.permission.CAMERA},42);return;}
        Run r=new Run();r.spatialTiles=spatial;r.darkSpatial=dark;r.darkPair=darkPair;r.temporal=requestedTemporal;requestedTemporal=false;
        r.pair=pendingPair;pendingPair=null;
        r.profile=pendingProfile;pendingProfile=null;
        r.station=pendingStation;pendingStation=null;r.corpusHash=pendingCorpusHash;pendingCorpusHash=null;
        r.dailyDuration=pendingDuration;pendingDuration=LoggingGuard.FIVE_MINUTES;
        if(r.station!=null&&r.profile!=null){
            r.dailyZone=java.time.ZoneId.systemDefault();r.daily=new DailyDose(r.dailyZone);
            r.dailyId=UUID.randomUUID().toString();
            r.anchorElapsedNs=SystemClock.elapsedRealtimeNanos();r.anchorWallMs=System.currentTimeMillis();
        }
        if(r.profile!=null){r.engine=new LiveRawEngine(10);r.lightSession=new LightSession(r.profile.basis);r.startedEpochMs=System.currentTimeMillis();}
        try {
            r.id=ids[choice.getSelectedItemPosition()];r.chars=cameras.getCameraCharacteristics(r.id);
            MeasurementCapabilities capability=AndroidCapabilityDetector.detect(r.chars,hasAmbient,hasBle);
            if(!capability.diagnostic||((requestedLive||r.pair!=null||r.temporal||r.spatialTiles>0)&&!capability.live))throw new IllegalArgumentException("Selected camera metadata does not support this measurement mode.");
            if(r.daily!=null&&!Objects.equals(r.chars.get(CameraCharacteristics.SENSOR_INFO_TIMESTAMP_SOURCE),CameraCharacteristics.SENSOR_INFO_TIMESTAMP_SOURCE_REALTIME))throw new IllegalArgumentException("Stationary dose requires a camera timestamp synchronized with elapsed realtime");
            if(r.daily!=null){String reason=loggingStopReason(r);if(reason!=null)throw new IllegalArgumentException(reason);}
            if(!has(r.chars,CameraCharacteristics.REQUEST_AVAILABLE_CAPABILITIES_RAW)||!has(r.chars,CameraCharacteristics.REQUEST_AVAILABLE_CAPABILITIES_MANUAL_SENSOR))throw new IllegalArgumentException("Selected camera lacks RAW/manual capability");
            Range<Integer> ir=r.chars.get(CameraCharacteristics.SENSOR_INFO_SENSITIVITY_RANGE);
            Range<Long> er=r.chars.get(CameraCharacteristics.SENSOR_INFO_EXPOSURE_TIME_RANGE);
            if(ir==null||er==null)throw new IllegalArgumentException("Manual exposure range unavailable");
            if(requestedLive&&r.profile==null&&autoExposure.isChecked()){
                r.sensitivity=ir.getLower();r.exposure=Math.max(er.getLower(),Math.min(10_000_000L,Math.min(er.getUpper(),500_000_000L)));
            }else{
                r.sensitivity=Integer.parseInt(iso.getText().toString());r.exposure=Math.multiplyExact(Long.parseLong(micros.getText().toString()),1000);
            }
            if(!ir.contains(r.sensitivity)||!er.contains(r.exposure)||r.exposure>500_000_000L)throw new IllegalArgumentException("ISO/exposure outside sensor or diagnostic range: "+ir+" / "+er+" ns (max 0.5 s)");
            StreamConfigurationMap map=r.chars.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP);
            Size[] sizes=map==null?null:map.getOutputSizes(ImageFormat.RAW_SENSOR);
            if(sizes==null||sizes.length==0)throw new IllegalArgumentException("No RAW16 stream");
            Size full=r.chars.get(CameraCharacteristics.SENSOR_INFO_PIXEL_ARRAY_SIZE);
            if(requestedLive||r.pair!=null||r.temporal||r.spatialTiles>0){
                if(full==null||!Arrays.asList(sizes).contains(full))throw new IllegalArgumentException("Live RAW parity alignment unavailable for selected camera");
                r.size=full;
            }else{
                r.size=Collections.min(Arrays.asList(sizes),Comparator.comparingLong(s->(long)s.getWidth()*s.getHeight()));
            }
            if((long)r.size.getWidth()*r.size.getHeight()>30_000_000)throw new IllegalArgumentException("RAW stream exceeds diagnostic memory limit");
            if(r.darkPair&&!DarkPairStats.fits(r.size.getWidth(),r.size.getHeight(),Runtime.getRuntime().maxMemory()))throw new IllegalArgumentException("Full sensor exceeds paired capture memory budget");
            r.continuous=requestedLive;r.adaptive=r.continuous&&r.profile==null&&autoExposure.isChecked();
            r.minExposure=er.getLower();r.maxExposure=Math.min(er.getUpper(),500_000_000L);
            if(r.continuous||r.pair!=null||r.temporal||r.spatialTiles>0){
                Integer cfa=r.chars.get(CameraCharacteristics.SENSOR_INFO_COLOR_FILTER_ARRANGEMENT);
                if(cfa==null||cfa<0||cfa>3)throw new IllegalArgumentException("Live meter requires a supported Bayer pattern");
            }
            r.fullArrayParityAligned=full!=null&&full.equals(r.size);
            if(r.continuous&&r.profile==null&&S8ReferenceQualification.isCandidate(Build.MANUFACTURER,Build.DEVICE,r.id,capability.live)){
                Integer cfa=r.chars.get(CameraCharacteristics.SENSOR_INFO_COLOR_FILTER_ARRANGEMENT);
                Integer level=r.chars.get(CameraCharacteristics.SENSOR_INFO_WHITE_LEVEL);
                if(r.fullArrayParityAligned&&cfa!=null&&level!=null&&S8ReferenceQualification.supportsDemo(Build.MANUFACTURER,Build.DEVICE,r.id,true,cfa,level)){
                    try{r.s8Demo=S8DemoAssets.load(getAssets());}
                    catch(Exception invalid){r.s8DemoUnavailable="Bundled synthetic profile missing or invalid";}
                }else r.s8DemoUnavailable="S8 metadata does not match demo RGGB/white-level assumptions";
            }
            if(r.profile!=null&&(!r.profile.camera.equals(r.id)||r.profile.requestedIso!=r.sensitivity||r.profile.requestedExposure!=r.exposure||r.profile.width!=r.size.getWidth()||r.profile.height!=r.size.getHeight()||!r.profile.fingerprint.equals(Build.FINGERPRINT)))throw new IllegalArgumentException("Profile does not match selected camera, firmware or fixed exposure settings");
            r.target=r.darkPair?2:r.temporal?64:(requestedBurst||r.pair!=null)?10:1;
            run=r;capture.setEnabled(false);temporalCapture.setEnabled(false);live.setEnabled(false);choice.setEnabled(false);iso.setEnabled(false);micros.setEnabled(false);burst.setEnabled(false);autoExposure.setEnabled(false);stop.setEnabled(true);share.setEnabled(false);report=null;latestEstimate=null;hold.setEnabled(false);historyButton.setEnabled(false);heldReading.setText("Held snapshot: none");sessionReading.setText("Session: no accepted reference estimates");liveReading.setText("Live signal: unavailable");output.setText("Opening camera…");updateCalibrationControls();renderGrid();
            if(r.temporal)temporalReading.setText("Temporal result: collecting 64 frames…");
            if(r.temporal)handler.postDelayed(()->{if(run==r)finish(r,"Temporal capture timed out; incomplete series discarded.");},75000);
            if(r.daily!=null){
                getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);r.screenHeld=true;
                r.lastCheckpoint=SystemClock.elapsedRealtime();
                r.loggingTick=()->checkLogging(r);handler.post(r.loggingTick);
            }else if(r.continuous)handler.postDelayed(()->{if(run==r)finish(r,"Five-minute diagnostic limit reached; restart to continue.");},300_000);
            r.reader=ImageReader.newInstance(r.size.getWidth(),r.size.getHeight(),ImageFormat.RAW_SENSOR,2);
            r.reader.setOnImageAvailableListener(reader->{
                if(run!=r)return;
                try{Image next=reader.acquireNextImage();if(next==null)return;if(r.processing){next.close();finish(r,"Unexpected extra RAW image");return;}if(r.image!=null){next.close();finish(r,"Duplicate RAW image");return;}r.image=next;complete(r);}catch(Exception e){finish(r,"RAW image failed: "+e.getClass().getSimpleName());}
            },handler);
            handler.postDelayed(()->{if(run==r&&r.sequence==0)finish(r,"Camera setup timed out");},12000);
            cameras.openCamera(r.id,new CameraDevice.StateCallback(){
                public void onOpened(CameraDevice d){if(run!=r){d.close();return;}r.device=d;configure(r,false);}
                public void onDisconnected(CameraDevice d){d.close();finish(r,"Camera disconnected");}
                public void onError(CameraDevice d,int error){d.close();finish(r,"Camera error "+error);}
            },handler);
        } catch(Exception e){if(run==r)finish(r,e.getMessage());else {output.setText("Cannot capture: "+e.getMessage());if(r.daily!=null)dailyStatus.setText("Stationary run unavailable: "+e.getMessage());}}
    }
    @Override public void onRequestPermissionsResult(int request,String[] permissions,int[] results){super.onRequestPermissionsResult(request,permissions,results);if(request==42){if(results.length>0&&results[0]==PackageManager.PERMISSION_GRANTED&&visible)begin();else {pendingPair=null;pendingProfile=null;requestedTemporal=false;requestedLive=false;output.setText("Camera permission not granted");}}}
    private void configure(Run r,boolean auxiliary){
        if(run!=r)return;
        try{
            if(auxiliary){
                StreamConfigurationMap map=r.chars.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP);
                Size[] supported=map==null?null:map.getOutputSizes(ImageFormat.YUV_420_888);
                Size size=supported==null?null:Arrays.stream(supported)
                    .filter(candidate->Math.max(candidate.getWidth(),candidate.getHeight())<=640
                        &&Math.min(candidate.getWidth(),candidate.getHeight())<=480)
                    .max(Comparator.comparingLong(candidate->(long)candidate.getWidth()*candidate.getHeight()))
                    .orElse(null);
                if(size==null){
                    finish(r,"RAW-only session rejected and no small YUV stream is available");
                    return;
                }
                output.setText("Retrying RAW setup with an auxiliary camera stream…");
                r.auxiliaryReader=ImageReader.newInstance(size.getWidth(),size.getHeight(),ImageFormat.YUV_420_888,2);
                r.auxiliaryReader.setOnImageAvailableListener(reader->{
                    if(run!=r)return;
                    try(Image ignored=reader.acquireLatestImage()){
                        // Drain the auxiliary stream without reading or retaining any pixels.
                    }catch(RuntimeException e){finish(r,"Auxiliary camera stream failed: "+e.getClass().getSimpleName());}
                },handler);
            }
            List<android.view.Surface> surfaces=auxiliary
                ?Arrays.asList(r.reader.getSurface(),r.auxiliaryReader.getSurface())
                :Collections.singletonList(r.reader.getSurface());
            r.device.createCaptureSession(surfaces,new CameraCaptureSession.StateCallback(){
                @Override public void onConfigured(CameraCaptureSession s){
                    if(run!=r){s.close();return;}
                    r.session=s;
                    requestFrame(r);
                }
                @Override public void onConfigureFailed(CameraCaptureSession s){
                    s.close();
                    if(auxiliary)finish(r,"Camera rejected both RAW stream configurations");
                    else configure(r,true);
                }
            },handler);
        }catch(IllegalArgumentException e){
            if(auxiliary)finish(r,"Camera rejected both RAW stream configurations");
            else configure(r,true);
        }catch(Exception e){finish(r,"Session failed: "+e.getClass().getSimpleName());}
    }
    private void requestFrame(Run r){
        if(run!=r||!visible)return;
        if(rawWorker.busy()){handler.postDelayed(()->requestFrame(r),10);return;}
        final int seq=++r.sequence;r.frameStale=false;r.frameRequestedElapsedMs=SystemClock.elapsedRealtime();
        r.staleWatchdog=()->{if(run==r&&r.sequence==seq&&r.completedSequence<seq&&r.continuous){r.frameStale=true;r.engine.reset();invalidateEstimate(r);liveReading.setText("Live signal stale; waiting for next frame…");}};
        r.frameWatchdog=()->{if(run==r&&r.sequence==seq&&r.completedSequence<seq)finish(r,"Frame "+seq+" timed out");};
        handler.postDelayed(r.staleWatchdog,2000);handler.postDelayed(r.frameWatchdog,12000);
                try{CaptureRequest.Builder b=r.device.createCaptureRequest(CameraDevice.TEMPLATE_STILL_CAPTURE);b.addTarget(r.reader.getSurface());
                    if(r.auxiliaryReader!=null)b.addTarget(r.auxiliaryReader.getSurface());
                    b.set(CaptureRequest.CONTROL_MODE,CameraMetadata.CONTROL_MODE_OFF);
                    b.set(CaptureRequest.CONTROL_AE_MODE,CameraMetadata.CONTROL_AE_MODE_OFF);
                    b.set(CaptureRequest.FLASH_MODE,CameraMetadata.FLASH_MODE_OFF);
                    b.set(CaptureRequest.SENSOR_EXPOSURE_TIME,r.exposure);b.set(CaptureRequest.SENSOR_SENSITIVITY,r.sensitivity);
                    r.session.capture(b.build(),new CameraCaptureSession.CaptureCallback(){
                        @Override public void onCaptureCompleted(CameraCaptureSession session,CaptureRequest q,TotalCaptureResult result){if(run==r&&r.sequence==seq){if(r.processing||r.result!=null){finish(r,"Duplicate RAW metadata");return;}r.result=result;complete(r);}}
                        @Override public void onCaptureFailed(CameraCaptureSession session,CaptureRequest q,CaptureFailure failure){if(run==r&&r.sequence==seq)finish(r,"Capture failed "+failure.getReason());}
                    },handler);
                }catch(Exception e){finish(r,"Request failed: "+e.getClass().getSimpleName());}
    }
    private void clearFrameWatchdogs(Run r){
        if(r.staleWatchdog!=null)handler.removeCallbacks(r.staleWatchdog);
        if(r.frameWatchdog!=null)handler.removeCallbacks(r.frameWatchdog);
        r.staleWatchdog=null;r.frameWatchdog=null;
    }
    private void complete(Run r){
        if(run!=r||r.processing||r.image==null||r.result==null)return;
        try{
            Long ts=r.result.get(CaptureResult.SENSOR_TIMESTAMP),exposure=r.result.get(CaptureResult.SENSOR_EXPOSURE_TIME);
            Integer gain=r.result.get(CaptureResult.SENSOR_SENSITIVITY),white=r.result.get(CaptureResult.SENSOR_DYNAMIC_WHITE_LEVEL);
            if(white==null)white=r.chars.get(CameraCharacteristics.SENSOR_INFO_WHITE_LEVEL);
            if(ts==null||ts!=r.image.getTimestamp()||exposure==null||exposure<=0||gain==null||gain<=0||white==null)throw new IllegalArgumentException("Missing or unmatched frame metadata");
            final Image image=r.image;final int width=image.getWidth(),height=image.getHeight(),seq=r.sequence,level=white;
            final float[] reported=r.result.get(CaptureResult.SENSOR_DYNAMIC_BLACK_LEVEL),black=reported==null?null:reported.clone();
            final long receivedAt=System.currentTimeMillis();
            if(r.spatialTiles>0&&(!r.fullArrayParityAligned||width!=r.size.getWidth()||height!=r.size.getHeight()||gain!=r.sensitivity||Math.abs((double)exposure-r.exposure)>.02*r.exposure))throw new IllegalArgumentException("Spatial settings or full-array layout changed");
            // Transfer sole image ownership to the worker. Reader close is deferred until image release.
            r.image=null;r.result=null;r.processing=true;rawReleasePending=true;
            final DarkPairStats.First previousDark=r.firstDark;
            if(!rawWorker.submit(()->{
                RawStats.Result stats=null;SpatialRawStats.Result spatialResult=null;DarkPairStats.First first=null;DarkPairStats.Result paired=null;String failure=null;
                try{
                    Image.Plane plane=image.getPlanes()[0];
                    if(r.spatialTiles>0)spatialResult=r.darkSpatial?SpatialRawStats.analyzeDark(plane.getBuffer(),width,height,plane.getRowStride(),plane.getPixelStride(),level,black,r.spatialTiles):SpatialRawStats.analyze(plane.getBuffer(),width,height,plane.getRowStride(),plane.getPixelStride(),level,black,r.spatialTiles);
                    else if(r.s8Demo!=null)stats=RawStats.analyzeCentered(plane.getBuffer(),width,height,plane.getRowStride(),plane.getPixelStride(),level);
                    else stats=RawStats.analyze(plane.getBuffer(),width,height,plane.getRowStride(),plane.getPixelStride(),level);
                    if(r.darkPair){
                        if(seq==1)first=DarkPairStats.snapshot(plane.getBuffer(),width,height,plane.getRowStride(),plane.getPixelStride(),level,black,r.spatialTiles,gain,exposure,ts,spatialResult.rawSha256,Runtime.getRuntime().maxMemory());
                        else if(seq==2)paired=DarkPairStats.compare(previousDark,plane.getBuffer(),width,height,plane.getRowStride(),plane.getPixelStride(),level,black,r.spatialTiles,gain,exposure,ts,spatialResult.rawSha256);
                        else throw new IllegalArgumentException("Unexpected dark pair sequence");
                    }
                }catch(RuntimeException e){failure=e.getClass().getSimpleName()+": "+e.getMessage();}
                finally{try{image.close();}catch(RuntimeException e){failure="RAW image release failed: "+e.getMessage();}}
                final RawStats.Result result=stats;final SpatialRawStats.Result spatialData=spatialResult;final String error=failure;final DarkPairStats.First firstData=first;final DarkPairStats.Result pairData=paired;
                handler.post(()->{
                    rawReleasePending=false;r.processing=false;
                    if(r.readerCloseDeferred&&r.reader!=null){r.reader.close();r.reader=null;r.readerCloseDeferred=false;}
                    if(run!=r||r.sequence!=seq)return;
                    if(error!=null||(result==null&&spatialData==null)){finish(r,"RAW analysis failed: "+error);return;}
                    clearFrameWatchdogs(r);
                    if(spatialData!=null){consumeSpatial(r,ts,exposure,gain,level,width,height,black,receivedAt,spatialData,firstData,pairData);return;}
                    if(r.continuous&&(r.frameStale||SystemClock.elapsedRealtime()-r.frameRequestedElapsedMs>=2000)){r.completedSequence=seq;r.engine.reset();invalidateEstimate(r);liveReading.setText("Stale RAW frame discarded; waiting for fresh measurement.");handler.postDelayed(()->requestFrame(r),150);return;}
                    consumeFrame(r,ts,exposure,gain,level,width,height,black,receivedAt,result);
                });
            })){
                rawReleasePending=false;r.processing=false;image.close();finish(r,"RAW analysis worker busy or closed");
            }
        }catch(Exception e){finish(r,"Diagnostic rejected: "+e.getMessage());}
    }
    private void consumeSpatial(Run r,long ts,long exposure,int gain,int white,int width,int height,float[] black,long receivedAt,SpatialRawStats.Result s,DarkPairStats.First first,DarkPairStats.Result pair){
        if(run!=r)return;
        try{
            JSONObject context=new JSONObject().put("manufacturer",Build.MANUFACTURER).put("deviceModel",Build.MODEL).put("firmwareFingerprint",Build.FINGERPRINT).put("cameraId",r.id)
                .put("width",width).put("height",height).put("rowStride",s.rowStride).put("cfa",r.chars.get(CameraCharacteristics.SENSOR_INFO_COLOR_FILTER_ARRANGEMENT)).put("whiteLevel",white).put("actualIso",gain).put("actualExposureNs",exposure).put("tiles",s.tiles);
            JSONArray values=new JSONArray();for(double[] row:s.means)values.put(new JSONArray(row));
            JSONObject j=new JSONObject().put("schema",r.darkSpatial?"thc-light-native-dark-raw@1":"thc-light-native-spatial-raw@1").put("status",r.darkSpatial?"uncalibrated-dark-diagnostic":"uncalibrated-spatial-diagnostic").put("context",context)
                .put("black",new JSONArray(black)).put("counts",new JSONArray(s.counts)).put("means",values).put("rawSha256",s.rawSha256).put("timestampNs",Long.toString(ts))
                .put("capturedAtEpochMs",receivedAt).put("requestedIso",r.sensitivity).put("requestedExposureNs",r.exposure).put("fullArrayParityAligned",true);
            if(r.darkSpatial){
                j.put("lensCoveredOperatorConfirmed",true);
                JSONArray variance=new JSONArray();
                for(double[] row:s.pixelSampleVarianceCounts2){
                    JSONArray valuesRow=new JSONArray();
                    for(double v:row)valuesRow.put(Double.isFinite(v)?(Object)v:JSONObject.NULL);
                    variance.put(valuesRow);
                }
                j.put("pixelSampleVarianceCounts2",variance);
            }
            if(r.darkPair){
                if(r.sequence==1&&first!=null){
                    r.firstDark=first;r.firstDarkEvidence=j;r.completedSequence=1;
                    output.setText("First covered frame captured; keep the lens covered.");
                    handler.post(()->requestFrame(r));return;
                }
                if(r.sequence!=2||pair==null||r.firstDarkEvidence==null)throw new IllegalArgumentException("Incomplete dark pair");
                JSONArray tiles=new JSONArray();
                for(int i=0;i<pair.counts.length;i++){
                    JSONArray row=new JSONArray();
                    for(int k=0;k<4;k++)row.put(new JSONObject().put("samples",pair.counts[i]).put("frameMeanShiftCounts",pair.shift[i][k])
                        .put("temporalPairSdCounts",Double.isFinite(pair.temporalSd[i][k])?(Object)pair.temporalSd[i][k]:JSONObject.NULL));
                    tiles.put(row);
                }
                JSONObject paired=new JSONObject().put("schema","thc-light-native-dark-pair@1").put("status","experimental-paired-temporal-variability-not-certified-read-noise")
                    .put("first",r.firstDarkEvidence).put("second",j).put("tiles",tiles).put("physicalDarknessVerified",false).put("sensorTemperatureVerified",false)
                    .put("readNoiseCounts",JSONObject.NULL).put("calibrationActivated",false);
                report=paired.toString(2);r.completedSequence=2;finish(r,"Paired covered-sensor statistics captured. No calibration applied.");share.setEnabled(true);return;
            }
            report=j.toString(2);r.completedSequence=r.sequence;finish(r,r.darkSpatial?"Covered-sensor RAW evidence captured. Share diagnostic JSON; no calibration applied.":"Spatial RAW evidence captured. Share diagnostic JSON; no calibration applied.");share.setEnabled(true);
        }catch(Exception e){finish(r,"Spatial evidence rejected: "+e.getMessage());}
    }
    private void consumeFrame(Run r,Long ts,long exposure,int gain,int white,int width,int height,float[] dynamicBlack,long receivedAt,RawStats.Result stats){
        if(run!=r)return;
        try{
            r.completedSequence=r.sequence;
            if(r.pair!=null){
                if(gain!=r.sensitivity||Math.abs((double)exposure-r.exposure)>0.02*r.exposure||ts<=r.lastTimestamp||width!=r.size.getWidth()||height!=r.size.getHeight())throw new IllegalArgumentException("Calibration capture settings or layout changed");
                r.lastTimestamp=ts;
                LiveRawEngine.Reading check=r.engine.accept(stats.mean,stats.clippedFraction,dynamicBlack,white,exposure,gain);
                if(check.state!=LiveRawEngine.State.OK)throw new IllegalArgumentException("Invalid calibration signal: "+check.state);
            }
            if(r.temporal){
                if(gain!=r.sensitivity||Math.abs((double)exposure-r.exposure)>0.02*r.exposure||
                   width!=r.size.getWidth()||height!=r.size.getHeight()||
                   !r.temporalGuard.accept(ts,exposure,gain,white,stats.samples))throw new IllegalArgumentException("Temporal capture metadata or timing changed");
                LiveRawEngine.Reading check=r.engine.accept(stats.mean,stats.clippedFraction,dynamicBlack,white,exposure,gain);
                if(check.state!=LiveRawEngine.State.OK)throw new IllegalArgumentException("Invalid temporal signal: "+check.state);
                int i=r.frames.length();float[] black=dynamicBlack;
                r.temporalTimestamps[i]=ts;
                for(int site=0;site<4;site++)r.temporalSignals[i][site]=(stats.mean[site]-black[site])/(exposure/1e9);
            }
            if(r.continuous){if(width!=r.size.getWidth()||height!=r.size.getHeight())throw new IllegalArgumentException("Live layout changed");handleLive(r,ts,exposure,gain,white,stats,dynamicBlack);return;}
            JSONObject j=new JSONObject();j.put("schema","thc-light-raw-diagnostic@1");j.put("deviceModel",Build.MODEL);j.put("manufacturer",Build.MANUFACTURER);j.put("buildId",Build.ID);j.put("firmwareFingerprint",Build.FINGERPRINT);j.put("cameraId",r.id);j.put("timestampNs",ts.toString());j.put("capturedAtEpochMs",receivedAt);
            j.put("width",width);j.put("height",height);j.put("requestedIso",r.sensitivity);j.put("actualIso",gain);j.put("requestedExposureNs",r.exposure);j.put("actualExposureNs",exposure);j.put("whiteLevel",white);
            j.put("cfa",r.chars.get(CameraCharacteristics.SENSOR_INFO_COLOR_FILTER_ARRANGEMENT));j.put("parityMean",new JSONArray(stats.mean));j.put("parityClippedFraction",new JSONArray(stats.clippedFraction));j.put("paritySampleCount",new JSONArray(stats.samples));
            if(dynamicBlack!=null)j.put("dynamicBlackLevelReported",new JSONArray(dynamicBlack));
            BlackLevelPattern black=r.chars.get(CameraCharacteristics.SENSOR_BLACK_LEVEL_PATTERN);if(black!=null){JSONArray a=new JSONArray();for(int y=0;y<2;y++)for(int x=0;x<2;x++)a.put(black.getOffsetForIndex(x,y));j.put("staticBlackLevelParity",a);}
            j.put("status","uncalibrated");j.put("basis","relative-raw-parity-counts");
            j.put("sequence",r.sequence);
            j.put("fullArrayParityAligned",r.fullArrayParityAligned&&width==r.size.getWidth()&&height==r.size.getHeight());
            r.frames.put(j);
            
            if(r.frames.length()<r.target){
                output.setText("Captured "+r.frames.length()+" of "+r.target+" diagnostic frames (not a calibrated measurement).");
                handler.postDelayed(()->requestFrame(r),r.temporal?0:150);
                return;
            }
            JSONObject series=new JSONObject();
            series.put("schema","thc-light-raw-series@1");series.put("status","uncalibrated");
            series.put("frames",r.frames);series.put("frameCount",r.frames.length());
            if(r.pair!=null){draft.append(r.pair,series);}
            if(r.temporal){
                TemporalLightSummary result=TemporalLightSummary.analyze(r.temporalTimestamps,r.temporalSignals,exposure);
                if(result==null)throw new IllegalArgumentException("Temporal analysis rejected");
                JSONObject summary=new JSONObject().put("status","sampled-temporal-diagnostic-not-flicker-certification")
                    .put("frameCount",result.frames).put("durationSeconds",result.durationSeconds).put("medianSampleRateHz",result.sampleRateHz)
                    .put("maxIntervalDeviationPercent",result.intervalDeviationPercent).put("combinedCvPercent",result.combinedCvPercent)
                    .put("observedModulationPercentPerSite",new JSONArray(result.modulationPercent)).put("frequencyReason",result.frequencyReason)
                    .put("sampledFrequencyHz",result.sampledHz==null?JSONObject.NULL:result.sampledHz)
                    .put("fitR2",result.fitR2==null?JSONObject.NULL:result.fitR2)
                    .put("sourceFrequencyVerified",false).put("aliasingCannotBeExcluded",true);
                series.put("temporalSummary",summary);
                double max=Arrays.stream(result.modulationPercent).max().orElse(0);
                temporalReading.setText(String.format(Locale.US,"Observed modulation (max site): %.1f%%\\nVariation: %.1f%% CV • %.1f samples/s\\n%s\\nSampled only; aliasing possible. Not a flicker safety test.",max,result.combinedCvPercent,result.sampleRateHz,
                    result.sampledHz==null?"Frequency unresolved: "+result.frequencyReason:String.format(Locale.US,"Sampled periodicity: %.2f Hz (not source frequency)",result.sampledHz)));
            }
            report=series.toString(2);finish(r,r.pair==null?"Diagnostic capture complete. Share JSON under Advanced capture settings.":"Reference pair saved locally. Laboratory screening still required.");share.setEnabled(true);
        }catch(Exception e){finish(r,"Diagnostic rejected: "+e.getMessage());}
    }
    private void handleLive(Run r,long ts,long exposure,int gain,int white,RawStats.Result stats,float[] black){
        if(ts<=r.lastTimestamp){finish(r,"Non-increasing RAW timestamp");return;}
        r.lastTimestamp=ts;
        if(gridRun==r&&grid!=null&&grid.armed()>=0&&r.sequence<=r.gridSkipSequence){r.engine.reset();invalidateEstimate(r);handler.postDelayed(()->requestFrame(r),150);return;}
        if(gain!=r.sensitivity||Math.abs((double)exposure-r.exposure)>0.02*r.exposure){
            r.engine.reset();invalidateEstimate(r);liveReading.setText("Actual exposure/ISO differs; no valid signal.");
        }else{
            LiveRawEngine.Reading reading=r.engine.accept(stats.mean,stats.clippedFraction,black,white,exposure,gain);
            if(reading.state==LiveRawEngine.State.OK){
                StringBuilder value=new StringBuilder(r.s8Demo==null?"Relative counts/s • fixed ISO ":"Center-weighted relative counts/s • fixed ISO ").append(gain).append("\n");
                for(int i=0;i<4;i++)value.append(String.format(Locale.US,"Site %d: %.0f%s",i,reading.mean[i],i==3?"":"\n"));
                value.append(String.format(Locale.US,"\n%d frames • %s",reading.count,reading.count<(r.profile==null?5:10)?"collecting":reading.stable?"stable (provisional)":"variable"));
                if(r.s8Demo!=null){
                    value.append("\nSYNTHETIC_FIXTURE • demo only; not measured phone sensitivity");
                    S8SpectralDemo.Estimate demo=white==1023?r.s8Demo.fromRggb(reading):null;
                    if(demo==null)value.append("\nRelative photon index unavailable: waiting for stable matching RAW");
                    else if(!demo.acceptable())value.append(String.format(Locale.US,"\nRelative photon index withheld: RGB model residual %.1f%%",100*demo.relativeResidual));
                    else value.append(String.format(Locale.US,"\nDemo relative photon index: %.3g (a.u.)\nRGB model residual: %.2f%% (not accuracy)",demo.relativePhotonIndex,100*demo.relativeResidual));
                    value.append("\nAbsolute PPFD: unavailable • physical calibration required");
                }else if(r.s8DemoUnavailable!=null)value.append("\nS8 demo unavailable: ").append(r.s8DemoUnavailable);
                if(r.profile!=null){
                    Integer cfa=r.chars.get(CameraCharacteristics.SENSOR_INFO_COLOR_FILTER_ARRANGEMENT);
                    boolean matched=cfa!=null&&r.profile.matches(Build.MANUFACTURER,Build.MODEL,Build.FINGERPRINT,r.id,gain,exposure,white,r.size.getWidth(),r.size.getHeight(),cfa,stats.samples);
                    Double estimate=matched?r.profile.estimate(reading):null;
                    if(!matched)r.engine.reset();
                    if(estimate!=null&&r.lightSession.accept(ts,estimate)){latestEstimate=estimate;hold.setEnabled(true);updateSession(r);if(r.daily!=null)acceptDaily(r,ts,estimate);if(gridRun==r&&grid!=null&&grid.record(ts,estimate,reading.stable,reading.count)){saveGrid();renderGrid();}}else invalidateEstimate(r);
                    value.append("\n").append(estimate==null?"Experimental estimate unavailable: "+(!matched?"profile mismatch":!reading.stable?"waiting for 10 stable frames":!"lux".equals(r.profile.basis)?"physical photon calibration not authorized":"outside fitted range"):String.format(Locale.US,"Experimental %s: %.1f %s\nNot certified • holdout MAPE %.1f%% (not uncertainty)",r.profile.basis.toUpperCase(Locale.ROOT),estimate,r.profile.unit(),r.profile.fit.mape));
                }
                liveReading.setText(value.toString());
            }else{
                invalidateEstimate(r);
                long next=r.adaptive?LiveRawEngine.nextExposure(r.exposure,r.minExposure,r.maxExposure,reading.state):r.exposure;
                liveReading.setText("Relative signal unavailable: "+reading.state+(next!=r.exposure?" • adjusting exposure":""));
                if(next!=r.exposure){r.exposure=next;r.engine.reset();}
            }
        }
        output.setText("Live RAW diagnostics • frame "+r.sequence+(r.profile==null?" • no calibrated light units":" • experimental profile, not certified"));
        if(gridRun==r&&grid!=null&&grid.count()==0&&grid.armed()<0&&r.sequence==1)renderGrid();
        handler.postDelayed(()->requestFrame(r),150);
    }
    private void pickCalibrationCorpus(){
        if(run!=null||importingCorpus||activityDestroyed)return;
        Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT);i.setType("*/*");i.addCategory(Intent.CATEGORY_OPENABLE);
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);i.putExtra(Intent.EXTRA_MIME_TYPES,new String[]{"application/json","text/plain","application/octet-stream"});
        try{startActivityForResult(i,IMPORT_CORPUS);}catch(RuntimeException e){calibrationStatus.setText("Document picker unavailable.");}
    }
    @Override protected void onActivityResult(int request,int result,Intent data){
        super.onActivityResult(request,result,data);
        if(request!=IMPORT_CORPUS||result!=RESULT_OK||data==null||data.getData()==null||activityDestroyed||run!=null||importingCorpus)return;
        android.net.Uri uri=data.getData();if(!"content".equals(uri.getScheme())){calibrationStatus.setText("Unsupported document URI.");return;}
        importingCorpus=true;updateCalibrationControls();calibrationStatus.setText("Replaying complete original calibration evidence…");
        importWorker.execute(()->{
            CalibrationCorpusImport.Reviewed reviewed=null;String error=null;
            try(java.io.InputStream in=getContentResolver().openInputStream(uri)){reviewed=CalibrationCorpusImport.read(in);}
            catch(Exception ex){error=ex.getMessage()==null?ex.getClass().getSimpleName():ex.getMessage();}
            final CalibrationCorpusImport.Reviewed candidate=reviewed;final String reason=error;
            handler.post(()->{
                if(activityDestroyed||isFinishing())return;
                if(candidate==null||run!=null||!visible||!matchingProfile(candidate.profile)){
                    importingCorpus=false;updateCalibrationControls();calibrationStatus.setText(candidate==null?"Import rejected: "+reason:"Import rejected: profile does not match current camera and firmware metadata.");return;
                }
                NativeReferenceProfile p=candidate.profile;
                CheckBox confirm=new CheckBox(this);confirm.setText("I confirm this is evidence from this same physical phone, camera, diffuser, source and reference setup. I have exported any previous draft I need.");
                AlertDialog dialog=new AlertDialog.Builder(this).setTitle("Review imported experimental profile")
                    .setMessage(p.setup+"\n"+candidate.count+" original capture series · holdout MAPE "+String.format(Locale.US,"%.2f%%",p.fit.mape)+" · P95 "+String.format(Locale.US,"%.2f%%",p.fit.p95)+"\nSHA-256 "+candidate.sha256+"\nReplace current draft with read-only evidence? Matching metadata and replay do not establish authentic calibration.")
                    .setView(confirm).setNegativeButton("Cancel",null).setPositiveButton("Replace draft",null).create();
                dialog.setOnDismissListener(x->{importingCorpus=false;updateCalibrationControls();});
                dialog.setOnShowListener(x->dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v->{
                    if(!confirm.isChecked()){confirm.setError("Confirm the physical setup and previous draft export.");return;}
                    if(!visible||run!=null||!matchingProfile(p)){dialog.dismiss();return;}
                    try{draft.restoreReviewed(candidate);dialog.dismiss();}
                    catch(Exception e){confirm.setError("Save failed: "+e.getMessage());}
                }));
                dialog.show();
            });
        });
    }
    private void updateCalibrationControls(){
        if(draft==null||calibrationSetup==null||calibrationExport==null)return;
        boolean idle=run==null;
        screenedProfile=null;if(idle&&draft.hasDraft())try{screenedProfile=draft.experimentalProfile();}catch(Exception ignored){}
        calibrationSetup.setEnabled(idle&&!importingCorpus);calibrationCapture.setEnabled(idle&&!importingCorpus&&draft.canCapture());
        if(calibrationImport!=null)calibrationImport.setEnabled(idle&&!importingCorpus);
        calibrationHoldout.setEnabled(idle&&!importingCorpus&&draft.canBeginHoldout());calibrationExport.setEnabled(idle&&draft.hasDraft());
        calibrationStatus.setText(draft.description()+((draft.hasDraft()&&!"lux".equals(draft.basis()))?"\nAbsolute photon authorization unavailable; export evidence for review.":""));refreshSourceControls();
    }
    private void startExperimental(){
        if(run!=null||importingCorpus)return;
        if(checkSelfPermission(Manifest.permission.CAMERA)!=PackageManager.PERMISSION_GRANTED){requestPermissions(new String[]{Manifest.permission.CAMERA},43);output.setText("Grant camera access, then confirm the experimental setup again.");return;}
        try{
            NativeReferenceProfile p=draft.experimentalProfile();
            if(!"lux".equals(p.basis))throw new IllegalArgumentException("Camera photon evidence is not authorization for absolute PPFD.");
            if(!matchingProfile(p))throw new IllegalArgumentException("Reference profile does not match current phone, firmware or supported camera metadata.");
            new AlertDialog.Builder(this).setTitle("Experimental estimate — not certified")
                .setMessage(p.setup+"\nConfirm the same physical phone, camera, diffuser, spectrum, orientation and fixed settings. Use the reference meter for consequential decisions. Older drafts without full firmware metadata must be recollected.")
                .setNegativeButton("Cancel",null).setPositiveButton("Confirm same setup",(dialog,which)->{
                    int selected=Arrays.asList(ids).indexOf(p.camera);
                    if(selected<0){output.setText("Reference camera unavailable.");return;}
                    choice.setSelection(selected);
                    pendingPair=null;pendingProfile=p;requestedTemporal=false;requestedLive=true;requestedBurst=false;
                    iso.setText(String.valueOf(p.requestedIso));micros.setText(String.valueOf(p.requestedExposure/1000));
                    begin();
                }).show();
        }catch(Exception ex){output.setText("Experimental profile unavailable: "+ex.getMessage());}
    }
    private void setupCalibration(){
        if(run!=null)return;
        ScrollView scroll=new ScrollView(this);LinearLayout fields=new LinearLayout(this);fields.setOrientation(LinearLayout.VERTICAL);fields.setPadding(24,12,24,12);scroll.addView(fields);
        String[] prompts={"Physical phone label (not serial number)","Diffuser ID","Spectrum / lamp ID","Reference instrument","Reference calibration record ID"};
        EditText[] values=new EditText[prompts.length];
        for(int i=0;i<prompts.length;i++){text(fields,prompts[i],14);values[i]=new EditText(this);values[i].setSingleLine(true);fields.addView(values[i]);}
        Spinner basis=new Spinner(this);basis.setAdapter(new ArrayAdapter<>(this,android.R.layout.simple_spinner_dropdown_item,new String[]{"ppfd","eppfd","lux"}));fields.addView(basis);
        AlertDialog dialog=new AlertDialog.Builder(this).setTitle("New calibration corpus").setMessage("This replaces the local draft. Export the previous corpus first. Use non-identifying labels.").setView(scroll).setNegativeButton("Cancel",null).setPositiveButton("Replace draft",null).create();
        dialog.setOnShowListener(v->dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(w->{
            try{draft.create(values[0].getText().toString(),values[1].getText().toString(),values[2].getText().toString(),values[3].getText().toString(),values[4].getText().toString(),basis.getSelectedItem().toString());dialog.dismiss();updateCalibrationControls();}
            catch(Exception e){values[0].setError(e.getMessage());}
        }));dialog.show();
    }
    private void captureReference(){
        if(run!=null||!draft.canCapture())return;
        if(checkSelfPermission(Manifest.permission.CAMERA)!=PackageManager.PERMISSION_GRANTED){requestPermissions(new String[]{Manifest.permission.CAMERA},43);calibrationStatus.setText("Grant camera access, then start a new reference pair.");return;}
        LinearLayout fields=new LinearLayout(this);fields.setOrientation(LinearLayout.VERTICAL);fields.setPadding(24,12,24,12);
        text(fields,"Reference reading ("+draft.basis()+")",16);EditText ref=new EditText(this);ref.setInputType(8194);fields.addView(ref);
        CheckBox confirmation=new CheckBox(this);confirmation.setText("Same phone, camera, fixed settings, diffuser, stable spectrum and reference setup confirmed. Reference reading recorded now.");fields.addView(confirmation);
        AlertDialog dialog=new AlertDialog.Builder(this).setTitle("Capture "+draft.phase()+" reference pair").setView(fields).setNegativeButton("Cancel",null).setPositiveButton("Capture",null).create();
        dialog.setOnShowListener(v->dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(w->{
            try{if(choice.getSelectedItemPosition()<0)throw new IllegalArgumentException("No camera selected");
                pendingPair=draft.prepare(Double.parseDouble(ref.getText().toString()),confirmation.isChecked());
                requestedTemporal=false;requestedLive=false;requestedBurst=true;dialog.dismiss();begin();}
            catch(Exception e){ref.setError(e.getMessage());}
        }));dialog.show();
    }
    private void chooseGrid(){
        if(run==null||run.profile==null||!run.continuous||run.daily!=null||!"lux".equals(run.profile.basis))return;
        Run owner=run;
        new AlertDialog.Builder(this).setTitle(grid==null?"Choose measured grid":"Start another grid? The saved snapshot remains in history.")
            .setItems(new String[]{"3 × 3 (9 points)","5 × 5 (25 points)"},(d,w)->{
                if(run!=owner)return;
                grid=new CanopyGrid(w==0?3:5,owner.profile.basis);gridRun=owner;gridId=UUID.randomUUID().toString();gridSaveStatus="";renderGrid();
            }).setNegativeButton("Cancel",null).show();
    }
    private void renderGrid(){
        if(gridRows==null)return;
        boolean active=run!=null&&run.continuous&&run.profile!=null&&run.daily==null&&"lux".equals(run.profile.basis);
        newGrid.setEnabled(active);cancelCell.setEnabled(active&&gridRun==run&&grid!=null&&grid.armed()>=0);
        exportGrid.setEnabled(grid!=null&&grid.count()>0);viewGrid3d.setEnabled(grid!=null&&grid.count()>0);
        gridRows.removeAllViews();
        if(grid==null){gridStatus.setText("Start a reference-calibrated estimate to begin mapping.");return;}
        boolean canCapture=active&&gridRun==run;
        int n=grid.size();
        String unit=gridRun.profile.unit();
        for(int y=0;y<n;y++){
            LinearLayout row=new LinearLayout(this);row.setOrientation(LinearLayout.HORIZONTAL);gridRows.addView(row);
            for(int x=0;x<n;x++){
                final int i=y*n+x;double v=grid.value(i);
                Button cell=new Button(this);cell.setMinWidth(0);cell.setMinimumWidth(0);cell.setPadding(0,8,0,8);cell.setTextSize(13);
                cell.setText(grid.armed()==i?"…":Double.isFinite(v)?String.format(Locale.US,"%.0f",v):"—");
                cell.setContentDescription("Row "+(y+1)+", column "+(x+1)+", "+(Double.isFinite(v)?String.format(Locale.US,"%.1f %s",v,unit):"unmeasured"));
                if(Double.isFinite(v)&&grid.max()>0){float ratio=(float)Math.max(0,Math.min(1,v/grid.max()));cell.setBackgroundTintList(android.content.res.ColorStateList.valueOf(android.graphics.Color.rgb((int)(210-110*ratio),(int)(225-25*ratio),205)));cell.setTextColor(android.graphics.Color.BLACK);}
                cell.setEnabled(canCapture&&grid.armed()<0&&run.lastTimestamp>=0);row.addView(cell,new LinearLayout.LayoutParams(0,-2,1));
                cell.setOnClickListener(view->{Run r=run;if(r==null||r!=gridRun||!grid.arm(i,r.lastTimestamp))return;
                    // Ignore an in-flight capture and collect a full new window after the point was selected.
                    r.gridSkipSequence=r.sequence;r.engine.reset();invalidateEstimate(r);liveReading.setText("Collecting fresh point window…");renderGrid();
                });
            }
        }
        String message=grid.count()+"/"+(n*n)+" measured • "+unit+" • experimental";
        if(grid.count()>0)message+=String.format(Locale.US,"\nMeasured cells: min %.1f · max %.1f · mean %.1f",grid.min(),grid.max(),grid.mean());
        if(Double.isFinite(grid.uniformity()))message+=String.format(Locale.US,"\nComplete-grid min/mean uniformity %.1f%%",grid.uniformity()*100);
        if(grid.armed()>=0)message+="\nCollecting selected point — keep phone stationary.";
        if(!canCapture)message+="\nSession ended; saved maps are read-only.";
        if(!gridSaveStatus.isEmpty())message+="\n"+gridSaveStatus;
        gridStatus.setText(message);
    }
    private JSONObject gridSnapshot() throws Exception {
            JSONArray cells=new JSONArray();
            for(int i=0;i<grid.size()*grid.size();i++){double v=grid.value(i);
                cells.put(new JSONObject().put("row",i/grid.size()).put("column",i%grid.size()).put("value",Double.isFinite(v)?v:JSONObject.NULL).put("sensorTimestampNs",grid.timestamp(i)>=0?String.valueOf(grid.timestamp(i)):JSONObject.NULL));}
            JSONObject j=new JSONObject().put("schema","thc-light-measured-grid@1").put("status","experimental-not-certified").put("basis",grid.basis()).put("unit",gridRun.profile.unit()).put("setup",gridRun.profile.setup).put("firmwareFingerprint",Build.FINGERPRINT).put("cameraId",gridRun.id).put("actualIso",gridRun.profile.iso).put("actualExposureNs",gridRun.profile.exposure).put("holdoutMapePercent",gridRun.profile.fit.mape).put("sessionStartedEpochMs",gridRun.startedEpochMs).put("rows",grid.size()).put("columns",grid.size()).put("measuredCount",grid.count()).put("uniformityMinOverMean",Double.isFinite(grid.uniformity())?grid.uniformity():JSONObject.NULL).put("cells",cells);
            return j.put("gridId",gridId).put("savedAtEpochMs",System.currentTimeMillis());
    }
    private void saveGrid(){
        try{gridHistory.saveSnapshot(gridId,gridSnapshot());gridSaveStatus="Saved on this device.";}
        catch(Exception e){gridSaveStatus="Local save failed; share JSON to retain this map.";}
    }
    private void shareGrid(){
        if(grid==null||grid.count()==0)return;
        try{shareGridJson(gridSnapshot());}
        catch(Exception e){gridStatus.setText("Grid export failed: "+e.getMessage());}
    }
    private void shareGridJson(JSONObject j) throws Exception {
        Intent i=new Intent(Intent.ACTION_SEND);i.setType("text/plain");i.putExtra(Intent.EXTRA_TEXT,j.toString(2));startActivity(Intent.createChooser(i,"Export measured grid"));
    }
    private CanopyGrid readGridSnapshot(JSONObject j) throws Exception {
        if(!"thc-light-measured-grid@1".equals(j.getString("schema"))||!"experimental-not-certified".equals(j.getString("status")))throw new IllegalArgumentException("Unsupported map");
        int n=j.getInt("rows");if((n!=3&&n!=5)||j.getInt("columns")!=n)throw new IllegalArgumentException("Invalid map dimensions");
        JSONArray cells=j.getJSONArray("cells");if(cells.length()!=n*n)throw new IllegalArgumentException("Incomplete map record");
        double[] values=new double[n*n];long[] times=new long[n*n];boolean[] seen=new boolean[n*n];
        for(int i=0;i<cells.length();i++){
            JSONObject c=cells.getJSONObject(i);int row=c.getInt("row"),col=c.getInt("column");
            if(row<0||col<0||row>=n||col>=n||seen[row*n+col])throw new IllegalArgumentException("Invalid cell");
            int k=row*n+col;seen[k]=true;
            if(c.isNull("value")!=c.isNull("sensorTimestampNs"))throw new IllegalArgumentException("Invalid cell provenance");
            values[k]=c.isNull("value")?Double.NaN:c.getDouble("value");
            times[k]=c.isNull("sensorTimestampNs")?-1:Long.parseLong(c.getString("sensorTimestampNs"));
        }
        CanopyGrid result=CanopyGrid.restore(n,j.getString("basis"),values,times);
        if(result.count()==0||result.count()!=j.getInt("measuredCount"))throw new IllegalArgumentException("Invalid measured count");
        return result;
    }
    private void showGrid3d(CanopyGrid source){
        // Copy the current measured values; rotation must not depend on a mutable live grid.
        int n=source.size();double[] values=new double[n*n];long[] times=new long[n*n];
        for(int i=0;i<values.length;i++){values[i]=source.value(i);times[i]=source.timestamp(i);}
        CanopyGrid snapshot=CanopyGrid.restore(n,source.basis(),values,times);
        String unit="lux".equals(snapshot.basis())?"lx":"µmol/m²/s";
        LinearLayout panel=new LinearLayout(this);panel.setOrientation(LinearLayout.VERTICAL);panel.setPadding(16,12,16,12);
        text(panel,"Measured points only • "+snapshot.basis().toUpperCase(Locale.ROOT)+" • experimental",16);
        text(panel,String.format(Locale.US,"Column intensity scale: 0–%.1f %s. Grey cells are unmeasured. Not physical canopy height.",snapshot.max(),unit),14);
        CanopyColumnView chart=new CanopyColumnView(this,snapshot);
        panel.addView(chart,new LinearLayout.LayoutParams(-1,(int)(280*getResources().getDisplayMetrics().density)));
        TextView angle=text(panel,"Viewing angle 45°",14);SeekBar rotation=new SeekBar(this);rotation.setMax(359);rotation.setProgress(45);rotation.setContentDescription("Rotate measured intensity chart");panel.addView(rotation);
        rotation.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener(){
            public void onProgressChanged(SeekBar s,int progress,boolean user){chart.rotate(progress);angle.setText("Viewing angle "+progress+"°");}
            public void onStartTrackingTouch(SeekBar s){}
            public void onStopTrackingTouch(SeekBar s){}
        });
        ScrollView scroll=new ScrollView(this);scroll.addView(panel);
        new AlertDialog.Builder(this).setTitle("Measured 3D intensity chart").setView(scroll).setPositiveButton("Close",null).show();
    }
    private void showSavedGrids(){
        File[] files=gridHistory.list();if(files.length==0){new AlertDialog.Builder(this).setMessage("No saved canopy maps. Measured points are saved automatically.").setPositiveButton("OK",null).show();return;}
        String[] labels=new String[files.length];
        for(int i=0;i<files.length;i++){try{JSONObject j=gridHistory.read(files[i]);CanopyGrid m=readGridSnapshot(j);labels[i]=m.size()+" × "+m.size()+" · "+m.count()+" measured · "+m.basis().toUpperCase(Locale.ROOT)+" · "+new java.util.Date(j.getLong("savedAtEpochMs"));}catch(Exception e){labels[i]="Unreadable map";}}
        new AlertDialog.Builder(this).setTitle("Saved canopy maps").setItems(labels,(dialog,which)->{
            try{JSONObject j=gridHistory.read(files[which]);CanopyGrid m=readGridSnapshot(j);
                String unit="lux".equals(m.basis())?"lx":"µmol/m²/s";
                LinearLayout panel=new LinearLayout(this);panel.setOrientation(LinearLayout.VERTICAL);panel.setPadding(16,12,16,12);
                text(panel,m.basis().toUpperCase(Locale.ROOT)+" · "+unit+" · experimental, not certified",14);
                text(panel,j.getString("setup"),14);
                for(int y=0;y<m.size();y++){LinearLayout row=new LinearLayout(this);panel.addView(row);
                    for(int x=0;x<m.size();x++){double v=m.value(y*m.size()+x);TextView cell=new TextView(this);
                        cell.setText(Double.isFinite(v)?String.format(Locale.US,"%.0f",v):"—");cell.setGravity(android.view.Gravity.CENTER);cell.setPadding(4,16,4,16);
                        if(Double.isFinite(v)&&m.max()>0){float q=(float)Math.max(0,Math.min(1,v/m.max()));cell.setBackgroundColor(android.graphics.Color.rgb((int)(210-110*q),(int)(225-25*q),205));cell.setTextColor(android.graphics.Color.BLACK);}
                        cell.setContentDescription("Row "+(y+1)+", column "+(x+1)+", "+(Double.isFinite(v)?String.format(Locale.US,"%.1f %s",v,unit):"unmeasured"));
                        row.addView(cell,new LinearLayout.LayoutParams(0,-2,1));}}
                text(panel,String.format(Locale.US,"%d measured · min %.1f · max %.1f · mean %.1f",m.count(),m.min(),m.max(),m.mean()),14);
                if(Double.isFinite(m.uniformity()))text(panel,String.format(Locale.US,"Complete-grid uniformity %.1f%%",m.uniformity()*100),14);
                Button chart=new Button(this);chart.setText("View measured 3D chart");panel.addView(chart);chart.setOnClickListener(v->showGrid3d(m));
                ScrollView scroll=new ScrollView(this);scroll.addView(panel);
                new AlertDialog.Builder(this).setTitle("Saved map (read-only)").setView(scroll).setNegativeButton("Close",null)
                    .setPositiveButton("Share JSON",(d,w)->{try{shareGridJson(j);}catch(Exception e){gridStatus.setText("Export failed");}}).show();
            }catch(Exception e){gridStatus.setText("Saved map unavailable: "+e.getMessage());}
        }).setNegativeButton("Close",null).show();
    }
    private void chooseComparison(){
        if(run!=null){gridStatus.setText("Stop the current measurement before comparing surveys.");return;}
        ArrayList<JSONObject> records=new ArrayList<>();ArrayList<String> names=new ArrayList<>();
        for(File file:gridHistory.list())try{
            JSONObject j=gridHistory.read(file);CanopyGrid g=readGridSnapshot(j);
            records.add(j);names.add(g.size()+" × "+g.size()+" · "+g.basis().toUpperCase(Locale.ROOT)+" · "+g.count()+" points · "+new Date(j.getLong("savedAtEpochMs")));
        }catch(Exception ignored){}
        if(records.size()<2){new AlertDialog.Builder(this).setMessage("Save at least two readable surveys from separate measurement sessions.").setPositiveButton("OK",null).show();return;}
        String[] labels=names.toArray(new String[0]);
        new AlertDialog.Builder(this).setTitle("Select BEFORE survey").setItems(labels,(d,i)->
            new AlertDialog.Builder(this).setTitle("Select AFTER survey").setItems(labels,(e,k)->confirmComparison(records.get(i),records.get(k))).setNegativeButton("Cancel",null).show()
        ).setNegativeButton("Cancel",null).show();
    }
    private static boolean compatibleSurveys(JSONObject a,JSONObject b) throws Exception {
        if(a.getString("gridId").equals(b.getString("gridId"))||a.getLong("sessionStartedEpochMs")<=0||b.getLong("sessionStartedEpochMs")<=a.getLong("savedAtEpochMs"))return false;
        for(JSONObject j:new JSONObject[]{a,b}){
            if(j.getLong("savedAtEpochMs")<j.getLong("sessionStartedEpochMs")||j.getInt("actualIso")<=0||j.getLong("actualExposureNs")<=0)return false;
            double e=j.getDouble("holdoutMapePercent");if(!Double.isFinite(e)||e<0||e>10)return false;
            String basis=j.getString("basis");if(!("lux".equals(basis)?"lx":"µmol/m²/s").equals(j.getString("unit")))return false;
        }
        for(String key:new String[]{"basis","unit","setup","firmwareFingerprint","cameraId"}){
            String x=a.getString(key);if(x.trim().isEmpty()||!x.equals(b.getString(key)))return false;
        }
        for(String key:new String[]{"rows","columns","actualIso","actualExposureNs"})if(a.getLong(key)!=b.getLong(key))return false;
        return true;
    }
    private void confirmComparison(JSONObject a,JSONObject b){
        try{
            if(!compatibleSurveys(a,b))throw new IllegalArgumentException("Incompatible setup or survey order. Use separate sessions, matching units and fixed camera settings.");
            SurveyComparison result=SurveyComparison.compare(readGridSnapshot(a),readGridSnapshot(b));
            if(result==null)throw new IllegalArgumentException("No common measured cells.");
            LinearLayout panel=new LinearLayout(this);panel.setOrientation(LinearLayout.VERTICAL);panel.setPadding(24,12,24,12);
            text(panel,"The saved labels cannot prove physical alignment. Confirm all three conditions using your measurement records.",14);
            CheckBox same=new CheckBox(this);same.setText("Same physical phone and calibration evidence");panel.addView(same);
            CheckBox positions=new CheckBox(this);positions.setText("Identical grid coordinates and measurement plane");panel.addView(positions);
            CheckBox optics=new CheckBox(this);optics.setText("Same diffuser, light spectrum and phone orientation");panel.addView(optics);
            EditText change=new EditText(this);change.setHint("Describe fixture adjustment");panel.addView(change);
            AlertDialog dialog=new AlertDialog.Builder(this).setTitle("Confirm comparable measurements").setView(panel).setNegativeButton("Cancel",null).setPositiveButton("Compare",null).create();
            dialog.setOnShowListener(v->dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(w->{
                String description=change.getText().toString().trim();
                if(!same.isChecked()||!positions.isChecked()||!optics.isChecked()||description.isEmpty()||description.length()>1000){change.setError("Confirm setup and enter a brief description (1–1000 characters).");return;}
                dialog.dismiss();try{showComparison(a,b,result,description);}catch(Exception ex){gridStatus.setText("Comparison unavailable: "+ex.getMessage());}
            }));dialog.show();
        }catch(Exception ex){new AlertDialog.Builder(this).setTitle("Cannot compare").setMessage(ex.getMessage()).setPositiveButton("OK",null).show();}
    }
    private void showComparison(JSONObject a,JSONObject b,SurveyComparison r,String description) throws Exception {
        String unit=a.getString("unit");int n=a.getInt("rows");
        LinearLayout panel=new LinearLayout(this);panel.setOrientation(LinearLayout.VERTICAL);panel.setPadding(16,12,16,12);
        text(panel,description,17);text(panel,"Experimental paired measurements — "+r.paired+" of "+r.total+" positions",14);
        text(panel,String.format(Locale.US,"Before %.1f → after %.1f %s\nMean change %+.1f %s%s",r.beforeMean,r.afterMean,unit,r.difference,unit,r.percentChange==null?"":String.format(Locale.US," (%+.1f%%)",r.percentChange)),20);
        if(r.uniformityChangePoints!=null)text(panel,String.format(Locale.US,"Complete-grid uniformity change %+.1f percentage points",r.uniformityChangePoints),16);
        else text(panel,"Complete-grid uniformity change unavailable.",14);
        text(panel,"Per-position change ("+unit+"). + increase · − decrease · — unpaired.",14);
        JSONArray pairs=new JSONArray();
        for(int y=0;y<n;y++){LinearLayout row=new LinearLayout(this);panel.addView(row);
            for(int x=0;x<n;x++){double delta=r.differenceAt(y*n+x);TextView cell=new TextView(this);cell.setGravity(android.view.Gravity.CENTER);cell.setPadding(2,16,2,16);
                cell.setText(Double.isFinite(delta)?String.format(Locale.US,"%+.0f",delta):"—");
                cell.setContentDescription("Row "+(y+1)+", column "+(x+1)+", "+(Double.isFinite(delta)?String.format(Locale.US,"%+.1f %s",delta,unit):"unpaired"));
                if(Double.isFinite(delta)){cell.setBackgroundColor(delta>0?0xffb9e1cc:delta<0?0xfff2c6bb:0xffeeeeee);cell.setTextColor(android.graphics.Color.BLACK);}
                row.addView(cell,new LinearLayout.LayoutParams(0,-2,1));
                if(Double.isFinite(delta))pairs.put(new JSONObject().put("row",y).put("column",x).put("difference",delta));
            }
        }
        text(panel,"Descriptive change only; no uncertainty or statistical significance established.",14);
        JSONObject report=new JSONObject().put("schema","thc-light-native-survey-comparison@1").put("status","experimental-paired-measurements-not-certified").put("basis",a.getString("basis")).put("unit",unit).put("beforeGridId",a.getString("gridId")).put("afterGridId",b.getString("gridId")).put("changeDescription",description).put("setupConfirmed",true).put("totalPositions",r.total).put("pairedCount",r.paired).put("beforeMean",r.beforeMean).put("afterMean",r.afterMean).put("difference",r.difference).put("percentChange",r.percentChange==null?JSONObject.NULL:r.percentChange).put("uniformityChangePercentagePoints",r.uniformityChangePoints==null?JSONObject.NULL:r.uniformityChangePoints).put("pairs",pairs);
        ScrollView scroll=new ScrollView(this);scroll.addView(panel);
        new AlertDialog.Builder(this).setTitle("Before / after comparison").setView(scroll).setNegativeButton("Close",null).setPositiveButton("Share JSON",(d,w)->{try{shareGridJson(report);}catch(Exception ex){gridStatus.setText("Comparison export failed");}}).show();
    }
    private void invalidateEstimate(Run r){latestEstimate=null;hold.setEnabled(false);if(r.lightSession!=null)r.lightSession.gap();if(r.daily!=null)r.daily.gap();}
    private boolean photonDoseAuthorized(){return S8ReferenceQualification.absoluteEnabled();}
    private void startDaily(){
        if(run!=null)return;
        if(checkSelfPermission(Manifest.permission.CAMERA)!=PackageManager.PERMISSION_GRANTED){requestPermissions(new String[]{Manifest.permission.CAMERA},43);dailyStatus.setText("Grant camera access and start again.");return;}
        try{
            NativeReferenceProfile p=draft.experimentalProfile();
            if(!photonDoseAuthorized())throw new IllegalArgumentException("Photon dose unavailable pending physical authorization.");
            if("lux".equals(p.basis))throw new IllegalArgumentException("Photon dose requires PPFD or ePPFD reference calibration, not lux.");
            if(!matchingProfile(p)||!capabilityByCamera.get(p.camera).stationary)throw new IllegalArgumentException("Matching reference profile and synchronized camera timestamps required.");
            byte[] hash=java.security.MessageDigest.getInstance("SHA-256").digest(draft.exportCorpus().getBytes(java.nio.charset.StandardCharsets.UTF_8));
            StringBuilder h=new StringBuilder();for(byte b:hash)h.append(String.format(Locale.ROOT,"%02x",b&255));
            LinearLayout panel=new LinearLayout(this);panel.setOrientation(LinearLayout.VERTICAL);panel.setPadding(24,12,24,12);
            text(panel,p.setup,14);EditText station=new EditText(this);station.setHint("Station label (fixed location)");panel.addView(station);
            Spinner duration=new Spinner(this);duration.setAdapter(new ArrayAdapter<>(this,android.R.layout.simple_spinner_dropdown_item,new String[]{"5 minutes (diagnostic)","1 hour (extended)","24 hours (experimental)"}));panel.addView(duration);
            text(panel,"Extended runs require Android 10+, power, an unobstructed phone and a safe temperature. Keep the app visible; interruptions stop logging. Do not leave an untested setup unattended.",14);
            CheckBox confirm=new CheckBox(this);confirm.setText("Same physical phone, calibration, diffuser, spectrum and fixed position/orientation for the whole run.");panel.addView(confirm);
            AlertDialog dialog=new AlertDialog.Builder(this).setTitle("Stationary dose (experimental)").setView(panel).setNegativeButton("Cancel",null).setPositiveButton("Start",null).create();
            dialog.setOnShowListener(v->dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(w->{
                String label=station.getText().toString().trim();
                if(label.isEmpty()||label.length()>100||!confirm.isChecked()){station.setError("Enter 1–100 characters and confirm the setup.");return;}
                int selected=Arrays.asList(ids).indexOf(p.camera);if(selected<0){dailyStatus.setText("Reference camera unavailable.");dialog.dismiss();return;}
                long selectedDuration=new long[]{LoggingGuard.FIVE_MINUTES,LoggingGuard.ONE_HOUR,LoggingGuard.ONE_DAY}[duration.getSelectedItemPosition()];
                if(selectedDuration>LoggingGuard.FIVE_MINUTES&&Build.VERSION.SDK_INT<29){station.setError("Extended logging requires Android 10 or later.");return;}
                choice.setSelection(selected);pendingPair=null;pendingProfile=p;pendingStation=label;pendingCorpusHash=h.toString();pendingDuration=selectedDuration;
                requestedTemporal=false;requestedLive=true;requestedBurst=false;
                iso.setText(String.valueOf(p.requestedIso));micros.setText(String.valueOf(p.requestedExposure/1000));
                dailyStatus.setText("Starting stationary run — no measured intervals yet.");dialog.dismiss();begin();
            }));dialog.show();
        }catch(Exception e){dailyStatus.setText("Stationary mode unavailable: "+e.getMessage());}
    }
    private String loggingStopReason(Run r){
        if(r.dailyDuration==LoggingGuard.FIVE_MINUTES)return LoggingGuard.stopReason(r.dailyDuration,(SystemClock.elapsedRealtimeNanos()-r.anchorElapsedNs)/1000000L,visible,false,-1,-1,-1);
        if(Build.VERSION.SDK_INT<29)return "Thermal monitoring requires Android 10+";
        try{
            Intent battery=registerReceiver(null,new android.content.IntentFilter(Intent.ACTION_BATTERY_CHANGED));
            int level=battery==null?-1:battery.getIntExtra(BatteryManager.EXTRA_LEVEL,-1);
            int scale=battery==null?-1:battery.getIntExtra(BatteryManager.EXTRA_SCALE,-1);
            int percent=level>=0&&scale>0&&level<=scale?(int)(100L*level/scale):-1;
            int temp=battery==null?-1:battery.getIntExtra(BatteryManager.EXTRA_TEMPERATURE,-1);
            boolean plugged=battery!=null&&battery.getIntExtra(BatteryManager.EXTRA_PLUGGED,0)>0;
            PowerManager power=getSystemService(PowerManager.class);
            int thermal=power==null?-1:power.getCurrentThermalStatus();
            return LoggingGuard.stopReason(r.dailyDuration,(SystemClock.elapsedRealtimeNanos()-r.anchorElapsedNs)/1000000L,visible,plugged,percent,temp,thermal);
        }catch(RuntimeException e){return "Battery or thermal monitoring unavailable";}
    }
    private void checkLogging(Run r){
        if(run!=r)return;
        if(r.dailyClockInvalid){finish(r,"Clock or sensor timing changed; persisted coverage retained.");return;}
        String reason=loggingStopReason(r);
        if(reason!=null){finish(r,reason);return;}
        long now=SystemClock.elapsedRealtime();
        if(LoggingGuard.checkpointDue(now,r.lastCheckpoint)){
            try{saveDaily(r,false);r.lastCheckpoint=now;}
            catch(Exception e){finish(r,"Checkpoint failed; logging stopped: "+e.getMessage());return;}
        }
        handler.postDelayed(r.loggingTick,5000);
    }
    private void acceptDaily(Run r,long ts,double estimate){
        long now=SystemClock.elapsedRealtimeNanos(),wall=System.currentTimeMillis();
        long elapsedMs=(now-r.anchorElapsedNs)/1_000_000L;
        if(!java.time.ZoneId.systemDefault().equals(r.dailyZone)||Math.abs(wall-(r.anchorWallMs+elapsedMs))>1000||ts<r.anchorElapsedNs||ts>now||now-ts>2_000_000_000L){
            r.daily.gap();dailyStatus.setText("Clock, zone or sensor timing changed. Stop and restart stationary tracking.");r.dailyClockInvalid=true;return;
        }
        if(r.dailyClockInvalid)return;
        if(!r.daily.accept(r.anchorWallMs+(ts-r.anchorElapsedNs)/1_000_000L,estimate)){r.daily.gap();r.dailyClockInvalid=true;dailyStatus.setText("Non-increasing stationary timestamp; stopping logging.");return;}
        double dose=0;long millis=0;for(DailyDose.Slice s:r.daily.slices()){dose+=s.dose;millis+=s.coveredMillis;}
        dailyStatus.setText(String.format(Locale.US,"Station %s · %s\nCovered this run: %.1f s · %.6f mol/m²\nNot a full-day DLI.",r.station,r.profile.basis.toUpperCase(Locale.ROOT),millis/1000.0,dose));
    }
    private void saveDaily(Run r,boolean finalized) throws Exception {
        JSONArray slices=new JSONArray();
        for(DailyDose.Slice s:r.daily.slices())slices.put(new JSONObject().put("date",s.date.toString()).put("firstMs",s.first).put("lastMs",s.last).put("coveredMs",s.coveredMillis).put("doseMolPerM2",s.dose));
        if(slices.length()==0)return;
        dailyHistory.saveSnapshot(r.dailyId,new JSONObject().put("schema","thc-light-stationary-dose@1").put("status","experimental-covered-dose-not-certified").put("runId",r.dailyId).put("station",r.station).put("basis",r.profile.basis).put("corpusSha256",r.corpusHash).put("zone",r.dailyZone.getId()).put("setup",r.profile.setup).put("plannedDurationMs",r.dailyDuration).put("checkpointEpochMs",System.currentTimeMillis()).put("finalized",finalized).put("slices",slices));
        if(finalized)dailyStatus.setText("Stationary intervals saved. Review saved daily coverage.");
    }
    private void showDaily(){
        if(run!=null){dailyStatus.setText("Stop capture before reviewing saved coverage.");return;}
        try{
            Map<String,List<DailyDose.Segment>> grouped=new TreeMap<>();
            Map<String,JSONObject> info=new HashMap<>();Set<String> ids=new HashSet<>();int unreadable=0,checkpoints=0;
            for(File file:dailyHistory.list()){
                try{
                    JSONObject j=dailyHistory.read(file);
                    if(!"thc-light-stationary-dose@1".equals(j.getString("schema"))||!"experimental-covered-dose-not-certified".equals(j.getString("status"))||!file.getName().equals(j.getString("runId")+".json")||!ids.add(j.getString("runId"))||!j.getString("corpusSha256").matches("[0-9a-f]{64}")||!Arrays.asList("ppfd","eppfd").contains(j.getString("basis")))throw new IllegalArgumentException();
                    java.time.ZoneId zone=java.time.ZoneId.of(j.getString("zone"));JSONArray slices=j.getJSONArray("slices");
                    if(slices.length()<1||slices.length()>3||j.getString("station").trim().isEmpty())throw new IllegalArgumentException();
                    Set<String> dates=new HashSet<>();List<JSONObject> validated=new ArrayList<>();
                    for(int i=0;i<slices.length();i++){
                        JSONObject s=slices.getJSONObject(i);java.time.LocalDate date=java.time.LocalDate.parse(s.getString("date"));
                        if(!dates.add(date.toString()))throw new IllegalArgumentException();
                        DailyDose.Segment seg=new DailyDose.Segment(s.getLong("firstMs"),s.getLong("lastMs"),s.getLong("coveredMs"),s.getDouble("doseMolPerM2"));
                        if(DailyDose.aggregate(date,zone,Collections.singletonList(seg))==null)throw new IllegalArgumentException();
                        validated.add(s);
                    }
                    if(j.has("finalized")&&!j.getBoolean("finalized"))checkpoints++;
                    for(JSONObject s:validated){
                        String key=new JSONArray().put(j.getString("station")).put(j.getString("basis")).put(j.getString("corpusSha256")).put(j.getString("zone")).put(s.getString("date")).toString();
                        grouped.computeIfAbsent(key,k->new ArrayList<>()).add(new DailyDose.Segment(s.getLong("firstMs"),s.getLong("lastMs"),s.getLong("coveredMs"),s.getDouble("doseMolPerM2")));info.put(key,j);
                    }
                }catch(Exception e){unreadable++;}
            }
            StringBuilder result=new StringBuilder("Experimental covered dose only. Unmeasured time is unknown.\n");
            if(unreadable>0)result.append(unreadable).append(" unreadable records excluded.\n");
            if(checkpoints>0)result.append(checkpoints).append(" interrupted checkpoint records; only persisted coverage retained.\n");
            for(Map.Entry<String,List<DailyDose.Segment>> item:grouped.entrySet()){
                JSONArray key=new JSONArray(item.getKey());
                DailyDose.Total total=DailyDose.aggregate(java.time.LocalDate.parse(key.getString(4)),java.time.ZoneId.of(key.getString(3)),item.getValue());
                result.append("\n").append(key.getString(4)).append(" · ").append(key.getString(0)).append(" · ").append(key.getString(1).toUpperCase(Locale.ROOT)).append(" · profile ").append(key.getString(2).substring(0,8)).append(" · ").append(key.getString(3)).append("\n");
                if(total==null)result.append("Overlapping or invalid intervals — total unavailable.\n");
                else result.append(String.format(Locale.US,"%.6f mol/m² · %.1f of %.1f hours covered (%.3f%%)%s\n",total.dose,total.covered/3600000.0,total.dayMillis/3600000.0,total.coveragePercent(),total.complete()&&unreadable==0?" · complete covered civil day":" · partial"));
            }
            if(grouped.isEmpty())result.append("\nNo saved stationary intervals.");
            new AlertDialog.Builder(this).setTitle("Daily light coverage").setMessage(result.toString()).setPositiveButton("Close",null).show();
        }catch(Exception e){dailyStatus.setText("Daily history unavailable: "+e.getMessage());}
    }
    private void updateSession(Run r){
        LightSession s=r.lightSession;if(s==null||s.count()==0)return;
        String dose=s.dose()==null?"":"\n"+("eppfd".equals(s.basis())?"Extended":"PAR")+" measured session dose: "+String.format(Locale.US,"%.6f mol/m²",s.dose());
        sessionReading.setText(String.format(Locale.US,"Session (experimental): min %.1f · max %.1f · sample mean %.1f %s\nAccepted samples: %d · covered %.1f s%s",s.min(),s.max(),s.mean(),r.profile.unit(),s.count(),s.coveredSeconds(),dose));
    }
    private void showHistory(){
        File[] files=history.list();if(files.length==0){new AlertDialog.Builder(this).setMessage("No saved experimental sessions.").setPositiveButton("OK",null).show();return;}
        ArrayList<String> names=new ArrayList<>();
        for(File f:files){try{JSONObject j=history.read(f);names.add(j.getString("basis").toUpperCase(Locale.ROOT)+" · "+new java.util.Date(j.getLong("startedEpochMs"))+" · "+j.getLong("samples")+" samples");}catch(Exception e){names.add("Unreadable session");}}
        new AlertDialog.Builder(this).setTitle("Local measurement history").setItems(names.toArray(new String[0]),(dialog,which)->{
            try{String data=history.read(files[which]).toString(2);new AlertDialog.Builder(this).setTitle("Experimental session — not certified").setMessage(data).setNegativeButton("Close",null).setPositiveButton("Share JSON",(d,w)->{Intent i=new Intent(Intent.ACTION_SEND);i.setType("text/plain");i.putExtra(Intent.EXTRA_TEXT,data);startActivity(Intent.createChooser(i,"Export session"));}).show();}
            catch(Exception e){output.setText("Unable to read session: "+e.getMessage());}
        }).setNegativeButton("Close",null).show();
    }
    private void finish(Run r,String message){if(run!=r)return;run=null;r.firstDark=null;r.firstDarkEvidence=null;clearFrameWatchdogs(r);
        if(r.temporal&&report==null)temporalReading.setText("Temporal result unavailable: "+(message==null?"Capture ended":message));
        if(r.loggingTick!=null)handler.removeCallbacks(r.loggingTick);if(r.screenHeld)getWindow().clearFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        invalidateEstimate(r);if(r.daily!=null){try{saveDaily(r,true);if(r.daily.slices().isEmpty())dailyStatus.setText("No valid stationary intervals recorded.");}catch(Exception e){dailyStatus.setText("Daily save failed; last checkpoint may remain: "+e.getMessage());}}historyButton.setEnabled(true);if(gridRun==r&&grid!=null)grid.cancel();renderGrid();
        if(r.lightSession!=null&&r.lightSession.count()>0){
            try{LightSession s=r.lightSession;
                JSONObject j=new JSONObject().put("schema","thc-light-session-summary@1").put("status","experimental-not-certified").put("basis",s.basis()).put("unit",r.profile.unit()).put("setup",r.profile.setup).put("cameraId",r.id).put("firmwareFingerprint",Build.FINGERPRINT).put("iso",r.profile.iso).put("actualExposureNs",r.profile.exposure).put("holdoutMapePercent",r.profile.fit.mape).put("startedEpochMs",r.startedEpochMs).put("endedEpochMs",System.currentTimeMillis()).put("samples",s.count()).put("minimum",s.min()).put("maximum",s.max()).put("sampleMean",s.mean()).put("coveredSeconds",s.coveredSeconds()).put("measuredDoseMolPerM2",s.dose()==null?JSONObject.NULL:s.dose());
                history.save(j);message=(message==null?"Session ended":message)+" • experimental session saved";
            }catch(Exception e){message=(message==null?"Session ended":message)+" • history save failed: "+e.getMessage();}
        }if(r.session!=null)r.session.close();if(r.device!=null)r.device.close();if(r.auxiliaryReader!=null){r.auxiliaryReader.close();r.auxiliaryReader=null;}if(r.image!=null){r.image.close();r.image=null;}r.result=null;if(r.reader!=null){if(r.processing)r.readerCloseDeferred=true;else{r.reader.close();r.reader=null;}}capture.setEnabled(ids.length>0);temporalCapture.setEnabled(ids.length>0);live.setEnabled(ids.length>0);choice.setEnabled(true);iso.setEnabled(true);micros.setEnabled(true);burst.setEnabled(true);autoExposure.setEnabled(true);stop.setEnabled(false);if(r.continuous)liveReading.setText("Live signal: unavailable");output.setText(message==null?"Capture unavailable":message);updateCalibrationControls();}
}
