package com.dtfgenetics.lightlab;

/** Demonstration ONLY: a nonnegative, smooth RGB inverse using synthetic sensitivity.
 * No radiometric profile, absolute irradiance, spectral accuracy or device accuracy claim. */
public final class S8SpectralDemo {
    public static final String PROVENANCE="SYNTHETIC_FIXTURE";
    private static final int N=31;
    private static final double LAMBDA=0.002;
    private final int[] nm;
    private final double[][] a;
    private final double step;

    public S8SpectralDemo(int[] wavelengths,double[] r,double[] g,double[] b) {
        if(wavelengths==null||wavelengths.length!=N)throw new IllegalArgumentException("Expected 31 wavelengths");
        nm=wavelengths.clone();
        a=new double[3][N];
        double norm2=0;
        double[][] curves={r,g,b};
        for(int c=0;c<3;c++){
            if(curves[c]==null||curves[c].length!=N)throw new IllegalArgumentException("Invalid sensitivity channel");
            double max=0;
            for(int j=0;j<N;j++){
                if(nm[j]!=400+10*j)throw new IllegalArgumentException("Invalid demonstration wavelength grid");
                double v=curves[c][j];
                if(!Double.isFinite(v)||v<0||v>1)throw new IllegalArgumentException("Invalid synthetic sensitivity");
                max=Math.max(max,v);
                // Common 10 nm scale factored out, endpoint weights retained.
                a[c][j]=v*((j==0||j==N-1)?0.5:1);
                norm2+=a[c][j]*a[c][j];
            }
            if(Math.abs(max-1)>1e-9)throw new IllegalArgumentException("Synthetic sensitivity must have peak 1");
        }
        // Frobenius norm bounds spectral norm; first-difference penalty <= 4 lambda.
        step=1/(norm2+4*LAMBDA);
    }

    public static final class Estimate {
        public final double relativePhotonIndex, relativeResidual;
        private final double[] spectrum;
        private Estimate(double index,double residual,double[] spectrum){
            relativePhotonIndex=index;relativeResidual=residual;this.spectrum=spectrum.clone();
        }
        public double[] spectrum(){return spectrum.clone();}
        public boolean acceptable(){return relativeResidual<=0.05;}
        public String provenance(){return PROVENANCE;}
    }

    /** Android RGGB parity order. No white balance, luma weighting or ISO gain assumption. */
    public Estimate fromRggb(LiveRawEngine.Reading reading){
        if(reading==null||reading.state!=LiveRawEngine.State.OK||!reading.stable||reading.mean==null||reading.mean.length!=4)return null;
        return reconstruct(reading.mean[0],reading.mean[1]/2+reading.mean[2]/2,reading.mean[3]);
    }

    /** Scale-normalized projected gradient for ||Ax-y||² + lambda ||Dx||².
     * Restoring input scale makes the arbitrary index homogeneous in signal.
     * This inverse is underdetermined; smoothness is a prior, not measured evidence. */
    public Estimate reconstruct(double r,double g,double b){
        double[] target={r,g,b};
        for(double v:target)if(!Double.isFinite(v)||v<0)return null;
        double scale=Math.max(r,Math.max(g,b));
        if(scale<=0)return null;
        for(int c=0;c<3;c++)target[c]/=scale;
        double[] x=new double[N], residual=new double[3], grad=new double[N];
        for(int iteration=0;iteration<1800;iteration++){
            for(int c=0;c<3;c++){
                double sum=0;
                for(int j=0;j<N;j++)sum+=a[c][j]*x[j];
                residual[c]=sum-target[c];
            }
            for(int j=0;j<N;j++){
                double smooth=0;
                if(j>0)smooth+=x[j]-x[j-1];
                if(j+1<N)smooth+=x[j]-x[j+1];
                grad[j]=LAMBDA*smooth;
                for(int c=0;c<3;c++)grad[j]+=a[c][j]*residual[c];
            }
            double change=0;
            for(int j=0;j<N;j++){
                double next=Math.max(0,x[j]-step*grad[j]);
                change=Math.max(change,Math.abs(next-x[j]));
                x[j]=next;
            }
            if(change<1e-9)break;
        }
        double err2=0, target2=0;
        for(int c=0;c<3;c++){
            double sum=0;
            for(int j=0;j<N;j++)sum+=a[c][j]*x[j];
            err2+=Math.pow(sum-target[c],2);
            target2+=target[c]*target[c];
        }
        double relativeResidual=Math.sqrt(err2/target2);
        for(int j=0;j<N;j++)x[j]*=scale;
        Double index=RelativePhotonIndex.integrate(nm,x);
        if(index==null||!Double.isFinite(relativeResidual)||index<=0)return null;
        return new Estimate(index,relativeResidual,x);
    }
}
