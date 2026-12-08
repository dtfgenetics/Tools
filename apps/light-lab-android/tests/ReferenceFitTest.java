import com.dtfgenetics.lightlab.ReferenceFit;
import java.util.*;
public class ReferenceFitTest {
 static void check(boolean b,String m){if(!b)throw new AssertionError(m);}
 static ReferenceFit.Point p(double x,double y){return new ReferenceFit.Point(x,y);}
 public static void main(String[] args){
  List<ReferenceFit.Point> fit=List.of(p(10000,100),p(30000,300),p(60000,600));
  List<ReferenceFit.Point> hold=List.of(p(15000,150),p(20000,200),p(35000,350),p(45000,450),p(50000,500));
  ReferenceFit.Result r=ReferenceFit.build(fit,hold);
  check(r!=null&&r.screened&&r.mape<1e-10,"valid fit");
  check(Math.abs(r.estimate(25000)-250)<1e-10,"interpolation");
  check(r.estimate(9999)==null&&r.estimate(60001)==null,"no extrapolation");
  check(r.estimate(Double.NaN)==null,"NaN");
  check(ReferenceFit.build(fit,hold.subList(0,4))==null,"insufficient holdout");
  check(ReferenceFit.build(List.of(p(1,1),p(2,3),p(3,2)),hold)==null,"nonmonotonic");
  check(ReferenceFit.build(fit,Collections.nCopies(5,p(20000,200)))==null,"distinct holdout");
  List<ReferenceFit.Point> bad=new ArrayList<>(hold);bad.set(0,p(15000,300));
  r=ReferenceFit.build(fit,bad);check(r!=null&&!r.screened&&r.estimate(25000)==null,"failed holdout locked");
  System.out.println("8 native reference fit checks passed");
 }
}
