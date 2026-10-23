import ast
from pathlib import Path


APP_ROOT = Path(__file__).resolve().parents[1] / "app"


def imported_roots(path: Path) -> set[str]:
    tree = ast.parse(path.read_text(encoding="utf-8-sig"), filename=str(path))
    roots: set[str] = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            roots.update(alias.name.split(".")[0] for alias in node.names)
        elif isinstance(node, ast.ImportFrom) and node.module:
            roots.add(node.module.split(".")[0])
    return roots


def test_domain_has_no_framework_or_infrastructure_dependencies():
    forbidden = {
        "fastapi", "sqlalchemy", "pydantic", "jose", "jwt", "os", "pathlib",
        "shutil", "requests", "httpx", "sklearn", "torch", "transformers", "joblib",
    }
    violations = {
        str(path.relative_to(APP_ROOT)): sorted(imported_roots(path) & forbidden)
        for path in (APP_ROOT / "domain").rglob("*.py")
        if imported_roots(path) & forbidden
    }
    assert violations == {}


def test_application_use_cases_do_not_import_sqlalchemy():
    violations = [
        str(path.relative_to(APP_ROOT))
        for path in (APP_ROOT / "application").rglob("*.py")
        if "sqlalchemy" in imported_roots(path)
    ]
    assert violations == []


def test_application_has_no_framework_or_filesystem_dependencies():
    forbidden = {
        "fastapi", "sqlalchemy", "os", "pathlib", "shutil", "requests", "httpx",
        "sklearn", "torch", "transformers", "joblib",
    }
    violations = {
        str(path.relative_to(APP_ROOT)): sorted(imported_roots(path) & forbidden)
        for path in (APP_ROOT / "application").rglob("*.py")
        if imported_roots(path) & forbidden
    }
    assert violations == {}


def test_inner_layers_do_not_import_outer_layers():
    forbidden = {
        "domain": ("app.application", "app.infrastructure", "app.presentation"),
        "application": ("app.infrastructure", "app.presentation"),
        "infrastructure": ("app.presentation",),
    }
    violations = []
    for layer, prefixes in forbidden.items():
        for path in (APP_ROOT / layer).rglob("*.py"):
            tree = ast.parse(path.read_text(encoding="utf-8-sig"), filename=str(path))
            imports = [node.module for node in ast.walk(tree) if isinstance(node, ast.ImportFrom) and node.module]
            imports.extend(alias.name for node in ast.walk(tree) if isinstance(node, ast.Import) for alias in node.names)
            if any(name.startswith(prefix) for name in imports for prefix in prefixes):
                violations.append(str(path.relative_to(APP_ROOT)))
    assert violations == []


def test_no_layer_imports_retired_core_package():
    violations = []
    for path in APP_ROOT.rglob("*.py"):
        tree = ast.parse(path.read_text(encoding="utf-8-sig"), filename=str(path))
        imports = [node.module for node in ast.walk(tree) if isinstance(node, ast.ImportFrom) and node.module]
        imports.extend(alias.name for node in ast.walk(tree) if isinstance(node, ast.Import) for alias in node.names)
        if any(name == "app.core" or name.startswith("app.core.") for name in imports):
            violations.append(str(path.relative_to(APP_ROOT)))
    assert violations == []
