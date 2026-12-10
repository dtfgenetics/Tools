# Offline conceptual Atlas section pack

Run from the Tools repository root using Node 20+ and Python 3:

```sh
node scripts/geometry/build-section-pack.mjs scripts/geometry/fixtures/conceptual-section.json /tmp/atlas-section-pack
npm run test:atlas-section-pack
```

The output directory must not exist. Each named section is validated using the Annotorious-derived annotation geometry, triangulated using Earcut, indexed using the BVH-derived bounds code, verified with Meshoptimizer's lossless codecs, and exported using the existing Python GLB writer. The report records geometric area, bounds, vertex/triangle counts and raw versus encoded geometry bytes. **The GLBs themselves are uncompressed**: compressed geometry byte counts are diagnostic, not a compressed GLB delivery claim. The bounds index is a coarse spatial query, not polygon selection or triangle raycasting. Coordinates are dimensionless; this fixture is illustrative, not a cannabis-specific reconstruction or calibrated microscopy. Asset publishing remains a separate release gate. No external packages are required.

