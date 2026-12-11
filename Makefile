# cinnamon-macos -- Cinnamon extensions that make it feel like a Mac; nothing compiles.
UUIDS := mac-switching@gostega mac-text-keys@gostega

.PHONY: build test run uninstall

# "build" validates what Cinnamon will load: the JSON it parses, the JS
# syntax, and the Python helper's syntax.
build:
	for u in $(UUIDS); do \
	  python3 -I -m json.tool $$u/metadata.json >/dev/null && \
	  python3 -I -m json.tool $$u/settings-schema.json >/dev/null && \
	  node --check $$u/extension.js || exit 1; \
	done
	python3 -I -c "import ast, sys; ast.parse(open(sys.argv[1]).read())" mac-text-keys@gostega/heldkeys.py
	bash -n install.sh

test: build
	node --test test/*.test.js

# Install both from this clone (symlinked, so edits are live after Cinnamon
# reloads the extension) and enable them. One only: bash install.sh text-keys
run:
	bash install.sh

uninstall:
	bash install.sh --uninstall
