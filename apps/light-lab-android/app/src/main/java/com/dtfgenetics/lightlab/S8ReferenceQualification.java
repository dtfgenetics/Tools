package com.dtfgenetics.lightlab;

/** Candidate identification is not calibration qualification. */
public final class S8ReferenceQualification {
    private S8ReferenceQualification() {}
    public static boolean isCandidate(String manufacturer,String codename,String cameraId,boolean rawSupported) {
        return "samsung".equalsIgnoreCase(manufacturer) && "dreamlte".equals(codename) && "0".equals(cameraId) && rawSupported;
    }
    /** Metadata assumptions are deliberately screened, never substituted. Android RGGB=0. */
    public static boolean supportsDemo(String manufacturer,String codename,String cameraId,boolean fullRaw,int cfa,int white){
        return isCandidate(manufacturer,codename,cameraId,fullRaw)&&cfa==0&&white==1023;
    }
    public static boolean absoluteEnabled() {
        // No verified device-specific SPECTACLE corpus or physical holdout yet.
        return false;
    }
}
