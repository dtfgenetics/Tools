import com.dtfgenetics.lightlab.AmbientPhotonEstimate;
public class AmbientPhotonEstimateTest {
    static void check(boolean ok){if(!ok)throw new AssertionError();}
    public static void main(String[] args){
        double p=AmbientPhotonEstimate.ppfd(10000,1,2,100000,1);
        check(Math.abs(p-185)<1e-9);
        check(Math.abs(AmbientPhotonEstimate.dli(p,18)-11.988)<1e-9);
        check(AmbientPhotonEstimate.ppfd(10000,1,2,100000,0)==null);
        check(AmbientPhotonEstimate.ppfd(10000,1,2000000001L,100000,1)==null);
        check(AmbientPhotonEstimate.ppfd(10000,3,2,100000,1)==null);
        check(AmbientPhotonEstimate.ppfd(99000,1,2,100000,1)==null);
        check(AmbientPhotonEstimate.ppfd(Double.NaN,1,2,100000,1)==null);
        check(AmbientPhotonEstimate.ppfd(-1,1,2,100000,1)==null);
        check(AmbientPhotonEstimate.ppfd(0,1,2,100000,1)==0);
        check(AmbientPhotonEstimate.dli(p,25)==null);
        check(AmbientPhotonEstimate.ppfd(200000,1,2,1000000,1)==null);
        check(Math.abs(AmbientPhotonEstimate.ppfd(10000,1,2,100000,9)-143.34661309605815)<1e-9);
        check(AmbientPhotonEstimate.ppfd(10000,1,2,100000,11)==null);
        System.out.println("Automatic ambient photon estimate bounds, freshness and DLI passed");
    }
}
