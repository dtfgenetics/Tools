import com.dtfgenetics.lightlab.CalibrationImportGuard;
import com.dtfgenetics.lightlab.RawStats;
import java.nio.ByteBuffer;
public class CalibrationImportGuardTest {
 static void check(boolean b,String s){if(!b)throw new AssertionError(s);}
 public static void main(String[] args){
  check(CalibrationImportGuard.validId("12345678-1234-1234-1234-123456789abc"),"uuid");
  check(!CalibrationImportGuard.validId("1-1-1-1-1"),"short UUID");
  check(!CalibrationImportGuard.validId(null),"null");
  check(CalibrationImportGuard.validLayout(5,3,0,new long[]{2,2,2,2}),"odd layout");
  check(CalibrationImportGuard.validLayout(4000,3000,3,new long[]{4800,4800,4800,4800}),"sampled full array");
  check(!CalibrationImportGuard.validLayout(4000,3000,3,new long[]{1,1,1,1}),"forged counts");
  check(!CalibrationImportGuard.validLayout(10000,10000,0,new long[]{1,1,1,1}),"memory limit");
  check(!CalibrationImportGuard.validLayout(5,3,4,new long[]{6,4,3,2}),"unknown CFA");
  check(CalibrationImportGuard.validSettings(100,100,10000000,10200000),"tolerance boundary");
  check(!CalibrationImportGuard.validSettings(100,101,10000000,10000000),"gain mismatch");
  check(!CalibrationImportGuard.validSettings(100,100,10000000,10200001),"exposure mismatch");
  check(!CalibrationImportGuard.validSettings(100,100,500001000,500001000),"maximum");
  check(CalibrationImportGuard.validTimestamp("1",0),"advance");
  check(!CalibrationImportGuard.validTimestamp("1",1),"duplicate");
  check(!CalibrationImportGuard.validTimestamp("9223372036854775808",0),"overflow");
  check(!CalibrationImportGuard.validTimestamp("01",0),"noncanonical");
  for(int[] dim:new int[][]{{5,3},{10,10},{301,219},{640,480},{1200,800}}){
            int width=dim[0],height=dim[1],stride=width*2+8;
            RawStats.Result actual=RawStats.analyze(ByteBuffer.allocate(height*stride),width,height,stride,2,65535);
            check(CalibrationImportGuard.validLayout(width,height,0,actual.samples),"matches RawStats sampling "+width+"x"+height);
        }
        System.out.println("21 calibration import policy checks passed");
 }
}
