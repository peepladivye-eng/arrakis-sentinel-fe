import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import tseslint from 'typescript-eslint';

const COLOR_LITERAL_PATTERN =
  /#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b|\b(?:rgba?|hsla?)\s*\(/i;

const noColorLiteralsRule = {
  meta: {
    type: 'problem',
    docs: {
      description: 'Disallow hex, rgb(), and hsl() color literals outside src/theme and generated files.',
    },
    schema: [],
  },
  create(context) {
    function checkValue(node, value) {
      if (typeof value === 'string' && COLOR_LITERAL_PATTERN.test(value)) {
        context.report({
          node,
          message:
            'Color literal forbidden outside src/theme and generated files (AGENTS.md F1). Use tokens from src/theme/theme.ts or CSS variables.',
        });
      }
    }

    return {
      Literal(node) {
        checkValue(node, node.value);
      },
      TemplateElement(node) {
        checkValue(node, node.value.raw);
      },
    };
  },
};

export default tseslint.config(
  {
    ignores: [
      'dist/**',
      'node_modules/**',
      'coverage/**',
      'playwright-report/**',
      'test-results/**',
      'src/theme/**',
      'src/styles/tokens.css',
    ],
  },
  {
    extends: [js.configs.recommended, ...tseslint.configs.strict],
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2022,
      globals: {
        ...globals.browser,
        ...globals.node,
      },
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
      arrakis: {
        rules: {
          'no-color-literals': noColorLiteralsRule,
        },
      },
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
      '@typescript-eslint/no-explicit-any': 'error',
      'arrakis/no-color-literals': 'error',
    },
  },
  {
    files: ['tailwind.config.ts', 'scripts/build-tokens.ts'],
    rules: {
      'arrakis/no-color-literals': 'off',
    },
  },
  {
    files: ['**/*.kit.tsx', '**/*.lab.tsx'],
    rules: {
      'react-refresh/only-export-components': 'off',
    },
  },
);
