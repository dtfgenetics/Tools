package com.dtfgenetics.lightlab;

import android.content.Context;
import android.graphics.*;
import android.view.View;
import java.util.Locale;

/** Measured columns at discrete positions. No inferred values or physical height. */
final class CanopyColumnView extends View {
    private final CanopyGrid grid;
    private final Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG);
    private final double maximum,scale;
    private double azimuth=45;
    private float pixels,originX,originY;
    CanopyColumnView(Context context,CanopyGrid grid){
        super(context);this.grid=grid;maximum=grid.max();scale=Double.isFinite(maximum)&&maximum>0?maximum:1;
        setContentDescription("Three-dimensional intensity chart, "+grid.count()+" measured points of "+grid.size()*grid.size()+". Column heights represent readings, not plant height. Exact values remain in the two-dimensional grid.");
        setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_YES);
    }
    void rotate(int degrees){azimuth=degrees;invalidate();}
    private void polygon(Canvas canvas,int color,GridProjection.Point... points){
        Path path=new Path();path.moveTo(originX+(float)points[0].x*pixels,originY+(float)points[0].y*pixels);
        for(int i=1;i<points.length;i++)path.lineTo(originX+(float)points[i].x*pixels,originY+(float)points[i].y*pixels);
        path.close();paint.setColor(color);paint.setStyle(Paint.Style.FILL);canvas.drawPath(path,paint);
        paint.setColor(0xff283b43);paint.setStyle(Paint.Style.STROKE);paint.setStrokeWidth(1);canvas.drawPath(path,paint);paint.setStyle(Paint.Style.FILL);
    }
    @Override protected void onDraw(Canvas canvas){
        super.onDraw(canvas);canvas.drawColor(0xfff2f6f5);
        int n=grid.size();double edge=n/2.0;
        GridProjection p=new GridProjection(azimuth);
        double minX=Double.POSITIVE_INFINITY,maxX=Double.NEGATIVE_INFINITY,minY=Double.POSITIVE_INFINITY,maxY=Double.NEGATIVE_INFINITY;
        for(double x:new double[]{-edge,edge})for(double z:new double[]{-edge,edge})for(double h:new double[]{0,1.15}){
            GridProjection.Point q=p.point(x,z,h);minX=Math.min(minX,q.x);maxX=Math.max(maxX,q.x);minY=Math.min(minY,q.y);maxY=Math.max(maxY,q.y);
        }
        float margin=12*getResources().getDisplayMetrics().density;
        pixels=(float)Math.min((getWidth()-2*margin)/(maxX-minX),(getHeight()-2*margin)/(maxY-minY));
        if(pixels<=0)return;
        originX=(float)((getWidth()-(maxX-minX)*pixels)/2-minX*pixels);
        originY=(float)((getHeight()-(maxY-minY)*pixels)/2-minY*pixels);
        for(int i:p.drawOrder(n)){
            double x=i%n-(n-1)/2.0,z=i/n-(n-1)/2.0,s=.42;
            double v=grid.value(i);
            GridProjection.Point[] base={p.point(x-s,z-s,0),p.point(x+s,z-s,0),p.point(x+s,z+s,0),p.point(x-s,z+s,0)};
            polygon(canvas,Double.isFinite(v)?0xffc5d8d3:0xffe3e6e6,base);
            if(!Double.isFinite(v))continue;
            double h=p.height(v,scale);
            GridProjection.Point[] top={p.point(x-s,z-s,h),p.point(x+s,z-s,h),p.point(x+s,z+s,h),p.point(x-s,z+s,h)};
            if(h>0){
                // Draw only the two camera-facing faces, back to front.
                for(int j=0;j<4;j++){int k=(j+1)%4;double sideDepth=(base[j].depth+base[k].depth)/2;
                    if(sideDepth>p.point(x,z,0).depth+1e-10)polygon(canvas,j%2==0?0xff25796e:0xff18574f,base[j],base[k],top[k],top[j]);}
            }
            polygon(canvas,0xff43b39b,top);
        }
    }
}
