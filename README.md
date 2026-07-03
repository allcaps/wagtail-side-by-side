# Wagtail Side-by-Side

## Development and testing

Install the package with test dependencies:

```shell
uv venv
source .venv/bin/activate
uv pip install -e ".[test]"
```

Run the automated tests:

```shell
pytest
```

## Demo project

The `tests/test_project` Django/Wagtail project can be used for manual testing and demonstration.

```shell
python tests/test_project/manage.py migrate
python tests/test_project/manage.py createsuperuser
python tests/test_project/manage.py create_demo_content
python tests/test_project/manage.py runserver
```

## Iframe side-by-side mode

The current implementation opens `/admin/side-by-side/<page_id>/` as a single Wagtail admin shell with edit and chooser panes in same-origin iframes.

Projects using the iframe shell must allow same-origin admin framing. The demo project sets:

```python
X_FRAME_OPTIONS = "SAMEORIGIN"
```

The child edit frames still receive `side_by_side=1&embedded=1`, which hides Wagtail chrome and enables parent/iframe `postMessage` sync for field focus and scrolling.

## Inspecting Side-by-Side session state

In any Side-by-Side window, open DevTools and inspect the runtime object:

```js
window.wagtailSideBySideSession
```

Show the live participant list:

```js
window.wagtailSideBySideSession.getParticipants()
```

Show the current window metadata:

```js
window.wagtailSideBySideSession.meta
```

Print a compact table of open Side-by-Side windows:

```js
console.table(
  window.wagtailSideBySideSession.getParticipants().map((p) => ({
    role: p.role,
    pageId: p.pageId,
    originPageId: p.originPageId,
    x: p.screenX,
    y: p.screenY,
    width: p.outerWidth,
    height: p.outerHeight,
  }))
)
```

If `window.wagtailSideBySideSession` is `undefined`, confirm the current URL includes `side_by_side=1` and `session=...`.

## Releasing

Releases are published to PyPI by GitHub Actions when a `v*` tag is pushed.

Update the project version in `pyproject.toml`.

```shell
git add pyproject.toml
git commit -m "Release 0.1.1"
git tag -a v0.1.1 -m v0.1.1
git push
git push origin v0.1.1
```
