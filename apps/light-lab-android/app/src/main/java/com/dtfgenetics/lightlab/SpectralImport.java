package com.dtfgenetics.lightlab;

import org.json.*;
import java.io.*;
import java.nio.*;
import java.nio.charset.*;
import java.util.Locale;

final class SpectralImport {
    static final int LIMIT=1_000_000;
    static final class Result {
        final String source,instrument,digest;
        final int[] nm;final double[] values;
        final Double ppfd,eppfd,reportedPPFD;
        Result(String source,String instrument,String digest,int[] nm,double[] values,Double reported){
            this.source=source;this.instrument=instrument;this.digest=digest;this.nm=nm;this.values=values;reportedPPFD=reported;
            ppfd=NativeSpectralAnalysis.photonFlux(nm,values,false);eppfd=NativeSpectralAnalysis.photonFlux(nm,values,true);
        }
        String summary(){
            return "Imported instrument-reported spectrum (not certified)\n"+instrument+" · "+source+"\n"+nm[0]+"–"+nm[nm.length-1]+" nm · "+nm.length+" samples\nPPFD: "+format(ppfd)+"\nePPFD: "+format(eppfd)+(reportedPPFD==null?"":"\nInstrument-reported PPFD: "+format(reportedPPFD))+"\nNo CCT or lux derived; no verified calibration. Missing wavelengths are not extrapolated.";
        }
        private static String format(Double v){return v==null?"unavailable":String.format(Locale.US,"%.3f µmol/m²/s",v);}
    }
    static Result read(InputStream input)throws Exception{
        if(input==null)throw new IOException("File unavailable");
        ByteArrayOutputStream bytes=new ByteArrayOutputStream();
        byte[] buffer=new byte[8192];int n;
        while((n=input.read(buffer))!=-1){
            if(n<=0||bytes.size()+n>LIMIT)throw new IOException("Invalid stream or file exceeds 1 MB");
            bytes.write(buffer,0,n);
        }
        String content=StandardCharsets.UTF_8.newDecoder().onMalformedInput(CodingErrorAction.REPORT).onUnmappableCharacter(CodingErrorAction.REPORT).decode(ByteBuffer.wrap(bytes.toByteArray())).toString();
        if(!NativeSpectralAnalysis.safeJsonDepth(content))throw new IllegalArgumentException("Invalid or deeply nested JSON");
        JSONTokener tokener=new JSONTokener(content);
        Object object=tokener.nextValue();
        if(!(object instanceof JSONObject)||tokener.nextClean()!=0)throw new IllegalArgumentException("Expected one JSON object");
        return parse((JSONObject)object);
    }
    static Result parse(JSONObject j)throws Exception{
        String schema=j.getString("schema"),source=j.getString("source");
        boolean usb="thc-light-external-spectrum@1".equals(schema)&&"hpcs330-usb-frame".equals(source);
        boolean ble="thc-light-ble-spectrum@1".equals(schema)&&"hpcs-ble-result-frame".equals(source);
        if((!usb&&!ble)||!"instrument-reported-not-certified".equals(j.getString("status"))||!"W/m2/nm".equals(j.getString("units")))throw new IllegalArgumentException("Unsupported external spectrum format or units");
        String digest=j.getString("frameSha256");
        if(!digest.matches("[0-9a-f]{64}"))throw new IllegalArgumentException("Invalid source frame identity");
        String instrument=j.has("instrument")?j.getString("instrument"):"Unknown offline instrument";
        if((usb&&!"HPCS-330P".equals(instrument))||(ble&&j.has("instrument")&&!"HPCS310P".equals(instrument)&&!"HPCS330P".equals(instrument)))throw new IllegalArgumentException("Unsupported instrument");
        if(usb||j.has("integrationMs")){double ms=number(j,"integrationMs");if(ms<=0)throw new IllegalArgumentException("Invalid integration time");}
        JSONArray samples=j.getJSONArray("samples");
        int count=samples.length();if(count<2||count>671)throw new IllegalArgumentException("Invalid sample count");
        int[] nm=new int[count];double[] v=new double[count];
        for(int i=0;i<count;i++){
            JSONObject s=samples.getJSONObject(i);double w=number(s,"nm");
            if(w!=Math.rint(w)||w<200||w>1100)throw new IllegalArgumentException("Invalid wavelength");
            nm[i]=(int)w;v[i]=number(s,"wattsPerM2PerNm");
        }
        if(!NativeSpectralAnalysis.valid(nm,v)||(usb&&(count!=451||nm[0]!=350||nm[count-1]!=800)))throw new IllegalArgumentException("Unsupported spectral grid or negative irradiance");
        Double reported=null;
        if(usb){JSONObject r=j.getJSONObject("reported");reported=number(r,"ppfd");if(reported<0||number(r,"lux")<0)throw new IllegalArgumentException("Invalid instrument-reported values");}
        return new Result(source,instrument,digest,nm,v,reported);
    }
    private static double number(JSONObject j,String key)throws Exception{
        Object v=j.get(key);if(!(v instanceof Number)||!Double.isFinite(((Number)v).doubleValue()))throw new IllegalArgumentException("Invalid numeric "+key);
        return ((Number)v).doubleValue();
    }
}
