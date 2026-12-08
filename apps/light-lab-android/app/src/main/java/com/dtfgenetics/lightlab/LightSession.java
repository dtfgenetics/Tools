package com.dtfgenetics.lightlab;

/** Integrates accepted experimental estimates only. Invalid readings and gaps break continuity. */
public final class LightSession {
    private final String basis;
    private long last=-1,count=0;
    private double previous,mean,min=Double.POSITIVE_INFINITY,max=Double.NEGATIVE_INFINITY,integral,coveredSeconds;
    public LightSession(String basis){
        if(!"ppfd".equals(basis)&&!"eppfd".equals(basis)&&!"lux".equals(basis))throw new IllegalArgumentException("Invalid basis");
        this.basis=basis;
    }
    public void gap(){last=-1;}
    public boolean accept(long timestampNs,double value){
        if(timestampNs<0||!Double.isFinite(value)||value<0||value>1e9){gap();return false;}
        if(last>=0&&timestampNs<=last){gap();return false;}
        if(last>=0){
            double dt=(timestampNs-last)/1e9;
            if(dt<=2){integral+=(previous+value)*0.5*dt;coveredSeconds+=dt;}
        }
        previous=value;last=timestampNs;count++;
        mean+=(value-mean)/count;min=Math.min(min,value);max=Math.max(max,value);
        return true;
    }
    public long count(){return count;}
    public double min(){return count==0?Double.NaN:min;}
    public double max(){return count==0?Double.NaN:max;}
    public double mean(){return count==0?Double.NaN:mean;}
    public double coveredSeconds(){return coveredSeconds;}
    public Double dose(){return "lux".equals(basis)?null:integral/1e6;}
    public String basis(){return basis;}
}
