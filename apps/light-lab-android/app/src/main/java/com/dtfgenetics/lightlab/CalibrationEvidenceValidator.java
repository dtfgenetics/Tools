package com.dtfgenetics.lightlab;

import java.util.*;

/** Numerical screening only: caller-supplied evidence is not physical attestation. */
public final class CalibrationEvidenceValidator {
    private CalibrationEvidenceValidator() {}
    public static final class Point {
        public final String captureId, meterId, session;
        public final long timestamp;
        public final double index, reference;
        public Point(String captureId, String meterId, String session, long timestamp, double index, double reference) {
            this.captureId=captureId; this.meterId=meterId; this.session=session;
            this.timestamp=timestamp; this.index=index; this.reference=reference;
        }
    }
    public static final class Screening {
        public final double coefficient, fitRms, validationRms, mape, p95, minIndex, maxIndex, minReference, maxReference;
        private Screening(double k,double f,double v,double m,double p,double lo,double hi,double lr,double hr) {
            coefficient=k; fitRms=f; validationRms=v; mape=m; p95=p;
            minIndex=lo; maxIndex=hi; minReference=lr; maxReference=hr;
        }
    }
    private static void check(boolean ok,String reason) {
        if (!ok) throw new IllegalArgumentException(reason);
    }
    private static boolean nonblank(String s) { return s!=null && !s.trim().isEmpty(); }
    private static boolean positive(double x) { return Double.isFinite(x) && x>0; }
    public static Screening screen(List<Point> fitInput,List<Point> validationInput,String session) {
        check(fitInput!=null && validationInput!=null && nonblank(session),"Missing evidence");
        List<Point> fit=new ArrayList<>(fitInput), validation=new ArrayList<>(validationInput);
        check(fit.size()>=3 && validation.size()>=5,"Insufficient evidence");
        Set<String> captures=new HashSet<>(), meters=new HashSet<>();
        Set<Double> fitLevels=new HashSet<>(), validationLevels=new HashSet<>();
        long lastFit=0, firstValidation=Long.MAX_VALUE;
        double lo=Double.POSITIVE_INFINITY, hi=0, lr=Double.POSITIVE_INFINITY, hr=0, xy=0, xx=0;
        double fitLo=Double.POSITIVE_INFINITY, fitHi=0, fitLr=Double.POSITIVE_INFINITY, fitHr=0;
        for(int phase=0;phase<2;phase++) {
            for(Point p:phase==0?fit:validation) {
                check(p!=null && positive(p.index) && positive(p.reference),"Invalid point");
                check(nonblank(p.captureId) && nonblank(p.meterId) && session.equals(p.session) && p.timestamp>0,"Invalid provenance");
                check(captures.add(p.captureId) && meters.add(p.meterId),"Reused acquisition");
                if(phase==0) {
                    lastFit=Math.max(lastFit,p.timestamp); xy+=p.index*p.reference; xx+=p.index*p.index;
                    fitLevels.add(p.reference);
                    fitLo=Math.min(fitLo,p.index); fitHi=Math.max(fitHi,p.index);
                    fitLr=Math.min(fitLr,p.reference); fitHr=Math.max(fitHr,p.reference);
                } else {
                    firstValidation=Math.min(firstValidation,p.timestamp); validationLevels.add(p.reference);
                    lo=Math.min(lo,p.index); hi=Math.max(hi,p.index);
                    lr=Math.min(lr,p.reference); hr=Math.max(hr,p.reference);
                }
            }
        }
        check(lastFit<firstValidation && fitLevels.size()>=3 && validationLevels.size()>=3,"Insufficient independent levels or temporal separation");
        check(positive(xx) && positive(xy),"Invalid fit sums");
        double k=xy/xx;
        check(positive(k),"Invalid coefficient");
        double fs=0, vs=0, sum=0;
        List<Double> errors=new ArrayList<>();
        for(Point p:fit) { double d=k*p.index-p.reference; fs+=d*d; }
        for(Point p:validation) {
            double d=k*p.index-p.reference, e=Math.abs(d)/p.reference;
            vs+=d*d; sum+=e; errors.add(e);
        }
        Collections.sort(errors);
        double m=sum/validation.size(), p95=errors.get((int)Math.ceil(.95*errors.size())-1);
        check(Double.isFinite(fs) && Double.isFinite(vs) && Double.isFinite(m) && Double.isFinite(p95),"Nonfinite residual");
        check(m<=.05 && p95<=.10,"Validation error exceeds limits");
        // Do not authorize extrapolation beyond either fit or independent validation.
        lo=Math.max(lo,fitLo); hi=Math.min(hi,fitHi);
        lr=Math.max(lr,fitLr); hr=Math.min(hr,fitHr);
        check(lo<hi && lr<hr,"No nondegenerate shared fit and validation range");
        return new Screening(k,Math.sqrt(fs/fit.size()),Math.sqrt(vs/validation.size()),m,p95,lo,hi,lr,hr);
    }
}
