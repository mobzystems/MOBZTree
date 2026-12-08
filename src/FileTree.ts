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
  async loadTree(mustCancel: (path: string) => boolean): Promise<void> {
    // If we have a parent, append our name to theirs, otherwise use our own path
    this.fullPath = this.parentDirectory !== undefined
      // Don't use
      // await Path.join(this.parentDirectory.fullPath, this.name)
      // because that's a network request!
      ? localJoin(this.parentDirectory.fullPath, this.name)
      : this.name;

    if (mustCancel(this.fullPath))
      return;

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
    this.directories = [];

    this.size = files.reduce((acc, file) => acc + file.size, 0);

    for (const dir of directories) {
      const directory = new TreeDirectory(this, dir.name, 0, dir.time_modified);
      try {
        await directory.loadTree(mustCancel);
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
  protected entryMap = new Map<string, DiskItem>();

  constructor(public rootPath: string) {
    super(undefined, rootPath, 0, 0);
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
    const path = await TauriPath.resolve(requestedPath);
    // console.info(`Resolved '${requestedPath}' to '${path}'`);

    const tree = new FileTree(path);
    // This may raise an error!
    await tree.loadTree(mustCancel);
    // Patch the name of the topmost directory item
    tree.name = await TauriPath.basename(path);
    
    // Now fill the entry map

    function mapEntries(directory: TreeDirectory) {
      // Add all files with a RELATIVE path
      for (const file of directory.files) {
        const fullName = localJoin(directory.fullPath, file.name);
        tree.entryMap.set(tree.relativePath(fullName), file);
      }
      // Then all subdirectories
      for (const dir of directory.directories) {
        const fullName = localJoin(directory.fullPath, dir.name);
        tree.entryMap.set(tree.relativePath(fullName), dir);
        // Then add all subdirectories
        mapEntries(dir);
      }
    }

    // Add the root first
    tree.entryMap.set('', tree);
    // Then add the rest of the tree
    mapEntries(tree);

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

