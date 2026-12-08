package com.dtfgenetics.lightlab;

/** Measured grid cells only. Unmeasured cells are not zero and are not interpolated. */
public final class CanopyGrid {
    private final int size;
    private final String basis;
    private final double[] values;
    private final long[] timestamps;
    private int armed=-1, count;
    private long after=-1, lastRecorded=-1;
    public CanopyGrid(int size,String basis){
        if((size!=3&&size!=5)||(!"ppfd".equals(basis)&&!"eppfd".equals(basis)&&!"lux".equals(basis)))throw new IllegalArgumentException("Invalid grid");
        this.size=size;this.basis=basis;values=new double[size*size];timestamps=new long[size*size];
        java.util.Arrays.fill(values,Double.NaN);java.util.Arrays.fill(timestamps,-1);
    }
    /** Restore a historical snapshot. Missing cells remain NaN; chronology is not re-used for live capture. */
    public static CanopyGrid restore(int size,String basis,double[] values,long[] timestamps){
        CanopyGrid grid=new CanopyGrid(size,basis);
        if(values==null||timestamps==null||values.length!=size*size||timestamps.length!=values.length)throw new IllegalArgumentException("Invalid snapshot");
        java.util.HashSet<Long> seen=new java.util.HashSet<>();
        for(int i=0;i<values.length;i++){
            double v=values[i];long ts=timestamps[i];
            if(Double.isNaN(v)&&ts==-1)continue;
            if(!Double.isFinite(v)||v<0||v>1e9||ts<0||!seen.add(ts))throw new IllegalArgumentException("Invalid snapshot cell");
            grid.values[i]=v;grid.timestamps[i]=ts;grid.count++;grid.lastRecorded=Math.max(grid.lastRecorded,ts);
        }
        return grid;
    }
    public int size(){return size;}
    public String basis(){return basis;}
    public int count(){return count;}
    public int armed(){return armed;}
    private boolean cell(int index){return index>=0&&index<values.length;}
    public boolean arm(int index,long afterTimestamp){
        if(!cell(index)||afterTimestamp<0||afterTimestamp<lastRecorded)return false;
        armed=index;after=afterTimestamp;return true;
    }
    public void cancel(){armed=-1;}
    public boolean record(long timestamp,double value,boolean stable,int frames){
        if(armed<0||timestamp<=after||timestamp<=lastRecorded||!stable||frames!=10||!Double.isFinite(value)||value<0||value>1e9)return false;
        if(Double.isNaN(values[armed]))count++;
        values[armed]=value;timestamps[armed]=timestamp;lastRecorded=timestamp;armed=-1;return true;
    }
    public double value(int i){if(!cell(i))throw new IndexOutOfBoundsException();return values[i];}
    public long timestamp(int i){if(!cell(i))throw new IndexOutOfBoundsException();return timestamps[i];}
    public double mean(){if(count==0)return Double.NaN;double sum=0;for(double v:values)if(Double.isFinite(v))sum+=v;return sum/count;}
    public double min(){double min=Double.POSITIVE_INFINITY;for(double v:values)if(Double.isFinite(v))min=Math.min(min,v);return count==0?Double.NaN:min;}
    public double max(){double max=Double.NEGATIVE_INFINITY;for(double v:values)if(Double.isFinite(v))max=Math.max(max,v);return count==0?Double.NaN:max;}
    public double uniformity(){double m=mean();return count==values.length&&m>0?min()/m:Double.NaN;}
}
