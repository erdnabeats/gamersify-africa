import type { ElementType, Key } from 'react';
import * as react from 'react/jsx-dev-runtime';
import { translateProps } from './translate-props';

export const Fragment = react.Fragment;
export const jsxDEV = (type: ElementType, props: Record<string, unknown>, key: Key | undefined, isStatic: boolean, source?: react.JSXSource, self?: unknown) =>
  react.jsxDEV(type, translateProps(type, props), key, isStatic, source, self);
