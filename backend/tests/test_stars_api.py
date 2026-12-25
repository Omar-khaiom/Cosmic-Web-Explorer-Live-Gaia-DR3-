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


if __name__ == "__main__":
    unittest.main()
