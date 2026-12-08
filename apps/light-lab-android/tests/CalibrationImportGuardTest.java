import com.dtfgenetics.lightlab.CalibrationImportGuard;
public class CalibrationImportGuardTest {
 static void check(boolean b,String s){if(!b)throw new AssertionError(s);}
 public static void main(String[] args){
  check(CalibrationImportGuard.validId("12345678-1234-1234-1234-123456789abc"),"uuid");
  check(!CalibrationImportGuard.validId("1-1-1-1-1"),"short UUID");
  check(!CalibrationImportGuard.validId(null),"null");
  check(CalibrationImportGuard.validLayout(5,3,0,new long[]{6,4,3,2}),"odd layout");
  check(CalibrationImportGuard.validLayout(4000,3000,3,new long[]{3000000,3000000,3000000,3000000}),"full array");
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
  System.out.println("16 calibration import policy checks passed");
 }
}
