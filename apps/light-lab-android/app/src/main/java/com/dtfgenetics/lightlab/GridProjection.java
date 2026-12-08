package com.dtfgenetics.lightlab;

import java.util.*;

/** Orthographic projection of measured grid cells, not a reconstructed physical surface. */
public final class GridProjection {
    public static final class Point {
        public final double x,y,depth;
        Point(double x,double y,double depth){this.x=x;this.y=y;this.depth=depth;}
    }
    private final double cos,sin;
    public GridProjection(double azimuth){
        if(!Double.isFinite(azimuth))throw new IllegalArgumentException("Invalid azimuth");
        double radians=Math.toRadians(azimuth%360);cos=Math.cos(radians);sin=Math.sin(radians);
    }
    public Point point(double x,double z,double height){
        double depth=x*sin+z*cos;
        return new Point(x*cos-z*sin,depth*.45-height,depth);
    }
    public double height(double value,double scale){
        if(!Double.isFinite(value)||value<0||!Double.isFinite(scale)||scale<=0||value>scale)throw new IllegalArgumentException("Invalid measurement or scale");
        return value/scale*1.15;
    }
    public int[] drawOrder(int size){
        if(size!=3&&size!=5)throw new IllegalArgumentException("Invalid grid");
        Integer[] indices=new Integer[size*size];for(int i=0;i<indices.length;i++)indices[i]=i;
        Arrays.sort(indices,Comparator.comparingDouble(i->point(i%size-(size-1)/2.0,i/size-(size-1)/2.0,0).depth));
        int[] order=new int[indices.length];for(int i=0;i<order.length;i++)order[i]=indices[i];return order;
    }
}
