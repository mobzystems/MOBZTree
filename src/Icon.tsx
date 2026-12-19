import { IconProp } from '@fortawesome/fontawesome-svg-core';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { appendClass } from './class-utils';

/*
  Render an icon and a text inside a span.icon-text
*/
export function IconText(props: {
  className: string,
  icon: IconProp,
  title?: string,
  children: string,
}) {
  return <span className="icon-text" title={props.title}>
    <InnerIcon icon={props.icon} className={props.className}>{props.children}</InnerIcon>
  </span>;
}

/*
  span.icon followed by text. Use only within buttons!
*/
export function InnerIcon(props: {
  className?: string,
  icon: IconProp,
  title?: string,
  children: string,
}) {
  return <>
    <Icon className={props.className} icon={props.icon} title={props.title} />
    <span>{props.children}</span>
  </>;
}

/*
  Simple icon in a span.icon
*/
export function Icon(props: {
  className?: string,
  icon: IconProp,
  title?: string,
  onClick?: () => void
}) {
  return <>
    <span
      className={appendClass('icon', props.className)} 
      title={props.title}
      onClick={props.onClick}
    >
      <FontAwesomeIcon icon={props.icon} />
    </span>
  </>;
}