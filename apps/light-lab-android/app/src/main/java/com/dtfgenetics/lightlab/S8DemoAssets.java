package com.dtfgenetics.lightlab;

import android.content.res.AssetManager;
import org.json.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Locale;

/** Reads the bundled, hash-pinned demonstration only. No public dataset or bare K can be loaded here. */
final class S8DemoAssets {
    private S8DemoAssets(){}
    static S8SpectralDemo load(AssetManager assets) throws Exception {
        JSONObject registry=new JSONObject(new String(read(assets,"registry.json"),StandardCharsets.UTF_8));
        if(!"thc-registry@1".equals(registry.getString("schema")))throw new IllegalArgumentException("Unknown registry schema");
        JSONArray profiles=registry.getJSONArray("profiles");
        if(profiles.length()!=1)throw new IllegalArgumentException("Expected one demo profile");
        JSONObject p=profiles.getJSONObject(0), dev=p.getJSONObject("device"), raw=p.getJSONObject("raw"), source=p.getJSONObject("spectralSource");
        if(!"samsung-galaxy-s8-cam0".equals(p.getString("id"))||
           !S8ReferenceQualification.isCandidate(dev.getString("manufacturer"),dev.getString("codename"),dev.getString("cameraId"),true)||
           !"RGGB".equals(raw.getString("bayerPattern"))||raw.getInt("whiteLevel")!=1023||raw.getBoolean("verified")||
           !S8SpectralDemo.PROVENANCE.equals(source.getString("provenance"))||
           !p.getJSONObject("absoluteCalibration").getBoolean("required")||p.getJSONObject("absoluteCalibration").getBoolean("hasAbsoluteK"))
            throw new IllegalArgumentException("Registry is not the unqualified S8 demo");
        String path=source.getString("path");
        if(!"spectral/synthetic_phone_rgb.json".equals(path))throw new IllegalArgumentException("Unexpected demo asset");
        byte[] bytes=read(assets,path);
        StringBuilder actual=new StringBuilder(64);
        for(byte v:MessageDigest.getInstance("SHA-256").digest(bytes))actual.append(String.format(Locale.ROOT,"%02x",v&255));
        if(!actual.toString().equals(source.getString("sha256")))throw new IllegalArgumentException("Demo asset SHA-256 mismatch");
        JSONObject j=new JSONObject(new String(bytes,StandardCharsets.UTF_8));
        if(!S8SpectralDemo.PROVENANCE.equals(j.getString("provenance")))throw new IllegalArgumentException("Unrecognized demo provenance");
        JSONArray grid=j.getJSONArray("wavelengthsNm");
        if(grid.length()!=31)throw new IllegalArgumentException("Expected 31 wavelengths");
        int[] nm=new int[31];
        for(int i=0;i<31;i++){
            double v=grid.getDouble(i);if(v!=400+10*i)throw new IllegalArgumentException("Invalid demo grid");
            nm[i]=(int)v;
        }
        return new S8SpectralDemo(nm,channel(j,"r"),channel(j,"g"),channel(j,"b"));
    }
    private static double[] channel(JSONObject j,String name) throws JSONException {
        JSONArray a=j.getJSONArray(name);
        if(a.length()!=31)throw new IllegalArgumentException("Invalid demo channel length");
        double[] values=new double[31];
        for(int i=0;i<31;i++)values[i]=a.getDouble(i);
        return values;
    }
    private static byte[] read(AssetManager assets,String path) throws IOException {
        try(InputStream in=assets.open(path);ByteArrayOutputStream out=new ByteArrayOutputStream()){
            byte[] buffer=new byte[4096];int n;
            while((n=in.read(buffer))!=-1){
                if(out.size()+n>16384)throw new IOException("Demo asset exceeds limit");
                out.write(buffer,0,n);
            }
            return out.toByteArray();
        }
    }
}
