import Foundation

/// Orthographic display of measured intensity columns, never physical canopy height.
public struct IOSGridProjection: Sendable {
    public struct Point: Sendable { public let x:Double,y:Double,depth:Double }
    private let cosine:Double,sine:Double
    public init?(azimuth:Double){
        guard azimuth.isFinite else{return nil}
        let radians=azimuth.truncatingRemainder(dividingBy:360)*Double.pi/180
        cosine=cos(radians);sine=sin(radians)
    }
    public func point(x:Double,z:Double,height:Double)->Point{
        let depth=x*sine+z*cosine
        return .init(x:x*cosine-z*sine,y:depth*0.45-height,depth:depth)
    }
    public func height(value:Double,scale:Double)->Double?{
        guard value.isFinite,value>=0,scale.isFinite,scale>0,value<=scale else{return nil}
        return value/scale*1.15
    }
    public func drawOrder(size:Int)->[Int]{
        guard size==3 || size==5 else{return []}
        let center=Double(size-1)/2
        return Array(0..<size*size).sorted{a,b in
            let x=point(x:Double(a%size)-center,z:Double(a/size)-center,height:0).depth
            let y=point(x:Double(b%size)-center,z:Double(b/size)-center,height:0).depth
            return x==y ? a<b : x<y
        }
    }
}
