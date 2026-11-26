// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    // web/ is the website and supabase/ the backend (Deno), separate from the app's code.
    ignores: ['dist/*', 'web/**', 'supabase/**'],
  },
]);
