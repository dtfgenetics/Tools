import com.dtfgenetics.lightlab.SpatialRawStats;
import java.nio.*;
import java.security.MessageDigest;
import java.util.*;
public class SpatialRawStatsTest {
 static void check(boolean b,String message){if(!b)throw new AssertionError(message);}
 static void reject(Runnable r){try{r.run();throw new AssertionError("accepted invalid frame");}catch(IllegalArgumentException expected){}}
 public static void main(String[] args)throws Exception{
  int w=12,h=12,stride=28;float[] black={64,65,66,67};
  ByteBuffer b=ByteBuffer.allocate((h-1)*stride+w*2).order(ByteOrder.LITTLE_ENDIAN);
  for(int y=0;y<h;y++)for(int x=0;x<w;x++){int site=(y%2)*2+x%2,tile=y/4*3+x/4;b.putShort(y*stride+x*2,(short)(black[site]+100+10*tile+site));}
  SpatialRawStats.Result r=SpatialRawStats.analyze(b,w,h,stride,2,1023,black,3);
  check(r.counts.length==9&&Arrays.stream(r.counts).allMatch(x->x==4),"tile count");
  check(r.means[0][0]==100&&r.means[8][3]==183,"per-site mean");
  check(r.rawSha256.equals(HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(b.array()))),"raw digest");
  check(b.position()==0&&b.remaining()==b.capacity(),"buffer unchanged");
  SpatialRawStats.Result five=SpatialRawStats.analyze(b,w,h,stride,2,1023,black,5);check(Arrays.stream(five.counts).sum()==36,"unequal partitions");
  reject(()->SpatialRawStats.analyze(b,11,h,stride,2,1023,black,3));
  reject(()->SpatialRawStats.analyze(b,w,h,stride,4,1023,black,3));
  reject(()->SpatialRawStats.analyze(b,w,h,stride,2,1023,null,3));
  ByteBuffer shortBuffer=b.duplicate();shortBuffer.limit(b.capacity()-1);reject(()->SpatialRawStats.analyze(shortBuffer,w,h,stride,2,1023,black,3));
  b.putShort(0,(short)1023);reject(()->SpatialRawStats.analyze(b,w,h,stride,2,1023,black,3));
  b.putShort(0,(short)64);b.putShort(4,(short)64);b.putShort(2*stride,(short)64);b.putShort(2*stride+4,(short)64);reject(()->SpatialRawStats.analyze(b,w,h,stride,2,1023,black,3));
  ByteBuffer dark=ByteBuffer.allocate(b.capacity()).order(ByteOrder.LITTLE_ENDIAN);
  for(int y=0;y<h;y++)for(int x=0;x<w;x++){int site=(y%2)*2+x%2;dark.putShort(y*stride+x*2,(short)(black[site]+site-2));}
  SpatialRawStats.Result d=SpatialRawStats.analyzeDark(dark,w,h,stride,2,1023,black,3);
  check(Arrays.equals(d.means[0],new double[]{-2,-1,0,1}),"signed dark residual");
  reject(()->SpatialRawStats.analyze(dark,w,h,stride,2,1023,black,3));
  reject(()->SpatialRawStats.analyzeDark(b,w,h,stride,2,1023,black,3));
  dark.putShort(0,(short)1023);reject(()->SpatialRawStats.analyzeDark(dark,w,h,stride,2,1023,black,3));
  check(r.pixelSampleVarianceCounts2==null,"normal light unchanged");
  check(d.pixelSampleVarianceCounts2[0][0]==0,"constant dark pixels variance");
  dark.putShort(0,(short)(black[0]-4));
  SpatialRawStats.Result varied=SpatialRawStats.analyzeDark(dark,w,h,stride,2,1023,black,3);
  check(Math.abs(varied.pixelSampleVarianceCounts2[0][0]-1)<1e-12,"sample variance N-1");
  SpatialRawStats.Result uneven=SpatialRawStats.analyzeDark(dark,w,h,stride,2,1023,black,5);
  for(int i=0;i<uneven.counts.length;i++)if(uneven.counts[i]==1)check(Double.isNaN(uneven.pixelSampleVarianceCounts2[i][0]),"singleton variance unavailable");
  System.out.println("Spatial, covered-sensor and pixel variability regression checks passed");
 }
}
