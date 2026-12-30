package com.dtfgenetics.lightlab;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;

/** Uncalibrated 16-bit RAW mosaic statistics, indexed by pixel parity (00, 01, 10, 11).
 * No demosaic, white balance, inferred gain or absolute light units. */
public final class RawStats {
    private RawStats() {}
    public static final class Result {
        public final double[] mean = new double[4];
        public final double[] clippedFraction = new double[4];
        public final long[] samples = new long[4];
    }
    public static Result analyze(ByteBuffer source, int width, int height, int rowStride, int pixelStride, int white) {
        return analyze(source,width,height,rowStride,pixelStride,white,false);
    }
    /** Demo-only center-weighted Bayer cells; original calibration statistics remain unchanged. */
    public static Result analyzeCentered(ByteBuffer source,int width,int height,int rowStride,int pixelStride,int white){
        return analyze(source,width,height,rowStride,pixelStride,white,true);
    }
    private static Result analyze(ByteBuffer source,int width,int height,int rowStride,int pixelStride,int white,boolean centered) {
        if (source == null || width < 2 || height < 2 || pixelStride < 2 || rowStride < (long)(width-1)*pixelStride+2
                || white < 1 || white > 65535 || (long)(height-1)*rowStride+(long)(width-1)*pixelStride+2 > source.remaining())
            throw new IllegalArgumentException("Invalid RAW16 layout");
        ByteBuffer pixels = source.slice().order(ByteOrder.nativeOrder());
        Result r = new Result();
        long[] clipped = new long[4];
        double[] weights=new double[4];
        // Sample even-aligned 2x2 cells across the image; preserve all four parity sites.
        int step = Math.max(2, ((Math.max(width, height) / 100) + 1) & ~1);
        int x0 = (width / 10) & ~1, y0 = (height / 10) & ~1;
        int x1 = width - x0, y1 = height - y0;
        for (int y=y0; y+1<y1; y+=step) for (int x=x0; x+1<x1; x+=step) {
            double dxn=(x+0.5-(width-1)/2.0)/width, dyn=(y+0.5-(height-1)/2.0)/height;
            double weight=centered?Math.exp(-2.5*(dxn*dxn+dyn*dyn)):1;
            for (int dy=0; dy<2; dy++) for (int dx=0; dx<2; dx++) {
                int site=dy*2+dx;
                int v=Short.toUnsignedInt(pixels.getShort((y+dy)*rowStride+(x+dx)*pixelStride));
                r.samples[site]++;
                r.mean[site]+=v*weight;
                weights[site]+=weight;
                if(v>=white || (centered && v>=.98*white)) clipped[site]++;
            }
        }
        for(int i=0;i<4;i++) {
            if(r.samples[i]==0) throw new IllegalArgumentException("No RAW samples");
            r.mean[i]/=weights[i];
            r.clippedFraction[i]=(double)clipped[i]/r.samples[i];
        }
        return r;
    }
}
