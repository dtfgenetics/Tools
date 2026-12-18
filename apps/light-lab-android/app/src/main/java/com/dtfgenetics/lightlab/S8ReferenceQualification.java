package com.dtfgenetics.lightlab;

/** Candidate identification is not calibration qualification. */
public final class S8ReferenceQualification {
    private S8ReferenceQualification() {}
    public static boolean isCandidate(String manufacturer,String codename,String cameraId,boolean rawSupported) {
        return "samsung".equalsIgnoreCase(manufacturer) && "dreamlte".equals(codename) && "0".equals(cameraId) && rawSupported;
    }
    public static boolean absoluteEnabled() {
        // No verified device-specific SPECTACLE corpus or physical holdout yet.
        return false;
    }
}
