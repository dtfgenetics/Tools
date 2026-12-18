package com.dtfgenetics.lightlab;

/** Relative spectral index only. Never exposes absolute PPFD. */
public final class RelativePhotonIndex {
    private RelativePhotonIndex() {}
    public static Double integrate(int[] nm, double[] relative) {
        if (nm == null || relative == null || nm.length != relative.length || nm.length < 2 || nm.length > 671) return null;
        if (nm[0] > 400 || nm[nm.length-1] < 700) return null;
        for (int i=0;i<nm.length;i++) {
            if (nm[i]<200 || nm[i]>1100 || !Double.isFinite(relative[i]) || relative[i]<0 || (i>0 && nm[i]<=nm[i-1])) return null;
        }
        double[] grid = new double[301];
        int j=0;
        for (int i=0;i<grid.length;i++) {
            int w=400+i;
            while (j+1<nm.length-1 && nm[j+1]<w) j++;
            if (nm[j+1]-nm[j]>10) return null;
            double t=(double)(w-nm[j])/(nm[j+1]-nm[j]);
            grid[i]=relative[j]*(1-t)+relative[j+1]*t;
        }
        int[] wavelengths=new int[301];
        for(int i=0;i<301;i++) wavelengths[i]=400+i;
        return NativeSpectralAnalysis.photonFlux(wavelengths,grid,false);
    }
}
