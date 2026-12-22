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
    private List<Point> overlappingFit() {
        return Arrays.asList(new Point("f1","fm1","s",1,20,200),new Point("f2","fm2","s",2,50,500),new Point("f3","fm3","s",3,70,700));
    }
    @Test public void disjointRangesRejected() { reject(points(1,3),points(4,5)); }
    @Test public void knownAnswer() {
        Screening s=screen(overlappingFit(),points(4,5),"s");
        assertEquals(10,s.coefficient,1e-9);
        assertEquals(0,s.mape,1e-9);
        assertEquals(0,s.p95,1e-9);
        assertEquals(40,s.minIndex,0);
        assertEquals(70,s.maxIndex,0);
        assertEquals(400,s.minReference,0);
        assertEquals(700,s.maxReference,0);
    }
    @Test public void missingEvidence() { reject(null,points(4,5)); }
    @Test public void insufficientEvidence() { reject(points(1,2),points(4,5)); }
    @Test public void duplicateCapture() {
        List<Point> v=points(4,5);
        v.set(0,new Point("f1","new","s",4,40,400));
        reject(overlappingFit(),v);
    }
    @Test public void duplicateValidationMeter() {
        List<Point> v=points(4,5);
        v.set(1,new Point("new","m4","s",5,50,500));
        reject(overlappingFit(),v);
    }
    @Test public void temporalOverlap() {
        List<Point> v=points(4,5);
        v.set(0,new Point("new","new","s",2,40,400));
        reject(overlappingFit(),v);
    }
    @Test public void nonfinite() {
        List<Point> v=points(4,5);
        v.set(0,new Point("new","new","s",4,Double.NaN,400));
        reject(overlappingFit(),v);
    }
    @Test public void inaccurateHoldout() {
        List<Point> v=points(4,5);
        v.set(0,new Point("new","new","s",4,40,800));
        reject(overlappingFit(),v);
    }
    @Test public void syntheticEvidenceCannotAuthorizeAbsolute() {
        screen(overlappingFit(),points(4,5),"s");
        try {
            AbsolutePpfdGuard.requireAbsolute(new AbsolutePpfdGuard.CalibrationRecord("synthetic","fp","thc-absolute-calibration@2"),"fp",50);
            fail("Synthetic evidence authorized absolute PPFD");
        } catch(AbsolutePpfdGuard.Unsupported expected) { }
    }
}
