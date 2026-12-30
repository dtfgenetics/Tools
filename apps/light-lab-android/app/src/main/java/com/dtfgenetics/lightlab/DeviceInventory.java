package com.dtfgenetics.lightlab;

import android.graphics.ImageFormat;
import android.hardware.Sensor;
import android.hardware.SensorManager;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraManager;
import android.hardware.camera2.params.StreamConfigurationMap;
import android.os.Build;
import android.util.Range;
import android.util.Size;
import org.json.JSONArray;
import org.json.JSONObject;
import org.json.JSONException;

/** Operator-exported device metadata. Never interprets metadata as optical calibration. */
final class DeviceInventory {
    private static Object known(Object v){return v==null?JSONObject.NULL:v;}
    private static Object finite(float v){return Float.isFinite(v)?v:JSONObject.NULL;}
    private static boolean has(CameraCharacteristics c,int wanted){
        int[] values=c.get(CameraCharacteristics.REQUEST_AVAILABLE_CAPABILITIES);
        if(values!=null)for(int value:values)if(value==wanted)return true;
        return false;
    }
    static JSONObject collect(CameraManager cameras,SensorManager sensors,boolean ble) throws Exception {
        JSONObject report=new JSONObject().put("schema","thc-light-android-device-inventory@1")
            .put("manufacturer",Build.MANUFACTURER).put("model",Build.MODEL).put("deviceCode",Build.DEVICE)
            .put("product",Build.PRODUCT).put("firmwareFingerprint",Build.FINGERPRINT)
            .put("sdk",Build.VERSION.SDK_INT).put("osRelease",Build.VERSION.RELEASE)
            .put("bleHardware",ble).put("physicalAccuracyVerified",false).put("metadataOnly",true);
        Sensor light=sensors==null?null:sensors.getDefaultSensor(Sensor.TYPE_LIGHT);
        report.put("ambientSensor",light==null?JSONObject.NULL:new JSONObject()
            .put("name",light.getName()).put("vendor",light.getVendor()).put("version",light.getVersion())
            .put("maximumLux",finite(light.getMaximumRange())).put("resolutionLux",finite(light.getResolution()))
            .put("reportingMode",light.getReportingMode()).put("minimumDelayUs",light.getMinDelay()));
        if(cameras==null)throw new IllegalStateException("Camera service unavailable");
        String[] ids=cameras.getCameraIdList();
        if(ids.length>64)throw new IllegalStateException("Too many camera endpoints");
        JSONArray entries=new JSONArray();
        for(String id:ids){
            CameraCharacteristics c=cameras.getCameraCharacteristics(id);
            Range<Integer> iso=c.get(CameraCharacteristics.SENSOR_INFO_SENSITIVITY_RANGE);
            Range<Long> exposure=c.get(CameraCharacteristics.SENSOR_INFO_EXPOSURE_TIME_RANGE);
            Size full=c.get(CameraCharacteristics.SENSOR_INFO_PIXEL_ARRAY_SIZE);
            Integer cfa=c.get(CameraCharacteristics.SENSOR_INFO_COLOR_FILTER_ARRANGEMENT);
            StreamConfigurationMap map=c.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP);
            Size[] rawSizes=map==null?null:map.getOutputSizes(ImageFormat.RAW_SENSOR);
            long smallest=Long.MAX_VALUE;
            boolean fullAdvertised=false;
            JSONArray sizes=new JSONArray();
            if(rawSizes!=null){
                if(rawSizes.length>256)throw new IllegalStateException("Too many RAW sizes");
                for(Size size:rawSizes)if(size!=null&&size.getWidth()>=2&&size.getHeight()>=2){
                    smallest=Math.min(smallest,(long)size.getWidth()*size.getHeight());
                    fullAdvertised|=size.equals(full);
                    sizes.put(new JSONArray().put(size.getWidth()).put(size.getHeight()));
                }
            }
            MeasurementCapabilities capability=AndroidCapabilityDetector.detect(c,light!=null,ble);
            entries.put(new JSONObject().put("cameraId",id)
                .put("lensFacing",known(c.get(CameraCharacteristics.LENS_FACING)))
                .put("hardwareLevel",known(c.get(CameraCharacteristics.INFO_SUPPORTED_HARDWARE_LEVEL)))
                .put("raw",has(c,CameraCharacteristics.REQUEST_AVAILABLE_CAPABILITIES_RAW))
                .put("manualSensor",has(c,CameraCharacteristics.REQUEST_AVAILABLE_CAPABILITIES_MANUAL_SENSOR))
                .put("minIso",iso==null?JSONObject.NULL:iso.getLower()).put("maxIso",iso==null?JSONObject.NULL:iso.getUpper())
                .put("minExposureNs",exposure==null?JSONObject.NULL:exposure.getLower()).put("maxExposureNs",exposure==null?JSONObject.NULL:exposure.getUpper())
                .put("fullArrayWidth",full==null?JSONObject.NULL:full.getWidth()).put("fullArrayHeight",full==null?JSONObject.NULL:full.getHeight())
                .put("rawSizes",sizes).put("fullArrayAdvertised",fullAdvertised)
                .put("cfa",known(cfa)).put("whiteLevel",known(c.get(CameraCharacteristics.SENSOR_INFO_WHITE_LEVEL)))
                .put("timestampSource",known(c.get(CameraCharacteristics.SENSOR_INFO_TIMESTAMP_SOURCE)))
                .put("diagnosticCandidate",capability.diagnostic).put("liveRawCandidate",capability.live)
                .put("stationaryDoseCandidate",capability.stationary));
        }
        return report.put("cameras",entries);
    }
}
