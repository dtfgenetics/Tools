import com.dtfgenetics.lightlab.DailyDose;
import java.time.*;
import java.util.*;
public class DailyDoseTest {
 static void check(boolean b,String m){if(!b)throw new AssertionError(m);}
 static void near(double a,double b){check(Math.abs(a-b)<1e-10,a+" != "+b);}
 public static void main(String[] args){
  ZoneId z=ZoneId.of("America/Los_Angeles");LocalDate date=LocalDate.of(2026,12,8);
  long midnight=date.atStartOfDay(z).toInstant().toEpochMilli();
  DailyDose d=new DailyDose(z);
  check(d.accept(midnight-1000,400)&&d.accept(midnight+1000,800),"midnight split");
  DailyDose.Slice[] s=d.slices().toArray(new DailyDose.Slice[0]);
  check(s.length==2&&s[0].coveredMillis==1000&&s[1].coveredMillis==1000,"coverage split");
  near(s[0].dose,.0005);near(s[1].dose,.0007);
  d.gap();d.accept(midnight+2000,800);near(s[1].dose,.0007);
  d.accept(midnight+6000,800);near(s[1].dose,.0007);
  d.accept(midnight+7000,800);near(s[1].dose,.0015);
  check(!d.accept(midnight+7000,800),"duplicate");
  check(!d.accept(midnight+8000,Double.NaN),"invalid");
  DailyDose.Segment a=new DailyDose.Segment(midnight,midnight+1000,1000,.0005);
  DailyDose.Segment b=new DailyDose.Segment(midnight+3000,midnight+4000,1000,.0007);
  DailyDose.Total t=DailyDose.aggregate(date,z,Arrays.asList(b,a));
  check(t.covered==2000&&!t.complete(),"partial");near(t.dose,.0012);near(t.coveragePercent(),200000.0/86400000);
  check(DailyDose.aggregate(date,z,Arrays.asList(a,a))==null,"duplicate envelope");
  check(DailyDose.aggregate(date,z,List.of(new DailyDose.Segment(midnight,midnight+1000,1001,.001)))==null,"invalid coverage");
  check(DailyDose.aggregate(date,z,List.of(new DailyDose.Segment(midnight,midnight+1000,1000,1001)))==null,"impossible dose");
  for(LocalDate day:List.of(LocalDate.of(2026,3,8),LocalDate.of(2026,11,1))){
   long start=day.atStartOfDay(z).toInstant().toEpochMilli(),end=day.plusDays(1).atStartOfDay(z).toInstant().toEpochMilli();
   DailyDose.Total all=DailyDose.aggregate(day,z,List.of(new DailyDose.Segment(start,end,end-start,1)));
   check(all.complete()&&all.dayMillis==(day.getMonthValue()==3?23:25)*3600000L,"DST");
  }
  System.out.println("Daily dose regression checks passed");
 }
}
