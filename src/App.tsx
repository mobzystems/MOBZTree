import { useEffect, useMemo, useState } from 'react';
import './App.scss';

import { darkThemeIcon, lightThemeIcon, timeIcon, updateIcon, sizeIcon, reportIcon, swapIcon } from './icons';

import * as tauriApp from '@tauri-apps/api/app';
import * as tauriWindow from '@tauri-apps/api/window';
import * as tauriCli from '@tauri-apps/plugin-cli';
import * as tauriOs from '@tauri-apps/plugin-os';
import * as tauriOpen from '@tauri-apps/plugin-opener';

import FilePanel, { FilterOptions, requestedPathState, State } from './FilePanel';
import { FileTree } from './FileTree';
import { TreeDiff } from './TreeDiff';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { VisibleIcon } from './CheckBoxIcon';
import DifferenceDialog, { FileOperation } from './DifferenceDialog';

import { Version, getUpdateVersion } from './update';
import { f } from './NumberFormat';
import { invoke } from '@tauri-apps/api/core';

interface Info {
  arch: string;
  family: tauriOs.Family;
  locale: string | null;
  platform: tauriOs.Platform; // Set at compile time
  type: tauriOs.OsType;
  version: string;
}

export default function App() {
  const [appName, setAppName] = useState<string>();
  const [version, setVersion] = useState<Version>();
  const [updateVersion, setUpdateVersion] = useState<Version>();
  const [info, setInfo] = useState<Info>();

  const [leftState, setLeftState] = useState<State>({ state: 'clear', lastPath: undefined });
  const [rightState, setRightState] = useState<State>({ state: 'clear', lastPath: undefined });

  const [helpMessage, setHelpMessage] = useState<string>();

  const [isDarkTheme, setIsDarkTheme] = useState(false);

  const [compareSize, setCompareSize] = useState(true);
  const [compareTime, setCompareTime] = useState(false);

  const [showUnchanged, setShowUnchanged] = useState(true);
  const [showChanged, setShowChanged] = useState(true);
  const [showExtra, setShowExtra] = useState(true);

  const [currentDirectory, setCurrentDirectory] = useState<string>();
  const [currentFile, setCurrentFile] = useState<string>();

  const [reportDialogVisible, setReportDialogVisible] = useState(false);

  // Poor man's synchronization mechanism
  const [leftRefreshCount, setLeftRefreshCount] = useState(0);
  const [rightRefreshCount, setRightRefreshCount] = useState(0);

  const [operationsToPerform, setOperationsToPerform] = useState<FileOperation[]>([]);

  const [lastDiff, setLastDiff] = useState<TreeDiff>();

  // The minimum time between state updates when loading directory trees
  const MIN_TIME_BETWEEN_UPDATES = 500;

  const updateStatus = async (
    treeState: State,
    setTreeState: (newState: State) => void
  ) => {
    // console.info(`FilePanel '${props.name}': status changed to '${status.state}'`);

    const currentStatus = treeState;

    if (currentStatus.state === 'clear') {
      // Nothing to do
    } else if (currentStatus.state === 'loading' && currentStatus.loadingPath === undefined) {
      // await sleep(1000); // Simulate a delay for testing

      let time = new Date().valueOf();

      try {
        const tree = await FileTree.load(currentStatus.requestedPath, (path: string) => {
          // console.info(`Loading '${path}'`);
          // Only update the loading path every ... ms
          const newTime = new Date().valueOf();
          if (newTime - time > MIN_TIME_BETWEEN_UPDATES) {
            setTreeState({ ...currentStatus, loadingPath: path });
            time = newTime;
          }
          return currentStatus.cancel;
        });

        if (currentStatus.cancel)
          throw new Error('Loading was cancelled');

        setTreeState({ state: 'loaded', path: currentStatus.requestedPath, tree: tree, currentDirectory: tree, message: undefined });
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      catch (e: any) {
        // Handle error case
        setTreeState({ state: 'error', errorPath: currentStatus.requestedPath, errorMessage: ('message' in e ? e.message : e.toString()) });
      }
      // } else if (treeState.status.state === "loaded") {
      //   treeState.status.currentDirectory = treeState.status.tree;
    }

  }

  // React to a change in status
  useEffect(() => {
    updateStatus(leftState, setLeftState);
  }, [leftState]);

  useEffect(() => {
    updateStatus(rightState, setRightState);
  }, [rightState]);

  const diff = useMemo(() => {
    if (leftState.state === 'loaded' && rightState.state == 'loaded') {
      if (lastDiff === undefined || lastDiff.leftTree !== leftState.tree || lastDiff.rightTree !== rightState.tree || lastDiff.compareSize !== compareSize || lastDiff.compareTime !== compareTime) {
        const newDiff = new TreeDiff(leftState.tree, rightState.tree, compareSize, compareTime);
        setLastDiff(newDiff);
        return newDiff;
      } else {
        return lastDiff;
      }
    }
    else
      return undefined;
  }, [lastDiff, leftState, rightState, compareSize, compareTime]);

  const filterOptions: FilterOptions = {
    showUnchanged: showUnchanged,
    showChanged: showChanged,
    showExtra: showExtra,
    compareSize: compareSize,
    compareTime: compareTime
  }

  function changeCurrentDir(relativePath: string) {
    // TODO: if syncing, i.e. if both file panels have a tree loaded
    // console.info(`Changing current directory from '${currentDirectory}' to '${relativePath}'`)
    setCurrentDirectory(relativePath);
    setCurrentFile(undefined);
  }

  function changeCurrentFile(filename: string) {
    // TODO: if syncing, i.e. if both file panels have a tree loaded
    // console.info(`Changing current directory from '${currentDirectory}' to '${relativePath}'`)
    setCurrentFile(filename);
  }

  // Swap left and right trees
  function swapTrees() {
    const [left, right] = [leftState, rightState];
    setLeftState(right);
    setRightState(left);
  }

  async function updateAvailable(version: Version) {
    const updateUrl = `https://www.mobzystems.com/tools/${appName}`;

    if (await confirm(
      `A new version of ${appName} is available: ${version.asString()}. Download it at

${updateUrl}

Do you want to open that web page now?`
    )) {
      tauriOpen.openUrl(updateUrl + '#download');
    }
  }

  // Update the DOM when the theme changes
  useEffect(() => {
    document.getElementsByTagName('html')[0].setAttribute('data-theme', isDarkTheme ? 'dark' : 'light');
    tauriWindow.getCurrentWindow().setTheme(isDarkTheme ? 'dark' : 'light')
  }, [isDarkTheme]);

  // This hook runs on startup:
  useEffect(() => {
    console.info('Initializing app');

    const appWindow = tauriWindow.getCurrentWindow();

    function applyTheme(theme: tauriWindow.Theme | null) {
      console.info('Theme changed');
      if (theme !== null) {
        if (theme === 'dark')
          setIsDarkTheme(true);
        else
          setIsDarkTheme(false);
      }
    }

    // Handle all async stuff
    (async function () {
      const appVersion = await tauriApp.getVersion();
      const appName = await tauriApp.getName();

      await appWindow.setTitle(`${appName} v${appVersion}`)
      // await appWindow.setIcon("/mobzystems.png");

      setVersion(new Version(appVersion));
      setAppName(appName);

      // Get initial theme ('light' | 'dark' | null)
      const theme = await appWindow.theme();
      applyTheme(theme);

      // Parse the command line. To pass arguments, call
      // npm run tauri dev -- -- -- [left-path [right-path]]
      try {
        const matches = await tauriCli.getMatches();
        if (matches.args.left?.value) {
          console.info(`Left path: ${matches.args.left.value}`);
          setLeftState(requestedPathState(matches.args.left.value as string))
        }
        if (matches.args.right?.value) {
          console.info(`Right path: ${matches.args.right.value}`);
          setRightState(requestedPathState(matches.args.right.value as string))
        }
        if (matches.args.help) {
          setHelpMessage(matches.args.help.value as string);
        }
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      catch (e: any) {
        setHelpMessage(typeof (e) === 'string' ? e : 'message' in e ? e.message : e.toString());
      }

      setInfo({
        arch: tauriOs.arch(),
        family: tauriOs.family(),
        locale: await tauriOs.locale(),
        platform: tauriOs.platform(),
        type: tauriOs.type(),
        version: tauriOs.version()
      });

      // Launch an update check, but don't await it!
      getUpdateVersion(appName).then(version => setUpdateVersion(version));
    })();

    // Listen for system theme changes
    const themeUnlisten = appWindow.onThemeChanged(({ payload: theme }) => {
      // console.log(`Theme changed to: ${theme}`);
      applyTheme(theme);
    });

    // Return a function that unlistens everything
    return () => {
      console.info('App: cleanup');
      themeUnlisten.then((unlisten) => {
        unlisten();
        console.info('Unlistened theme change');
      });
    }
  }, []);

  const infoString = info === undefined
    ? ''
    : ` on ${info.type}/${info.family} [${info.arch}] (${info.platform} v${info.version}) - ${info.locale}`;

  return <>
    <div className="app debug-NOT">
      <div className="header level is-mobile">
        <div className="level-left">
          <div className="level-item">
            <h1 className="title" title={`${appName} version ${version?.asString()}${infoString}`}>{appName}</h1>
          </div>
        </div>
        <div className="level-right">
          <div className="level-item">
            <div className="buttons are-small has-addons">
              <button className={`button ${isDarkTheme ? 'is-dark' : 'is-light'}`}
                onClick={() => setIsDarkTheme(!isDarkTheme)} title="Switch dark/light mode">
                <span className="icon">
                  <FontAwesomeIcon icon={isDarkTheme ? darkThemeIcon : lightThemeIcon} />
                </span>
                <span>{isDarkTheme ? 'Dark' : 'Light'}</span>
              </button>
            </div>
          </div>
          <div className="level-item">
            <div className="buttons are-small has-addons">
              <button className={`button is-info ${!compareSize ? 'is-light' : ''}`} onClick={() => setCompareSize(!compareSize)} title="Compare files by size">
                <span className="icon">
                  <FontAwesomeIcon icon={sizeIcon} />
                </span>
                <span>Size</span>
              </button>
              <button className={`button is-info ${!compareTime ? 'is-light' : ''}`} onClick={() => setCompareTime(!compareTime)} title="Compare files by time">
                <span className="icon">
                  <FontAwesomeIcon icon={timeIcon} />
                </span>
                <span>Time</span>
              </button>
            </div>
          </div>
          <div className="level-item">
            <div className="buttons are-small has-addons">
              <button className={`button ${!showUnchanged ? 'is-light' : 'is-dark'}`} onClick={() => setShowUnchanged(!showUnchanged)} title="Show/Hide unchanged files">
                <VisibleIcon state={showUnchanged} />
                <span>Unchanged</span>
              </button>
              <button className={`button is-warning ${!showChanged ? 'is-light' : ''}`} onClick={() => setShowChanged(!showChanged)} title="Show/Hide changed files">
                <VisibleIcon state={showChanged} />
                <span>Changed</span>
              </button>
              <button className={`button is-success ${!showExtra ? 'is-light' : ''}`} onClick={() => setShowExtra(!showExtra)} title="Show/Hide extra files">
                <VisibleIcon state={showExtra} />
                <span>Extra</span>
              </button>
            </div>
          </div>
          {helpMessage &&
            <div className="level-item">
              <div className="buttons are-small">
                <button className="button is-danger" onClick={() => alert(helpMessage)}>?</button>
              </div>
            </div>
          }
          <div className="level-item">
            <div className="buttons are-small">
              <button className="button is-info"
                title="Swap the directory trees"
                disabled={leftState.state !== 'loaded' || rightState.state !== 'loaded'} 
                onClick={swapTrees}
              >
                <span className="icon">
                  <FontAwesomeIcon icon={swapIcon} />
                </span>
              </button>
            </div>
          </div>
          <div className="level-item">
            <div className="buttons are-small">
              <button className="button is-info"
                title="Show a report of the differences"
                disabled={diff === undefined}
                onClick={() => setReportDialogVisible(true)}
              >
                <span className="icon">
                  <FontAwesomeIcon icon={reportIcon} />
                </span>
              </button>
            </div>
          </div>
          {updateVersion !== undefined && version !== undefined && updateVersion.value() > version.value() &&
            <div className="level-item">
              <div className="buttons are-small">
                <button className="button is-info"
                  title="An update is available"
                  onClick={() => updateAvailable(updateVersion)}
                >
                  <span className="icon">
                    <FontAwesomeIcon icon={updateIcon} />
                  </span>
                </button>
              </div>
            </div>
          }
        </div>
      </div>
      <div className="main">
        <FilePanel name="Left"
          status={leftState}
          setStatus={setLeftState}
          diff={diff}
          options={filterOptions}
          requestedCurrentDirectory={currentDirectory}
          onChangeCurrentDirectory={changeCurrentDir}
          requestedCurrentFile={currentFile}
          onChangeCurrentFile={changeCurrentFile}
          refreshCount={leftRefreshCount}
          triggerRefresh={() => setRightRefreshCount(n => n + 1)}
        />
        <FilePanel name="Right"
          status={rightState}
          setStatus={setRightState}
          diff={diff}
          options={filterOptions}
          requestedCurrentDirectory={currentDirectory}
          onChangeCurrentDirectory={changeCurrentDir}
          requestedCurrentFile={currentFile}
          onChangeCurrentFile={changeCurrentFile}
          refreshCount={rightRefreshCount}
          triggerRefresh={() => setLeftRefreshCount(n => n + 1)}
        />
      </div>
      {/* <div className="status">
        <div className="level is-mobile">
          <div className="level-left">
            <div>
              <div className="buttons are-small">
                <button className="button is-warning">Button 1</button>
                <button className="button is-danger">Button 2</button>
              </div>
            </div>
          </div>
          <div className="level-right">
            <div className="level-item">
              <span>MOBZTree v{version?.asString()} by <a target="_blank">MOBZystems, Home of Tools</a></span>
            </div>
          </div>
        </div>
      </div> */}
    </div>
    {reportDialogVisible && diff &&
      <>
        <div className="modal is-active is-fullheight is-fullwidth">
          <div className="modal-background"></div>
          <div className="modal-content">
            <DifferenceDialog diff={diff} relativeRootPath={currentDirectory ?? ''} onClose={() => setReportDialogVisible(false)} onStartCopy={(operations) => setOperationsToPerform(operations)} />
          </div>
          {/* <button className="modal-close is-large" aria-label="close" onClick={() => setReportDialogVisible(false)}></button> */}
        </div>
      </>
    }
    {operationsToPerform.length !== 0 &&
      <div className="modal is-active is-NOT-fullheight is-fullwidth">
        <div className="modal-background"></div>
        <div className="modal-content">
          <div className="box">
            <h2 className="title is-size-4">Perform operations</h2>
            <p>There are {f(operationsToPerform.length)} operations to perform. TODO!</p>
            <p>
              <button className="button is-primary"
                onClick={() => {
                  invoke<number>('copy_file', { from: 'd:/from', to: 'd:/to', clobber: false })
                    .then(bytes => console.info(bytes))
                    .catch(e => console.error(e));
                }}
              >
                Test
              </button>
              <button className="button is-warning"
                onClick={() => {
                  invoke<number>('copy_file', { from: 'd:/from', to: 'd:/to', clobber: true })
                    .then(bytes => console.info(bytes))
                    .catch(e => console.error(e));
                }}
              >
                Test
              </button>
              <button className="button is-danger"
                onClick={() => {
                  invoke<number>('delete_file', { path: 'd:/to' })
                    .then(() => console.info('File deleted OK'))
                    .catch(e => console.error(e));
                }}
              >
                Test
              </button>
            </p>
            <div className="buttons is-right are-small">
              <button className="button is-info" onClick={() => setOperationsToPerform([])}>Close</button>
            </div>
          </div>
        </div>
        {/* <button className="modal-close is-large" aria-label="close" onClick={() => setOperationsToPerform([])}></button> */}
      </div>
    }
  </>;
}
