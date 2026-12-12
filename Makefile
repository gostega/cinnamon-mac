# cinnamon-macos -- Cinnamon extensions that make it feel like a Mac; nothing compiles.
UUIDS := mac-switching@gostega mac-text-keys@gostega

.PHONY: build test run uninstall spices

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
	# What Cinnamon Spices' validate-spice rejects: non-ASCII or forbidden
	# metadata fields, a missing or non-square icon.png.
	for u in $(UUIDS); do python3 -I -c "import json, struct, sys; u = sys.argv[1]; m = json.load(open(u + '/metadata.json')); assert m['uuid'] == u, 'uuid'; assert json.dumps(m).isascii() and all(str(v).isascii() for v in m.values()), 'non-ASCII metadata'; assert not {'icon', 'dangerous', 'last-edited'} & set(m), 'forbidden field'; w, h = struct.unpack('>II', open(u + '/icon.png', 'rb').read()[16:24]); assert w == h, 'icon not square'" $$u || exit 1; done

test: build
	node --test test/*.test.js

# Install both from this clone (symlinked, so edits are live after Cinnamon
# reloads the extension) and enable them. One only: bash install.sh text-keys
run:
	bash install.sh

uninstall:
	bash install.sh --uninstall

# Assemble each extension in the Cinnamon Spices layout, one directory per
# extension, ready to copy into a clone of linuxmint/cinnamon-spices-extensions:
#   build/spices/<uuid>/{info.json,README.md,screenshot.png,files/<uuid>/...}
# screenshot.png is taken by hand (spices/<uuid>/screenshot.png); see
# spices/README.md. With SPICES_REPO=<that clone>, also run its validator.
spices: build
	rm -rf build/spices && mkdir -p build/spices
	for u in $(UUIDS); do \
	  mkdir -p build/spices/$$u/files && \
	  cp spices/$$u/info.json spices/$$u/README.md build/spices/$$u/ && \
	  if [ -f spices/$$u/screenshot.png ]; then cp spices/$$u/screenshot.png build/spices/$$u/; \
	  else echo "spices: $$u has no screenshot.png yet (spices/README.md)"; fi && \
	  cp -r $$u build/spices/$$u/files/$$u || exit 1; \
	done
	@if [ -n "$(SPICES_REPO)" ]; then \
	  for u in $(UUIDS); do \
	    rm -rf -- "$(SPICES_REPO)/$${u:?}" && cp -r build/spices/$$u "$(SPICES_REPO)/" && \
	    (cd "$(SPICES_REPO)" && ./validate-spice $$u) || exit 1; \
	  done; \
	fi
