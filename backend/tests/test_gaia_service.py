import unittest
from io import BytesIO
from pathlib import Path
from unittest.mock import patch
from urllib.parse import parse_qs, urlparse

import pandas as pd

from services.gaia_service import GaiaService


class GalaxyAtlasQueryTests(unittest.TestCase):
    def test_bundled_sample_is_loaded_without_a_tap_request(self):
        sample_path = GaiaService.GALAXY_ATLAS_SAMPLE_PATH
        if not sample_path.is_file():
            self.skipTest("Bundled Gaia DR3 atlas sample is not installed")

        with patch("services.gaia_service.urlopen") as open_url:
            stars = GaiaService()._query_galaxy_atlas_sync(max_stars=1000)

        open_url.assert_not_called()
        self.assertEqual(len(stars), 1000)
        self.assertTrue(all(star["parallax_snr"] >= 5 for star in stars))
        self.assertTrue(all(star["distance_pc"] > 0 for star in stars))

    def test_query_uses_mast_and_converts_measured_stars(self):
        response = (
            "source_id,ra,dec,parallax,parallax_error,pmra,pmdec,"
            "phot_g_mean_mag,bp_rp,ruwe,radial_velocity,random_index\n"
            "1234567890123456789,0,0,10,1,2,-3,8.5,0.7,1.02,,42\n"
        ).encode()

        with patch(
            "services.gaia_service.urlopen",
            return_value=BytesIO(response),
        ) as open_url, patch.object(
            GaiaService,
            "GALAXY_ATLAS_SAMPLE_PATH",
            Path("missing-gaia-atlas-sample.csv.gz"),
        ):
            stars = GaiaService()._query_galaxy_atlas_sync(max_stars=50000)

        query = parse_qs(urlparse(open_url.call_args.args[0]).query)["QUERY"][0]
        self.assertIn("SELECT TOP 50000", query)
        self.assertIn("FROM dbo.gaia_source", query)
        self.assertIn("random_index < 1650000", query)
        self.assertIn("parallax_over_error >= 5", query)
        self.assertIn("ruwe < 1.4", query)
        self.assertIn("phot_g_mean_mag < 17", query)
        self.assertIn("ORDER BY random_index", query)
        self.assertEqual(stars[0]["source_id"], "1234567890123456789")
        self.assertAlmostEqual(stars[0]["distance_pc"], 100.0)
        self.assertAlmostEqual(stars[0]["x"], 100.0)
        self.assertAlmostEqual(stars[0]["y"], 0.0)
        self.assertAlmostEqual(stars[0]["z"], 0.0)
        self.assertAlmostEqual(stars[0]["parallax_snr"], 10.0)
        self.assertIsNone(stars[0]["radial_velocity"])

    def test_query_rejects_an_invalid_tap_response(self):
        response = b"unexpected,response\n1,2\n"
        with (
            patch(
                "services.gaia_service.urlopen",
                return_value=BytesIO(response),
            ),
            patch.object(
                GaiaService,
                "GALAXY_ATLAS_SAMPLE_PATH",
                Path("missing-gaia-atlas-sample.csv.gz"),
            ),
            self.assertRaisesRegex(RuntimeError, "invalid Gaia DR3 CSV response"),
        ):
            GaiaService()._query_galaxy_atlas_sync(max_stars=1000)


class LocalNeighborhoodQueryTests(unittest.TestCase):
    def test_query_returns_parallax_distance_and_cartesian_positions(self):
        source_id = 1234567890123456789
        results = pd.DataFrame([{
            "source_id": source_id,
            "ra": 0.0,
            "dec": 0.0,
            "parallax": 10.0,
            "parallax_error": 1.0,
            "pmra": 2.0,
            "pmdec": -3.0,
            "phot_g_mean_mag": 8.5,
            "bp_rp": 0.7,
        }])
        table = type("Table", (), {"to_pandas": lambda self: results})()
        job = type("Job", (), {"get_results": lambda self: table})()

        with patch(
            "services.gaia_service.Gaia.launch_job_async",
            return_value=job,
        ) as launch_job:
            stars = GaiaService()._query_local_neighborhood_sync(
                radius_pc=1000,
                max_stars=100000,
                magnitude_limit=15.0,
            )

        query = launch_job.call_args.args[0]
        self.assertIn("random_index <", query)
        self.assertIn("parallax_over_error >= 5", query)
        self.assertIn("ruwe < 1.4", query)
        self.assertNotIn("ORDER BY", query)
        self.assertEqual(stars[0]["source_id"], str(source_id))
        self.assertAlmostEqual(stars[0]["distance_pc"], 100.0)
        self.assertAlmostEqual(stars[0]["x"], 100.0)
        self.assertAlmostEqual(stars[0]["y"], 0.0)
        self.assertAlmostEqual(stars[0]["z"], 0.0)


if __name__ == "__main__":
    unittest.main()
