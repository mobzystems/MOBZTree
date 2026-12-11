import { useMemo, useState } from 'react';
import { DiskItem, TreeDirectory, TreeFile } from './FileTree';
import { TreeDiff } from './TreeDiff';
import {
  directoryIcon,
  fileIcon,
  collapsedIcon,
  expandedIcon,
  leftToRightIcon,
  rightToLeftIcon,
  deleteIcon,
  leaveIcon
} from './icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { f, fsize, fsizediff } from './NumberFormat';
import * as Path from './localpath';
import { CountTag } from './tags';

type ReportType = 'tree' | 'list' | 'preview';

// State of a directory
type DirUniqueState = 'both' | 'leftOnly' | 'rightOnly';

// What to do with a file. High level, leads to a more granular FileOperation
// depending on whether the left and/or right file exist
type CopyAction = 'leave' | 'left-to-right' | 'right-to-left';

class OperationBase {
  constructor(public readonly path: string, public description: string) { }
}

// Copy a file. Never used directly - serves as a base for AddOperation and ReplaceOperation
class CopyOperation extends OperationBase {
  // readonly type = 'copy' as const; No type!

  protected readonly leftFile: TreeFile | undefined;
  protected readonly rightFile: TreeFile | undefined;

  public readonly sourcePath: string;
  public readonly destinationPath: string;

  constructor(diff: TreeDiff, path: string, public action: CopyAction, left: TreeFile | undefined, right: TreeFile | undefined) {
    if (left === undefined && right === undefined) {
      throw `CopyOperation: must provide at least one file to '${path}'`;
    }

    super(path, '');

    // Find both files in their respective trees
    this.leftFile = diff.leftTree.getFile(path);
    this.rightFile = diff.rightTree.getFile(path);

    // Make sure each belongs to the correct tree if not undefined
    if (left !== undefined && this.leftFile === undefined)
      throw `CopyOperation: cannot find '${path}' in left tree`;
    if (right !== undefined && this.rightFile === undefined)
      throw `CopyOperation: cannot find '${path}' in left tree`;

    const leftFullPath = Path.join(diff.leftTree.fullPath, path);
    const rightFullPath = Path.join(diff.rightTree.fullPath, path);

    if (this.action === 'left-to-right')
      [this.sourcePath, this.destinationPath] = [leftFullPath, rightFullPath];
    else if (this.action === 'right-to-left')
      [this.sourcePath, this.destinationPath] = [rightFullPath, leftFullPath];
    else
      throw `Cannot create CopyOperation with action '${this.action}'`;

    // This description should be overwritten by a derived class
    this.description = `[ERROR] Copy "${this.sourcePath}" to "${this.destinationPath}"`;
  }
}

// Replace the destination with the source (i.e. copy source to destination)
// BOTH SOURCE AND DESTINATION MUST EXIST
class ReplaceOperation extends CopyOperation {
  readonly type = 'replace' as const;

  constructor(diff: TreeDiff, path: string, action: CopyAction, left: TreeFile, right: TreeFile) {
    super(diff, path, action, left, right);

    if (this.leftFile === undefined)
      throw `${this.type}: cannot find '${path}' in left tree`;
    if (this.rightFile === undefined)
      throw `${this.type}: cannot find '${path}' in right tree`;

    this.description = `Copy "${this.sourcePath}" over "${this.destinationPath}"`;
  }
}

// Add a (missing) file. 
class AddOperation extends CopyOperation {
  readonly type = 'add' as const;

  constructor(diff: TreeDiff, path: string, action: CopyAction, left: TreeFile | undefined, right: TreeFile | undefined) {
    // Only one e of left and right should be provided
    super(diff, path, action, left, right);

    if ((left === undefined) === (right === undefined)) {
      throw `${this.type}: only one file should be provided for '${path}'`;
    }

    // If we specified a left/right item, it should exist
    if (left !== undefined && this.leftFile === undefined)
      throw `${this.type}: cannot find '${path}' in left tree`;
    if (right !== undefined && this.rightFile === undefined)
      throw `${this.type}: cannot find '${path}' in right tree`;

    this.description = `Add "${this.sourcePath}" to "${this.destinationPath}"`;
  }
}

// Delete an (extra) file
class DeleteOperation extends OperationBase {
  readonly type = 'delete' as const;

  public fullPath: string;

  constructor(diff: TreeDiff, path: string, file: TreeFile) {
    super(path, '');

    if (diff.leftTree.getFile(path) === file) {
      this.fullPath = Path.join(diff.leftTree.fullPath, path);
      if (diff.rightTree.getFile(path) !== undefined)
        throw `Cannot delete ${path} on left tree: exists on right tree`;
    } else if (diff.rightTree.getFile(path) === file) {
      this.fullPath = Path.join(diff.rightTree.fullPath, path);
      if (diff.leftTree.getFile(path) !== undefined)
        throw `Cannot delete ${path} on right tree: exists on left tree`;
    } else {
      throw `Cannot delete ${path}: invalid operation`;
    }

    this.description = `Delete "${this.fullPath}"`;
  }
}

class InvalidOperation extends OperationBase {
  readonly type = 'leave' as const;

  constructor(path: string) {
    super(path, '');
  }
}

export type FileOperation = AddOperation | ReplaceOperation | DeleteOperation | InvalidOperation;

const defaultCopyAction = (left: DiskItem | undefined, right: DiskItem | undefined) => (left === undefined ? 'right-to-left' : (right === undefined ? 'left-to-right' : 'leave'));

/*
  The modal dialog showing the differences between the two loaded directory trees

  Displays either a DifferenceTree or a DifferenceList
 */
export default function DifferenceDialog(props: {
  diff: TreeDiff,
  relativeRootPath: string,
  onClose: () => void,
  onStartCopy: (operations: FileOperation[]) => void
}) {
  const [style, setStyle] = useState<ReportType>('tree');
  const [copyActions, setCopyActions] = useState(() => createCopyActions());

  const operations = useMemo((): FileOperation[] => {
    return Array.from(props.diff.diffMap.keys())
      .filter(path =>
        // The entry is part of the relative path
        path.startsWith(props.relativeRootPath) &&
        // It is not ignored
        !props.diff.isIgnoredRecursive(path) &&
        // One or more of the entries is a file
        (props.diff.leftTree.getFile(path) !== undefined || props.diff.rightTree.getFile(path) !== undefined) &&
        // It has a non-leave copy action
        copyActions.get(path)! !== 'leave'
      )
      // TODO: sort on base directory first
      .sort((path1, path2) => path1.localeCompare(path2))
      .map((path) => ({
        path: path,
        action: copyActions.get(path)!,
        left: props.diff.leftTree.getFile(path),
        right: props.diff.rightTree.getFile(path)
      }))
      .map(file => {
        let operation: FileOperation;

        if (file.action === 'left-to-right') {
          if (file.left === undefined) {
            operation = new DeleteOperation(props.diff, file.path, file.right!);
          } else if (file.right === undefined) {
            operation = new AddOperation(props.diff, file.path, file.action, file.left, file.right);
          } else {
            operation = new ReplaceOperation(props.diff, file.path, file.action, file.left, file.right);
          }
        } else if (file.action === 'right-to-left') {
          if (file.right === undefined) {
            operation = new DeleteOperation(props.diff, file.path, file.left!);
          } else if (file.left === undefined) {
            operation = new AddOperation(props.diff, file.path, file.action, file.left, file.right);
          } else {
            operation = new ReplaceOperation(props.diff, file.path, file.action, file.left, file.right);
          }
        } else {
          operation = new InvalidOperation(file.path);
        }

        return operation;
      });
  }, [props, copyActions]);

  function createCopyActions() {
    const m = new Map<string, CopyAction>();
    for (const path of props.diff.diffMap.keys()) {
      const leftFile = props.diff.leftTree.getFile(path);
      const rightFile = props.diff.rightTree.getFile(path);
      if (leftFile !== undefined || rightFile !== undefined)
        m.set(path, defaultCopyAction(leftFile, rightFile));
    }
    return m;
  }

  function updateCopyAction(path: string, action: CopyAction) {
    const m = new Map<string, CopyAction>(copyActions);
    m.set(path, action);
    setCopyActions(m);
  }

  return <>
    <div className="box">
      <h2 className="title is-size-4"><em>{Path.join(props.diff.leftDiffName, props.relativeRootPath)}</em> vs. <em>{Path.join(props.diff.rightDiffName, props.relativeRootPath)}</em></h2>
      <div className="content is-fullheight">
        {style === 'tree' && <DifferenceTree diff={props.diff} copyActions={copyActions} /* operations={operations} */ setCopyAction={updateCopyAction} relativeRootPath={props.relativeRootPath} />}
        {style === 'list' && <DifferenceList diff={props.diff} copyActions={copyActions} setCopyAction={updateCopyAction} relativeRootPath={props.relativeRootPath} />}
        {style === 'preview' && <DifferencePreview diff={props.diff} operations={operations} relativeRootPath={props.relativeRootPath} />}
      </div>
      <div className="level is-mobile">
        <div className="level-left">
          <div className="level-item">
            <div className="buttons is-right has-addons">
              <button className={`button is-small ${style === 'tree' ? 'is-info' : ''}`} onClick={() => setStyle('tree')}>Tree</button>
              {/* <button className={`button is-small ${style === 'list' ? 'is-info' : ''}`} onClick={() => setStyle('list')}>List</button> */}
              <button className={`button is-small ${style === 'preview' ? 'is-info' : ''}`} disabled={operations.length === 0} onClick={() => setStyle('preview')}>Preview</button>
            </div>
          </div>
          <div className="level-item">
            <CountTag style="success" label="Add" count={operations.filter(o => o.type === 'add').length} />
          </div>
          <div className="level-item">
            <CountTag style="warning" label="Replace" count={operations.filter(o => o.type === 'replace').length} />
          </div>
          <div className="level-item">
            <CountTag style="danger" label="Delete" count={operations.filter(o => o.type === 'delete').length} />
          </div>
          <div className="level-item">
            <button className="button is-primary is-small" disabled={operations.length === 0} onClick={() => props.onStartCopy(operations)}>Start copy</button>
          </div>
        </div>
        <div className="level-right">
          <div className="level-item">
            <div className="buttons is-right">
              <button className="button is-info is-small" onClick={() => props.onClose()}>Close</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </>;
}

/*
  Display a choice for a CopyAction
*/
function CopyActionControl(props: {
  left: TreeFile | undefined,
  right: TreeFile | undefined
  copyAction: CopyAction,
  setCopyAction: (action: CopyAction) => void
}) {
  return (<div className="buttons are-small has-addons">
    <button
      className={`button ${props.left !== undefined ? (props.right === undefined ? 'is-danger' : 'is-warning') : 'is-success'} ${props.copyAction === 'right-to-left' ? '' : 'is-light'}`}
      onClick={() => props.setCopyAction('right-to-left')}
    >
      <FontAwesomeIcon icon={props.right === undefined ? deleteIcon : rightToLeftIcon} />
    </button>

    <button
      className={`button is-info${props.copyAction === 'leave' ? '' : 'is-light'}`}
      onClick={() => props.setCopyAction('leave')}
      title="Leave this file alone"
    >
      <FontAwesomeIcon icon={leaveIcon} />
    </button>

    <button
      className={`button ${props.right !== undefined ? (props.left === undefined ? 'is-danger' : 'is-warning') : 'is-success'} ${props.copyAction === 'left-to-right' ? '' : 'is-light'}`}
      onClick={() => props.setCopyAction('left-to-right')}
    >
      <FontAwesomeIcon icon={props.left === undefined ? deleteIcon : leftToRightIcon} />
    </button>
  </div>
  );
}

/*
  The tree version of the differences.

  Displays the root TreeDiffList
*/
function DifferenceTree(props: {
  diff: TreeDiff,
  copyActions: Map<string, CopyAction>,
  // operations: FileOperation[],
  setCopyAction: (path: string, action: CopyAction) => void
  relativeRootPath: string
}) {
  const left = props.diff.leftTree.getDirectory(props.relativeRootPath);
  const right = props.diff.rightTree.getDirectory(props.relativeRootPath);

  return <>
    <ul className="tree">
      <li>
        <div className="name">
          <span className="icon-text">
            <span className="icon"></span>
            <span className="icon"></span>
          </span>
          <strong>Name</strong>
        </div>
        <div className="size"><strong>Size</strong></div>
        <div className="size"><strong>Time</strong></div>
        <div className="action"><strong>Action</strong></div>
        <div className="size"><strong>Size</strong></div>
        <div className="size"><strong>Time</strong></div>
        <div className="size"><strong>&plusmn; Size</strong></div>
      </li>
      <TreeDiffDir name={props.relativeRootPath === '' ? Path.sep : `...${Path.sep}${props.relativeRootPath}`} copyActions={props.copyActions} /* operations={props.operations} */ setCopyAction={props.setCopyAction} relativePath={props.relativeRootPath} diff={props.diff} state="both" left={left} right={right} collapsed={false} />
    </ul>
  </>;
}

/*
  A single file in a TreeDiffDir
*/
function TreeDiffFile(props: {
  fileName: string,
  state: string,
  left: TreeFile | undefined,
  right: TreeFile | undefined
  copyAction: CopyAction,
  setCopyAction: (action: CopyAction) => void
}) {
  return (<>
    <div>
      <span className="icon-text">
        <span className="icon">
        </span>
        <span className="icon has-text-info">
          <FontAwesomeIcon icon={fileIcon} />
        </span>
      </span>
      <span>{props.fileName}</span>
    </div>

    {props.left === undefined
      ? <div className="missing tag is-danger is-light">Not present</div>
      : <>
        <div className="size">{fsize(props.left.size)}</div>
        <div className="time">{props.left.modifiedDate().toLocaleString()}</div>
      </>
    }

    <div className="action">
      <div className="level">
        <div className="level-item">
          <CopyActionControl
            left={props.left}
            right={props.right}
            copyAction={props.copyAction} setCopyAction={(action) => props.setCopyAction(action)} />
        </div>
      </div>
    </div>

    {props.right === undefined
      ? <div className="tag missing is-danger is-light">Not present</div>
      : <>
        <div className="size">{fsize(props.right.size)}</div>
        <div className="time">{props.right.modifiedDate().toLocaleString()}</div>
      </>
    }
    <div className="size">{props.left && props.right && props.right.size !== props.left.size ? fsizediff(props.right.size, props.left.size) : '-'}</div>
  </>);
}

/*
  A li for a directory inside a DifferenceTree. Displays a list of TreeDiffFile for files and TreeDiffDir for directories 
*/
function TreeDiffDir(props: {
  name: string,
  copyActions: Map<string, CopyAction>,
  // operations: FileOperation[],
  relativePath: string,
  diff: TreeDiff,
  state: DirUniqueState,
  left: TreeDirectory | undefined,
  right: TreeDirectory | undefined,
  collapsed: boolean,
  setCopyAction: (path: string, action: CopyAction) => void
}) {
  const [collapsed, setCollapsed] = useState(props.collapsed);
  const ignored = props.diff.isIgnored(props.relativePath);

  // Assign each directory in the left and right trees a UniqueState
  function mergeDiskItems(left: DiskItem[] | undefined, right: DiskItem[] | undefined) {
    const map = new Map<string, DirUniqueState>();
    if (left)
      left.forEach(item => map.set(item.name, 'leftOnly'));
    if (right) {
      right.forEach(item => {
        if (map.has(item.name))
          map.set(item.name, 'both');
        else
          map.set(item.name, 'rightOnly');
      });
    }
    return Array.from(map.entries())
      .sort(([name1,], [name2,]) => name1.localeCompare(name2));
  }

  const subdirectories = mergeDiskItems(props.left?.directories, props.right?.directories);
  const subFiles = mergeDiskItems(props.left?.files, props.right?.files);

  let leaveCount = 0;
  let leftToRightCount = 0;
  let rightToLeftCount = 0;
  let errorCount = 0;
  let totalCount = 0;

  function assertNever(n: never) {
    console.error('Unexpected non-never value: ' + n);
  }

  // Count all actions below our root path
  props.copyActions.forEach((action, path) => {
    if ((props.relativePath === '' || (path.startsWith(props.relativePath + Path.sep))) && props.diff.diffMap.get(path)! !== 'unchanged') {
      totalCount++;
      switch (action) {
        case 'leave': leaveCount++; break;
        case 'left-to-right': leftToRightCount++; break;
        case 'right-to-left': rightToLeftCount++; break;
        case undefined: errorCount++; break;
        default:
          assertNever(action);
          break;
      }
    }
  });

  if (totalCount === 0)
    return undefined;
  
  return (<li className={collapsed ? 'collapsed' : undefined}>
    <>
      <div title={props.relativePath}>
        <span className="icon-text">
          <span className="icon" onClick={() => setCollapsed(!collapsed)}>
            {!ignored && (subdirectories.length !== 0 || subFiles.length !== 0) && totalCount !== 0 && <FontAwesomeIcon icon={collapsed ? collapsedIcon : expandedIcon} />}
          </span>
          <span className="icon">
            <FontAwesomeIcon icon={directoryIcon} className={ignored ? 'has-text-warning-light' : 'has-text-warning'} />
          </span>
        </span>
        <span className={`name${ignored ? ' is-stricken' : ''}`}>{props.name}</span>
      </div>
      {props.left === undefined
        ? <div className="tag missing is-danger is-light">Not present</div>
        : <>
          <div className="size">{fsize(props.left.size)}</div>
          <div className="time"></div>
        </>
      }
      <div className="action">
        <div className="tags are-small has-addons">
          <span className={`tag is-success${rightToLeftCount === 0 ? ' is-light' : ''}`}>{f(rightToLeftCount)}</span>
          <span className={`tag is-info${leaveCount === 0 ? ' is-light' : ''}`}>{f(leaveCount)}</span>
          <span className={`tag is-success${leftToRightCount === 0 ? ' is-light' : ''}`}>{f(leftToRightCount)}</span>
          {errorCount !== 0 && <span className="tag is-danger">{errorCount}</span>}
        </div>
      </div>
      {props.right === undefined
        ? <div className="tag missing is-danger is-light">Not present</div>
        : <>
          <div className="size">{fsize(props.right.size)}</div>
          <div className="time"></div>
        </>
      }
      <div className="size">{props.left && props.right && props.right.size !== props.left.size ? fsizediff(props.right.size, props.left.size) : '-'}</div>
    </>
    {!ignored && !collapsed && totalCount !== 0 && <ul>
      {subdirectories.map(([dirName, state]) =>
        <TreeDiffDir key={dirName}
          copyActions={props.copyActions}
          // operations={props.operations}
          setCopyAction={props.setCopyAction}
          name={dirName}
          diff={props.diff}
          relativePath={Path.join(props.relativePath, dirName)}
          state={state}
          left={props.left?.directories.find(d => d.name === dirName)}
          right={props.right?.directories.find(d => d.name === dirName)}
          collapsed={true}
        />
      )}
      {subFiles
        .map(([fileName, state]) => ({
          fileName: fileName,
          state: state,
          left: props.left?.files.find(d => d.name === fileName),
          right: props.right?.files.find(d => d.name === fileName),
          relativePath: Path.join(props.relativePath, fileName)
        }))
        .filter(item => item.state !== 'both' || props.diff.diffMap.get(item.relativePath)! !== 'unchanged')
        .map((item) => <li key={item.fileName}>
          <TreeDiffFile {...item}
            copyAction={props.copyActions.get(item.relativePath)!}
            setCopyAction={(action) => props.setCopyAction(item.relativePath, action)}
          />
        </li>)}
    </ul>
    }
  </li>);
}

/*
  The list version of the differences
 
  Displays a table with a single DiffListRows
*/
function DifferenceList(props: {
  diff: TreeDiff,
  copyActions: Map<string, CopyAction>,
  setCopyAction: (path: string, action: CopyAction) => void,
  relativeRootPath: string
}) {
  return <>
    <table className="table is-striped is-fullwidth is-narrow nowrap">
      <thead>
        <tr>
          <th rowSpan={2}>Name</th>
          <th align="center" colSpan={2}>Left</th>
          <th align="center" rowSpan={2}>Action</th>
          <th align="center" colSpan={2}>Right</th>
        </tr>
        <tr>
          <th align="right">Size</th>
          <th>Time</th>
          <th align="right">Size</th>
          <th>Time</th>
        </tr>
      </thead>
      <tbody>
        <DiffListRows diff={props.diff} copyActions={props.copyActions} setCopyAction={props.setCopyAction} relativeRootPath={props.relativeRootPath} />
      </tbody>
    </table>
  </>;
}

/*
  A list of DiffListFileRow
*/
function DiffListRows(props: {
  diff: TreeDiff,
  copyActions: Map<string, CopyAction>,
  setCopyAction: (path: string, action: CopyAction) => void,
  relativeRootPath: string
}) {
  // Calculate an array of changed entries
  const changedEntries = useMemo(() => {
    return Array.from(props.diff.diffMap.entries())
      .filter(([path, diff]) =>
        // The entry is part of the relative path
        path.startsWith(props.relativeRootPath) &&
        // It is not ignored
        !props.diff.isIgnoredRecursive(path) &&
        // One or more of the entries is a file
        (props.diff.leftTree.getFile(path) !== undefined || props.diff.rightTree.getFile(path) !== undefined) &&
        // It's not unchanged
        diff !== 'unchanged'
      )
      .sort(([key1,], [key2,]) => key1.localeCompare(key2))
  }, [props]);

  return <>
    {changedEntries
      .map(([relPath, [state, style]]) => {
        return {
          relativePath: relPath,
          state: state,
          style: style,
          leftItem: props.diff.leftTree.getFile(relPath),
          rightItem: props.diff.rightTree.getFile(relPath)
        }
      })
      .map((item) => <DiffListFileRow
        key={item.relativePath}
        {...item}
        copyAction={props.copyActions.get(item.relativePath)!}
        setCopyAction={props.setCopyAction}
      />)
    }
  </>;
}

/*
  A single row for a file in a DiffListRows
*/
function DiffListFileRow(props: {
  relativePath: string,
  copyAction: CopyAction,
  state: string,
  style: string,
  leftItem: TreeFile | undefined,
  rightItem: TreeFile | undefined,
  setCopyAction: (relativePath: string, copyAction: CopyAction) => void
}) {
  // The default action is to copy missing files and to leave "changed" files alone
  return (
    <tr key={props.relativePath}>
      <td>{props.relativePath}</td>
      {props.leftItem
        ? <>
          <td align="right">{fsize(props.leftItem.size)}</td>
          <td>{props.leftItem.modifiedDate().toLocaleString()}</td>
        </>
        : <td align="center" colSpan={2}><span className="tag is-danger is-light missing">missing</span></td>
      }
      <td align="center">
        <CopyActionControl
          left={props.leftItem}
          right={props.rightItem}
          copyAction={props.copyAction}
          setCopyAction={(action) => props.setCopyAction(props.relativePath, action)}
        />
      </td>
      {props.rightItem
        ? <>
          <td align="right">{fsize(props.rightItem.size)}</td>
          <td>{props.rightItem.modifiedDate().toLocaleString()}</td>
        </>
        : <td align="center" colSpan={2}><span className="tag is-danger is-light missing">missing</span></td>
      }
    </tr>);
}

function DifferencePreview(props: {
  diff: TreeDiff,
  operations: FileOperation[],
  relativeRootPath: string
}) {
  return (<>
    {props.operations.length === 0
      ? <div className="notification is-warning">Nothing to do</div>
      : <table className="table is-fullwidth is-striped is-narrow nowrap">
        <thead>
          <tr>
            <th>Name</th>
            <th align="center">Action</th>
            <th>Operation</th>
          </tr>
        </thead>
        <tbody>
          {props.operations
            .map(operation => <tr key={operation.path}>
              <td>{operation.path}</td>
              <td align="center">
                {operation.type === 'delete'
                  ? <span className="icon has-text-danger" title="This operation will delete the extra file">
                    <FontAwesomeIcon icon={deleteIcon} />
                  </span>
                  : operation.type === 'add'
                    ? <span
                      className="icon has-text-success"
                      title="This operation will create the extra file"
                    >
                      <FontAwesomeIcon icon={operation.action === 'left-to-right' ? leftToRightIcon : rightToLeftIcon} />
                    </span>
                    : operation.type === 'replace'
                      ? <span
                        className="icon has-text-warning"
                        title="This operation will replace the destination file"
                      >
                        <FontAwesomeIcon icon={operation.action === 'left-to-right' ? leftToRightIcon : rightToLeftIcon} />
                      </span>
                      : operation.type === 'leave'
                        ? <span className="has-text-danger">levave?</span>
                        : <span className="has-text-danger">Unknown operation</span>
                }
              </td>
              <td>
                {/* <span className="tag is-light">{operation.type}</span> */}
                {operation.description}
              </td>
            </tr>)}
        </tbody>
      </table>
    }
  </>);
}