"""Export validated section data from the Node pipeline via the existing GLB writer."""
import json
import sys
from glb_export import write_glb

def main():
    if len(sys.argv) != 2:
        raise SystemExit("usage: export-section-glb.py OUTPUT")
    data = json.load(sys.stdin)
    positions, indices = data["positions"], data["indices"]
    if len(positions) % 3 or len(indices) % 3:
        raise ValueError("invalid mesh array lengths")
    vertices = [positions[i:i+3] for i in range(0, len(positions), 3)]
    faces = [indices[i:i+3] for i in range(0, len(indices), 3)]
    write_glb(sys.argv[1], vertices, faces)

if __name__ == "__main__":
    main()
