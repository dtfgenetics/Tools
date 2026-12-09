import com.dtfgenetics.lightlab.DarkPairStats;
import java.nio.*;
public class DarkPairStatsTest {
 static void check(boolean b){if(!b)throw new AssertionError();}
 static void reject(Runnable r){try{r.run();throw new AssertionError("accepted");}catch(IllegalArgumentException expected){}}
 static ByteBuffer frame(int[] pattern,int shift){
  ByteBuffer b=ByteBuffer.allocate(11*28+24).order(ByteOrder.LITTLE_ENDIAN);
  for(int y=0;y<12;y++)for(int x=0;x<12;x++)b.putShort(y*28+x*2,(short)(64+pattern[(y/2%2)*2+x/2%2]+shift));
  return b;
 }
 public static void main(String[] args){
  float[] black={64,64,64,64};String h1="a".repeat(64),h2="b".repeat(64);long heap=256L*1024*1024;
  ByteBuffer a=frame(new int[]{-2,-2,2,2},0),b=frame(new int[]{-1,-3,3,1},1);
  DarkPairStats.First first=DarkPairStats.snapshot(a,12,12,28,2,1023,black,3,100,10000000,1,h1,heap);
  DarkPairStats.Result d=DarkPairStats.compare(first,b,12,12,28,2,1023,black,3,100,10000000,2,h2);
  check(d.counts[0]==4);check(Math.abs(d.shift[0][0]-1)<1e-12);check(Math.abs(d.temporalSd[0][0]-Math.sqrt(2.0/3))<1e-12);
  check(a.position()==0&&b.position()==0);
  reject(()->DarkPairStats.compare(first,b,12,12,28,2,1023,black,3,200,10000000,2,h2));
  reject(()->DarkPairStats.compare(first,b,12,12,28,2,1023,black,3,100,10000001,2,h2));
  reject(()->DarkPairStats.compare(first,b,12,12,28,2,1023,black,3,100,10000000,1,h2));
  reject(()->DarkPairStats.compare(first,b,12,12,28,2,1023,black,3,100,10000000,2,h1));
  reject(()->DarkPairStats.snapshot(a,12,12,28,2,1023,black,3,100,10000000,1,h1,1));
  check(!DarkPairStats.fits(6000,4000,heap));check(DarkPairStats.fits(4000,3000,heap));
  DarkPairStats.First five=DarkPairStats.snapshot(a,12,12,28,2,1023,black,5,100,10000000,1,h1,heap);
  DarkPairStats.Result f=DarkPairStats.compare(five,b,12,12,28,2,1023,black,5,100,10000000,2,h2);
  for(int i=0;i<f.counts.length;i++)if(f.counts[i]==1)check(Double.isNaN(f.temporalSd[i][0]));
  b.putShort(0,(short)1023);reject(()->DarkPairStats.compare(first,b,12,12,28,2,1023,black,3,100,10000000,2,h2));
  System.out.println("Native dark pair synthetic regression checks passed");
 }
}
