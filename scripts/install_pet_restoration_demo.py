#!/usr/bin/env python3
"""Install a reviewed PetBehaviorLab web build as this site's local restoration demo."""
import argparse
import shutil
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
from uuid import uuid4

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from app.services.pet_restoration_bundle import DEFAULT_RELATIVE_DIR, PAGE, asset_names, asset_path


def _replace_once(text, old, new):
    if text.count(old) != 1:
        raise ValueError('Demo page markup changed. Check the prepared build.')
    return text.replace(old, new, 1)


def _adapt_page(path):
    page = path.read_text(encoding='utf-8')
    page = _replace_once(
        page, 'class="brand" href="./"', 'class="brand" href="../"',
    )
    # Earlier prepared cases used a star in the header and supplied no favicon.
    if '<span class="mark" aria-hidden="true">✦</span>' in page:
        page = _replace_once(
            page, '<span class="mark" aria-hidden="true">✦</span>',
            '<img src="./pait-app-icon-f5.png" width="39" height="39" alt="" style="border-radius: 24%">',
        )
    page = _replace_once(page, 'src="./pait-app-icon-f5.png"', 'src="../static/images/pait-app-icon-f5.png"')
    if 'href="./pait-app-icon-f5.svg"' in page:
        page = _replace_once(page, 'href="./pait-app-icon-f5.svg"', 'href="../static/images/pait-app-icon-f5.svg"')
    else:
        page = _replace_once(page, '</head>', '  <link rel="icon" type="image/svg+xml" href="../static/images/pait-app-icon-f5.svg">\n</head>')
    page = _replace_once(
        page, '<title>汤圆 · 派特岛</title>', '<title>数字宠物还原 · 派特岛</title>',
    )
    page = _replace_once(
        page, '现场演示 · 本机运行', '汤圆案例 · 本机预览',
    )
    page = _replace_once(
        page,
        '        <p id="intake-error"',
        ('        <p class="restoration-note">可查看已完成的汤圆案例。浏览器只在本机读取选择的文件，'
         '并与已准备的素材匹配。任意宠物的自动重建仍在研究。</p>\n'
         '        <p id="intake-error"'),
    )
    page = _replace_once(
        page, '派特岛 · 宠物数字分身</span>', '派特岛 · 宠物数字分身</span><a href="../pet-studio">打开我的宠物档案 ↗</a>',
    )
    path.write_text(page, encoding='utf-8')


def install(source, destination):
    source = source.resolve(strict=True)
    names = asset_names(source)
    files = {name: asset_path(source, name) for name in names}
    # Refuse to move a parent or link into another tree when replacing a build.
    if destination.resolve() != destination or source == destination or source.is_relative_to(destination):
        raise ValueError('Demo source and installation paths must be separate, with no linked destination')
    destination.parent.mkdir(parents=True, exist_ok=True)

    with TemporaryDirectory(prefix='.pet-restoration-', dir=destination.parent) as temporary:
        stage = Path(temporary).resolve()
        if not stage.is_relative_to(destination.parent):
            raise ValueError('Invalid demo staging directory')
        for name, path in files.items():
            if not path.stat().st_size:
                raise ValueError(f'Empty demo asset: {name}')
            target = stage / name
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(path, target)
        _adapt_page(stage / PAGE)
        with (stage / 'demo.css').open('a', encoding='utf-8') as css:
            css.write('\n.restoration-note { max-width: 42ch; margin: 14px 0 0; color: var(--muted); font-size: .85rem; }\n')
            css.write('footer a { text-decoration: underline; text-underline-offset: 4px; }\n')
        previous = None
        if destination.exists():
            previous = destination.with_name(f'{destination.name}.previous-{uuid4().hex[:8]}')
            destination.rename(previous)
        try:
            stage.rename(destination)
        except OSError:
            if previous is not None:
                previous.rename(destination)
            raise
    return len(files), previous


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path, help='Path to the prepared PetBehaviorLab website directory')
    args = parser.parse_args()
    destination = ROOT / DEFAULT_RELATIVE_DIR
    try:
        count, previous = install(args.source, destination)
    except (OSError, KeyError, TypeError, ValueError) as error:
        parser.error(str(error))
    print(f'Installed {count} files in {destination}')
    if previous is not None:
        print(f'Previous local build preserved at {previous}')


if __name__ == '__main__':
    main()
