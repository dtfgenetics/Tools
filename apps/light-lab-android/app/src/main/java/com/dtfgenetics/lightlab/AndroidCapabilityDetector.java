package com.dtfgenetics.lightlab;
import android.graphics.ImageFormat;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.params.StreamConfigurationMap;
import android.os.Build;
import android.util.Range;
import android.util.Size;
import java.util.Arrays;

/** Metadata-only feasibility screening; a successful capture is still required. */
final class AndroidCapabilityDetector {
    private static boolean has(CameraCharacteristics c,int cap){
        if(c==null)return false;
        int[] a=c.get(CameraCharacteristics.REQUEST_AVAILABLE_CAPABILITIES);
        if(a!=null)for(int v:a)if(v==cap)return true;
        return false;
    }
    static MeasurementCapabilities detect(CameraCharacteristics c,boolean ambient,boolean ble){
        if(c==null)return MeasurementCapabilities.evaluate(false,false,0,0,0,0,0,0,false,-1,false,ambient,ble,Build.VERSION.SDK_INT);
        Range<Integer> iso=c.get(CameraCharacteristics.SENSOR_INFO_SENSITIVITY_RANGE);
        Range<Long> exposure=c.get(CameraCharacteristics.SENSOR_INFO_EXPOSURE_TIME_RANGE);
        StreamConfigurationMap map=c.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP);
        Size[] sizes=map==null?null:map.getOutputSizes(ImageFormat.RAW_SENSOR);
        Size full=c.get(CameraCharacteristics.SENSOR_INFO_PIXEL_ARRAY_SIZE);
        Integer cfa=c.get(CameraCharacteristics.SENSOR_INFO_COLOR_FILTER_ARRANGEMENT);
        Integer clock=c.get(CameraCharacteristics.SENSOR_INFO_TIMESTAMP_SOURCE);
        long smallest=Long.MAX_VALUE;
        if(sizes!=null)for(Size size:sizes)if(size!=null&&size.getWidth()>=2&&size.getHeight()>=2)smallest=Math.min(smallest,(long)size.getWidth()*size.getHeight());
        return MeasurementCapabilities.evaluate(has(c,CameraCharacteristics.REQUEST_AVAILABLE_CAPABILITIES_RAW),
            has(c,CameraCharacteristics.REQUEST_AVAILABLE_CAPABILITIES_MANUAL_SENSOR),iso==null?0:iso.getLower(),iso==null?0:iso.getUpper(),
            exposure==null?0:exposure.getLower(),exposure==null?0:exposure.getUpper(),smallest,
            full==null||full.getWidth()<2||full.getHeight()<2?0:(long)full.getWidth()*full.getHeight(),
            full!=null&&sizes!=null&&Arrays.asList(sizes).contains(full),cfa==null?-1:cfa,
            clock!=null&&clock==CameraCharacteristics.SENSOR_INFO_TIMESTAMP_SOURCE_REALTIME,ambient,ble,Build.VERSION.SDK_INT);
    }
}
