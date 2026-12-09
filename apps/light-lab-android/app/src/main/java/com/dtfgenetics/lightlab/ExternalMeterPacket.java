package com.dtfgenetics.lightlab;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;

/** Open THC external-meter protocol v1, not a vendor protocol or calibration certificate. */
public final class ExternalMeterPacket {
    public static final String SERVICE="a1892c20-5f10-4c12-ae9d-8e24c4200010";
    public static final String READING="a1892c20-5f10-4c12-ae9d-8e24c4200011";
    public final String basis;
    public final long sequence, ageMillis;
    public final double value;
    private ExternalMeterPacket(String basis,long sequence,long ageMillis,double value){
        this.basis=basis;this.sequence=sequence;this.ageMillis=ageMillis;this.value=value;
    }
    public static ExternalMeterPacket decode(byte[] bytes){
        if(bytes==null||bytes.length!=16)return null;
        ByteBuffer b=ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN);
        int version=b.get()&255,type=b.get()&255,flags=b.get()&255,reserved=b.get()&255;
        long seq=Integer.toUnsignedLong(b.getInt()),milli=Integer.toUnsignedLong(b.getInt()),age=Integer.toUnsignedLong(b.getInt());
        String basis=type==1?"ppfd":type==2?"eppfd":type==3?"lux":null;
        if(version!=1||basis==null||flags!=1||reserved!=0||age>1500||milli>(type==3?200_000_000L:20_000_000L))return null;
        return new ExternalMeterPacket(basis,seq,age,milli/1000.0);
    }
    public String unit(){return "lux".equals(basis)?"lx":"µmol/m²/s";}
    public long remainingMillis(long elapsed){
        return elapsed<0||elapsed>=1500?0:Math.max(0,1500-ageMillis-elapsed);
    }
    /** Enforce a stable basis and strictly advancing sequence within one connection. */
    public static final class Stream {
        private long last=-1;
        private String basis;
        public ExternalMeterPacket accept(byte[] data){return accept(data,0);}
        public ExternalMeterPacket accept(byte[] data,long elapsed){
            ExternalMeterPacket p=decode(data);
            if(p==null||p.remainingMillis(elapsed)==0||p.sequence<=last||(basis!=null&&!basis.equals(p.basis)))return null;
            last=p.sequence;basis=p.basis;return p;
        }
    }
}
