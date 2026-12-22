package com.dtfgenetics.lightlab;

import org.json.*;
import java.util.*;

/** Recomputes local experimental profiles from complete original ten-frame captures.
 * No imported claimed score or fabricated coefficients are accepted. */
final class NativeReferenceProfile {
    final ReferenceFit.Result fit;
    final String basis, setup, manufacturer, model, fingerprint, camera;
    final int iso, requestedIso, white, width, height, cfa;
    final long exposure, requestedExposure;
    final long[] samples;
    private NativeReferenceProfile(ReferenceFit.Result fit,JSONObject corpus,JSONObject f) throws Exception {
        this.fit=fit;basis=label(corpus,"referenceBasis");
        setup="Phone "+label(corpus,"physicalUnitId")+" · diffuser "+label(corpus,"diffuserId")+" · source "+label(corpus,"spectrumId")+" · reference "+label(corpus,"referenceInstrument");
        manufacturer=label(f,"manufacturer");model=label(f,"deviceModel");fingerprint=label(f,"firmwareFingerprint");camera=label(f,"cameraId");
        iso=f.getInt("actualIso");exposure=f.getLong("actualExposureNs");
        requestedIso=f.getInt("requestedIso");requestedExposure=f.getLong("requestedExposureNs");
        if(requestedIso<=0||requestedExposure<=0||requestedExposure%1000!=0)throw new IllegalArgumentException("Unsupported requested exposure");white=f.getInt("whiteLevel");width=f.getInt("width");height=f.getInt("height");cfa=f.getInt("cfa");samples=counts(f);
    }
    private static String label(JSONObject j,String k) throws Exception {
        String s=j.getString(k);if(s.trim().isEmpty()||s.length()>512)throw new IllegalArgumentException("Invalid "+k);return s;
    }
    private static long[] counts(JSONObject f) throws Exception {
        JSONArray a=f.getJSONArray("paritySampleCount");if(a.length()!=4)throw new IllegalArgumentException("Invalid parity counts");
        long[] n=new long[4];for(int i=0;i<4;i++){n[i]=a.getLong(i);if(n[i]<=0)throw new IllegalArgumentException("Invalid sample count");}return n;
    }
    private static double[] vector(JSONObject f,String k) throws Exception {
        JSONArray a=f.getJSONArray(k);if(a.length()!=4)throw new IllegalArgumentException("Invalid "+k);
        double[] v=new double[4];for(int i=0;i<4;i++){v[i]=a.getDouble(i);if(!Double.isFinite(v[i]))throw new IllegalArgumentException("Invalid "+k);}return v;
    }
    private static boolean same(JSONObject a,JSONObject b) throws Exception {
        for(String k:new String[]{"manufacturer","deviceModel","buildId","firmwareFingerprint","cameraId"})if(!label(a,k).equals(label(b,k)))return false;
        for(String k:new String[]{"width","height","actualIso","actualExposureNs","requestedIso","requestedExposureNs","whiteLevel","cfa"})if(a.getLong(k)!=b.getLong(k))return false;
        return Arrays.equals(counts(a),counts(b));
    }
    static NativeReferenceProfile build(JSONObject corpus) throws Exception {
        if(!"thc-light-calibration-corpus@1".equals(corpus.getString("schema")))throw new IllegalArgumentException("Unsupported corpus");
        for(String k:new String[]{"physicalUnitId","diffuserId","spectrumId","referenceInstrument","referenceCalibrationId"})label(corpus,k);
        if(!Arrays.asList("ppfd","eppfd","lux").contains(label(corpus,"referenceBasis")))throw new IllegalArgumentException("Unknown reference basis");
        String fitSession=label(corpus,"fitSession"),holdoutSession=label(corpus,"holdoutSession");
        if(fitSession.equals(holdoutSession))throw new IllegalArgumentException("Validation session must be separate");
        JSONArray captures=corpus.getJSONArray("captures");if(captures.length()<8||captures.length()>30)throw new IllegalArgumentException("Need at least 3 fit and 5 holdout captures");
        List<ReferenceFit.Point> fit=new ArrayList<>(),holdout=new ArrayList<>();Set<String> ids=new HashSet<>();
        JSONObject identity=null;long previous=-1;boolean frozen=false;
        for(int i=0;i<captures.length();i++){
            JSONObject c=captures.getJSONObject(i);
            if(!ids.add(label(c,"captureId"))||!c.getBoolean("sameSetupConfirmed"))throw new IllegalArgumentException("Duplicate capture or unconfirmed setup");
            String phase=label(c,"phase"),session=label(c,"session");boolean validation="holdout".equals(phase);
            if(validation){frozen=true;if(!holdoutSession.equals(session))throw new IllegalArgumentException("Wrong validation session");}
            else if(frozen||!"fit".equals(phase)||!fitSession.equals(session))throw new IllegalArgumentException("Fit is frozen");
            JSONObject series=c.getJSONObject("series");JSONArray frames=series.getJSONArray("frames");
            if(!"thc-light-raw-series@1".equals(series.getString("schema"))||!"uncalibrated".equals(series.getString("status"))||series.getInt("frameCount")!=10||frames.length()!=10)throw new IllegalArgumentException("Incomplete series");
            LiveRawEngine engine=new LiveRawEngine(10);LiveRawEngine.Reading reading=null;
            for(int j=0;j<10;j++){
                JSONObject f=frames.getJSONObject(j);
                if(!"thc-light-raw-diagnostic@1".equals(f.getString("schema"))||!"uncalibrated".equals(f.getString("status"))||!"relative-raw-parity-counts".equals(f.getString("basis"))||!f.getBoolean("fullArrayParityAligned")||f.getInt("sequence")!=j+1||f.getInt("cfa")<0||f.getInt("cfa")>3||f.getInt("width")<2||f.getInt("height")<2)throw new IllegalArgumentException("Invalid RAW layout");
                if(identity==null)identity=f;
                if(!same(identity,f))throw new IllegalArgumentException("Capture settings changed");
                long timestamp=Long.parseLong(f.getString("timestampNs"));if(timestamp<=previous)throw new IllegalArgumentException("Duplicate or out-of-order frames");previous=timestamp;
                double[] black=vector(f,"dynamicBlackLevelReported");float[] b=new float[4];for(int k=0;k<4;k++)b[k]=(float)black[k];
                reading=engine.accept(vector(f,"parityMean"),vector(f,"parityClippedFraction"),b,f.getInt("whiteLevel"),f.getLong("actualExposureNs"),f.getInt("actualIso"));
                if(reading.state!=LiveRawEngine.State.OK)throw new IllegalArgumentException("Invalid signal: "+reading.state);
            }
            if(reading==null||!reading.stable||reading.count!=10)throw new IllegalArgumentException("Unstable reference capture");
            double signal=Arrays.stream(reading.mean).average().orElse(Double.NaN);
            (validation?holdout:fit).add(new ReferenceFit.Point(signal,c.getDouble("reference")));
        }
        ReferenceFit.Result result=ReferenceFit.build(fit,holdout);
        if(result==null)throw new IllegalArgumentException("Invalid fit, range or holdout coverage");
        if(!result.screened)throw new IllegalArgumentException("Holdout screen failed: MAPE "+String.format(Locale.US,"%.1f%%",result.mape));
        return new NativeReferenceProfile(result,corpus,identity);
    }
    boolean matches(String manufacturer,String model,String fingerprint,String camera,int iso,long exposure,int white,int width,int height,int cfa,long[] samples){
        return this.manufacturer.equals(manufacturer)&&this.model.equals(model)&&this.fingerprint.equals(fingerprint)&&this.camera.equals(camera)&&this.iso==iso&&this.exposure==exposure&&this.white==white&&this.width==width&&this.height==height&&this.cfa==cfa&&Arrays.equals(this.samples,samples);
    }
    Double estimate(LiveRawEngine.Reading r){
        if(r==null||r.state!=LiveRawEngine.State.OK||!r.stable||r.count!=10)return null;
        double index=Arrays.stream(r.mean).average().orElse(Double.NaN);
        if(!Double.isFinite(index)||index<=0)return null;
        if("lux".equals(basis))return fit.estimate(index);
        // Imported experimental fits cannot authorize camera-derived photon flux.
        try {
            return AbsolutePpfdGuard.requireAbsolute(null,fingerprint,index);
        } catch(AbsolutePpfdGuard.Unsupported unavailable) {
            return null;
        }
    }
    String unit(){return "lux".equals(basis)?"lx":"µmol/m²/s";}
}
