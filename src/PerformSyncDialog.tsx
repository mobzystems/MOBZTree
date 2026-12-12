// import { invoke } from '@tauri-apps/api/core';
import { FileOperation } from './FileOperations';
import { f } from './NumberFormat';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { CountTag } from './tags';

export default function PerformSyncDialog(props: {
  operations: FileOperation[],
  onClose: () => void
}) {
  // const [result, setResult] = useState('');

  const operationMap = useMemo(() => Map.groupBy(props.operations, (operation) => operation.type), [props.operations]);

  const [currentOperationIndex, setCurrentOperationIndex] = useState<number>();
  const cancelRequestedRef = useRef(false);
  const [canceled, setCanceled] = useState(false);
  const logRef = useRef<string[]>(undefined);
  const logPreRef = useRef<HTMLPreElement>(null);

  function sleep(ms: number) {
    return new Promise<number>(resolve => {
      const timer = setTimeout(resolve, ms);
      return timer;
    });
  }

  useEffect(() => {
    if (currentOperationIndex !== undefined) {
      const l = logRef.current!.push(`[${currentOperationIndex + 1}] ${props.operations[currentOperationIndex].description}... `);
      sleep(50).then(t => {
        clearTimeout(t);
        logRef.current![l - 1] += 'OK';
        if (cancelRequestedRef.current) {
          setCurrentOperationIndex(undefined); // Done
          setCanceled(true);
        } else {
          const newIndex = currentOperationIndex + 1;
          if (newIndex >= props.operations.length) {
            setCurrentOperationIndex(undefined); // Done
            setCanceled(false);
          } else
            setCurrentOperationIndex(newIndex); // Next
        }
      })
    }
  }, [currentOperationIndex, props.operations]);

  useLayoutEffect(() => {
    if (logPreRef.current !== null)
      logPreRef.current!.scrollTop = logPreRef.current!.scrollHeight;
  }, [currentOperationIndex]);

  return <>
    <div className="modal is-active is-fullheight is-fullwidth">
      <div className="modal-background"></div>
      <div className="modal-content">
        <div className="box">
          <h2 className="title is-size-4">Perform operations</h2>

          <div className="content grid-header-content">
            <div>
              <p>There are {f(props.operations.length)} operations to perform.</p>

              <div className="buttons is-left are-small">
                {currentOperationIndex === undefined
                  ? <>{/* Not started */}
                    <button className="button is-info" disabled={currentOperationIndex !== undefined} onClick={() => {
                      setCanceled(false);
                      cancelRequestedRef.current = false;
                      logRef.current = [];
                      setCurrentOperationIndex(0);
                    }}>Start</button>
                    {canceled && <span className="has-text-danger">The operation was cancelled</span>}
                  </>
                  : <>{/* Running */}
                    <p>
                      <button className="button is-warning" onClick={(e) => {
                        cancelRequestedRef.current = true;
                        (e.target as HTMLButtonElement).disabled = true;
                      }}>Cancel</button>
                      <span>[{currentOperationIndex + 1} / {props.operations.length}] {props.operations[currentOperationIndex].description}</span>
                    </p>
                  </>
                }
              </div>
              {/* <TestButtons result={result} setResult={setResult} /> */}
            </div>

            {logRef.current !== undefined && <pre ref={logPreRef}>{logRef.current.join('\n')}</pre>}
          </div>

          <div>
            <div className="level">
              <div className="level-left">
                <div className="level-item">
                  <CountTag style='success' count={operationMap.get('add')?.length || 0} label='Add' />
                </div>
                <div className="level-item">
                  <CountTag style='warning' count={operationMap.get('replace')?.length || 0} label='Replace' />
                </div>
                <div className="level-item">
                  <CountTag style='danger' count={operationMap.get('delete')?.length || 0} label='Delete' />
                </div>
              </div>
              {currentOperationIndex !== undefined &&
                <div className="level-item">
                  <progress className="progress is-link" value={currentOperationIndex + 1} max={props.operations.length} />
                </div>
              }
              <div className="level-right">
                <div className="level-item">
                  <button className="button is-info is-small" disabled={currentOperationIndex !== undefined} onClick={() => props.onClose()}>Close</button>
                </div>
              </div>
            </div>
          </div>
        </div >
      </div >
      {/* <button className="modal-close is-large" aria-label="close" onClick={() => setOperationsToPerform([])}></button> */}
    </div >
  </>;
}

// function TestButtons(props: {
//   result: string,
//   setResult: (result: string) => void
// }) {
//   return (
//     <div className="buttons are-small">
//       <button className="button is-primary"
//         onClick={() => {
//           invoke<number>('copy_file', { from: 'd:/from', to: 'd:/to', clobber: false })
//             .then(bytes => props.setResult(f(bytes)))
//             .catch(e => props.setResult(e.toString()));
//         }}
//       >
//         Add 'to'
//       </button>
//       <button className="button is-warning"
//         onClick={() => {
//           invoke<number>('copy_file', { from: 'd:/from', to: 'd:/to', clobber: true })
//             .then(bytes => props.setResult(f(bytes)))
//             .catch(e => props.setResult(e.toString()));
//         }}
//       >
//         Overwrite 'to'
//       </button>
//       <button className="button is-danger"
//         onClick={() => {
//           invoke<void>('delete_file', { path: 'd:/to' })
//             .then(() => props.setResult('OK'))
//             .catch(e => props.setResult(e.toString()));
//         }}
//       >
//         Delete 'to'
//       </button>
//       <p>
//         Result: {props.result}
//       </p>
//     </div>
//   );
// }
