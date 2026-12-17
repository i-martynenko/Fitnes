# Запускає всі тести по черзі. Перед цим: python -m http.server 8000 у корені проєкту.
import subprocess, sys, glob, os
here = os.path.dirname(os.path.abspath(__file__)); fails = []
for f in sorted(glob.glob(os.path.join(here, "test_*.py"))):
    print("=" * 60, "\n", os.path.basename(f), flush=True)
    r = subprocess.run([sys.executable, f])
    if r.returncode: fails.append(os.path.basename(f))
print("=" * 60)
print("УСЕ ДОБРЕ" if not fails else "ПОМИЛКИ: " + ", ".join(fails))
sys.exit(1 if fails else 0)
