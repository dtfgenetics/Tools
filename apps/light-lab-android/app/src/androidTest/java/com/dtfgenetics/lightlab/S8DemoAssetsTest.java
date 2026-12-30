package com.dtfgenetics.lightlab;

import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import org.junit.Test;
import org.junit.runner.RunWith;
import static org.junit.Assert.*;

/** Test actual APK assets on a device/emulator; no camera or physical calibration required. */
@RunWith(AndroidJUnit4.class)
public class S8DemoAssetsTest {
    @Test public void bundledSyntheticSourceLoads() throws Exception {
        S8SpectralDemo demo=S8DemoAssets.load(InstrumentationRegistry.getInstrumentation().getTargetContext().getAssets());
        S8SpectralDemo.Estimate e=demo.reconstruct(1,1,1);
        assertNotNull(e);
        assertEquals("SYNTHETIC_FIXTURE",e.provenance());
        assertTrue(e.acceptable());
        assertFalse(S8ReferenceQualification.absoluteEnabled());
    }
}
