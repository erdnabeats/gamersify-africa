// vite.config.ts points JSX here, so all text passes through the language list.
import type { ElementType, Key } from 'react';
import * as react from 'react/jsx-runtime';
import { translateProps } from './translate-props';

type Props = Record<string, unknown>;

export const Fragment = react.Fragment;
export const jsx = (type: ElementType, props: Props, key?: Key) => react.jsx(type, translateProps(type, props), key);
export const jsxs = (type: ElementType, props: Props, key?: Key) => react.jsxs(type, translateProps(type, props), key);
