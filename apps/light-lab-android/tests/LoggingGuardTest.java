import com.dtfgenetics.lightlab.LoggingGuard;
public class LoggingGuardTest {
 static void check(boolean b,String m){if(!b)throw new AssertionError(m);}
 public static void main(String[] args){
  long h=LoggingGuard.ONE_HOUR,d=LoggingGuard.ONE_DAY,f=LoggingGuard.FIVE_MINUTES;
  check(LoggingGuard.stopReason(h,100,true,true,80,350,0)==null,"normal");
  check(LoggingGuard.stopReason(d,100,true,true,80,419,2)==null,"extended");
  check(LoggingGuard.stopReason(h,h,true,true,80,350,0)!=null,"duration");
  check(LoggingGuard.stopReason(h,100,false,true,80,350,0)!=null,"pause");
  check(LoggingGuard.stopReason(h,100,true,false,80,350,0)!=null,"power");
  check(LoggingGuard.stopReason(h,100,true,true,19,350,0)!=null,"battery");
  check(LoggingGuard.stopReason(h,100,true,true,101,350,0)!=null,"unknown charge");
  check(LoggingGuard.stopReason(h,100,true,true,80,420,0)!=null,"heat");
  check(LoggingGuard.stopReason(h,100,true,true,80,-1,0)!=null,"unknown temp");
  check(LoggingGuard.stopReason(h,100,true,true,80,350,3)!=null,"thermal");
  check(LoggingGuard.stopReason(h,100,true,true,80,350,-1)!=null,"unknown thermal");
  check(LoggingGuard.stopReason(f,100,true,false,80,350,-1)==null,"existing short mode");
  check(LoggingGuard.stopReason(1,0,true,true,80,350,0)!=null,"unsupported duration");
  check(!LoggingGuard.checkpointDue(29999,0)&&LoggingGuard.checkpointDue(30000,0),"checkpoint boundary");
  check(!LoggingGuard.checkpointDue(1,2),"clock reversal");
  System.out.println("15 sustained logging guard checks passed");
 }
}
