# MOBZTree

Visually compare the contents of two directory trees.

Please see https://www.mobzystems.com/tools/mobztree/ for more information.

![MOBZTree](https://www.mobzystems.com/images/mobzystems/MOBZTree/mobztree.png)

## Cross platform builds

On every platform, ```npm run tauri build``` will build the 'right' version of the application.
On Windows ARM, versions can be built for both x64 and amr64:

- ```npm run build-x64``` Build for 64-bit on Windows
- ```npm run build-arm64``` Build for arm64 on Windows

The Powershell script ```build-all.ps1``` can serve as a base for a more versatile build. It builds various versions, optionally via WSL on Windows, appending the version number and platform, to the ```./releases``` folder. (Using ```get-toms-setting.ps1``` to read the version number from ```Cargo.toml```)

## Note on ARM64

To build for arm64 on Windows, you need to run from a Visual Studio Developer prompt. If not, ```clang``` cannot be found and the application will not compile. The powershell-script ```p.ps1``` does this on my PC for Visual Studio 18 (2026). Start your development session by executing this script **once** in your Powershell terminal.

## Incrementing the version number

Change the version number in ```Cargo.toml```. (Turns out that if you leave the version number out of ```tauri.conf.json``` it will fall back to ```Cargo.toml```. And ```package.json``` works fine without a version number, so there is only one version.)

## Testing

To quickly open ne or two directories a startup, use:

```npm run tauri dev -- -- -- -- [left-path [right-path]]```

## TODO

- BUG: when changing comparison mode, the ignore list is cleared
- Partial refresh (i.e. reload the current directory, not the entire tree)
- Introduce "Sync strategy": copy left to right/right to left, how to deal with extra files

## Nice to have

- Option to always show directories (for inspection and debugging)
- [WONT'T FIX] Multi-pick two folders?
- Add command line options?
- Drag and drop for directories? See webViewWindow.onDragDropEvent
- Fix correct path casing in Windows. Extra call to stat()? Only matters for command line
- Reveal a directory in Finder/Explorer/whatever
- Increment Cargo.toml version number automatically?
- More command line arguments like ```[-time] [-size] [-changed] [-unchanged] [-extra]``` etc.

## Done

- Introduce icons. The file and folder emoji are not available on every platform
- Introduce syncing current directories, i.e. keeping both relative current directories the same
- Refresh
- Enable cancel when loading
- Give files and folders an icon
- Command line arguments, i.e. ```mobztree [[left-path] [right=path]]```
- Normalize paths before loading (from command line, but also from open dialog)
- Show version number in title bar
- Add icon
- Check for updates
- Open the update URL
- Display some more platform and OS information in the hover of the title
- Ignore a directory (on both sides) and leave out of differences
- Displaying the differences in a separate dialog (0.7.1)
- Display the shortest difference path between two relative paths, i.e. ignore common parts at the end
- Copying a non-existent file to an existing file is in fact a delete operation
- Button to swap left and right tree (requires tree state to be hoisted up to App)
- Actually copy files through Rust backend
- Should only be able to compare directories that exist on both sides
- Bug: the current directory can stick around even when another directory is opened
- Prevent loading loops through circular directory links (using symlink_metadata() instead of metadata())
- Build entrymap while loading, skip already loaded directories

## In progress

- Working out the waty to present differences visually
