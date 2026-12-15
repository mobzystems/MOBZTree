import { DiskItem, FileTree, TreeDirectory } from './FileTree';
import * as Path from './localpath';

// The result of a comparison of two items cen be one of these
export type DiffType = 'unchanged' | 'changed' | 'extra' | '???';

export class TreeDiff {
  public readonly diffMap = new Map<string, DiffType>();
  public readonly leftDiffName: string;
  public readonly rightDiffName: string;

  constructor(public readonly leftTree: FileTree, public readonly rightTree: FileTree, public readonly compareSize: boolean, public readonly compareTime: boolean) {
    this.diffMap = this.getAllDiffs(compareSize, compareTime);
    [this.leftDiffName, this.rightDiffName] =  Path.diffPath(leftTree.fullPath, rightTree.fullPath);
  }

  protected getState(left: FileTree, right: FileTree, path: string, compareSize: boolean, compareTime: boolean): DiffType {
    const leftItem = left.getEntry(path);
    const rightItem = right.getEntry(path);

    // Item appears in left tree only
    if (leftItem !== undefined && rightItem === undefined)
      return 'extra';

    // Right tree only
    else if (leftItem === undefined && rightItem !== undefined)
      return 'extra';

    // Both items are undefined - that's an error
    else if (leftItem === undefined && rightItem === undefined)
      throw new Error(`Internal error: the path '${path}' was not found in either tree`);

    // Both trees contain the item
    else if (leftItem !== undefined && rightItem !== undefined) {
      const leftIsFile = !leftItem.isDirectory;
      const rightIsFile = !rightItem.isDirectory;

      // Caveat: one may be a directory and the other one a file!
      if (leftIsFile && rightIsFile) {
        // Handle files:
        if (
          (!compareTime || leftItem.modifiedTime === rightItem.modifiedTime) &&
          (!compareSize || leftItem.size === rightItem.size)
        )
          return 'unchanged';
        else
          return 'changed';
      } else if (!leftIsFile && !rightIsFile) {
        // Handle directories. In this phase, we just return "unchanged"
        // because the directory is present in both trees
        return 'unchanged';
      } else
        // One file, one directory
        return 'extra';
    }

    throw new Error(`Unhandled case in TreeDiff.ts comparing '${path}'`);
  }

  protected processDir(diffs: Map<string, DiffType>, directory: TreeDirectory, tree: FileTree, otherTree: FileTree, compareSize: boolean, compareTime: boolean) {
    // First loop over all our own files, counting states
    let unchangedCount = 0;
    let changedCount = 0;
    let extraCount = 0;

    for (const file of directory.files) {
      const relativePath = tree.relativePath(Path.join(directory.fullPath, file.name));
      if (!diffs.has(relativePath)) {
        const state = this.getState(tree, otherTree, relativePath, compareSize, compareTime);
        diffs.set(relativePath, state);
        switch (state[0]) {
          case 'unchanged':
            unchangedCount++;
            break;
          case 'changed':
            changedCount++;
            break;
          case 'extra':
            extraCount++;
            break;
          case '???':
            break;
        }
      }
    }

    // Then process all subdirectories
    for (const dir of directory.directories) {
      const relativePath = tree.relativePath(dir.fullPath);
      const [unchanged, changed, extra] = this.processDir(diffs, dir, tree, otherTree, compareSize, compareTime);

      // Get the state of the directory first. It might be extra!
      let state = this.getState(tree, otherTree, relativePath, false, false);

      // Amend the state from unchanged to changed if we hae any differences:
      if (state[0] === 'unchanged') {
        if (changed + extra !== 0) {
          state = 'changed';
          // ALWAYS register the change in state:
          diffs.set(relativePath, state);
        }
      } 
      
      // Register this directory if it was't already
      if (!diffs.has(relativePath)) {
        diffs.set(relativePath, state);
      }

      // Count this difference fo the return valuue
      switch (state[0]) {
        case 'unchanged': unchangedCount++; break;
        case 'changed': changedCount++; break;
        case 'extra': extraCount++; break;
      }

      extraCount += extra;
      changedCount += changed;
      unchangedCount += unchanged;
    }
    return [unchangedCount, changedCount, extraCount];
  }

  /**
   * Parse both the left and the right trees to produce a list of all
   * entries present in both with their associated status
   */
  getAllDiffs(compareSize: boolean, compareTime: boolean) {
    // A list of difference states for each entry
    const diffs = new Map<string, DiffType>();

    // Process left to right, then right to left:
    this.processDir(diffs, this.leftTree, this.leftTree, this.rightTree, compareSize, compareTime);
    this.processDir(diffs, this.rightTree, this.rightTree, this.leftTree, compareSize, compareTime);

    return diffs;
  }

  getCompanion(self: FileTree, relativePath: string, onlySameType: boolean = true): DiskItem | undefined {
    let tree: FileTree;
    if (self === this.leftTree)
      tree = this.rightTree;
    else if (self === this.rightTree)
      tree = this.leftTree;
    else
      throw new Error('Specified tree not found in diff');

    const companion = tree.getEntry(relativePath);
    if (companion === undefined)
      return undefined;

    const selfItem = self.getEntry(relativePath)!;
    if (onlySameType && companion.isDirectory === selfItem.isDirectory) {
      return companion;
    } else {
      return undefined;
    }
  }

  protected ignoredPaths = new Set<string>();

  // Attempt to keep the ignore list when a diff changes. TODO
  // getIgnoredPaths = () => this.ignoredPaths;
  // ignoreAll = (set: Set<string>) => this.ignoredPaths = set;

  ignore(relativePath: string) {
    this.ignoredPaths.add(relativePath);
  }

  unignore(relativePath: string) {
    this.ignoredPaths.delete(relativePath);
  }

  isIgnored = (relativePath: string) => this.ignoredPaths.has(relativePath);

  isIgnoredRecursive(relativePath: string) {
    for (const ignoredPath of Array.from(this.ignoredPaths.keys())) {
      if (relativePath.startsWith(ignoredPath))
        return true;
    }
    return false;
  }
}