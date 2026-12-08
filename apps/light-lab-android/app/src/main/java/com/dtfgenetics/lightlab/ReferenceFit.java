package com.dtfgenetics.lightlab;

import java.util.*;

/** Pure numerical fit. Evidence and context must be checked by NativeReferenceProfile. */
public final class ReferenceFit {
    public static final class Point {
        public final double signal, reference;
        public Point(double signal,double reference){this.signal=signal;this.reference=reference;}
    }
    public static final class Result {
        private final List<Point> points;
        public final double mape,p95,max;
        public final boolean screened;
        Result(List<Point> points,double mape,double p95,double max){
            this.points=Collections.unmodifiableList(new ArrayList<>(points));this.mape=mape;this.p95=p95;this.max=max;
            screened=mape<=10&&p95<=15;
        }
        public Double estimate(double signal){return screened?interpolate(points,signal):null;}
    }
    private static boolean valid(Point p){return p!=null&&Double.isFinite(p.signal)&&p.signal>0&&Double.isFinite(p.reference)&&p.reference>0;}
    private static Double interpolate(List<Point> p,double x){
        if(!Double.isFinite(x)||x<p.get(0).signal||x>p.get(p.size()-1).signal)return null;
        for(int i=1;i<p.size();i++){
            Point a=p.get(i-1),b=p.get(i);
            if(x<=b.signal){double y=a.reference+(b.reference-a.reference)*((x-a.signal)/(b.signal-a.signal));return Double.isFinite(y)?y:null;}
        }
        return null;
    }
    public static Result build(List<Point> fit,List<Point> holdout){
        if(fit==null||holdout==null||fit.size()<3||holdout.size()<5||fit.size()+holdout.size()>100||!fit.stream().allMatch(ReferenceFit::valid)||!holdout.stream().allMatch(ReferenceFit::valid))return null;
        List<Point> points=new ArrayList<>(fit);points.sort(Comparator.comparingDouble(p->p.signal));
        for(int i=1;i<points.size();i++)if(points.get(i).signal<=points.get(i-1).signal||points.get(i).reference<=points.get(i-1).reference)return null;
        if(holdout.stream().map(p->p.signal).distinct().count()<3)return null;
        double[] errors=new double[holdout.size()];double mean=0;
        for(int i=0;i<errors.length;i++){
            Point p=holdout.get(i);Double value=interpolate(points,p.signal);
            if(value==null)return null;
            errors[i]=Math.abs(value-p.reference)/p.reference*100;
            if(!Double.isFinite(errors[i]))return null;
            mean+=errors[i]/errors.length;
        }
        Arrays.sort(errors);
        return Double.isFinite(mean)?new Result(points,mean,errors[(int)Math.ceil(.95*errors.length)-1],errors[errors.length-1]):null;
    }
}
