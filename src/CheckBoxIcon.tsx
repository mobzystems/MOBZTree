import { IconProp } from '@fortawesome/fontawesome-svg-core';
import { falseIcon, trueIcon, visibleIcon, hiddenIcon } from './icons';
import { Icon } from './Icon';

export function StateIcon(props: {
  state: boolean,
  trueIcon: IconProp,
  falseIcon: IconProp
}) {
  return <Icon icon={props.state ? props.trueIcon : props.falseIcon} />
}

export function CheckBoxIcon(props: {
  state: boolean
}) {
  return <StateIcon state={props.state} trueIcon={trueIcon} falseIcon={falseIcon} />;
}

export function VisibleIcon(props: {
  state: boolean
}) {
  return <StateIcon state={props.state} trueIcon={visibleIcon} falseIcon={hiddenIcon} />;
}