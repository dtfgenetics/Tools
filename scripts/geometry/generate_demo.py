"""Generate a non-species-specific curved vascular geometry demonstration."""
import argparse
from pathlib import Path
from mesh import catmull_rom, tube, merge
from obj_export import write_obj

def build_demo():
    paths = [
        ([(0,0,0),(0,1,0),(.1,2,0),(.2,3,0)], .08),
        ([(0,1,0),(.5,1.5,0),(1,1.8,.2)], .035),
        ([(.1,2,0),(-.4,2.4,0),(-.8,2.7,.2)], .025),
    ]
    return merge([tube(catmull_rom(points),radius,segments=12,cap_start=True)
                  for points,radius in paths])

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output',type=Path)
    args=parser.parse_args()
    args.output.parent.mkdir(parents=True,exist_ok=True)
    write_obj(args.output,*build_demo())

if __name__=='__main__':
    main()
