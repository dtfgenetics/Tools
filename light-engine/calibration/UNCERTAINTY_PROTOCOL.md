# Measurement uncertainty laboratory

The native paired capture validator checks schema, fixed camera settings, timestamp order, distinct raw hashes, sample counts, difference means and mathematically possible centered difference SD bounds based on the individual frame variances. It does not have original RAW bytes and cannot authenticate the statistics. It does not estimate certified read noise.

The combined holdout repeatability analyzer rebuilds the original study and reports pooled within-session relative SD and the relative SD of equally weighted session means at each ISO and Bayer site. It does not divide by sqrt(sample count), assume session independence, infer absolute measurement error, or combine the two statistics. Sessions are operator labels; uncertainty of these estimates and correlations remain unresolved.

The separate manual budget accepts sensitivity-weighted relative standard uncertainty contributions in percent, with distinct evidence IDs and documented methods for repeatability, reference instrument, spectral mismatch, angular response, response model and environmental drift. Missing contributions prevent calculation. Nonoverlap must be explicitly declared; distinct IDs alone do not establish independence. With unknown covariance, the sum is an upper bound on the combined standard deviation, not an estimated standard deviation. RSS is only provided when zero covariance is explicitly assumed. No coverage factor, expanded uncertainty or confidence interval is inferred. The inputs are not independently verified, and this budget never activates calibration. No live meter integration.

## Conditional Monte Carlo distribution propagation

The new laboratory module `monte-carlo-uncertainty.mjs` reuses all six required
uncertainty components and the existing manual budget validator. It accepts documented
centered normal, rectangular or symmetric triangular distributions with standard
uncertainties already sensitivity-weighted in relative percent. An explicit independent,
additive model and evidence for each distribution, independence and nonoverlapping effects
are required. Zero covariance alone is not sufficient for independence. No automatic
choice of distribution or physical uncertainty is inferred.

For each draw, Y = nominal value × (1 + sum of independent centered relative contributions).
Each supported distribution has unit theoretical variance before scaling. The module uses
two reproducible batches of 65,536 draws and compares their means, standard deviations
and equal-tail quantiles with each other and the analytic independent standard uncertainty.
The fixed 3% mean/SD and 6% quantile agreement tolerances are numerical engineering
screens, not metrological certification or a formal convergence proof. A negative sampled
output withholds the interval instead of silently truncating the distribution. A finite run
cannot prove absence of probability outside the physical domain. Invalid or incomplete
inputs, zero total uncertainty, and failed numerical screening also withhold the interval.

The interval targets 95% of the **assumed simulated distribution**, not verified physical
measurement coverage or a confidence interval on the phone's true accuracy. No calibration
is activated. This is an intentionally limited additive independent model; use the existing
correlated analytic budget for correlated linear terms and develop a separately validated
joint-distribution model before simulating correlated/nonlinear response.

Run `node light-engine/calibration/monte-carlo-uncertainty.test.mjs`. Tests compare the
simulation against analytical normal, uniform and triangular quantiles, test reproducibility,
reject incomplete evidence, and withhold intervals for physically impossible draws.
