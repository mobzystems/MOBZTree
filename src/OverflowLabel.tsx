import { ReactNode, useLayoutEffect, useRef } from 'react';

export function OverflowLabel(props: {
  children: ReactNode
}) {
  const spanRef = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const span = spanRef.current;

    if (span !== null ) {
      // See if the inner span is wider than us. if so, add the 'overflow' class,
      // else remove it. This will cause the inner span to right-align
      if ((span.children[0] as HTMLElement).offsetWidth >= span.clientWidth)
        span.classList.add('overflow');
      else
        span.classList.remove('overflow');
    }
  }, [props.children]);
  
  return <span className="auto-fit" ref={spanRef}>
    <span>{props.children}</span>
  </span>;
}