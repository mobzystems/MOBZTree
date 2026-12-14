import { invoke } from '@tauri-apps/api/core';
import { FileOperation } from './FileOperations';
import { f } from './NumberFormat';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { CountTag } from './tags';
import { ModalDialog } from './ModalDialog';
import { cancelIcon, startIcon } from './icons';
import { IconWithText } from './Icon';
import { assertNever } from './assertNever';
import { CheckBoxIcon } from './CheckBoxIcon';

export default function PerformSyncDialog(props: {
  operations: FileOperation[],
  onClose: () => void
}) {
  const operationMap = useMemo(() => Map.groupBy(props.operations, (operation) => operation.type), [props.operations]);

  const [testMode, setTestMode] = useState(true);
  const [errorCount, setErrorCount] = useState(0);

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
    function doNextOperation(index: number) {
      if (cancelRequestedRef.current) {
        setCurrentOperationIndex(undefined); // Done
        setCanceled(true);
      } else {
        const newIndex = index + 1;
        if (newIndex >= props.operations.length) {
          setCurrentOperationIndex(undefined); // Done
          setCanceled(false);
        } else
          setCurrentOperationIndex(newIndex); // Next
      }
    }

    if (currentOperationIndex !== undefined) {
      const operation = props.operations[currentOperationIndex];
      const l = logRef.current!.push(`[${f(currentOperationIndex + 1)}] ${operation.description}... `);

      let operationPromise: Promise<string>;

      if (testMode)
        operationPromise = sleep(10).then(t => { clearTimeout(t); return 'TEST OK' });
      else {
        // p = new Promise((_, reject) => reject('Error'));
        switch (operation.type) {
          case 'add':
            operationPromise = invoke<number>('copy_file', { from: operation.sourcePath, to: operation.destinationPath, clobber: false })
              .then(bytes => `${f(bytes)} bytes copied`)
            break;
          case 'delete':
            operationPromise = invoke<number>('delete_file', { path: operation.fullPath })
              .then(() => 'Deleted')
            break;
          case 'replace':
            operationPromise = invoke<number>('copy_file', { from: operation.sourcePath, to: operation.destinationPath, clobber: true })
              .then(bytes => `${f(bytes)} bytes copied`)
            break;
          case 'leave':
            operationPromise = new Promise((_, reject) => reject('Cannot execute leave operation'));
            break;
          default:
            assertNever(operation);
            operationPromise = new Promise((_, reject) => reject('Unknown operation type'));
        }
      }

      // Run the operation promise, process the result:
      operationPromise.then(s => {
        logRef.current![l - 1] += s;
        doNextOperation(currentOperationIndex);
      }).catch(error => {
        logRef.current![l - 1] += 'ERROR: ' + error;
        setErrorCount(n => n + 1);
        doNextOperation(currentOperationIndex);
      })
    }
  }, [currentOperationIndex, props.operations, testMode]);

  // Make sure the log shows the last line
  useLayoutEffect(() => {
    if (logPreRef.current !== null)
      logPreRef.current!.scrollTop = logPreRef.current!.scrollHeight;
  }, [currentOperationIndex]);

  return <ModalDialog isFullWidth={true} isFullHeight={true}
    header={<h2 className="title is-size-4">Copy files</h2>}
    content={
      <div className="content grid-header-content has-gap">
        <div>
          <p>
            There are {f(props.operations.length)} operations to perform.
          </p>

          <div className="level">
            <div className="level-left">
            {currentOperationIndex === undefined
              ? <>{/* Not started */}
              <div className="level-item">
                <button className={`button is-small ${testMode ? 'is-primary' : 'is-warning'}`} disabled={currentOperationIndex !== undefined} onClick={() => {
                  setCanceled(false);
                  cancelRequestedRef.current = false;
                  logRef.current = [];
                  setErrorCount(0);
                  setCurrentOperationIndex(0);
                }}>
                  <IconWithText icon={startIcon}>Start</IconWithText>
                </button>
                </div>
                {canceled && <div className="level-item">
                  <span className="has-text-danger">The operation was cancelled</span>
                </div>}
                {errorCount === 0
                  ? 'Operation completed without errors.'
                  : <div className="level-item">
                      <span className="has-text-danger">Operation completed with {errorCount} error(s)</span>
                    </div>}
              </>
              : <>{/* Running */}
                <div className="level-item">
                  <button className="button is-small is-warning" onClick={(e) => {
                    cancelRequestedRef.current = true;
                    (e.target as HTMLButtonElement).disabled = true;
                  }}>
                    <IconWithText icon={cancelIcon}>Cancel</IconWithText></button>
                </div>
                <div className="level-item">
                    [{f(currentOperationIndex + 1)} / {f(props.operations.length)}]
                </div>
                {errorCount === 0
                ? 'No errors encountered.'
                : <div className="level-item">
                    <span className="has-text-danger">{errorCount}</span>
                  </div>}
              </>
            }
            </div>
          </div>
        </div>
        <div className="scroll-container">
          {logRef.current !== undefined && <pre ref={logPreRef}>{logRef.current.join('\n')}</pre>}
        </div>
      </div>
    }
    footer={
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
            <div className="level-item">
              {/* <label className="checkbox"><input type="checkbox" defaultChecked={testMode} onChange={e => setTestMode(e.target.checked)} /> Test mode</label> */}
              <button className="button is-small is-info" onClick={() => setTestMode(!testMode)}>
                <CheckBoxIcon state={testMode} />
                <span>Test mode</span>
              </button>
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
    }
  />;
}