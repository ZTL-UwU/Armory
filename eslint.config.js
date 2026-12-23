import antfu from '@antfu/eslint-config';

export default antfu({
  react: true,
  stylistic: {
    indent: 2,
    quotes: 'single',
    semi: true,
  },
  ignores: [
    '.gtkx',
    'AGENTS.md',
    'CLAUDE.md',
    'build',
    '**/*.d.xml.ts',
    'flatpak-repo',
    'build-dir',
  ],
});
