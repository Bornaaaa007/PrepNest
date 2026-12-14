"""Request logging and one error format for the whole API (Day 2, Member 1).

* Every request gets an id (taken from an incoming X-Request-ID header or generated), echoed back in the
  X-Request-ID response header, and printed as ONE line when it ends:
      [api] 1f3a9c02 POST /session/ab12cd34/answer -> 200 143ms
* Every log line written while a request runs carries that id, so one request can be followed across
  the router, the store and the database writes (grep the id in the Render logs).
* Errors always have the same JSON shape: {"detail": "<readable text>", "request_id": "..."}.
  `detail` stays a plain string because the frontend shows it directly.
"""
import contextvars
import logging
import time
import uuid

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

request_id_var: contextvars.ContextVar[str] = contextvars.ContextVar("request_id", default="-")

# Paths that are polled all the time (Render health check, the frontend's offline detection): log at DEBUG.
_QUIET_PATHS = {"/health"}


class _RequestIdFilter(logging.Filter):
    def filter(self, record: logging.LogRecord) -> bool:
        record.request_id = request_id_var.get()
        return True


def setup_logging(level: str = "INFO") -> None:
    """Idempotent: safe to call twice (uvicorn --reload imports the app more than once)."""
    logger = logging.getLogger("prepnest")
    if logger.handlers:
        return
    handler = logging.StreamHandler()
    handler.setFormatter(logging.Formatter("%(asctime)s %(levelname)-7s [%(name)s] %(request_id)s %(message)s", "%H:%M:%S"))
    handler.addFilter(_RequestIdFilter())
    logger.addHandler(handler)
    logger.setLevel(level.upper())
    logger.propagate = False


def get_logger(name: str) -> logging.Logger:
    return logging.getLogger(f"prepnest.{name}")


_log = get_logger("api")


def _error(status: int, detail: str, request_id: str, headers: dict | None = None, **extra) -> JSONResponse:
    return JSONResponse({"detail": detail, "request_id": request_id, **extra}, status_code=status, headers={**(headers or {}), "X-Request-ID": request_id})


def install(app: FastAPI) -> None:
    """Attach the request logger and the error handlers to the app."""

    @app.middleware("http")
    async def request_logger(request: Request, call_next):
        rid = (request.headers.get("x-request-id") or uuid.uuid4().hex)[:32]
        token = request_id_var.set(rid)
        started = time.perf_counter()
        status = 500
        try:
            response = await call_next(request)
            status = response.status_code
            response.headers["X-Request-ID"] = rid
            return response
        except Exception:  # the exception handler below normally catches this first; this is the safety net
            _log.exception("unhandled error in %s %s", request.method, request.url.path)
            return _error(500, "Something went wrong on our side. Please try again.", rid)
        finally:
            ms = (time.perf_counter() - started) * 1000
            level = logging.DEBUG if request.url.path in _QUIET_PATHS else (logging.WARNING if status >= 500 else logging.INFO)
            _log.log(level, "%s %s -> %s %.0fms", request.method, request.url.path, status, ms)
            request_id_var.reset(token)

    @app.exception_handler(StarletteHTTPException)
    async def http_error(request: Request, exc: StarletteHTTPException):
        detail = exc.detail if isinstance(exc.detail, str) else str(exc.detail)
        if exc.status_code >= 500:
            _log.error("%s %s -> %s %s", request.method, request.url.path, exc.status_code, detail)
        return _error(exc.status_code, detail, request_id_var.get(), headers=dict(exc.headers or {}))

    @app.exception_handler(RequestValidationError)
    async def validation_error(request: Request, exc: RequestValidationError):
        errors = exc.errors()
        parts = []
        for e in errors[:3]:
            where = ".".join(str(p) for p in e.get("loc", ()) if p not in ("body", "query", "form"))
            parts.append(f"{where}: {e.get('msg')}" if where else str(e.get("msg")))
        detail = "Invalid request: " + "; ".join(parts)
        _log.info("validation failed %s %s: %s", request.method, request.url.path, detail)
        safe = [{"loc": list(e.get("loc", ())), "msg": e.get("msg"), "type": e.get("type")} for e in errors]
        return _error(422, detail, request_id_var.get(), errors=safe)

    @app.exception_handler(Exception)
    async def unhandled(request: Request, exc: Exception):
        _log.exception("unhandled error in %s %s", request.method, request.url.path)
        return _error(500, "Something went wrong on our side. Please try again.", request_id_var.get())
