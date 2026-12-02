"""Prepared, local-only PetBehaviorLab restoration assets."""
import json
import re
from pathlib import Path


DEFAULT_RELATIVE_DIR = Path('uploads/pet-restoration-demo')
PAGE = 'index.html'
PROFILE = 'media/profile.json'
FIXED_ASSETS = {
    PAGE, PROFILE, 'demo.css', 'demo.js', 'motion-viewer.js',
    'media/portrait.webp', 'media/hero-render.webp', 'media/vista.webp',
    'vendor/three/LICENSE',
    'vendor/three/build/three.core.js',
    'vendor/three/build/three.module.js',
    'vendor/three/examples/jsm/controls/OrbitControls.js',
    'vendor/three/examples/jsm/loaders/GLTFLoader.js',
    'vendor/three/examples/jsm/utils/BufferGeometryUtils.js',
    'vendor/three/examples/jsm/utils/SkeletonUtils.js',
}


def asset_path(directory, name):
    """Resolve an installed file while keeping links inside the bundle."""
    path = (directory / name).resolve(strict=True)
    if not path.is_relative_to(directory) or not path.is_file():
        raise ValueError(f'Invalid demo asset: {name}')
    return path


def _media_path(url, extension):
    if not isinstance(url, str) or not re.fullmatch(r'\./media/[A-Za-z0-9][A-Za-z0-9_.-]*\.' + extension, url):
        raise ValueError('Invalid relative media URL in the demo profile')
    return url[2:]


def asset_names(directory):
    profile_path = asset_path(directory, PROFILE)
    profile = json.loads(profile_path.read_text(encoding='utf-8'))
    if profile['source'] != 'precomputed_local_tangyuan':
        raise ValueError('Expected the prepared Tangyuan profile')
    orbit, photos = profile['orbit'], profile['photos']
    motions, sounds = profile['motions'], profile['sounds']
    if len(orbit) != 24 or not photos or not motions or not sounds:
        raise ValueError('The prepared demo is missing preview, motion, or sound assets')
    files = FIXED_ASSETS | {_media_path(url, 'webp') for url in orbit + photos}
    files.add(_media_path(profile['hero'], 'webp'))
    for item in motions:
        files.add(_media_path(item['url'], 'glb'))
        files.add(_media_path(item['sourceUrl'], 'mp4'))
    for item in sounds:
        files.add(_media_path(item['url'], 'wav'))
    return files
