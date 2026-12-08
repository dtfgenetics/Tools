package com.dtfgenetics.lightlab;

import java.util.Arrays;

/** Bound a single fixed-setting temporal series; any rejected frame aborts it. */
public final class TemporalCaptureGuard {
    private long first=-1,last=-1,exposure;
    private int iso,white;
    private long[] samples;
    private boolean failed;
    public boolean accept(long ts,long ns,int gain,int level,long[] counts){
        if(failed)return false;
        if(ts<0||ns<=0||gain<=0||level<=0||level>65535||counts==null||counts.length!=4||
            Arrays.stream(counts).anyMatch(v->v<=0))return fail();
        if(first<0){first=ts;exposure=ns;iso=gain;white=level;samples=counts.clone();}
        else if(ts<=last||ts-first>60_000_000_000L||exposure!=ns||iso!=gain||white!=level||!Arrays.equals(samples,counts))return fail();
        last=ts;
        return true;
    }
    private boolean fail(){failed=true;return false;}
}
