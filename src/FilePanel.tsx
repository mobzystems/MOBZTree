import { ReactElement, useEffect, useRef, useState } from 'react';
import { open } from '@tauri-apps/plugin-dialog';
import * as Path from './localpath';
import { TreeDirectory, FileTree, TreeFile } from './FileTree';
import { DiffType, TreeDiff } from './TreeDiff';
import {
  refreshIcon,
  homeIcon,
  closeIcon,
  upIcon,
  directoryIcon,
  fileIcon,
  // visibleIcon,
  hiddenIcon as ignoredIcon
} from './icons';
import { openIcon } from './icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { fsize, fsizediff } from './NumberFormat'
import { Duration } from './DateTime';
import { CountTag } from './tags';
import { OverflowLabel } from './OverflowLabel';

// The minimum time between state updates when loading directoy trees
const MIN_TIME_BETWEEN_UPDATES = 500;

// function sleep(ms: number) {
//   return new Promise(resolve => setTimeout(resolve, ms));
// }

// These types define the various states of this component. It starts off Clear,
// then switches to Loading and then to Loaded or Error. Each state contains all
// variables for that state.

type ClearState = {
  state: 'clear';
};

type LoadingState = {
  state: 'loading';
  requestedPath: string;
  cancel: boolean;
};

type LoadedState = {
  state: 'loaded';
  path: string;
  tree: FileTree,
  currentDirectory: TreeDirectory,
  message: string | undefined
};

type ErrorState = {
  state: 'error';
  errorPath: string;
  errorMessage: string;
};

type State = ClearState | LoadingState | LoadedState | ErrorState;

const Clear: ClearState = { state: 'clear' };
const requestedPathState = (path: string): LoadingState => ({ state: 'loading', requestedPath: path, cancel: false });

export interface FilterOptions {
  showUnchanged: boolean;
  showChanged: boolean;
  showExtra: boolean;
  compareSize: boolean;
  compareTime: boolean
}

function diffClass(diffState: DiffType) {
  return diffState === 'extra'
    ? 'is-success'
    : (diffState === 'changed'
      ? 'is-warning'
      : (diffState === 'unchanged'
        ? 'is-white'
        : 'is-danger'
      )
    )
}

export default function FilePanel(props: {
  name: string,
  initialPath: string | undefined,
  onLoaded: (tree: FileTree | undefined) => void,
  diff: TreeDiff | undefined,
  options: FilterOptions,
  requestedCurrentDirectory: string | undefined,
  onChangeCurrentDirectory: (relativePath: string) => void,
  requestedCurrentFile: string | undefined,
  onChangeCurrentFile: (filename: string) => void,
  refreshCount: number,
  triggerRefresh: () => void
}) {
  const [status, setStatus] = useState<State>(Clear);
  const [lastLoadedPath, setLastLoadedPath] = useState<string>();
  const [lastRequestedCurrentDirectory, setLastRequestedCurrentDirectory] = useState(props.requestedCurrentDirectory);
  const [loadingPath, setLoadingPath] = useState<string>();

  // React to a change in status
  useEffect(() => {
    console.info(`FilePanel '${props.name}': status changed to '${status.state}'`);

    (async function () {
      if (status.state === 'clear') {
        props.onLoaded(undefined);
      } else if (status.state === 'loading') {
        // await sleep(1000); // Simulate a delay for testing

        setLastLoadedPath(status.requestedPath);

        let time = new Date().valueOf();

        try {
          const tree = await FileTree.load(status.requestedPath, (path: string) => {
            // console.info(`Loading '${path}'`);
            // Only update the loading path every ... ms
            const newTime = new Date().valueOf();
            if (newTime - time > MIN_TIME_BETWEEN_UPDATES) {
              setLoadingPath(() => path);
              time = newTime;
            }
            return status.cancel;
          });
          if (status.cancel)
            throw new Error('Loading was cancelled');

          setStatus({ state: 'loaded', path: status.requestedPath, tree: tree, currentDirectory: tree, message: undefined })
          props.onLoaded(tree);
        }
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        catch (e: any) {
          // Handle error case
          setStatus({ state: 'error', errorPath: status.requestedPath, errorMessage: ('message' in e ? e.message : e.toString()) })
        }
        // } else if (status.state === "loaded") {
        //   status.currentDirectory = status.tree;
      }
    })();
  }, [status, props]);

  // Process the initial path, i.e. the path from the command line
  // Do this ONLY ONCE (i.e. when lastLoadedPath === undefined)
  if (props.initialPath !== lastLoadedPath) {
    if (props.initialPath !== undefined && lastLoadedPath === undefined) {
      // Make sure we never do this again
      setLastLoadedPath(props.initialPath);
      setStatus(requestedPathState(props.initialPath));
    }
  }

  // React to a change in the REQUESTED current directory, which is triggered by the other FilePanel (or the app)
  if (props.requestedCurrentDirectory !== lastRequestedCurrentDirectory) {
    setLastRequestedCurrentDirectory(props.requestedCurrentDirectory);

    // Try to match our own current directory to the requested one
    if (props.requestedCurrentDirectory !== undefined && status.state === 'loaded') {
      const entry = status.tree.getEntry(props.requestedCurrentDirectory);
      if (entry !== undefined) {
        if (entry.isDirectory) {
          setStatus((s) => ({ ...s, currentDirectory: entry as TreeDirectory, message: undefined }));
        } else {
          setStatus({ ...status, message: `'${props.requestedCurrentDirectory}' is a file in this tree` });
        }
      } else {
        setStatus({ ...status, message: `'${props.requestedCurrentDirectory}' is not part of this tree` });
      }
    }
  }

  function changeDir(newDirectory: TreeDirectory) {
    if (status.state === 'loaded') {
      setStatus({ ...status, currentDirectory: newDirectory });
      props.onChangeCurrentDirectory(status.tree.relativePath(newDirectory.fullPath));
    }
  }

  return <div className="file-panel">
    <Heading status={status} setStatus={setStatus} onDirectoryChanged={changeDir} lastPath={lastLoadedPath} />
    <div className="main">
      {status.state === 'error' && <div className="notification is-danger">{status.errorMessage}</div>}
      {status.state === 'loaded' &&
        <table className="table is-striped is-narrow is-fullwidth nowrap">
          <thead>
            <tr>
              <th>Name</th>
              <th align="center">Status</th>
              <th align="right">Size</th>
              {props.options.compareSize && <th align="center">&plusmn; Size</th>}
              <th>Time</th>
              {props.options.compareTime && <th align="center">&plusmn; Time</th>}
            </tr>
          </thead>
          <tbody>
            {status.currentDirectory.directories.length !== 0 &&
              <DirectoryList
                tree={status.tree}
                diff={props.diff}
                directories={status.currentDirectory.directories}
                options={props.options}
                onDirectoryClick={newDirectory => changeDir(newDirectory)}
                triggerRefresh={props.triggerRefresh}
              />
            }
            {status.currentDirectory.files.length !== 0 &&
              <FileList
                tree={status.tree}
                diff={props.diff}
                directoryPath={status.currentDirectory.fullPath}
                files={status.currentDirectory.files}
                options={props.options}
                selectedFileName={props.requestedCurrentFile}
                onFileChanged={props.onChangeCurrentFile}
              />}
          </tbody>
        </table>
      }
    </div>
    <div className="status">
      <StatusBar status={status} loadingPath={loadingPath} refreshCount={props.refreshCount} />
    </div>
  </div>
}

function DirectoryList(props: {
  tree: FileTree,
  diff: TreeDiff | undefined,
  directories: TreeDirectory[],
  onDirectoryClick: (newDirectory: TreeDirectory) => void,
  options: FilterOptions,
  triggerRefresh: () => void
}) {
  return <>{
    props.directories.map(directory =>
      <DirectoryItem key={directory.name}
        tree={props.tree}
        diff={props.diff}
        directory={directory}
        options={props.options}
        onClick={() => props.onDirectoryClick(directory)}
        triggerRefresh={props.triggerRefresh}
      />
    )
  }</>;
}

function DirectoryItem(props: {
  tree: FileTree,
  diff: TreeDiff | undefined,
  directory: TreeDirectory,
  onClick: () => void,
  options: FilterOptions,
  triggerRefresh: () => void,
}) {
  const relativePath = props.tree.relativePath(props.directory.fullPath);
  const diffType = props.diff?.diffMap.get(relativePath);

  const companion = props.diff?.getCompanion(props.tree, relativePath);
  const ignored = props.diff?.isIgnored(relativePath) ?? false;

  if (diffType !== undefined) {
    if (diffType === 'unchanged' && props.options.showUnchanged === false)
      return undefined;
    if (diffType === 'changed' && props.options.showChanged == false)
      return undefined;
    if (diffType === 'extra' && props.options.showExtra == false)
      return undefined;
  }

  return <tr>
    {/* is-display-flex prevents the floating hover panel from wrapping */}
    <td className="hover is-display-flex">
      <a href="#" className="is-flex-grow-1" onClick={(e) => { e.preventDefault(); props.onClick() }}>
        <span className="icon-text">
          <span className="icon has-text-warning">
            <FontAwesomeIcon icon={directoryIcon} />
          </span>
          <span>
            {props.directory.name}
          </span>
        </span>
      </a>
      {props.diff !== undefined &&
        (ignored
          ? <div className="icon has-text-link"
            title="Stop ignoring differences in this directory"
            onClick={() => {
              props.diff!.unignore(relativePath);
              props.triggerRefresh();
            }}
          >
            <FontAwesomeIcon icon={ignoredIcon} />
          </div>
          : <div className="icon has-text-info is-float-right"
            title="Ignore differences in this directory"
            onClick={() => {
              props.diff!.ignore(relativePath);
              props.triggerRefresh();
            }}
          >
            <FontAwesomeIcon icon={ignoredIcon} className="hover-item-flex" />
          </div>
        )
      }
    </td>
    <td align="center">
      {diffType !== undefined ? <div className={`tag ${diffClass(diffType)}`}>{diffType}</div> : '-'}
    </td>
    <td align="right">{fsize(props.directory.size)}</td>
    {props.options.compareSize &&
      <td align="center">
        {
          companion &&
          // companion.isDirectory && 
          props.directory.size !== companion.size &&
          <DiffSpan text={fsizediff(props.directory.size, companion.size)} />
        }
      </td>
    }
    <td>{props.directory.modifiedDate().toLocaleString()}</td>
    {props.options.compareTime && <td align="center"></td>}
  </tr>;
}

function FileList(props: {
  tree: FileTree,
  diff: TreeDiff | undefined,
  directoryPath: string,
  files: TreeFile[],
  options: FilterOptions,
  selectedFileName: string | undefined,
  onFileChanged: (filename: string) => void
}) {
  return props.files.map(file =>
    <FileItem key={file.name}
      tree={props.tree}
      diff={props.diff}
      directoryPath={props.directoryPath}
      file={file}
      options={props.options}
      selectedFilename={props.selectedFileName}
      onFileChanged={props.onFileChanged}
    />
  )
}

/**
 * 
 * @param s1 A number of seconds
 * @param s2 A number of seconds
 * @param maxParts The maximum number of parts (from the left) to return. If 0, return all parts.
 * @returns A string describing the duration between s1 and s2, e.g. "1d, 2h, 3m, 4s". s1 and s2 can be in any order
 *          If maxParts is greater than 0, only the first maxParts parts are returned, e.g. "1d, 2h" for maxParts=2
 */
function duration(s1: number, s2: number, maxParts: number = 0): string {
  const d = Duration.fromSeconds(Math.abs(s2 - s1)).toHmsString(true);
  if (maxParts === 0)
    return d;

  const parts = d.split(', ');
  if (parts.length <= maxParts)
    return d;

  return parts.slice(0, maxParts).join(', ');
}

function FileItem(props: {
  tree: FileTree,
  diff: TreeDiff | undefined,
  directoryPath: string,
  file: TreeFile,
  options: FilterOptions,
  selectedFilename: string | undefined,
  onFileChanged: (filename: string) => void
}) {
  // Are we the requested file?
  const isSelected = props.selectedFilename !== undefined && props.selectedFilename === props.file.name;

  // Are we selected? Always start with false. If we select ourselves we'll
  // set this to true.
  const [selected, setSelected] = useState(false);

  const relativePath = props.tree.relativePath(props.directoryPath + Path.sep + props.file.name);
  const diffType = props.diff?.diffMap.get(relativePath);

  const currentFileRef = useRef(null);

  const companion = props.diff?.getCompanion(props.tree, relativePath);
  let extraSizeStatus: string = '';
  let extraTimeStatus: string = '';

  if (companion !== undefined) {
    const otherFile = companion as TreeFile;

    if (props.options.compareSize) {
      if (props.file.size !== otherFile.size) {
        extraSizeStatus = fsizediff(props.file.size, otherFile.size);
      }
    }

    if (props.options.compareTime) {
      if (props.file.modifiedTime < otherFile.modifiedTime) {
        extraTimeStatus = `-${duration(props.file.modifiedTime, otherFile.modifiedTime, 2)}`;
      } else if (props.file.modifiedTime > otherFile.modifiedTime) {
        extraTimeStatus = `+${duration(props.file.modifiedTime, otherFile.modifiedTime, 2)}`;
      }
    }
  }

  // Scroll the selected element into view, but only if we are the current file
  // and we're not selected yet
  useEffect(() => {
    if (props.selectedFilename === props.file.name && currentFileRef.current !== null) {
      if (!selected) {
        (currentFileRef.current as Element).scrollIntoView();
        setSelected(true);
      }
    } else {
      setSelected(false);
    }
  }, [props.selectedFilename, props.file.name, selected]);

  // Notify others that we have selected ourselves
  function selectFileName(filename: string) {
    // Mark ourselves as selected so we don't scrollIntoView
    setSelected(true);
    props.onFileChanged(filename);
  }

  if (diffType !== undefined) {
    // Suppress showing files that were filtered out
    if (diffType === 'unchanged' && props.options.showUnchanged === false)
      return undefined;
    if (diffType === 'changed' && props.options.showChanged == false)
      return undefined;
    if (diffType === 'extra' && props.options.showExtra == false)
      return undefined;
  }

  return <tr className={isSelected ? 'is-selected' : ''} onClick={() => selectFileName(props.file.name)} ref={currentFileRef}>
    <td>
      <span className="icon-text">
        <span className="icon has-text-info">
          <FontAwesomeIcon icon={fileIcon} />
        </span>
        <span>
          {props.file.name}
        </span>
      </span>
    </td>
    <td align="center">
      {diffType !== undefined ? <div className={`tag ${diffClass(diffType)}`}>{diffType}</div> : '-'}
    </td>
    <td align="right">{fsize(props.file.size)}</td>
    {props.options.compareSize && <td align="center">{extraSizeStatus !== '' && <DiffSpan text={extraSizeStatus} />}</td>}
    <td>{props.file.modifiedDate().toLocaleString()}</td>
    {props.options.compareTime && <td align="center">{extraTimeStatus && <DiffSpan text={extraTimeStatus} />}</td>}
  </tr>
}

function DiffSpan(props: { text: string }) {
  return (<span className="tag is-info is-light is-small">{props.text}</span>)
}

function Heading(props: {
  status: State,
  setStatus: (newStatus: State) => void,
  onDirectoryChanged: (newDirectory: TreeDirectory) => void,
  lastPath: string | undefined
}) {
  let heading: ReactElement;
  let buttons: ReactElement;

  function openPath() {
    open({ title: 'Open directory', directory: true, defaultPath: props.lastPath })
      .then((selectedPath) => {
        if (selectedPath) {
          props.setStatus(requestedPathState(selectedPath))
        }
      });
  }

  function setPath(newDirectory?: TreeDirectory) {
    if (newDirectory === undefined) {
      props.setStatus(Clear);
    } else {
      props.setStatus({ ...(props.status as LoadedState), currentDirectory: newDirectory });
      if (props.status.state === 'loaded') {
        props.onDirectoryChanged(newDirectory);
      }
    }
  }

  switch (props.status.state) {
    case 'clear':
      heading = <div className="level-item">
        <a href="#"
          onClick={e => { e.preventDefault(); openPath(); }}
        >Open a directory</a>&nbsp;to get started
      </div>;
      buttons = <button className={'button is-small is-primary'}
        title="Open an directory tree"
        onClick={() => openPath()}
      >
        <span className="icon is-small"><FontAwesomeIcon icon={openIcon} /></span>
      </button>;
      break;
    case 'loading':
      heading = <span className="is-italic">Loading. Press Cancel to interrupt.</span>;
      buttons = <button className="button is-warning"
        title="Cancel loading the directory tree"
        disabled={props.status.cancel}
        onClick={() => (props.status as LoadingState).cancel = true}
      >
        {props.status.cancel ? 'Cancelled' : 'Cancel'}
      </button>
      break;
    case 'loaded':
      heading = <>
        <h2 className="title is-marginless is-size-5" title={props.status.tree.rootPath}>{Path.join(props.status.tree.name, props.status.tree.relativePath(props.status.currentDirectory.fullPath))}</h2>
        {/* <p className="help subtitle">{props.status.tree.rootPath}</p> */}
      </>;
      buttons = <>
        <button className="button is-info"
          title="Go to the top of the directory tree"
          disabled={props.status.currentDirectory.fullPath === props.status.tree.rootPath}
          onClick={() => setPath((props.status as LoadedState).tree)}
        >
          <span className="icon is-small"><FontAwesomeIcon icon={homeIcon} /></span>
        </button>
        <button className="button is-info"
          title="Go one level up in directory tree"
          disabled={props.status.currentDirectory.parentDirectory === undefined}
          onClick={() => setPath((props.status as LoadedState).currentDirectory.parentDirectory ?? (props.status as LoadedState).tree)}
        >
          <span className="icon is-small"><FontAwesomeIcon icon={upIcon} /></span>
        </button>
        <button className="button is-primary"
          title="Refresh the current directory tree"
          onClick={() => props.setStatus(requestedPathState((props.status as LoadedState).tree.rootPath))}
        >
          <span className="icon is-small"><FontAwesomeIcon icon={refreshIcon} /></span>
        </button>
        <button className="button is-danger"
          title="Close the current directory tree"
          onClick={() => setPath(undefined)}
        >
          <span className="icon is-small"><FontAwesomeIcon icon={closeIcon} /></span>
        </button>
      </>;
      break;
    case 'error':
      heading = <span className="has-text-danger">{props.status.errorPath}</span>;
      buttons = <button className={'button is-small is-primary'} onClick={() => openPath()}>
        <span className="icon is-small"><FontAwesomeIcon icon={openIcon} /></span>
      </button>;
  }

  return <div className="header">
    <div className="level is-mobile">
      <div className="level-left">
        {heading}
      </div>
      <div className="level-right">
        <div className="buttons has-addons are-small">
          {buttons}
        </div>
      </div>
    </div>
  </div>
}

function StatusBar(props: {
  status: State,
  loadingPath: string | undefined,
  refreshCount: number
}) {
  switch (props.status.state) {
    case 'clear':
      return <div className="level is-mobile">
        <div className="level-left">
          <div className="level-item">
            <span className="is-italic">No directory selected</span>
          </div>
        </div>
      </div>;
    case 'loading':
      return <OverflowLabel><em>{(props.loadingPath ?? props.status.requestedPath)}&hellip;</em></OverflowLabel>
    case 'loaded':
      return <div className="level is-mobile">
        <div className="level-left">
          <div className="level-item">
            <CountTag style="warning" label="Directories" count={props.status.currentDirectory.directories.length} />
          </div>
          <div className="level-item">
            <CountTag style="info" label="Files" count={props.status.currentDirectory.files.length} />
          </div>
          <div className="level-item">
            {props.status.message !== undefined
              ? <span className="has-text-danger">{props.status.message}</span>
              : <span className="has-text-small">{`...${Path.sep}${props.status.tree.relativePath(props.status.currentDirectory.fullPath)}`}</span>
            }
            {/* <span>[{props.refreshCount}]</span> */}
          </div>
        </div>
      </div>;
    case 'error':
      return <span className="has-text-danger">There was an error loading the directory</span>
  }
}