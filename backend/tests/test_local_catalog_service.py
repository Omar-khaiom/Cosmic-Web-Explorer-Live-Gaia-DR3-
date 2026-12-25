import sqlite3
import tempfile
import unittest
from contextlib import closing
from pathlib import Path

from services.local_catalog_service import LocalCatalogService


class LocalCatalogServiceTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.db_path = Path(self.temp_dir.name) / "catalog.db"
        with closing(sqlite3.connect(self.db_path)) as connection:
            connection.execute(
                """
                CREATE TABLE stars (
                    source_id TEXT,
                    ra REAL,
                    dec REAL,
                    x REAL,
                    y REAL,
                    z REAL,
                    parallax REAL,
                    distance_pc REAL,
                    magnitude REAL,
                    bp_rp REAL,
                    pmra REAL,
                    pmdec REAL,
                    radial_velocity REAL,
                    temperature REAL
                )
                """
            )
            connection.executemany(
                """
                INSERT INTO stars VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                [
                    ("center", 0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 1.0, 1.0, 0.5, 0.0, 0.0, None, None),
                    ("wrap", 359.5, 0.0, 2.0, 0.0, 0.0, 1.0, 2.0, 2.0, 0.5, 0.0, 0.0, None, None),
                    ("inside", 4.8, 0.0, 3.0, 0.0, 0.0, 1.0, 3.0, 3.0, 0.5, 0.0, 0.0, None, None),
                    ("outside", 5.1, 0.0, 4.0, 0.0, 0.0, 1.0, 4.0, 4.0, 0.5, 0.0, 0.0, None, None),
                ],
            )
            connection.commit()
        self.service = LocalCatalogService(str(self.db_path))

    def tearDown(self):
        self.temp_dir.cleanup()

    def test_region_uses_requested_radius_and_wraps_right_ascension(self):
        stars = self.service._query_region_sync(
            ra=0.0, dec=0.0, radius_deg=5.0, limit=20, mag_limit=12.0
        )

        self.assertEqual(
            [star["source_id"] for star in stars],
            ["center", "wrap", "inside"],
        )

    def test_nearby_query_filters_by_distance_without_sqlite_sqrt(self):
        stars = self.service._query_nearby_stars_sync(
            camera_x=0.0,
            camera_y=0.0,
            camera_z=0.0,
            max_distance=2.0,
            max_stars=20,
            mag_limit=12.0,
        )

        self.assertEqual(
            [star["source_id"] for star in stars],
            ["center", "wrap"],
        )

    def test_missing_catalog_fails_explicitly(self):
        missing_service = LocalCatalogService(
            str(Path(self.temp_dir.name) / "missing.db")
        )

        with self.assertRaises(FileNotFoundError):
            missing_service._query_region_sync(
                ra=0.0, dec=0.0, radius_deg=5.0, limit=20, mag_limit=12.0
            )
        with self.assertRaises(FileNotFoundError):
            missing_service._query_nearby_stars_sync(
                camera_x=0.0,
                camera_y=0.0,
                camera_z=0.0,
                max_distance=2.0,
                max_stars=20,
                mag_limit=12.0,
            )


if __name__ == "__main__":
    unittest.main()
