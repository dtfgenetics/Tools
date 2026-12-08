package com.dtfgenetics.lightlab;

/** Numerical comparison of matched, measured cells. Caller validates survey provenance. */
public final class SurveyComparison {
    public final int total, paired;
    public final double beforeMean, afterMean, difference;
    public final Double percentChange, uniformityChangePoints;
    private final double[] differences;
    private SurveyComparison(int total,int paired,double a,double b,double amin,double bmin,double[] changes){
        this.total=total;this.paired=paired;beforeMean=a;afterMean=b;difference=b-a;
        percentChange=a>0&&Double.isFinite(difference/a*100)?difference/a*100:null;
        uniformityChangePoints=paired==total&&a>0&&b>0?(bmin/b-amin/a)*100:null;
        differences=changes;
    }
    public double differenceAt(int i){return differences[i];}
    public static SurveyComparison compare(CanopyGrid a,CanopyGrid b){
        if(a==null||b==null||a.size()!=b.size()||!a.basis().equals(b.basis()))return null;
        int total=a.size()*a.size(),paired=0;
        double sumA=0,sumB=0,minA=Double.POSITIVE_INFINITY,minB=Double.POSITIVE_INFINITY;
        double[] changes=new double[total];java.util.Arrays.fill(changes,Double.NaN);
        for(int i=0;i<total;i++){
            double x=a.value(i),y=b.value(i);
            if(!Double.isFinite(x)||!Double.isFinite(y))continue;
            changes[i]=y-x;sumA+=x;sumB+=y;minA=Math.min(minA,x);minB=Math.min(minB,y);paired++;
        }
        return paired==0?null:new SurveyComparison(total,paired,sumA/paired,sumB/paired,minA,minB,changes);
    }
}
