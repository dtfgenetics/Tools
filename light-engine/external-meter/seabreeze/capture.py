"""Ocean Optics laboratory spectral acquisition using pinned SeaBreeze.
Raw arbitrary units only. No irradiance or photon flux inference.
"""
import argparse
import datetime as dt
import json
import math
import statistics
import sys

MAX_PIXELS=16384
MAX_FRAMES=10

def number(value, label):
    if isinstance(value, (bool,str,bytes)):
        raise ValueError("Invalid "+label)
    try:
        v=float(value)
    except (TypeError,ValueError,OverflowError) as exc:
        raise ValueError("Invalid "+label) from exc
    if not math.isfinite(v):
        raise ValueError("Nonfinite "+label)
    return v

def vector(values, label):
    result=[]
    for v in values:
        if len(result)>=MAX_PIXELS:
            raise ValueError("Too many spectral samples")
        result.append(number(v,label))
    if len(result)<2:
        raise ValueError("Incomplete "+label)
    return result

def capture(spec, model, integration_us, frames, confirm, reference_id):
    if type(integration_us) is not int or not 1<=integration_us<=10_000_000:
        raise ValueError("Invalid integration time")
    if type(frames) is not int or not 3<=frames<=MAX_FRAMES:
        raise ValueError("Expected 3–10 frames per condition")
    if not isinstance(reference_id,str) or not reference_id.strip() or len(reference_id)>200:
        raise ValueError("Reference setup ID required")
    if not isinstance(model,str) or not model.strip() or len(model)>100 or spec.model!=model:
        raise ValueError("Unexpected spectrometer model")
    low,high=spec.integration_time_micros_limits
    if not low<=integration_us<=high:
        raise ValueError("Integration time outside instrument limits")
    max_count=number(spec.max_intensity,"instrument maximum")
    if max_count<=0:
        raise ValueError("Invalid instrument maximum")
    wavelengths=vector(spec.wavelengths(),"wavelength")
    if any(not 100<=v<=2500 for v in wavelengths) or any(b<=a for a,b in zip(wavelengths,wavelengths[1:])):
        raise ValueError("Expected increasing wavelength grid")
    spec.integration_time_micros(integration_us)
    def acquire(condition):
        if not confirm(condition):
            raise ValueError("Operator cancelled capture")
        # Flush one reading after changing the optical condition; no timing claim.
        spec.intensities(correct_dark_counts=False,correct_nonlinearity=False)
        readings=[]
        for _ in range(frames):
            values=vector(spec.intensities(correct_dark_counts=False,correct_nonlinearity=False),"intensity")
            if len(values)!=len(wavelengths) or any(v<0 or v>=0.98*max_count for v in values):
                raise ValueError("Invalid or near-reported-maximum reading")
            readings.append(values)
        if vector(spec.wavelengths(),"wavelength")!=wavelengths:
            raise ValueError("Wavelength grid changed during acquisition")
        return readings
    dark=acquire("dark")
    light=acquire("illuminated")
    # Keep paired frames, including negative differences; no clipping or spectral extrapolation.
    points=[]
    for i,nm in enumerate(wavelengths):
        d=[r[i] for r in dark];l=[r[i] for r in light]
        points.append({"wavelengthNm":nm,"darkMedianAU":statistics.median(d),
                       "lightMedianAU":statistics.median(l),
                       "differenceAU":statistics.median(l)-statistics.median(d),
                       "darkFramesAU":d,"lightFramesAU":l})
    if not any(p["differenceAU"]>0 for p in points):
        raise ValueError("No positive dark-subtracted signal")
    return {"schema":"thc-light-seabreeze-reference@1",
            "status":"arbitrary-unit-spectral-evidence-not-irradiance",
            "model":model,"referenceSetupId":reference_id,
            "integrationTimeMicros":integration_us,"framesPerCondition":frames,
            "exportedAtUtc":dt.datetime.now(dt.timezone.utc).isoformat(),
            "reportedMaxIntensityAU":max_count,"nearMaximumRejectionFraction":0.98,
            "driverDarkCorrection":False,"driverNonlinearityCorrection":False,
            "samples":points,"physicalUnitsPermitted":False,"physicalDeviceValidated":False}

def run_capture(factory, model, integration_us, frames, confirm, reference_id):
    spec=factory()
    try:
        return capture(spec,model,integration_us,frames,confirm,reference_id)
    finally:
        spec.close()

def open_one():
    import seabreeze
    seabreeze.use("pyseabreeze")
    from seabreeze.spectrometers import Spectrometer,list_devices
    devices=list_devices()
    if len(devices)!=1:
        raise ValueError("Connect exactly one supported spectrometer")
    return Spectrometer(devices[0])

def prompt(condition):
    message=("Cover the optical input completely" if condition=="dark" else
             "Expose the same optical configuration to the reference light")
    print(message+"; type READY to acquire, or anything else to cancel.",file=sys.stderr)
    return input().strip()=="READY"

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--live-usb",action="store_true",required=True)
    parser.add_argument("--model",required=True)
    parser.add_argument("--integration-us",type=int,required=True)
    parser.add_argument("--frames",type=int,default=5)
    parser.add_argument("--reference-setup-id",required=True)
    a=parser.parse_args()
    try:
        result=run_capture(open_one,a.model,a.integration_us,a.frames,prompt,a.reference_setup_id)
        print(json.dumps(result,allow_nan=False))
    except (Exception,KeyboardInterrupt) as exc:
        print("Acquisition failed: "+str(exc),file=sys.stderr)
        return 1
    return 0

if __name__=="__main__":
    raise SystemExit(main())
