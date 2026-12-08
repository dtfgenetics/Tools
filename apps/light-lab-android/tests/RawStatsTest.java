import com.dtfgenetics.lightlab.RawStats;
import java.nio.*;
public class RawStatsTest {
 public static void main(String[] args){
   ByteBuffer b=ByteBuffer.allocate(40).order(ByteOrder.nativeOrder());
   for(int y=0;y<4;y++)for(int x=0;x<4;x++)b.putShort(y*10+x*2,(short)(100+(y%2)*200+(x%2)*100));
   RawStats.Result r=RawStats.analyze(b,4,4,10,2,400);
   for(int i=0;i<4;i++)if(r.mean[i]!=100*(i+1)||r.samples[i]!=4||r.clippedFraction[i]!=(i==3?1:0))throw new AssertionError("parity "+i);
   try{RawStats.analyze(ByteBuffer.allocate(3),4,4,10,2,400);throw new AssertionError("short buffer accepted");}catch(IllegalArgumentException expected){}
   try{RawStats.analyze(b,4,4,4,2,400);throw new AssertionError("short stride accepted");}catch(IllegalArgumentException expected){}
   System.out.println("RAW16 parity, padded rows, clipping, truncated buffers and invalid stride passed.");
 }
}
