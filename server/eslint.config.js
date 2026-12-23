'use strict';
const js = require('@eslint/js');

/** The Node.js globals the server uses; add one here when code needs it. */
const NODE_GLOBALS = Object.fromEntries([
  '__dirname', '__filename', 'AbortController', 'AbortSignal', 'Buffer', 'clearInterval',
  'clearTimeout', 'console', 'exports', 'fetch', 'global', 'module', 'performance', 'process', 'require',
  'Response', 'setImmediate', 'setInterval', 'setTimeout', 'URL', 'URLSearchParams',
].map((name) => [name, 'readonly']));

module.exports = [
  { ignores: ['node_modules/**'] },
  js.configs.recommended,
  {
    languageOptions: { ecmaVersion: 'latest', sourceType: 'commonjs', globals: NODE_GLOBALS },
    rules: {
      // A leading underscore marks a value that is deliberately left unused.
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
];
