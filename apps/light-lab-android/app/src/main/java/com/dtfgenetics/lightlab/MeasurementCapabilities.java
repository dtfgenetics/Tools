package com.dtfgenetics.lightlab;

/** Conservative support policy shared by camera discovery and measurement routing. */
public final class MeasurementCapabilities {
    public static final long MAX_PIXELS=30_000_000L, MAX_EXPOSURE_NS=500_000_000L;
    public enum Mode { RAW_DIAGNOSTIC, LIVE_RELATIVE, REFERENCE, STATIONARY_DOSE, AMBIENT_LUX, EXTERNAL_BLE }
    public final boolean diagnostic,live,stationary,ambient,ble;
    private MeasurementCapabilities(boolean diagnostic,boolean live,boolean stationary,boolean ambient,boolean ble){
        this.diagnostic=diagnostic;this.live=live;this.stationary=stationary;this.ambient=ambient;this.ble=ble;
    }
    public static MeasurementCapabilities evaluate(boolean raw,boolean manual,int minIso,int maxIso,long minExposure,long maxExposure,
        long smallestRawPixels,long fullArrayPixels,boolean fullArrayAdvertised,int cfa,boolean realtimeTimestamp,boolean ambientSensor,boolean bleHardware,int sdk){
        boolean ranges=minIso>0&&maxIso>=minIso&&minExposure>0&&maxExposure>=minExposure&&minExposure<=MAX_EXPOSURE_NS;
        boolean diagnostic=raw&&manual&&ranges&&smallestRawPixels>=4&&smallestRawPixels<=MAX_PIXELS;
        boolean live=diagnostic&&fullArrayAdvertised&&fullArrayPixels>=4&&fullArrayPixels<=MAX_PIXELS&&cfa>=0&&cfa<=3;
        return new MeasurementCapabilities(diagnostic,live,live&&realtimeTimestamp,ambientSensor,bleHardware&&sdk>=31);
    }
    /** Hardware feasibility does not constitute calibration. Reference modes need separate screened evidence. */
    public boolean supports(Mode mode,boolean matchingProfile,boolean photonBasis){
        if(mode==null)return false;
        switch(mode){
            case RAW_DIAGNOSTIC:return diagnostic;
            case LIVE_RELATIVE:return live;
            case REFERENCE:return live&&matchingProfile;
            case STATIONARY_DOSE:return stationary&&matchingProfile&&photonBasis;
            case AMBIENT_LUX:return ambient;
            case EXTERNAL_BLE:return ble;
            default:return false;
        }
    }
    /** Prefer a screened reference profile; otherwise offer relative signal, then hardware lux.
     * Never auto-connect an external device or claim physical units without calibration. */
    public Mode recommended(boolean matchingProfile){
        if(supports(Mode.REFERENCE,matchingProfile,false))return Mode.REFERENCE;
        if(live)return Mode.LIVE_RELATIVE;
        if(ambient)return Mode.AMBIENT_LUX;
        if(diagnostic)return Mode.RAW_DIAGNOSTIC;
        if(ble)return Mode.EXTERNAL_BLE;
        return null;
    }
    public static boolean ambientReadingValid(double value,long timestampNs,long nowNs){
        return Double.isFinite(value)&&value>=0&&timestampNs>=0&&nowNs>=timestampNs&&nowNs-timestampNs<=2_000_000_000L;
    }
}
