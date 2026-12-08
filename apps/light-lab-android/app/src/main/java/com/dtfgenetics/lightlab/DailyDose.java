package com.dtfgenetics.lightlab;

import java.time.*;
import java.util.*;

/** Stationary, covered photon dose only. Civil days use the selected zone's actual length. */
public final class DailyDose {
    public static final class Slice {
        public final LocalDate date;
        public final long dayStart,dayEnd;
        public long first=Long.MAX_VALUE,last=Long.MIN_VALUE,coveredMillis;
        public double dose;
        Slice(LocalDate date,ZoneId zone){
            this.date=date;dayStart=date.atStartOfDay(zone).toInstant().toEpochMilli();
            dayEnd=date.plusDays(1).atStartOfDay(zone).toInstant().toEpochMilli();
        }
    }
    private final ZoneId zone;
    private final TreeMap<LocalDate,Slice> days=new TreeMap<>();
    private long previous=-1,latest=-1;
    private double previousValue;
    public DailyDose(ZoneId zone){this.zone=Objects.requireNonNull(zone);}
    public void gap(){previous=-1;}
    public boolean accept(long epochMillis,double value){
        if(epochMillis<=0||epochMillis<=latest||!Double.isFinite(value)||value<0||value>1e9){gap();return false;}
        if(previous>0&&epochMillis-previous<=2000){
            long a=previous;
            while(a<epochMillis){
                LocalDate date=Instant.ofEpochMilli(a).atZone(zone).toLocalDate();
                Slice s=days.computeIfAbsent(date,d->new Slice(d,zone));
                long b=Math.min(epochMillis,s.dayEnd);
                if(b<=a){gap();return false;}
                double va=previousValue+(value-previousValue)*(a-previous)/(double)(epochMillis-previous);
                double vb=previousValue+(value-previousValue)*(b-previous)/(double)(epochMillis-previous);
                s.dose+=(va+vb)*.5*(b-a)/1e9;
                s.coveredMillis+=b-a;s.first=Math.min(s.first,a);s.last=Math.max(s.last,b);
                a=b;
            }
        }
        previous=epochMillis;latest=epochMillis;previousValue=value;return true;
    }
    public Collection<Slice> slices(){return Collections.unmodifiableCollection(days.values());}
    public static final class Segment {
        public final long start,end,covered;
        public final double dose;
        public Segment(long start,long end,long covered,double dose){this.start=start;this.end=end;this.covered=covered;this.dose=dose;}
    }
    public static final class Total {
        public final long covered,dayMillis;
        public final double dose;
        Total(long covered,long dayMillis,double dose){this.covered=covered;this.dayMillis=dayMillis;this.dose=dose;}
        public double coveragePercent(){return 100.0*covered/dayMillis;}
        public boolean complete(){return covered==dayMillis;}
    }
    /** Reject overlapping envelopes, invalid totals, and out-of-day records instead of double counting. */
    public static Total aggregate(LocalDate date,ZoneId zone,List<Segment> segments){
        if(date==null||zone==null||segments==null||segments.isEmpty())return null;
        Slice day=new Slice(date,zone);long length=day.dayEnd-day.dayStart;
        if(length<=0||segments.stream().anyMatch(Objects::isNull))return null;
        List<Segment> sorted=new ArrayList<>(segments);sorted.sort(Comparator.comparingLong(s->s.start));
        long last=day.dayStart,covered=0;double dose=0;
        for(Segment s:sorted){
            if(s.start<last||s.end<=s.start||s.end>day.dayEnd||s.covered<=0||s.covered>s.end-s.start||
                !Double.isFinite(s.dose)||s.dose<0||s.dose>s.covered+1e-9)return null;
            last=s.end;covered+=s.covered;dose+=s.dose;
        }
        return covered<=length&&Double.isFinite(dose)?new Total(covered,length,dose):null;
    }
}
