import { pageLanguage, t } from '.';

type Props = Record<string, unknown>;

const KEEP = ['code', 'pre', 'script', 'style'];
const LABELS = ['aria-label', 'title', 'placeholder', 'alt'];

const isText = (child: unknown) => typeof child === 'string' || typeof child === 'number';
const isEmpty = (child: unknown) => child === null || child === undefined || typeof child === 'boolean';

// JSX splits "Best of {n}" into two children. Join neighbours before looking them
// up, and keep the list the same length so React sees the same positions.
function translateChildren(children: unknown): unknown {
  if (typeof children === 'string') return t(children);
  if (!Array.isArray(children) || !children.some(child => typeof child === 'string')) return children;
  const result = [...children];
  for (let i = 0; i < result.length; i++) {
    if (!isText(result[i])) continue;
    let end = i;
    while (end + 1 < result.length && (isText(result[end + 1]) || isEmpty(result[end + 1]))) end++;
    result[i] = t(result.slice(i, end + 1).filter(isText).join(''));
    result.fill(null, i + 1, end + 1);
    i = end;
  }
  return result;
}

export function translateProps(type: unknown, props: Props): Props {
  if (pageLanguage() === 'en' || props.translate === 'no' || KEEP.includes(type as string)) return props;
  const next = { ...props };
  if (type === 'option' && props.value === undefined && isText(props.children)) next.value = props.children;
  if ('children' in props && type !== 'textarea') next.children = translateChildren(props.children);
  for (const name of typeof type === 'string' ? LABELS : ['aria-label']) {
    if (typeof props[name] === 'string') next[name] = t(props[name]);
  }
  return next;
}
