import { TreeFile } from './FileTree';
import { TreeDiff } from './TreeDiff';
import { CopyAction } from './DifferenceDialog';

import * as Path from './localpath';

class OperationBase {
  constructor(public readonly path: string, public description: string) { }
}

// Copy a file. Never used directly - serves as a base for AddOperation and ReplaceOperation
export class CopyOperation extends OperationBase {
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
export class ReplaceOperation extends CopyOperation {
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
export class AddOperation extends CopyOperation {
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
export class DeleteOperation extends OperationBase {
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

export class InvalidOperation extends OperationBase {
  readonly type = 'leave' as const;

  constructor(path: string) {
    super(path, '');
  }
}

export type FileOperation = AddOperation | ReplaceOperation | DeleteOperation | InvalidOperation;