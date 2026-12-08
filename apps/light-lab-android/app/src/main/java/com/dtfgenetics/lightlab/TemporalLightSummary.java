package com.dtfgenetics.lightlab;

import java.util.Arrays;

/** Frame-averaged temporal diagnostics. Never a physical flicker measurement. */
public final class TemporalLightSummary {
    public final int frames;
    public final double durationSeconds, sampleRateHz, intervalDeviationPercent, combinedCvPercent;
    public final double[] modulationPercent;
    public final String frequencyReason;
    public final Double sampledHz, fitR2;
    private TemporalLightSummary(int n,double duration,double rate,double jitter,double cv,double[] modulation,String reason,Double hz,Double fit){
        frames=n;durationSeconds=duration;sampleRateHz=rate;intervalDeviationPercent=jitter;
        combinedCvPercent=cv;modulationPercent=modulation.clone();frequencyReason=reason;sampledHz=hz;fitR2=fit;
    }
    private static double mean(double[] x){double sum=0;for(double v:x)sum+=v/x.length;return sum;}
    public static TemporalLightSummary analyze(long[] timestamps,double[][] signals,long exposureNs){
        if(timestamps==null||signals==null||timestamps.length!=signals.length||timestamps.length<10||timestamps.length>100||exposureNs<=0||timestamps[0]<0)return null;
        int n=timestamps.length;double[] t=new double[n],dt=new double[n-1],combined=new double[n],mod=new double[4];
        for(int i=0;i<n;i++){
            if(i>0&&timestamps[i]<=timestamps[i-1]||signals[i]==null||signals[i].length!=4)return null;
            t[i]=(timestamps[i]-timestamps[0])/1e9;
            if(i>0)dt[i-1]=t[i]-t[i-1];
            for(double v:signals[i])if(!Double.isFinite(v)||v<=0||v>65535e9)return null;
        }
        double duration=t[n-1];if(duration<=0||duration>60)return null;
        double[] sorted=dt.clone();Arrays.sort(sorted);
        int mid=sorted.length/2;double interval=sorted.length%2==1?sorted[mid]:(sorted[mid-1]+sorted[mid])/2;
        if(interval<=0||!Double.isFinite(interval))return null;
        double jitter=0;for(double v:dt)jitter=Math.max(jitter,Math.abs(v/interval-1));
        for(int site=0;site<4;site++){
            double[] values=new double[n];for(int i=0;i<n;i++)values[i]=signals[i][site];
            double m=mean(values),lo=Double.POSITIVE_INFINITY,hi=0;
            for(int i=0;i<n;i++){double v=values[i]/m;lo=Math.min(lo,v);hi=Math.max(hi,v);combined[i]+=v/4;}
            mod[site]=100*(hi-lo)/(hi+lo);
        }
        double center=mean(combined),sum=0,energy=0;
        double[] y=new double[n];for(int i=0;i<n;i++){sum+=Math.pow(combined[i]-1,2);y[i]=combined[i]-center;energy+=y[i]*y[i];}
        double cv=Math.sqrt(sum/(n-1))*100,lower=3/duration,upper=Math.min(.4/interval,.25/(exposureNs/1e9));
        String reason;Double hz=null,fit=null;
        if(n<32)reason="insufficient-samples";
        else if(jitter>.05)reason="irregular-cadence";
        else if(lower>=upper)reason="insufficient-resolvable-band";
        else if(cv<2||energy<=0)reason="low-observed-variation";
        else{
            double step=1/(4*duration),best=-1,bestHz=0;
            for(int k=0;k<=Math.floor((upper-lower)/step);k++){
                double f=lower+k*step;double[] c=new double[n],s=new double[n];
                for(int i=0;i<n;i++){c[i]=Math.cos(2*Math.PI*f*t[i]);s[i]=Math.sin(2*Math.PI*f*t[i]);}
                double cm=mean(c),sm=mean(s),cc=0,sc=0,ss=0,cy=0,sy=0;
                for(int i=0;i<n;i++){double a=c[i]-cm,b=s[i]-sm;cc+=a*a;sc+=a*b;ss+=b*b;cy+=a*y[i];sy+=b*y[i];}
                double det=cc*ss-sc*sc;if(det<=1e-10)continue;
                double a=(cy*ss-sy*sc)/det,b=(sy*cc-cy*sc)/det;
                double r=Math.max(0,Math.min(1,(a*cy+b*sy)/energy));
                if(r>best){best=r;bestHz=f;}
            }
            if(best<.8)reason="no-strong-sampled-periodicity";
            else if(bestHz<=lower+step||bestHz>=upper-step)reason="candidate-near-band-edge";
            else{reason="sampled-periodicity-only";hz=bestHz;fit=best;}
        }
        return new TemporalLightSummary(n,duration,1/interval,jitter*100,cv,mod,reason,hz,fit);
    }
}
