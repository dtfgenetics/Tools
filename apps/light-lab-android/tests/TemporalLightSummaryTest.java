import com.dtfgenetics.lightlab.TemporalLightSummary;

public final class TemporalLightSummaryTest {
    static int count;
    static void check(boolean v){count++;if(!v)throw new AssertionError("check "+count);}
    static TemporalLightSummary fixture(int n,double hz,double amp,long exposure,boolean jitter){
        long[] t=new long[n];double[][] s=new double[n][4];
        for(int i=0;i<n;i++){t[i]=i*20_000_000L+(jitter&&i%2==1?3_000_000:0);for(int j=0;j<4;j++)s[i][j]=(100+j*20)*(1+amp*Math.sin(2*Math.PI*hz*t[i]/1e9));}
        return TemporalLightSummary.analyze(t,s,exposure);
    }
    public static void main(String[] args){
        TemporalLightSummary p=fixture(100,5,.12,1_000_000,false);
        check(p!=null);check(Math.abs(p.sampledHz-5)<.2);check(p.fitR2>.95);check(Math.abs(p.sampleRateHz-50)<1e-9);check(p.modulationPercent[0]>10);
        check(fixture(10,5,.12,1_000_000,false).frequencyReason.equals("insufficient-samples"));
        check(fixture(9,5,.12,1_000_000,false)==null);
        check(fixture(100,5,0,1_000_000,false).frequencyReason.equals("low-observed-variation"));
        check(fixture(100,5,.12,1_000_000,true).frequencyReason.equals("irregular-cadence"));
        check(fixture(100,5,.12,200_000_000,false).frequencyReason.equals("insufficient-resolvable-band"));
        check(Math.abs(fixture(100,45,.12,1_000_000,false).sampledHz-5)<.2);
        check(TemporalLightSummary.analyze(new long[10],new double[10][4],1000)==null);
        check(TemporalLightSummary.analyze(null,null,1000)==null);
        check(fixture(101,5,.12,1000,false)==null);
        System.out.println(count+" temporal summary assertions passed");
    }
}
