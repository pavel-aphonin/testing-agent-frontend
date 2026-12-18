/**
 * Build a parent_id-linked flat array into a nested tree.
 *
 * Used by Ant Design's Tree and Table (which natively support `children`
 * for hierarchical rendering with unlimited depth).
 *
 * Orphans (parent_id pointing at something not in the list) become roots.
 * Multi-node cycles (`A → B → A`) are detected by walking each node's
 * ancestor chain with a `visited` Set; when a cycle is detected, the
 * back-edge is broken and the cycle entry node is promoted to `roots`
 * so cyclic records never vanish from the UI.
 */
export interface TreeNode<T extends { id: string; parent_id?: string | null }> {
  /** The original item, with `children` populated. */
  item: T;
  children: TreeNode<T>[];
}

export function buildTree<T extends { id: string; parent_id?: string | null }>(
  items: T[],
): TreeNode<T>[] {
  const byId = new Map<string, TreeNode<T>>();
  for (const item of items) {
    byId.set(item.id, { item, children: [] });
  }

  const effectiveParent = new Map<string, string | null>();
  for (const [id, node] of byId.entries()) {
    const pid = node.item.parent_id ?? null;
    effectiveParent.set(id, pid && pid !== id && byId.has(pid) ? pid : null);
  }

  // Detect and break multi-node cycles (e.g. A -> B -> A) so no nodes vanish.
  for (const id of byId.keys()) {
    const visited = new Set<string>([id]);
    let cur = effectiveParent.get(id) ?? null;
    while (cur !== null) {
      if (visited.has(cur)) {
        effectiveParent.set(cur, null);
        break;
      }
      visited.add(cur);
      cur = effectiveParent.get(cur) ?? null;
    }
  }

  const roots: TreeNode<T>[] = [];
  for (const [id, node] of byId.entries()) {
    const pid = effectiveParent.get(id) ?? null;
    if (pid && byId.has(pid)) {
      byId.get(pid)!.children.push(node);
    } else {
      roots.push(node);
    }
  }

  return roots;
}

/** Flatten a tree back to a list (depth-first). Useful for select dropdowns. */
export function flattenTree<T extends { id: string; parent_id?: string | null }>(
  nodes: TreeNode<T>[],
  depth = 0,
): { item: T; depth: number }[] {
  const out: { item: T; depth: number }[] = [];
  for (const node of nodes) {
    out.push({ item: node.item, depth });
    out.push(...flattenTree(node.children, depth + 1));
  }
  return out;
}

/**
 * Returns the set `{rootId, ...all transitive descendants}` for filtering
 * `parent_id` dropdowns when editing an existing node so users cannot create
 * self-parent or ancestor-descendant cycles (`A → B → A`).
 */
export function collectSelfAndDescendantIds<
  T extends { id: string; parent_id?: string | null },
>(items: T[], rootId?: string | null): Set<string> {
  const excluded = new Set<string>();
  if (!rootId) return excluded;

  const childrenByParent = new Map<string, string[]>();
  for (const item of items) {
    const pid = item.parent_id;
    if (pid) {
      const list = childrenByParent.get(pid);
      if (list) list.push(item.id);
      else childrenByParent.set(pid, [item.id]);
    }
  }

  const queue: string[] = [rootId];
  excluded.add(rootId);
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const childId of childrenByParent.get(cur) ?? []) {
      if (!excluded.has(childId)) {
        excluded.add(childId);
        queue.push(childId);
      }
    }
  }

  return excluded;
}
