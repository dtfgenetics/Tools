package com.dtfgenetics.lightlab;

import java.util.*;
import org.junit.Test;
import static org.junit.Assert.*;
import static com.dtfgenetics.lightlab.CalibrationEvidenceValidator.*;

public class CalibrationEvidenceValidatorTest {
    private List<Point> points(int start,int count) {
        List<Point> out=new ArrayList<>();
        for(int i=start;i<start+count;i++) out.add(new Point("c"+i,"m"+i,"s",i,i*10.0,i*100.0));
        return out;
    }
    private void reject(List<Point> fit,List<Point> val) {
        try { screen(fit,val,"s"); fail("Invalid evidence accepted"); }
        catch(IllegalArgumentException expected) { }
    }
    @Test public void knownAnswer() {
        Screening s=screen(points(1,3),points(4,5),"s");
        assertEquals(10,s.coefficient,1e-9);
        assertEquals(0,s.mape,1e-9);
        assertEquals(0,s.p95,1e-9);
        assertEquals(40,s.minIndex,0);
        assertEquals(80,s.maxIndex,0);
        assertEquals(400,s.minReference,0);
        assertEquals(800,s.maxReference,0);
    }
    @Test public void missingEvidence() { reject(null,points(4,5)); }
    @Test public void insufficientEvidence() { reject(points(1,2),points(4,5)); }
    @Test public void duplicateCapture() {
        List<Point> v=points(4,5);
        v.set(0,new Point("c1","new","s",4,40,400));
        reject(points(1,3),v);
    }
    @Test public void duplicateValidationMeter() {
        List<Point> v=points(4,5);
        v.set(1,new Point("new","m4","s",5,50,500));
        reject(points(1,3),v);
    }
    @Test public void temporalOverlap() {
        List<Point> v=points(4,5);
        v.set(0,new Point("new","new","s",2,40,400));
        reject(points(1,3),v);
    }
    @Test public void nonfinite() {
        List<Point> v=points(4,5);
        v.set(0,new Point("new","new","s",4,Double.NaN,400));
        reject(points(1,3),v);
    }
    @Test public void inaccurateHoldout() {
        List<Point> v=points(4,5);
        v.set(0,new Point("new","new","s",4,40,800));
        reject(points(1,3),v);
    }
    @Test public void syntheticEvidenceCannotAuthorizeAbsolute() {
        screen(points(1,3),points(4,5),"s");
        try {
            AbsolutePpfdGuard.requireAbsolute(new AbsolutePpfdGuard.CalibrationRecord("synthetic","fp","thc-absolute-calibration@2"),"fp",50);
            fail("Synthetic evidence authorized absolute PPFD");
        } catch(AbsolutePpfdGuard.Unsupported expected) { }
    }
}
