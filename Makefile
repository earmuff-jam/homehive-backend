SHELL := /bin/bash

.ONESHELL:

prettier:
	cd netlify/functions
	npm run prettierc

prettier-fix:
	cd netlify/functions
	npm run prettierw

eslint:
	cd netlify/functions
	npm run lint

eslint-fix:
	cd netlify/functions
	npm run lintFix

# runs all cleanup commands such as formatting and linting
jscode: prettier-fix eslint-fix test