#!/usr/bin/env python3
"""Extract source-located optical research curves, never phone coefficients."""
import argparse
import hashlib
import io
import json
import math
from pathlib import Path
import runpy
import unittest
from zipfile import ZipFile
import openpyxl

source = runpy.run_path(str(Path(__file__).with_name("acquire-frost-reference.py")))
CHANNELS = ("610nm","680nm","730nm","760nm","810nm","860nm","560nm","585nm","645nm",
            "705nm","900nm","940nm","410nm","435nm","460nm","485nm","510nm","535nm")

def number(v):
    return type(v) in (float, int) and math.isfinite(v)

def curve(sheet, start, stop, first, count, names):
    rows = []
    skipped = []
    for idx, cells in enumerate(sheet.iter_rows(min_row=start,max_row=stop,min_col=first,
                                                max_col=first+count,values_only=True),start):
        if all(v is None for v in cells):
            continue
        if not number(cells[0]) or cells[0]<=0:
            skipped.append(idx)
            continue
        rows.append({"sourceRow":idx,"wavelengthNm":cells[0],
                     "values":[v if number(v) else None for v in cells[1:]]})
    if not rows:
        raise ValueError("Missing numeric wavelength table")
    columns=[]
    for i,name in enumerate(names):
        vals=[r["values"][i] for r in rows if r["values"][i] is not None]
        columns.append({"name":name,"numericCount":len(vals),"missingCount":len(rows)-len(vals),
                        "minimum":min(vals) if vals else None,"maximum":max(vals) if vals else None,
                        "negativeCount":sum(v<0 for v in vals)})
    wave=[r["wavelengthNm"] for r in rows]
    return {"sheet":sheet.title,"firstSourceColumn":first,"headerRow":start-1,
            "channelNames":list(names),"rows":rows,"summary":{"rows":len(rows),
            "wavelengthRangeNm":[min(wave),max(wave)],"strictlyIncreasing":all(b>a for a,b in zip(wave,wave[1:])),
            "skippedNonWavelengthRows":skipped,"columns":columns}}

def extract(book):
    if [book["Fig.4"].cell(5,c).value for c in (1,2)] != ["Wavelength [nm]","Transmission [%]"]:
        raise ValueError("Unexpected long-pass filter headers")
    s=book["Fig.6"]
    for first in (1,21):
        if tuple(s.cell(6,c).value for c in range(first+1,first+19))!=CHANNELS:
            raise ValueError("Unexpected spectral response headers")
    if [book["Fig.8"].cell(5,c).value for c in (1,2,3)] != ["Wavelength [nm]","KG1","KG3"]:
        raise ValueError("Unexpected Schott headers")
    specs=[("longPassFilter","Fig.4",6,1356,1,1,("Transmission [%]",),"percent","measured"),
           ("manufacturerResponse","Fig.6",7,756,1,18,CHANNELS,"normalized-response","manufacturer-derived"),
           ("measuredBareResponse","Fig.6",7,756,21,18,CHANNELS,"source-response-scale","measured"),
           ("manufacturerSchottFilters","Fig.8",6,756,1,2,("KG1","KG3"),"fraction","manufacturer-interpolated")]
    out={}
    for key,sheet,start,stop,first,count,names,unit,origin in specs:
        table=curve(book[sheet],start,stop,first,count,names)
        out[key]={**table,"sourceValueUnit":unit,"origin":origin}
    return out

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("archive",type=Path)
    p.add_argument("--output",type=Path,required=True)
    a=p.parse_args()
    with a.archive.open("rb") as stream:
        source["check_stream"](stream,expected_md5=source["MD5"],limit=source["LIMIT"],expected_sha256=source["SHA256"])
    source["inspect_archive"](a.archive)
    with ZipFile(a.archive) as z:
        m=[m for m in z.infolist() if m.filename.endswith(".xlsx")][0]
        data=z.read(m)
    if hashlib.sha256(data).hexdigest()!=source["WORKBOOK_SHA256"]:
        raise ValueError("Workbook fingerprint mismatch")
    book=openpyxl.load_workbook(io.BytesIO(data),read_only=True,data_only=True,keep_links=False)
    try:
        tables=extract(book)
    finally:
        book.close()
    report={"schema":"thc-frost-optical-curves@1","doi":"10.5281/zenodo.8197128",
        "license":"CC-BY-4.0","archiveSha256":source["SHA256"],"workbookSha256":source["WORKBOOK_SHA256"],
        "status":"source-located-research-curves-not-calibration","tables":tables,
        "deviceProfileEligible":False,"physicalDeviceValidated":False}
    with a.output.open("x",encoding="utf-8") as out:
        json.dump(report,out,ensure_ascii=True,allow_nan=False,separators=(",",":"))
    print(json.dumps({**{k:v for k,v in report.items() if k!="tables"},
        "tables":{k:{a:b for a,b in v.items() if a!="rows"} for k,v in tables.items()}},allow_nan=False))

if __name__=="__main__":
    main()
