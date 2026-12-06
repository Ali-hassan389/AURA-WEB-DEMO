import { ProductRecord, normalizeId } from './types';

class AVLNode {
  data: ProductRecord;
  height: number;
  left: AVLNode | null = null;
  right: AVLNode | null = null;

  constructor(data: ProductRecord) {
    this.data = data;
    this.height = 1;
  }
}

export class ProductAVL {
  private root: AVLNode | null = null;

  private getHeight(node: AVLNode | null): number {
    return node ? node.height : 0;
  }

  private getBalance(node: AVLNode | null): number {
    return node ? this.getHeight(node.left) - this.getHeight(node.right) : 0;
  }

  private updateHeight(node: AVLNode): void {
    node.height =
      1 + Math.max(this.getHeight(node.left), this.getHeight(node.right));
  }

  private rotateRight(y: AVLNode): AVLNode {
    const x = y.left!;
    const t2 = x.right;
    x.right = y;
    y.left = t2;
    this.updateHeight(y);
    this.updateHeight(x);
    return x;
  }

  private rotateLeft(x: AVLNode): AVLNode {
    const y = x.right!;
    const t2 = y.left;
    y.left = x;
    x.right = t2;
    this.updateHeight(x);
    this.updateHeight(y);
    return y;
  }

  private rebalance(node: AVLNode): AVLNode {
    this.updateHeight(node);
    const balance = this.getBalance(node);

    if (balance > 1) {
      if (this.getBalance(node.left) < 0) {
        node.left = this.rotateLeft(node.left!);
      }
      return this.rotateRight(node);
    }

    if (balance < -1) {
      if (this.getBalance(node.right) > 0) {
        node.right = this.rotateRight(node.right!);
      }
      return this.rotateLeft(node);
    }

    return node;
  }

  insert(product: ProductRecord): boolean {
    const key = normalizeId(product.productId);
    if (this.search(key)) return false;
    product.productId = key;
    this.root = this.insertNode(this.root, product);
    return true;
  }

  private insertNode(node: AVLNode | null, product: ProductRecord): AVLNode {
    if (!node) return new AVLNode(product);
    if (product.productId < node.data.productId) {
      node.left = this.insertNode(node.left, product);
    } else if (product.productId > node.data.productId) {
      node.right = this.insertNode(node.right, product);
    } else {
      return node;
    }
    return this.rebalance(node);
  }

  search(rawId: string): ProductRecord | null {
    const key = normalizeId(rawId);
    let curr = this.root;
    while (curr) {
      if (key === curr.data.productId) return curr.data;
      curr = key < curr.data.productId ? curr.left : curr.right;
    }
    return null;
  }

  remove(rawId: string): boolean {
    const key = normalizeId(rawId);
    if (!this.search(key)) return false;
    this.root = this.removeNode(this.root, key);
    return true;
  }

  private minNode(node: AVLNode): AVLNode {
    let curr = node;
    while (curr.left) curr = curr.left;
    return curr;
  }

  private removeNode(node: AVLNode | null, key: string): AVLNode | null {
    if (!node) return null;
    if (key < node.data.productId) {
      node.left = this.removeNode(node.left, key);
    } else if (key > node.data.productId) {
      node.right = this.removeNode(node.right, key);
    } else {
      if (!node.left || !node.right) {
        return node.left ?? node.right;
      }
      const successor = this.minNode(node.right);
      node.data = successor.data;
      node.right = this.removeNode(node.right, successor.data.productId);
    }
    return this.rebalance(node);
  }

  inorder(): ProductRecord[] {
    const result: ProductRecord[] = [];
    const traverse = (node: AVLNode | null) => {
      if (!node) return;
      traverse(node.left);
      result.push(node.data);
      traverse(node.right);
    };
    traverse(this.root);
    return result;
  }

  getTreeHeight(): number {
    return this.getHeight(this.root);
  }
}
