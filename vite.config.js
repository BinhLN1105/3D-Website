import { defineConfig } from 'vite';

/**
 * Safely minifies GLSL shader strings tagged with `/* glsl * / \`...\`` during production build:
 * - Strips GLSL block comments and single-line comments
 * - Trims whitespace and blank lines while strictly preserving newlines around `#` preprocessor directives
 * - Leaves any JS `${...}` template interpolations intact
 */
function minifyGlslShaders() {
  return {
    name: 'minify-glsl-shaders',
    apply: 'build',
    transform(code, id) {
      if (!id.endsWith('.js') || !code.includes('/* glsl */')) return null;

      const transformed = code.replace(/\/\*\s*glsl\s*\*\/\s*`([\s\S]*?)`/g, (_match, body) => {
        // Protect JS `${...}` interpolations temporarily so comment/space stripping never alters them
        const exprs = [];
        const safe = body.replace(/\$\{[\s\S]*?\}/g, (expr) => {
          exprs.push(expr);
          return `__GLSL_EXPR_${exprs.length - 1}__`;
        });

        // Strip /* ... */ and // ... comments
        const noComments = safe
          .replace(/\/\*[\s\S]*?\*\//g, '')
          .replace(/\/\/[^\n]*/g, '');

        // Compact line-by-line while keeping `#` directives isolated on their own lines
        const lines = noComments
          .split('\n')
          .map((line) => line.replace(/[ \t]+/g, ' ').trim())
          .filter(Boolean);

        const compacted = [];
        for (const line of lines) {
          if (line.startsWith('#')) {
            compacted.push(`\n${line}\n`);
          } else {
            compacted.push(line);
          }
        }

        let minified = compacted
          .join('\n')
          .replace(/\n{2,}/g, '\n')
          .replace(/;\n(?!#)/g, ';')
          .replace(/\{\n(?!#)/g, '{')
          .replace(/\}\n(?!#)/g, '}')
          .trim();

        // Restore JS interpolations verbatim
        minified = minified.replace(/__GLSL_EXPR_(\d+)__/g, (_, idx) => exprs[Number(idx)]);
        return `\`${minified}\``;
      });

      return { code: transformed, map: null };
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [minifyGlslShaders()],
  server: {
    port: 5173,
    open: false,
  },
  esbuild: {
    drop: ['console', 'debugger'],
    legalComments: 'none',
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    minify: 'esbuild',
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three'],
        },
      },
    },
  },
});
