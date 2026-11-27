// eslint-plugin-jsx-a11y ships no type declarations; only the flat configs used in eslint.config.js are typed.
declare module 'eslint-plugin-jsx-a11y' {
  import type { Linter } from 'eslint';

  const plugin: {
    readonly flatConfigs: {
      readonly recommended: Linter.Config;
      readonly strict: Linter.Config;
    };
  };
  export default plugin;
}
