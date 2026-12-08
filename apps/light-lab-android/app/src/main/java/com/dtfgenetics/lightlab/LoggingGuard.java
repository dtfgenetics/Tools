package com.dtfgenetics.lightlab;

/** Conservative foreground stationary logging policy; thresholds are engineering limits, not hardware qualification. */
public final class LoggingGuard {
    public static final long FIVE_MINUTES=300000L, ONE_HOUR=3600000L, ONE_DAY=86400000L;
    public static final long CHECKPOINT_MS=30000L;
    public static boolean supported(long duration){return duration==FIVE_MINUTES||duration==ONE_HOUR||duration==ONE_DAY;}
    public static String stopReason(long duration,long elapsed,boolean visible,boolean plugged,int batteryPercent,int batteryTempTenths,int thermalStatus){
        if(!supported(duration)||elapsed<0)return "Invalid logging clock or duration";
        if(!visible)return "Foreground measurement interrupted";
        if(elapsed>=duration)return "Selected measurement duration reached";
        if(duration==FIVE_MINUTES)return null;
        if(!plugged)return "Extended logging requires external power";
        if(batteryPercent<20||batteryPercent>100)return "Battery low or unavailable";
        if(batteryTempTenths<0||batteryTempTenths>=420)return "Battery temperature high or unavailable";
        if(thermalStatus<0||thermalStatus>=3)return "Device thermal status severe or unavailable";
        return null;
    }
    public static boolean checkpointDue(long now,long last){return now>=0&&last>=0&&now>=last&&now-last>=CHECKPOINT_MS;}
}
