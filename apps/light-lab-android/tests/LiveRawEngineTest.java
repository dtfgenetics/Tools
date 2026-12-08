import com.dtfgenetics.lightlab.LiveRawEngine;
import static com.dtfgenetics.lightlab.LiveRawEngine.State.*;
public class LiveRawEngineTest {
    static void check(boolean ok,String label){if(!ok)throw new AssertionError(label);}
    public static void main(String[] args){
        LiveRawEngine e=new LiveRawEngine();
        double[] m={164,264,364,464},c={0,0,0,0};
        float[] b={64,64,64,64};
        LiveRawEngine.Reading r=e.accept(m,c,b,1023,10000000,100);
        check(r.state==OK&&Math.abs(r.mean[0]-10000)<1e-6&&!r.stable,"first normalized frame");
        for(int i=0;i<4;i++)r=e.accept(m,c,b,1023,10000000,100);
        check(r.count==5&&r.stable,"stable five-frame window");
        r=e.accept(new double[]{264,364,464,564},c,b,1023,10000000,100);
        check(r.count==5&&!r.stable,"variance detected");
        r=e.accept(m,c,b,1023,20000000,100);
        check(r.count==1&&Math.abs(r.mean[0]-5000)<1e-6,"exposure reset");
        check(e.accept(m,c,b,1023,20000000,200).count==1,"ISO reset");
        check(e.accept(m,c,null,1023,10000000,100).state==INVALID_METADATA,"missing dynamic black");
        check(e.accept(m,new double[]{1,0,0,0},b,1023,10000000,100).state==TOO_BRIGHT,"clipped");
        check(e.accept(new double[]{64,64,64,64},c,b,1023,10000000,100).state==TOO_DARK,"dark");
        check(e.accept(new double[]{64,1023,164,164},c,b,1023,10000000,100).state==MIXED_RANGE,"mixed");
        check(e.accept(m,c,b,1023,0,100).state==INVALID_METADATA,"bad exposure");
        check(e.accept(m,c,b,1023,10000000,100).count==1,"reject clears history");
        check(LiveRawEngine.nextExposure(10,2,30,TOO_BRIGHT)==5,"decrease");
        check(LiveRawEngine.nextExposure(20,2,30,TOO_DARK)==30,"increase cap");
        check(LiveRawEngine.nextExposure(2,2,30,TOO_BRIGHT)==2,"lower cap");
        check(LiveRawEngine.nextExposure(10,2,30,MIXED_RANGE)==10,"no invalid adjustment");
        System.out.println("15 live RAW diagnostic checks passed");
    }
}
