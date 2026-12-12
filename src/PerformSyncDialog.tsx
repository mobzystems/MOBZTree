import { invoke } from '@tauri-apps/api/core';
import { FileOperation } from './DifferenceDialog';
import { f } from './NumberFormat';
import { useState } from 'react';

export default function PerformSyncDialog(props: {
  operations: FileOperation[],
  onClose: () => void
}) {
  const [result, setResult] = useState('');

  return <>
    <div className="modal is-active is-NOT-fullheight is-fullwidth">
      <div className="modal-background"></div>
      <div className="modal-content">
        <div className="box">
          <h2 className="title is-size-4">Perform operations</h2>
          <p>There are {f(props.operations.length)} operations to perform. TODO!</p>
          <p>
            <button className="button is-primary"
              onClick={() => {
                invoke<number>('copy_file', { from: 'd:/from', to: 'd:/to', clobber: false })
                  .then(bytes => setResult(f(bytes)))
                  .catch(e => setResult(e.toString()));
              }}
            >
              Add 'to'
            </button>
            <button className="button is-warning"
              onClick={() => {
                invoke<number>('copy_file', { from: 'd:/from', to: 'd:/to', clobber: true })
                  .then(bytes => setResult(f(bytes)))
                  .catch(e => setResult(e.toString()));
              }}
            >
              Overwrite 'to'
            </button>
            <button className="button is-danger"
              onClick={() => {
                invoke<void>('delete_file', { path: 'd:/to' })
                  .then(() => setResult('OK'))
                  .catch(e => setResult(e.toString()));
              }}
            >
              Delete 'to'
            </button>
          </p>
          <p>
            Result: {result}
          </p>
          <div className="buttons is-right are-small">
            <button className="button is-info" onClick={() => props.onClose()}>Close</button>
          </div>
        </div>
      </div>
      {/* <button className="modal-close is-large" aria-label="close" onClick={() => setOperationsToPerform([])}></button> */}
    </div>
  </>;
}