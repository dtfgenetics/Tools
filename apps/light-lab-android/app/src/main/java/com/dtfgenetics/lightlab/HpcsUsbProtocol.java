package com.dtfgenetics.lightlab;

import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;

/** HPCS-330P measurement protocol adapted from markchadwick/hpcs330 (MIT).
 * Only identify, PC measurement mode, start, status, fetch and stop commands. */
public final class HpcsUsbProtocol {
    public interface Transport {
        void write(byte[] data,int timeoutMs)throws IOException;
        int read(byte[] data,int timeoutMs)throws IOException;
        boolean cancelled();
    }
    private static final int ADDRESS=0x8c, FETCH=0x13, OFFSET=308;
    private static final int MIN_FRAME=OFFSET+451*4+8, MAX_FRAME=8192;
    private final Transport transport;
    private byte[] pending=new byte[0];
    public HpcsUsbProtocol(Transport transport){this.transport=transport;}
    private static byte[] command(int... args){byte[] b=new byte[args.length+1];b[0]=(byte)ADDRESS;for(int i=0;i<args.length;i++)b[i+1]=(byte)args[i];return b;}
    private static long deadline(int ms){return System.nanoTime()+ms*1_000_000L;}
    private byte[] readExact(int count,long until)throws IOException{
        byte[] result=new byte[count];int at=0;
        while(at<count){
            if(transport.cancelled())throw new IOException("Capture interrupted");
            long left=(until-System.nanoTime())/1_000_000L;if(left<=0)throw new IOException("USB response timed out");
            if(pending.length==0){
                byte[] next=new byte[4096];int n=transport.read(next,(int)Math.min(left,250));
                if(n<0||n>next.length)throw new IOException("Invalid serial read");
                if(n==0)continue;pending=Arrays.copyOf(next,n);
            }
            int n=Math.min(count-at,pending.length);System.arraycopy(pending,0,result,at,n);at+=n;pending=Arrays.copyOfRange(pending,n,pending.length);
        }
        return result;
    }
    private void send(int... args)throws IOException{
        if(transport.cancelled())throw new IOException("Capture interrupted");
        if(pending.length!=0)throw new IOException("Unexpected trailing response bytes");
        transport.write(command(args),1000);
    }
    private static void header(byte[] b,int cmd)throws IOException{
        if(b.length<2||(b[0]&255)!=ADDRESS||(b[1]&255)!=cmd)throw new IOException("Unexpected instrument response");
    }
    private byte[] reply(int cmd,int count,int... args)throws IOException{
        int[] full=new int[args.length+1];full[0]=cmd;System.arraycopy(args,0,full,1,args.length);send(full);
        byte[] b=readExact(count,deadline(2500));header(b,cmd);return b;
    }
    public Result measure()throws Exception{
        byte[] identity=reply(0,16);
        if(!"HPCS-330P".equals(model(identity,2)))throw new IOException("Only HPCS-330P supported");
        boolean entered=false;
        try{
            entered=true;reply(0x0e,2,2);
            Thread.sleep(100);reply(5,7);
            long until=deadline(10000);
            boolean ready=false;
            while(System.nanoTime()<until){
                byte[] state=reply(3,9);
                if(state[3]==1){ready=true;break;}
                Thread.sleep(50);
            }
            if(!ready)throw new IOException("Instrument did not become ready");
            send(FETCH);long receive=deadline(5000);
            byte[] h=readExact(4,receive);header(h,FETCH);
            int size=4+((h[2]&255)<<8)+(h[3]&255);
            if(size<MIN_FRAME||size>MAX_FRAME)throw new IOException("Invalid frame length");
            byte[] raw=Arrays.copyOf(h,size);System.arraycopy(readExact(size-4,receive),0,raw,4,size-4);
            if(pending.length!=0)throw new IOException("Excess frame bytes");
            return decode(raw);
        }finally{
            if(entered){
                // Best effort stop even if the read was cancelled or malformed. Never write calibration/settings.
                pending=new byte[0];
                transport.write(command(0x25),1000);
            }
        }
    }
    private static String model(byte[] b,int offset){
        int end=offset;while(end<offset+10&&b[end]!=0)end++;
        return new String(b,offset,end-offset,StandardCharsets.US_ASCII);
    }
    public static final class Result {
        public final double reportedPPFD,reportedLux,integrationMs,ppfd,eppfd;
        public final String frameSha256;
        private final double[] samples;
        Result(double p,double l,double integration,double[] s,String hash){
            reportedPPFD=p;reportedLux=l;integrationMs=integration;samples=s;frameSha256=hash;
            int[] wavelengths=new int[451];for(int i=0;i<wavelengths.length;i++)wavelengths[i]=350+i;
            Double p400=NativeSpectralAnalysis.photonFlux(wavelengths,s,false),p750=NativeSpectralAnalysis.photonFlux(wavelengths,s,true);
            if(p400==null||p750==null)throw new IllegalArgumentException("Invalid spectral integral");
            ppfd=p400;eppfd=p750;
        }
        public double at(int nm){if(nm<350||nm>800)throw new IllegalArgumentException("Wavelength outside measured range");return samples[nm-350];}
    }
    public static Result decode(byte[] b)throws Exception{
        if(b==null||b.length<MIN_FRAME||b.length>MAX_FRAME)throw new IOException("Invalid spectral frame size");
        header(b,FETCH);if(4+((b[2]&255)<<8)+(b[3]&255)!=b.length||!"HPCS-330P".equals(model(b,4)))throw new IOException("Wrong frame identity or length");
        ByteBuffer f=ByteBuffer.wrap(b).order(ByteOrder.LITTLE_ENDIAN);
        if(f.getFloat(b.length-8)!=350||f.getFloat(b.length-4)!=800)throw new IOException("Unsupported wavelength grid");
        double p=f.getFloat(44),l=f.getFloat(100),integration=f.getFloat(272);
        if(!valid(p)||!valid(l)||!valid(integration)||integration<=0)throw new IOException("Invalid instrument metadata");
        double[] s=new double[451];for(int i=0;i<s.length;i++){double v=f.getFloat(OFFSET+4*i);if(!valid(v))throw new IOException("Invalid spectral sample");s[i]=v/1000;}
        StringBuilder hash=new StringBuilder();for(byte x:MessageDigest.getInstance("SHA-256").digest(b))hash.append(String.format(java.util.Locale.ROOT,"%02x",x&255));
        return new Result(p,l,integration,s,hash.toString());
    }
    private static boolean valid(double v){return Double.isFinite(v)&&v>=0;}
}
