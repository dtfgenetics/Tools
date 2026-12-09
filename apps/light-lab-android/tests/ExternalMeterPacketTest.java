import com.dtfgenetics.lightlab.ExternalMeterPacket;
import java.nio.*;
public class ExternalMeterPacketTest {
 static byte[] frame(int version,int type,int flags,int reserved,long seq,long milli,long age){
  return ByteBuffer.allocate(16).order(ByteOrder.LITTLE_ENDIAN).put((byte)version).put((byte)type).put((byte)flags).put((byte)reserved).putInt((int)seq).putInt((int)milli).putInt((int)age).array();
 }
 static void check(boolean b,String m){if(!b)throw new AssertionError(m);}
 public static void main(String[] args){
  byte[] good=frame(1,1,1,0,1,800123,100);
  ExternalMeterPacket p=ExternalMeterPacket.decode(good);
  check(p!=null&&p.basis.equals("ppfd")&&p.value==800.123&&p.sequence==1,"PPFD");
  check(ExternalMeterPacket.decode(frame(1,2,1,0,2,0,0)).basis.equals("eppfd"),"zero ePPFD");
  check(ExternalMeterPacket.decode(frame(1,3,1,0,2,200000000,1500)).unit().equals("lx"),"lux");
  check(ExternalMeterPacket.decode(new byte[15])==null,"length");
  check(ExternalMeterPacket.decode(frame(2,1,1,0,1,1,0))==null,"version");
  check(ExternalMeterPacket.decode(frame(1,4,1,0,1,1,0))==null,"basis");
  check(ExternalMeterPacket.decode(frame(1,1,3,0,1,1,0))==null,"fault flag");
  check(ExternalMeterPacket.decode(frame(1,1,1,1,1,1,0))==null,"reserved");
  check(ExternalMeterPacket.decode(frame(1,1,1,0,1,1,1501))==null,"stale");
  check(ExternalMeterPacket.decode(frame(1,1,1,0,1,20000001,0))==null,"range");
  ExternalMeterPacket.Stream s=new ExternalMeterPacket.Stream();
  check(s.accept(good)!=null&&s.accept(good)==null,"replay");
  check(s.accept(frame(1,2,1,0,2,100,0))==null,"changed basis");
  check(s.accept(frame(1,1,1,0,4294967295L,100,0))!=null,"unsigned sequence");
  check(s.accept(frame(1,1,1,0,0,100,0))==null,"wrap requires reconnect");
  ExternalMeterPacket.Stream timed=new ExternalMeterPacket.Stream();
  check(timed.accept(good,1400)==null&&timed.accept(good,1399)!=null,"transport time consumes freshness without advancing sequence");
  check(p.remainingMillis(300)==1100&&p.remainingMillis(-1)==0&&p.remainingMillis(Long.MAX_VALUE)==0,"remaining freshness bounds");
  System.out.println("External meter packet and freshness regression checks passed");
 }
}
