package com.dtfgenetics.lightlab;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;

/** Two aligned covered-sensor frames. One bounded compact pixel array, never exported. */
public final class DarkPairStats {
    public static final long MAX_PIXELS=16_000_000L;
    private DarkPairStats(){}
    public static boolean fits(int w,int h,long heapLimit){
        long n=(long)w*h;
        return w>0&&h>0&&n<=MAX_PIXELS&&n*2<=heapLimit/8;
    }
    public static final class First {
        private final short[] pixels;
        final int width,height,stride,white,tiles,iso;
        final long exposure,timestamp;
        final float[] black;
        final String hash;
        private First(short[] pixels,int w,int h,int stride,int white,int tiles,int iso,long exposure,long timestamp,float[] black,String hash){
            this.pixels=pixels;width=w;height=h;this.stride=stride;this.white=white;this.tiles=tiles;this.iso=iso;
            this.exposure=exposure;this.timestamp=timestamp;this.black=black.clone();this.hash=hash;
        }
    }
    public static final class Result {
        public final long[] counts;
        public final double[][] shift,temporalSd;
        private Result(long[] c,double[][] s,double[][] d){counts=c;shift=s;temporalSd=d;}
    }
    private static ByteBuffer checked(ByteBuffer source,int w,int h,int stride,int pixelStride,int white,float[] black,int tiles){
        long length=(long)(h-1)*stride+2L*w;
        if(source==null||!(tiles==3||tiles==5)||w<2*tiles||h<2*tiles||w%2!=0||h%2!=0||w>10000||h>10000||
           (long)w*h>MAX_PIXELS||pixelStride!=2||stride<2*w||stride>2*w+4096||stride%2!=0||
           length>source.remaining()||white<1||white>65535||black==null||black.length!=4)throw new IllegalArgumentException("Invalid dark pair layout");
        for(float v:black)if(!Float.isFinite(v)||v<0||v>=white)throw new IllegalArgumentException("Invalid dark pair black level");
        return source.slice().order(ByteOrder.LITTLE_ENDIAN);
    }
    public static First snapshot(ByteBuffer source,int w,int h,int stride,int pixelStride,int white,float[] black,int tiles,int iso,long exposure,long timestamp,String hash,long heapLimit){
        if(!fits(w,h,heapLimit)||iso<=0||exposure<=0||timestamp<0||hash==null||!hash.matches("[0-9a-f]{64}"))throw new IllegalArgumentException("Dark pair exceeds memory budget or invalid metadata");
        ByteBuffer data=checked(source,w,h,stride,pixelStride,white,black,tiles);
        short[] pixels=new short[w*h];
        for(int y=0;y<h;y++){
            if(Thread.currentThread().isInterrupted())throw new IllegalArgumentException("Dark pair interrupted");
            for(int x=0;x<w;x++){
                short v=data.getShort(y*stride+x*2);
                if(Short.toUnsignedInt(v)>=white)throw new IllegalArgumentException("Dark pair saturated");
                pixels[y*w+x]=v;
            }
        }
        return new First(pixels,w,h,stride,white,tiles,iso,exposure,timestamp,black,hash);
    }
    public static Result compare(First a,ByteBuffer source,int w,int h,int stride,int pixelStride,int white,float[] black,int tiles,int iso,long exposure,long timestamp,String hash){
        if(a==null||a.width!=w||a.height!=h||a.stride!=stride||a.white!=white||a.tiles!=tiles||a.iso!=iso||a.exposure!=exposure||
           timestamp<=a.timestamp||hash==null||!hash.matches("[0-9a-f]{64}")||a.hash.equals(hash))throw new IllegalArgumentException("Dark pair settings or frame identity changed");
        ByteBuffer data=checked(source,w,h,stride,pixelStride,white,black,tiles);
        long[] count=new long[tiles*tiles];double[][] mean=new double[count.length][4],m2=new double[count.length][4];
        int rows=h/2,cols=w/2;
        for(int cy=0;cy<rows;cy++){
            if(Thread.currentThread().isInterrupted())throw new IllegalArgumentException("Dark pair interrupted");
            for(int cx=0;cx<cols;cx++){
                int tile=(cy*tiles/rows)*tiles+cx*tiles/cols;count[tile]++;
                for(int s=0;s<4;s++){
                    int y=2*cy+(s>>1),x=2*cx+(s&1);
                    int v=Short.toUnsignedInt(data.getShort(y*stride+2*x));
                    if(v>=white)throw new IllegalArgumentException("Dark pair saturated");
                    double d=(double)(v-black[s])-(double)(Short.toUnsignedInt(a.pixels[y*w+x])-a.black[s]);
                    double delta=d-mean[tile][s];mean[tile][s]+=delta/count[tile];m2[tile][s]+=delta*(d-mean[tile][s]);
                }
            }
        }
        for(int i=0;i<count.length;i++)for(int s=0;s<4;s++)
            m2[i][s]=count[i]>1?Math.sqrt(Math.max(0,m2[i][s])/(2*(count[i]-1))):Double.NaN;
        return new Result(count,mean,m2);
    }
}
