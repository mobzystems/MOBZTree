import { IconProp } from '@fortawesome/fontawesome-svg-core';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';

/*
  Render an icon before a text
*/
export function IconText(props: {
  icon: IconProp,
  children: string,
  className: string
}) {
  return <span className="icon-text">
    <IconWithText icon={props.icon} className={props.className}>{props.children}</IconWithText>
  </span>;
}

export function IconWithText(props: {
  icon: IconProp,
  children: string,
  className?: string
}) {
  return <>
    <span className={`icon${' ' + (props.className ?? '').trimEnd()}`}>
      <FontAwesomeIcon icon={props.icon} />
    </span>
    <span>{props.children}</span>
  </>;
}