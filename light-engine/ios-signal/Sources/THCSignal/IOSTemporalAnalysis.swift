import Foundation

/// Frame-averaged processed video diagnostics; not photodiode flicker certification.
public struct IOSTemporalResult: Codable, Sendable {
    public let frameCount: Int
    public let durationSeconds: Double
    public let medianSampleRateHz: Double
    public let maxIntervalDeviationPercent: Double
    public let observedModulationPercent: Double
    public let coefficientOfVariationPercent: Double
    public let sampledFrequencyHz: Double?
    public let fitR2: Double?
    public let frequencyReason: String
}

public enum IOSTemporalAnalysis {
    private static func mean(_ values: [Double]) -> Double {
        values.reduce(0.0) { $0 + $1 / Double(values.count) }
    }

    public static func analyze(_ samples: [CaptureSample]) -> IOSTemporalResult? {
        guard (10...64).contains(samples.count), let first = samples.first,
              first.timestampSeconds.isFinite, first.timestampSeconds >= 0,
              first.exposureSeconds.isFinite, first.exposureSeconds > 0,
              first.iso.isFinite, first.iso > 0 else { return nil }
        guard samples.allSatisfy({ $0.timestampSeconds.isFinite &&
            $0.exposureSeconds == first.exposureSeconds && $0.iso == first.iso &&
            $0.relativeSignal.isFinite && $0.relativeSignal > 0 }) else { return nil }
        let t = samples.map { $0.timestampSeconds - first.timestampSeconds }
        guard let duration = t.last, duration > 0, duration <= 60 else { return nil }
        let intervals = zip(t,t.dropFirst()).map { $0.1 - $0.0 }
        guard intervals.allSatisfy({ $0.isFinite && $0 > 0 }) else { return nil }
        let ordered = intervals.sorted(), middle = ordered.count / 2
        let dt = ordered.count % 2 == 1 ? ordered[middle] : (ordered[middle-1]+ordered[middle])/2
        guard dt > 0, (1/dt).isFinite else { return nil }
        let jitter = intervals.map { abs($0/dt-1) }.max() ?? 0
        guard jitter.isFinite, (jitter*100).isFinite else { return nil }
        let raw = samples.map(\.relativeSignal), m = mean(raw)
        guard m.isFinite, m > 0 else { return nil }
        let y = raw.map { $0/m }, centered = y.map { $0-1 }
        let energy = centered.reduce(0.0) { $0+$1*$1 }
        let cv = sqrt(energy/Double(y.count-1))*100
        guard let lo=y.min(),let hi=y.max(), hi+lo>0, (hi+lo).isFinite, cv.isFinite else { return nil }
        let modulation = 100*(hi-lo)/(hi+lo)
        func result(_ reason:String,_ frequency:Double?=nil,_ r2:Double?=nil)->IOSTemporalResult {
            .init(frameCount:y.count,durationSeconds:duration,medianSampleRateHz:1/dt,
                  maxIntervalDeviationPercent:jitter*100,observedModulationPercent:modulation,
                  coefficientOfVariationPercent:cv,sampledFrequencyHz:frequency,fitR2:r2,frequencyReason:reason)
        }
        guard y.count>=32 else {return result("insufficient-samples")}
        guard jitter<=0.05 else {return result("irregular-cadence")}
        let lower=3/duration,upper=min(0.4/dt,0.25/first.exposureSeconds),step=1/(4*duration)
        guard lower<upper else{return result("insufficient-resolvable-band")}
        guard cv>=2,energy>0 else{return result("low-observed-variation")}
        var bestFrequency=0.0,bestR2=0.0
        let bins=min(1024,Int(min(1024,(upper-lower)/step)))
        for k in 0...bins {
            let f=lower+Double(k)*step
            let cosines=t.map{cos(2*Double.pi*f*$0)},sines=t.map{sin(2*Double.pi*f*$0)}
            let cm=mean(cosines),sm=mean(sines)
            var cc=0.0,ss=0.0,cs=0.0,cy=0.0,sy=0.0
            for i in t.indices {
                let c=cosines[i]-cm,s=sines[i]-sm
                cc+=c*c;ss+=s*s;cs+=c*s;cy+=c*centered[i];sy+=s*centered[i]
            }
            let det=cc*ss-cs*cs
            guard det>1e-10 else{continue}
            let a=(cy*ss-sy*cs)/det,b=(sy*cc-cy*cs)/det
            let r2=min(1,max(0,(a*cy+b*sy)/energy))
            if r2>bestR2 {bestR2=r2;bestFrequency=f}
        }
        guard bestR2>=0.8 else{return result("no-strong-sampled-periodicity")}
        guard bestFrequency>lower+step,bestFrequency<upper-step else{return result("candidate-near-band-edge")}
        return result("sampled-periodicity-only",bestFrequency,bestR2)
    }
}
