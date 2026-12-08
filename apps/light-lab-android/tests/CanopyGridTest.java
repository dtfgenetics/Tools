import com.dtfgenetics.lightlab.CanopyGrid;
public class CanopyGridTest {
 static void check(boolean b,String message){if(!b)throw new AssertionError(message);}
 public static void main(String[] args){
  CanopyGrid g=new CanopyGrid(3,"ppfd");
  check(g.count()==0&&Double.isNaN(g.value(0)),"missing not zero");
  check(Double.isNaN(g.mean())&&Double.isNaN(g.uniformity()),"empty metrics");
  check(!g.arm(-1,0)&&!g.arm(9,0),"bounds");
  check(g.arm(0,100),"arm");
  check(!g.record(100,300,true,10),"stale");
  check(!g.record(101,300,false,10),"unstable");
  check(!g.record(101,300,true,9),"insufficient window");
  check(!g.record(101,Double.NaN,true,10),"invalid signal");
  check(g.record(101,300,true,10)&&g.count()==1&&g.armed()==-1,"record");
  check(!g.record(102,400,true,10),"not armed");
  check(g.arm(0,102)&&g.record(103,400,true,10)&&g.count()==1,"replace without duplicate count");
  check(!g.arm(1,102),"older arm");
  check(g.arm(1,104),"arm next");g.cancel();check(!g.record(105,600,true,10),"cancel");
  check(Double.isNaN(g.uniformity()),"no partial uniformity");
  for(int i=1;i<9;i++){check(g.arm(i,200+i*10),"arm "+i);check(g.record(201+i*10,400,true,10),"record "+i);}
  check(g.count()==9&&Math.abs(g.uniformity()-1)<1e-12&&g.min()==400&&g.max()==400,"complete uniformity");
  check(g.timestamp(0)==103,"original timestamp");
  check(g.arm(0,400)&&g.record(401,200,true,10),"nonuniform cell");
  check(Math.abs(g.mean()-3400.0/9)<1e-10&&Math.abs(g.uniformity()-1800.0/3400)<1e-12,"nonuniform grid");
  CanopyGrid z=new CanopyGrid(5,"lux");check(z.size()==5&&z.basis().equals("lux"),"five by five");
  double[] values=new double[9];long[] times=new long[9];java.util.Arrays.fill(values,Double.NaN);java.util.Arrays.fill(times,-1);
  values[1]=300;times[1]=10;values[8]=500;times[8]=20;
  CanopyGrid restored=CanopyGrid.restore(3,"ppfd",values,times);
  check(restored.count()==2&&restored.mean()==400&&restored.min()==300&&restored.max()==500,"restored metrics");
  check(Double.isNaN(restored.value(0))&&Double.isNaN(restored.uniformity()),"restored missing values");
  check(restored.timestamp(8)==20&&restored.armed()==-1,"restored timestamps");
  values[8]=1;check(restored.value(8)==500,"defensive copy");
  times[8]=10;try{CanopyGrid.restore(3,"ppfd",values,times);throw new AssertionError("duplicate timestamp accepted");}catch(IllegalArgumentException expected){}
  times[8]=-1;try{CanopyGrid.restore(3,"ppfd",values,times);throw new AssertionError("missing provenance accepted");}catch(IllegalArgumentException expected){}
  System.out.println("Canopy grid regression checks passed");
 }
}
