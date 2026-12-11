package com.dtfgenetics.lightlab;

/** Covers the site's logical assignment, Array.at and secure UUID requirements. */
public final class WebRuntimeSupport {
    private WebRuntimeSupport() {}
    public static boolean supported(String version) {
        if(version==null)return false;
        try { return Integer.parseInt(version.split("\\.",2)[0])>=100; }
        catch(NumberFormatException error) { return false; }
    }
}
