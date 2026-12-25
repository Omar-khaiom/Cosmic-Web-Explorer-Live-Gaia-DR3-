import unittest
from unittest.mock import AsyncMock, patch

from routes import stars_api


class QueryConeTests(unittest.IsolatedAsyncioTestCase):
    async def test_cone_route_calls_gaia_service_and_returns_stars(self):
        stars = [{"source_id": "123", "ra": 10.0, "dec": 2.0}]
        params = stars_api.ConeQueryParams(
            ra=10.0, dec=2.0, radius=1.0, max_stars=25, min_magnitude=12.0
        )
        with (
            patch.object(stars_api.cache_service, "get", new_callable=AsyncMock) as cache_get,
            patch.object(stars_api.cache_service, "set", new_callable=AsyncMock),
            patch.object(
                stars_api.gaia_service,
                "query_cone_async",
                new_callable=AsyncMock,
            ) as query_cone,
        ):
            cache_get.return_value = None
            query_cone.return_value = stars

            response = await stars_api.query_cone(params)

        query_cone.assert_awaited_once_with(
            ra=10.0,
            dec=2.0,
            radius_deg=1.0,
            max_stars=25,
            min_magnitude=12.0,
        )
        self.assertEqual(response.count, 1)
        self.assertEqual(response.stars, stars)

    async def test_empty_cached_result_is_a_cache_hit(self):
        params = stars_api.ConeQueryParams(ra=10.0, dec=2.0, radius=1.0)
        with (
            patch.object(stars_api.cache_service, "get", new_callable=AsyncMock) as cache_get,
            patch.object(stars_api.gaia_service, "query_cone_async", new_callable=AsyncMock) as query_cone,
        ):
            cache_get.return_value = []

            response = await stars_api.query_cone(params)

        query_cone.assert_not_awaited()
        self.assertEqual(response.count, 0)
        self.assertTrue(response.cached)

    async def test_local_neighborhood_route_uses_bounded_gaia_query(self):
        stars = [{"source_id": "123", "distance_pc": 500.0}]
        with (
            patch.object(stars_api.cache_service, "get", new_callable=AsyncMock) as cache_get,
            patch.object(stars_api.cache_service, "set", new_callable=AsyncMock),
            patch.object(
                stars_api.gaia_service,
                "query_local_neighborhood_async",
                new_callable=AsyncMock,
            ) as query_neighborhood,
        ):
            cache_get.return_value = None
            query_neighborhood.return_value = stars

            response = await stars_api.query_local_neighborhood(
                radius_pc=1000,
                max_stars=100000,
            )

        query_neighborhood.assert_awaited_once_with(
            radius_pc=1000,
            max_stars=100000,
            magnitude_limit=15.0,
        )
        self.assertEqual(response.count, 1)
        self.assertEqual(response.stars, stars)

    async def test_galaxy_atlas_route_uses_mast_sample_and_reports_provenance(self):
        stars = [{"source_id": "123", "distance_pc": 500.0}]
        with (
            patch.object(stars_api.cache_service, "get", new_callable=AsyncMock) as cache_get,
            patch.object(stars_api.cache_service, "set", new_callable=AsyncMock),
            patch.object(
                stars_api.gaia_service,
                "query_galaxy_atlas_async",
                new_callable=AsyncMock,
            ) as query_atlas,
        ):
            cache_get.return_value = None
            query_atlas.return_value = stars

            response = await stars_api.query_galaxy_atlas(max_stars=100000)

        query_atlas.assert_awaited_once_with(max_stars=100000)
        self.assertEqual(response.count, 1)
        self.assertEqual(response.stars, stars)
        self.assertEqual(response.data_source, "Gaia DR3 via MAST TAP")
        self.assertIn("parallax S/N >= 5", response.selection)
        self.assertIn("inverse parallax", response.distance_method)

    async def test_galaxy_atlas_returns_cached_sample_without_querying_mast(self):
        stars = [{"source_id": "123"}]
        with (
            patch.object(stars_api.cache_service, "get", new_callable=AsyncMock) as cache_get,
            patch.object(
                stars_api.gaia_service,
                "query_galaxy_atlas_async",
                new_callable=AsyncMock,
            ) as query_atlas,
        ):
            cache_get.return_value = stars

            response = await stars_api.query_galaxy_atlas(max_stars=100000)

        query_atlas.assert_not_awaited()
        self.assertEqual(response.count, 1)
        self.assertTrue(response.cached)


if __name__ == "__main__":
    unittest.main()
