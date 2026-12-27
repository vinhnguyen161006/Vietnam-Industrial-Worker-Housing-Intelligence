from collections.abc import Awaitable, Callable

from fastapi import Request, Response

CDN_CACHE_HEADER = "Vercel-CDN-Cache-Control"
CDN_CACHE_POLICY = "max-age=86400, stale-while-revalidate=604800"


async def add_cdn_cache_header(request: Request, call_next: Callable[[Request], Awaitable[Response]]) -> Response:
    response = await call_next(request)
    if request.method == "GET" and response.status_code == 200 and not request.url.path.endswith("/health"):
        response.headers[CDN_CACHE_HEADER] = CDN_CACHE_POLICY
    return response
