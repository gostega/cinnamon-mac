# cinnamon-mac-switching -- a Cinnamon extension; nothing compiles.
UUID := mac-switching@gostega

.PHONY: build test run uninstall

# "build" validates what Cinnamon will load: the JSON it parses and the JS syntax.
build:
	python3 -I -m json.tool $(UUID)/metadata.json >/dev/null
	python3 -I -m json.tool $(UUID)/settings-schema.json >/dev/null
	node --check $(UUID)/extension.js
	bash -n install.sh

test: build
	node --test test/*.test.js

# Install from this clone (symlinked, so edits are live after
# Cinnamon reloads the extension) and enable it.
run:
	bash install.sh

uninstall:
	bash install.sh --uninstall
