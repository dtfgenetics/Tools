package com.dtfgenetics.lightlab;

/** Public relative spectral data cannot authorize physical PPFD.
 * This guard applies only to the experimental camera spectral path,
 * not independently qualified external instruments.
 */
public final class AbsolutePpfdGuard {
    private AbsolutePpfdGuard() {}
    public static final class Unsupported extends IllegalStateException {
        public Unsupported() {
            super("Absolute PPFD unavailable: no qualified device-specific quantum-meter calibration");
        }
    }
    /** Fail closed until verified calibration evidence is integrated. */
    public static double requireAbsolute(double relativeIndex, Double proposedK) {
        throw new Unsupported();
    }
}
