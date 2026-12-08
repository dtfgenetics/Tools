import com.dtfgenetics.lightlab.LightSession;
public class LightSessionTest {
 static void check(boolean ok,String m){if(!ok)throw new AssertionError(m);}
 static void near(double a,double b){check(Math.abs(a-b)<1e-9,a+" != "+b);}
 public static void main(String[] args){
  LightSession s=new LightSession("ppfd");
  check(s.count()==0&&Double.isNaN(s.mean()),"empty");
  check(s.accept(0,500)&&s.accept(1000000000L,700),"valid");
  near(s.dose(),0.0006);near(s.coveredSeconds(),1);near(s.mean(),600);
  s.gap();s.accept(2000000000L,1000);near(s.dose(),0.0006);
  s.accept(6000000000L,1000);near(s.coveredSeconds(),1);
  s.accept(7000000000L,1000);near(s.dose(),0.0016);
  check(!s.accept(7000000000L,1000),"duplicate");
  check(!s.accept(8000000000L,Double.NaN),"invalid");
  near(s.min(),500);near(s.max(),1000);
  LightSession lux=new LightSession("lux");lux.accept(0,10);check(lux.dose()==null,"no photons from lux");
  LightSession ep=new LightSession("eppfd");ep.accept(0,1000);ep.accept(2000000000L,1000);near(ep.dose(),0.002);
  System.out.println("15 light session regression assertions passed");
 }
}
