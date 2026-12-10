package com.dtfgenetics.lightlab;

/** Source-specific planning estimates, never a phone calibration or quantum reading.
 * Factors: https://www.apogeeinstruments.com/conversion-ppfd-to-lux/
 */
public final class AmbientPhotonEstimate {
    private AmbientPhotonEstimate() {}
    // Unknown/mixed/LED spectra intentionally have no generic coefficient.
    private static final double[] FACTORS={Double.NaN,.0185,.0135,.0122,.0130,.0141,.0154,.0170};
    public static Double ppfd(double lux,long sampleNs,long nowNs,double maximumRange,int source){
        if(source<1||source>=FACTORS.length||!Double.isFinite(lux)||lux<0||sampleNs<0||nowNs<sampleNs||
           nowNs-sampleNs>=2_000_000_000L||!Double.isFinite(maximumRange)||maximumRange<=0||lux>=maximumRange*.99)return null;
        double value=lux*FACTORS[source];
        return value<=3000?value:null;
    }
    public static Double dli(double ppfd,double hours){
        return Double.isFinite(ppfd)&&ppfd>=0&&ppfd<=3000&&Double.isFinite(hours)&&hours>=1&&hours<=24?ppfd*hours*.0036:null;
    }
}
