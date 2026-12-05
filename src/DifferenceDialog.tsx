import { useState } from 'react';
import { TreeDirectory } from './FileTree';
import { TreeDiff } from './TreeDiff';
import { faCaretRight as rightIcon, faCaretDown as downIcon, faFolderBlank as directoryIcon } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { f, fs } from './NumberFormat';
import * as Path from '@tauri-apps/api/path';

type ReportType = 'tree' | 'list';

export default function DifferenceDialog(props: {
  diff: TreeDiff,
  relativeRootPath: string,
  onClose: () => void
}) {
  const [style, setStyle] = useState<ReportType>('tree');

  return <>
    <div className="box">
      <h2 className="title is-size-4">Differences between '{props.diff.leftTree.name}' and '{props.diff.rightTree.name}'</h2>
      {style === 'tree'
        ? <DifferenceTree diff={props.diff} relativeRootPath={props.relativeRootPath} />
        : <DifferenceList diff={props.diff} relativeRootPath={props.relativeRootPath} />
      }
      <div className="level is-mobile">
        <div className="level-left">
          <div className="level-item">
            <div className="buttons is-right has-addons">
              <button className={`button is-small ${style === 'tree' ? 'is-info' : ''}`} onClick={() => setStyle('tree')}>Tree</button>
              <button className={`button is-small ${style === 'list' ? 'is-info' : ''}`} onClick={() => setStyle('list')}>List</button>
            </div>
          </div>
          <div className="level-item">
            <div>Path: ...{Path.sep()}{props.relativeRootPath}</div>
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
type UniqueState = 'both' | 'leftOnly' | 'rightOnly';

function DifferenceTree(props: {
  diff: TreeDiff,
  relativeRootPath: string
}) {
  const leftItem = props.diff.leftTree.entryMap.get(props.relativeRootPath);
  const left = leftItem?.isDirectory ? leftItem as TreeDirectory : undefined;

  const rightItem = props.diff.rightTree.entryMap.get(props.relativeRootPath);
  const right = rightItem?.isDirectory ? rightItem as TreeDirectory : undefined;

  return <div className="content is-fullheight">
    <ul className="tree">
      <li>
        <div className="name">Name</div>
        <div className="state">State</div>
        <div className="size">Files L</div>
        <div className="size">Dirs L</div>
        <div className="size">Size L</div>
        <div className="size">Files R</div>
        <div className="size">Dirs R</div>
        <div className="size">Size R</div>
        <div className="size">&plusmn; Size</div>
      </li>
      <DiffList name="/" relativePath={props.relativeRootPath} diff={props.diff} state="both" left={left} right={right} collapsed={false} />
    </ul>
  </div>;
}

function DiffList(props: {
  name: string,
  relativePath: string,
  diff: TreeDiff,
  state: UniqueState,
  left: TreeDirectory | undefined,
  right: TreeDirectory | undefined,
  collapsed: boolean
}) {
  const [collapsed, setCollapsed] = useState(props.collapsed);
  const ignored = props.diff.isIgnored(props.relativePath);

  // Assign each direcctory in the left and right trees a UniqueState
  function mergeDirectories(left: TreeDirectory | undefined, right: TreeDirectory | undefined) {
    const map = new Map<string, UniqueState>();
    if (left)
      left.directories.forEach(dir => map.set(dir.name, 'leftOnly'));
    if (right) {
      right.directories.forEach(dir => {
        if (map.has(dir.name))
          map.set(dir.name, 'both');
        else
          map.set(dir.name, 'rightOnly');
      });
    }
    return map;
  }

  const d = mergeDirectories(props.left, props.right);
  const subdirectories = Array.from(d.entries())
    .sort(([dirName1,], [dirName2,]) => dirName1.localeCompare(dirName2));

  const style = props.state === 'both'
    ? 'light'
    : props.state === 'leftOnly'
      ? 'success'
      : 'danger';

  return <li className={collapsed ? 'collapsed' : undefined}>
    <>
      <div>
        <span className="icon-text">
          <span className="icon" onClick={() => setCollapsed(!collapsed)}>
            {!ignored && subdirectories.length !== 0 && <FontAwesomeIcon icon={collapsed ? rightIcon : downIcon} />}
          </span>
          <span className="icon">
            <FontAwesomeIcon icon={directoryIcon} className="has-text-warning" />
          </span>
        </span>
        <span className={`name${ignored ? ' is-stricken' : ''}`}>{props.name}</span>
      </div>
      <div className={`state tag is-${style}`}>{props.state}</div>
      <div className="size">{props.left && props.left.directories.length !== 0 ? props.left.directories.length : '-'}</div>
      <div className="size">{props.left && props.left.files.length !== 0 ? props.left.files.length : '-'}</div>
      <div className="size">{props.left ? f(props.left.size) : '-'}</div>
      <div className="size">{props.right && props.right.directories.length !== 0 ? props.right.directories.length : '-'}</div>
      <div className="size">{props.right && props.right.files.length !== 0 ? props.right.files.length : '-'}</div>
      <div className="size">{props.right ? f(props.right.size) : '-'}</div>
      <div className="size">{props.left && props.right && props.right.size !== props.left.size ? fs(props.right.size - props.left.size) : '-'}</div>
    </>
    {
      !ignored && !collapsed && <ul>
        {subdirectories.map(([dirName, state]) =>
          <DiffList key={dirName}
            name={dirName}
            diff={props.diff}
            relativePath={(props.relativePath === '' ? dirName : props.relativePath + Path.sep() + dirName)}
            state={state}
            left={props.left?.directories.find(d => d.name === dirName)}
            right={props.right?.directories.find(d => d.name === dirName)}
            collapsed={true}
          />
        )}
      </ul>
    }
  </li >;
}

function DifferenceList(props: {
  diff: TreeDiff,
  relativeRootPath: string
}) {
  return <div className="content is-fullheight">
    <table className="table is-striped">
      <thead>
        <tr>
          <th>Name</th>
          <th align="center">State</th>
        </tr>
      </thead>
      <tbody>
        <DiffRows diff={props.diff} relativeRootPath={props.relativeRootPath} />
      </tbody>
    </table>
  </div>;
}

function DiffRows(props: {
  diff: TreeDiff,
  relativeRootPath: string
}) {
  const changedEntries = Array.from(props.diff.diffMap.entries())
    .filter(([key, value]) =>
      // The entry is part of the relative path
      key.startsWith(props.relativeRootPath) &&
      // It is not ignored
      !props.diff.isIgnoredRecursive(key) &&
      // One or more of the entries is a file
      (props.diff.leftTree.entryMap.get(key)?.isDirectory === false || props.diff.rightTree.entryMap.get(key)?.isDirectory === false) &&
      // It's not unchanged
      value[0] !== 'unchanged'
    )
    .sort(([key1,], [key2,]) => key1.localeCompare(key2));

  return <>
    {changedEntries.map(([key, [state, style]]) =>
      <tr key={key}>
        <td>{key}</td>
        <td align="center"><span className={`tag ${style}`}>{state}</span></td>
      </tr>
    )}
  </>;
}
