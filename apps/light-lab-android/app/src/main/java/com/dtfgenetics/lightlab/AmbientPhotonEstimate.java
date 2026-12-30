package com.dtfgenetics.lightlab;

/** Source-specific planning estimates, never a phone calibration or quantum reading.
 * Factors: https://www.apogeeinstruments.com/conversion-ppfd-to-lux/
 */
public final class AmbientPhotonEstimate {
    private AmbientPhotonEstimate() {}
    // White LED values derived from CIE LED-B2/B3/B5, DOI 10.25039/CIE.DS.dhcw57sd.
    // Derived data CC BY-SA 4.0, CIE 2018, International Commission on Illumination.
    // Red/blue blends and unknown spectra intentionally have no guessed factor.
    private static final double[] FACTORS={Double.NaN,.0185,.0135,.0122,.0130,.0141,.0154,.0170,
        .014725251005526966,.014334661309605815,.014404743628176482,Double.NaN};
    public static Double ppfd(double lux,long sampleNs,long nowNs,double maximumRange,int source){
        if(source<1||source>=FACTORS.length||!Double.isFinite(lux)||lux<0||sampleNs<0||nowNs<sampleNs||
           nowNs-sampleNs>=2_000_000_000L||!Double.isFinite(maximumRange)||maximumRange<=0||lux>=maximumRange*.99)return null;
        double value=lux*FACTORS[source];
        return Double.isFinite(value)&&value<=3000?value:null;
    }
    /** A new OS listener callback may report an old on-change hardware timestamp.
     * Keep hardware time separate from the bounded current-state observation time.
     * A state observation is not a new physical sample or a dose interval.
     */
    public static boolean stateAccepted(long requestedNs,long observedNs,long hardwareNs,long previousHardwareNs){
        return requestedNs>=0&&observedNs>=requestedNs&&observedNs-requestedNs<2_000_000_000L&&
            hardwareNs>=0&&hardwareNs<=observedNs&&hardwareNs>=previousHardwareNs;
    }
    public static Double ppfdFromState(double lux,long hardwareNs,long observedNs,long nowNs,double maximumRange,int source){
        if(hardwareNs<0||hardwareNs>observedNs)return null;
        return ppfd(lux,observedNs,nowNs,maximumRange,source);
    }
    public static Double dli(double ppfd,double hours){
        return Double.isFinite(ppfd)&&ppfd>=0&&ppfd<=3000&&Double.isFinite(hours)&&hours>=1&&hours<=24?ppfd*hours*.0036:null;
    }
}
