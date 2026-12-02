"""Serve the prepared pet restoration workflow at the main site's origin."""
import ipaddress
import re
from pathlib import Path

from flask import Blueprint, abort, current_app, render_template, request, send_file

from ..services.pet_restoration_bundle import DEFAULT_RELATIVE_DIR, PAGE, PROFILE, asset_names, asset_path

bp = Blueprint('pet_restoration', __name__, url_prefix='/pet-restoration')

LOOPBACK_HOST = re.compile(r'(?:localhost|127\.0\.0\.1|\[::1\])(?::[0-9]{1,5})?', re.ASCII | re.IGNORECASE)
MIME_TYPES = {'.glb': 'model/gltf-binary', '.js': 'text/javascript', '.wav': 'audio/wav'}


def _local_access():
    """Require a direct local address and host, including behind proxies."""
    if any(header in request.headers for header in ('Forwarded', 'X-Forwarded-For', 'X-Forwarded-Host', 'X-Real-IP')):
        return False
    if not LOOPBACK_HOST.fullmatch(request.host):
        return False
    try:
        address = ipaddress.ip_address(request.remote_addr)
    except ValueError:
        return False
    return address.is_loopback


def _directory():
    root = Path(current_app.root_path).parent
    return Path(current_app.config.get('PET_RESTORATION_DEMO_DIR', root / DEFAULT_RELATIVE_DIR)).resolve()


def _response(path):
    response = send_file(path, mimetype=MIME_TYPES.get(path.suffix.lower()))
    response.headers['Cache-Control'] = 'private, no-store'
    response.headers['Cross-Origin-Resource-Policy'] = 'same-origin'
    response.headers['X-Content-Type-Options'] = 'nosniff'
    response.headers['X-Frame-Options'] = 'DENY'
    return response


@bp.get('/')
def page():
    local_access = _local_access()
    if local_access:
        directory = _directory()
        try:
            asset_path(directory, PROFILE)
            return _response(asset_path(directory, PAGE))
        except (OSError, ValueError):
            pass
    return render_template('pet-restoration-unavailable.html', local_access=local_access)


@bp.get('/<path:name>')
def asset(name):
    if not _local_access() or name == PAGE:
        abort(404)
    directory = _directory()
    try:
        if name in asset_names(directory):
            return _response(asset_path(directory, name))
    except (KeyError, OSError, TypeError, ValueError):
        pass
    abort(404)
