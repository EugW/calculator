# Game-data source selection

All legacy `bin/import` generators and the `new_bin` data-file readers use the
same source configuration. Every invocation must explicitly select a data
directory; there is no implicit source default.

Select a directory with the command-line option:

```powershell
python bin/import/artifact_itemids.py --data-root C:\path\to\genshin-data --recent
```

Or set the equivalent environment variable before invoking a `new_bin`
script:

```powershell
$env:GENSHIN_DATA_ROOT = 'C:\path\to\genshin-data'
python new_bin/import_artifacts.py
```

The directory must contain `ExcelBinOutput` and `TextMap`. It does not need to
be a git checkout, and its revision is not checked. The importer prints the
selected root to stderr. The old `--expected-data-revision` flag is accepted
and ignored. Base and `TextMap_Medium` files are merged by the same resolver;
conflicting duplicate hashes are rejected.

Generators rewrite the shared output files to match the selected data.
Selecting an older snapshot will intentionally remove entities and strings
that exist only in a later one, so point at the data intended for the
published dataset.

Run the focused contract tests with:

```powershell
python -m unittest discover -s bin/import/tests -p "test_*.py"
```
