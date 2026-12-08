package com.dtfgenetics.lightlab;

import java.util.ArrayDeque;

/** Relative fixed-ISO diagnostic processing, not a calibrated light meter.
 * Caller verifies Bayer parity alignment and timestamp-matched metadata. */
public final class LiveRawEngine {
    public enum State { OK, TOO_BRIGHT, TOO_DARK, MIXED_RANGE, INVALID_METADATA }
    public static final class Reading {
        public final State state;
        public final double[] mean;
        public final int count;
        public final boolean stable;
        private Reading(State state,double[] mean,int count,boolean stable){
            this.state=state;this.mean=mean;this.count=count;this.stable=stable;
        }
    }
    private final ArrayDeque<double[]> window=new ArrayDeque<>();
    private final int capacity;
    public LiveRawEngine(){this(5);}
    public LiveRawEngine(int capacity){if(capacity<2||capacity>30)throw new IllegalArgumentException("Invalid window");this.capacity=capacity;}
    private int iso=-1, white=-1;
    private long exposure=-1;
    public void reset(){window.clear();iso=-1;white=-1;exposure=-1;}
    private Reading reject(State state){reset();return new Reading(state,null,0,false);}
    public Reading accept(double[] means,double[] clipped,float[] black,int white,long ns,int iso){
        if(means==null||means.length!=4||clipped==null||clipped.length!=4||black==null||black.length!=4||white<1||white>65535||ns<=0||iso<=0)
            return reject(State.INVALID_METADATA);
        boolean bright=false,dark=false;
        double[] values=new double[4];
        for(int i=0;i<4;i++){
            if(!Double.isFinite(means[i])||means[i]<0||means[i]>65535||!Double.isFinite(clipped[i])||clipped[i]<0||clipped[i]>1||!Float.isFinite(black[i])||black[i]<0||black[i]>=white)
                return reject(State.INVALID_METADATA);
            double fraction=(means[i]-black[i])/(white-black[i]);
            bright|=clipped[i]>0||fraction>0.8;
            dark|=fraction<0.01;
            values[i]=(means[i]-black[i])/(ns/1e9);
        }
        if(bright&&dark)return reject(State.MIXED_RANGE);
        if(bright)return reject(State.TOO_BRIGHT);
        if(dark)return reject(State.TOO_DARK);
        if(this.iso!=iso||this.white!=white||this.exposure!=ns)reset();
        this.iso=iso;this.white=white;this.exposure=ns;
        window.addLast(values);
        if(window.size()>capacity)window.removeFirst();
        int n=window.size();
        double[] avg=new double[4];
        boolean stable=n==capacity;
        for(double[] v:window)for(int i=0;i<4;i++)avg[i]+=v[i]/n;
        if(stable)for(int i=0;i<4;i++){
            double ss=0;for(double[] v:window)ss+=Math.pow(v[i]-avg[i],2);
            if(Math.sqrt(ss/(n-1))/avg[i]>0.02)stable=false;
        }
        return new Reading(State.OK,avg,n,stable);
    }
    /** Conservative factor-of-two diagnostic adjustment; never changes ISO. */
    public static long nextExposure(long current,long min,long max,State state){
        if(min<=0||max<min||current<min||current>max)return current;
        if(state==State.TOO_BRIGHT)return Math.max(min,current/2);
        if(state==State.TOO_DARK)return current>max/2?max:current*2;
        return current;
    }
}
