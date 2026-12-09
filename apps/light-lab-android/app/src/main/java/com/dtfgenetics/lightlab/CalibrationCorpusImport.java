package com.dtfgenetics.lightlab;

import org.json.*;
import java.io.*;
import java.nio.*;
import java.nio.charset.*;
import java.util.*;
import java.security.MessageDigest;

/** Complete evidence only, no precomputed profile or claimed score. */
final class CalibrationCorpusImport {
    static final class Reviewed {
        final String corpus,sha256;final NativeReferenceProfile profile;final int count;
        private Reviewed(String corpus,String sha256,NativeReferenceProfile profile,int count){this.corpus=corpus;this.sha256=sha256;this.profile=profile;this.count=count;}
    }
    static Reviewed read(InputStream input)throws Exception{
        if(input==null)throw new IOException("Document unavailable");
        ByteArrayOutputStream out=new ByteArrayOutputStream();byte[] buffer=new byte[8192];int n;
        while((n=input.read(buffer))!=-1){
            if(n<=0||out.size()+n>CalibrationImportGuard.LIMIT)throw new IOException("Calibration document exceeds 1 MB or invalid stream");
            out.write(buffer,0,n);
        }
        String text=StandardCharsets.UTF_8.newDecoder().onMalformedInput(CodingErrorAction.REPORT).onUnmappableCharacter(CodingErrorAction.REPORT).decode(ByteBuffer.wrap(out.toByteArray())).toString();
        if(!NativeSpectralAnalysis.safeJsonDepth(text))throw new IllegalArgumentException("Invalid JSON nesting");
        JSONTokener t=new JSONTokener(text);Object object=t.nextValue();
        if(!(object instanceof JSONObject)||t.nextClean()!=0)throw new IllegalArgumentException("Expected one calibration corpus JSON object");
        return review((JSONObject)object);
    }
    private static String string(JSONObject j,String key,int max)throws Exception{
        Object value=j.get(key);
        if(!(value instanceof String)||((String)value).trim().isEmpty()||((String)value).length()>max)throw new IllegalArgumentException("Invalid "+key);
        return (String)value;
    }
    private static long integer(JSONObject j,String key)throws Exception{
        Object x=j.get(key);
        if(!(x instanceof Integer)&&!(x instanceof Long))throw new IllegalArgumentException("Invalid integer "+key);
        return ((Number)x).longValue();
    }
    private static double finite(Object x)throws Exception{
        if(!(x instanceof Number)||!Double.isFinite(((Number)x).doubleValue()))throw new IllegalArgumentException("Invalid numeric evidence");
        return ((Number)x).doubleValue();
    }
    private static void truth(JSONObject j,String key)throws Exception{
        if(!Boolean.TRUE.equals(j.get(key)))throw new IllegalArgumentException("Missing "+key);
    }
    private static String id(JSONObject j,String key)throws Exception{
        String value=string(j,key,36);
        if(!CalibrationImportGuard.validId(value))throw new IllegalArgumentException("Invalid "+key);
        return value;
    }
    static Reviewed review(JSONObject source)throws Exception{
        if(!"thc-light-calibration-corpus@1".equals(string(source,"schema",80)))throw new IllegalArgumentException("Expected original Android calibration corpus");
        id(source,"draftId");id(source,"fitSession");id(source,"holdoutSession");
        for(String key:new String[]{"physicalUnitId","diffuserId","spectrumId","referenceInstrument","referenceCalibrationId"})string(source,key,200);
        string(source,"referenceBasis",8);
        JSONArray captures=source.getJSONArray("captures");
        if(captures.length()<8||captures.length()>30)throw new IllegalArgumentException("Need 8–30 complete reference captures");
        long previous=-1;
        for(int i=0;i<captures.length();i++){
            JSONObject capture=captures.getJSONObject(i);id(capture,"captureId");id(capture,"session");string(capture,"phase",7);truth(capture,"sameSetupConfirmed");
            if(finite(capture.get("reference"))<=0)throw new IllegalArgumentException("Reference must be positive");
            JSONObject series=capture.getJSONObject("series");
            if(integer(series,"frameCount")!=10)throw new IllegalArgumentException("Incomplete capture");
            JSONArray frames=series.getJSONArray("frames");if(frames.length()!=10)throw new IllegalArgumentException("Expected ten original frames");
            for(int k=0;k<10;k++){
                JSONObject frame=frames.getJSONObject(k);
                for(String key:new String[]{"manufacturer","deviceModel","buildId","firmwareFingerprint","cameraId"})string(frame,key,512);
                truth(frame,"fullArrayParityAligned");
                if(integer(frame,"sequence")!=k+1||integer(frame,"capturedAtEpochMs")<=0)throw new IllegalArgumentException("Invalid capture metadata");
                String ts=string(frame,"timestampNs",19);
                if(!CalibrationImportGuard.validTimestamp(ts,previous))throw new IllegalArgumentException("Duplicate or invalid sensor timestamp");
                previous=Long.parseLong(ts);
                int w=Math.toIntExact(integer(frame,"width")),h=Math.toIntExact(integer(frame,"height")),cfa=Math.toIntExact(integer(frame,"cfa"));
                JSONArray counts=frame.getJSONArray("paritySampleCount");if(counts.length()!=4)throw new IllegalArgumentException("Invalid parity counts");
                long[] n=new long[4];for(int j=0;j<4;j++){Object x=counts.get(j);if(!(x instanceof Integer)&&!(x instanceof Long))throw new IllegalArgumentException("Invalid parity count");n[j]=((Number)x).longValue();}
                if(!CalibrationImportGuard.validLayout(w,h,cfa,n))throw new IllegalArgumentException("Invalid full RAW layout");
                if(!CalibrationImportGuard.validSettings(Math.toIntExact(integer(frame,"requestedIso")),Math.toIntExact(integer(frame,"actualIso")),integer(frame,"requestedExposureNs"),integer(frame,"actualExposureNs")))throw new IllegalArgumentException("Invalid fixed exposure settings");
                if(integer(frame,"whiteLevel")<=0||integer(frame,"whiteLevel")>65535)throw new IllegalArgumentException("Invalid white level");
                for(String key:new String[]{"parityMean","parityClippedFraction","dynamicBlackLevelReported"}){
                    JSONArray a=frame.getJSONArray(key);if(a.length()!=4)throw new IllegalArgumentException("Invalid signal vector");
                    for(int j=0;j<4;j++)finite(a.get(j));
                }
            }
        }
        // Replay the exact existing fitting and independent holdout screening.
        NativeReferenceProfile profile=NativeReferenceProfile.build(source);
        String json=source.toString(2);
        byte[] data=json.getBytes(StandardCharsets.UTF_8);
        if(data.length>CalibrationImportGuard.LIMIT)throw new IllegalArgumentException("Normalized corpus exceeds 1 MB");
        byte[] hash=MessageDigest.getInstance("SHA-256").digest(data);
        StringBuilder digest=new StringBuilder();for(byte b:hash)digest.append(String.format(Locale.US,"%02x",b&255));
        return new Reviewed(json,digest.toString(),profile,captures.length());
    }
}
