package com.dtfgenetics.lightlab;

import android.content.SharedPreferences;
import org.json.*;
import java.util.UUID;

/** A local draft, not a certified profile. Each complete capture is saved atomically. */
final class CalibrationDraft {
    private final SharedPreferences store;
    private JSONObject data;
    private boolean unreadable, imported;
    static final class Pair {
        final String draftId,phase,session,captureId;
        final double reference;
        Pair(String draftId,String phase,String session,double reference){
            this.draftId=draftId;this.phase=phase;this.session=session;this.reference=reference;this.captureId=UUID.randomUUID().toString();
        }
    }
    CalibrationDraft(SharedPreferences store){
        this.store=store;
        try{
            String raw=store.getString("corpus",null);
            if(raw==null)return;
            data=new JSONObject(raw);imported=store.getBoolean("importedReadOnly",false);
            if(!"thc-light-calibration-corpus@1".equals(data.getString("schema"))||data.getJSONArray("captures").length()>30)throw new JSONException("invalid draft");
            data.getString("draftId");data.getString("fitSession");
            for(int i=0;i<data.getJSONArray("captures").length();i++)data.getJSONArray("captures").getJSONObject(i).getString("phase");
        }catch(Exception e){data=null;unreadable=true;}
    }
    private void save(JSONObject value) throws Exception {
        if(!store.edit().putString("corpus",value.toString()).putBoolean("importedReadOnly",false).commit())throw new IllegalStateException("Unable to save calibration draft");
        data=value;unreadable=false;imported=false;
    }
    private static String label(String v){
        String s=v.trim();if(s.isEmpty()||s.length()>200)throw new IllegalArgumentException("All setup labels must contain 1–200 characters");return s;
    }
    boolean hasDraft(){return data!=null;}
    String phase(){return hasDraft()&&data.has("holdoutSession")?"holdout":"fit";}
    String basis(){return hasDraft()?data.optString("referenceBasis"):"";}
    private int count(){return hasDraft()?data.optJSONArray("captures").length():0;}
    private int fitCount(){int n=0;for(int i=0;i<count();i++)if("fit".equals(data.optJSONArray("captures").optJSONObject(i).optString("phase")))n++;return n;}
    boolean canCapture(){return hasDraft()&&!imported&&count()<("fit".equals(phase())?25:30);}
    boolean canBeginHoldout(){return hasDraft()&&!imported&&"fit".equals(phase())&&fitCount()>=3&&count()<=25;}
    String description(){return unreadable?"Stored draft unreadable; explicitly replace it to begin.":!hasDraft()?"No calibration corpus. Create a setup.":"Fit "+fitCount()+" / 3 minimum · holdout "+(count()-fitCount())+" / 5 minimum · "+phase()+" stage · "+basis()+(imported?" · imported read-only evidence":" · local draft only");}
    void create(String unit,String diffuser,String spectrum,String instrument,String calibration,String basis) throws Exception {
        if(!"ppfd".equals(basis)&&!"eppfd".equals(basis)&&!"lux".equals(basis))throw new IllegalArgumentException("Unsupported reference basis");
        JSONObject d=new JSONObject().put("schema","thc-light-calibration-corpus@1").put("draftId",UUID.randomUUID().toString()).put("fitSession",UUID.randomUUID().toString()).put("physicalUnitId",label(unit)).put("diffuserId",label(diffuser)).put("spectrumId",label(spectrum)).put("referenceInstrument",label(instrument)).put("referenceCalibrationId",label(calibration)).put("referenceBasis",basis).put("captures",new JSONArray());
        save(d);
    }
    void beginHoldout() throws Exception {
        if(!canBeginHoldout())throw new IllegalStateException("Collect at least three fit points, with space for five holdouts");
        save(new JSONObject(data.toString()).put("holdoutSession",UUID.randomUUID().toString()));
    }
    Pair prepare(double reference,boolean confirmed) throws Exception {
        if(!canCapture()||!confirmed||!Double.isFinite(reference)||reference<=0)throw new IllegalArgumentException("Enter a positive reference and confirm the physical setup");
        String p=phase();
        return new Pair(data.getString("draftId"),p,data.getString(p+"Session"),reference);
    }
    void append(Pair p,JSONObject series) throws Exception {
        if(!canCapture()||!data.getString("draftId").equals(p.draftId)||!phase().equals(p.phase)||!data.getString(p.phase+"Session").equals(p.session)||series.getInt("frameCount")!=10||series.getJSONArray("frames").length()!=10)throw new IllegalStateException("Capture no longer matches the current draft");
        JSONObject next=new JSONObject(data.toString());
        next.getJSONArray("captures").put(new JSONObject().put("captureId",p.captureId).put("session",p.session).put("phase",p.phase).put("reference",p.reference).put("sameSetupConfirmed",true).put("series",series));
        save(next);
    }
    void restoreReviewed(CalibrationCorpusImport.Reviewed reviewed) throws Exception {
        if(reviewed==null)throw new IllegalArgumentException("No reviewed corpus");
        JSONObject value=new JSONObject(reviewed.corpus);
        if(!store.edit().putString("corpus",reviewed.corpus).putBoolean("importedReadOnly",true).commit())throw new IllegalStateException("Unable to save reviewed corpus");
        data=value;unreadable=false;imported=true;
    }
    NativeReferenceProfile experimentalProfile() throws Exception {if(!hasDraft())throw new IllegalStateException("No draft");return NativeReferenceProfile.build(data);}
    String exportCorpus() throws Exception {if(!hasDraft())throw new IllegalStateException("No draft");return data.toString(2);}
}
