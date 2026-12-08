package com.dtfgenetics.lightlab;
import java.util.UUID;
public final class CalibrationImportGuard {
    public static final int LIMIT=1_000_000;
    private CalibrationImportGuard(){}
    public static boolean validId(String id){
        if(id==null||id.length()!=36)return false;
        try{return UUID.fromString(id).toString().equals(id);}catch(IllegalArgumentException e){return false;}
    }
    public static boolean validLayout(int w,int h,int cfa,long[] counts){
        if(w<2||h<2||(long)w*h>30_000_000||cfa<0||cfa>3||counts==null||counts.length!=4)return false;
        long a=(w+1L)/2,b=w/2L,c=(h+1L)/2,d=h/2L;
        return counts[0]==a*c&&counts[1]==b*c&&counts[2]==a*d&&counts[3]==b*d;
    }
    public static boolean validSettings(int requestedIso,int actualIso,long requestedNs,long actualNs){
        return requestedIso>0&&requestedIso==actualIso&&requestedNs>0&&requestedNs<=500_000_000L&&requestedNs%1000==0&&actualNs>0&&Math.abs((double)actualNs-requestedNs)<=.02*requestedNs;
    }
    public static boolean validTimestamp(String ts,long previous){
        if(ts==null||!ts.matches("0|[1-9][0-9]{0,18}"))return false;
        try{return Long.parseLong(ts)>previous;}catch(NumberFormatException e){return false;}
    }
}
