import { f } from './NumberFormat';

export function CountTag(props: {
  label: string,
  count: number,
  style: 'info' | 'success' | 'warning' | 'danger'
}) {
  return (
    <span className="tags are-small has-addons">
      <span className={`tag is-${props.style}${props.count === 0 ? ' is-light' : ''}`}>{props.label}</span>
      <span className="tag">{f(props.count)}</span>
    </span>
  );
}