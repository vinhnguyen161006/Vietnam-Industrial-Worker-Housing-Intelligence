from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient

from app.core.cdn_cache import CDN_CACHE_HEADER, CDN_CACHE_POLICY, add_cdn_cache_header


def build_client() -> TestClient:
    app = FastAPI()
    app.middleware("http")(add_cdn_cache_header)

    @app.get("/items")
    @app.get("/health")
    @app.post("/items")
    def read_items() -> dict[str, str]:
        return {"status": "ok"}

    @app.get("/broken")
    def read_broken() -> None:
        raise HTTPException(status_code=503)

    return TestClient(app)


def test_successful_reads_are_cached_by_the_cdn():
    assert build_client().get("/items").headers[CDN_CACHE_HEADER] == CDN_CACHE_POLICY


def test_health_errors_and_posts_are_never_cached():
    client = build_client()
    for response in (client.get("/health"), client.get("/broken"), client.post("/items")):
        assert CDN_CACHE_HEADER not in response.headers
