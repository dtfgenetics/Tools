package com.dtfgenetics.lightlab;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;

/** Full-array RAW16 spatial means, no demosaic, no absolute measurement units. */
public final class SpatialRawStats {
    public static final class Result {
        public final int tiles,rowStride;
        public final long[] counts;
        public final double[][] means;
        // Null for light mode; NaN for singleton tiles.
        public final double[][] pixelSampleVarianceCounts2;
        public final String rawSha256;
        Result(int tiles,int rowStride,long[] counts,double[][] means,double[][] variance,String hash){this.tiles=tiles;this.rowStride=rowStride;this.counts=counts;this.means=means;this.pixelSampleVarianceCounts2=variance;this.rawSha256=hash;}
    }
    private SpatialRawStats(){}
    public static Result analyze(ByteBuffer source,int w,int h,int stride,int pixelStride,int white,float[] black,int tiles){
        return analyzeInternal(source,w,h,stride,pixelStride,white,black,tiles,false);
    }
    /** Covered sensor experiment: signed residual means after reported black subtraction. */
    public static Result analyzeDark(ByteBuffer source,int w,int h,int stride,int pixelStride,int white,float[] black,int tiles){
        return analyzeInternal(source,w,h,stride,pixelStride,white,black,tiles,true);
    }
    private static Result analyzeInternal(ByteBuffer source,int w,int h,int stride,int pixelStride,int white,float[] black,int tiles,boolean dark){
        long length=(long)(h-1)*stride+2L*w;
        if(source==null||!(tiles==3||tiles==5)||w<tiles*2||h<tiles*2||w>10000||h>10000||w%2!=0||h%2!=0||
          (long)w*h>30_000_000||pixelStride!=2||stride<2*w||stride>2*w+4096||stride%2!=0||length>source.remaining()||white<1||white>65535||
          black==null||black.length!=4)throw new IllegalArgumentException("Unsupported spatial RAW16 layout");
        for(float v:black)if(!Float.isFinite(v)||v<0||v>=white)throw new IllegalArgumentException("Invalid dynamic black");
        ByteBuffer data=source.slice().order(ByteOrder.LITTLE_ENDIAN);data.limit((int)length);
        long[] counts=new long[tiles*tiles];double[][] sums=new double[tiles*tiles][4];
        double[][] runningMean=dark?new double[tiles*tiles][4]:null;
        double[][] m2=dark?new double[tiles*tiles][4]:null;
        int rows=h/2,cols=w/2;
        for(int y=0;y<rows;y++){
            if(Thread.currentThread().isInterrupted())throw new IllegalArgumentException("Spatial analysis interrupted");
            for(int x=0;x<cols;x++){
                int tile=(y*tiles/rows)*tiles+x*tiles/cols;counts[tile]++;
                for(int site=0;site<4;site++){
                    int v=Short.toUnsignedInt(data.getShort((2*y+(site>>1))*stride+(2*x+(site&1))*2));
                    if(v>=white)throw new IllegalArgumentException("Spatial RAW contains saturated pixels");
                    double residual=v-black[site];
                    sums[tile][site]+=residual;
                    if(dark){
                        double delta=residual-runningMean[tile][site];
                        runningMean[tile][site]+=delta/counts[tile];
                        m2[tile][site]+=delta*(residual-runningMean[tile][site]);
                    }
                }
            }
        }
        for(int t=0;t<counts.length;t++)for(int site=0;site<4;site++){
            sums[t][site]/=counts[t];
            if(dark)m2[t][site]=counts[t]>1?Math.max(0,m2[t][site]/(counts[t]-1)):Double.NaN;
            double headroom=sums[t][site]/(white-black[site]);
            if(!Double.isFinite(headroom)||(dark?Math.abs(headroom)>.01:headroom<.01||headroom>.8))throw new IllegalArgumentException(dark?"Covered-sensor residual outside provisional range":"Spatial tile outside provisional signal range");
        }
        try{
            MessageDigest md=MessageDigest.getInstance("SHA-256");md.update(data.duplicate());
            StringBuilder hash=new StringBuilder(64);for(byte v:md.digest()){int a=v&255;hash.append("0123456789abcdef".charAt(a>>4)).append("0123456789abcdef".charAt(a&15));}
            return new Result(tiles,stride,counts,sums,m2,hash.toString());
        }catch(NoSuchAlgorithmException e){throw new IllegalStateException(e);}
    }
}
