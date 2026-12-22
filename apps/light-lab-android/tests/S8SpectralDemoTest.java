package com.dtfgenetics.lightlab;

import java.nio.*;
import java.util.Arrays;

/** Deterministic JVM test, NOT a real camera or quantum meter result. */
public final class S8SpectralDemoTest {
    private static int checks=0;
    private static void check(boolean ok,String label){if(!ok)throw new AssertionError(label);checks++;}
    private static void near(double a,double b,double tolerance,String label){check(Double.isFinite(a)&&Math.abs(a-b)<=tolerance,label+": "+a+" != "+b);}
    private static final int[] NM=new int[31];
    private static final double[] R={0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.05,0.15,0.35,0.6,0.85,0.95,1.0,0.95,0.85,0.65,0.45,0.25,0.12,0.05},G={0.0,0.0,0.0,0.0,0.0,0.05,0.15,0.35,0.6,0.85,1.0,0.95,0.85,0.7,0.55,0.4,0.28,0.18,0.1,0.06,0.04,0.02,0.01,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0},B={0.35,0.6,0.85,1.0,0.95,0.8,0.6,0.4,0.25,0.15,0.08,0.04,0.02,0.01,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0};
    static {for(int i=0;i<31;i++)NM[i]=400+i*10;}
    private static final S8SpectralDemo DEMO=new S8SpectralDemo(NM,R,G,B);
    private static final float[] BLACK={64,65,66,67};
    private static RawStats.Result frame(int[] signal,boolean brightCenter){
        int w=64,h=48,stride=140;
        ByteBuffer buffer=ByteBuffer.allocate(stride*h).order(ByteOrder.nativeOrder());
        for(int y=0;y<h;y++)for(int x=0;x<w;x++){
            int site=2*(y%2)+x%2;
            int additional=brightCenter&&x>=24&&x<40&&y>=16&&y<32?200:0;
            buffer.putShort(y*stride+2*x,(short)(signal[site]+(int)BLACK[site]+additional));
        }
        return RawStats.analyzeCentered(buffer,w,h,stride,2,1023);
    }
    private static LiveRawEngine.Reading stable(RawStats.Result raw,long ns){
        LiveRawEngine engine=new LiveRawEngine();
        LiveRawEngine.Reading reading=null;
        for(int i=0;i<5;i++)reading=engine.accept(raw.mean,raw.clippedFraction,BLACK,1023,ns,100);
        return reading;
    }
    private static double dot(double[] curve,double[] sp){
        double sum=0;
        for(int i=0;i<31;i++)sum+=curve[i]*sp[i]*((i==0||i==30)?.5:1);
        return sum;
    }
    public static void main(String[] args){
        double[] flat=new double[31];Arrays.fill(flat,1);
        near(RelativePhotonIndex.integrate(NM,flat),1379.2922928034434,1e-8,"flat exact SI known answer");
        double[] peak=new double[31];peak[10]=1;
        near(RelativePhotonIndex.integrate(NM,peak),41.79673614555889,1e-8,"triangular peak");
        S8SpectralDemo.Estimate model=DEMO.reconstruct(dot(R,flat),dot(G,flat),dot(B,flat));
        check(model!=null&&model.acceptable()&&model.relativeResidual<.01,"forward-model residual");
        check(Arrays.stream(model.spectrum()).allMatch(v->Double.isFinite(v)&&v>=0),"nonnegative spectrum");
        S8SpectralDemo.Estimate scaled=DEMO.reconstruct(2*dot(R,flat),2*dot(G,flat),2*dot(B,flat));
        near(scaled.relativePhotonIndex,2*model.relativePhotonIndex,1e-7,"scale homogeneity");
        check(DEMO.reconstruct(Double.NaN,1,1)==null&&DEMO.reconstruct(-1,1,1)==null&&DEMO.reconstruct(0,0,0)==null,"invalid RGB rejected");
        check(S8SpectralDemo.PROVENANCE.equals(model.provenance()),"synthetic provenance");

        // Six exposure settings at constant light: double corrected signal, double exposure.
        // The normalized readings must stay constant, not increase.
        double first=0;
        for(int s=0;s<6;s++){
            int f=1<<s;
            RawStats.Result raw=frame(new int[]{16*f,18*f,20*f,12*f},false);
            LiveRawEngine.Reading reading=stable(raw,1_000_000L*f);
            check(reading.state==LiveRawEngine.State.OK&&reading.stable,"stable exposure step "+s);
            near(reading.mean[0],16000,1e-7,"red normalized");
            near(reading.mean[1],18000,1e-7,"green1 normalized");
            near(reading.mean[2],20000,1e-7,"green2 normalized");
            near(reading.mean[3],12000,1e-7,"blue normalized");
            S8SpectralDemo.Estimate e=DEMO.fromRggb(reading);
            check(e!=null&&e.acceptable(),"end-to-end reconstruction step "+s);
            if(s==0)first=e.relativePhotonIndex;
            else near(e.relativePhotonIndex,first,first*1e-9,"constant-light index");
        }
        // Actual light ramp at fixed exposure, not an exposure ramp.
        for(int s=0;s<6;s++){
            int f=1<<s;
            S8SpectralDemo.Estimate e=DEMO.fromRggb(stable(frame(new int[]{16*f,18*f,20*f,12*f},false),1_000_000L));
            check(e!=null&&e.acceptable(),"fixed exposure light ramp "+s);
            near(e.relativePhotonIndex,first*f,first*f*1e-9,"light ramp "+s);
        }
        check(frame(new int[]{16,18,20,12},true).mean[0]>frame(new int[]{16,18,20,12},false).mean[0],"bright center contributes");
        for(int site=0;site<4;site++){
            int[] signal={100,100,100,100};signal[site]=959-(site);
            RawStats.Result clipped=frame(signal,false);
            check(clipped.clippedFraction[site]>0,"clip parity "+site);
            check(DEMO.fromRggb(stable(clipped,10_000_000L))==null,"clipped Bayer site blocks demo "+site);
        }
        RawStats.Result raw=frame(new int[]{100,100,100,100},false);
        check(DEMO.fromRggb(new LiveRawEngine().accept(raw.mean,raw.clippedFraction,null,1023,10_000_000,100))==null,"missing black rejects");
        check(DEMO.fromRggb(new LiveRawEngine().accept(raw.mean,raw.clippedFraction,BLACK,1023,10_000_000,100))==null,"unsettled reading rejects");
        check(S8ReferenceQualification.supportsDemo("Samsung","dreamlte","0",true,0,1023),"candidate metadata");
        check(!S8ReferenceQualification.supportsDemo("Samsung","dream2lte","0",true,0,1023)&&!S8ReferenceQualification.supportsDemo("Samsung","dreamlte","1",true,0,1023)&&!S8ReferenceQualification.supportsDemo("Samsung","dreamlte","0",true,1,1023)&&!S8ReferenceQualification.supportsDemo("Samsung","dreamlte","0",true,0,4095),"identity/layout mismatch rejected");
        check(!S8ReferenceQualification.absoluteEnabled(),"qualification remains disabled");
        boolean refused=false;
        try{AbsolutePpfdGuard.requireAbsolute(new AbsolutePpfdGuard.CalibrationRecord("synthetic","fp","thc-absolute-calibration@2"),"fp",first);}
        catch(AbsolutePpfdGuard.Unsupported blocked){refused=true;}
        check(refused,"synthetic record cannot authorize absolute PPFD");
        System.out.println("S8 synthetic RAW-to-index checks passed: "+checks);
    }
}
