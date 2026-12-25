---
name: milky-way-atlas
description: Use when extending the Milky Way map, importing Gaia samples, or presenting Galactic structure measurements.
---

# Milky Way Atlas Data

## Keep measurements and models distinct

- Label Gaia DR3 sources, VLBI maser/parallax anchors, open-cluster catalogs, and fitted arm curves as separate layers with their own provenance.
- Do not assign Gaia stars to spiral arms just because they lie near a model curve. A fitted logarithmic spiral is a model overlay, not a source classification.
- Preserve source identifiers, measurement uncertainties, selection cuts, and the distance method so users can judge each layer.

## Gaia DR3 global sample

- The MAST TAP mirror exposes the Gaia DR3 source table as `dbo.gaia_source` at `https://mast.stsci.edu/vo-tap/api/v0.1/gaiadr3/sync`; the ESA TAP table name is not valid there.
- The current bounded atlas query uses `random_index < 1,650,000`, `phot_g_mean_mag < 17`, `parallax_over_error >= 5`, and `ruwe < 1.4`, capped at 100,000 rows. The random-index filter avoids taking the first source IDs as a spatially biased sample.
- The validated query result is bundled at `data/gaia_dr3_atlas_sample.csv.gz` so the map works without archive availability; query MAST only if that local sample is missing.
- The validation sample returned 99,136 sources; its median inverse-parallax distance was about 1.8 kpc, and only 89 sources were beyond 10 kpc. Do not describe this Gaia layer as a complete or dense whole-Galaxy census.
- Distances are `1000 / parallax_mas`. Keep parallax uncertainty visible and do not silently substitute photometric or model distances when measured parallax is missing.
- The Gaia atlas sample belongs in the viewer's primary 3D star layer, merged with the bright/named catalog by Gaia `source_id`; do not leave the larger sample isolated in a secondary overview panel. The separate 2D atlas may reuse the already-loaded raw sample instead of downloading it again.
- Verify the rendered 3D canvas, not just its loaded-star count. Distance fading must not set the distant Gaia sample to zero opacity: the previous 200–600 pc cutoff made 91.4% of the bundled atlas invisible despite the HUD reporting it as loaded.

## Independent Galactic structure anchors

- Reid et al. (2019), ApJ 885, 131 provides 199 VLBI trigonometric-parallax measurements of high-mass star-forming regions with arm designators and parallax uncertainties: `https://content.cld.iop.org/journals/0004-637X/885/2/131/revision1/apjab4a11t1_mrt.txt`.
- Denyshchenko et al. (2023) provides a fitted logarithmic-spiral arm model: `https://arxiv.org/abs/2308.14021`. Render these curves as model data, not as measured stars.
- A useful global map combines a bounded Gaia sample with individually measured tracers and a clearly labeled model overlay; it must not imply that any one layer is a complete map of the Milky Way.
