"""Offline trusted-source DNG inspection. No device calibration or image upload."""
import argparse
import json
import math
import pathlib
import sys
import numpy as np

MAX_FILE_BYTES = 128 * 1024 * 1024
MAX_PIXELS = 64_000_000

def number(v, lo, hi):
    if isinstance(v, (bool, np.bool_)):
        return None
    try:
        n = float(v)
    except (ValueError, TypeError, OverflowError):
        return None
    return n if math.isfinite(n) and lo <= n <= hi else None

def integer(v, lo, hi):
    n = number(v, lo, hi)
    if n is None or n != int(n):
        raise ValueError("Invalid integer metadata")
    return int(n)

def summarize(d):
    raw = d.get("raw")
    if not isinstance(raw, np.ndarray) or raw.dtype != np.uint16 or raw.ndim not in (2, 3):
        raise ValueError("Expected uint16 decoded sensor array")
    h, w = raw.shape[:2]
    if h<2 or w<2 or h*w>MAX_PIXELS or raw.size>MAX_PIXELS*3:
        raise ValueError("Unsupported sensor dimensions")
    if (w,h)!=(integer(d.get("width"),2,MAX_PIXELS),integer(d.get("height"),2,MAX_PIXELS)):
        raise ValueError("Metadata/array geometry mismatch")
    spp=integer(d.get("samples_per_pixel"),1,3)
    photo=integer(d.get("photometric_interpretation"),0,65535)
    if (raw.ndim==2 and spp!=1) or (raw.ndim==3 and (spp!=3 or raw.shape[2]!=3)):
        raise ValueError("Sample layout mismatch")
    if photo==32803 and raw.ndim==2:
        kind="bayer-cfa"
    elif photo==34892 and raw.ndim==3:
        kind="linear-raw-processed-path-unknown"
    else:
        raise ValueError("Unsupported photometric layout")
    bits=integer(d.get("bits_per_sample"),1,16)
    white=number(d.get("white_level"),1,65535)
    black=d.get("black_level", [])
    if not isinstance(black,(list,tuple)) or len(black)>16:
        raise ValueError("Unsupported black levels")
    black=[number(v,0,65535) for v in black]
    if any(v is None for v in black):
        raise ValueError("Invalid black level")
    active=d.get("active_area")
    if d.get("has_active_area") is True:
        if not isinstance(active,(list,tuple)) or len(active)!=4:
            raise ValueError("Invalid active area")
        top,left,bottom,right=[integer(v,0,max(h,w)) for v in active]
        if not (0<=top<bottom<=h and 0<=left<right<=w):
            raise ValueError("Active area outside decoded array")
    else:
        top,left,bottom,right=0,0,h,w
    result={"schema":"thc-light-dng-inspection@1","status":"uncalibrated-metadata-diagnostic",
            "layout":kind,"width":w,"height":h,"bitsPerSample":bits,
            "compression":integer(d.get("compression"),0,65535),
            "activeArea":[top,left,bottom,right],"activeAreaReported":d.get("has_active_area") is True,
            "reportedBlackLevels":black,"reportedWhiteLevel":white,
            "reportedISO":number(d.get("iso_speed"),1,1e7),
            "reportedExposureSeconds":number(d.get("exposure_time"),1e-9,3600),
            "reportedFNumber":number(d.get("f_number"),0.1,100),
            "linearizationTablePresent":d.get("linearization_table") is not None,
            "opcodePresent":any(d.get("opcode_list_"+str(i)) is not None for i in (1,2,3)),
            "parityStatistics":None,"physicalUnitsPermitted":False,"physicalDeviceValidated":False}
    # Exact array-coordinate parity, not a claim of physical sensor origin.
    if kind=="bayer-cfa":
        pattern=d.get("cfa_pattern")
        if not isinstance(pattern,(list,tuple)) or list(pattern) not in ([0,1,1,2],[2,1,1,0],[1,0,2,1],[1,2,0,1]):
            raise ValueError("Unsupported Bayer pattern")
        if (d.get("cfa_repeat_rows"),d.get("cfa_repeat_cols"))!=(2,2):
            raise ValueError("Unsupported CFA repeat")
        if (d.get("cfa_layout")!=1):
            raise ValueError("Unsupported CFA layout")
        result["cfaPattern"]=list(pattern)
        statistics=[]
        for row in range(2):
            for col in range(2):
                # Preserve full decoded array parity even when active area starts on odd coordinates.
                v=raw[top+(row-top)%2:bottom:2,left+(col-left)%2:right:2]
                if not v.size:
                    raise ValueError("Missing active-area parity")
                statistics.append({"rowParity":row,"columnParity":col,"count":int(v.size),
                                   "meanRawCounts":float(v.mean(dtype=np.float64)),
                                   "minimum":int(v.min()),"maximum":int(v.max()),
                                   "atOrAboveReportedWhiteFraction":float(np.count_nonzero(v>=white)/v.size) if white is not None else None})
        result["parityStatistics"]=statistics
    return result

def main():
    p=argparse.ArgumentParser()
    p.add_argument("file",type=pathlib.Path)
    p.add_argument("--trusted-local-file",action="store_true",required=True)
    a=p.parse_args()
    if not a.file.is_file() or a.file.suffix.lower()!=".dng" or not 0<a.file.stat().st_size<=MAX_FILE_BYTES:
        p.error("Expected a local DNG no larger than 128 MiB")
    import dngparser
    print(json.dumps(summarize(dngparser.load_dng(a.file)),allow_nan=False))
if __name__=="__main__":
    main()
