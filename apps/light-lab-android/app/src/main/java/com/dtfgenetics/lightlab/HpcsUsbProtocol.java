package com.dtfgenetics.lightlab;

import java.io.*;
import java.nio.*;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.function.BooleanSupplier;

/** HPCS-330P USB measurement sequence adapted from MIT markchadwick/hpcs330. */
public final class HpcsUsbProtocol {
    public interface Port {int read(byte[] dest,int timeoutMs)throws IOException;void write(byte[] bytes,int timeoutMs)throws IOException;}
    private final Port port;
    private final BooleanSupplier cancelled;
    private final byte[] buffer=new byte[4096];
    private int cursor,end;
    public HpcsUsbProtocol(Port port,BooleanSupplier cancelled){this.port=port;this.cancelled=cancelled;}
    private void check()throws IOException{if(cancelled.getAsBoolean())throw new InterruptedIOException("Capture interrupted");}
    private byte[] readExact(int count,long deadline)throws IOException{
        byte[] result=new byte[count];int offset=0;
        while(offset<count){
            check();long remaining=(deadline-System.nanoTime())/1_000_000L;
            if(remaining<=0)throw new IOException("Instrument reply timed out");
            if(cursor==end){cursor=0;end=port.read(buffer,(int)Math.min(250,remaining));if(end<0||end>buffer.length)throw new IOException("Invalid USB read");if(end==0)continue;}
            int n=Math.min(count-offset,end-cursor);System.arraycopy(buffer,cursor,result,offset,n);cursor+=n;offset+=n;
        }
        return result;
    }
    private void send(int command,int... args)throws IOException{
        check();if(cursor!=end)throw new IOException("Unexpected extra response bytes");
        byte[] bytes=new byte[2+args.length];bytes[0]=(byte)0x8c;bytes[1]=(byte)command;
        for(int i=0;i<args.length;i++)bytes[i+2]=(byte)args[i];
        port.write(bytes,1000);
    }
    private static void header(byte[] bytes,int command)throws IOException{
        if(bytes.length<2||(bytes[0]&255)!=0x8c||(bytes[1]&255)!=command)throw new IOException("Unexpected response header");
    }
    private byte[] command(int code,int length,int... args)throws IOException{
        send(code,args);byte[] b=readExact(length,System.nanoTime()+2_000_000_000L);header(b,code);return b;
    }
    private static String model(byte[] b,int offset){
        int end=offset;while(end<offset+10&&b[end]!=0)end++;
        return new String(b,offset,end-offset,StandardCharsets.US_ASCII);
    }
    public byte[] capture()throws IOException{
        byte[] identity=command(0,16);
        if(!"HPCS-330P".equals(model(identity,2)))throw new IOException("Selected device is not HPCS-330P");
        boolean entered=false;
        try{
            entered=true;command(0x0e,2,2); // transient PC test mode only
            command(5,7);
            long deadline=System.nanoTime()+10_000_000_000L;
            while(true){
                check();if(System.nanoTime()>=deadline)throw new IOException("Instrument not ready");
                byte[] status=command(3,9);if(status[3]==1)break;
                try{Thread.sleep(50);}catch(InterruptedException e){Thread.currentThread().interrupt();throw new InterruptedIOException("Interrupted");}
            }
            send(0x13);
            long fetchDeadline=System.nanoTime()+5_000_000_000L;
            byte[] h=readExact(4,fetchDeadline);header(h,0x13);
            int count=((h[2]&255)<<8)|(h[3]&255);
            if(count<308+451*4+8-4||count>8192-4)throw new IOException("Unsupported response size");
            byte[] data=readExact(count,fetchDeadline);
            if(cursor!=end)throw new IOException("Unexpected trailing frame bytes");
            byte[] frame=Arrays.copyOf(h,count+4);System.arraycopy(data,0,frame,4,count);
            decode(frame);return frame;
        }finally{
            if(entered)try{port.write(new byte[]{(byte)0x8c,0x25},1000);}catch(IOException ignored){}
        }
    }
    public static final class Spectrum {
        public final int[] nm;public final double[] irradiance;
        public final double ppfd,lux,integrationMs;
        Spectrum(int[] nm,double[] irradiance,double ppfd,double lux,double integrationMs){this.nm=nm;this.irradiance=irradiance;this.ppfd=ppfd;this.lux=lux;this.integrationMs=integrationMs;}
    }
    public static Spectrum decode(byte[] frame)throws IOException{
        if(frame==null||frame.length<308+451*4+8||frame.length>8192)throw new IOException("Invalid frame length");
        header(frame,0x13);int declared=((frame[2]&255)<<8)|(frame[3]&255);
        if(declared+4!=frame.length||!"HPCS-330P".equals(model(frame,4)))throw new IOException("Wrong frame size or model");
        ByteBuffer b=ByteBuffer.wrap(frame).order(ByteOrder.LITTLE_ENDIAN);
        if(b.getFloat(frame.length-8)!=350||b.getFloat(frame.length-4)!=800)throw new IOException("Unexpected spectral range");
        int[] nm=new int[451];double[] values=new double[451];
        for(int i=0;i<451;i++){nm[i]=350+i;values[i]=b.getFloat(308+4*i)/1000.0;}
        double ppfd=b.getFloat(44),lux=b.getFloat(100),ms=b.getFloat(272);
        if(!NativeSpectralAnalysis.valid(nm,values)||!Double.isFinite(ppfd)||ppfd<0||!Double.isFinite(lux)||lux<0||!Double.isFinite(ms)||ms<=0)throw new IOException("Invalid reported spectrum or metrics");
        return new Spectrum(nm,values,ppfd,lux,ms);
    }
}
