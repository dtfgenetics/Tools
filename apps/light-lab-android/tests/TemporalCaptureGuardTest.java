import com.dtfgenetics.lightlab.TemporalCaptureGuard;

public class TemporalCaptureGuardTest {
    static int checks;
    static void check(boolean value){checks++;if(!value)throw new AssertionError("check "+checks);}
    static long[] counts={4,4,4,4};
    static TemporalCaptureGuard start(){TemporalCaptureGuard g=new TemporalCaptureGuard();check(g.accept(0,1000,100,1023,counts));return g;}
    public static void main(String[] args){
        TemporalCaptureGuard g=start();
        check(g.accept(1,1000,100,1023,counts));
        check(!g.accept(1,1000,100,1023,counts));
        check(!g.accept(2,1000,100,1023,counts));
        check(!start().accept(1,2000,100,1023,counts));
        check(!start().accept(1,1000,200,1023,counts));
        check(!start().accept(1,1000,100,2047,counts));
        check(!start().accept(1,1000,100,1023,new long[]{4,4,5,4}));
        check(!start().accept(60_000_000_001L,1000,100,1023,counts));
        check(start().accept(60_000_000_000L,1000,100,1023,counts));
        check(!new TemporalCaptureGuard().accept(-1,1000,100,1023,counts));
        check(!new TemporalCaptureGuard().accept(0,1000,100,1023,new long[]{0,4,4,4}));
        System.out.println(checks+" temporal capture guard assertions passed");
    }
}
