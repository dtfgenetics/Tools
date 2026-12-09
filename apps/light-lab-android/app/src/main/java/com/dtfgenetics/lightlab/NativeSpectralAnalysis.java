package com.dtfgenetics.lightlab;

/** Same exact-SI piecewise-linear spectral photon integration as core.mjs.
 * Instrument-supplied irradiance only; no RGB reconstruction or calibration claim. */
public final class NativeSpectralAnalysis {
    private NativeSpectralAnalysis(){}
    private static final double H=6.62607015e-34,C=299792458,NA=6.02214076e23;
    /** Bound JSON nesting before passing untrusted documents to Android's recursive parser. */
    public static boolean safeJsonDepth(String text){
        if(text==null||text.length()>1_000_000)return false;
        int depth=0;boolean quoted=false,escaped=false;
        for(int i=0;i<text.length();i++){
            char c=text.charAt(i);
            if(quoted){if(escaped)escaped=false;else if(c==92)escaped=true;else if(c==34)quoted=false;continue;}
            if(c==34){quoted=true;continue;}
            if(c=='{'||c=='['){if(++depth>16)return false;}
            else if(c=='}'||c==']'){if(--depth<0)return false;}
            else if(c==39||c=='/'||c=='#')return false; // reject permissive JSON comments/single quotes
        }
        return depth==0&&!quoted&&!escaped;
    }
    public static boolean valid(int[] nm,double[] irradiance){
        if(nm==null||irradiance==null||nm.length!=irradiance.length||nm.length<2||nm.length>671)return false;
        for(int i=0;i<nm.length;i++){
            if(nm[i]<200||nm[i]>1100||(i>0&&nm[i]!=nm[i-1]+1)||!Double.isFinite(irradiance[i])||irradiance[i]<0)return false;
        }
        return true;
    }
    public static Double photonFlux(int[] nm,double[] irradiance,boolean extended){
        if(!valid(nm,irradiance))return null;
        int lo=400,hi=extended?750:700;
        if(nm[0]>lo||nm[nm.length-1]<hi)return null;
        double total=0;
        for(int i=lo-nm[0];i<hi-nm[0];i++){
            double left=nm[i],right=nm[i+1],mid=(left+right)/2;
            total+=(left*irradiance[i]+4*mid*(irradiance[i]/2+irradiance[i+1]/2)+right*irradiance[i+1])/6;
        }
        double value=total*1e-3/(H*C*NA);
        return Double.isFinite(value)?value:null;
    }
}
