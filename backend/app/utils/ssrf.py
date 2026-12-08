import ipaddress
import socket
from urllib.parse import urljoin, urlparse
from fastapi import status
import httpx

from app.core.exceptions import AppError

ALLOWED_SCHEMES = {"http", "https"}
ALLOWED_PORTS = {80, 443}
BLOCKED_HOSTNAMES = {"localhost", "localhost.localdomain", "metadata.google.internal"}


def _validate_ip(ip_str: str) -> None:
    ip = ipaddress.ip_address(ip_str)
    if isinstance(ip, ipaddress.IPv6Address) and ip.ipv4_mapped is not None:
        ip = ip.ipv4_mapped
    if (
        ip.is_private
        or ip.is_loopback
        or ip.is_link_local
        or ip.is_multicast
        or ip.is_reserved
        or ip.is_unspecified
    ):
        raise AppError("Target URL resolves to a restricted IP address.", status.HTTP_400_BAD_REQUEST, "ssrf_blocked")


def validate_public_url(raw_url: str) -> str:
    parsed = urlparse(raw_url.strip())
    if parsed.scheme.lower() not in ALLOWED_SCHEMES:
        raise AppError("Only http and https URLs are permitted.", status.HTTP_400_BAD_REQUEST, "ssrf_blocked")
    if parsed.username or parsed.password:
        raise AppError("URL credentials are not permitted.", status.HTTP_400_BAD_REQUEST, "ssrf_blocked")
    if not parsed.hostname:
        raise AppError("URL must include a valid hostname.", status.HTTP_400_BAD_REQUEST, "ssrf_blocked")

    hostname = parsed.hostname.lower().rstrip(".")
    if hostname in BLOCKED_HOSTNAMES or hostname.endswith((".localhost", ".local", ".internal")):
        raise AppError("Target hostname is not permitted.", status.HTTP_400_BAD_REQUEST, "ssrf_blocked")

    if parsed.port is not None and parsed.port not in ALLOWED_PORTS:
        raise AppError("Target port is not permitted.", status.HTTP_400_BAD_REQUEST, "ssrf_blocked")

    # If hostname is a literal IP, validate directly
    try:
        _validate_ip(hostname)
    except ValueError:
        try:
            infos = socket.getaddrinfo(hostname, parsed.port or (443 if parsed.scheme.lower() == "https" else 80))
        except socket.gaierror as exc:
            raise AppError("Could not resolve target hostname.", status.HTTP_400_BAD_REQUEST, "dns_failed") from exc
        if not infos:
            raise AppError("Could not resolve target hostname.", status.HTTP_400_BAD_REQUEST, "dns_failed")
        for info in infos:
            ip_addr = info[4][0]
            _validate_ip(ip_addr)

    return raw_url.strip()


async def fetch_public_text(url: str, *, max_bytes: int = 1_000_000, timeout: float = 5.0) -> tuple[str, str]:
    current_url = validate_public_url(url)
    async with httpx.AsyncClient(verify=True, timeout=timeout, follow_redirects=False) as client:
        for _ in range(4):
            response = await client.get(
                current_url,
                headers={"User-Agent": "EZapply-JobAnalyzer/1.0 (+https://ezapply.local)"},
            )
            if response.status_code in {301, 302, 303, 307, 308}:
                location = response.headers.get("location")
                if not location:
                    raise AppError("Redirect missing location header.", status.HTTP_400_BAD_REQUEST, "invalid_redirect")
                next_url = urljoin(current_url, location)
                current_url = validate_public_url(next_url)
                continue

            response.raise_for_status()
            content = response.content[: max_bytes + 1]
            if len(content) > max_bytes:
                raise AppError("Remote page exceeds size limit.", status.HTTP_400_BAD_REQUEST, "response_too_large")
            return current_url, content.decode("utf-8", errors="replace")

    raise AppError("Too many redirects while fetching URL.", status.HTTP_400_BAD_REQUEST, "too_many_redirects")
