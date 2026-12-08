import SwiftUI
import THCSignal

struct IOSGridColumnChart: View {
    let grid:IOSMeasuredGrid
    @State private var azimuth=45.0
    private var scale:Double {max(grid.maximum ?? 0,1e-12)}
    var body:some View {
        VStack(alignment:.leading,spacing:12){
            Text("Measured intensity columns").font(.headline)
            Text("Column height represents intensity, not canopy height. Gray tiles are unmeasured. No interpolated surface.").font(.footnote)
            Canvas { context,size in
                guard let projection=IOSGridProjection(azimuth:azimuth) else{return}
                let step=min(size.width/Double(grid.size+2),size.height/Double(grid.size+2))
                let center=Double(grid.size-1)/2
                func screen(_ x:Double,_ z:Double,_ h:Double)->CGPoint{
                    let p=projection.point(x:x,z:z,height:h)
                    return CGPoint(x:size.width/2+p.x*step,y:size.height*0.60+p.y*step)
                }
                func polygon(_ points:[CGPoint],color:Color){
                    guard let first=points.first else{return}
                    var path=Path();path.move(to:first)
                    for p in points.dropFirst(){path.addLine(to:p)}
                    path.closeSubpath()
                    context.fill(path,with:.color(color));context.stroke(path,with:.color(.secondary.opacity(0.45)),lineWidth:0.6)
                }
                for i in projection.drawOrder(size:grid.size){
                    let x=Double(i%grid.size)-center,z=Double(i/grid.size)-center
                    let corners=[(x-0.42,z-0.42),(x+0.42,z-0.42),(x+0.42,z+0.42),(x-0.42,z+0.42)]
                    let base=corners.map{screen($0.0,$0.1,0)}
                    guard let v=grid.cells[i]?.value,let h=projection.height(value:v,scale:scale) else{polygon(base,color:.gray.opacity(0.22));continue}
                    let top=corners.map{screen($0.0,$0.1,h)}
                    // Near-facing edges only. A camera-facing normal has positive projected depth.
                    for j in 0..<4{
                        let k=(j+1)%4
                        let mx=(corners[j].0+corners[k].0)/2-x,mz=(corners[j].1+corners[k].1)/2-z
                        if projection.point(x:mx,z:mz,height:0).depth>0{
                            polygon([base[j],base[k],top[k],top[j]],color:.green.opacity(0.40+0.25*v/scale))
                        }
                    }
                    polygon(top,color:.green.opacity(0.35+0.60*v/scale))
                }
            }.frame(height:270)
                .accessibilityLabel("Rotatable measured intensity column chart")
                .accessibilityHint("Use the grid for individual numeric readings")
            Text("Viewing angle \(Int(azimuth))°")
            Slider(value:$azimuth,in:0...359,step:1).accessibilityLabel("Viewing angle")
            Text("Intensity scale: 0–"+(grid.maximum ?? 0).formatted(.number.precision(.fractionLength(1)))+" "+(grid.basis == .lux ? "lx":"µmol/m²/s"))
                .font(.caption)
            Text("Experimental, not certified.").font(.caption).foregroundStyle(.secondary)
        }
    }
}
