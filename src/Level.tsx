import { PropsWithChildren  } from 'react';
import { appendClass } from './class-utils';

type PropsWithChildrenAndClassName = PropsWithChildren<{
  className?: string
}>;

function LevelDiv(props: PropsWithChildrenAndClassName) {
  return <div className={props.className}>{props.children}</div>;
}

export function LevelItem(props: PropsWithChildrenAndClassName) {
  return <LevelDiv className={appendClass('level-item', props.className)}>{props.children}</LevelDiv>;
}

export function LevelLeft(props: PropsWithChildrenAndClassName) {
  return <LevelDiv className={appendClass('level-left', props.className)}>{props.children}</LevelDiv>;
}

export function LevelRight(props: PropsWithChildrenAndClassName) {
  return <LevelDiv className={appendClass('level-right', props.className)}>{props.children}</LevelDiv>;
}

export function Level(props: PropsWithChildrenAndClassName) {
  return <LevelDiv className={appendClass('level', props.className)}>{props.children}</LevelDiv>;
}