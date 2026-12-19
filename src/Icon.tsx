import { IconProp } from '@fortawesome/fontawesome-svg-core';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { appendClass } from './class-utils';

/*
  Render an icon before a text
*/
export function IconText(props: {
  className: string
  icon: IconProp,
  children: string,
}) {
  return <span className="icon-text">
    <IconWithText icon={props.icon} className={props.className}>{props.children}</IconWithText>
  </span>;
}

/*
  span.icon followed by text
*/
export function IconWithText(props: {
  className?: string
  icon: IconProp,
  children: string,
}) {
  return <>
    <Icon className={props.className} icon={props.icon} />
    <span>{props.children}</span>
  </>;
}

/*
  Simple icon in a span.icon
*/
export function Icon(props: {
  className?: string
  icon: IconProp,
}) {
  return <>
    <span className={appendClass('icon', props.className)}>
      <FontAwesomeIcon icon={props.icon} />
    </span>
  </>;
}