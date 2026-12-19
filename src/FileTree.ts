import { invoke } from '@tauri-apps/api/core';
import * as TauriPath from '@tauri-apps/api/path';
import { join as localJoin } from './localpath';

/**
 * This is the structure of the data returned by Rusts read_directory
 */
interface DirEntry {
  name: string;
  is_directory: boolean;
  size: number;
  time_modified: number; // Seconds since UNIX epoch
}

/**
 * Base class for a file and a directory
 */
export class DiskItem {
  // Seconds since epoch
  constructor(public name: string, public size: number, public modifiedTime: number, public isDirectory: boolean) { }
  modifiedDate = () => new Date(this.modifiedTime * 1000);
}

/**
 * A file in a file tree
 */
export class TreeFile extends DiskItem {
  constructor(name: string, size: number, modifiedTime: number) {
    super(name, size, modifiedTime, false);
  }
}

/**
 * A directory in a file treee
 */
export class TreeDirectory extends DiskItem {
  public directories: TreeDirectory[] = [];
  public files: TreeFile[] = [];
  public fullPath: string = '';

  constructor(public parentDirectory: TreeDirectory | undefined, name: string, size: number, modifiedTime: number) {
    super(name, size, modifiedTime, true);
  }

  // Populate a tree by filling its files and directories
  async loadTree(
    rootPath: string, // The full name of the root of the tree
    mustCancel: (path: string) => boolean,
    entryMap: Map<string, DiskItem>
  ): Promise<void> {
  
    // If we have a parent, append our name to theirs, otherwise use our own path
    this.fullPath = this.parentDirectory !== undefined
      // Don't use
      // await Path.join(this.parentDirectory.fullPath, this.name)
      // because that's a network request!
      ? localJoin(this.parentDirectory.fullPath, this.name)
      : rootPath;

    if (mustCancel(this.fullPath))
      return;

    // Get our relative path. This may be '' for the root directory!
    const relativePath = this.fullPath.substring(rootPath.length + 1);
    if (entryMap.has(relativePath)) {
      // Skip loading this directory - we already passed it!
      console.warn(`Skipping relative path '${relativePath}' because it was already handled`)
      return;
    }
    
    // Add ourselves to the entry map under our RELATIVE path:
    entryMap.set(relativePath, this);

    let entries: DirEntry[];
    
    try {
      entries = await invoke<DirEntry[]>('read_directory', { path: this.fullPath });
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    catch (e: any) {
      // Handle error case
      throw new Error(e.toString());
    }

    const files = entries.filter(file => !file.is_directory);
    const directories = entries?.filter(file => file.is_directory);

    this.files = files.map(file => new TreeFile(file.name, file.size, file.time_modified)).sort((f1, f2) => f1.name.localeCompare(f2.name, 'en-US'));

    // Add the files to the entry map:
    for (const file of this.files)
      entryMap.set(localJoin(this.fullPath, file.name).substring(rootPath.length + 1), file);

    this.directories = [];

    this.size = files.reduce((acc, file) => acc + file.size, 0);

    for (const dir of directories) {
      const directory = new TreeDirectory(this, dir.name, 0, dir.time_modified);
      try {
        await directory.loadTree(rootPath, mustCancel, entryMap);
        this.directories.push(directory);
        this.size += directory.size;
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      catch (e: any) {
        console.error(`Skipping directory ${directory.name} because ${e.toString()}`)
      }
    }
    this.directories.sort((d1, d2) => d1.name.localeCompare(d2.name, 'en-US'));
  }
}

/**
 * A file tree. In fact a directory, but without a parent and a modification time of 0.
 */
export class FileTree extends TreeDirectory {
  protected entryMap: Map<string, DiskItem>;

  constructor(public rootPath: string, name: string) {
    super(undefined, name, 0, 0);
    this.entryMap = new Map<string, DiskItem>();
  }

  /**
   * Get the relative path of a path name. The relative path name of the root directory is ""
   */
  public relativePath(path: string) {
    return path.substring(this.rootPath.length + 1);
  }

  static async load(requestedPath: string, mustCancel: (path: string) => boolean): Promise<FileTree> {
    // Normalize the path first, i.e. solve . and .., but also relative paths
    // This DOES NOT take care of case mismatches on Windows!
    const fullPath = await TauriPath.resolve(requestedPath);
    // console.info(`Resolved '${requestedPath}' to '${path}'`);

    // Construct the "root" FileTree with the full path and its base name
    const tree = new FileTree(fullPath, await TauriPath.basename(fullPath));
    // This may raise an error!
    await tree.loadTree(fullPath, mustCancel, tree.entryMap);
    
    return tree;
  }

  getEntry = (relativePath: string) => this.entryMap.get(relativePath);

  getDirectory(relativePath: string): TreeDirectory | undefined {
    const item = this.getEntry(relativePath);
    if (item === undefined || !item.isDirectory)
      return undefined;
    return item as TreeDirectory;
  }
  
  getFile(relativePath: string): TreeFile | undefined {
    const item = this.getEntry(relativePath);
    if (item === undefined || item.isDirectory)
      return undefined;
    return item as TreeFile;
  }
}

