import com.dtfgenetics.lightlab.NativeSpectralAnalysis;
import java.util.Arrays;
public class NativeSpectralAnalysisTest {
    static void check(boolean b,String m){if(!b)throw new AssertionError(m);}
    static int[] grid(int a,int b){int[] x=new int[b-a+1];for(int i=0;i<x.length;i++)x[i]=a+i;return x;}
    static double[] constant(int n,double v){double[] x=new double[n];Arrays.fill(x,v);return x;}
    public static void main(String[] args){
        int[] nm=grid(350,800);double[] v=constant(nm.length,.01);
        double expected=.01*(700.0*700-400.0*400)/2*1e-3/(6.62607015e-34*299792458*6.02214076e23);
        check(Math.abs(NativeSpectralAnalysis.photonFlux(nm,v,false)-expected)<1e-10,"PPFD exact SI");
        double extended=.01*(750.0*750-400.0*400)/2*1e-3/(6.62607015e-34*299792458*6.02214076e23);
        check(Math.abs(NativeSpectralAnalysis.photonFlux(nm,v,true)-extended)<1e-10,"ePPFD");
        int[] par=grid(400,700);check(NativeSpectralAnalysis.photonFlux(par,constant(par.length,.01),true)==null,"no ePAR extrapolation");
        int[] shortGrid=grid(450,650);check(NativeSpectralAnalysis.photonFlux(shortGrid,constant(shortGrid.length,.01),false)==null,"missing PAR coverage");
        check(NativeSpectralAnalysis.photonFlux(nm,constant(nm.length,0),false)==0,"zero");
        v[0]=Double.NaN;check(!NativeSpectralAnalysis.valid(nm,v),"NaN");v[0]=-1;check(!NativeSpectralAnalysis.valid(nm,v),"negative");
        v[0]=.01;nm[1]=nm[0];check(!NativeSpectralAnalysis.valid(nm,v),"duplicate wavelength");
        check(!NativeSpectralAnalysis.valid(grid(200,1100),constant(901,1)),"oversized");
        check(!NativeSpectralAnalysis.valid(null,v),"missing input");
        check(NativeSpectralAnalysis.safeJsonDepth("{\"samples\":[{\"nm\":400}]}"),"ordinary JSON depth");
        check(!NativeSpectralAnalysis.safeJsonDepth("[".repeat(17)+"]".repeat(17)),"depth limit");
        check(NativeSpectralAnalysis.safeJsonDepth("{\"label\":\"[[[[[[[[[[[[[[[[[[[[[\"}"),"quoted brackets");
        check(!NativeSpectralAnalysis.safeJsonDepth("{\"a\":/* comment */1}"),"no comments");
        check(!NativeSpectralAnalysis.safeJsonDepth("{\u0027a\u0027:1}"),"no single quotes");
        System.out.println("15 native spectral analysis regression checks passed");
    }
}
