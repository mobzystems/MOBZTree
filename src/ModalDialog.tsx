import { ReactElement } from 'react';

/*
  Return a class name or undefined
*/
function ifClass(present: boolean | undefined, className: string) {
  return present === true ? className : 'undefined';
}

export function ModalDialog(props: {
  header: ReactElement,
  content: ReactElement,
  footer: ReactElement,
  className?: string,
  isFullWidth?: boolean,
  isFullHeight?: boolean,
}) {
  const className = ['modal', 'is-active',
    props.className, ifClass(props.isFullWidth, 'is-fullwidth'),
    ifClass(props.isFullHeight, 'is-fullheight')
  ]
    .filter(name => name !== undefined)
    .join(' ');

  return <>
    <div className={className}>
      <div className="modal-background"></div>
      <div className="modal-content">
        <div className="box">
          <div className="modal-content-header">
            {props.header}
          </div>
          <div className="modal-content-content">
            {props.content}
          </div>
          <div className="modal-content-footer">
            {props.footer}
          </div>
        </div>
      </div>
      {/* <button className="modal-close is-large" aria-label="close" onClick={() => setReportDialogVisible(false)}></button> */}
    </div>
  </>
}