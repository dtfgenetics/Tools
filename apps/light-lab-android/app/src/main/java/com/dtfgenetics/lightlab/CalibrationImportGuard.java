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
        // RawStats samples the central even-aligned 2x2 cells, not every full-array pixel.
        int step=Math.max(2,((Math.max(w,h)/100)+1)&~1);
        int x0=(w/10)&~1,y0=(h/10)&~1,x1=w-x0,y1=h-y0;
        long nx=x1-x0<2?0:1L+(x1-x0-2)/step;
        long ny=y1-y0<2?0:1L+(y1-y0-2)/step;
        long expected=nx*ny;
        return expected>0&&counts[0]==expected&&counts[1]==expected&&counts[2]==expected&&counts[3]==expected;
    }
    public static boolean validSettings(int requestedIso,int actualIso,long requestedNs,long actualNs){
        return requestedIso>0&&requestedIso==actualIso&&requestedNs>0&&requestedNs<=500_000_000L&&requestedNs%1000==0&&actualNs>0&&Math.abs((double)actualNs-requestedNs)<=.02*requestedNs;
    }
    public static boolean validTimestamp(String ts,long previous){
        if(ts==null||!ts.matches("0|[1-9][0-9]{0,18}"))return false;
        try{return Long.parseLong(ts)>previous;}catch(NumberFormatException e){return false;}
    }
}
