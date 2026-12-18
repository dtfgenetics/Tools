package com.dtfgenetics.lightlab;

/** Experimental camera path only. External instruments have separate qualification. */
public final class AbsolutePpfdGuard {
    private AbsolutePpfdGuard() {}
    public static final class Unsupported extends IllegalStateException {
        public Unsupported() {
            super("Absolute PPFD unavailable: no qualified device-specific quantum-meter calibration");
        }
    }
    public static final class CalibrationRecord {
        public final String recordId;
        public final String deviceFingerprint;
        public final String protocol;
        public CalibrationRecord(String recordId, String deviceFingerprint, String protocol) {
            this.recordId=recordId;
            this.deviceFingerprint=deviceFingerprint;
            this.protocol=protocol;
        }
    }
    /** No bare coefficient accepted. Records are not authorization.
     * Remains closed until independent evidence verification is integrated.
     */
    public static double requireAbsolute(CalibrationRecord record, String runtimeFingerprint, double relativeIndex) {
        throw new Unsupported();
    }
}
