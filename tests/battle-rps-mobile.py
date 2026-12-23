"""Canonical mobile RPS smoke now follows the one-card player entry."""
from pathlib import Path
from runpy import run_path
run_path(str(Path(__file__).with_name("battle-first-mobile.py")),run_name="__main__")
