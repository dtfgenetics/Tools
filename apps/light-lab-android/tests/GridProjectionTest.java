import com.dtfgenetics.lightlab.GridProjection;
public class GridProjectionTest {
 static void check(boolean ok,String m){if(!ok)throw new AssertionError(m);}
 static void near(double a,double b){check(Math.abs(a-b)<1e-10,"projection "+a+" != "+b);}
 public static void main(String[] args){
  GridProjection p=new GridProjection(0);
  near(p.point(1,2,0).x,1);near(p.point(1,2,0).y,.9);
  near(p.point(1,2,1).y,-.1);near(p.height(500,1000),.575);near(p.height(0,1000),0);
  GridProjection q=new GridProjection(90);near(q.point(1,2,0).x,-2);near(q.point(1,2,0).depth,1);
  for(int angle=0;angle<360;angle+=15){
   GridProjection g=new GridProjection(angle);
   for(int n:new int[]{3,5}){
    int[] order=g.drawOrder(n);boolean[] seen=new boolean[n*n];double last=Double.NEGATIVE_INFINITY;
    for(int i:order){check(!seen[i],"duplicate");seen[i]=true;double d=g.point(i%n-(n-1)/2.0,i/n-(n-1)/2.0,0).depth;check(d>=last,"depth order");last=d;}
   }
  }
  boolean rejected=false;try{p.height(Double.NaN,100);}catch(IllegalArgumentException e){rejected=true;}check(rejected,"missing cell");
  rejected=false;try{p.height(200,100);}catch(IllegalArgumentException e){rejected=true;}check(rejected,"bad scale");
  rejected=false;try{new GridProjection(Double.NaN);}catch(IllegalArgumentException e){rejected=true;}check(rejected,"bad angle");
  System.out.println("Grid projection regression checks passed across 24 viewing angles");
 }
}
