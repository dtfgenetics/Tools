import com.dtfgenetics.lightlab.CanopyGrid;
import com.dtfgenetics.lightlab.SurveyComparison;
import java.util.Arrays;
public class SurveyComparisonTest {
    static void check(boolean b,String m){if(!b)throw new AssertionError(m);}
    static void near(double a,double b){check(Math.abs(a-b)<1e-10,a+" != "+b);}
    static CanopyGrid grid(String basis,double... v){
        long[] times=new long[v.length];for(int i=0;i<v.length;i++)times[i]=Double.isNaN(v[i])?-1:i+1;
        return CanopyGrid.restore(3,basis,v,times);
    }
    public static void main(String[] args){
        double n=Double.NaN;
        CanopyGrid a=grid("ppfd",100,200,300,400,500,600,700,800,900);
        CanopyGrid b=grid("ppfd",200,300,400,500,600,700,800,900,1000);
        SurveyComparison r=SurveyComparison.compare(a,b);
        check(r.paired==9&&r.total==9,"complete");near(r.beforeMean,500);near(r.afterMean,600);near(r.difference,100);near(r.percentChange,20);near(r.uniformityChangePoints,100.0*(200.0/600-.2));
        r=SurveyComparison.compare(a,grid("ppfd",n,300,n,n,n,n,n,n,1000));
        check(r.paired==2&&r.uniformityChangePoints==null,"partial");near(r.beforeMean,550);near(r.afterMean,650);check(Double.isNaN(r.differenceAt(0)),"missing");near(r.differenceAt(1),100);
        check(SurveyComparison.compare(a,grid("lux",200,300,400,500,600,700,800,900,1000))==null,"basis");
        check(SurveyComparison.compare(a,new CanopyGrid(5,"ppfd"))==null,"size");
        check(SurveyComparison.compare(grid("ppfd",100,n,n,n,n,n,n,n,n),grid("ppfd",n,200,n,n,n,n,n,n,n))==null,"no common points");
        r=SurveyComparison.compare(grid("ppfd",0,0,0,0,0,0,0,0,0),b);
        check(r.percentChange==null&&r.uniformityChangePoints==null,"zero denominator");
        System.out.println("14 native survey comparison assertions passed");
    }
}
