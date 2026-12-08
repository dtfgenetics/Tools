import com.dtfgenetics.lightlab.MeasurementCapabilities;
import static com.dtfgenetics.lightlab.MeasurementCapabilities.Mode.*;
public class MeasurementCapabilitiesTest {
    static void check(boolean b,String m){if(!b)throw new AssertionError(m);}
    static MeasurementCapabilities c(boolean raw,boolean manual,long small,long full,boolean advertised,int cfa,boolean clock,boolean ambient,boolean ble,int sdk){
        return MeasurementCapabilities.evaluate(raw,manual,50,800,1000,100000000,small,full,advertised,cfa,clock,ambient,ble,sdk);
    }
    public static void main(String[] args){
        MeasurementCapabilities full=c(true,true,1000000,12000000,true,0,true,true,true,35);
        check(full.diagnostic&&full.live&&full.stationary&&full.ambient&&full.ble,"complete metadata");
        check(!full.supports(REFERENCE,false,true)&&!full.supports(STATIONARY_DOSE,false,true),"no uncalibrated photon path");
        check(full.supports(REFERENCE,true,false)&&full.supports(STATIONARY_DOSE,true,true),"profile required");
        check(!full.supports(STATIONARY_DOSE,true,false),"lux cannot yield dose");
        check(full.recommended(true)==REFERENCE&&full.recommended(false)==LIVE_RELATIVE,"reference selection");
        MeasurementCapabilities crop=c(true,true,1000000,48000000,true,0,true,true,true,35);
        check(crop.diagnostic&&!crop.live&&crop.recommended(true)==AMBIENT_LUX,"memory cap and fallback");
        check(!c(true,true,1000000,12000000,false,0,true,false,false,35).live,"full array missing");
        check(!c(true,true,1000000,12000000,true,4,true,false,false,35).live,"unsupported CFA");
        check(!c(true,true,1000000,12000000,true,0,false,false,false,35).stationary,"clock source");
        check(!c(true,false,1000000,12000000,true,0,true,false,false,35).diagnostic,"manual missing");
        check(!c(false,true,1000000,12000000,true,0,true,true,false,35).live,"RAW missing");
        check(!c(false,false,0,0,false,-1,false,false,true,30).ble,"BLE Android 12");
        check(c(false,false,0,0,false,-1,false,false,true,35).recommended(false)==EXTERNAL_BLE,"external only");
        check(c(false,false,0,0,false,-1,false,false,false,35).recommended(false)==null,"unsupported");
        check(!MeasurementCapabilities.evaluate(true,true,0,800,1000,10000000,100,100,true,0,true,false,false,35).diagnostic,"invalid ISO");
        check(!MeasurementCapabilities.evaluate(true,true,50,800,500000001,600000000,100,100,true,0,true,false,false,35).diagnostic,"exposure limit");
        check(MeasurementCapabilities.ambientReadingValid(0,1,2000000001L),"zero lux valid");
        check(!MeasurementCapabilities.ambientReadingValid(100,1,2000000002L),"stale ambient");
        check(!MeasurementCapabilities.ambientReadingValid(100,2,1),"future ambient");
        check(!MeasurementCapabilities.ambientReadingValid(Double.NaN,1,2),"invalid ambient");
        System.out.println("20 measurement capability regression checks passed");
    }
}
