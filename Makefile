PYTHON ?= python3
HOST ?= 127.0.0.1
PORT ?= 8787

.PHONY: serve build flash status test clean

serve:
	$(PYTHON) -m keys serve

status:
	$(PYTHON) -m keys status

build:
	$(PYTHON) -m keys build $(CONFIG) $(TARGETS)

flash:
	$(PYTHON) -m keys flash $(CONFIG) $(TARGETS)

test:
	node --test editor/test/*.test.mjs
	$(PYTHON) -m pytest -q tests

clean:
	rm -rf .build .cache __pycache__ keys/__pycache__ tests/__pycache__ .pytest_cache
